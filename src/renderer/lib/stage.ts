import type {DotDamage, FightRecord, HpBar, LiveItem, RunEvent, Sample} from '../../shared/live';
import type {GoldPoint} from '../../shared/types';

import {ARTILLERY_COUNTER, artilleryShooters, creditBolts} from '../../shared/artillery';
import {fatigueAtEnd} from '../../shared/fatigue';
import {percent, plural} from './format';

// Works out what the Live page says beyond the figures the game gives it.

export interface BarSegment {
    color: string;
    key  : string;
    label: string;
    value: number;
}

export interface DamagePace {
    // Damage dealt, in all or each second of the fight: by the opponent, and by the player.
    enemy : number;
    player: number;
}

// Long enough to even out single hits, short enough to follow the turn of a fight.
const PACE_WINDOW_MS = 3000;
const PACE_MIN_MS = 1000;
const COPIES_FOR_STAR = 3;

const isFighting = (sample: null | Sample): sample is Sample & {enemy: HpBar; player: HpBar} => sample?.phase === 'combat'
    && sample.enemy !== null && sample.player !== null;

// The Oak, which can be fought once a run is won, has no health to lose: its bar reads 0 of 0.
export const isOak = (sample: Sample): boolean => sample.enemy?.maxHp === 0;

// The readings of the fight under way that are recent enough to tell its pace from.
export const recentReadings = (readings: Sample[], next: null | Sample): Sample[] => (isFighting(next)
    ? [...readings.filter((sample) => sample.day === next.day && sample.enemyName === next.enemyName && next.t - sample.t <= PACE_WINDOW_MS), next]
    : []);

// How much of a health bar is gone: in a fight, a lower bound on what the other side has
// dealt.
const healthGone = (bar: HpBar | null): number => (bar ? bar.maxHp - bar.hp : 0);

// The damage each side has dealt in the fight under way. The game's total for the opponent
// leaves out the poison the player has taken, which the player's own bar counts, so that
// is added. Neither figure goes below the health the other side has lost; that health
// also shows fatigue, which is neither side's doing and is taken back out.
export const damageDealt = (sample: Sample): DamagePace => ({
    enemy : Math.max(sample.totalDamageEnemy + (sample.player?.dots?.poison ?? 0), healthGone(sample.player) - sample.fatigue),
    player: Math.max(sample.totalDamage, healthGone(sample.enemy) - sample.fatigue),
});

const windowSeconds = (readings: Sample[]): null | {first: Sample & {enemy: HpBar; player: HpBar}; last: Sample & {enemy: HpBar; player: HpBar}; seconds: number} => {
    const first = readings.at(0) ?? null;
    const last = readings.at(-1) ?? null;
    if (!isFighting(first) || !isFighting(last) || last.t - first.t < PACE_MIN_MS) {
        return null;
    }
    const seconds = readings.slice(1).reduce((sum, sample, index) => sum + (sample.t - readings[index].t) * sample.speed, 0) / 1000;
    return seconds > 0 ? {first, last, seconds} : null;
};

// The damage each side is dealing a second across those readings, or null while they span
// too little time to say. The seconds are the fight's own: at double speed a second of the
// fight passes in half a second, so the time between two readings counts twice.
export const damagePace = (readings: Sample[]): DamagePace | null => {
    const span = windowSeconds(readings);
    if (!span) {
        return null;
    }
    const perSecond = (before: number, after: number): number => Math.max(0, after - before) / span.seconds;
    const [before, after] = [damageDealt(span.first), damageDealt(span.last)];
    return {enemy: perSecond(before.enemy, after.enemy), player: perSecond(before.player, after.player)};
};

// How fast each side's health is actually moving a second across those readings (signed),
// accounting for shielding, healing, max health gains, status damage and fatigue.
export const healthPace = (readings: Sample[]): DamagePace | null => {
    const span = windowSeconds(readings);
    if (!span) {
        return null;
    }
    return {
        enemy : (span.last.enemy.hp - span.first.enemy.hp) / span.seconds,
        player: (span.last.player.hp - span.first.player.hp) / span.seconds,
    };
};

// While the game's own windows cover a run, such as the one before a fight, a reading comes
// back with no items at all. The items last seen are still the player's.
export const isOutOfSight = (previous: null | Sample, next: null | Sample): previous is Sample => previous !== null && next !== null
    && next.inRun && next.phase === 'between' && next.items.length === 0 && previous.items.length > 0;

export const plainCopies = (items: LiveItem[], item: string): number => items
    .filter((owned) => owned.item === item && owned.stars === 0).length;

// The stars one more plain copy would make, or null when it would not complete a set. The
// game's rule: three plain copies make one star, and two of those make two. A third star
// can be made only once in a run, which cannot be read, so it is never promised.
export const starsFromNextCopy = (items: LiveItem[], item: string): null | number => {
    if (plainCopies(items, item) !== COPIES_FOR_STAR - 1) {
        return null;
    }
    return items.some((owned) => owned.item === item && owned.stars === 1) ? 2 : 1;
};

// How a fight went, in one line.
export const describeFight = (fight: FightRecord): string => {
    const length = plural(Math.max(1, Math.round(fight.durationMs / 1000)), 'second');
    const left = (hp: null | number, maxHp: null | number): null | string => (hp === null || maxHp === null
        ? null
        : `${String(Math.round(percent(Math.max(hp, 0), maxHp)))}% health left`);
    if (fight.result === 'unknown') {
        return `Not seen to the end, after ${length}`;
    }
    const won = fight.result === 'win';
    const margin = won ? left(fight.playerHpEnd, fight.playerMaxHp) : left(fight.enemyHpEnd, fight.enemyMaxHp);
    const outcome = `${won ? 'Won' : 'Lost'} in ${length}`;
    if (margin === null) {
        return outcome;
    }
    return won ? `${outcome} with ${margin}` : `${outcome}, they had ${margin}`;
};

// Who a day's fight was against and how it went: the words, and the opponent's name apart
// from them when it is known. Null for a day with no fight on record. The last fight
// speaks for a day that had more than one.
export const describeDayFight = (fights: FightRecord[]): null | {opponent: null | string; words: string} => {
    const fight = fights.at(-1);
    if (!fight) {
        return null;
    }
    const verb = {loss: 'Lost to', unknown: 'Fought', win: 'Beat'}[fight.result];
    return {opponent: fight.enemyName, words: fight.enemyName === null ? `${verb} an opponent` : verb};
};

const BAR_PARTS: readonly {color: string; key: string; label: string}[] = [
    {color: 'oklch(0.72 0.17 50)', key: 'damageLog', label: 'Damage'},
    {color: 'oklch(0.64 0.21 25)', key: 'bleedDamageLog', label: 'Bleed damage'},
    {color: 'var(--violet)', key: 'shockDmgLog', label: 'Shock damage'},
    {color: 'oklch(0.86 0.05 70)', key: ARTILLERY_COUNTER, label: 'Artillery'},
    {color: 'var(--chart-1)', key: 'shieldLog', label: 'Shield'},
    {color: 'var(--gold)', key: 'healLog', label: 'Healing'},
    {color: 'var(--success)', key: 'maxhpLog', label: 'Max HP gained'},
];

// The colored segments of an item's combat bar, all in health units.
export const barSegments = (counters: Record<string, number>): BarSegment[] => BAR_PARTS
    .flatMap((part) => {
        const value = counters[part.key] ?? 0;
        return value > 0 ? [{...part, value}] : [];
    });

export const barTotal = (counters: Record<string, number>): number => barSegments(counters)
    .reduce((sum, segment) => sum + segment.value, 0);

const DAMAGE_COUNTERS = ['damageLog', 'bleedDamageLog', 'shockDmgLog', ARTILLERY_COUNTER];

// All the damage in an item's bar: its own hits, its bleed and shock, and its artillery bolts.
export const itemDamage = (counters: Record<string, number>): number => DAMAGE_COUNTERS
    .reduce((sum, name) => sum + (counters[name] ?? 0), 0);

export const dotTotal = (dots?: DotDamage): number => (dots ? dots.bleed + dots.burn + dots.poison + dots.shock : 0);

const ZERO_DOTS: DotDamage = {bleed: 0, burn: 0, poison: 0, shock: 0};

// The status damage a side has dealt that none of its items is credited with. The game logs
// bleed on the items that caused it, but only some of the shock, and no burn or poison.
export const uncreditedDots = (items: {counters: Record<string, number>}[], dots: DotDamage = ZERO_DOTS): DotDamage => {
    const left = (dealt: number, counter: string): number => Math.max(0, dealt - items.reduce((sum, item) => sum + (item.counters[counter] ?? 0), 0));
    return {...dots, bleed: left(dots.bleed, 'bleedDamageLog'), shock: left(dots.shock, 'shockDmgLog')};
};

export const mergeDots = (held: DotDamage, next?: DotDamage): DotDamage => ({
    bleed : Math.max(held.bleed, next?.bleed ?? 0),
    burn  : Math.max(held.burn, next?.burn ?? 0),
    poison: Math.max(held.poison, next?.poison ?? 0),
    shock : Math.max(held.shock, next?.shock ?? 0),
});

const isNewFight = (previous: null | Sample, next: Sample): boolean => previous !== null
    && (previous.day !== next.day
        || previous.enemyName !== next.enemyName
        || (previous.phase !== 'combat' && next.phase === 'combat'));

export const fightDots = (
    held: {enemy: DotDamage; player: DotDamage},
    previous: null | Sample,
    next: null | Sample
): {enemy: DotDamage; player: DotDamage} => {
    if (!next?.inRun || (next.phase !== 'combat' && !next.items.some((item) => item.team !== 1))) {
        return {enemy: ZERO_DOTS, player: ZERO_DOTS};
    }
    if (isNewFight(previous, next)) {
        return {enemy: mergeDots(ZERO_DOTS, next.enemy?.dots), player: mergeDots(ZERO_DOTS, next.player?.dots)};
    }
    return {
        enemy : mergeDots(held.enemy, next.enemy?.dots),
        player: mergeDots(held.player, next.player?.dots),
    };
};

// Holds the fight's peak fatigue while the opponent's tower is still on screen after
// incombat flips off, so fatigue does not vanish and get dumped into "Other damage". The
// hits that landed after the last reading in combat are added as the fight ends.
export const fightFatigue = (held: number, previous: null | Sample, next: null | Sample): number => {
    if (!next?.inRun || (next.phase !== 'combat' && !next.items.some((item) => item.team !== 1))) {
        return 0;
    }
    if (isNewFight(previous, next)) {
        return next.fatigue;
    }
    const ended = previous?.phase === 'combat' && next.phase !== 'combat';
    return Math.max(held, next.fatigue, ended ? fatigueAtEnd(held, previous, next) : 0);
};

// The damage each item's artillery bolts have done in the fight, by instance id. The highest
// figure seen stands while the fight is on screen. The totals can still move in the first
// reading after combat; later ones are left alone, as the game clears its counters then.
export const fightBolts = (held: ReadonlyMap<number, number>, previous: null | Sample, next: null | Sample): ReadonlyMap<number, number> => {
    if (!next?.inRun || (next.phase !== 'combat' && !next.items.some((item) => item.team !== 1))) {
        return new Map();
    }
    const known = isNewFight(previous, next) ? new Map<number, number>() : held;
    if (next.phase !== 'combat' && previous?.phase !== 'combat') {
        return known;
    }
    const credited = creditBolts(next.items, artilleryShooters(next), {
        enemyDots       : next.enemy?.dots,
        playerDots      : next.player?.dots,
        totalDamage     : next.totalDamage,
        totalDamageEnemy: next.totalDamageEnemy,
    });
    return new Map(credited
        .map(({counters, id}): [number, number] => [id, Math.max(known.get(id) ?? 0, counters[ARTILLERY_COUNTER] ?? 0)])
        .filter(([, bolts]) => bolts > 0));
};

// What is on record for the run, followed by what has happened since it was last read.
export const joinEvents = (stored: RunEvent[], live: RunEvent[]): RunEvent[] => {
    const last = stored.at(-1)?.t ?? 0;
    return [...stored, ...live.filter((event) => event.t > last)];
};

// Day -> lives lost on it, for the days that cost any. A day's loss shows at the latest in
// the first reading of the next day.
export const livesLost = (points: GoldPoint[]): Map<number, number> => {
    const days = [...Map.groupBy(points, (point) => point.day)];
    return new Map(days
        .map(([day, readings], index): [number, number] => [day, readings[0].lives - (days.at(index + 1)?.[1][0] ?? readings[readings.length - 1]).lives])
        .filter(([, lost]) => lost > 0));
};


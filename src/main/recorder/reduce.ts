import type {DotDamage, EncounterCharacter, EncounterChoice, EncounterSkill, FightItem, FightPace, FightRecord, FightResult, HpBar, LiveItem, Opponent, RunEvent, RunEventType, Sample, ShopOffer} from '../../shared/live';
import type {RunMode, SnapshotItem} from '../../shared/types';

import {artilleryShooters, creditBolts} from '../../shared/artillery';
import {characterSkills} from '../../shared/encounters';
import {fatigueAtEnd} from '../../shared/fatigue';
import {ITEM_STATS} from '../../shared/live';
import {statsBeforeCombat} from '../../shared/opponent';
import {WIN_TROPHIES} from '../../shared/types';

// Turns the stream of readings into the records worth keeping. It does no I/O and keeps
// all of its state in plain data, so a sequence of samples always produces the same actions.

export type Action =
    | {blob: string; kind: 'match'}
    | {day: number; kind: 'endless'; packs: string[]; t: number}
    | {day: number; kind: 'left'; t: number}
    | {end: RunEnd; kind: 'end'}
    | {event: RunEvent; kind: 'event'}
    | {fight: FightRecord; kind: 'fight'}
    | {kind: 'progress'; progress: RunProgress}
    | {kind: 'rating'; rating: number}
    | {kind: 'result'; result: FightResult; startedAt: number}
    | {kind: 'snapshot'; snapshot: RunSnapshot}
    | {kind: 'start'; start: RunStart}
    | {kind: 'startRating'; rating: number};

export interface RecorderState {
    // True from the end screen until the game is back at the menu, so the finished run
    // is not picked up again as a new one.
    ended        : boolean;
    endedDay     : null | number;
    endedLives   : null | number;
    // Rating last recorded after the run ended; catches the async server update on the end screen.
    endedRating  : null | number;
    endedTrophies: null | number;
    // True while a run that is decided is played on. Its days are recorded as part of it,
    // and what it was decided on is left as it stood.
    endless      : boolean;
    lastMatch    : null | string;
    // When the game was last seen to drop out of a run that is still being recorded.
    outSince     : null | number;
    // The run as it was decided, kept while its end screen is up in case it is played on.
    over         : ActiveRun | null;
    run          : ActiveRun | null;
}

export interface Reduced {
    actions: Action[];
    state  : RecorderState;
}

export interface RunEnd extends RunProgress {
    complete: boolean;
    conceded: boolean;
    endedAt : number;
    rating  : null | number;
}

export interface RunProgress {
    avgEnemyRating: null | number;
    day           : number;
    // Gold moved since the last report, not since the run began. Whoever stores it adds it
    // up, so the totals survive the recorder being restarted part-way through a run.
    goldGained: number;
    goldSpent : number;
    income    : null | number;
    level     : null | number;
    lives     : number;
    maxHp     : null | number;
    // The perk can change during a run.
    perk      : null | string;
    trophies  : number;
}

export interface RunSnapshot {
    data : SnapshotData;
    day  : number;
    gold : number;
    phase: string;
    t    : number;
}

export interface RunStart {
    day      : number;
    mode     : RunMode;
    packs    : string[];
    perk     : null | string;
    rating   : null | number;
    startedAt: number;
    trophies : number;
}

// The player's standing between combats is kept from decision 45 on; a snapshot stored
// before that has none of the optional fields.
export interface SnapshotData {
    income?  : null | number;
    items    : SnapshotItem[];
    level?   : null | number;
    lives    : number;
    luck?    : null | number;
    maxHp?   : null | number;
    offers   : ShopOffer[];
    rolls    : null | number;
    trophies?: number;
    xp?      : null | number;
    xpMax?   : null | number;
}

interface ActiveFight {
    day             : number;
    endedAt         : null | number;
    enemy           : HpBar | null;
    enemyDots       : DotDamage;
    enemyName       : null | string;
    fatigue         : number;
    fightMs         : number;
    items           : FightItem[];
    livesBefore     : number;
    // The opponent as the game's record has them, once a reading in the fight carried it.
    opponent?       : Opponent;
    pace            : FightPace[];
    player          : HpBar | null;
    playerDots      : DotDamage;
    startedAt       : number;
    totalDamage     : number;
    totalDamageEnemy: number;
    trophiesBefore  : number;
}

interface ActiveRun {
    // The choices a chest or present is offering, until one is taken.
    choosing    : Choosing | null;
    // The character that left while others it was offered with still stood: the one chosen.
    chosen      : EncounterCharacter | null;
    // When obj_concede was last seen during this run, or null if not recently seen.
    concedeSeenAt: null | number;
    dayChangedAt : number;
    // The encounter skills and characters already recorded, by instance id.
    encountered : number[];
    fight       : ActiveFight | null;
    // The offers already recorded as frozen, by instance id.
    frozen      : number[];
    goldGained  : number;
    goldSpent   : number;
    // The level or potion that max health gained just now is put down to.
    healthCause : HealthCause | null;
    // The last fight on record, when its result had to be told from the health bars. Lives
    // or trophies that move before the day is over still settle it.
    judged      : Judged | null;
    last        : InRun;
    // The encounter characters seen since the last encounter was recorded.
    met         : EncounterCharacter[];
    // When those characters were first found all gone with no skills in their place.
    metGoneAt   : null | number;
    offered     : number[];
    pendingGains: PendingGain[];
    // The presents bought today and not yet opened, oldest first.
    presents    : {item: string; name: string}[];
    // When the last reroll was recorded.
    rerolledAt  : number;
    // The player's items as last read outside a fight, which is how they go into the next.
    rested      : LiveItem[];
    signature   : string;
    // An item that left in the shop as gold fell, with nothing bought to show for it yet:
    // the half of a swap that is seen first.
    swapping    : null | Swapping;
}

// A chest's or a present's choices while they are on screen, and until the one taken shows.
interface Choosing {
    // When they were first found gone with nothing taken to show for it yet.
    goneAt : null | number;
    // What the player owned and held as the choices appeared, by instance id.
    had    : number[];
    options: ShopOffer[];
    stars  : Record<string, number>;
}

interface HealthCause {
    at  : number;
    item: null | string;
    name: string;
}

// A sample taken during a run, with the values a run cannot do without.
type InRun = Sample & {day: number; gold: number; lives: number; trophies: number};

interface Judged {
    day           : number;
    livesBefore   : number;
    result        : FightResult;
    startedAt     : number;
    trophiesBefore: number;
}

interface PendingGain {
    id   : number;
    since: number;
}

interface Purchase {
    item : string;
    name : string;
    price: number;
}

interface Swapping {
    gold : number;
    lost : LiveItem;
    since: number;
}

const PLAYER = 1;
// A new item has to stay this long before it counts. Opponent items show up on the
// player's side for a moment while a fight is being set up.
const GAIN_CONFIRM_MS = 2000;
// Income lands a moment after the day counter moves.
const INCOME_WINDOW_MS = 3000;
// Lives and trophies move when the game shows the result, which it was seen to do from 1.7
// to 13.6 s after a fight. Past this the health bars speak for it.
const RESULT_WAIT_MS = 15_000;
// This many offers changing together is a reroll, not one item being bought or picked.
const SWAP_SIZE = 3;
// How long the game has to be out of a run before the run counts as left.
const LEFT_RUN_MS = 3000;
// A present is bought off the shelf and is then nowhere among the player's items until its
// choices come up, so the ones bought and not yet opened are kept count of.
const PRESENT = /present/i;
// A treasure chest is held like any item and, opened, turns into what was in it.
const CHEST = /chest/i;
// Max health can move a reading after the level or the potion that raised it shows.
const HEALTH_CAUSE_MS = 2000;
// A ranked run takes this much rating as it starts and gives it back with the run's result.
// A rating read once the run is under way is that much below what the player came in with.
// The stake can come off some readings after the run shows, and is then seen to.
const RANKED_STAKE = 100;
// If obj_concede was seen within this long before a run closes, the run was conceded.
const CONCEDE_WINDOW_MS = 10_000;
// A skill can be taken before a reading has seen it. Characters gone this long with no
// skill read since are an encounter that went that way.
const ENCOUNTER_WAIT_MS = 2000;
// A shop item dropped onto an occupied slot sells what was there at once, and the gold for
// both moves then. The item bought was seen to show 0.3 to 0.7 s later.
const SWAP_SETTLE_MS = 1000;
// What was taken from a set of choices was seen to show up to 0.7 s after they went.
const CHOICE_SETTLE_MS = 1000;
// A counted reroll and its new offers can show up one reading apart.
const REROLL_SETTLE_MS = 1000;

export const initialState: RecorderState = {
    ended        : false,
    endedDay     : null,
    endedLives   : null,
    endedRating  : null,
    endedTrophies: null,
    endless      : false,
    lastMatch    : null,
    outSince     : null,
    over         : null,
    run          : null,
};

const isInRun = (sample: Sample): sample is InRun => sample.inRun
    && sample.day !== null && sample.gold !== null && sample.lives !== null && sample.trophies !== null;

const owned = (sample: Sample): LiveItem[] => sample.items.filter((item) => item.team === PLAYER);

const avgEnemyRatingOf = (total: null | number, day: number): null | number => (total !== null && total > 0 && day > 0
    ? Math.round(total / day)
    : null);

const progressOf = (run: ActiveRun, sample: InRun): RunProgress => ({
    avgEnemyRating: avgEnemyRatingOf(sample.totalEnemyRating, sample.day),
    day           : sample.day,
    goldGained    : run.goldGained,
    goldSpent     : run.goldSpent,
    income        : sample.income,
    level         : sample.level,
    lives         : sample.lives,
    maxHp         : sample.maxHp,
    perk          : sample.perk,
    trophies      : sample.trophies,
});

const typesOf = (item: LiveItem): string => (item.addedTypes ?? []).join('+');

// What makes one moment of a run different from the last, outside of a fight. A fight is
// a single moment here: its changes are kept in the fight record instead.
const signatureOf = (sample: InRun): string => {
    if (sample.phase === 'combat') {
        return `combat|${String(sample.day)}`;
    }
    const items = owned(sample).map((item) => `${String(item.id)}:${String(item.slot)}:${String(item.stars)}:${typesOf(item)}`).join(',');
    const offers = sample.offers.map((offer) => String(offer.id)).join(',');
    return [sample.phase, sample.day, sample.gold, sample.lives, sample.trophies, items, offers].join('|');
};

const snapshotOf = (sample: InRun): RunSnapshot => ({
    data: {
        income  : sample.income,
        items   : owned(sample).map(({addedTypes, id, item, slot, stars}) => ({addedTypes, id, item, slot, stars})),
        level   : sample.level,
        lives   : sample.lives,
        luck    : sample.luck,
        maxHp   : sample.maxHp,
        offers  : sample.offers,
        rolls   : sample.reroll?.rolls ?? null,
        trophies: sample.trophies,
        xp      : sample.xp,
        xpMax   : sample.xpMax,
    },
    day  : sample.day,
    gold : sample.gold,
    phase: sample.phase,
    t    : sample.t,
});

// An item's stats before the fight are the ones it rested at, so that what it gains as
// combat starts counts. One not seen until the fight has only its first reading in it.
const toFightItem = ({addedTypes, counters, id, item, lasting, name, slot, stars, stats, team}: LiveItem, rested: LiveItem[]): FightItem => {
    const earlier = rested.find((candidate) => candidate.id === id);
    const beforeLasting = team === 1 ? earlier?.lasting ?? lasting : undefined;
    return {
        addedTypes,
        before: earlier?.stats ?? stats,
        ...beforeLasting ? {beforeLasting} : {},
        counters,
        id,
        item,
        lasting,
        name,
        slot,
        stars,
        stats,
        team,
    };
};

// Counters only grow during a fight and reset shortly after it, so the highest value seen wins.
const mergeCounters = (known: FightItem[], current: LiveItem[], addNew: boolean, rested: LiveItem[] = []): FightItem[] => {
    const byId = new Map(known.map((item) => [item.id, item]));
    for (const item of current) {
        const existing = byId.get(item.id);
        if (existing) {
            // A counter missing from this reading keeps the value it had.
            const raised = Object.entries(item.counters)
                .map(([name, value]): [string, number] => [name, Math.max(value, existing.counters[name] ?? 0)]);
            // Once the fight is over the game puts some stats back, so the last reading in it stands.
            byId.set(item.id, {
                ...existing,
                addedTypes: addNew ? item.addedTypes : existing.addedTypes,
                counters  : {...existing.counters, ...Object.fromEntries(raised)},
                lasting   : addNew ? item.lasting : existing.lasting,
                stats     : addNew ? item.stats : existing.stats,
            });
        } else if (addNew) {
            byId.set(item.id, toFightItem(item, rested));
        }
    }
    return [...byId.values()];
};

// The result as lives and trophies give it, or null while neither has moved.
const resultByScore = ({livesBefore, trophiesBefore}: {livesBefore: number; trophiesBefore: number}, sample: InRun): FightResult | null => {
    if (sample.trophies > trophiesBefore) {
        return 'win';
    }
    return sample.lives < livesBefore ? 'loss' : null;
};

// The result as the health bars give it. When both sides fall, as fatigue leaves them, the
// player wins: all ten such fights on record brought a trophy and cost no life.
const resultByHp = (fight: ActiveFight): FightResult => {
    if (fight.enemy && fight.enemy.hp <= 0) {
        return 'win';
    }
    return fight.player && fight.player.hp <= 0 ? 'loss' : 'unknown';
};

const ZERO_DOTS: DotDamage = {bleed: 0, burn: 0, poison: 0, shock: 0};

// Sample cumulative combat damage at most once per second of combat-clock time.
const PACE_STEP_MS = 1000;

const healthGone = (bar: HpBar | null): number => (bar ? Math.max(0, bar.maxHp - bar.hp) : 0);

const appendPace = (
    pace: FightPace[],
    ms: number,
    totalDamage: number,
    totalDamageEnemy: number,
    player: HpBar | null,
    enemy: HpBar | null,
    playerDots: DotDamage,
    fatigue: number,
    final: boolean
): FightPace[] => {
    if (ms < PACE_STEP_MS) {
        return pace;
    }
    const last = pace.at(-1);
    if (!final && last && ms - last.ms < PACE_STEP_MS) {
        return pace;
    }
    const dealt = Math.max(last?.dealt ?? 0, totalDamage, healthGone(enemy) - fatigue);
    const taken = Math.max(last?.taken ?? 0, totalDamageEnemy + playerDots.poison, healthGone(player) - fatigue);
    const point: FightPace = {
        dealt,
        ...enemy && enemy.maxHp > 0 ? {enemyHp: Math.max(0, enemy.hp)} : {},
        ms,
        ...player ? {playerHp: Math.max(0, player.hp)} : {},
        taken,
    };
    if (last && last.ms === ms) {
        return [...pace.slice(0, -1), point];
    }
    return [...pace, point];
};

const mergeDots = (held: DotDamage, next?: DotDamage): DotDamage => ({
    bleed : Math.max(held.bleed, next?.bleed ?? 0),
    burn  : Math.max(held.burn, next?.burn ?? 0),
    poison: Math.max(held.poison, next?.poison ?? 0),
    shock : Math.max(held.shock, next?.shock ?? 0),
});

const toRecord = (fight: ActiveFight, result: FightResult, endedAt: number): FightRecord => ({
    day             : fight.day,
    durationMs      : endedAt - fight.startedAt,
    enemyDots       : fight.enemyDots,
    enemyHpEnd      : fight.enemy?.hp ?? null,
    enemyMaxHp      : fight.enemy?.maxHp ?? null,
    enemyName       : fight.enemyName,
    fatigue         : fight.fatigue,
    fightMs         : fight.fightMs,
    items           : fight.items.map((item) => ({...item, before: statsBeforeCombat(item.before, item, fight.opponent)})),
    opponent        : fight.opponent,
    ...fight.pace.length > 0 ? {pace: fight.pace} : {},
    playerDots      : fight.playerDots,
    playerHpEnd     : fight.player?.hp ?? null,
    playerMaxHp     : fight.player?.maxHp ?? null,
    result,
    startedAt       : fight.startedAt,
    totalDamage     : fight.totalDamage,
    totalDamageEnemy: fight.totalDamageEnemy,
});

// The bar right after combat can still show the last blow. Once it has refilled for the
// next day it reads higher than it did in the fight, and is ignored.
const lastBlow = (during: HpBar | null, after: HpBar | null): HpBar | null => (after && (!during || after.hp < during.hp) ? after : during);

const stepFight = (run: ActiveRun, sample: InRun): {fight: ActiveFight | null; judged: Judged | null; record: FightRecord | null} => {
    const previous = run.fight;
    if (sample.phase === 'combat') {
        const fight = previous ?? {
            day             : sample.day,
            endedAt         : null,
            enemy           : null,
            enemyDots       : ZERO_DOTS,
            enemyName       : null,
            fatigue         : 0,
            fightMs         : 0,
            items           : [],
            livesBefore     : run.last.lives,
            pace            : [],
            player          : null,
            playerDots      : ZERO_DOTS,
            startedAt       : sample.t,
            totalDamage     : 0,
            totalDamageEnemy: 0,
            trophiesBefore  : run.last.trophies,
        };
        const enemy = sample.enemy ?? fight.enemy;
        const player = sample.player ?? fight.player;
        const enemyDots = mergeDots(fight.enemyDots, sample.enemy?.dots);
        const playerDots = mergeDots(fight.playerDots, sample.player?.dots);
        const fatigue = Math.max(fight.fatigue, sample.fatigue);
        // The fight's own clock runs with the game's speed.
        const fightMs = fight.fightMs + (previous ? (sample.t - run.last.t) * sample.speed : 0);
        const totalDamage = Math.max(fight.totalDamage, sample.totalDamage);
        const totalDamageEnemy = Math.max(fight.totalDamageEnemy, sample.totalDamageEnemy);
        return {
            fight: {
                ...fight,
                endedAt  : null,
                enemy,
                enemyDots,
                enemyName: sample.enemyName ?? fight.enemyName,
                fatigue,
                fightMs,
                items    : creditBolts(
                    mergeCounters(fight.items, sample.items, true, run.rested),
                    artilleryShooters(sample),
                    {enemyDots, playerDots, totalDamage, totalDamageEnemy}
                ),
                opponent: sample.opponent ?? fight.opponent,
                pace    : appendPace(fight.pace, fightMs, totalDamage, totalDamageEnemy, player, enemy, playerDots, fatigue, false),
                player,
                playerDots,
                totalDamage,
                totalDamageEnemy,
            },
            judged: null,
            record: null,
        };
    }
    if (!previous) {
        return {fight: null, judged: null, record: null};
    }

    // The last blow, the last ticks of status damage and the final totals can land just after
    // combat ends. They are cleared a couple of seconds later, so the highest value seen is
    // the fight's.
    const justEnded = previous.endedAt === null;
    const endedAt = previous.endedAt ?? sample.t;
    const enemy = justEnded ? lastBlow(previous.enemy, sample.enemy) : previous.enemy;
    const player = justEnded ? lastBlow(previous.player, sample.player) : previous.player;
    const enemyDots = mergeDots(previous.enemyDots, sample.enemy?.dots);
    const playerDots = mergeDots(previous.playerDots, sample.player?.dots);
    // The game's own count goes with the combat, at most a reading later. The hits that
    // landed after the last reading in combat are told from the health both sides lost.
    const fatigue = Math.max(previous.fatigue, sample.fatigue, justEnded ? fatigueAtEnd(previous.fatigue, run.last, sample) : 0);
    const totalDamage = Math.max(previous.totalDamage, sample.totalDamage);
    const totalDamageEnemy = Math.max(previous.totalDamageEnemy, sample.totalDamageEnemy);
    const fight = {
        ...previous,
        endedAt,
        enemy,
        enemyDots,
        fatigue,
        items: creditBolts(
            mergeCounters(previous.items, sample.items, false),
            artilleryShooters(sample),
            {enemyDots, playerDots, totalDamage, totalDamageEnemy}
        ),
        pace: justEnded
            ? appendPace(previous.pace, previous.fightMs, totalDamage, totalDamageEnemy, player, enemy, playerDots, fatigue, true)
            : previous.pace,
        player,
        playerDots,
        totalDamage,
        totalDamageEnemy,
    };
    const decided = resultByScore(fight, sample);
    const timedOut = sample.t - endedAt > RESULT_WAIT_MS || sample.day !== fight.day;
    if (decided === null && !timedOut) {
        return {fight, judged: null, record: null};
    }
    const result = decided ?? resultByHp(fight);
    const {day, livesBefore, startedAt, trophiesBefore} = fight;
    return {
        fight : null,
        judged: decided === null && sample.day === day ? {day, livesBefore, result, startedAt, trophiesBefore} : null,
        record: toRecord(fight, result, endedAt),
    };
};

// The character these skills belong to: of those seen lately, the one that offers the most
// of them by name. The readings do not link a skill to its character any other way.
const characterOf = (skills: EncounterSkill[], characters: EncounterCharacter[]): null | string => {
    const names = skills.map((skill) => skill.name);
    const shared = (character: EncounterCharacter): number => character.skills.filter((name) => names.includes(name)).length;
    return characters.filter((character) => shared(character) > 0).sort((a, b) => shared(b) - shared(a)).at(0)?.name ?? null;
};

// What was bought in one reading, given the gold that left with it. A purchase takes its
// offer off the shelf in the same moment, whether it is an item or a potion that is used
// on the spot. The newly arrived item is the fallback, for when the offer lingers.
const purchasesOf = (spent: number, leaving: ShopOffer[], arrived: LiveItem[], onOffer: Set<string>, replacing: boolean): Purchase[] => {
    // Dropping a shop item onto an occupied slot buys it and sells what was there in one
    // move, so only the difference in gold shows. The purchase is at the listed price.
    const swappedIn = leaving.filter((offer) => arrived.some((item) => item.item === offer.item));
    if (replacing && swappedIn.length === 1 && leaving.length < SWAP_SIZE) {
        return swappedIn;
    }
    if (spent <= 0) {
        return [];
    }
    const exact = leaving.find((offer) => offer.price === spent);
    if (exact) {
        return [exact];
    }
    if (leaving.length > 0 && leaving.reduce((sum, offer) => sum + offer.price, 0) === spent) {
        return leaving;
    }
    if (leaving.length === 1) {
        return [{...leaving[0], price: spent}];
    }
    return arrived.filter((item) => onOffer.has(item.item)).slice(0, 1).map(({item, name}) => ({item, name, price: spent}));
};

const stepRun = (run: ActiveRun, sample: InRun): {actions: Action[]; run: ActiveRun} => {
    const previous = run.last;
    const actions: Action[] = [];
    const inCombat = sample.phase === 'combat';
    const dayChangedAt = sample.day === previous.day ? run.dayChangedAt : sample.t;
    const goldDelta = sample.gold - previous.gold;
    // The change in gold that no event accounts for yet. Each rule below takes its share.
    let unexplained = goldDelta;

    const emit = (
        type: RunEventType,
        subject: null | {item: null | string; name: string; stars?: number},
        gold: number,
        options: EncounterChoice[] = [],
        more: Pick<RunEvent, 'health' | 'on'> = {}
    ): void => {
        actions.push({
            event: {
                day  : sample.day,
                gold,
                ...more,
                item : subject?.item ?? null,
                name : subject?.name ?? null,
                options,
                stars: subject?.stars ?? 0,
                t    : sample.t,
                type,
            },
            kind: 'event',
        });
    };

    // Takes gold that left, up to a limit, as the cost of something.
    const spend = (limit = Number.POSITIVE_INFINITY): number => {
        const cost = Math.max(Math.min(unexplained, 0), -limit);
        unexplained -= cost;
        return cost;
    };

    const offerIds = new Set(sample.offers.map((offer) => offer.id));
    const previousOfferIds = new Set(previous.offers.map((offer) => offer.id));
    const newOffers = sample.offers.filter((offer) => !run.offered.includes(offer.id));
    const leavingOffers = previous.offers.filter((offer) => !offerIds.has(offer.id));
    const arrivingOffers = sample.offers.filter((offer) => !previousOfferIds.has(offer.id));
    for (const offer of newOffers) {
        emit('offer', offer, 0);
    }

    // Freezing is recorded when it is done: an offer seen unfrozen is now frozen. What a
    // frozen shelf carries over is made anew the next day, unfrozen and under new ids, so
    // it is logged there as a fresh offer and never as a freeze.
    const newlyFrozen = sample.offers.filter((offer) => offer.frozen && !run.frozen.includes(offer.id)
        && previous.offers.some((before) => before.id === offer.id && !before.frozen));
    for (const offer of newlyFrozen) {
        emit('freeze', offer, 0);
    }

    // A reroll swaps the offers out together. The button counts the ones that cost gold;
    // free rerolls leave its counter alone.
    const presses = (sample.reroll?.rolls ?? 0) - (previous.reroll?.rolls ?? sample.reroll?.rolls ?? 0);
    const swapped = previous.phase === 'shop' && sample.phase === 'shop'
        && arrivingOffers.length >= SWAP_SIZE && leavingOffers.length >= SWAP_SIZE;
    const rerolled = presses > 0 || (swapped && sample.t - run.rerolledAt > REROLL_SETTLE_MS);
    if (rerolled) {
        emit('reroll', null, presses > 0 ? spend((previous.reroll?.price ?? 0) * presses) : 0);
    }

    // Experience is bought with gold; reaching the next level is what shows.
    let healthCause = run.healthCause;
    if (sample.level !== null && previous.level !== null && sample.level > previous.level) {
        emit('level', {item: null, name: `level ${String(sample.level)}`}, spend());
        healthCause = {at: sample.t, item: null, name: `level ${String(sample.level)}`};
    }

    // The run's first reading is taken for one made after the stake. A rating that then falls
    // by the stake was read before it, and is itself what the player came in with.
    if (sample.mode === 'ranked' && !sample.endScreen && previous.rating !== null && sample.rating === previous.rating - RANKED_STAKE) {
        actions.push({kind: 'startRating', rating: previous.rating});
    }

    // Potions held in inventory disappear when used. Ignore combat transitions and covered
    // screens (where items are empty too) so we never record a false use.
    if (!inCombat && previous.phase !== 'combat' && (sample.phase === 'shop' || sample.items.length > 0)) {
        const currentPotionIds = new Set(sample.potions.map((potion) => potion.id));
        const used = previous.potions.filter((before) => !currentPotionIds.has(before.id));
        // A potion poured on an item changes that item's stats or types in the reading it is
        // gone from. With one potion used and one item changed, that item is what it was used on.
        const changed = owned(sample).filter((item) => {
            const before = owned(previous).find((earlier) => earlier.id === item.id);
            return before !== undefined
                && (typesOf(before) !== typesOf(item) || ITEM_STATS.some((stat) => (before.stats[stat] ?? 0) !== (item.stats[stat] ?? 0)));
        });
        const on = used.length === 1 && changed.length === 1 ? {item: changed[0].item, name: changed[0].name} : undefined;
        for (const potion of used) {
            emit('use', potion, 0, [], on ? {on} : {});
            healthCause = {at: sample.t, item: potion.item, name: potion.name};
        }
    }

    // Max health gained outside a fight, put down to the level or potion just seen. What
    // items add during a fight is in their own counters, and is left to those.
    const healthGained = inCombat || run.fight || sample.maxHp === null || previous.maxHp === null ? 0 : sample.maxHp - previous.maxHp;
    if (healthGained > 0) {
        emit('health', healthCause && sample.t - healthCause.at <= HEALTH_CAUSE_MS ? healthCause : null, 0, [], {health: healthGained});
    }

    let presents = sample.day === previous.day ? run.presents : [];
    // A chest or a present puts its choices up together and takes them down together once
    // one is taken. The set is recorded once it is down, with what the player then has that
    // they did not have before: a new item or potion, or more stars on an item. That can
    // show a moment late, so a set with nothing taken is held until it does or time is up.
    const sameChoices = run.choosing !== null && sample.rewards.some((offer) => run.choosing?.options.some((option) => option.id === offer.id));
    let heldChoices: Choosing | null = null;
    if (run.choosing && !sameChoices) {
        const {had, options, stars: starsBefore} = run.choosing;
        const gained = [...owned(sample), ...sample.potions].filter((thing) => !had.includes(thing.id)).map((thing) => thing.item);
        const grown = owned(sample).filter((item) => item.stars > (starsBefore[item.item] ?? item.stars)).map((item) => item.item);
        const taken = options.find((option) => gained.includes(option.item)) ?? options.find((option) => grown.includes(option.item));
        const goneAt = run.choosing.goneAt ?? sample.t;
        if (!taken && sample.rewards.length === 0 && sample.t - goneAt < CHOICE_SETTLE_MS) {
            heldChoices = {...run.choosing, goneAt};
        } else {
            // Presents have opened in the order they were bought each time this was watched.
            const [source = null] = presents;
            presents = presents.slice(1);
            emit('choice', source, 0, options.map((option) => ({key: option.item, name: option.name, picked: option === taken, text: null})));
        }
    }
    const begun: Choosing = sameChoices && run.choosing
        ? run.choosing
        : {
            goneAt : null,
            had    : [...owned(previous), ...previous.potions].map((thing) => thing.id),
            options: sample.rewards,
            stars  : Object.fromEntries(owned(previous).map((item) => [item.item, item.stars])),
        };
    const choosing = sample.rewards.length === 0 ? heldChoices : begun;

    const previousOwned = owned(previous);
    const currentOwned = owned(sample);
    const previousIds = new Set(previousOwned.map((item) => item.id));
    const currentIds = new Set(currentOwned.map((item) => item.id));
    const arrived = currentOwned.filter((item) => !previousIds.has(item.id));
    const removed = previousOwned.filter((item) => !currentIds.has(item.id));
    let pendingGains = run.pendingGains;

    // A merge replaces copies of an item with one new item that has more stars. Those
    // copies, and the new item, are told by the upgrade and by nothing else.
    const merges = arrived
        .filter((item) => item.stars > 0)
        .map((item) => ({copies: removed.filter((copy) => copy.item === item.item), item}))
        .filter((merge) => merge.copies.length > 0);
    const accounted = new Set(merges.flatMap((merge) => [merge.item.id, ...merge.copies.map((copy) => copy.id)]));
    const lostNow = removed.filter((item) => !accounted.has(item.id));
    // The item given up in a swap is held until what was bought for it shows, and counts
    // as lost in that reading, so that the two are told as one purchase and one sale.
    const held = run.swapping;
    const lost = held ? [held.lost, ...lostNow] : lostNow;

    const onOffer = new Set([...previous.offers, ...sample.offers].map((offer) => offer.item));
    const spent = sample.phase === 'shop' ? -Math.min(unexplained, 0) : 0;
    const replacing = sample.phase === 'shop' && lost.length === 1;
    const purchases = purchasesOf(spent, swapped ? [] : leavingOffers, arrived, onOffer, replacing);
    presents = [...presents, ...purchases.filter((purchase) => PRESENT.test(purchase.item)).map(({item, name}) => ({item, name}))];
    for (const purchase of purchases) {
        emit('buy', purchase, -purchase.price);
        unexplained += purchase.price;
    }

    // Potions bought into inventory (e.g. from the Potion Market or an encounter shop)
    // leave unexplained gold behind when not already covered by purchasesOf.
    const previousPotionIds = new Set(previous.potions.map((potion) => potion.id));
    const arrivedPotions = sample.potions.filter((potion) => !previousPotionIds.has(potion.id));
    const boughtPotionKeys = purchases.map((purchase) => purchase.item);
    for (const potion of arrivedPotions) {
        const matched = boughtPotionKeys.indexOf(potion.item);
        if (matched !== -1) {
            boughtPotionKeys.splice(matched, 1);
        } else if (!inCombat && unexplained < 0) {
            const cost = spend(potion.price > 0 ? potion.price : undefined);
            if (cost < 0) {
                emit('buy', potion, cost);
            }
        }
    }

    for (const merge of merges) {
        emit('upgrade', merge.item, 0);
    }

    // In the shop a new item is real the moment it shows. Elsewhere it has to stay a while,
    // because opponent items flicker onto the player's side as a fight is set up.
    const boughtKeys = purchases.map((purchase) => purchase.item);
    for (const item of arrived.filter((candidate) => !accounted.has(candidate.id))) {
        const purchase = boughtKeys.indexOf(item.item);
        if (purchase !== -1) {
            boughtKeys.splice(purchase, 1);
        } else if (sample.phase === 'shop') {
            emit('gain', item, 0);
        } else {
            pendingGains = [...pendingGains, {id: item.id, since: sample.t}];
        }
    }

    const waiting = held !== null && sample.phase === 'shop' && purchases.length === 0 && arrived.length === 0
        && lostNow.length === 0 && sample.t - held.since < SWAP_SETTLE_MS;
    if (held && !waiting) {
        unexplained += held.gold;
    }
    // An item gone and gold down in one reading is no sale. It is the first half of a swap.
    const starting = held === null && sample.phase === 'shop' && lost.length === 1 && purchases.length === 0 && arrived.length === 0
        && unexplained < 0 && !pendingGains.some((gain) => gain.id === lost[0].id);
    const swapping = starting ? {gold: unexplained, lost: lost[0], since: sample.t} : (waiting ? held : null);
    if (starting) {
        unexplained = 0;
    }

    for (const item of swapping ? [] : lost) {
        if (pendingGains.some((gain) => gain.id === item.id)) {
            pendingGains = pendingGains.filter((gain) => gain.id !== item.id);
        } else if (CHEST.test(item.item) && arrived.length > 0 && !inCombat) {
            // Opened, not sold: what was in it is what arrived as it went, gold included.
            const gold = Math.max(unexplained, 0);
            emit('choice', item, gold, arrived.map((inside) => ({key: inside.item, name: inside.name, picked: true, text: null})));
            unexplained -= gold;
        } else if (lost.length === 1 && unexplained > 0 && !inCombat) {
            emit('sell', item, unexplained);
            unexplained = 0;
        } else {
            emit('lose', item, 0);
        }
    }

    // An item can also gain a star in place. Outside the shop that can be paid for outright.
    for (const item of currentOwned) {
        const before = previousOwned.find((candidate) => candidate.id === item.id);
        if (before && item.stars > before.stars) {
            emit('upgrade', item, inCombat ? 0 : spend());
        }
    }

    for (const gain of pendingGains.filter((candidate) => sample.t - candidate.since >= GAIN_CONFIRM_MS)) {
        const item = currentOwned.find((candidate) => candidate.id === gain.id);
        if (item) {
            emit('gain', item, 0);
        }
        pendingGains = pendingGains.filter((candidate) => candidate.id !== gain.id);
    }

    // Choosing a character puts their skills on screen, where they stay until one is taken.
    // The chosen character has left the screen by then, so the ones seen before are kept.
    // The ones passed over stand on for a moment after the skills are read.
    const unrecorded = (character: EncounterCharacter): boolean => !run.encountered.includes(character.id);
    const standing = sample.encounter.characters.filter(unrecorded);
    const standingIds = new Set(standing.map((character) => character.id));
    const seenIds = new Set(run.met.map((character) => character.id));
    const met = [...run.met, ...standing.filter((character) => !seenIds.has(character.id))];
    const newSkills = sample.encounter.skills.filter((skill) => !run.encountered.includes(skill.id));
    const left = previous.encounter.characters.filter((character) => unrecorded(character) && !standingIds.has(character.id));
    const chosen = run.chosen && !standingIds.has(run.chosen.id)
        ? run.chosen
        : (standing.length > 0 && left.length === 1 ? left[0] : null);
    const gone = met.length > 0 && standing.length === 0 && sample.encounter.skills.length === 0;
    const metGoneAt = gone ? run.metGoneAt ?? sample.t : null;
    const unread = metGoneAt !== null && sample.t - metGoneAt >= ENCOUNTER_WAIT_MS;
    if (newSkills.length > 0) {
        const character = characterOf(newSkills, met);
        emit(
            'encounter',
            character === null ? null : {item: null, name: character},
            0,
            newSkills.map(({key, name, text}) => ({key, name, picked: false, text}))
        );
    } else if (unread) {
        // The skills came and went unread. What is on record is who was chosen, where that
        // could be seen, with the skills that character offers; their names were only read
        // as a pair, so each goes by its key until it is shown. Failing that, who was offered.
        const taken = met.length === 1 ? met[0] : chosen;
        emit(
            'encounter',
            {item: null, name: taken?.name ?? met.map((character) => character.name).join(' or ')},
            0,
            taken ? characterSkills(taken.key).map((key) => ({key, name: key, picked: false, text: null})) : []
        );
    }
    const encounterRecorded = newSkills.length > 0 || unread;

    // Gold that moves during a fight is left to the fight's own counters.
    if (unexplained !== 0 && !inCombat) {
        const isIncome = unexplained > 0 && dayChangedAt > 0 && sample.t - dayChangedAt <= INCOME_WINDOW_MS;
        emit(isIncome ? 'income' : 'gold', null, unexplained);
    }
    const stepped = stepFight(run, sample);
    if (stepped.record) {
        actions.push({fight: stepped.record, kind: 'fight'});
    }
    // A result told from the health bars is put right if lives or trophies say otherwise
    // after all. They move before the day does, or in the same reading.
    const settled = run.judged && !inCombat ? resultByScore(run.judged, sample) : null;
    if (run.judged && settled !== null && settled !== run.judged.result) {
        actions.push({kind: 'result', result: settled, startedAt: run.judged.startedAt});
    }
    const stillOpen = settled === null && !inCombat && sample.day === run.judged?.day;

    const next: ActiveRun = {
        choosing,
        chosen       : encounterRecorded ? null : chosen,
        concedeSeenAt: sample.conceding ? sample.t : run.concedeSeenAt,
        dayChangedAt,
        encountered  : [...run.encountered, ...newSkills.map((skill) => skill.id), ...(encounterRecorded ? met.map((character) => character.id) : [])],
        fight        : stepped.fight,
        frozen       : [...run.frozen, ...newlyFrozen.map((offer) => offer.id)],
        goldGained   : run.goldGained + Math.max(goldDelta, 0),
        goldSpent    : run.goldSpent + Math.max(-goldDelta, 0),
        healthCause,
        judged       : stepped.record ? stepped.judged : (stillOpen ? run.judged : null),
        last         : sample,
        met          : encounterRecorded ? [] : met,
        metGoneAt    : encounterRecorded ? null : metGoneAt,
        offered      : [...run.offered, ...newOffers.map((offer) => offer.id)],
        pendingGains,
        presents,
        rerolledAt   : rerolled ? sample.t : run.rerolledAt,
        rested       : inCombat || owned(sample).length === 0 ? run.rested : owned(sample),
        signature    : signatureOf(sample),
        swapping,
    };
    if (next.signature === run.signature) {
        return {actions, run: next};
    }
    actions.push({kind: 'snapshot', snapshot: snapshotOf(sample)});
    actions.push({kind: 'progress', progress: progressOf(next, sample)});
    // That report carried the gold moved since the last one, so the tally starts over.
    return {actions, run: {...next, goldGained: 0, goldSpent: 0}};
};

const startRun = (sample: InRun): {actions: Action[]; run: ActiveRun} => {
    const run: ActiveRun = {
        choosing     : null,
        chosen       : null,
        concedeSeenAt: sample.conceding ? sample.t : null,
        dayChangedAt : 0,
        encountered  : [],
        fight        : null,
        frozen       : [],
        goldGained   : 0,
        goldSpent    : 0,
        healthCause  : null,
        judged       : null,
        last         : sample,
        met          : sample.encounter.characters,
        metGoneAt    : null,
        offered      : sample.offers.map((offer) => offer.id),
        pendingGains : [],
        presents     : [],
        rerolledAt   : Number.NEGATIVE_INFINITY,
        rested       : sample.phase === 'combat' ? [] : owned(sample),
        signature    : signatureOf(sample),
        swapping     : null,
    };
    const offers: Action[] = sample.offers.map((offer) => ({
        event: {day: sample.day, gold: 0, item: offer.item, name: offer.name, options: [], stars: 0, t: sample.t, type: 'offer'},
        kind : 'event',
    }));
    return {
        actions: [
            {
                kind : 'start',
                start: {
                    day      : sample.day,
                    mode     : sample.mode,
                    packs    : sample.packs,
                    perk     : sample.perk,
                    rating   : sample.rating === null ? null : sample.rating + (sample.mode === 'ranked' ? RANKED_STAKE : 0),
                    startedAt: sample.t,
                    trophies : sample.trophies,
                },
            },
            ...offers,
            {kind: 'snapshot', snapshot: snapshotOf(sample)},
            {kind: 'progress', progress: progressOf(run, sample)},
        ],
        run,
    };
};

// A fight still waiting on its result as its run is closed, judged by the health bars.
const unsettled = (fight: ActiveFight | null, t: number): Action[] => (fight
    ? [{fight: toRecord(fight, resultByHp(fight), fight.endedAt ?? t), kind: 'fight'}]
    : []);

// A decided run that is played on has its result already. What its endless days add is
// what happened on them: nothing that would move the day, score or gold it was decided on.
const ofEndless = (actions: Action[]): Action[] => actions.filter((action) => !['progress', 'start', 'startRating'].includes(action.kind));

const leaveEndless = (run: ActiveRun, t: number): Action[] => [...unsettled(run.fight, t), {day: run.last.day, kind: 'left', t}];

// As the game leaves a run or shuts down, a reading can say it is in a run and hold nothing
// of one. A real run has its packs from its first moments, before anything happens in it.
const isBlank = ({items, offers, packs, phase}: Sample): boolean => phase === 'between'
    && packs.length === 0 && items.length === 0 && offers.length === 0;

// A run that has really begun has a shop. The day, trophies and lives going back to where
// a run starts is not enough: quitting to the menu does that a moment before the run drops
// out of sight.
const begunAnew = (sample: Sample): boolean => !sample.endScreen && (sample.phase === 'shop' || sample.offers.length > 0);

// Closes the run with its last known numbers. A fight still waiting on its result is
// written out too.
const endRun = (run: ActiveRun, sample: Sample, sawEndScreen: boolean): Action[] => {
    const {concedeSeenAt, fight, last} = run;
    const lives = sample.inRun ? (sample.lives ?? last.lives) : last.lives;
    const trophies = sample.inRun ? (sample.trophies ?? last.trophies) : last.trophies;
    const recentConcede = sample.conceding || (concedeSeenAt !== null && sample.t - concedeSeenAt <= CONCEDE_WINDOW_MS);
    const conceded = trophies < WIN_TROPHIES && (recentConcede || (sawEndScreen && lives > 0));
    return [
        ...unsettled(fight, sample.t),
        {
            end: {
                ...progressOf(run, last),
                complete: sawEndScreen || conceded || lives === 0 || trophies >= WIN_TROPHIES,
                conceded,
                endedAt : sample.t,
                lives,
                rating  : sample.rating,
                trophies,
            },
            kind: 'end',
        },
    ];
};

export const reduce = (state: RecorderState, sample: Sample): Reduced => {
    const matchActions: Action[] = sample.lastMatch !== null && sample.lastMatch !== state.lastMatch
        ? [{blob: sample.lastMatch, kind: 'match'}]
        : [];
    const lastMatch = sample.lastMatch ?? state.lastMatch;

    if (!sample.inRun || isBlank(sample)) {
        // The game drops out of sight for a moment as each fight loads. Only a longer
        // absence means the run was left, and it was left when the absence began.
        const outSince = state.outSince ?? sample.t;
        if (state.run && sample.t - outSince < LEFT_RUN_MS) {
            return {actions: matchActions, state: {...state, lastMatch, outSince}};
        }
        const closing = state.endless ? leaveEndless : (run: ActiveRun, t: number): Action[] => endRun(run, {...sample, inRun: false, t}, false);
        const endActions = state.run ? closing(state.run, outSince) : [];
        return {actions: [...endActions, ...matchActions], state: {...initialState, lastMatch}};
    }
    if (state.endless && state.run) {
        if (!isInRun(sample)) {
            return {actions: matchActions, state: {...state, lastMatch, outSince: null}};
        }
        if (sample.day < state.run.last.day) {
            if (!begunAnew(sample)) {
                return {actions: matchActions, state: {...state, lastMatch, outSince: null}};
            }
            const started = startRun(sample);
            return {
                actions: [...leaveEndless(state.run, sample.t), ...started.actions, ...matchActions],
                state  : {...initialState, lastMatch, run: started.run},
            };
        }
        const stepped = stepRun(state.run, sample);
        return {actions: [...ofEndless(stepped.actions), ...matchActions], state: {...state, lastMatch, outSince: null, run: stepped.run}};
    }
    if (state.ended) {
        const restarted = isInRun(sample) && begunAnew(sample)
            && ((state.endedDay !== null && sample.day < state.endedDay)
                || (state.endedTrophies !== null && sample.trophies < state.endedTrophies)
                || (state.endedLives !== null && sample.lives > state.endedLives));
        // The end screen stays up for as long as a decided run is played on, behind a shop
        // and a combat on each day after the one it was decided on.
        const playedOn = sample.endScreen && isInRun(sample) && state.endedDay !== null && sample.day > state.endedDay
            && (sample.phase === 'shop' || sample.phase === 'combat');
        if (playedOn) {
            const resumed = state.over ? stepRun(state.over, sample) : startRun(sample);
            return {
                actions: [{day: sample.day, kind: 'endless', packs: sample.packs, t: sample.t}, ...ofEndless(resumed.actions), ...matchActions],
                state  : {...initialState, endless: true, lastMatch, run: resumed.run},
            };
        }
        if (!restarted) {
            if (sample.endScreen && sample.rating !== null && sample.rating !== state.endedRating) {
                return {
                    actions: [{kind: 'rating', rating: sample.rating}, ...matchActions],
                    state  : {...state, endedRating: sample.rating, lastMatch, outSince: null},
                };
            }
            return {actions: matchActions, state: {...state, lastMatch, outSince: null}};
        }
    }
    if (!isInRun(sample)) {
        return {actions: matchActions, state: {...state, lastMatch, outSince: null}};
    }
    // Coming in on the end screen: that run is over and none of it was seen, so there is
    // nothing to record but the game's own record of it.
    if (!state.run && sample.endScreen) {
        return {
            actions: matchActions,
            state  : {
                ended        : true,
                endedDay     : sample.day,
                endedLives   : sample.lives,
                endedRating  : sample.rating,
                endedTrophies: sample.trophies,
                endless      : false,
                lastMatch,
                outSince     : null,
                over         : null,
                run          : null,
            },
        };
    }

    // The day and the trophies never go down within a run. If they have, the old run was
    // left and another begun without the game being seen outside a run in between.
    if (state.run && (sample.day < state.run.last.day || sample.trophies < state.run.last.trophies)) {
        const started = startRun(sample);
        return {
            actions: [...endRun(state.run, {...sample, inRun: false}, false), ...started.actions, ...matchActions],
            state  : {...initialState, lastMatch, run: started.run},
        };
    }

    const stepped = state.run ? stepRun(state.run, sample) : startRun(sample);
    if (sample.endScreen) {
        return {
            actions: [...stepped.actions, ...endRun(stepped.run, sample, true), ...matchActions],
            state  : {
                ended        : true,
                endedDay     : sample.day,
                endedLives   : sample.lives,
                endedRating  : sample.rating,
                endedTrophies: sample.trophies,
                endless      : false,
                lastMatch,
                outSince     : null,
                // Its last fight is written out with the run, so it is not carried on.
                over         : {...stepped.run, fight: null, judged: null},
                run          : null,
            },
        };
    }
    return {actions: [...stepped.actions, ...matchActions], state: {...initialState, lastMatch, run: stepped.run}};
};

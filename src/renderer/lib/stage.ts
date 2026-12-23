import type {FightRecord, HpBar, LiveItem, RunEvent, Sample} from '../../shared/live';
import type {GoldPoint} from '../../shared/types';

import {percent, plural} from './format';

// Works out what the Live page says beyond the figures the game gives it.

export interface HealthPace {
    // Health lost each second. Negative while more is healed than lost.
    enemy : number;
    player: number;
}

// Long enough to even out single hits, short enough to follow the turn of a fight.
const PACE_WINDOW_MS = 3000;
const PACE_MIN_MS = 1000;
const COPIES_FOR_STAR = 3;

const isFighting = (sample: null | Sample): sample is Sample & {enemy: HpBar; player: HpBar} => sample?.phase === 'combat'
    && sample.enemy !== null && sample.player !== null;

// The readings of the fight under way that are recent enough to tell its pace from.
export const recentReadings = (readings: Sample[], next: null | Sample): Sample[] => (isFighting(next)
    ? [...readings.filter((sample) => sample.day === next.day && sample.enemyName === next.enemyName && next.t - sample.t <= PACE_WINDOW_MS), next]
    : []);

// How fast each side is losing health across those readings, or null while they span too
// little time to say.
export const healthPace = (readings: Sample[]): HealthPace | null => {
    const first = readings.at(0) ?? null;
    const last = readings.at(-1) ?? null;
    if (!isFighting(first) || !isFighting(last) || last.t - first.t < PACE_MIN_MS) {
        return null;
    }
    const seconds = (last.t - first.t) / 1000;
    return {
        enemy : (first.enemy.hp - last.enemy.hp) / seconds,
        player: (first.player.hp - last.player.hp) / seconds,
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

// One of each item that the next copy would give a star, in the order they are held.
export const oneCopyAway = (items: LiveItem[]): {item: LiveItem; makes: number}[] => [...new Set(items.map((owned) => owned.item))]
    .flatMap((key) => {
        const makes = starsFromNextCopy(items, key);
        const best = items.filter((owned) => owned.item === key).toSorted((a, b) => b.stars - a.stars)[0];
        return makes === null ? [] : [{item: best, makes}];
    });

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

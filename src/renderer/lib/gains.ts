import type {LiveItem, Neighbour, Opponent} from '../../shared/live';

import {ITEM_STATS} from '../../shared/live';
import {statsBeforeCombat} from '../../shared/opponent';

// What an item's stats have changed by. The game keeps no tally of what an item gave to
// another; it changes the stat on the item that received it. So what a supporting item
// such as Dream Catcher has done is read off the neighbour it acts on.

export interface Gain {
    from : number;
    // True for a change the item keeps after the fight, false for one that lasts only for
    // the fight. Missing when the record does not say which it was.
    kept?: boolean;
    stat : string;
    to   : number;
}

export interface NeighbourGain {
    gains    : Gain[];
    neighbour: LiveItem;
    where    : Neighbour;
}

// The whole of what one stat has changed by, with what makes it up: first what the item
// keeps, then what it has for this fight only.
export interface StatGain {
    from : number;
    parts: Gain[];
    stat : string;
    to   : number;
}

type Stats = Record<string, number>;

const TOWER_WIDTH = 2;
const TOWER_SLOTS = 6;
// A stat is stored as a fraction, and cooldowns shrink by a twentieth at a time.
const NOTICEABLE = 0.005;

// Which stats each neighbour-buffing item actually grants. Items that only watch or
// trigger a neighbour (such as Diamond Axe) also carry a buff arrow in the game, so
// only stats listed here are credited to the item.
const GIVEN_STATS: Partial<Record<string, readonly string[]>> = {
    arcaneOrb      : ['poison', 'burn', 'bleed', 'shock'],
    draconicSpear  : ['crit'],
    dreamCatcher   : ['cooldown'],
    elvishOrb      : ['multicast'],
    fairyOrb       : ['cooldown'],
    fireOrb        : ['burn'],
    howToGrow      : ['damage'],
    lostFragment   : ['multicast'],
    maceStudy      : ['multicast'],
    modernArchery  : ['multicast'],
    naturesCall    : ['multicast'],
    rechargeRod    : ['charges'],
    spyglass       : ['crit'],
    swordTechniques: ['damage', 'crit'],
    thePyramid     : ['poison', 'burn', 'bleed', 'shock'],
    warhorn        : ['damage'],
    wrench         : ['multicast'],
};

// Stats omitted from gain chips. Vampire items inherently carry lifesteal and flip
// lifestealTemp from 0 to 1 during their first combat, so it is noise rather than a gain.
const IGNORED_STATS = new Set(['lifesteal']);
const TRACKED_STATS = ITEM_STATS.filter((stat) => !IGNORED_STATS.has(stat));

// The stats that differ between two readings of an item, in the game's usual order.
export const gainsBetween = (from: Stats, to: Stats): Gain[] => TRACKED_STATS
    .filter((stat) => stat in from && stat in to && Math.abs(to[stat] - from[stat]) >= NOTICEABLE)
    .map((stat) => ({from: from[stat], stat, to: to[stat]}));

// What a fight has changed on an item since the stats it had before, told apart: what it
// keeps, such as Nightfall's damage, and what it has only for the fight, such as the
// damage a Warhorn hands out. Charges count down as an item fires, which is no gain.
// When beforeLasting is known, a pre-fight temporary bonus (such as a Shield Slot's +25
// in shieldTemp) is subtracted from the permanent delta instead of appearing as a fake
// permanent loss cancelled by a temporary gain.
export const gainsInFight = (before: Stats, after: {lasting?: Stats; stats: Stats}, beforeLasting?: Stats): Gain[] => {
    const {lasting, stats} = after;
    if (!lasting) {
        return gainsBetween(before, stats);
    }
    return TRACKED_STATS.filter((stat) => stat in before && stat in stats && stat in lasting).flatMap((stat): Gain[] => {
        if (beforeLasting && stat in beforeLasting) {
            const keptDelta = lasting[stat] - beforeLasting[stat];
            const split = before[stat] + keptDelta;
            const kept = {from: before[stat], kept: true, stat, to: split};
            const forNow = {from: split, kept: false, stat, to: stats[stat]};
            return [kept, ...stat === 'charges' ? [] : [forNow]].filter((gain) => Math.abs(gain.to - gain.from) >= NOTICEABLE);
        }
        // Without beforeLasting (older records or opponent items), an exact cancellation
        // (such as -25 permanent and +25 temporary on a Shield Slot) is a pre-fight temp
        // bonus rather than a real change.
        if (stat !== 'charges' && Math.abs(stats[stat] - before[stat]) < NOTICEABLE) {
            return [];
        }
        const kept = {from: before[stat], kept: true, stat, to: lasting[stat]};
        const forNow = {from: lasting[stat], kept: false, stat, to: stats[stat]};
        return [kept, ...stat === 'charges' ? [] : [forNow]].filter((gain) => Math.abs(gain.to - gain.from) >= NOTICEABLE);
    });
};

// The same gains with one entry for each stat, so that damage gained both ways is one figure.
export const gainsByStat = (gains: Gain[]): StatGain[] => [...Map.groupBy(gains, (gain) => gain.stat)]
    .map(([stat, parts]) => ({from: parts[0].from, parts, stat, to: parts[parts.length - 1].to}));

// The slot beside a tower slot, or null at the tower's edge. Slots run left to right and
// top to bottom, two to a row: 1 to 6 on the player's tower and 7 to 12 on the opponent's.
export const neighbourSlot = (slot: number, where: Neighbour): null | number => {
    const index = (slot - 1) % TOWER_SLOTS;
    const column = index % TOWER_WIDTH;
    const step = {above: -TOWER_WIDTH, below: TOWER_WIDTH, left: -1, right: 1}[where];
    const moved = index + step;
    const offEdge = moved < 0 || moved >= TOWER_SLOTS || (where === 'left' && column === 0) || (where === 'right' && column === TOWER_WIDTH - 1);
    return slot < 1 || offEdge ? null : slot - index + moved;
};

// What has changed, since the given earlier stats, on the neighbours an item acts on.
export const gainsGiven = (
    item: LiveItem,
    tower: LiveItem[],
    earlier: ReadonlyMap<number, Stats>,
    earlierLasting?: ReadonlyMap<number, Stats>
): NeighbourGain[] => {
    const allowed = GIVEN_STATS[item.item];
    if (!allowed) {
        return [];
    }
    return item.buffs.flatMap((where) => {
        const slot = neighbourSlot(item.slot, where);
        const neighbour = tower.find((other) => other.team === item.team && other.slot === slot);
        const gains = neighbour
            ? gainsInFight(earlier.get(neighbour.id) ?? neighbour.stats, neighbour, earlierLasting?.get(neighbour.id))
                .filter((gain) => allowed.includes(gain.stat))
            : [];
        return neighbour && gains.length > 0 ? [{gains, neighbour, where}] : [];
    });
};

// Each item's stats as they stood before the fight under way: the last reading outside a
// fight, or the first one in it for an item not seen until then. The opponent's items are
// never seen before it, and take theirs from the game's record of the opponent.
export const statsBefore = (known: ReadonlyMap<number, Stats>, items: LiveItem[], fighting: boolean, opponent?: null | Opponent): ReadonlyMap<number, Stats> => new Map(items
    .map((item): [number, Stats] => [item.id, statsBeforeCombat(fighting ? known.get(item.id) ?? item.stats : item.stats, item, opponent)]));

// Each player item's lasting stats as they stood before the fight under way. Opponent items
// are omitted because the opponent record only carries pre-combat effective totals.
export const lastingBefore = (known: ReadonlyMap<number, Stats>, items: LiveItem[], fighting: boolean): ReadonlyMap<number, Stats> => new Map(items
    .flatMap((item): [number, Stats][] => {
        if (item.team !== 1 || !item.lasting) {
            return [];
        }
        return [[item.id, fighting ? known.get(item.id) ?? item.lasting : item.lasting]];
    }));

import type {Opponent} from './live';

const PLAYER = 1;

// An item's stats before a combat, given the ones it was first read with. An opponent's
// item is first read in the combat, with what it gained as that began already in, so its
// stats before are the ones in the game's record of the opponent. A stat the record leaves
// out, and an item it does not have in that slot, stay as first read.
export const statsBeforeCombat = (
    first: Record<string, number>,
    item: {item: string; slot: number; team: number},
    opponent: null | Opponent | undefined
): Record<string, number> => {
    const recorded = item.team === PLAYER ? undefined : opponent?.items.find((entry) => entry.slot === item.slot && entry.item === item.item);
    return recorded ? {...first, ...recorded.stats} : first;
};

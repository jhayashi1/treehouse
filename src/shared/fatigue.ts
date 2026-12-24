import type {Sample} from './live';

// Fatigue, which the game calls sudden death, sets in when a fight drags on. It hits both
// sides at once, every half second of the fight's own time: four hits of one size, then four
// of double that, and so on. The game keeps only the size of the next hit and how many of
// that size have landed, and counts none of it in either side's damage total.
const FIRST_HIT = 2;
const HITS_PER_SIZE = 4;
// A reading is taken about every 0.3 s and at double speed a hit lands every 0.25 s, so a
// slow reading can miss a few. No more than one size's worth is ever looked for.
const MOST_HITS_MISSED = 4;
// Health and damage are whole numbers that can be read a rounding apart.
const ROUNDING = 0.5;

// What fatigue has dealt to each side so far, from the game's own two numbers.
export const fatigueDealt = (hitSize: number, hitsAtThisSize: number): number => (hitSize < FIRST_HIT
    ? 0
    : HITS_PER_SIZE * (hitSize - FIRST_HIT) + hitsAtThisSize * hitSize);

// The size of the hit that comes after fatigue has dealt this much.
const nextHit = (dealt: number): number => {
    let size = FIRST_HIT;
    while (fatigueDealt(size * 2, 0) <= dealt) {
        size *= 2;
    }
    return size;
};

// The health each side lost between two readings that the damage dealt to it does not
// account for. The game's totals count everything but fatigue, and the poison the player
// takes, which the player's own bar counts. A shield or a heal makes this smaller, never
// larger. Null when either reading lacks a bar, or the totals have been cleared since.
const unexplainedLoss = (before: Sample, after: Sample): null | number[] => {
    if (!before.enemy || !before.player || !after.enemy || !after.player
        || after.totalDamage < before.totalDamage || after.totalDamageEnemy < before.totalDamageEnemy) {
        return null;
    }
    const poisoned = (after.player.dots?.poison ?? 0) - (before.player.dots?.poison ?? 0);
    return [
        before.enemy.hp - after.enemy.hp - (after.totalDamage - before.totalDamage),
        before.player.hp - after.player.hp - (after.totalDamageEnemy - before.totalDamageEnemy) - poisoned,
    ];
};

// What fatigue had dealt by the end of a fight, given what it had dealt at the last reading
// in combat and the reading after. The game destroys its fatigue object in the step the
// fight ends, so the hits that landed since that last reading are in no counter. They show
// in the health bars alone: fatigue hits both sides at once, for an amount that is known.
// The hits are counted only when both sides lost health that nothing else accounts for and
// one of them lost exactly the next hit or hits. Anything less sure leaves the figure as it
// was read, which is then a floor.
export const fatigueAtEnd = (dealt: number, before: Sample, after: Sample): number => {
    const lost = dealt > 0 ? unexplainedLoss(before, after) : null;
    if (lost === null || lost.some((health) => health < ROUNDING)) {
        return dealt;
    }
    let total = dealt;
    for (let hits = 0; hits < MOST_HITS_MISSED; hits += 1) {
        total += nextHit(total);
        const landed = total - dealt;
        if (lost.some((health) => Math.abs(health - landed) < ROUNDING)) {
            return total;
        }
    }
    return dealt;
};

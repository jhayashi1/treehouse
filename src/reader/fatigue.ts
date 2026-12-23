// Fatigue, which the game calls sudden death, sets in when a fight drags on. It hits both
// sides at once, about once a second: four hits of one size, then four of double that, and
// so on. The game keeps only the size of the next hit and how many of that size have
// landed, and counts none of it in either side's damage total.
const FIRST_HIT = 2;
const HITS_PER_SIZE = 4;

// What fatigue has dealt to each side so far, from the game's own two numbers.
export const fatigueDealt = (hitSize: number, hitsAtThisSize: number): number => (hitSize < FIRST_HIT
    ? 0
    : HITS_PER_SIZE * (hitSize - FIRST_HIT) + hitsAtThisSize * hitSize);

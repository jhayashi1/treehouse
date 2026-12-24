import {ITEM_STATS} from '../shared/live';

// Combines each stat's permanent value with its in-fight temporary value (<stat>Temp).
// Additive stats keep their in-fight bonus in <stat>Temp (0 outside combat), while
// cooldownTemp holds the current cooldown itself (equal to cooldown outside combat, and
// divided by the combat speed multiplier while a fight is running).
export const currentStats = (
    permanent: Record<string, number>,
    temp: Record<string, number>,
    speed = 1,
    inCombat = false
): Record<string, number> => Object.fromEntries(ITEM_STATS.map((stat) => {
    const base = permanent[stat] ?? 0;
    const live = temp[stat] ?? 0;
    if (stat === 'cooldown') {
        return [stat, live > 0 ? live * (inCombat ? speed : 1) : base];
    }
    return [stat, base + live];
}));

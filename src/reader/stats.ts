import {ITEM_STATS} from '../shared/live';

// Combines each stat's permanent value with its in-fight temporary value (<stat>Temp).
// Additive stats keep their in-fight bonus in <stat>Temp (0 outside combat), while
// cooldownTemp holds the current cooldown itself (matching cooldown outside combat).
export const currentStats = (permanent: Record<string, number>, temp: Record<string, number>): Record<string, number> => Object
    .fromEntries(ITEM_STATS.map((stat) => {
        const base = permanent[stat] ?? 0;
        const live = temp[stat] ?? 0;
        return [stat, stat === 'cooldown' ? (live > 0 ? live : base) : base + live];
    }));

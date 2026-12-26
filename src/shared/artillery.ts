import type {DotDamage, Sample} from './live';

// A ranged item in an Artillery Slot fires two extra bolts each time it triggers. Each does
// 10 damage and one more for every bleed stack on the tower it hits. The game adds that to
// the side's total and logs it nowhere, so it is told from what the logs leave unaccounted.
const BOLTS_PER_TRIGGER = 2;
const BOLT_DAMAGE = 10;
const PLAYER = 1;

// Kept beside the game's own counters, though the game has no such counter.
export const ARTILLERY_COUNTER = 'artilleryLog';

export interface FightTotals {
    enemyDots?      : DotDamage;
    playerDots?     : DotDamage;
    totalDamage     : number;
    totalDamageEnemy: number;
}

interface Fighter {
    counters: Record<string, number>;
    id      : number;
    team    : number;
}

const sumOf = (items: Fighter[], counter: string): number => items.reduce((sum, item) => sum + (item.counters[counter] ?? 0), 0);

// The instance ids of the ranged items sitting on an Artillery Slot, in either tower.
export const artilleryShooters = ({items, slots}: Pick<Sample, 'items' | 'slots'>): Set<number> => {
    const places = new Set(slots.filter((slot) => slot.key === 'artillery').map((slot) => slot.slot));
    return new Set(items.filter((item) => item.ranged === true && places.has(item.slot)).map((item) => item.id));
};

// Credits each shooter with its bolts: what its side's total holds beyond everything logged,
// and never more than its bolts could have done, since a few other things go unlogged too.
// Damage is logged as an item fires and counted in the total as it lands, so a reading in
// mid-combat gives a floor, and the highest one seen stands.
export const creditBolts = <Item extends Fighter>(items: Item[], shooters: ReadonlySet<number>, totals: FightTotals): Item[] => {
    const share = (mine: boolean): number => {
        const side = items.filter((item) => (item.team === PLAYER) === mine);
        const triggers = sumOf(side.filter((item) => shooters.has(item.id)), 'triggersLog');
        if (triggers === 0) {
            return 0;
        }
        const dots = mine ? totals.enemyDots : totals.playerDots;
        const logged = sumOf(side, 'damageLog')
            + Math.max(dots?.bleed ?? 0, sumOf(side, 'bleedDamageLog'))
            + Math.max(dots?.shock ?? 0, sumOf(side, 'shockDmgLog'))
            + (dots?.burn ?? 0)
            // The opponent's total leaves out the poison the player took.
            + (mine ? dots?.poison ?? 0 : 0);
        const unlogged = (mine ? totals.totalDamage : totals.totalDamageEnemy) - logged;
        const most = BOLTS_PER_TRIGGER * (BOLT_DAMAGE + sumOf(side, 'bleedLog'));
        return Math.min(Math.max(0, unlogged / triggers), most);
    };
    const perTrigger = {mine: share(true), theirs: share(false)};
    return items.map((item) => {
        const bolts = shooters.has(item.id)
            ? Math.round((item.team === PLAYER ? perTrigger.mine : perTrigger.theirs) * (item.counters.triggersLog ?? 0))
            : 0;
        return bolts > (item.counters[ARTILLERY_COUNTER] ?? 0)
            ? {...item, counters: {...item.counters, [ARTILLERY_COUNTER]: bolts}}
            : item;
    });
};

// The figures the game draws its own symbol for, with the word each symbol stands in for.
// The game has no sprite for shock damage, so that stays as words. Its trigger sprite is an
// animation that starts on an empty frame, so triggers get a drawn symbol and not the game's.
export const STAT_LABELS = {
    bleed      : 'Bleed',
    bleedDamage: 'Bleed damage',
    burn       : 'Burn',
    charges    : 'Charges',
    cleansed   : 'Cleansed',
    cooldown   : 'Cooldown',
    crit       : 'Crit',
    damage     : 'Damage',
    day        : 'Day',
    fatigue    : 'Fatigue',
    freeze     : 'Frozen',
    generated  : 'Items generated',
    gold       : 'Gold',
    haste      : 'Haste',
    heal       : 'Heal',
    income     : 'Income',
    level      : 'Level',
    lifesteal  : 'Lifesteal',
    lives      : 'Lives',
    lucky      : 'Lucky reroll',
    maxhp      : 'Max HP',
    multicast  : 'Multicast',
    poison     : 'Poison',
    reroll     : 'Rerolls',
    shield     : 'Shield',
    shock      : 'Shock',
    slow       : 'Slow',
    stars      : 'Stars',
    triggers   : 'Triggers',
    trophies   : 'Trophies',
} as const;

export type Stat = keyof typeof STAT_LABELS;

// The symbols the app draws itself, because the game has no still picture for them.
export const DRAWN_SYMBOLS: readonly Stat[] = ['triggers'];

// An item's stats are named the way the symbols are, so a stat's name says whether it has one.
export const isStat = (name: string): name is Stat => Object.hasOwn(STAT_LABELS, name);

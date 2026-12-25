import type {RunMode} from './types';

export interface DotDamage {
    bleed : number;
    burn  : number;
    poison: number;
    shock : number;
}

// What an encounter puts on screen. First some characters to choose between, each with two
// skills; then, once a character is chosen, those two skills to pick one from.
export interface Encounter {
    characters: EncounterCharacter[];
    skills    : EncounterSkill[];
}

export interface EncounterCharacter {
    id    : number;
    // Game object name without the obj_ prefix, e.g. chooseDraven.
    key   : string;
    name  : string;
    // The names of the two skills this character offers.
    skills: string[];
}

// One skill offered in an encounter, as stored with the run.
export interface EncounterChoice {
    key   : string;
    name  : string;
    // Known once the game's own record of the run names the skills that were taken.
    picked: boolean;
    text  : null | string;
}

export interface EncounterSkill {
    id  : number;
    // Game object name without the obj_ prefix, e.g. gainHisAmulet. The game's own record
    // of a run names the skills taken the same way (spr_gainHisAmulet).
    key : string;
    name: string;
    text: null | string;
}

export interface FightItem {
    // The types the item had been given as the fight ended. Missing for fights recorded
    // before they were kept.
    addedTypes?   : string[];
    // The item's stats before the fight, so that what it gains as combat starts counts.
    // Empty for fights recorded before these were kept.
    before        : Record<string, number>;
    // The lasting part of before, for player items. Missing for opponent items and fights
    // recorded before it was kept.
    beforeLasting?: Record<string, number>;
    counters      : Record<string, number>;
    id      : number;
    item    : string;
    // The part of stats that outlasts the fight, as the fight ended. Missing for fights
    // recorded before it was kept.
    lasting?: Record<string, number>;
    name    : string;
    slot    : number;
    stars   : number;
    // The item's stats as the fight ended, with what it had for that fight only.
    stats   : Record<string, number>;
    team    : number;
}

// Cumulative damage and health for each side at one point on the fight's own clock.
export interface FightPace {
    dealt    : number;
    enemyHp? : number;
    // Milliseconds into the fight on the fight's own clock (scaled by game speed).
    ms       : number;
    playerHp?: number;
    taken    : number;
}

export interface FightRecord {
    day             : number;
    durationMs      : number;
    // Status damage dealt by the player to the enemy tower (burn, poison, bleed, shock).
    enemyDots?      : DotDamage;
    enemyHpEnd      : null | number;
    enemyMaxHp      : null | number;
    enemyName       : null | string;
    // What fatigue dealt to each side. The damage totals leave it out.
    fatigue         : number;
    // How long the fight ran on its own clock: at double speed, twice the time that passed.
    // Missing for fights recorded before it was kept.
    fightMs?        : number;
    items           : FightItem[];
    // The opponent as they came into the fight. Missing for fights recorded before this
    // was read, and when the game held no record of them.
    opponent?       : Opponent;
    // Cumulative damage checkpoints sampled along the fight's own clock, for plotting
    // average DPS over the course of the combat. Missing for older fights.
    pace?           : FightPace[];
    // Status damage dealt by the enemy to the player tower.
    playerDots?     : DotDamage;
    playerHpEnd     : null | number;
    playerMaxHp     : null | number;
    result          : FightResult;
    startedAt       : number;
    // The game's own totals. The opponent's leaves out the poison the player took, which
    // is in playerDots.
    totalDamage     : number;
    totalDamageEnemy: number;
}

export type FightResult = 'loss' | 'unknown' | 'win';

export interface HpBar {
    // Status damage dealt to this tower during the current fight (from totalBurnDmg, etc.).
    dots?: DotDamage;
    hp   : number;
    maxHp: number;
}

export interface LiveItem {
    // The types given to the item on top of its own, as by an essence, e.g. elven. Missing in
    // readings captured before it was read.
    addedTypes?: string[];
    // The item's stats as printed on it, before anything it has gained. Only the stats the
    // game keeps a printed value for.
    base    : Record<string, number>;
    // The neighbours in the tower this item acts on.
    buffs   : Neighbour[];
    // The game's own combat-log counters for the current fight, e.g. damageLog.
    counters: Record<string, number>;
    // Instance id, stable for as long as this copy of the item exists.
    id      : number;
    item    : string;
    // Each stat's lasting value: what the item keeps once the fight is over. Its stats are
    // these plus what it has for this fight only. Missing in readings captured before it
    // was read.
    lasting?: Record<string, number>;
    name    : string;
    price   : number;
    // True when the item is tagged ranged (e.g., affected by the Artillery Slot). Missing
    // in readings captured before it was read.
    ranged? : boolean;
    rarity  : null | string;
    slot    : number;
    stars   : number;
    stats   : Record<string, number>;
    // 1 is the player, 2 is the opponent.
    team    : number;
}

export type Neighbour = 'above' | 'below' | 'left' | 'right';

// An opponent as they came into a combat, from the record of their run the game holds for
// it. Only the fields named here are ever taken from that record: it also has the
// opponent's account id, which is never read out of it.
export interface Opponent {
    // The day of their run the record was made on.
    day        : null | number;
    // The record's own damage-a-second figures, by what follows dps_ in their names: 3, 6,
    // 9, 12 and final. What the game measures with each is not verified.
    dps        : Record<string, number>;
    // The skills they took in encounters, earliest first.
    encounters : OpponentEncounter[];
    gold       : null | number;
    income     : null | number;
    // Their tower as it stood before the combat.
    items      : OpponentItem[];
    level      : null | number;
    lives      : null | number;
    luck       : null | number;
    maxHp      : null | number;
    name       : null | string;
    // Named as the player's is, e.g. perk24.
    perk       : null | string;
    rating     : null | number;
    // The record's shockdmg.
    shockDamage: null | number;
    // The special slots on their tower.
    slots      : OpponentSlot[];
    trophies   : null | number;
}

export interface OpponentEncounter {
    day: number;
    // The skill as the game's own record of a run names it, by its picture without spr_.
    key: string;
}

export interface OpponentItem {
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item    : string;
    // The record's own figure. With stars it is more than the price read off the item.
    price   : number;
    rotation: number;
    // 7 to 12, as the opponent's tower is numbered in a combat.
    slot    : number;
    stars   : number;
    // The item's stats before the combat. The record leaves out haste and slow.
    stats   : Record<string, number>;
}

export interface OpponentSlot {
    // Named as a SpecialSlot is, e.g. night.
    key : string;
    // 7 to 12.
    slot: number;
}

export type Phase = 'between' | 'combat' | 'end' | 'menu' | 'shop';

// A potion or consumable sitting in the player's inventory, ready to be used.
export interface Potion {
    id    : number;
    item  : string;
    name  : string;
    price : number;
    rarity: null | string;
}

export interface ReaderMessage {
    sample?: Sample;
    status?: ReaderStatus;
}

export type ReaderState = 'attached' | 'off' | 'unsupported' | 'waiting';

export interface ReaderStatus {
    detail : string;
    gameDir: null | string;
    state  : ReaderState;
    version: null | string;
}

export interface RerollState {
    free? : number;
    lucky?: number;
    price : number;
    rolls : number;
}

export interface RunEvent {
    day  : number;
    // Gold change tied to this event: negative when spent, positive when received.
    gold : number;
    // For a health event, the max health gained. Its name says what from, when that is known.
    health?: number;
    item : null | string;
    name : null | string;
    // For a potion that was used on one of the player's items, that item.
    on?  : {item: string; name: string};
    // For an encounter, the skills that were offered. Empty for every other event.
    options: EncounterChoice[];
    stars: number;
    t    : number;
    type : RunEventType;
}

// offer: an item appeared in the shop. buy, sell, reroll: shop actions. level: a new level
// was reached, usually by buying experience. gain, lose: an item arrived or left some other
// way (rewards, merges). income: gold at the start of a day. gold: any other change in gold.
// encounter: a character was chosen and their two skills were offered; name is the character.
// freeze: an item on the shelf was frozen, to be offered again the next day.
// use: a potion or consumable was used from the player's inventory.
// health: max health went up outside a fight, as from a level or a potion.
// choice: a chest, a present or a reward offered items to choose from. Its options are what
// was offered, with the one taken marked; its item is the present or chest, when one was seen
// to be opened.
export type RunEventType = 'buy' | 'choice' | 'encounter' | 'freeze' | 'gain' | 'gold' | 'health' | 'income' | 'level' | 'lose' | 'offer' | 'reroll' | 'sell' | 'upgrade' | 'use';

// One reading of the game's state. Every field comes from an allowlisted variable.
export interface Sample {
    // True while the concede dialog/handler (obj_concede) is active in the game.
    conceding       : boolean;
    day             : null | number;
    // Empty lists when no encounter is on screen.
    encounter       : Encounter;
    endScreen       : boolean;
    enemy           : HpBar | null;
    enemyName       : null | string;
    // What fatigue has dealt to each side in the fight under way. The damage totals leave
    // it out. 0 until fatigue sets in, and once the game has let go of its count, which it
    // does as the fight ends or a reading later.
    fatigue         : number;
    gold            : null | number;
    income          : null | number;
    inRun           : boolean;
    items           : LiveItem[];
    // The newest record in the game's own match history, present outside a run.
    lastMatch       : null | string;
    level           : null | number;
    lives           : null | number;
    luck            : null | number;
    maxHp           : null | number;
    mode            : RunMode;
    // What is on the shop's shelves. Items offered by a chest or as a reward are in rewards.
    offers          : ShopOffer[];
    // The opponent on screen, as the game's record has them. Null when no opponent is on
    // screen or the game holds no record of them; missing in readings captured before it
    // was read.
    opponent?       : null | Opponent;
    packs           : string[];
    perk            : null | string;
    phase           : Phase;
    player          : HpBar | null;
    // Potions and consumables currently held in the player's inventory.
    potions         : Potion[];
    rating          : null | number;
    reroll          : null | RerollState;
    // The items a chest or a reward lets the player choose from. Empty when none is open.
    rewards         : ShopOffer[];
    // The special slots on both towers. Empty when there are none.
    slots           : SpecialSlot[];
    // How fast the game is running: 1, or 2 when the player has doubled the speed.
    speed           : number;
    t               : number;
    totalDamage     : number;
    totalDamageEnemy: number;
    // Sum of opponents' ratings faced so far in this run (0 or null outside ranked / before fights).
    totalEnemyRating: null | number;
    trophies        : null | number;
    xp              : null | number;
    xpMax           : null | number;
}

export interface ShopOffer {
    // Frozen offers stay on the shelf for the next day.
    frozen: boolean;
    id    : number;
    item  : string;
    name  : string;
    price : number;
    rarity: null | string;
    sale  : number;
}

// A tower slot the game has given an effect of its own, such as the Night Slot.
export interface SpecialSlot {
    // Game object name without the obj_slot prefix, e.g. night for obj_slotNight.
    key : string;
    name: string;
    // 1 to 6 on the player's tower, 7 to 12 on the opponent's.
    slot: number;
    team: number;
    text: null | string;
}

export const ITEM_STATS = [
    'damage',
    'crit',
    'shield',
    'heal',
    'poison',
    'burn',
    'bleed',
    'shock',
    'multicast',
    'cooldown',
    'charges',
    'lifesteal',
    'haste',
    'slow',
] as const;

export const ITEM_COUNTERS = [
    'damageLog',
    'triggersLog',
    'critsLog',
    'poisonLog',
    'burnLog',
    'bleedLog',
    'bleedDamageLog',
    'shockLog',
    'shockDmgLog',
    'shieldLog',
    'healLog',
    'goldLog',
    'incomeLog',
    'generatedLog',
    'maxhpLog',
    'cleansedLog',
] as const;

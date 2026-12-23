// What the game's files do not say about encounters: which character offers which skill, and
// which entry of the text file describes it. The game's code is compiled, so this was worked
// out once from where each object's strings sit in the game's exe, and is kept up by hand. A
// skill the game adds later shows without a description or a character until it is added here.

export interface SkillSource {
    // The object that draws the character offering the skill, without obj_: chooseDraven.
    character  : string;
    // The character's entry in the "encounters" section of the game's text file: vlado.
    characterId: string;
    // The skill's entry there: vlado2, for vlado2Name and vlado2Text.
    textId     : string;
}

// A skill is named here the way the game's own record of a run names it, which is by its
// picture (spr_blessing). The live reader names it by its object, and these objects are not
// named like their pictures.
const RECORD_KEYS: Partial<Record<string, string>> = {
    appearence  : 'value',
    brightPath  : 'goodSide',
    darkPath    : 'darkSide',
    enchant     : 'blessing',
    reviveXP    : 'reviveXp',
    shadydeal   : 'shadyDeal',
    specialGift : 'mirrorElixir',
    strongPotion: 'strongestPotion',
    weaponLoot  : 'loot',
    wish        : 'chests',
};

// Each character's entry in the text file, the object that draws them, and their first and
// second skill. The names are the game's own and often older than what it shows: Count Vlado
// is "draven", and the Priest's Blessing is "restoration".
const CHARACTERS: [id: string, object: string, first: string, second: string][] = [
    ['alderos', 'chooseEldrin', 'ascendence', 'wisdom'],
    ['backpack_girl', 'chooseBackpackGirl', 'backpackSurprise', 'packingLesson'],
    ['bishop', 'chooseBishop', 'exaltation', 'benediction'],
    ['blacksmith', 'chooseBlacksmith', 'armor', 'upgrade'],
    ['carmen', 'chooseCarmen', 'luckyRerolls', 'walkOnWater'],
    ['celestia', 'chooseCelestia', 'mirrorElixir', 'chests'],
    ['chronomancer', 'chooseChronomancer', 'requestArtifact', 'requestPotion'],
    ['cleric', 'chooseCleric', 'lifesurge', 'vitality'],
    ['elder', 'chooseElder', 'instantKnowledge', 'learnByDoing'],
    ['elvenarcher', 'chooseArcher', 'elvenFavor', 'guidedArrow'],
    ['enchanter', 'chooseEnchanter', 'discoverItem', 'blessing'],
    ['homebrewer', 'chooseHomeBrewer', 'askAboutHisHiddenDrawer', 'tryTheHomeBrew'],
    ['katya', 'chooseKatya', 'takeMySpear', 'lemonlime'],
    ['kingmidas', 'chooseKingMidas', 'acceptValuables', 'makeOffering'],
    ['lyra', 'chooseLyra', 'frozenCopy', 'northernOffering'],
    ['miriel', 'chooseMiriel', 'reviveGold', 'reviveXp'],
    ['mrspook', 'chooseMrSpook', 'trickOrTreat', 'witchBargain'],
    ['nicholas', 'chooseNicholas', 'presents', 'spinTheWheel'],
    ['pirate', 'choosePirate', 'cash', 'plunder'],
    ['potionseller', 'choosePotionSeller', 'strongestPotion', 'value'],
    ['potionshop', 'choosePotionShop', 'stealAFew', 'visitTheMarket'],
    ['priest', 'choosePriest', 'healingTouch', 'restoration'],
    ['sage', 'chooseSage', 'holyFavor', 'sacredGift'],
    ['salesman', 'salesman', 'greenContract', 'orangeContract'],
    ['shadydealer', 'chooseShadyDealer', 'nothanks', 'shadyDeal'],
    ['shieldbearer', 'chooseShieldbearer', 'goodSide', 'darkSide'],
    ['sirdrakk', 'chooseSirDrakk', 'dragonsHoard', 'sharpClaws'],
    ['traveller', 'chooseTraveller', 'freerolls', 'travellersStock'],
    ['vlado', 'chooseDraven', 'cursedArtifact', 'gainHisAmulet'],
    ['warrior', 'chooseWarrior', 'sharpen', 'loot'],
];

// King Midas's second skill leads to a choice between two of his ten blessings.
const MIDAS_BLESSINGS = 10;

const SOURCES = new Map<string, SkillSource>([
    ...CHARACTERS.flatMap(([characterId, character, ...skills]) => skills
        .map((skill, index): [string, SkillSource] => [skill, {character, characterId, textId: `${characterId}${String(index + 1)}`}])),
    ...Array.from({length: MIDAS_BLESSINGS}, (_, index): [string, SkillSource] => {
        const key = `midasBlessing${String(index + 1)}`;
        return [key, {character: 'chooseKingMidas', characterId: 'kingmidas', textId: key}];
    }),
]);

// The two skills a character offers, in the order the game shows them.
export const characterSkills = (character: string): string[] => {
    const known = CHARACTERS.find(([, object]) => object === character);
    return known ? known.slice(2) : [];
};

// The key the game's own record of a run uses for a skill, given either way of naming it.
export const skillKey = (key: string): string => RECORD_KEYS[key] ?? key;

export const skillSource = (key: string): SkillSource | undefined => SOURCES.get(skillKey(key));

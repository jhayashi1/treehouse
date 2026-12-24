import type {EncounterCharacter, EncounterSkill, HpBar, LiveItem, Neighbour, Opponent, Phase, Potion, RerollState, Sample, ShopOffer, SpecialSlot} from '../shared/live';
import type {RunMode} from '../shared/types';
import type {Calibration} from './calibrate';
import type {Region} from './win32';

import {fatigueDealt} from '../shared/fatigue';
import {ITEM_COUNTERS, ITEM_STATS} from '../shared/live';
import {calibrate, resolveRuntimeNames} from './calibrate';
import {descendantsOf, packKey, typeKey} from './datawin';
import {KIND, locateString, readArray, readCString, readNumber, readString, readVarMap, unmask} from './gm';
import {parseOpponent} from './opponent';
import {heapRegions, pointerBytes, scan} from './scan';
import {currentStats} from './stats';
import {SPECIAL_SLOT_PARENT, specialSlotKey, towerSlot} from './tower';
import {findProcess, mainModule, openProcess, readPointer} from './win32';

export interface Session {
    close        : () => void;
    gameDir      : string;
    instanceCount: () => number;
    isAlive      : () => boolean;
    sample       : () => Sample;
    version      : null | string;
}

interface Instance {
    address: number;
    id     : number;
    map    : number;
    name   : string;
}

interface ItemLabel {
    name  : string;
    rarity: null | string;
}

type Vars = Map<number, number>;

const GAME_EXE = 'oakenTower.exe';

// Offsets inside a game object instance, validated against Oaken Tower 0.6.5.2. Each
// candidate is checked (sane id, known object index) before it is trusted.
const INSTANCE_MAP = 0x08;
const INSTANCE_FLAGS = 0xB0;
const INSTANCE_ID = 0xB4;
const INSTANCE_OBJECT = 0xB8;
const INSTANCE_HEADER = 0xC0;
// Where the instance is drawn: x, then y, as 32-bit floats.
const INSTANCE_POSITION = 0xEC;
// Set on every instance the game is running right now. The game leaves destroyed instances
// in memory, and keeps spare copies of long-lived ones under the same id; on all of those
// this bit is clear. Found by comparing the two kinds during a real run.
const FLAG_LIVE = 0x400;
const MIN_INSTANCE_ID = 100_000;
const MAX_INSTANCE_ID = 100_000_000;

const FULL_SCAN_INTERVAL_MS = 8000;
const NAME_RETRY_MS = 5000;
// The game unloads its run controller while the battle preparation window is up, and
// loads it again when the fight starts. Unless the main menu has loaded, the run counts as
// still going for this long after the controller was last seen.
const RUN_HOLD_MS = 30_000;
// Where an instance keeps its vertical position on screen, as a 32-bit float.
const INSTANCE_Y = 0xF0;
// Shop items stand on a shelf, a little above the shelf's own position. Items offered
// anywhere else are the choices from a chest or a reward.
const SHELVES = ['obj_shelf', 'obj_shelfSmall'];
const SHELF_REACH = 90;
// Objects the reader looks for only to know they are there. They have no variables of
// their own, so their instances have no map, and a scan that wants one never finds them.
const MENU = 'obj_ctrlMenu';
const WITHOUT_VARIABLES = [...SHELVES, MENU];

// The only global variables this reader touches. The game also keeps sign-in tokens in
// its globals, and those are never read.
const MASKED = ['gold', 'trophies', 'lives', 'day', 'income', 'level', 'playerxp', 'playermaxxp', 'luck', 'playermaxhp', 'rating'];
// The game's record of the opponent. It holds that player's account id among much else, so
// its text goes to parseOpponent, which takes the fields it names, and nowhere else. The
// globals named like it are not it: enemyStatsJson and enemyEncounterJson hold the
// player's own record.
const OPPONENT_RECORD = 'enemyString';
// A record is 1 to 2 KB. Anything far longer is not one.
const MAX_OPPONENT_RECORD = 65_536;
const OFFER_NAME = /^obj_(.+)Shop$/;
// The flags an item carries for the neighbours it acts on.
const NEIGHBOURS: [string, Neighbour][] = [['buffTop', 'above'], ['buffBot', 'below'], ['buffLeft', 'left'], ['buffRight', 'right']];
const OBJECT_PREFIX = /^obj_/;
const CHARACTER_PARENT = 'obj_encounterParent';
const POTION_PARENT = 'obj_potionParent';
const SKILL_PARENT = 'obj_encounterSkillParent';
const OPPONENT = 2;

const describePhase = (inRun: boolean, endScreen: boolean, inCombat: boolean, shopOpen: boolean): Phase => {
    if (!inRun) {
        return 'menu';
    }
    if (inCombat) {
        return 'combat';
    }
    if (shopOpen) {
        return 'shop';
    }
    // The end-screen flag stays set when the player carries on after the run is decided,
    // so a fight or an open shop comes first.
    return endScreen ? 'end' : 'between';
};

const describeMode = (duos: boolean, endless: boolean, ranked: boolean): RunMode => {
    if (duos) {
        return 'duos';
    }
    if (endless) {
        return 'endless';
    }
    return ranked ? 'ranked' : 'casual';
};

// Returns null when the game is not running. Throws when it is running but cannot be read.
export const attach = (): null | Session => {
    const pid = findProcess(GAME_EXE);
    if (pid === null) {
        return null;
    }
    const module = mainModule(pid);
    const memory = openProcess(pid);
    if (!module || !memory) {
        memory?.close();
        throw new Error('Oaken Tower is running, but its memory could not be opened for reading.');
    }

    let heap = heapRegions(memory);
    let calibration: Calibration;
    try {
        calibration = calibrate(memory, module, heap);
    } catch (error) {
        memory.close();
        throw error;
    }

    const {read} = memory;
    const vtable = pointerBytes(calibration.instanceVtable);
    const objects = {names: calibration.objectNames, parents: calibration.objectParents};
    const characterObjects = descendantsOf(objects, CHARACTER_PARENT);
    const potionObjects = descendantsOf(objects, POTION_PARENT);
    const skillObjects = descendantsOf(objects, SKILL_PARENT);
    const specialSlotObjects = descendantsOf(objects, SPECIAL_SLOT_PARENT);
    const labels = new Map<number, ItemLabel>();
    const knownCharacters = new Map<number, EncounterCharacter>();
    const knownSkills = new Map<number, EncounterSkill>();
    let instanceRegions: Region[] = [];
    let lastFullScan = 0;
    let lastInstanceCount = 0;
    let lastPhase = '';
    let knownOpponent: null | {length: number; opponent: Opponent; text: number} = null;
    let nextNameRetry = 0;
    let runSeenAt = Number.NEGATIVE_INFINITY;

    const slot = (name: string): number | undefined => calibration.slots.get(name);

    const listInstances = (regions: Region[]): Instance[] => {
        const live = new Map<number, Instance>();
        const other = new Map<number, Instance>();
        for (const address of scan(memory, regions, vtable, 8)) {
            const header = read(address, INSTANCE_HEADER);
            if (!header) {
                continue;
            }
            const id = header.readUInt32LE(INSTANCE_ID);
            const name = calibration.objectNames.at(header.readUInt32LE(INSTANCE_OBJECT));
            const map = readPointer(header, INSTANCE_MAP);
            if (name !== undefined && (map !== 0 || WITHOUT_VARIABLES.includes(name)) && id >= MIN_INSTANCE_ID && id < MAX_INSTANCE_ID) {
                const found = (header.readUInt32LE(INSTANCE_FLAGS) & FLAG_LIVE) === 0 ? other : live;
                found.set(id, {address, id, map, name});
            }
        }
        // If nothing at all is flagged live, the flag has moved in this version of the game;
        // everything found is better than nothing.
        return [...(live.size > 0 ? live : other).values()];
    };

    // A full pass over the heap is slow, so most samples only rescan the regions that held
    // instances last time. A full pass runs on a timer and whenever the game changes phase.
    const discover = (now: number, forceFull: boolean): Instance[] => {
        const full = forceFull || instanceRegions.length === 0 || now - lastFullScan >= FULL_SCAN_INTERVAL_MS;
        if (!full) {
            return listInstances(instanceRegions);
        }
        heap = heapRegions(memory);
        const instances = listInstances(heap);
        instanceRegions = heap.filter((region) => instances
            .some((instance) => instance.address >= region.base && instance.address < region.base + region.size));
        lastFullScan = now;
        return instances;
    };

    const numberIn = (vars: undefined | Vars, name: string): null | number => {
        const index = slot(name);
        return index === undefined ? null : readNumber(read, vars?.get(index));
    };

    const stringIn = (vars: undefined | Vars, name: string, maxLength?: number): null | string => {
        const index = slot(name);
        return index === undefined ? null : readString(read, vars?.get(index), maxLength);
    };

    const fields = (vars: Vars, names: readonly string[]): Record<string, number> => Object
        .fromEntries(names.map((name) => [name, numberIn(vars, name) ?? 0]));

    // Display name and rarity never change for an instance, so they are read once.
    const labelOf = (instance: Instance, vars: Vars, fallback: string): ItemLabel => {
        const known = labels.get(instance.id);
        if (known) {
            return known;
        }
        const label = {name: stringIn(vars, 'name', 96) ?? fallback, rarity: stringIn(vars, 'rarity', 32)};
        labels.set(instance.id, label);
        return label;
    };

    // What an encounter object shows never changes either. It is kept only once every part
    // was read, because a reading can land while the game is still filling the object in.
    const characterOf = (instance: Instance, vars: Vars): EncounterCharacter => {
        const known = knownCharacters.get(instance.id);
        if (known) {
            return known;
        }
        const key = instance.name.replace(OBJECT_PREFIX, '');
        const name = stringIn(vars, 'name', 96);
        const skills = [stringIn(vars, 'skill1Name', 96), stringIn(vars, 'skill2Name', 96)].filter((skill) => skill !== null);
        const character = {id: instance.id, key, name: name ?? key, skills};
        if (name !== null && skills.length === 2) {
            knownCharacters.set(instance.id, character);
        }
        return character;
    };

    const skillOf = (instance: Instance, vars: Vars): EncounterSkill => {
        const known = knownSkills.get(instance.id);
        if (known) {
            return known;
        }
        const key = instance.name.replace(OBJECT_PREFIX, '');
        const name = stringIn(vars, 'name', 96);
        const text = stringIn(vars, 'text', 1024);
        const skill = {id: instance.id, key, name: name ?? key, text};
        if (name !== null && text !== null) {
            knownSkills.set(instance.id, skill);
        }
        return skill;
    };

    // Nothing is kept between readings: the Shield Slot's text states an amount that grows
    // every few days, so a special slot's text is not fixed for the run.
    const specialSlotOf = (instance: Instance, vars: Vars): SpecialSlot => {
        const key = specialSlotKey(instance.name);
        const position = read(instance.address + INSTANCE_POSITION, 8);
        return {
            key,
            name: stringIn(vars, 'name', 96) ?? key,
            slot: towerSlot(numberIn(vars, 'attachedSlot'), position?.readFloatLE(0) ?? 0, position?.readFloatLE(4) ?? 0),
            team: numberIn(vars, 'team') ?? 0,
            text: stringIn(vars, 'text', 1024),
        };
    };

    const hpBar = (instance: Instance | undefined): HpBar | null => {
        const vars = instance ? readVarMap(read, instance.map) ?? undefined : undefined;
        const hp = numberIn(vars, 'hitpoints');
        const maxHp = numberIn(vars, 'maxhp');
        if (hp === null || maxHp === null) {
            return null;
        }
        return {
            dots: {
                bleed : numberIn(vars, 'totalBleedDmg') ?? 0,
                burn  : numberIn(vars, 'totalBurnDmg') ?? 0,
                poison: numberIn(vars, 'totalPoisonDmg') ?? 0,
                shock : numberIn(vars, 'totalShockDmg') ?? 0,
            },
            hp,
            maxHp,
        };
    };

    // Each side has an avatar object that carries the name shown above its tower. The
    // globals that look like an opponent name are not one: enemy_fake_name is an unused
    // placeholder, and enemyStatsJson is the player's own record.
    const opponentName = (instances: Instance[]): null | string => {
        for (const instance of instances.filter((candidate) => candidate.name === 'obj_avatarGame')) {
            const vars = readVarMap(read, instance.map) ?? undefined;
            if (numberIn(vars, 'team') === OPPONENT) {
                return stringIn(vars, 'name', 64);
            }
        }
        return null;
    };

    // The game has the next opponent's record from the start of the day, a shop before the
    // combat, and swaps in the one after as the opponent leaves the screen. So it is given
    // out only while the opponent it names is on screen. It stays put for that long and is
    // read and parsed once, until the string is somewhere else or of another length. The
    // game was seen to put a later record where an earlier one had been, so nothing is
    // kept from one opponent to the next.
    const opponentOf = (globals: undefined | Vars, name: null | string): null | Opponent => {
        const place = name === null ? null : locateString(read, globals?.get(slot(OPPONENT_RECORD) ?? -1));
        if (!place || place.length <= 0 || place.length > MAX_OPPONENT_RECORD) {
            knownOpponent = null;
            return null;
        }
        if (knownOpponent?.text !== place.text || knownOpponent.length !== place.length) {
            const opponent = parseOpponent(readCString(read, place.text, place.length + 1) ?? '');
            knownOpponent = opponent && {...place, opponent};
        }
        return knownOpponent?.opponent.name === name ? knownOpponent.opponent : null;
    };

    const fatigueOf = (instance: Instance | undefined): number => {
        const vars = instance ? readVarMap(read, instance.map) ?? undefined : undefined;
        return numberIn(vars, 'start') === 1 ? fatigueDealt(numberIn(vars, 'damage') ?? 0, numberIn(vars, 'dmgcounter') ?? 0) : 0;
    };

    // The game keeps each stat as printed beside the value it has grown to.
    const printed = (vars: Vars): Record<string, number> => Object.fromEntries(ITEM_STATS.flatMap((stat) => {
        const value = numberIn(vars, `${stat}Orig`);
        return value === null ? [] : [[stat, value]];
    }));

    // The types an item was given on top of its own, each a reference to the type's sprite.
    // The game adds them to typeArray too, where they cannot be told from the item's own.
    // Two copies given the same type may bring it twice to the item they merge into.
    const addedTypes = (vars: Vars): string[] => [...new Set(readArray(read, vars.get(slot('extraTypes') ?? -1))
        .filter((entry) => entry.number !== null && entry.number >= 0)
        .map((entry) => typeKey(calibration.spriteNames.at(entry.number ?? 0) ?? ''))
        .filter((key) => key !== null))];

    const tempStats = (vars: Vars): Record<string, number> => Object
        .fromEntries(ITEM_STATS.map((stat) => [stat, numberIn(vars, `${stat}Temp`) ?? 0]));

    const rerollOf = (instance: Instance | undefined, globals: undefined | Vars): null | RerollState => {
        const vars = instance ? readVarMap(read, instance.map) ?? undefined : undefined;
        const price = numberIn(vars, 'price');
        return price === null
            ? null
            : {
                free : numberIn(globals, 'freeRerolls') ?? 0,
                lucky: numberIn(globals, 'luckyRerolls') ?? 0,
                price,
                rolls: numberIn(vars, 'rolls') ?? 0,
            };
    };

    const sample = (): Sample => {
        const now = Date.now();
        const instances = discover(now, false);
        lastInstanceCount = instances.length;

        if (MASKED.some((name) => slot(`_obf_${name}`) === undefined) && now >= nextNameRetry) {
            resolveRuntimeNames(memory, heap, calibration);
            nextNameRetry = now + NAME_RETRY_MS;
        }

        const globals = readVarMap(read, calibration.globalsMap) ?? undefined;
        const flag = (name: string): boolean => (numberIn(globals, name) ?? 0) !== 0;
        const key = numberIn(globals, '_xor_key');
        const masked = (name: string): null | number => {
            const value = numberIn(globals, `_obf_${name}`);
            return value === null || key === null ? null : unmask(value, key);
        };

        const named = (name: string): Instance | undefined => instances.find((instance) => instance.name === name);
        if (named('obj_ctrlGame')) {
            runSeenAt = now;
        }
        const inRun = runSeenAt === now || (now - runSeenAt < RUN_HOLD_MS && named(MENU) === undefined);
        const endScreen = flag('endScreen');
        const phase = describePhase(inRun, endScreen, flag('incombat'), flag('shopOpen'));
        const speed = Math.max(1, numberIn(globals, 'speedup') ?? 1);

        const items: LiveItem[] = [];
        const potions: Potion[] = [];
        const offers: ShopOffer[] = [];
        const rewards: ShopOffer[] = [];
        const yOf = (instance: Instance): number => read(instance.address + INSTANCE_Y, 4)?.readFloatLE(0) ?? Number.NaN;
        const shelves = instances.filter((instance) => SHELVES.includes(instance.name)).map(yOf);
        // With no shelf in sight there is nothing to tell a chest's choices by, and what is
        // offered is taken for the shop's: a purchase must never go unrecorded for it.
        const onShelf = (instance: Instance): boolean => {
            const y = yOf(instance);
            return shelves.length === 0 || shelves.some((shelf) => shelf - y > 0 && shelf - y < SHELF_REACH);
        };
        const characters: EncounterCharacter[] = [];
        const skills: EncounterSkill[] = [];
        const slots: SpecialSlot[] = [];
        const damageLog = slot('damageLog');
        const priceSlot = slot('price');
        for (const instance of inRun ? instances : []) {
            const offer = OFFER_NAME.exec(instance.name);
            const vars = readVarMap(read, instance.map);
            if (!vars) {
                continue;
            }
            if (characterObjects.has(instance.name)) {
                characters.push(characterOf(instance, vars));
            } else if (skillObjects.has(instance.name)) {
                skills.push(skillOf(instance, vars));
            } else if (specialSlotObjects.has(instance.name)) {
                slots.push(specialSlotOf(instance, vars));
            } else if (potionObjects.has(instance.name)) {
                const item = instance.name.replace(OBJECT_PREFIX, '');
                potions.push({
                    id   : instance.id,
                    item,
                    ...labelOf(instance, vars, item),
                    price: numberIn(vars, 'price') ?? 0,
                });
            } else if (offer && priceSlot !== undefined && vars.has(priceSlot)) {
                (onShelf(instance) ? offers : rewards).push({
                    frozen: (numberIn(vars, 'freezeShop') ?? 0) !== 0,
                    id    : instance.id,
                    item  : offer[1],
                    ...labelOf(instance, vars, offer[1]),
                    price : numberIn(vars, 'price') ?? 0,
                    sale  : numberIn(vars, 'sale') ?? 0,
                });
            } else if (damageLog !== undefined && vars.has(damageLog)) {
                const item = instance.name.replace(OBJECT_PREFIX, '');
                items.push({
                    addedTypes: addedTypes(vars),
                    base      : printed(vars),
                    buffs     : NEIGHBOURS.filter(([flag]) => (numberIn(vars, flag) ?? 0) !== 0).map(([, neighbour]) => neighbour),
                    counters  : fields(vars, ITEM_COUNTERS),
                    id        : instance.id,
                    item,
                    ...labelOf(instance, vars, item),
                    lasting   : fields(vars, ITEM_STATS),
                    price     : numberIn(vars, 'price') ?? 0,
                    ranged    : (numberIn(vars, 'ranged') ?? 0) !== 0,
                    slot      : numberIn(vars, 'slot') ?? 0,
                    stars     : numberIn(vars, 'triple') ?? 0,
                    stats     : currentStats(fields(vars, ITEM_STATS), tempStats(vars), speed, phase === 'combat'),
                    team      : numberIn(vars, 'team') ?? 0,
                });
            }
        }

        // Instance ids go up as objects are made, so this is the order the game made them in.
        const encounter = {
            characters: characters.sort((a, b) => a.id - b.id),
            skills    : skills.sort((a, b) => a.id - b.id),
        };

        // Packs are stored as references to objects named obj_typeMoon, obj_typeWitch and so on.
        const packs = readArray(read, globals?.get(slot('packs') ?? -1))
            .filter((entry) => entry.kind === KIND.ref && entry.number !== null)
            .map((entry) => packKey(calibration.objectNames.at(entry.number ?? -1) ?? ''))
            .filter((key) => key !== null);
        const perk = numberIn(globals, 'perkSelected');
        const enemyName = inRun ? opponentName(instances) : null;

        // A change of phase usually spawns objects in fresh memory, so look everywhere next time.
        if (phase !== lastPhase) {
            lastPhase = phase;
            lastFullScan = 0;
        }

        return {
            conceding       : inRun && named('obj_concede') !== undefined,
            day             : masked('day'),
            encounter,
            endScreen,
            enemy           : inRun ? hpBar(named('obj_enemyHp')) : null,
            enemyName,
            fatigue         : inRun ? fatigueOf(named('obj_suddenDeath')) : 0,
            gold            : masked('gold'),
            income          : masked('income'),
            inRun,
            items,
            lastMatch       : !inRun || endScreen ? stringIn(globals, 'match1', 8192) : null,
            level           : masked('level'),
            lives           : masked('lives'),
            luck            : masked('luck'),
            maxHp           : masked('playermaxhp'),
            mode            : describeMode(flag('duos'), flag('endless'), flag('ranked')),
            offers,
            opponent        : opponentOf(globals, enemyName),
            packs,
            perk            : perk === null ? null : `perk${String(perk)}`,
            phase,
            player          : inRun ? hpBar(named('obj_playerHp')) : null,
            potions,
            rating          : masked('rating'),
            reroll          : phase === 'shop' ? rerollOf(named('obj_reroll'), globals) : null,
            rewards,
            slots           : slots.sort((a, b) => a.slot - b.slot),
            speed,
            t               : now,
            totalDamage     : numberIn(globals, 'totalDamage') ?? 0,
            totalDamageEnemy: numberIn(globals, 'totalDamageEnemy') ?? 0,
            totalEnemyRating: numberIn(globals, 'totalEnemyRating'),
            trophies        : masked('trophies'),
            xp              : masked('playerxp'),
            xpMax           : masked('playermaxxp'),
        };
    };

    const globals = readVarMap(read, calibration.globalsMap) ?? undefined;

    return {
        close        : memory.close,
        gameDir      : calibration.gameDir,
        instanceCount: () => lastInstanceCount,
        isAlive      : memory.isAlive,
        sample,
        version      : stringIn(globals, 'version', 32),
    };
};

import {dirname, join} from 'node:path';

import type {ModuleInfo, ProcessMemory, Region} from './win32';

import {readObjects, readSpriteNames} from './datawin';
import {readCString, readVarMap} from './gm';
import {pointerBytes, scan} from './scan';
import {readPointer} from './win32';

// Everything needed to find the game's objects and variables in one running process.
// Nothing here is a fixed address: classes are found through their RTTI names and
// variables through the name tables, so most game updates need no change.
export interface Calibration {
    gameDir       : string;
    globalsMap    : number;
    instanceVtable: number;
    // Variable slot -> name. Grows as runtime-created names are resolved.
    names         : Map<number, string>;
    nameTable     : null | number;
    objectNames   : string[];
    // Object index -> index of the object it descends from, negative when it has none.
    objectParents : number[];
    // Variable name -> slot.
    slots         : Map<string, number>;
    spriteNames   : string[];
}

const FIRST_SLOT = 100_000;
const MAX_SLOTS = 100_000;
const IMAGE_CHUNK = 1 << 20;
const PAGE = 4096;
const IDENTIFIER = /^[A-Za-z_@$][\w@$.]*$/;
const KEY_VARIABLE = '_xor_key';
const ANCHOR_VARIABLES = ['totalDamageEnemy', 'bleedDamageLog', 'enemy_fake_name', 'perkSelected', 'shockDmgLog'];

const readImage = (memory: ProcessMemory, module: ModuleInfo): Buffer => {
    const image = Buffer.alloc(module.size);
    for (let offset = 0; offset < module.size; offset += IMAGE_CHUNK) {
        const length = Math.min(IMAGE_CHUNK, module.size - offset);
        if (memory.readInto(module.base + offset, image.subarray(offset), length)) {
            continue;
        }
        // Part of this chunk is unreadable, so take it page by page and leave gaps zeroed.
        for (let page = offset; page < offset + length; page += PAGE) {
            memory.readInto(module.base + page, image.subarray(page), Math.min(PAGE, module.size - page));
        }
    }
    return image;
};

// MSVC RTTI: the class's decorated name sits 16 bytes into its type descriptor, a
// "complete object locator" refers to that descriptor by RVA, and the slot just before
// the vtable points at the locator.
const findVtable = (image: Buffer, base: number, className: string): null | number => {
    const decorated = image.indexOf(`.?AV${className}@@\0`, 0, 'latin1');
    if (decorated === -1) {
        return null;
    }
    const descriptor = Buffer.alloc(4);
    descriptor.writeUInt32LE(decorated - 16);
    for (let at = image.indexOf(descriptor); at !== -1; at = image.indexOf(descriptor, at + 1)) {
        const locator = at - 12;
        const isLocator = locator >= 0
            && image.readUInt32LE(locator) === 1
            && image.readUInt32LE(locator + 4) === 0
            && image.readUInt32LE(locator + 20) === locator;
        const reference = isLocator ? image.indexOf(pointerBytes(base + locator)) : -1;
        if (reference !== -1) {
            return base + reference + 8;
        }
    }
    return null;
};

const identifierAt = (image: Buffer, offset: number): null | string => {
    const end = image.indexOf(0, offset);
    if (end <= offset || end - offset > 96) {
        return null;
    }
    const text = image.toString('latin1', offset, end);
    return IDENTIFIER.test(text) ? text : null;
};

// The compiled game holds a {char *name, int slot, int 0} record for every variable it
// names in code. Function records share the shape, and their names all start with gml_.
const readStaticNames = (image: Buffer, base: number): Map<number, string> => {
    const names = new Map<number, string>();
    for (let offset = 0; offset + 16 <= image.length; offset += 8) {
        const slot = image.readUInt32LE(offset + 8);
        if (slot < FIRST_SLOT || slot >= FIRST_SLOT + MAX_SLOTS || image.readUInt32LE(offset + 12) !== 0) {
            continue;
        }
        const text = readPointer(image, offset) - base;
        if (text <= 0 || text >= image.length || names.has(slot)) {
            continue;
        }
        const name = identifierAt(image, text);
        if (name && !name.startsWith('gml_')) {
            names.set(slot, name);
        }
    }
    return names;
};

// Global variables live on one runtime object: the one with the most variables, which
// must also hold the XOR key.
const findGlobals = (memory: ProcessMemory, heap: Region[], objectVtable: number, keySlot: number): null | number => {
    let best: null | number = null;
    let bestUsed = 0;
    for (const address of scan(memory, heap, pointerBytes(objectVtable), 8)) {
        const header = memory.read(address, 16);
        const map = header ? readPointer(header, 8) : 0;
        const counts = map ? memory.read(map, 8) : null;
        const used = counts ? counts.readInt32LE(4) : 0;
        if (counts && used > bestUsed && used <= counts.readInt32LE(0)) {
            best = map;
            bestUsed = used;
        }
    }
    return best !== null && readVarMap(memory.read, best)?.has(keySlot) ? best : null;
};

const nameAt = (memory: ProcessMemory, table: number, slot: number): null | string => {
    const entry = memory.read(table + (slot - FIRST_SLOT) * 8, 8);
    const name = entry ? readCString(memory.read, readPointer(entry, 0), 64) : null;
    return name && IDENTIFIER.test(name) ? name : null;
};

// The runtime keeps a flat char*[] of every variable name, indexed by slot. It is found
// through a name we already know: some entry points at a copy of that name, with the
// names of the neighbouring slots on either side. Old copies of the table can linger
// after it grows, so the copy that can name the most of the wanted slots wins.
const tableThrough = (memory: ProcessMemory, heap: Region[], names: Map<number, string>, anchor: number, wanted: number[]): null | number => {
    const text = Buffer.from(`\0${names.get(anchor) ?? ''}\0`, 'latin1');
    let best: null | number = null;
    let bestScore = -1;
    for (const copy of scan(memory, heap, text)) {
        for (const reference of scan(memory, heap, pointerBytes(copy + 1), 8)) {
            const table = reference - (anchor - FIRST_SLOT) * 8;
            if (nameAt(memory, table, anchor - 1) !== names.get(anchor - 1)
                || nameAt(memory, table, anchor + 1) !== names.get(anchor + 1)) {
                continue;
            }
            const score = wanted.filter((slot) => nameAt(memory, table, slot) !== null).length;
            if (score > bestScore) {
                best = table;
                bestScore = score;
            }
        }
    }
    return best;
};

// Function names share the static table but never reach the runtime one, so the anchor
// has to be a real variable. These are ones the reader depends on anyway.
const findNameTable = (memory: ProcessMemory, heap: Region[], calibration: Calibration, wanted: number[]): null | number => {
    const {names, slots} = calibration;
    for (const name of ANCHOR_VARIABLES) {
        const anchor = slots.get(name);
        if (anchor === undefined || !names.has(anchor - 1) || !names.has(anchor + 1)) {
            continue;
        }
        const table = tableThrough(memory, heap, names, anchor, wanted);
        if (table !== null) {
            return table;
        }
    }
    return null;
};

// Names the game creates at runtime (the masked _obf_ values) are not in the static table.
export const resolveRuntimeNames = (memory: ProcessMemory, heap: Region[], calibration: Calibration): void => {
    const globals = readVarMap(memory.read, calibration.globalsMap);
    const unknown = [...globals?.keys() ?? []].filter((slot) => slot >= FIRST_SLOT && !calibration.names.has(slot));
    if (unknown.length === 0) {
        return;
    }
    const canName = (table: null | number): table is number => table !== null
        && unknown.some((slot) => nameAt(memory, table, slot) !== null);
    if (!canName(calibration.nameTable)) {
        calibration.nameTable = findNameTable(memory, heap, calibration, unknown);
    }
    if (!canName(calibration.nameTable)) {
        return;
    }
    for (const slot of unknown) {
        const name = nameAt(memory, calibration.nameTable, slot);
        if (name) {
            calibration.names.set(slot, name);
            calibration.slots.set(name, slot);
        }
    }
};

export const calibrate = (memory: ProcessMemory, module: ModuleInfo, heap: Region[]): Calibration => {
    const image = readImage(memory, module);
    const instanceVtable = findVtable(image, module.base, 'CInstance');
    const objectVtable = findVtable(image, module.base, 'YYObjectBase');
    if (instanceVtable === null || objectVtable === null) {
        throw new Error('The game\'s runtime classes were not found. This build may not be a GameMaker YYC build.');
    }

    const names = readStaticNames(image, module.base);
    const slots = new Map([...names].map(([slot, name]) => [name, slot]));
    const keySlot = slots.get(KEY_VARIABLE);
    if (keySlot === undefined) {
        throw new Error('The game\'s variable table was not found, so values cannot be looked up by name.');
    }

    const globalsMap = findGlobals(memory, heap, objectVtable, keySlot);
    if (globalsMap === null) {
        throw new Error('The game\'s global variables were not found. It may still be starting up.');
    }

    const gameDir = dirname(module.path);
    const dataWin = join(gameDir, 'data.win');
    const objects = readObjects(dataWin);
    const calibration: Calibration = {
        gameDir,
        globalsMap,
        instanceVtable,
        names,
        nameTable    : null,
        objectNames  : objects.names,
        objectParents: objects.parents,
        slots,
        spriteNames  : readSpriteNames(dataWin),
    };
    resolveRuntimeNames(memory, heap, calibration);
    return calibration;
};

import {closeSync, openSync, readSync} from 'node:fs';

// data.win is an IFF-style file: "FORM", total size, then chunks of {4-char name, size, data}.
// Pointers inside a chunk are positions in the whole file, so a chunk keeps where it starts.

export interface Chunk {
    data : Buffer;
    start: number;
}

export interface ChunkLocation {
    size : number;
    start: number;
}

const HEADER_SIZE = 8;

export const readAt = (file: number, position: number, length: number): Buffer => {
    const buffer = Buffer.alloc(length);
    readSync(file, buffer, 0, length, position);
    return buffer;
};

export const locateChunks = (file: number): Map<string, ChunkLocation> => {
    const chunks = new Map<string, ChunkLocation>();
    const total = readAt(file, 0, HEADER_SIZE).readUInt32LE(4) + HEADER_SIZE;
    let position = HEADER_SIZE;
    while (position < total) {
        const header = readAt(file, position, HEADER_SIZE);
        const size = header.readUInt32LE(4);
        chunks.set(header.toString('latin1', 0, 4), {size, start: position + HEADER_SIZE});
        position += HEADER_SIZE + size;
    }
    return chunks;
};

export const readChunk = (file: number, location: ChunkLocation): Chunk => ({
    data : readAt(file, location.start, location.size),
    start: location.start,
});

// The entries of a chunk that is a list: a count, then a pointer to each entry.
export const entryPointers = (chunk: Chunk): number[] => Array.from(
    {length: chunk.data.readUInt32LE(0)},
    (_, index) => chunk.data.readUInt32LE(4 + index * 4)
);

// A string in the STRG chunk; its length sits just before it.
export const stringAt = (strings: Chunk, pointer: number): string => {
    const text = pointer - strings.start;
    return strings.data.toString('utf8', text, text + strings.data.readUInt32LE(text - 4));
};

// Every object in the game, by object index. A negative parent means the object has none.
export interface GameObjects {
    names  : string[];
    parents: number[];
}

export const OBJECT_PARENT = 28;
const MAX_LINEAGE = 16;
const PACK_PREFIX = 'obj_type';
const TYPE_PREFIX = 'spr_type';

// The key a pack goes by everywhere in the app: obj_typeMoon -> moon. Null for an object
// that is not named like a pack.
export const packKey = (objectName: string): null | string => (objectName.startsWith(PACK_PREFIX)
    ? objectName.slice(PACK_PREFIX.length).toLowerCase()
    : null);

// An item's type goes by the same key as the pack of that name: spr_typeElven -> elven.
// Null for a sprite that is not named like a type.
export const typeKey = (spriteName: string): null | string => (spriteName.startsWith(TYPE_PREFIX)
    ? spriteName.slice(TYPE_PREFIX.length).toLowerCase()
    : null);

// Each entry of the OBJT chunk starts with a pointer to its name and holds its parent's index.
const parseObjects = (objects: Chunk, strings: Chunk): GameObjects => {
    const entries = entryPointers(objects).map((entry) => entry - objects.start);
    return {
        names  : entries.map((entry) => stringAt(strings, objects.data.readUInt32LE(entry))),
        parents: entries.map((entry) => objects.data.readInt32LE(entry + OBJECT_PARENT)),
    };
};

export const readObjects = (dataWinPath: string): GameObjects => {
    const file = openSync(dataWinPath, 'r');
    try {
        const chunks = locateChunks(file);
        const objectsAt = chunks.get('OBJT');
        const stringsAt = chunks.get('STRG');
        return objectsAt && stringsAt
            ? parseObjects(readChunk(file, objectsAt), readChunk(file, stringsAt))
            : {names: [], parents: []};
    } finally {
        closeSync(file);
    }
};

// Every sprite's name, by sprite index. Each entry of the SPRT chunk starts with a pointer to it.
export const readSpriteNames = (dataWinPath: string): string[] => {
    const file = openSync(dataWinPath, 'r');
    try {
        const chunks = locateChunks(file);
        const spritesAt = chunks.get('SPRT');
        const stringsAt = chunks.get('STRG');
        if (!spritesAt || !stringsAt) {
            return [];
        }
        const sprites = readChunk(file, spritesAt);
        const strings = readChunk(file, stringsAt);
        return entryPointers(sprites).map((entry) => stringAt(strings, sprites.data.readUInt32LE(entry - sprites.start)));
    } finally {
        closeSync(file);
    }
};

// Names of the objects that descend from the named one, however many levels down.
export const descendantsOf = ({names, parents}: GameObjects, ancestor: string): Set<string> => {
    const target = names.indexOf(ancestor);
    const found = new Set<string>();
    if (target === -1) {
        return found;
    }
    names.forEach((name, index) => {
        let parent = parents[index] ?? -1;
        for (let depth = 0; depth < MAX_LINEAGE && parent >= 0; depth += 1) {
            if (parent === target) {
                found.add(name);
                return;
            }
            parent = parents[parent] ?? -1;
        }
    });
    return found;
};

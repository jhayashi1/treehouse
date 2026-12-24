// Readers for the GameMaker runtime's in-memory values. Everything goes through a `Read`
// function, so the decoding can be tested against plain buffers.
//
// Layouts below were worked out against Oaken Tower 0.6.5.2 (64-bit YYC build):
//   RValue    16 bytes: value at +0, kind in the low 24 bits at +12
//   var map   {int size, int used, int mask, int grow, Element *elements at +16}
//   Element   {RValue *value at +0, int slot at +8, uint hash at +12}, hash 0 = empty
//   string    RValue points at {char *text at +0, int refs at +8, int length at +12}
//   array     RValue points at an object with {RValue *items at +8, int length at +0x24}

export type Read = (address: number, length: number) => Buffer | null;

export interface RValue {
    kind   : number;
    number : null | number;
    pointer: number;
}

export interface StringPlace {
    length: number;
    // The address of the text itself.
    text  : number;
}

export const KIND = {
    array    : 2,
    bool     : 13,
    int32    : 7,
    int64    : 10,
    object   : 6,
    real     : 0,
    ref      : 15,
    string   : 1,
    undefined: 5,
    unset    : 0xFFFFFF,
} as const;

const RVALUE_SIZE = 16;
const MAP_HEADER_SIZE = 24;
const MAP_ELEMENT_SIZE = 16;
const MAX_MAP_SIZE = 65_536;
const ARRAY_ITEMS_OFFSET = 0x08;
const ARRAY_LENGTH_OFFSET = 0x24;
const ARRAY_HEADER_SIZE = 0x28;

const readPointer = (buffer: Buffer, offset: number): number => buffer.readUInt32LE(offset)
    + buffer.readUInt32LE(offset + 4) * 0x1_0000_0000;

const numberOf = (buffer: Buffer, offset: number, kind: number): null | number => {
    switch (kind) {
        case KIND.bool:
        case KIND.real:
            return buffer.readDoubleLE(offset);
        case KIND.int32:
        case KIND.ref:
            return buffer.readInt32LE(offset);
        case KIND.int64:
            return Number(buffer.readBigInt64LE(offset));
        default:
            return null;
    }
};

export const decodeRValue = (buffer: Buffer, offset = 0): RValue => {
    const kind = buffer.readUInt32LE(offset + 12) & 0xFFFFFF;
    return {kind, number: numberOf(buffer, offset, kind), pointer: readPointer(buffer, offset)};
};

const readRValue = (read: Read, address: number): null | RValue => {
    const buffer = read(address, RVALUE_SIZE);
    return buffer ? decodeRValue(buffer) : null;
};

// Variable slot -> address of its RValue, for one object's variables.
export const readVarMap = (read: Read, mapAddress: number): Map<number, number> | null => {
    const header = read(mapAddress, MAP_HEADER_SIZE);
    if (!header) {
        return null;
    }
    const size = header.readInt32LE(0);
    const used = header.readInt32LE(4);
    if (size <= 0 || size > MAX_MAP_SIZE || used < 0 || used > size) {
        return null;
    }
    const elements = read(readPointer(header, 16), size * MAP_ELEMENT_SIZE);
    if (!elements) {
        return null;
    }
    const slots = new Map<number, number>();
    for (let offset = 0; offset < elements.length; offset += MAP_ELEMENT_SIZE) {
        if (elements.readUInt32LE(offset + 12) !== 0) {
            slots.set(elements.readInt32LE(offset + 8), readPointer(elements, offset));
        }
    }
    return slots;
};

export const readNumber = (read: Read, address: number | undefined): null | number => {
    if (address === undefined) {
        return null;
    }
    return readRValue(read, address)?.number ?? null;
};

export const readCString = (read: Read, address: number, maxLength: number): null | string => {
    // A string near the end of a readable region can fail at full length, so retry shorter.
    const buffer = read(address, maxLength) ?? read(address, 16);
    if (!buffer) {
        return null;
    }
    const end = buffer.indexOf(0);
    return buffer.toString('utf8', 0, end === -1 ? buffer.length : end);
};

// Where a string value keeps its text and how long that is, without reading the text. The
// game never changes a string in place: a new value is a new text somewhere else.
export const locateString = (read: Read, address: number | undefined): null | StringPlace => {
    if (address === undefined) {
        return null;
    }
    const value = readRValue(read, address);
    if (value?.kind !== KIND.string) {
        return null;
    }
    const ref = read(value.pointer, 16);
    return ref ? {length: ref.readInt32LE(12), text: readPointer(ref, 0)} : null;
};

export const readString = (read: Read, address: number | undefined, maxLength = 256): null | string => {
    const place = locateString(read, address);
    if (!place) {
        return null;
    }
    const wanted = place.length > 0 && place.length < maxLength ? place.length + 1 : maxLength;
    return readCString(read, place.text, wanted);
};

export const readArray = (read: Read, address: number | undefined, limit = 64): RValue[] => {
    if (address === undefined) {
        return [];
    }
    const value = readRValue(read, address);
    if (value?.kind !== KIND.array) {
        return [];
    }
    const header = read(value.pointer, ARRAY_HEADER_SIZE);
    if (!header) {
        return [];
    }
    const length = Math.min(header.readInt32LE(ARRAY_LENGTH_OFFSET), limit);
    const items = length > 0 ? read(readPointer(header, ARRAY_ITEMS_OFFSET), length * RVALUE_SIZE) : null;
    if (!items) {
        return [];
    }
    return Array.from({length}, (_, index) => decodeRValue(items, index * RVALUE_SIZE));
};

// The game stores its core run values XORed with a per-session key. Values can exceed
// 32 bits, so the XOR is done on BigInts.
export const unmask = (masked: number, key: number): number => Number(BigInt(Math.trunc(masked)) ^ BigInt(Math.trunc(key)));

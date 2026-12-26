import {describe, expect, it} from 'vitest';

import type {Read} from '../../src/reader/gm';

import {decodeRValue, KIND, locateString, readArray, readNumber, readString, readVarMap, unmask} from '../../src/reader/gm';

// A stand-in for process memory: blocks of bytes at made-up addresses.
const memoryOf = (blocks: Record<number, Buffer>): Read => (address, length) => {
    for (const [base, data] of Object.entries(blocks)) {
        const offset = address - Number(base);
        if (offset >= 0 && offset + length <= data.length) {
            return data.subarray(offset, offset + length);
        }
    }
    return null;
};

const pointer = (address: number): Buffer => {
    const bytes = Buffer.alloc(8);
    bytes.writeBigUInt64LE(BigInt(address));
    return bytes;
};

const rvalue = (kind: number, write: (bytes: Buffer) => void): Buffer => {
    const bytes = Buffer.alloc(16);
    write(bytes);
    bytes.writeUInt32LE(kind, 12);
    return bytes;
};

const real = (value: number): Buffer => rvalue(KIND.real, (bytes) => bytes.writeDoubleLE(value));

const reference = (kind: number, address: number): Buffer => rvalue(kind, (bytes) => pointer(address).copy(bytes));

describe('decodeRValue', () => {
    it('reads reals, 32-bit and 64-bit integers and booleans as numbers', () => {
        expect(decodeRValue(real(4.1)).number).toBe(4.1);
        expect(decodeRValue(rvalue(KIND.int32, (bytes) => bytes.writeInt32LE(-7))).number).toBe(-7);
        expect(decodeRValue(rvalue(KIND.int64, (bytes) => bytes.writeBigInt64LE(1_000_000_000_331_977n))).number)
            .toBe(1_000_000_000_331_977);
        expect(decodeRValue(rvalue(KIND.bool, (bytes) => bytes.writeDoubleLE(1))).number).toBe(1);
    });

    it('has no number for unset values and ignores the flag bits above the kind', () => {
        expect(decodeRValue(rvalue(KIND.unset, () => undefined)).number).toBeNull();
        expect(decodeRValue(rvalue(0x0100_0000 | KIND.real, (bytes) => bytes.writeDoubleLE(2))).number).toBe(2);
    });
});

describe('readVarMap', () => {
    const elements = Buffer.alloc(4 * 16);
    pointer(0x9000).copy(elements, 0);
    elements.writeInt32LE(100_888, 8);
    elements.writeUInt32LE(0xABCD, 12);
    pointer(0x9010).copy(elements, 32);
    elements.writeInt32LE(103_081, 40);
    elements.writeUInt32LE(0x1234, 44);

    const header = (size: number, used: number): Buffer => {
        const bytes = Buffer.alloc(24);
        bytes.writeInt32LE(size, 0);
        bytes.writeInt32LE(used, 4);
        pointer(0x2000).copy(bytes, 16);
        return bytes;
    };

    it('maps each used slot to the address of its value and skips empty entries', () => {
        const read = memoryOf({0x1000: header(4, 2), 0x2000: elements});

        expect(readVarMap(read, 0x1000)).toEqual(new Map([[100_888, 0x9000], [103_081, 0x9010]]));
    });

    it('rejects memory that does not look like a map', () => {
        expect(readVarMap(memoryOf({0x1000: header(4, 9), 0x2000: elements}), 0x1000)).toBeNull();
        expect(readVarMap(memoryOf({0x1000: header(1_000_000, 2)}), 0x1000)).toBeNull();
        expect(readVarMap(memoryOf({}), 0x1000)).toBeNull();
    });
});

describe('readNumber and readString', () => {
    const text = Buffer.from('Petal Staff\0junk');
    const stringRef = Buffer.alloc(16);
    pointer(0x4000).copy(stringRef);
    stringRef.writeInt32LE(11, 12);
    const read = memoryOf({
        0x3000: reference(KIND.string, 0x3800),
        0x3800: stringRef,
        0x4000: text,
        0x5000: real(35),
    });

    it('follows a string value to its text', () => {
        expect(readString(read, 0x3000)).toBe('Petal Staff');
    });

    it('says where a string is and how long, without reading its text', () => {
        expect(locateString(read, 0x3000)).toEqual({length: 11, text: 0x4000});
        expect(locateString(read, 0x5000)).toBeNull();
        expect(locateString(read, undefined)).toBeNull();
    });

    it('returns null for a missing variable or the wrong kind of value', () => {
        expect(readNumber(read, undefined)).toBeNull();
        expect(readNumber(read, 0x5000)).toBe(35);
        expect(readString(read, 0x5000)).toBeNull();
        expect(readNumber(read, 0x7777)).toBeNull();
    });
});

describe('readArray', () => {
    it('reads the items an array value points at, up to the limit', () => {
        const header = Buffer.alloc(0x28);
        pointer(0x6100).copy(header, 0x08);
        header.writeInt32LE(3, 0x24);
        const read = memoryOf({
            0x6000: reference(KIND.array, 0x6080),
            0x6080: header,
            0x6100: Buffer.concat([real(5), real(4), real(1)]),
        });

        expect(readArray(read, 0x6000).map((entry) => entry.number)).toEqual([5, 4, 1]);
        expect(readArray(read, 0x6000, 2)).toHaveLength(2);
        expect(readArray(read, undefined)).toEqual([]);
    });
});

describe('unmask', () => {
    it('undoes the game\'s XOR masking, including values past 32 bits', () => {
        // Readings from a real session: key 856265, masked gold 856200, masked rating 854448.
        expect(unmask(856_200, 856_265)).toBe(65);
        expect(unmask(854_448, 856_265)).toBe(6521);
        expect(unmask(1_000_000_000_331_977, 856_265)).toBe(1_000_000_000_000_000);
    });
});

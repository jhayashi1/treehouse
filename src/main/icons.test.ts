import {inflateSync} from 'node:zlib';
import {describe, expect, it} from 'vitest';

import type {Frame, Image} from './icons';

import {DRAWN_SYMBOLS, STAT_LABELS} from '../renderer/lib/symbols';
import {cutIcon, decodePage, decodeQoi, encodePng, SYMBOL_SPRITES, trimmed} from './icons';

const qoi = (width: number, height: number, codes: number[]): Buffer => {
    const header = Buffer.alloc(12);
    header.write('fioq', 'latin1');
    header.writeUInt16LE(width, 4);
    header.writeUInt16LE(height, 6);
    header.writeUInt32LE(codes.length, 8);
    return Buffer.concat([header, Buffer.from(codes)]);
};

const pixels = (image: Image): number[][] => Array.from(
    {length: image.width * image.height},
    (_, index) => [...image.data.subarray(index * 4, index * 4 + 4)]
);

const frame = (overrides: Partial<Frame>): Frame => ({
    boundHeight : 4,
    boundWidth  : 4,
    page        : 0,
    sourceHeight: 2,
    sourceWidth : 2,
    sourceX     : 1,
    sourceY     : 1,
    targetX     : 1,
    targetY     : 1,
    ...overrides,
});

// A 4x4 page, clear except for an opaque red 2x2 square in the middle.
const page = (): Image => {
    const data = Buffer.alloc(4 * 4 * 4);
    for (const index of [5, 6, 9, 10]) {
        data.set([255, 0, 0, 255], index * 4);
    }
    return {data, height: 4, width: 4};
};

describe('decodeQoi', () => {
    it('reads whole colours, small changes, repeats and colours seen before', () => {
        const image = decodeQoi(qoi(3, 2, [
            // A whole colour: red 10, green 20, blue 30, alpha 255.
            0xFF, 10, 20, 30, 255,
            // A small change: red +1, green -1, blue 0.
            0x9C,
            // The same colour for this pixel and one more.
            0x41,
            // The colour stored in slot 63, which is the first one.
            0x3F,
            // A medium change: red -3, green +2, blue -1.
            0xDD, 0x2F,
        ]));

        expect(image).toMatchObject({height: 2, width: 3});
        expect(pixels(image)).toEqual([
            [10, 20, 30, 255],
            [11, 19, 30, 255],
            [11, 19, 30, 255],
            [11, 19, 30, 255],
            [10, 20, 30, 255],
            [7, 22, 29, 255],
        ]);
    });

    it('reads single channels, large changes with alpha, and long repeats', () => {
        const image = decodeQoi(qoi(35, 1, [
            // Alpha alone, set to 128.
            0xF1, 128,
            // A large change: red +5, green -4, blue 0, alpha -2.
            0xE2, 0xF0, 0x1E,
            // A long repeat: this pixel and 32 more.
            0x60, 0x00,
        ]));

        const [first, second, ...rest] = pixels(image);
        expect(first).toEqual([0, 0, 0, 128]);
        expect(second).toEqual([5, 252, 0, 126]);
        expect(rest).toHaveLength(33);
        expect(rest.every((pixel) => pixel.join() === '5,252,0,126')).toBe(true);
    });

    it('rejects data that is not a GameMaker image', () => {
        expect(() => decodeQoi(Buffer.from('qoif then the rest'))).toThrow('Not a GameMaker QOI image');
    });
});

describe('decodePage', () => {
    it('reads a bare image and gives up on formats it does not know', () => {
        expect(decodePage(qoi(1, 1, [0xFF, 1, 2, 3, 4]))?.data).toEqual(Buffer.from([1, 2, 3, 4]));
        expect(decodePage(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    });
});

describe('cutIcon', () => {
    it('places the stored rectangle inside the sprite\'s full size', () => {
        const icon = cutIcon(page(), frame({}), 4);

        expect(icon).toMatchObject({height: 4, width: 4});
        expect(pixels(icon).map((pixel) => pixel[3])).toEqual([0, 0, 0, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 0, 0, 0]);
    });

    it('shrinks by whole steps and keeps colour clean at soft edges', () => {
        const icon = cutIcon(page(), frame({}), 2);

        // Each quarter holds one red pixel and three clear ones: still pure red, a quarter as solid.
        expect(icon).toMatchObject({height: 2, width: 2});
        expect(pixels(icon)).toEqual(Array.from({length: 4}, () => [255, 0, 0, 64]));
    });

    it('moves a rectangle that was stored elsewhere on the page', () => {
        const icon = cutIcon(page(), frame({boundHeight: 2, boundWidth: 2, targetX: 0, targetY: 0}), 2);

        expect(pixels(icon)).toEqual(Array.from({length: 4}, () => [255, 0, 0, 255]));
    });
});

describe('SYMBOL_SPRITES', () => {
    it('names a sprite for every symbol the screens draw, and no others', () => {
        const fromTheGame = Object.keys(STAT_LABELS).filter((stat) => !DRAWN_SYMBOLS.some((drawn) => drawn === stat));

        expect(Object.keys(SYMBOL_SPRITES).toSorted()).toEqual(fromTheGame.map((stat) => `ui:${stat}`).toSorted());
    });
});

describe('trimmed', () => {
    it('drops the empty edges, so the picture starts where its pixels do', () => {
        const icon = cutIcon(page(), trimmed(frame({})), Number.POSITIVE_INFINITY);

        expect(icon).toMatchObject({height: 2, width: 2});
        expect(pixels(icon)).toEqual(Array.from({length: 4}, () => [255, 0, 0, 255]));
    });
});

describe('encodePng', () => {
    it('writes a valid PNG that holds the same pixels', () => {
        const image = page();
        const png = encodePng(image);

        expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
        expect(png.toString('latin1', 12, 16)).toBe('IHDR');
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([4, 4]);
        expect(png.toString('latin1', 37, 41)).toBe('IDAT');
        expect(png.subarray(-8, -4).toString('latin1')).toBe('IEND');

        const rows = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
        expect(rows).toHaveLength(4 * (4 * 4 + 1));
        // The second row: its filter byte, a clear pixel, two red ones, a clear one.
        expect([...rows.subarray(17, 34)]).toEqual([0, 0, 0, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0]);
    });
});

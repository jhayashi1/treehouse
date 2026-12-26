import {closeSync, existsSync, openSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {crc32, deflateSync} from 'node:zlib';
import Bunzip from 'seek-bzip';

import type {Chunk, GameObjects} from '../../reader/datawin';

import {descendantsOf, entryPointers, locateChunks, OBJECT_PARENT, packKey, readAt, readChunk, readObjects, stringAt} from '../../reader/datawin';
import {SPECIAL_SLOT_PARENT, specialSlotKey} from '../../reader/tower';

// Item icons, perk pictures, pack plates, the game's own symbols for a run's and an item's
// figures, the frames it draws around special slots, the pictures of encounter skills and
// characters, and the towers and backdrops behind a run, cut out of the texture pages in the installed game's data.win and kept
// in the app's own cache. None are bundled with the app.
//
// An item is an object with a shop twin: obj_huntersTome and obj_huntersTomeShop. The
// object names its sprite, the sprite's first frame names a rectangle on a texture page,
// and the page is a QOI image (GameMaker's own flavour) that is usually bzip2-compressed.

export interface Frame {
    // The sprite's full size; the stored rectangle can be smaller, with the empty edges cut off.
    boundHeight : number;
    boundWidth  : number;
    page        : number;
    sourceHeight: number;
    sourceWidth : number;
    sourceX     : number;
    sourceY     : number;
    // Where the stored rectangle sits inside the full size.
    targetX     : number;
    targetY     : number;
}

export interface Image {
    // Four bytes a pixel: red, green, blue, alpha.
    data  : Buffer;
    height: number;
    width : number;
}

// Icons are shown at about 20 px; twice that keeps them sharp on dense screens.
const ICON_SIZE = 40;
// Items are drawn at up to 80 px on the Live page, so they are kept as the game has them.
const ITEM_SIZE = 96;
// Perk pictures hold more detail and are shown at up to 36 px.
const PERK_SIZE = 72;
// A pack's plate is kept pixel for pixel: its frame is a pixel or two thick and is drawn
// at that size, so shrinking would smear it.
const FULL_SIZE = Number.POSITIVE_INFINITY;
const OBJECT_PREFIX = 'obj_';
const SHOP_SUFFIX = 'Shop';
// A perk's sprite carries the key the game's own record of a run names it by: spr_perk24.
const PERK_SPRITE = /^spr_(perk\d+)$/;
// A pack is an object below this one, such as obj_typeArcane. Its sprite is a tinted plate
// in a thin frame with nothing written on it: the game letters the name on top as it draws.
const PACK_PARENT = 'obj_typeParent';
// The characters met in an encounter and the skills they offer are objects below these.
const CHARACTER_PARENT = 'obj_encounterParent';
const POTION_PARENT = 'obj_potionParent';
const SKILL_PARENT = 'obj_encounterSkillParent';
// A character is drawn tall and narrow, and the Live page shows only the head and shoulders.
const CHARACTER_SIZE = 260;
const SPRITE_PREFIX = /^spr_/;
const QOI_HEADER = 12;
// Raised whenever the set of pictures changes, so that a cache made by an older version
// of the app is cut again.
const CACHE_VERSION = 15;
// A special slot's frame is drawn around a whole tower cell, not at icon size, so it is
// kept as large as the game has it (140 px). Its key is slot:night, slot:time and so on.
const SLOT_FRAME_PREFIX = 'slot:';
const SLOT_FRAME_SIZE = 140;

// The sprites of the counters along the top of the game's screen (obj_lifeCounter,
// obj_trophyCounter, obj_dayCounter), of the coin beside the gold earned in a fight, and of
// the symbols the game draws beside an item's figures (its spr_icon family, named after
// what each one stands for; triggers shares spr_iconMulticast, and shock damage, which has
// no sprite of its own, takes the shock cloud with a plus). The keys hold a
// colon, which no item key can; so do perk:perk24, pack:arcane and slot:night.
export const SYMBOL_SPRITES: Record<string, string> = {
    'ui:artillery'  : 'spr_iconBow',
    'ui:bleed'      : 'spr_iconBleed',
    'ui:bleedDamage': 'spr_iconBleedDmg',
    'ui:burn'       : 'spr_iconBurn',
    'ui:charges'    : 'spr_iconCharges',
    'ui:cleansed'   : 'spr_iconCleanse',
    'ui:cooldown'   : 'spr_iconCooldown',
    'ui:crit'       : 'spr_iconCrit',
    'ui:damage'     : 'spr_iconSword',
    'ui:day'        : 'spr_dayNew',
    'ui:fatigue'    : 'spr_suddenDeathSkull',
    'ui:freeze'     : 'spr_iconFreezeSmall',
    'ui:generated'  : 'spr_iconGenerated',
    'ui:gold'       : 'spr_coin',
    'ui:haste'      : 'spr_iconHaste',
    'ui:heal'       : 'spr_iconHeal',
    'ui:income'     : 'spr_iconIncome',
    'ui:level'      : 'spr_iconXP',
    'ui:lifesteal'  : 'spr_iconLifesteal',
    'ui:lives'      : 'spr_heartNew',
    'ui:lucky'      : 'spr_luckyRerollsSmall',
    'ui:maxhp'      : 'spr_iconHeart',
    'ui:multicast'  : 'spr_iconMulticast',
    'ui:poison'     : 'spr_iconPoison',
    'ui:reroll'     : 'spr_iconRoll',
    'ui:shield'     : 'spr_iconShield',
    'ui:shock'      : 'spr_iconShock',
    'ui:shockDamage': 'spr_iconShock2',
    'ui:slow'       : 'spr_iconSlow',
    'ui:stars'      : 'spr_star',
    'ui:triggers'   : 'spr_iconMulticast',
    'ui:trophies'   : 'spr_trophyNew',
};

// What the Live page is staged with: the tower and the scenes the game draws behind it, the
// frame of a tower cell for each number of stars, and a chest. A player can wear another
// tower, which the app does not read, so everyone gets the game's usual one.
const STAGE_SPRITES: Record<string, string> = {
    'stage:chest'    : 'spr_treasureChest',
    'stage:encounter': 'spr_bgLavender',
    'stage:fight'    : 'spr_bgFight',
    'stage:frame0'   : 'spr_newBorder',
    'stage:frame1'   : 'spr_newBorder1Star',
    'stage:frame2'   : 'spr_newBorder2Star',
    'stage:frame3'   : 'spr_newBorder3Star',
    'stage:shop'     : 'spr_bgShop',
    'stage:tower'    : 'spr_towerOaken',
};
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

// Reads a field of the given width as a signed number.
const signed = (value: number, bits: number): number => (value << (32 - bits)) >> (32 - bits);

// GameMaker's QOI: "fioq", width and height (16 bits each), data length, then the pixels.
// It follows an early draft of the format, so the codes differ from published QOI.
export const decodeQoi = (bytes: Uint8Array): Image => {
    const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.toString('latin1', 0, 4) !== 'fioq') {
        throw new Error('Not a GameMaker QOI image');
    }
    const width = view.readUInt16LE(4);
    const height = view.readUInt16LE(6);
    const end = QOI_HEADER + view.readUInt32LE(8);
    const data = Buffer.alloc(width * height * 4);
    const seen = new Uint8Array(64 * 4);
    let red = 0;
    let green = 0;
    let blue = 0;
    let alpha = 255;
    let run = 0;
    let position = QOI_HEADER;

    // This runs once for each of a page's four million pixels, so it stays plain:
    // no arrays or objects are made along the way.
    for (let pixel = 0; pixel < data.length; pixel += 4) {
        if (run > 0) {
            run -= 1;
        } else if (position < end) {
            const first = view[position];
            position += 1;
            if ((first & 0xC0) === 0x00) {
                const slot = first << 2;
                red = seen[slot];
                green = seen[slot + 1];
                blue = seen[slot + 2];
                alpha = seen[slot + 3];
            } else if ((first & 0xE0) === 0x40) {
                run = first & 0x1F;
            } else if ((first & 0xE0) === 0x60) {
                run = (((first & 0x1F) << 8) | view[position]) + 32;
                position += 1;
            } else if ((first & 0xC0) === 0x80) {
                red += signed(first >> 4, 2);
                green += signed(first >> 2, 2);
                blue += signed(first, 2);
            } else if ((first & 0xE0) === 0xC0) {
                const second = view[position];
                position += 1;
                red += signed(first, 5);
                green += signed(second >> 4, 4);
                blue += signed(second, 4);
            } else if ((first & 0xF0) === 0xE0) {
                const merged = (first << 16) | (view[position] << 8) | view[position + 1];
                position += 2;
                red += signed(merged >> 15, 5);
                green += signed(merged >> 10, 5);
                blue += signed(merged >> 5, 5);
                alpha += signed(merged, 5);
            } else {
                // The low four bits say which channels follow as whole bytes.
                if (first & 8) {
                    red = view[position];
                    position += 1;
                }
                if (first & 4) {
                    green = view[position];
                    position += 1;
                }
                if (first & 2) {
                    blue = view[position];
                    position += 1;
                }
                if (first & 1) {
                    alpha = view[position];
                    position += 1;
                }
            }
            red &= 0xFF;
            green &= 0xFF;
            blue &= 0xFF;
            alpha &= 0xFF;
            const slot = ((red ^ green ^ blue ^ alpha) & 63) << 2;
            seen[slot] = red;
            seen[slot + 1] = green;
            seen[slot + 2] = blue;
            seen[slot + 3] = alpha;
        }
        data[pixel] = red;
        data[pixel + 1] = green;
        data[pixel + 2] = blue;
        data[pixel + 3] = alpha;
    }
    return {data, height, width};
};

// One texture page as stored in the file: bzip2 around QOI ("2zoq"), or QOI alone.
// Null when the page is in a format this cannot read, such as PNG.
export const decodePage = (bytes: Buffer): Image | null => {
    const magic = bytes.toString('latin1', 0, 4);
    if (magic === 'fioq') {
        return decodeQoi(bytes);
    }
    if (magic !== '2zoq') {
        return null;
    }
    // Newer builds put the unpacked length between the size and the bzip2 stream.
    const stream = bytes.toString('latin1', 8, 11) === 'BZh' ? 8 : 12;
    return decodeQoi(Bunzip.decode(bytes.subarray(stream)));
};

// The same picture without the empty edges around what is stored.
export const trimmed = (frame: Frame): Frame => ({
    ...frame,
    boundHeight: frame.sourceHeight,
    boundWidth : frame.sourceWidth,
    targetX    : 0,
    targetY    : 0,
});

// Cuts one sprite out of its page and shrinks it to icon size. Colour is weighted by
// opacity while shrinking, so transparent pixels do not darken the edges.
export const cutIcon = (page: Image, frame: Frame, size = ICON_SIZE): Image => {
    const factor = Math.max(1, Math.round(Math.max(frame.boundWidth, frame.boundHeight) / size));
    const width = Math.ceil(frame.boundWidth / factor);
    const height = Math.ceil(frame.boundHeight / factor);
    const sums = new Float64Array(width * height * 4);

    for (let y = 0; y < frame.sourceHeight; y += 1) {
        for (let x = 0; x < frame.sourceWidth; x += 1) {
            const from = ((frame.sourceY + y) * page.width + frame.sourceX + x) * 4;
            const to = (Math.floor((frame.targetY + y) / factor) * width + Math.floor((frame.targetX + x) / factor)) * 4;
            const alpha = page.data[from + 3];
            sums[to] += page.data[from] * alpha;
            sums[to + 1] += page.data[from + 1] * alpha;
            sums[to + 2] += page.data[from + 2] * alpha;
            sums[to + 3] += alpha;
        }
    }

    const data = Buffer.alloc(width * height * 4);
    for (let pixel = 0; pixel < data.length; pixel += 4) {
        const alpha = sums[pixel + 3];
        if (alpha > 0) {
            data[pixel] = Math.round(sums[pixel] / alpha);
            data[pixel + 1] = Math.round(sums[pixel + 1] / alpha);
            data[pixel + 2] = Math.round(sums[pixel + 2] / alpha);
            data[pixel + 3] = Math.round(alpha / (factor * factor));
        }
    }
    return {data, height, width};
};

const pngChunk = (type: string, body: Buffer): Buffer => {
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const framed = Buffer.alloc(typed.length + 8);
    framed.writeUInt32BE(body.length, 0);
    typed.copy(framed, 4);
    framed.writeUInt32BE(crc32(typed), typed.length + 4);
    return framed;
};

export const encodePng = (image: Image): Buffer => {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(image.width, 0);
    header.writeUInt32BE(image.height, 4);
    // 8 bits a channel, colour with alpha, no interlacing.
    header.set([8, 6, 0, 0, 0], 8);

    // Each row is prefixed with its filter type; 0 is "none".
    const rowLength = image.width * 4;
    const rows = Buffer.alloc((rowLength + 1) * image.height);
    for (let y = 0; y < image.height; y += 1) {
        image.data.copy(rows, y * (rowLength + 1) + 1, y * rowLength, (y + 1) * rowLength);
    }
    return Buffer.concat([
        PNG_SIGNATURE,
        pngChunk('IHDR', header),
        pngChunk('IDAT', deflateSync(rows)),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
};

// The first frame of a sprite, as a pointer into the TPAG chunk. Null for sprites that
// are not plain images.
const firstFramePointer = (sprites: Chunk, entry: number): null | number => {
    const at = entry - sprites.start;
    // GameMaker Studio 2 marks its sprites with -1 here and then a format version;
    // later versions add a field each before the frame list.
    const modern = sprites.data.readInt32LE(at + 56) === -1;
    const version = modern ? sprites.data.readInt32LE(at + 60) : 0;
    if (modern && sprites.data.readInt32LE(at + 64) !== 0) {
        return null;
    }
    const frames = at + (modern ? 76 + (version >= 2 ? 4 : 0) + (version >= 3 ? 4 : 0) : 56);
    return sprites.data.readUInt32LE(frames) > 0 ? sprites.data.readUInt32LE(frames + 4) : null;
};

const readFrame = (pages: Chunk, pointer: number): Frame => {
    const at = pointer - pages.start;
    const field = (index: number): number => pages.data.readUInt16LE(at + index * 2);
    return {
        boundHeight : field(9),
        boundWidth  : field(8),
        page        : pages.data.readInt16LE(at + 20),
        sourceHeight: field(3),
        sourceWidth : field(2),
        sourceX     : field(0),
        sourceY     : field(1),
        targetX     : field(4),
        targetY     : field(5),
    };
};

// One picture to cut: where it is, and the longest side it is shrunk to fit.
interface Cut {
    frame: Frame;
    size : number;
}

// Key -> the picture to cut for it. The keys are an item's (huntersTome), a symbol's
// (ui:lives), a perk's (perk:perk24), a pack's (pack:arcane), a special slot's (slot:night),
// an encounter skill's (encounter:benediction) and an encounter character's
// (character:chooseDraven), and the Live page's scenery (stage:tower). A symbol whose sprite the game no longer has is left out.
const readCuts = (file: number, lineage: GameObjects): Map<string, Cut> => {
    const specialSlots = descendantsOf(lineage, SPECIAL_SLOT_PARENT);
    const characters = descendantsOf(lineage, CHARACTER_PARENT);
    const potions = descendantsOf(lineage, POTION_PARENT);
    const skills = descendantsOf(lineage, SKILL_PARENT);
    const chunks = locateChunks(file);
    const [objectsAt, spritesAt, pagesAt, stringsAt] = ['OBJT', 'SPRT', 'TPAG', 'STRG'].map((name) => chunks.get(name));
    const cuts = new Map<string, Cut>();
    if (!objectsAt || !spritesAt || !pagesAt || !stringsAt) {
        return cuts;
    }
    const objects = readChunk(file, objectsAt);
    const sprites = readChunk(file, spritesAt);
    const pages = readChunk(file, pagesAt);
    const strings = readChunk(file, stringsAt);
    const spriteEntries = entryPointers(sprites);
    // Each entry of the SPRT chunk starts with a pointer to its name.
    const spriteName = (entry: number): string => stringAt(strings, sprites.data.readUInt32LE(entry - sprites.start));
    const frameOf = (spriteEntry: number): Frame | null => {
        const pointer = firstFramePointer(sprites, spriteEntry);
        return pointer === null ? null : readFrame(pages, pointer);
    };
    const keep = (key: string, spriteEntry: number, size: number): void => {
        const frame = frameOf(spriteEntry);
        if (frame) {
            cuts.set(key, {frame, size});
        }
    };

    // Each entry of the OBJT chunk starts with a pointer to its name, then its sprite's index.
    const objectEntries = entryPointers(objects).map((entry) => entry - objects.start);
    const objectNames = objectEntries.map((at) => stringAt(strings, objects.data.readUInt32LE(at)));
    const packParent = objectNames.indexOf(PACK_PARENT);
    objectEntries.forEach((at, index) => {
        const name = objectNames[index];
        const spriteEntry = spriteEntries.at(objects.data.readInt32LE(at + 4));
        const pack = objects.data.readInt32LE(at + OBJECT_PARENT) === packParent ? packKey(name) : null;
        if (spriteEntry === undefined) {
            return;
        }
        if (name.startsWith(OBJECT_PREFIX) && name.endsWith(SHOP_SUFFIX)) {
            keep(name.slice(OBJECT_PREFIX.length, -SHOP_SUFFIX.length), spriteEntry, ITEM_SIZE);
        } else if (potions.has(name)) {
            keep(name.slice(OBJECT_PREFIX.length), spriteEntry, ITEM_SIZE);
        } else if (pack !== null) {
            // A plate is stretched to fit the name written on it, which needs its frame to
            // start at the picture's very edge.
            const frame = frameOf(spriteEntry);
            if (frame) {
                cuts.set(`pack:${pack}`, {frame: trimmed(frame), size: FULL_SIZE});
            }
        } else if (specialSlots.has(name)) {
            // A special slot's sprite is an animation of its frame; the first picture is kept.
            keep(`${SLOT_FRAME_PREFIX}${specialSlotKey(name)}`, spriteEntry, SLOT_FRAME_SIZE);
        } else if (characters.has(name)) {
            // Some characters stand much lower in their picture than others. Without the empty
            // edges they all start at the top of the head.
            const frame = frameOf(spriteEntry);
            if (frame) {
                cuts.set(`character:${name.slice(OBJECT_PREFIX.length)}`, {frame: trimmed(frame), size: CHARACTER_SIZE});
            }
        } else if (skills.has(name)) {
            // The live reader names a skill by its object, and the game's record of a run
            // names it by its picture. A few pictures are named differently (obj_wish uses
            // spr_chests), so the skill is kept under both.
            keep(`encounter:${name.slice(OBJECT_PREFIX.length)}`, spriteEntry, ICON_SIZE);
            keep(`encounter:${spriteName(spriteEntry).replace(SPRITE_PREFIX, '')}`, spriteEntry, ICON_SIZE);
        }
    });

    // Each entry of the SPRT chunk starts with a pointer to its name.
    const symbols = Map.groupBy(Object.entries(SYMBOL_SPRITES), ([, sprite]) => sprite);
    const scenery = new Map(Object.entries(STAGE_SPRITES).map(([key, sprite]) => [sprite, key]));
    for (const entry of spriteEntries) {
        const name = spriteName(entry);
        const symbolKeys = symbols.get(name);
        const stage = scenery.get(name);
        const perk = PERK_SPRITE.exec(name)?.[1];
        if (symbolKeys !== undefined) {
            for (const [key] of symbolKeys) {
                keep(key, entry, ICON_SIZE);
            }
        } else if (stage !== undefined) {
            // The cells are placed on the tower by its edges, so it is kept without empty ones.
            const frame = frameOf(entry);
            if (frame) {
                cuts.set(stage, {frame: stage === 'stage:tower' ? trimmed(frame) : frame, size: FULL_SIZE});
            }
        } else if (perk !== undefined) {
            keep(`perk:${perk}`, entry, PERK_SIZE);
        }
    }
    return cuts;
};

// Where each texture page's image data starts and ends. The entry's layout changes between
// GameMaker versions, so the data pointer is found by what it points at.
const locatePages = (file: number, texturesAt: {size: number; start: number}): {end: number; start: number}[] => {
    const count = readAt(file, texturesAt.start, 4).readUInt32LE(0);
    const entries = readAt(file, texturesAt.start + 4, count * 4);
    const starts = Array.from({length: count}, (_, index) => {
        const words = readAt(file, entries.readUInt32LE(index * 4), 32);
        const pointers = Array.from({length: 8}, (__, word) => words.readUInt32LE(word * 4));
        return pointers.find((pointer) => pointer > texturesAt.start
            && pointer < texturesAt.start + texturesAt.size
            && ['2zoq', 'fioq'].includes(readAt(file, pointer, 4).toString('latin1'))) ?? 0;
    });
    const ordered = starts.filter((start) => start > 0).sort((a, b) => a - b);
    return starts.map((start) => ({
        end: ordered.find((other) => other > start) ?? texturesAt.start + texturesAt.size,
        start,
    }));
};

// Key -> PNG picture as a data URL. Decoding a page takes a moment, so the work steps
// aside between pages to let other things run.
export const extractIcons = async (dataWinPath: string): Promise<Record<string, string>> => {
    const lineage = readObjects(dataWinPath);
    const file = openSync(dataWinPath, 'r');
    try {
        const texturesAt = locateChunks(file).get('TXTR');
        const byPage = Map.groupBy(readCuts(file, lineage), ([, cut]) => cut.frame.page);
        const pages = texturesAt ? locatePages(file, texturesAt) : [];
        const icons: Record<string, string> = {};

        for (const [pageIndex, cuts] of byPage) {
            const location = pages.at(pageIndex);
            const page = location?.start ? decodePage(readAt(file, location.start, location.end - location.start)) : null;
            if (page) {
                for (const [key, {frame, size}] of cuts) {
                    icons[key] = `data:image/png;base64,${encodePng(cutIcon(page, frame, size)).toString('base64')}`;
                }
            }

            await new Promise((resolve) => {
                setImmediate(resolve);
            });
        }
        return icons;
    } finally {
        closeSync(file);
    }
};

interface IconCache {
    icons: Record<string, string>;
    // The cache version, then the game file's size and date; a game update changes them.
    key  : string;
}

// The icons for the installed game, from the cache when the game file has not changed
// since they were last cut out.
export const loadIcons = async (gameDir: string, cacheFile: string): Promise<Record<string, string>> => {
    const dataWin = join(gameDir, 'data.win');
    const {mtimeMs, size} = statSync(dataWin);
    const key = `${String(CACHE_VERSION)}-${String(size)}-${String(Math.round(mtimeMs))}`;
    const cached = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) as IconCache : null;
    if (cached?.key === key) {
        return cached.icons;
    }
    const icons = await extractIcons(dataWin);
    writeFileSync(cacheFile, JSON.stringify({icons, key} satisfies IconCache));
    return icons;
};

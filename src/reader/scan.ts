import type {ProcessMemory, Region} from './win32';

const CHUNK = 4 << 20;
const MEM_PRIVATE = 0x2_0000;
const PAGE_READWRITE = 0x04;

// Reused across scans so a full pass does not allocate a buffer per chunk.
const scratch = Buffer.allocUnsafe(CHUNK + 64);

// The game's heap: private, committed, read-write memory.
export const heapRegions = (memory: ProcessMemory): Region[] => memory.regions()
    .filter((region) => region.type === MEM_PRIVATE && region.protect === PAGE_READWRITE);

export const pointerBytes = (address: number): Buffer => {
    const bytes = Buffer.alloc(8);
    bytes.writeUInt32LE(address >>> 0, 0);
    bytes.writeUInt32LE(Math.floor(address / 0x1_0000_0000), 4);
    return bytes;
};

// Addresses in the given regions where `pattern` occurs at a multiple of `align`.
export const scan = (memory: ProcessMemory, regions: Region[], pattern: Buffer, align = 1): number[] => {
    const hits: number[] = [];
    for (const region of regions) {
        for (let offset = 0; offset < region.size; offset += CHUNK) {
            // Read a little past the chunk so a match across the boundary is still seen once.
            const length = Math.min(CHUNK + pattern.length - 1, region.size - offset);
            if (!memory.readInto(region.base + offset, scratch, length)) {
                continue;
            }
            const view = scratch.subarray(0, length);
            for (let at = view.indexOf(pattern); at !== -1 && at < CHUNK; at = view.indexOf(pattern, at + 1)) {
                const address = region.base + offset + at;
                if (address % align === 0) {
                    hits.push(address);
                }
            }
        }
    }
    return hits;
};

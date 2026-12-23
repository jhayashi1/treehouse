import koffi from 'koffi';

// Read-only access to another process. The process is opened with query and read rights
// only, so nothing here can write to it or run code in it.

export interface ModuleInfo {
    base: number;
    path: string;
    size: number;
}

export interface ProcessMemory {
    close   : () => void;
    isAlive : () => boolean;
    read    : (address: number, length: number) => Buffer | null;
    readInto: (address: number, target: Buffer, length: number) => boolean;
    regions : () => Region[];
}

export interface Region {
    base   : number;
    protect: number;
    size   : number;
    type   : number;
}

const PROCESS_QUERY_INFORMATION = 0x0400;
const PROCESS_VM_READ = 0x0010;
const TH32CS_SNAPPROCESS = 0x02;
const TH32CS_SNAPMODULE = 0x08;
const TH32CS_SNAPMODULE32 = 0x10;
const MEM_COMMIT = 0x1000;
const STILL_ACTIVE = 259;

// Fixed 64-bit layouts of the Toolhelp and VirtualQuery structures, read by offset.
const PROCESSENTRY_SIZE = 568;
const PROCESSENTRY_PID = 8;
const PROCESSENTRY_EXE = 44;
const MODULEENTRY_SIZE = 1080;
const MODULEENTRY_BASE = 24;
const MODULEENTRY_BASE_SIZE = 32;
const MODULEENTRY_PATH = 560;
const MEMORY_INFO_SIZE = 48;

const LOWEST_ADDRESS = 0x10000;
const HIGHEST_ADDRESS = 0x7FFF_FFFE_FFFF;

const kernel32 = koffi.load('kernel32.dll');

const OpenProcess = kernel32.func('uintptr_t OpenProcess(uint32_t access, bool inherit, uint32_t pid)') as
    (access: number, inherit: boolean, pid: number) => number;
const CloseHandle = kernel32.func('bool CloseHandle(uintptr_t handle)') as
    (handle: bigint | number) => boolean;
const ReadProcessMemory = kernel32.func(
    'bool ReadProcessMemory(uintptr_t process, uintptr_t address, _Out_ void *buffer, size_t size, void *read)'
) as (process: number, address: number, buffer: Buffer, size: number, read: null) => boolean;
const VirtualQueryEx = kernel32.func(
    'size_t VirtualQueryEx(uintptr_t process, uintptr_t address, _Out_ void *info, size_t length)'
) as (process: number, address: number, info: Buffer, length: number) => number;
const GetExitCodeProcess = kernel32.func('bool GetExitCodeProcess(uintptr_t process, _Out_ void *code)') as
    (process: number, code: Buffer) => boolean;
const CreateToolhelp32Snapshot = kernel32.func('uintptr_t CreateToolhelp32Snapshot(uint32_t flags, uint32_t pid)') as
    (flags: number, pid: number) => bigint | number;
const Process32FirstW = kernel32.func('bool Process32FirstW(uintptr_t snapshot, _Inout_ void *entry)') as
    (snapshot: bigint | number, entry: Buffer) => boolean;
const Process32NextW = kernel32.func('bool Process32NextW(uintptr_t snapshot, _Inout_ void *entry)') as
    (snapshot: bigint | number, entry: Buffer) => boolean;
const Module32FirstW = kernel32.func('bool Module32FirstW(uintptr_t snapshot, _Inout_ void *entry)') as
    (snapshot: bigint | number, entry: Buffer) => boolean;

// INVALID_HANDLE_VALUE is all ones, which koffi hands back as a BigInt.
const isValidHandle = (handle: bigint | number): boolean => typeof handle === 'number' && handle !== 0;

const readWideString = (buffer: Buffer, offset: number, maxChars: number): string => {
    const text = buffer.toString('utf16le', offset, offset + maxChars * 2);
    const end = text.indexOf('\0');
    return end === -1 ? text : text.slice(0, end);
};

// 64-bit little-endian value as a JS number. User-space addresses fit in 47 bits.
export const readPointer = (buffer: Buffer, offset: number): number => buffer.readUInt32LE(offset)
    + buffer.readUInt32LE(offset + 4) * 0x1_0000_0000;

export const findProcess = (exeName: string): null | number => {
    const snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (!isValidHandle(snapshot)) {
        return null;
    }
    const entry = Buffer.alloc(PROCESSENTRY_SIZE);
    entry.writeUInt32LE(PROCESSENTRY_SIZE, 0);
    let pid: null | number = null;
    for (let more = Process32FirstW(snapshot, entry); more; more = Process32NextW(snapshot, entry)) {
        if (readWideString(entry, PROCESSENTRY_EXE, 260).toLowerCase() === exeName.toLowerCase()) {
            pid = entry.readUInt32LE(PROCESSENTRY_PID);
            break;
        }
    }
    CloseHandle(snapshot);
    return pid;
};

// The first module in the snapshot is the executable itself.
export const mainModule = (pid: number): ModuleInfo | null => {
    const snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    if (!isValidHandle(snapshot)) {
        return null;
    }
    const entry = Buffer.alloc(MODULEENTRY_SIZE);
    entry.writeUInt32LE(MODULEENTRY_SIZE, 0);
    const found = Module32FirstW(snapshot, entry);
    CloseHandle(snapshot);
    if (!found) {
        return null;
    }
    return {
        base: readPointer(entry, MODULEENTRY_BASE),
        path: readWideString(entry, MODULEENTRY_PATH, 260),
        size: entry.readUInt32LE(MODULEENTRY_BASE_SIZE),
    };
};

export const openProcess = (pid: number): null | ProcessMemory => {
    const handle = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, false, pid);
    if (!isValidHandle(handle)) {
        return null;
    }

    const readInto = (address: number, target: Buffer, length: number): boolean => {
        if (length <= 0 || length > target.length || address < LOWEST_ADDRESS || address > HIGHEST_ADDRESS) {
            return false;
        }
        return ReadProcessMemory(handle, address, target, length, null);
    };

    const exitCode = Buffer.alloc(4);
    const info = Buffer.alloc(MEMORY_INFO_SIZE);

    return {
        close: (): void => {
            CloseHandle(handle);
        },
        isAlive: () => GetExitCodeProcess(handle, exitCode) && exitCode.readUInt32LE(0) === STILL_ACTIVE,
        read   : (address, length): Buffer | null => {
            const target = Buffer.allocUnsafe(Math.max(length, 0));
            return readInto(address, target, length) ? target : null;
        },
        readInto,
        // Committed regions only, in address order.
        regions: (): Region[] => {
            const found: Region[] = [];
            let address = 0;
            while (address < HIGHEST_ADDRESS && VirtualQueryEx(handle, address, info, MEMORY_INFO_SIZE) !== 0) {
                const base = readPointer(info, 0);
                const size = readPointer(info, 24);
                if (size === 0) {
                    break;
                }
                if (info.readUInt32LE(32) === MEM_COMMIT) {
                    found.push({base, protect: info.readUInt32LE(36), size, type: info.readUInt32LE(40)});
                }
                address = base + size;
            }
            return found;
        },
    };
};

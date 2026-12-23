import type {UtilityProcess} from 'electron';

import {utilityProcess} from 'electron';
import {join} from 'node:path';

import type {ReaderMessage, ReaderStatus} from '../shared/live';

export interface LiveReader {
    setEnabled: (enabled: boolean) => void;
    stop      : () => void;
}

const RESTART_MS = 10_000;

export const OFF_STATUS: ReaderStatus = {detail: 'Live capture is turned off', gameDir: null, state: 'off', version: null};

export const WAITING_STATUS: ReaderStatus = {detail: 'Waiting for Oaken Tower to start', gameDir: null, state: 'waiting', version: null};

// Runs the memory reader in its own process, so slow reads never block the window and a
// fault in the reader cannot take the app down with it.
export const startLiveReader = (enabled: boolean, onMessage: (message: ReaderMessage) => void): LiveReader => {
    let child: null | UtilityProcess = null;
    let wanted = enabled;
    let restart: ReturnType<typeof setTimeout> | undefined;

    const spawn = (): void => {
        const reader = utilityProcess.fork(join(import.meta.dirname, 'reader.js'), [], {serviceName: 'Oaken Tower reader'});
        child = reader;
        reader.on('message', (message: ReaderMessage) => {
            onMessage(message);
        });
        reader.on('exit', () => {
            child = null;
            if (wanted) {
                onMessage({status: {...WAITING_STATUS, detail: 'The reader stopped and will restart shortly'}});
                restart = setTimeout(spawn, RESTART_MS);
            }
        });
    };

    const halt = (): void => {
        clearTimeout(restart);
        child?.kill();
        child = null;
    };

    if (wanted) {
        spawn();
    }

    return {
        setEnabled: (next): void => {
            wanted = next;
            if (!next) {
                halt();
                onMessage({status: OFF_STATUS});
            } else if (!child) {
                clearTimeout(restart);
                onMessage({status: WAITING_STATUS});
                spawn();
            }
        },
        stop: (): void => {
            wanted = false;
            halt();
        },
    };
};

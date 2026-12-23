import type {IpcRendererEvent} from 'electron';

import {contextBridge, ipcRenderer} from 'electron';

import type {Api, LiveState} from '../shared/types';

import {API_METHODS} from '../shared/types';

const api = Object.fromEntries(API_METHODS.map((method) => [
    method,
    async (...args: unknown[]): Promise<unknown> => await ipcRenderer.invoke(method, ...args),
])) as unknown as Api;

// Each returns a function that removes the listener again.
const events = {
    // Fired when the main process imports or records something the views show.
    onDataChanged: (listener: () => void): (() => void) => {
        const handler = (): void => {
            listener();
        };
        ipcRenderer.on('data-changed', handler);
        return () => {
            ipcRenderer.off('data-changed', handler);
        };
    },
    // Fired with every reading of the running game.
    onLive: (listener: (state: LiveState) => void): (() => void) => {
        const handler = (_event: IpcRendererEvent, state: LiveState): void => {
            listener(state);
        };
        ipcRenderer.on('live', handler);
        return () => {
            ipcRenderer.off('live', handler);
        };
    },
};

contextBridge.exposeInMainWorld('api', api);
contextBridge.exposeInMainWorld('events', events);

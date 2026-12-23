import {ipcMain} from 'electron';

import type {Api} from '../shared/types';

import {API_METHODS} from '../shared/types';

export type Handlers = {
    [Method in keyof Api]: (...args: Parameters<Api[Method]>) => Awaited<ReturnType<Api[Method]>>;
};

export const registerIpc = (handlers: Handlers): void => {
    for (const method of API_METHODS) {
        const handler = handlers[method] as (...args: unknown[]) => unknown;
        ipcMain.handle(method, (_event, ...args: unknown[]) => handler(...args));
    }
};

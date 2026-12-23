import {existsSync, readFileSync, writeFileSync} from 'node:fs';

export interface Settings {
    liveCapture: boolean;
}

const DEFAULTS: Settings = {liveCapture: true};

export const loadSettings = (file: string): Settings => (existsSync(file)
    ? {...DEFAULTS, ...JSON.parse(readFileSync(file, 'utf8')) as Partial<Settings>}
    : DEFAULTS);

export const saveSettings = (file: string, settings: Settings): void => {
    writeFileSync(file, `${JSON.stringify(settings, null, 4)}\n`);
};

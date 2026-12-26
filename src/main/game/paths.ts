import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const STEAM_ROOTS = ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam'];

const GAME_FOLDER = join('steamapps', 'common', 'Oaken Tower');

export const savePath = (): string => join(process.env.LOCALAPPDATA ?? '', 'autoWeapons', 'otSave.ini');

const steamLibraries = (steamRoot: string): string[] => {
    const file = join(steamRoot, 'steamapps', 'libraryfolders.vdf');
    if (!existsSync(file)) {
        return [];
    }
    const paths = [...readFileSync(file, 'utf8').matchAll(/"path"\s+"([^"]+)"/g)];
    return paths.map((match) => match[1].replaceAll('\\\\', '\\'));
};

export const findGameDir = (): null | string => {
    const libraries = STEAM_ROOTS.flatMap((root) => [root, ...steamLibraries(root)]);
    const found = libraries
        .map((library) => join(library, GAME_FOLDER))
        .find((dir) => existsSync(join(dir, 'data.win')));
    return found ?? null;
};

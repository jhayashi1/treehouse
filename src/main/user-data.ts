import {cpSync, existsSync, renameSync} from 'node:fs';
import {join} from 'node:path';

export const USER_DATA_DIR_NAME = 'treehouse';
const LEGACY_USER_DATA_DIR_NAME = 'oaken-tracker';

// Pins userData to %APPDATA%\treehouse so dev and packaged builds share one folder.
// On first launch after the rename from Oaken Tracker, migrates %APPDATA%\oaken-tracker
// into %APPDATA%\treehouse automatically without overwriting an existing folder.
export const resolveUserDataDir = (appDataDir: string): string => {
    const target = join(appDataDir, USER_DATA_DIR_NAME);
    const legacy = join(appDataDir, LEGACY_USER_DATA_DIR_NAME);

    if (!existsSync(target) && existsSync(legacy)) {
        try {
            renameSync(legacy, target);
        } catch {
            // Fall back to copying if rename fails across volumes or due to a transient lock.
            cpSync(legacy, target, {recursive: true});
        }
    }

    return target;
};

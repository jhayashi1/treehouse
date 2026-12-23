import {app} from 'electron';
// electron-updater is CommonJS and builds its updater on first use, so it cannot be
// imported by name from an ES module.
import electronUpdater from 'electron-updater';
import {execFile} from 'node:child_process';

import type {UpdateState, UpdateStatus} from '../shared/types';

import {CAN_CHECK_FOR_UPDATES} from '../shared/types';

export interface Updates {
    check  : () => void;
    install: () => void;
    state  : () => UpdateState;
}

const FIRST_CHECK_MS = 10_000;

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

const GH_TIMEOUT_MS = 5000;

// Where the release workflow publishes: the repository named in electron-builder.yml.
const RELEASES = {owner: 'jhayashi1', provider: 'github', repo: 'oaken-tower-stats'} as const;

// The releases are private, so reading them takes a GitHub token. The app has none of its
// own: for each check it asks the GitHub CLI for the one this PC is signed in with.
// Resolves to null when the CLI is missing, signed out or too slow to answer.
const githubToken = async (): Promise<null | string> => await new Promise((resolve) => {
    execFile('gh', ['auth', 'token', '--hostname', 'github.com'], {timeout: GH_TIMEOUT_MS, windowsHide: true}, (error, stdout) => {
        resolve(error ? null : stdout.trim() || null);
    });
});

// Checks GitHub for a newer release shortly after start and every few hours after that,
// and downloads one when it finds it. Installing waits for install() to be called.
export const startUpdates = (onChange: () => void): Updates => {
    const currentVersion = app.getVersion();

    let state: UpdateState = app.isPackaged
        ? {currentVersion, detail: 'The first check runs shortly after the app starts.', newVersion: null, status: 'idle'}
        : {currentVersion, detail: 'Updates only reach the installed app. This copy is running from the source code.', newVersion: null, status: 'unavailable'};

    const set = (status: UpdateStatus, detail: string, newVersion: null | string = null): void => {
        state = {currentVersion, detail, newVersion, status};
        onChange();
    };

    const fetchUpdate = async (): Promise<void> => {
        const token = await githubToken();
        if (!token) {
            set('signed-out', 'Sign in with the GitHub CLI on this PC to get updates. Run "gh auth login" in a terminal, then check again.');
            return;
        }
        const {autoUpdater} = electronUpdater;
        // The token goes straight to the updater, which sends it to GitHub and nowhere
        // else. Each check replaces the one before, and none is saved or shown.
        autoUpdater.setFeedURL({...RELEASES, token});
        const result = await autoUpdater.checkForUpdates();
        await result?.downloadPromise;
    };

    const check = (): void => {
        if (!CAN_CHECK_FOR_UPDATES.includes(state.status)) {
            return;
        }
        set('checking', 'Asking GitHub for the latest release.');
        // The updater writes the reason for a failure to the log itself.
        void fetchUpdate().catch(() => {
            const retry = 'It will be tried again in a few hours.';
            if (state.newVersion) {
                set('failed', `Version ${state.newVersion} could not be downloaded. ${retry}`, state.newVersion);
            } else {
                set('failed', `The latest release could not be read from GitHub. ${retry}`);
            }
        });
    };

    if (app.isPackaged) {
        const {autoUpdater} = electronUpdater;
        autoUpdater.autoInstallOnAppQuit = false;
        // Downloading only the changed parts needs a second file that the updater cannot
        // find in a private repository, so it would fail and start over every time.
        autoUpdater.disableDifferentialDownload = true;
        autoUpdater.on('update-not-available', () => {
            set('current', `Version ${currentVersion} is the latest release.`);
        });
        autoUpdater.on('update-available', ({version}) => {
            set('downloading', `Version ${version} is downloading in the background.`, version);
        });
        autoUpdater.on('update-downloaded', ({version}) => {
            set('ready', `Version ${version} has been downloaded. Restart to install it.`, version);
        });
        setTimeout(check, FIRST_CHECK_MS);
        setInterval(check, CHECK_EVERY_MS);
    }

    return {
        check,
        install: (): void => {
            if (state.status === 'ready') {
                electronUpdater.autoUpdater.quitAndInstall();
            }
        },
        state: () => state,
    };
};

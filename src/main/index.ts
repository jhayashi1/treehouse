import {app, BrowserWindow} from 'electron';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

import type {ReaderMessage, ReaderStatus, Sample} from '../shared/live';
import type {LiveState} from '../shared/types';

import {loadCatalog} from './catalog';
import {openDatabase} from './db';
import {findGameDir, savePath} from './game';
import {loadIcons} from './icons';
import {registerIpc} from './ipc';
import {OFF_STATUS, startLiveReader, WAITING_STATUS} from './live';
import {createRecorder} from './recorder';
import {importSave, watchSave} from './save/watcher';
import {loadSettings, saveSettings} from './settings';
import {startUpdates} from './updates';
import {insights, itemStats, namedPacks, runDetail, toSummary} from './views';

const createWindow = (): BrowserWindow => {
    const window = new BrowserWindow({
        autoHideMenuBar: true,
        backgroundColor: '#1c1a17',
        height         : 860,
        minHeight      : 640,
        minWidth       : 1024,
        show           : false,
        title          : 'Oaken Tracker',
        webPreferences : {
            preload: join(import.meta.dirname, '../preload/index.cjs'),
            sandbox: true,
        },
        width: 1320,
    });
    window.once('ready-to-show', () => {
        window.show();
    });
    window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));

    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (devUrl) {
        void window.loadURL(devUrl);
    } else {
        void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
    }
    return window;
};

const broadcast = (channel: string, payload?: unknown): void => {
    for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send(channel, payload);
    }
};

const start = (): void => {
    const userData = app.getPath('userData');
    const databasePath = join(userData, 'tracker.db');
    const settingsFile = join(userData, 'settings.json');
    const saveFile = savePath();

    const db = openDatabase(databasePath);
    const settings = loadSettings(settingsFile);
    const observedNames = db.itemNames();
    const recorder = createRecorder(db, observedNames);

    let gameDir = findGameDir();
    let catalog = loadCatalog(gameDir, observedNames);
    let icons: Record<string, string> = {};
    let lastImport: null | number = null;
    let sample: null | Sample = null;
    let status: ReaderStatus = settings.liveCapture ? WAITING_STATUS : OFF_STATUS;

    const liveState = (): LiveState => ({
        enabled: settings.liveCapture,
        events : recorder.recentEvents(),
        packs  : namedPacks(sample?.packs ?? []),
        perk   : sample?.perk ? catalog.perk(sample.perk) : null,
        runId  : recorder.runId(),
        sample,
        status,
    });

    const runImport = (): void => {
        if (!existsSync(saveFile)) {
            return;
        }
        importSave(db, saveFile);
        lastImport = Date.now();
        broadcast('data-changed');
    };

    // Cutting the icons out of the game's files takes a few seconds the first time and
    // after each game update, so the screens start without them. They are decoration:
    // if the files cannot be read, the app carries on with names alone.
    const refreshIcons = (): void => {
        if (!gameDir) {
            return;
        }
        void loadIcons(gameDir, join(userData, 'icons.json')).then(
            (loaded) => {
                icons = loaded;
                broadcast('data-changed');
            },
            (error: unknown) => {
                console.warn('Item icons could not be read from the game files.', error);
            }
        );
    };

    const onReaderMessage = (message: ReaderMessage): void => {
        if (message.status) {
            ({status} = message);
            if (status.state !== 'attached') {
                sample = null;
            }
            // The running game is the best evidence of where it is installed.
            if (status.gameDir && status.gameDir !== gameDir) {
                ({gameDir} = status);
                catalog = loadCatalog(gameDir, observedNames);
                refreshIcons();
            }
        }
        if (message.sample) {
            ({sample} = message);
            if (recorder.push(message.sample, status.version)) {
                broadcast('data-changed');
            }
        }
        broadcast('live', liveState());
    };

    const reader = startLiveReader(settings.liveCapture, onReaderMessage);
    const updates = startUpdates(() => {
        broadcast('data-changed');
    });

    registerIpc({
        checkForUpdates: updates.check,
        icons          : () => icons,
        insights       : (filter) => insights(db, catalog, filter),
        installUpdate  : updates.install,
        itemStats      : (filter) => itemStats(db, catalog, filter),
        live           : liveState,
        run            : (runId) => runDetail(db, catalog, runId),
        runs           : (filter) => db.listRuns(filter).map((stored) => toSummary(catalog, stored)),
        setLiveCapture : (enabled) => {
            settings.liveCapture = enabled;
            saveSettings(settingsFile, settings);
            reader.setEnabled(enabled);
        },
        status: () => ({
            databasePath,
            gameDir,
            lastImport,
            runs     : db.countRuns(),
            saveFound: existsSync(saveFile),
            savePath : saveFile,
        }),
        updates: updates.state,
    });

    runImport();
    const stopWatching = watchSave(saveFile, runImport);

    app.on('window-all-closed', () => {
        stopWatching();
        reader.stop();
        db.close();
        app.quit();
    });

    createWindow();
    refreshIcons();
};

if (app.requestSingleInstanceLock()) {
    app.on('second-instance', () => {
        const [window] = BrowserWindow.getAllWindows();
        window.restore();
        window.focus();
    });
    // Not awaited at the top level: Electron finishes loading this module before it fires ready.
    void app.whenReady().then(start);
} else {
    app.quit();
}

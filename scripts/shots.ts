// Saves a picture of every screen without opening a window. The built screens are loaded
// in a headless browser and fed by the real main-process code: the save file is imported
// into a throwaway in-memory database, and a short scripted run is recorded on top so the
// screens that need a live recording have one. Nothing is written to your real stats.
//   bun run build && bun run shots        pictures land in out/shots
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, normalize} from 'node:path';
import {chromium} from 'playwright-core';

import type {EncounterCharacter, EncounterSkill, LiveItem, Sample, ShopOffer, SpecialSlot} from '../src/shared/live';
import type {Api, AppStatus, Insights, ItemStat, LiveState, RunDetail, RunSummary} from '../src/shared/types';

import {loadCatalog} from '../src/main/catalog';
import {openDatabase} from '../src/main/db';
import {findGameDir, savePath} from '../src/main/game';
import {extractIcons} from '../src/main/icons';
import {createRecorder} from '../src/main/recorder';
import {importSave} from '../src/main/save/watcher';
import {insights, itemStats, namedPacks, runDetail, toSummary} from '../src/main/views';

interface Payload {
    icons    : Record<string, string>;
    insights : Insights;
    itemStats: ItemStat[];
    live     : LiveState;
    runs     : RunSummary[];
    runsById : Record<number, null | RunDetail>;
    status   : AppStatus;
}

interface Shot {
    height?: number;
    live?  : LiveState;
    name   : string;
    // Text of a button to press before the picture is taken.
    press? : string;
    route  : string;
}

const RENDERER = join(import.meta.dirname, '..', 'out', 'renderer');
const OUTPUT = join(import.meta.dirname, '..', 'out', 'shots');
const VERSION = '0.6.5.2';
const SIZE = {height: 820, width: 1304};

const MIME: Record<string, string> = {
    '.css'  : 'text/css',
    '.html' : 'text/html',
    '.js'   : 'text/javascript',
    '.woff2': 'font/woff2',
};

const NAMES: Record<string, string> = {
    bloodPact   : 'Blood Pact',
    brewToday   : 'Brew Today',
    crescentshot: 'Crescentshot',
    crystalFlare: 'Crystal Flare',
    handOfBlood : 'Hand of Blood',
    huntersTome : 'Hunter\'s Tome',
    nobleSpear  : 'Noble Spear',
    petalStaff  : 'Petal Staff',
    poisonDagger: 'Poison Dagger',
    runicShield : 'Runic Shield',
    sturdyShield: 'Sturdy Shield',
    wildfire    : 'Wildfire',
};

const item = (id: number, key: string, slot: number, overrides: Partial<LiveItem> = {}): LiveItem => ({
    counters: {},
    id,
    item    : key,
    name    : NAMES[key],
    price   : 30,
    rarity  : 'Common',
    slot,
    stars   : 0,
    stats   : {},
    team    : 1,
    ...overrides,
});

const offer = (id: number, key: string, price: number, sale = 0): ShopOffer => ({id, item: key, name: NAMES[key], price, rarity: 'Common', sale});

const staff = item(100, 'petalStaff', 1);
const shield = item(101, 'sturdyShield', 2);
const blade = item(102, 'nobleSpear', 3);
const tome = item(103, 'huntersTome', -2);
const dagger = item(900, 'poisonDagger', 7, {team: 2});
const whip = item(901, 'handOfBlood', 8, {team: 2});

// A special slot on each tower: yours has no item on it, the opponent's has one.
const SPECIAL_SLOTS: SpecialSlot[] = [
    {key: 'night', name: 'Night Slot', slot: 5, team: 1, text: 'Start of Combat effects trigger twice here.'},
    {key: 'shield', name: 'Shield Slot', slot: 7, team: 2, text: 'This slot grants +25 Shield. (+5 every 3 days)'},
];

const start = Date.now() - 20 * 60_000;

const base: Sample = {
    day             : 1,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : null,
    enemyName       : null,
    gold            : 60,
    income          : 45,
    inRun           : true,
    items           : [],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 1,
    maxHp           : 500,
    mode            : 'ranked',
    offers          : [],
    packs           : ['arcane', 'moon', 'witch', 'flame', 'storm'],
    perk            : 'perk24',
    phase           : 'shop',
    player          : {hp: 500, maxHp: 500},
    rating          : 6521,
    reroll          : {price: 3, rolls: 0},
    rewards         : [],
    slots           : SPECIAL_SLOTS,
    t               : start,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    trophies        : 0,
    xp              : 0,
    xpMax           : 52,
};

// One moment of a fight: how much each side has done so far.
const fighting = (sample: Partial<Sample>, mine: LiveItem[], dealt: number, taken: number, opponent: string): Partial<Sample> => ({
    ...sample,
    enemy    : {hp: 620 - dealt, maxHp: 620},
    enemyName: opponent,
    items    : [
        ...mine.map((owned, index) => (owned.slot > 0
            ? {...owned, counters: {damageLog: Math.round(dealt / (index + 1.5)), poisonLog: index === 0 ? Math.round(dealt / 9) : 0, triggersLog: Math.round(dealt / 40)}}
            : owned)),
        {...dagger, counters: {damageLog: Math.round(taken * 0.7), poisonLog: Math.round(taken / 12), triggersLog: Math.round(taken / 30)}},
        {...whip, counters: {bleedLog: Math.round(taken / 20), damageLog: Math.round(taken * 0.3), triggersLog: Math.round(taken / 45)}},
    ],
    phase           : 'combat',
    player          : {hp: 500 - taken, maxHp: 500},
    totalDamage     : dealt,
    totalDamageEnemy: taken,
});

const firstShop = [offer(1, 'petalStaff', 35), offer(2, 'sturdyShield', 15), offer(3, 'wildfire', 20)];
const secondShop = [offer(4, 'brewToday', 35), offer(5, 'crystalFlare', 30), offer(6, 'runicShield', 25)];
const rerolledShop = [offer(7, 'crescentshot', 25), offer(8, 'nobleSpear', 25, 1), offer(9, 'bloodPact', 35)];
const thirdShop = [offer(10, 'wildfire', 20), offer(11, 'crystalFlare', 30), offer(12, 'brewToday', 35)];

const day1 = {day: 1, gold: 10, items: [staff, shield], phase: 'between'} satisfies Partial<Sample>;
const day2 = {day: 2, gold: 27, items: [staff, shield, blade], phase: 'between', trophies: 1} satisfies Partial<Sample>;
const starStaff = {...staff, stars: 1};
const day3 = {day: 3, gold: 77, items: [starStaff, shield, blade, tome], lives: 9, trophies: 1} satisfies Partial<Sample>;

// An encounter after the second fight: three characters, then the skills of the one chosen.
const vlado: EncounterCharacter = {id: 700, key: 'chooseDraven', name: 'Count Vlado', skills: ['Gain Amulet', 'Cursed Item']};
const lyra: EncounterCharacter = {id: 701, key: 'chooseLyra', name: 'Lyra', skills: ['Restoration', 'Free Rolls']};
const celestia: EncounterCharacter = {id: 702, key: 'chooseCelestia', name: 'Celestia', skills: ['Benediction', 'Ascendence']};
const vladoSkills: EncounterSkill[] = [
    {id: 710, key: 'gainHisAmulet', name: 'Gain Amulet', text: 'Gain a 1-Star Nightquill.'},
    {id: 711, key: 'cursedArtifact', name: 'Cursed Item', text: 'Discover a Cursed Item.'},
];
const day3Start = {...day2, day: 3, gold: 77, lives: 9} satisfies Partial<Sample>;

// A scripted run, as [seconds from the start, what differs from an untouched day-one shop].
const SCRIPT: [number, Partial<Sample>][] = [
    [0, {offers: firstShop}],
    [8, {gold: 25, items: [staff], offers: firstShop.slice(1)}],
    [14, {gold: 10, items: [staff, shield], offers: firstShop.slice(2)}],
    [20, day1],
    [24, fighting(day1, [staff, shield], 90, 40, 'Bocary')],
    [34, fighting(day1, [staff, shield], 380, 150, 'Bocary')],
    [44, fighting(day1, [staff, shield], 620, 210, 'Bocary')],
    [47, {...day1, trophies: 1}],
    [52, {...day1, day: 2, trophies: 1}],
    [53, {...day1, day: 2, gold: 55, trophies: 1}],
    [58, {day: 2, gold: 55, items: [staff, shield], offers: secondShop, trophies: 1}],
    [66, {day: 2, gold: 52, items: [staff, shield], offers: rerolledShop, reroll: {price: 4, rolls: 1}, trophies: 1}],
    [74, {day: 2, gold: 27, items: [staff, shield, blade], offers: rerolledShop.filter((entry) => entry.id !== 8), trophies: 1}],
    [80, day2],
    [84, fighting(day2, [staff, shield, blade], 120, 180, 'Maelle')],
    [96, fighting(day2, [staff, shield, blade], 410, 505, 'Maelle')],
    [99, {...day2, lives: 9}],
    [104, {...day2, day: 3, lives: 9}],
    [105, day3Start],
    [106, {...day3Start, encounter: {characters: [vlado, lyra, celestia], skills: []}}],
    [107, {...day3Start, encounter: {characters: [lyra, celestia], skills: vladoSkills}}],
    [108, {...day3, items: [staff, shield, blade, tome], phase: 'between'}],
    [112, {...day3, phase: 'between'}],
    [116, {...day3, offers: thirdShop}],
];

// Given a database file, the pictures show what is in it, and nothing is added to it.
const [databaseFile] = process.argv.slice(2) as (string | undefined)[];
const db = openDatabase(databaseFile ?? ':memory:');
const observedNames = db.itemNames();
const gameDir = findGameDir();
const saveFile = savePath();
const recorder = createRecorder(db, observedNames);
const samples = SCRIPT.map(([seconds, changes]): Sample => ({...base, ...changes, t: start + seconds * 1000}));
if (databaseFile === undefined) {
    if (existsSync(saveFile)) {
        importSave(db, saveFile);
    }
    for (const sample of samples) {
        recorder.push(sample, VERSION);
    }
}

const catalog = loadCatalog(gameDir, observedNames);
const runs = db.listRuns({}).map((stored) => toSummary(catalog, stored));
const liveRunId = databaseFile === undefined
    ? recorder.runId()
    : runs.find((run) => run.source !== 'save' && run.complete)?.id ?? null;
const saveRun = runs.find((run) => run.source === 'save');
const lastSample = samples[samples.length - 1];
const midFight = samples[14];
const status = {detail: 'Reading the running game', gameDir, state: 'attached', version: VERSION} as const;
const live: LiveState = {
    enabled: true,
    events : recorder.recentEvents(),
    packs  : namedPacks(lastSample.packs),
    perk   : lastSample.perk ? catalog.perk(lastSample.perk) : null,
    runId  : liveRunId,
    sample : lastSample,
    status,
};

const payload: Payload = {
    icons    : gameDir ? await extractIcons(join(gameDir, 'data.win')) : {},
    insights : insights(db, catalog, {}),
    itemStats: itemStats(db, catalog, {}),
    live,
    runs,
    runsById : Object.fromEntries(runs.map((run) => [run.id, runDetail(db, catalog, run.id)])),
    status   : {
        databasePath: join('C:', 'Users', 'you', 'AppData', 'Roaming', 'oaken-tracker', 'tracker.db'),
        gameDir,
        lastImport  : Date.now(),
        runs        : db.countRuns(),
        saveFound   : existsSync(saveFile),
        savePath    : saveFile,
    },
};

const SHOTS: Shot[] = databaseFile === undefined ? [
    {name: '01-live-shop', route: '/live'},
    {height: 1400, live: {...payload.live, sample: midFight}, name: '02-live-fight', route: '/live'},
    {live: {...payload.live, runId: null, sample: null, status: {...status, detail: 'Waiting for Oaken Tower to start', state: 'waiting'}}, name: '03-live-waiting', route: '/live'},
    {name: '04-runs', route: '/runs'},
    {height: 1900, name: '05-run-recorded', press: 'Show the items in this fight', route: `/runs/${String(liveRunId)}`},
    {name: '06-run-from-save', route: `/runs/${String(saveRun?.id ?? 0)}`},
    {name: '07-items', route: '/items'},
    {name: '08-insights', route: '/insights'},
    {name: '09-settings', route: '/settings'},
] : [
    {name: 'real-runs', route: '/runs'},
    {height: 2700, name: 'real-run', press: 'Show the items in this fight', route: `/runs/${String(liveRunId)}`},
    {name: 'real-items', route: '/items'},
    {name: 'real-insights', route: '/insights'},
];

// Runs inside the page before the app starts, in place of the Electron preload.
const install = (data: Payload): void => {
    const api: Api = {
        checkForUpdates: async () => {
            await Promise.resolve();
        },
        icons        : async () => await Promise.resolve(data.icons),
        insights     : async () => await Promise.resolve(data.insights),
        installUpdate: async () => {
            await Promise.resolve();
        },
        itemStats: async () => await Promise.resolve(data.itemStats),
        live     : async () => await Promise.resolve(data.live),
        openPath : async () => {
            await Promise.resolve();
        },
        run           : async (runId) => await Promise.resolve(data.runsById[runId] ?? null),
        runs          : async (filter) => await Promise.resolve(data.runs.filter((run) => !filter.mode || run.mode === filter.mode)),
        setLiveCapture: async () => {
            await Promise.resolve();
        },
        status : async () => await Promise.resolve(data.status),
        updates: async () => await Promise.resolve({
            currentVersion: '0.0.1',
            detail        : 'Version 0.0.2 has been downloaded. Restart to install it.',
            newVersion    : '0.0.2',
            status        : 'ready',
        }),
    };
    window.api = api;
    const listen = (): (() => void) => () => undefined;
    window.events = {onDataChanged: listen, onLive: listen};
};

const server = createServer((request, response) => {
    // The browser asks for an icon the app does not have.
    if (request.url === '/favicon.ico') {
        response.writeHead(204).end();
        return;
    }
    const path = normalize(join(RENDERER, (request.url ?? '/').split('?')[0]));
    if (!path.startsWith(RENDERER) || !existsSync(path) || extname(path) === '') {
        response.writeHead(404).end();
        return;
    }
    response.writeHead(200, {'Content-Type': MIME[extname(path)] ?? 'application/octet-stream'}).end(readFileSync(path));
});
await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
});
const address = server.address();
const port = typeof address === 'object' && address ? address.port : 0;

mkdirSync(OUTPUT, {recursive: true});
const browser = await chromium.launch({channel: 'msedge', headless: true});
const problems: string[] = [];

const shoot = async (shot: Shot): Promise<void> => {
    const page = await browser.newPage({viewport: {...SIZE, height: shot.height ?? SIZE.height}});
    page.on('pageerror', (error) => problems.push(`${shot.name}: ${error.message}`));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(`${shot.name}: ${message.text()}`);
        }
    });
    // tsx wraps functions in a __name() helper that does not exist inside the page.
    await page.addInitScript('globalThis.__name = (value) => value;');
    await page.addInitScript(install, {...payload, live: shot.live ?? payload.live});
    await page.goto(`http://127.0.0.1:${String(port)}/index.html#${shot.route}`);
    const rendered = await page.waitForSelector('h1', {timeout: 10_000}).then(() => true, () => false);
    if (rendered && shot.press) {
        await page.getByRole('button', {name: shot.press}).first().click();
    }
    // Entrance animations and counting numbers settle within this.
    await page.waitForTimeout(900);
    await page.screenshot({path: join(OUTPUT, `${shot.name}.png`)});
    if (rendered) {
        console.log(`${shot.name}: "${await page.locator('h1').innerText()}"`);
    } else {
        problems.push(`${shot.name}: the screen did not render`);
    }
    await page.close();
};

await SHOTS.reduce(async (previous, shot) => {
    await previous;
    await shoot(shot);
}, Promise.resolve());

await browser.close();
server.close();
console.log(problems.length === 0 ? 'no page errors' : `page errors:\n${problems.join('\n')}`);
process.exitCode = problems.length === 0 ? 0 : 1;

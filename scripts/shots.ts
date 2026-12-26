import type {Page} from 'playwright-core';

// Saves a picture of every screen without opening a window. The built screens are loaded
// in a headless browser and fed by the real main-process code: the save file is imported
// into a throwaway in-memory database, and a short scripted run is recorded on top so the
// screens that need a live recording have one. Nothing is written to your real stats.
// Each picture is taken at the window's usual width, under out/shots/narrow at the narrowest
// the window goes, and under out/shots/wide maximized on a common screen. Anything that runs
// off the side is reported, and an app frame that can be scrolled is an error.
//   bun run build && bun run shots        pictures land in out/shots
//   bun run shots --only=04               only the pictures whose names start with 04
//   bun run shots --height=640            in a window that tall, into out/shots/h640
//   bun run shots <database file>         pictures of recorded runs, the file only being read
//   bun run shots <file> --run=40         of that run, not the latest finished one
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, normalize} from 'node:path';
import {chromium} from 'playwright-core';

import type {Handlers} from '../src/main/ipc';
import type {EncounterCharacter, EncounterSkill, LiveItem, RunEvent, Sample, ShopOffer, SpecialSlot} from '../src/shared/live';
import type {Api, LiveState, RunDetail} from '../src/shared/types';

import {loadCatalog} from '../src/main/game/catalog';
import {extractIcons} from '../src/main/game/icons';
import {findGameDir, savePath} from '../src/main/game/paths';
import {createRecorder} from '../src/main/recorder';
import {importSave} from '../src/main/save/watcher';
import {openDatabase} from '../src/main/storage/db';
import {insights, itemStats, namedPacks, offeredSkills, runDetail, toSummary} from '../src/main/views';
import {API_METHODS} from '../src/shared/types';

interface Shot {
    // Shows the run as one played on in endless from this day.
    endlessFrom?: number;
    height?: number;
    live?  : LiveState;
    name   : string;
    // Without the pictures cut from the game, as when its files cannot be read.
    pictures?: boolean;
    route  : string;
    // What to do on the page before the picture is taken.
    steps? : (page: Page) => Promise<void>;
}

const RENDERER = join(import.meta.dirname, '..', 'out', 'renderer');
const VERSION = '0.6.5.2';
const WIDTHS = [{folder: '', width: 1304}, {folder: 'narrow', width: 1024}, {folder: 'wide', width: 1920}];

const MIME: Record<string, string> = {
    '.css'  : 'text/css',
    '.html' : 'text/html',
    '.js'   : 'text/javascript',
    '.png'  : 'image/png',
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

const RARITIES: Record<string, string> = {
    bloodPact   : 'Epic',
    crescentshot: 'Rare',
    crystalFlare: 'Epic',
    huntersTome : 'Rare',
    nobleSpear  : 'Rare',
    petalStaff  : 'Epic',
    poisonDagger: 'Rare',
    runicShield : 'Legendary',
    wildfire    : 'Rare',
};

const STATS: Record<string, Record<string, number>> = {
    huntersTome : {cooldown: 6},
    nobleSpear  : {cooldown: 3.1, crit: 15, damage: 26},
    petalStaff  : {cooldown: 2.4, damage: 18, poison: 4},
    sturdyShield: {cooldown: 2.8, shield: 24},
};

const item = (id: number, key: string, slot: number, overrides: Partial<LiveItem> = {}): LiveItem => ({
    base    : {},
    buffs   : [],
    counters: {},
    id,
    item    : key,
    name    : NAMES[key],
    price   : 30,
    rarity  : RARITIES[key] ?? 'Common',
    slot,
    stars   : 0,
    stats   : STATS[key] ?? {},
    team    : 1,
    ...overrides,
});

const offer = (id: number, key: string, price: number, sale = 0): ShopOffer => ({frozen: false, id, item: key, name: NAMES[key], price, rarity: RARITIES[key] ?? 'Common', sale});

const staff = item(100, 'petalStaff', 1, {addedTypes: ['elven', 'frosty']});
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
    conceding       : false,
    day             : 1,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : null,
    enemyName       : null,
    fatigue         : 0,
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
    potions         : [],
    rating          : 6521,
    reroll          : {price: 3, rolls: 0},
    rewards         : [],
    slots           : SPECIAL_SLOTS,
    speed           : 1,
    t               : start,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    totalEnemyRating: 21_400,
    trophies        : 0,
    xp              : 0,
    xpMax           : 52,
};

// One moment of a fight: how much each side has done so far.
const fighting = (sample: Partial<Sample>, mine: LiveItem[], dealt: number, taken: number, opponent: string): Partial<Sample> => ({
    ...sample,
    enemy    : {dots: {bleed: 0, burn: 0, poison: Math.round(dealt / 4), shock: 0}, hp: 620 - dealt, maxHp: 620},
    enemyName: opponent,
    items    : [
        ...mine.map((owned, index) => (owned.slot > 0
            ? {...owned, counters: {damageLog: Math.round(dealt / (index + 1.5)), poisonLog: index === 0 ? Math.round(dealt / 9) : 0, shieldLog: owned.item === 'sturdyShield' ? Math.round(taken * 0.6) : 0, triggersLog: Math.round(dealt / 40)}}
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
const chest = [offer(20, 'runicShield', 0), offer(21, 'huntersTome', 0), offer(22, 'bloodPact', 0)];
const thirdShop = [offer(10, 'wildfire', 20), offer(11, 'crystalFlare', 30), offer(12, 'brewToday', 35)];

const day1 = {day: 1, gold: 10, items: [staff, shield], phase: 'between'} satisfies Partial<Sample>;
const day2 = {day: 2, gold: 27, items: [staff, shield, blade], phase: 'between', trophies: 1} satisfies Partial<Sample>;
const starStaff = {...staff, stars: 1};
const day3 = {day: 3, gold: 77, items: [starStaff, shield, blade, tome], lives: 9, trophies: 1} satisfies Partial<Sample>;

// An encounter after the second fight: three characters, then the skills of the one chosen.
const vlado: EncounterCharacter = {id: 700, key: 'chooseDraven', name: 'Count Vlado', skills: ['Cursed Item', 'Gain Amulet']};
const lyra: EncounterCharacter = {id: 701, key: 'chooseLyra', name: 'Lyra', skills: ['Deep Freeze', 'Northern Blessing']};
const celestia: EncounterCharacter = {id: 702, key: 'chooseCelestia', name: 'Celestia', skills: ['Special Gift', 'Wish']};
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
    [24, fighting(day1, [staff, shield], 90, 40, 'Opponent A')],
    [34, fighting(day1, [staff, shield], 380, 150, 'Opponent A')],
    [44, fighting(day1, [staff, shield], 620, 210, 'Opponent A')],
    [47, {...day1, trophies: 1}],
    [52, {...day1, day: 2, trophies: 1}],
    [53, {...day1, day: 2, gold: 55, trophies: 1}],
    [58, {day: 2, gold: 55, items: [staff, shield], offers: secondShop, trophies: 1}],
    [66, {day: 2, gold: 52, items: [staff, shield], offers: rerolledShop, reroll: {price: 4, rolls: 1}, trophies: 1}],
    [74, {day: 2, gold: 27, items: [staff, shield, blade], offers: rerolledShop.filter((entry) => entry.id !== 8), trophies: 1}],
    [80, day2],
    [84, fighting(day2, [staff, shield, blade], 120, 180, 'Opponent B')],
    [87, fighting(day2, [staff, shield, blade], 185, 250, 'Opponent B')],
    [90, fighting(day2, [staff, shield, blade], 260, 325, 'Opponent B')],
    [93, fighting(day2, [staff, shield, blade], 330, 410, 'Opponent B')],
    [96, fighting(day2, [staff, shield, blade], 410, 505, 'Opponent B')],
    [99, {...day2, lives: 9}],
    [104, {...day2, day: 3, lives: 9}],
    [105, day3Start],
    [106, {...day3Start, encounter: {characters: [vlado, lyra, celestia], skills: []}}],
    [107, {...day3Start, encounter: {characters: [lyra, celestia], skills: vladoSkills}}],
    [107.5, {...day3Start, rewards: chest}],
    [108, {...day3, items: [staff, shield, blade, tome], phase: 'between'}],
    [112, {...day3, phase: 'between'}],
    [116, {...day3, offers: thirdShop}],
];

// Given a database file, the pictures show what is in it, and nothing is added to it.
const args = process.argv.slice(2);
const databaseFile = args.find((arg) => !arg.startsWith('--')) as string | undefined;
const only = args.find((arg) => arg.startsWith('--only='))?.slice('--only='.length) ?? '';
const asked = args.find((arg) => arg.startsWith('--height='))?.slice('--height='.length);
const askedRun = args.find((arg) => arg.startsWith('--run='))?.slice('--run='.length);
const HEIGHT = asked === undefined ? 820 : Number(asked);
const OUTPUT = join(import.meta.dirname, '..', 'out', 'shots', asked === undefined ? '' : `h${asked}`);
const db = openDatabase(databaseFile ?? ':memory:', databaseFile !== undefined);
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

const catalog = loadCatalog(gameDir, observedNames, db.itemRarities());
const icons = gameDir ? await extractIcons(join(gameDir, 'data.win')) : {};
const runs = db.listRuns({}).map((stored) => toSummary(catalog, stored));
const liveRunId = databaseFile === undefined
    ? recorder.runId()
    : runs.find((run) => (askedRun === undefined ? run.source !== 'save' && run.complete : run.id === Number(askedRun)))?.id ?? null;
const saveRun = runs.find((run) => run.source === 'save');
const lastSample = samples[samples.length - 1];
const status = {detail: 'Reading the running game', gameDir, state: 'attached', version: VERSION} as const;
const live: LiveState = {
    enabled: true,
    events : recorder.recentEvents(),
    packs  : namedPacks(lastSample.packs),
    perk   : lastSample.perk ? catalog.perk(lastSample.perk) : null,
    runId  : liveRunId,
    sample : lastSample,
    skills : [],
    status,
};

// The live state at the first reading of the script that fits.
const liveAt = (fits: (sample: Sample) => boolean): LiveState => {
    const sample = samples.find(fits) ?? lastSample;
    return {...live, sample, skills: offeredSkills(catalog, sample)};
};

// The screen is told of these readings one after another, as it is while the game runs.
const replay = (states: LiveState[]) => async (page: Page): Promise<void> => {
    await page.evaluate((readings) => {
        const {pushLive} = window as unknown as {pushLive: (state: LiveState) => void};
        readings.forEach(pushLive);
    }, states);
};

// Opens the tooltip of the first encounter listed on a run's page.
const hoverEncounter = async (page: Page): Promise<void> => {
    await page.getByText(/^encounters$/i).first().locator('xpath=following::span[@tabindex="0"][1]').hover();
    await page.getByRole('tooltip').waitFor();
};

// Opens the tooltip of the first item in your tower.
const hoverItem = async (page: Page): Promise<void> => {
    await page.getByRole('group', {name: 'Your tower'}).getByRole('listitem').first().hover();
    await page.getByRole('tooltip').waitFor();
};

const press = (name: string, role: 'button' | 'radio' | 'switch' | 'tab' = 'button') => async (page: Page): Promise<void> => {
    await page.getByRole(role, {name}).first().click();
};

// The gold spent each day, with the pointer on the last of them.
const showSpending = async (page: Page): Promise<void> => {
    await press('Spent', 'radio')(page);
    await page.locator('.recharts-bar-rectangle path').last().hover();
};

const midFight = liveAt((sample) => sample.phase === 'combat' && sample.day === 2);

// The same fight a little earlier, when both sides had more health.
const before = (state: LiveState, ms: number): LiveState => ({
    ...state,
    sample: state.sample && {
        ...state.sample,
        enemy : state.sample.enemy && {...state.sample.enemy, hp: state.sample.enemy.hp + 84},
        player: state.sample.player && {...state.sample.player, hp: state.sample.player.hp + 36},
        t     : state.sample.t - ms,
    },
});

// Late in a run: full towers, large numbers, and much of the damage credited to no item.
const lateFight: LiveState = {
    ...midFight,
    sample: {
        ...lastSample,
        day      : 9,
        enemy    : {dots: {bleed: 0, burn: 1420, poison: 890, shock: 450}, hp: 3077, maxHp: 7910},
        enemyName: 'Opponent',
        fatigue  : 56,
        gold     : 28,
        items    : [
            {...starStaff, counters: {damageLog: 768, shockDmgLog: 320, shockLog: 96, triggersLog: 48}},
            {...shield, counters: {shieldLog: 2432, triggersLog: 8}},
            {...blade, counters: {critsLog: 7, damageLog: 60, goldLog: 15, triggersLog: 5}},
            item(140, 'runicShield', 4, {counters: {healLog: 456, shieldLog: 280, triggersLog: 12}, stars: 2}),
            item(141, 'crescentshot', 5, {counters: {damageLog: 9, triggersLog: 9}, ranged: true}),
            item(142, 'crystalFlare', 6, {counters: {burnLog: 5, poisonLog: 5, shockLog: 5, triggersLog: 4}, stars: 3}),
            tome,
            item(143, 'petalStaff', -3),
            {...dagger, counters: {critsLog: 7, damageLog: 2209, triggersLog: 40}},
            {...whip, counters: {bleedDamageLog: 310, bleedLog: 21, damageLog: 672, triggersLog: 7}, stars: 2},
            ...['brewToday', 'wildfire', 'bloodPact', 'huntersTome'].map((key, index) => item(910 + index, key, 9 + index, {counters: {triggersLog: 4}, team: 2})),
        ],
        level           : 9,
        phase           : 'combat',
        player          : {hp: 11_709, maxHp: 14_744},
        slots           : [...lastSample.slots, {key: 'artillery', name: 'Artillery Slot', slot: 5, team: 1, text: null}],
        totalDamage     : 7805,
        totalDamageEnemy: 2945,
        trophies        : 6,
        xp              : 42,
        xpMax           : 84,
    },
};

// The figures of a run that got out of hand, as each day's card has to hold them.
const event = (day: number, index: number, changes: Partial<RunEvent>): RunEvent => ({
    day,
    gold   : 0,
    item   : null,
    name   : null,
    options: [],
    stars  : 0,
    t      : start + day * 200_000 + index,
    type   : 'gold',
    ...changes,
});
const longRun = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13].flatMap((day) => [
    event(day, 0, {gold: day * 131, type: 'income'}),
    event(day, 1, {health: day * 760, type: 'health'}),
    event(day, 2, {name: `level ${String(day)}`, type: 'level'}),
    ...Array.from({length: day * day}, (_, index) => event(day, 3 + index, {gold: -day, type: 'reroll'})),
    ...['petalStaff', 'nobleSpear', 'huntersTome', 'wildfire', 'bloodPact', 'crystalFlare'].map((key, index) => event(day, 1000 + index, {gold: -45, item: key, name: NAMES[key], type: 'buy'})),
]);

// The Oak, met once the run is won: it has no health to lose and logs for items, and the
// damage dealt to it runs to nine figures.
const oakFight: LiveState = {
    ...midFight,
    events: [...live.events, ...longRun],
    sample: {
        ...lastSample,
        day    : 13,
        enemy  : {dots: {bleed: 0, burn: 29_020_230, poison: 14_845_845, shock: 1400}, hp: 0, maxHp: 0},
        fatigue: 50_331_640,
        gold   : 5,
        income : 173,
        items  : [
            {...starStaff, counters: {bleedDamageLog: 142_600_000, bleedLog: 754_900, burnLog: 762_600, critsLog: 665, damageLog: 20_455_230, healLog: 87_800_000, maxhpLog: 33_700_000, poisonLog: 782_200, shockLog: 751_100, triggersLog: 665}},
            {...shield, counters: {bleedDamageLog: 142_726_980, bleedLog: 1414, burnLog: 1414, damageLog: 3535, shieldLog: 2121, triggersLog: 12_707}, stats: {cooldown: 2.8, shield: 5079}},
            {...blade, counters: {triggersLog: 84}},
            item(140, 'runicShield', 4, {counters: {triggersLog: 10}, stars: 2}),
            item(141, 'crescentshot', 5, {counters: {triggersLog: 18}}),
            item(142, 'crystalFlare', 6, {counters: {bleedLog: 96, triggersLog: 24}, stars: 3}),
            tome,
            ...[7, 8, 9, 10, 11, 12].map((slot) => ({...item(920 + slot, 'log', slot, {team: 2}), name: 'Log', rarity: null})),
        ],
        level      : 10,
        lives      : 1,
        maxHp      : 33_720_245,
        phase      : 'combat',
        player     : {hp: 12_408_116, maxHp: 33_720_245},
        slots      : [],
        totalDamage: 357_584_923,
        trophies   : 10,
        xp         : 60,
        xpMax      : 92,
    },
};

// The shop with two spare copies in the pouch and a third on the shelf, short of gold for one offer.
const withCopies: LiveState = {
    ...live,
    sample: {
        ...lastSample,
        gold  : 32,
        items : [...lastSample.items, item(130, 'petalStaff', -3), item(131, 'petalStaff', -4), item(132, 'nobleSpear', -5)],
        offers: [...thirdShop, {...offer(13, 'poisonDagger', 30), frozen: true}, offer(14, 'petalStaff', 30), offer(15, 'huntersTome', 25), offer(16, 'nobleSpear', 25, 1)],
        reroll: {free: 1, lucky: 1, price: 3, rolls: 2},
    },
};

// The window before a fight covers the run, and a reading comes back with nothing in it.
const covered: LiveState = {...withCopies, sample: {...lastSample, items: [], offers: [], phase: 'between', slots: []}};

// The run has just ended on day 11, with an updated rating and average enemy rating.
const ended: LiveState = {
    ...live,
    sample: {
        ...lastSample,
        day             : 11,
        endScreen       : true,
        lives           : 0,
        offers          : [],
        phase           : 'end',
        rating          : 6499,
        totalEnemyRating: 81_092,
        trophies        : 5,
    },
};

// Most encounters bring one character, whose card then has the whole width.
const loneVisitor = liveAt((sample) => sample.encounter.characters.length > 0);
if (loneVisitor.sample) {
    const priest: EncounterCharacter = {id: 703, key: 'choosePriest', name: 'Priest', skills: ['Healing Touch', 'Blessing']};
    loneVisitor.sample = {...loneVisitor.sample, encounter: {characters: [priest], skills: []}};
    loneVisitor.skills = offeredSkills(catalog, loneVisitor.sample);
}

const runRoute = `/runs/${String(liveRunId)}`;

const SHOTS: Shot[] = databaseFile === undefined ? [
    {name: '01-live-shop', route: '/live'},
    {name: '01-live-shop-hp', route: '/live', steps: press('HP', 'radio')},
    {name: '01-live-shop-item-types', route: '/live', steps: hoverItem},
    {live: withCopies, name: '01-live-shop-star', route: '/live'},
    {live: before(midFight, 2000), name: '02-live-fight', route: '/live', steps: replay([midFight])},
    {live: lateFight, name: '02-live-fight-late', route: '/live'},
    {live: oakFight, name: '02-live-fight-oak', route: '/live'},
    {live: midFight, name: '02-live-fight-by-shield', route: '/live', steps: press('Shield')},
    {live: withCopies, name: '02-live-preparing', route: '/live', steps: replay([covered])},
    {live: ended, name: '03-live-end', route: '/live'},
    {live: liveAt((sample) => sample.encounter.characters.length > 0), name: '03-live-visitors', route: '/live'},
    {live: loneVisitor, name: '03-live-visitor-alone', route: '/live'},
    {live: liveAt((sample) => sample.encounter.skills.length > 0), name: '03-live-encounter', route: '/live'},
    {live: liveAt((sample) => sample.rewards.length > 0), name: '03-live-chest', route: '/live'},
    {live: {...live, runId: null, sample: null, status: {...status, detail: 'Waiting for Oaken Tower to start', state: 'waiting'}}, name: '03-live-waiting', route: '/live'},
    {live: {...live, enabled: false, runId: null, sample: null, status: {...status, detail: 'Live capture is turned off', state: 'off', version: null}}, name: '03-live-off', route: '/live'},
    {live: {...live, runId: null, sample: null}, name: '03-live-no-run', route: '/live'},
    {live: {...live, runId: null, sample: null, status: {...status, detail: 'its variables have moved', state: 'unsupported'}}, name: '03-live-unsupported', route: '/live'},
    {live: midFight, name: '03-live-no-pictures', pictures: false, route: '/live'},
    {name: '04-runs', route: '/runs'},
    {name: '04-runs-filtered', route: '/runs?result=win&source=save&search=dream'},
    {name: '04-runs-no-match', route: '/runs?search=nothing%20like%20this'},
    {height: 1500, name: '05-run-recorded', route: `${runRoute}?day=2`},
    {height: 900, name: '05-run-spent', route: runRoute, steps: showSpending},
    {height: 1100, name: '05-run-items', route: runRoute, steps: press('Items', 'radio')},
    {height: 1100, name: '05-run-day-before', route: runRoute, steps: press('Day before')},
    {height: 1500, name: '05-run-shield', route: runRoute, steps: press('Shield and healing', 'radio')},
    {height: 1500, name: '05-run-triggers', route: runRoute, steps: press('Triggers', 'radio')},
    {endlessFrom: 3, height: 1500, name: '05-run-endless', route: runRoute},
    {endlessFrom: 3, height: 1500, name: '05-run-endless-off', route: runRoute, steps: press('Endless', 'switch')},
    {name: '06-run-from-save', route: `/runs/${String(saveRun?.id ?? 0)}`},
    {name: '06-run-encounter-taken', route: `/runs/${String(saveRun?.id ?? 0)}`, steps: hoverEncounter},
    {height: 900, name: '05-run-encounter-offered', route: runRoute, steps: hoverEncounter},
    {name: '07-items', route: '/items'},
    {name: '07-items-build', route: '/items', steps: press('Build', 'radio')},
    {name: '07-items-combat', route: '/items', steps: press('Combat', 'radio')},
    {name: '07-items-drawer', route: '/items?item=dreamCatcher'},
    {name: '07-items-min-custom', route: '/items?min=4'},
    {name: '08-insights-perks', route: '/insights'},
    {name: '08-insights-packs', route: '/insights', steps: press('Packs', 'tab')},
    {name: '08-insights-encounters', route: '/insights', steps: press('Encounters', 'tab')},
    {name: '09-settings', route: '/settings'},
    {height: 1100, name: '09-settings-diagnostics', route: '/settings', steps: press('Show the details')},
] : [
    {name: 'real-runs', route: '/runs'},
    {height: 2700, name: 'real-run', route: `${runRoute}?day=2`},
    {height: 1000, name: 'real-run-spent', route: runRoute, steps: showSpending},
    {height: 1400, name: 'real-run-items', route: runRoute, steps: press('Items', 'radio')},
    {height: 1400, name: 'real-run-day', route: runRoute, steps: press('Day before')},
    {name: 'real-items', route: '/items'},
    {name: 'real-insights', route: '/insights'},
];

const nothing = (): void => undefined;

// The same answers the app gives, apart from the ones that would act on this computer.
const withEndless = (detail: null | RunDetail, from: number | undefined): null | RunDetail => (detail && from !== undefined
    ? {...detail, run: {...detail.run, endlessFrom: from}}
    : detail);

const handlersFor = (shot: Shot): Handlers => ({
    checkForUpdates: nothing,
    deleteRun      : () => false,
    icons          : () => (shot.pictures === false ? {} : icons),
    insights       : (filter) => insights(db, catalog, filter),
    installUpdate  : nothing,
    itemStats      : (filter) => itemStats(db, catalog, filter),
    live           : () => shot.live ?? live,
    openPath       : nothing,
    run            : (runId) => withEndless(runDetail(db, catalog, runId), shot.endlessFrom),
    runs           : (filter) => db.listRuns(filter).map((stored) => toSummary(catalog, stored)),
    setLiveCapture : nothing,
    status         : () => ({
        databasePath: join('C:', 'Users', 'you', 'AppData', 'Roaming', 'treehouse', 'tracker.db'),
        gameDir     : gameDir ? join('C:', 'Program Files (x86)', 'Steam', 'steamapps', 'common', 'Oaken Tower') : null,
        lastImport  : Date.now(),
        readingBytes: db.readingBytes(),
        runs        : db.countRuns(),
        saveFound   : existsSync(saveFile),
        savePath    : join('C:', 'Users', 'you', 'AppData', 'Local', 'autoWeapons', 'otSave.ini'),
    }),
    updates: () => ({
        currentVersion: '0.0.1',
        detail        : 'Version 0.0.2 has been downloaded. Restart to install it.',
        newVersion    : '0.0.2',
        status        : 'ready',
    }),
});

// Runs inside the page before the app starts, in place of the Electron preload.
const install = (methods: readonly (keyof Api)[]): void => {
    const {ask} = window as unknown as {ask: (method: string, args: unknown[]) => Promise<unknown>};
    window.api = Object.fromEntries(methods.map((method) => [
        method,
        async (...args: unknown[]): Promise<unknown> => await ask(method, args),
    ])) as unknown as Api;
    const listen = (): (() => void) => () => undefined;
    window.events = {
        onDataChanged: listen,
        onLive       : (listener): (() => void) => {
            Object.assign(window, {pushLive: listener});
            return listen();
        },
    };
};

// Runs inside the page: what is wider than the space it has, scrolling areas included.
const findOverflow = (): string[] => [...document.querySelectorAll('main, main *')]
    .filter((element) => element.scrollWidth > element.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowX))
    .map((element) => `${element.getAttribute('data-slot') ?? element.className.slice(0, 40)} needs ${String(element.scrollWidth)} of ${String(element.clientWidth)}`);

// Runs inside the page: how far the frame around the page can be scrolled, which should be
// nowhere. Hidden text laid out past its end is enough to let it.
const findLooseFrame = (): number => {
    let loose = 0;
    for (let element = document.querySelector('main')?.parentElement; element; element = element.parentElement) {
        loose = Math.max(loose, element.scrollHeight - element.clientHeight);
    }
    return loose;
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

const browser = await chromium.launch({channel: 'msedge', headless: true});
const problems: string[] = [];

const shoot = async (shot: Shot, folder: string, width: number): Promise<void> => {
    const name = join(folder, shot.name);
    const page = await browser.newPage({viewport: {height: shot.height ?? HEIGHT, width}});
    page.on('pageerror', (error) => problems.push(`${name}: ${error.message}`));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(`${name}: ${message.text()}`);
        }
    });
    const handlers = handlersFor(shot) as unknown as Record<string, (...args: unknown[]) => unknown>;
    await page.exposeFunction('ask', (method: string, args: unknown[]) => handlers[method](...args));
    // tsx wraps functions in a __name() helper that does not exist inside the page.
    await page.addInitScript('globalThis.__name = (value) => value;');
    await page.addInitScript(install, API_METHODS);
    await page.goto(`http://127.0.0.1:${String(port)}/index.html#${shot.route}`);
    const rendered = await page.waitForSelector('h1', {timeout: 10_000}).then(() => true, () => false);
    if (rendered) {
        await shot.steps?.(page);
    }
    // Entrance animations and counting numbers settle within this.
    await page.waitForTimeout(900);
    await page.screenshot({path: join(OUTPUT, `${name}.png`)});
    if (rendered) {
        const overflow = await page.evaluate(findOverflow);
        const loose = await page.evaluate(findLooseFrame);
        if (loose > 0) {
            problems.push(`${name}: the app's frame can be scrolled by ${String(loose)}`);
        }
        console.log([`${name}: "${await page.locator('h1').innerText()}"`, ...overflow].join('\n    '));
    } else {
        problems.push(`${name}: the screen did not render`);
    }
    await page.close();
};

await Promise.all(WIDTHS.map(async ({folder, width}) => {
    mkdirSync(join(OUTPUT, folder), {recursive: true});
    for (const shot of SHOTS.filter(({name}) => name.startsWith(only))) {
        await shoot(shot, folder, width);
    }
}));

await browser.close();
server.close();
console.log(problems.length === 0 ? 'no page errors' : `page errors:\n${problems.join('\n')}`);
process.exitCode = problems.length === 0 ? 0 : 1;

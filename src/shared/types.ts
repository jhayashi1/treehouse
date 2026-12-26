import type {FightRecord, ReaderStatus, RunEvent, Sample} from './live';

export type RunMode = 'casual' | 'duos' | 'endless' | 'ranked' | 'unknown';

export type RunSource = 'both' | 'live' | 'save';

export type UpdateStatus = 'checking' | 'current' | 'downloading' | 'failed' | 'idle' | 'ready' | 'signed-out' | 'unavailable';

// Reaching ten trophies is how a run is won.
export const WIN_TROPHIES = 10;

export interface Api {
    // Starts a check and returns at once; the outcome arrives through updates().
    checkForUpdates: () => Promise<void>;
    // Removes a run and marks any linked save-file match as deleted so it is not re-imported.
    deleteRun      : (runId: number) => Promise<boolean>;
    // Item key -> its picture as a data URL. Empty until the game's files have been read.
    icons          : () => Promise<Record<string, string>>;
    insights       : (filter: RunFilter) => Promise<Insights>;
    // Closes the app and installs the downloaded update. Does nothing unless one is ready.
    installUpdate  : () => Promise<void>;
    itemStats      : (filter: RunFilter) => Promise<ItemStat[]>;
    live           : () => Promise<LiveState>;
    // Shows one of the app's own files in Explorer.
    openPath       : (which: KnownPath) => Promise<void>;
    run            : (runId: number) => Promise<null | RunDetail>;
    runs           : (filter: RunFilter) => Promise<RunSummary[]>;
    setLiveCapture : (enabled: boolean) => Promise<void>;
    status         : () => Promise<AppStatus>;
    updates        : () => Promise<UpdateState>;
}

export interface AppStatus {
    databasePath: string;
    gameDir     : null | string;
    lastImport  : null | number;
    // The size on disk of the raw readings kept for every run.
    readingBytes: number;
    runs        : number;
    saveFound   : boolean;
    savePath    : string;
}

export interface BuildItem {
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item : string;
    price: number;
    // Positive slots are the tower, negative slots are the pouch.
    slot : number;
    stars: number;
    stats: Record<string, number>;
}

// What the player owned as a day closed.
export interface DayBuild {
    day  : number;
    items: DayItem[];
}

export interface DayItem extends SnapshotItem {
    name  : string;
    rarity: null | string;
}

// One encounter skill, as far as the game's text file describes it.
export interface EncounterInfo extends Named {
    // The name of the character who offers the skill.
    character: null | string;
    // What the skill does.
    text     : null | string;
}

export interface GoldPoint {
    day  : number;
    gold : number;
    lives: number;
    t    : number;
}

export interface GroupStat extends Named {
    avgTrophies: number;
    runs       : number;
    wins       : number;
}

export interface Insights {
    encounters: (EncounterInfo & GroupStat)[];
    packs     : GroupStat[];
    perks     : GroupStat[];
}

// Final-build figures come from every run on record. The fight and shop figures only
// exist for runs that were recorded live.
export interface ItemStat {
    avgBuyDay  : null | number;
    avgDamage  : null | number;
    avgStars   : number;
    avgTriggers: null | number;
    avgTrophies: number;
    bought     : number;
    fights     : number;
    item       : string;
    name       : string;
    offered    : number;
    // Runs where the item only sat in the pouch at the end.
    pouchRuns  : number;
    // Null until the item has been seen in a recorded shop.
    rarity     : null | string;
    runs       : number;
    wins       : number;
}

// The places named on Settings. The screen says which one; only the main process knows where.
export type KnownPath = 'database' | 'game' | 'save';

export interface LiveState {
    enabled  : boolean;
    // The current run's most recent events, newest last.
    events   : RunEvent[];
    // The game's words for the perk and skills of the opponent on screen. Missing from a
    // state made before these were read.
    opponent?: OpponentText;
    // The packs and perk of the latest reading, with their display names.
    packs    : Named[];
    perk     : Named | null;
    runId    : null | number;
    sample   : null | Sample;
    // What the game's text file says of the skills offered by the characters on screen.
    skills   : EncounterInfo[];
    status   : ReaderStatus;
}

export interface Named {
    key : string;
    name: string;
}

// An opponent's record names their perk and the skills they took by key. These are the
// game's words for them.
export interface OpponentText {
    perks : Named[];
    skills: EncounterInfo[];
}

export interface RunDetail {
    // One for each day on record, earliest first.
    builds   : DayBuild[];
    events   : RunEvent[];
    fights   : FightRecord[];
    gold     : GoldPoint[];
    // The perks and skills of every opponent the run's fights have on record.
    opponents: OpponentText;
    run      : RunSummary;
}

// Only runs that match every part given. Perk, pack and encounter are keys, not names.
export interface RunFilter {
    encounter?: string;
    mode?     : RunMode;
    pack?     : string;
    perk?     : string;
}

export interface RunItem extends BuildItem {
    name  : string;
    // Null until the item has been seen in a recorded shop.
    rarity: null | string;
}

export interface RunSummary {
    avgEnemyRating: null | number;
    complete      : boolean;
    conceded      : boolean;
    encounters  : EncounterInfo[];
    // The first day played on in endless after the run was decided, or null. What is on
    // record from that day on is the endless part; the run's own figures are as decided.
    endlessFrom : null | number;
    favourite   : boolean;
    finalDay    : null | number;
    // The day a live recording began on. Above 1 means the start of the run was missed.
    firstDay    : null | number;
    goldGained  : null | number;
    goldSpent   : null | number;
    id          : number;
    income      : null | number;
    items       : RunItem[];
    level       : null | number;
    lives       : null | number;
    maxHp       : null | number;
    mode        : RunMode;
    packs       : Named[];
    perk        : Named | null;
    playedOn    : string;
    ratingAfter : null | number;
    ratingBefore: null | number;
    source      : RunSource;
    startedAt   : null | number;
    trophies    : null | number;
}

export interface SaveMatch {
    day       : number;
    encounters: string[];
    favourite : boolean;
    gold      : number;
    hash      : string;
    income    : number;
    items     : BuildItem[];
    json      : string;
    level     : number;
    lives     : number;
    luck      : number;
    maxHp     : number;
    perk      : null | string;
    playedOn  : string;
    trophies  : number;
}

// One of the player's items as a snapshot of the run holds it.
export interface SnapshotItem {
    // Missing in snapshots stored before it was kept.
    addedTypes?: string[];
    id         : number;
    item       : string;
    // Positive slots are the tower, negative slots are the pouch.
    slot       : number;
    stars      : number;
}

export interface UpdateState {
    currentVersion: string;
    // One plain sentence saying where things stand, ready to show as it is.
    detail        : string;
    // The release being downloaded or waiting to be installed.
    newVersion    : null | string;
    status        : UpdateStatus;
}

export const API_METHODS = [
    'checkForUpdates',
    'deleteRun',
    'icons',
    'insights',
    'installUpdate',
    'itemStats',
    'live',
    'openPath',
    'run',
    'runs',
    'setLiveCapture',
    'status',
    'updates',
] as const satisfies readonly (keyof Api)[];

// The states a new update check can be started from. In the others one is already
// running, an update is waiting to be installed, or the build has no updater.
export const CAN_CHECK_FOR_UPDATES: readonly UpdateStatus[] = ['current', 'failed', 'idle', 'signed-out'];

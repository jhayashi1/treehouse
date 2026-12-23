import type {FightRecord, ReaderStatus, RunEvent, Sample} from './live';

export type RunMode = 'casual' | 'duos' | 'endless' | 'ranked' | 'unknown';

export type RunSource = 'both' | 'live' | 'save';

export type UpdateStatus = 'checking' | 'current' | 'downloading' | 'failed' | 'idle' | 'ready' | 'signed-out' | 'unavailable';

// Reaching ten trophies is how a run is won.
export const WIN_TROPHIES = 10;

export interface Api {
    // Starts a check and returns at once; the outcome arrives through updates().
    checkForUpdates: () => Promise<void>;
    // Item key -> its picture as a data URL. Empty until the game's files have been read.
    icons          : () => Promise<Record<string, string>>;
    insights       : (filter: RunFilter) => Promise<Insights>;
    // Closes the app and installs the downloaded update. Does nothing unless one is ready.
    installUpdate  : () => Promise<void>;
    itemStats      : (filter: RunFilter) => Promise<ItemStat[]>;
    live           : () => Promise<LiveState>;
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

// One encounter skill, as far as the game's text file describes it.
export interface EncounterInfo extends Named {
    // The name of the character who offers the skill.
    character: null | string;
    // What the skill does.
    text     : null | string;
}

export interface GoldPoint {
    day : number;
    gold: number;
    t   : number;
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
    runs       : number;
    wins       : number;
}

export interface LiveState {
    enabled: boolean;
    // The current run's most recent events, newest last.
    events : RunEvent[];
    // The packs and perk of the latest reading, with their display names.
    packs  : Named[];
    perk   : Named | null;
    runId  : null | number;
    sample : null | Sample;
    status : ReaderStatus;
}

export interface Named {
    key : string;
    name: string;
}

export interface RunDetail {
    events: RunEvent[];
    fights: FightRecord[];
    gold  : GoldPoint[];
    run   : RunSummary;
}

export interface RunFilter {
    mode?: RunMode;
}

export interface RunItem extends BuildItem {
    name: string;
}

export interface RunSummary {
    complete    : boolean;
    encounters  : EncounterInfo[];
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
    'icons',
    'insights',
    'installUpdate',
    'itemStats',
    'live',
    'run',
    'runs',
    'setLiveCapture',
    'status',
    'updates',
] as const satisfies readonly (keyof Api)[];

// The states a new update check can be started from. In the others one is already
// running, an update is waiting to be installed, or the build has no updater.
export const CAN_CHECK_FOR_UPDATES: readonly UpdateStatus[] = ['current', 'failed', 'idle', 'signed-out'];

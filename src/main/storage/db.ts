import {DatabaseSync} from 'node:sqlite';

import type {DotDamage, EncounterChoice, FightItem, FightPace, FightRecord, FightResult, RunEvent, RunEventType, Sample} from '../../shared/live';
import type {BuildItem, GoldPoint, RunFilter, RunMode, RunSource, SaveMatch, SnapshotItem} from '../../shared/types';
import type {ReadingChunk} from '../recorder/readings';
import type {RunEnd, RunProgress, RunSnapshot, RunStart} from '../recorder/reduce';

import {toOpponent} from '../../reader/opponent';
import {WIN_TROPHIES} from '../../shared/types';
import {readStretches} from '../recorder/readings';

export interface BuildStatRow {
    avgStars   : number;
    avgTrophies: number;
    item       : string;
    pouchRuns  : number;
    runs       : number;
    wins       : number;
}

export interface Database {
    addEvent        : (runId: number, event: RunEvent) => void;
    addFight        : (runId: number, fight: FightRecord) => void;
    // Notes that the recorder picked a run up or lost sight of it, at a time and on a day.
    addMark         : (runId: number, kind: RunMarkKind, t: number, day: number) => void;
    addReadings     : (runId: number, chunk: ReadingChunk) => void;
    addSnapshot     : (runId: number, snapshot: RunSnapshot) => void;
    buildStats      : (filter: RunFilter) => BuildStatRow[];
    close           : () => void;
    countRuns       : () => number;
    // The run a game found in endless play is carrying on, when the recorder did not see
    // it decided: the last one recorded, if its packs match and it ended before that day.
    decidedRun      : (day: number, packs: string[], at: number) => number | undefined;
    deleteRun       : (runId: number) => boolean;
    endRun          : (runId: number, end: RunEnd) => void;
    fightStats      : (filter: RunFilter) => FightStatRow[];
    getRun          : (runId: number) => StoredRun | undefined;
    groupStats      : (group: StatGroup, filter: RunFilter) => GroupStatRow[];
    importMatch     : (match: SaveMatch) => ImportOutcome;
    itemNames       : () => Map<string, string>;
    itemRarities    : () => Map<string, string>;
    listRuns        : (filter: RunFilter) => StoredRun[];
    // Notes the first day a decided run was played on in endless.
    markEndless     : (runId: number, day: number) => void;
    // The size on disk of every run's stored readings.
    readingBytes    : () => number;
    rememberItemName: (item: string, name: string) => void;
    // What the player owned at the end of each day, earliest day first.
    runBuilds       : (runId: number) => {day: number; items: SnapshotItem[]}[];
    runEvents       : (runId: number) => RunEvent[];
    runFights       : (runId: number) => FightRecord[];
    runGold         : (runId: number) => GoldPoint[];
    // Where the recorder's record of a run begins, breaks off and carries on, oldest first.
    runMarks        : (runId: number) => RunMark[];
    // A run's readings in order, one list for each stretch the recorder followed it.
    runReadings     : (runId: number) => Sample[][];
    runSnapshots    : (runId: number) => RunSnapshot[];
    saveProgress    : (runId: number, progress: RunProgress) => void;
    setFightResult  : (runId: number, startedAt: number, result: FightResult) => void;
    setStartRating  : (runId: number, rating: number) => void;
    shopStats       : (filter: RunFilter) => ShopStatRow[];
    startRun        : (start: RunStart, version: null | string) => number;
    transaction     : <T>(work: () => T) => T;
    updateRating    : (runId: number, rating: number) => void;
}

export interface FightStatRow {
    avgDamage  : number;
    avgTriggers: number;
    fights     : number;
    item       : string;
}

export interface GroupStatRow {
    avgTrophies: number;
    key        : string;
    runs       : number;
    wins       : number;
}

export type ImportOutcome = 'inserted' | 'known' | 'linked';

// One end of a stretch the recorder followed a run for. A run it picked up again says
// what was last on record before: whatever happened between the two was not seen.
export interface RunMark {
    day     : number;
    kind    : RunMarkKind;
    sinceDay: null | number;
    sinceT  : null | number;
    t       : number;
}

// 'attached' opens the record of a run, on its first day or later; 'left' is the game
// leaving a run undecided; 'rejoined' is the same run found again.
export type RunMarkKind = 'attached' | 'left' | 'rejoined';

export interface RunRow {
    avg_enemy_rating: null | number;
    complete        : number;
    conceded        : number;
    encounters   : null | string;
    ended_at     : null | number;
    // The first day played on after the run was decided, or null if it was not played on.
    endless_from : null | number;
    favourite    : number;
    final_day    : null | number;
    first_day    : null | number;
    game_version : null | string;
    gold_gained  : null | number;
    gold_spent   : null | number;
    id           : number;
    income       : null | number;
    level        : null | number;
    lives        : null | number;
    max_hp       : null | number;
    mode         : RunMode;
    packs        : null | string;
    perk         : null | string;
    played_on    : string;
    rating_after : null | number;
    rating_before: null | number;
    save_hash    : null | string;
    source       : RunSource;
    started_at   : null | number;
    trophies     : null | number;
}

export interface ShopStatRow {
    avgBuyDay: null | number;
    bought   : number;
    item     : string;
    offered  : number;
}

export type StatGroup = 'encounters' | 'packs' | 'perk';

export interface StoredRun {
    items: BuildItem[];
    run  : RunRow;
}

interface BuildItemRow {
    item  : string;
    price : number;
    run_id: number;
    slot  : number;
    stars : number;
    stats : string;
}

interface EventRow {
    day    : number;
    item   : null | string;
    payload: string;
    t      : number;
    type   : RunEventType;
}

interface FightItemRow {
    counters: string;
    fight_id: number;
    item    : string;
    slot    : number;
    stars   : number;
    // Null for fights recorded before item stats were kept.
    stats   : null | string;
    team    : number;
}

interface FightRow {
    day               : number;
    // Null for fights recorded before status damage totals were kept.
    dots              : null | string;
    duration_ms       : number;
    enemy_hp_end      : null | number;
    enemy_max_hp      : null | number;
    enemy_name        : null | string;
    // Null for fights recorded before fatigue was kept.
    fatigue           : null | number;
    // Null for fights recorded before the fight's own clock was kept.
    fight_ms          : null | number;
    id                : number;
    // The opponent as the game's record had them, as JSON. Null for fights recorded before
    // it was read.
    opponent          : null | string;
    // Cumulative damage checkpoints along the fight's own clock, as JSON. Null for older fights.
    pace              : null | string;
    player_hp_end     : null | number;
    player_max_hp     : null | number;
    result            : FightResult;
    started_at        : number;
    total_damage      : number;
    total_damage_enemy: number;
}

interface Id {
    id: number;
}

interface ReadingRow {
    begins: number;
    data  : Uint8Array;
}

interface SaveOnlyRun {
    encounters: null | string;
    favourite : number;
    id        : number;
    perk      : null | string;
    save_hash : string;
}

interface SnapshotRow {
    data : string;
    day  : number;
    gold : number;
    phase: string;
    t    : number;
}

// Each entry upgrades the database by one version. Never edit an entry once it has
// shipped; add a new one.
// While the reader saw no shop shelf, a purchase was recorded as an item gained and, in the
// same reading, gold lost, and one that merged into an upgrade as that upgrade and gold
// lost. This puts those back as purchases. A reading with more than one of either is left
// alone, since which gold went with which item cannot be told.
const ONLY_GOLD_LOST = `(SELECT COUNT(*) FROM events x WHERE x.run_id = events.run_id AND x.t = events.t AND x.type = 'gold') = 1
    AND (SELECT COUNT(*) FROM events x WHERE x.run_id = events.run_id AND x.t = events.t AND x.type = 'gold' AND json_extract(x.payload, '$.gold') < 0) = 1`;
const SAME_READING = (type: string): string => `(SELECT COUNT(*) FROM events x WHERE x.run_id = events.run_id AND x.t = events.t AND x.type = '${type}')`;
export const REPAIR_PURCHASES = `
    UPDATE events
    SET type = 'buy',
        payload = json_set(payload, '$.repaired', 1, '$.gold', (
            SELECT json_extract(s.payload, '$.gold') FROM events s WHERE s.run_id = events.run_id AND s.t = events.t AND s.type = 'gold'))
    WHERE type = 'gain' AND ${SAME_READING('gain')} = 1 AND ${ONLY_GOLD_LOST};
    DELETE FROM events
    WHERE type = 'gold' AND EXISTS (
        SELECT 1 FROM events b WHERE b.run_id = events.run_id AND b.t = events.t AND b.type = 'buy' AND json_extract(b.payload, '$.repaired') = 1);
    UPDATE events SET payload = json_remove(payload, '$.repaired') WHERE json_extract(payload, '$.repaired') = 1;
    UPDATE events
    SET type = 'buy',
        item = (SELECT u.item FROM events u WHERE u.run_id = events.run_id AND u.t = events.t AND u.type = 'upgrade'),
        payload = json_set(payload, '$.stars', 0, '$.name', (
            SELECT json_extract(u.payload, '$.name') FROM events u WHERE u.run_id = events.run_id AND u.t = events.t AND u.type = 'upgrade'))
    WHERE type = 'gold' AND json_extract(payload, '$.gold') < 0
        AND ${SAME_READING('gold')} = 1 AND ${SAME_READING('upgrade')} = 1 AND ${SAME_READING('gain')} = 0 AND ${SAME_READING('buy')} = 0;
`;

// A fight in which both sides fell was stored as lost when the game took more than five
// seconds to hand over the trophy, because the player's bar was looked at first. This puts
// back the ones that can be proved: both bars at or below nothing, the same lives at the
// start of the next day as going in, and a finished run with a fight on record for every
// day whose trophies are exactly its wins plus these.
const DOUBLE_FALLS = `
    SELECT f.id, f.run_id
    FROM fights f
    WHERE f.result = 'loss' AND f.player_hp_end <= 0 AND f.enemy_hp_end <= 0
      AND (SELECT json_extract(s.data, '$.lives') FROM snapshots s WHERE s.run_id = f.run_id AND s.t <= f.started_at ORDER BY s.id DESC LIMIT 1)
        = (SELECT json_extract(s.data, '$.lives') FROM snapshots s WHERE s.run_id = f.run_id AND s.day > f.day ORDER BY s.id LIMIT 1)`;
export const REPAIR_DOUBLE_FALLS = `
    UPDATE fights SET result = 'win'
    WHERE id IN (
        WITH falls AS (${DOUBLE_FALLS})
        SELECT falls.id
        FROM falls JOIN runs r ON r.id = falls.run_id
        WHERE r.complete = 1
          AND (SELECT COUNT(DISTINCT x.day) FROM fights x WHERE x.run_id = r.id) = (SELECT MAX(x.day) FROM fights x WHERE x.run_id = r.id)
          AND r.trophies = (SELECT COUNT(*) FROM fights x WHERE x.run_id = r.id AND x.result = 'win')
                         + (SELECT COUNT(*) FROM falls y WHERE y.run_id = r.id)
    );
`;

// A ranked run's first reading can come before the game takes its stake, and the stake was
// added to it all the same. Such a run reads exactly the stake above what the run before it
// ended on.
export const REPAIR_EARLY_STAKES = `
    UPDATE runs SET rating_before = rating_before - 100
    WHERE mode = 'ranked' AND source IN ('live', 'both')
      AND rating_before - 100 = (
          SELECT p.rating_after FROM runs p
          WHERE p.source IN ('live', 'both') AND p.ended_at <= runs.started_at
          ORDER BY p.ended_at DESC LIMIT 1
      );
`;

const MIGRATIONS = [
    `
    CREATE TABLE runs (
        id            INTEGER PRIMARY KEY,
        started_at    INTEGER,
        ended_at      INTEGER,
        played_on     TEXT NOT NULL,
        mode          TEXT NOT NULL DEFAULT 'unknown',
        perk          TEXT,
        packs         TEXT,
        encounters    TEXT,
        game_version  TEXT,
        final_day     INTEGER,
        trophies      INTEGER,
        lives         INTEGER,
        level         INTEGER,
        max_hp        INTEGER,
        income        INTEGER,
        rating_before INTEGER,
        rating_after  INTEGER,
        gold_gained   INTEGER,
        gold_spent    INTEGER,
        source        TEXT NOT NULL,
        save_hash     TEXT UNIQUE,
        favourite     INTEGER NOT NULL DEFAULT 0,
        complete      INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE final_build_items (
        run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        slot   INTEGER NOT NULL,
        item   TEXT NOT NULL,
        stars  INTEGER NOT NULL,
        price  INTEGER NOT NULL,
        stats  TEXT NOT NULL
    );
    CREATE INDEX final_build_items_run ON final_build_items(run_id);
    CREATE INDEX final_build_items_item ON final_build_items(item);
    CREATE TABLE save_matches (
        hash       TEXT PRIMARY KEY,
        json       TEXT NOT NULL,
        first_seen INTEGER NOT NULL
    );
    CREATE TABLE snapshots (
        id     INTEGER PRIMARY KEY,
        run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        t      INTEGER NOT NULL,
        day    INTEGER NOT NULL,
        phase  TEXT NOT NULL,
        gold   INTEGER NOT NULL,
        data   TEXT NOT NULL
    );
    CREATE INDEX snapshots_run ON snapshots(run_id);
    CREATE TABLE events (
        id      INTEGER PRIMARY KEY,
        run_id  INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        t       INTEGER NOT NULL,
        day     INTEGER NOT NULL,
        type    TEXT NOT NULL,
        item    TEXT,
        payload TEXT NOT NULL
    );
    CREATE INDEX events_run ON events(run_id);
    CREATE INDEX events_item ON events(item);
    CREATE TABLE fights (
        id                 INTEGER PRIMARY KEY,
        run_id             INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        day                INTEGER NOT NULL,
        started_at         INTEGER NOT NULL,
        duration_ms        INTEGER NOT NULL,
        result             TEXT NOT NULL,
        player_hp_end      INTEGER,
        player_max_hp      INTEGER,
        enemy_hp_end       INTEGER,
        enemy_max_hp       INTEGER,
        total_damage       INTEGER,
        total_damage_enemy INTEGER,
        enemy_name         TEXT
    );
    CREATE INDEX fights_run ON fights(run_id);
    CREATE TABLE fight_items (
        fight_id INTEGER NOT NULL REFERENCES fights(id) ON DELETE CASCADE,
        team     INTEGER NOT NULL,
        slot     INTEGER NOT NULL,
        item     TEXT NOT NULL,
        stars    INTEGER NOT NULL,
        counters TEXT NOT NULL
    );
    CREATE INDEX fight_items_fight ON fight_items(fight_id);
    CREATE INDEX fight_items_item ON fight_items(item);
    CREATE TABLE item_names (
        item TEXT PRIMARY KEY,
        name TEXT NOT NULL
    );
    `,
    // The day a live recording began on, so a run picked up part-way can be told apart.
    'ALTER TABLE runs ADD COLUMN first_day INTEGER;',
    // What fatigue dealt in a fight, and each item's stats as the fight began and ended.
    'ALTER TABLE fights ADD COLUMN fatigue INTEGER; ALTER TABLE fight_items ADD COLUMN stats TEXT;',
    // Average opponent rating faced across a ranked run.
    'ALTER TABLE runs ADD COLUMN avg_enemy_rating INTEGER;',
    // Keeps a user-deleted save-file match from being re-imported on the next save read.
    'ALTER TABLE save_matches ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;',
    // Whether the player conceded the run rather than finishing normally.
    'ALTER TABLE runs ADD COLUMN conceded INTEGER NOT NULL DEFAULT 0;',
    // Status damage totals (burn, poison, bleed, shock) dealt by each side in a fight.
    'ALTER TABLE fights ADD COLUMN dots TEXT;',
    // Ranked runs were stored with the rating read after the game had taken its stake of
    // 100, which made every rating change read 100 too high.
    'UPDATE runs SET rating_before = rating_before + 100 WHERE mode = \'ranked\' AND source IN (\'live\', \'both\') AND rating_before IS NOT NULL;',
    // How long a fight ran on its own clock, which the game's speed setting stretches.
    'ALTER TABLE fights ADD COLUMN fight_ms INTEGER;',
    REPAIR_PURCHASES,
    // Each run's readings as the reader gave them, in compressed chunks (recorder/readings.ts).
    // The index gives their total size without reading them.
    `
    CREATE TABLE run_readings (
        run_id  INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        seq     INTEGER NOT NULL,
        first_t INTEGER NOT NULL,
        last_t  INTEGER NOT NULL,
        count   INTEGER NOT NULL,
        begins  INTEGER NOT NULL,
        data    BLOB NOT NULL,
        PRIMARY KEY (run_id, seq)
    );
    CREATE INDEX run_readings_bytes ON run_readings(LENGTH(data));
    `,
    REPAIR_DOUBLE_FALLS,
    REPAIR_EARLY_STAKES,
    // The first day of endless play on a run. Its fights, events and snapshots from that
    // day on are the endless part; the run's own columns stay as it was decided.
    'ALTER TABLE runs ADD COLUMN endless_from INTEGER;',
    // The opponent of a fight as the game's own record had them: perk, skills taken, rating,
    // level and their items' stats before the fight. Never their account id.
    'ALTER TABLE fights ADD COLUMN opponent TEXT;',
    // Where the recorder's record of a run begins, breaks off and carries on (decision 46).
    // A rejoining mark holds the last time and day on record before it.
    `
    CREATE TABLE run_marks (
        id        INTEGER PRIMARY KEY,
        run_id    INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        t         INTEGER NOT NULL,
        day       INTEGER NOT NULL,
        kind      TEXT NOT NULL,
        since_t   INTEGER,
        since_day INTEGER
    );
    CREATE INDEX run_marks_run ON run_marks(run_id);
    `,
    // Cumulative damage checkpoints along the fight's own clock, for average DPS over a combat.
    'ALTER TABLE fights ADD COLUMN pace TEXT;',
];

// A live run left unfinished is picked up again if the same run shows up within this long.
const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;
// A save record is matched to a live run that ended this recently.
const LINK_WINDOW_MS = 6 * 60 * 60 * 1000;

const PLAYER = 1;

// Narrows a query over runs r to the ones a filter asks for. A run without packs or
// encounters on record matches no pack and no encounter.
const MATCHES_FILTER = `(:mode IS NULL OR r.mode = :mode)
    AND (:perk IS NULL OR r.perk = :perk)
    AND (:pack IS NULL OR EXISTS (SELECT 1 FROM json_each(r.packs) WHERE value = :pack))
    AND (:encounter IS NULL OR EXISTS (SELECT 1 FROM json_each(r.encounters) WHERE value = :encounter))`;

// True of a row of runs whose packs are the ones given as :packs, a sorted JSON list. Packs
// that either side lacks tell nothing.
const SAME_PACKS = `(:packs = '[]' OR COALESCE(packs, '[]') = '[]'
    OR :packs = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(runs.packs) ORDER BY value)))`;

// Narrows rows of a run r that carry a day to the ones from before it was played on in
// endless. What happens there is not part of the run the figures across runs are about.
const BEFORE_ENDLESS = (rows: string): string => `(r.endless_from IS NULL OR ${rows}.day < r.endless_from)`;

const filterValues = (filter: RunFilter): Record<string, null | string> => ({
    encounter: filter.encounter ?? null,
    mode     : filter.mode ?? null,
    pack     : filter.pack ?? null,
    perk     : filter.perk ?? null,
});

const localDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const pad = (value: number): string => String(value).padStart(2, '0');
    return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// A database opened only to be read is left as it is, so it has to be up to date already.
export const openDatabase = (file: string, readOnly = false): Database => {
    const db = new DatabaseSync(file, {readOnly});
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

    const versionRow = db.prepare('PRAGMA user_version').get() as undefined | {user_version: number};
    for (let version = versionRow?.user_version ?? 0; version < MIGRATIONS.length; version += 1) {
        db.exec(`BEGIN; ${MIGRATIONS[version]} PRAGMA user_version = ${String(version + 1)}; COMMIT;`);
    }

    // Savepoints nest, so work that is itself transactional can run inside a larger piece
    // of work. The outermost one commits.
    const transaction = <T>(work: () => T): T => {
        db.exec('SAVEPOINT work');
        try {
            const result = work();
            db.exec('RELEASE work');
            return result;
        } catch (error) {
            db.exec('ROLLBACK TO work; RELEASE work');
            throw error;
        }
    };

    const insertItem = db.prepare(
        'INSERT INTO final_build_items (run_id, slot, item, stars, price, stats) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const replaceFinalBuild = (runId: number, items: BuildItem[]): void => {
        db.prepare('DELETE FROM final_build_items WHERE run_id = ?').run(runId);
        for (const item of items) {
            insertItem.run(runId, item.slot, item.item, item.stars, item.price, JSON.stringify(item.stats));
        }
    };

    // A finished live run the save file has not been matched to yet. The day can be off
    // by one, depending on whether the game moved it on before the run closed.
    const findUnlinkedLiveRun = (match: SaveMatch): number | undefined => {
        const row = db.prepare(`
            SELECT id FROM runs
            WHERE save_hash IS NULL AND source = 'live' AND complete = 1
              AND trophies = :trophies AND lives = :lives AND ABS(final_day - :day) <= 1
              AND ended_at >= :since
            ORDER BY id DESC LIMIT 1
        `).get({
            day     : match.day,
            lives   : match.lives,
            since   : Date.now() - LINK_WINDOW_MS,
            trophies: match.trophies,
        }) as Id | undefined;
        return row?.id;
    };

    const importMatch = (match: SaveMatch): ImportOutcome => transaction(() => {
        db.prepare('INSERT OR IGNORE INTO save_matches (hash, json, first_seen) VALUES (?, ?, ?)')
            .run(match.hash, match.json, Date.now());

        const matchRow = db.prepare('SELECT deleted FROM save_matches WHERE hash = ?').get(match.hash) as undefined | {deleted: number};
        if (matchRow?.deleted === 1) {
            return 'known';
        }

        const known = db.prepare('SELECT id FROM runs WHERE save_hash = ?').get(match.hash) as Id | undefined;
        if (known) {
            db.prepare('UPDATE runs SET favourite = ? WHERE id = ?').run(Number(match.favourite), known.id);
            return 'known';
        }

        const liveRunId = findUnlinkedLiveRun(match);
        if (liveRunId !== undefined) {
            db.prepare(`
                UPDATE runs
                SET save_hash = ?, source = 'both', favourite = ?, perk = COALESCE(perk, ?), encounters = ?,
                    level = ?, max_hp = ?, income = ?
                WHERE id = ?
            `).run(
                match.hash,
                Number(match.favourite),
                match.perk,
                JSON.stringify(match.encounters),
                match.level,
                match.maxHp,
                match.income,
                liveRunId
            );
            replaceFinalBuild(liveRunId, match.items);
            return 'linked';
        }

        const inserted = db.prepare(`
            INSERT INTO runs (played_on, perk, encounters, final_day, trophies, lives, level, max_hp, income,
                              source, save_hash, favourite)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'save', ?, ?)
        `).run(
            match.playedOn,
            match.perk,
            JSON.stringify(match.encounters),
            match.day,
            match.trophies,
            match.lives,
            match.level,
            match.maxHp,
            match.income,
            match.hash,
            Number(match.favourite)
        );
        replaceFinalBuild(Number(inserted.lastInsertRowid), match.items);
        return 'inserted';
    });

    // A run picked up again was last seen at its newest snapshot or event, on the day it
    // had got to.
    const addMark = (runId: number, kind: RunMarkKind, t: number, day: number): void => {
        const since = kind === 'rejoined'
            ? db.prepare(`
                SELECT (SELECT MAX(t) FROM (SELECT t FROM snapshots WHERE run_id = :id UNION ALL SELECT t FROM events WHERE run_id = :id)) AS t,
                       (SELECT final_day FROM runs WHERE id = :id) AS day
            `).get({id: runId}) as undefined | {day: null | number; t: null | number}
            : undefined;
        db.prepare('INSERT INTO run_marks (run_id, t, day, kind, since_t, since_day) VALUES (?, ?, ?, ?, ?, ?)')
            .run(runId, t, day, kind, since?.t ?? null, since?.day ?? null);
    };

    const runMarks = (runId: number): RunMark[] => db
        .prepare('SELECT t, day, kind, since_t AS sinceT, since_day AS sinceDay FROM run_marks WHERE run_id = ? ORDER BY id')
        .all(runId)
        .map((row) => ({...row})) as unknown as RunMark[];

    const startRun = (start: RunStart, version: null | string): number => {
        // The same run seen again after a break: same mode, packs and starting rating, no
        // further back in days or trophies than it had got to. A run's packs do not change,
        // and its rating stays where it started until the end screen. Packs or a rating
        // that either reading lacks tell nothing. The perk is not compared: it can change.
        const resumable = db.prepare(`
            SELECT id FROM runs
            WHERE complete = 0 AND source = 'live' AND mode = :mode
              AND final_day <= :day AND COALESCE(trophies, 0) <= :trophies AND started_at >= :since
              AND (rating_before IS NULL OR :rating IS NULL OR rating_before = :rating)
              AND ${SAME_PACKS}
            ORDER BY id DESC LIMIT 1
        `).get({
            day     : start.day,
            mode    : start.mode,
            packs   : JSON.stringify(start.packs.toSorted()),
            rating  : start.rating,
            since   : start.startedAt - RESUME_WINDOW_MS,
            trophies: start.trophies,
        }) as Id | undefined;
        if (resumable) {
            addMark(resumable.id, 'rejoined', start.startedAt, start.day);
            return resumable.id;
        }
        const inserted = db.prepare(`
            INSERT INTO runs (started_at, played_on, mode, perk, packs, game_version, first_day, final_day,
                              rating_before, source, complete)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', 0)
        `).run(
            start.startedAt,
            localDate(start.startedAt),
            start.mode,
            start.perk,
            JSON.stringify(start.packs),
            version,
            start.day,
            start.day,
            start.rating
        );
        addMark(Number(inserted.lastInsertRowid), 'attached', start.startedAt, start.day);
        return Number(inserted.lastInsertRowid);
    };

    const saveProgress = (runId: number, progress: RunProgress): void => {
        db.prepare(`
            UPDATE runs
            SET final_day = ?, trophies = ?, lives = ?, level = ?, max_hp = ?, income = ?, perk = COALESCE(?, perk),
                avg_enemy_rating = COALESCE(?, avg_enemy_rating),
                gold_gained = COALESCE(gold_gained, 0) + ?, gold_spent = COALESCE(gold_spent, 0) + ?
            WHERE id = ?
        `).run(
            progress.day,
            progress.trophies,
            progress.lives,
            progress.level,
            progress.maxHp,
            progress.income,
            progress.perk,
            progress.avgEnemyRating,
            progress.goldGained,
            progress.goldSpent,
            runId
        );
    };

    const decidedRun = (day: number, packs: string[], at: number): number | undefined => {
        const row = db.prepare(`
            SELECT id FROM runs
            WHERE id = (SELECT MAX(id) FROM runs WHERE source IN ('live', 'both'))
              AND complete = 1 AND ended_at >= :since AND COALESCE(endless_from, final_day + 1) <= :day AND ${SAME_PACKS}
        `).get({day, packs: JSON.stringify(packs.toSorted()), since: at - RESUME_WINDOW_MS}) as Id | undefined;
        return row?.id;
    };

    const markEndless = (runId: number, day: number): void => {
        db.prepare('UPDATE runs SET endless_from = COALESCE(endless_from, ?) WHERE id = ?').run(day, runId);
    };

    const setStartRating = (runId: number, rating: number): void => {
        db.prepare('UPDATE runs SET rating_before = ? WHERE id = ?').run(rating, runId);
    };

    const updateRating = (runId: number, rating: number): void => {
        db.prepare('UPDATE runs SET rating_after = ? WHERE id = ?').run(rating, runId);
    };

    // The save file can record a finished run before the live recording has closed it. That
    // record then sits on a row of its own; fold it into the live run it belongs to. Only a
    // record first seen after the live run began can be this run's.
    const absorbSaveRun = (runId: number): void => {
        const save = db.prepare(`
            SELECT s.id, s.save_hash, s.favourite, s.encounters, s.perk
            FROM runs s
            JOIN save_matches m ON m.hash = s.save_hash
            JOIN runs live ON live.id = :runId
            WHERE s.source = 'save' AND live.save_hash IS NULL AND m.first_seen >= live.started_at
              AND s.trophies = live.trophies AND s.lives = live.lives AND ABS(s.final_day - live.final_day) <= 1
            ORDER BY s.id DESC LIMIT 1
        `).get({runId}) as SaveOnlyRun | undefined;
        if (!save) {
            return;
        }
        db.prepare('DELETE FROM final_build_items WHERE run_id = ?').run(runId);
        db.prepare('UPDATE final_build_items SET run_id = ? WHERE run_id = ?').run(runId, save.id);
        db.prepare('DELETE FROM runs WHERE id = ?').run(save.id);
        db.prepare(`
            UPDATE runs
            SET save_hash = ?, source = 'both', favourite = ?, encounters = ?, perk = COALESCE(perk, ?)
            WHERE id = ?
        `).run(save.save_hash, save.favourite, save.encounters, save.perk, runId);
    };

    const deleteRun = (runId: number): boolean => transaction(() => {
        const row = db.prepare('SELECT save_hash FROM runs WHERE id = ?').get(runId) as undefined | {save_hash: null | string};
        if (!row) {
            return false;
        }
        if (row.save_hash !== null) {
            db.prepare('UPDATE save_matches SET deleted = 1 WHERE hash = ?').run(row.save_hash);
        }
        const result = db.prepare('DELETE FROM runs WHERE id = ?').run(runId);
        return result.changes > 0;
    });

    const endRun = (runId: number, end: RunEnd): void => {
        if (!end.complete) {
            addMark(runId, 'left', end.endedAt, end.day);
        }
        saveProgress(runId, end);
        db.prepare('UPDATE runs SET ended_at = ?, rating_after = ?, complete = ?, conceded = ? WHERE id = ?')
            .run(end.endedAt, end.rating, Number(end.complete), Number(end.conceded), runId);
        if (end.complete) {
            absorbSaveRun(runId);
        }
    };

    const addSnapshot = (runId: number, snapshot: RunSnapshot): void => {
        db.prepare('INSERT INTO snapshots (run_id, t, day, phase, gold, data) VALUES (?, ?, ?, ?, ?, ?)')
            .run(runId, snapshot.t, snapshot.day, snapshot.phase, snapshot.gold, JSON.stringify(snapshot.data));
    };

    const addEvent = (runId: number, event: RunEvent): void => {
        db.prepare('INSERT INTO events (run_id, t, day, type, item, payload) VALUES (?, ?, ?, ?, ?, ?)')
            .run(runId, event.t, event.day, event.type, event.item, JSON.stringify({gold: event.gold, health: event.health, name: event.name, on: event.on, options: event.options, stars: event.stars}));
    };

    const addFight = (runId: number, fight: FightRecord): void => {
        const dots = fight.enemyDots || fight.playerDots
            ? JSON.stringify({enemy: fight.enemyDots, player: fight.playerDots})
            : null;
        const pace = fight.pace && fight.pace.length > 0 ? JSON.stringify(fight.pace) : null;
        const inserted = db.prepare(`
            INSERT INTO fights (run_id, day, started_at, duration_ms, result, player_hp_end, player_max_hp,
                                enemy_hp_end, enemy_max_hp, total_damage, total_damage_enemy, enemy_name, fatigue, dots, fight_ms, pace)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            runId,
            fight.day,
            fight.startedAt,
            fight.durationMs,
            fight.result,
            fight.playerHpEnd,
            fight.playerMaxHp,
            fight.enemyHpEnd,
            fight.enemyMaxHp,
            fight.totalDamage,
            fight.totalDamageEnemy,
            fight.enemyName,
            fight.fatigue,
            dots,
            fight.fightMs ?? null,
            pace
        );
        // Written field by field, so that nothing else an opponent was handed in with is kept.
        const opponent = toOpponent(fight.opponent);
        if (opponent) {
            db.prepare('UPDATE fights SET opponent = ? WHERE id = ?').run(JSON.stringify(opponent), inserted.lastInsertRowid);
        }
        const insertFightItem = db.prepare(
            'INSERT INTO fight_items (fight_id, team, slot, item, stars, counters, stats) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        for (const item of fight.items) {
            insertFightItem.run(inserted.lastInsertRowid, item.team, item.slot, item.item, item.stars, JSON.stringify(item.counters), JSON.stringify({addedTypes: item.addedTypes, before: item.before, beforeLasting: item.beforeLasting, lasting: item.lasting, stats: item.stats}));
        }
    };

    // A fight is known by when it began; its result can be learned after it is stored.
    const setFightResult = (runId: number, startedAt: number, result: FightResult): void => {
        db.prepare('UPDATE fights SET result = ? WHERE run_id = ? AND started_at = ?').run(result, runId, startedAt);
    };

    const toStoredRuns = (runs: RunRow[]): StoredRun[] => {
        const itemRows = db.prepare(
            'SELECT run_id, slot, item, stars, price, stats FROM final_build_items ORDER BY rowid'
        ).all() as unknown as BuildItemRow[];
        const itemsByRun = Map.groupBy(itemRows, (row) => row.run_id);
        return runs.map((run) => ({
            items: (itemsByRun.get(run.id) ?? []).map((row) => ({
                item : row.item,
                price: row.price,
                slot : row.slot,
                stars: row.stars,
                stats: JSON.parse(row.stats) as Record<string, number>,
            })),
            run,
        }));
    };

    const listRuns = (filter: RunFilter): StoredRun[] => toStoredRuns(db.prepare(`
        SELECT * FROM runs r
        WHERE ${MATCHES_FILTER}
        ORDER BY r.played_on DESC, r.id DESC
    `).all(filterValues(filter)) as unknown as RunRow[]);

    const getRun = (runId: number): StoredRun | undefined => toStoredRuns(
        db.prepare('SELECT * FROM runs WHERE id = ?').all(runId) as unknown as RunRow[]
    ).at(0);

    const runEvents = (runId: number): RunEvent[] => {
        const rows = db.prepare('SELECT t, day, type, item, payload FROM events WHERE run_id = ? ORDER BY id')
            .all(runId) as unknown as EventRow[];
        return rows.map((row) => {
            // Rows written before encounters were recorded have no options.
            const payload = JSON.parse(row.payload) as {gold: number; health?: number; name?: null | string; on?: RunEvent['on']; options?: EncounterChoice[]; stars: number};
            return {
                day    : row.day,
                gold   : payload.gold,
                ...payload.health === undefined ? {} : {health: payload.health},
                ...payload.on ? {on: payload.on} : {},
                item   : row.item,
                name   : payload.name ?? null,
                options: payload.options ?? [],
                stars  : payload.stars,
                t      : row.t,
                type   : row.type,
            };
        });
    };

    const runFights = (runId: number): FightRecord[] => {
        const fights = db.prepare('SELECT * FROM fights WHERE run_id = ? ORDER BY id').all(runId) as unknown as FightRow[];
        const itemRows = db.prepare(`
            SELECT fi.fight_id, fi.team, fi.slot, fi.item, fi.stars, fi.counters, fi.stats
            FROM fight_items fi JOIN fights f ON f.id = fi.fight_id
            WHERE f.run_id = ? ORDER BY fi.rowid
        `).all(runId) as unknown as FightItemRow[];
        const itemsByFight = Map.groupBy(itemRows, (row) => row.fight_id);
        return fights.map((fight) => {
            const dots = fight.dots ? JSON.parse(fight.dots) as {enemy?: DotDamage; player?: DotDamage} : null;
            const opponent = fight.opponent === null ? null : toOpponent(JSON.parse(fight.opponent));
            const pace = fight.pace === null ? null : JSON.parse(fight.pace) as FightPace[];
            return {
                day       : fight.day,
                durationMs: fight.duration_ms,
                enemyDots : dots?.enemy,
                enemyHpEnd: fight.enemy_hp_end,
                enemyMaxHp: fight.enemy_max_hp,
                enemyName : fight.enemy_name,
                fatigue   : fight.fatigue ?? 0,
                ...fight.fight_ms === null ? {} : {fightMs: fight.fight_ms},
                items     : (itemsByFight.get(fight.id) ?? []).map((row, index): FightItem => ({
                    ...(row.stats === null ? {before: {}, stats: {}} : JSON.parse(row.stats) as Pick<FightItem, 'addedTypes' | 'before' | 'beforeLasting' | 'lasting' | 'stats'>),
                    counters: JSON.parse(row.counters) as Record<string, number>,
                    id      : index,
                    item    : row.item,
                    name    : row.item,
                    slot    : row.slot,
                    stars   : row.stars,
                    team    : row.team,
                })),
                ...opponent ? {opponent} : {},
                ...pace && pace.length > 0 ? {pace} : {},
                playerDots      : dots?.player,
                playerHpEnd     : fight.player_hp_end,
                playerMaxHp     : fight.player_max_hp,
                result          : fight.result,
                startedAt       : fight.started_at,
                totalDamage     : fight.total_damage,
                totalDamageEnemy: fight.total_damage_enemy,
            };
        });
    };

    const runGold = (runId: number): GoldPoint[] => db
        .prepare('SELECT t, day, gold, json_extract(data, \'$.lives\') AS lives FROM snapshots WHERE run_id = ? ORDER BY id')
        .all(runId) as unknown as GoldPoint[];

    // An item counts once per run, as equipped if any copy sat in a tower slot at the end.
    const buildStats = (filter: RunFilter): BuildStatRow[] => db.prepare(`
        WITH per_run AS (
            SELECT run_id, item, MAX(slot > 0) AS equipped, MAX(stars) AS stars
            FROM final_build_items
            GROUP BY run_id, item
        )
        SELECT p.item AS item,
               SUM(p.equipped) AS runs,
               SUM(CASE WHEN p.equipped AND r.trophies >= :win THEN 1 ELSE 0 END) AS wins,
               COALESCE(AVG(CASE WHEN p.equipped THEN r.trophies END), 0) AS avgTrophies,
               COALESCE(AVG(CASE WHEN p.equipped THEN p.stars END), 0) AS avgStars,
               SUM(1 - p.equipped) AS pouchRuns
        FROM per_run p
        JOIN runs r ON r.id = p.run_id
        WHERE r.complete = 1 AND ${MATCHES_FILTER}
        GROUP BY p.item
    `).all({...filterValues(filter), win: WIN_TROPHIES}) as unknown as BuildStatRow[];

    // What each of the player's tower items did per fight, from the game's own combat log.
    const fightStats = (filter: RunFilter): FightStatRow[] => db.prepare(`
        SELECT fi.item AS item,
               COUNT(*) AS fights,
               AVG(COALESCE(json_extract(fi.counters, '$.damageLog'), 0)) AS avgDamage,
               AVG(COALESCE(json_extract(fi.counters, '$.triggersLog'), 0)) AS avgTriggers
        FROM fight_items fi
        JOIN fights f ON f.id = fi.fight_id
        JOIN runs r ON r.id = f.run_id
        WHERE fi.team = :player AND fi.slot > 0 AND ${BEFORE_ENDLESS('f')} AND ${MATCHES_FILTER}
        GROUP BY fi.item
    `).all({...filterValues(filter), player: PLAYER}) as unknown as FightStatRow[];

    const shopStats = (filter: RunFilter): ShopStatRow[] => db.prepare(`
        WITH filtered AS (
            SELECT e.run_id, e.item, e.type, e.day
            FROM events e
            JOIN runs r ON r.id = e.run_id
            WHERE e.type IN ('offer', 'buy') AND e.item IS NOT NULL AND ${BEFORE_ENDLESS('e')} AND ${MATCHES_FILTER}
        ),
        first_buys AS (
            SELECT item, AVG(first_day) AS avgBuyDay
            FROM (
                SELECT run_id, item, MIN(day) AS first_day
                FROM filtered
                WHERE type = 'buy'
                GROUP BY run_id, item
            )
            GROUP BY item
        )
        SELECT f.item AS item,
               SUM(f.type = 'offer') AS offered,
               SUM(f.type = 'buy') AS bought,
               fb.avgBuyDay AS avgBuyDay
        FROM filtered f
        LEFT JOIN first_buys fb ON fb.item = f.item
        GROUP BY f.item
    `).all(filterValues(filter)) as unknown as ShopStatRow[];

    // Perk is a single value per run; packs and encounters are JSON lists on the run.
    const groupStats = (group: StatGroup, filter: RunFilter): GroupStatRow[] => {
        const source = group === 'perk'
            ? 'FROM runs r WHERE r.perk IS NOT NULL AND'
            : `FROM runs r, json_each(r.${group}) entry WHERE`;
        const key = group === 'perk' ? 'r.perk' : 'entry.value';
        return db.prepare(`
            SELECT ${key} AS key,
                   COUNT(*) AS runs,
                   SUM(r.trophies >= :win) AS wins,
                   AVG(r.trophies) AS avgTrophies
            ${source} r.complete = 1 AND ${MATCHES_FILTER}
            GROUP BY ${key}
            ORDER BY runs DESC, wins DESC
        `).all({...filterValues(filter), win: WIN_TROPHIES}) as unknown as GroupStatRow[];
    };

    const countRuns = (): number => {
        const row = db.prepare('SELECT COUNT(*) AS total FROM runs').get() as undefined | {total: number};
        return row?.total ?? 0;
    };

    const itemNames = (): Map<string, string> => {
        const rows = db.prepare('SELECT item, name FROM item_names').all() as unknown as {item: string; name: string}[];
        return new Map(rows.map((row) => [row.item, row.name]));
    };

    // Rarities are only written down as part of what a recorded shop had on offer.
    const itemRarities = (): Map<string, string> => {
        const rows = db.prepare(`
            SELECT DISTINCT json_extract(offer.value, '$.item') AS item, json_extract(offer.value, '$.rarity') AS rarity
            FROM snapshots s, json_each(s.data, '$.offers') offer
            WHERE json_extract(offer.value, '$.rarity') IS NOT NULL
        `).all() as unknown as {item: string; rarity: string}[];
        return new Map(rows.map((row) => [row.item, row.rarity]));
    };

    const rememberItemName = (item: string, name: string): void => {
        db.prepare('INSERT INTO item_names (item, name) VALUES (?, ?) ON CONFLICT(item) DO UPDATE SET name = excluded.name')
            .run(item, name);
    };

    // A window over the game can hide the items for a moment, so a day's last snapshot with
    // items in it speaks for the day, and one without any only when the day has no other.
    const runBuilds = (runId: number): {day: number; items: SnapshotItem[]}[] => {
        const rows = db.prepare(`
            SELECT day, json_extract(data, '$.items') AS items
            FROM snapshots
            WHERE id IN (
                SELECT COALESCE(MAX(CASE WHEN json_array_length(data, '$.items') > 0 THEN id END), MAX(id))
                FROM snapshots
                WHERE run_id = ?
                GROUP BY day
            )
            ORDER BY day
        `).all(runId) as unknown as {day: number; items: string}[];
        return rows.map(({day, items}) => ({day, items: JSON.parse(items) as SnapshotItem[]}));
    };

    const runSnapshots = (runId: number): RunSnapshot[] => {
        const rows = db.prepare('SELECT t, day, phase, gold, data FROM snapshots WHERE run_id = ? ORDER BY id').all(runId) as unknown as SnapshotRow[];
        return rows.map(({data, ...row}) => ({...row, data: JSON.parse(data) as RunSnapshot['data']}));
    };

    // A chunk takes the next place in its run. One for a run that has since been deleted
    // is dropped: its readings went with it.
    const addReadings = (runId: number, chunk: ReadingChunk): void => {
        db.prepare(`
            INSERT INTO run_readings (run_id, seq, first_t, last_t, count, begins, data)
            SELECT id, (SELECT COALESCE(MAX(seq), -1) + 1 FROM run_readings WHERE run_id = runs.id), ?, ?, ?, ?, ?
            FROM runs WHERE id = ?
        `).run(chunk.firstT, chunk.lastT, chunk.count, Number(chunk.begins), chunk.data, runId);
    };

    const runReadings = (runId: number): Sample[][] => {
        const rows = db.prepare('SELECT begins, data FROM run_readings WHERE run_id = ? ORDER BY seq').all(runId) as unknown as ReadingRow[];
        return readStretches(rows.map((row) => ({begins: row.begins === 1, data: row.data})));
    };

    const readingBytes = (): number => {
        const row = db.prepare('SELECT COALESCE(SUM(LENGTH(data)), 0) AS bytes FROM run_readings').get() as undefined | {bytes: number};
        return row?.bytes ?? 0;
    };

    return {
        addEvent,
        addFight,
        addMark,
        addReadings,
        addSnapshot,
        buildStats,
        close: (): void => {
            db.close();
        },
        countRuns,
        decidedRun,
        deleteRun,
        endRun,
        fightStats,
        getRun,
        groupStats,
        importMatch,
        itemNames,
        itemRarities,
        listRuns,
        markEndless,
        readingBytes,
        rememberItemName,
        runBuilds,
        runEvents,
        runFights,
        runGold,
        runMarks,
        runReadings,
        runSnapshots,
        saveProgress,
        setFightResult,
        setStartRating,
        shopStats,
        startRun,
        transaction,
        updateRating,
    };
};

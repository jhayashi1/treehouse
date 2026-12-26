import type {Opponent, RunEvent, Sample} from '../shared/live';
import type {EncounterInfo, GroupStat, Insights, ItemStat, Named, OpponentText, RunDetail, RunFilter, RunSummary} from '../shared/types';
import type {Catalog} from './game/catalog';
import type {Database, GroupStatRow, StoredRun} from './storage/db';

import {characterSkills} from '../shared/encounters';
import {prettify} from './game/catalog';

// Shapes what the database holds into what the screens show, adding display names.

const parseList = (json: null | string): string[] => (json ? JSON.parse(json) as string[] : []);

export const namedPacks = (keys: string[]): Named[] => keys.map((key) => ({key, name: prettify(key)}));

// The live reader has only the names of the skills a character offers, before one is chosen.
export const offeredSkills = (catalog: Catalog, sample: null | Sample): EncounterInfo[] => (sample?.encounter.characters ?? [])
    .flatMap((character) => characterSkills(character.key))
    .map(catalog.encounter);

// The game's words for the perks and skills these opponents had, each once.
export const opponentText = (catalog: Catalog, opponents: (null | Opponent | undefined)[]): OpponentText => {
    const known = opponents.filter((opponent) => opponent !== null && opponent !== undefined);
    return {
        perks : [...new Set(known.flatMap((opponent) => opponent.perk ?? []))].map(catalog.perk),
        skills: [...new Set(known.flatMap((opponent) => opponent.encounters.map((encounter) => encounter.key)))].map(catalog.encounter),
    };
};

export const toSummary = (catalog: Catalog, {items, run}: StoredRun): RunSummary => ({
    avgEnemyRating: run.avg_enemy_rating,
    complete      : run.complete === 1,
    conceded      : run.conceded === 1,
    encounters    : parseList(run.encounters).map(catalog.encounter),
    endlessFrom   : run.endless_from,
    favourite     : run.favourite === 1,
    finalDay      : run.final_day,
    firstDay      : run.first_day,
    goldGained    : run.gold_gained,
    goldSpent     : run.gold_spent,
    id            : run.id,
    income        : run.income,
    items         : items.map((item) => ({...item, name: catalog.item(item.item), rarity: catalog.rarity(item.item)})),
    level         : run.level,
    lives         : run.lives,
    maxHp         : run.max_hp,
    mode          : run.mode,
    packs         : namedPacks(parseList(run.packs)),
    perk          : run.perk ? catalog.perk(run.perk) : null,
    playedOn      : run.played_on,
    ratingAfter   : run.rating_after,
    ratingBefore  : run.rating_before,
    source        : run.source,
    startedAt     : run.started_at,
    trophies      : run.trophies,
});

// The live reader names a skill by its object and the game's own record by its picture, so
// the skills an encounter offered are renamed the record's way before the two are compared.
// A skill recorded without its description takes the one in the game's text file, and so
// does one recorded without its name, which then has its key for a name.
export const describeOptions = (catalog: Catalog, event: RunEvent): RunEvent => ({
    ...event,
    options: event.options.map((option) => {
        const known = catalog.encounter(option.key);
        return {...option, key: known.key, name: option.name === option.key ? known.name : option.name, text: option.text ?? known.text};
    }),
});

// Marks the skill taken in each encounter. The game's own record lists the skills taken in
// the order they were taken and says nothing else about them, so each one goes to the
// earliest encounter that offered it and has no pick yet.
const markPicked = (events: RunEvent[], taken: string[]): RunEvent[] => {
    const left = [...taken];
    return events.map((event) => {
        const index = left.findIndex((key) => event.options.some((option) => option.key === key));
        if (index === -1) {
            return event;
        }
        const [key] = left.splice(index, 1);
        return {...event, options: event.options.map((option) => ({...option, picked: option.key === key}))};
    });
};

export const runDetail = (db: Database, catalog: Catalog, runId: number): null | RunDetail => {
    const stored = db.getRun(runId);
    if (!stored) {
        return null;
    }
    const fights = db.runFights(runId);
    return {
        builds: db.runBuilds(runId).map(({day, items}) => ({
            day,
            items: items.map((item) => ({...item, name: catalog.item(item.item), rarity: catalog.rarity(item.item)})),
        })),
        // Items take their current name from the game's files; anything else keeps the name
        // it was recorded with, such as the level reached.
        events: markPicked(db.runEvents(runId).map((event) => describeOptions(catalog, event)), parseList(stored.run.encounters))
            .map((event) => ({...event, name: event.item ? catalog.item(event.item) : event.name})),
        fights: fights.map((fight) => ({
            ...fight,
            items: fight.items.map((item) => ({...item, name: catalog.item(item.item)})),
        })),
        gold     : db.runGold(runId),
        opponents: opponentText(catalog, fights.map((fight) => fight.opponent)),
        run      : toSummary(catalog, stored),
    };
};

// One row per item seen anywhere: in a final build, in a recorded fight or in the shop.
export const itemStats = (db: Database, catalog: Catalog, filter: RunFilter): ItemStat[] => {
    const builds = new Map(db.buildStats(filter).map((row) => [row.item, row]));
    const fights = new Map(db.fightStats(filter).map((row) => [row.item, row]));
    const shop = new Map(db.shopStats(filter).map((row) => [row.item, row]));
    const items = new Set([...builds.keys(), ...fights.keys(), ...shop.keys()]);
    return [...items].map((item) => {
        const build = builds.get(item);
        const fight = fights.get(item);
        const offers = shop.get(item);
        return {
            avgBuyDay  : offers?.avgBuyDay ?? null,
            avgDamage  : fight?.avgDamage ?? null,
            avgStars   : build?.avgStars ?? 0,
            avgTriggers: fight?.avgTriggers ?? null,
            avgTrophies: build?.avgTrophies ?? 0,
            bought     : offers?.bought ?? 0,
            fights     : fight?.fights ?? 0,
            item,
            name       : catalog.item(item),
            offered    : offers?.offered ?? 0,
            pouchRuns  : build?.pouchRuns ?? 0,
            rarity     : catalog.rarity(item),
            runs       : build?.runs ?? 0,
            wins       : build?.wins ?? 0,
        };
    });
};

export const insights = (db: Database, catalog: Catalog, filter: RunFilter): Insights => {
    const named = (rows: GroupStatRow[], name: (key: string) => string): GroupStat[] => rows
        .map((row) => ({...row, name: name(row.key)}));
    return {
        encounters: db.groupStats('encounters', filter).map((row) => ({...row, ...catalog.encounter(row.key)})),
        packs     : named(db.groupStats('packs', filter), prettify),
        perks     : named(db.groupStats('perk', filter), (key) => catalog.perk(key).name),
    };
};

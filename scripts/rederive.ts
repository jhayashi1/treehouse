// Runs today's recorder rules over the readings kept for a run and prints the events and
// combats they give beside the ones on record. A dry run: the database is opened to be read
// and nothing is written.
//   bun run rederive <database file> <run id>             every row
//   bun run rederive <database file> <run id> --changes   only the rows that differ
import type {FightItem, FightRecord, RunEvent} from '../src/shared/live';

import {rederive} from '../src/main/recorder/rederive';
import {openDatabase} from '../src/main/storage/db';
import {ITEM_STATS} from '../src/shared/live';

// One printed line. Two lines are the same thing when their keys match; the text also
// carries the time, which a change of rule can move without changing what was recorded.
interface Line {
    key : string;
    text: string;
}

const PLAYER = 1;

const [file, id, flag] = process.argv.slice(2);
const runId = Number(id);
const db = openDatabase(file, true);
const stretches = db.runReadings(runId);
const stored = {events: db.runEvents(runId), fights: db.runFights(runId)};
db.close();

if (stretches.length === 0) {
    console.log(`Run ${id} has no readings on record. Readings are kept from the build that added them; earlier runs cannot be replayed.`);
    process.exit(1);
}

const readings = stretches.flat();
const [{t: began}] = readings;

const clock = (t: number): string => {
    const seconds = Math.round((t - began) / 1000);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

const figure = (value: number): string => String(Number(value.toFixed(2)));

const describeEvent = (event: RunEvent): Line => {
    const key = [
        `day ${String(event.day)}`,
        event.type,
        event.name ?? event.item ?? '',
        '*'.repeat(event.stars),
        event.gold === 0 ? '' : `${event.gold > 0 ? '+' : ''}${String(event.gold)} gold`,
        event.health === undefined ? '' : `+${String(event.health)} max health`,
        event.on ? `on ${event.on.name}` : '',
        event.options.map((option) => `${option.name}${option.picked ? ' (taken)' : ''}`).join(' / '),
    ].filter(Boolean).join(' ');
    return {key, text: `${clock(event.t)} ${key}`};
};

const describeStats = (item: FightItem): string => ITEM_STATS
    .filter((stat) => (item.before[stat] ?? 0) !== 0 || (item.stats[stat] ?? 0) !== 0)
    .map((stat) => {
        const before = item.before[stat] ?? 0;
        const after = item.stats[stat] ?? 0;
        const kept = item.lasting?.[stat];
        return `${stat} ${before === after ? '' : `${figure(before)}>`}${figure(after)}${kept === undefined || kept === after ? '' : ` (${figure(kept)} kept)`}`;
    })
    .join(', ');

// An item's name and what it did, then its stats where it has any: before the combat, at
// its end, and what of that it keeps.
const describeItem = (item: FightItem): string[] => {
    const name = `${item.team === PLAYER ? 'mine' : 'theirs'} ${String(item.slot)} ${item.item}${'*'.repeat(item.stars)}`;
    const counters = Object.entries(item.counters).filter(([, value]) => value !== 0).map(([counter, value]) => `${counter} ${figure(value)}`).join(', ');
    const stats = describeStats(item);
    return [`${name}${counters ? `: ${counters}` : ''}`, ...stats ? [`${name} stats: ${stats}`] : []];
};

const describeFight = (fight: FightRecord, index: number): Line[] => {
    const dots = [['dealt', fight.enemyDots], ['taken', fight.playerDots]] as const;
    const summary = [
        `day ${String(fight.day)} ${fight.result} against ${fight.enemyName ?? 'no name'}: dealt ${figure(fight.totalDamage)}, taken ${figure(fight.totalDamageEnemy)}, fatigue ${figure(fight.fatigue)}`,
        `health ${String(fight.playerHpEnd)}/${String(fight.playerMaxHp)}, theirs ${String(fight.enemyHpEnd)}/${String(fight.enemyMaxHp)}, ${String(fight.durationMs)} ms, ${String(fight.fightMs ?? 'no')} ms on its own clock`,
        ...dots.flatMap(([way, damage]) => (damage ? [`status ${way}: ${Object.entries(damage).map(([name, value]) => `${name} ${figure(value)}`).join(', ')}`] : [])),
    ];
    return [...summary, ...fight.items.flatMap(describeItem)].map((text, line) => ({
        key : `${String(index)} ${text}`,
        text: line === 0 ? `${clock(fight.startedAt)} ${text}` : `        ${text}`,
    }));
};

// Pairs up the lines both sides share, in order, by their longest common run of keys.
const align = (left: Line[], right: Line[]): [Line | null, Line | null][] => {
    const shared = Array.from({length: left.length + 1}, () => new Array<number>(right.length + 1).fill(0));
    for (let row = left.length - 1; row >= 0; row -= 1) {
        for (let column = right.length - 1; column >= 0; column -= 1) {
            shared[row][column] = left[row].key === right[column].key
                ? shared[row + 1][column + 1] + 1
                : Math.max(shared[row + 1][column], shared[row][column + 1]);
        }
    }
    const pairs: [Line | null, Line | null][] = [];
    let row = 0;
    let column = 0;
    while (row < left.length || column < right.length) {
        if (row < left.length && column < right.length && left[row].key === right[column].key) {
            pairs.push([left[row], right[column]]);
            row += 1;
            column += 1;
        } else if (column >= right.length || (row < left.length && shared[row + 1][column] >= shared[row][column + 1])) {
            pairs.push([left[row], null]);
            row += 1;
        } else {
            pairs.push([null, right[column]]);
            column += 1;
        }
    }
    return pairs;
};

// The middle column says how a row compares: blank for the same, ~ for the same at another
// time, < for on record only, > for rederived only.
const print = (title: string, onRecord: Line[], again: Line[]): void => {
    const pairs = align(onRecord, again);
    const width = Math.max('on record'.length, ...onRecord.map((line) => line.text.length));
    const marked = pairs.map(([left, right]): [string, string, string] => {
        const mark = left && right ? (left.text === right.text ? ' ' : '~') : (left ? '<' : '>');
        return [left?.text ?? '', mark, right?.text ?? ''];
    });
    const same = marked.filter(([, mark]) => mark === ' ').length;
    console.log(`\n${title}: ${String(onRecord.length)} lines on record, ${String(again.length)} rederived, ${String(same)} the same`);
    console.log(`${'on record'.padEnd(width)} | | rederived`);
    for (const [left, mark, right] of marked) {
        if (flag !== '--changes' || mark !== ' ') {
            console.log(`${left.padEnd(width)} |${mark}| ${right}`.trimEnd());
        }
    }
};

const derived = rederive(stretches);
console.log(`Run ${id}: ${String(readings.length)} readings in ${String(stretches.length)} ${stretches.length === 1 ? 'stretch' : 'stretches'} over ${clock(readings[readings.length - 1].t)}`);
print('Events', stored.events.map(describeEvent), derived.events.map(describeEvent));
print('Combats', stored.fights.flatMap(describeFight), derived.fights.flatMap(describeFight));

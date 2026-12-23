// Replays a capture through the recorder's rules and prints what it would have recorded,
// next to the raw changes it was working from. Works on a capture that is still running.
//   bun run replay out/captures/run-....jsonl
import {readFileSync} from 'node:fs';

import type {Action} from '../src/main/recorder/reduce';
import type {Sample} from '../src/shared/live';

import {initialState, reduce} from '../src/main/recorder/reduce';

const PLAYER = 1;

const text = readFileSync(process.argv[2], 'utf8');
// The last line can be half-written while the capture is still going, so it is left out.
const samples = text.slice(0, text.lastIndexOf('\n')).split('\n').filter(Boolean)
    // Older captures lack what the reader has learned to read since; newer ones replace these.
    .map((line): Sample => ({encounter: {characters: [], skills: []}, fatigue: 0, rewards: [], slots: [], speed: 1, ...JSON.parse(line) as Omit<Sample, 'encounter' | 'fatigue' | 'rewards' | 'slots' | 'speed'>}));
const [first] = samples;

const clock = (sample: Sample): string => {
    const seconds = Math.round((sample.t - first.t) / 1000);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

const owned = (sample: Sample): string => sample.items
    .filter((item) => item.team === PLAYER)
    .map((item) => `${item.name}${'*'.repeat(item.stars)}@${String(item.slot)}`)
    .sort()
    .join(', ');

const describeAction = (action: Action): null | string => {
    switch (action.kind) {
        case 'end':
            return `END complete=${String(action.end.complete)} day=${String(action.end.day)} trophies=${String(action.end.trophies)} lives=${String(action.end.lives)}`
                + ` gained=${String(action.end.goldGained)} spent=${String(action.end.goldSpent)}`;
        case 'event':
            return action.event.type === 'offer'
                ? null
                : `${action.event.type.toUpperCase()} ${action.event.name ?? ''} ${action.event.gold === 0 ? '' : `(${String(action.event.gold)} gold)`}${
                    action.event.options.map((option) => option.name).join(' / ')}`;
        case 'fight': {
            const {fight} = action;
            const mine = fight.items
                .filter((item) => item.team === PLAYER && item.slot > 0)
                .map((item) => `${item.name} ${String(Math.round(item.counters.damageLog ?? 0))}`)
                .join(', ');
            return `FIGHT day ${String(fight.day)} vs ${String(fight.enemyName)}: ${fight.result}, ${String(Math.round(fight.durationMs / 1000))}s,`
                + ` dealt ${String(Math.round(fight.totalDamage))}, taken ${String(Math.round(fight.totalDamageEnemy))} | ${mine}`;
        }
        case 'match':
            return `MATCH RECORD (${String(action.blob.length)} chars)`;
        case 'start':
            return `START day=${String(action.start.day)} mode=${action.start.mode} perk=${String(action.start.perk)}`;
        default:
            return null;
    }
};

let state = initialState;
let previous: Sample | undefined;
const counts = new Map<string, number>();

for (const sample of samples) {
    // The raw changes: what the game itself showed moving.
    if (previous) {
        const raw = [
            sample.phase === previous.phase ? '' : `phase ${previous.phase} -> ${sample.phase}`,
            sample.day === previous.day ? '' : `day ${String(previous.day)} -> ${String(sample.day)}`,
            sample.gold === previous.gold || sample.phase === 'combat' ? '' : `gold ${String(previous.gold)} -> ${String(sample.gold)}`,
            sample.lives === previous.lives ? '' : `lives ${String(previous.lives)} -> ${String(sample.lives)}`,
            sample.trophies === previous.trophies ? '' : `trophies ${String(previous.trophies)} -> ${String(sample.trophies)}`,
            sample.endScreen === previous.endScreen ? '' : `endScreen ${String(sample.endScreen)}`,
            sample.inRun === previous.inRun ? '' : `inRun ${String(sample.inRun)}`,
            sample.reroll?.rolls === previous.reroll?.rolls ? '' : `rolls ${String(previous.reroll?.rolls)} -> ${String(sample.reroll?.rolls)}`,
            sample.phase === 'combat' || owned(sample) === owned(previous) ? '' : `items: ${owned(sample)}`,
        ].filter(Boolean);
        if (raw.length > 0) {
            console.log(`${clock(sample)}      ${raw.join(' | ')}`);
        }
    }
    previous = sample;

    const reduced = reduce(state, sample);
    ({state} = reduced);
    for (const action of reduced.actions) {
        counts.set(action.kind === 'event' ? action.event.type : action.kind, (counts.get(action.kind === 'event' ? action.event.type : action.kind) ?? 0) + 1);
        const line = describeAction(action);
        if (line) {
            console.log(`${clock(sample)}  >>  ${line}`);
        }
    }
}

console.log(`\n${String(samples.length)} readings over ${clock(samples[samples.length - 1])}`);
console.log([...counts].map(([kind, count]) => `${kind}: ${String(count)}`).join(', '));

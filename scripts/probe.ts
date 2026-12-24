// Prints what the live reader sees in the running game. Read-only; opens no window.
//   bun run probe          one reading
//   bun run probe 60       keep reading for 60 seconds and print what changes
import type {Encounter, LiveItem, Sample} from '../src/shared/live';

import {attach} from '../src/reader/session';

const POLL_MS = 300;

const describeItem = (item: LiveItem): string => {
    const counters = Object.entries(item.counters)
        .filter(([, value]) => value !== 0)
        .map(([name, value]) => `${name}=${String(Math.round(value))}`)
        .join(' ');
    return `${item.name}${(item.addedTypes ?? []).map((type) => ` +${type}`).join('')} [team ${String(item.team)} slot ${String(item.slot)} ${'*'.repeat(item.stars)} ${String(item.price)}g] ${counters}`;
};

const describeEncounter = ({characters, skills}: Encounter): string => [
    ...characters.map((character) => `${character.name} (${character.key}) offers ${character.skills.join(' / ')}`),
    ...skills.map((skill) => `skill ${skill.name} (${skill.key}): ${String(skill.text)}`),
].join(' | ');

const describe = (sample: Sample): string[] => [
    `phase=${sample.phase} mode=${sample.mode} day=${String(sample.day)} gold=${String(sample.gold)} lives=${String(sample.lives)} trophies=${String(sample.trophies)}`
        + ` income=${String(sample.income)} level=${String(sample.level)} xp=${String(sample.xp)}/${String(sample.xpMax)} luck=${String(sample.luck)}`
        + ` maxHp=${String(sample.maxHp)} rating=${String(sample.rating)}`,
    `perk=${String(sample.perk)} packs=${sample.packs.join(',')}`,
    `player=${JSON.stringify(sample.player)} enemy=${JSON.stringify(sample.enemy)} enemyName=${String(sample.enemyName)}`
        + ` damage=${String(sample.totalDamage)}/${String(sample.totalDamageEnemy)} reroll=${JSON.stringify(sample.reroll)}`,
    `items: ${sample.items.map(describeItem).join(' | ')}`,
    `offers: ${sample.offers.map((offer) => `${offer.name} ${String(offer.price)}g`).join(', ')}`,
    `rewards: ${sample.rewards.map((offer) => offer.name).join(', ')}`,
    `speed: ${String(sample.speed)}x`,
    `encounter: ${describeEncounter(sample.encounter)}`,
    `slots: ${sample.slots.map((slot) => `${slot.name} (${slot.key}) [team ${String(slot.team)} slot ${String(slot.slot)}] ${String(slot.text)}`).join(' | ')}`,
    `lastMatch: ${sample.lastMatch ? `${String(sample.lastMatch.length)} chars` : 'none'}`,
];

const seconds = Number(process.argv[2] ?? 0);
const attachStarted = performance.now();
const session = attach();
if (!session) {
    console.log('Oaken Tower is not running.');
    process.exit(1);
}
console.log(`attached in ${String(Math.round(performance.now() - attachStarted))} ms`
    + `, game ${String(session.version)}, ${session.gameDir}`);

let previous: string[] = [];
let samples = 0;
let totalMs = 0;
const deadline = Date.now() + seconds * 1000;

const tick = (): void => {
    const started = performance.now();
    const lines = describe(session.sample());
    totalMs += performance.now() - started;
    samples += 1;
    const changed = lines.filter((line, index) => line !== previous[index]);
    if (changed.length > 0) {
        console.log(`--- ${new Date().toLocaleTimeString()} (${String(session.instanceCount())} instances)`);
        console.log(changed.join('\n'));
    }
    previous = lines;
    if (Date.now() < deadline && session.isAlive()) {
        setTimeout(tick, POLL_MS);
        return;
    }
    console.log(`${String(samples)} samples, ${String(Math.round(totalMs / samples))} ms each on average`);
    session.close();
};

tick();

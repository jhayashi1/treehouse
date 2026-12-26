import type {RunEvent} from '../../shared/live';
import type {RunMode, RunSummary} from '../../shared/types';
import type {Stat} from './symbols';

import {WIN_TROPHIES} from '../../shared/types';
import {isStat, STAT_LABELS} from './symbols';

export interface Counter {
    label: string;
    // The counter's name in the game, e.g. poisonLog.
    name : string;
    // Null when the game has no symbol for this counter.
    stat : null | Stat;
}

export interface CounterValue extends Counter {
    value: number;
}

export interface EventText {
    amount: null | string;
    // The whole line in words.
    label : string;
    // The words after an item's name, as in "to" and the stars of an upgrade.
    suffix: string;
    // For an event about an item, the word before its name. The item's picture can stand
    // between this and the suffix. Null for every other event.
    verb  : null | string;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {day: 'numeric', month: 'short', year: 'numeric'});

const timeFormat = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'});

const compactFormat = new Intl.NumberFormat(undefined, {maximumFractionDigits: 1, notation: 'compact'});

const fullFormat = new Intl.NumberFormat();

export const MODE_LABELS: Record<RunMode, string> = {
    casual : 'Casual',
    duos   : 'Duos',
    endless: 'Endless',
    ranked : 'Ranked',
    unknown: 'From save file',
};

// The game's combat-log counters, in the words its own log uses.
const COUNTER_LABELS: Record<string, string> = {
    artilleryLog  : 'Artillery',
    bleedDamageLog: 'Bleed damage',
    bleedLog      : 'Bleed',
    burnLog       : 'Burn',
    cleansedLog   : 'Cleansed',
    critsLog      : 'Crits',
    damageLog     : 'Damage',
    generatedLog  : 'Items generated',
    goldLog       : 'Gold',
    healLog       : 'Healing',
    incomeLog     : 'Income',
    maxhpLog      : 'Max HP',
    poisonLog     : 'Poison',
    shieldLog     : 'Shield',
    shockDmgLog   : 'Shock damage',
    shockLog      : 'Shock',
    triggersLog   : 'Triggers',
};

const COUNTER_STATS: Record<string, Stat | undefined> = {
    artilleryLog  : 'artillery',
    bleedDamageLog: 'bleedDamage',
    bleedLog      : 'bleed',
    burnLog       : 'burn',
    cleansedLog   : 'cleansed',
    critsLog      : 'crit',
    damageLog     : 'damage',
    generatedLog  : 'generated',
    goldLog       : 'gold',
    healLog       : 'heal',
    incomeLog     : 'income',
    maxhpLog      : 'maxhp',
    poisonLog     : 'poison',
    shieldLog     : 'shield',
    shockDmgLog   : 'shockDamage',
    shockLog      : 'shock',
};

// playedOn is a calendar date (YYYY-MM-DD), so it is read as local midnight.
export const formatDate = (playedOn: string): string => dateFormat.format(new Date(`${playedOn}T00:00:00`));

export const formatTime = (timestamp: number): string => timeFormat.format(new Date(timestamp));

// Always in full, for the figures the game itself writes out.
export const formatFull = (value: number): string => fullFormat.format(Math.round(value));

// In full below ten thousand, compact above it.
export const formatNumber = (value: number): string => (Math.abs(value) < 10_000
    ? fullFormat.format(Math.round(value))
    : compactFormat.format(value));

const formatSigned = (value: number): string => `${value > 0 ? '+' : ''}${fullFormat.format(value)}`;

export const formatOptional = (value: null | number): string => (value === null ? '-' : formatNumber(value));

// A counter's word and, where the game has one, its symbol.
export const describeCounter = (name: string): Counter => ({
    label: COUNTER_LABELS[name] ?? name,
    name,
    stat : COUNTER_STATS[name] ?? null,
});

// Damage and triggers have columns of their own; every other counter is one of these.
export const isOtherCounter = (name: string): boolean => name !== 'damageLog' && name !== 'triggersLog';

// Every counter above zero other than damage and triggers.
export const otherCounters = (counters: Record<string, number>): CounterValue[] => Object.entries(counters)
    .filter(([name, value]) => value > 0 && isOtherCounter(name))
    .map(([name, value]) => ({...describeCounter(name), value}));

export const formatDuration = (ms: number): string => {
    const seconds = Math.round(ms / 1000);
    return seconds < 60 ? `${String(seconds)}s` : `${String(Math.floor(seconds / 60))}m ${String(seconds % 60)}s`;
};

export const percent = (part: number, whole: number): number => (whole === 0 ? 0 : (part / whole) * 100);

// The game's figures for an item, in their units. Cooldowns are in seconds.
export const formatStat = (stat: string, value: number): string => {
    if (stat === 'cooldown') {
        return `${fullFormat.format(value)} s`;
    }
    return stat === 'crit' ? `${fullFormat.format(value)}%` : fullFormat.format(value);
};

// A change in one of an item's stats, signed, e.g. -0.4 s or +3.
export const formatChange = ({from, stat, to}: {from: number; stat: string; to: number}): string => `${to < from ? '-' : '+'}${formatStat(stat, Math.abs(to - from))}`;

// Whether a change is one the item keeps or one for this combat only, as written after it.
// Nothing for a record that cannot say.
export const gainMarker = (kept?: boolean): string => {
    if (kept === undefined) {
        return '';
    }
    return kept ? '(permanent)' : '(temporary)';
};

// What one stat changed by in a combat, in a sentence: where it started and ended and, when
// it changed both ways, how much of that the item keeps.
export const describeGain = ({from, parts, stat, to}: {from: number; parts: {from: number; kept?: boolean; to: number}[]; stat: string; to: number}): string => {
    const range = `${isStat(stat) ? STAT_LABELS[stat] : stat} ${formatStat(stat, from)} to ${formatStat(stat, to)}`;
    return parts.length === 1
        ? `${range} ${gainMarker(parts[0].kept)}`.trimEnd()
        : `${range}: ${parts.map((part) => `${formatChange({...part, stat})} ${gainMarker(part.kept)}`).join(', ')}`;
};

// A day's max health gains in words, e.g. "+1,037 max health: level 4 +879, in the fight +158".
export const describeHealth = (gains: {amount: number; from: null | string; inFight: boolean}[]): string => {
    const total = gains.reduce((sum, gain) => sum + gain.amount, 0);
    const parts = gains.map((gain) => `${gain.inFight ? 'in the combat' : gain.from ?? 'other'} +${formatFull(gain.amount)}`);
    return `+${formatFull(total)} max health${gains.length > 1 || gains[0]?.from || gains[0]?.inFight ? `: ${parts.join(', ')}` : ''}`;
};

// The income a day's combat added, e.g. "+19 income in combat: Midas Diary +17, Brass Knife +2".
export const describeIncome = (gains: {amount: number; name: string}[]): string => {
    const total = gains.reduce((sum, gain) => sum + gain.amount, 0);
    return `+${formatFull(total)} income in combat: ${gains.map((gain) => `${gain.name} +${formatFull(gain.amount)}`).join(', ')}`;
};

// Green from 60%, amber from 40%, red below.
export const winRateColor = (rate: number): string => {
    if (rate >= 60) {
        return 'var(--success)';
    }
    return rate >= 40 ? 'var(--primary)' : 'var(--destructive)';
};

// "1 run", "2 runs".
export const plural = (count: number, one: string, many = `${one}s`): string => `${fullFormat.format(count)} ${count === 1 ? one : many}`;

export const isWin = (run: RunSummary): boolean => (run.trophies ?? 0) >= WIN_TROPHIES;

export type Result = 'conceded' | 'loss' | 'unfinished' | 'unknown' | 'win';

export const RESULT_LABELS: Record<Result, string> = {
    conceded  : 'Conceded',
    loss      : 'Loss',
    unfinished: 'Unfinished',
    unknown   : 'Unclear',
    win       : 'Win',
};

export const runResult = (run: RunSummary): Result => {
    if (run.conceded) {
        return 'conceded';
    }
    if (!run.complete) {
        return 'unfinished';
    }
    return isWin(run) ? 'win' : 'loss';
};

export const stars = (count: number): string => '\u2605'.repeat(count);

// How an event reads in a feed or a timeline. Shop offers are not shown as events.
export const describeEvent = (event: RunEvent): EventText => {
    const name = event.name ?? event.item ?? 'an item';
    const amount = event.gold === 0 ? null : formatSigned(event.gold);
    const words = (label: string): EventText => ({amount, label, suffix: '', verb: null});
    const about = (verb: string, suffix = ''): EventText => ({amount, label: [verb, name, suffix].filter(Boolean).join(' '), suffix, verb});
    switch (event.type) {
        case 'buy':
            return about('Bought');
        case 'choice': {
            const taken = event.options.find((option) => option.picked);
            const offered = event.options.filter((option) => option !== taken).map((option) => option.name).join(', ');
            const from = event.name === null ? '' : ` from ${event.name}`;
            // A chest has no choice in it: everything inside is taken.
            if (event.options.length > 0 && event.options.every((option) => option.picked) && event.name !== null && event.options.length > 1) {
                return words(`Opened ${event.name}: ${event.options.map((option) => option.name).join(', ')}`);
            }
            return words(taken
                ? `Took ${taken.name}${from}${offered ? `, over ${offered}` : ''}`
                : `Offered ${event.options.map((option) => option.name).join(', ')}${from}`);
        }
        case 'encounter': {
            // The skills of an encounter can go unread, and then only who was met is known.
            if (event.options.length === 0) {
                return words(event.name === null ? 'Encounter' : `Met ${event.name}`);
            }
            const picked = event.options.find((option) => option.picked);
            const outcome = picked ? `took ${picked.name}` : `offered ${event.options.map((option) => option.name).join(' or ')}`;
            return words(event.name === null ? `Encounter: ${outcome}` : `Met ${event.name}${picked ? ' and' : ','} ${outcome}`);
        }
        case 'freeze':
            return about('Froze');
        case 'gain':
            return about('Gained');
        case 'gold':
            return words(event.gold > 0 ? 'Gold gained' : 'Gold spent');
        case 'health':
            return words(`+${formatFull(event.health ?? 0)} max health${event.name === null ? '' : ` from ${event.name}`}`);
        case 'income':
            return words('Income');
        case 'level':
            return words(`Reached ${name}`);
        case 'lose':
            return about('Lost');
        case 'offer':
            return about('Offered');
        case 'reroll':
            return words('Rerolled the shop');
        case 'sell':
            return about('Sold');
        case 'upgrade':
            return about('Upgraded', `to ${stars(event.stars)}`);
        case 'use':
            return about('Used', event.on ? `on ${event.on.name}` : '');
    }
};

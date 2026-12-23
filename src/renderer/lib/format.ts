import type {RunEvent} from '../../shared/live';
import type {RunMode, RunSummary} from '../../shared/types';

import {WIN_TROPHIES} from '../../shared/types';

export interface EventText {
    amount: null | string;
    label : string;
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
    bleedDamageLog: 'Bleed damage',
    bleedLog      : 'Bleed',
    burnLog       : 'Burn',
    cleansedLog   : 'Cleansed',
    critsLog      : 'Crits',
    damageLog     : 'Damage',
    generatedLog  : 'Generated',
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

// playedOn is a calendar date (YYYY-MM-DD), so it is read as local midnight.
export const formatDate = (playedOn: string): string => dateFormat.format(new Date(`${playedOn}T00:00:00`));

export const formatTime = (timestamp: number): string => timeFormat.format(new Date(timestamp));

// In full below ten thousand, compact above it.
export const formatNumber = (value: number): string => (Math.abs(value) < 10_000
    ? fullFormat.format(Math.round(value))
    : compactFormat.format(value));

const formatSigned = (value: number): string => `${value > 0 ? '+' : ''}${fullFormat.format(value)}`;

export const formatOptional = (value: null | number): string => (value === null ? '-' : formatNumber(value));

// Every counter above zero other than damage and triggers, as "Poison 39".
export const otherCounters = (counters: Record<string, number>): string[] => Object.entries(counters)
    .filter(([name, value]) => value > 0 && name !== 'damageLog' && name !== 'triggersLog')
    .map(([name, value]) => `${COUNTER_LABELS[name] ?? name} ${formatNumber(value)}`);

export const formatDuration = (ms: number): string => {
    const seconds = Math.round(ms / 1000);
    return seconds < 60 ? `${String(seconds)}s` : `${String(Math.floor(seconds / 60))}m ${String(seconds % 60)}s`;
};

export const percent = (part: number, whole: number): number => (whole === 0 ? 0 : (part / whole) * 100);

export const isWin = (run: RunSummary): boolean => (run.trophies ?? 0) >= WIN_TROPHIES;

export type Result = 'loss' | 'unfinished' | 'unknown' | 'win';

export const RESULT_LABELS: Record<Result, string> = {
    loss      : 'Loss',
    unfinished: 'Unfinished',
    unknown   : 'Unclear',
    win       : 'Win',
};

export const runResult = (run: RunSummary): Result => {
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
    switch (event.type) {
        case 'buy':
            return {amount, label: `Bought ${name}`};
        case 'encounter': {
            const picked = event.options.find((option) => option.picked);
            const outcome = picked ? `took ${picked.name}` : `offered ${event.options.map((option) => option.name).join(' or ')}`;
            if (event.name === null) {
                return {amount, label: `Encounter: ${outcome}`};
            }
            return {amount, label: `Met ${event.name}${picked ? ' and' : ','} ${outcome}`};
        }
        case 'gain':
            return {amount, label: `Gained ${name}`};
        case 'gold':
            return {amount, label: event.gold > 0 ? 'Gold gained' : 'Gold spent'};
        case 'income':
            return {amount, label: 'Income'};
        case 'level':
            return {amount, label: `Reached ${name}`};
        case 'lose':
            return {amount, label: `Lost ${name}`};
        case 'offer':
            return {amount, label: `Offered ${name}`};
        case 'reroll':
            return {amount, label: 'Rerolled the shop'};
        case 'sell':
            return {amount, label: `Sold ${name}`};
        case 'upgrade':
            return {amount, label: `Upgraded ${name} to ${stars(event.stars)}`};
    }
};

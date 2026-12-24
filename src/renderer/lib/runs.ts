import type {RunSummary} from '../../shared/types';
import type {Filters} from './filters';

import {isWin, runResult} from './format';

export interface RunTotals {
    finished   : number;
    flawless   : number;
    // How the latest runs ended, newest first.
    form       : ('loss' | 'win')[];
    // The average number of trophies.
    trophies   : number;
    wins       : number;
}

const FULL_LIVES = 10;

const FORM_LENGTH = 10;

// Only finished runs count. The runs come newest first.
export const runTotals = (runs: RunSummary[]): RunTotals => {
    const finished = runs.filter((run) => run.complete);
    const wins = finished.filter(isWin);
    return {
        finished: finished.length,
        flawless: wins.filter((run) => run.lives === FULL_LIVES).length,
        form    : finished.slice(0, FORM_LENGTH).map((run) => (isWin(run) ? 'win' : 'loss')),
        trophies: finished.length === 0 ? 0 : finished.reduce((sum, run) => sum + (run.trophies ?? 0), 0) / finished.length,
        wins    : wins.length,
    };
};

// The parts of the filters that narrow the table alone: how a run ended, how it was
// recorded, and words found in its perk or its items.
export const matchRuns = (runs: RunSummary[], {result, search = '', source}: Filters): RunSummary[] => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return runs.filter((run) => {
        const names = [run.perk?.name ?? '', ...run.items.map((item) => item.name)].join('\n').toLowerCase();
        const outcome = runResult(run);
        const matchesResult = result === undefined || outcome === result || (result === 'loss' && outcome === 'conceded');
        return matchesResult
            && (source === undefined || (run.source === 'save') === (source === 'save'))
            && words.every((word) => names.includes(word));
    });
};

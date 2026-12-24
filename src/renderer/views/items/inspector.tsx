import type {JSX, ReactNode} from 'react';

import {Link} from '@tanstack/react-router';
import {useRef} from 'react';

import {ItemIcon} from '@/components/item-icon';
import {ResultBadge} from '@/components/result-badge';
import {StatIcon} from '@/components/stat-icon';
import {StatTile} from '@/components/stat-tile';
import {Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle} from '@/components/ui/sheet';
import {keepFilters, toRunFilter, useFilters} from '@/lib/filters';
import {formatDate, formatNumber, percent, plural, runResult, winRateColor} from '@/lib/format';
import {itemPartners, runsWithItem} from '@/lib/items';
import {useRuns} from '@/lib/queries';

import type {ItemStat, RunSummary} from '../../../shared/types';

import {WIN_TROPHIES} from '../../../shared/types';

interface GroupProps {
    children: ReactNode;
    title   : string;
}

interface InspectorProps {
    // The key of the item that is open, or undefined when none is.
    item    : string | undefined;
    onChange: (item: string | undefined) => void;
    stats   : ItemStat[];
}

interface RunLinkProps {
    run: RunSummary;
}

interface StatProps {
    stat: ItemStat;
}

const RECENT_RUNS = 6;

const Group = ({children, title}: GroupProps): JSX.Element => (
    <section>
        <h3 className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>{title}</h3>
        <div className='mt-2'>{children}</div>
    </section>
);

const Figures = ({stat}: StatProps): JSX.Element => {
    const rate = Math.round(percent(stat.wins, stat.runs));
    return (
        <div className='grid grid-cols-2 gap-2.5'>
            <StatTile
                accent={stat.runs > 0 ? winRateColor(rate) : undefined}
                hint={stat.runs > 0 ? `${String(stat.wins)} won, ${String(stat.runs - stat.wins)} lost` : 'Never in a final tower'}
                label='Win rate'
                value={stat.runs > 0 ? `${String(rate)}%` : '-'}
            />
            <StatTile
                hint={stat.runs > 0 ? `${stat.avgStars.toFixed(1)} stars on average` : undefined}
                icon={<StatIcon stat='trophies' />}
                label='Avg trophies'
                value={stat.runs > 0 ? stat.avgTrophies.toFixed(1) : '-'}
            />
            <StatTile
                hint={stat.fights > 0 ? `${(stat.avgTriggers ?? 0).toFixed(1)} triggers, over ${plural(stat.fights, 'combat')}` : 'No combats recorded'}
                icon={<StatIcon stat='damage' />}
                label='Damage per combat'
                value={stat.avgDamage === null ? '-' : formatNumber(stat.avgDamage)}
            />
            <StatTile
                hint={stat.offered > 0 ? `${String(stat.bought)} of ${plural(stat.offered, 'offer')}` : 'Not seen in a shop'}
                icon={<StatIcon stat='gold' />}
                label='Bought'
                value={stat.offered > 0 ? `${String(Math.round(percent(stat.bought, stat.offered)))}%` : '-'}
            />
        </div>
    );
};

const RunLink = ({run}: RunLinkProps): JSX.Element => (
    <Link
        className='flex items-center justify-between gap-3 rounded-lg px-3 py-2 outline-none well hover:border-[var(--border-strong)] hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring active:bg-secondary'
        params={{runId: String(run.id)}}
        search={keepFilters}
        to='/runs/$runId'
    >
        <span>
            <span className='block font-medium'>{[formatDate(run.playedOn), run.perk?.name].filter(Boolean).join(', ')}</span>
            <span className='block text-xs text-muted-foreground tabular-nums'>
                {`Day ${String(run.finalDay ?? '-')}, ${String(run.trophies ?? 0)} of ${String(WIN_TROPHIES)} trophies`}
            </span>
        </span>
        <ResultBadge result={runResult(run)} />
    </Link>
);

const Details = ({onChange, stat}: Pick<InspectorProps, 'onChange'> & StatProps): JSX.Element => {
    const {filters} = useFilters();
    const {data: all = []} = useRuns(toRunFilter(filters));
    const partners = itemPartners(all, stat.item);
    const runs = runsWithItem(all, stat.item);
    return (
        <>
            <Figures stat={stat} />
            {stat.pouchRuns > 0 && (
                <p className='text-xs text-muted-foreground'>
                    {`In ${plural(stat.pouchRuns, 'more run')} it only sat in the pouch at the end. Those are not counted above.`}
                </p>
            )}
            {partners.length > 0 && (
                <Group title='Often beside it'>
                    <ul className='flex flex-wrap gap-1.5'>
                        {partners.map((partner) => (
                            <li key={partner.item.item}>
                                <button
                                    className='flex h-8 items-center gap-2 rounded-lg px-2.5 text-xs outline-none well hover:border-[var(--border-strong)] hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring active:bg-secondary'
                                    onClick={() => {
                                        onChange(partner.item.item);
                                    }}
                                    type='button'
                                >
                                    <ItemIcon item={partner.item.item} />
                                    {partner.item.name}
                                    <span className='text-muted-foreground tabular-nums'>{plural(partner.runs, 'run')}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </Group>
            )}
            {runs.length > 0 && (
                <Group title={runs.length > RECENT_RUNS ? `Latest ${String(RECENT_RUNS)} of ${String(runs.length)} runs with it` : 'Runs with it'}>
                    <ul className='flex flex-col gap-1.5'>
                        {runs.slice(0, RECENT_RUNS).map((run) => <li key={run.id}><RunLink run={run} /></li>)}
                    </ul>
                </Group>
            )}
        </>
    );
};

// Everything on record about one item, over the table it was picked from.
export const Inspector = ({item, onChange, stats}: InspectorProps): JSX.Element => {
    const stat = stats.find((candidate) => candidate.item === item);
    // The sheet is opened by the address and not by a button of its own, so it has to be told
    // where the keyboard was.
    const openedFrom = useRef<Element>(null);
    return (
        <Sheet
            onOpenChange={(open) => {
                if (!open) {
                    onChange(undefined);
                }
            }}
            open={item !== undefined}
        >
            <SheetContent
                className='gap-0 data-[side=right]:sm:max-w-md'
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    if (openedFrom.current instanceof HTMLElement) {
                        openedFrom.current.focus();
                    }
                }}
                onOpenAutoFocus={() => {
                    openedFrom.current = document.activeElement;
                }}
            >
                <SheetHeader
                    className='flex-row items-center gap-3.5 border-b border-primary/15 p-5 rarity-glow'
                    data-rarity={stat?.rarity?.toLowerCase()}
                >
                    {item !== undefined && (
                        <span
                            className='flex size-14 shrink-0 items-center justify-center rounded-md socket'
                            data-rarity={stat?.rarity?.toLowerCase()}
                        >
                            <ItemIcon
                                className='size-11'
                                item={item}
                            />
                        </span>
                    )}
                    <div className='min-w-0'>
                        {stat?.rarity && (
                            <span
                                className='mb-1 inline-block rounded-[3px] px-1.5 py-0.5 text-[0.625rem] leading-none font-semibold tracking-wider uppercase socket'
                                data-rarity={stat.rarity.toLowerCase()}
                            >
                                {stat.rarity}
                            </span>
                        )}
                        <SheetTitle className='font-display text-xl leading-tight font-bold text-[#f6ecd9]'>{stat?.name ?? 'Nothing on record'}</SheetTitle>
                        <SheetDescription className='mt-0.5 text-xs'>
                            {stat ? `${plural(stat.runs, 'run')} in the final tower` : 'None of the runs these filters leave had this item.'}
                        </SheetDescription>
                    </div>
                </SheetHeader>
                <div className='flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5'>
                    {stat && (
                        <Details
                            onChange={onChange}
                            stat={stat}
                        />
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
};

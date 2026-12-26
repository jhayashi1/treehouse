import type {CSSProperties, JSX, ReactNode} from 'react';

import {useState} from 'react';

import type {BuildDay, ItemCount} from '@/lib/build-history';

import {Inventory} from '@/components/game/inventory';
import {ItemHint} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {groupCopies, itemLanes} from '@/lib/build-history';
import {stars} from '@/lib/format';
import {statsInRun} from '@/lib/item-stats';
import {cn} from '@/lib/utils';

import type {FightRecord, RunEvent} from '../../../shared/live';
import type {BuildItem} from '../../../shared/types';

import {DayHead} from './day-head';
import {Lanes} from './lanes';

interface CountsProps {
    // Drawn without their colors, for items that left.
    gone? : boolean;
    items : ItemCount[];
}

interface HistoryProps extends TowersProps {
    events: RunEvent[];
}

interface RowProps {
    children: (day: BuildDay) => ReactNode;
    days    : BuildDay[];
    label   : string;
}

interface TileProps {
    children: ReactNode;
    count?  : number;
    rarity  : null | string;
    // How many stars it has.
    tier?   : number;
}

interface TowersProps {
    // The final build, for the stats of an item no combat has on record.
    build : BuildItem[];
    days  : BuildDay[];
    fights: FightRecord[];
}

type View = 'items' | 'towers';

const VIEWS: {label: string; value: View}[] = [
    {label: 'Towers', value: 'towers'},
    {label: 'Items', value: 'items'},
];

// The narrowest and widest a day is drawn in the towers' table, and its column of labels.
const DAY_LEAST = 76;
const DAY_MOST = 200;
const LABELS = 64;

// A tower is two cells wide with a gap between them, and stands this far from the next one.
const CELL_GAP = 4;
const DAY_GAP = 16;

// The cells grow with the room each day has, from the smallest a tower is drawn to the size
// of the final build's.
const cellSize = (days: number): string => `clamp(2rem, ((100cqw - ${String(LABELS)}px) / ${String(days)} - ${String(DAY_GAP + CELL_GAP)}px) / 2, 4rem)`;

// Three to a row under a tower, no wider than it.
const TILES = 'grid grid-cols-3 gap-1';

// An item under a tower, on a tile like the tower's cells.
const Tile = ({children, count = 1, rarity, tier = 0}: TileProps): JSX.Element => (
    <li
        className='relative aspect-square rounded-[4px] socket'
        data-rarity={rarity?.toLowerCase()}
    >
        {children}
        {tier > 0 && (
            <span className='pointer-events-none absolute bottom-0 left-0.5 text-[length:max(0.5rem,calc(var(--cell)*0.18))] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'>
                {stars(tier)}
            </span>
        )}
        {count > 1 && (
            <span className='pointer-events-none absolute -right-0.5 -bottom-0.5 rounded-[3px] bg-background px-0.5 text-[length:max(0.5625rem,calc(var(--cell)*0.2))] leading-none font-semibold tabular-nums'>
                {`\u00d7${String(count)}`}
            </span>
        )}
    </li>
);

const HINT = 'flex size-full items-center justify-center';

const Counts = ({gone = false, items}: CountsProps): JSX.Element => (
    <ul className={TILES}>
        {items.map(({count, item, name, rarity}) => (
            <Tile
                count={count}
                key={item}
                rarity={gone ? null : rarity}
            >
                <ItemHint
                    className={HINT}
                    name={name}
                    stars={0}
                >
                    <ItemIcon
                        className={cn('size-[86%]', gone && 'opacity-80 grayscale')}
                        item={item}
                    />
                    <span className='sr-only'>{name}</span>
                </ItemHint>
            </Tile>
        ))}
    </ul>
);

const Row = ({children, days, label}: RowProps): JSX.Element => (
    <tr className='align-top nth-[n+3]:border-t'>
        <th
            className='py-3 pr-3 text-left text-xs leading-5 font-normal text-muted-foreground'
            scope='row'
        >
            {label}
        </th>
        {days.map((day) => (
            <td
                className='py-3'
                key={day.day}
            >
                <div className='w-[calc(var(--cell)*2+0.25rem)]'>{children(day)}</div>
            </td>
        ))}
    </tr>
);

const Towers = ({build, days, fights}: TowersProps): JSX.Element => (
    <div className='relative overflow-x-auto p-0.5'>
        <table
            className='w-full table-fixed'
            style={{'--cell': cellSize(days.length), maxWidth: LABELS + days.length * DAY_MOST, minWidth: LABELS + days.length * DAY_LEAST} as CSSProperties}
        >
            <colgroup>
                <col style={{width: LABELS}} />
                {days.map(({day}) => <col key={day} />)}
            </colgroup>
            <thead>
                <tr>
                    <td />
                    {days.map(({day, result}) => (
                        <th
                            className='text-left align-top'
                            key={day}
                            scope='col'
                        >
                            <DayHead
                                day={day}
                                result={result}
                            />
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                <Row
                    days={days}
                    label='Tower'
                >
                    {({day, settled, tower}) => (
                        <Inventory
                            compact
                            items={tower.map((item) => ({...item, stats: statsInRun(fights, build, {day, item: item.item, stars: item.stars})}))}
                            label={`Tower on day ${String(day)}`}
                            settled={settled}
                        />
                    )}
                </Row>
                {days.some((day) => day.gained.length > 0) && (
                    <Row
                        days={days}
                        label='Gained'
                    >
                        {(day) => <Counts items={day.gained} />}
                    </Row>
                )}
                {days.some((day) => day.sold.length > 0) && (
                    <Row
                        days={days}
                        label='Sold'
                    >
                        {(day) => (
                            <Counts
                                gone
                                items={day.sold}
                            />
                        )}
                    </Row>
                )}
                {days.some((day) => day.pouch.length > 0) && (
                    <Row
                        days={days}
                        label='Pouch'
                    >
                        {({day, pouch}) => (
                            <ul className={TILES}>
                                {groupCopies(pouch).map((item, index) => (
                                    <Tile
                                        count={item.count}
                                        key={`${item.item}:${String(index)}`}
                                        rarity={item.rarity}
                                        tier={item.stars}
                                    >
                                        <ItemHint
                                            addedTypes={item.addedTypes}
                                            className={HINT}
                                            name={item.name}
                                            stars={item.stars}
                                            stats={statsInRun(fights, build, {day, item: item.item, stars: item.stars})}
                                        >
                                            <ItemIcon
                                                className='size-[86%]'
                                                item={item.item}
                                            />
                                            <span className='sr-only'>{item.name}</span>
                                        </ItemHint>
                                    </Tile>
                                ))}
                            </ul>
                        )}
                    </Row>
                )}
            </tbody>
        </table>
    </div>
);

// How the build changed over the run: the tower as each day closed, or each item from the
// day it came to the day it went.
export const History = ({build, days, events, fights}: HistoryProps): JSX.Element => {
    const [view, setView] = useState<View>('towers');
    return (
        <Section
            action={(
                <Segmented
                    label='What to follow'
                    onChange={setView}
                    options={VIEWS}
                    tone='amber'
                    value={view}
                />
            )}
            className='@container'
            title='Build history'
        >
            {view === 'towers'
                ? (
                    <Towers
                        build={build}
                        days={days}
                        fights={fights}
                    />
                )
                : (
                    <Lanes
                        days={days}
                        lanes={itemLanes(days, events)}
                    />
                )}
        </Section>
    );
};

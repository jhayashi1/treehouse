import type {JSX, ReactNode} from 'react';

import {Lightbulb} from 'lucide-react';
import {useState} from 'react';

import {EncounterName} from '@/components/encounter-chip';
import {ModeSelect} from '@/components/mode-select';
import {PackBadge} from '@/components/pack-badge';
import {Page} from '@/components/page';
import {PerkLabel} from '@/components/perk-icon';
import {EmptyState, ErrorState} from '@/components/state';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {WinRate} from '@/components/win-rate';
import {ALL_MODES, toFilter, useInsights} from '@/lib/queries';

import type {GroupStat} from '../../shared/types';

interface GroupTableProps<Row extends GroupStat> {
    empty  : string;
    heading: string;
    // What stands in the first cell of a row, when it is more than the name.
    name?  : (row: Row) => ReactNode;
    rows   : Row[];
}

const SUBTITLE = 'How your finished runs went by perk, pack and encounter';

const perkLabel = (row: GroupStat): JSX.Element => (
    <PerkLabel
        name={row.name}
        perk={row.key}
    />
);

const packLabel = (row: GroupStat): JSX.Element => (
    <PackBadge
        name={row.name}
        pack={row.key}
    />
);

const GroupTable = <Row extends GroupStat>({empty, heading, name, rows}: GroupTableProps<Row>): JSX.Element => {
    if (rows.length === 0) {
        return <p className='p-4 text-sm text-muted-foreground'>{empty}</p>;
    }
    return (
        <Table>
            <TableHeader>
                <TableRow className='hover:bg-transparent'>
                    <TableHead>{heading}</TableHead>
                    <TableHead className='text-right'>Runs</TableHead>
                    <TableHead>Win rate</TableHead>
                    <TableHead className='text-right'>Avg trophies</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.key}>
                        <TableCell className='font-medium'>{name ? name(row) : row.name}</TableCell>
                        <TableCell className='text-right tabular-nums'>{row.runs}</TableCell>
                        <TableCell>
                            <WinRate
                                runs={row.runs}
                                wins={row.wins}
                            />
                        </TableCell>
                        <TableCell className='text-right tabular-nums'>{row.avgTrophies.toFixed(1)}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
};

export const Insights = (): JSX.Element => {
    const [mode, setMode] = useState(ALL_MODES);
    const insights = useInsights(toFilter(mode));
    const actions = (
        <ModeSelect
            onChange={setMode}
            value={mode}
        />
    );

    if (insights.isPending) {
        return (
            <Page
                subtitle='Loading your results'
                title='Insights'
            >
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    if (insights.isError) {
        return (
            <Page
                subtitle={SUBTITLE}
                title='Insights'
            >
                <ErrorState
                    message={insights.error.message}
                    onRetry={() => void insights.refetch()}
                />
            </Page>
        );
    }

    const {encounters, packs, perks} = insights.data;
    if (mode === ALL_MODES && perks.length + packs.length + encounters.length === 0) {
        return (
            <Page
                subtitle={SUBTITLE}
                title='Insights'
            >
                <EmptyState
                    description='Once a finished run is on record, this page compares your results by the perk you took, the packs in play and the encounters you chose.'
                    icon={Lightbulb}
                    title='Nothing to compare yet'
                />
            </Page>
        );
    }

    return (
        <Page
            actions={actions}
            subtitle={SUBTITLE}
            title='Insights'
        >
            <Tabs defaultValue='perks'>
                <TabsList>
                    <TabsTrigger value='perks'>Perks</TabsTrigger>
                    <TabsTrigger value='packs'>Packs</TabsTrigger>
                    <TabsTrigger value='encounters'>Encounters</TabsTrigger>
                </TabsList>
                <div className='mt-2 rounded-xl bg-card p-2'>
                    <TabsContent value='perks'>
                        <GroupTable
                            empty='No finished runs with a known perk match this filter.'
                            heading='Perk'
                            name={perkLabel}
                            rows={perks}
                        />
                    </TabsContent>
                    <TabsContent value='packs'>
                        <GroupTable
                            empty='Packs are only known for runs recorded while the tracker was open. None match this filter yet.'
                            heading='Pack'
                            name={packLabel}
                            rows={packs}
                        />
                    </TabsContent>
                    <TabsContent value='encounters'>
                        <GroupTable
                            empty="Encounters come from the game's own record of a finished run. None match this filter yet."
                            heading='Encounter'
                            name={(row) => <EncounterName skill={row} />}
                            rows={encounters}
                        />
                    </TabsContent>
                </div>
            </Tabs>
        </Page>
    );
};

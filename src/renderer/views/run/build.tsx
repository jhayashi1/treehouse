import type {JSX, ReactNode} from 'react';

import {EncounterChip} from '@/components/encounter-chip';
import {Inventory} from '@/components/inventory';
import {PackBadges} from '@/components/pack-badge';
import {PerkLabel} from '@/components/perk-icon';
import {Section} from '@/components/section';
import {runEncounters} from '@/lib/encounters';
import {withAddedTypes} from '@/lib/item-stats';

import type {FightRecord, RunEvent} from '../../../shared/live';
import type {RunSummary} from '../../../shared/types';

interface BuildProps {
    events: RunEvent[];
    fights: FightRecord[];
    run   : RunSummary;
}

interface FactProps {
    children: ReactNode;
    label   : string;
}

const Fact = ({children, label}: FactProps): JSX.Element => (
    <div>
        <dt className='mb-1.5 text-xs font-medium text-muted-foreground'>{label}</dt>
        <dd className='text-sm'>{children}</dd>
    </div>
);

export const Build = ({events, fights, run}: BuildProps): JSX.Element => {
    const encounters = runEncounters(run.encounters, events);
    return (
        <Section
            className='@container'
            title='Final build'
        >
            <div className='flex items-start gap-5'>
                {run.items.length > 0 && <Inventory items={withAddedTypes(run.items, fights)} />}
                <dl className='flex min-w-0 flex-1 flex-col gap-4'>
                    {run.items.length === 0 && (
                        <Fact label='Tower'>
                            <span className='text-muted-foreground'>Added when the game saves its own record of the run.</span>
                        </Fact>
                    )}
                    {run.perk && (
                        <Fact label='Perk'>
                            <PerkLabel
                                className='size-9'
                                name={run.perk.name}
                                perk={run.perk.key}
                            />
                        </Fact>
                    )}
                    {run.packs.length > 0 && <Fact label='Packs'><PackBadges packs={run.packs} /></Fact>}
                    {encounters.length > 0 && (
                        <Fact label='Encounters'>
                            <span className='flex flex-wrap gap-1'>
                                {/* A skill can be taken twice in one run, so the chips are keyed by order. */}
                                {encounters.map((story, index) => (
                                    <EncounterChip
                                        key={`:${String(index)}`}
                                        story={story}
                                    />
                                ))}
                            </span>
                        </Fact>
                    )}
                </dl>
            </div>
        </Section>
    );
};

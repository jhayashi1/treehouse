import type {FightItem, FightRecord} from '../../shared/live';
import type {BuildItem, RunItem} from '../../shared/types';

// The stats to show for an item of the player's where only its name is on the page.

type Stats = Record<string, number>;

const PLAYER = 1;

// An item's own stats as a fight ended: what it keeps, without what it had for that fight
// only. A fight recorded before the two were told apart gives its stats as they stood.
export const ownStats = ({lasting, stats}: Pick<FightItem, 'lasting' | 'stats'>): Stats => ({...stats, ...lasting});

// The game's own record of a final build leaves out the types its items were given, so
// they are taken from the same item in the same slot of the last recorded fight.
export const withAddedTypes = (build: RunItem[], fights: FightRecord[]): (Pick<FightItem, 'addedTypes'> & RunItem)[] => build.map((item) => ({
    ...item,
    addedTypes: fights.at(-1)?.items
        .find((entry) => entry.team === PLAYER && entry.slot > 0 && entry.slot === item.slot && entry.item === item.item)?.addedTypes,
}));

// The stats an item had in a run: from the recorded fight nearest the given day, or the
// latest one without a day, and failing that from the final build. Only a copy with the
// same stars will do. Undefined when the run has none on record.
export const statsInRun = (fights: FightRecord[], build: BuildItem[], {day, item, stars}: {day?: number; item: string; stars: number}): Stats | undefined => {
    const fits = (entry: {item: string; stars: number}): boolean => entry.item === item && entry.stars === stars;
    const nearest = fights
        .flatMap((fight) => fight.items
            .filter((entry) => entry.team === PLAYER && fits(entry) && Object.keys(entry.stats).length > 0)
            .map((entry) => ({day: fight.day, stats: ownStats(entry)})))
        .toSorted((a, b) => (day === undefined ? 0 : Math.abs(a.day - day) - Math.abs(b.day - day)) || b.day - a.day)
        .at(0);
    return nearest?.stats ?? build.find(fits)?.stats;
};

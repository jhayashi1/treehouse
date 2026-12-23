import type {JSX} from 'react';

import {useIcons} from '@/lib/queries';

import type {Named} from '../../shared/types';

interface PackBadgeProps {
    name: string;
    // The pack's key, e.g. arcane.
    pack: string;
}

interface PackBadgesProps {
    packs: Named[];
}

// A pack as the game shows it: a tinted plate in a thin gold frame with the name lettered
// on top. Only the plate is the game's picture, because the game writes the name as it
// draws. The plate is drawn as a border image, so its corners keep their size and the rest
// stretches to fit the name. The border is 8 px, the size of a corner, and the line of
// text is the 8 px left over in a 24 px plate: the letters spill onto the border, whose
// inner half is plain plate.
export const PackBadge = ({name, pack}: PackBadgeProps): JSX.Element => {
    const {data: icons} = useIcons();
    const key = `pack:${pack}`;
    if (!icons || !(key in icons)) {
        return <span>{name}</span>;
    }
    return (
        <span
            aria-label={name}
            className='inline-block min-w-18 shrink-0 border-8 border-transparent px-0.5 text-center text-[13px]/2 whitespace-nowrap game-lettering [border-image-slice:8_fill] [image-rendering:pixelated]'
            role='img'
            style={{borderImageSource: `url(${icons[key]})`}}
            title={name}
        >
            {name}
        </span>
    );
};

export const PackBadges = ({packs}: PackBadgesProps): JSX.Element => (
    <span className='inline-flex flex-wrap items-center gap-1'>
        {packs.map((pack) => (
            <PackBadge
                key={pack.key}
                name={pack.name}
                pack={pack.key}
            />
        ))}
    </span>
);

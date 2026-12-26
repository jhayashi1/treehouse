import type {LucideIcon} from 'lucide-react';
import type {JSX} from 'react';

import {BatteryCharging,
    BowArrow,
    ChevronsDown,
    ChevronsUp,
    CloudLightning,
    Clover,
    Coins,
    Cross,
    Crosshair,
    Droplet,
    Droplets,
    Flame,
    FlaskConical,
    Heart,
    HeartPlus,
    HeartPulse,
    Hourglass,
    Layers,
    Package,
    RefreshCw,
    Shield,
    Skull,
    Snowflake,
    Sparkles,
    Star,
    Sun,
    Sword,
    TrendingUp,
    Trophy,
    Zap} from 'lucide-react';

import type {Stat} from '@/lib/symbols';

import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {useIcons} from '@/lib/queries';
import {STAT_LABELS} from '@/lib/symbols';
import {cn} from '@/lib/utils';

interface Fallback {
    icon: LucideIcon;
    tint: string;
}

interface StatIconProps {
    // Without a tooltip of its own, for inside another tooltip or beside the word itself.
    bare?     : boolean;
    className?: string;
    // The word this symbol stands for here, when it is not the stat's usual one.
    label?    : string;
    stat      : Stat;
}

const FALLBACKS: Record<Stat, Fallback> = {
    artillery  : {icon: BowArrow, tint: 'text-muted-foreground'},
    bleed      : {icon: Droplets, tint: 'text-destructive'},
    bleedDamage: {icon: Droplet, tint: 'text-destructive'},
    burn       : {icon: Flame, tint: 'text-chart-2'},
    charges    : {icon: BatteryCharging, tint: 'text-chart-5'},
    cleansed   : {icon: Sparkles, tint: 'text-chart-1'},
    cooldown   : {icon: Hourglass, tint: 'text-muted-foreground'},
    crit       : {icon: Crosshair, tint: 'text-destructive'},
    damage     : {icon: Sword, tint: 'text-foreground'},
    day        : {icon: Sun, tint: 'text-gold'},
    fatigue    : {icon: Skull, tint: 'text-destructive'},
    freeze     : {icon: Snowflake, tint: 'text-chart-1'},
    generated  : {icon: Package, tint: 'text-muted-foreground'},
    gold       : {icon: Coins, tint: 'text-gold'},
    haste      : {icon: ChevronsUp, tint: 'text-gold'},
    heal       : {icon: Cross, tint: 'text-gold'},
    income     : {icon: TrendingUp, tint: 'text-gold'},
    level      : {icon: Star, tint: 'text-violet'},
    lifesteal  : {icon: HeartPlus, tint: 'text-destructive'},
    lives      : {icon: Heart, tint: 'text-destructive'},
    lucky      : {icon: Clover, tint: 'text-success'},
    maxhp      : {icon: HeartPulse, tint: 'text-destructive'},
    multicast  : {icon: Layers, tint: 'text-chart-1'},
    poison     : {icon: FlaskConical, tint: 'text-success'},
    reroll     : {icon: RefreshCw, tint: 'text-muted-foreground'},
    shield     : {icon: Shield, tint: 'text-chart-1'},
    shock      : {icon: CloudLightning, tint: 'text-gold'},
    shockDamage: {icon: Zap, tint: 'text-gold'},
    slow       : {icon: ChevronsDown, tint: 'text-muted-foreground'},
    stars      : {icon: Star, tint: 'text-gold'},
    triggers   : {icon: Sword, tint: 'text-chart-1'},
    trophies   : {icon: Trophy, tint: 'text-gold'},
};

// The game's own symbol for one of a run's or an item's figures, standing in for the word.
// The word stays as the name screen readers hear and as the tooltip. Until the game's
// pictures are available a plain drawn icon is shown instead.
export const StatIcon = ({bare = false, className, stat, label = STAT_LABELS[stat]}: StatIconProps): JSX.Element => {
    const {data: icons} = useIcons();
    const {icon: Drawn, tint} = FALLBACKS[stat];
    const key = `ui:${stat}`;
    const symbol = (
        <span
            aria-label={label}
            className={cn('inline-flex size-4 shrink-0', className)}
            role='img'
        >
            {icons && key in icons
                ? (
                    <img
                        alt=''
                        className='size-full'
                        src={icons[key]}
                    />
                )
                : <Drawn className={cn('size-full', tint)} />}
        </span>
    );
    if (bare) {
        return symbol;
    }
    return (
        <Tooltip>
            <TooltipTrigger asChild>{symbol}</TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
};

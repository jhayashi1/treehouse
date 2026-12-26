import type {JSX, ReactNode} from 'react';

import {useEffect, useRef} from 'react';

import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

export type Scene = 'encounter' | 'fight' | 'shop';

interface Mote {
    alpha: number;
    phase: number;
    r    : number;
    x    : number;
    y    : number;
}

interface MoteStyle {
    color: readonly [number, number, number];
    vx   : number;
    vy   : number;
}

interface PanelProps {
    children: ReactNode;
    // What stands at the end of the heading's line.
    end?    : ReactNode;
    title   : ReactNode;
}

interface StageProps {
    children: ReactNode;
    label   : string;
    scene   : Scene;
}

const SCENES: readonly Scene[] = ['shop', 'fight', 'encounter'];

const MOTE_STYLES: Record<Scene, MoteStyle> = {
    encounter: {color: [176, 148, 245], vx: -0.1, vy: -0.12},
    fight    : {color: [185, 208, 232], vx: 0.2, vy: -0.05},
    shop     : {color: [244, 180, 82], vx: 0.08, vy: -0.22},
};

// Deterministic pseudo-random seed so particles spread evenly without Math.random in render.
const INITIAL_MOTES: readonly Mote[] = Array.from({length: 20}, (_, index) => {
    const step = index + 1;
    const fract = (value: number): number => value - Math.floor(value);
    return {
        alpha: 0.1 + fract(Math.sin(step * 91.7) * 43_758.5453) * 0.18,
        phase: fract(Math.sin(step * 37.3) * 19_283.1234) * Math.PI * 2,
        r    : 0.9 + fract(Math.sin(step * 17.1) * 12_345.6789) * 1.4,
        x    : fract(Math.sin(step * 12.9898) * 43_758.5453),
        y    : fract(Math.sin(step * 78.233) * 24_634.6345),
    };
});

const AmbientMotes = ({scene}: {scene: Scene}): JSX.Element => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const sceneRef = useRef<Scene>(scene);

    useEffect(() => {
        sceneRef.current = scene;
    }, [scene]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (media.matches) {
            return;
        }
        const context = canvas.getContext('2d');
        if (!context) {
            return;
        }

        const motes = INITIAL_MOTES.map((mote) => ({...mote}));
        let frameId = 0;
        let running = false;

        const draw = (time: number): void => {
            if (!running) {
                return;
            }
            const dpr = window.devicePixelRatio || 1;
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            if (width > 0 && height > 0) {
                const scaledW = Math.round(width * dpr);
                const scaledH = Math.round(height * dpr);
                if (canvas.width !== scaledW || canvas.height !== scaledH) {
                    canvas.width = scaledW;
                    canvas.height = scaledH;
                }
                context.setTransform(dpr, 0, 0, dpr, 0, 0);
                context.clearRect(0, 0, width, height);

                const {color: [r, g, b], vx, vy} = MOTE_STYLES[sceneRef.current];
                for (const mote of motes) {
                    mote.x += (vx + Math.sin(time * 0.0008 + mote.phase) * 0.07) / width;
                    mote.y += (vy + Math.cos(time * 0.0006 + mote.phase) * 0.05) / height;
                    if (mote.y < -0.04) {
                        mote.y = 1.04;
                    } else if (mote.y > 1.04) {
                        mote.y = -0.04;
                    }
                    if (mote.x < -0.04) {
                        mote.x = 1.04;
                    } else if (mote.x > 1.04) {
                        mote.x = -0.04;
                    }
                    const pulse = 0.65 + 0.35 * Math.sin(time * 0.0018 + mote.phase);
                    context.beginPath();
                    context.arc(mote.x * width, mote.y * height, mote.r, 0, Math.PI * 2);
                    context.fillStyle = `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${(mote.alpha * pulse).toFixed(3)})`;
                    context.fill();
                }
            }
            frameId = window.requestAnimationFrame(draw);
        };

        const start = (): void => {
            if (!running && !document.hidden && !media.matches) {
                running = true;
                frameId = window.requestAnimationFrame(draw);
            }
        };

        const stop = (): void => {
            running = false;
            window.cancelAnimationFrame(frameId);
        };

        const onVisibility = (): void => {
            if (document.hidden) {
                stop();
            } else {
                start();
            }
        };

        const onMotion = (): void => {
            if (media.matches) {
                stop();
                context.clearRect(0, 0, canvas.width, canvas.height);
            } else {
                start();
            }
        };

        document.addEventListener('visibilitychange', onVisibility);
        media.addEventListener('change', onMotion);
        start();

        return (): void => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
            media.removeEventListener('change', onMotion);
        };
    }, []);

    return (
        <canvas
            aria-hidden
            className='pointer-events-none absolute inset-0 -z-10 size-full'
            ref={canvasRef}
        />
    );
};

// The game's own scenery behind whatever is happening, dimmed so that the panels in front
// stay easy to read. Without the game's pictures the plain page shows instead. What it
// holds starts at the top: the height a short scene leaves over goes to the day cards. It
// gives up height only once the day cards are as short as they go, and then a panel too
// tall for it is scrolled within itself.
export const Stage = ({children, label, scene}: StageProps): JSX.Element => {
    const {data: icons} = useIcons();
    const hasActiveBackdrop = icons !== undefined && `stage:${scene}` in icons;
    return (
        <section
            aria-label={label}
            className='relative isolate flex min-h-0 flex-[1_1_auto] flex-col gap-3 overflow-hidden border-b-3 border-well px-4 py-3 @min-[72rem]:px-6'
        >
            {icons && SCENES.map((candidate) => {
                const key = `stage:${candidate}`;
                if (!(key in icons)) {
                    return null;
                }
                return (
                    <div
                        aria-hidden
                        className={cn(
                            'pointer-events-none absolute inset-0 -z-20 bg-cover bg-[position:center_62%] transition-opacity duration-400 ease-out [image-rendering:pixelated]',
                            candidate === scene ? 'opacity-100' : 'opacity-0'
                        )}
                        key={candidate}
                        style={{backgroundImage: `url(${icons[key]})`}}
                    />
                );
            })}
            {hasActiveBackdrop && (
                <>
                    <AmbientMotes scene={scene} />
                    <div
                        aria-hidden
                        className='pointer-events-none absolute inset-0 -z-10 bg-linear-180 from-well/55 via-well/25 to-well/55'
                    />
                </>
            )}
            {children}
        </section>
    );
};

export const Panel = ({children, end, title}: PanelProps): JSX.Element => (
    <section className='max-h-full min-w-0 flex-1 overflow-y-auto rounded-md bg-card/95 fade-more p-2.5 [scrollbar-width:none] @min-[56rem]:p-3'>
        <div className='flex min-h-8 items-center justify-between gap-3'>
            <h2 className='truncate text-base font-semibold'>{title}</h2>
            {end}
        </div>
        {children}
    </section>
);

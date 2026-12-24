// A step line with its corners rounded off, for a chart's line or area. Each reading stays
// level until the next one, as in a plain step. Only the last few pixels into and out of a
// corner are drawn as an arc, so the line never leaves the square step it replaces: it goes
// no higher than the higher reading and no lower than the lower one.

// The drawing calls the chart library hands a curve: a canvas, or the path it builds.
export interface StepPath {
    arcTo    : (x1: number, y1: number, x2: number, y2: number, radius: number) => void;
    closePath: () => void;
    lineTo   : (x: number, y: number) => void;
    moveTo   : (x: number, y: number) => void;
}

type Point = readonly [number, number];

interface StepCurve {
    areaEnd  : () => void;
    areaStart: () => void;
    lineEnd  : () => void;
    lineStart: () => void;
    point    : (x: number, y: number) => void;
}

const length = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(bx - ax, by - ay);

// The points where the step changes direction, ends included. Going forwards a reading is
// held until the next one's x. An area's base is drawn backwards, where the same shape
// drops first and then runs level.
const turns = (points: Point[], backwards: boolean): Point[] => points
    .flatMap((point, index): Point[] => {
        const next = points.at(index + 1);
        if (next === undefined) {
            return [point];
        }
        return [point, backwards ? [point[0], next[1]] : [next[0], point[1]]];
    })
    .filter(([x, y], index, all) => index === 0 || x !== all[index - 1][0] || y !== all[index - 1][1])
    .filter(([x, y], index, all) => {
        const before = all.at(index - 1);
        const after = all.at(index + 1);
        if (index === 0 || before === undefined || after === undefined) {
            return true;
        }
        return !(before[0] === x && x === after[0]) && !(before[1] === y && y === after[1]);
    });

// The curve to give a chart's line or area as its type. A corner is rounded by at most the
// radius, in pixels, and by no more than half of the shorter side it joins, so that two
// corners never run into each other.
export const roundedStep = (radius: number) => (context: StepPath): StepCurve => {
    // 0 while an area's top is drawn, 1 while its base is, and not a number for a plain line.
    let side = Number.NaN;
    let points: Point[] = [];
    return {
        areaEnd: (): void => {
            side = Number.NaN;
        },
        areaStart: (): void => {
            side = 0;
        },
        lineEnd: (): void => {
            const corners = turns(points, side === 1);
            corners.forEach((corner, index) => {
                const after = corners.at(index + 1);
                if (index === 0) {
                    // An area's base carries on from the end of its top.
                    context[side === 1 ? 'lineTo' : 'moveTo'](...corner);
                } else if (after === undefined) {
                    context.lineTo(...corner);
                } else {
                    context.arcTo(...corner, ...after, Math.min(radius, length(corners[index - 1], corner) / 2, length(corner, after) / 2));
                }
            });
            if (side === 1) {
                context.closePath();
            }
            side = 1 - side;
        },
        lineStart: (): void => {
            points = [];
        },
        point: (x: number, y: number): void => {
            points.push([x, y]);
        },
    };
};

import {describe, expect, it} from 'vitest';

import type {StepPath} from '../../../src/renderer/lib/rounded-step';

import {roundedStep} from '../../../src/renderer/lib/rounded-step';

type Call = [string, ...number[]];

// Draws through the readings and lists the drawing calls that were made.
const draw = (radius: number, readings: [number, number][], base?: number): Call[] => {
    const calls: Call[] = [];
    const path: StepPath = {
        arcTo    : (...numbers) => calls.push(['arcTo', ...numbers]),
        closePath: () => calls.push(['closePath']),
        lineTo   : (...numbers) => calls.push(['lineTo', ...numbers]),
        moveTo   : (...numbers) => calls.push(['moveTo', ...numbers]),
    };
    const curve = roundedStep(radius)(path);
    const line = (points: [number, number][]): void => {
        curve.lineStart();
        points.forEach(([x, y]) => {
            curve.point(x, y);
        });
        curve.lineEnd();
    };
    if (base === undefined) {
        line(readings);
        return calls;
    }
    // An area is its top, then its base from the far end back.
    curve.areaStart();
    line(readings);
    line(readings.map(([x]): [number, number] => [x, base]).toReversed());
    curve.areaEnd();
    return calls;
};

describe('roundedStep', () => {
    it('holds each reading until the next and rounds the corners between them', () => {
        expect(draw(6, [[0, 50], [40, 50], [80, 10], [120, 10]])).toEqual([
            ['moveTo', 0, 50],
            ['arcTo', 80, 50, 80, 10, 6],
            ['arcTo', 80, 10, 120, 10, 6],
            ['lineTo', 120, 10],
        ]);
    });

    it('rounds a corner by no more than half of the shorter side it joins', () => {
        // A 4 pixel rise after a long level stretch, then a 2 pixel wide step.
        expect(draw(6, [[0, 50], [40, 46], [42, 10], [80, 10]])).toEqual([
            ['moveTo', 0, 50],
            ['arcTo', 40, 50, 40, 46, 2],
            ['arcTo', 40, 46, 42, 46, 1],
            ['arcTo', 42, 46, 42, 10, 1],
            ['arcTo', 42, 10, 80, 10, 6],
            ['lineTo', 80, 10],
        ]);
    });

    it('never draws above the highest reading or below the lowest', () => {
        const readings: [number, number][] = [[0, 90], [3, 20], [5, 60], [30, 60], [31, 5], [90, 40]];
        const drawn = draw(8, readings).flatMap(([, ...numbers]) => numbers.slice(0, 4).filter((_, index) => index % 2 === 1));

        expect(Math.min(...drawn)).toBe(5);
        expect(Math.max(...drawn)).toBe(90);
    });

    it('draws a level run of readings as one straight line', () => {
        expect(draw(6, [[0, 30], [10, 30], [20, 30]])).toEqual([['moveTo', 0, 30], ['lineTo', 20, 30]]);
    });

    it('closes an area along its base', () => {
        expect(draw(6, [[0, 50], [40, 10]], 100)).toEqual([
            ['moveTo', 0, 50],
            ['arcTo', 40, 50, 40, 10, 6],
            ['lineTo', 40, 10],
            ['lineTo', 40, 100],
            ['lineTo', 0, 100],
            ['closePath'],
        ]);
    });

    it('draws nothing for no readings and a single point for one', () => {
        expect(draw(6, [])).toEqual([]);
        expect(draw(6, [[5, 5]])).toEqual([['moveTo', 5, 5]]);
    });
});

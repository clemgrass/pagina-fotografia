// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  type TraceEvent,
  compositeFailures,
  frames,
  markTime,
  median,
} from './trace.ts';

const mark = (name: string, ts: number): TraceEvent => ({
  name,
  cat: 'blink.user_timing',
  ph: 'I',
  ts,
});
const frame = (name: 'DrawFrame' | 'DroppedFrame', ts: number): TraceEvent => ({
  name,
  cat: 'disabled-by-default-devtools.timeline.frame',
  ph: 'I',
  ts,
});
const started = (
  id: string,
  ts: number,
  displayName: string,
  nodeName = 'div',
): TraceEvent => ({
  name: 'Animation',
  ph: 'b',
  ts,
  id2: { local: id },
  args: { data: { displayName, nodeName } },
});
const failed = (
  id: string,
  ts: number,
  compositeFailed: number,
  unsupportedProperties?: string[],
): TraceEvent => ({
  name: 'Animation',
  ph: 'n',
  ts,
  id2: { local: id },
  args: {
    data: {
      compositeFailed,
      ...(unsupportedProperties && { unsupportedProperties }),
    },
  },
});

describe('markTime', () => {
  test('encuentra la marca de performance.mark', () => {
    assert.equal(
      markTime([frame('DrawFrame', 5), mark('perf:scroll', 10)], 'perf:scroll'),
      10,
    );
  });

  test('ignora un evento de otra categoría con el mismo nombre', () => {
    const events = [
      { name: 'perf:scroll', ph: 'X', ts: 3 },
      mark('perf:scroll', 10),
    ];
    assert.equal(markTime(events, 'perf:scroll'), 10);
  });

  test('falla si la traza no tiene la marca', () => {
    assert.throws(
      () => markTime([frame('DrawFrame', 5)], 'perf:scroll'),
      /no tiene la marca perf:scroll/,
    );
  });

  test('falla si la marca aparece dos veces', () => {
    assert.throws(
      () =>
        markTime(
          [mark('perf:scroll', 1), mark('perf:scroll', 2)],
          'perf:scroll',
        ),
      /2 veces/,
    );
  });
});

describe('frames', () => {
  test('cuenta los cuadros dibujados y perdidos desde la marca', () => {
    const events = [
      frame('DroppedFrame', 1),
      frame('DrawFrame', 2),
      frame('DrawFrame', 20),
      frame('DrawFrame', 30),
      frame('DroppedFrame', 40),
      { name: 'GPUTask', ph: 'X', ts: 50 },
    ];
    assert.deepEqual(frames(events, 10), { drawn: 2, dropped: 1 });
  });

  test('un cuadro justo en la marca cuenta', () => {
    assert.deepEqual(frames([frame('DroppedFrame', 10)], 10), {
      drawn: 0,
      dropped: 1,
    });
  });

  test('sin cuadros después de la marca da cero', () => {
    assert.deepEqual(frames([frame('DrawFrame', 1)], 10), {
      drawn: 0,
      dropped: 0,
    });
  });
});

describe('compositeFailures', () => {
  test('agrupa las animaciones que no corren en el compositor por nombre, código y propiedades', () => {
    const events = [
      started('0x1', 1, 'curve-in', 'path'),
      started('0x2', 1, 'shape-dial', 'svg'),
      started('0x3', 1, 'shape-dial', 'svg'),
      started('0x4', 1, 'camera'),
      failed('0x1', 2, 8224, ['stroke-dashoffset']),
      failed('0x2', 2, 64),
      failed('0x3', 2, 64),
      // La misma animación avisa en cada cuadro: se cuenta una vez.
      failed('0x3', 3, 64),
      failed('0x4', 2, 0),
    ];
    assert.deepEqual(compositeFailures(events), [
      {
        name: 'curve-in',
        code: 8224,
        properties: ['stroke-dashoffset'],
        count: 1,
      },
      { name: 'shape-dial', code: 64, properties: [], count: 2 },
    ]);
  });

  test('un id que Chromium reusa toma el nombre de la animación más reciente', () => {
    const events = [
      started('0x9', 1, 'shape-dial'),
      started('0x9', 5, 'curve-in'),
      failed('0x9', 6, 8224, ['stroke-dashoffset']),
    ];
    assert.deepEqual(compositeFailures(events), [
      {
        name: 'curve-in',
        code: 8224,
        properties: ['stroke-dashoffset'],
        count: 1,
      },
    ]);
  });

  test('ordena por tiempo aunque los eventos lleguen desordenados', () => {
    const events = [failed('0x1', 2, 64), started('0x1', 1, 'focus')];
    assert.deepEqual(compositeFailures(events), [
      { name: 'focus', code: 64, properties: [], count: 1 },
    ]);
  });

  test('sin fallas da una lista vacía', () => {
    assert.deepEqual(
      compositeFailures([started('0x1', 1, 'camera'), failed('0x1', 2, 0)]),
      [],
    );
  });

  test('una falla sin su inicio en la traza queda como desconocida', () => {
    assert.deepEqual(compositeFailures([failed('0x7', 2, 64)]), [
      { name: '(desconocida)', code: 64, properties: [], count: 1 },
    ]);
  });
});

describe('median', () => {
  test('con un número impar de valores es el del medio, sin importar el orden', () => {
    assert.equal(median([9, 1, 4]), 4);
  });

  test('con un número par es el promedio de los dos del medio', () => {
    assert.equal(median([1, 2, 3, 10]), 2.5);
  });

  test('falla sin valores', () => {
    assert.throws(() => median([]), /sin valores/);
  });
});

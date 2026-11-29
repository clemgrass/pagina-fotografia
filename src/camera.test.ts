// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { CAMERA, layout, pose, type Model, type Point } from './camera.ts';

/** Aplica la pose de CSS (rotateY, después rotateZ) al eje x: hacia dónde crece la arista. */
function direction(rotateY: number, rotateZ: number): Point {
  const y = (rotateY * Math.PI) / 180;
  const z = (rotateZ * Math.PI) / 180;
  return [Math.cos(z) * Math.cos(y), Math.sin(z), -Math.cos(z) * Math.sin(y)];
}

/** El punto donde termina la arista, según su pose. */
function end(
  from: Point,
  rotateY: number,
  rotateZ: number,
  length: number,
): Point {
  const d = direction(rotateY, rotateZ);
  return [
    from[0] + d[0] * length,
    from[1] + d[1] * length,
    from[2] + d[2] * length,
  ];
}

function assertNear(actual: Point, expected: Point): void {
  for (const [i, value] of actual.entries()) {
    assert.ok(Math.abs(value - expected[i]!) < 1e-9, `${actual} ≠ ${expected}`);
  }
}

describe('pose', () => {
  test('una arista horizontal parte en su origen, sin girar', () => {
    assert.deepEqual(pose([-240, 235, 0], [240, 235, 0]), {
      from: [-240, 235, 0],
      length: 480,
      rotateY: 0,
      rotateZ: 0,
    });
  });

  test('una arista en profundidad o en diagonal termina donde debe', () => {
    for (const [a, b] of [
      [
        [-240, 235, 0],
        [-240, 235, -110],
      ],
      [
        [-80, 35, -85],
        [-48, -35, -85],
      ],
      [
        [-68, 135, -110],
        [-60, 135, -180],
      ],
    ] as [Point, Point][]) {
      const p = pose(a, b);
      assertNear(end(p.from, p.rotateY, p.rotateZ, p.length), b);
    }
  });

  test('una arista vertical termina donde debe, aunque no tenga giro en y', () => {
    const p = pose([240, 235, 0], [240, 35, 0]);
    assert.equal(p.rotateZ, -90);
    assertNear(end(p.from, p.rotateY, p.rotateZ, p.length), [240, 35, 0]);
  });

  test('una arista sin largo falla', () => {
    assert.throws(() => pose([1, 2, 3], [1, 2, 3]), /sin largo/);
  });
});

/** Un modelo mínimo: un cuadrado de lado 100 y una figura. */
const square = (extra: Partial<Model> = {}): Model => ({
  points: { A: [0, 0, 0], B: [100, 0, 0], C: [100, 100, 0], D: [0, 100, 0] },
  path: [
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'D'],
    ['D', 'A'],
  ],
  shapes: [],
  tangents: [],
  draw: [10, 20],
  fade: [30, 40],
  ...extra,
});

describe('layout', () => {
  test('la línea dibuja a velocidad constante: cada arista dura según su largo', () => {
    const { wires } = layout(square());
    assert.deepEqual(
      wires.map(({ start, end }) => [start, end]),
      [
        [10, 12.5],
        [12.5, 15],
        [15, 17.5],
        [17.5, 20],
      ],
    );
  });

  test('las figuras van al final, con un peso fijo', () => {
    const { wires, shapes } = layout(
      square({
        shapes: [
          { name: 'eye', kind: 'rect', at: [0, 0, 0], width: 30, height: 20 },
        ],
      }),
    );
    // 400 de aristas + 120 de la figura = 520.
    assert.ok(Math.abs(wires.at(-1)!.end - (10 + (400 / 520) * 10)) < 1e-9);
    assert.equal(shapes[0]!.start, wires.at(-1)!.end);
    assert.equal(shapes[0]!.end, 20);
  });

  test('las figuras se desvanecen con la cámara, salvo la que trae su propio tramo', () => {
    const { shapes } = layout(
      square({
        shapes: [
          { name: 'eye', kind: 'rect', at: [0, 0, 0], width: 30, height: 20 },
          {
            name: 'window',
            kind: 'rect',
            at: [0, 0, 0],
            width: 3,
            height: 2,
            fade: [45, 46],
          },
        ],
      }),
    );
    assert.deepEqual(
      shapes.map(({ fade }) => fade),
      [
        [30, 40],
        [45, 46],
      ],
    );
  });

  test('una figura que se desvanece antes de terminar de dibujarse falla', () => {
    assert.throws(
      () =>
        layout(
          square({
            shapes: [
              {
                name: 'eye',
                kind: 'rect',
                at: [0, 0, 0],
                width: 30,
                height: 20,
                fade: [15, 16],
              },
            ],
          }),
        ),
      /eye se desvanece en 15 %, antes de terminar de dibujarse/,
    );
  });

  test('una arista corta dura al menos 0,4 % del recorrido', () => {
    const { wires } = layout(
      square({
        points: { A: [0, 0, 0], B: [1, 0, 0], C: [1000, 0, 0] },
        path: [
          ['A', 'B'],
          ['B', 'C'],
        ],
      }),
    );
    assert.ok(Math.abs(wires[0]!.end - wires[0]!.start - 0.4) < 1e-9);
  });

  test('las tangentes se dibujan juntas en los últimos 3 %', () => {
    const { wires } = layout(
      square({
        tangents: [
          [
            [0, 0, 0],
            [0, 0, -50],
          ],
        ],
      }),
    );
    assert.deepEqual([wires.at(-1)!.start, wires.at(-1)!.end], [17, 20]);
  });

  test('un recorrido que salta de un punto a otro falla', () => {
    assert.throws(
      () =>
        layout(
          square({
            path: [
              ['A', 'B'],
              ['C', 'D'],
            ],
          }),
        ),
      /salta de B a C/,
    );
  });

  test('un punto que no existe falla', () => {
    assert.throws(() => layout(square({ path: [['A', 'Z']] })), /punto Z/);
  });
});

describe('CAMERA', () => {
  test('dibuja 30 aristas y 5 figuras entre el 5,5 % y el 34 % del visor', () => {
    const { wires, shapes } = layout(CAMERA);
    assert.equal(wires.length, 30);
    assert.equal(shapes.length, 5);
    assert.equal(wires[0]!.start, 5.5);
    assert.equal(shapes.at(-1)!.end, 34);
  });
});

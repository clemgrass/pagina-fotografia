// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, test } from 'node:test';

import { type PlacedShape, type Wire } from '../src/camera.ts';
import { CAMERA_CSS, cameraCss, renderCameraCss } from './camera-css.ts';

const wire = (extra: Partial<Wire> = {}): Wire => ({
  from: [-240, 235, 0],
  length: 480,
  rotateY: 0,
  rotateZ: 0,
  start: 5.5,
  end: 7.7449,
  ...extra,
});

const shape = (extra: Partial<PlacedShape> = {}): PlacedShape => ({
  name: 'window',
  kind: 'rect',
  width: 30,
  height: 20,
  from: [-15, -10, 0],
  rotateX: 0,
  fade: [59, 60],
  start: 31.75,
  end: 32.3,
  ...extra,
});

describe('cameraCss', () => {
  test('da una clase por arista con su largo, su pose y su tramo', () => {
    assert.equal(
      cameraCss({ wires: [wire()], shapes: [] }),
      '.wire-1 { width: calc(480 * var(--u)); ' +
        '--pose: translate3d(calc(-240 * var(--u)), calc(235 * var(--u)), 0) rotateY(0deg) rotateZ(0deg); ' +
        '--a: 5.5%; --b: 7.745%; }\n',
    );
  });

  test('numera las aristas desde 1 y redondea largos y ángulos', () => {
    const css = cameraCss({
      wires: [
        wire(),
        wire({ length: 76.9675, rotateY: 180.00001, rotateZ: -65.43316 }),
      ],
      shapes: [],
    });
    assert.match(
      css,
      /^\.wire-2 \{ width: calc\(76\.97 \* var\(--u\)\);.* rotateY\(180deg\) rotateZ\(-65\.433deg\);/m,
    );
  });

  test('una figura lleva ancho y alto; el dial, además, se tiende con rotateX', () => {
    const css = cameraCss({
      wires: [],
      shapes: [
        shape(),
        shape({
          name: 'dial',
          kind: 'circle',
          width: 48,
          height: 48,
          rotateX: 90,
        }),
      ],
    });
    assert.equal(
      css.split('\n')[0],
      '.shape-window { width: calc(30 * var(--u)); height: calc(20 * var(--u)); ' +
        '--pose: translate3d(calc(-15 * var(--u)), calc(-10 * var(--u)), 0); --draw: shape-window; }',
    );
    assert.match(css, /\.shape-dial \{[^}]*, 0\) rotateX\(90deg\);/);
  });

  // Aparecer y desvanecerse en una sola animación de opacity: dos animaciones
  // de la misma propiedad en un elemento sacan las dos del compositor.
  test('cada figura trae una sola animación: aparece en su tramo y se desvanece', () => {
    const css = cameraCss({ wires: [], shapes: [shape()] });
    assert.equal(
      css.split('\n')[1],
      '@keyframes shape-window { 0%, 31.75% { opacity: 0; } 32.3%, 59% { opacity: 0.9; } 60%, 100% { opacity: 0; } }',
    );
  });

  test('un número que no es finito falla en vez de escribir NaN en el CSS', () => {
    assert.throws(
      () => cameraCss({ wires: [wire({ length: NaN })], shapes: [] }),
      /NaN/,
    );
  });
});

describe('src/styles/camera.css', () => {
  test('está al día con el modelo de la cámara (si no, corre `pnpm camera:css`)', async () => {
    assert.equal(await readFile(CAMERA_CSS, 'utf8'), await renderCameraCss());
  });
});

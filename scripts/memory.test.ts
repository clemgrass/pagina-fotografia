// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { decodedBytes, MB, memoryProblems } from './memory.ts';

describe('decodedBytes', () => {
  test('suma ancho × alto × 4 bytes de cada imagen', () => {
    const images = [
      { width: 960, height: 649 },
      { width: 320, height: 213 },
    ];
    assert.equal(decodedBytes(images), (960 * 649 + 320 * 213) * 4);
  });

  test('sin imágenes da cero', () => {
    assert.equal(decodedBytes([]), 0);
  });

  test('rechaza una imagen sin decodificar o con medidas que no son enteras', () => {
    for (const image of [
      { width: 0, height: 649 },
      { width: 960, height: -1 },
      { width: 960.5, height: 649 },
    ]) {
      const size = `${image.width}×${image.height}`;
      assert.throws(
        () => decodedBytes([image]),
        (error: Error) => error.message.includes(size),
      );
    }
  });
});

describe('memoryProblems', () => {
  const budget = { decoded: 12 * MB, heap: 4 * MB, nodes: 600 };

  test('dentro del presupuesto no reporta nada', () => {
    const measure = { decoded: 10.3 * MB, heap: 1.5 * MB, nodes: 424 };
    assert.deepEqual(memoryProblems(measure, budget), []);
  });

  test('justo en el tope pasa', () => {
    assert.deepEqual(memoryProblems(budget, budget), []);
  });

  test('reporta cada medida que se pasa, con su valor y su tope', () => {
    const measure = { decoded: 20 * MB, heap: 1.5 * MB, nodes: 601 };
    assert.deepEqual(memoryProblems(measure, budget), [
      'píxeles decodificados: 20,0 MB, sobre el tope de 12,0 MB',
      'nodos del DOM: 601, sobre el tope de 600',
    ]);
  });
});

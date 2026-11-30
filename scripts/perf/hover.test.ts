// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { options } from './hover.ts';

describe('options', () => {
  test('sin argumentos mide la portada con CPU ×6 y 5 corridas', () => {
    assert.deepEqual(options([]), {
      path: '/',
      cpu: 6,
      runs: 5,
      css: undefined,
    });
  });

  test('lee la ruta, la CPU, las corridas y el CSS', () => {
    assert.deepEqual(
      options(['--path=/en/', '--cpu=1', '--runs=1', '--css=variante.css']),
      { path: '/en/', cpu: 1, runs: 1, css: 'variante.css' },
    );
  });

  test('rechaza corridas o CPU que no son enteros positivos', () => {
    assert.throws(() => options(['--runs=0']), /--runs/);
    assert.throws(() => options(['--cpu=1.5']), /--cpu/);
  });

  test('rechaza una opción que no existe', () => {
    assert.throws(() => options(['--viewport=360x800x2']), /viewport/);
  });
});

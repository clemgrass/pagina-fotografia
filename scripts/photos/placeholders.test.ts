// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { placeholderClass, placeholderCss } from './placeholders.ts';

/** Una foto válida; cada test cambia solo lo que prueba. */
const photo = (extra: Record<string, unknown> = {}) => ({
  slug: 'gato',
  color: '#a1b2c3',
  width: 2043,
  height: 1381,
  ...extra,
});

describe('placeholderCss', () => {
  test('da una clase por foto con su color dominante y su proporción', () => {
    const css = placeholderCss([
      photo(),
      photo({ slug: 'arbol-de-otono', color: '#000000', width: 1228 }),
    ]);
    assert.equal(
      css,
      '.ph-gato { --ph: #a1b2c3; --ar: 1.4794; }\n' +
        '.ph-arbol-de-otono { --ph: #000000; --ar: 0.8892; }\n',
    );
  });

  test('una foto cuadrada queda con proporción 1', () => {
    const css = placeholderCss([photo({ width: 800, height: 800 })]);
    assert.match(css, /--ar: 1;/);
  });

  test('la clase de la mesa coincide con la del CSS', () => {
    assert.equal(placeholderClass('gato'), 'ph-gato');
  });

  test('sin fotos queda un CSS vacío', () => {
    assert.equal(placeholderCss([]), '');
  });

  test('rechaza un color que no es hex de 6 cifras', () => {
    assert.throws(
      () => placeholderCss([photo({ color: 'red;}*{color:red' })]),
      /gato: color inválido/,
    );
  });

  test('rechaza un slug que rompería el selector', () => {
    assert.throws(
      () => placeholderCss([photo({ slug: 'gato {' })]),
      /slug inválido/,
    );
  });

  test('rechaza medidas que no son enteros positivos', () => {
    assert.throws(
      () => placeholderCss([photo({ height: 0 })]),
      /gato: medidas inválidas/,
    );
  });
});

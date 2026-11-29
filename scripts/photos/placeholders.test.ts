// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { placeholderClass, placeholderCss } from './placeholders.ts';

describe('placeholderCss', () => {
  test('da una clase por foto con su color dominante', () => {
    const css = placeholderCss([
      { slug: 'gato', color: '#a1b2c3' },
      { slug: 'arbol-de-otono', color: '#000000' },
    ]);
    assert.equal(
      css,
      '.ph-gato { --ph: #a1b2c3; }\n.ph-arbol-de-otono { --ph: #000000; }\n',
    );
  });

  test('la clase de la mesa coincide con la del CSS', () => {
    assert.equal(placeholderClass('gato'), 'ph-gato');
  });

  test('sin fotos queda un CSS vacío', () => {
    assert.equal(placeholderCss([]), '');
  });

  test('rechaza un color que no es hex de 6 cifras', () => {
    assert.throws(
      () => placeholderCss([{ slug: 'gato', color: 'red;}*{color:red' }]),
      /gato: color inválido/,
    );
  });

  test('rechaza un slug que rompería el selector', () => {
    assert.throws(
      () => placeholderCss([{ slug: 'gato {', color: '#a1b2c3' }]),
      /slug inválido/,
    );
  });
});

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { options, scrollRange } from './scroll.ts';

describe('scrollRange', () => {
  test('un elemento arriba de la página se recorre desde 0 hasta que su borde de abajo sale de la pantalla', () => {
    assert.deepEqual(
      scrollRange({ top: 0, height: 4800, viewport: 800, page: 7000 }),
      { start: 0, end: 4800 },
    );
  });

  test('un elemento al final de la página parte justo debajo de la pantalla y termina en el final de la página', () => {
    assert.deepEqual(
      scrollRange({ top: 5200, height: 1500, viewport: 800, page: 6700 }),
      { start: 4400, end: 5900 },
    );
  });

  test('falla si no hay nada que recorrer', () => {
    assert.throws(
      () => scrollRange({ top: 0, height: 500, viewport: 800, page: 800 }),
      /nada que recorrer/,
    );
  });
});

describe('options', () => {
  test('sin argumentos mide el visor en escritorio, con CPU ×6 y 5 corridas', () => {
    assert.deepEqual(options([]), {
      path: '/',
      selector: '.visor',
      viewport: { width: 1280, height: 800, scale: 1, mobile: false },
      cpu: 6,
      runs: 5,
      css: undefined,
    });
  });

  test('lee la ruta, el elemento, la pantalla, la CPU, las corridas y el CSS', () => {
    assert.deepEqual(
      options([
        '--path=/en/',
        '--selector=.table',
        '--viewport=360x800x2',
        '--cpu=1',
        '--runs=3',
        '--css=variante.css',
      ]),
      {
        path: '/en/',
        selector: '.table',
        viewport: { width: 360, height: 800, scale: 2, mobile: true },
        cpu: 1,
        runs: 3,
        css: 'variante.css',
      },
    );
  });

  test('una pantalla de 600 px de ancho ya no es móvil', () => {
    assert.equal(options(['--viewport=600x800x1.5']).viewport.mobile, false);
    assert.equal(options(['--viewport=600x800x1.5']).viewport.scale, 1.5);
  });

  test('rechaza una pantalla sin la forma ANCHOxALTOxDPR', () => {
    assert.throws(() => options(['--viewport=1280x800']), /ANCHOxALTOxDPR/);
  });

  test('rechaza corridas o CPU que no son enteros positivos', () => {
    assert.throws(() => options(['--runs=0']), /--runs/);
    assert.throws(() => options(['--cpu=dos']), /--cpu/);
  });

  test('rechaza una opción que no existe', () => {
    assert.throws(() => options(['--rapido']), /rapido/);
  });
});

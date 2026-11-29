// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { PhotoVariants } from '../scripts/photos/variants.ts';
import { joinGallery } from './gallery.ts';
import { photoSchema, type Photo } from './photos.ts';

function photo(id: string): Photo {
  return photoSchema.parse({
    id,
    original: `photos/originals/${id}.jpg`,
    title: { es: `Título ${id}`, en: `Title ${id}` },
    alt: { es: `Descripción de ${id}.`, en: `Description of ${id}.` },
  });
}

/** Manifiesto sintético: variantes de 480 y del ancho completo, en desorden. */
function variants(slug: string, width: number, height: number): PhotoVariants {
  const h = (w: number) => Math.round((w * height) / width);
  return {
    slug,
    width,
    height,
    color: '#102030',
    variants: [width, 480].flatMap((w) => [
      { format: 'jpeg', width: w, height: h(w), file: `${slug}-${w}.x.jpg` },
      { format: 'avif', width: w, height: h(w), file: `${slug}-${w}.x.avif` },
    ]),
    thumb: {
      format: 'jpeg',
      width: 24,
      height: h(24),
      file: `${slug}-24.x.jpg`,
    },
  };
}

describe('joinGallery', () => {
  test('une cada foto con sus variantes, ordenadas por ancho', () => {
    const [gato] = joinGallery([photo('gato')], [variants('gato', 2048, 1365)]);
    assert.ok(gato);
    assert.equal(gato.title.es, 'Título gato');
    assert.equal(
      gato.srcset.avif,
      '/photos/gato-480.x.avif 480w, /photos/gato-2048.x.avif 2048w',
    );
    assert.equal(
      gato.srcset.jpeg,
      '/photos/gato-480.x.jpg 480w, /photos/gato-2048.x.jpg 2048w',
    );
    assert.equal(gato.src, '/photos/gato-480.x.jpg');
    assert.equal(gato.share, '/photos/gato-2048.x.jpg');
    assert.deepEqual([gato.width, gato.height], [480, 320]);
    assert.equal(gato.portrait, false);
    // La del original, no la de la variante chica (480 × 320 sería 1,5).
    assert.equal(gato.ratio, 1.5004);
    assert.equal(gato.placeholder, 'ph-gato');
    assert.equal(gato.thumb, '/photos/gato-24.x.jpg');
  });

  test('respeta el orden del YAML y marca las verticales', () => {
    const gallery = joinGallery(
      [photo('torre'), photo('gato')],
      [variants('gato', 2048, 1365), variants('torre', 1365, 2048)],
    );
    assert.deepEqual(
      gallery.map(({ id, portrait }) => [id, portrait]),
      [
        ['torre', true],
        ['gato', false],
      ],
    );
  });

  test('para compartir usa la JPEG más chica de al menos 1200 px', () => {
    const entry = variants('gato', 2048, 1365);
    entry.variants.push({
      format: 'jpeg',
      width: 1440,
      height: 960,
      file: 'gato-1440.x.jpg',
    });
    const [gato] = joinGallery([photo('gato')], [entry]);
    assert.equal(gato?.share, '/photos/gato-1440.x.jpg');
  });

  test('falla si una foto del YAML no tiene variantes', () => {
    assert.throws(
      () => joinGallery([photo('gato')], []),
      /gato: no tiene variantes; corre `pnpm photos:build`/,
    );
  });

  test('falla si el manifiesto es de antes de la miniatura', () => {
    const { thumb: _, ...old } = variants('gato', 2048, 1365);
    assert.throws(
      () => joinGallery([photo('gato')], [old as PhotoVariants]),
      /gato: no tiene miniatura; corre `pnpm photos:build`/,
    );
  });

  test('falla si un original no está en el YAML', () => {
    assert.throws(
      () =>
        joinGallery(
          [photo('gato')],
          [variants('gato', 2048, 1365), variants('perro', 2048, 1365)],
        ),
      /perro: el original no está en content\/photos.yaml/,
    );
  });
});

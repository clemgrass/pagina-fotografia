// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import type { LoaderContext } from 'astro/loaders';

import { checkIndex, photoSchema, photosLoader, type Photo } from './photos.ts';

type DataEntry = Parameters<LoaderContext['store']['set']>[0];

/** Una entrada válida del YAML; cada test cambia solo lo que prueba. */
function entry(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    original: `photos/originals/${id}.jpg`,
    title: { es: `Título ${id}`, en: `Title ${id}` },
    alt: { es: `Descripción de ${id}.`, en: `Description of ${id}.` },
    ...extra,
  };
}

function photo(id: string, visor = false): Photo {
  return photoSchema.parse(entry(id, { visor }));
}

describe('photoSchema', () => {
  test('acepta una foto completa y deja visor en false si no viene', () => {
    const parsed = photoSchema.parse(entry('gato'));
    assert.equal(parsed.visor, false);
    assert.equal(parsed.title.en, 'Title gato');
  });

  test('rechaza una foto sin título en inglés', () => {
    const data = entry('gato', { title: { es: 'Gato' } });
    assert.equal(photoSchema.safeParse(data).success, false);
  });

  test('rechaza un alt en español vacío o con solo espacios', () => {
    for (const es of ['', '   ']) {
      const data = entry('gato', { alt: { es, en: 'A cat.' } });
      assert.equal(photoSchema.safeParse(data).success, false, `alt: "${es}"`);
    }
  });

  test('rechaza una clave que el esquema no conoce, como la cámara', () => {
    const data = entry('gato', { camara: 'Nikon FM2' });
    assert.equal(photoSchema.safeParse(data).success, false);
  });

  test('rechaza un original fuera de photos/originals o que no es JPEG', () => {
    for (const original of [
      'public/photos/gato.jpg',
      'photos/originals/gato.png',
      'photos/originals/../secreto.jpg',
    ]) {
      const data = entry('gato', { original });
      assert.equal(photoSchema.safeParse(data).success, false, original);
    }
  });
});

describe('checkIndex', () => {
  test('acepta un índice con exactamente una foto en el visor', () => {
    assert.doesNotThrow(() =>
      checkIndex([photo('gato', true), photo('perro'), photo('membrillo')]),
    );
  });

  test('rechaza un índice sin ninguna foto en el visor', () => {
    assert.throws(() => checkIndex([photo('gato'), photo('perro')]), /visor/);
  });

  test('rechaza un índice vacío', () => {
    assert.throws(() => checkIndex([]), /visor/);
  });

  test('rechaza dos fotos en el visor y nombra a las dos', () => {
    assert.throws(
      () => checkIndex([photo('gato', true), photo('perro', true)]),
      (error: Error) =>
        /visor/.test(error.message) &&
        error.message.includes('gato') &&
        error.message.includes('perro'),
    );
  });
});

/** Una entrada del YAML como texto. */
function yamlItem(id: string, visor = false): string {
  return [
    `- id: ${id}`,
    `  original: photos/originals/${id}.jpg`,
    ...(visor ? ['  visor: true'] : []),
    `  title: { es: Título ${id}, en: Title ${id} }`,
    `  alt: { es: Descripción de ${id}., en: Description of ${id}. }`,
    '',
  ].join('\n');
}

/**
 * Corre el loader con el `file()` real de Astro sobre un YAML temporal y un
 * contexto falso: store en memoria y `parseData` con el esquema. Devuelve los
 * id guardados, en orden. Con `yaml` en null, el archivo no existe.
 */
async function load(yaml: string | null): Promise<string[]> {
  const root = await mkdtemp(join(tmpdir(), 'photos-loader-'));
  try {
    if (yaml !== null) await writeFile(join(root, 'photos.yaml'), yaml);
    const entries = new Map<string, DataEntry>();
    const silent = () => {};
    const context = {
      collection: 'photos',
      config: { root: pathToFileURL(`${root}/`) },
      logger: { info: silent, debug: silent, warn: silent, error: silent },
      parseData: async ({ data }: { data: unknown }) => photoSchema.parse(data),
      store: {
        set: (entry: DataEntry) => entries.set(entry.id, entry) && true,
        clear: () => entries.clear(),
        values: () => [...entries.values()],
      },
    } as unknown as LoaderContext;
    await photosLoader('photos.yaml').load(context);
    return [...entries.keys()];
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe('photosLoader', () => {
  test('carga las fotos de un YAML válido en el orden del archivo', async () => {
    const yaml =
      yamlItem('perro') + yamlItem('gato', true) + yamlItem('membrillo');
    assert.deepEqual(await load(yaml), ['perro', 'gato', 'membrillo']);
  });

  test('falla si el YAML no existe', async () => {
    await assert.rejects(load(null), /photos\.yaml/);
  });

  test('falla si una entrada no tiene id, en vez de descartarla', async () => {
    const withoutId = yamlItem('perro').replace('- id: perro\n  ', '- ');
    await assert.rejects(load(yamlItem('gato', true) + withoutId), /id/);
  });

  test('falla si dos entradas repiten el id', async () => {
    const yaml = yamlItem('gato', true) + yamlItem('perro') + yamlItem('perro');
    await assert.rejects(load(yaml), /perro/);
  });

  test('falla si ninguna foto está en el visor', async () => {
    await assert.rejects(load(yamlItem('gato') + yamlItem('perro')), /visor/);
  });
});

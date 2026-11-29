// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Esquema del índice de fotos (content/photos.yaml). Un dato faltante hace
// fallar el build: no sale roto en el sitio.

import { file, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ORIGINAL = /^photos\/originals\/[a-z0-9]+(?:-[a-z0-9]+)*\.jpg$/;

/** Texto obligatorio: sin contenido real no sirve como título ni como alt. */
const text = z.string().trim().min(1);

/** El mismo texto en los dos idiomas del sitio (ADR 0008). */
const bilingual = z.strictObject({ es: text, en: text });

// Estricto: una clave mal escrita o que ya no se usa, como la cámara o el
// rollo (ADR 0019), falla en vez de quedar ignorada.
export const photoSchema = z.strictObject({
  id: z.string().regex(SLUG),
  original: z.string().regex(ORIGINAL),
  /** La foto que se enfoca en el visor de la portada; hay una sola. */
  visor: z.boolean().default(false),
  title: bilingual,
  alt: bilingual,
});

export type Photo = z.output<typeof photoSchema>;

/**
 * Reglas que cruzan entradas y que Zod no ve foto por foto.
 * Lanza un error con un mensaje claro si el índice no las cumple.
 */
export function checkIndex(photos: readonly Photo[]): void {
  const visor = photos.filter((photo) => photo.visor).map(({ id }) => id);
  if (visor.length === 0) {
    throw new Error('ninguna foto tiene `visor: true`; marca una');
  }
  if (visor.length > 1) {
    throw new Error(
      `solo una foto puede tener \`visor: true\`; ahora la tienen: ${visor.join(', ')}`,
    );
  }
}

type Logger = Parameters<Loader['load']>[0]['logger'];

/**
 * El loader `file()` de Astro anota sus problemas en el log y sigue: sin el
 * archivo deja la colección vacía y una entrada sin `id` la descarta. Aquí
 * cualquier error o aviso corta el build.
 */
function strictLogger(logger: Logger, fileName: string): Logger {
  const fail = (message: string): never => {
    throw new Error(`${fileName}: ${message}`);
  };
  return Object.assign(Object.create(logger) as Logger, {
    warn: fail,
    error: fail,
  });
}

/** `file()` estricto, con las reglas del índice completo. */
export function photosLoader(fileName: string): Loader {
  const base = file(fileName);
  return {
    name: 'photos-loader',
    load: async (context) => {
      await base.load({
        ...context,
        logger: strictLogger(context.logger, fileName),
      });
      const photos = context.store
        .values()
        .map((entry) => photoSchema.parse(entry.data));
      checkIndex(photos);
    },
  };
}

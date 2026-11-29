// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Une el índice (content/photos.yaml) con las variantes que generó
// `pnpm photos:build` (.cache/photos.json). Lo que no calza corta el build.

import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

import {
  aspectRatio,
  placeholderClass,
} from '../scripts/photos/placeholders.ts';
import type { PhotoVariants, Variant } from '../scripts/photos/variants.ts';
import type { Photo } from './photos.ts';

export interface GalleryPhoto extends Photo {
  /** Medidas de la variante más chica: dan la proporción a `<img>`. */
  width: number;
  height: number;
  portrait: boolean;
  /** Ancho / alto del original, igual que `--ar` en .cache/photos.css. */
  ratio: number;
  srcset: { avif: string; jpeg: string };
  /** La variante JPEG más chica, para `src`. */
  src: string;
  /** JPEG para `og:image`: la más chica de al menos 1200 px, o la mayor. */
  share: string;
  /** Clase con el color dominante (scripts/photos/placeholders.ts). */
  placeholder: string;
  /** JPEG de 24 px: la foto desenfocada del visor. */
  thumb: string;
}

const MANIFEST = '.cache/photos.json';

const srcset = (variants: Variant[]) =>
  variants.map(({ file, width }) => `/photos/${file} ${width}w`).join(', ');

export function joinGallery(
  photos: readonly Photo[],
  manifest: readonly PhotoVariants[],
): GalleryPhoto[] {
  const bySlug = new Map(manifest.map((entry) => [entry.slug, entry]));
  const indexed = new Set(photos.map((p) => basename(p.original, '.jpg')));
  for (const { slug } of manifest) {
    if (!indexed.has(slug)) {
      throw new Error(`${slug}: el original no está en content/photos.yaml`);
    }
  }

  return photos.map((photo) => {
    const entry = bySlug.get(basename(photo.original, '.jpg'));
    if (!entry) {
      throw new Error(
        `${photo.id}: no tiene variantes; corre \`pnpm photos:build\``,
      );
    }
    const sorted = entry.variants.toSorted((a, b) => a.width - b.width);
    const avif = sorted.filter((v) => v.format === 'avif');
    const jpeg = sorted.filter((v) => v.format === 'jpeg');
    const smallest = jpeg[0];
    if (!smallest) throw new Error(`${photo.id}: no tiene variantes JPEG`);
    // Un manifiesto de antes de la miniatura no la trae.
    if (!entry.thumb) {
      throw new Error(
        `${photo.id}: no tiene miniatura; corre \`pnpm photos:build\``,
      );
    }
    const share = jpeg.find((v) => v.width >= 1200) ?? jpeg.at(-1) ?? smallest;
    return {
      ...photo,
      width: smallest.width,
      height: smallest.height,
      portrait: entry.height > entry.width,
      ratio: aspectRatio(entry.width, entry.height),
      srcset: { avif: srcset(avif), jpeg: srcset(jpeg) },
      src: `/photos/${smallest.file}`,
      share: `/photos/${share.file}`,
      placeholder: placeholderClass(entry.slug),
      thumb: `/photos/${entry.thumb.file}`,
    };
  });
}

/** La galería completa, para las páginas. */
export async function loadGallery(
  photos: readonly Photo[],
): Promise<GalleryPhoto[]> {
  const manifest = JSON.parse(
    await readFile(MANIFEST, 'utf8'),
  ) as PhotoVariants[];
  return joinGallery(photos, manifest);
}

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Acceso a la galería desde las páginas. Aparte de gallery.ts, porque
// astro:content solo existe dentro del build y los tests no lo cargan.

import { getCollection } from 'astro:content';

import { type GalleryPhoto, loadGallery } from './gallery.ts';

let cache: Promise<GalleryPhoto[]> | undefined;

/** La galería en el orden del YAML; se arma una vez por build. */
export function getGallery(): Promise<GalleryPhoto[]> {
  cache ??= getCollection('photos').then((entries) =>
    loadGallery(entries.map(({ data }) => data)),
  );
  return cache;
}

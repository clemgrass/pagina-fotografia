// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import { defineCollection } from 'astro:content';

import { photoSchema, photosLoader } from './photos.ts';

// El orden del YAML es el orden de la galería.
const photos = defineCollection({
  loader: photosLoader('content/photos.yaml'),
  schema: photoSchema,
});

export const collections = { photos };

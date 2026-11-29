// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Color de fondo de cada foto mientras carga. La CSP no deja `style` inline
// (ADR 0007): va como una clase por foto en un CSS que el build empaqueta.

export const PLACEHOLDER_CSS = '.cache/photos.css';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{6}$/;

export function placeholderClass(slug: string): string {
  return `ph-${slug}`;
}

/**
 * Una regla por foto con `--ph`. Valida cada valor: lo que entra al CSS no
 * puede cerrar la regla ni el selector.
 */
export function placeholderCss(
  photos: readonly { slug: string; color: string }[],
): string {
  return photos
    .map(({ slug, color }) => {
      if (!SLUG.test(slug)) throw new Error(`slug inválido: ${slug}`);
      if (!HEX.test(color)) throw new Error(`${slug}: color inválido`);
      return `.${placeholderClass(slug)} { --ph: ${color}; }\n`;
    })
    .join('');
}

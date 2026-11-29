// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Color y proporción de cada foto, para mostrarla mientras carga y darle su
// tamaño desde el primer render. La CSP no deja `style` inline (ADR 0007): van
// como una clase por foto en un CSS que el build empaqueta.

export const PLACEHOLDER_CSS = '.cache/photos.css';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{6}$/;

export function placeholderClass(slug: string): string {
  return `ph-${slug}`;
}

/** Ancho / alto con 4 decimales: el mismo valor en el CSS y en `sizes`. */
export function aspectRatio(width: number, height: number): number {
  return Number((width / height).toFixed(4));
}

interface PlaceholderPhoto {
  slug: string;
  color: string;
  width: number;
  height: number;
}

/**
 * Una regla por foto con `--ph` (color) y `--ar` (ancho / alto). Valida cada
 * valor: lo que entra al CSS no puede cerrar la regla ni el selector.
 */
export function placeholderCss(photos: readonly PlaceholderPhoto[]): string {
  return photos
    .map(({ slug, color, width, height }) => {
      if (!SLUG.test(slug)) throw new Error(`slug inválido: ${slug}`);
      if (!HEX.test(color)) throw new Error(`${slug}: color inválido`);
      if (![width, height].every((n) => Number.isInteger(n) && n > 0)) {
        throw new Error(`${slug}: medidas inválidas`);
      }
      const ratio = aspectRatio(width, height);
      return `.${placeholderClass(slug)} { --ph: ${color}; --ar: ${ratio}; }\n`;
    })
    .join('');
}

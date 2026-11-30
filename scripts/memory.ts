// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Presupuestos de memoria (ADR 0010): píxeles decodificados, heap de JS y
// nodos del DOM. Los mide e2e/memory.spec.ts en Chromium móvil. Un tope solo
// cambia en un PR con su motivo.

/** 2²⁰ bytes. */
export const MB = 2 ** 20;

export interface Memory {
  /** Bytes de las imágenes decodificadas, a 4 bytes por píxel. */
  decoded: number;
  /** Heap de JS en uso, después de recolectar basura. */
  heap: number;
  nodes: number;
}

/**
 * Topes en 360×800 con DPR 2, decididos el 2026-11-29. Medido ese día:
 * portada 10,3 MB / 1,5 MB / 424 nodos; una foto 2,4 MB / 0,7 MB / 70 nodos.
 * 12 MB atrapa la regresión a la variante de 480 en la mesa (~20 MB).
 */
export const BUDGETS = {
  home: { decoded: 12 * MB, heap: 4 * MB, nodes: 600 },
  photo: { decoded: 4 * MB, heap: 4 * MB, nodes: 600 },
} as const satisfies Record<string, Memory>;

interface Size {
  width: number;
  height: number;
}

/** Lo que ocupan decodificadas: ancho × alto × 4 bytes (RGBA). */
export function decodedBytes(images: readonly Size[]): number {
  let total = 0;
  for (const { width, height } of images) {
    const valid = (n: number) => Number.isInteger(n) && n > 0;
    if (!valid(width) || !valid(height)) {
      throw new Error(
        `Imagen sin decodificar o mal medida: ${width}×${height}`,
      );
    }
    total += width * height * 4;
  }
  return total;
}

const mb = (bytes: number) =>
  `${(bytes / MB).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/** Una línea por cada medida que pasa su tope; vacío si todo cabe. */
export function memoryProblems(measure: Memory, budget: Memory): string[] {
  const checks = [
    ['píxeles decodificados', measure.decoded, budget.decoded, mb],
    ['heap de JS', measure.heap, budget.heap, mb],
    ['nodos del DOM', measure.nodes, budget.nodes, String],
  ] as const;
  return checks
    .filter(([, value, limit]) => value > limit)
    .map(
      ([name, value, limit, format]) =>
        `${name}: ${format(value)}, sobre el tope de ${format(limit)}`,
    );
}

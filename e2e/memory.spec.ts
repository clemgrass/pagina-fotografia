// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Prueba de memoria (ADR 0010): recorre cada página entera en Chromium móvil y
// mide los píxeles decodificados, y por CDP el heap de JS y los nodos del DOM.

import { expect, type Page, test } from '@playwright/test';

import {
  BUDGETS,
  decodedBytes,
  type Memory,
  memoryProblems,
} from '../scripts/memory.ts';

/** Baja de a una pantalla hasta el final, para que carguen las lazy. */
async function walk(page: Page) {
  for (let y = 0; ; y += 600) {
    const height = await page.evaluate((top) => {
      window.scrollTo(0, top);
      return document.documentElement.scrollHeight;
    }, y);
    if (y > height) break;
    // Da tiempo a que el umbral de loading="lazy" pida las imágenes.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    );
  }
  await page.waitForLoadState('networkidle');
}

async function measure(page: Page): Promise<Memory> {
  // Con srcset, naturalWidth viene dividido por la densidad elegida: los
  // píxeles reales salen de cargar currentSrc sin srcset, desde la caché.
  const sizes = await page.evaluate(() =>
    Promise.all(
      [...document.images]
        .filter((img) => img.complete && img.naturalWidth > 0)
        .map(async (img) => {
          const real = new Image();
          real.src = img.currentSrc;
          await real.decode();
          return { width: real.naturalWidth, height: real.naturalHeight };
        }),
    ),
  );
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const metric = (name: string) =>
    metrics.find((m) => m.name === name)?.value ?? Number.NaN;
  return {
    decoded: decodedBytes(sizes),
    heap: metric('JSHeapUsedSize'),
    nodes: metric('Nodes'),
  };
}

test('la portada recorrida entera, con la mesa prendida, cabe en su presupuesto', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('label:has(#light)').click();
  await walk(page);
  const memory = await measure(page);
  test
    .info()
    .annotations.push({ type: 'memoria', description: JSON.stringify(memory) });
  expect(memoryProblems(memory, BUDGETS.home)).toEqual([]);
});

test('una página de foto cabe en su presupuesto', async ({ page }) => {
  await page.goto('/anden-del-metro/');
  await walk(page);
  const memory = await measure(page);
  test
    .info()
    .annotations.push({ type: 'memoria', description: JSON.stringify(memory) });
  expect(memoryProblems(memory, BUDGETS.photo)).toEqual([]);
});

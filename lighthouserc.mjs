// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Lighthouse CI con los presupuestos de la galería (ADR 0010 y 0024): perfil
// móvil por defecto (Slow 4G simulado y CPU ×4), 3 corridas y la mediana.

import { chromium } from '@playwright/test';

const PORT = 4402;
const KB = 1024;
const PAGES = ['/', '/en/', '/anden-del-metro/'];

/**
 * Tope como `error`, sobre la mediana de las corridas. Sin `aggregationMethod`,
 * LHCI usa `optimistic`: se quedaría con la mejor corrida.
 */
const max = (maxNumericValue) => [
  'error',
  { maxNumericValue, aggregationMethod: 'median' },
];

export default {
  ci: {
    collect: {
      // Las mismas cabeceras y la misma compresión que Cloudflare.
      startServerCommand: `node scripts/perf/serve.ts ${PORT}`,
      startServerReadyPattern: 'dist/ en',
      url: PAGES.map((page) => `http://127.0.0.1:${PORT}${page}`),
      numberOfRuns: 3,
      // El Chromium de Playwright: una sola fuente de navegador en local y en la CI.
      chromePath: chromium.executablePath(),
      // Igual que los tests de Playwright, que lanzan Chromium sin sandbox
      // (`chromiumSandbox: false` por defecto). Solo abre nuestro dist/.
      settings: { chromeFlags: '--no-sandbox' },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': max(1800),
        'cumulative-layout-shift': max(0.01),
        'total-blocking-time': max(50),
        // HTML + CSS ≤ 35 KB, partido en dos (ADR 0024).
        'resource-summary:document:size': max(15 * KB),
        'resource-summary:stylesheet:size': max(20 * KB),
        // 0 KB de JS: ni un archivo.
        'resource-summary:script:count': max(0),
        'resource-summary:image:size': max(200 * KB),
        'resource-summary:total:size': max(300 * KB),
      },
    },
    // Los reportes quedan en disco: nada sale de la máquina.
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reportes' },
  },
};

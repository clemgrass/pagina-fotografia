// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Lighthouse CI con los presupuestos de la galería (ADR 0010 y 0024): perfil
// móvil por defecto (Slow 4G simulado y CPU ×4), 5 corridas y la mediana.

import { chromium } from '@playwright/test';

const PORT = 4402;
const KB = 1024;
// Sin /en/: mismo CSS, mismas imágenes y el mismo HTML que /, y sumaba ~70 s
// a la CI. Playwright la sigue probando.
const PAGES = ['/', '/anden-del-metro/'];
const CI = Boolean(process.env.CI);

/**
 * Tope sobre la mediana de las corridas. Sin `aggregationMethod`, LHCI usa
 * `optimistic`: se quedaría con la mejor corrida.
 */
const max = (maxNumericValue, level = 'error') => [
  level,
  { maxNumericValue, aggregationMethod: 'median' },
];

// El TBT simulado multiplica el tiempo observado en el hilo principal: con la
// máquina cargada sube hasta 7 veces aunque la página no cambie. Bloquea solo
// en la CI, que corre en un runner dedicado (ADR 0024).
if (!CI && !process.env.LHCI_TBT_AVISADO) {
  process.env.LHCI_TBT_AVISADO = '1';
  console.warn(
    '\n⚠ El TBT solo avisa en local; la CI lo hace cumplir (ADR 0024).\n',
  );
}

export default {
  ci: {
    collect: {
      // Las mismas cabeceras y la misma compresión que Cloudflare.
      startServerCommand: `node scripts/perf/serve.ts ${PORT}`,
      startServerReadyPattern: 'dist/ en',
      url: PAGES.map((page) => `http://127.0.0.1:${PORT}${page}`),
      // Con 5, la mediana aguanta 2 corridas raras, también en el runner.
      numberOfRuns: 5,
      // El Chromium de Playwright: una sola fuente de navegador en local y en la CI.
      chromePath: chromium.executablePath(),
      settings: {
        // Igual que los tests de Playwright, que lanzan Chromium sin sandbox
        // (`chromiumSandbox: false` por defecto). Solo abre nuestro dist/.
        chromeFlags: '--no-sandbox',
        // Sin la captura de la página entera (~1,5 s por corrida, porque la
        // portada mide ~6000 px): ninguna aserción la usa.
        disableFullPageScreenshot: true,
      },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': max(1800),
        'cumulative-layout-shift': max(0.01),
        'total-blocking-time': max(50, CI ? 'error' : 'warn'),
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

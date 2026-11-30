// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Pruebas en el navegador sobre dist/ (ADR 0011): Chromium, Firefox y WebKit,
// en móvil y escritorio. WebKit corre solo donde puede (ADR 0022).

import { defineConfig, webkit } from '@playwright/test';

const PORT = 4401;
const CI = Boolean(process.env.CI);

/**
 * El WebKit de Playwright es una build de Ubuntu y Debian: en otras distros
 * puede no arrancar por bibliotecas del sistema. En la CI no se pregunta:
 * ahí tiene que correr. El resultado va a una variable de entorno para que
 * los workers, que vuelven a cargar este archivo, no lo prueben de nuevo.
 */
async function webkitRuns(): Promise<boolean> {
  if (CI) return true;
  try {
    await (await webkit.launch()).close();
    return true;
  } catch {
    return false;
  }
}
process.env.PW_WEBKIT ??= String(await webkitRuns());
const withWebkit = process.env.PW_WEBKIT === 'true';
if (!withWebkit && !process.env.TEST_WORKER_INDEX) {
  console.warn(
    '\n⚠ WebKit no arranca en este sistema: corren Chromium y Firefox.' +
      '\n  La CI sí corre WebKit (ADR 0022).\n',
  );
}

const SCREENS = {
  movil: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 },
  escritorio: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
const MEMORY = /memory\.spec\.ts$/;
const BROWSERS = [
  'chromium' as const,
  'firefox' as const,
  ...(withWebkit ? ['webkit' as const] : []),
];

export default defineConfig({
  testDir: 'e2e',
  // Un `.only` olvidado haría pasar el check sin correr el resto (ADR 0011).
  forbidOnly: true,
  fullyParallel: true,
  // Con 4 GB de RAM, tres navegadores en paralelo ya son bastante.
  workers: CI ? 2 : 3,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [
    ...BROWSERS.flatMap((browserName) =>
      Object.entries(SCREENS).map(([screen, device]) => ({
        name: `${browserName}-${screen}`,
        testIgnore: MEMORY,
        use: { browserName, ...device },
      })),
    ),
    // La memoria se mide por CDP: solo Chromium, en móvil (ADR 0010).
    {
      name: 'memoria',
      testMatch: MEMORY,
      use: { browserName: 'chromium', ...SCREENS.movil },
    },
  ],
  // Las mismas cabeceras que Cloudflare, CSP incluida.
  webServer: {
    command: `node scripts/perf/serve.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
});

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Recorrido del sitio en cada navegador y pantalla (ADR 0011): accesibilidad
// con axe, consola limpia (la CSP incluida), sin scroll horizontal, y la mesa,
// la foto y la vuelta en los dos idiomas.

import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { type Lang, prefix, text } from '../src/i18n.ts';

const PHOTO = 'anden-del-metro';
const PAGES = ['/', '/en/', `/${PHOTO}/`, `/en/${PHOTO}/`, '/no-existe/'];
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Errores de consola y de la página, desde que se llama hasta el final. Más
 * los avisos sobre cabeceras, que también vienen de _headers (ADR 0023).
 */
function consoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const header = /Permissions-Policy|Content-Security-Policy/;
    if (message.type() === 'warning' && header.test(message.text())) {
      errors.push(message.text());
      return;
    }
    if (message.type() !== 'error') return;
    // Chromium registra el 404 de la propia página 404: es lo esperado.
    const own = message.location().url === page.url();
    if (own && message.text().includes('404')) return;
    errors.push(message.text());
  });
  return errors;
}

async function axeViolations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .analyze();
  return violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`,
  );
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
}

/**
 * Prende la mesa con un clic en el dibujo del interruptor, como una persona:
 * el checkbox queda debajo del SVG, dentro del mismo <label>.
 */
async function turnOn(page: Page, lang: Lang) {
  const light = page.getByRole('switch', { name: text[lang].light });
  await light.locator('xpath=ancestor::label').click();
}

for (const path of PAGES) {
  test(`${path} pasa axe, sin errores en la consola ni scroll horizontal`, async ({
    page,
  }) => {
    const errors = consoleErrors(page);
    await page.goto(path);
    expect(await axeViolations(page)).toEqual([]);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  // Las licencias, el crédito y el otro idioma van una sola vez, al final de
  // la portada. La página de foto y la 404 quedan solo con su contenido.
  const home = path === '/' || path === '/en/';
  test(`${path} ${home ? 'termina con' : 'no tiene'} el pie de licencias`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.getByRole('contentinfo')).toHaveCount(home ? 1 : 0);
  });
}

for (const lang of ['es', 'en'] satisfies Lang[]) {
  const t = text[lang];
  const home = `${prefix(lang)}/`;

  test(`${lang}: el interruptor prende la mesa, que sigue pasando axe`, async ({
    page,
  }) => {
    await page.goto(home);
    const light = page.getByRole('switch', { name: t.light });
    await expect(light).not.toBeChecked();
    await turnOn(page, lang);
    await expect(light).toBeChecked();
    expect(await axeViolations(page)).toEqual([]);
  });

  test(`${lang}: clic en una foto y vuelta a la mesa prendida`, async ({
    page,
  }) => {
    await page.goto(home);
    await turnOn(page, lang);
    const frame = page.locator(`#c-${PHOTO}`);
    const title = await frame.getByRole('img').getAttribute('alt');
    await frame.click();

    await expect(page).toHaveURL(`${prefix(lang)}/${PHOTO}/`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title!);

    await page.getByRole('link', { name: t.back }).click();
    await expect(page).toHaveURL(`${home}#c-${PHOTO}`);
    // El ancla deja el cuadro a la vista, bajo el visor de 500–600svh.
    await expect(frame).toBeInViewport();
    // Sin JS el checkbox vuelve sin marcar: el :target del cuadro prende la
    // mesa y muestra el enlace para apagarla.
    await expect(page.getByRole('link', { name: t.turnOff })).toBeVisible();
  });

  // La mesa empieza bajo el visor, fuera de la pantalla: el teclado tiene que
  // llegar igual, y cada foco quedar a la vista.
  test(`${lang}: con el teclado se llega al interruptor y a las fotos`, async ({
    page,
    browserName,
  }) => {
    // En WebKit, Tab no enfoca enlaces salvo que el usuario lo active en
    // Safari ("Presionar Tab para resaltar cada ítem").
    const next = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.goto(home);
    await page.keyboard.press('Tab');
    const light = page.getByRole('switch', { name: t.light });
    await expect(light).toBeFocused();
    await expect(light).toBeInViewport();

    await page.keyboard.press(next);
    const first = page.getByRole('list').getByRole('link').first();
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();
  });
}

test('con menos movimiento no corre ninguna animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

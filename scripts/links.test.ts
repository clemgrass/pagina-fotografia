// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { checkLinks } from './links.ts';

const SITE = 'https://foto.example.org';

/** Un dist/ mínimo: la portada enlaza a sí misma, a /en/ y a la URL absoluta. */
async function fakeDist(root: string, extra = '') {
  await mkdir(join(root, 'en'));
  await writeFile(join(root, '_headers'), '/*\n  X-Prueba: 1\n');
  await writeFile(join(root, '404.html'), '<h1>velado</h1>');
  await writeFile(
    join(root, 'en', 'index.html'),
    '<h1 id="arriba">home</h1><a href="/">es</a>',
  );
  await writeFile(
    join(root, 'index.html'),
    `<link rel="canonical" href="${SITE}/">
<link rel="alternate" hreflang="en" href="${SITE}/en/">
<h1 id="titulo">portada</h1>
<a href="/en/#arriba">en</a> <a href="#titulo">título</a>
<a href="https://example.invalid/">externo</a>
${extra}`,
  );
}

describe('checkLinks', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'links-test-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('un dist/ sano no tiene enlaces rotos', async () => {
    await fakeDist(root);
    assert.deepEqual((await checkLinks(root, SITE)).broken, []);
  });

  test('cuenta las páginas y recursos que revisó, para no pasar en vacío', async () => {
    await fakeDist(root);
    // La portada, su canonical, y el hreflang y el <a> a /en/. Las anclas se
    // revisan dentro de su enlace y el externo se salta: no suman.
    assert.equal((await checkLinks(root, SITE)).checked, 4);
  });

  test('no visita los enlaces externos', async () => {
    // example.invalid no resuelve nunca: si lo visitara, saldría roto.
    await fakeDist(root);
    const { broken } = await checkLinks(root, SITE);
    assert.ok(!broken.some(({ url }) => url.includes('example.invalid')));
  });

  test('reporta una página que no existe, con la página que la enlaza', async () => {
    await fakeDist(root, '<a href="/no-existe/">roto</a>');
    const { broken } = await checkLinks(root, SITE);
    assert.equal(broken.length, 1);
    assert.match(broken[0]!.url, /\/no-existe\/$/);
    assert.match(broken[0]!.parent, /\/$/);
  });

  test('reporta un ancla que no existe en la página de destino', async () => {
    await fakeDist(root, '<a href="/en/#falta">ancla</a>');
    const { broken } = await checkLinks(root, SITE);
    assert.equal(broken.length, 1);
    assert.match(broken[0]!.url, /\/en\/#falta$/);
  });

  test('revisa las URLs absolutas del propio sitio contra dist/', async () => {
    await fakeDist(
      root,
      `<meta property="og:image" content="${SITE}/falta.jpg">
<a href="${SITE}/tampoco/">absoluto</a>`,
    );
    const { broken } = await checkLinks(root, SITE);
    assert.deepEqual(broken.map(({ url }) => new URL(url).pathname).sort(), [
      '/falta.jpg',
      '/tampoco/',
    ]);
  });
});

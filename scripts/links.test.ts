// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { brokenLine, checkLinks, checkSite } from './links.ts';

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

describe('checkSite', () => {
  const servers: Server[] = [];

  /** Un servidor con páginas fijas; lo demás da 404. Devuelve su origen. */
  async function serve(pages: Record<string, string>): Promise<string> {
    const server = createServer((request, response) => {
      const body = pages[request.url ?? ''];
      response
        .writeHead(body === undefined ? 404 : 200, {
          'content-type': 'text/html',
        })
        .end(body ?? '');
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });

  test('revisa los enlaces externos del sitio publicado', async () => {
    const outside = await serve({ '/ok': '<h1>afuera</h1>' });
    const site = await serve({ '/': `<a href="${outside}/ok">afuera</a>` });
    const { checked, broken } = await checkSite(`${site}/`);
    assert.deepEqual(broken, []);
    assert.equal(checked, 2);
  });

  test('reporta un enlace externo roto, con la página que lo enlaza', async () => {
    const outside = await serve({});
    const site = await serve({
      '/': '<a href="/pagina/">página</a>',
      '/pagina/': `<a href="${outside}/roto">roto</a>`,
    });
    const { broken } = await checkSite(`${site}/`);
    assert.deepEqual(broken, [
      { url: `${outside}/roto`, parent: `${site}/pagina/`, status: 404 },
    ]);
  });

  test('no recorre las páginas del sitio externo', async () => {
    const outside = await serve({ '/ok': '<a href="/roto">roto afuera</a>' });
    const site = await serve({ '/': `<a href="${outside}/ok">afuera</a>` });
    assert.deepEqual((await checkSite(`${site}/`)).broken, []);
  });

  test('si el sitio publicado no responde, lo reporta roto', async () => {
    const site = await serve({});
    const { checked, broken } = await checkSite(`${site}/`);
    assert.equal(checked, 0);
    assert.equal(broken.length, 1);
  });
});

describe('brokenLine', () => {
  test('da el estado, el enlace y la página que lo enlaza', () => {
    assert.equal(
      brokenLine({
        url: 'https://otro.example.org/x',
        parent: `${SITE}/`,
        status: 404,
      }),
      `- \`404\` https://otro.example.org/x, enlazado desde ${SITE}/`,
    );
  });

  test('si lo roto es la página donde parte el recorrido, lo dice', () => {
    assert.equal(
      brokenLine({ url: `${SITE}/`, parent: '', status: 404 }),
      `- \`404\` ${SITE}/, donde parte el recorrido`,
    );
  });

  test('sin estado HTTP, por un error de red, dice error', () => {
    assert.equal(
      brokenLine({ url: `${SITE}/`, parent: '', status: undefined }),
      `- \`error\` ${SITE}/, donde parte el recorrido`,
    );
  });
});

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';

import { serveDist } from './serve.ts';

describe('serveDist', () => {
  let root: string;
  let base: string;
  let close: () => void;

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'serve-test-'));
    await mkdir(join(root, 'en'));
    await writeFile(join(root, 'index.html'), '<h1>portada</h1>');
    await writeFile(join(root, 'en', 'index.html'), '<h1>home</h1>');
    await writeFile(join(root, 'foto.avif'), 'avif');
    await writeFile(join(root, '404.html'), '<h1>velado</h1>');
    await writeFile(
      join(root, '_headers'),
      "/*\n  Content-Security-Policy: default-src 'self'\n  Strict-Transport-Security: max-age=1\n/en/*\n  X-Idioma: en\n",
    );
    const server = await serveDist(root, 0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
  after(async () => {
    close();
    await rm(root, { recursive: true, force: true });
  });

  test('sirve el index.html de una carpeta con las cabeceras de _headers', async () => {
    const response = await fetch(`${base}/en/`);
    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get('content-type'),
      'text/html; charset=utf-8',
    );
    assert.equal(
      response.headers.get('content-security-policy'),
      "default-src 'self'",
    );
    assert.equal(response.headers.get('x-idioma'), 'en');
    assert.equal(await response.text(), '<h1>home</h1>');
  });

  test('sin HSTS, que en http://127.0.0.1 no sirve', async () => {
    const response = await fetch(`${base}/`);
    assert.equal(response.headers.get('strict-transport-security'), null);
  });

  test('da el tipo de cada archivo por su extensión', async () => {
    const response = await fetch(`${base}/foto.avif`);
    assert.equal(response.headers.get('content-type'), 'image/avif');
  });

  test('lo que no existe es la 404 de dist/', async () => {
    const response = await fetch(`${base}/no-existe/`);
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '<h1>velado</h1>');
  });

  // node:http con `path` y no una URL: `new URL` y fetch normalizan `..`.
  for (const path of ['/../package.json', '/%2e%2e/package.json']) {
    test(`rechaza ${path}, que sale de dist/`, async () => {
      const status = await new Promise((resolve, reject) =>
        get(
          { host: '127.0.0.1', port: new URL(base).port, path },
          (response) => {
            response.resume();
            resolve(response.statusCode);
          },
        ).on('error', reject),
      );
      assert.equal(status, 400);
    });
  }
});

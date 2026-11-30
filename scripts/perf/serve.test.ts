// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { get, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import { insideRoot, serveDist } from './serve.ts';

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
  const status = (path: string) =>
    new Promise((resolve, reject) =>
      get({ host: '127.0.0.1', port: new URL(base).port, path }, (response) => {
        response.resume();
        resolve(response.statusCode);
      }).on('error', reject),
    );

  for (const path of ['/../package.json', '/%2e%2e/package.json']) {
    test(`rechaza ${path}, que sale de dist/`, async () => {
      assert.equal(await status(path), 400);
    });
  }

  test('rechaza una ruta mal codificada y sigue sirviendo', async () => {
    assert.equal(await status('/%E0%A4%A'), 400);
    assert.equal(await status('/'), 200);
  });

  // Sin fetch: descomprime solo y no deja ver los bytes que llegan.
  const raw = (path: string, encoding?: string) =>
    new Promise<{ headers: IncomingHttpHeaders; body: Buffer }>(
      (resolve, reject) =>
        get(
          {
            host: '127.0.0.1',
            port: new URL(base).port,
            path,
            headers: encoding ? { 'accept-encoding': encoding } : {},
          },
          (response) => {
            const chunks: Buffer[] = [];
            response.on('data', (chunk: Buffer) => chunks.push(chunk));
            response.on('end', () =>
              resolve({
                headers: response.headers,
                body: Buffer.concat(chunks),
              }),
            );
          },
        ).on('error', reject),
    );

  test('comprime el HTML con brotli si el navegador lo acepta, como Cloudflare', async () => {
    const { headers, body } = await raw('/', 'gzip, deflate, br, zstd');
    assert.equal(headers['content-encoding'], 'br');
    assert.equal(headers.vary, 'accept-encoding');
    assert.equal(brotliDecompressSync(body).toString(), '<h1>portada</h1>');
  });

  test('con solo gzip, comprime con gzip', async () => {
    const { headers, body } = await raw('/en/', 'gzip');
    assert.equal(headers['content-encoding'], 'gzip');
    assert.equal(gunzipSync(body).toString(), '<h1>home</h1>');
  });

  test('sin Accept-Encoding entrega el archivo tal cual', async () => {
    const { headers, body } = await raw('/');
    assert.equal(headers['content-encoding'], undefined);
    assert.equal(body.toString(), '<h1>portada</h1>');
  });

  test('no comprime las fotos: ya vienen comprimidas', async () => {
    const { headers, body } = await raw('/foto.avif', 'br, gzip');
    assert.equal(headers['content-encoding'], undefined);
    assert.equal(body.toString(), 'avif');
  });
});

describe('insideRoot', () => {
  test('acepta un archivo dentro de la raíz', () => {
    assert.equal(
      insideRoot('/srv/dist', 'en/index.html'),
      '/srv/dist/en/index.html',
    );
  });

  test('rechaza un archivo que resuelve fuera de la raíz', () => {
    assert.equal(insideRoot('/srv/dist', '../package.json'), undefined);
    assert.equal(insideRoot('/srv/dist', '../dist-vecino/x'), undefined);
  });

  test('rechaza la raíz misma', () => {
    assert.equal(insideRoot('/srv/dist', ''), undefined);
  });
});

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Sirve dist/ con las cabeceras de su _headers, como Cloudflare: CSP y
// Speculation-Rules incluidas. `astro preview` no las aplica. Solo para medir
// en local. Uso: node scripts/perf/serve.ts [puerto]

import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

import { headersFor, parseHeaders } from '../headers.ts';
import { distFile } from '../smoke.ts';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
};

/**
 * La ruta absoluta de `file` si queda dentro de `root`. Además de distFile:
 * en Windows `\` también separa, y `..\` se le escaparía.
 */
export function insideRoot(root: string, file: string): string | undefined {
  const base = resolve(root);
  const full = resolve(base, file);
  return full.startsWith(base + sep) ? full : undefined;
}

/** La ruta pedida y su archivo, o nada si está mal codificada o sale de dist/. */
function requested(root: string, url: string) {
  try {
    // Sin `new URL`: normalizaría `..` antes de que distFile lo vea.
    const path = decodeURIComponent(url.split('?')[0] ?? '/');
    const file = insideRoot(root, distFile(path));
    return file && { path, file };
  } catch {
    return undefined;
  }
}

/** Escucha en 127.0.0.1; con el puerto 0, en uno libre. */
export async function serveDist(root: string, port: number): Promise<Server> {
  const rules = parseHeaders(await readFile(join(root, '_headers'), 'utf8'));
  const server = createServer(async (request, response) => {
    const asked = requested(root, request.url ?? '/');
    if (!asked) {
      response.writeHead(400).end();
      return;
    }

    const { path } = asked;
    let { file } = asked;
    let status = 200;
    let body = await readFile(file).catch(() => undefined);
    if (!body) {
      status = 404;
      file = join(root, '404.html');
      body = await readFile(file);
    }
    const headers = headersFor(rules, path);
    // En http://127.0.0.1 no sirve, y el navegador lo recordaría.
    delete headers['strict-transport-security'];
    response
      .writeHead(status, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
        ...headers,
      })
      .end(body);
  });
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  return server;
}

if (import.meta.main) {
  const server = await serveDist('dist', Number(process.argv[2] ?? 4400));
  const { port } = server.address() as { port: number };
  console.log(`dist/ en http://127.0.0.1:${port}`);
}

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Enlaces rotos (ADR 0011). Sin argumentos, los internos de dist/, anclas
// incluidas: las URLs absolutas del propio sitio (canonical, hreflang,
// og:image) se revisan contra dist/ y las externas se saltan. Con --publicado,
// todos los del sitio publicado, externos incluidos: lo corre un job semanal.
// Uso: node scripts/links.ts [--publicado]

import type { AddressInfo } from 'node:net';

import { check, type LinkResult, LinkState } from 'linkinator';

import config from '../astro.config.ts';
import { serveDist } from './perf/serve.ts';

export interface BrokenLink {
  url: string;
  parent: string;
  status: number | undefined;
}

export interface LinkReport {
  /** Enlaces revisados con éxito: si es 0, el chequeo no revisó nada. */
  checked: number;
  broken: BrokenLink[];
}

/** Revisa los enlaces de `root`, con `site` como el origen del sitio publicado. */
export async function checkLinks(
  root: string,
  site: string,
): Promise<LinkReport> {
  const server = await serveDist(root, 0);
  const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const published = `${new URL(site).origin}/`;
  try {
    const { links } = await check({
      path: local,
      recurse: true,
      checkFragments: true,
      checkCss: true,
      // Una redirección interna es un enlace que apunta mal.
      redirects: 'error',
      // linkinator decide el skip con la URL antes de reescribirla.
      linksToSkip: async (url) =>
        !url.startsWith(local) && !url.startsWith(published),
      urlRewriteExpressions: [
        {
          pattern: new RegExp(`^${RegExp.escape(published)}`),
          replacement: local,
        },
      ],
    });
    return report(links);
  } finally {
    server.close();
  }
}

/**
 * Recorre el sitio publicado desde `url` y revisa todos sus enlaces, externos
 * incluidos, sin recorrer los sitios externos. Lo corre el job semanal: los
 * enlaces internos ya los revisa `checkLinks` en cada PR.
 */
export async function checkSite(url: string): Promise<LinkReport> {
  const { links } = await check({
    path: url,
    recurse: true,
    // Pocas conexiones a la vez y un límite por pedido, para no martillar a
    // nadie ni quedar colgado. Un 429 con Retry-After se reintenta.
    concurrency: 10,
    timeout: 15_000,
    retry: true,
  });
  return report(links);
}

/**
 * Un enlace roto en Markdown, para el issue del job semanal. Sin página que
 * lo enlace, es la URL donde partió el recorrido.
 */
export function brokenLine({ url, parent, status }: BrokenLink): string {
  const where = parent
    ? `enlazado desde ${parent}`
    : 'donde parte el recorrido';
  return `- \`${status ?? 'error'}\` ${url}, ${where}`;
}

function report(links: readonly LinkResult[]): LinkReport {
  return {
    checked: links.filter(({ state }) => state === LinkState.OK).length,
    broken: links
      .filter(({ state }) => state === LinkState.BROKEN)
      .map(({ url, parent, status }) => ({
        url,
        parent: parent ?? '',
        status,
      })),
  };
}

if (import.meta.main) {
  if (!config.site) throw new Error('Falta `site` en astro.config.ts.');
  const published = process.argv.includes('--publicado');
  const where = published ? config.site : 'dist/';
  const { checked, broken } = published
    ? await checkSite(`${config.site}/`)
    : await checkLinks('dist', config.site);
  // En Markdown: con --publicado, la salida es el cuerpo del issue.
  for (const link of broken) console.log(brokenLine(link));
  if (broken.length > 0) {
    console.error(`${broken.length} enlaces rotos en ${where}.`);
    process.exit(1);
  }
  if (checked === 0) {
    console.error('No se revisó ningún enlace: el chequeo no sirve así.');
    process.exit(1);
  }
  console.log(`${checked} enlaces revisados en ${where}, ninguno roto.`);
}

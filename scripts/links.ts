// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Enlaces internos rotos en dist/, anclas incluidas (ADR 0011). Las URLs
// absolutas del propio sitio (canonical, hreflang, og:image) se revisan contra
// dist/; las externas se saltan: las revisa un job semanal.
// Uso: node scripts/links.ts

import type { AddressInfo } from 'node:net';

import { check, LinkState } from 'linkinator';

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
  } finally {
    server.close();
  }
}

if (import.meta.main) {
  if (!config.site) throw new Error('Falta `site` en astro.config.ts.');
  const { checked, broken } = await checkLinks('dist', config.site);
  for (const { url, parent, status } of broken) {
    console.error(`[${status ?? 'error'}] ${url}\n  enlazado desde ${parent}`);
  }
  if (broken.length > 0) {
    console.error(`${broken.length} enlaces rotos en dist/.`);
    process.exit(1);
  }
  if (checked === 0) {
    console.error('No se revisó ningún enlace: el chequeo no sirve así.');
    process.exit(1);
  }
  console.log(`${checked} enlaces revisados en dist/, ninguno roto.`);
}

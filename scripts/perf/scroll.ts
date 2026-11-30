// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Cuadros perdidos al recorrer un elemento con la rueda del mouse, en Chromium
// con la GPU real. Mide siempre el control (el elemento oculto y quieto) y el
// sitio en la misma sesión: el ruido entre sesiones es de ±15 cuadros.
// Sirve dist/ con sus cabeceras: corre `pnpm build` antes.
// Uso: pnpm perf:scroll [--path=/] [--selector=.visor] [--viewport=1280x800x1]
//      [--cpu=6] [--runs=5] [--css=variante.css]

import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { launch, within } from './chromium.ts';
import { serveDist } from './serve.ts';
import {
  type CompositeFailure,
  type TraceEvent,
  compositeFailures,
  frames,
  markTime,
  median,
} from './trace.ts';

/** Rueda a 60 Hz, 25 px por evento: 1500 px/s. `synthesizeScrollGesture` con GPU se colgaba. */
const WHEEL_STEP = 25;
const WHEEL_HZ = 60;
/** Lo que tarda la curva del visor en aparecer al cargar (0,3 s + 1,6 s). */
const SETTLE_MS = 2500;
const MARK = 'perf:scroll';
const CATEGORIES = [
  'disabled-by-default-devtools.timeline.frame',
  'blink.animations',
  'blink.user_timing',
];

export interface Options {
  path: string;
  selector: string;
  viewport: { width: number; height: number; scale: number; mobile: boolean };
  cpu: number;
  runs: number;
  css: string | undefined;
}

export function options(args: string[]): Options {
  const { values } = parseArgs({
    args,
    options: {
      path: { type: 'string', default: '/' },
      selector: { type: 'string', default: '.visor' },
      viewport: { type: 'string', default: '1280x800x1' },
      cpu: { type: 'string', default: '6' },
      runs: { type: 'string', default: '5' },
      css: { type: 'string' },
    },
  });
  const match = /^(\d+)x(\d+)x(\d+(?:\.\d+)?)$/.exec(values.viewport);
  if (!match) {
    throw new Error(
      `--viewport=${values.viewport}: usa ANCHOxALTOxDPR, como 360x800x2`,
    );
  }
  const [width, height, scale] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  const positive = (name: 'cpu' | 'runs') => {
    const value = Number(values[name]);
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(
        `--${name}=${values[name]}: tiene que ser un entero positivo`,
      );
    }
    return value;
  };
  return {
    path: values.path,
    selector: values.selector,
    viewport: { width, height, scale, mobile: width < 600 },
    cpu: positive('cpu'),
    runs: positive('runs'),
    css: values.css,
  };
}

interface Run {
  dropped: number;
  drawn: number;
  failures: CompositeFailure[];
}

/** Una pasada: carga, espera, marca y recorre el elemento, todo en una traza. */
async function run(url: string, css: string, opts: Options): Promise<Run> {
  const page = await launch();
  try {
    const events: TraceEvent[] = [];
    page.on('Tracing.dataCollected', (params) =>
      events.push(...(params['value'] as TraceEvent[])),
    );
    const complete = page.once('Tracing.tracingComplete');
    await page.send('Page.enable');
    // Solo para agregar el CSS de la variante; el sitio corre con su CSP.
    if (css) await page.send('Page.setBypassCSP', { enabled: true });
    const { width, height, scale, mobile } = opts.viewport;
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile,
    });
    await page.send('Emulation.setCPUThrottlingRate', { rate: opts.cpu });
    // Desde antes de cargar: Chromium dice si una animación va al compositor
    // solo cuando empieza.
    await page.send('Tracing.start', {
      traceConfig: { includedCategories: CATEGORIES },
      transferMode: 'ReportEvents',
    });
    const loaded = page.once('Page.loadEventFired');
    await page.send('Page.navigate', { url });
    await within('cargar la página', loaded);
    if (css) {
      await page.evaluate(
        `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }))`,
      );
    }
    await sleep(SETTLE_MS);
    const distance = await page.evaluate<number | null>(
      `document.querySelector(${JSON.stringify(opts.selector)})?.offsetHeight ?? null`,
    );
    if (!distance)
      throw new Error(`no hay nada que recorrer en ${opts.selector}`);

    await page.evaluate(`performance.mark(${JSON.stringify(MARK)})`);
    const start = performance.now();
    for (let i = 0; i * WHEEL_STEP < distance; i++) {
      await within(
        'mover la rueda',
        page.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x: width / 2,
          y: height / 2,
          deltaX: 0,
          deltaY: WHEEL_STEP,
        }),
        5_000,
      );
      const wait = start + ((i + 1) * 1000) / WHEEL_HZ - performance.now();
      if (wait > 0) await sleep(wait);
    }
    await sleep(300);
    await page.send('Tracing.end');
    await within('terminar la traza', complete, 60_000);

    return {
      ...frames(events, markTime(events, MARK)),
      failures: compositeFailures(events),
    };
  } finally {
    await page.close();
  }
}

async function main(opts: Options) {
  const variants: [string, string][] = [
    [
      'control: oculto y quieto',
      `${opts.selector} * { visibility: hidden !important; animation: none !important; }`,
    ],
    ['sitio', ''],
  ];
  if (opts.css)
    variants.push([
      `sitio + ${basename(opts.css)}`,
      await readFile(opts.css, 'utf8'),
    ]);

  const server = await serveDist('dist', 0).catch((error: unknown) => {
    throw new Error(`no pude servir dist/; corre pnpm build antes (${error})`);
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${opts.path}`;
  const results = new Map<string, Run[]>(variants.map(([name]) => [name, []]));
  try {
    // Alternadas, para que una variante no se lleve un mal momento de la máquina.
    for (let i = 1; i <= opts.runs; i++) {
      for (const [name, css] of variants) {
        console.error(`${name} · corrida ${i} de ${opts.runs}`);
        results.get(name)?.push(await run(url, css, opts));
      }
    }
  } finally {
    server.close();
  }

  const { width, height, scale } = opts.viewport;
  console.log(
    `\n${opts.path} · ${opts.selector} · ${width}×${height} DPR ${scale} · CPU ×${opts.cpu} · ${opts.runs} corridas\n`,
  );
  console.log(
    '| Variante | Cuadros perdidos (mediana) | Por corrida | Dibujados (mediana) |',
  );
  console.log('| --- | --- | --- | --- |');
  for (const [name, runs] of results) {
    const dropped = runs.map((r) => r.dropped);
    console.log(
      `| ${name} | ${median(dropped)} | ${dropped.join(' · ')} | ${median(runs.map((r) => r.drawn))} |`,
    );
  }
  for (const [name, runs] of results) {
    if (name.startsWith('control')) continue;
    const failures = runs[0]?.failures ?? [];
    console.log(
      `\nFuera del compositor (${name}):${failures.length ? '' : ' ninguna.'}`,
    );
    for (const { name: animation, code, properties, count } of failures) {
      const what = properties.length ? ` · ${properties.join(', ')}` : '';
      console.log(`- ${animation} ×${count}: código ${code}${what}`);
    }
  }
}

if (import.meta.main) await main(options(process.argv.slice(2)));

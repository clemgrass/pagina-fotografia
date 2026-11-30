// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// El acercamiento de las fotos al pasar el mouse por la mesa prendida, en
// Chromium con la GPU real y un mouse emulado. Cuenta los cuadros que faltan
// mientras corre cada transición, no `DroppedFrame` (ver `transitionFrames`).
// Sirve dist/ con sus cabeceras: corre `pnpm build` antes.
// Uso: pnpm perf:hover [--path=/] [--cpu=6] [--runs=5] [--css=variante.css]

import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { MOUSE_FLAG, launch, within } from './chromium.ts';
import { serveDist } from './serve.ts';
import {
  type CompositeFailure,
  type TraceEvent,
  compositeFailures,
  frames,
  markTime,
  median,
  transitionFrames,
} from './trace.ts';

/** Como en el #12: 12 fotos, 12 pasos por foto a 60 Hz y 300 ms quieto en cada una. */
const PHOTOS = 12;
const STEPS = 12;
const MOVE_HZ = 60;
const DWELL_MS = 300;
/** La mesa a 250 px del borde de arriba: ahí `DroppedFrame` daba 127 en el #12. */
const TABLE_TOP = 250;
/** Lo que tarda el encendido de tubo (0,8 s) en terminar. */
const SETTLE_MS = 1500;
const VIEWPORT = { width: 1280, height: 800 };
/** La meta, con CPU ×6: vsyncs sin cuadro en las transiciones de las 12 fotos. */
const GOAL_MISSING = 30;
const MARK = 'perf:hover';
const CATEGORIES = [
  'disabled-by-default-devtools.timeline.frame',
  'blink.animations',
  'blink.user_timing',
];

export interface Options {
  path: string;
  cpu: number;
  runs: number;
  css: string | undefined;
}

export function options(args: string[]): Options {
  const { values } = parseArgs({
    args,
    options: {
      path: { type: 'string', default: '/' },
      cpu: { type: 'string', default: '6' },
      runs: { type: 'string', default: '5' },
      css: { type: 'string' },
    },
  });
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
    cpu: positive('cpu'),
    runs: positive('runs'),
    css: values.css,
  };
}

type Run = ReturnType<typeof transitionFrames> & {
  dropped: number;
  failures: CompositeFailure[];
};

/** Una pasada: carga, prende la mesa, espera y recorre las fotos con el mouse. */
async function run(url: string, css: string, cpu: number): Promise<Run> {
  const page = await launch([MOUSE_FLAG]);
  try {
    const events: TraceEvent[] = [];
    page.on('Tracing.dataCollected', (params) =>
      events.push(...(params['value'] as TraceEvent[])),
    );
    const complete = page.once('Tracing.tracingComplete');
    await page.send('Page.enable');
    // Solo para agregar el CSS de la variante; el sitio corre con su CSP.
    if (css) await page.send('Page.setBypassCSP', { enabled: true });
    await page.send('Emulation.setDeviceMetricsOverride', {
      ...VIEWPORT,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const loaded = page.once('Page.loadEventFired');
    await page.send('Page.navigate', { url });
    await within('cargar la página', loaded);
    if (css) {
      await page.evaluate(
        `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }))`,
      );
    }
    if (
      !(await page.evaluate<boolean>(
        `matchMedia('(hover: hover) and (pointer: fine)').matches`,
      ))
    ) {
      throw new Error('Chromium no tiene mouse: falta MOUSE_FLAG');
    }

    await page.evaluate(`
      scrollBy(0, document.querySelector('.table').getBoundingClientRect().top - ${TABLE_TOP});
      document.querySelector('#light').click();
      Promise.all([...document.querySelectorAll('.film img')].slice(0, ${PHOTOS}).map((img) => img.decode()));
    `);
    await sleep(SETTLE_MS);
    const { rects, duration } = await page.evaluate<{
      rects: { x: number; y: number; width: number; height: number }[];
      duration: number;
    }>(`({
      rects: [...document.querySelectorAll('.frame')].slice(0, ${PHOTOS}).map((frame) => frame.getBoundingClientRect().toJSON()),
      duration: parseFloat(getComputedStyle(document.querySelector('.frame img')).transitionDuration) * 1000,
    })`);
    if (!duration) throw new Error('las fotos de la mesa no tienen transición');
    if (rects.some(({ y, height }) => y < 0 || y + height > VIEWPORT.height)) {
      throw new Error('hay fotos fuera de la pantalla');
    }

    // Después de cargar: así el freno no alarga la preparación.
    await page.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.send('Tracing.start', {
      traceConfig: { includedCategories: CATEGORIES },
      transferMode: 'ReportEvents',
    });
    await page.evaluate(`performance.mark(${JSON.stringify(MARK)})`);
    // El reloj de la traza no es el de Node: las transiciones se ubican desde
    // la marca, con el error de una vuelta por CDP (~1 ms).
    const start = performance.now();
    const starts: number[] = [];
    let moves = 0;
    for (const { x, y, width, height } of rects) {
      starts.push(performance.now() - start);
      for (let step = 0; step < STEPS; step++) {
        await within(
          'mover el mouse',
          page.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            x: x + (width * (step + 0.5)) / STEPS,
            y: y + height / 2,
          }),
          5_000,
        );
        const wait = start + (++moves * 1000) / MOVE_HZ - performance.now();
        if (wait > 0) await sleep(wait);
      }
      await sleep(DWELL_MS);
    }
    await page.send('Tracing.end');
    await within('terminar la traza', complete, 60_000);

    const from = markTime(events, MARK);
    return {
      ...transitionFrames(events, from, starts, duration),
      dropped: frames(events, from).dropped,
      failures: compositeFailures(events),
    };
  } finally {
    await page.close();
  }
}

async function main(opts: Options) {
  const variants: [string, string][] = [['sitio', '']];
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
        results.get(name)?.push(await run(url, css, opts.cpu));
      }
    }
  } finally {
    server.close();
  }

  const expected = [...results.values()][0]?.[0]?.expected;
  console.log(
    `\n${opts.path} · mesa a ${TABLE_TOP} px · ${VIEWPORT.width}×${VIEWPORT.height} · CPU ×${opts.cpu} · ${opts.runs} corridas · ${PHOTOS} fotos, ${expected} vsyncs en transición\n`,
  );
  console.log(
    '| Variante | Cuadros que faltan (mediana) | Por corrida | Huecos > 25 ms (mediana) | Hueco más largo | DroppedFrame (referencia) |',
  );
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const [name, runs] of results) {
    const missing = runs.map((r) => r.missing);
    console.log(
      `| ${name} | ${median(missing)} | ${missing.join(' · ')} | ${median(runs.map((r) => r.longGaps))} | ${Math.max(...runs.map((r) => r.longest)).toFixed(0)} ms | ${median(runs.map((r) => r.dropped))} |`,
    );
  }
  // Los cuadros que faltan solo dicen que el acercamiento se ve fluido si corre
  // en el compositor: el compositor dibuja aunque el hilo principal se atrase.
  for (const [name, runs] of results) {
    const failures = runs[0]?.failures ?? [];
    console.log(
      `\nFuera del compositor (${name}):${failures.length ? '' : ' ninguna.'}`,
    );
    for (const { name: animation, code, properties, count } of failures) {
      const what = properties.length ? ` · ${properties.join(', ')}` : '';
      console.log(`- ${animation} ×${count}: código ${code}${what}`);
    }
  }

  const site = results.get('sitio') ?? [];
  const missing = median(site.map((r) => r.missing));
  const outside = site.some((r) => r.failures.length > 0);
  console.log(
    `\nMeta (docs/planes/2026-11-30-hover-de-la-mesa.md): ${!outside && missing <= GOAL_MISSING ? 'cumple' : 'NO cumple'} · faltan ${missing} (≤ ${GOAL_MISSING}) · ${outside ? 'hay' : 'nada'} fuera del compositor`,
  );
}

if (import.meta.main) await main(options(process.argv.slice(2)));

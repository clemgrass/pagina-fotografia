// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Los cuadros que se ven al recorrer un elemento con la rueda del mouse, en
// Chromium con la GPU real. Cuenta los vsyncs sin cuadro dibujado durante el
// recorrido, no `DroppedFrame`: en el scroll se queda corto (#48). Mide siempre
// el control (el elemento oculto y quieto) y el sitio en la misma sesión.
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
  failureReport,
  frames,
  markTime,
  median,
  transitionFrames,
} from './trace.ts';

/**
 * Rueda a 1500 px/s, en eventos de 12,5 px a 120 Hz. A 60 Hz el reloj de Node
 * deja vsyncs sin evento y sin nada que dibujar. Los eventos no esperan la
 * respuesta del anterior: si no, un sitio lento frena la rueda y se mide
 * menos movimiento. `synthesizeScrollGesture` con GPU se colgaba.
 */
const SPEED = 1500;
const WHEEL_HZ = 120;
const WHEEL_STEP = SPEED / WHEEL_HZ;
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

/**
 * De dónde a dónde se recorre un elemento, en px de scroll: desde que asoma
 * por abajo de la pantalla hasta que su borde de abajo sale por arriba, o
 * hasta el final de la página. Todo en px de la página.
 */
export function scrollRange(element: {
  top: number;
  height: number;
  viewport: number;
  page: number;
}) {
  const start = Math.max(0, element.top - element.viewport);
  const end = Math.min(
    element.top + element.height,
    element.page - element.viewport,
  );
  if (end <= start) throw new Error('no hay nada que recorrer');
  return { start, end };
}

type Run = ReturnType<typeof transitionFrames> &
  ReturnType<typeof frames> & {
    distance: number;
    failures: CompositeFailure[];
  };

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
    const element = await page.evaluate<
      Parameters<typeof scrollRange>[0] | null
    >(`
      (() => {
        const element = document.querySelector(${JSON.stringify(opts.selector)});
        if (!element) return null;
        const { top, height } = element.getBoundingClientRect();
        return {
          top: top + scrollY,
          height,
          viewport: innerHeight,
          page: document.documentElement.scrollHeight,
        };
      })()
    `);
    if (!element)
      throw new Error(`no hay ningún ${opts.selector} en la página`);
    const { start: from, end } = scrollRange(element);
    await page.evaluate(`scrollTo(0, ${from})`);
    await sleep(SETTLE_MS);

    await page.evaluate(`performance.mark(${JSON.stringify(MARK)})`);
    // El reloj de la traza no es el de Node: el recorrido se ubica desde la
    // marca, con el error de una vuelta por CDP (~1 ms).
    const start = performance.now();
    const sent: Promise<unknown>[] = [];
    for (let i = 0; i * WHEEL_STEP < end - from; i++) {
      const wheel = page.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: width / 2,
        y: height / 2,
        deltaX: 0,
        deltaY: WHEEL_STEP,
      });
      // Si falla, falla abajo, en el Promise.all: así no queda como rechazo
      // sin atender mientras sigue el recorrido.
      wheel.catch(() => {});
      sent.push(wheel);
      const wait = start + ((i + 1) * 1000) / WHEEL_HZ - performance.now();
      if (wait > 0) await sleep(wait);
    }
    const duration = performance.now() - start;
    await within('mover la rueda', Promise.all(sent), 10_000);
    await sleep(300);
    await page.send('Tracing.end');
    await within('terminar la traza', complete, 60_000);

    const mark = markTime(events, MARK);
    return {
      ...transitionFrames(events, mark, [0], duration),
      ...frames(events, mark, mark + duration * 1000),
      distance: end - from,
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
  const first = [...results.values()][0]?.[0];
  console.log(
    `\n${opts.path} · ${opts.selector} · ${width}×${height} DPR ${scale} · CPU ×${opts.cpu} · ${opts.runs} corridas · ${first?.distance.toFixed(0)} px a ${SPEED} px/s, ${first?.expected} vsyncs\n`,
  );
  console.log(
    '| Variante | Vsyncs sin cuadro (mediana) | Por corrida | Huecos > 25 ms (mediana) | Hueco más largo | DroppedFrame, enteros + parciales (referencia) |',
  );
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const [name, runs] of results) {
    const missing = runs.map((r) => r.missing);
    console.log(
      `| ${name} | ${median(missing)} | ${missing.join(' · ')} | ${median(runs.map((r) => r.longGaps))} | ${Math.max(...runs.map((r) => r.longest)).toFixed(0)} ms | ${median(runs.map((r) => r.dropped))} + ${median(runs.map((r) => r.partial))} |`,
    );
  }
  // Los vsyncs sin cuadro solo dicen que el recorrido se ve fluido si las
  // animaciones corren en el compositor.
  for (const [name, runs] of results) {
    if (name.startsWith('control')) continue;
    console.log(
      `\n${failureReport(
        name,
        runs.map((r) => r.failures),
      )}`,
    );
  }

  // Sin número fijo: entre corridas, el sitio va de 16 a 54 vsyncs sin cuadro.
  const outside = (results.get('sitio') ?? []).some(
    (r) => r.failures.length > 0,
  );
  console.log(
    `\nMeta (docs/planes/2026-12-02-scroll-del-visor.md): ${outside ? 'NO cumple · hay' : 'cumple · nada'} fuera del compositor. Compara los vsyncs sin cuadro con los de main, medidos en la misma sesión.`,
  );
}

if (import.meta.main) await main(options(process.argv.slice(2)));

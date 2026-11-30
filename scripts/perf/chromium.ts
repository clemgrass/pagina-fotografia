// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Chromium sin interfaz con la GPU real y un cliente CDP mínimo, para medir.
// Sin estas banderas compone por software y los cuadros perdidos no sirven.
// El ejecutable sale de `CHROMIUM`; si no, `chromium` del PATH.

import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const GPU_FLAGS = [
  '--enable-gpu',
  '--use-gl=angle',
  '--use-angle=gl',
  '--enable-gpu-compositing',
  '--enable-gpu-rasterization',
  '--ignore-gpu-blocklist',
];

/**
 * Un mouse. Sin interfaz, Chromium no tiene: `(hover: hover) and (pointer: fine)`
 * da false y `Emulation.setEmulatedMedia` no lo cambia.
 */
export const MOUSE_FLAG =
  '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2';

/** Falla con el nombre del paso si tarda más de `ms`, en vez de esperar para siempre. */
export function within<T>(name: string, promise: Promise<T>, ms = 30_000) {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`se colgó: ${name}`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

type Params = Record<string, unknown>;

export interface Page {
  send<T = Params>(method: string, params?: Params): Promise<T>;
  on(method: string, listener: (params: Params) => void): void;
  once(method: string): Promise<Params>;
  evaluate<T>(expression: string): Promise<T>;
  close(): Promise<void>;
}

/** Lanza Chromium, con banderas extra si hacen falta, y se conecta a su pestaña. */
export async function launch(flags: readonly string[] = []): Promise<Page> {
  const executable = process.env['CHROMIUM'] ?? 'chromium';
  const profile = await mkdtemp(join(tmpdir(), 'perf-'));
  const chrome = spawn(executable, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    ...GPU_FLAGS,
    ...flags,
    'about:blank',
  ]);
  const closeChrome = async () => {
    chrome.kill();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  };

  try {
    const port = await within(
      'abrir Chromium',
      new Promise<string>((resolve, reject) => {
        chrome.once('error', () =>
          reject(
            new Error(
              `no encontré ${executable}; indica la ruta con CHROMIUM=/ruta/a/chromium`,
            ),
          ),
        );
        let output = '';
        chrome.stderr.on('data', (chunk: Buffer) => {
          output += chunk;
          const match = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(
            output,
          );
          if (match?.[1]) resolve(match[1]);
        });
      }),
    );
    const targets = (await fetch(`http://127.0.0.1:${port}/json/list`).then(
      (response) => response.json(),
    )) as { type: string; webSocketDebuggerUrl: string }[];
    const target = targets.find(({ type }) => type === 'page');
    if (!target) throw new Error('Chromium abrió sin pestaña');
    return await connect(target.webSocketDebuggerUrl, closeChrome);
  } catch (error) {
    await closeChrome();
    throw error;
  }
}

async function connect(url: string, closeChrome: () => Promise<void>) {
  const socket = new WebSocket(url);
  await within(
    'conectar con la pestaña',
    new Promise((resolve) => socket.addEventListener('open', resolve)),
  );

  let lastId = 0;
  const pending = new Map<
    number,
    (message: { result?: Params; error?: unknown }) => void
  >();
  const listeners = new Map<string, Set<(params: Params) => void>>();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data));
    // Una respuesta trae el id numérico de su pedido; un evento, su método.
    if (typeof message.id === 'number') {
      const resolve = pending.get(message.id);
      if (typeof resolve === 'function') resolve(message);
      return;
    }
    for (const listener of listeners.get(message.method) ?? [])
      listener(message.params);
  });

  const page: Page = {
    async send<T>(method: string, params: Params = {}) {
      const id = ++lastId;
      const message = await new Promise<{ result?: Params; error?: unknown }>(
        (resolve) => {
          pending.set(id, resolve);
          socket.send(JSON.stringify({ id, method, params }));
        },
      );
      pending.delete(id);
      if (message.error)
        throw new Error(`${method}: ${JSON.stringify(message.error)}`);
      return message.result as T;
    },
    on(method, listener) {
      listeners.set(method, (listeners.get(method) ?? new Set()).add(listener));
    },
    once(method) {
      return new Promise((resolve) => {
        const listener = (params: Params) => {
          listeners.get(method)?.delete(listener);
          resolve(params);
        };
        page.on(method, listener);
      });
    },
    async evaluate<T>(expression: string) {
      const { result, exceptionDetails } = await page.send<{
        result: { value: T };
        exceptionDetails?: { text: string };
      }>('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails)
        throw new Error(`en la página: ${exceptionDetails.text}`);
      return result.value;
    },
    async close() {
      socket.close();
      await closeChrome();
    },
  };
  return page;
}

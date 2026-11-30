// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Lo que se lee de una traza de Chrome (los eventos de `Tracing.dataCollected`).
// Los cuadros perdidos se cuentan desde una `performance.mark`, para que la
// carga de la página no entre en la cuenta.

export interface TraceEvent {
  name: string;
  ph: string;
  /** Microsegundos. */
  ts: number;
  cat?: string;
  id2?: { local?: string };
  args?: { data?: Record<string, unknown> };
}

export interface CompositeFailure {
  /** El nombre de la animación (`animation-name`). */
  name: string;
  /** Máscara de bits de Chromium con los motivos (`FailureReason`). */
  code: number;
  properties: string[];
  /** Cuántas animaciones fallan así. */
  count: number;
}

/** El momento de una `performance.mark` en la traza. */
export function markTime(events: readonly TraceEvent[], mark: string): number {
  const found = events.filter(
    (event) => event.name === mark && event.cat === 'blink.user_timing',
  );
  const [only] = found;
  if (!only) throw new Error(`la traza no tiene la marca ${mark}`);
  if (found.length > 1)
    throw new Error(`la marca ${mark} aparece ${found.length} veces`);
  return only.ts;
}

/** Cuadros dibujados y perdidos desde `from`. */
export function frames(events: readonly TraceEvent[], from: number) {
  const count = (name: string) =>
    events.filter((event) => event.name === name && event.ts >= from).length;
  return { drawn: count('DrawFrame'), dropped: count('DroppedFrame') };
}

const VSYNC_MS = 1000 / 60;

/**
 * Lo que se ve de unas transiciones: los cuadros dibujados mientras corren.
 * `DroppedFrame` no sirve para esto: también cuenta los cuadros parciales,
 * en los que el compositor sí movió la animación, y da números distintos
 * según dónde esté el mouse (#46). `starts`, en ms desde `from`.
 */
export function transitionFrames(
  events: readonly TraceEvent[],
  from: number,
  starts: readonly number[],
  durationMs: number,
) {
  if (starts.length === 0) throw new Error('sin transiciones que medir');
  const draws = events
    .filter((event) => event.name === 'DrawFrame')
    .map((event) => (event.ts - from) / 1000)
    .toSorted((a, b) => a - b);

  const perTransition = Math.round(durationMs / VSYNC_MS);
  let seen = 0;
  let missing = 0;
  const gaps: number[] = [];
  for (const start of starts) {
    const inside = draws.filter((t) => t >= start && t < start + durationMs);
    seen += inside.length;
    missing += Math.max(0, perTransition - inside.length);
    for (let i = 1; i < inside.length; i++)
      gaps.push((inside[i] as number) - (inside[i - 1] as number));
  }
  if (seen === 0) {
    throw new Error(
      'no se dibujó ningún cuadro durante las transiciones: ¿corrió el hover?',
    );
  }
  return {
    expected: perTransition * starts.length,
    missing,
    // Más de vsync y medio entre dos cuadros: se saltó al menos uno.
    longGaps: gaps.filter((gap) => gap > 1.5 * VSYNC_MS).length,
    longest: Math.max(0, ...gaps),
  };
}

/**
 * Las animaciones que no corren en el compositor. Chromium avisa en un evento
 * `n` con el id de la animación, que reusa: el nombre sale del inicio (`b`)
 * más reciente con ese id.
 */
export function compositeFailures(
  events: readonly TraceEvent[],
): CompositeFailure[] {
  const current = new Map<string, { name: string; instance: number }>();
  const failures = new Map<string, CompositeFailure & { seen: Set<string> }>();
  let instances = 0;

  const animations = events
    .filter((event) => event.name === 'Animation' && event.id2?.local)
    .toSorted((a, b) => a.ts - b.ts);
  for (const { ph, id2, args } of animations) {
    const id = id2?.local ?? '';
    const data = args?.data ?? {};
    if (ph === 'b') {
      const name = String(data['displayName'] ?? '');
      current.set(id, { name, instance: ++instances });
      continue;
    }
    const code = Number(data['compositeFailed'] ?? 0);
    if (ph !== 'n' || !code) continue;

    const animation = current.get(id) ?? { name: '(desconocida)', instance: 0 };
    const properties =
      (data['unsupportedProperties'] as string[] | undefined) ?? [];
    const key = JSON.stringify([animation.name, code, properties]);
    const failure = failures.get(key) ?? {
      name: animation.name,
      code,
      properties,
      count: 0,
      seen: new Set(),
    };
    // Una animación avisa en cada cuadro; se cuenta una vez.
    failure.seen.add(`${id}#${animation.instance}`);
    failure.count = failure.seen.size;
    failures.set(key, failure);
  }
  return [...failures.values()].map(({ seen: _, ...failure }) => failure);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('mediana sin valores');
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

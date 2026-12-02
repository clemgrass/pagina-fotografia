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
  args?: { data?: Record<string, unknown>; hasPartialUpdate?: boolean };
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

/**
 * Cuadros dibujados y `DroppedFrame` desde `from` y hasta antes de `to`.
 * `dropped` son los perdidos enteros; `partial`, los parciales, en los que el
 * compositor sí avanzó (#46). Solo referencia: lo que se ve lo da `transitionFrames`.
 */
export function frames(
  events: readonly TraceEvent[],
  from: number,
  to = Infinity,
) {
  const inside = events.filter((event) => event.ts >= from && event.ts < to);
  const lost = inside.filter((event) => event.name === 'DroppedFrame');
  const partial = lost.filter((event) => event.args?.hasPartialUpdate).length;
  return {
    drawn: inside.filter((event) => event.name === 'DrawFrame').length,
    dropped: lost.length - partial,
    partial,
  };
}

const VSYNC_MS = 1000 / 60;

/**
 * Lo que se ve de unas transiciones, o de un recorrido con la rueda: los
 * cuadros dibujados mientras corren. `DroppedFrame` no sirve para esto: en el
 * hover cuenta los cuadros parciales, en los que el compositor sí movió la
 * animación, y cambia según dónde esté el mouse (#46); en el scroll se queda
 * corto (#48). `starts`, en ms desde `from`.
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
      'no se dibujó ningún cuadro mientras se medía: ¿corrió la animación?',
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

/**
 * Las fallas de varias corridas juntas, con en cuántas salió cada una. Hay
 * fallas que dependen del momento: con `content-visibility` en la mesa,
 * `settle` salía en 1 de 3 pasadas (#48).
 */
export function failuresAcross(
  runs: readonly (readonly CompositeFailure[])[],
): (CompositeFailure & { runs: number })[] {
  const merged = new Map<string, CompositeFailure & { runs: number }>();
  for (const failures of runs) {
    for (const failure of failures) {
      const key = JSON.stringify([
        failure.name,
        failure.code,
        failure.properties,
      ]);
      const seen = merged.get(key);
      merged.set(key, {
        ...failure,
        count: Math.max(failure.count, seen?.count ?? 0),
        runs: (seen?.runs ?? 0) + 1,
      });
    }
  }
  return [...merged.values()];
}

/**
 * Los motivos de `FailureReason`, por bit, de
 * third_party/blink/renderer/core/animation/compositor_animations.h
 * (Chromium main, leído el 2026-12-02). Los `Obsolete` ya no se usan.
 */
const FAILURE_REASONS: Record<number, string> = {
  0: 'AcceleratedAnimationsDisabled',
  1: 'EffectSuppressedByDevtools',
  2: 'InvalidAnimationOrEffect',
  3: 'EffectHasUnsupportedTimingParameters',
  4: 'EffectHasNonReplaceCompositeMode',
  5: 'TargetHasInvalidCompositingState',
  6: 'TargetHasIncompatibleAnimations',
  7: 'TargetHasCSSOffset',
  10: 'TransformRelatedPropertyCannotBeAcceleratedOnTarget',
  12: 'FilterRelatedPropertyMayMovePixels',
  13: 'UnsupportedCSSProperty',
  15: 'MixedKeyframeValueTypes',
  16: 'TimelineSourceHasInvalidCompositingState',
  17: 'AnimationHasNoVisibleChange',
  18: 'AffectsImportantProperty',
  19: 'SVGTargetHasIndependentTransformProperty',
  20: 'EffectHasNonReplaceIterationCompositeMode',
  21: 'UnsupportedInheritance',
};

/** Los nombres de los motivos en una máscara de `compositeFailed`. */
export function failureReasons(code: number): string[] {
  const reasons: string[] = [];
  for (let bit = 0; 2 ** bit <= code; bit++) {
    if (Math.floor(code / 2 ** bit) % 2)
      reasons.push(FAILURE_REASONS[bit] ?? `bit ${bit}`);
  }
  return reasons;
}

/** Las animaciones fuera del compositor de una variante, en todas sus corridas. */
export function failureReport(
  variant: string,
  runs: readonly (readonly CompositeFailure[])[],
): string {
  const failures = failuresAcross(runs);
  const title = `Fuera del compositor (${variant}):`;
  if (failures.length === 0) return `${title} ninguna.`;
  return [
    title,
    ...failures.map(({ name, code, properties, count, runs: seen }) => {
      const what = properties.length ? ` · ${properties.join(', ')}` : '';
      return `- ${name} ×${count}, en ${seen} de ${runs.length} corridas: ${failureReasons(code).join(' + ')} (${code})${what}`;
    }),
  ].join('\n');
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('mediana sin valores');
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

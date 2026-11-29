// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Escribe la geometría de la cámara del visor como una clase por pieza. La CSP
// no deja `style` inline (ADR 0007). La cámara es fija: el CSS se versiona y un
// test avisa si quedó atrás del modelo. Uso: `pnpm camera:css`.

import { writeFile } from 'node:fs/promises';

import { format, resolveConfig } from 'prettier';

import {
  CAMERA,
  layout,
  type PlacedShape,
  type Point,
  type Wire,
} from '../src/camera.ts';

export const CAMERA_CSS = 'src/styles/camera.css';

const HEADER = `/* SPDX-FileCopyrightText: 2026 clemgrass */
/* SPDX-License-Identifier: Apache-2.0 */

/* Generado por scripts/camera-css.ts desde src/camera.ts: no lo edites a mano.
   1 unidad = var(--u). --a y --b: el tramo del visor en que se dibuja la pieza. */
`;

/** Redondea y falla si el modelo produjo algo que no es un número. */
function number(value: number, digits: number): string {
  if (!Number.isFinite(value))
    throw new Error(`la cámara produjo ${value} en el CSS`);
  return String(+value.toFixed(digits));
}

const units = (value: number) =>
  value === 0 ? '0' : `calc(${number(value, 2)} * var(--u))`;
const translate = ([x, y, z]: Point) =>
  `translate3d(${units(x)}, ${units(y)}, ${units(z)})`;
const span = ({ start, end }: { start: number; end: number }) =>
  `--a: ${number(start, 3)}%; --b: ${number(end, 3)}%;`;

function wireRule(wire: Wire, index: number): string {
  const pose = `${translate(wire.from)} rotateY(${number(wire.rotateY, 3)}deg) rotateZ(${number(wire.rotateZ, 3)}deg)`;
  return `.wire-${index + 1} { width: ${units(wire.length)}; --pose: ${pose}; ${span(wire)} }`;
}

/**
 * La figura y su animación: aparece en su tramo y se desvanece con la cámara,
 * todo en una sola animación de opacity. Dos animaciones de la misma propiedad
 * en un elemento no corren en el compositor. visor.css la usa con `--draw`.
 */
function shapeRule(shape: PlacedShape): string {
  const pose =
    translate(shape.from) +
    (shape.rotateX ? ` rotateX(${shape.rotateX}deg)` : '');
  const name = `shape-${shape.name}`;
  const [fadeStart, fadeEnd] = shape.fade.map((n) => number(n, 3));
  return (
    `.${name} { width: ${units(shape.width)}; height: ${units(shape.height)}; ` +
    `--pose: ${pose}; --draw: ${name}; }\n` +
    `@keyframes ${name} { 0%, ${number(shape.start, 3)}% { opacity: 0; } ` +
    `${number(shape.end, 3)}%, ${fadeStart}% { opacity: 0.9; } ${fadeEnd}%, 100% { opacity: 0; } }`
  );
}

/** Una regla por línea, sin formato. */
export function cameraCss({
  wires,
  shapes,
}: ReturnType<typeof layout>): string {
  return [...wires.map(wireRule), ...shapes.map(shapeRule)]
    .map((rule) => `${rule}\n`)
    .join('');
}

/** El archivo tal como queda versionado: con cabecera y con el formato de Prettier. */
export async function renderCameraCss(): Promise<string> {
  const options = await resolveConfig(CAMERA_CSS);
  return format(HEADER + cameraCss(layout(CAMERA)), {
    ...options,
    filepath: CAMERA_CSS,
  });
}

if (import.meta.main) {
  await writeFile(CAMERA_CSS, await renderCameraCss());
  console.log(`${CAMERA_CSS} al día.`);
}

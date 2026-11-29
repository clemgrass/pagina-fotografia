// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// La cámara del visor en alambre 3D y cuándo se dibuja cada pieza. Una sola
// línea viaja como una serpiente: cada arista crece (scaleX) desde donde
// terminó la anterior, a velocidad constante. Lo usan el CSS generado
// (scripts/camera-css.ts) y el marcado del visor.

/** x, y, z en unidades de la cámara (1 = ancho de la cámara / 600). y crece hacia abajo, como en CSS. */
export type Point = readonly [number, number, number];

/**
 * Figura plana que aparece al final. Un rectángulo parte en su esquina superior
 * izquierda. `fade`: su propio tramo para desvanecerse, si no es el de la cámara.
 */
export type Shape = { name: string; fade?: readonly [number, number] } & (
  | { kind: 'rect'; at: Point; width: number; height: number }
  | { kind: 'circle'; center: Point; r: number; facing: 'z' | 'y' }
);

export interface Model {
  points: Readonly<Record<string, Point>>;
  /** Pares de puntos en orden. Con 'r', repasa un borde ya dibujado: solo lo engrosa. */
  path: readonly (readonly [string, string] | readonly [string, string, 'r'])[];
  shapes: readonly Shape[];
  /** Aristas sueltas que se dibujan juntas al final, fuera del recorrido. */
  tangents: readonly (readonly [Point, Point])[];
  /** Porcentaje del recorrido del visor en que la línea dibuja la cámara. */
  draw: readonly [number, number];
  /** Porcentaje en que la cámara se desvanece, al llegar al ocular. */
  fade: readonly [number, number];
}

export interface Pose {
  from: Point;
  length: number;
  /** Grados. En CSS: translate3d(from) rotateY() rotateZ(), sobre el eje x. */
  rotateY: number;
  rotateZ: number;
}

/** Desde y hasta qué porcentaje del recorrido del visor se dibuja una pieza. */
export interface Span {
  start: number;
  end: number;
}

export type Wire = Pose & Span;

export interface PlacedShape extends Span {
  name: string;
  kind: 'rect' | 'circle';
  width: number;
  height: number;
  /** Esquina superior izquierda del SVG. */
  from: Point;
  /** 90 para un círculo que mira hacia arriba (el dial). */
  rotateX: number;
  /** Desde y hasta qué porcentaje se desvanece. */
  fade: readonly [number, number];
}

/** Cada figura pesa lo mismo que una arista de este largo. */
const SHAPE_WEIGHT = 120;
/** Ninguna pieza se dibuja en menos de este porcentaje: una más corta no se alcanza a ver. */
const MIN_SPAN = 0.4;
/** Las tangentes se dibujan juntas en los últimos 3 %. */
const TANGENT_SPAN = 3;

const degrees = (radians: number) => (radians * 180) / Math.PI;

/** La pose de CSS que lleva el eje x desde `from` hasta `to`. */
export function pose(from: Point, to: Point): Pose {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(dx, dy, dz);
  if (length === 0) throw new Error(`arista sin largo en ${from.join(', ')}`);
  return {
    from,
    length,
    // `0 - dz` y no `-dz`: con dz = 0, `-dz` es -0.
    rotateY: degrees(Math.atan2(0 - dz, dx)),
    rotateZ: degrees(Math.asin(dy / length)),
  };
}

function placeShape(shape: Shape): Omit<PlacedShape, keyof Span | 'fade'> {
  if (shape.kind === 'rect') {
    const { name, at, width, height } = shape;
    return { name, kind: 'rect', width, height, from: at, rotateX: 0 };
  }
  const {
    name,
    center: [x, y, z],
    r,
    facing,
  } = shape;
  return {
    name,
    kind: 'circle',
    width: 2 * r,
    height: 2 * r,
    from: facing === 'z' ? [x - r, y - r, z] : [x - r, y, z - r],
    rotateX: facing === 'z' ? 0 : 90,
  };
}

/** Las aristas y las figuras con su pose y su tramo del recorrido. */
export function layout(model: Model): { wires: Wire[]; shapes: PlacedShape[] } {
  const point = (name: string): Point => {
    const p = model.points[name];
    if (!p) throw new Error(`el recorrido usa el punto ${name}, que no existe`);
    return p;
  };
  const path = model.path.map(([a, b], i) => {
    const previous = model.path[i - 1];
    if (previous && previous[1] !== a) {
      throw new Error(`el recorrido salta de ${previous[1]} a ${a}`);
    }
    return pose(point(a), point(b));
  });

  const [first, last] = model.draw;
  const total =
    path.reduce((sum, p) => sum + p.length, 0) +
    model.shapes.length * SHAPE_WEIGHT;
  let cursor = 0;
  const span = (weight: number): Span => {
    const start = first + (cursor / total) * (last - first);
    cursor += weight;
    const end = first + (cursor / total) * (last - first);
    return { start, end: Math.max(end, start + MIN_SPAN) };
  };

  const wires: Wire[] = [
    ...path.map((p) => ({ ...p, ...span(p.length) })),
    ...model.tangents.map(([a, b]) => ({
      ...pose(a, b),
      start: last - TANGENT_SPAN,
      end: last,
    })),
  ];
  const shapes = model.shapes.map((shape) => {
    const placed = { ...placeShape(shape), ...span(SHAPE_WEIGHT) };
    const fade = shape.fade ?? model.fade;
    if (fade[0] < placed.end) {
      throw new Error(
        `${shape.name} se desvanece en ${fade[0]} %, antes de terminar de dibujarse`,
      );
    }
    return { ...placed, fade };
  });
  return { wires, shapes };
}

/**
 * Cámara réflex mínima: cuerpo, prisma, lente, dial y ocular. El origen está en
 * el centro de la ventana del ocular, en la cara de atrás (z = 0); la cámara se
 * aleja hacia z negativo.
 */
export const CAMERA: Model = {
  points: {
    A: [-240, 235, 0],
    B: [240, 235, 0],
    C: [240, 35, 0],
    D: [-240, 35, 0],
    A2: [-240, 235, -110],
    B2: [240, 235, -110],
    C2: [240, 35, -110],
    D2: [-240, 35, -110],
    P1: [-80, 35, 0],
    P2: [-48, -35, 0],
    P3: [48, -35, 0],
    P4: [80, 35, 0],
    P1b: [-80, 35, -85],
    P2b: [-48, -35, -85],
    P3b: [48, -35, -85],
    P4b: [80, 35, -85],
  },
  path: [
    // Cuerpo: cara de atrás, cara de adelante y las aristas que las unen.
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'D'],
    ['D', 'A'],
    ['A', 'A2'],
    ['A2', 'B2'],
    ['B2', 'C2'],
    ['C2', 'D2'],
    ['D2', 'A2'],
    ['A2', 'B2', 'r'],
    ['B2', 'B'],
    ['B', 'C', 'r'],
    ['C', 'C2'],
    ['C2', 'D2', 'r'],
    ['D2', 'D'],
    // Prisma.
    ['D', 'P1', 'r'],
    ['P1', 'P2'],
    ['P2', 'P3'],
    ['P3', 'P4'],
    ['P4', 'P4b'],
    ['P4b', 'P3b'],
    ['P3b', 'P2b'],
    ['P2b', 'P1b'],
    ['P1b', 'P1'],
    ['P1', 'P2', 'r'],
    ['P2', 'P2b'],
    ['P2b', 'P3b', 'r'],
    ['P3b', 'P3'],
  ],
  shapes: [
    {
      name: 'eyepiece',
      kind: 'rect',
      at: [-24, -18, 0],
      width: 48,
      height: 36,
    },
    // 3:2, como el cuadro de la foto: al llegar, calza exacto.
    // Se queda hasta que la foto la llena.
    {
      name: 'window',
      kind: 'rect',
      at: [-15, -10, 0],
      width: 30,
      height: 20,
      fade: [59, 60],
    },
    {
      name: 'lens-base',
      kind: 'circle',
      center: [0, 135, -110],
      r: 68,
      facing: 'z',
    },
    {
      name: 'lens-front',
      kind: 'circle',
      center: [0, 135, -180],
      r: 60,
      facing: 'z',
    },
    {
      name: 'dial',
      kind: 'circle',
      center: [170, 35, -55],
      r: 24,
      facing: 'y',
    },
  ],
  // Los costados del lente, de la base al frente.
  tangents: [
    [
      [-68, 135, -110],
      [-60, 135, -180],
    ],
    [
      [68, 135, -110],
      [60, 135, -180],
    ],
  ],
  draw: [5.5, 34],
  fade: [52, 58],
};

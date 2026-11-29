# Requisitos

## Qué es

Un portafolio personal con los highlights de mi fotografía análoga. Después vienen un
explicador de cómo funciona una cámara análoga (V2) y un simulador para sacar fotos en la
página (V3).

## Para quién

Para mí. El público ideal es alguien técnico en fotografía o en diseño web que note por
qué carga tan rápido y en qué orden.

## Por qué

- Mostrar mis fotos bajo CC BY 4.0, para que cualquiera las use dándome crédito.
- Mostrar oficio: un sitio rápido incluso en equipos modestos, con un repo cuidado.
- Probar el plugin Modern Web Guidance en un proyecto real.

## Prioridades

1. Optimización. Si corre lento en un celular de gama baja o un notebook de 4 GB, no sirve.
2. Diseño.
3. Seguridad y calidad del repo, que es público y es portafolio.

## V1: la galería

El 2026-11-29 la V1 quedó solo en la galería, para publicar antes. Su diseño está en la spec
`docs/specs/2026-11-29-direccion-visual.md`.

### Galería

- Entre 20 y 50 fotos de 35 mm. El mínimo bajó de 30 a 20 el 2026-11-26. El criterio de no
  mostrar personas salió de los requisitos el 2026-11-29: es una preferencia personal al
  elegir las fotos, no una regla del sitio.
- Escaneos en JPEG del Frontier SP-3000, de 0,5 a 1,8 MB y hasta 2043 px por lado.
- Originales en `photos/originals/<slug>.jpg`, con el slug descriptivo de la foto.
- Cámaras: Asahi Pentax SP1000, Nikon N8008 y Leica M2.
- Una grilla y una página por foto, con URL propia.
- Cada foto tiene título y `alt` en español e inglés. El sitio no muestra la cámara ni el
  rollo de cada foto (cambio del 2026-11-29, ADR 0019).
- El aviso CC BY 4.0 y el crédito son uno solo para todo el sitio, no uno por foto.

### Transversal

- Español e inglés.
- Un pie con las licencias y cómo acreditarme.
- Stack 100% gratis: ante un límite, falla antes que cobrar. Nada pide tarjeta.

## V2: el explicador (no se diseña en la V1)

- Cómo funciona una cámara análoga: lente, diafragma, profundidad de campo y cómo se
  relaciona con las partes físicas, rollo, ISO y velocidad de obturación.
- Anclado a mis tres cámaras: las réflex Asahi Pentax SP1000 y Nikon N8008, y la Leica M2,
  de telémetro. Explica cómo enfoca cada tipo: espejo y pentaprisma, o telémetro.
- SVG propio y CSS nativo, casi sin JavaScript, sin 3D real. Puede reusar la cámara en
  alambre de la portada.

## V3: el simulador (no se diseña en la V1 ni en la V2)

Un simulador de cámara en el navegador: encuadrar, exponer y revelar con brackets RAW
propios, WebGL2 en un worker y solo en su página. Ni la V1 ni la V2 le cierran la puerta.

## Fuera de alcance

Cuentas, formularios y comentarios; analítica en el cliente; 3D real (WebGL o modelos 3D).
La ilusión de profundidad con perspectiva de CSS sí cabe (2026-11-29, spec de la dirección
visual). El simulador de la V3 es la excepción ya prevista.

## Preguntas abiertas

- Un equipo real de gama baja para probar antes de la v1.0.0.
- V3: los brackets RAW chocan con el tope de 25 MiB por archivo de Cloudflare.

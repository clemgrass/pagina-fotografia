# Galería base (issue 11)

Fuente del diseño: `docs/specs/2026-11-29-direccion-visual.md`.

## Orden de los PRs

Decidido por el usuario el 2026-11-29: **mesa → foto → visor**. Cada merge a `main` publica,
y sin la mesa el sitio no muestra fotos. El visor llega al final como mejora progresiva,
con sus mediciones (CPU ×4–6). Contra aceptado: el intro, lo más caro, se mide al último.

1. **Base y mesa de luz** (este plan, rama `feat/mesa-de-luz`).
2. **Página de foto completa:** copia colgada de la cuerda, flecha, `@view-transition`,
   estado `#apagar` sin JS, 404 y la verificación de la CSP con el prefetch (comentario
   del issue 11).
3. **Visor:** curva, cámara 3D y enfoque con scroll.

## PR 1: base y mesa de luz

### Qué entra

- `Base.astro`: fuente, fondo casi negro, capa de grano (SVG de ~400 B), luz de la sala,
  `<main>`, favicon, `og:image`, enlace al otro idioma y pie.
- Portada (`/` y `/en/`): el título estático, centrado en la primera pantalla.
- Mesa de luz: película de 35 mm con 8 perforaciones por lado y número de borde, grid
  centrado de celdas fijas, verticales giradas, interruptor y luz apagada al entrar.
- Página por foto mínima (`/<id>/` y `/en/<id>/`): la foto, un `h1` y la flecha de
  vuelta, para que ningún enlace quede roto. El PR 2 la completa.
- Pie: "Fotos bajo CC BY 4.0" (`deed.es` / `deed.en`), código Apache-2.0 y ejemplo de
  crédito TASL. "clemgrass" y "CC BY 4.0" con `translate="no"`.

Hecho, sumó 1335 líneas. El usuario decidió el 2026-11-29 partirlo en cuatro PRs en
serie; cada uno se abre cuando se mergea el anterior:

- **1a. Datos:** variante de 320 px (ADR 0021), CSS de los placeholders y
  `src/gallery.ts`.
- **1b. Base:** fuente, layout, pie y el título en la portada.
- **1c. Mesa y página de foto mínima**, sin animaciones.
- **1d. Animaciones de la mesa:** titubeo, posado en profundidad y acercamiento al pasar
  el mouse.

### Decisiones de implementación

1. **Fuente.** Space Grotesk variable desde `google/fonts`, commit `00a38a53` (OFL-1.1),
   con un subconjunto latino es/en hecho por `pyftsubset`, vía
   `uvx --from 'fonttools[woff]==4.68.0'`, como ya se corren `reuse` y `zizmor`. Se usa
   la 4.68.0 (2026-10-27) porque la 4.69.x salió el 2026-11-25, hace menos de 7 días.
   El `.woff2` queda versionado en `src/assets/fonts/` y Vite le pone hash. Un script
   lo regenera. La licencia OFL va a `LICENSES/`.
2. **Color del placeholder sin `style` inline.** `photos:build` escribe además
   `.cache/photos.css` con una clase por foto (`.ph-<id> { --ph: #rrggbb }`), y la
   mesa la importa: queda en el CSS con hash. La función que arma ese CSS es pura y
   va con TDD.
3. **Interruptor.** `<input type="checkbox" role="switch">`, dibujado con CSS. Sin el
   atributo `switch` ni su polyfill: solo existe en Safari y el polyfill es JS.
4. **Luz apagada solo con `:has()`.** El estado apagado vive dentro de
   `@supports selector(:has(*))` y en `.mesa:has(...)`, no en `body`. Sin `:has()`, la
   mesa queda prendida: se ven las fotos y no hace falta JS de respaldo.
5. **Imágenes.** `<picture>` con AVIF y JPEG, `srcset` por ancho y `sizes` exacto al
   ancho de la celda (en una vertical girada, el alto de la celda). `loading="lazy"`,
   `width` y `height`. Sin `fetchpriority`: el LCP de la portada es el título.
6. **Variante de 320 px** (ADR 0021, decidida por el usuario el 2026-11-29). Con la de
   480, la carga inicial de `/` en 360×800 pesó 330,8 KB; con la de 320, 193,2 KB.
   Pendiente para el #12: si Lighthouse usa el umbral lazy de conexión lenta y baja las
   24 fotos, serían ~334 KB.
7. **URLs.** El `id` del YAML es el slug en los dos idiomas: `/anden-del-metro/` y
   `/en/anden-del-metro/`.

### Confirmación

- `pnpm check:fast` después de cada cambio y `pnpm check` antes del push.
- Peso del `.woff2` ≤ 30 KB y JS de la portada = 0 KB, medidos sobre `dist/`.
- Recorrido en 360×800 y 1280×800, en `/` y `/en/`, con capturas en la sesión: título
  centrado, sin scroll horizontal, interruptor con su estado accesible, enlace a una foto
  y vuelta.

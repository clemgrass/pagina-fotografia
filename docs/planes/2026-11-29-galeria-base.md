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

### Medición de las animaciones (1d)

Método, mientras no exista la prueba del #12: Chromium 155 sin interfaz, controlado por
CDP desde Node, con `Emulation.setCPUThrottlingRate` en 6 sobre el build servido con
`astro preview`. Cuenta los cuadros con `requestAnimationFrame` durante cada interacción y
repite todo con `prefers-reduced-motion: reduce`, que apaga las animaciones. La
diferencia entre los dos modos es el costo de las animaciones. `document.getAnimations()`
confirma que cada una corrió.

Resultados del 2026-11-29 (móvil 360×800 con DPR 2; el mouse, en 1280×800):

| Pieza                                       | Con movimiento            | Reducido                  |
| ------------------------------------------- | ------------------------- | ------------------------- |
| Prender la luz (titubeo)                    | 60 fps, peor cuadro 33 ms | 60 fps, peor cuadro 33 ms |
| Scroll por la mesa (posado, 24 animaciones) | 61 fps, 17 ms             | 61 fps, 17 ms             |
| Mouse sobre 12 fotos (acercamiento)         | 60 fps, 17 ms             | 60 fps, 33 ms             |
| Píxeles decodificados                       | 8,2 MB                    | 8,2 MB                    |

- El cuadro de 33 ms al prender sale en los dos modos: es el recálculo de `:has()`, no el
  titubeo.
- Esta medición encontró dos errores. El minificador juntaba `animation` con
  `animation-timeline` en un shorthand que el navegador descarta, así que el posado nunca
  corría; ahora va con longhands. Además, la regla de luz apagada fijaba `scale: 1` y
  arrancaba 24 transiciones invisibles al prender; ahora usa `none`.
- Sin verificar: la memoria de capas. El conteo por `LayerTree` no cambió entre los dos
  modos y no confío en esa lectura. Va en la prueba de memoria del #12.

## PR 2: página de foto completa

### Verificado antes de empezar

- La CSP no bloquea el prefetch (pregunta del comentario del issue 11). El 2026-11-29, en
  producción con Chrome: hover sobre un cuadro de `/en/`, clic, y la página de foto llegó
  con `deliveryType: "navigational-prefetch"`, sin errores de CSP en la consola. No hace
  falta una ADR.
- La 404 ya está configurada: `scripts/wrangler.ts` exige `not_found_handling:
"404-page"` y su test pasa. Solo falta la página.

### Partición

- **2a. La copia y el paneo** (~260 líneas): la copia con margen blanco, colgada de una
  cuerda que cruza la pantalla; la flecha de grafito al costado, que en pantallas chicas
  baja a la esquina; y el paneo con `@view-transition`.
- **2b. Volver con la mesa prendida y la 404** (~150 líneas): `:target` en el cuadro
  prende la mesa, el enlace "Apagar la luz de la mesa" a `#apagar` y el negativo velado
  de la 404.

### Decisiones de implementación

1. **Paneo sin JS.** Las dos páginas activan `@view-transition` en `base.css`. Los
   pseudo-elementos del paneo viven en la página que llega, así que cada una pone su lado
   con `::view-transition-old/new(root)`: la de foto entra desde la derecha y la portada
   desde la izquierda. El plan proponía `types` con `:active-view-transition-type()`; no
   hizo falta, y esto es más simple. Solo `translate`, dentro de
   `prefers-reduced-motion: no-preference`; en Firefox solo navega. Contra: cambiar de
   idioma en la portada también panea desde la izquierda.
2. **`<link rel="expect" href="#print" blocking="render">`** en la página de foto, para
   que el paneo no llegue a una página en blanco. No espera los píxeles de la foto: si no
   llegan a tiempo, se ve el color del placeholder.
3. **Tamaño de la copia.** El ancho es el menor entre el límite por ancho y el alto
   disponible por la proporción de la foto. `--ar` llega en `.cache/photos.css`, junto al
   color, así que la copia tiene su tamaño desde el primer render. `sizes` usa el mismo
   `min()` (MDN: los valores de `sizes` admiten funciones matemáticas), con la proporción
   de cada foto. Verificado en Chromium 155: a 1920×1080 elige la variante de 1440 y no la
   de 2043. Sin verificar en Firefox y WebKit; si no soportan `min()` ahí, usan `100vw` y
   bajan una variante más grande, sin romperse.
4. **Medir el clic completo**, como pide la spec: por CDP, con CPU ×6, el tiempo desde el
   clic hasta el LCP de la página de foto, con y sin prefetch.

### Medición del clic (2a)

`astro preview` no aplica `_headers`, así que en local no hay `Speculation-Rules`. Para
medir, un servidor mínimo de Node sirvió `dist/` con las cabeceras de `_headers`, leídas
con `scripts/headers.ts`. Chromium 155 sin interfaz por CDP, 1280×800, CPU ×6 y red Slow 4G
(150 ms, 1,6 Mbps). Hover sobre un cuadro, clic y LCP de la página de foto, tres veces cada
modo.

| Modo                             | Llegada                 | Clic → LCP de la foto |
| -------------------------------- | ----------------------- | --------------------- |
| Con prefetch                     | `navigational-prefetch` | 733 y 737 ms          |
| Sin prefetch (reglas bloqueadas) | red                     | 872, 889 y 896 ms     |

- El prefetch ahorra un viaje de red (~150 ms). Lo que queda es bajar la foto: el prefetch
  trae solo el HTML.
- En dos corridas el LCP fue el texto del pie, porque la foto no alcanzó a pintarse en la
  ventana de medición; no entran en la tabla.
- Idea sin decidir: la variante de 320 de la mesa ya está en caché; mostrarla bajo la
  copia mientras llega la grande haría que el clic se sienta instantáneo en gama baja.

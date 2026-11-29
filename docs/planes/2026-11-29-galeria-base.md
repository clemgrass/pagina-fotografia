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

## PR 3: visor

Decidido por el usuario el 2026-11-29: medir el prototipo antes de planear.

### Medición del prototipo

Chromium 155 sin interfaz por CDP, 1280×800, CPU ×6, con GPU real (Intel UHD 620:
`--enable-gpu --use-gl=angle --use-angle=gl --enable-gpu-compositing
--enable-gpu-rasterization --ignore-gpu-blocklist`). Sin esas banderas compone por
software y los números no sirven. Una traza por corrida (`DrawFrame` y `DroppedFrame`)
mientras la rueda del mouse recorre el visor a 1500 px/s. La métrica es **cuadros perdidos
por pasada**; los fps no sirven, porque el arnés los topa en 50–53 aunque no haya nada que
dibujar. Ruido: ±15 cuadros entre sesiones; cada comparación va contra el prototipo medido
en la misma sesión.

| Variante (5 corridas, salvo las marcadas)       | Cuadros perdidos |
| ----------------------------------------------- | ---------------- |
| Control: visor oculto                           | 4                |
| Visor sin ninguna animación (3)                 | 3                |
| **Prototipo completo**                          | **88–94**        |
| Sin animar aristas ni figuras                   | 48–53            |
| Sin animar las figuras (`dibujar`)              | 71               |
| Sin animar las aristas (`trazar`)               | 76               |
| Aristas y figuras sin `desvanecer`              | 81 (contra 94)   |
| Sin animar la cámara (`mundo`, 3)               | 78               |
| Sin curva                                       | 80               |
| Sin máscara de grano, sin `blur`, sin luz, etc. | 76–88            |

- El costo está en las animaciones: sin ellas se pierden 3 cuadros.
- No es el hilo principal: con CPU ×1 se pierden 82. Tampoco la GPU: ~2 ms por cuadro.
- No hay una pieza culpable. Aristas y figuras juntas son la mitad; ninguna sola lo explica,
  y quitar media animación por arista (`desvanecer`) ahorra poco.
- Sin medir: el móvil con trazas. La medición vieja (sin GPU, contando
  `requestAnimationFrame`) daba 60 fps en 360×800.
- `Input.synthesizeScrollGesture` con GPU se colgaba en ~40 % de las corridas; por eso la
  rueda.

### Partición

- **3a. Modelo de la cámara** (~250 líneas, TDD): la cámara como datos (vértices, el orden
  en que la línea los recorre y las figuras) y una función que calcula, por arista, el
  largo, la pose 3D y su tramo del recorrido a velocidad constante. Un script escribe
  `src/styles/visor-geometry.css` con una clase por arista; un test falla si el archivo
  no está al día.
- **3b. Visor quieto** (~250 líneas): la sección del visor reemplaza la portada actual. Sin
  movimiento se ve el título, la cámara armada y la foto enfocada. Es lo que ven Firefox
  (sin `animation-timeline`) y quien pide menos movimiento.
- **3c. Movimiento** (~200 líneas): curva, serpiente, giro, avance al ocular y enfoque, con
  su medición.

### Decisiones de implementación

1. **Geometría en CSS versionado** (spec: "el build genera una clase por arista"). La
   cámara es fija, así que el CSS se genera una vez y se versiona, en vez de generarse en
   cada build como `.cache/photos.css`. El diff se lee y el build no cambia.
2. **La foto borrosa.** La spec pide una miniatura de 24 px estirada, que no existe:
   `WIDTHS` parte en 320. Propuesta: el script de fotos genera una JPEG de 24 px solo para
   la foto del visor. El `blur` va en un elemento quieto: la nítida se funde encima.
3. **La foto nítida carga en diferido** (`loading="lazy"`), con `srcset` y `sizes` igual
   que la copia: no se ve hasta la mitad del recorrido.
4. **Optimizar en 3c, midiendo cada paso** contra el control y contra el prototipo, en la
   misma sesión. En orden de menos a más cambio visual:
   1. Una sola animación por arista: escala y desvanecer en un mismo `@keyframes`
      generado. Medido: −13 cuadros.
   2. Desvanecer la cámara entera como un grupo en vez de 35 piezas. Riesgo: `opacity`
      menor que 1 aplana `preserve-3d`; hay que ver si se nota con la cámara de frente.
   3. Menos aristas: la spec pide una cámara mínima, y hoy son 30 tramos y 5 figuras.
5. **El script de medición se versiona** en `scripts/perf/`, para remedir y para la CI
   futura (#12). Hoy vive fuera del repo.

### Decidido por el usuario (2026-11-29)

- Plan aprobado, con la miniatura de 24 px solo para la foto del visor y el script de
  medición versionado.
- **Meta: ≤ 30 cuadros perdidos por pasada** en escritorio, en esta máquina (control: 4,
  prototipo: ~90). Si no se alcanza con los pasos 1–3, se vuelve a decidir.

- **Miniatura de 24 px para todas las fotos**, no solo la del visor (decidido por el
  usuario el 2026-11-29): el script de fotos no lee el YAML y saber cuál es la del visor
  pedía una dependencia nueva. Son ~500 B por foto; solo se baja la del visor.

### 3c: todo en el compositor

Decidido por el usuario el 2026-11-29, después de verlo en local.

La traza de Chrome dice, por animación, si corre en el compositor y por qué no
(`compositeFailed` en los eventos `Animation`). De ~100, solo 12 no corrían: las que
animan `stroke-dashoffset` (la salida de la curva y el dibujo de las 5 figuras) y la
opacity de esas figuras, arrastrada porque compartía el elemento (código 64,
`TargetHasIncompatibleAnimations`). Basta una animación del hilo principal atada al
scroll para que cada cuadro la espere: por eso quitar piezas de a una ahorraba poco.

| Sitio (5 corridas, CPU ×6, 1280×800, GPU real) | Cuadros perdidos |
| ---------------------------------------------- | ---------------- |
| Control: visor oculto                          | 1                |
| Igual al prototipo                             | 101–102          |
| Sin esas 12 animaciones                        | 1                |
| Figuras con dos animaciones de opacity         | 85               |
| **Todo en el compositor** (con CPU ×1: 0)      | **1**            |

Cambia la spec en dos detalles:

- Al bajar, la curva se desvanece en vez de recoger su cola hacia la cámara. Al cargar
  se dibuja igual (por tiempo, no por scroll).
- Las 5 figuras aparecen con un fundido en vez de dibujarse. Cada una tiene una sola
  animación de opacity (aparecer y desvanecerse), generada en `camera.css`: dos de la
  misma propiedad en un elemento no corren en el compositor.

Las 30 aristas se siguen dibujando como serpiente con `scaleX`.

### Pendiente

- Remedir 1d y 2a con la GPU real; solo pueden mejorar. Pasa al #12, la prueba de
  rendimiento en la CI (decidido por el usuario el 2026-11-29).
- Orden decidido por el usuario el 2026-11-29: primero los picos del visor (3d), después
  el recorrido final que cierra el #11.
- **Carga inicial con el visor** (mismo método que el punto 6 del PR 1, 360×800):
  - 3b, quieto: 266,2 KB, contra 193,2 KB antes. `loading="lazy"` baja la foto del visor
    (960 AVIF, 88 KB) porque queda a ~1200 px del borde.
  - 3c, con el recorrido: **164,3 KB**. La foto del visor se baja igual (el ocular vive en
    la escena fija), pero el visor mide 500–600svh y aleja la mesa: sus fotos de 320 ya
    no entran.
  - Por eso no se hizo el `display: none` del ocular que se había propuesto: el
    presupuesto tiene margen, y con él la foto se bajaría justo al enfocar.
  - Menos movimiento (sin recorrido) queda en 266,2 KB.
- **Móvil con trazas** (360×800, DPR 2, CPU ×6, GPU real, 5 corridas): 0 cuadros
  perdidos; control, 1.

### 3d: la medición versionada

Aprobado por el usuario el 2026-11-29. `scripts/perf/`, sin dependencias nuevas:

- `trace.ts`: funciones puras sobre la traza, con TDD. Cuadros dibujados y perdidos desde
  una `performance.mark`, y las animaciones que no corren en el compositor, con su código.
- `chromium.ts`: lanza Chromium con la GPU real y un cliente CDP mínimo (el `WebSocket` de
  Node). Cada paso tiene un límite de tiempo. El ejecutable sale de `CHROMIUM`, o
  `chromium` del `PATH`.
- `serve.ts`: sirve `dist/` con las cabeceras de `_headers`.
- `scroll.ts` (`pnpm perf:scroll`): recorre un elemento con la rueda a 1500 px/s y mide
  siempre el control (visor oculto) y el sitio en la misma sesión.
- Una traza por corrida, desde antes de cargar: el sondeo del compositor sale de la misma
  traza, y los cuadros se cuentan desde la marca, sin la carga.
- Fuera de `pnpm check`: necesita GPU real y tarda minutos. La CI del #12 decide.
- Solo scroll. El mouse sobre las fotos (1d) y el clic → LCP (2a) quedan para después.
- **En dos PRs** (decidido por el usuario el 2026-11-29): entero quedó en ~920 líneas, el
  doble de lo estimado. 3d-1: `trace.ts` y `serve.ts`, con sus tests. 3d-2:
  `chromium.ts`, `scroll.ts`, `pnpm perf:scroll` y la primera medición.

Primera medición con la herramienta (2026-11-29, `pnpm perf:scroll`, CPU ×6, 5 corridas):

| Pantalla        | Control | Sitio | Sitio, por corrida  |
| --------------- | ------- | ----- | ------------------- |
| 1280×800, DPR 1 | 1       | 1     | 3 · 1 · 1 · 0 · 10  |
| 360×800, DPR 2  | 1       | 0     | 0 · 0 · 13 · 0 · 22 |

- Las medianas son las mismas que en 3c: la herramienta mide igual que el script de la
  sesión.
- Fuera del compositor solo queda `curve-in`, la curva que se dibuja por tiempo al cargar.
  No está atada al scroll.
- La carga de la página pierde sus propios cuadros (113 en una traza de prueba). Por eso
  se cuenta desde la marca.
- El sitio tuvo picos sueltos (10, 13, 22; 29 en una pasada en frío) y el control nunca
  pasó de 2. No se reproducen; ver "Los picos del visor".

### Los picos del visor

Revisado el 2026-11-29, en 360×800 con DPR 2 y CPU ×6:

| Tanda                                   | Pasadas del sitio | Con ≥ 10 perdidos |
| --------------------------------------- | ----------------- | ----------------- |
| Medición de 3d-2                        | 10                | 3                 |
| Sonda con traza detallada (raster, GPU) | 19                | 0                 |
| `pnpm perf:scroll --runs=10`            | 10                | 0 (máximo 2)      |

- Con 3 de cada 10, que salieran 0 en las 29 pasadas siguientes tendría una probabilidad
  de ~10⁻⁵. Los picos fueron de esa tanda: la máquina estaba ocupada en otra cosa.
- La hipótesis de la foto no se sostiene: la del ocular termina de bajar antes de que
  empiece el recorrido, en todas las pasadas.
- Visto de paso: las fotos de 320 de la mesa se bajan durante el recorrido, desde ~20 %,
  por el umbral de `loading="lazy"`. No se ven cuadros perdidos asociados.
- Para comparar una variante, conviene `--runs=10`: con 5, una tanda ruidosa mueve la
  mediana poco, pero llena la columna de picos.

### 3a: notas

- El modelo sale de `gen.mjs`, el generador del prototipo en la sesión del #10. Su salida
  es la misma que se midió. Se porta tal cual: velocidad constante, tramo mínimo de 0,4 %,
  figuras con peso fijo de 120 y las dos tangentes del lente entre 31 % y 34 %.
- Nombres: `.wire-N` por arista y `.shape-<nombre>` por figura (`.edge` ya es de la mesa).

## Cierre

Recorrido final del 2026-11-29 sobre `dist/` de `main`, servido con sus cabeceras
(`scripts/perf/serve.ts`), en Chromium 155 por CDP. En `/` y `/en/`, en 360×800 (DPR 2)
y 1280×800: título, cámara, foto enfocada, mesa apagada, mesa prendida, clic en una foto,
vuelta, 404 y menos movimiento. Capturas en la sesión.

| Revisión                             | Resultado                                         |
| ------------------------------------ | ------------------------------------------------- |
| JS en `dist/`                        | 0 archivos, 0 `<script>` en 51 HTML, 0 `on*=`     |
| Scroll horizontal                    | ninguno, en ningún paso                           |
| Interruptor                          | `role="switch"`, nombre en cada idioma, se marca  |
| Clic en una foto → vuelta            | `/<id>/` → `/#c-<id>`, la mesa vuelve prendida    |
| Menos movimiento                     | 0 animaciones; la cámara armada y la foto quietas |
| Consola, CSP incluida                | sin errores, salvo el 404 de la propia 404        |
| Cuadros perdidos del visor (mediana) | 0–1, igual que el control                         |

- La 404 es una sola página en los dos idiomas: en `/en/no-existe/` el pie sale en
  español. Es lo decidido en 2b.
- Queda para el #12: remedir 1d y 2a con la GPU real, y llevar `pnpm perf:scroll` a la CI.

# Verificación completa (issue 12)

Fuentes: ADR 0010 (presupuestos y memoria) y ADR 0011 (herramientas de verificación).

## Partición

Decidida por el usuario el 2026-11-29, en este orden. Cada PR se abre cuando se mergea el
anterior.

1. **12a. HTML y enlaces:** html-validate y linkinator sobre `dist/`, con los enlaces
   internos y sus anclas.
2. **12b. Playwright con axe:** Chromium, Firefox y WebKit, en 360×800 y 1280×800, sobre
   `dist/` servido con `scripts/perf/serve.ts` (cabeceras reales).
3. **12c. Prueba de memoria:** píxeles decodificados, heap de JS y nodos del DOM, en
   Chromium móvil.
4. **12d. Lighthouse CI:** los umbrales de la ADR 0010 como `error`.
5. **12e. Job semanal de enlaces externos:** no bloquea y abre un issue.
6. **12f. Remedir 1d y 2a** (pendientes del #11) con la GPU real.

## Decidido por el usuario (2026-11-29)

- **`pnpm perf:scroll` queda fuera de la CI**, con una ADR que explique por qué: los
  runners de GitHub no tienen GPU, y sin GPU Chromium compone por software (lección del
  #11). Lighthouse y la memoria sí protegen en la CI.
- **1d y 2a se remiden a mano, al final**, con un script de sesión. Los números van a
  este plan. No se agregan `perf:hover` ni `perf:click`.

## Dependencias

Verificadas el 2026-11-29 en registry.npmjs.org. Ninguna tiene scripts de instalación
propios.

| Paquete                | Versión | Publicada  | Licencia   |
| ---------------------- | ------- | ---------- | ---------- |
| `html-validate`        | 11.21.1 | 2026-11-12 | MIT        |
| `linkinator`           | 8.1.0   | 2026-08-29 | MIT        |
| `@playwright/test`     | 1.65.1  | 2026-11-13 | Apache-2.0 |
| `@axe-core/playwright` | 4.14.0  | 2026-10-15 | MPL-2.0    |
| `@lhci/cli`            | 0.16.1  | 2026-11-11 | Apache-2.0 |

- `html-validate` 11.22–11.24 y `@axe-core/playwright` 4.14.1 tienen menos de 7 días.
- MPL-2.0 es compatible: `@axe-core/playwright` es devDependency y no se distribuye.

## 12a: notas

- **`role="list"` se queda.** html-validate lo marcó como redundante (`no-redundant-role`)
  en la mesa y la 404. No lo es: Safari le quita la semántica de lista a un `<ul>` con
  `list-style: none` o `display: grid`, y `.film` usa los dos. Lo confirma la guía
  `accessibility` de Modern Web Guidance. La regla sigue activa con `exclude: ["list"]`.
- **Enlaces con la API de linkinator, no con su CLI** (`scripts/links.ts`). Las URLs
  absolutas al propio sitio (canonical, `hreflang`, `og:image`) apuntan a producción, y
  la CLI no puede reescribirlas a su servidor local, que usa un puerto al azar. El script
  sirve `dist/` con `serveDist` y las reescribe al puerto local. Con eso revisa 364
  enlaces, contra 290 de la CLI.
- **Falla si no revisó nada.** Con un `--skip` mal puesto, la CLI escaneó 0 enlaces y
  salió con éxito.

## 12b: WebKit en Arch

Probado el 2026-11-29 con Playwright 1.65.1. En Arch, Playwright baja la build de Ubuntu
24.04: Chromium 159 y Firefox 159 abren la portada sin errores, y WebKit 27.2 no arranca.
Le faltan `libicu*.so.74` (Arch trae la 78, y ICU versiona sus símbolos),
`libxml2.so.2`, `libjxl.so.0.8` y `libbacktrace.so.0`.

**Decidido por el usuario (2026-11-29): WebKit solo donde corre.** `pnpm check` corre
Chromium y Firefox siempre, y WebKit si el sistema puede lanzarlo; si no puede, lo avisa
en cada corrida. En la CI corren los tres, y ahí WebKit no puede faltar. Descartadas:
Playwright en Docker (Docker como requisito, ~2 GB) y bibliotecas viejas desde AUR
(depende de una máquina). Va con una ADR (0022).

**Paso en `check.yml`, confirmado por el usuario (2026-11-29):** `playwright install
--with-deps --only-shell chromium firefox webkit` antes de `pnpm check`, sin caché.

Notas:

- El `<input role="switch">` queda bajo el SVG de su `<label>`: los tests hacen clic en el
  label, como una persona, y no en el input.
- Firefox tarda ~2,8 s por test, contra ~2 s de Chromium. Con 3 workers, la suite local
  corre en ~66 s.
- Chromium 159 avisa en la consola `Unrecognized feature: 'browsing-topics'` por el
  `Permissions-Policy` de `_headers`. Es una advertencia, no un error. Se quita en 12c
  (ADR 0023, decidido por el usuario el 2026-11-29).
- Probado contra fallas reales: sin el nombre del interruptor, axe marca `label: #light`;
  con un `style` inline, Chromium y Firefox registran la violación de la CSP.
- En la CI del #42 corrieron los 60 tests, WebKit incluido, en 49 s. El job completo
  tardó menos de 3 minutos. La ADR 0022 pasó a `aceptada` el 2026-11-29.

## 12c: notas

- `browsing-topics` sale del `Permissions-Policy` (ADR 0023). Los tests en el navegador
  ahora también fallan con un aviso de consola sobre `Permissions-Policy` o
  `Content-Security-Policy`: con la cabecera vieja, el test falla y muestra el aviso.
- **Medición antes de fijar los topes** (2026-11-29, Chromium, recorriendo la página
  entera; MB = 2²⁰ bytes):

  | Página              | Pantalla        | Decodificado | Heap de JS | Nodos |
  | ------------------- | --------------- | ------------ | ---------- | ----- |
  | `/`, mesa prendida  | 360×800, DPR 2  | 10,3 MB      | 1,47 MB    | 424   |
  | `/anden-del-metro/` | 360×800, DPR 2  | 2,4 MB       | 0,73 MB    | 70    |
  | `/`, mesa prendida  | 1280×800, DPR 1 | 13,2 MB      | 1,47 MB    | 424   |

  Con `srcset`, `naturalWidth` da el tamaño corregido por densidad: la foto del visor
  (960×649) salía como 360×243. Los píxeles reales salen de cargar `currentSrc` en un
  `Image` sin `srcset`.

- **Topes, decididos por el usuario (2026-11-29)**, en 360×800 con DPR 2:

  | Página   | Decodificado | Heap de JS | Nodos del DOM |
  | -------- | ------------ | ---------- | ------------- |
  | Portada  | 12 MB        | 4 MB       | 600           |
  | Una foto | 4 MB         | 4 MB       | 600           |

  12 MB atrapa la regresión a la variante de 480 en la mesa (~20 MB). Cada foto nueva
  suma ~0,3–0,6 MB y ~13 nodos: el PR que agregue fotos revisa el tope con su motivo.

- **La prueba** (`e2e/memory.spec.ts`, proyecto `memoria` de Playwright): solo Chromium
  móvil, porque usa CDP. Los topes y el cálculo viven en `scripts/memory.ts`, con TDD.
  Mide lo mismo que la medición manual y tarda ~2 s. Cinco corridas seguidas dieron los
  mismos bytes.
- **El pie, solo en la portada** (pedido por el usuario el 2026-11-29, en este PR). Las
  licencias, el crédito y el otro idioma salían también bajo la copia y en la 404. El pie
  pasa de `Base.astro` a `Home.astro`. La página de foto queda sin scroll, y su versión
  en el otro idioma sigue en el `hreflang`. Un test por página lo cubre.
- **Probada contra la regresión:** con el `sizes` de las horizontales de la mesa en
  200 px (piden la de 480), falla con "píxeles decodificados: 16,5 MB, sobre el tope de
  12,0 MB".

## 12d: notas

Decidido por el usuario el 2026-11-29 (ADR 0024): HTML ≤ 15 KB y CSS ≤ 20 KB en vez de
la suma; la CI instala el Chromium completo; `perf:scroll` queda fuera de la CI.

- `@lhci/cli` 0.16.1 trae 246 paquetes, sin scripts de instalación que `strictDepBuilds`
  frene. `pnpm audit`: sin vulnerabilidades conocidas.
- **El servidor local no comprimía.** El HTML de la portada pesaba 31,3 KB en local y
  4,8 KB en producción. `serve.ts` ahora comprime como Cloudflare (brotli 4 o gzip),
  con TDD.
- **Medianas de 3 corridas** (perfil móvil de Lighthouse; las corridas difieren en
  1–3 ms):

  | Página              | LCP    | HTML   | CSS    | Imágenes | Total    | JS  |
  | ------------------- | ------ | ------ | ------ | -------- | -------- | --- |
  | `/` y `/en/`        | 0,90 s | 5,4 KB | 8,4 KB | 89,4 KB  | 124,2 KB | 0   |
  | `/anden-del-metro/` | 1,65 s | 1,7 KB | 4,2 KB | 72,9 KB  | 99,8 KB  | 0   |

  CLS 0 y TBT 0 en todas. La foto queda a 147 ms del tope de LCP (1,8 s): su LCP es la
  foto misma.

- **Resuelta la duda del punto 6 de la galería base:** con la red lenta de Lighthouse,
  la portada baja 4 imágenes, no las 24.
- **Probado contra la regresión:** sin `loading="lazy"` en la mesa, falla con imágenes
  416 KB y total 451 KB.
- El headless shell también sirve para Lighthouse (mismos números), pero su ruta no está
  en la API pública de Playwright.

### El TBT intermitente de la portada

El primer `pre-push` falló por el TBT de `/` y `/en/` (mediana 248 y 352 ms; tope 50).
Reproducido en 1 de cada 4 tandas.

- **Causa 1, `curve-in`:** dibujaba la curva con `stroke-dashoffset`, en el hilo
  principal, durante 1,6 s. Sin ella, el trabajo del hilo al cargar bajó de 1100–2300 a
  500–1000 ms. Pasa a un fundido con `opacity` (decidido por el usuario el 2026-11-29),
  y `perf:scroll` confirma que ya no queda ninguna animación fuera del compositor.
- **Causa 2, la máquina:** 6 GB de swap, gobernador `powersave` y otras sesiones
  abiertas. El `benchmarkIndex` de Lighthouse varió de 175 a 1250, y el TBT de una misma
  página, de 0 a 1456 ms. LCP, CLS y los tamaños no se movieron.
- **`content-visibility: auto` en la mesa, probado y descartado:** bajaba el estilo al
  cargar (~450 → ~80–190 ms simulados), pero al llegar con el scroll perdía 37–56
  cuadros (contra 0–4) y sacaba del compositor las 24 animaciones de posado.
- **Decidido por el usuario (2026-11-29):** 5 corridas, Lighthouse antes de Playwright
  en `pnpm check`, y TBT como `error` solo en la CI (en local, `warn` con aviso). Todo en
  la ADR 0024.
- Con la mesa recorrida por el teclado: Tab llega al interruptor y a las fotos, cada una
  a la vista, en Chromium y Firefox. Quedó como test, igual que el cuadro a la vista al
  volver de una foto.

## 12e, 12f y la CI más rápida (un solo PR)

Decidido por el usuario el 2026-11-30: 12e y 12f van juntos, más dos ahorros en la CI.

### La CI

Con 12d, `pnpm check` en la CI pasó de 75 a 285 s; Lighthouse sumaba ~210 s. Medido:
limitar Lighthouse a la categoría de rendimiento no ahorra (41 contra 40 s por 3
corridas). El tiempo se va en cargar la página, en la captura de página completa
(~1,5 s, porque la portada mide ~6000 px) y en arrancar Chrome.

- **Sin la captura de página completa** (`disableFullPageScreenshot`): ninguna aserción
  la usa.
- **Sin `/en/` en Lighthouse:** mismo CSS, mismas imágenes y el mismo HTML que `/`.
  Playwright la sigue probando.
- Se mantienen las 5 corridas. En local, Lighthouse bajó de ~150 a 89 s.

### 12e: enlaces externos

- `node scripts/links.ts --publicado` recorre el sitio publicado y revisa todos sus
  enlaces, externos incluidos, sin recorrer los sitios externos. No compila nada: revisa
  lo que ven los visitantes. Con TDD contra dos servidores locales.
- Contra producción el 2026-11-30: 291 enlaces en 11 s, ninguno roto.
- El workflow semanal abre un issue con la lista o comenta el que ya está abierto.
- **Probado el 2026-12-02 (#15)** con una rama desechable, `test/enlace-roto-de-prueba`,
  que apuntaba el recorrido a una página que no existe. Lanzado a mano con
  `gh workflow run enlaces-externos.yml --ref test/enlace-roto-de-prueba`: la corrida
  46967145525 terminó en rojo y abrió el #52; la 46967283305 terminó en rojo y lo
  comentó, sin abrir otro. Después se cerró el #52 y se borró la rama.
- Visto en esa prueba: si lo roto es la página donde parte el recorrido, el issue decía
  "enlazado desde" sin nada. Ahora dice "donde parte el recorrido" (`brokenLine`).

### 12f: 1d y 2a con la GPU real

Método: Chromium 155 sin interfaz por CDP con las banderas de GPU de
`scripts/perf/chromium.ts`, sobre `dist/` servido con `serve.ts`, 1280×800 y CPU ×6. El
script fue de sesión y no se versionó.

- **Chromium sin interfaz no tiene mouse:** `(hover: hover) and (pointer: fine)` da
  `false`, y `Emulation.setEmulatedMedia` no lo cambia. Sin eso el acercamiento no
  corre y no hay nada que medir. Se arregla lanzándolo con
  `--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2`.
  La medición de 1d del #11 ("60 fps") probablemente no ejercitó el hover.
- **1d, mouse sobre 12 fotos de la mesa prendida** (12 pasos por foto a 60 Hz, 300 ms
  en cada una, 5 corridas): mediana de **127 cuadros perdidos** de ~255 dibujados (83 ·
  119 · 127 · 133 · 145). Con CPU ×1, 54. Con menos movimiento, 0 perdidos y 0
  dibujados: no sirve como control. El hover anima solo `scale` y corre en el
  compositor; la causa queda por investigar en el #46 (decidido por el usuario el
  2026-11-30).
- **2a, clic → LCP de la foto** (con Slow 4G de Lighthouse, hover de 600 ms antes del
  clic, 3 corridas por modo): con prefetch (`navigational-prefetch`) 697 · 709 ·
  706 ms; sin prefetch (reglas bloqueadas) 821 · 838 · 863 ms. En el #11: 733–737 y
  872–896 ms. El LCP fue la foto en todas. En una corrida de una tanda anterior no
  llegó ninguna entrada de LCP en 10 s.

## Cierre

El issue pedía que `pnpm check` y el `pre-push` corrieran todo. Lo hacen desde 12d. Con
este PR, `pnpm check` corre en orden: formato, tipos, unitarios, fotos, build,
html-validate, enlaces internos, Lighthouse, Playwright con axe y la memoria, REUSE y
zizmor. En local tarda 2 min 47 s.

| PR  | Parte                                                 |
| --- | ----------------------------------------------------- |
| #41 | 12a: html-validate y enlaces internos                 |
| #42 | 12b: Playwright con axe en tres navegadores           |
| #43 | Override de `glob` por la alerta de `minimatch`       |
| #44 | 12c: memoria, ADR 0023 y el pie solo en la portada    |
| #45 | 12d: Lighthouse CI, `curve-in` como fundido, ADR 0024 |
| —   | 12e, 12f y la CI más rápida (este PR)                 |

Queda abierto el #46: el hover de la mesa pierde la mitad de los cuadros.

## Riesgos

- **Tiempo de la CI.** El job tiene 15 minutos. Se mide en cada PR.
- **RAM local.** Playwright corre con pocos workers.

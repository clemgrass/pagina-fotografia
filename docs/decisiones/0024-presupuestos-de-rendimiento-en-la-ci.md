---
status: aceptada
date: 2026-11-29
---

# Presupuestos de rendimiento en la CI

Precisa la ADR 0010: cómo se hacen cumplir los presupuestos de Lighthouse, y qué medición
de rendimiento queda fuera de la CI.

## Contexto

La ADR 0010 fija los presupuestos con Lighthouse CI, entre ellos "HTML + CSS ≤ 35 KB" y
"TBT ≤ 50 ms". Al configurarlo en el #12 (12d) aparecieron cinco cosas:

- Lighthouse CI afirma el tamaño por tipo de recurso (`resource-summary:<tipo>:size`) y
  no puede sumar dos tipos.
- Lighthouse mide bytes transferidos, y el servidor local no comprimía. El HTML de la
  portada pesaba 31,3 KB en local y 4,8 KB en producción, con brotli.
- El TBT de la portada falló de forma intermitente. La causa era `curve-in`, la curva
  que se dibujaba con `stroke-dashoffset` en el hilo principal durante 1,6 s y
  duplicaba su trabajo al cargar.
- Aun sin esa curva, el TBT simulado multiplica por 4 el tiempo observado y no corrige
  por la velocidad del equipo. En la máquina de desarrollo (memoria llena, swap,
  `powersave`), el `benchmarkIndex` de Lighthouse varió de 175 a 1250 y el TBT de una
  misma página fue de 0 a 1456 ms. LCP, CLS y los tamaños no se movieron.
- `pnpm perf:scroll` mide cuadros perdidos del visor. Sin GPU, Chromium compone por
  software y esos números no sirven (#11). Los runners de GitHub no tienen GPU.

## Opciones

- **HTML + CSS partido en dos topes que suman 35 KB.** Contras: más estricto, porque uno
  no puede usar lo que le sobra al otro.
- **HTML + CSS sumados por un script propio** sobre los reportes. Contras: ~40 líneas
  más con sus tests, para una suma.
- **`content-visibility: auto` en la mesa**, para ahorrar estilo y layout al cargar.
  Contras: medido, al llegar con el scroll la mesa se dibuja de golpe (37–56 cuadros
  perdidos, contra 0–4) y sus 24 animaciones de posado salen del compositor. Descartada.
- **TBT con la mejor corrida (`optimistic`).** Contras: afloja el presupuesto; con la
  curva anterior, la mejor corrida daba 0.
- **Fallar si la máquina está lenta**, por el `benchmarkIndex`. Contras: obliga a
  liberar la máquina y repetir el push.
- **TBT bloqueando solo en la CI.** Contras: una regresión de TBT aparece en la CI y no
  en el `pre-push`.
- **`perf:scroll` en la CI, como aviso o bloqueando.** Contras: mide composición por
  software. Como aviso es ruido; bloqueando, falsos positivos.

## Decisión

Decidido por el usuario el 2026-11-29:

- **HTML ≤ 15 KB y CSS ≤ 20 KB**, con KB = 1024 bytes. Hoy: 5,4 y 8,4 KB en la portada.
- **Cada tope se compara con la mediana de 5 corridas.** Sin indicarlo, Lighthouse CI
  usa `optimistic`, la mejor corrida.
- **TBT es `error` en la CI y `warn` en local**, con un aviso en cada corrida. El resto
  de los topes bloquea en los dos. Es el mismo patrón que la ADR 0022 con WebKit.
- **`pnpm check` corre Lighthouse antes que Playwright**, con la máquina menos cargada.
- **`curve-in` pasa a un fundido con `opacity`**, en el compositor, como las 5 figuras
  del visor en el #11. La curva ya no se dibuja: aparece.
- **`scripts/perf/serve.ts` comprime como Cloudflare:** brotli calidad 4 o gzip para
  HTML, CSS, JS, JSON y SVG. Con eso, el HTML de la portada pesa 4778 B en local contra
  4752 B en producción.
- **Lighthouse corre con el Chromium de Playwright** (`chromium.executablePath()`): una
  sola fuente de navegador. La CI instala el Chromium completo, además del headless shell.
- **`pnpm perf:scroll` queda fuera de la CI.** Se corre a mano, con `--runs=10`, antes
  de un PR que toque animaciones, y sus números van al PR.

## Consecuencias

- `pnpm check` suma unos 3 minutos: 3 páginas por 5 corridas.
- Mover bytes entre el HTML y el CSS puede pedir cambiar los topes, en un PR con su
  motivo.
- Una regresión de TBT o de animaciones puede pasar el `pre-push`: la primera la ve la
  CI; la segunda depende de correr `perf:scroll`.

## Confirmación

- `lighthouserc.mjs` tiene los topes de la ADR 0010 con este reparto, con
  `aggregationMethod: 'median'`, y TBT en `warn` solo sin `CI`.
- Sin `loading="lazy"` en la mesa, `pnpm test:lighthouse` falla: imágenes 416 KB y total
  451 KB (medido el 2026-11-29).
- `scripts/perf/serve.test.ts` prueba la compresión.
- `pnpm perf:scroll` no muestra animaciones fuera del compositor.

---
status: aceptada
date: 2026-11-29
---

# Presupuestos de rendimiento en la CI

Precisa la ADR 0010: cómo se hacen cumplir los presupuestos de Lighthouse, y qué medición
de rendimiento queda fuera de la CI.

## Contexto

La ADR 0010 fija los presupuestos con Lighthouse CI, entre ellos "HTML + CSS ≤ 35 KB".
Al configurarlo en el #12 (12d) aparecieron tres cosas:

- Lighthouse CI afirma el tamaño por tipo de recurso (`resource-summary:<tipo>:size`) y
  no puede sumar dos tipos.
- Lighthouse mide bytes transferidos, y el servidor local no comprimía. El HTML de la
  portada pesaba 31,3 KB en local y 4,8 KB en producción, con brotli.
- `pnpm perf:scroll` mide cuadros perdidos del visor. Sin GPU, Chromium compone por
  software y esos números no sirven (#11). Los runners de GitHub no tienen GPU.

## Opciones

- **HTML + CSS partido en dos topes que suman 35 KB.** Contras: más estricto, porque uno
  no puede usar lo que le sobra al otro.
- **HTML + CSS sumados por un script propio** sobre los reportes. Contras: ~40 líneas
  más con sus tests, para una suma.
- **`perf:scroll` en la CI, como aviso o bloqueando.** Contras: mide composición por
  software. Como aviso es ruido; bloqueando, falsos positivos.

## Decisión

Decidido por el usuario el 2026-11-29:

- **HTML ≤ 15 KB y CSS ≤ 20 KB**, con KB = 1024 bytes. Hoy: 5,4 y 8,4 KB en la portada.
- **Cada tope se compara con la mediana de las 3 corridas.** Sin indicarlo, Lighthouse
  CI usa `optimistic`, la mejor corrida.
- **`scripts/perf/serve.ts` comprime como Cloudflare:** brotli calidad 4 o gzip para
  HTML, CSS, JS, JSON y SVG. Con eso, el HTML de la portada pesa 4778 B en local contra
  4752 B en producción.
- **Lighthouse corre con el Chromium de Playwright** (`chromium.executablePath()`): una
  sola fuente de navegador. La CI instala el Chromium completo, además del headless shell.
- **`pnpm perf:scroll` queda fuera de la CI.** Se corre a mano, con `--runs=10`, antes
  de un PR que toque animaciones, y sus números van al PR.

## Consecuencias

- `pnpm check` suma unos 2 minutos: 3 páginas por 3 corridas.
- Mover bytes entre el HTML y el CSS puede pedir cambiar los topes, en un PR con su
  motivo.
- Una regresión de animaciones no la detecta la CI: depende de correr `perf:scroll`.

## Confirmación

- `lighthouserc.mjs` tiene los topes de la ADR 0010 con este reparto, como `error` y
  con `aggregationMethod: 'median'`.
- Sin `loading="lazy"` en la mesa, `pnpm test:lighthouse` falla: imágenes 416 KB y total
  451 KB (medido el 2026-11-29).
- `scripts/perf/serve.test.ts` prueba la compresión.

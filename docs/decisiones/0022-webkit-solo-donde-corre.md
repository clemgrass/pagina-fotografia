---
status: propuesta
date: 2026-11-29
---

# WebKit solo donde corre

Precisa la ADR 0011: dónde corre WebKit.

## Contexto

La ADR 0011 pide Playwright en Chromium, Firefox y WebKit, y `pnpm check` es el mismo
comando en local y en la CI. Playwright publica WebKit solo para Ubuntu y Debian. En otra
distro baja la build de Ubuntu 24.04.

Probado el 2026-11-29 en Arch con Playwright 1.65.1: Chromium 159 y Firefox 159 abren el
sitio, y WebKit 27.2 no arranca. Le faltan `libicu*.so.74` (Arch trae la 78, y ICU
versiona sus símbolos: un enlace a la 78 no sirve), `libxml2.so.2`, `libjxl.so.0.8` y
`libbacktrace.so.0`.

## Opciones

- **WebKit solo donde corre.** En local, Chromium y Firefox siempre, y WebKit si el
  sistema puede lanzarlo. En la CI, los tres. Contras: una falla exclusiva de WebKit
  aparece en la CI y no en el `pre-push`.
- **Playwright en Docker**, con la imagen oficial fijada por digest, en local y en la CI.
  Contras: Docker pasa a ser requisito para clonar y probar; la imagen pesa ~2 GB y suma
  arranque y RAM, y `check.yml` cambia a un job en contenedor.
- **Bibliotecas viejas en el sistema** (`libxml2-legacy`, e ICU 74 y `libjxl` 0.8 desde
  AUR). Contras: depende de una máquina y de AUR, y se rompe con las actualizaciones.
- **Sacar WebKit.** Contras: una falla de Safari pasa sin que nadie lo note. (no discutida)

## Decisión

Decidido por el usuario el 2026-11-29: WebKit solo donde corre.

`playwright.config.ts` intenta lanzar WebKit. Si no puede, no lo incluye y avisa en cada
corrida. Con `CI` definida no pregunta: WebKit se incluye siempre, y si no arranca, falla.

## Consecuencias

- La CI de cada PR sigue cubriendo los tres navegadores.
- Nada se salta en silencio: el aviso sale en cada corrida local sin WebKit.
- Si una falla de WebKit se cuela seguido hasta la CI, Docker sigue disponible como
  opción, sin deshacer esta.

## Confirmación

- En Arch, `pnpm test:e2e` avisa que WebKit no arranca y corre Chromium y Firefox.
- En la CI, la lista de tests incluye los proyectos `webkit-movil` y `webkit-escritorio`.

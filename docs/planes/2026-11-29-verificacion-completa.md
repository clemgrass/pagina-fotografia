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
  `Permissions-Policy` de `_headers`. Es una advertencia, no un error: queda para decidir
  aparte.
- Probado contra fallas reales: sin el nombre del interruptor, axe marca `label: #light`;
  con un `style` inline, Chromium y Firefox registran la violación de la CSP.

## Riesgos

- **Tiempo de la CI.** El job tiene 15 minutos. Se mide en cada PR.
- **RAM local.** Playwright corre con pocos workers.

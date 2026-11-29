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

## Riesgos

- **WebKit en Arch.** Playwright soporta WebKit oficialmente solo en Ubuntu y Debian. Se
  prueba al inicio de 12b, antes de escribir los tests.
- **Tiempo de la CI.** El job tiene 15 minutos. Se mide en cada PR.
- **RAM local.** Playwright corre con pocos workers.

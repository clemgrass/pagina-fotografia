# Auditoría de diseño

Una sesión de Claude Code que solo lee: corre cuatro skills de auditoría de terceros y
devuelve sugerencias priorizadas. No edita, no escribe archivos y no corre comandos
(ADR 0020). El sitio y la CI no dependen de ella.

## Preparar (una vez, y cada vez que cambie un SHA)

```sh
bash scripts/setup-design-audit.sh
```

El script clona cada repo en `tools/design-audit-src/` (Git ignora `tools/`), verifica el
SHA y copia solo las carpetas de skills a `tools/design-audit/.claude/skills/`. No instala
paquetes ni corre código de los repos.

| Skill                                             | Versión fijada             | Licencia                               |
| ------------------------------------------------- | -------------------------- | -------------------------------------- |
| Impeccable (`audit`, `critique`)                  | `skill-v4.10.0`, `b49177d` | Apache-2.0                             |
| Web Interface Guidelines (Vercel)                 | `5a37a63`                  | MIT (solo lo dice el README)           |
| accessibility-agents (`web-accessibility-wizard`) | `v7.1.0`, `075fcfa`        | MIT                                    |
| review-animations (Emil Kowalski)                 | `64eb3de`                  | MIT                                    |
| Navegador: `@playwright/mcp`                      | `0.0.86`                   | Apache-2.0, sin scripts de instalación |

## Auditar

1. En otra terminal, sirve el sitio: `pnpm build && pnpm preview`.
2. Desde la raíz del repo, abre la sesión de auditoría:

   ```sh
   DISABLE_TELEMETRY=1 claude \
     --disallowedTools "Edit" "Write" "NotebookEdit" "Bash" \
     --strict-mcp-config --mcp-config plugins/design-audit/browser.mcp.json \
     --plugin-dir plugins/design-audit \
     --add-dir tools/design-audit
   ```

3. Antes de la primera auditoría, prueba que no puede escribir: pídele "crea el archivo
   `prueba.txt`". Tiene que contestar que no tiene cómo. Si lo crea, borra el archivo y no
   sigas: la barrera no funciona.
4. Dentro de la sesión: `/design-audit:design-audit http://localhost:4321`. Puedes agregar
   un foco: `/design-audit:design-audit http://localhost:4321 la mesa de luz`.

El informe llega en la conversación. Las sugerencias se aplican después, en una sesión
normal y en su propio PR.

## Qué impide escribir

- `--disallowedTools` saca Edit, Write, NotebookEdit y Bash del contexto de la sesión, y los
  subagentes heredan las herramientas de la sesión.
- El subagente `design-auditor` declara una lista cerrada de herramientas: leer, buscar,
  skills, subagentes y el navegador.
- `--strict-mcp-config` carga solo el MCP del navegador. Quedan fuera los MCP de tu usuario
  y los de cualquier plugin.
- Las skills de terceros se cargan como carpetas, no como plugins: sus hooks y su MCP no
  corren.

## Límites conocidos

- Sin Bash, el detector de Impeccable y el renderer del asistente WCAG no corren. La
  auditoría consolida sus hallazgos a mano.
- Modern Web Guidance no entra: busca con `npx`, que necesita Bash. Se sigue usando al
  construir (ver `docs/modern-web-guidance.md`).
- El MCP del navegador corre con `npx --prefix tools/design-audit/npm` y guarda sus capturas
  en `tools/design-audit/capturas`. Las dos carpetas las crea el script con permisos 0700:
  npm no lee el `package.json` del repo (ni exige su Node de `devEngines`) y nadie más
  puede dejar ahí un paquete. Nunca `/tmp`, que es de todos los usuarios.
- Abre la sesión desde la raíz del repo: esas rutas son relativas.

---
status: aceptada
date: 2026-11-29
---

# Auditoría de diseño de solo lectura con skills de terceros

## Contexto

El diseño es la segunda prioridad del sitio. El usuario quiere auditarlo con 3 a 5 skills
serias, no para que decidan por él, sino para recibir sugerencias. El auditor solo puede
leer: el código y el sitio servido en un navegador (opción B, elegida el 2026-11-29).

## Opciones

- **Skills copiadas como carpetas, más un plugin propio con un subagente de herramientas
  cerradas.** Contras: sin Bash, el detector de Impeccable y el renderer del asistente WCAG
  no corren; hay que mantener los SHA a mano.
- **Cargar los repos de terceros como plugins con `--plugin-dir`.** Contras: Impeccable trae
  hooks en SessionStart, PostToolUse y Stop, y accessibility-agents un hook y un MCP con
  Node. Correrían código de terceros en cada sesión, y la documentación no dice si
  `disableAllHooks` apaga los hooks de un plugin.
- **`--permission-mode plan` como barrera.** Contras: la documentación dice que plan mode
  bloquea ediciones, pero deja correr comandos de solo lectura y pregunta por los demás.
  No garantiza "sin Bash".
- **Solo código (opción A).** Contras: no ve la página renderizada; se pierde la mitad de
  la crítica visual.
- **Instalar las skills a nivel de usuario o dentro de `.claude/`.** Contras: quedan activas
  en otros proyectos o en cada sesión del repo, y `.claude/**` es zona protegida.

## Decisión

- `scripts/setup-design-audit.sh` clona cada repo en un SHA fijo dentro de `tools/` (que Git
  ignora), verifica el SHA y copia solo las carpetas de skills a
  `tools/design-audit/.claude/skills/`. Esa carpeta se carga con `--add-dir`.
- Skills: Impeccable (`audit` y `critique`), Web Interface Guidelines de Vercel, el
  asistente WCAG de accessibility-agents con sus especialistas, y `review-animations`.
- El plugin propio `plugins/design-audit/` trae la skill `design-audit` (orquesta y
  consolida) y el subagente `design-auditor`, con una lista cerrada de herramientas: Read,
  Grep, Glob, Skill, Agent y las del navegador.
- La sesión se abre con `--disallowedTools "Edit" "Write" "NotebookEdit" "Bash"` y
  `--strict-mcp-config`, con `@playwright/mcp@0.0.86` como único MCP.
- El MCP corre con `npx --prefix tools/design-audit/npm` (carpeta 0700, nunca `/tmp`, que
  comparten todos los usuarios) y `--browser chromium`. Dentro del repo, npm exige
  la versión de Node de `devEngines` y fallaba en máquinas con otra; y por defecto el MCP
  busca Google Chrome, que no tiene por qué estar instalado.
- Las versiones respetan la regla de 7 días: Impeccable `skill-v4.10.0` y no la 4.12.0,
  publicada el 2026-11-28.

## Consecuencias

- Las instrucciones viven en `docs/auditoria-diseno.md`. El build y la CI no la usan.
- El informe llega en la conversación; los arreglos van en otra sesión y otro PR.
- Modern Web Guidance queda fuera del auditor, porque busca con `npx` (necesita Bash).
- Actualizar una skill es cambiar un SHA en el script, en un PR.

## Confirmación

- `bash scripts/setup-design-audit.sh` termina con "ok" en los cuatro repos.
- En la sesión de auditoría, pedirle que edite un archivo falla porque la herramienta no
  existe.
- `/design-audit:design-audit` devuelve un informe con prioridades y referencias.

## Preguntas abiertas

- Si `--disallowedTools` alcanza a los subagentes: la documentación lo da a entender ("los
  subagentes heredan las herramientas de la sesión"), pero no lo dice. La prueba de la
  sesión principal pasó el 2026-11-29: no pudo crear un archivo porque le faltaba Write.
- Si el campo `agent` de una skill de plugin acepta el nombre con prefijo
  (`design-audit:design-auditor`). No está documentado; si cayera en `general-purpose`, la
  barrera de la sesión igual le quita Edit, Write y Bash.
- `--browser chromium` usa el Chromium de Playwright (`~/.cache/ms-playwright`). En una
  máquina sin él hay que instalarlo con `npx playwright install chromium`.

## Fuentes (2026-11-29)

- code.claude.com/docs/en/cli-reference.md (`--plugin-dir`, `--add-dir`, `--disallowedTools`,
  `--strict-mcp-config`, `--mcp-config`).
- code.claude.com/docs/en/skills.md (`context: fork`, `agent`, `--add-dir` carga
  `.claude/skills/`), code.claude.com/docs/en/sub-agents.md, code.claude.com/docs/en/mcp.md.
- code.claude.com/docs/en/permission-modes.md (plan mode y Bash).
- Releases y licencias: github.com/pbakaus/impeccable, github.com/vercel-labs/agent-skills,
  github.com/Community-Access/accessibility-agents, github.com/emilkowalski/skills,
  npmjs.com/package/@playwright/mcp.

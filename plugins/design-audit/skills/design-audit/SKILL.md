---
name: design-audit
description: Audita el diseño del sitio en modo solo lectura con Impeccable, Web Interface Guidelines, el asistente WCAG de accessibility-agents y review-animations, y devuelve sugerencias priorizadas. Úsala solo cuando el usuario la pida.
disable-model-invocation: true
argument-hint: '[URL del sitio servido, por defecto http://localhost:4321] [foco opcional]'
context: fork
agent: design-audit:design-auditor
---

<!-- SPDX-FileCopyrightText: 2026 clemgrass -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Auditoría de diseño (solo lectura)

Argumentos: $ARGUMENTS. La URL por defecto es `http://localhost:4321`. Si viene un foco
(por ejemplo "la mesa de luz"), audita solo eso.

## 1. Contexto

Lee antes de auditar, porque las sugerencias tienen que respetar lo decidido:

- `AGENTS.md`: reglas del sitio, presupuestos (galería con 0 KB de JS), CSP sin nada
  inline, español de Chile.
- `docs/requisitos.md` y la spec de dirección visual más reciente en `docs/specs/`.
- Las ADR de `docs/decisiones/` que toquen lo que vas a sugerir.

Ese es el contexto de producto. No crees `PRODUCT.md` ni `DESIGN.md`, aunque Impeccable lo
pida: usa estos documentos en su lugar.

## 2. Auditorías

Corre las cuatro. Las independientes pueden ir en subagentes en paralelo. En cada una,
salta los pasos que escriben archivos, corren scripts o aplican arreglos, y anota cuáles
saltaste.

1. **`web-design-guidelines`** sobre `src/**`. Ignora las reglas de React, Next y Tailwind
   y las de copy en inglés (Title Case): el sitio es HTML y CSS nativos, en español.
2. **`impeccable`**, solo sus comandos `audit` y `critique`. Ningún otro: los demás editan
   código. Marca `n/a` en las heurísticas que no apliquen a un portafolio.
3. **`web-accessibility-wizard`**. Responde tú la fase 0 con el contexto del paso 1, sin
   preguntarle al usuario. Corre las fases 1 a 10. Que los especialistas devuelvan su JSON a
   ti; no escribas `.a11y-history/` ni corras el renderer: consolida los hallazgos tú.
4. **`review-animations`** sobre el CSS que anima (scroll, transiciones, view transitions).
   Su autor la marca `disable-model-invocation: true`, así que la herramienta Skill no la
   carga: lee con Read `tools/design-audit/.claude/skills/review-animations/SKILL.md` y
   síguela.

## 3. Navegador

Recorre la URL en 360×800 y 1280×800, en español (`/`) y en inglés (`/en/`). Abre al menos
una página de foto y vuelve. Revisa la consola. Usa capturas para sostener los hallazgos
visuales.

## 4. Informe

Una sola lista de sugerencias, sin duplicados, de P0 (rompe algo) a P3 (pulido). En cada
una:

- **Dónde:** `archivo:línea`, o URL más viewport.
- **Qué pasa** y **por qué importa**, en una o dos oraciones.
- **Regla o criterio** que la respalda (WCAG, regla de la guía, heurística), con la skill
  que la encontró.
- **Sugerencia concreta.** No la apliques.

Si una sugerencia choca con una decisión escrita (ADR, requisito o spec), no la propongas
como arreglo: anótala aparte como "pregunta para el usuario", citando la decisión.

Cierra con lo que no pudiste auditar y por qué (pasos saltados, páginas que no cargaron).
Escribe en español de Chile, tuteando, con oraciones cortas.

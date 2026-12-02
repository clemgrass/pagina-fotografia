---
status: aceptada
date: 2026-12-02
---

# Sin skill de revisión de decisiones

Reemplaza en parte a la ADR 0014: solo "Una skill del proyecto revisa el PR contra
`docs/decisiones/`".

## Contexto

La ADR 0014 pedía una skill del proyecto que revisara cada PR contra las ADR, y el #15
la tenía como tarea. Desde entonces, las decisiones con reglas duras ganaron un control
automático que corre en cada PR:

- La CSP y las cabeceras: `scripts/headers.test.ts` (ADR 0007, 0016 y 0023).
- Los presupuestos: Lighthouse CI y la prueba de memoria (ADR 0010 y 0024).
- Los límites de la IA: `.claude/settings.json` y los git hooks (ADR 0014).
- Las licencias: REUSE en `pnpm check` (ADR 0005).

## Opciones

- **Hacer la skill.** Contras: hay que escribirla, mantenerla al día con cada ADR nueva y
  acordarse de correrla. Revisaría con criterio de modelo lo que los tests ya revisan
  con certeza.
- **Sin skill.** Contras: nada revisa solo una ADR sin control automático en su
  "Confirmación". Eso queda a la revisión del PR.

## Decisión

Decidido por el usuario el 2026-12-02: sin skill. Lo demás de la ADR 0014 sigue igual.

## Consecuencias

- El #15 se cierra sin la skill.
- Una ADR nueva con una regla dura debería decir en "Confirmación" qué test o check la
  hace cumplir. Si no lo tiene, la revisión del PR es el único control.

## Confirmación

- No hay skill de revisión de decisiones en `.claude/`.

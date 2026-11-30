---
status: aceptada
date: 2026-11-29
---

# Permissions-Policy sin browsing-topics

Reemplaza en parte a la ADR 0007: solo la lista del `Permissions-Policy`.

## Contexto

La ADR 0007 niega `browsing-topics` en el `Permissions-Policy`, para que el Topics API
de Chrome no se usara en el sitio. Google lo deprecó junto con el resto de Privacy
Sandbox, y el nombre `browsing-topics` sale de los permissions policy. Firefox y Safari
nunca lo implementaron.

El 2026-11-29, en las pruebas de Playwright (#12, 12b), Chromium 159 avisó en cada página:
`Error with Permissions-Policy header: Unrecognized feature: 'browsing-topics'`. Negar
una API que el navegador ya no tiene no protege nada y ensucia la consola.

## Opciones

- **Quitar `browsing-topics`.** Contras: un Chrome viejo, de antes de la eliminación,
  podría usar el Topics API en el sitio. El sitio no carga código de terceros que lo
  llame.
- **Dejarlo.** Contras: el aviso sale en cada página, en la consola de quien revise el
  sitio, y tapa avisos que sí importan.

## Decisión

Decidido por el usuario el 2026-11-29: `Permissions-Policy: camera=(), microphone=(),
geolocation=()`. Lo demás de la ADR 0007 sigue igual.

## Consecuencias

- La consola de Chromium queda limpia en todas las páginas.
- Si aparece otra API que convenga negar, entra en un PR con su motivo.

## Confirmación

- `scripts/headers.test.ts` espera el `Permissions-Policy` sin `browsing-topics`.
- En Chromium, ninguna página avisa `Unrecognized feature`.

## Fuentes (2026-11-29)

- blink-dev, "Intent to Deprecate and Remove: Topics API": quita los nombres
  `browsing-topics` e `interest-cohort` de los permissions policy.
  www.mail-archive.com/blink-dev@chromium.org/msg15137.html
- chromestatus.com/feature/5135370673061888, "Deprecate and remove: Topics API".

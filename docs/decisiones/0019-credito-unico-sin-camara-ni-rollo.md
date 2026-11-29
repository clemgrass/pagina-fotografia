---
status: aceptada
date: 2026-11-29
---

# Crédito CC BY único para el sitio, sin cámara ni rollo por foto

Reemplaza en parte a la ADR 0005: solo el punto del crédito TASL por página de foto.

## Contexto

La ADR 0005 pedía que cada página de foto ofreciera un crédito TASL (título, autor, fuente y
licencia) listo para copiar. Los requisitos pedían además mostrar la cámara y el rollo de
cada foto. En la spec de la dirección visual, la foto ampliada cuelga sola, sin texto
alrededor. El autor no quiere mostrar por foto ni la cámara ni el rollo.

## Opciones

- **Un crédito único para todo el sitio, en el pie.** Contras: quien comparte una foto
  tiene que armar el título por su cuenta; el TASL completo queda menos a mano.
- **Crédito TASL por foto, escrito "a lápiz" en el margen de la copia.** Contras: agrega
  texto a una imagen que el autor quiere limpia.
- **Crédito por foto en una etiqueta colgada junto a la copia.** Contras: el mismo, y suma
  un elemento más a la escena.

## Decisión

- El aviso CC BY 4.0 y el crédito ("clemgrass") son uno solo para todo el sitio y viven en
  el pie de cada página, incluida la de foto.
- Cada foto mantiene su título y su `alt` en los dos idiomas: el título sigue en `<title>`
  y en un `<h1>` para lectores de pantalla.
- El sitio no muestra la cámara ni el rollo de cada foto. El YAML de fotos no los pide.

## Consecuencias

- El esquema del #6 se achica: título y `alt` en es/en, y la ruta del original.
- La pregunta de la ADR 0005 sobre "un enlace junto al crédito" pasa al crédito del pie.
- Las cámaras pueden aparecer en la descripción general del sitio y en el explicador, no
  por foto.

## Confirmación

- Un test del esquema: el build no exige cámara ni rollo, y falla si falta un título o un
  `alt` en algún idioma.
- La prueba en el navegador encuentra el crédito CC BY en el pie de la portada y de una
  página de foto, en español y en inglés.

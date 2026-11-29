---
status: propuesta
date: 2026-11-29
---

# Variante de 320 px para la mesa de luz

Reemplaza en parte a la ADR 0004: solo la lista de anchos de las variantes.

## Contexto

En la mesa de luz cada cuadro mide entre 124 y 168 px de ancho. Con DPR 2, la variante
más chica que alcanza es la de 480. El 2026-11-29, en el primer recorrido del PR de la
mesa, la carga inicial de `/` en 360×800 pesó 330,8 KB, sobre los 300 KB de la ADR 0010:
306,7 KB eran AVIF de 480. Las fotos llevan `loading="lazy"`, pero Chrome baja las que
están a menos de 1250 a 2500 px del viewport, y la mesa empieza bajo la primera pantalla.

Medido con copias de tres originales (AVIF calidad 70, effort 2):

| Foto             | 320 px  | 480 px  |
| ---------------- | ------- | ------- |
| anden-del-metro  | 8,0 KB  | 17,0 KB |
| gato-en-el-pasto | 14,8 KB | 29,7 KB |
| araucaria        | 20,1 KB | 46,5 KB |

## Opciones

- **Sumar 320 a los anchos.** Contras: 48 archivos más por cada 24 fotos y un build un
  poco más largo.
- **No cargar las fotos con la luz apagada** (`display: none`, y una lazy oculta no baja).
  Contras: al prender la luz, las fotos llegan después del clic.
- **Esperar al visor**, que pone 600svh sobre la mesa. Contras: hasta entonces el sitio
  publicado no cumple el presupuesto, y el problema vuelve al llegar con `#c-<id>`.

## Decisión

Decidido por el usuario el 2026-11-29: las variantes pasan a 320, 480, 960, 1440 y
2048 px. Lo demás de la ADR 0004 sigue igual.

## Consecuencias

- En la mesa, un celular con DPR 2 baja la de 320: cerca de la mitad de los bytes y 2,25
  veces menos píxeles decodificados que con la de 480.
- En escritorio (cuadro de 168 px con DPR 2, 336 px) sigue bajando la de 480.
- Cambia el hash de los parámetros: todas las variantes se regeneran una vez.

## Confirmación

- Los tests de `variantWidths` esperan 320 como primer ancho.
- En 360×800, la carga inicial de `/` queda bajo 300 KB, medida en el navegador y después
  con Lighthouse (#12).

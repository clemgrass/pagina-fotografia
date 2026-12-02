# El scroll del visor y la mesa (issue 48)

`pnpm perf:scroll` contaba `DroppedFrame`, el mismo contador que en el #46 daba 127
cuadros perdidos en un hover que se ve fluido. Con ese contador se fijaron la meta del
visor ("≤ 30 perdidos por pasada con CPU ×6") y el descarte de `content-visibility` en la
mesa.

## Decidido por el usuario (2026-12-02)

- **`perf:scroll` mide como `perf:hover`:** los vsyncs sin `DrawFrame` durante el
  recorrido, los huecos > 25 ms y el más largo, siempre contra el control de la misma
  tanda. `DroppedFrame` queda como referencia, separado en enteros y parciales.
- **La rueda va a 120 Hz, con 12,5 px por evento** (los mismos 1500 px/s), sin esperar la
  respuesta de cada evento.
- **El recorrido sirve para cualquier elemento:** parte con el elemento justo debajo de
  la pantalla y termina cuando su borde de abajo sale por arriba, o en el final de la
  página.
- **La meta del visor ya no es un número.** Reemplaza "≤ 30 cuadros perdidos por pasada"
  (plan del #11), que se medía con `DroppedFrame`. Ahora: ninguna animación fuera del
  compositor, y no empeorar contra `main` en los vsyncs sin cuadro, medidos en la misma
  sesión antes de un PR que toque animaciones. Un número fijo es frágil: entre corridas,
  el sitio va de 16 a 54. `perf:scroll` dice si cumple la parte del compositor.
- **La medición no se persigue si la máquina está cargada** (2026-12-02): no es un
  control crítico.

## Lo que estaba mal

Sondas del 2026-11-30, con Chromium 155, 1280×800, CPU ×6 y la GPU real:

- **En el scroll, `DroppedFrame` se queda corto.** Marcó 0–7 en pasadas del visor a las
  que les faltaban 30–80 de 192 vsyncs sin `DrawFrame`. Los parciales fueron 0–3. En el
  hover del #46 pasaba lo contrario: inflaba.
- **El arnés frenaba la rueda en el sitio y no en el control.** Esperaba la respuesta de
  cada `Input.dispatchMouseEvent` antes de mandar el siguiente. En una pasada del sitio,
  los 4800 px tomaron 5,7 s en vez de 3,2 s: llegaban ~33 eventos por segundo. El control
  tardó 3,4 s. **Sin verificar** por qué la respuesta tarda ~30 ms en el sitio: es
  interno de Chromium.
- **A 60 Hz sin esperar, el reloj de Node no va con el vsync.** Quedan vsyncs sin evento
  de rueda, sin nada nuevo que dibujar: al control le faltaron 7–66.
- **A 120 Hz el control queda estable** (16, 17 y 19). A 240 Hz se satura hasta el
  control (10–86).
- **`--selector=.table` no medía la mesa:** recorría desde arriba de la página, o sea, el
  visor.

## Método

`pnpm perf:scroll` (`scripts/perf/scroll.ts`): Chromium sin interfaz con la GPU real,
una traza por corrida desde antes de cargar, y el recorrido contado desde una
`performance.mark`. Variantes alternadas: control (el elemento oculto y quieto), sitio y,
con `--css`, una variante. Reporta:

- **Vsyncs sin cuadro:** los vsyncs del recorrido menos los `DrawFrame`
  (`transitionFrames` con una sola ventana).
- **Huecos > 25 ms** y el más largo, entre dos `DrawFrame`.
- **Fuera del compositor:** si una animación sale de ahí, los cuadros dibujados ya no
  dicen si se ve fluido.
- `DroppedFrame`, enteros + parciales, solo como referencia.

La revisión del compositor junta todas las corridas y dice en cuántas salió cada falla,
con el nombre del motivo de Chromium (`FailureReason`). Antes miraba solo la primera, y
se perdía las fallas intermitentes. `perf:hover` usa lo mismo.

## Lo que se midió

2026-12-02, Chromium 155, CPU ×6, GPU real, 10 corridas. La máquina se compartía con
otras sesiones: la carga fue de 1,8 a 7. Vsyncs sin cuadro, mediana:

| Recorrido                      | Control | Sitio | Sitio, por corrida | `DroppedFrame` del sitio |
| ------------------------------ | ------- | ----- | ------------------ | ------------------------ |
| Visor, 1280×800 (4800 px, 192) | 13      | 42,5  | 16–54              | 4 + 0                    |
| Visor, 360×800 DPR 2 (160)     | 10,5    | 27,5  | 12–83              | 1,5 + 0                  |
| Mesa, 1280×800 (1120 px, 45)   | 1       | 10    | 7–16               | 0 + 0                    |
| Mesa, 360×800 DPR 2 (89)       | 5,5     | 16    | 12–62              | 0 + 0                    |

- **`DroppedFrame` escondía el costo del visor.** Marcaba 1–4 mientras faltaban ~30
  vsyncs más que en el control. Con la meta vieja, el visor la habría pasado.
- Nada fuera del compositor, en el visor ni en la mesa. **Sin investigar** qué cuesta
  en el visor: no es el hilo principal de las animaciones.
- La mesa se midió en una tanda anterior, más cargada: en el visor esa tanda dio un
  control de 7–141. Los números de la mesa sirven para comparar variantes de la misma
  tanda, no como valor absoluto.

### `content-visibility: auto` en la mesa

Variante de la misma tanda: `.table { content-visibility: auto;
contain-intrinsic-size: auto 1000px; }`.

| Mesa         | Sitio | Con `content-visibility` |
| ------------ | ----- | ------------------------ |
| 1280×800     | 10    | 15                       |
| 360×800 DPR2 | 16    | 15                       |

- La diferencia en cuadros es chica. El #12 había medido 37–56 contra 0–4 con
  `DroppedFrame`.
- **Las 24 animaciones de posado (`settle`) a veces quedan fuera del compositor**, con
  `kAnimationHasNoVisibleChange` (bit 17): arrancan mientras la mesa se salta y Chromium
  no las compone. Con una sonda y CPU ×6 pasó en 1 de 3 pasadas; sin freno, en 5 de 5.
  Fuente: `FailureReason` en
  `third_party/blink/renderer/core/animation/compositor_animations.h` y
  `CheckCanStartEffectOnCompositor` en `compositor_animations.cc`, Chromium `main`,
  leídos el 2026-12-02.
- El descarte del #12 se mantiene por esa razón. El comentario de `light-table.css` ya
  no cita los cuadros perdidos.

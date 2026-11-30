# El hover de la mesa (issue 46)

El #12 midió que el acercamiento al pasar el mouse por la mesa perdía 127 de ~255
cuadros con CPU ×6. El hover se ve fluido: el número venía del contador `DroppedFrame`.

## Decidido por el usuario (2026-11-30)

- **Se versiona `pnpm perf:hover`.** Reemplaza, para el hover, el "no se agregan
  `perf:hover` ni `perf:click`" del plan del #12. Queda fuera de la CI por lo mismo que
  `perf:scroll`: los runners no tienen GPU.
- **La meta del hover:** ninguna animación fuera del compositor y ≤ 30 de 180 vsyncs sin
  cuadro durante las transiciones, con CPU ×6 (mediana de 5 corridas). Reemplaza la del
  #46, "≤ 30 cuadros perdidos", que se medía con `DroppedFrame`. `perf:hover` dice si
  cumple.
- **`perf:scroll` se revisa aparte**, en el #48: usa el mismo `DroppedFrame`.

## Método

`pnpm perf:hover` (`scripts/perf/hover.ts`) hace lo mismo que el #12: Chromium sin
interfaz con la GPU real y un mouse emulado (`MOUSE_FLAG` en `chromium.ts`), 1280×800,
la mesa prendida a 250 px del borde y 12 fotos, con 12 pasos por foto a 60 Hz y 300 ms
quieto. Reporta:

- **Cuadros que faltan:** los vsyncs sin `DrawFrame` mientras corre cada transición
  (180 en 12 fotos de 250 ms).
- **Huecos > 25 ms** y el más largo, entre dos `DrawFrame` de una transición.
- **Fuera del compositor:** si el acercamiento dejó de correr ahí, los cuadros dibujados
  ya no dicen nada (el compositor dibuja aunque el hilo principal se atrase).
- `DroppedFrame`, solo como referencia.

## Lo que se midió

Con CPU ×6 y la mesa a distintas alturas, `DroppedFrame` pasa de ~5 a ~128. Lo que se
dibuja no cambia:

| Mesa en pantalla | `DroppedFrame`        | Faltan en transición (de 180) | Hueco más largo |
| ---------------- | --------------------- | ----------------------------- | --------------- |
| A 250 px         | 60–70 + ~58 parciales | 11–14                         | 30 ms           |
| A 0 px           | 11–30 + ~15 parciales | 11–13                         | 31 ms           |

- En las dos alturas se dibujan ~211 cuadros, con el mismo trabajo por hilo (principal,
  compositor y GPU) y los mismos tiles, raster y activaciones. Los cuadros que manda viz
  a la pantalla (`Display::DrawAndSwap`) dan lo mismo.
- Falta ~1 vsync por foto: el primero, que espera el commit del hilo principal para que
  arranque la transición.
- `DroppedFrame` cuenta como perdidos los cuadros parciales (`hasPartialUpdate`), en los
  que el compositor sí avanzó el acercamiento. Depende de la altura del mouse en la
  pantalla, no de la foto ni de la fila. **Sin verificar** por qué: es interno de
  Chromium.
- Descartado, con variantes en la misma sesión: el visor y su escena 3D, el blur de la
  miniatura, la cámara en alambre, el posado, el interruptor, el resplandor, las capas
  de la mesa, `will-change: scale`, `scale: 1` en la base, el prefetch y decodificar
  las fotos antes.
- Control negativo: animar `margin-left` junto con el `scale` sale marcado fuera del
  compositor (`margin-left ×23`) y le faltan 101 de 180 vsyncs, contra 30 del sitio en la
  misma tanda.

Con la máquina cargada por otros procesos los números suben y saltan mucho. Mira
`uptime` antes de medir.

Con la máquina tranquila y CPU ×6, el sitio cumple la meta: faltan 12–24 de 180 vsyncs,
con 3–20 huecos > 25 ms y ninguna animación fuera del compositor.

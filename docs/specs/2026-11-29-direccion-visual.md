# Dirección visual (issue 10)

## Qué y por qué

La V1 es la galería. Una persona entra, una línea de grafito dibuja una cámara en alambre,
entra por el ocular y enfoca una foto; abajo, las fotos esperan en tiras de negativo sobre
una mesa de luz. Al abrir una, la cámara se mueve a la derecha y la copia está colgada de
una cuerda. Junta el lado técnico (cómo funciona una cámara) con el creativo (las fotos),
sin texto de relleno.

Prototipo aprobado el 2026-11-29: <https://claude.ai/artifact/K7TF2mVYjCF89Nrzdgh5CJ>.
Fue desechable: este documento es la fuente.

- Fuera de alcance: el explicador (V2) y el simulador (V3). Ver `docs/requisitos.md`.
- Antiobjetivos: JS en la galería; una animación que no corra en el compositor; texto que
  explique lo que la escena ya muestra.

## La optimización es crucial

El usuario lo pidió explícito al aprobar el diseño (2026-11-29): la optimización de este
diseño es crucial. Si la escena se ve bien pero corre mal en un celular de gama baja o en
un notebook de 4 GB, no está lista (`docs/requisitos.md`, prioridad 1).

- Cada pieza animada se implementa con `transform` u `opacity`, y se mide antes de darla por
  terminada: cuadros por segundo con CPU ×4–6, memoria de capas y píxeles decodificados.
- Si una pieza no cumple, se simplifica la pieza; no se aflojan los presupuestos.
- El intro (curva y cámara) es lo más caro de la página: se mide primero y en un equipo
  real de gama baja antes de la v1.0.0.

## Enfoques

Se compararon cinco bocetos el 2026-11-27.

- **Visor y mesa de luz (elegido).** Contras: el intro es largo y es lo más caro de la
  página; hay que medirlo en gama baja.
- **Hoja de contactos.** Contras: sin un recorrido de entrada; muy plano.
- **Ficha técnica.** Contras: fría para mostrar fotos.
- **Diafragma.** Contras: el recorrido enseña menos que el visor.
- **Cuarto oscuro.** Contras: la luz roja tiñe las fotos en blanco y negro.

## Diseño

### Base

- Fuente: Space Grotesk (OFL-1.1), variable 300–700, servida desde el sitio con un
  subconjunto latino de es/en. Presupuesto: 30 KB como máximo (el subconjunto latino de
  Google pesa 22 KB). `font-display: swap` y `font-size-adjust: from-font`.
- Fondo neutro casi negro, sin tinte, para no ensuciar las fotos en blanco y negro. Grano
  de película: un SVG de unos 400 bytes en una capa fija con opacidad .07. La luz de la
  sala es otra capa fija con un degradado: nada de `background-attachment: fixed`.
- Trazos de "grafito": color liso con una máscara de grano. Nunca un `filter` en algo que
  se anima, porque se repinta en cada cuadro.
- Textos en `rem`. Sin texto visible salvo el título y el pie.

### Portada y visor

- Título único, centrado en la primera pantalla: "Mis fotos análogas 35 mm favoritas" /
  "My favorite 35 mm film photos". Se parte con `text-wrap: balance` solo si no cabe.
- Una curva de grafito rodea el título sin tocarlo. Al cargar se dibuja; al bajar, su cola
  se recoge hasta una esquina de la cámara (`animation-composition: replace, add`).
- La misma línea dibuja la cámara como una serpiente: cada tramo crece con `scaleX` desde
  donde terminó el anterior, a velocidad constante. Cámara mínima en alambre 3D (cuerpo,
  prisma, lente, dial y ocular), con aristas reales en el espacio y perspectiva de CSS.
- La cámara gira hasta quedar de espaldas. Después la escena avanza hasta el ocular con
  `translateZ(perspectiva × (1 − 1/zoom))`. La ventana del ocular es 3:2, igual que el
  cuadro, así que calza exacto al llegar. Fuera del cuadro, el ocular es negro.
- Enfoque: la foto parte borrosa (una miniatura de 24 px estirada), enfoca rápido, se
  pasa (opacidad .6) y corrige, con un leve "respirar" de escala. Visor con esquinas y
  rectángulo central. La foto del visor la marca el YAML (`visor: true`, una sola).
- Largo: 600svh; en pantallas verticales, 500svh.
- Todo el movimiento va dentro de un `@supports` de `animation-timeline` y
  `animation-range`, y de `prefers-reduced-motion: no-preference`. Sin eso se ve quieto:
  el título, la cámara armada y la foto enfocada.

### Mesa de luz

- Película de 35 mm continua: cada cuadro trae su tramo de película con 8 perforaciones
  por lado y su número de borde (▸12, 12A). Grid centrado de celdas fijas: las tiras se
  cortan solas según el ancho y nunca hay scroll horizontal. Las fotos verticales van
  giradas, como en un negativo real.
- Sin título, conteo ni nombres visibles.
- Apagada al entrar: fotos negras, marcos visibles (unos 3,4:1). Un interruptor dibujado
  en grafito (`checkbox` con `role="switch"`) la prende: titubea a media luz y prende,
  sin bajar nunca (WCAG 2.3.1). Mesa, perforaciones, fotos y resplandor comparten tiempos.
- Al pasar el mouse con la luz prendida, la foto se acerca 4 % dentro de su cuadro. Solo
  con `(hover: hover) and (pointer: fine)` y sin movimiento reducido. Foco de teclado:
  anillo de 2 px sobre la película.
- Los cuadros se posan en profundidad al entrar en pantalla (escala .97 y opacidad), con
  pares e impares desfasados.

### Página de foto

- Paneo: la página nueva entra desde la derecha y vuelve desde la izquierda
  (`@view-transition`, cada página define su lado). Tiene que sentirse instantáneo: se
  mide el clic completo, no solo la animación, con prefetch de la mesa y de la foto
  (Speculation Rules, ADR 0009). En Firefox solo navega.
- La copia ampliada, con margen blanco, cuelga de una cuerda que pasa por delante del
  margen de arriba. Sin texto visible: el título va en `<title>` y en un `h1` para
  lectores de pantalla, y el `alt` largo viene del YAML.
- Volver: una flecha de grafito a `../#c-<slug>`. En pantallas chicas baja a la esquina
  inferior y la foto usa el ancho completo.

### Estado y navegación sin JS

- Volver con la flecha baja hasta la fila de la foto y deja la mesa prendida. En vez del
  checkbox se ve el mismo interruptor en "prendido", que es un enlace "Apagar la luz de la
  mesa" a un ancla fija (`#apagar`), que no mueve el scroll. Lo que anuncia el lector de
  pantalla es lo que se ve.
- Entrar por primera vez o desde afuera parte en el título. Ctrl+R conserva la posición,
  como hace el navegador. La flecha suma una entrada al historial; el Atrás nativo
  restaura todo, incluido el interruptor.

### Errores

- Página 404 propia: un negativo velado, en blanco, con la flecha a la mesa.
  `not_found_handling: "404-page"` en `wrangler.jsonc`.
- Una imagen que no carga muestra el cuadro oscuro con su título, no el ícono del navegador.

### Pie

"Fotos bajo CC BY 4.0" con enlace a la licencia (`deed.es` y `deed.en`), el código bajo
Apache-2.0 y un ejemplo de crédito. "clemgrass" y "CC BY 4.0" con `translate="no"`.

## Del prototipo a producción

- CSP sin nada inline (ADR 0007): CSS en archivos con hash. Cada arista lleva hoy su
  geometría en un atributo `style`; el build genera una clase por arista.
- Imágenes con `srcset`, `sizes` y AVIF (ADR 0004). La foto del visor carga en diferido:
  no se ve hasta la mitad del recorrido.
- `<main>`, favicon, meta description y `og:image` en cada página.

## Presupuestos y riesgos

- La galería mantiene 0 KB de JS. LCP ≤ 1,8 s y carga inicial ≤ 300 KB (ADR 0010).
- Medir en gama baja: la curva de la portada es una capa grande que se redibuja mientras
  viaja, y la escena 3D tiene unas 30 capas.

## Confirmación

- Playwright en 360×800 y 1280×800, en `/` y `/en/`:
  - la primera visita parte en el título, centrado;
  - sin scroll horizontal;
  - el interruptor y el enlace "Apagar la luz de la mesa" cambian la luz y su estado
    accesible;
  - volver desde una foto deja la mesa prendida en la fila de esa foto.
- Un test mide que la curva no salta si se baja mientras se dibuja.
- Lighthouse cumple los presupuestos. La auditoría de diseño (ADR 0020) corre sobre el
  build real.

## Preguntas abiertas

- El subconjunto de Space Grotesk: medir su peso real con los glifos de es/en.
- Si el prefetch alcanza para que el paneo se sienta instantáneo en gama baja.

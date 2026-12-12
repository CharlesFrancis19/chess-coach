# Diseño

<!-- impeccable:design-schema 1 -->

## Mundo

**Laboratorio de análisis.** La app se lee como una hoja de trabajo de ajedrez: papel cálido, grilla tenue, tinta, anotaciones en rojo y datos en mono. El tablero es el espécimen; el reporte y el coach son las capas de anotación. La identidad no es un dashboard genérico ni un clon de Lichess: es una mesa de análisis editorial.

## Paleta

| Token           | Valor     | Uso                                  |
| --------------- | --------- | ------------------------------------ |
| `--paper`       | `#f2ecdf` | Fondo principal                      |
| `--paper-2`     | `#e9e1d0` | Paneles secundarios                  |
| `--paper-3`     | `#ded4bf` | Chips y estados                      |
| `--ink`         | `#171915` | Texto y controles primarios          |
| `--muted`       | `#626354` | Texto secundario                     |
| `--line`        | `#cec5b0` | Bordes                               |
| `--line-strong` | `#a89d84` | Bordes de énfasis                    |
| `--accent`      | `#1e5a45` | Verde botella: bueno, links, activo  |
| `--accent-soft` | `#d9e5dd` | Fondo de selección                   |
| `--danger`      | `#b23a2b` | Errores, error grave, foco de jugada |
| `--danger-soft` | `#f1d8d1` | Fondo de error                       |
| `--warn`        | `#9a6a16` | Inexactitudes, pausa                 |
| `--blue`        | `#2c5c83` | Mejor jugada y evaluación            |
| `--board-light` | `#e9dfcb` | Casillas claras                      |
| `--board-dark`  | `#a57a56` | Casillas oscuras                     |

La grilla de fondo es una textura de cuaderno al 4%; no compite con el tablero.

## Tipografía

- **Títulos:** serif editorial (`Iowan Old Style`, Palatino, Georgia). Titulares grandes, tracking negativo.
- **UI:** sans del sistema, tamaños pequeños y directos.
- **Datos:** mono (`SFMono-Regular`, Menlo). Evaluaciones, coordenadas, fechas, etiquetas y navegación.
- Las etiquetas usan mayúsculas con tracking amplio; los datos no.

## Layout

### Shell

- Barra superior con marca, tabs (Analizar / Jugar / Progreso / Ajustes), estado del motor, importar y cuenta.
- Tabs con subrayado rojo en la sección activa.
- Fondo de grilla; contenido centrado con ancho máximo.
- Footer técnico con motor y política de datos.

### Analizar

- Tres columnas: biblioteca (220px), tablero (flex), panel de análisis (370px).
- La biblioteca es una lista compacta: resultado, badge de importada, fecha, jugadas y acciones.
- El tablero está flanqueado por una barra de evaluación vertical.
- Debajo: navegación de jugadas y tarjeta de la jugada seleccionada.
- Panel derecho con tabs Resumen / Jugadas / Coach.
- En mobile: tablero, panel y biblioteca, en ese orden.

### Jugar

- Tablero y reloj a la izquierda; ajustes y análisis de posición a la derecha.
- La partida no arranca hasta **Empezar partida**.
- Si se cambia de pestaña, se pausa y aparece un banner para volver.

### Progreso y Ajustes

- Viven dentro del shell, con su propio encabezado.
- Progreso prioriza métricas, tendencia, debilidades y partidas recientes.
- Ajustes prioriza el formulario del coach y la cuenta.

## Componentes

- **Panel:** borde de 1px, radio 10px, fondo papel, sombra suave.
- **Tab:** mono, mayúsculas, subrayado de 2px; nunca pills genéricas.
- **Move table:** filas de jugada con número, SAN, símbolo de clasificación y evaluación. La selección usa fondo verde suave y una barra interior.
- **Eval bar:** vertical, 12px, blanco/negro, línea de cero en rojo. Sin animación de altura.
- **Move card:** borde superior de 2px; datos de evaluación, pérdida y mejor línea.
- **Coach context:** tarjeta de la jugada seleccionada con borde superior rojo, datos locales y botón de explicación.
- **Import dialog:** modal de papel con preview y selector de color.
- **Botones:** rectangulares, radio 6px; primario tinta, secundario borde, peligro rojo.

## Motion

- Cambio de posición del tablero: 160ms.
- Sin animaciones de layout.
- `prefers-reduced-motion` desactiva transiciones.
- La interacción firma es la selección de una jugada: tablero, flecha, evaluación y explicación se actualizan juntos.

## Accesibilidad

- Tabs con `role="tab"`, `aria-selected` y navegación con flechas.
- Botones de jugada con `aria-pressed` y título con clasificación/evaluación.
- No se depende solo del color: símbolos `★ ✓ ?! ? ??` y etiquetas.
- Contraste AA en texto y estados.
- El tablero es de solo lectura en análisis; no hay drag accidental.
- En mobile no hay scroll horizontal.

## Estados

- **Vacío:** “Poné una partida sobre la mesa”, importar y ejemplo.
- **Cargando:** “Esperando al motor…” o progreso de análisis.
- **Sin reporte:** panel derecho con invitación a analizar.
- **Error:** aviso en la barra superior para el motor; errores de proveedor dentro del coach.
- **Partida pausada:** banner ámbar con “Volver a jugar”.
- **Key ausente:** el botón de consulta queda deshabilitado y se linkea a Ajustes.

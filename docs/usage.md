# Guía de uso

Chess Coach analiza partidas ya jugadas. El flujo principal es importar un PGN, analizarlo con Stockfish y revisar los errores con el coach.

## 1. Importar un PGN

1. Entrá a **Analizar**.
2. Tocá **Importar PGN**.
3. Pegá el PGN o subí un archivo `.pgn`.
4. Revisá la vista previa: jugadores, resultado, cantidad de jugadas y fecha.
5. Elegí con qué color jugaste.
6. Tocá **Importar partida**.

También podés usar **Probar con una partida de ejemplo** para ver el flujo completo sin buscar un PGN.

- Se importa la línea principal. Las variantes y los comentarios se ignoran.
- Si el PGN ya estaba importado, se abre la partida existente en vez de duplicarla.
- La partida queda en el historial local y, si tenés sesión, en tu cuenta.

## 2. Analizar

1. Abrí una partida desde la biblioteca de la izquierda.
2. Tocá **Analizar partida**.
3. Esperá las dos pasadas: profundidad 12 en todas las posiciones y 18 en los peores errores.

El análisis se guarda con la partida. La próxima vez que la abras, el reporte ya está listo.

## 3. Leer el análisis

- La **barra vertical** junto al tablero muestra la evaluación desde blancas.
- La **flecha azul** marca la mejor jugada de la posición.
- La **lista de jugadas** usa marcas:
  - `★` mejor
  - `✓` buena
  - `?!` inexactitud
  - `?` error
  - `??` error grave
- Al hacer click en una jugada, el tablero salta a esa posición y aparece la evaluación, la pérdida en centipeones y la mejor línea.
- Las pestañas del panel derecho son **Resumen**, **Jugadas** y **Coach**.

## 4. Preguntarle al coach

- En **Coach**, elegí una jugada en **Jugadas** o con las flechas del tablero.
- Si es un error, aparece **¿Por qué fue un error?**.
- El coach responde solo con evidencia del reporte y cita las jugadas que sostienen cada afirmación.
- También podés pedir un resumen de la partida o escribir una pregunta libre.
- La conversación vive en memoria: no se guarda en el servidor.

## 5. Configurar el coach

En **Ajustes**:

- Elegí proveedor: DeepSeek, OpenAI, Anthropic o Google.
- Elegí o escribí el modelo.
- Elegí el nivel de razonamiento.
- Pegá tu API key.

La API key vive **solo en la pestaña**. No se guarda en IndexedDB, localStorage, sessionStorage ni en el servidor. Si recargás o cerrás sesión, tenés que pegarla de nuevo.

El proveedor, el modelo y el razonamiento sí se guardan y se sincronizan con tu cuenta.

## 6. Jugar

- Entrá a **Jugar**.
- Elegí nivel, control de tiempo y color.
- Tocá **Empezar partida**. La partida no arranca hasta ese botón.
- Si cambiás a otra pestaña, el reloj y el motor se pausan. Al volver, se reanudan.
- Al terminar, podés abrir el análisis de esa partida desde el resultado.

## 7. Progreso

**Progreso** usa tus reportes guardados:

- Precisión media y ACPL.
- Errores graves y errores.
- Precisión de las últimas partidas.
- Debilidades frecuentes y qué practicar.

## Rutas

| Ruta                   | Vista                                 |
| ---------------------- | ------------------------------------- |
| `/analizar`            | Importar, revisar y analizar partidas |
| `/jugar`               | Partida contra Stockfish              |
| `/progreso`            | Estadísticas y debilidades            |
| `/ajustes`             | Proveedor, modelo, razonamiento y key |
| `/login` y `/register` | Cuenta                                |

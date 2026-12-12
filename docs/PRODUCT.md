# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Jugadores de ajedrez intermedios y avanzados que juegan partidas online o contra el bot y quieren revisarlas después. Llegan con un PGN de Lichess, Chess.com o de esta app, y necesitan entender en frío dónde perdieron, por qué y qué practicar. También lo evalúan reclutadores y pares técnicos desde el portfolio.

## Product Purpose

Analizar partidas ya jugadas con Stockfish y explicar los errores con evidencia. El producto convierte un PGN en un reporte determinístico y después en una conversación de coaching que solo puede afirmar lo que el reporte sostiene. El éxito es que el jugador entienda un error concreto y se lleve un ejercicio o patrón para la próxima partida.

## Positioning

El coach no es un chatbot general: cada afirmación cita una jugada del reporte y se valida contra la evidencia. El análisis es reproducible, corre en el navegador con Stockfish WASM y el reporte queda disponible para revisión en frío. La API key del usuario vive solo en memoria; el servidor no guarda secretos ni conversaciones.

## Operating Context

- El flujo principal es importar un PGN y analizarlo, no jugar una partida nueva.
- El análisis es manual: se dispara con un botón.
- El reporte incluye evaluación por jugada, CPL, clasificación, precisión, ACPL, debilidades y mejor línea.
- El coach permite un resumen, preguntas de seguimiento y explicaciones por jugada.
- La cuenta es opcional; con sesión se sincronizan partidas, reportes y preferencias del coach.
- La API key es BYOK y no persistente.

## Capabilities and Constraints

- Jugador contra Stockfish con niveles y reloj.
- Importación de PGN por texto o archivo, con validación y vista previa.
- Análisis en dos pasadas: profundidad 12 general y 18 en los peores errores, con caché por FEN.
- Reporte persistido en IndexedDB y, con sesión, en Postgres.
- Coach multi-proveedor (DeepSeek, OpenAI, Anthropic, Google) con salida estructurada y un reintento correctivo si las citas son inválidas.
- Chat con historial en memoria; el servidor no guarda turnos.
- Página de progreso con precisión, ACPL, errores y debilidades frecuentes.
- UI en español rioplatense.
- Stack: React + Vite, TypeScript, Stockfish WASM, Fastify, Postgres/Drizzle, Vercel.

## Brand Commitments

- Nombre: Chess Coach.
- Voz directa, clara y sin vueltas, en español rioplatense.
- El ajedrez y la evidencia son el centro; la interfaz no debe tapar el tablero ni el análisis.
- No se inventan jugadas, evaluaciones ni testimonios.

## Evidence on Hand

- App funcionando en https://chess-coach-web-dun.vercel.app
- 197 tests y CI verde.
- Reportes reales generados con Stockfish 19 lite.
- Importación de PGN y análisis de partidas que terminan en mate.
- No hay testimonios, métricas de usuarios ni clientes: no inventarlos.

## Product Principles

1. La evidencia manda: si no está en el reporte, el coach no lo afirma.
2. Analizar primero: la partida importada y su revisión son la superficie principal.
3. Cada error debe llevar a una acción: una explicación, una línea mejor o un ejercicio.
4. La privacidad es parte del producto: la key no se guarda y el servidor no retiene conversaciones.
5. El tablero y la evaluación se leen de un vistazo; el resto se subordina.

## Accessibility & Inclusion

- Navegación por teclado en tabs, listas de jugadas, modales y chat.
- Contraste AA en texto y estados.
- Responsive real: el tablero y el análisis deben funcionar en mobile sin scroll horizontal.
- No depender solo del color para clasificar jugadas: íconos, etiquetas y texto.

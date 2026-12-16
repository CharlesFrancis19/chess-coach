# Decisiones de arquitectura (ADR)

Registro de decisiones tomadas durante el proyecto. Las decisiones reemplazadas se conservan para entender el contexto.

## ADR-001 — TypeScript en todo el stack

**Contexto:** había que elegir lenguaje para dominio, cliente y API.

**Decisión:** TypeScript en los tres.

**Motivo:** el análisis corre en el navegador con Stockfish WASM, así que el dominio debe ejecutarse ahí. Un backend en Python o Rust habría obligado a mover el análisis al servidor, con costo de cómputo y contenedor. Rust se reserva para el shell de Tauri.

**Consecuencia:** un solo lenguaje, un solo `tsconfig`, CI simple. Se resigna ecosistema de IA (LangChain, pydantic) a cambio de simplicidad.

## ADR-002 — Monorepo con pnpm workspaces

**Contexto:** Deckbound usa tres repos; para un proyecto solo eso multiplica CI y versionado.

**Decisión:** monorepo con `packages/*` y `apps/*`.

**Motivo:** el dominio se comparte entre web y API sin publicar paquetes ni taguear versiones. Un solo CI.

**Consecuencia:** el deploy de `apps/api` y `apps/web` se configura por separado dentro de Vercel.

## ADR-003 — `chessops` y licencia GPL-3.0

**Contexto:** `chessops` (GPL-3.0-or-later) es la mejor librería de reglas y PGN en TS; `chess.js` es BSD-2 pero más limitada.

**Decisión:** `chessops` y licencia GPL-3.0 para el repo.

**Motivo:** el proyecto es open source y Stockfish también es GPL-3.0. Usar la mejor librería de dominio vale más que la permisividad.

**Consecuencia:** si alguna vez se quisiera cerrar el código, hay que reemplazar `chessops` por `chess.js`.

## ADR-004 — Stockfish WASM `lite-single`

**Contexto:** el build oficial ofrece full (≈94 MB), lite (≈1.7 MB) y variantes multihilo.

**Decisión:** lite single-threaded en el MVP.

**Motivo:** no requiere aislamiento de origen cruzado ni headers especiales, carga rápido y sigue siendo mucho más fuerte que cualquier humano. Los builds multihilo exigen `COOP: same-origin` y `COEP: require-corp`, que complican el deploy y rompen recursos externos.

**Consecuencia:** `Threads` no tiene efecto. Si hace falta más fuerza, se evalúa un modo profundo con headers.

## ADR-005 — Análisis en el cliente

**Decisión:** el motor corre en el navegador.

**Motivo:** sin costo de cómputo por usuario, funciona offline después de la primera carga y el port a Tauri es directo.

**Consecuencia:** el rendimiento depende del equipo del usuario. Se mitiga con presets, caché por FEN y dos pasadas.

## ADR-006 — Una sola pasada de análisis por posición

**Contexto:** calcular la pérdida de una jugada suele requerir evaluar la posición y sus alternativas.

**Decisión:** analizar cada posición una vez y derivar la pérdida de la diferencia entre evaluaciones consecutivas.

**Motivo:** `pérdida(i) = E(i) + E(i+1)` con evaluaciones en la misma convención. Reduce el cómputo casi a la mitad sin perder precisión para clasificar errores.

**Consecuencia:** la precisión depende de que ambas evaluaciones usen la misma profundidad.

## ADR-007 — Artefacto determinístico + validador de citas

**Decisión:** el reporte es la única fuente de verdad y el coach debe citar jugadas que existan en él.

**Motivo:** convierte la alucinación en un bug medible en lugar de una impresión. Permite reintento correctivo y una métrica publicable.

**Consecuencia:** el prompt es más largo y el modelo tiene menos libertad narrativa. Es deliberado.

## ADR-008 — Sin LangChain ni LangGraph

**Decisión:** un adapter propio sobre el Vercel AI SDK.

**Motivo:** el flujo es lineal (evidencia → prompt → modelo → validar), con un solo contexto y sin ciclos. LangGraph agrega abstracción y superficie de error sin beneficio acá. La salida estructurada se resuelve con Zod.

**Consecuencia:** menos código, más testeable y más fácil de explicar en una entrevista.

## ADR-009 — Sin base de datos en el MVP

**Estado:** reemplazada por ADR-025 (cuentas, sesiones y Postgres). Se conserva como registro del MVP inicial.

**Decisión:** IndexedDB para partidas, reportes, caché y clave del usuario.

**Motivo:** no hay cuentas ni sincronización. Menos superficie de seguridad, cero costo de infraestructura y ningún dato personal en el servidor.

**Consecuencia original:** el historial no se comparte entre dispositivos. ADR-025 agregó Postgres y cuentas sin tocar `chess-core`.

## ADR-010 — API key del usuario en el navegador

**Estado:** actualizada. La clave ya no se persiste en IndexedDB; vive solo en memoria.

**Contexto:** había que elegir dónde guardar la clave del usuario.

**Decisión:** modo `byok` con la clave en memoria (contexto de React) y header `x-coach-key` por request, además del modo `env` para self-host.

**Motivo:** permite una web pública sin pagar el costo de todos los usuarios y sin guardar secretos en reposo.

**Consecuencia:** la clave transita el proxy. Se redacta en logs, nunca va en el body ni en la URL y se pierde al recargar o cerrar sesión.

## ADR-011 — Módulos verticales con contrato de entrada

**Contexto:** `chess-core` era un `src/` plano con un `types.ts` que mezclaba modelo, configuración, reporte y coach. Todo dependía de todo.

**Decisión:** organizar por módulos verticales (`shared`, `model`, `notation`, `evaluation`, `report`, `coach`), cada uno con un `index.ts` como única entrada y dependencias en un solo sentido.

**Motivo:** un módulo se puede leer y borrar sin arrastrar el resto. `types.ts` deja de ser un cajón y cada módulo es dueño de sus tipos.

**Consecuencia:** reglas de import más estrictas y barrels por módulo. `coach` se puede eliminar y el dominio sigue compilando.

## ADR-012 — Fronteras verificadas con dependency-cruiser

**Contexto:** una convención sin enforcement se rompe en pocas semanas.

**Decisión:** `dependency-cruiser` con reglas de paquetes, ciclos, imports no resueltos y código muerto. Corre en CI como `pnpm arch:check`.

**Motivo:** detecta violaciones antes del review, sin depender de disciplina manual. Además produce un grafo consultable.

**Consecuencia:** una dependencia nueva entre paquetes falla el build hasta que se justifique y se ajuste la regla.

## ADR-013 — Errores de dominio con código estable

**Contexto:** los errores estaban dispersos en tres archivos y el consumidor dependía de la clase concreta.

**Decisión:** `DomainError` con `code` (`PGN_INVALID`, `MISSING_EVAL`, `EVIDENCE_INVALID`) y subclases por caso.

**Motivo:** el consumidor discrimina por código sin acoplarse a la implementación, y la API puede mapear a HTTP sin conocer el dominio.

**Consecuencia:** dos formas de identificar el error (clase o código); la clase queda para `instanceof` local, el código para cruzar fronteras.

## ADR-014 — Estado de partida en el dominio, serializable como FEN

**Contexto:** el tablero necesita reglas (legalidad, promoción, enroque, mate) y esa lógica no puede vivir en componentes de React.

**Decisión:** `game/` en `chess-core` guarda el estado como FEN y aplica cada jugada sobre una copia. Expone `playUci`, `playSan`, `legalMoves`, `destsFrom` y `needsPromotion`.

**Motivo:** el estado es inmutable desde afuera, serializable y testeable sin DOM. La UI solo dibuja lo que el dominio decide.

**Consecuencia:** cada operación parsea el FEN. El costo es despreciable y se gana aislamiento y facilidad para persistir o reproducir una partida.

## ADR-015 — Reloj puro con tiempo inyectado

**Contexto:** un reloj con `setInterval` acumulando ticks se desvía y se rompe cuando la pestaña se suspende.

**Decisión:** `clock/` calcula el tiempo a partir de timestamps. Todas las funciones reciben `now`, y el incremento se suma al jugador que acaba de mover.

**Motivo:** sin efectos ni timers en el dominio, los tests son determinísticos y el navegador puede recalcular al volver del segundo plano sin perder precisión.

**Consecuencia:** la UI debe mantener un tick de render, pero el valor autoritativo siempre sale de `remaining(clock, side, now)`.

## ADR-016 — Worker inyectable y cola asíncrona para el motor

**Contexto:** `WasmAnalyzer` necesita un Web Worker, pero los tests de CI no pueden cargar WASM ni depender de un navegador.

**Decisión:** el analizador recibe una `WorkerFactory` que devuelve un `WorkerLike` mínimo (`postMessage`, `terminate`, `onmessage`, `onerror`). Los tests inyectan un Worker falso. Los callbacks se convierten en `AsyncIterable` con una cola propia.

**Motivo:** el protocolo UCI (handshake, streaming, cancelación, timeout) queda cubierto por tests rápidos y determinísticos. El WASM solo se ejercita en el navegador.

**Consecuencia:** el paquete declara `lib: DOM` por `AbortSignal` y timers. La verificación real del binario queda para un smoke test de la app.

## ADR-017 — `engine` no depende de `chess-core`

**Contexto:** el motor devuelve evaluaciones y variantes en UCI, no SAN ni reportes.

**Decisión:** `packages/engine` es independiente. `chess-core` expone `pvToSan(fen, pvUci)` y el armado del reporte; la app conecta ambos.

**Motivo:** evita un ciclo conceptual entre protocolo y dominio, y permite testear el motor sin arrastrar `chessops`.

**Consecuencia:** la app traduce UCI a SAN y normaliza a `PositionEval`. Si mañana aparece otro motor (Leela, Maia), entra por la misma interface sin tocar el dominio.

## ADR-018 — CSS Modules y alias al código fuente

**Contexto:** la app necesita estilos con alcance por componente y consumir los paquetes sin un paso de build previo en cada cambio.

**Decisión:** CSS Modules nativo de Vite, con tokens en `styles/tokens.css`. `vite.config.ts` y `tsconfig.json` mapean `@hearty22/chess-core` y `@hearty22/chess-engine` al `src` de cada paquete.

**Motivo:** cero dependencias de UI, scoping por archivo y HMR inmediato al tocar el dominio o el motor. Los paquetes siguen siendo publicables con su `dist`.

**Consecuencia:** el build de la web compila el código fuente de los paquetes. Si un paquete se publicara fuera del monorepo, habría que consumir `dist`.

## ADR-019 — Persistencia detrás de un repositorio

**Contexto:** Dexie es cómodo, pero acoplar componentes a IndexedDB complica los tests y una futura sincronización.

**Decisión:** `GameRepository` con dos implementaciones: `DexieGameRepository` y `MemoryGameRepository`.

**Motivo:** la app depende de una interface; los tests pueden usar memoria y el día que exista API solo se cambia la implementación.

**Consecuencia:** la base tiene versión 1 con la tabla `games`. Reportes y caché de evaluaciones entrarán en la versión 2 sin perder datos.

## ADR-020 — Stockfish versionado y verificado en CI

**Contexto:** el motor es un binario GPL-3.0 que debe servirse desde `public/`.

**Decisión:** se commitean `stockfish-19-lite-single.js` y `.wasm` (1.8 MB), con `LICENSE.stockfish` y `SOURCE.txt` que indican versión y origen. El CI verifica que existan y no estén vacíos.

**Motivo:** sin los assets la app no funciona y el fallo aparecería recién en el navegador. La licencia exige adjuntar fuente y aviso.

**Consecuencia:** el repo pesa ~2 MB más. Si se actualiza la versión, se reemplazan ambos archivos y se actualiza `SOURCE.txt`.

## ADR-021 — Coach por JSON en lugar de SSE

**Contexto:** los modelos con razonamiento pueden tardar entre 10 y 40 segundos.

**Decisión:** la primera versión usa `POST /api/coach` con JSON y cancelación por `AbortController`.

**Motivo:** la respuesta es un objeto chico y el parser de SSE agrega reconexión, errores parciales y pruebas de streaming. La percepción de espera se resuelve con el estado de carga y el botón de cancelar.

**Consecuencia:** `maxDuration` de 60 s en Vercel. Si más adelante hace falta mostrar progreso, el contrato admite migrar a SSE sin cambiar el payload final.

## ADR-022 — API key por entorno o por usuario, sin persistencia en el servidor

**Contexto:** el proyecto es open source y la web puede ser pública; no conviene pagar todas las consultas ni guardar secretos.

**Decisión:** modo `env` para Docker/self-host y modo `byok` (header `x-coach-key`) para la web. La clave del usuario vive solo en memoria del cliente.

**Motivo:** el servidor no retiene secretos, el costo queda del lado del usuario y el modo self-host sigue siendo simple.

**Consecuencia:** Fastify redacta el header en logs. En modo `env` el proveedor, el modelo y el razonamiento se fijan por entorno y el body no puede cambiarlos.

## ADR-023 — Docker multi-stage con `pnpm deploy`

**Contexto:** la API depende de Fastify y del AI SDK; bundlear todo en un solo archivo rompe por `require` dinámico de dependencias CJS.

**Decisión:** compilar con tsup (dependencias externas) y usar `pnpm deploy --prod` para producir un directorio autocontenido en la imagen final. La web se sirve con nginx.

**Motivo:** evita el problema de interop CJS/ESM y mantiene la imagen de runtime sin devDependencies.

**Consecuencia:** la imagen de la API incluye `src` y `tests` del deploy de pnpm; se puede limpiar más adelante si el tamaño importa.

## ADR-024 — Vercel para el monorepo con configuraciones locales

**Contexto:** Vercel espera un proyecto por despliegue y el monorepo tiene dos artefactos distintos (web estática y API serverless).

**Decisión:** desplegar ambos desde la raíz del repo usando archivos `vercel.api.json` y `vercel.web.json` con `--local-config`. La API usa un handler raíz `api/index.ts` que delega en `apps/api/src/vercel.ts` y monta Fastify; la web publica `apps/web/dist`.

**Motivo:** mantiene el código compartido disponible para el build y evita depender de “Root Directory” con archivos fuera del proyecto. La API necesita `outputDirectory` con un `public/` mínimo para que Vercel no falle. Vercel no matchea rutas anidadas con `[...path].ts` en funciones planas, así que un rewrite manda `/api/(.*)` a `/api/index` y un transform guarda el path original en `x-coach-path`; el handler reconstruye `req.url` antes de entregarlo a Fastify. El handler anidado viejo (`apps/api/api/[...path].ts`) y `apps/api/vercel.json` se eliminaron para que no compitan con la configuración raíz.

**Consecuencia:** los deploy son dos comandos desde la raíz; la integración Git queda pendiente y está documentada. El build de la API compila `chess-core`, `contracts` y la API antes de desplegar.

## ADR-025 — Cuentas, sesiones y Postgres

**Contexto:** el MVP guardaba todo en IndexedDB. Se agregaron cuentas para sincronizar partidas, reportes y preferencias entre dispositivos y para que el coach tenga historial de progreso.

**Decisión:** Postgres (Neon en producción, Postgres 16 en Docker) con Drizzle ORM y migraciones versionadas. Auth propia con email+contraseña (argon2id) y GitHub OAuth. Sesiones opacas de 32 bytes hasheadas con SHA-256 en la base, cookie httpOnly `cc_session`, CSRF de doble cookie `cc_csrf`, bloqueo de cuenta tras 5 fallos y rate limits por ruta. Las partidas y reportes se aíslan siempre por `user_id`.

**Motivo:** el dominio sigue siendo puro y el MVP anónimo sigue funcionando; las cuentas agregan sincronización y datos de progreso sin acoplar `chess-core` a la red.

**Consecuencia:** `apps/api` necesita `DATABASE_URL` para auth, partidas y settings. Sin base configurada, esas rutas responden `503` y el coach sigue funcionando en modo BYOK. La API key del coach nunca se guarda en Postgres.

## ADR-026 — Contratos compartidos con Zod

**Contexto:** web y API duplicaban tipos a mano; la web casteaba respuestas con `as` y la API aceptaba `GameReport` con una validación laxa (`z.custom`/`passthrough`), así que un reporte malformado podía guardarse o romper el prompt del coach y devolver `502` en lugar de `400`.

**Decisión:** crear `packages/contracts` con esquemas Zod de reportes, coach, partidas, settings, auth y config, y tipos inferidos con `z.infer`. La API valida requests; la web valida responses antes de usarlas. `GameReport` v1 se valida completo; el coach acepta 1..200 plies y las partidas hasta 400.

**Motivo:** una sola fuente de verdad para el contrato HTTP, errores de integración visibles en desarrollo/tests y validación runtime en ambos lados.

**Consecuencia:** nuevo paquete workspace que se construye antes de la API y que la web consume por alias al código fuente. Zod entra también al bundle de la web (~100 KB minificados). Los tipos de `chess-core` siguen siendo los del dominio; los tests de contratos verifican que un reporte parseado sea asignable a `GameReport`.

## ADR-027 — Fronteras de módulos verificadas por dependency-cruiser

**Contexto:** la arquitectura decía que cada módulo de `chess-core` se importa por `index.ts` y que el grafo es acíclico, pero había 22 imports profundos y un ciclo a nivel módulo (`game ↔ notation`, más `game → evaluation`). `pnpm arch:check` pasaba porque solo validaba fronteras entre paquetes y ciclos archivo a archivo.

**Decisión:** mover `MATE_CP` a `model/evaluation.ts` y `createGameFromPgn` a `notation/from-pgn.ts`, pasar todos los imports cruzados a barrels y extender dependency-cruiser con reglas de módulos de `chess-core` (barrel único, DAG de capas), capas de `apps/web` (`app → features → entities → shared`), aislamiento de `apps/api` (`db`/`http`/`providers` no importan `modules`; los módulos no se importan entre sí), producción sin tests y código muerto. El router de la web se movió de `app/router.ts` a `shared/router.ts` para que las features no importen la capa app.

**Motivo:** una regla de arquitectura que no se verifica en CI se rompe en pocas semanas.

**Consecuencia:** cualquier violación falla `pnpm arch:check` y el CI. Grafo real documentado: `shared ← model ← {game, clock, evaluation} ← notation ← report ← coach`.

## ADR-028 — Config tipada y capa HTTP con errores unificados

**Contexto:** `config.ts` validaba el entorno con Zod pero el servidor seguía pasando `NodeJS.ProcessEnv` crudo a las rutas, que hacían casts `as ProviderId` y repetían DB check, origen, CSRF, sesión y parseo. No había error handler central y `WEB_ORIGIN` vacío aceptaba cualquier origen.

**Decisión:** `loadConfig` devuelve `AppConfig` validada (entorno, orígenes, `trustProxy`, coach, GitHub) y se inyecta en `buildServer`; se eliminan los casts de proveedor. `http/errors.ts` registra `setErrorHandler` y `setNotFoundHandler`; `http/guards.ts` y `http/validation.ts` concentran `requireDatabase`, `assertAllowedOrigin`, `assertValidCsrf`, `requireUser` y `parseInput`. En producción `WEB_ORIGIN` es obligatoria, CORS queda cerrado si falta y `TRUST_PROXY` permite acotar la confianza en `X-Forwarded-*` (por defecto el proxy de la plataforma en producción).

**Motivo:** fallar rápido ante configuración inválida, tener respuestas de error consistentes y reducir el boilerplate repetido en cada ruta.

**Consecuencia:** `api/index.ts` (Vercel) y `src/index.ts` (Docker/local) comparten `loadConfig` y `buildServer`. Los tests pueden construir el server con `env` parcial o con una `AppConfig` ya armada. La API key del coach y las rutas de auth mantienen sus límites específicos.

## ADR-029 — Persistencia transaccional y operaciones idempotentes

**Contexto:** registro, vinculación OAuth y cambio de contraseña hacían varias escrituras sueltas; `insertGame` hacía check-then-insert y dos requests simultáneos podían terminar en `500` por unique violation; `trimSessions` hacía N+1 deletes; `saveReport` no recibía `userId`; los ids inválidos llegaban a Postgres y devolvían `500`.

**Decisión:** encapsular en repositorios las operaciones atómicas: `resolveOauthUser` y `updatePasswordAndRevokeOtherSessions` usan transacciones; `createUser` e `insertGame` usan `onConflictDoNothing` con relectura; `createSessionAndTrim` crea la sesión, borra las vencidas y recorta a 20 en una transacción con una sola query; `saveReport` verifica dueño y hace el upsert en la misma transacción; los parámetros UUID se validan en la ruta antes de consultar.

**Motivo:** eliminar carreras y estados parciales en los caminos críticos de datos.

**Consecuencia:** las carreras de registro, OAuth e inserción de partidas son idempotentes o devuelven conflicto controlado (`409`) en lugar de `500`. Los tests cubren concurrencia de inserción, aislamiento entre usuarios, reportes inválidos e ids inválidos.

## ADR-030 — Sincronización del historial como servicio inyectable

**Contexto:** la sincronización de partidas y reportes vivía en un `useEffect` dentro de `AnalyzeView`, con `catch` silenciosos y sin tests.

**Decisión:** extraer `entities/sync/library-sync.ts` con dependencias inyectables (repositorios de IndexedDB y una interfaz `LibraryApi`), funciones `loadLocalLibrary`, `syncLibrary`, `pushGameIfOnline` y `claimLocalGames`, y resultado explícito `{ library, synced, error }`. La vista usa el hook `features/analyze/use-game-library.ts`. El cliente HTTP de la web valida respuestas con los esquemas de `contracts` (`parseResponse`, `expectOk`, `ApiError`).

**Motivo:** hacer testeable la lógica de sincronización sin navegador ni Dexie, y sacar de la vista los efectos de red y persistencia.

**Consecuencia:** tests unitarios con repositorios en memoria y API falsa cubren empuje de pendientes, bajada de partidas/reportes, conservación del reporte local, fallo de red y reclamo de partidas anónimas. `AnalyzeView` queda enfocada en la UI y el análisis.

## ADR-031 — Endurecimiento de red y limitaciones asumidas

**Contexto:** la API se despliega como función serverless detrás del proxy de Vercel (y detrás de nginx en Docker). Confiar en cualquier `X-Forwarded-*` permite spoofear IP/protocolo, y el rate limit en memoria no se comparte entre instancias.

**Decisión:** `trustProxy` se configura con `TRUST_PROXY` (`true`, `false` o IPs/CIDR); por defecto se activa solo en producción para confiar en el proxy de la plataforma. En producción `WEB_ORIGIN` es obligatoria y los orígenes no permitidos se rechazan; sin orígenes configurados, CORS queda cerrado. El rate limit sigue con almacén en memoria, pero el bloqueo de cuenta por intentos fallidos se guarda en Postgres (global entre instancias).

**Motivo:** cerrar la superficie de red sin introducir infraestructura nueva (Redis) para un proyecto de este tamaño.

**Consecuencia:** el rate limit por IP no es estrictamente global en Vercel; se documenta en `security.md` como limitación conocida. Si el proyecto crece, se reemplaza el store por uno compartido (Postgres/Redis) detrás de la misma opción de Fastify.

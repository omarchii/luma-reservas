# Reservas 2d (Mis clases, Tu camino y congelar): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la alumna vea sus próximas clases, las cambie de lugar o de clase y las cancele sin sorpresas con su saldo, vea su camino con sus metas (y se le celebre cada una una sola vez), y pida, retire y siga una pausa de su paquete, con todo lo del servidor probado contra la base.

**Architecture:** Las reglas ya existen en `src/lib/booking/` (2a): cancelar, cambiar de reformer, cambiar de clase, pedir, retirar y resolver una pausa, con sus transacciones y sus bloqueos. Este paquete casi no escribe reglas nuevas: agrega un seguro a cancelar (no se pierde una clase sin avisarle), las lecturas de las pantallas en `src/lib/alumna/` (Mis clases, Tu camino, metas, congelar), dos módulos puros que también puede usar el navegador (`pausa.ts` y `mis-clases-textos.ts`), las acciones de la alumna y, para el panel, la lista de solicitudes de pausa. Las pantallas van al final, en tareas aparte, pendientes de los dibujos de Fable.

**Tech Stack:** Next.js 16 (acciones de servidor, `refresh()` de `next/cache`), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: «Decisiones del usuario», secciones 4 (reglas 1, 2, 4, 5, 8, 9 y 12), 5 («Mis clases, Tu camino y congelar»), 7, 8, 9, 10 (paquete 2d) y 11.

**Escrito el 2026-12-01** en la rama `reservas-2d`, salida de `reservas-2b` en `d275f23`, que ya traía las tareas 1 a 14 del 2b; le faltaban la 15 y los menores de la 14 (`a6fea72`). Ya trae `reservas-2` con el 2b completo (`1a2c160`). Usa los nombres del 2a tal como están en esa rama y los del 2b de su sección «Nombres que usan los paquetes siguientes». Del 2c solo usa nombres en las tareas marcadas «después de C5» o «pendiente de Fable».

**Revisado el 2026-12-01 en agente aparte** (informe en `..\..\research\revisiones\plan-2d-2026-12-01.md`: 2 que bloquean, 7 que conviene arreglar y 11 menores) y **corregido el mismo día con todo lo del informe**, por pedido del usuario. Lo que se decidió y cómo quedó está al final del informe. Listo para ejecutar las tareas 1 a 10; la 11, con C5.

## Avance de la ejecución (2026-12-01)

**El servidor del 2d (tareas 1 a 11) está listo y probado.** Las tareas 1 a 10 se unieron a `reservas-2` en `21dfab7` (2026-12-01). La 11 se terminó el 2026-12-02 con el 2c ya unido y se une al cerrar esta sesión: eso cumple **C6**. Faltan las pantallas (12 a 17), que esperan a Fable.

**Para la sesión que sigue: leer esta sección antes que nada.** Se ejecutó con subagent-driven-development: un agente por tarea (Opus en high) y otro aparte (Opus en high) que revisó contra el plan y la calidad. Las nueve tareas pasaron su revisión a la primera. En la 10, otro agente aparte revisó las tareas 1 a 9 juntas contra el plan y la spec.

| Tarea | Estado | Commits |
|---|---|---|
| 1 Columnas y migración 0018 | Hecha y revisada | `fcfc096` |
| 2 Cancelar sin sorpresas | Hecha y revisada | `5b1a0b1` |
| 3 Congelar | Hecha y revisada | `49edf51` |
| 4 Tu camino | Hecha y revisada | `be679c7` |
| 5 La meta lograda, una sola vez | Hecha y revisada | `dcb0c1e` |
| 6 Mis clases | Hecha y revisada | `2833a9a` |
| 7 Lo que el panel necesita de las pausas | Hecha y revisada | `dec350f` |
| 8 Acciones de la alumna y cambiar de lugar | Hecha y revisada | `ff56311` |
| 9 Con Postgres real | Hecha y revisada | `55d4f7a` |
| 10 Revisión del servidor | Hecha: los siete puntos de la revisión en verde y un arreglo (abajo) | `6dda8d6` |
| Unión a `reservas-2` (servidor, 1 a 10) | 2026-12-01, árbol idéntico al de `reservas-2d` probado; sin choque de migración (nadie más había unido una) | `21dfab7` |
| Refuerzo de cancelar (2026-12-02) | Hecho y revisado aparte; la alumna sin `expected` cuenta «a tiempo» (abajo, «Deuda y avisos»); unido en `c22939d` | `19feeff` |
| Lote de arreglos (2026-12-02, con el OK del usuario) | Hecho y revisado aparte: el paquete que estás usando es el que sirve hoy, «Entendido» guarda solo la primera hora, orden fijo con empates y cuatro pruebas de Postgres real más completas (abajo, «Deuda y avisos») | `a238515`, `e884890`, `8c5186d`, `033046b`, `d904182` |
| 11 Cambiar de clase | Hecha y revisada aparte (2026-12-02, con C5; trajo `reservas-2` en `bd59659`): el código del plan tal cual, más los mensajes en español con datos raros y dos pruebas que pidió la revisión (abajo, «Tarea 11») | `77b1b1e`, `b8bec96` |
| 12 a 17 Pantallas | Esperan a Fable y al 2c | — |

**Al cerrar la 10:** lint 0 errores (los mismos 30 avisos de antes), `tsc` limpio, lógica 120 archivos y 1369 pruebas, `test:pg` 4 archivos y 21 pruebas. Sin pruebas de navegador (todavía no hay pantallas).

Lo que cambió respecto al texto de las tareas:

- **T1 a T8:** el código es el del plan, tal cual. La migración salió como `drizzle/0018_reservas-2d.sql`, solo con las cinco sentencias.
- **T8:** `grep -n "sensitive"` da dos líneas, no una: la otra es el comentario que trae el propio plan.
- **T9:** cinco llamadas a `overlap` van como `overlap<unknown>(…)`. Con operaciones que devuelven tipos distintos, `tsc` fallaba; solo cambia el tipo.
- **T10, arreglo (`6dda8d6`):** el orden de la regla 1 estaba escrito dos veces (`pickPackage` y `paquetesVigentes`) y `loadCongelar` ordenaba solo por vencimiento, así que Mis clases y Congelar podían enseñar los paquetes en orden distinto. Ahora `paquetesVigentes` y `paqueteActual` viven en `src/lib/booking/decide.ts` con un solo comparador, el mismo de `pickPackage` (que no cambia). `mis-clases.ts` los vuelve a exportar, así que los nombres de la tabla siguen sirviendo, y `loadCongelar` los usa. Lleva una prueba nueva en `tests/alumna-congelar.test.ts`.

**Tarea 11 (2026-12-02).** Antes de empezar se revisaron los nombres del 2c contra lo que supone este plan («Nombres que deja este paquete» del plan del 2c): todos coinciden (`HorarioConCuenta` con `overlay`, `loadClase`, `loadHorario` de hoy a hoy + `abreDias`), así que el plan no cambió. Los dos pendientes «para C6» ya los dejó resueltos el 2c: el saldo del menú usa `expiresOn >= hoy` y los nombres de meses y días viven solo en `src/lib/alumna/fechas.ts`. Ejecutada con Opus en high y revisada aparte con Opus en high (aprobada con un cambio):

- **Mensajes en español (`b8bec96`):** con un `reformerId` vacío o nulo, o sin datos, zod decía su mensaje en inglés y le llegaba a la alumna. Ahora `cambiarSchema` va como `reservar.ts` del 2c: «Elige un lugar.» y «Elige tu nueva clase.». Con dos pruebas más: la clase que ya empezó (`cerrado: 'Esta clase ya empezó.'`) y la que canceló el estudio (`null`).
- **Igual en `tu-clase.ts` (sin arreglar, no es de la 11):** `cancelarSchema` y `lugarSchema` no traen mensaje a nivel de objeto; sin datos, la alumna leería el de zod en inglés. Arreglarlo como en `cambiar-clase.ts` cuando se toque ese archivo (tarea 12 o 13). La pantalla nunca lo manda vacío.
- **Al terminar:** `P test` 150 archivos y 1809 pruebas, `test:pg` 5 y 23, `tsc` limpio, lint sin errores (los mismos 30 avisos, ninguno en estos archivos).

Para las pantallas (tareas 12 a 16):

- **Cambiar de clase (14), el «hoy» del aviso:** `cambioToast(c, today)` necesita el día de Cancún. Sacarlo del servidor (`studioDate(new Date())` en la página o en la acción), nunca de `new Date().toISOString()` en el navegador: después de las 7 PM de Cancún ya es mañana en UTC y una clase de mañana diría «hoy».
- **Cambiar de clase (14), un `reformerId` que no sirve** (que no está en uso o no es un id) sale como `tomado` con `llena: false`, igual que un lugar ganado. La pantalla solo manda los que le dio `loadClase`.

- **Cancelar (13):** la pantalla manda en `expected` lo que la ventana enseñó de verdad, nunca un `'tarde'` fijo. Es lo que hace valer la lectura 1.
- **Volver a cargar (12 y 13):** con `tomado` al cambiar de lugar, o cuando una acción responde con error (por ejemplo «Esta reserva ya está cancelada.» si tocó en otra pestaña), la acción no llama `refresh()`. La pantalla vuelve a traer el salón o Mis clases.
- **«En revisión» (16):** `dias` son los días pedidos completos, pero «Vencería el…» cuenta desde hoy si la pausa ya empezó. No ponerlos juntos sin cuidar eso (o exponer también los días que de verdad se pausarían).
- **«No se pudo» detrás de «En pausa» (16):** si tiene una pausa aceptada en curso y una solicitud más nueva que no se aceptó, el paquete dice «En pausa» y «No se pudo» sale hasta que la pausa termina. Es la lectura 12 al pie de la letra; que Fable diga si así está bien.
- **Elegir paquete en Congelar (16):** ya vienen en el orden de `paquetesVigentes` (primero los que sirven hoy; luego la regla 1), el mismo de Mis clases; el primero es `paqueteActual`.

Deuda y avisos:

- **El paquete que estás usando, arreglado el 2026-12-02 (`a238515`, decidido por el usuario):** antes, un paquete que vence antes pero hoy no sirve (empieza después o está en pausa) salía como «el que estás usando», aunque reservar usa otro. Ahora `paquetesVigentes`, dentro de cada grupo (con clases / sin clases), pone primero los que sirven hoy (`coversDate`) y luego los demás, cada parte con la regla 1. Reservar (`pickPackage`) no cambió. Único caso en que el primero no es el que reservaría hoy: el Ilimitado con el tope del día ya usado, que sigue siendo «el que estás usando».
- **Para quien borre avisos de la bandeja:** la meta por celebrar se lee de la bandeja (`meta:<n>`). Hoy nadie la limpia (el 2e-avisos lo dejó fuera y la limpieza diaria solo borra los avisos del equipo). Quien lo haga no debe borrar un aviso `meta:` mientras `student.celebrated_goal` sea menor que su número, o la meta se perdería sin avisar.
- **Para C6:** el saldo del menú del 2c (`src/lib/alumna/saldo.ts`) debe usar la misma idea de paquete vigente (`expiresOn >= hoy`). En `reservas-2c` así está; confirmarlo al unir.
- **Cancelar, reforzado el 2026-12-02 (`19feeff`):** con la alumna como actor y sin `expected`, `cancelBooking` cuenta «a tiempo»: si ya es tarde, lanza `CancelChangedError` y no cancela. El equipo y el sistema, sin `expected`, siguen cancelando sin preguntar. Diez llamadas de las pruebas del 2a que cancelaban tarde ahora mandan `expected: 'tarde'` (lo que mandaría la pantalla); ninguna cambió de hora ni de aserción. Lo revisó un agente aparte (aprobado).
- **Nombres de meses y días, repetidos:** quedan en `src/lib/alumna/fechas.ts` (2f) y en `mis-clases-textos.ts` (2d), y el 2c traerá una tercera copia en `horario.ts`. Al unir el 2c, dejar uno solo y que los otros lo importen, sin cambiar ningún texto. También está en la ruta («Lo que el servidor del 2d deja para otros paquetes»), igual que lo del saldo del 2c y lo de borrar avisos de la bandeja.
- **Menores corregidos el 2026-12-02 (con el OK del usuario):** el segundo «Entendido» ya no cambia `seenAt`, que guarda la primera hora (`e884890`, con `coalesce`); `loadTomadas` y `listFreezeRequests` desempatan por id (`8c5186d`); cuatro pruebas de `tests/pg/mis-clases.pg.test.ts` comprueban además el mensaje del toque rechazado, los movimientos, quién quedó en qué reformer y que la pausa quedó aceptada con su vencimiento movido (`033046b`).
- **Menores que se dejan así (decidido por el usuario el 2026-12-02):** un texto de «Otro» con el carácter nulo da el error general (no se puede escribir con el teclado, no se guarda nada y no llega al registro); una consulta de conteo por solicitud en la lista del panel (a lo más una en revisión por paquete: milisegundos); `markGoalSeen` siempre escribe (una fila, sin efecto, nunca retrocede).

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2d`, rama `reservas-2d`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo;
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar una página, un layout o una acción, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las de este paquete: `01-app/03-api-reference/04-functions/refresh.md` (acciones) y, en las pantallas, `redirect.md`, `not-found.md` y `use-router.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`. Las de Postgres real: `P test:pg` (levanta su propio Postgres en una carpeta temporal; tarda).
- **Pruebas de navegador:** usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Solo las traen las tareas pendientes de Fable.
- **Textos:** de tú, amigables y sin palabras técnicas. Los que ya están en el diseño se copian tal cual (prototipos del 24 de noviembre, `cel2` y `app`, hasta que Fable los redibuje); donde el diseño usa datos de ejemplo (Sofía, Gaby, el 26 de noviembre), van los reales.
- **Quién hace las cosas:** las operaciones de la alumna reciben su id de la sesión (`runAlumnaAction`), nunca del navegador. Ninguna acción de la alumna recibe `studentId`.
- **Datos de salud:** este paquete no lee los de `student_health`. Lo único que puede traer algo de salud es el motivo de una pausa y su texto con «Otro» (lectura 16): nunca van a la bitácora, al registro del servidor, a un aviso ni a un correo, y en un error no se repiten.
- **zod:** los esquemas usan `{ error: '…' }` para el texto (zod 4, como el 2c). Si la versión del repo no lo acepta, usar la forma que ya usen `src/lib/alumna/profile.ts` o el 2c (`{ message: '…' }` o `.min(1, '…')`); el texto que esperan las pruebas manda.
- **Modelo:** tareas 1 a 9 y 11 (saldos, clases que regresan, vigencias y concurrencia) con Opus en high y revisión en agente aparte; las de pantalla, con Sonnet en medium cuando tengan su dibujo.

## Antes de empezar

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C4** está cumplido (el 2b terminó y está unido a `reservas-2`). Si no, decirle al usuario y no empezar.
- [ ] Traer lo de la integración: `git merge reservas-2`. Trae el 2a, el 2b completo y lo que se haya unido después.
- [ ] **Revisar este plan contra lo que quedó.** Cada nombre de la tabla tiene que existir con esa forma. Correr cada búsqueda; si algo cambió, corregir el plan (todas las tareas que lo usan) antes de empezar y decírselo al usuario.

| Lo que usa este plan | Dónde | Búsqueda |
|---|---|---|
| `cancelBooking`, `changeReformer` | `src/lib/booking/cancel.ts` | `grep -n "export" src/lib/booking/cancel.ts` |
| `moveBooking` | `src/lib/booking/move.ts` | `grep -n "export async function moveBooking" src/lib/booking/move.ts` |
| `requestFreeze`, `withdrawFreeze`, `resolveFreeze`, `effectiveSpan`, `FREEZE_REASONS`, `FreezeReason`, y `spanDays` y `pausedDays` como constantes privadas | `src/lib/booking/freeze.ts` | `grep -n "spanDays\|pausedDays\|^export" src/lib/booking/freeze.ts` |
| `cancelKind`, `coversDate`, `unlimitedUsed`, `freezeProblem`, `PackageView`, `CancelKind` | `src/lib/booking/decide.ts` | `grep -n "^export" src/lib/booking/decide.ts` |
| `loadPackages`, `usedThatDay`, `notifyStudent`, `PlaceTakenError`, `ClassFullError`, `HOLDING` | `src/lib/booking/core.ts` | `grep -n "^export" src/lib/booking/core.ts` |
| `closeFinishedClasses` | `src/lib/booking/clock.ts` | `grep -n "export async function closeFinishedClasses" src/lib/booking/clock.ts` |
| `notices.meta` con la clave `meta:<n>` | `src/lib/booking/notices.ts` | `grep -n "meta:" src/lib/booking/notices.ts` |
| `addDays`, `daysBetween`, `dayLabelShort`, `dayMonth`, `studioDate`, `studioTime`, `timeLabel`, `weekdayOf` | `src/lib/booking/time.ts` | `grep -n "^export function" src/lib/booking/time.ts` |
| `student` (con `active` como último campo antes de las fechas) y `freezeRequest` | `src/db/schema/booking.ts` | `grep -n "active:\|export const freezeRequest" src/db/schema/booking.ts` |
| `runAlumnaAction` (con la opción `sensitive`), `requireAlumna`, `getAlumna` | `src/lib/alumna/action.ts`, `session.ts` | `grep -n "export\|sensitive" src/lib/alumna/action.ts src/lib/alumna/session.ts` |
| `creditMovement` (con `reason` y `bookingId`) | `src/db/schema/booking.ts` | `grep -n "export const creditMovement" src/db/schema/booking.ts` |
| `NAV` con Mis clases (`/mis-clases`, `also: ['/congelar']`) | `src/lib/alumna/menu.ts` | `grep -n "mis-clases" src/lib/alumna/menu.ts` |
| `parseInput`, `isUuid` | `src/lib/validation.ts` | `grep -n "export" src/lib/validation.ts` |
| Ayudantes de prueba `SISTEMA`, `alumna`, `at`, `makeStudio`, `makeStudent`, `makeClass`, `fillClass`, `createTestDb`, `startRealPostgres` | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/pg/helpers.ts` | `grep -n "^export" tests/helpers/booking.ts tests/helpers/db.ts tests/pg/helpers.ts` |

- [ ] `P install --frozen-lockfile`
- [ ] Si no existe, `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [ ] `P test tests/booking-cancel.test.ts tests/booking-move.test.ts tests/booking-freeze.test.ts` → pasan. Es la señal de que las reglas del 2a están.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`).

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 10 terminó con todo en verde | (ninguno) | El servidor del 2d está listo y probado, menos cambiar de clase. Las pantallas esperan a Fable y al 2c. Si quiere, se puede unir ya a `reservas-2` (no estorba a nadie: no tiene pantallas); si no, se une al terminar la 11. |
| La tarea 11 terminó (necesita **C5**) y el servidor del 2d (tareas 1 a 11) está unido a `reservas-2` | **C6**, si el 2c ya está unido hasta su tarea 15 | Se puede escribir el plan del 2e-espera y programar su servidor y sus pantallas de la clase. Su parte de Mis clases espera la tarea 12 del 2d. |
| La tarea 17 terminó y `reservas-2d` está unida a `reservas-2` | (ninguno) | El 2d está completo: cambiar, cancelar y pedir una pausa de punta a punta. |

**Migración:** este paquete crea una (tarea 1). No lleva número fijo: lo pone `pnpm db:generate` al ejecutar. Si al unir a `reservas-2` otra rama ya unió una migración, la que se une segunda borra la suya (el `.sql`, su `meta/<número>_snapshot.json` y su entrada en `drizzle/meta/_journal.json`), trae `reservas-2` y la vuelve a generar con `P db:generate --name=reservas-2d`.

**Orden de las tareas:** la 1 primero (la columna nueva). Después, en fila: 2, 3, 4, 5, 6 (usa 3 y 4), 7 (usa 3), 8 (usa 2, 3 y 5) y 9. La 10 cierra el servidor. La 11 espera a **C5** y, al terminarla, el servidor se une a `reservas-2` (**C6**, revisión C7). De la 12 a la 17 esperan los dibujos de Fable y al 2c unido (usan sus piezas); van en fila (comparten el puerto 3100).

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| Dónde se recuerda qué meta ya se celebró, que vio «No se pudo» y el texto de «Otro» (columnas nuevas) | 1 |
| Cancelar (regla 4): a tiempo regresa, tarde se pierde, una sola vez; y nunca tarde sin haberle avisado | 2 |
| Congelar (regla 8): la vista previa, lo que pinta la solicitud, «Otro» con su texto, sus tres estados y pedir, retirar y «Entendido» | 3 |
| Tu camino: el tablero, todas mis clases en lista | 4 |
| Metas (regla 12): la celebración sale una vez | 5 |
| Mis clases: próximas, qué puede hacer con cada una, sus paquetes vigentes (cada uno con su pausa) y el resumen de su camino | 6 |
| Lo que el panel necesita de las pausas (otro carril): la lista, cuántas faltan por contestar y si todavía se puede aceptar | 7 |
| Las acciones de la alumna, y cambiar de lugar (regla 5) desde la app | 8 |
| Con Postgres real: tocar dos veces, cancelar y cambiar a la vez, lugar ganado, dos solicitudes, retirar mientras se acepta, cancelar mientras se acepta la pausa que la incluye | 9 |
| Revisión del servidor | 10 |
| **Después de C5:** cambiar de clase (regla 5) desde la app, y unir el servidor (C6) | 11 |
| **Pendiente de Fable:** Mis clases, sin clases reservadas y «Tu clase» (con cambiar de lugar) | 12 |
| **Pendiente de Fable:** la ventana de cancelar | 13 |
| **Pendiente de Fable y después de C5:** cambiar a otra clase | 14 |
| **Pendiente de Fable:** Tu camino, la lista y la meta lograda | 15 |
| **Pendiente de Fable:** Congela tu paquete, En revisión, En pausa y No se pudo | 16 |
| **Pendiente de Fable:** pruebas de navegador, fidelidad, README, correcciones a la spec y unir el 2d completo | 17 |

**No entra en el 2d:**

- La lista de espera dentro de Mis clases (`espera-mis`, «En lista de espera», «Tomar mi lugar»): es del **2e-espera**, que agrega su parte a `loadMisClases` (tarea 6).
- La campana y los avisos por correo o push de lo que pasa aquí (pausa aceptada, reserva cambiada): las reglas ya escriben cada aviso en la bandeja; el 2e los manda.
- «Invitar a una amiga» en la meta lograda (4) y «Renovar» o «Comprar otro paquete» más allá de llevar a `/paquetes`.
- Aceptar o no una pausa desde el panel (carril del panel, 2B). Aquí solo queda lo que ese lado lee (tarea 7); `resolveFreeze` ya existe desde el 2a.
- Las cuatro dudas de «Dudas para el usuario» ya tienen respuesta (2026-12-01); las de las dueñas (sección 11 de la spec) van como dice cada lectura mientras no respondan.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Cancelar nunca la toma por sorpresa.** La ventana pregunta con lo que ve en ese momento («Estás a tiempo» o «¿Segura que quieres cancelarla?»). Al confirmar, la pantalla manda lo que le preguntó (`expected`). Si le preguntamos «a tiempo» y, mientras leía, pasó la hora (ya es tarde), el servidor **no cancela** y la pantalla le vuelve a preguntar con el texto de tarde. Al revés no se frena: si le preguntamos «tarde» y resulta a tiempo (el estudio movió la clase), la clase regresa. El panel (2B) no manda `expected` y cancela como hoy. **Aprobada por el usuario el 2026-12-01** (revisión B2; corrección 4).
2. **Tocar dos veces.** Ya lo cuida el 2a: la segunda vez dice «Esta reserva ya está cancelada.» y la clase regresa (o se pierde) una sola vez. Aquí se prueba también con dos conexiones a la vez (tarea 9).
3. **Próximas** son sus reservas en pie de clases que el estudio no canceló, hasta que la clase **termina**. Una clase que ya empezó sigue en la lista, sin nada que hacer con ella (ni cambiar ni cancelar).
4. **«Tu clase» cuando ya es tarde** (faltan menos de 6 horas): el prototipo solo deja cancelar, pero la regla 5 dice que el reformer se cambia hasta que empieza la clase. Manda la spec: tarde se puede cambiar de lugar y cancelar; cambiar de clase, no. El servidor da las tres posibilidades por separado (`puede`); cómo se ve lo dibuja Fable. **El usuario pidió preguntárselo a las dueñas (2026-12-01):** quedó en la sección 11 de la spec; si dicen que no, basta con que `puede.cambiarLugar` sea `k === 'a_tiempo'` en `loadMisClases` y `changeReformer` revise lo mismo, con sus pruebas.
5. **El historial de Mis clases son las clases tomadas** (aprobado por el usuario el 2026-12-01). El diseño no tiene una lista de canceladas o faltas: lo pasado está en Tu camino («Ya tomaste» en computadora lleva ahí) y en «Ver todas mis clases en lista». No se enseñan canceladas, faltas ni clases que el estudio canceló.
6. **Los paquetes de Mis clases** son todos sus vigentes, en el orden de la regla 1: primero los que tienen clases (o el Ilimitado), del que vence primero al último; después los que ya no tienen clases. El primero es el que está usando. Cada uno trae su saldo, su vencimiento y su estado de pausa, así que lo que dicen las tarjetas cuadra con el saldo del menú del 2c (que los suma). Casi siempre es uno; cómo se ven dos lo dibuja Fable. Sin vigentes, dice si nunca tuvo paquete o si se le venció. **Decidido por el usuario el 2026-12-01** (revisión B1): antes enseñaba uno solo y la pausa de otro paquete no se veía ni se podía retirar desde Mis clases.
7. **«Desde cuándo»** en Tu camino y en la meta es el día de su **primera clase tomada** («clases desde el 20 de agosto»), no el día que abrió su cuenta. **Aprobada por el usuario el 2026-12-01** (revisión B2; corrección 3).
8. **Favoritos de Tu camino** (coach, reformer, horario): el que más se repite entre sus clases tomadas; si empatan, el de la clase más reciente. El horario es la hora que más se repite y los días en que tomó al menos un tercio de las clases de esa hora, hasta dos («Martes y jueves, 7:00 PM»); si ningún día llega, solo la hora. Las demás coaches, con sus números, van aparte (computadora: «Andrea 12 · Gaby 5»).
9. **Mes a mes** va del mes de su primera clase tomada al mes de hoy, con los meses en cero. La pantalla decide cuántos enseña.
10. **Sin «Tu ritmo» ni «Tu noviembre».** La spec lo quitó («Sin Tu ritmo»); el prototipo de celular lo cambió por el calendario del mes. Manda la spec.
11. **La meta se celebra una vez.** Cuenta lo que dejó el reloj en la bandeja (`meta:<n>`), no la cuenta de tomadas: si el pase de lista (2B) cambia una tomada a falta, la meta ya celebrada no se quita ni se repite. Si logró dos metas de golpe, se celebra la más alta. Al tocar «Seguir», se anota la que vio (con tope en la más alta lograda: un número inventado no apaga las siguientes).
12. **Estados de la pausa en Mis clases**, por paquete (de cada paquete vigente, lectura 6): «En revisión» mientras haya una en revisión; si no, «En pausa» desde que se acepta hasta su último día; si no, «No se pudo» si la última solicitud de ese paquete no se aceptó y no ha tocado «Entendido». «No se pudo» no se va solo (así está en el prototipo); por eso la columna `seen_at`. Como en el prototipo, «En revisión» nombra las clases de esas fechas que siguen reservadas (las que regresarían) y «En pausa» las que regresaron. «Vencería el…» de «En revisión» es lo que pasaría si se acepta hoy: si la pausa ya empezó, cuenta desde hoy, como `resolveFreeze`.
13. **Congelar con varios paquetes vigentes:** el servidor da cada uno con lo suyo (días usados, días que quedan, reservas que regresarían); cómo elige uno lo dibuja Fable. **«Congelar» se puede pedir según la regla 8**: le quedan días y ese paquete no tiene una solicitud en revisión, aunque tenga a la vista una pausa aceptada o «No se pudo» (la spec deja usar los 15 días en varias pausas). En el prototipo el estado ocupaba el lugar del botón; cómo se ven los dos juntos lo dibuja Fable.
14. **Nombres de coach:** el servidor da el nombre completo y el id de la coach. Las pantallas lo pasan por `coachViews` del 2c (nombre corto y foto), igual que el horario.
15. **Avisos:** este paquete no crea avisos nuevos. Los que ya escriben las reglas del 2a (reserva cambiada, pausa aceptada o no) se quedan como están, con sus claves, que el 2e lee.
16. **«Otro» lleva su texto** (decidido por el usuario el 2026-12-01: «así saben si es algo válido o no»). Con «Otro», el texto es obligatorio, de 1 a 140 letras, sin espacios de sobra al principio ni al final; con «Viaje» o «Enfermedad» no se guarda texto aunque llegue. Lo ve el equipo al contestar la pausa (tarea 7) y ella en «En revisión». Como puede traer algo de salud aunque no se le pida, va con la regla de los datos de salud (arriba) y debajo del campo dice «No hace falta que nos des detalles de salud.». Quién del equipo ve las pausas lo decide el carril del panel.
17. **Una pausa puede pasar del vencimiento** (decidido por el usuario el 2026-12-01). El primer día puede ser hasta el día que vence el paquete; el último puede caer después, y el vencimiento se recorre todos los días pedidos. Ejemplo: paquete al 23 de diciembre, pausa del 20 al 30 → vence el 3 de enero. Empezar el 24 no se puede. Así está en el 2a; el calendario de Fable sigue esta regla (tarea 16). Su texto pasa a «La pausa tiene que empezar a más tardar el día que vence tu paquete.» (decía «antes de que venza», que no es lo que hace; tarea 3). Si el equipo la contesta después del vencimiento, ya no se puede aceptar (`resolveFreeze` del 2a); el panel lo dice antes de que lo intenten (`noSePuede`, tarea 7) y la duda quedó para las dueñas en la sección 11.
18. **Sin «Deshacer»** (decidido por el usuario el 2026-12-01). Lo que no tiene vuelta se pregunta antes de hacerlo: cancelar abre su ventana (lectura 1) y cambiar de clase pide tocar «Cambiar a esta clase · lugar {n}» después de elegirla. Cambiar de lugar no pregunta: si se equivoca, elige otro.
19. **Las horas de la ventana de tarde se cuentan hacia abajo** (revisión C4): «Faltan 5 h para tu clase» con 5 h 31 min, «Falta 1 h…» con 1 h y algo, y «Falta menos de 1 h…» con menos. El prototipo redondeaba, y con 5 h 31 min decía «Faltan 6 h» junto a «Ya faltan menos de 6 horas». Es la única diferencia con su texto; va en el commit.
20. **Toda acción que cambia lo que se ve en Mis clases o en el armazón llama `refresh()`** (revisión, menor 6): cancelar, cambiar de lugar o de clase, pedir y retirar una pausa, y «Entendido». «Seguir» en la meta no: la ventana se cierra sola y la siguiente carga ya no la trae.

## Dudas para el usuario

Salieron al comparar el prototipo con la spec. No frenan el servidor; si no se contestan antes de ejecutar, se hace lo recomendado.

1. **«Deshacer» en los avisos de abajo** (cancelaste, cambiaste de clase o de lugar). Está en el prototipo y no en la spec. **Decidido por el usuario el 2026-12-01: no;** en su lugar, se pregunta antes (lectura 18).
2. **Una pausa que pasa del vencimiento.** El calendario del prototipo no dejaba tocar días después del vencimiento. **Decidido por el usuario el 2026-12-01: la regla se queda como en el 2a** (lectura 17) y el calendario la sigue.
3. **«Otro» con su texto.** En computadora, «Otro» abría un campo «Cuéntanos en pocas palabras»; en celular no. **Decidido por el usuario el 2026-12-01: con texto** (lectura 16): columna `freeze_request.reason_note` (tarea 1) y su regla (tarea 3).
4. **«Pausar mis avisos esos días».** Una casilla del prototipo que no está en la spec. **Decidido por el usuario el 2026-12-01: no.**

## Correcciones para la spec 2A

Se pasan a la spec en la tarea 17, después de unir `reservas-2`, para no chocar con los cambios que le hagan el 2b y el 2c. **Todas aprobadas por el usuario (2026-12-01), salvo la 2, que espera a las dueñas.** Las dudas nuevas para las dueñas sí van a la sección 11 desde ya (regla del proyecto).

1. **Sección 1 y 5 (Mis clases):** «Próximas e historial» → «Próximas; lo pasado son las clases tomadas, en Tu camino» (lectura 5).
2. **Sección 5, «Tu clase»:** faltando menos de 6 horas, se puede cambiar de lugar y cancelar; cambiar de clase, no (lectura 4). Depende de lo que respondan las dueñas (la duda ya está en la sección 11, commit de este plan).
3. **Sección 5, Tu camino:** «desde cuándo» es el día de su primera clase tomada (lectura 7).
4. **Sección 4, regla 4:** «Siempre pregunta» y, si al confirmar ya es tarde y se le preguntó a tiempo, no cancela y vuelve a preguntar (lectura 1).
5. **Sección 5, congelar, y sección 6 (`freeze_request`):** «Otro» lleva un texto corto obligatorio que ve el equipo, y debajo «No hace falta que nos des detalles de salud.» (lectura 16). En la regla 8: el primer día de la pausa puede ser hasta el día que vence; el último puede caer después (lectura 17).
6. **Sección 5, avisos de abajo:** sin «Deshacer»; cancelar y cambiar de clase preguntan antes (lectura 18).
7. **Sección 5, Mis clases:** «tu paquete a la derecha» → «tus paquetes vigentes, cada uno con su saldo, su vencimiento y su estado de pausa; casi siempre es uno» (lectura 6). Y «Congelar» se ofrece mientras le queden días y no tenga una solicitud en revisión (lectura 13).

## Nombres que deja este paquete

Lo que el 2e, el 2f, el 3 y el panel toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `student.celebratedGoal` | `src/db/schema/booking.ts` (`celebrated_goal`) | La meta más alta que ya se le celebró. |
| `freezeRequest.seenAt` | `src/db/schema/booking.ts` (`seen_at`) | Cuándo tocó «Entendido» en «No se pudo». |
| `freezeRequest.reasonNote`, `REASON_NOTE_MAX`, `reasonNote` en `requestFreeze` | `src/db/schema/booking.ts` (`reason_note`), `src/lib/booking/decide.ts`, `src/lib/booking/freeze.ts` | El texto de «Otro» (lectura 16). |
| `CancelChangedError`, `expected` en `cancelBooking` | `src/lib/booking/cancel.ts` | El seguro de cancelar (lectura 1). |
| `spanDays`, `pausedDays`, `REASON_NOTE_MAX`, `acceptProblem`, `fitsSamePackage` | `src/lib/booking/decide.ts` | Días de una pausa, días ya pausados de un paquete, el tope del texto de «Otro», por qué ya no se puede aceptar una pausa (lo usan `resolveFreeze` y el panel) y si una clase cabe en el mismo paquete al cambiarse (tarea 11). |
| `listFreezeRequests` (con `noSePuede`), `countPendingFreezes`, `FREEZE_STATUSES`, tipo `FreezeForTeam` | `src/lib/booking/freeze-list.ts` | **Para el panel:** las solicitudes de pausa con lo que hace falta para contestarlas, si todavía se pueden aceptar y cuántas faltan. |
| `pausaPreview`, `ultimoDiaPosible`, tipos `PausaPreview`, `ReservaEnPausa` | `src/lib/alumna/pausa.ts` (puro) | La vista previa de una pausa. |
| `cancelDialog`, `cancelToast`, `lugarToast`, `celebracionTexto`, `enLetras`, `diaMesLargo`, `horarioTexto`, `pausaResumen`, `MOTIVOS`, `OTRO_TEXTO` | `src/lib/alumna/mis-clases-textos.ts` (puro) | Los textos que dependen de datos. |
| `loadCongelar`, `loadPausas(db, studentId, now)`, `pedirPausa`, `retirarPausa`, `entendidoPausa`, tipos `Pausa`, `PaqueteCongelable` | `src/lib/alumna/congelar.ts` | Congelar y los estados de la pausa, con las clases que siguen reservadas o que regresaron. |
| `loadCamino`, `loadTomadas`, `metasDe`, `favoritos`, `mesAMes`, tipos `Camino`, `Tomada` | `src/lib/alumna/camino.ts` | Tu camino. |
| `pendingGoal`, `markGoalSeen`, tipo `Celebracion` | `src/lib/alumna/metas.ts` | La meta que falta celebrar. |
| `loadMisClases`, `paquetesVigentes`, `paqueteActual`, tipos `MisClases` (con `paquetes`, `sinPaquete` y `reglas`), `MiClase`, `MiPaquete` | `src/lib/alumna/mis-clases.ts` | Mis clases. **El 2e-espera** le agrega su lista de espera. `paquetesVigentes` y `paqueteActual` viven en `src/lib/booking/decide.ts` desde la tarea 10 y este archivo los vuelve a exportar. |
| `cancelar`, `cambiarLugar`, tipos `CancelarResult`, `CambiarLugarResult` | `src/lib/alumna/tu-clase.ts` | Cancelar y cambiar de lugar desde la app. |
| `loadCambio`, `cambiarClase`, tipos `Cambio`, `CambiarClaseResult` | `src/lib/alumna/cambiar-clase.ts` | Cambiar de clase (tarea 11). |
| `cancelarAction`, `cambiarLugarAction`, `cambiarClaseAction`, `pedirPausaAction`, `retirarPausaAction`, `entendidoPausaAction`, `metaVistaAction` | `src/app/alumna/_acciones/mis-clases.ts` | Las acciones de servidor. |
| `overlapTools`, `holdClass`, `holdStudent`, `reason` | `tests/pg/overlap.ts` | Para encimar operaciones en Postgres real. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/db/schema/booking.ts` | `student.celebrated_goal`, `freeze_request.seen_at` y `freeze_request.reason_note`. |
| `drizzle/<número>_reservas-2d.sql` y `drizzle/meta/*` | La migración (la genera `P db:generate`). |
| `src/lib/booking/cancel.ts` | El seguro de cancelar. |
| `src/lib/booking/decide.ts`, `freeze.ts` | `spanDays` y `pausedDays` pasan a `decide.ts`; el texto de «Otro» en `requestFreeze`; el texto de empezar la pausa (lectura 17); `acceptProblem` sale de `resolveFreeze` (tarea 7); `fitsSamePackage` (tarea 11). |
| `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` | La duda nueva para las dueñas (sección 11, ya hecho al corregir este plan) y, en la tarea 17, las correcciones aprobadas. |
| `src/lib/booking/move.ts` | Usa `fitsSamePackage` (tarea 11). |
| `src/lib/booking/freeze-list.ts` | Lo que lee el panel. |
| `src/lib/alumna/pausa.ts`, `mis-clases-textos.ts` | Puros: vista previa de la pausa y textos. |
| `src/lib/alumna/congelar.ts`, `camino.ts`, `metas.ts`, `mis-clases.ts`, `tu-clase.ts`, `cambiar-clase.ts` | Lecturas y operaciones de la alumna. |
| `src/app/alumna/_acciones/mis-clases.ts` | Acciones de servidor. |
| `src/app/alumna/(app)/mis-clases/…`, `congelar/…`, el layout `(app)` | Pantallas (tareas 12 a 16). |
| `tests/schema-reservas-2d.test.ts`, `tests/alumna-*.test.ts`, `tests/booking-cancel.test.ts`, `tests/booking-decide.test.ts`, `tests/booking-freeze-list.test.ts`, `tests/booking-freeze.test.ts` (solo se corre: sus textos no cambian) | Pruebas de lógica. |
| `tests/pg/overlap.ts`, `tests/pg/mis-clases.pg.test.ts`, `tests/pg/booking.pg.test.ts` | Pruebas con Postgres real. |

---

### Task 1: Las columnas nuevas (la meta celebrada, «Entendido» y el texto de «Otro»)

**Files:**
- Modify: `src/db/schema/booking.ts` (`student` y `freezeRequest`)
- Create: la migración, con `P db:generate --name=reservas-2d`
- Test: `tests/schema-reservas-2d.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/schema-reservas-2d.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { isPgCode } from '@/lib/errors';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const isCheckViolation = (err: unknown) => isPgCode(err, '23514');
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
});

describe('migración del 2d', () => {
  it('la alumna nace sin metas celebradas, y no se guarda un número negativo', async () => {
    const id = await makeStudent(db);
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.celebratedGoal).toBe(0);
    await db.update(student).set({ celebratedGoal: 25 }).where(eq(student.id, id));
    await expect(db.update(student).set({ celebratedGoal: -1 }).where(eq(student.id, id))).rejects.toSatisfy(isCheckViolation);
  });

  it('una solicitud de pausa nace sin «Entendido»', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    const [r] = await db.insert(freezeRequest).values({ packageId: pkg, studentId: sofia, fromDate: '2026-11-26', toDate: '2026-11-28', reason: 'viaje' }).returning();
    expect(r.seenAt).toBeNull();
    expect(r.reasonNote).toBeNull();
  });

  it('el texto del motivo solo con «Otro», y de 1 a 140 letras', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    const fila = (reason: string, reasonNote: string | null) => ({ packageId: pkg, studentId: sofia, fromDate: '2026-11-26', toDate: '2026-11-28', reason, reasonNote, status: 'retirada' });
    await db.insert(freezeRequest).values(fila('otro', 'Exámenes finales'));
    await db.insert(freezeRequest).values(fila('otro', 'x'.repeat(140)));
    await expect(db.insert(freezeRequest).values(fila('viaje', 'Cancún'))).rejects.toSatisfy(isCheckViolation);
    await expect(db.insert(freezeRequest).values(fila('otro', ''))).rejects.toSatisfy(isCheckViolation);
    await expect(db.insert(freezeRequest).values(fila('otro', 'x'.repeat(141)))).rejects.toSatisfy(isCheckViolation);
  });
});
```

Run: `P test tests/schema-reservas-2d.test.ts`
Expected: FAIL (`celebratedGoal` no existe: error de tipos o `undefined`).

- [ ] **Step 2: Las columnas.** En `src/db/schema/booking.ts`, dentro de `student`, justo después de `active` (no junto a `noClassesNoticeAt`: el 2c cambia el comentario de esa columna y así no chocan al unir):

```ts
    /** La meta de Tu camino más alta que ya se le celebró (0 = ninguna). La celebración sale una vez (2d). */
    celebratedGoal: integer('celebrated_goal').notNull().default(0),
```

y en la lista de restricciones de `student` (la que hoy solo trae `student_schedule_view_check`) agregar:

```ts
check('student_celebrated_goal_check', sql`${t.celebratedGoal} >= 0`),
```

En `freezeRequest`, después de `reason`:

```ts
    /** Con «Otro», lo que escribió en pocas palabras (2d). Puede traer algo de salud: nunca a la bitácora ni al registro. */
    reasonNote: text('reason_note'),
```

después de `decidedAt`:

```ts
    /** Cuándo tocó «Entendido» en «No se pudo»: después ya no sale en Mis clases (2d). */
    seenAt: ts('seen_at'),
```

y en su lista de restricciones, después de `freeze_reason_check`:

```ts
    check('freeze_reason_note_check', sql`${t.reasonNote} is null or (${t.reason} = 'otro' and char_length(${t.reasonNote}) between 1 and 140)`),
```

La base no obliga a que «Otro» traiga texto: las solicitudes de antes de esta migración no lo tienen. Que «Otro» lo traiga lo cuida `requestFreeze` (tarea 3), para quien sea que la pida, la alumna o, en el 2B, el panel. Aquí solo se asegura que el texto no exista sin «Otro» ni pase de 140.

- [ ] **Step 3: La migración.**

Run: `P db:generate --name=reservas-2d`
Expected: crea `drizzle/<número>_reservas-2d.sql` (el número lo pone drizzle-kit; con lo que hay hoy sería el siguiente al de `reservas-2b`), su `drizzle/meta/<número>_snapshot.json` y su entrada en `drizzle/meta/_journal.json`. El `.sql` trae solo esto (revisarlo):

```sql
ALTER TABLE "freeze_request" ADD COLUMN "reason_note" text;
ALTER TABLE "freeze_request" ADD COLUMN "seen_at" timestamp with time zone;
ALTER TABLE "student" ADD COLUMN "celebrated_goal" integer DEFAULT 0 NOT NULL;
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_reason_note_check" CHECK ("freeze_request"."reason_note" is null or ("freeze_request"."reason" = 'otro' and char_length("freeze_request"."reason_note") between 1 and 140));
ALTER TABLE "student" ADD CONSTRAINT "student_celebrated_goal_check" CHECK ("student"."celebrated_goal" >= 0);
```

(El orden de las líneas puede variar.) Si trae algo más (otra tabla, un `DROP`), es que la rama no está al día con `reservas-2`: detenerse y revisarlo.

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/schema-reservas-2d.test.ts tests/schema-reservas-2a.test.ts tests/schema-reservas-2b.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/db/schema/booking.ts drizzle tests/schema-reservas-2d.test.ts
git commit -m "Mis clases: dónde se recuerda la meta ya celebrada, el «Entendido» de una pausa que no se pudo y el texto de «Otro» (migración del 2d)"
```

---

### Task 2: Cancelar sin sorpresas

Regla 4: a tiempo la clase regresa, tarde se pierde, una sola vez aunque toque dos veces (ya lo hace el 2a). Lo nuevo es el seguro de la lectura 1 y los textos de la ventana.

**Files:**
- Modify: `src/lib/booking/cancel.ts`
- Create: `src/lib/alumna/mis-clases-textos.ts`
- Test: `tests/booking-cancel.test.ts` (agregar), `tests/alumna-mis-clases-textos.test.ts`

- [ ] **Step 1: Pruebas que fallan.** En `tests/booking-cancel.test.ts`, agregar `CancelChangedError` a la importación de `@/lib/booking/cancel` (queda `import { CancelChangedError, cancelBooking, changeReformer } from '@/lib/booking/cancel';`) y, dentro de `describe('cancelar', …)`, después de la prueba «una cancelada tarde tampoco se cancela otra vez»:

```ts
  it('si le preguntamos «a tiempo» y al confirmar ya es tarde, no cancela', async () => {
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:01'))).rejects.toBeInstanceOf(CancelChangedError);
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(1);
  });

  it('si le preguntamos «a tiempo» y lo sigue siendo, la clase regresa', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si le preguntamos «tarde» y todavía es a tiempo, la clase regresa', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '11:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await balanceOf(db, pkg)).toBe(12);
  });
```

Crear `tests/alumna-mis-clases-textos.test.ts` (por ahora solo lo de cancelar; las tareas 3, 4, 5 y 8 le agregan lo suyo):

```ts
import { describe, expect, it } from 'vitest';
import { cancelDialog, cancelToast, lugarToast } from '@/lib/alumna/mis-clases-textos';
import { at } from './helpers/booking';

const CLASE = at('2026-11-26', '19:00');

describe('la ventana de cancelar', () => {
  it('a tiempo: la clase regresa', () => {
    expect(cancelDialog('a_tiempo', CLASE, at('2026-11-26', '10:00'), 6)).toEqual({
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      body: 'Faltan más de 6 horas, así que la clase regresa a tu paquete.',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
    });
  });

  it('tarde: cuántas horas faltan y que sí se usa', () => {
    expect(cancelDialog('tarde', CLASE, at('2026-11-26', '16:20'), 6)).toEqual({
      eyebrow: 'Faltan 2 h para tu clase',
      title: '¿Segura que quieres cancelarla?',
      body: 'Ya faltan menos de 6 horas, así que esta clase sí se usa de tu paquete. Si puedes venir, aquí te esperamos.',
      confirm: 'Sí, cancelarla',
      keep: 'Mejor sí voy',
    });
  });

  it('las horas se cuentan hacia abajo: nunca «Faltan 6 h» junto a «menos de 6 horas» (lectura 19)', () => {
    const ojo = (time: string) => cancelDialog('tarde', CLASE, at('2026-11-26', time), 6).eyebrow;
    // 5 h 31 min.
    expect(ojo('13:29')).toBe('Faltan 5 h para tu clase');
    expect(ojo('17:30')).toBe('Falta 1 h para tu clase');
    // Nunca «Faltan 0 h».
    expect(ojo('18:50')).toBe('Falta menos de 1 h para tu clase');
  });

  it('el aviso de abajo', () => {
    expect(cancelToast('a_tiempo', '2026-11-26')).toBe('Cancelaste tu clase del jue 26 nov. La clase regresó a tu paquete.');
    expect(cancelToast('tarde', '2026-11-26')).toBe('Cancelaste tu clase del jue 26 nov.');
    expect(lugarToast(4)).toBe('Listo: ahora tienes el lugar 4.');
  });
});
```

Run: `P test tests/booking-cancel.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL («CancelChangedError» no se exporta; no existe `@/lib/alumna/mis-clases-textos`).

- [ ] **Step 2: El seguro.** En `src/lib/booking/cancel.ts`, después de `const NOT_FOUND = …`:

```ts
/**
 * Se le preguntó con «a tiempo» y, mientras leía la ventana, se hizo tarde. No se cancela: perdería la clase
 * sin que se lo dijéramos. La pantalla le vuelve a preguntar con el texto de tarde.
 */
export class CancelChangedError extends UserFacingError {
  constructor(hours: number) {
    super(`Ya faltan menos de ${hours} horas para tu clase, así que si la cancelas sí se usa de tu paquete.`);
    this.name = 'CancelChangedError';
  }
}
```

Cambiar la firma de `cancelBooking` y su comentario:

```ts
/**
 * Cancelar una reserva (regla 4). A tiempo, la clase regresa a su paquete; tarde, se pierde.
 * En los dos casos el lugar queda libre. La pantalla pregunta antes de llamar aquí y manda en `expected` lo que
 * le preguntó: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`). Sin `expected` (el panel), cancela.
 */
export async function cancelBooking(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; expected?: 'a_tiempo' | 'tarde' },
  now: Date,
): Promise<{ kind: 'a_tiempo' | 'tarde' }> {
```

y, dentro de la transacción, justo después de `if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');`:

```ts
    if (input.expected === 'a_tiempo' && kind === 'tarde') throw new CancelChangedError(rules.cancelarHoras);
```

- [ ] **Step 3: Los textos.** Crear `src/lib/alumna/mis-clases-textos.ts`. Es puro (no lee la base): lo pueden usar el servidor y el navegador.

```ts
import type { CancelKind } from '@/lib/booking/decide';
import { dayLabelShort } from '@/lib/booking/time';

/*
 * Los textos de Mis clases, Tu camino y congelar que dependen de datos. Puro: sin base ni servidor.
 * Salen de los prototipos del 24 de noviembre (`cel2` y `app`) hasta que Fable los redibuje.
 */

const HOUR = 3_600_000;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export type CancelDialog = { eyebrow: string; title: string; body: string; confirm: string; keep: string };

/** La ventana de cancelar (`cancelar` de `cel2`): cambia si todavía regresa la clase o ya no. */
export function cancelDialog(kind: Exclude<CancelKind, 'ya_empezo'>, startsAt: Date, now: Date, cancelarHoras: number): CancelDialog {
  if (kind === 'a_tiempo') {
    return {
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      body: `Faltan más de ${cancelarHoras} horas, así que la clase regresa a tu paquete.`,
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
    };
  }
  // Hacia abajo (lectura 19): con 5 h 31 min, «Faltan 5 h», que no choca con «menos de 6 horas».
  const h = Math.floor((startsAt.getTime() - now.getTime()) / HOUR);
  return {
    eyebrow: h < 1 ? 'Falta menos de 1 h para tu clase' : `${h === 1 ? 'Falta' : 'Faltan'} ${h} h para tu clase`,
    title: '¿Segura que quieres cancelarla?',
    body: `Ya faltan menos de ${cancelarHoras} horas, así que esta clase sí se usa de tu paquete. Si puedes venir, aquí te esperamos.`,
    confirm: 'Sí, cancelarla',
    keep: 'Mejor sí voy',
  };
}

/** El aviso de abajo al cancelar: «Cancelaste tu clase del jue 26 nov. La clase regresó a tu paquete.» */
export function cancelToast(kind: 'a_tiempo' | 'tarde', date: string): string {
  return `Cancelaste tu clase del ${lower(dayLabelShort(date))}.${kind === 'a_tiempo' ? ' La clase regresó a tu paquete.' : ''}`;
}

/** El aviso de abajo al cambiar de lugar. */
export function lugarToast(reformer: number): string {
  return `Listo: ahora tienes el lugar ${reformer}.`;
}
```

- [ ] **Step 4: Correrlas y verlas pasar.**

Run: `P test tests/booking-cancel.test.ts tests/alumna-mis-clases-textos.test.ts tests/booking-move.test.ts tests/booking-freeze.test.ts`
Expected: PASS (las de cambiar de clase y pausa no cambian).

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/cancel.ts src/lib/alumna/mis-clases-textos.ts tests/booking-cancel.test.ts tests/alumna-mis-clases-textos.test.ts
git commit -m "Cancelar: si le preguntamos «a tiempo» y al confirmar ya es tarde, no se cancela y se le vuelve a preguntar; las horas de la ventana de tarde se cuentan hacia abajo (el prototipo redondeaba)"
```

---

### Task 3: Congelar: la vista previa, la solicitud y sus tres estados

Regla 8. Pedir, retirar y resolver ya existen (2a). Aquí: lo que pinta «Congela tu paquete», la vista previa mientras elige fechas, el texto de «Otro» (lectura 16), los estados que enseña Mis clases («En revisión», «En pausa», «No se pudo») y las tres operaciones desde la app, con «Entendido».

**Files:**
- Modify: `src/lib/booking/decide.ts` (`spanDays`, `pausedDays` y el texto de empezar la pausa), `src/lib/booking/freeze.ts` (los usa de ahí, y el texto de «Otro» en `requestFreeze`)
- Create: `src/lib/alumna/pausa.ts` (puro), `src/lib/alumna/congelar.ts`
- Modify: `src/lib/alumna/mis-clases-textos.ts` (`MOTIVOS`, `pausaResumen`)
- Test: `tests/alumna-congelar.test.ts`, `tests/alumna-mis-clases-textos.test.ts` (agregar), `tests/booking-decide.test.ts` (el texto)

- [ ] **Step 1: Pruebas que fallan.** Crear `tests/alumna-congelar.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, freezeRequest, studentPackage } from '@/db/schema';
import { entendidoPausa, loadCongelar, loadPausas, pedirPausa, retirarPausa } from '@/lib/alumna/congelar';
import { pausaPreview, ultimoDiaPosible } from '@/lib/alumna/pausa';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
/** Del jueves 26 de noviembre al miércoles 2 de diciembre: 7 días. */
const PAUSA = { fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' };
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  // Del 23 de noviembre al 23 de diciembre.
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

const pedir = (over: Partial<typeof PAUSA> & { reasonNote?: string } = {}, now = NOW) => pedirPausa(db, sofia, { packageId: pkg, ...PAUSA, ...over }, now);

describe('la vista previa de la pausa', () => {
  const base = {
    pkg: { startsOn: '2026-11-23', expiresOn: '2026-12-23', pauses: [] },
    today: '2026-11-23',
    usedDays: 0,
    hasOpen: false,
    reservas: [
      { bookingId: 'b1', date: '2026-11-27', time: '07:00' },
      { bookingId: 'b2', date: '2026-12-05', time: '18:00' },
    ],
  };

  it('cuántos días, cuándo vencería y qué clases regresan', () => {
    expect(pausaPreview({ ...base, from: '2026-11-26', to: '2026-12-02' }, R)).toEqual({
      ok: true,
      dias: 7,
      venceria: '2026-12-30',
      regresan: [{ bookingId: 'b1', date: '2026-11-27', time: '07:00' }],
    });
  });

  it('lo que no se puede, con el texto de la regla', () => {
    expect(pausaPreview({ ...base, from: '2026-11-26', to: '2026-12-11' }, R)).toEqual({ ok: false, problema: 'Puedes pausar hasta 15 días.' });
    expect(pausaPreview({ ...base, hasOpen: true, from: '2026-11-26', to: '2026-11-27' }, R)).toEqual({ ok: false, problema: 'Ya tienes una solicitud en revisión.' });
  });

  it('puede empezar hasta el día que vence y terminar después (lectura 17)', () => {
    // Vence el 23 de diciembre; viaje del 20 al 30: el vencimiento se recorre 11 días, al 3 de enero.
    expect(pausaPreview({ ...base, from: '2026-12-20', to: '2026-12-30' }, R)).toMatchObject({ ok: true, dias: 11, venceria: '2027-01-03' });
    expect(pausaPreview({ ...base, from: '2026-12-23', to: '2026-12-24' }, R)).toMatchObject({ ok: true, dias: 2 });
    expect(pausaPreview({ ...base, from: '2026-12-24', to: '2026-12-30' }, R)).toEqual({ ok: false, problema: 'La pausa tiene que empezar a más tardar el día que vence tu paquete.' });
  });

  it('hasta qué día puede llegar, según los días que le quedan', () => {
    expect(ultimoDiaPosible('2026-11-26', 15)).toBe('2026-12-10');
    expect(ultimoDiaPosible('2026-11-26', 1)).toBe('2026-11-26');
  });
});

describe('lo que pinta Congela tu paquete', () => {
  it('cada paquete vigente, con sus días y las clases que tiene reservadas', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    // Uno vencido no sale.
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-10-01' }, NOW);
    const paquetes = await loadCongelar(db, sofia, NOW);
    expect(paquetes).toHaveLength(1);
    expect(paquetes[0]).toMatchObject({
      id: pkg,
      name: '12 clases',
      startsOn: '2026-11-23',
      expiresOn: '2026-12-23',
      diasUsados: 0,
      diasQuedan: 15,
      pausa: null,
      problema: null,
      reservas: [{ bookingId: b.bookingId, date: '2026-11-27', time: '07:00' }],
    });
  });

  it('con dos paquetes vigentes, cada uno con lo suyo (lectura 13)', async () => {
    // Uno de 3 que empezó antes (vence el 10 dic) y el de 12 (vence el 23 dic): del que vence primero al último.
    const chico = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    await pedir();
    const paquetes = await loadCongelar(db, sofia, NOW);
    expect(paquetes.map((p) => [p.id, p.pausa?.estado ?? null, p.problema])).toEqual([
      [chico, null, null],
      [pkg, 'revision', 'Ya tienes una solicitud en revisión.'],
    ]);
  });

  it('con una solicitud en revisión, dice por qué no puede pedir otra', async () => {
    await pedir();
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p.problema).toBe('Ya tienes una solicitud en revisión.');
    expect(p.pausa?.estado).toBe('revision');
  });

  it('con sus 15 días usados, también', async () => {
    const r = await pedir({ fromDate: '2026-11-24', toDate: '2026-12-08' });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const [p] = await loadCongelar(db, sofia, at('2026-12-10', '10:00'));
    expect(p).toMatchObject({ diasUsados: 15, diasQuedan: 0, problema: 'Ya usaste tus 15 días de pausa.' });
  });
});

describe('los estados de la pausa en Mis clases', () => {
  it('en revisión: fechas, días, motivo, cuándo vencería y qué clases regresarían', async () => {
    const r = await pedir();
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toEqual({
      estado: 'revision',
      requestId: r.requestId,
      from: '2026-11-26',
      to: '2026-12-02',
      dias: 7,
      motivo: 'viaje',
      motivoTexto: null,
      venceria: '2026-12-30',
      reservas: [],
    });
  });

  it('en revisión con «Otro»: también lo que escribió', async () => {
    await pedir({ reason: 'otro', reasonNote: 'Exámenes finales' });
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'revision', motivo: 'otro', motivoTexto: 'Exámenes finales' });
  });

  it('«vencería» es lo que pasaría si se acepta hoy: si ya empezó, cuenta desde hoy', async () => {
    await pedir();
    // El 28 ya pasaron el 26 y el 27: quedan 5 días (del 28 al 2), como haría `resolveFreeze`.
    expect((await loadPausas(db, sofia, at('2026-11-28', '10:00'))).get(pkg)).toMatchObject({ estado: 'revision', dias: 7, venceria: '2026-12-28' });
  });

  it('aceptada: en pausa hasta su último día, con el vencimiento ya recorrido', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadPausas(db, sofia, at('2026-12-02', '10:00'))).get(pkg)).toEqual({ estado: 'pausa', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', vence: '2026-12-30', reservas: [] });
    expect((await loadPausas(db, sofia, at('2026-12-03', '10:00'))).get(pkg)).toBeUndefined();
  });

  it('nombra las clases de esas fechas: las que siguen reservadas y, ya aceptada, las que regresaron (lectura 12)', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const clase = [{ bookingId: b.bookingId, date: '2026-11-27', time: '07:00' }];
    const r = await pedir();
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'revision', reservas: clase });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa', reservas: clase });
  });

  it('no aceptada: sale con la nota del equipo hasta que toca «Entendido»', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false, note: 'Ya usaste tus 15 días.' }, NOW);
    const el30 = at('2026-11-30', '10:00');
    expect((await loadPausas(db, sofia, el30)).get(pkg)).toEqual({ estado: 'no', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', nota: 'Ya usaste tus 15 días.' });
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
    expect((await loadPausas(db, sofia, el30)).get(pkg)).toBeUndefined();
  });

  it('una solicitud nueva va antes que la que no se pudo', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    await pedir({ fromDate: '2026-12-05', toDate: '2026-12-06' }, at('2026-11-24', '10:00'));
    expect((await loadPausas(db, sofia, at('2026-11-24', '10:00'))).get(pkg)?.estado).toBe('revision');
  });

  it('retirarla deja todo como estaba', async () => {
    const r = await pedir();
    await retirarPausa(db, sofia, { requestId: r.requestId }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toBeUndefined();
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0].expiresOn).toBe('2026-12-23');
  });
});

describe('pedir, retirar y «Entendido» desde la app', () => {
  it('pide con su paquete, sus fechas y su motivo', async () => {
    expect(await pedir()).toMatchObject({ days: 7, newExpiry: '2026-12-30' });
  });

  it('no con un motivo que no existe ni con el paquete de otra', async () => {
    await expect(pedir({ reason: 'flojera' })).rejects.toThrow('Elige un motivo.');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(pedirPausa(db, mariana, { packageId: pkg, ...PAUSA }, NOW)).rejects.toThrow('No encontramos ese paquete.');
    await expect(pedirPausa(db, sofia, { nada: 1 }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    expect(await db.select().from(freezeRequest)).toEqual([]);
  });

  it('con «Otro», nos cuenta por qué en pocas palabras (lectura 16)', async () => {
    const nota = async () => (await db.select({ n: freezeRequest.reasonNote }).from(freezeRequest))[0]?.n;
    await expect(pedir({ reason: 'otro' })).rejects.toThrow('Cuéntanos en pocas palabras por qué.');
    await expect(pedir({ reason: 'otro', reasonNote: '   ' })).rejects.toThrow('Cuéntanos en pocas palabras por qué.');
    await expect(pedir({ reason: 'otro', reasonNote: 'x'.repeat(141) })).rejects.toThrow('Escríbelo en 140 letras o menos.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
    await pedir({ reason: 'otro', reasonNote: '  Exámenes finales  ' });
    expect(await nota()).toBe('Exámenes finales');
  });

  it('con «Viaje» o «Enfermedad» no se guarda texto aunque llegue', async () => {
    await pedir({ reason: 'enfermedad', reasonNote: 'Me operan de la rodilla' });
    expect((await db.select({ n: freezeRequest.reasonNote }).from(freezeRequest))[0].n).toBeNull();
  });

  it('«Entendido» solo en una suya que no se aceptó', async () => {
    const r = await pedir();
    await expect(entendidoPausa(db, sofia, { requestId: r.requestId }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await expect(entendidoPausa(db, mariana, { requestId: r.requestId }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await expect(entendidoPausa(db, sofia, { requestId: 'nada' }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    // Tocarlo dos veces no falla.
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
  });

  it('aceptada: las clases de esos días regresan al saldo y el vencimiento se recorre', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const fuera = await makeClass(db, studio, '2026-11-25', '07:00');
    const b1 = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const b2 = await book(db, alumna(sofia), { studentId: sofia, classId: fuera }, NOW);
    expect(await balanceOf(db, pkg)).toBe(10);
    const r = await pedir();
    // En revisión, nada cambia.
    expect(await balanceOf(db, pkg)).toBe(10);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect(await balanceOf(db, pkg)).toBe(11);
    const status = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;
    expect(await status(b1.bookingId)).toBe('cancelada');
    expect(await status(b2.bookingId)).toBe('reservada');
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p).toMatchObject({ expiresOn: '2026-12-30', diasUsados: 7, diasQuedan: 8 });
  });
});
```

En `tests/alumna-mis-clases-textos.test.ts`, agregar `MOTIVOS`, `OTRO_TEXTO` y `pausaResumen` a la importación y:

```ts
describe('congelar', () => {
  it('los motivos, en el orden del diseño', () => {
    expect(MOTIVOS.map((m) => m.label)).toEqual(['Viaje', 'Enfermedad', 'Otro']);
    expect(MOTIVOS.map((m) => m.por)).toEqual(['por viaje', 'por enfermedad', 'por otro motivo']);
  });

  it('el campo de «Otro»', () => {
    expect(OTRO_TEXTO).toEqual({ pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: 140 });
  });

  it('el resumen de la pausa', () => {
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [] })).toBe('7 días. Vencería el 30 dic.');
    expect(pausaResumen({ dias: 1, venceria: '2026-12-24', regresan: [] })).toBe('1 día. Vencería el 24 dic.');
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [{ bookingId: 'a', date: '2026-11-26', time: '19:00' }] })).toBe(
      '7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.',
    );
    expect(
      pausaResumen({
        dias: 7,
        venceria: '2026-12-30',
        regresan: [
          { bookingId: 'a', date: '2026-11-26', time: '19:00' },
          { bookingId: 'b', date: '2026-11-28', time: '09:00' },
          { bookingId: 'c', date: '2026-11-30', time: '19:00' },
        ],
      }),
    ).toBe('7 días. Vencería el 30 dic y tus clases del jueves 26, sábado 28 y lunes 30 regresan.');
  });
});
```

Run: `P test tests/alumna-congelar.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL («Cannot find module '@/lib/alumna/congelar'»).

- [ ] **Step 2: Los días de una pausa, en un solo lugar.** En `src/lib/booking/decide.ts`, después de `coversDate`:

```ts
/** Días de una pausa, contando el primero y el último. */
export const spanDays = (from: string, to: string) => daysBetween(from, to) + 1;

/** Días de pausa que ya lleva aceptados el paquete. */
export const pausedDays = (pkg: Pick<PackageView, 'pauses'>) => pkg.pauses.reduce((n, x) => n + spanDays(x.from, x.to), 0);
```

En `src/lib/booking/freeze.ts`, borrar las dos constantes locales `spanDays` y `pausedDays` (con su comentario) y traerlas de `decide`: la importación queda `import { freezeProblem, pausedDays, spanDays } from './decide';` (ya no hace falta `type PackageView` si nada más lo usa; `daysBetween` tampoco: quitar lo que `tsc` o lint marquen sin uso).

En `freezeProblem` (`src/lib/booking/decide.ts`), el texto de la línea `if (p.from > p.pkg.expiresOn)` pasa a decir lo que hace la regla (lectura 17): `'La pausa tiene que empezar a más tardar el día que vence tu paquete.'`. En `tests/booking-decide.test.ts`, la prueba «puede empezar el día en que vence, no después» espera ese texto nuevo. Es lo único que cambia de esa prueba.

- [ ] **Step 2b: El texto de «Otro» (lectura 16).** En `src/lib/booking/decide.ts`, junto a `spanDays` (es puro y lo usa también el navegador):

```ts
/** Cuántas letras puede tener lo que escribe con «Otro». La base pone el mismo tope (`freeze_reason_note_check`). */
export const REASON_NOTE_MAX = 140;
```

En `src/lib/booking/freeze.ts`, sumar `REASON_NOTE_MAX` a la importación de `./decide` y, después de `FreezeReason`:

```ts
/**
 * El texto de «Otro», limpio: obligatorio con «Otro» y descartado con los demás motivos.
 * Puede traer algo de salud: nunca se escribe en la bitácora ni en el registro, y los errores no lo repiten.
 */
function cleanReasonNote(reason: FreezeReason, note: string | null | undefined): string | null {
  if (reason !== 'otro') return null;
  const clean = (note ?? '').trim();
  if (!clean) throw new UserFacingError('Cuéntanos en pocas palabras por qué.');
  // Por letras, como `char_length` de Postgres (un emoji cuenta una).
  if ([...clean].length > REASON_NOTE_MAX) throw new UserFacingError(`Escríbelo en ${REASON_NOTE_MAX} letras o menos.`);
  return clean;
}
```

En `requestFreeze`: el tipo de `input` suma `reasonNote?: string | null`; justo después de la línea que revisa `FREEZE_REASONS` va `const reasonNote = cleanReasonNote(input.reason, input.reasonNote);` (antes de abrir la transacción: si falta, no se bloquea nada), y el `insert` suma `reasonNote` a sus `values`. Lo demás de `requestFreeze` no cambia.

- [ ] **Step 3: La vista previa (pura).** Crear `src/lib/alumna/pausa.ts`:

```ts
import { freezeProblem, spanDays, type PackageView } from '@/lib/booking/decide';
import type { BookingRules } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';

/*
 * La vista previa de una pausa mientras elige fechas. Puro: lo usa el servidor y lo puede usar el calendario
 * en el navegador, con lo que le da `loadCongelar`. Al mandar la solicitud, el servidor revisa todo otra vez.
 */

/** Una clase reservada de ese paquete que regresaría si se acepta la pausa. */
export type ReservaEnPausa = { bookingId: string; date: string; time: string };

export type PausaPreview = { ok: true; dias: number; venceria: string; regresan: ReservaEnPausa[] } | { ok: false; problema: string };

export function pausaPreview(
  p: { pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean; reservas: ReservaEnPausa[] },
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): PausaPreview {
  const problema = freezeProblem(p, rules);
  if (problema) return { ok: false, problema };
  const dias = spanDays(p.from, p.to);
  return { ok: true, dias, venceria: addDays(p.pkg.expiresOn, dias), regresan: p.reservas.filter((r) => p.from <= r.date && r.date <= p.to) };
}

/** El último día que puede tocar en el calendario si la pausa empieza en `from`. */
export function ultimoDiaPosible(from: string, diasQuedan: number): string {
  return addDays(from, Math.max(0, diasQuedan - 1));
}
```

- [ ] **Step 4: Lo que pinta, los estados y las operaciones.** Crear `src/lib/alumna/congelar.ts`:

```ts
import { and, asc, desc, eq, gt, gte, inArray, lte } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { pausedDays, spanDays } from '@/lib/booking/decide';
import { FREEZE_REASONS, effectiveSpan, requestFreeze, withdrawFreeze, type FreezeReason } from '@/lib/booking/freeze';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid, parseInput } from '@/lib/validation';
import type { ReservaEnPausa } from './pausa';

/** Cómo está la pausa de un paquete, para Mis clases (lectura 12). */
export type Pausa =
  | {
      estado: 'revision';
      requestId: string;
      from: string;
      to: string;
      /** Los días que pidió. */
      dias: number;
      motivo: FreezeReason;
      motivoTexto: string | null;
      /** Cuándo vencería si se acepta hoy (si ya empezó, cuenta desde hoy, como `resolveFreeze`). */
      venceria: string;
      /** Sus clases de esas fechas que siguen reservadas: las que regresarían. */
      reservas: ReservaEnPausa[];
    }
  | { estado: 'pausa'; requestId: string; from: string; to: string; vence: string; /** Las clases de esas fechas que regresaron a su paquete. */ reservas: ReservaEnPausa[] }
  | { estado: 'no'; requestId: string; from: string; to: string; nota: string | null };

/** Un paquete vigente, con lo que pinta «Congela tu paquete». */
export type PaqueteCongelable = {
  id: string;
  name: string;
  classes: number | null;
  startsOn: string;
  expiresOn: string;
  /** Sus pausas aceptadas: el calendario no deja cruzarlas. */
  pauses: { from: string; to: string }[];
  diasUsados: number;
  diasQuedan: number;
  pausa: Pausa | null;
  /** Por qué no puede pedir una pausa ahora, o null si sí puede. */
  problema: string | null;
  /** Sus clases reservadas de este paquete que todavía no empiezan (las que regresarían). */
  reservas: ReservaEnPausa[];
};

const toReserva = (r: { bookingId: string; date: string; startsAt: Date }): ReservaEnPausa => ({ bookingId: r.bookingId, date: r.date, time: studioTime(r.startsAt) });

/** Sus reservas en pie de ese paquete en esas fechas que todavía no empiezan: las que regresarían si se acepta. */
async function siguenReservadas(db: DbOrTx, packageId: string, from: string, to: string, now: Date): Promise<ReservaEnPausa[]> {
  const rows = await db
    .select({ bookingId: booking.id, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.packageId, packageId),
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        gte(classSession.localDate, from),
        lte(classSession.localDate, to),
        gt(classSession.startsAt, now),
      ),
    )
    .orderBy(asc(classSession.startsAt));
  return rows.map(toReserva);
}

/** Las reservas de ese paquete en esas fechas que regresaron por la pausa (su movimiento `pausa`). */
async function regresaron(db: DbOrTx, packageId: string, from: string, to: string): Promise<ReservaEnPausa[]> {
  const rows = await db
    .select({ bookingId: booking.id, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(creditMovement)
    .innerJoin(booking, eq(booking.id, creditMovement.bookingId))
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(creditMovement.packageId, packageId), eq(creditMovement.reason, 'pausa'), gte(classSession.localDate, from), lte(classSession.localDate, to)))
    .orderBy(asc(classSession.startsAt));
  return rows.map(toReserva);
}

/** El estado de la pausa de cada paquete de la alumna, a la hora `now`. */
export async function loadPausas(db: DbOrTx, studentId: string, now: Date): Promise<Map<string, Pausa>> {
  const today = studioDate(now);
  const rows = await db
    .select({
      id: freezeRequest.id,
      packageId: freezeRequest.packageId,
      from: freezeRequest.fromDate,
      to: freezeRequest.toDate,
      reason: freezeRequest.reason,
      reasonNote: freezeRequest.reasonNote,
      status: freezeRequest.status,
      note: freezeRequest.teamNote,
      seenAt: freezeRequest.seenAt,
      expiresOn: studentPackage.expiresOn,
    })
    .from(freezeRequest)
    .innerJoin(studentPackage, eq(studentPackage.id, freezeRequest.packageId))
    .where(eq(freezeRequest.studentId, studentId))
    .orderBy(desc(freezeRequest.createdAt));
  const out = new Map<string, Pausa>();
  for (const packageId of new Set(rows.map((r) => r.packageId))) {
    const mine = rows.filter((r) => r.packageId === packageId);
    const rev = mine.find((r) => r.status === 'en_revision');
    if (rev) {
      // Lo que pasaría si se acepta hoy: si ya empezó, cuenta desde hoy (`effectiveSpan`, lo mismo que `resolveFreeze`).
      const ef = effectiveSpan({ fromDate: rev.from, toDate: rev.to }, today);
      const venceria = ef.from <= ef.to ? addDays(rev.expiresOn, spanDays(ef.from, ef.to)) : rev.expiresOn;
      out.set(packageId, {
        estado: 'revision',
        requestId: rev.id,
        from: rev.from,
        to: rev.to,
        dias: spanDays(rev.from, rev.to),
        motivo: rev.reason as FreezeReason,
        motivoTexto: rev.reasonNote,
        venceria,
        reservas: await siguenReservadas(db, packageId, rev.from, rev.to, now),
      });
      continue;
    }
    const enPausa = mine.filter((r) => r.status === 'aceptada' && r.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
    if (enPausa) {
      out.set(packageId, { estado: 'pausa', requestId: enPausa.id, from: enPausa.from, to: enPausa.to, vence: enPausa.expiresOn, reservas: await regresaron(db, packageId, enPausa.from, enPausa.to) });
      continue;
    }
    // La más nueva que no retiró ella: si no se aceptó y no ha tocado «Entendido», sigue a la vista.
    const ultima = mine.find((r) => r.status !== 'retirada');
    if (ultima?.status === 'no_aceptada' && !ultima.seenAt) out.set(packageId, { estado: 'no', requestId: ultima.id, from: ultima.from, to: ultima.to, nota: ultima.note });
  }
  return out;
}

/** «Congela tu paquete»: cada paquete vigente (del que vence primero al último). */
export async function loadCongelar(db: DbOrTx, studentId: string, now: Date): Promise<PaqueteCongelable[]> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = (await loadPackages(db, studentId)).filter((p) => p.expiresOn >= today).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.id.localeCompare(b.id));
  if (pkgs.length === 0) return [];
  const names = await db
    .select({ id: studentPackage.id, name: studentPackage.name })
    .from(studentPackage)
    .where(
      inArray(
        studentPackage.id,
        pkgs.map((p) => p.id),
      ),
    );
  const pausas = await loadPausas(db, studentId, now);
  const reservas = await db
    .select({ bookingId: booking.id, packageId: booking.packageId, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt));
  return pkgs.map((p) => {
    const diasUsados = pausedDays(p);
    const diasQuedan = Math.max(0, rules.pausaDiasMax - diasUsados);
    const pausa = pausas.get(p.id) ?? null;
    const problema = pausa?.estado === 'revision' ? 'Ya tienes una solicitud en revisión.' : diasQuedan === 0 ? `Ya usaste tus ${rules.pausaDiasMax} días de pausa.` : null;
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      pauses: p.pauses,
      diasUsados,
      diasQuedan,
      pausa,
      problema,
      reservas: reservas.filter((r) => r.packageId === p.id).map((r) => ({ bookingId: r.bookingId, date: r.date, time: studioTime(r.startsAt) })),
    };
  });
}

const pedirSchema = z.object({
  packageId: z.string({ error: 'Elige tu paquete.' }).min(1, 'Elige tu paquete.'),
  fromDate: z.string({ error: 'Elige tus fechas.' }),
  toDate: z.string({ error: 'Elige tus fechas.' }),
  reason: z.enum(FREEZE_REASONS, { error: 'Elige un motivo.' }),
  // Si falta o sobra, lo dice `requestFreeze` (lectura 16).
  reasonNote: z.string({ error: 'Cuéntanos en pocas palabras por qué.' }).nullish(),
});
const requestSchema = z.object({ requestId: z.string({ error: 'No encontramos esa solicitud.' }) });

/** «Enviar solicitud». Las reglas son las del 2a (`requestFreeze`). */
export async function pedirPausa(db: Db, studentId: string, raw: unknown, now: Date) {
  const input = parseInput(pedirSchema, raw);
  return requestFreeze(db, { kind: 'alumna', id: studentId }, { studentId, ...input }, now);
}

/** «Retirar solicitud», mientras sigue en revisión. */
export async function retirarPausa(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const { requestId } = parseInput(requestSchema, raw);
  await withdrawFreeze(db, { kind: 'alumna', id: studentId }, { studentId, requestId }, now);
}

/** «Entendido» en «No se pudo»: deja de salir en Mis clases. Tocarlo otra vez no falla. */
export async function entendidoPausa(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const { requestId } = parseInput(requestSchema, raw);
  const rows = isUuid(requestId)
    ? await db
        .update(freezeRequest)
        .set({ seenAt: now })
        .where(and(eq(freezeRequest.id, requestId), eq(freezeRequest.studentId, studentId), eq(freezeRequest.status, 'no_aceptada')))
        .returning({ id: freezeRequest.id })
    : [];
  if (rows.length === 0) throw new UserFacingError('No encontramos esa solicitud.');
}
```

Si la versión de zod del repo no acepta `{ error: … }`, usar la forma que ya usen `src/lib/alumna/profile.ts` o el 2c (por ejemplo `z.enum(FREEZE_REASONS, { message: 'Elige un motivo.' })`). La prueba manda: «Elige un motivo.».

- [ ] **Step 5: Los textos.** En `src/lib/alumna/mis-clases-textos.ts`, agregar a la importación de `@/lib/booking/time` `dayMonth` y `weekdayOf`, importar `import type { ReservaEnPausa } from './pausa';` y `import { REASON_NOTE_MAX } from '@/lib/booking/decide';` (puro: el módulo sigue sirviendo al navegador) y agregar al final:

```ts
/** Los motivos de una pausa, en el orden del diseño, con cómo se dicen después («7 días · por viaje»). */
export const MOTIVOS = [
  { value: 'viaje', label: 'Viaje', por: 'por viaje' },
  { value: 'enfermedad', label: 'Enfermedad', por: 'por enfermedad' },
  { value: 'otro', label: 'Otro', por: 'por otro motivo' },
] as const;

/** El campo que sale al elegir «Otro» (lectura 16): lo que pide, la nota de abajo y el tope de letras. */
export const OTRO_TEXTO = { pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: REASON_NOTE_MAX } as const;

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
/** "2026-11-26" → "jueves 26". */
const diaYNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;
/** ["a"] → "a"; ["a", "b", "c"] → "a, b y c". */
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** El resumen de abajo del calendario (`congelar` de `cel2`, versión final): «7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.» */
export function pausaResumen(p: { dias: number; venceria: string; regresan: ReservaEnPausa[] }): string {
  const base = `${p.dias} ${p.dias === 1 ? 'día' : 'días'}. Vencería el ${dayMonth(p.venceria)}`;
  if (p.regresan.length === 0) return `${base}.`;
  const fechas = enLista([...new Set(p.regresan.map((r) => diaYNumero(r.date)))]);
  return p.regresan.length === 1 ? `${base} y tu clase del ${fechas} regresa.` : `${base} y tus clases del ${fechas} regresan.`;
}
```

- [ ] **Step 6: Correrlas y verlas pasar.**

Run: `P test tests/alumna-congelar.test.ts tests/alumna-mis-clases-textos.test.ts tests/booking-freeze.test.ts tests/booking-decide.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/booking/decide.ts src/lib/booking/freeze.ts src/lib/alumna/pausa.ts src/lib/alumna/congelar.ts src/lib/alumna/mis-clases-textos.ts tests/alumna-congelar.test.ts tests/alumna-mis-clases-textos.test.ts tests/booking-decide.test.ts
git commit -m "Congelar: la vista previa, lo que pinta la solicitud, «Otro» con su texto, sus tres estados con sus clases y pedir, retirar y «Entendido» desde la app"
```

---

### Task 4: Tu camino

El tablero (spec, sección 5): el número de clases y desde cuándo, tus metas, tu coach, tu horario, tu reformer, mes a mes y la última; y todas sus clases en lista. Solo cuentan las tomadas (regla 9). Lecturas 7 a 10.

**Files:**
- Create: `src/lib/alumna/camino.ts`
- Modify: `src/lib/alumna/mis-clases-textos.ts` (`horarioTexto`)
- Test: `tests/alumna-camino.test.ts`, `tests/alumna-mis-clases-textos.test.ts` (agregar)

- [ ] **Step 1: Pruebas que fallan.** Crear `tests/alumna-camino.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, reformer, teamMember } from '@/db/schema';
import { favoritos, loadCamino, mesAMes, metasDe, type Tomada } from '@/lib/alumna/camino';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/** Lunes 30 de noviembre. */
const NOW = at('2026-11-30', '07:00');

const t = (o: Partial<Tomada>): Tomada => ({ bookingId: 'b', date: '2026-11-03', time: '19:00', coachId: 'gaby', coachName: 'Gaby', reformer: 3, reformerLabel: 'al centro del salón', ...o });

describe('las metas', () => {
  it('cuáles lleva, cuál sigue y cuánto le falta', () => {
    expect(metasDe(0, [1, 10, 25])).toEqual({
      metas: [
        { n: 1, lograda: false, faltan: 1 },
        { n: 10, lograda: false, faltan: 10 },
        { n: 25, lograda: false, faltan: 25 },
      ],
      siguiente: 1,
      faltan: 1,
    });
    expect(metasDe(10, [1, 10, 25])).toMatchObject({ siguiente: 25, faltan: 15 });
    expect(metasDe(10, [1, 10, 25]).metas.map((m) => m.lograda)).toEqual([true, true, false]);
    expect(metasDe(30, [1, 10, 25])).toMatchObject({ siguiente: null, faltan: 0 });
  });
});

describe('sus favoritos', () => {
  it('el que más se repite; si empatan, el más reciente (la lista va de la más nueva a la más vieja)', () => {
    const lista = [
      t({ date: '2026-11-21', time: '09:00', coachId: 'andrea', coachName: 'Andrea', reformer: 2 }),
      t({ date: '2026-11-12' }),
      t({ date: '2026-11-10', coachId: 'andrea', coachName: 'Andrea', reformer: 2, time: '09:00' }),
      t({ date: '2026-11-03' }),
    ];
    const f = favoritos(lista);
    // Empate 2 a 2: gana Andrea, que fue la última.
    expect(f.coach).toEqual({ id: 'andrea', name: 'Andrea', veces: 2, otras: [{ id: 'gaby', name: 'Gaby', veces: 2 }] });
    expect(f.reformer).toEqual({ number: 2, label: 'al centro del salón', veces: 2 });
  });

  it('su horario: la hora que más se repite y los días con al menos un tercio de esas clases, hasta dos', () => {
    const lista = [
      t({ date: '2026-11-26' }), // jueves
      t({ date: '2026-11-24' }), // martes
      t({ date: '2026-11-19' }), // jueves
      t({ date: '2026-11-17' }), // martes
      t({ date: '2026-11-14', time: '09:00' }), // sábado
    ];
    expect(favoritos(lista).horario).toEqual({ time: '19:00', dias: [1, 3], veces: 4 });
    // Repartidas en muchos días: solo la hora.
    const sueltas = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28'].map((date) => t({ date }));
    expect(favoritos(sueltas).horario).toEqual({ time: '19:00', dias: [], veces: 6 });
  });

  it('sin clases, no hay favoritos', () => {
    expect(favoritos([])).toEqual({ coach: null, reformer: null, horario: null });
  });
});

describe('mes a mes', () => {
  it('del mes de la primera al de hoy, con los meses en cero', () => {
    expect(mesAMes([t({ date: '2026-11-21' }), t({ date: '2026-11-03' }), t({ date: '2026-09-10' })], '2026-11-30')).toEqual([
      { month: '2026-09', n: 1 },
      { month: '2026-10', n: 0 },
      { month: '2026-11', n: 2 },
    ]);
    expect(mesAMes([t({ date: '2025-12-31' })], '2026-01-05')).toEqual([
      { month: '2025-12', n: 1 },
      { month: '2026-01', n: 0 },
    ]);
    expect(mesAMes([], '2026-11-30')).toEqual([]);
  });
});

describe('Tu camino, de la base', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;
  let andrea: string;

  /** Una clase ya pasada con su reserva en ese estado (por omisión, tomada). Devuelve la clase. */
  const pasada = async (who: string, date: string, time: string, n: number, o: { coachId?: string; status?: string } = {}) => {
    const classId = await makeClass(db, { ...studio, coachId: o.coachId ?? studio.coachId }, date, time);
    await db.insert(booking).values({ studentId: who, classId, reformerId: studio.reformers[n - 1].id, packageId: pkg, status: o.status ?? 'tomada' });
    return classId;
  };

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    [{ id: andrea }] = await db.insert(teamMember).values({ name: 'Andrea', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.update(reformer).set({ label: 'al centro del salón' }).where(eq(reformer.id, studio.reformers[2].id));
  });

  it('sin clases tomadas', async () => {
    expect(await loadCamino(db, sofia, NOW)).toMatchObject({
      tomadas: 0,
      desde: null,
      siguiente: 1,
      faltan: 1,
      reservadasSemana: 0,
      coach: null,
      reformer: null,
      horario: null,
      meses: [],
      ultima: null,
      lista: [],
    });
  });

  it('solo cuentan sus tomadas, con todo el tablero', async () => {
    await pasada(sofia, '2026-09-15', '19:00', 3); // martes
    await pasada(sofia, '2026-11-03', '19:00', 3); // martes
    const delDiez = await pasada(sofia, '2026-11-10', '19:00', 3); // martes
    await pasada(sofia, '2026-11-12', '19:00', 3); // jueves
    await pasada(sofia, '2026-11-21', '09:00', 2, { coachId: andrea }); // sábado
    // No cuentan: una falta, una cancelada tarde y la de otra alumna.
    await pasada(sofia, '2026-11-17', '19:00', 3, { status: 'falta' });
    await pasada(sofia, '2026-11-19', '19:00', 3, { status: 'cancelada_tarde' });
    const mariana = await makeStudent(db, 'Mariana');
    await db.insert(booking).values({ studentId: mariana, classId: delDiez, reformerId: studio.reformers[3].id, packageId: pkg, status: 'tomada' });
    // Reservadas: una esta semana (de hoy a 6 días) y otra la que sigue.
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-02', '19:00') }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-07', '19:00') }, NOW);

    const c = await loadCamino(db, sofia, NOW);
    expect(c).toMatchObject({
      tomadas: 5,
      desde: '2026-09-15',
      siguiente: 10,
      faltan: 5,
      reservadasSemana: 1,
      coach: { id: studio.coachId, name: 'Gaby', veces: 4, otras: [{ id: andrea, name: 'Andrea', veces: 1 }] },
      reformer: { number: 3, label: 'al centro del salón', veces: 4 },
      // A las 7 PM: 3 martes y 1 jueves; el jueves no llega a un tercio.
      horario: { time: '19:00', dias: [1], veces: 4 },
      meses: [
        { month: '2026-09', n: 1 },
        { month: '2026-10', n: 0 },
        { month: '2026-11', n: 4 },
      ],
      ultima: { date: '2026-11-21', time: '09:00', coachName: 'Andrea', reformer: 2 },
    });
    expect(c.metas.filter((m) => m.lograda).map((m) => m.n)).toEqual([1]);
    expect(c.lista.map((x) => x.date)).toEqual(['2026-11-21', '2026-11-12', '2026-11-10', '2026-11-03', '2026-09-15']);
  });
});
```

En `tests/alumna-mis-clases-textos.test.ts`, agregar `horarioTexto` a la importación y:

```ts
describe('Tu camino', () => {
  it('su horario, como lo dice el tablero', () => {
    expect(horarioTexto({ time: '19:00', dias: [1, 3] })).toBe('Martes y jueves, 7:00 PM');
    expect(horarioTexto({ time: '09:00', dias: [5] })).toBe('Sábado, 9:00 AM');
    expect(horarioTexto({ time: '19:00', dias: [] })).toBe('7:00 PM');
  });
});
```

Run: `P test tests/alumna-camino.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL («Cannot find module '@/lib/alumna/camino'»).

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/camino.ts`:

```ts
import { and, desc, eq, gt, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, teamMember } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';

/** Una clase tomada (regla 9). `date` es el día de Cancún y `time` la hora ("19:00"). */
export type Tomada = { bookingId: string; date: string; time: string; coachId: string; coachName: string; reformer: number; reformerLabel: string };
export type Meta = { n: number; lograda: boolean; faltan: number };

export type Camino = {
  tomadas: number;
  /** El día de su primera clase tomada (lectura 7), o null. */
  desde: string | null;
  metas: Meta[];
  /** La siguiente meta, o null si ya las logró todas. */
  siguiente: number | null;
  faltan: number;
  /** Sus reservas en pie de hoy a 6 días: para «Con las que ya reservaste, llegas esta semana». */
  reservadasSemana: number;
  coach: { id: string; name: string; veces: number; otras: { id: string; name: string; veces: number }[] } | null;
  reformer: { number: number; label: string; veces: number } | null;
  /** La hora que más se repite y sus días (0 = lunes), hasta dos (lectura 8). */
  horario: { time: string; dias: number[]; veces: number } | null;
  meses: { month: string; n: number }[];
  ultima: Tomada | null;
  /** Todas, de la más nueva a la más vieja (`camino9-lista`). */
  lista: Tomada[];
};

/** Sus clases tomadas, de la más nueva a la más vieja. */
export async function loadTomadas(db: DbOrTx, studentId: string): Promise<Tomada[]> {
  const rows = await db
    .select({
      bookingId: booking.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      coachId: classSession.coachId,
      coachName: teamMember.name,
      reformer: reformer.number,
      reformerLabel: reformer.label,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
    .orderBy(desc(classSession.startsAt));
  return rows.map(({ startsAt, ...r }) => ({ ...r, time: studioTime(startsAt) }));
}

/** Regla 12: cada meta, si ya la logró y cuánto le falta; la siguiente. */
export function metasDe(tomadas: number, metas: number[]): { metas: Meta[]; siguiente: number | null; faltan: number } {
  const siguiente = metas.find((n) => n > tomadas) ?? null;
  return {
    metas: metas.map((n) => ({ n, lograda: tomadas >= n, faltan: Math.max(0, n - tomadas) })),
    siguiente,
    faltan: siguiente === null ? 0 : siguiente - tomadas,
  };
}

/** Agrupa y ordena: el que más se repite primero; si empatan, el de la clase más reciente. */
function masVeces<K>(lista: Tomada[], key: (t: Tomada) => K): { key: K; veces: number; first: Tomada }[] {
  const m = new Map<K, { key: K; veces: number; first: Tomada; idx: number }>();
  lista.forEach((t, idx) => {
    const k = key(t);
    const e = m.get(k);
    if (e) e.veces++;
    else m.set(k, { key: k, veces: 1, first: t, idx });
  });
  return [...m.values()].sort((a, b) => b.veces - a.veces || a.idx - b.idx);
}

/** Su coach, su reformer y su horario (lectura 8). `lista` va de la más nueva a la más vieja. */
export function favoritos(lista: Tomada[]): Pick<Camino, 'coach' | 'reformer' | 'horario'> {
  const coaches = masVeces(lista, (t) => t.coachId);
  const reformers = masVeces(lista, (t) => t.reformer);
  const horas = masVeces(lista, (t) => t.time);
  let horario: Camino['horario'] = null;
  if (horas[0]) {
    const aEsaHora = lista.filter((t) => t.time === horas[0].key);
    const minimo = Math.ceil(aEsaHora.length / 3);
    const dias = masVeces(aEsaHora, (t) => weekdayOf(t.date))
      .filter((d) => d.veces >= minimo && d.veces > 1)
      .slice(0, 2)
      .map((d) => d.key)
      .sort((a, b) => a - b);
    horario = { time: horas[0].key, dias, veces: horas[0].veces };
  }
  return {
    coach: coaches[0]
      ? { id: coaches[0].key, name: coaches[0].first.coachName, veces: coaches[0].veces, otras: coaches.slice(1).map((c) => ({ id: c.key, name: c.first.coachName, veces: c.veces })) }
      : null,
    reformer: reformers[0] ? { number: reformers[0].key, label: reformers[0].first.reformerLabel, veces: reformers[0].veces } : null,
    horario,
  };
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};

/** Cuántas tomó cada mes, del de su primera al de hoy (lectura 9). `month` es "2026-11". */
export function mesAMes(lista: Tomada[], today: string): { month: string; n: number }[] {
  if (lista.length === 0) return [];
  const counts = new Map<string, number>();
  for (const t of lista) counts.set(t.date.slice(0, 7), (counts.get(t.date.slice(0, 7)) ?? 0) + 1);
  const out: { month: string; n: number }[] = [];
  for (let m = lista[lista.length - 1].date.slice(0, 7); m <= today.slice(0, 7); m = nextMonth(m)) out.push({ month: m, n: counts.get(m) ?? 0 });
  return out;
}

/** Tu camino completo. */
export async function loadCamino(db: DbOrTx, studentId: string, now: Date): Promise<Camino> {
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const lista = await loadTomadas(db, studentId);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now), lte(classSession.localDate, addDays(today, 6))));
  return {
    tomadas: lista.length,
    desde: lista.at(-1)?.date ?? null,
    ...metasDe(lista.length, rules.metas),
    reservadasSemana: n,
    ...favoritos(lista),
    meses: mesAMes(lista, today),
    ultima: lista[0] ?? null,
    lista,
  };
}
```

Nota sobre `d.veces > 1` en el horario: con una sola clase a esa hora no se dice «Martes, 7:00 PM» como si fuera costumbre; solo la hora. La prueba de «solo la hora» lo cubre con seis días distintos.

- [ ] **Step 3: El texto del horario.** En `src/lib/alumna/mis-clases-textos.ts`, agregar `timeLabel` a la importación de `@/lib/booking/time` y:

```ts
const DIAS_TITULO = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** «Tu horario» del tablero: «Martes y jueves, 7:00 PM», o solo la hora. */
export function horarioTexto(h: { time: string; dias: number[] }): string {
  const dias = h.dias.map((d, i) => (i === 0 ? DIAS_TITULO[d] : DIAS_TITULO[d].toLowerCase()));
  return [dias.join(' y '), timeLabel(h.time)].filter(Boolean).join(', ');
}
```

- [ ] **Step 4: Correrlas y verlas pasar.**

Run: `P test tests/alumna-camino.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/camino.ts src/lib/alumna/mis-clases-textos.ts tests/alumna-camino.test.ts tests/alumna-mis-clases-textos.test.ts
git commit -m "Tu camino: clases tomadas, metas, tu coach, tu reformer, tu horario, mes a mes y la lista completa"
```

---

### Task 5: La meta lograda, una sola vez

Spec, sección 5: «La celebración de una meta sale una vez, la siguiente vez que abre la app después de lograrla». El reloj ya deja el aviso `meta:<n>` en la bandeja (2a). Lectura 11.

**Files:**
- Create: `src/lib/alumna/metas.ts`
- Modify: `src/lib/alumna/mis-clases-textos.ts` (`enLetras`, `diaMesLargo`, `celebracionTexto`)
- Test: `tests/alumna-metas.test.ts`, `tests/alumna-mis-clases-textos.test.ts` (agregar)

- [ ] **Step 1: Pruebas que fallan.** Crear `tests/alumna-metas.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { markGoalSeen, pendingGoal } from '@/lib/alumna/metas';
import { book } from '@/lib/booking/book';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('la meta que falta celebrar', () => {
  it('sin metas logradas, ninguna', async () => {
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('al terminar su primera clase, la primera; después de verla, ya no', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-23', '19:00'));
    expect(await pendingGoal(db, sofia)).toEqual({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía' });
    await markGoalSeen(db, sofia, { n: 1 });
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('si logró dos de golpe, se celebra la más alta', async () => {
    await notifyStudent(db, sofia, notices.meta(1, 10));
    await notifyStudent(db, sofia, notices.meta(10, 25));
    expect((await pendingGoal(db, sofia))?.n).toBe(10);
  });

  it('un número inventado no apaga las metas que siguen', async () => {
    await notifyStudent(db, sofia, notices.meta(10, 25));
    await markGoalSeen(db, sofia, { n: 50 });
    expect(await pendingGoal(db, sofia)).toBeNull();
    await notifyStudent(db, sofia, notices.meta(25, 50));
    expect((await pendingGoal(db, sofia))?.n).toBe(25);
  });

  it('marcar una que ya vio no la regresa', async () => {
    await notifyStudent(db, sofia, notices.meta(10, 25));
    await markGoalSeen(db, sofia, { n: 10 });
    await markGoalSeen(db, sofia, { n: 1 });
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('lo que no es una meta no se guarda', async () => {
    await expect(markGoalSeen(db, sofia, { n: 0 })).rejects.toBeInstanceOf(UserFacingError);
    await expect(markGoalSeen(db, sofia, {})).rejects.toBeInstanceOf(UserFacingError);
  });

  it('un aviso de meta con una clave rara no tumba la pantalla', async () => {
    await notifyStudent(db, sofia, { ...notices.meta(10, 25), dedupeKey: 'meta:diez' });
    expect(await pendingGoal(db, sofia)).toBeNull();
    await notifyStudent(db, sofia, notices.meta(1, 10));
    expect((await pendingGoal(db, sofia))?.n).toBe(1);
  });
});
```

En `tests/alumna-mis-clases-textos.test.ts`, agregar `celebracionTexto` y `enLetras` a la importación y:

```ts
describe('la meta lograda', () => {
  it('los números en letra', () => {
    expect([1, 10, 21, 25, 31, 50, 75, 100].map(enLetras)).toEqual(['una', 'diez', 'veintiuna', 'veinticinco', 'treinta y una', 'cincuenta', 'setenta y cinco', 'cien']);
    expect(enLetras(150)).toBe('150');
  });

  it('como en el diseño (`meta9`)', () => {
    expect(celebracionTexto({ n: 25, siguiente: 50, desde: '2026-08-20', nombre: 'Sofía' })).toEqual({
      big: '25',
      eyebrow: 'Meta lograda',
      title: 'Llegaste a 25 clases, Sofía.',
      body: 'Desde el 20 de agosto, veinticinco veces en el reformer. La que sigue: 50.',
    });
    expect(celebracionTexto({ n: 100, siguiente: null, desde: '2026-08-20', nombre: 'Sofía' }).body).toBe('Desde el 20 de agosto, cien veces en el reformer.');
  });

  it('la primera clase', () => {
    expect(celebracionTexto({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía' })).toEqual({
      big: '1',
      eyebrow: 'Meta lograda',
      title: 'Tomaste tu primera clase, Sofía.',
      body: 'La que sigue: 10.',
    });
  });
});
```

Run: `P test tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL («Cannot find module '@/lib/alumna/metas'»).

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/metas.ts`:

```ts
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { parseInput } from '@/lib/validation';

/** Lo que pinta la meta lograda (`meta9`). */
export type Celebracion = { n: number; siguiente: number | null; /** El día de su primera clase tomada. */ desde: string | null; nombre: string };

/**
 * La meta más alta que el reloj ya le dejó en la bandeja. La clave es la de `notices.meta` ("meta:25"),
 * igual que el reloj busca "recordatorio:<reserva>" (src/lib/booking/clock.ts). Solo las claves que son
 * «meta:» y un número: esto corre en cada pantalla (tarea 15) y una clave rara no debe tumbarla.
 */
async function topNotified(db: DbOrTx, studentId: string): Promise<number> {
  const [row] = await db
    .select({ top: sql<number>`coalesce(max(split_part(${studentNotification.dedupeKey}, ':', 2)::int), 0)::int` })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, 'meta'), sql`${studentNotification.dedupeKey} ~ '^meta:[0-9]+$'`));
  return row.top;
}

/** La meta que falta celebrarle (la más alta), o null (lectura 11). */
export async function pendingGoal(db: DbOrTx, studentId: string): Promise<Celebracion | null> {
  const top = await topNotified(db, studentId);
  const [s] = await db.select({ celebrated: student.celebratedGoal, name: student.name }).from(student).where(eq(student.id, studentId));
  if (!s || top <= s.celebrated) return null;
  const rules = await getBookingRules(db);
  const [first] = await db
    .select({ date: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  return { n: top, siguiente: rules.metas.find((m) => m > top) ?? null, desde: first?.date ?? null, nombre: s.name };
}

const seenSchema = z.object({ n: z.number({ error: 'No encontramos esa meta.' }).int().min(1, 'No encontramos esa meta.') });

/** «Seguir»: ya vio esa meta. Nunca pasa de la más alta lograda ni baja la que ya tenía. */
export async function markGoalSeen(db: DbOrTx, studentId: string, raw: unknown): Promise<void> {
  const { n } = parseInput(seenSchema, raw);
  const upTo = Math.min(n, await topNotified(db, studentId));
  await db
    .update(student)
    .set({ celebratedGoal: sql`greatest(${student.celebratedGoal}, ${upTo}::int)` })
    .where(eq(student.id, studentId));
}
```

- [ ] **Step 3: Los textos.** En `src/lib/alumna/mis-clases-textos.ts`, agregar:

```ts
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-08-20" → "20 de agosto". */
export function diaMesLargo(date: string): string {
  return `${Number(date.slice(8))} de ${MESES[Number(date.slice(5, 7)) - 1]}`;
}

const UNIDADES = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuna', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

/** Un número en letra, en femenino («veintiuna veces»), del 0 al 100. Más allá, en número. */
export function enLetras(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 100) return String(n);
  if (n === 100) return 'cien';
  if (n < 30) return UNIDADES[n];
  const u = n % 10;
  return u ? `${DECENAS[Math.floor(n / 10)]} y ${UNIDADES[u]}` : DECENAS[n / 10];
}

/**
 * La meta lograda (`meta9`): «Llegaste a 25 clases, Sofía.» y «Desde el 20 de agosto, veinticinco veces en el
 * reformer. La que sigue: 50.». La de la primera clase no está dibujada: va a `PENDIENTES-FABLE.md`.
 */
export function celebracionTexto(c: { n: number; siguiente: number | null; desde: string | null; nombre: string }): { big: string; eyebrow: string; title: string; body: string } {
  const sigue = c.siguiente ? `La que sigue: ${c.siguiente}.` : '';
  if (c.n === 1) return { big: '1', eyebrow: 'Meta lograda', title: `Tomaste tu primera clase, ${c.nombre}.`, body: sigue };
  const veces = `${enLetras(c.n)} veces en el reformer.`;
  const desde = c.desde ? `Desde el ${diaMesLargo(c.desde)}, ${veces}` : veces.charAt(0).toUpperCase() + veces.slice(1);
  return { big: String(c.n), eyebrow: 'Meta lograda', title: `Llegaste a ${c.n} clases, ${c.nombre}.`, body: [desde, sigue].filter(Boolean).join(' ') };
}
```

- [ ] **Step 4: Correrlas y verlas pasar.**

Run: `P test tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts tests/booking-clock.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/metas.ts src/lib/alumna/mis-clases-textos.ts tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts
git commit -m "Metas: la meta lograda se celebra una vez, la más alta, y un número inventado no apaga las que siguen"
```

---

### Task 6: Mis clases

Lo que pinta Mis clases en los dos anchos: sus próximas clases con lo que puede hacer con cada una, sus paquetes vigentes con el estado de la pausa de cada uno, y el resumen de su camino. Lecturas 3 a 6, 12 y 13.

**Files:**
- Create: `src/lib/alumna/mis-clases.ts`
- Test: `tests/alumna-mis-clases.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-mis-clases.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pedirPausa } from '@/lib/alumna/congelar';
import { loadMisClases, paqueteActual, paquetesVigentes } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import type { PackageView } from '@/lib/booking/decide';
import { resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], ...o });

describe('sus paquetes vigentes, en el orden de la regla 1 (lectura 6)', () => {
  it('primero los que tienen clases, del que vence primero; después los que ya no tienen; los vencidos no', () => {
    const lista = [p({ id: 'vacio', balance: 0, expiresOn: '2026-12-01' }), p({ id: 'largo', expiresOn: '2026-12-20' }), p({ id: 'corto', expiresOn: '2026-12-10' }), p({ id: 'viejo', expiresOn: '2026-11-20' })];
    expect(paquetesVigentes(lista, '2026-11-23').map((x) => x.id)).toEqual(['corto', 'largo', 'vacio']);
  });

  it('el que está usando es el primero', () => {
    expect(paqueteActual([p({ id: 'largo', expiresOn: '2026-12-20' }), p({ id: 'corto', expiresOn: '2026-12-10' })], '2026-11-23')?.id).toBe('corto');
    expect(paqueteActual([p({ id: 'vacio', balance: 0, expiresOn: '2026-12-01' }), p({ id: 'bueno' })], '2026-11-23')?.id).toBe('bueno');
    expect(paqueteActual([p({ id: 'ilimitado', classes: null, balance: 0 })], '2026-11-23')?.id).toBe('ilimitado');
  });

  it('si ninguno tiene clases, el vigente que vence primero; si no hay vigente, ninguno', () => {
    expect(paqueteActual([p({ id: 'x', balance: 0, expiresOn: '2026-12-20' }), p({ id: 'y', balance: 0, expiresOn: '2026-12-01' })], '2026-11-23')?.id).toBe('y');
    expect(paqueteActual([p({ expiresOn: '2026-11-20' })], '2026-11-23')).toBeNull();
    expect(paqueteActual([], '2026-11-23')).toBeNull();
  });

  it('uno que vence hoy todavía cuenta (los dos días cuentan)', () => {
    expect(paqueteActual([p({ id: 'hoy', expiresOn: '2026-11-23' })], '2026-11-23')?.id).toBe('hoy');
  });
});

describe('Mis clases', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('sin clases reservadas: su paquete, su camino en cero y lo que pide la ventana de cancelar', async () => {
    expect(await loadMisClases(db, sofia, NOW)).toMatchObject({
      proximas: [],
      paquetes: [{ id: pkg, name: '12 clases', classes: 12, quedan: 12, expiresOn: '2026-12-23', pausa: null, diasPausaQuedan: 15, puedeCongelar: true }],
      sinPaquete: null,
      reglas: { cancelarHoras: 6 },
      camino: { tomadas: 0, siguiente: 1, faltan: 1 },
    });
  });

  it('sin paquete vigente: dice si nunca tuvo o si se le venció', async () => {
    const nora = await makeStudent(db, 'Nora');
    expect(await loadMisClases(db, nora, NOW)).toMatchObject({ paquetes: [], sinPaquete: 'nunca' });
    const ana = await makeStudent(db, 'Ana');
    // Del 1 al 31 de octubre.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-01' }, NOW);
    expect(await loadMisClases(db, ana, NOW)).toMatchObject({ paquetes: [], sinPaquete: 'vencido' });
  });

  it('con dos paquetes vigentes, cada uno con su saldo y el estado de su pausa (lectura 6)', async () => {
    // Uno de 3 que empezó antes (vence el 10 dic) y el de 12 (vence el 23 dic). Pide congelar el de 12: también se ve.
    const chico = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-12-15', toDate: '2026-12-20', reason: 'viaje' }, NOW);
    const m = await loadMisClases(db, sofia, NOW);
    expect(m.paquetes.map((x) => [x.id, x.quedan, x.pausa?.estado ?? null, x.puedeCongelar])).toEqual([
      [chico, 3, null, true],
      [pkg, 12, 'revision', false],
    ]);
  });

  it('sus próximas, en orden, sin las canceladas ni las de otras', async () => {
    const manana = await makeClass(db, studio, '2026-11-24', '07:00');
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const cancelo = await makeClass(db, studio, '2026-11-25', '07:00');
    const elEstudio = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: manana }, NOW);
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    const c = await book(db, alumna(sofia), { studentId: sofia, classId: cancelo }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: c.bookingId }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: elEstudio }, NOW);
    await cancelClass(db, SISTEMA, { classId: elEstudio }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: hoy }, NOW);

    const m = await loadMisClases(db, sofia, NOW);
    expect(m.proximas.map((x) => [x.date, x.time])).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-24', '07:00'],
    ]);
    expect(m.proximas[0]).toMatchObject({ bookingId: b.bookingId, classId: hoy, duration: 50, coachId: studio.coachId, coachName: 'Gaby', reformer: b.reformerNumber });
    expect(m.paquetes[0].quedan).toBe(10);
  });

  it('qué puede hacer con cada una, según la hora', async () => {
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    const en = async (time: string) => (await loadMisClases(db, sofia, at('2026-11-23', time))).proximas[0];
    expect((await en('10:00')).cambiaHasta).toEqual(at('2026-11-23', '12:00'));
    expect((await en('12:00')).puede).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' });
    // Tarde: el lugar sí se cambia hasta que empieza (lectura 4).
    expect((await en('12:01')).puede).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' });
    // Ya empezó: sigue en la lista, sin nada que hacer.
    expect((await en('18:10')).puede).toEqual({ cambiarLugar: false, cambiarClase: false, cancelar: null });
    // Ya terminó: ya no es próxima.
    expect(await en('18:50')).toBeUndefined();
  });

  it('con una solicitud en revisión, su paquete lo dice y ya no ofrece congelar', async () => {
    await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0]).toMatchObject({ pausa: { estado: 'revision', venceria: '2026-12-30' }, puedeCongelar: false });
  });

  it('con una pausa aceptada y días que le quedan, todavía puede pedir otra (regla 8, lectura 13)', async () => {
    const r = await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0]).toMatchObject({ pausa: { estado: 'pausa' }, diasPausaQuedan: 10, puedeCongelar: true });
  });
});
```

Run: `P test tests/alumna-mis-clases.test.ts`
Expected: FAIL («Cannot find module '@/lib/alumna/mis-clases'»).

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/mis-clases.ts`:

```ts
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, studentPackage, teamMember } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { cancelKind, pausedDays, type PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { loadCamino, type Camino } from './camino';
import { loadPausas, type Pausa } from './congelar';

const HOUR = 3_600_000;

/** Una clase reservada que todavía no termina (lectura 3). */
export type MiClase = {
  bookingId: string;
  classId: string;
  /** Día de Cancún. */
  date: string;
  startsAt: Date;
  /** "18:00" */
  time: string;
  duration: number;
  coachId: string;
  /** El nombre completo; la pantalla usa `coachViews` del 2c (lectura 14). */
  coachName: string;
  reformer: number;
  reformerLabel: string;
  /** Hasta qué instante cancelar regresa la clase y se puede cambiar de clase (reglas 4 y 5). */
  cambiaHasta: Date;
  /** Lo que puede hacer a la hora de leerla. Al confirmar, el servidor lo revisa otra vez. */
  puede: { cambiarLugar: boolean; cambiarClase: boolean; cancelar: 'a_tiempo' | 'tarde' | null };
};

/** Un paquete vigente, con su saldo y el estado de su pausa (lecturas 6 y 12). */
export type MiPaquete = {
  id: string;
  name: string;
  /** Vacío = Ilimitado. */
  classes: number | null;
  quedan: number;
  startsOn: string;
  expiresOn: string;
  pausa: Pausa | null;
  diasPausaQuedan: number;
  /**
   * Regla 8 (lectura 13): le quedan días y este paquete no tiene una solicitud en revisión, aunque tenga a la vista
   * una pausa aceptada o «No se pudo». Cómo se ven juntos lo dibuja Fable.
   */
  puedeCongelar: boolean;
};

export type MisClases = {
  proximas: MiClase[];
  /** Sus paquetes vigentes en el orden de la regla 1: el primero es el que está usando. Casi siempre es uno (lectura 6). */
  paquetes: MiPaquete[];
  /** Sin paquetes vigentes: si nunca tuvo uno o se le venció. null si tiene. */
  sinPaquete: 'nunca' | 'vencido' | null;
  /** Lo que piden los textos de la pantalla (la ventana de cancelar, `cancelDialog`). */
  reglas: Pick<BookingRules, 'cancelarHoras'>;
  camino: Pick<Camino, 'tomadas' | 'desde' | 'ultima' | 'metas' | 'siguiente' | 'faltan' | 'reservadasSemana'>;
};

// El orden de `pickPackage` (regla 1): el que vence primero; si empatan, el Ilimitado; luego por id.
const orden = (a: PackageView, b: PackageView) => a.expiresOn.localeCompare(b.expiresOn) || Number(a.classes !== null) - Number(b.classes !== null) || a.id.localeCompare(b.id);
const conClases = (p: PackageView) => p.classes === null || p.balance > 0;

/** Sus paquetes vigentes en el orden de la regla 1: primero los que tienen clases (o el Ilimitado), después los que ya no (lectura 6). */
export function paquetesVigentes(pkgs: PackageView[], today: string): PackageView[] {
  const vigentes = pkgs.filter((p) => p.expiresOn >= today).sort(orden);
  return [...vigentes.filter(conClases), ...vigentes.filter((p) => !conClases(p))];
}

/** El paquete que está usando: el primero de `paquetesVigentes`, o null. */
export function paqueteActual(pkgs: PackageView[], today: string): PackageView | null {
  return paquetesVigentes(pkgs, today)[0] ?? null;
}

/** Mis clases, para la alumna de la sesión. */
export async function loadMisClases(db: DbOrTx, studentId: string, now: Date): Promise<MisClases> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const rows = await db
    .select({
      bookingId: booking.id,
      classId: classSession.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      duration: classSession.durationMinutes,
      coachId: classSession.coachId,
      coachName: teamMember.name,
      reformer: reformer.number,
      reformerLabel: reformer.label,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(
      and(
        eq(booking.studentId, studentId),
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        // Hasta que termina, aunque el reloj todavía no la cierre.
        sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${now.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(asc(classSession.startsAt));

  const proximas = rows.map((r): MiClase => {
    const k = cancelKind(r.startsAt, now, rules);
    return {
      ...r,
      time: studioTime(r.startsAt),
      cambiaHasta: new Date(r.startsAt.getTime() - rules.cancelarHoras * HOUR),
      puede: { cambiarLugar: k !== 'ya_empezo', cambiarClase: k === 'a_tiempo', cancelar: k === 'ya_empezo' ? null : k },
    };
  });

  const pkgs = await loadPackages(db, studentId);
  const vigentes = paquetesVigentes(pkgs, today);
  const names =
    vigentes.length === 0
      ? []
      : await db
          .select({ id: studentPackage.id, name: studentPackage.name })
          .from(studentPackage)
          .where(
            inArray(
              studentPackage.id,
              vigentes.map((p) => p.id),
            ),
          );
  const pausas = await loadPausas(db, studentId, now);
  const paquetes = vigentes.map((p): MiPaquete => {
    const pausa = pausas.get(p.id) ?? null;
    const diasPausaQuedan = Math.max(0, rules.pausaDiasMax - pausedDays(p));
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      quedan: p.balance,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      pausa,
      diasPausaQuedan,
      puedeCongelar: diasPausaQuedan > 0 && pausa?.estado !== 'revision',
    };
  });
  const sinPaquete = paquetes.length > 0 ? null : pkgs.length === 0 ? 'nunca' : 'vencido';

  const { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana } = await loadCamino(db, studentId, now);
  return {
    proximas,
    paquetes,
    sinPaquete,
    reglas: { cancelarHoras: rules.cancelarHoras },
    camino: { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana },
  };
}
```

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/alumna-mis-clases.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/alumna/mis-clases.ts tests/alumna-mis-clases.test.ts
git commit -m "Mis clases: tus próximas con lo que puedes hacer en cada una, tus paquetes vigentes con su pausa y tu camino"
```

---

### Task 7: Lo que el panel necesita de las pausas

El carril del panel pone la pantalla y el permiso (2B): «Pausas: aceptar o no una solicitud, con la nota para la alumna» y «pausas por contestar» en Inicio. Aquí solo queda lo que ese lado lee. Aceptar o no ya existe (`resolveFreeze`, 2a). No se crea ningún permiso (spec, sección 8).

Lo que `resolveFreeze` revisa antes de aceptar (fechas que ya pasaron, paquete vencido, tope de días, otra pausa) sale a una función pura, `acceptProblem`, que usan los dos: así el panel dice que ya no se puede aceptar con el mismo texto que daría al tocar «Aceptar». Con la lectura 17 pasa seguido: paquete al 23 dic, pide del 20 al 30, el equipo contesta el 24.

**Files:**
- Modify: `src/lib/booking/decide.ts` (`acceptProblem`), `src/lib/booking/freeze.ts` (`resolveFreeze` la usa)
- Create: `src/lib/booking/freeze-list.ts`
- Test: `tests/booking-freeze-list.test.ts`, `tests/booking-decide.test.ts` (agregar); `tests/booking-freeze.test.ts` se corre igual (sus textos no cambian)

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-freeze-list.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { book } from '@/lib/booking/book';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { countPendingFreezes, listFreezeRequests } from '@/lib/booking/freeze-list';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;
let mariana: string;
let pSofia: string;
let pMariana: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  mariana = await makeStudent(db, 'Mariana');
  pSofia = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  pMariana = await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
});

const pedir = (studentId: string, packageId: string, fromDate: string, toDate: string, now = NOW) =>
  requestFreeze(db, alumna(studentId), { studentId, packageId, fromDate, toDate, reason: 'viaje' }, now);

describe('las solicitudes de pausa, para el panel', () => {
  it('por omisión, las que esperan respuesta, de la más vieja a la más nueva, con lo que hace falta para contestar', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const rs = await pedir(sofia, pSofia, '2026-11-26', '2026-12-02');
    const rm = await pedir(mariana, pMariana, '2026-12-05', '2026-12-06', at('2026-11-23', '11:00'));
    // Una en revisión por paquete.
    await expect(pedir(sofia, pSofia, '2026-12-10', '2026-12-11')).rejects.toThrow('Ya tienes una solicitud en revisión.');

    const list = await listFreezeRequests(db, NOW);
    expect(list.map((x) => x.id)).toEqual([rs.requestId, rm.requestId]);
    expect(list[0]).toMatchObject({
      status: 'en_revision',
      reason: 'viaje',
      reasonNote: null,
      student: { id: sofia, name: 'Sofía', lastName: '', phone: null },
      package: { id: pSofia, name: '12 clases', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
      from: '2026-11-26',
      to: '2026-12-02',
      dias: 7,
      diasUsados: 0,
      diasQuedan: 15,
      teamNote: null,
      alAceptar: { from: '2026-11-26', to: '2026-12-02', dias: 7, venceria: '2026-12-30', regresan: 1 },
      noSePuede: null,
    });
    expect(await countPendingFreezes(db)).toBe(2);
  });

  it('si se acepta tarde, dice lo que de verdad pasaría (desde hoy); si ya pasó entera, por qué no', async () => {
    const r = await pedir(sofia, pSofia, '2026-11-26', '2026-12-02');
    expect((await listFreezeRequests(db, at('2026-11-28', '10:00')))[0].alAceptar).toEqual({ from: '2026-11-28', to: '2026-12-02', dias: 5, venceria: '2026-12-28', regresan: 0 });
    expect((await listFreezeRequests(db, at('2026-12-03', '10:00')))[0]).toMatchObject({ alAceptar: null, noSePuede: 'Esas fechas ya pasaron.' });
    expect((await listFreezeRequests(db, NOW))[0].id).toBe(r.requestId);
  });

  it('si el paquete venció antes de contestar, dice que ya no se puede, igual que al tocar «Aceptar» (lectura 17)', async () => {
    // Vence el 23 de diciembre; pide del 20 al 30 y el equipo contesta el 24.
    const r = await pedir(sofia, pSofia, '2026-12-20', '2026-12-30');
    const el24 = at('2026-12-24', '10:00');
    expect((await listFreezeRequests(db, el24))[0]).toMatchObject({ alAceptar: null, noSePuede: 'Ese paquete ya venció.' });
    await expect(resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, el24)).rejects.toThrow('Ese paquete ya venció.');
  });

  it('las ya contestadas, con su nota, y los días que lleva usados el paquete', async () => {
    const a = await pedir(sofia, pSofia, '2026-11-26', '2026-11-28');
    await resolveFreeze(db, SISTEMA, { requestId: a.requestId, accept: true }, NOW);
    const b = await pedir(sofia, pSofia, '2026-12-05', '2026-12-06');
    await resolveFreeze(db, SISTEMA, { requestId: b.requestId, accept: false, note: 'Escríbenos y lo vemos.' }, NOW);
    expect(await listFreezeRequests(db, NOW)).toEqual([]);
    const [no] = await listFreezeRequests(db, NOW, { status: ['no_aceptada'] });
    expect(no).toMatchObject({ id: b.requestId, teamNote: 'Escríbenos y lo vemos.', diasUsados: 3, diasQuedan: 12, alAceptar: null, noSePuede: null });
    expect(no.decidedAt).toEqual(NOW);
    expect(await countPendingFreezes(db)).toBe(0);
  });

  it('con «Otro», el equipo ve lo que escribió', async () => {
    await requestFreeze(db, alumna(mariana), { studentId: mariana, packageId: pMariana, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'otro', reasonNote: 'Exámenes finales' }, NOW);
    expect((await listFreezeRequests(db, NOW))[0]).toMatchObject({ reason: 'otro', reasonNote: 'Exámenes finales' });
  });
});
```

En `tests/booking-decide.test.ts`, agregar `acceptProblem` a la importación de `@/lib/booking/decide` y, después de `describe('congelar (regla 8)', …)`:

```ts
describe('aceptar una pausa (regla 8): lo que revisa resolveFreeze y ve el panel', () => {
  // Vence el 23 de diciembre y ya tiene 10 días pausados (del 1 al 10).
  const p = pkg({ expiresOn: '2026-12-23', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] });
  it('se puede, o por qué no, con los mismos textos de resolveFreeze', () => {
    expect(acceptProblem(p, { from: '2026-12-15', to: '2026-12-18' }, '2026-11-30', R)).toBeNull();
    // `effectiveSpan` ya movió el primer día a hoy y quedó después del último.
    expect(acceptProblem(p, { from: '2026-12-02', to: '2026-11-30' }, '2026-12-02', R)).toBe('Esas fechas ya pasaron.');
    expect(acceptProblem(p, { from: '2026-12-24', to: '2026-12-30' }, '2026-12-24', R)).toBe('Ese paquete ya venció.');
    expect(acceptProblem(p, { from: '2026-12-15', to: '2026-12-20' }, '2026-11-30', R)).toBe('Con esta pausa pasaría de 15 días.');
    expect(acceptProblem(p, { from: '2026-12-09', to: '2026-12-12' }, '2026-11-30', R)).toBe('Esas fechas se cruzan con otra pausa de este paquete.');
  });
});
```

Run: `P test tests/booking-freeze-list.test.ts tests/booking-decide.test.ts`
Expected: FAIL («Cannot find module '@/lib/booking/freeze-list'»; `acceptProblem` no se exporta).

- [ ] **Step 2: Lo que revisa aceptar, en un solo lugar.** En `src/lib/booking/decide.ts`, después de `freezeProblem`:

```ts
/**
 * Regla 8, al aceptar: por qué ya no se puede aceptar esta pausa, o null. `span` es `effectiveSpan` (desde hoy si ya
 * empezó). La usan `resolveFreeze`, que la vuelve a revisar con la alumna bloqueada, y el panel, para decirlo antes.
 */
export function acceptProblem(
  pkg: Pick<PackageView, 'expiresOn' | 'pauses'>,
  span: { from: string; to: string },
  today: string,
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (span.to < today) return 'Esas fechas ya pasaron.';
  if (span.from > pkg.expiresOn) return 'Ese paquete ya venció.';
  if (pausedDays(pkg) + spanDays(span.from, span.to) > rules.pausaDiasMax) return `Con esta pausa pasaría de ${rules.pausaDiasMax} días.`;
  if (pkg.pauses.some((x) => x.from <= span.to && span.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  return null;
}
```

En `resolveFreeze` (`src/lib/booking/freeze.ts`), las cuatro revisiones que siguen a `// Se revisa otra vez lo que pudo cambiar desde que la pidió.` (`span.to < today`, `span.from > pkg.expiresOn`, el tope de días y el cruce) se reemplazan por:

```ts
    // Se revisa otra vez lo que pudo cambiar desde que la pidió (lo mismo que ve el panel: `acceptProblem`).
    const problem = acceptProblem(pkg, span, today, rules);
    if (problem) throw new UserFacingError(problem);
    const days = spanDays(span.from, span.to);
```

y `acceptProblem` se suma a su importación de `./decide`. El orden y los textos son los de antes: `tests/booking-freeze.test.ts` no cambia y tiene que seguir pasando.

- [ ] **Step 2b: La lista.** Crear `src/lib/booking/freeze-list.ts`:

```ts
import { and, asc, eq, gt, gte, inArray, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, freezeRequest, student, studentPackage } from '@/db/schema';
import { acceptProblem, pausedDays, spanDays } from './decide';
import { effectiveSpan, type FreezeReason } from './freeze';
import { getBookingRules } from './rules';
import { addDays, studioDate } from './time';

export const FREEZE_STATUSES = ['en_revision', 'aceptada', 'no_aceptada', 'retirada'] as const;
export type FreezeStatus = (typeof FREEZE_STATUSES)[number];

/**
 * Una solicitud de pausa como la necesita el panel para contestarla (2B). No lee `student_health`; el motivo y su
 * texto pueden traer algo de salud: el panel no los escribe en la bitácora ni en el registro.
 */
export type FreezeForTeam = {
  id: string;
  status: FreezeStatus;
  reason: FreezeReason;
  /** Con «Otro», lo que escribió (lectura 16); si no, null. */
  reasonNote: string | null;
  createdAt: Date;
  student: { id: string; name: string; lastName: string; phone: string | null };
  package: { id: string; name: string; startsOn: string; expiresOn: string };
  /** Las fechas que pidió. */
  from: string;
  to: string;
  dias: number;
  /** Días de pausa ya aceptados en ese paquete, y los que le quedan. */
  diasUsados: number;
  diasQuedan: number;
  teamNote: string | null;
  decidedAt: Date | null;
  /**
   * Lo que pasaría si se acepta ahora (`resolveFreeze`): si ya empezó, cuenta desde hoy; cuántas reservas de ese
   * paquete regresan. null si ya no está en revisión o si ya no se puede aceptar (`noSePuede`).
   */
  alAceptar: { from: string; to: string; dias: number; venceria: string; regresan: number } | null;
  /** Por qué ya no se puede aceptar, con el texto que daría `resolveFreeze` (`acceptProblem`). Solo en revisión; si no, null. */
  noSePuede: string | null;
};

/** Las solicitudes de pausa, de la más vieja a la más nueva. Por omisión, las que esperan respuesta. */
export async function listFreezeRequests(db: DbOrTx, now: Date, opts: { status?: FreezeStatus[] } = {}): Promise<FreezeForTeam[]> {
  const status = opts.status ?? ['en_revision'];
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const rows = await db
    .select({
      r: freezeRequest,
      s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone },
      p: { id: studentPackage.id, name: studentPackage.name, startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn },
    })
    .from(freezeRequest)
    .innerJoin(student, eq(student.id, freezeRequest.studentId))
    .innerJoin(studentPackage, eq(studentPackage.id, freezeRequest.packageId))
    .where(inArray(freezeRequest.status, status))
    .orderBy(asc(freezeRequest.createdAt));
  if (rows.length === 0) return [];
  const accepted = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.packageId, [...new Set(rows.map((x) => x.p.id))]), eq(freezeRequest.status, 'aceptada')));

  const out: FreezeForTeam[] = [];
  for (const { r, s, p } of rows) {
    const pauses = accepted.filter((a) => a.packageId === p.id).map(({ from, to }) => ({ from, to }));
    const diasUsados = pausedDays({ pauses });
    let alAceptar: FreezeForTeam['alAceptar'] = null;
    let noSePuede: string | null = null;
    if (r.status === 'en_revision') {
      const span = effectiveSpan(r, today);
      noSePuede = acceptProblem({ expiresOn: p.expiresOn, pauses }, span, today, rules);
      if (!noSePuede) {
        const dias = spanDays(span.from, span.to);
        const [{ n }] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(booking)
          .innerJoin(classSession, eq(classSession.id, booking.classId))
          .where(
            and(
              eq(booking.packageId, p.id),
              eq(booking.status, 'reservada'),
              gte(classSession.localDate, span.from),
              lte(classSession.localDate, span.to),
              gt(classSession.startsAt, now),
            ),
          );
        alAceptar = { ...span, dias, venceria: addDays(p.expiresOn, dias), regresan: n };
      }
    }
    out.push({
      id: r.id,
      status: r.status as FreezeStatus,
      reason: r.reason as FreezeReason,
      reasonNote: r.reasonNote,
      createdAt: r.createdAt,
      student: s,
      package: p,
      from: r.fromDate,
      to: r.toDate,
      dias: spanDays(r.fromDate, r.toDate),
      diasUsados,
      diasQuedan: Math.max(0, rules.pausaDiasMax - diasUsados),
      teamNote: r.teamNote,
      decidedAt: r.decidedAt,
      alAceptar,
      noSePuede,
    });
  }
  return out;
}

/** Cuántas esperan respuesta («pausas por contestar» en Inicio del panel). */
export async function countPendingFreezes(db: DbOrTx): Promise<number> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(freezeRequest).where(eq(freezeRequest.status, 'en_revision'));
  return n;
}
```

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/booking-freeze-list.test.ts tests/booking-decide.test.ts tests/booking-freeze.test.ts tests/alumna-congelar.test.ts`
Expected: PASS (las de `booking-freeze` sin cambiar nada: mismos textos y mismo orden).

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/booking/decide.ts src/lib/booking/freeze.ts src/lib/booking/freeze-list.ts tests/booking-freeze-list.test.ts tests/booking-decide.test.ts
git commit -m "Pausas para el panel: la lista con lo que hace falta para contestar, si todavía se puede aceptar (la misma revisión que resolveFreeze) y cuántas esperan respuesta"
```

---

### Task 8: Las acciones de la alumna, y cambiar de lugar desde la app

Cancelar y cambiar de lugar (regla 5) desde la app, y las acciones de servidor de todo el paquete. Siempre por la alumna de la sesión.

**Files:**
- Create: `src/lib/alumna/tu-clase.ts`
- Create: `src/app/alumna/_acciones/mis-clases.ts`
- Test: `tests/alumna-tu-clase.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-tu-clase.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement } from '@/db/schema';
import { cambiarLugar, cancelar } from '@/lib/alumna/tu-clase';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
let reserva: string;
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  // Le toca el reformer 3 (el del centro).
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).bookingId;
});

describe('cancelar desde la app', () => {
  it('a tiempo, la clase regresa', async () => {
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:00'))).toEqual({ kind: 'a_tiempo' });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('tarde, la clase se pierde una sola vez aunque toque dos veces', async () => {
    const tarde = at('2026-11-25', '15:00');
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'tarde' }, tarde)).toEqual({ kind: 'tarde' });
    await expect(cancelar(db, sofia, { bookingId: reserva, expected: 'tarde' }, tarde)).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(2);
  });

  it('si se hizo tarde mientras leía, no cancela y se le vuelve a preguntar', async () => {
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:01'))).toEqual({ kind: 'ya_es_tarde' });
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('solo lo suyo, y con datos que tengan sentido', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cancelar(db, mariana, { bookingId: reserva, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cancelar(db, sofia, { bookingId: reserva, expected: 'ya' }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    await expect(cancelar(db, sofia, { expected: 'a_tiempo' }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    expect(await statusOf(reserva)).toBe('reservada');
  });
});

describe('cambiar de lugar desde la app', () => {
  it('cambia al que eligió, sin tocar el saldo', async () => {
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).toEqual({ kind: 'hecho', reformerNumber: 1 });
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si alguien lo tomó, se queda con el suyo', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: studio.reformers[0].id }, NOW);
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).toEqual({ kind: 'tomado' });
    expect((await db.select().from(booking).where(eq(booking.id, reserva)))[0].reformerId).toBe(studio.reformers[2].id);
  });

  it('hasta que empieza la clase, aunque ya sea tarde para cancelar', async () => {
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[4].id }, at('2026-11-25', '17:00'))).toEqual({ kind: 'hecho', reformerNumber: 5 });
    await expect(cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
  });

  it('solo lo suyo', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cambiarLugar(db, mariana, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarLugar(db, sofia, { bookingId: reserva }, NOW)).rejects.toBeInstanceOf(UserFacingError);
  });
});
```

Run: `P test tests/alumna-tu-clase.test.ts`
Expected: FAIL («Cannot find module '@/lib/alumna/tu-clase'»).

- [ ] **Step 2: Cancelar y cambiar de lugar.** Crear `src/lib/alumna/tu-clase.ts`:

```ts
import { z } from 'zod';
import type { Db } from '@/db';
import { CancelChangedError, cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { PlaceTakenError } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';

const alumna = (id: string) => ({ kind: 'alumna', id }) as const;

const cancelarSchema = z.object({
  bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
  expected: z.enum(['a_tiempo', 'tarde'], { error: 'Vuelve a intentarlo.' }),
});
const lugarSchema = z.object({
  bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
  reformerId: z.string({ error: 'Elige un lugar.' }).min(1, 'Elige un lugar.'),
});

/** `ya_es_tarde`: se le preguntó «a tiempo» y ya no lo es; la pantalla le vuelve a preguntar (lectura 1). */
export type CancelarResult = { kind: 'a_tiempo' | 'tarde' } | { kind: 'ya_es_tarde' };

/** «Sí, cancelar» o «Sí, cancelarla». `expected` es lo que le preguntó la ventana. */
export async function cancelar(db: Db, studentId: string, raw: unknown, now: Date): Promise<CancelarResult> {
  const input = parseInput(cancelarSchema, raw);
  try {
    return await cancelBooking(db, alumna(studentId), { studentId, bookingId: input.bookingId, expected: input.expected }, now);
  } catch (err) {
    if (err instanceof CancelChangedError) return { kind: 'ya_es_tarde' };
    throw err;
  }
}

/** `tomado`: alguien le ganó ese reformer; se queda con el suyo y la pantalla trae el salón de nuevo. */
export type CambiarLugarResult = { kind: 'hecho'; reformerNumber: number } | { kind: 'tomado' };

/** «Cambiar al lugar N». Hasta que empieza la clase (regla 5), sin tocar el saldo. */
export async function cambiarLugar(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarLugarResult> {
  const input = parseInput(lugarSchema, raw);
  try {
    const r = await changeReformer(db, alumna(studentId), { studentId, bookingId: input.bookingId, reformerId: input.reformerId }, now);
    return { kind: 'hecho', reformerNumber: r.reformerNumber };
  } catch (err) {
    if (err instanceof PlaceTakenError) return { kind: 'tomado' };
    throw err;
  }
}
```

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/alumna-tu-clase.test.ts`
Expected: PASS.

- [ ] **Step 4: Las acciones.** Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/refresh.md`. Crear `src/app/alumna/_acciones/mis-clases.ts`:

```ts
'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { entendidoPausa, pedirPausa, retirarPausa } from '@/lib/alumna/congelar';
import { markGoalSeen } from '@/lib/alumna/metas';
import { cambiarLugar, cancelar, type CambiarLugarResult, type CancelarResult } from '@/lib/alumna/tu-clase';

/*
 * Las acciones de Mis clases, Tu camino y congelar. Siempre por la alumna de la sesión (runAlumnaAction):
 * ninguna recibe el id de la alumna. Toda acción que cambia lo que se ve en Mis clases o en el armazón (el saldo del
 * menú de computadora) llama `refresh()`, que vuelve a pedir la pantalla y el armazón (lectura 20).
 */

/** Cancelar (con lo que le preguntó la ventana). */
export async function cancelarAction(raw: unknown): Promise<ActionResult<CancelarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cancelar(db, alumna.id, raw, new Date());
    if (r.kind !== 'ya_es_tarde') refresh();
    return r;
  });
}

/** Cambiar de lugar en la misma clase. */
export async function cambiarLugarAction(raw: unknown): Promise<ActionResult<CambiarLugarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cambiarLugar(db, alumna.id, raw, new Date());
    if (r.kind === 'hecho') refresh();
    return r;
  });
}

/**
 * «Enviar solicitud» de pausa. `sensitive`: el texto de «Otro» puede traer algo de salud (lectura 16) y un error de
 * la base trae en su mensaje los valores de la consulta; así al registro solo va el tipo de error (revisión C1).
 */
export async function pedirPausaAction(raw: unknown): Promise<ActionResult<{ requestId: string; days: number; newExpiry: string }>> {
  return runAlumnaAction(
    async (alumna) => {
      const r = await pedirPausa(db, alumna.id, raw, new Date());
      refresh();
      return r;
    },
    { sensitive: true },
  );
}

/** «Retirar solicitud». */
export async function retirarPausaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await retirarPausa(db, alumna.id, raw, new Date());
    refresh();
    return undefined;
  });
}

/** «Entendido» en «No se pudo». */
export async function entendidoPausaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await entendidoPausa(db, alumna.id, raw, new Date());
    refresh();
    return undefined;
  });
}

/** «Seguir» en la meta lograda, o cerrar su ventana de cualquier forma (tarea 15). Sin `refresh()`: la ventana se cierra sola. */
export async function metaVistaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await markGoalSeen(db, alumna.id, raw);
    return undefined;
  });
}
```

Si `refresh` no existe con ese nombre en la versión de Next del repo, usar lo que diga su guía y anotarlo en el commit (el 2c usa el mismo).

- [ ] **Step 5: Revisar que todo pase por la sesión.**

Run: `P test tests/write-guard.test.ts tests/alumna-tu-clase.test.ts`
Expected: PASS (todas las acciones de `app/alumna` pasan por `runAlumnaAction` y solo importan el tipo de `@/lib/action-result`).

Revisar a mano que `pedirPausaAction` lleve `{ sensitive: true }`: `grep -n "sensitive" src/app/alumna/_acciones/mis-clases.ts` da una línea.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/alumna/tu-clase.ts src/app/alumna/_acciones/mis-clases.ts tests/alumna-tu-clase.test.ts
git commit -m "Mis clases: cancelar y cambiar de lugar desde la app, y las acciones de servidor del 2d"
```

---

### Task 9: Con Postgres real

Spec, sección 9: lo que solo se ve con dos conexiones de verdad. PGlite tiene una sola conexión: ahí no se pueden encimar dos operaciones.

**Files:**
- Create: `tests/pg/overlap.ts`
- Modify: `tests/pg/booking.pg.test.ts` (usa `overlap.ts`)
- Create: `tests/pg/mis-clases.pg.test.ts`

- [ ] **Step 1: El ayudante, en un solo lugar.** Crear `tests/pg/overlap.ts` con lo que hoy vive dentro de `tests/pg/booking.pg.test.ts` (líneas de `sleep`, `lockWaiters`, `overlap`, `holdClass`, `holdStudent` y `reason`), sin cambiar cómo funcionan:

```ts
import { eq, sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { classSession, student } from '@/db/schema';
import type { RealPostgres } from './helpers';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Encimar operaciones de verdad en Postgres real. `getCtx` porque el Postgres se levanta en `beforeAll`. */
export function overlapTools(getCtx: () => RealPostgres) {
  /** Espera a que haya al menos `n` operaciones detenidas por un candado en Postgres. */
  async function lockWaiters(n: number) {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const r = await getCtx().db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`);
      if ((r.rows[0] as { n: number }).n >= n) return;
      if (Date.now() > deadline) throw new Error('Las operaciones no llegaron a esperar el candado');
      await sleep(25);
    }
  }

  /**
   * Obliga a que las operaciones se encimen de verdad: otra conexión toma el candado (`hold`), se lanzan todas,
   * se espera a que cada una esté detenida por un candado en Postgres y solo entonces se suelta.
   * Con `inOrder`, cada operación se lanza cuando la anterior ya está detenida: Postgres las deja pasar en ese orden.
   */
  async function overlap<T>(hold: (tx: Tx) => Promise<unknown>, ops: (() => Promise<T>)[], opts: { inOrder?: boolean } = {}) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const holding = new Promise<void>((r) => (held = r));
    const holder = getCtx()
      .newDb()
      .transaction(async (tx) => {
        await hold(tx);
        held();
        await gate;
      });
    await holding;
    const runs: Promise<PromiseSettledResult<T>>[] = [];
    const launch = (op: () => Promise<T>) =>
      runs.push(
        op().then(
          (value) => ({ status: 'fulfilled', value }) as const,
          (reason: unknown) => ({ status: 'rejected', reason }) as const,
        ),
      );
    try {
      if (opts.inOrder) {
        for (const [i, op] of ops.entries()) {
          launch(op);
          await lockWaiters(i + 1);
        }
      } else {
        ops.forEach(launch);
        await lockWaiters(ops.length);
      }
    } finally {
      release();
      await holder;
    }
    return Promise.all(runs);
  }

  return { lockWaiters, overlap };
}

export const holdClass = (classId: string) => (tx: Tx) => tx.select({ id: classSession.id }).from(classSession).where(eq(classSession.id, classId)).for('update');
export const holdStudent = (studentId: string) => (tx: Tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, studentId)).for('update');
export const reason = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? r.reason : null);
```

En `tests/pg/booking.pg.test.ts`: borrar sus copias de `sleep`, `lockWaiters`, `overlap`, `holdClass`, `holdStudent` y `reason` (se queda `holdEntries`, que solo usa ese archivo), importar `import { holdClass, holdStudent, overlapTools, reason } from './overlap';` y, después de `afterAll(...)`, poner `const { overlap } = overlapTools(() => ctx);`. Quitar de sus importaciones lo que ya no use (`lint` lo marca).

Run: `P test:pg tests/pg/booking.pg.test.ts`
Expected: PASS, igual que antes (es solo mover).

- [ ] **Step 2: Las pruebas nuevas.** Crear `tests/pg/mis-clases.pg.test.ts`:

```ts
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, classSession, creditMovement, freezeRequest, studentPackage } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { ClassFullError, HOLDING, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const HOUR = 3_600_000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const message = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;

/** Cada clase en su propia hora (un solo salón: no hay dos clases en pie a la misma hora), del 24 al 29 de noviembre. */
let slot = 0;
const nextClass = () => {
  const i = slot++;
  return makeClass(ctx.db, studio, `2026-11-${24 + Math.floor(i / 12)}`, `${String(7 + (i % 12)).padStart(2, '0')}:00`);
};
const startOf = async (classId: string) => (await ctx.db.select({ s: classSession.startsAt }).from(classSession).where(eq(classSession.id, classId)))[0].s;

async function withPackage(name: string) {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  return { id, pkg };
}

describe('Mis clases, con Postgres real', () => {
  it('«Sí, cancelarla» tocado dos veces a la vez, ya tarde: la clase se pierde una sola vez', async () => {
    const cls = await nextClass();
    const a = await withPackage('A1');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const tarde = new Date((await startOf(cls)).getTime() - 3 * HOUR);
    const r = await overlap(holdClass(cls), [
      () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'tarde' }, tarde),
      () => cancelBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'tarde' }, tarde),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(message(r.find((x) => x.status === 'rejected')!)).toBe('Esta reserva ya está cancelada.');
    const moves = await ctx.db.select().from(creditMovement).where(eq(creditMovement.bookingId, b.bookingId));
    expect(moves.map((m) => m.reason).sort()).toEqual(['cancelacion_tarde', 'reserva']);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('«Sí, cancelar» tocado dos veces a la vez, a tiempo: la clase regresa una sola vez', async () => {
    const cls = await nextClass();
    const a = await withPackage('A2');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const r = await overlap(holdClass(cls), [
      () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'a_tiempo' }, NOW),
      () => cancelBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'a_tiempo' }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const moves = await ctx.db.select().from(creditMovement).where(eq(creditMovement.bookingId, b.bookingId));
    expect(moves.map((m) => m.reason).sort()).toEqual(['cancelacion', 'reserva']);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('cancelar y cambiar de clase la misma reserva a la vez: gana una, y el saldo cuadra', async () => {
    const from = await nextClass();
    const to = await nextClass();
    const a = await withPackage('A3');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: from }, NOW);
    // Cancelar llega primero: ya tiene la clase bloqueada y espera a la alumna; cambiar espera esa clase.
    const r = await overlap(
      holdStudent(a.id),
      [
        () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId }, NOW),
        () => moveBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, toClassId: to }, NOW),
      ],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(message(r[1])).toBe('Esta reserva ya está cancelada.');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), inArray(booking.status, HOLDING)));
    expect(live).toEqual([]);
  });

  it('cambiar de clase mientras otra toma el último lugar de la nueva: se queda con la que tenía', async () => {
    const from = await nextClass();
    const to = await nextClass();
    const a = await withPackage('A4');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: from }, NOW);
    for (let i = 1; i <= 4; i++) {
      const f = await withPackage(`Llena ${i}`);
      await book(ctx.db, alumna(f.id), { studentId: f.id, classId: to }, NOW);
    }
    const otra = await withPackage('B4');
    const r = await overlap(
      holdClass(to),
      [
        () => book(ctx.db, alumna(otra.id), { studentId: otra.id, classId: to }, NOW),
        () => moveBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, toClassId: to }, NOW),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toBeInstanceOf(ClassFullError);
    const [old] = await ctx.db.select().from(booking).where(eq(booking.id, b.bookingId));
    expect(old.status).toBe('reservada');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
    const enLaNueva = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.classId, to)));
    expect(enLaNueva).toEqual([]);
  });

  it('cambiar de lugar mientras otra reserva ese mismo reformer: uno solo lo tiene', async () => {
    const cls = await nextClass();
    const a = await withPackage('A5');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls, reformerId: studio.reformers[2].id }, NOW);
    const otra = await withPackage('B5');
    const want = studio.reformers[4].id;
    const r = await overlap(holdClass(cls), [
      () => changeReformer(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, reformerId: want }, NOW),
      () => book(ctx.newDb(), alumna(otra.id), { studentId: otra.id, classId: cls, reformerId: want }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(PlaceTakenError);
    const en5 = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.reformerId, want), inArray(booking.status, HOLDING)));
    expect(en5).toHaveLength(1);
    // La alumna sigue con un solo lugar en esa clase.
    const suyas = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.studentId, a.id), inArray(booking.status, HOLDING)));
    expect(suyas).toHaveLength(1);
  });

  it('dos solicitudes de pausa del mismo paquete a la vez: queda una en revisión', async () => {
    const a = await withPackage('A6');
    const pedir = (db: typeof ctx.db, fromDate: string, toDate: string) => requestFreeze(db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate, toDate, reason: 'viaje' }, NOW);
    const r = await overlap(holdStudent(a.id), [() => pedir(ctx.db, '2026-12-01', '2026-12-03'), () => pedir(ctx.newDb(), '2026-12-05', '2026-12-06')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(message(r.find((x) => x.status === 'rejected')!)).toBe('Ya tienes una solicitud en revisión.');
    const open = await ctx.db
      .select()
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, a.pkg), eq(freezeRequest.status, 'en_revision')));
    expect(open).toHaveLength(1);
  });

  it('retirar mientras el equipo la acepta: gana la primera, la otra se entera', async () => {
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    const pedir = (who: { id: string; pkg: string }) => requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: '2026-12-01', toDate: '2026-12-03', reason: 'viaje' }, NOW);

    // El equipo primero.
    const a = await withPackage('A7');
    const ra = await pedir(a);
    const r1 = await overlap(
      holdStudent(a.id),
      [
        () => resolveFreeze(ctx.db, SISTEMA, { requestId: ra.requestId, accept: true }, NOW),
        () => withdrawFreeze(ctx.newDb(), alumna(a.id), { studentId: a.id, requestId: ra.requestId }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1[0].status).toBe('fulfilled');
    expect(message(r1[1])).toBe('Esa solicitud ya no está en revisión.');
    expect(await vencimiento(a.pkg)).toBe('2026-12-26');

    // Ella primero.
    const b = await withPackage('B7');
    const rb = await pedir(b);
    const r2 = await overlap(
      holdStudent(b.id),
      [
        () => withdrawFreeze(ctx.db, alumna(b.id), { studentId: b.id, requestId: rb.requestId }, NOW),
        () => resolveFreeze(ctx.newDb(), SISTEMA, { requestId: rb.requestId, accept: true }, NOW),
      ],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('Esa solicitud ya no está en revisión.');
    expect(await vencimiento(b.pkg)).toBe('2026-12-23');
  });

  it('cancelar mientras el equipo acepta la pausa que incluye esa clase: la clase regresa una sola vez', async () => {
    const movimientos = async (bookingId: string) =>
      (await ctx.db.select({ r: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.bookingId, bookingId))).map((m) => m.r).sort();
    /** Una alumna con una clase reservada y una pausa en revisión que la incluye (solo ese día). */
    const preparar = async (name: string) => {
      const cls = await nextClass();
      const [{ date }] = await ctx.db.select({ date: classSession.localDate }).from(classSession).where(eq(classSession.id, cls));
      const who = await withPackage(name);
      const b = await book(ctx.db, alumna(who.id), { studentId: who.id, classId: cls }, NOW);
      const req = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: date, toDate: date, reason: 'viaje' }, NOW);
      return { who, b, req };
    };

    // Cancelar primero: ya tiene la clase y espera a la alumna; aceptar espera esa clase. Al aceptar ya no hay nada que regresar.
    const a = await preparar('A8');
    const r1 = await overlap(
      holdStudent(a.who.id),
      [
        () => cancelBooking(ctx.db, alumna(a.who.id), { studentId: a.who.id, bookingId: a.b.bookingId }, NOW),
        () => resolveFreeze(ctx.newDb(), SISTEMA, { requestId: a.req.requestId, accept: true }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await movimientos(a.b.bookingId)).toEqual(['cancelacion', 'reserva']);
    expect(await balanceOf(ctx.db, a.who.pkg)).toBe(12);

    // Aceptar primero: ya tiene la clase y espera a la alumna; cancelar espera esa clase y la encuentra cancelada.
    const b = await preparar('B8');
    const r2 = await overlap(
      holdStudent(b.who.id),
      [
        () => resolveFreeze(ctx.db, SISTEMA, { requestId: b.req.requestId, accept: true }, NOW),
        () => cancelBooking(ctx.newDb(), alumna(b.who.id), { studentId: b.who.id, bookingId: b.b.bookingId }, NOW),
      ],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('Esta reserva ya está cancelada.');
    expect(await movimientos(b.b.bookingId)).toEqual(['pausa', 'reserva']);
    expect(await balanceOf(ctx.db, b.who.pkg)).toBe(12);
  });
});
```

- [ ] **Step 3: Correrlas.**

Run: `P test:pg`
Expected: PASS (todas: las de antes y las nuevas). Si una de `inOrder` sale al revés, revisar primero que la operación de la izquierda de verdad se detenga en el candado esperado (los comentarios dicen cuál); no cambiar la regla para que pase.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add tests/pg/overlap.ts tests/pg/booking.pg.test.ts tests/pg/mis-clases.pg.test.ts
git commit -m "Mis clases con Postgres real: tocar dos veces, cancelar y cambiar a la vez, lugar ganado, dos solicitudes, retirar mientras se acepta y cancelar mientras se acepta la pausa"
```

---

### Task 10: Revisión del servidor

- [ ] **Step 1: Todo en verde.**

Run: `P test`, `P test:pg`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS y sin errores.

- [ ] **Step 2: Revisión aparte.** Un agente aparte (Opus en high) revisa las tareas 1 a 9 contra este plan y contra la spec (reglas 4, 5, 8, 9 y 12; secciones 5, 8 y 9), y su calidad. Debe confirmar en particular:
  - ninguna función de `src/lib/alumna/` recibe el id de la alumna del navegador;
  - `mis-clases-textos.ts` y `pausa.ts` no importan nada de la base (`grep -n "@/db" src/lib/alumna/mis-clases-textos.ts src/lib/alumna/pausa.ts` no da nada);
  - cancelar tarde nunca pasa sin que se le haya preguntado tarde (lectura 1);
  - ninguna lectura enseña lo de otra alumna;
  - el texto de «Otro» no aparece en ningún `console.*`, bitácora, aviso, correo ni mensaje de error (`grep -rn "reasonNote" src` solo lo encuentra en `src/db/schema/booking.ts`, `freeze.ts`, `congelar.ts` y `freeze-list.ts`);
  - `pedirPausaAction` lleva `{ sensitive: true }`: si falla la base, el texto de «Otro» no llega al registro dentro del error (la búsqueda de arriba no lo ve, porque ahí el texto va en los valores de la consulta);
  - cada acción que cambia lo que se ve llama `refresh()` (lectura 20).
  Los arreglos los hace el mismo agente que implementó, hasta que la revisión pase.

- [ ] **Step 3: Anotar el avance.** Al principio de este plan, después de «Escrito el 2026-12-01…», agregar una sección «Avance de la ejecución» con la tabla de tareas 1 a 10, sus commits, y lo que haya cambiado respecto al texto. Commit:

```bash
git add docs/superpowers/plans/2026-12-01-reservas-2d-mis-clases.md
git commit -m "Plan del 2d: el servidor está listo (tareas 1 a 10)"
```

- [ ] **Step 4: Avisar al usuario** (ver «Puntos de aviso»): el servidor está listo; faltan cambiar de clase (C5) y las pantallas (Fable y el 2c). Preguntarle si quiere unir ya a `reservas-2`.

---

### Task 11: Cambiar de clase — **después de C5**

Regla 5: solo mientras cancelar todavía sea a tiempo, en un solo paso y sin usar otra clase. `moveBooking` ya hace la operación (2a) y ya está probada en las dos direcciones (`tests/booking-move.test.ts`, y la tarea 9 con Postgres real). Aquí: qué fechas le sirven en el horario mientras elige («Elige tu nueva clase») y la operación desde la app.

**Por qué espera a C5:** la pantalla es el Horario del 2c con el aviso «Elige tu nueva clase» encima (`HorarioConCuenta` con `overlay`) y Elegir lugar (`loadClase`). El servidor de esta tarea no importa nada del 2c; se hace aquí para que la tarea 14 lo encuentre listo y para que lo pruebe quien ya tiene el Horario delante.

**Files:**
- Modify: `src/lib/booking/decide.ts` (`fitsSamePackage`), `src/lib/booking/move.ts` (lo usa)
- Create: `src/lib/alumna/cambiar-clase.ts`
- Modify: `src/app/alumna/_acciones/mis-clases.ts` (`cambiarClaseAction`), `src/lib/alumna/mis-clases-textos.ts` (`cambioToast`)
- Test: `tests/booking-decide.test.ts` (agregar), `tests/alumna-cambiar-clase.test.ts`, `tests/alumna-mis-clases-textos.test.ts` (agregar)

- [ ] **Step 0: Confirmar C5.** En `..\..\RUTA-EJECUCION-2.md`, C5 marcado. Traer `reservas-2` (`git merge reservas-2`) y confirmar que existen `HorarioConCuenta` (con `overlay`) y `loadClase`: `grep -n "overlay" "src/app/alumna/(app)/horario-con-cuenta.tsx"` y `grep -n "export async function loadClase" src/lib/alumna/clase.ts`. Si no, detenerse y avisar.

- [ ] **Step 1: Pruebas que fallan.** En `tests/booking-decide.test.ts`, agregar `fitsSamePackage` a la importación de `@/lib/booking/decide` y:

```ts
describe('cambiar de clase: cabe en el mismo paquete (regla 5)', () => {
  it('dentro de su vigencia y fuera de sus pausas', () => {
    const a = pkg({ id: 'a', expiresOn: '2026-11-30', pauses: [{ from: '2026-11-25', to: '2026-11-26' }] });
    expect(fitsSamePackage([a], 'a', '2026-11-24', {}, R)).toBe(true);
    expect(fitsSamePackage([a], 'a', '2026-11-25', {}, R)).toBe(false);
    expect(fitsSamePackage([a], 'a', '2026-12-01', {}, R)).toBe(false);
    expect(fitsSamePackage([a], 'otro', '2026-11-24', {}, R)).toBe(false);
  });

  it('con saldo en cero también: no usa otra clase', () => {
    expect(fitsSamePackage([pkg({ id: 'a', balance: 0 })], 'a', '2026-11-24', {}, R)).toBe(true);
  });

  it('el Ilimitado, sin pasar del tope del día (sin contar la que deja)', () => {
    const i = pkg({ id: 'i', classes: null, balance: 0 });
    expect(fitsSamePackage([i], 'i', '2026-11-24', {}, R)).toBe(true);
    expect(fitsSamePackage([i], 'i', '2026-11-24', { i: 1 }, R)).toBe(false);
  });
});
```

Crear `tests/alumna-cambiar-clase.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { cambiarClase, loadCambio } from '@/lib/alumna/cambiar-clase';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/** Lunes 23 de noviembre: el horario va del 23 al 30. */
const NOW = at('2026-11-23', '10:00');
const SEMANA = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let from: string;
let reserva: string;
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  from = await makeClass(db, studio, '2026-11-25', '18:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: from }, NOW)).bookingId;
});

describe('qué fechas le sirven para cambiarse', () => {
  it('todo lo que ya se puede reservar y cabe en su paquete', async () => {
    expect(await loadCambio(db, sofia, reserva, NOW)).toEqual({
      bookingId: reserva,
      desde: { classId: from, date: '2026-11-25', time: '18:00', reformer: 3 },
      cerrado: null,
      fechas: SEMANA,
    });
  });

  it('sin los días de una pausa aceptada ni los que pasan de su vencimiento', async () => {
    const r = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, fromDate: '2026-11-27', toDate: '2026-11-28', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadCambio(db, sofia, reserva, NOW))?.fechas).toEqual(SEMANA.filter((d) => d !== '2026-11-27' && d !== '2026-11-28'));
    const ana = await makeStudent(db, 'Ana');
    // Vence el 26.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    expect((await loadCambio(db, ana, b.bookingId, NOW))?.fechas).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
  });

  it('con el Ilimitado, sin los días en que ya tiene otra clase (el de la que deja sí)', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: await makeClass(db, studio, '2026-11-26', '07:00') }, NOW);
    expect((await loadCambio(db, vero, b.bookingId, NOW))?.fechas).toEqual(SEMANA.filter((d) => d !== '2026-11-26'));
  });

  it('dentro de las 6 horas ya no se puede, y lo dice', async () => {
    expect((await loadCambio(db, sofia, reserva, at('2026-11-25', '12:01')))?.cerrado).toBe('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.');
  });

  it('una reserva que no es suya o que no existe, nada', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    expect(await loadCambio(db, mariana, reserva, NOW)).toBeNull();
    expect(await loadCambio(db, sofia, 'nada', NOW)).toBeNull();
  });
});

describe('cambiar de clase desde la app', () => {
  it('suelta una y toma la otra, sin usar otra clase', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    const r = await cambiarClase(db, sofia, { bookingId: reserva, toClassId: to }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', classId: to, date: '2026-11-26', time: '07:00' });
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si la nueva se llenó o le ganaron el lugar, se queda con la que tenía', async () => {
    const llena = await makeClass(db, studio, '2026-11-26', '07:00');
    await fillClass(db, llena, NOW);
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: llena }, NOW)).toEqual({ kind: 'tomado', llena: true });
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: otra }, NOW);
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: otra, reformerId: m.reformerId }, NOW)).toEqual({ kind: 'tomado', llena: false });
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('solo lo suyo, y con datos que tengan sentido', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cambiarClase(db, mariana, { bookingId: reserva, toClassId: to }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarClase(db, sofia, { bookingId: reserva }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    expect(await statusOf(reserva)).toBe('reservada');
  });
});
```

En `tests/alumna-mis-clases-textos.test.ts`, agregar `cambioToast` a la importación y:

```ts
describe('cambiar de clase', () => {
  it('el aviso de abajo', () => {
    expect(cambioToast({ date: '2026-11-23', time: '18:00', reformer: 3 }, '2026-11-23')).toBe('Listo: tu clase ahora es hoy a las 6:00 PM, lugar 3.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.');
    expect(cambioToast({ date: '2026-11-26', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es el jue 26 nov a las 7:00 AM, lugar 2.');
  });
});
```

Run: `P test tests/booking-decide.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL (`fitsSamePackage` no existe; no existe `@/lib/alumna/cambiar-clase`).

- [ ] **Step 2: Una sola regla de «cabe en el mismo paquete».** En `src/lib/booking/decide.ts`, después de `pickPackage`:

```ts
/**
 * Regla 5: ¿cabe en el mismo paquete una clase de esa fecha al cambiarse? Dentro de su vigencia y fuera de sus
 * pausas, aunque su saldo esté en cero (no usa otra clase). En el Ilimitado, sin pasar del tope del día, que es
 * por alumna: `usedThatDay` ya deja fuera la reserva que suelta.
 */
export function fitsSamePackage(packages: PackageView[], packageId: string, date: string, usedThatDay: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>): boolean {
  const pkg = packages.find((p) => p.id === packageId);
  return !!pkg && coversDate(pkg, date) && (pkg.classes !== null || unlimitedUsed(packages, usedThatDay) < rules.ilimitadoPorDia);
}
```

En `src/lib/booking/move.ts`, cambiar las líneas que calculan `fits` por:

```ts
      const packages = await loadPackages(tx, input.studentId);
      const pkg = packages.find((p) => p.id === old.packageId);
      const thatDay = await usedThatDay(tx, input.studentId, to.localDate, old.id);
      if (!pkg || !fitsSamePackage(packages, old.packageId, to.localDate, thatDay, rules)) throw new UserFacingError('Esa clase queda fuera de tu paquete. Elige otra fecha.');
```

y su importación de `./decide` queda `import { cancelKind, fitsSamePackage } from './decide';`.

Run: `P test tests/booking-move.test.ts tests/booking-decide.test.ts`
Expected: PASS (las de cambiar de clase no cambian).

- [ ] **Step 3: Implementar.** Crear `src/lib/alumna/cambiar-clase.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { ClassFullError, PlaceTakenError, loadPackages, usedThatDay } from '@/lib/booking/core';
import { cancelKind, fitsSamePackage } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { isUuid, parseInput } from '@/lib/validation';

/** Lo que necesita el horario con «Elige tu nueva clase» encima. */
export type Cambio = {
  bookingId: string;
  /** La clase que deja. */
  desde: { classId: string; date: string; time: string; reformer: number };
  /** Si ya no se puede cambiar, por qué (regla 5). */
  cerrado: string | null;
  /** Las fechas del horario (de hoy a hoy + `abreDias`) en que una clase cabe en el mismo paquete. */
  fechas: string[];
};

/** El cambio de una reserva suya en pie, o null si no es suya o ya no está en pie. */
export async function loadCambio(db: DbOrTx, studentId: string, bookingId: string, now: Date): Promise<Cambio | null> {
  if (!isUuid(bookingId)) return null;
  const [row] = await db
    .select({ classId: classSession.id, date: classSession.localDate, startsAt: classSession.startsAt, reformer: reformer.number, packageId: booking.packageId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada')));
  if (!row) return null;
  const rules = await getBookingRules(db);
  const desde = { classId: row.classId, date: row.date, time: studioTime(row.startsAt), reformer: row.reformer };
  const kind = cancelKind(row.startsAt, now, rules);
  if (kind !== 'a_tiempo') {
    const cerrado = kind === 'ya_empezo' ? 'Esta clase ya empezó.' : `Faltan menos de ${rules.cancelarHoras} horas para tu clase, así que ya no se puede cambiar.`;
    return { bookingId, desde, cerrado, fechas: [] };
  }
  const packages = await loadPackages(db, studentId);
  const today = studioDate(now);
  const fechas: string[] = [];
  for (let i = 0; i <= rules.abreDias; i++) {
    const date = addDays(today, i);
    if (fitsSamePackage(packages, row.packageId, date, await usedThatDay(db, studentId, date, bookingId), rules)) fechas.push(date);
  }
  return { bookingId, desde, cerrado: null, fechas };
}

const cambiarSchema = z.object({
  bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
  toClassId: z.string({ error: 'Elige tu nueva clase.' }).min(1, 'Elige tu nueva clase.'),
  reformerId: z.string().min(1).optional(),
});

/** `tomado`: la nueva se llenó (`llena`) o le ganaron ese reformer; se queda con la que tenía. */
export type CambiarClaseResult = { kind: 'hecho'; classId: string; date: string; time: string; reformerNumber: number } | { kind: 'tomado'; llena: boolean };

/** «Cambiar a esta clase · lugar N». Las reglas son las del 2a (`moveBooking`). */
export async function cambiarClase(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarClaseResult> {
  const input = parseInput(cambiarSchema, raw);
  try {
    const r = await moveBooking(db, { kind: 'alumna', id: studentId }, { studentId, ...input }, now);
    const [to] = await db.select({ date: classSession.localDate, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, input.toClassId));
    return { kind: 'hecho', classId: input.toClassId, date: to.date, time: studioTime(to.startsAt), reformerNumber: r.reformerNumber };
  } catch (err) {
    if (err instanceof ClassFullError) return { kind: 'tomado', llena: true };
    if (err instanceof PlaceTakenError) return { kind: 'tomado', llena: false };
    throw err;
  }
}
```

En `src/lib/alumna/mis-clases-textos.ts`, agregar `addDays` a la importación de `@/lib/booking/time` y:

```ts
/** El aviso de abajo al cambiar de clase: «Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.» */
export function cambioToast(c: { date: string; time: string; reformer: number }, today: string): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${lower(dayLabelShort(c.date))}`;
  return `Listo: tu clase ahora es ${cuando} a las ${timeLabel(c.time)}, lugar ${c.reformer}.`;
}
```

En `src/app/alumna/_acciones/mis-clases.ts`, importar `cambiarClase` y su tipo, y agregar:

```ts
/** Cambiar a otra clase. */
export async function cambiarClaseAction(raw: unknown): Promise<ActionResult<CambiarClaseResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cambiarClase(db, alumna.id, raw, new Date());
    if (r.kind === 'hecho') refresh();
    return r;
  });
}
```

- [ ] **Step 4: Correrlas y verlas pasar.**

Run: `P test tests/booking-decide.test.ts tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-mis-clases-textos.test.ts tests/write-guard.test.ts`
Expected: PASS.

Run: `P test:pg`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/decide.ts src/lib/booking/move.ts src/lib/alumna/cambiar-clase.ts src/lib/alumna/mis-clases-textos.ts src/app/alumna/_acciones/mis-clases.ts tests/booking-decide.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-mis-clases-textos.test.ts
git commit -m "Cambiar de clase desde la app: qué fechas le sirven y el cambio en un solo paso, sin perder su lugar si falla"
```

- [ ] **Step 6: Unir el servidor y marcar C6** (revisión C7). Con todo en verde (`P test`, `P test:pg`, `tsc` y lint), unir `reservas-2d` a `reservas-2` en local (si choca la migración, ver «Puntos de aviso»). Si el 2c ya está unido hasta su tarea 15, marcar **C6** en `..\..\RUTA-EJECUCION-2.md` con la fecha y el commit, y decirle al usuario que ya puede escribir el plan del 2e-espera (y programar su servidor y sus pantallas de la clase); su parte de Mis clases espera la tarea 12. Si el 2c todavía no llega, decírselo: C6 se marca cuando llegue.

---

## Pantallas — pendientes de Fable

**Ninguna de estas tareas se programa hasta que Fable entregue su dibujo con la línea de la web** (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, segunda pasada, la de cada paquete). Aquí no se inventa diseño: cada tarea dice qué pantalla es, de qué datos y acciones sale, qué estados tiene que cubrir, qué deja decidido la spec y qué pruebas lleva. Con el dibujo, quien ejecute escribe los pasos con código, como las tareas 10 a 14 del 2c (Sonnet en medium; revisión aparte con Opus en high), y los agrega aquí antes de empezar.

Las cinco usan piezas del 2c (`coachViews`, `SaldoCard`, `Salon`, `AModal`, `HorarioConCuenta`): necesitan el **2c unido (C5)**. Las pruebas de navegador usan el puerto 3100: **avisar al usuario antes de correrlas**.

Mientras no estén, `/mis-clases` da 404 (el 2c ya liga ahí desde «Ver mis clases»; el renglón de la barra y del menú ya existe en `NAV`).

### Task 12: Mis clases, sin clases reservadas y «Tu clase» — **pendiente de Fable**

- **Dirección:** `/mis-clases` (`src/app/alumna/(app)/mis-clases/page.tsx`, con `requireAlumna`).
- **Datos:** `loadMisClases` (tarea 6): `paquetes` (cada vigente con su saldo y su pausa; el primero es el que está usando), `sinPaquete` y `reglas`. `coachViews` del 2c para el nombre corto y la foto. Las tarjetas de paquete salen de `paquetes`, no de `loadSaldo`: sus números ya cuadran con el saldo del menú (lectura 6). «Tu clase» de cambiar de lugar usa `loadClase` del 2c (sus `seats`; el suyo es `mine`). Ojo: `loadClase` trae `closed: 'Ya tienes lugar en esta clase.'` y su reformer como ocupado. Aquí se ignora `closed` y el suyo se marca con `mine`: no es «ocupado», es «tu lugar».
- **Acciones:** `cambiarLugarAction` (con `tomado`, el salón de nuevo; el texto del prototipo es «Alguien acaba de tomar el lugar {x}. Te pasamos al {y}; puedes elegir otro.») y `lugarToast`.
- **Estados:** con próximas (la primera destacada en celular); sin clases reservadas (`vacio`: «Aún no tienes clases reservadas.» y «Ver el horario»); clase a tiempo, tarde («Faltan menos de 6 horas») y ya empezada (lectura 3); paquete normal, Ilimitado, **dos paquetes vigentes** (cómo se ven lo dibuja Fable), sin paquete con `sinPaquete: 'nunca'` («Todavía no tienes paquete ni clases reservadas.» y «Ver paquetes») y con `'vencido'` (el texto lo da Fable; no «Todavía no…»), y con cada estado de pausa (tarea 16 los dibuja); «Congelar» con `puedeCongelar`, también junto a «En pausa» o «No se pudo» (lectura 13); «Renovar» y «Comprar otro paquete» llevan a `/paquetes`; el resumen de Tu camino y «Ver mi camino».
- **Decidido por la spec y el usuario:** tarde se puede cambiar de lugar (lectura 4). En computadora, cada clase en su boleto, «Tu camino» abajo y sus paquetes a la derecha (lectura 6).
- **Referencia de contenido:** Mis clases de WAqhy… v11 y el renglón 14 de SQ1Ee… v7 (ya en la línea); «Tu clase» en `gestionar` (`cel2`) y el boleto de `misPc`; prototipos del 24 de noviembre para lo demás.
- **El 2e-espera** agrega después la lista de espera a esta pantalla.
- **Pruebas:** de navegador a 390 y 1440 px: ver sus próximas, cambiar de lugar (y el lugar ganado), y axe.

### Task 13: La ventana de cancelar — **pendiente de Fable**

- **Dónde:** ventana sobre Mis clases, en los dos anchos (spec: «La misma ventana»). Con `AModal` del 2c.
- **Datos y textos:** `cancelDialog(kind, startsAt, new Date(), reglas.cancelarHoras)` al abrirla, con `kind` calculado de `cambiaHasta` y `reglas` de `loadMisClases` (tarea 6); las horas se cuentan hacia abajo (lectura 19); `cancelToast` al terminar.
- **Acción:** `cancelarAction({ bookingId, expected })`. Con `ya_es_tarde`, la ventana cambia al texto de tarde y vuelve a preguntar (lectura 1). Con `a_tiempo` o `tarde`, se cierra, sale el aviso de abajo y la lista se actualiza.
- **Estados:** a tiempo, tarde, «se hizo tarde mientras leías», enviando, error.
- **Sin «Deshacer»** (decidido por el usuario el 2026-12-01, lectura 18): la ventana pregunta antes, y es lo que evita cancelar por error.
- **Pruebas:** de navegador: cancelar a tiempo (el saldo sube) y tarde (no sube), en los dos anchos; axe.

### Task 14: Cambiar a otra clase — **pendiente de Fable y después de C5**

- **Dónde:** el Horario del 2c con el aviso «Elige tu nueva clase» y «No cambiar» encima (`HorarioConCuenta` con `overlay`; spec: `/` con el aviso). Al tocar una clase, Elegir lugar del 2c con «Cambia tu clase.», «Cambiar a esta clase · lugar {n}» y «No usa otra clase de tu paquete».
- **Datos:** `loadCambio` (tarea 11): las clases de fechas que no están en `fechas` no se pueden elegir («Esa clase queda fuera de tu paquete.» es el texto del servidor); si `cerrado`, se dice y no se abre el horario. La clase que deja no se puede elegir.
- **Acción:** `cambiarClaseAction`; con `tomado`, Elegir lugar se vuelve a pintar con `loadClase` (si `llena`, «Esta clase está llena.»); con `hecho`, de regreso a Mis clases con `cambioToast`.
- **Sin «Deshacer»** (lectura 18): el cambio solo se hace al tocar «Cambiar a esta clase · lugar {n}», nunca al tocar la clase en el horario. Ese botón es un `AButton` con `loading` mientras corre la acción: un segundo toque que llegara diría «Esta reserva ya está cancelada.» aunque el cambio sí se hizo.
- **Pruebas:** de navegador: cambiar de clase de punta a punta y que no pierda su lugar si la nueva se llena; axe.

### Task 15: Tu camino, la lista y la meta lograda — **pendiente de Fable**

- **Direcciones:** `/mis-clases/camino` (`camino9`, `camino9-lista` en celular; `camino` en computadora). La meta lograda es una ventana que sale la siguiente vez que abre la app: en el layout `(app)`, `pendingGoal(db, alumna.id)`; si hay, se pinta la ventana encima de lo que esté viendo.
- **El layout de `(app)` es compartido** (revisión C5; es lo que pasó en la B1 del 2c). Ahí ya están `RefreshAlumnaSession` (2b), el saldo en `pass` y el `volver` de Entrar con `ALUMNA_PATH_HEADER` (2c), y el 2e pone la campana en `bell`. La ventana de la meta **se agrega sin quitar ni rehacer nada**: antes de escribir, leer el layout como esté y cambiar solo lo que la agrega. Las pruebas de navegador del 2b y del 2c que pasan por ese layout (`armazon`, `entrar`, `horario`, `reservar`) siguen pasando.
- **Si `pendingGoal` falla, la página sale sin la ventana** (corre en todas las pantallas):

  ```ts
  const meta = await pendingGoal(db, alumna.id).catch((err: unknown) => {
    console.error('[alumna] no se pudo leer la meta por celebrar:', errorSummary(err));
    return null;
  });
  ```

  (`errorSummary` de `@/lib/alumna/safe-log`, del 2b.)
- **Datos:** `loadCamino` (tarea 4), `horarioTexto`, `celebracionTexto`; el «falta» con `caminoTexto` del 2c (el mismo de la columna derecha).
- **Acción:** `metaVistaAction({ n })` al tocar «Seguir» **y al cerrar la ventana de cualquier otra forma** (✕, Escape, tocar afuera). Si no, como `refresh()` vuelve a pintar el layout (lectura 20), la meta saldría otra vez después de cancelar o de pedir una pausa. «Invitar a una amiga» es del 4: no se pinta.
- **Estados:** sin clases tomadas; con metas a medias; con todas logradas; lista abierta y cerrada; la meta 1 (texto por revisar con Fable) y una meta grande.
- **Decidido por la spec:** sin «Tu ritmo» (lectura 10); con reducir movimiento, sin papelitos.
- **Pruebas:** de lógica ya están; de navegador: el tablero con datos y que la meta salga una vez (abrir, «Seguir», volver a abrir: ya no sale; abrir, cerrar con Escape, volver a abrir: tampoco); axe.

### Task 16: Congela tu paquete y sus tres estados — **pendiente de Fable**

- **Direcciones:** `/congelar` (`congelar` y `cong-cal` en celular; panel al lado en computadora). Los estados van en Mis clases (`cong-rev`, `cong-ok`, `cong-no`).
- **Datos:** `loadCongelar` (tarea 3); el calendario usa `pausaPreview`, `ultimoDiaPosible` y `pausaResumen` en el navegador (son puros), con `diasQuedan`, `pauses` y `reservas` de cada paquete. `ultimoDiaPosible` solo mira los días que le quedan: si después de `from` hay otra pausa aceptada, `pausaPreview` lo dice al elegir el último día («Esas fechas se cruzan…»). Los estados salen de `pausa` de cada paquete de `MisClases.paquetes` (tarea 6), con `MOTIVOS` para «por viaje», y nombran sus clases con `reservas`: «…y tu clase del jueves 26 sigue reservada» (En revisión) y «Tu clase del jueves 26 regresó a tu paquete» (En pausa), como en el prototipo.
- **Acciones:** `pedirPausaAction` («Enviar solicitud»; al terminar, a Mis clases con «Solicitud enviada. Te avisamos en cuanto el equipo la revise.»), `retirarPausaAction` («Retirar solicitud»; «Retiraste tu solicitud. Tu paquete sigue igual.»), `entendidoPausaAction` («Entendido»). «Escríbenos» lleva a `/cuenta/escribenos` (2f).
- **Estados:** elegir fechas (primer día, último día, tope de días, una pausa que pasa del vencimiento), sin motivo, «Otro» sin texto y con texto, con clases que regresan y sin ellas, con varios paquetes vigentes (lectura 13), sin paquete vigente, ya en revisión, sin días; En revisión, En pausa (con el copo azul apagado chico en la esquina, spec sección 5) y No se pudo con y sin nota del equipo. «Congelar» junto a «En pausa» o «No se pudo» cuando le quedan días (lectura 13; en el prototipo el estado ocupaba el lugar del botón).
- **Decidido por el usuario (2026-12-01):** el calendario deja elegir el primer día hasta el día que vence y el último después (lectura 17; el tope lo da `ultimoDiaPosible`, no el vencimiento). «Otro» abre su campo con `OTRO_TEXTO` (lo que pide, la nota de salud y el tope de 140) y «Enviar solicitud» no se puede tocar con el campo vacío (lectura 16); «En revisión» enseña ese texto. Sin «Pausar mis avisos» (duda 4).
- **Pruebas:** de navegador: pedir y retirar una pausa de punta a punta, en los dos anchos (spec, sección 9); axe. Para «En pausa» y «No se pudo», datos preparados en `scripts/e2e-prepare.ts` (una solicitud aceptada o no por el sistema).

### Task 17: Pruebas de navegador, fidelidad, README, la spec y unir el 2d completo — **pendiente de Fable**

- [ ] Datos de prueba en `scripts/e2e-prepare.ts` (el del 2b y el 2c): una alumna con una clase a más de 6 horas y otra a menos, clases tomadas para Tu camino, una meta sin celebrar, dos paquetes vigentes, y solicitudes de pausa en cada estado. Las pruebas usan la hora real y el horario solo tiene clases de 8 a 10 y de 6 a 8: la clase «a menos de 6 horas» se crea a la hora de la corrida + 3 h, a una hora y minutos que no choquen con otra clase en pie (un solo salón: `class_session_start_idx`), y la de «más de 6 horas» se toma del horario de los días siguientes.
- [ ] Las pruebas de navegador de las tareas 12 a 16 en `tests/e2e/mis-clases.alumna.ts` y `tests/e2e/congelar.alumna.ts`, a 390 y 1440 px, con axe. **Avisar al usuario antes de correrlas.** Suman entradas con código: cuentan con el límite más alto que deja el 2c para el código fijo de pruebas; si salen 429, subir ese límite solo para pruebas (deuda del 2b).
- [ ] Fidelidad: cada pantalla lado a lado contra el dibujo de Fable que la reemplace (spec, sección 9), en los dos anchos. Las diferencias por accesibilidad o por la spec se anotan en el commit.
- [ ] README: lo que el 2d agrega (sin variables nuevas).
- [ ] Pasar a la spec las «Correcciones para la spec 2A» que el usuario haya aprobado.
- [ ] `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint` y las de navegador en verde.
- [ ] Unir a `reservas-2` en local (si choca la migración, ver «Puntos de aviso»). C6 ya se marcó con la tarea 11 (o se marca ahora si no se pudo entonces). Decirle al usuario que el 2d está completo y que el 2e-espera ya puede poner su parte en Mis clases.

## Pendientes que deja este paquete

Para los paquetes que siguen:

- **2e-espera:** agrega a `loadMisClases` sus lugares en la lista de espera (con la oferta y su reloj) y a Mis clases su parte (`espera-mis`, `espera-mis-libre`). Su plan y su servidor pueden empezar con C6 (2c hasta su tarea 15 y el servidor del 2d unidos); su parte de Mis clases, después de la tarea 12.
- **Panel (2B), además:** `noSePuede` de `listFreezeRequests` dice antes de tocar «Aceptar» por qué ya no se puede (mismo texto que `resolveFreeze`).
- **2e-avisos:** los avisos que ya escriben las reglas (`reserva_cambiada`, `pausa_aceptada`, `pausa_no_aceptada`, `meta`) salen por correo y app según la sección 7; la meta solo en la campana.
- **Panel (2B):** la pantalla de pausas con `listFreezeRequests` y `resolveFreeze`; «pausas por contestar» en Inicio con `countPendingFreezes`; el permiso de aceptar o no pausas.
- **2f:** «Escríbenos» desde «No se pudo».

Para Fable (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`):

- Las pantallas de las tareas 12 a 16 con la línea, en los dos anchos, con sus estados.
- «Tu clase» cuando ya es tarde, con «Cambiar de lugar» (lectura 4).
- El texto de la meta de la primera clase (`celebracionTexto` con `n = 1`).
- Los textos de cancelar y de la pausa con el Ilimitado («la clase regresa a tu paquete» quiere decir que se libera el día).
- Congelar con varios paquetes vigentes.
- Mis clases con dos paquetes vigentes, cada uno con su saldo y su estado de pausa (lectura 6), y el texto de «sin paquete» cuando se le venció (`sinPaquete: 'vencido'`).
- «Congelar» junto a «En pausa» o «No se pudo» (lectura 13).
- La ventana de la meta: se cierra con «Seguir», con ✕, con Escape o tocando afuera, y de cualquier forma ya no vuelve (tarea 15).
- La ventana de tarde cuenta las horas hacia abajo («Faltan 5 h», «Falta menos de 1 h»; lectura 19).

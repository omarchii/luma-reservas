# Reservas 2e-espera (la lista de espera): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la alumna se anote en una clase llena sin que le cueste, sepa que está en la lista, tome con un toque el lugar que se le libera (ahí se descuenta la clase, una sola vez) o lo suelte, y entienda cuando se le acabó el tiempo; y que cerca de la clase (o siempre, si el estudio lo elige) el lugar que se libera sea para todas, de quien lo reserve primero.

**Architecture:** Las reglas de la lista ya existen y están probadas desde el 2a (`src/lib/booking/waitlist.ts` y `offers.ts`): anotarse, ofrecer por turnos, vencer, tomar, soltar y cerrar la lista al empezar la clase; el reloj y los avisos (2e-avisos) también. Este paquete **cambia una sola regla**, decidida por el usuario el 2026-12-02: en lugar de no ofrecer nada en la última hora, el lugar que se libera ahí es **para todas** (se avisa a toda la lista y lo toma quien reserve primero), con el límite y un «sin turnos» editables desde el panel. Encima agrega una capa de lectura para las pantallas (`src/lib/alumna/espera.ts`), tres operaciones de la alumna, sus acciones de servidor, su parte en Mis clases y en el horario, y pruebas con Postgres real de lo que toca el saldo. **Sin migración.** Las pantallas van al final, en tareas aparte, pendientes de los dibujos de Fable.

**Tech Stack:** Next.js 16 (acciones de servidor, `refresh()` de `next/cache`), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`: «Decisiones del usuario» (lista de espera), secciones 1 («Lista de espera completa»), 2 («El reloj»), 3 (`waitlist_entry` y `reglasReservas`), 4 (regla 7, y las reglas 1, 2 y 10 que toca), 5 («Lista de espera»), 7 («Se liberó tu lugar» y «Se acabó el tiempo»), 9 (lo que se prueba), 10 (paquete 2e) y 11 (las dudas de la lista de espera). La regla 7 y la tabla de la sección 7 cambian («Correcciones para la spec 2A»).

**Escrito el 2026-12-02** en la rama `reservas-2e-espera` (worktree `luma\.worktrees\r-2e-espera`), salida de `reservas-2` en `b3ce1f3`: ya trae el 2a, el 2b, el 2c hasta su tarea 15, el servidor del 2d con la tarea 11, el 2f-cuenta y el servidor del 2e-avisos. **C6 cumplido** (`b3ce1f3`).

**Revisado el 2026-12-02 en agente aparte** (Opus en high; informe en `luma\research\revisiones\plan-2e-espera-2026-12-02.md`: nada bloqueaba, 5 que convenía arreglar y 10 menores) **y corregido el mismo día** con todo lo del informe y con lo que decidió el usuario al leerlo: el lugar que se libera cerca de la clase es para todas (lectura 17), anotarse se puede hasta que empieza la clase (lectura 18), quien se vuelve a anotar recibe el aviso para todas, ese aviso va a la app y por correo solo si no le llegó, y «No lo quiero» después de haber tomado el lugar en otro aparato se lo dice (lectura 7).

---

## Avance de la ejecución (2026-12-02)

Las tareas 1 a 9 (el servidor) están hechas en `reservas-2e-espera`, sobre `reservas-2` traída en `4493ad6` (`58ea0d8`, con las correcciones de diseño; no tocaban nada de este plan, así que la revisión de nombres de «Antes de empezar» salió sin cambios). Cada tarea la programó Opus en high y la revisó otro Opus en high aparte (contra el plan y después calidad); la tarea 9 tuvo además la revisión final de la rama. Sin migración. Las 10 a 13 esperan a Fable.

**Commits por tarea:**

| Tarea | Commits |
|---|---|
| 1 | `de071ca` |
| 2 | `7dc04f9`; arreglo de la revisión: `7e1981a` |
| 3 | `044508a` |
| 4 | `f8f989d`; dos pruebas más: `d8d7467` |
| 5 | `1de681e` |
| 6 | `09d4135`; dos pruebas más: `48ae758` |
| 7 | `1d6a708` |
| 8 | `9f8c2cb`; refuerzos y cuatro choques más: `f6c4681` |
| 9 | README `7e1c2ac`; arreglos de la revisión final: `c2ed66e`, `89a53de`; este avance |

**Lo que cambió respecto al plan:**

- T2: la tarea 2 ya sumó `'lugar_para_todas'` a la lista de «la tabla trae todos los tipos» de `tests/avisos-canales.test.ts` (el renglón nuevo de `CHANNELS` la rompía); la tarea 3 no lo repitió.
- T2 (`7e1981a`): **para todas, un aviso por cada lugar que se libera**. La revisión encontró que tres llamadores volvían a avisar a la fila sin liberar nada: cambiarse de reformer (`changeReformer`), reservar justo el reformer apartado (`book` y `move`) y la pausa de una clase donde solo esperaba (`resolveFreeze`). Quitar esas llamadas habría cambiado el 2a (por turnos sirven de reintento: le dieron un paquete, se le venció otra oferta, se sumó un reformer), así que:
  - `retryOffers` (nueva, `offers.ts`): por turnos es `offerFreePlaces`; para todas no hace nada. La usan esos llamadores cuando no se liberó nada.
  - `closeOwnEntries` devuelve el reformer que tenía apartado (o `null`), no `true`/`false`; `book` y `move` llaman `offerFreePlaces` solo si el apartado era otro.
  - `resolveFreeze` llama `offerFreePlaces` solo donde soltó una reserva o una oferta.
  - Por turnos todo queda como en el 2a, llamada por llamada.
- T4, T6 y T8: pruebas que el plan no traía, pedidas en las revisiones: anotarse otra vez después de «Se acabó el tiempo» y el segundo toque después de `sin_clase` (lectura 19); «No lo quiero» y «Tomar» cuando ya reservó por su cuenta; con Postgres real, «Tomar» contra la clase que cancela el estudio y contra `book` de la misma alumna en otro aparato, en las dos órdenes, y que el lugar para todas no se apartó.
- T9 (`c2ed66e`): **el aviso para todas respeta el cierre de reservas** (`cierraMinutos`). Con `cierraMinutos` mayor que 0, `offerFreePlaces` ya no avisa a la fila cuando la reserva está cerrada (`bookingWindow` distinto de `'abierta'`), y la vigencia de `lugar_para_todas` termina en `startsAt − cierraMinutos`. Por turnos no cambia (`acceptOffer` no mira la ventana, lectura 9). Con 0, el valor de arranque, todo es igual. Anotarse ya se cerraba con la reserva (`assertBookable`): la lectura 18 se lee «hasta que empieza la clase, o se cierra la reserva si el estudio pone `cierraMinutos`».
- T9 (`89a53de`): `ClassView.lista` es `null` en una clase que ya empezó (`state: 'paso'`), aunque el reloj aún no cierre la lista.

**Pruebas al cerrar el servidor:** Vitest 1894 (154 archivos), `test:pg` 32 (23 de antes y 9 de `tests/pg/espera.pg.test.ts`), `tsc` limpio, lint sin errores (los mismos 30 avisos). Sin pruebas de navegador: no hay pantalla.

**Lo que dejaron las revisiones, sin arreglar** (ninguno bloquea; los de pantalla van a las tareas 10 a 12):

- «Se acabó el tiempo» puede quedarse pegado: se le venció la oferta, reservó el lugar para todas sin volver a anotarse, canceló y la clase se volvió a llenar; ve «Se acabó el tiempo» en vez de «Esta clase está llena» (las dos llevan a anotarse). Arreglo, si se quiere, en la tarea 10: dar `tiempo` solo si no tiene una reserva suya en esa clase posterior al `updatedAt` de la fila.
- Tocar «Tomar mi lugar» después de salir en otro aparato, o con la fila aún esperando, contesta con error y no vuelve a pintar (lectura 16): la pieza del navegador (tarea 11) debe hacer `router.refresh()` o decirlo.
- Si `loadFilas` falla, cae toda la lectura de Mis clases (igual que `loadCamino` y `loadPausas`); aislarla, si se quiere, en la tarea 12. El aviso al abrir la app sí va en `try/catch` (lectura 13).
- `settleDueOffers` puede dejarle en la app a la propia alumna el aviso para todas del lugar que está tomando (caso pasajero; ya no sale al celular ni por correo porque la vigencia pide `esperando`).
- Dos lugares que se liberan con el mismo `now` dan un solo aviso para todas (la clave lleva la hora).
- El correo de respaldo para todas puede llegar cuando otra ya tomó el lugar («de quien lo reserve primero»).
- `reservaDeLaFila` busca la reserva `reservada`; después de la clase (`tomada`) un toque viejo contesta «fuera» o «Ya no estás en esa lista.». Inocuo.
- Sin prueba de `move` a una clase donde tenía una oferta, quedándose con ese mismo reformer en modo para todas (`book` sí la tiene).

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2e-espera`, rama `reservas-2e-espera`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo («Lista de espera: …»);
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B reservas-2..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar una página, un layout o una acción, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las de este paquete: `01-app/03-api-reference/04-functions/refresh.md` (acciones) y, en las pantallas, `use-router.md`, `use-pathname.md`, `redirect.md` y `not-found.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`. Las de Postgres real: `P test:pg` (levanta su propio Postgres en una carpeta temporal; tarda). Las tareas 1 a 9 **no** usan el puerto 3100.
- **Pruebas de navegador:** usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Solo las traen las tareas pendientes de Fable.
- **Quién hace las cosas:** las operaciones de la alumna reciben su id de la sesión (`runAlumnaAction`), nunca del navegador. Ninguna acción recibe `studentId`.
- **Textos:** de tú, amigables y sin palabras técnicas. Los del diseño se copian tal cual (la línea de dirección para el aviso con tiempo contado; los prototipos del 24 de noviembre para lo demás, hasta que Fable los redibuje).
- **Datos de la alumna en el registro:** nada de su nombre ni de su correo va a `console.*`; cuando algo falla, solo `errorSummary(err)` (`src/lib/alumna/safe-log.ts`). Este paquete no lee datos de salud.
- **Modelo:** tareas 1 a 8 (cambian una regla y tocan el saldo: aquí se descuenta la clase) con Opus en high y revisión en agente aparte; la 9 es la revisión, con Opus en high en agente aparte; las de pantalla, con Sonnet en medium cuando tengan su dibujo, y su revisión con Opus en high.

## Antes de empezar

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C6** está cumplido. Si no, decirle al usuario y no empezar.
- [ ] Traer lo de la integración: `git merge reservas-2`. Debe entrar sin conflictos: esta rama solo tiene el plan.
- [ ] **Revisar este plan contra lo que quedó.** Cada nombre de la tabla tiene que existir con esa forma. Correr cada búsqueda; si algo cambió, corregir el plan (todas las tareas que lo usan) antes de empezar y decírselo al usuario.

| Lo que usa este plan | Dónde | Búsqueda |
|---|---|---|
| `joinWaitlist` (con su revisión de `canOffer`), `leaveWaitlist`, `acceptOffer` (con `{ ok: false, reason: 'se_acabo_el_tiempo' \| 'sin_clase' }`) y la constante privada `NOT_IN_LIST` | `src/lib/booking/waitlist.ts` | `grep -n "NOT_IN_LIST\|canOffer\|^export" src/lib/booking/waitlist.ts` |
| `offerFreePlaces` (con `if (… !canOffer(…)) return 0;` al principio), `couldTake` (privada), `settleDueOffers` | `src/lib/booking/offers.ts` | `grep -n "canOffer\|async function couldTake\|^export" src/lib/booking/offers.ts` |
| `availablePackage`, `loadPackages`, `takenReformers`, `freeReformers`, `usedThatDay`, `classLabel`, `notifyStudent`, `ClassFullError`, `NoCreditError`, `balanceOf`, `type ClassRow` | `src/lib/booking/core.ts` | `grep -n "^export" src/lib/booking/core.ts` |
| `assertBookable` | `src/lib/booking/book.ts` | `grep -n "export function assertBookable" src/lib/booking/book.ts` |
| `canOffer`, `pickPackage`, `type PackageView` | `src/lib/booking/decide.ts` | `grep -n "export function canOffer\|export function pickPackage\|export type PackageView" src/lib/booking/decide.ts` |
| `esperaDejaDeOfrecerMinutos` y la lista completa de `DEFAULT_BOOKING_RULES` en su prueba | `src/lib/booking/rules.ts`, `tests/booking-rules.test.ts` | `grep -n "espera" src/lib/booking/rules.ts tests/booking-rules.test.ts` |
| `NoticeKind`, `notices.tiempoAcabado` con la clave `tiempo:<fila>` | `src/lib/booking/notices.ts` | `grep -n "NoticeKind\|tiempo:" src/lib/booking/notices.ts` |
| `CHANNELS` (un renglón por `NoticeKind`), `pushMessage` | `src/lib/avisos/canales.ts` | `grep -n "lugar_liberado" src/lib/avisos/canales.ts` |
| `deliverableUntil` con sus `case` por tipo | `src/lib/avisos/vigencia.ts` | `grep -n "case '" src/lib/avisos/vigencia.ts` |
| `expireOffers` | `src/lib/booking/clock.ts` | `grep -n "export async function expireOffers" src/lib/booking/clock.ts` |
| `studioDate`, `studioTime`, `timeLabel`, `addDays` | `src/lib/booking/time.ts` | `grep -n "^export function" src/lib/booking/time.ts` |
| `creditFor` | `src/lib/alumna/clase.ts` (2c) | `grep -n "export function creditFor" src/lib/alumna/clase.ts` |
| `loadHorario` (con `opts.rules` y `opts.storage`), tipos `ClassView` y `CoachView` | `src/lib/alumna/horario.ts` (2c) | `grep -n "export async function loadHorario\|export type ClassView\|export type CoachView" src/lib/alumna/horario.ts` |
| `clasesQuedan` | `src/lib/alumna/saldo.ts` (2c) | `grep -n "export function clasesQuedan" src/lib/alumna/saldo.ts` |
| `loadMisClases`, tipo `MisClases` | `src/lib/alumna/mis-clases.ts` (2d) | `grep -n "export type MisClases\|export async function loadMisClases" src/lib/alumna/mis-clases.ts` |
| `runAlumnaAction`; `errorSummary` | `src/lib/alumna/action.ts`, `src/lib/alumna/safe-log.ts` | `grep -n "export" src/lib/alumna/action.ts src/lib/alumna/safe-log.ts` |
| `parseInput`, `isUuid` | `src/lib/validation.ts` | `grep -n "^export" src/lib/validation.ts` |
| Ayudantes de prueba `SISTEMA`, `alumna`, `at`, `makeStudio`, `makeStudent`, `makeClass`, `fillClass`, `createTestDb`, `startRealPostgres`, `overlapTools`, `holdClass`, `holdStudent`, `reason` | `tests/helpers/`, `tests/pg/` | `grep -n "^export" tests/helpers/booking.ts tests/helpers/db.ts tests/pg/helpers.ts tests/pg/overlap.ts` |
| Las pruebas del 2a que hablan de la última hora (la tarea 2 las cambia) | `tests/booking-waitlist.test.ts` («no dentro de la última hora», «en la última hora ya no se ofrece…»), `tests/booking-move.test.ts` (comentario de la clase «dentro de la última hora») | `grep -n "última hora" tests/booking-waitlist.test.ts tests/booking-move.test.ts` |

- [ ] `P install --frozen-lockfile`
- [ ] Si no existe, `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [ ] `P test tests/booking-waitlist.test.ts tests/alumna-clase.test.ts tests/alumna-mis-clases.test.ts tests/alumna-horario.test.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts` → pasan. Es la señal de que están las reglas del 2a, Elegir lugar del 2c, Mis clases del 2d y los avisos del 2e-avisos.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`). Este paquete no tiene punto de control propio: entra en **C8** («todo lo anterior está unido») cuando se une completo.

| Cuándo | Qué se le dice |
|---|---|
| La tarea 9 terminó con todo en verde y el servidor está unido a `reservas-2` (en local) | El servidor de la lista de espera está listo y probado: por turnos y para todas, anotarse, salir, tomar el lugar y sus lecturas para la clase, Mis clases, el horario y «al abrir la app». Fable ya puede dibujar las pantallas (tareas 10 a 12); la parte de Mis clases espera además la tarea 12 del 2d. Las reglas nuevas (`esperaSinTurnos`) esperan su control en el panel. |
| Las tareas 10 a 13 terminaron y `reservas-2e-espera` está unida | El 2e-espera está completo: anotarse en la lista y tomar el lugar de punta a punta, en los dos anchos. Si ya están unidos los demás paquetes, se cumple **C8**. |

**Migración:** este paquete **no crea migración**: lo que usa ya está en la 0016 (`waitlist_entry`) y en la 0019 (los envíos del 2e-avisos); la regla nueva es un campo de `reglasReservas`, que lee lo ya guardado con su valor de arranque. Si al unir aparece una, es de otra rama.

**Orden de las tareas:** la 1 primero. Después la 2 (la regla para todas) y la 3 (su aviso), en ese orden. Luego 4, 5 (usa la 4), 6 (usa la 4), 7 (usa la 6) y 8 (usa la 2 y la 6). La 9 cierra el servidor. Las 10 a 13 esperan los dibujos de Fable; la 12 además la tarea 12 del 2d; van en fila (comparten el puerto 3100).

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| Los textos y el error de «ya no estás en esa lista» del 2a, con nombre, para que la pantalla los use sin copiarlos | 1 |
| **La regla 7 cambiada:** por turnos hasta N minutos antes de la clase; después (o siempre, con «sin turnos») el lugar que se libera es para todas, con su aviso a la lista; anotarse hasta que empieza la clase | 2 |
| El aviso «Se liberó un lugar» (para todas) sale a la app y, si no le llegó, por correo, mientras siga en la fila | 3 |
| Lo que leen las pantallas: la lista de una clase (llena, en la lista, se liberó, se acabó el tiempo, por turnos o para todas, las clases de ese día con lugar), sus filas (Mis clases y al abrir la app) y qué pasa con su saldo si toma el lugar | 4 |
| Mis clases trae sus filas y la hora del servidor; el horario sabe en qué listas está | 5 |
| Anotarse, salir («Salir de la lista», «Ya no puedo», «No lo quiero») y tomar el lugar, por la alumna de la sesión | 6 |
| Las acciones de servidor | 7 |
| Con Postgres real: dos toques a la vez en «Tomar mi lugar», tomar con su última clase mientras reserva otra, «Tomar» y «No lo quiero» a la vez, y dos de la lista por el mismo lugar para todas | 8 |
| Revisión del servidor, README y unir (sin migración) | 9 |
| **Pendiente de Fable:** Esta clase está llena, Estás en la lista y Se acabó el tiempo (y tocar una clase llena en el horario) | 10 |
| **Pendiente de Fable:** Se liberó tu lugar, en la clase y al abrir la app | 11 |
| **Pendiente de Fable y de la tarea 12 del 2d:** la lista en Mis clases | 12 |
| **Pendiente de Fable:** pruebas de navegador, fidelidad, README, la spec y unir el 2e-espera completo | 13 |

**No entra en el 2e-espera:**

- **Rehacer lo del 2a.** Ofrecer por turnos, vencer, tomar, soltar, cerrar la lista al empezar y la clase cancelada por el estudio se quedan como están, con sus pruebas (`tests/booking-waitlist.test.ts`, `tests/booking-clock.test.ts`, `tests/pg/booking.pg.test.ts`). La tarea 2 solo cambia lo que pasa cuando ya no es por turnos y que anotarse ya no se cierra una hora antes. La cuenta de lugares (`takenReformers`, la única) no se toca.
- **Los avisos que ya existen.** «Se liberó tu lugar» y «Se acabó el tiempo» ya salen por correo y al celular desde el 2e-avisos (`src/lib/avisos/`), con su vigencia y su etiqueta propia. La tarea 3 solo suma el aviso nuevo.
- **WhatsApp** (4).
- **En el panel** (2B): los controles de las reglas de la lista (`esperaDejaDeOfrecerMinutos`, `esperaSinTurnos`, `esperaMinutosOferta`, `esperaEnsenaLugar`), ver la lista de una clase y ofrecer a mano. Aquí quedan las reglas con su valor de arranque.
- **Cambiar de clase hacia una clase llena** (2d, tarea 14): ahí la clase llena sigue diciendo «Esta clase está llena.» y no ofrece la lista.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **La clase se cobra al tomar el lugar, no al anotarse** (regla 7; memoria de las reglas de la entrega 2: «la clase se descuenta solo cuando consigue el lugar; anotarse no cuesta»). Anotarse no mueve el saldo. Tomar el lugar (por turnos) descuenta una clase con el mismo paquete que usaría reservar (regla 1), en la misma transacción que la reserva (`acceptOffer` → `insertBooking`); reservar un lugar para todas es una reserva normal (`book`), que además la saca de la fila. Si al tomarlo ya no tiene clase para ese día, no se descuenta nada y el lugar pasa a la siguiente.
2. **«No lo quiero», «Ya no puedo» y «Salir de la lista» son la misma operación** (`leaveWaitlist`): sale de la fila y, si tenía un lugar apartado, se le ofrece a la siguiente **de una vez**, sin esperar los 30 minutos. Es lo que dibujó el diseño y lo que hace el 2a. Cerrar el aviso con la ✕ no suelta nada: el lugar la sigue esperando hasta su hora. La duda sigue para las dueñas (spec, sección 11); si responden que el botón solo cierra el aviso, basta con que «No lo quiero» haga lo que hace la ✕.
3. **Al vencer los 30 minutos, sale de la lista** de esa clase (la fila queda `vencida`) y puede anotarse otra vez, al final. Es lo que hace el 2a y lo que dice el diseño. La duda sigue para las dueñas; si responden que se queda en la lista, el cambio es del 2a (`expireOffer`).
4. **«Se acabó el tiempo» se reconoce por su aviso**, no por el estado de la fila. Una fila `vencida` también la dejan la clase que el estudio canceló, la clase que empezó y «ya no tenía clase al tomar», y ninguna de esas es «se acabó el tiempo». Solo `expireOffer` deja el aviso `tiempo:<fila>`: si existe, se le acabó el tiempo. Sin columna nueva. **Depende de que nadie borre esos avisos** de la bandeja (hoy nadie lo hace; ver «Pendientes»).
5. **Lo que se ve es lo que pasaría al tocar** (spec, «El reloj»: toda regla de tiempo se comprueba al abrir). Antes de leer la lista de una clase se vencen, como lo haría el reloj, sus ofertas que ya pasaron de su hora (`settleDueOffers`, del 2a): su aviso sale y el lugar pasa a la siguiente. Así, quien llega desde el aviso con la oferta ya vencida ve «Se acabó el tiempo» aunque el reloj no haya pasado (el pendiente que dejó el 2e-avisos). **Si vencerlas choca con otra operación, la página sale igual** (se anota con `errorSummary`): una oferta suya pasada de su hora se lee como «Se acabó el tiempo» aunque siga `ofrecida`. Las filas de Mis clases y del aviso al abrir no vencen nada: solo dejan fuera las ofertas pasadas de su hora.
6. **Tocar dos veces «Tomar mi lugar»** (o en dos aparatos): la primera toma el lugar y descuenta; la segunda no descuenta nada y contesta lo mismo que la primera («hecho»), no un error. Se prueba con dos conexiones a la vez (tarea 8).
7. **Salir de una lista en la que ya no está** no es error: ya está fuera, y la pantalla se vuelve a pintar. **Salvo si ya había tomado ese lugar** (en otro aparato, o reservó la clase por su cuenta): entonces no se suelta nada (su reserva sigue en pie y la clase ya se usó) y se lo dice: «Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.» (texto por revisar con Fable). No se cancela solo: cancelar tiene sus reglas (a tiempo o tarde) y siempre pregunta antes (2d, lectura 1). Aprobado por el usuario el 2026-12-02.
8. **El reloj de la oferta cuenta con la hora del servidor** (spec, sección 5). Las lecturas dan la hora de vencimiento (`expiresAt`) y la hora del servidor al leer (`ahora`, también en `MisClases`), las dos como texto ISO (como `horario.ts`, nada de fechas de JavaScript hacia el navegador); la pantalla calcula la diferencia con su propio reloj una vez y cuenta hacia abajo. Además dan «Te lo guardamos hasta las 7:39 AM» ya escrito (`hasta`).
9. **`/clase/[id]`, qué enseña y en qué orden** (tareas 10 y 11; aprobado por el usuario el 2026-12-02):
   1. si ya tiene lugar en la clase, Elegir lugar con «Ya tienes lugar en esta clase.» (como hoy);
   2. si el estudio la canceló, ya empezó o aún no abre, esa razón. «Ya no se puede reservar» por `cierraMinutos` **no** va aquí: no esconde una oferta en pie, que `acceptOffer` sí acepta;
   3. con su oferta en pie, «Se liberó tu lugar» (ese reformer es suyo);
   4. **con lugar libre, Elegir lugar**, también si está anotada: el lugar para todas (lectura 17) o el que se libera cuando no hay a quién ofrecerlo. Reservar la saca de la fila sin cobrar dos veces (`book` → `closeOwnEntries`). Si le toca el aviso de «sin clases» (2c, lectura 9), sale aquí, como hoy;
   5. anotada, «Estás en la lista»;
   6. si se le acabó el tiempo, «Se acabó el tiempo»;
   7. si no, «Esta clase está llena», con «Anotarme».

   La página llama primero `loadEspera` (que vence lo vencido, lectura 5) y después `loadClase`. «Hay lugar libre» se decide con `clase.seats.some((s) => s.free)`, no comparando el texto de `closed`.
10. **«Las clases de ese día que sí tienen lugar»** (spec, sección 5, para «Esta clase está llena» y «Se acabó el tiempo»): las de ese día con estado «N lugares» o «Último lugar», sin la misma clase, en orden de hora. Salen de `loadHorario` (la misma cuenta de lugares del horario) y vienen con sus coaches (nombre corto y foto).
11. **Su oferta no cambia la cuenta de lugares.** `takenReformers` sigue contando su reformer apartado como ocupado: en Elegir lugar y en el horario esa clase se ve llena, también para ella. No se toca: la página pinta la oferta antes que Elegir lugar (lectura 9) y el horario trae en cada clase si está en su lista (`lista`, tarea 5), para que la pantalla diga lo suyo. Es lo que dejó dicho el 2c («el 2e lo resuelve al pintar la oferta»).
12. **El lugar en la fila nunca se enseña** (regla 7; `esperaEnsenaLugar`, apagado). Las lecturas lo dan solo con la regla encendida: 1 más las que llegaron antes y siguen en la fila (esperando o con oferta). Los prototipos («Eres la segunda», «#2») no van con la regla apagada.
13. **«Se liberó tu lugar» al abrir la app** (spec, sección 5; línea de dirección, «Aviso con tiempo contado»): lo lee el layout `(app)` con `loadFilas(…, { soloOfertas: true })`, dentro del `Promise.all` que ya tiene, en todas las pantallas con cuenta; si la lectura falla, la página sale sin el aviso (como la meta del 2d). El layout no se vuelve a pintar al navegar dentro de la app: que no salga en `/clase/<esa clase>` (ahí lo pinta la página) lo decide la pieza del navegador con `usePathname()`. La ✕ lo cierra sin soltar el lugar y deja un renglón arriba del horario con su contador; que la ✕ no vuelva a abrirlo en cada página se recuerda en el aparato (`sessionStorage`, por fila), dentro de `try/catch`: si no se puede guardar, sale otra vez, que es lo seguro. Cómo se ve es de Fable (tarea 11).
14. **«Ya no tenía clase al tomar»** (el lugar pasó a la siguiente porque, mientras tanto, se quedó sin clase para ese día): «Ya no tienes una clase disponible para ese día, así que el lugar pasó a quien seguía en la lista.» No está en el diseño: va a `PENDIENTES-FABLE.md`. Mientras la oferta sigue en pie, la línea de qué usa ya lo dice antes de tocar (la frase de Elegir lugar, como «Ya no te quedan clases.»).
15. **Ofrecer de noche** sigue a cualquier hora, como los demás avisos (2e-avisos, lectura 3). La duda sigue para las dueñas (spec, sección 11).
16. **Toda acción que cambia lo que se ve llama `refresh()`**: anotarse, salir y tomar (también cuando se le acabó el tiempo o ya no tenía clase: la fila cambió y el lugar pasó a otra). Con error, no (como el 2d, lectura 20).
17. **Por turnos o para todas** (decidido por el usuario el 2026-12-02; cambia la regla 7 de la spec):
    - **Por turnos**, mientras falten más de `esperaDejaDeOfrecerMinutos` (60 de arranque; las dueñas lo cambian en el panel a 2 o 3 horas, o lo que quieran, hasta 12): como hoy, el lugar se aparta a la primera de la fila que puede tomarlo, con `esperaMinutosOferta` (30) para tomarlo. Mientras está apartado nadie más lo ve libre.
    - **Para todas**, después de ese límite, o **siempre** si el estudio enciende `esperaSinTurnos` («sin turnos: desde que alguien cancela, el lugar es para todas»): no se aparta para nadie. El lugar sale libre en el horario para cualquiera (también para quien no estaba en la lista) y a cada una de la fila que podría tomarlo (`couldTake` del 2a: cuenta activa y clase disponible para ese día) le llega **«Se liberó un lugar · es de quien lo reserve primero»**. Cualquiera puede no tomarlo. Se reserva con Elegir lugar, como cualquier reserva.
    - **A quién no le llega:** a las que ya dijeron que no a su turno («No lo quiero», «Ya no puedo») y a las que se les acabaron sus 30 minutos: esas ya salieron de la fila (lecturas 2 y 3). **Si se vuelven a anotar, sí les llega** (decidido por el usuario el 2026-12-02): ella lo pidió.
    - **Cuándo se avisa:** cada vez que se libera un lugar en modo para todas: alguien cancela (a tiempo o tarde), se cambia a otra clase, se le acaba el tiempo a una oferta o la suelta («No lo quiero»), o una que tenía oferta reserva por su cuenta otro reformer. Todo eso ya pasa por `offerFreePlaces`, que es donde vive el cambio. Un aviso por cada vez que se libera.
    - **Una oferta dada antes del límite conserva sus minutos** aunque terminen dentro del límite; si se vence o la sueltan ya dentro, el lugar pasa a ser para todas.
    - **Por dónde sale el aviso** (decidido por el usuario el 2026-12-02, con la recomendación): a la app y, si no le llegó, por correo, como «Se liberó tu lugar»; lo apaga el interruptor «Se liberó un lugar». No se obliga a tener la app: en iPhone solo llega instalada, y el correo de respaldo casi no gasta cupo (pocas alumnas por lugar). Deja de servir cuando ella ya no está en la fila (reservó o salió) o empieza la clase.
18. **Anotarse se puede hasta que empieza la clase** (decidido por el usuario el 2026-12-02): antes se cerraba una hora antes («Ya falta poco…»). Con el aviso para todas tiene sentido anotarse en la última hora: si se libera un lugar, le llega. Sigue sin poder anotarse si la clase tiene lugar (que reserve), si ya tiene lugar en ella o si no tiene clase para ese día.
19. **«Se acabó el tiempo» de `acceptOffer` no siempre es el tiempo**: el 2a contesta `se_acabo_el_tiempo` también a un segundo toque después de «sin clase» y con la clase cancelada o empezada. En ninguno hay aviso `tiempo:`, así que la página no enseña «Se acabó el tiempo» ahí: con `tiempo`, la pantalla solo se vuelve a pintar (lecturas 4 y 9).

## Correcciones para la spec 2A

Se pasan a la spec en la tarea 13, después de unir `reservas-2`, con el OK del usuario (las 1, 2 y 3 ya las decidió el 2026-12-02).

1. **Sección 4, regla 7, queda así:**
   - Para anotarse hay que tener una clase disponible para esa fecha; se puede hasta que empieza la clase. Anotarse no cuesta.
   - **Por turnos**, mientras falten más de N minutos para la clase (60): el lugar que se libera se aparta a la primera que tenga clase disponible; las que no tienen se saltan y siguen esperando. La oferta dura 30 minutos (30) y aparta ese reformer. Al tomarlo se revisa otra vez que tenga clase; ahí se descuenta. Si ya no tiene, pasa a la siguiente.
   - Si se acaba el tiempo o dice «No lo quiero» (en el aviso) o «Ya no puedo» (en Mis clases), sale de la lista y el lugar pasa a la siguiente. Cerrar el aviso con la ✕ no suelta el lugar. A quien se le acabó el tiempo le llega «Se acabó el tiempo» y puede anotarse otra vez, al final.
   - **Para todas**, dentro de los últimos N minutos, o siempre si el estudio elige «sin turnos»: el lugar no se aparta; queda libre en el horario para cualquiera y a cada una de la lista que puede tomarlo le llega «Se liberó un lugar», de quien lo reserve primero. A las que ya salieron de la lista no les llega; si se vuelven a anotar, sí.
   - Al empezar la clase, la lista se cierra sin aviso.
   - Nunca se enseña el lugar en la fila. Enseñarlo es un ajuste (apagado).
2. **Sección 7, tabla de avisos:** un renglón nuevo, «Se liberó un lugar (para todas)»: correo solo si no le llegó a la app; app, sí; interruptor «Se liberó un lugar».
3. **Sección 3, `reglasReservas`:** suma `esperaSinTurnos` (apagado); `esperaDejaDeOfrecerMinutos` pasa a ser «por turnos hasta N minutos antes».
4. **Sección 5, «Lista de espera»:** el renglón «Se liberó, al abrir la app» en computadora es una **ventana al centro** (línea de dirección), no `espera-libre`; y al cerrarla con la ✕ queda un renglón arriba del horario con su contador (lectura 13). «Se acabó el tiempo» sale también al llegar desde el aviso, el correo o la campana con la oferta ya vencida (lecturas 4 y 5). Con lugar libre, la clase abre Elegir lugar aunque esté anotada (lectura 9).
5. **Sección 11, dudas de la lista de espera:** «cuánto antes de la clase se deja de ofrecer» pasa a «hasta cuántas horas antes es por turnos (o si es para todas desde que alguien cancela)»; y a las dos dudas de «Salieron al dibujar las pantallas compartidas» se les agrega «Mientras no respondan, el código hace lo del diseño: al vencer sale de la lista y puede anotarse otra vez al final; "No lo quiero" suelta el lugar de una vez.».

## Nombres que deja este paquete

Lo que el 2f, el 3 y el panel toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `NOT_IN_LIST`, `NotInListError`, `TODAVIA_HAY_LUGAR`, `SIN_CLASE_PARA_ANOTARSE` | `src/lib/booking/waitlist.ts` | Los textos de la lista, con nombre; `NotInListError` es el «ya no estás en esa lista». |
| `esperaSinTurnos` (y el sentido nuevo de `esperaDejaDeOfrecerMinutos`) | `src/lib/booking/rules.ts` | **Para el panel:** por turnos hasta N minutos antes, o para todas siempre. |
| `modoEspera()` | `src/lib/booking/decide.ts` | `'turnos'` o `'todas'` para una clase a una hora. |
| `tiempoKey()`, `notices.lugarParaTodas`, tipo de aviso `lugar_para_todas` | `src/lib/booking/notices.ts` | La clave de «Se acabó el tiempo» y el aviso para todas. |
| `ofertaUsa()`, `loadEspera()`, `loadFilas()`, tipos `Espera`, `EsperaEstado`, `Oferta`, `MiFila` | `src/lib/alumna/espera.ts` | Lo que leen las pantallas de la lista. |
| `anotarme()`, `salirDeLista()`, `tomarLugar()`, `SIN_CLASE_AL_TOMAR`, `YA_TOMADO`, tipos `TomarResult`, `SalirResult` | `src/lib/alumna/espera.ts` | Las operaciones de la alumna. |
| `MisClases.espera`, `MisClases.ahora` | `src/lib/alumna/mis-clases.ts` | Sus filas en Mis clases y la hora del servidor para el contador. |
| `ClassView.lista` | `src/lib/alumna/horario.ts` | Si la clase está en su lista (`esperando` u `ofrecida`). |
| `anotarmeAction`, `salirDeListaAction`, `tomarLugarAction` | `src/app/alumna/_acciones/espera.ts` | Las acciones de servidor. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/booking/waitlist.ts` | Los textos con nombre, `NotInListError` y anotarse hasta que empieza la clase. |
| `src/lib/booking/rules.ts`, `decide.ts`, `offers.ts`, `notices.ts` | La regla para todas: `esperaSinTurnos`, `modoEspera`, el aviso a la fila y `lugarParaTodas`; `tiempoKey`. |
| `src/lib/avisos/canales.ts`, `vigencia.ts` | Por dónde sale el aviso para todas y hasta cuándo sirve. |
| `src/lib/alumna/espera.ts` (nuevo) | Lecturas y operaciones de la alumna. |
| `src/lib/alumna/mis-clases.ts` | `espera` y `ahora` en `MisClases`. |
| `src/lib/alumna/horario.ts` | `lista` en `ClassView`. |
| `src/app/alumna/_acciones/espera.ts` (nuevo) | Acciones de servidor. |
| `README.md` | La lista de espera en «La app de las alumnas». |
| `tests/booking-waitlist.test.ts`, `tests/booking-decide.test.ts`, `tests/booking-rules.test.ts`, `tests/booking-move.test.ts` (solo un comentario) | La regla cambiada y los nombres nuevos del 2a. |
| `tests/avisos-canales.test.ts`, `tests/avisos-vigencia.test.ts` | El aviso para todas. |
| `tests/alumna-espera.test.ts` (nuevo), `tests/alumna-espera-acciones.test.ts` (nuevo) | Pruebas de lógica. |
| `tests/pg/espera.pg.test.ts` (nuevo) | Con Postgres real. |
| Pantallas (tareas 10 a 13): `src/app/alumna/(app)/clase/[id]/page.tsx`, `src/app/alumna/(app)/layout.tsx`, `src/components/alumna/espera/` (nueva), `src/components/alumna/horario/day-list.tsx` y `week-grid.tsx`, la página de Mis clases del 2d, `scripts/e2e-prepare.ts`, `tests/e2e/espera.alumna.ts` | Según los dibujos de Fable. |

---

### Task 1: Los textos del 2a con nombre, y «ya no estás en esa lista» como su propio error

Hoy `waitlist.ts` escribe sus textos dentro de cada `throw` y «Ya no estás en esa lista.» es un `UserFacingError` cualquiera. La pantalla necesita decir lo mismo sin copiar textos («no se puede anotar» con el texto de `joinWaitlist`) y las tareas 6 y 7 necesitan reconocer «ya no estás en esa lista» sin comparar el texto. **No cambia ningún texto ni ninguna regla:** las pruebas del 2a siguen pasando tal cual.

**Files:**
- Modify: `src/lib/booking/waitlist.ts:24`, `:34`, `:45`, `:66-67`, `:87`, `:117`
- Modify: `src/lib/booking/notices.ts:59-65`
- Test: `tests/booking-waitlist.test.ts`

- [ ] **Step 1: La prueba que falla.** Al final de `tests/booking-waitlist.test.ts`:

```ts
describe('los nombres que usa la pantalla (2e-espera)', () => {
  it('salir de una lista en la que ya no está lanza NotInListError, con su texto', async () => {
    const { entryId } = await join(sofia);
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, NOW);
    const err = await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NotInListError);
    expect((err as Error).message).toBe(NOT_IN_LIST);
  });

  it('una fila ajena o que no existe también es NotInListError', async () => {
    const { entryId } = await join(mariana);
    await expect(acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, NOW)).rejects.toBeInstanceOf(NotInListError);
    await expect(acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: 'x' }, NOW)).rejects.toBeInstanceOf(NotInListError);
  });

  it('los textos de anotarse tienen nombre y no cambiaron', () => {
    expect(TODAVIA_HAY_LUGAR).toBe('Esta clase todavía tiene lugar: resérvala.');
    expect(SIN_CLASE_PARA_ANOTARSE).toBe('Para anotarte necesitas tener una clase disponible para ese día.');
  });

  it('la clave de «Se acabó el tiempo» sale de tiempoKey', () => {
    expect(notices.tiempoAcabado('fila-1', 'clase-1', { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }).dedupeKey).toBe(tiempoKey('fila-1'));
    expect(tiempoKey('fila-1')).toBe('tiempo:fila-1');
  });
});
```

Y en los imports de arriba del mismo archivo:

```ts
import { notices, tiempoKey } from '@/lib/booking/notices';
import { NOT_IN_LIST, NotInListError, SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR, acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
```

(la segunda línea reemplaza a la que hoy importa `acceptOffer, joinWaitlist, leaveWaitlist`).

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/booking-waitlist.test.ts`
Expected: FAIL: `NotInListError`, `NOT_IN_LIST`, `tiempoKey` y las constantes no existen (error de import).

- [ ] **Step 3: Los nombres en `src/lib/booking/waitlist.ts`.** Cambiar la línea 24 (`const NOT_IN_LIST = 'Ya no estás en esa lista.';`) por:

```ts
/** Su lugar en la fila ya no existe (salió, se le acabó el tiempo, ya tomó el lugar) o no es suyo. */
export const NOT_IN_LIST = 'Ya no estás en esa lista.';

/** «Ya no estás en esa lista.»: la pantalla lo reconoce sin comparar el texto (2e-espera, tareas 6 y 7). */
export class NotInListError extends UserFacingError {
  constructor() {
    super(NOT_IN_LIST);
    this.name = 'NotInListError';
  }
}

export const TODAVIA_HAY_LUGAR = 'Esta clase todavía tiene lugar: resérvala.';
export const SIN_CLASE_PARA_ANOTARSE = 'Para anotarte necesitas tener una clase disponible para ese día.';
```

Y en el resto del archivo:

- en `classOfEntry` y en `lockOwnEntry`: `throw new UserFacingError(NOT_IN_LIST);` → `throw new NotInListError();`;
- en `leaveWaitlist`: `if (entry.status !== 'esperando' && entry.status !== 'ofrecida') throw new UserFacingError(NOT_IN_LIST);` → `… throw new NotInListError();`;
- en `acceptOffer`: `if (entry.status !== 'ofrecida' || !entry.reformerId || !entry.offerExpiresAt) throw new UserFacingError(NOT_IN_LIST);` → `… throw new NotInListError();`;
- en `joinWaitlist`, los textos de `freeReformers` y de `NoCreditError` por sus nombres (la línea de `canOffer` la quita la tarea 2):

```ts
    if ((await freeReformers(tx, cls.id)).length > 0) throw new UserFacingError(TODAVIA_HAY_LUGAR);
    if (!(await availablePackage(tx, input.studentId, cls.localDate, rules))) throw new NoCreditError(SIN_CLASE_PARA_ANOTARSE);
```

`assertActsFor(actor, input.studentId, NOT_IN_LIST)` se queda igual (es otro caso: alguien que no es ella).

- [ ] **Step 4: `tiempoKey` en `src/lib/booking/notices.ts`.** Antes de `export const notices = {`:

```ts
/** La clave del aviso «Se acabó el tiempo» de una fila de espera. El 2e-espera la busca para saber que se le acabó el tiempo. */
export const tiempoKey = (entryId: string) => `tiempo:${entryId}`;
```

Y en `tiempoAcabado`: `dedupeKey: \`tiempo:${entryId}\`,` → `dedupeKey: tiempoKey(entryId),`.

- [ ] **Step 5: Correr y ver que pasa todo.**

Run: `P test tests/booking-waitlist.test.ts tests/booking-clock.test.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS (las del 2a y del 2e-avisos sin cambios) y sin errores.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/booking/waitlist.ts src/lib/booking/notices.ts tests/booking-waitlist.test.ts
git commit -m "Lista de espera: los textos del 2a con nombre y «ya no estás en esa lista» como su propio error"
```

---

### Task 2: El lugar que se libera cerca de la clase es para todas

La regla 7 cambiada (lecturas 17 y 18). Hoy, dentro de la última hora, `offerFreePlaces` no hace nada: el lugar queda libre en el horario y nadie de la fila se entera; y anotarse se cierra una hora antes. Ahora: por turnos hasta `esperaDejaDeOfrecerMinutos` antes; después (o siempre con `esperaSinTurnos`), sin apartar, con aviso a cada una de la fila que podría tomarlo; y anotarse hasta que empieza la clase.

**Files:**
- Modify: `src/lib/booking/rules.ts:22-24`
- Modify: `src/lib/booking/decide.ts:133-136`
- Modify: `src/lib/booking/notices.ts`
- Modify: `src/lib/booking/offers.ts:33-66`
- Modify: `src/lib/booking/waitlist.ts` (la línea de `canOffer` de `joinWaitlist` y su import)
- Test: `tests/booking-waitlist.test.ts`, `tests/booking-decide.test.ts`, `tests/booking-rules.test.ts`, `tests/booking-move.test.ts` (comentario)

- [ ] **Step 1: Las pruebas que fallan.**

En `tests/booking-rules.test.ts`, en `DEFAULT_BOOKING_RULES` esperado, después de `esperaDejaDeOfrecerMinutos: 60,`: `esperaSinTurnos: false,`.

En `tests/booking-decide.test.ts`, agregar `modoEspera` al import de `@/lib/booking/decide` y, después del `describe('lista de espera (regla 7)', …)`:

```ts
describe('por turnos o para todas (regla 7, 2e-espera)', () => {
  const clase = studioInstant('2026-12-02', '18:00');
  const R = { esperaDejaDeOfrecerMinutos: 60, esperaSinTurnos: false };
  it('por turnos mientras falten más de N minutos; después, para todas', () => {
    expect(modoEspera(clase, studioInstant('2026-12-02', '16:59'), R)).toBe('turnos');
    expect(modoEspera(clase, studioInstant('2026-12-02', '17:00'), R)).toBe('todas');
    expect(modoEspera(clase, studioInstant('2026-12-02', '15:30'), { ...R, esperaDejaDeOfrecerMinutos: 180 })).toBe('todas');
  });
  it('con «sin turnos», siempre para todas', () => {
    expect(modoEspera(clase, studioInstant('2026-11-30', '08:00'), { ...R, esperaSinTurnos: true })).toBe('todas');
  });
});
```

En `tests/booking-waitlist.test.ts`, agregar `import { expireOffers } from '@/lib/booking/clock';` a los imports, y:

- cambiar la prueba `it('no dentro de la última hora', …)` (línea 71) por:

```ts
  it('también en la última hora: si ahí se libera un lugar, le llega el aviso para todas', async () => {
    const { entryId } = await join(sofia, at('2026-11-25', '17:00'));
    expect((await entryOf(entryId)).status).toBe('esperando');
  });
```

- cambiar la prueba `it('en la última hora ya no se ofrece: el lugar queda en el horario para quien llegue', …)` (línea 131) por estas tres:

```ts
  it('en la última hora no se aparta: el lugar queda en el horario y se avisa a las de la fila que pueden tomarlo', async () => {
    const s = await join(sofia);
    const m = await join(mariana);
    // Una de la fila sin clase para ese día (directo a la tabla: anotarse le pediría una).
    const sinClase = await makeStudent(db, 'Sin clase');
    await db.insert(waitlistEntry).values({ classId: cls, studentId: sinClase, createdAt: NOW, updatedAt: NOW });
    await cancelFirst(at('2026-11-25', '17:10'), 'tarde');
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    const [n] = await noticesOf(sofia, 'lugar_para_todas');
    expect(n).toMatchObject({ title: 'Se liberó un lugar', body: 'Mié 25 nov · 6:00 PM con Gaby. Es de quien lo reserve primero.', href: `/clase/${cls}` });
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sinClase, 'lugar_para_todas')).toHaveLength(0);
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(0);
    // La primera que reserva se lo queda y sale de la fila; la otra sigue esperando y ya no hay lugar.
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, at('2026-11-25', '17:15'));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(m.entryId)).status).toBe('aceptada');
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '17:16'))).rejects.toBeInstanceOf(ClassFullError);
  });

  it('el aviso para todas no le llega a quien dijo que no ni a quien se le acabó el tiempo; si se vuelve a anotar, sí', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const s = await join(sofia);
    const m = await join(mariana);
    const a = await join(ana);
    // Faltan 75 minutos: todavía por turnos. Sofía dice que no y pasa a Mariana.
    await cancelFirst(at('2026-11-25', '16:45'), 'tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, at('2026-11-25', '16:50'));
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
    // A Mariana se le acaba el tiempo a las 5:20, ya en la última hora: el lugar es para todas.
    await expireOffers(db, at('2026-11-25', '17:20'));
    expect((await entryOf(m.entryId)).status).toBe('vencida');
    expect((await entryOf(a.entryId)).status).toBe('esperando');
    expect(await noticesOf(ana, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(0);
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(0);
    // Ana lo reserva; Sofía se vuelve a anotar y, si se libera otro, a ella sí le llega.
    await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-25', '17:21'));
    await join(sofia, at('2026-11-25', '17:25'));
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, expected: 'tarde' }, at('2026-11-25', '17:30'));
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
  });

  it('con «sin turnos», el lugar es para todas desde que alguien cancela, aunque falten días', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } });
    const s = await join(sofia);
    await cancelFirst(T);
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(0);
  });
```

En `tests/booking-move.test.ts:166`, solo el comentario: `// Una clase dentro de la última hora: el lugar que se libera ya no se aparta (es para todas).`

- [ ] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/booking-waitlist.test.ts tests/booking-decide.test.ts tests/booking-rules.test.ts`
Expected: FAIL: `modoEspera` no existe, falta `esperaSinTurnos`, anotarse en la última hora todavía lanza «Ya falta poco…» y no hay avisos `lugar_para_todas`.

- [ ] **Step 3: La regla.** En `src/lib/booking/rules.ts`, cambiar:

```ts
  /** Dentro de estos minutos antes de la clase ya no se ofrece a la lista de espera. */
  esperaDejaDeOfrecerMinutos: int(0, 720, 60),
```

por:

```ts
  /**
   * Por turnos (el lugar que se libera se aparta a la primera de la fila) hasta estos minutos antes de la clase;
   * después, el lugar es para todas, de quien lo reserve primero (2e-espera, lectura 17). Lo cambia el estudio en el panel.
   */
  esperaDejaDeOfrecerMinutos: int(0, 720, 60),
  /** Sin turnos: desde que alguien cancela, el lugar es para todas (2e-espera, lectura 17). */
  esperaSinTurnos: z.boolean().default(false),
```

- [ ] **Step 4: `modoEspera`.** En `src/lib/booking/decide.ts`, después de `canOffer`:

```ts
/**
 * Regla 7, con lo decidido el 2026-12-02 (2e-espera, lectura 17): por turnos mientras falten más de
 * `esperaDejaDeOfrecerMinutos`; después, o siempre con `esperaSinTurnos`, el lugar que se libera es para todas.
 */
export function modoEspera(startsAt: Date, now: Date, rules: Pick<BookingRules, 'esperaDejaDeOfrecerMinutos' | 'esperaSinTurnos'>): 'turnos' | 'todas' {
  return !rules.esperaSinTurnos && canOffer(startsAt, now, rules) ? 'turnos' : 'todas';
}
```

- [ ] **Step 5: El aviso.** En `src/lib/booking/notices.ts`, sumar `| 'lugar_para_todas'` a `NoticeKind` (después de `'lugar_liberado'`) y, en `notices`, después de `lugarLiberado`:

```ts
  /**
   * Para todas (2e-espera, lectura 17): el lugar no se aparta, es de quien lo reserve primero. Uno por cada vez que se
   * libera un lugar (la clave lleva la hora). La clave empieza con la fila, como las de la oferta: la lee `vigencia.ts`.
   */
  lugarParaTodas: (entryId: string, classId: string, c: ClassLabel, now: Date): Notice => ({
    kind: 'lugar_para_todas',
    title: 'Se liberó un lugar',
    body: `${c.when} con ${c.coach}. Es de quien lo reserve primero.`,
    href: `/clase/${classId}`,
    dedupeKey: `todas:${entryId}:${now.getTime()}`,
  }),
```

`tsc` va a pedir el renglón de `lugar_para_todas` en `CHANNELS` (`src/lib/avisos/canales.ts`): agregarlo ya, como lo deja la tarea 3: `lugar_para_todas: { email: 'respaldo', app: true, type: 'lugar' },` después de `lugar_liberado`.

- [ ] **Step 6: Ofrecer o avisar.** En `src/lib/booking/offers.ts`:

- el import de `./decide` pasa a `import { modoEspera, pickPackageAfterHolds } from './decide';` y el de `./notices` a `import { notices, type ClassLabel } from './notices';`;
- antes de `offerFreePlaces`:

```ts
/**
 * Para todas (2e-espera, lectura 17): sin apartar nada, avisa a cada una de la fila que podría tomar el lugar
 * (`couldTake`); es de quien lo reserve primero. A las que ya salieron de la fila no les llega. Con la clase ya bloqueada.
 */
async function avisarATodas(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<void> {
  if ((await freeReformers(tx, cls.id)).length === 0) return;
  const waiting = await tx
    .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'esperando')))
    .orderBy(waitlistEntry.position);
  let label: ClassLabel | null = null;
  for (const w of waiting) {
    if (!(await couldTake(tx, w.studentId, cls, rules, now))) continue;
    label ??= await classLabel(tx, cls);
    await notifyStudent(tx, w.studentId, notices.lugarParaTodas(w.id, cls.id, label, now));
  }
}
```

- en `offerFreePlaces`, su comentario y su primera línea pasan a:

```ts
/**
 * Regla 7: por turnos, aparta cada lugar libre para la primera de la fila que pueda tomarlo (`couldTake`); a las que
 * no pueden se las salta y siguen esperando. La oferta dura `esperaMinutosOferta`, pero nunca pasa de la hora en que
 * empieza la clase. Cerca de la clase, o siempre con «sin turnos» (`modoEspera`), no aparta: avisa a todas
 * (`avisarATodas`). Con la clase ya bloqueada. Devuelve cuántas ofertas hizo (para todas, ninguna).
 */
export async function offerFreePlaces(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) return 0;
  if (modoEspera(cls.startsAt, now, rules) === 'todas') {
    await avisarATodas(tx, cls, rules, now);
    return 0;
  }
```

(el resto de la función, desde `const expiresAt = …`, se queda igual).

- [ ] **Step 7: Anotarse hasta que empieza.** En `src/lib/booking/waitlist.ts`, en `joinWaitlist`, quitar la línea:

```ts
    if (!canOffer(cls.startsAt, now, rules)) throw new UserFacingError('Ya falta poco para esta clase. Si se libera un lugar, lo verás en el horario.');
```

y el import `import { canOffer } from './decide';`, que se queda sin uso. `assertBookable` ya impide anotarse en una clase que empezó, se canceló o se cerró.

- [ ] **Step 8: Correr y ver que pasa todo.**

Run: `P test tests/booking-waitlist.test.ts tests/booking-decide.test.ts tests/booking-rules.test.ts tests/booking-move.test.ts tests/booking-clock.test.ts tests/booking-cancel.test.ts tests/booking-freeze.test.ts tests/alumna-reservar.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. Si alguna otra prueba del 2a contaba con que en la última hora no se avisaba a nadie, leerla: si solo revisa estados de filas o reservas, no cambia; si cuenta avisos, agregarle el `lugar_para_todas` esperado y decirlo en el commit.

- [ ] **Step 9: Commit.**

```bash
git add src/lib/booking/rules.ts src/lib/booking/decide.ts src/lib/booking/notices.ts src/lib/booking/offers.ts src/lib/booking/waitlist.ts src/lib/avisos/canales.ts tests/booking-waitlist.test.ts tests/booking-decide.test.ts tests/booking-rules.test.ts tests/booking-move.test.ts
git commit -m "Lista de espera: cerca de la clase (o siempre, sin turnos) el lugar es para todas, con aviso a la fila; anotarse hasta que empieza"
```

---

### Task 3: El aviso para todas sale a la app y, si no le llegó, por correo

**Files:**
- Modify: `src/lib/avisos/canales.ts` (`CHANNELS` ya trae el renglón desde la tarea 2; aquí `pushMessage`)
- Modify: `src/lib/avisos/vigencia.ts`
- Test: `tests/avisos-canales.test.ts`, `tests/avisos-vigencia.test.ts`

- [ ] **Step 1: Las pruebas que fallan.** En `tests/avisos-canales.test.ts`:

- en la tabla de `it.each`, después de `['lugar_liberado', 'enviar', 'enviar', true],`: `['lugar_para_todas', 'enviar', 'enviar', true],`;
- en «la tabla trae todos los tipos de aviso», sumar `'lugar_para_todas'` a la lista;
- en «cada tipo apaga los suyos…»: `expect(channelsFor('lugar_para_todas', { ...todo, lugar: false })).toMatchObject({ email: 'apagado', push: 'apagado' });`;
- una prueba más:

```ts
  it('«Se liberó un lugar» (para todas) va con urgencia alta y sin Topic: cada uno es otro lugar', () => {
    const n = { id: 'n1', kind: 'lugar_para_todas', title: 'Se liberó un lugar', body: 'x', href: '/clase/x', dedupeKey: 'todas:fila:1' };
    expect(pushMessage(n, at('2026-11-23', '15:30'), at('2026-11-23', '15:00'), 1)).toMatchObject({ urgency: 'high', topic: undefined });
  });
```

En `tests/avisos-vigencia.test.ts`, dentro de `describe('la lista de espera', …)`:

```ts
  it('«Se liberó un lugar» (para todas) sirve hasta la clase mientras siga en la fila', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const key = `todas:${entryId}:${NOW.getTime()}`;
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), NOW)).toEqual(at('2026-11-23', '18:00'));
    // Ya reservó (o salió): ya no sirve.
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), NOW)).toBeNull();
  });
```

- [ ] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts`
Expected: FAIL: la urgencia es `normal` y `deliverableUntil` da 24 horas (no tiene su `case`).

- [ ] **Step 3: La urgencia.** En `pushMessage` (`src/lib/avisos/canales.ts`): `urgency: n.kind === 'lugar_liberado' ? 'high' : 'normal',` → `urgency: n.kind === 'lugar_liberado' || n.kind === 'lugar_para_todas' ? 'high' : 'normal',`. El Topic se queda solo para la oferta (`offer`): cada aviso para todas es otro lugar y no debe reemplazar al anterior.

- [ ] **Step 4: Hasta cuándo sirve.** En `deliverableUntil` (`src/lib/avisos/vigencia.ts`), después del `case 'tiempo_acabado'`:

```ts
    case 'lugar_para_todas': {
      // Mientras siga en la fila (si ya reservó o salió, no) y antes de que empiece la clase (2e-espera, lectura 17).
      const e = await entryClass(db, ref);
      until = e && e.status === 'esperando' && e.classStatus === 'programada' ? earliest(e.startsAt, maxAge) : null;
      break;
    }
```

- [ ] **Step 5: Correr y ver que pasa.**

Run: `P test tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts tests/avisos-entrega.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. El correo usa el mismo armado que los demás (`noticeEmail`; botón «Ver la clase» por su `href`); verlo con `P correos:vista` si ese script arma todos los tipos, y si no, no hace falta.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/avisos/canales.ts src/lib/avisos/vigencia.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts
git commit -m "Avisos: «Se liberó un lugar» para todas sale a la app y, si no le llegó, por correo, mientras siga en la fila"
```

---

### Task 4: Lo que leen las pantallas de la lista

`src/lib/alumna/espera.ts` (nuevo): qué pasa con su saldo si toma el lugar (puro), la lista de una clase para `/clase/[id]` y sus filas para Mis clases y para el aviso al abrir la app. Solo lee, salvo `loadEspera`, que antes vence lo vencido de esa clase (lectura 5).

**Files:**
- Create: `src/lib/alumna/espera.ts`
- Test: `tests/alumna-espera.test.ts` (nuevo)

- [ ] **Step 1: Las pruebas que fallan.** Crear `tests/alumna-espera.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { setting } from '@/db/schema';
import { loadEspera, loadFilas, ofertaUsa } from '@/lib/alumna/espera';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { expireOffers } from '@/lib/booking/clock';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 7, pauses: [], ...o });

describe('qué pasa con su saldo si toma el lugar', () => {
  it.each([
    ['le quedan 7', [pkg({})], 'Usas 1 clase de tu paquete y te quedan 6'],
    ['le quedan 2', [pkg({ balance: 2 })], 'Usas 1 clase de tu paquete y te queda 1'],
    ['le queda 1', [pkg({ balance: 1 })], 'Usas tu última clase'],
    ['con dos paquetes cuenta todas, como el saldo', [pkg({ balance: 1, expiresOn: '2026-12-10' }), pkg({ id: 'p2', balance: 8, expiresOn: '2026-12-30' })], 'Usas 1 clase de tu paquete y te quedan 8'],
    ['Ilimitado', [pkg({ classes: null, balance: 0 })], 'Va con tu Ilimitado'],
    ['sin clases: la frase de Elegir lugar', [pkg({ balance: 0 })], 'Ya no te quedan clases.'],
    ['ese día en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], 'Ese día tu paquete está en pausa.'],
  ] as const)('%s', (_, pkgs, texto) => {
    expect(ofertaUsa([...pkgs], '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30')).toBe(texto);
  });
});

describe('con la base', () => {
  const NOW = at('2026-11-23', '10:00');
  /** El momento en que alguien cancela y se libera un lugar. */
  const T = at('2026-11-24', '09:00');
  const MIN = 60_000;
  const storage = { url: (k: string) => k };
  let db: Db;
  let studio: Studio;
  let cls: string;
  let llena: Filled[];
  let sofia: string;
  let mariana: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    cls = await makeClass(db, studio, '2026-11-25', '18:00');
    llena = await fillClass(db, cls, NOW);
    sofia = await makeStudent(db, 'Sofía');
    mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
  });

  const join = (id: string, now = NOW, classId = cls) => joinWaitlist(db, alumna(id), { studentId: id, classId }, now);
  const liberar = (now = T, quien = llena[0]) => cancelBooking(db, alumna(quien.studentId), { studentId: quien.studentId, bookingId: quien.bookingId }, now);
  const espera = (id: string, now = NOW) => loadEspera(db, cls, id, now, { storage });
  const ensenaLugar = () => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaEnsenaLugar: true } });

  describe('la lista de una clase', () => {
    it('llena y sin anotarse: se puede anotar, por turnos, con los minutos de la oferta y la hora del servidor', async () => {
      expect(await espera(sofia)).toMatchObject({ estado: 'nada', modo: 'turnos', entryId: null, lugar: null, oferta: null, noPuedeAnotarse: null, minutosOferta: 30, ahora: NOW.toISOString() });
    });

    it('en la última hora: para todas, y se puede anotar', async () => {
      expect(await espera(sofia, at('2026-11-25', '17:30'))).toMatchObject({ estado: 'nada', modo: 'todas', noPuedeAnotarse: null });
    });

    it('anotada: en la lista, sin su lugar (el estudio no lo enseña) y sin otras clases', async () => {
      await join(mariana);
      const { entryId } = await join(sofia);
      expect(await espera(sofia)).toMatchObject({ estado: 'en_lista', entryId, lugar: null, otras: [] });
    });

    it('con esperaEnsenaLugar, su lugar cuenta a las que llegaron antes y siguen', async () => {
      await ensenaLugar();
      await join(mariana);
      await join(sofia);
      expect(await espera(sofia)).toMatchObject({ lugar: 2 });
      expect(await espera(mariana)).toMatchObject({ lugar: 1 });
    });

    it('se liberó: la oferta con su reformer, hasta cuándo y qué usa', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      expect(await espera(sofia, new Date(T.getTime() + 5 * MIN))).toMatchObject({
        estado: 'ofrecida',
        entryId,
        oferta: { reformer: llena[0].reformerNumber, expiresAt: new Date(T.getTime() + 30 * MIN).toISOString(), hasta: '9:30 AM', usa: 'Usas 1 clase de tu paquete y te quedan 11' },
      });
    });

    it('se le acabó el tiempo, aunque el reloj no haya pasado: lo vence al abrir y el lugar pasa a la siguiente', async () => {
      const { entryId } = await join(sofia);
      await join(mariana);
      await liberar();
      const tarde = new Date(T.getTime() + 31 * MIN);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'tiempo', entryId, noPuedeAnotarse: null });
      expect(await espera(mariana, tarde)).toMatchObject({ estado: 'ofrecida' });
      // Con el reloj ya pasado, igual.
      await expireOffers(db, tarde);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'tiempo' });
    });

    it('si vencer la oferta choca con otra operación, la página sale igual y dice que se acabó el tiempo', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      const choque = vi.spyOn(db, 'transaction').mockImplementationOnce(async () => {
        throw new Error('choque');
      });
      expect(await espera(sofia, new Date(T.getTime() + 31 * MIN))).toMatchObject({ estado: 'tiempo', entryId });
      expect(choque).toHaveBeenCalled();
      choque.mockRestore();
    });

    it('«Se acabó el tiempo» solo si fue el tiempo: la clase cancelada por el estudio no lo es', async () => {
      await join(sofia);
      await liberar();
      await cancelClass(db, SISTEMA, { classId: cls }, new Date(T.getTime() + MIN));
      expect((await espera(sofia, new Date(T.getTime() + 2 * MIN)))!.estado).toBe('nada');
    });

    it('por qué no se puede anotar, con los textos de anotarse', async () => {
      const nueva = await makeStudent(db, 'Nueva');
      expect((await espera(nueva))!.noPuedeAnotarse).toBe('Para anotarte necesitas tener una clase disponible para ese día.');
      expect((await espera(sofia, at('2026-11-25', '18:05')))!.noPuedeAnotarse).toBe('Esta clase ya empezó.');
      // Nadie en la fila: el lugar que se libera queda libre en el horario.
      await liberar();
      expect((await espera(sofia, T))!.noPuedeAnotarse).toBe('Esta clase todavía tiene lugar: resérvala.');
    });

    it('las clases de ese día que sí tienen lugar, sin esta, con sus coaches', async () => {
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      const tambienLlena = await makeClass(db, studio, '2026-11-25', '08:00');
      await fillClass(db, tambienLlena, NOW);
      await makeClass(db, studio, '2026-11-26', '18:00');
      const e = await espera(sofia);
      expect(e!.otras.map((c) => c.id)).toEqual([otra]);
      expect(e!.coaches.map((c) => c.short)).toEqual(['Gaby']);
    });

    it('una clase que no existe no es nada', async () => {
      expect(await loadEspera(db, 'x', sofia, NOW, { storage })).toBeNull();
      expect(await loadEspera(db, '00000000-0000-4000-8000-000000000000', sofia, NOW, { storage })).toBeNull();
    });
  });

  describe('sus filas (Mis clases y al abrir la app)', () => {
    it('las que esperan y las que tienen oferta, por hora de la clase; solo las ofertas si se pide', async () => {
      const temprano = await makeClass(db, studio, '2026-11-25', '08:00');
      const llenaTemprano = await fillClass(db, temprano, NOW);
      const tarde = await join(sofia);
      const { entryId } = await join(sofia, NOW, temprano);
      await liberar(T, llenaTemprano[0]);
      const ahora = new Date(T.getTime() + MIN);
      const filas = await loadFilas(db, sofia, ahora);
      expect(filas.map((f) => [f.classId, f.estado])).toEqual([
        [temprano, 'ofrecida'],
        [cls, 'esperando'],
      ]);
      expect(filas[0]).toMatchObject({ entryId, date: '2026-11-25', time: '08:00', duration: 50, coachName: 'Gaby', lugar: null });
      expect(filas[0].oferta).toEqual({ reformer: llenaTemprano[0].reformerNumber, expiresAt: new Date(T.getTime() + 30 * MIN).toISOString(), hasta: '9:30 AM', usa: 'Usas 1 clase de tu paquete y te quedan 11' });
      expect(filas[1]).toMatchObject({ entryId: tarde.entryId, oferta: null });
      expect((await loadFilas(db, sofia, ahora, { soloOfertas: true })).map((f) => f.classId)).toEqual([temprano]);
    });

    it('sin la oferta que ya pasó de su hora, la fila de la que salió ni la de una clase cancelada', async () => {
      await join(sofia);
      await liberar();
      expect(await loadFilas(db, sofia, new Date(T.getTime() + 31 * MIN))).toEqual([]);
      const m = await join(mariana, T);
      await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T);
      expect(await loadFilas(db, mariana, T)).toEqual([]);
      const otra = await makeClass(db, studio, '2026-11-26', '18:00');
      await fillClass(db, otra, NOW);
      await join(mariana, NOW, otra);
      await cancelClass(db, SISTEMA, { classId: otra }, T);
      expect(await loadFilas(db, mariana, T)).toEqual([]);
    });

    it('con esperaEnsenaLugar, cada fila que espera trae su lugar', async () => {
      await ensenaLugar();
      await join(mariana);
      await join(sofia);
      expect((await loadFilas(db, sofia, NOW))[0]).toMatchObject({ estado: 'esperando', lugar: 2 });
    });

    it('con su Ilimitado ya usado ese día no se le ofrece (couldTake del 2a): su fila sigue esperando', async () => {
      const ili = await makeStudent(db, 'Ili');
      await grantPackage(db, SISTEMA, { studentId: ili, typeKey: 'ilimitado' }, NOW);
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      const { entryId } = await join(ili);
      await book(db, alumna(ili), { studentId: ili, classId: otra }, NOW);
      await liberar();
      const [fila] = await loadFilas(db, ili, T);
      expect(fila).toMatchObject({ entryId, estado: 'esperando', oferta: null });
    });
  });
});
```

- [ ] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-espera.test.ts`
Expected: FAIL: no existe `@/lib/alumna/espera`.

- [ ] **Step 3: El archivo.** Crear `src/lib/alumna/espera.ts`:

```ts
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { classSession, reformer, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { availablePackage, loadPackages, takenReformers, usedThatDay, type ClassRow } from '@/lib/booking/core';
import { modoEspera, pickPackage, type PackageView } from '@/lib/booking/decide';
import { tiempoKey } from '@/lib/booking/notices';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { creditFor } from './clase';
import { loadHorario, type ClassView, type CoachView } from './horario';
import { errorSummary } from './safe-log';
import { clasesQuedan } from './saldo';

/*
 * La lista de espera, como la pintan las pantallas de la alumna (spec 2A, regla 7 y sección 5, «Lista de espera»).
 * Lo que decide (anotarse, ofrecer por turnos o avisar a todas, vencer, tomar, soltar) es del módulo de reglas:
 * `src/lib/booking/waitlist.ts` y `offers.ts`. Aquí se lee y se traduce. Como `horario.ts`, lo que sale de aquí se
 * puede mandar al navegador: las horas van como texto (ISO), sin fechas de JavaScript.
 */

const OPEN = ['esperando', 'ofrecida'];

/** Una oferta en pie: el reformer apartado, hasta cuándo y qué pasa con su saldo si lo toma. */
export type Oferta = {
  reformer: number;
  /** Hasta cuándo, en ISO. El reloj cuenta con esto y con la hora del servidor (lectura 8), no con la del aparato. */
  expiresAt: string;
  /** «9:30 AM», para «Te lo guardamos hasta las 9:30 AM». */
  hasta: string;
  /** «Usas 1 clase de tu paquete y te quedan 6» (`ofertaUsa`). */
  usa: string;
};

/**
 * Lo que pasa con su saldo si toma el lugar («Usas 1 clase de tu paquete y te quedan 6», línea de dirección).
 * El paquete sale de la misma regla que usa `acceptOffer` (`pickPackage`, reglas 1 y 2) y lo que le queda se cuenta
 * como el saldo (`clasesQuedan`). Sin clase para ese día, la frase de Elegir lugar (`creditFor`): si toca «Tomar mi
 * lugar», el lugar pasa a la siguiente (lectura 14).
 */
export function ofertaUsa(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): string {
  const credit = creditFor(pkgs, date, used, rules, today);
  if (credit.kind === 'sin') return credit.text;
  if (pickPackage(pkgs, date, used, rules)?.classes === null) return 'Va con tu Ilimitado';
  const left = clasesQuedan(pkgs, today) - 1;
  if (left <= 0) return 'Usas tu última clase';
  return `Usas 1 clase de tu paquete y te ${left === 1 ? 'queda 1' : `quedan ${left}`}`;
}

/** Su lugar en la fila: 1 más las que llegaron antes y siguen en ella, esperando o con oferta (lectura 12). */
async function lugarEnFila(db: DbOrTx, classId: string, position: number): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), inArray(waitlistEntry.status, OPEN), lt(waitlistEntry.position, position)));
  return r.n + 1;
}

async function ofertaDe(db: DbOrTx, studentId: string, p: { date: string; reformer: number; expiresAt: Date }, pkgs: PackageView[], rules: BookingRules, today: string): Promise<Oferta> {
  return {
    reformer: p.reformer,
    expiresAt: p.expiresAt.toISOString(),
    hasta: timeLabel(studioTime(p.expiresAt)),
    usa: ofertaUsa(pkgs, p.date, await usedThatDay(db, studentId, p.date), rules, today),
  };
}

/** ¿Le llegó «Se acabó el tiempo» de esa fila? Solo `expireOffer` lo deja (lectura 4). */
async function tuvoTiempoAcabado(db: DbOrTx, studentId: string, entryId: string): Promise<boolean> {
  const [n] = await db
    .select({ id: studentNotification.id })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.dedupeKey, tiempoKey(entryId))))
    .limit(1);
  return !!n;
}

/**
 * Por qué no se puede anotar (o anotar otra vez), con los textos y en el orden de `joinWaitlist`; null si puede.
 * «Ya tienes lugar» y «ya estás en la lista» no se revisan aquí: la página resuelve antes esos casos (lectura 9)
 * y `joinWaitlist` los frena igual. Se puede hasta que empieza la clase (lectura 18).
 */
async function porQueNoSeAnota(db: DbOrTx, cls: ClassRow, studentId: string, rules: BookingRules, now: Date): Promise<string | null> {
  try {
    assertBookable(cls, now, rules);
  } catch (err) {
    if (err instanceof UserFacingError) return err.message;
    throw err;
  }
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  if (inUse.some((r) => !taken.has(r.id))) return TODAVIA_HAY_LUGAR;
  if (!(await availablePackage(db, studentId, cls.localDate, rules))) return SIN_CLASE_PARA_ANOTARSE;
  return null;
}

export type EsperaEstado = 'nada' | 'en_lista' | 'ofrecida' | 'tiempo';

/** La lista de espera de una clase, para esa alumna (`/clase/[id]`). */
export type Espera = {
  /** `nada`: no está en la lista. `en_lista`: anotada. `ofrecida`: se liberó su lugar. `tiempo`: se le acabó el tiempo. */
  estado: EsperaEstado;
  /** Cómo se reparte ahora un lugar que se libere (lectura 17): por turnos o para todas. Cambia los textos de «llena». */
  modo: 'turnos' | 'todas';
  /** Su fila, en `en_lista`, `ofrecida` y `tiempo`. */
  entryId: string | null;
  /** Su lugar en la fila, solo con `en_lista` y la regla `esperaEnsenaLugar` encendida (lectura 12). */
  lugar: number | null;
  oferta: Oferta | null;
  /** Con `nada` y `tiempo`: por qué no se puede anotar, con el texto de `joinWaitlist`; null si puede. */
  noPuedeAnotarse: string | null;
  /** Con `nada` y `tiempo`: las clases de ese día que sí tienen lugar (lectura 10), con sus coaches. */
  otras: ClassView[];
  coaches: CoachView[];
  /** «Tendrás 30 minutos para tomar el lugar» (regla `esperaMinutosOferta`). */
  minutosOferta: number;
  /** La hora del servidor al leer, en ISO (lectura 8). */
  ahora: string;
};

/**
 * La lista de espera de una clase, para esa alumna. null si la clase no existe.
 * Antes de leer vence, como lo haría el reloj, las ofertas de esa clase que ya pasaron de su hora (`settleDueOffers`:
 * su aviso sale y el lugar pasa a la siguiente), para que lo que se ve sea lo que pasaría al tocar (lectura 5).
 * Si eso choca con otra operación, la página sale igual. Por eso recibe la base y no una transacción.
 */
export async function loadEspera(db: Db, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Espera | null> {
  if (!isUuid(classId)) return null;
  try {
    await settleDueOffers(db, classId, now);
  } catch (err) {
    console.error('[alumna] no se pudieron vencer las ofertas al abrir la clase:', errorSummary(err));
  }
  const [cls] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const base: Espera = {
    estado: 'nada',
    modo: modoEspera(cls.startsAt, now, rules),
    entryId: null,
    lugar: null,
    oferta: null,
    noPuedeAnotarse: null,
    otras: [],
    coaches: [],
    minutosOferta: rules.esperaMinutosOferta,
    ahora: now.toISOString(),
  };

  // Su última fila en esta clase: si se anotó otra vez, la nueva.
  const [last] = await db
    .select()
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.studentId, studentId)))
    .orderBy(desc(waitlistEntry.position))
    .limit(1);
  if (last?.status === 'esperando') {
    return { ...base, estado: 'en_lista', entryId: last.id, lugar: rules.esperaEnsenaLugar ? await lugarEnFila(db, cls.id, last.position) : null };
  }
  if (last?.status === 'ofrecida' && last.reformerId && last.offerExpiresAt && last.offerExpiresAt.getTime() > now.getTime()) {
    const [r] = await db.select({ number: reformer.number }).from(reformer).where(eq(reformer.id, last.reformerId));
    const oferta = await ofertaDe(db, studentId, { date: cls.localDate, reformer: r.number, expiresAt: last.offerExpiresAt }, await loadPackages(db, studentId), rules, studioDate(now));
    return { ...base, estado: 'ofrecida', entryId: last.id, oferta };
  }

  let out = base;
  // Una oferta que sigue «ofrecida» aquí ya pasó de su hora (no se pudo vencer arriba): para ella, se acabó el tiempo.
  if (last && (last.status === 'ofrecida' || (last.status === 'vencida' && (await tuvoTiempoAcabado(db, studentId, last.id))))) {
    out = { ...base, estado: 'tiempo', entryId: last.id };
  }
  out.noPuedeAnotarse = await porQueNoSeAnota(db, cls, studentId, rules, now);
  const h = await loadHorario(db, studentId, now, { storage: opts.storage, rules });
  const otras = (h.days.find((d) => d.date === cls.localDate)?.classes ?? []).filter((c) => c.id !== cls.id && (c.state === 'libre' || c.state === 'ultimo'));
  return { ...out, otras, coaches: h.coaches.filter((c) => otras.some((o) => o.coachId === c.id)) };
}

/** Una fila suya en una lista de espera (Mis clases y el aviso al abrir la app). */
export type MiFila = {
  entryId: string;
  classId: string;
  /** Día de Cancún. */
  date: string;
  /** "18:00" */
  time: string;
  duration: number;
  coachId: string;
  /** El nombre completo; la pantalla usa `coachViews` del 2c. */
  coachName: string;
  estado: 'esperando' | 'ofrecida';
  /** Solo con `esperando` y la regla `esperaEnsenaLugar` encendida (lectura 12). */
  lugar: number | null;
  oferta: Oferta | null;
};

/**
 * Sus filas en pie, por hora de la clase: las que esperan y las que tienen una oferta que todavía no pasa de su hora,
 * de clases que el estudio no canceló y que no han empezado. Con `soloOfertas`, solo las de oferta (el aviso al abrir
 * la app, lectura 13). No vence nada: una oferta pasada de su hora simplemente no sale (lectura 5).
 */
export async function loadFilas(db: DbOrTx, studentId: string, now: Date, opts: { soloOfertas?: boolean } = {}): Promise<MiFila[]> {
  const enPie = and(eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now));
  const rows = await db
    .select({
      entryId: waitlistEntry.id,
      position: waitlistEntry.position,
      status: waitlistEntry.status,
      offerExpiresAt: waitlistEntry.offerExpiresAt,
      reformer: reformer.number,
      classId: classSession.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      duration: classSession.durationMinutes,
      coachId: classSession.coachId,
      coachName: teamMember.name,
    })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .leftJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
    .where(
      and(
        eq(waitlistEntry.studentId, studentId),
        opts.soloOfertas ? enPie : or(eq(waitlistEntry.status, 'esperando'), enPie),
        eq(classSession.status, 'programada'),
        gt(classSession.startsAt, now),
      ),
    )
    .orderBy(asc(classSession.startsAt));
  if (rows.length === 0) return [];
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = rows.some((r) => r.status === 'ofrecida') ? await loadPackages(db, studentId) : [];
  const out: MiFila[] = [];
  for (const r of rows) {
    const oferta =
      r.status === 'ofrecida' && r.reformer !== null && r.offerExpiresAt ? await ofertaDe(db, studentId, { date: r.date, reformer: r.reformer, expiresAt: r.offerExpiresAt }, pkgs, rules, today) : null;
    out.push({
      entryId: r.entryId,
      classId: r.classId,
      date: r.date,
      time: studioTime(r.startsAt),
      duration: r.duration,
      coachId: r.coachId,
      coachName: r.coachName,
      estado: oferta ? 'ofrecida' : 'esperando',
      lugar: !oferta && rules.esperaEnsenaLugar ? await lugarEnFila(db, r.classId, r.position) : null,
      oferta,
    });
  }
  return out;
}
```

- [ ] **Step 4: Correr y ver que pasan.**

Run: `P test tests/alumna-espera.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

Si «se le acabó el tiempo…» falla porque `mariana` no queda `ofrecida`: revisar que `loadEspera` llama `settleDueOffers` **antes** de leer (lectura 5). Si «las clases de ese día…» trae la clase de las 8:00: revisar el filtro de `state` (`libre` y `ultimo`, sin `llena`). Si `vi.spyOn(db, 'transaction')` no toma con el objeto de PGlite, envolver la base en `Object.assign(Object.create(db) as Db, { transaction: async () => { throw new Error('choque'); } })` y pasar esa a `loadEspera`.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/espera.ts tests/alumna-espera.test.ts
git commit -m "Lista de espera: lo que leen las pantallas (la lista de una clase, por turnos o para todas, sus filas y qué usa si toma el lugar)"
```

---

### Task 5: Mis clases trae sus filas y el horario sabe en qué listas está

`loadMisClases` (2d) suma `espera` (sus filas, para `espera-mis` y `espera-mis-libre`) y `ahora` (la hora del servidor, para el contador «te quedan 29:39»); cada clase del horario (`ClassView`, 2c) suma `lista`. Solo se agregan campos: no cambia nada de lo que ya traían.

**Files:**
- Modify: `src/lib/alumna/mis-clases.ts`
- Modify: `src/lib/alumna/horario.ts` (imports, tipo `ClassView` y `loadHorario`)
- Test: `tests/alumna-espera.test.ts`

- [ ] **Step 1: Las pruebas que fallan.** En `tests/alumna-espera.test.ts`, dentro de `describe('con la base', …)`, después de `describe('sus filas …')`:

```ts
  describe('Mis clases y el horario', () => {
    it('Mis clases trae sus filas, como loadFilas, y la hora del servidor', async () => {
      await join(sofia);
      const m = await loadMisClases(db, sofia, NOW);
      expect(m.espera).toEqual(await loadFilas(db, sofia, NOW));
      expect(m.espera.map((f) => f.classId)).toEqual([cls]);
      expect(m.ahora).toBe(NOW.toISOString());
    });

    it('el horario dice en qué listas está: esperando u ofrecida; nada en las demás ni sin cuenta', async () => {
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      await join(sofia);
      const de = async (id: string, now: Date, quien: string | null = sofia) =>
        (await loadHorario(db, quien, now, { storage })).days.flatMap((d) => d.classes).find((c) => c.id === id)!;
      expect(await de(cls, NOW)).toMatchObject({ state: 'llena', lista: 'esperando' });
      expect((await de(otra, NOW)).lista).toBeNull();
      expect((await de(cls, NOW, null)).lista).toBeNull();
      await liberar();
      // Su reformer apartado sigue contando como ocupado (lectura 11): la clase se ve llena, con su oferta.
      expect(await de(cls, new Date(T.getTime() + MIN))).toMatchObject({ state: 'llena', lista: 'ofrecida' });
      // Pasada su hora, ya no.
      expect((await de(cls, new Date(T.getTime() + 31 * MIN))).lista).toBeNull();
    });
  });
```

Y en los imports del archivo:

```ts
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
```

- [ ] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-espera.test.ts`
Expected: FAIL: `m.espera`, `m.ahora` y `lista` son `undefined`.

- [ ] **Step 3: Mis clases.** En `src/lib/alumna/mis-clases.ts`:

- agregar el import `import { loadFilas, type MiFila } from './espera';`;
- en el tipo `MisClases`, después de `proximas: MiClase[];`:

```ts
  /** Sus filas en listas de espera (2e-espera): las que esperan y las que tienen oferta, por hora de la clase. */
  espera: MiFila[];
  /** La hora del servidor al leer, en ISO: el contador de una oferta cuenta con ella (2e-espera, lectura 8). */
  ahora: string;
```

- en `loadMisClases`, en el `return` final, después de `proximas,`: `espera: await loadFilas(db, studentId, now),` y `ahora: now.toISOString(),`.

- [ ] **Step 4: El horario.** En `src/lib/alumna/horario.ts`:

- los imports de drizzle y del esquema pasan a ser:

```ts
import { and, asc, eq, gt, gte, inArray, lte, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, teamMember, waitlistEntry } from '@/db/schema';
```

- en el tipo `ClassView`, después de `myReformer: number | null;`:

```ts
  /** Si está en su lista de espera (2e-espera): anotada (`esperando`) o con una oferta que no ha pasado de su hora (`ofrecida`). */
  lista: 'esperando' | 'ofrecida' | null;
```

- en `loadHorario`, después de `const myReformer = new Map(mine.map((m) => [m.classId, m.number]));`:

```ts
  // Sus listas de espera (2e-espera). Una oferta pasada de su hora ya no cuenta, igual que en `takenReformers` con `now`.
  const filas = studentId
    ? await db
        .select({ classId: waitlistEntry.classId, status: waitlistEntry.status })
        .from(waitlistEntry)
        .where(
          and(
            eq(waitlistEntry.studentId, studentId),
            inArray(waitlistEntry.classId, ids),
            or(eq(waitlistEntry.status, 'esperando'), and(eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now))),
          ),
        )
    : [];
  const lista = new Map(filas.map((f) => [f.classId, f.status as 'esperando' | 'ofrecida']));
```

- y en `const view: ClassView = { … }`, después de `myReformer: own,`: `lista: lista.get(r.id) ?? null,`.

- [ ] **Step 5: Correr y ver que pasa todo.**

Run: `P test tests/alumna-espera.test.ts tests/alumna-horario.test.ts tests/alumna-mis-clases.test.ts tests/alumna-congelar.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-clase.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. Las pruebas del 2c y del 2d usan `toMatchObject` o eligen campos: los campos nuevos no las rompen. Si alguna compara un `ClassView` completo con `toEqual`, agregarle `lista: null`.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/alumna/mis-clases.ts src/lib/alumna/horario.ts tests/alumna-espera.test.ts
git commit -m "Lista de espera: Mis clases trae sus filas y la hora del servidor; el horario sabe en qué listas está"
```

---

### Task 6: Anotarse, salir y tomar el lugar

Tres operaciones de la alumna encima de las del 2a, siempre por la alumna de la sesión: traducen lo que llega del navegador (con mensajes en español) y lo que contesta el 2a a lo que pinta la pantalla. **Aquí se descuenta la clase** (al tomar el lugar, dentro de `acceptOffer`): tocar dos veces no descuenta dos (lectura 6), y soltar un lugar que ya tomó se lo dice en vez de callarse (lectura 7).

**Files:**
- Modify: `src/lib/alumna/espera.ts` (imports y operaciones al final)
- Test: `tests/alumna-espera.test.ts`

- [ ] **Step 1: Las pruebas que fallan.** En `tests/alumna-espera.test.ts`, dentro de `describe('con la base', …)`, al final:

```ts
  describe('anotarse, salir y tomar el lugar', () => {
    const misReservas = async (id: string) => (await db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.studentId, id)))).filter((b) => b.status === 'reservada');
    const saldo = async (id: string) => (await loadPackages(db, id)).reduce((s, p) => s + p.balance, 0);

    it('anotarse no cuesta; sin clase elegida, en español', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      expect((await espera(sofia))!.entryId).toBe(entryId);
      expect(await saldo(sofia)).toBe(12);
      await expect(anotarme(db, sofia, {}, NOW)).rejects.toThrow('Elige una clase.');
      await expect(anotarme(db, sofia, null, NOW)).rejects.toThrow('Elige una clase.');
    });

    it('tomar el lugar: descuenta una clase, reserva ese reformer y la fila ya no cuenta', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const ahora = new Date(T.getTime() + 5 * MIN);
      expect(await tomarLugar(db, sofia, { entryId }, ahora)).toEqual({ kind: 'hecha', classId: cls, reformerNumber: llena[0].reformerNumber });
      expect(await saldo(sofia)).toBe(11);
      expect(await misReservas(sofia)).toHaveLength(1);
      // Su fila quedó «aceptada»: ya no está en la lista (la página enseña «Ya tienes lugar», lectura 9).
      expect((await espera(sofia, ahora))!.estado).toBe('nada');
    });

    it('tocar dos veces «Tomar mi lugar»: la segunda dice lo mismo y no descuenta otra vez', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const a = await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 5 * MIN));
      const b = await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 6 * MIN));
      expect(b).toEqual(a);
      expect(await saldo(sofia)).toBe(11);
      expect(await misReservas(sofia)).toHaveLength(1);
    });

    it('tomarlo tarde: se acabó el tiempo y no descuenta nada', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      expect(await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 31 * MIN))).toEqual({ kind: 'tiempo' });
      expect(await saldo(sofia)).toBe(12);
      expect(await misReservas(sofia)).toHaveLength(0);
    });

    it('sin clase para ese día al tomarlo: no descuenta y el lugar pasa a la siguiente', async () => {
      const una = await makeStudent(db, 'Una');
      await grantPackage(db, SISTEMA, { studentId: una, typeKey: 'muestra' }, NOW);
      const { entryId } = await anotarme(db, una, { classId: cls }, NOW);
      await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      // Mientras tanto usa su única clase en otra.
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      await book(db, alumna(una), { studentId: una, classId: otra }, T);
      expect(await tomarLugar(db, una, { entryId }, new Date(T.getTime() + MIN))).toEqual({ kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR });
      expect(await saldo(una)).toBe(0);
      expect((await espera(mariana, new Date(T.getTime() + MIN)))!.estado).toBe('ofrecida');
    });

    it('«No lo quiero»: suelta el lugar de una vez y pasa a la siguiente; tocar otra vez no es error', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + MIN))).toEqual({ kind: 'fuera' });
      expect((await espera(mariana, new Date(T.getTime() + MIN)))!.estado).toBe('ofrecida');
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'fuera' });
      expect(await saldo(sofia)).toBe(12);
    });

    it('«No lo quiero» después de tomar el lugar en otro aparato: no suelta nada y se lo dice', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + MIN));
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'ya_tomado', classId: cls, reformerNumber: llena[0].reformerNumber });
      expect(await misReservas(sofia)).toHaveLength(1);
      expect(await saldo(sofia)).toBe(11);
      expect(YA_TOMADO).toBe('Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.');
    });

    it('la fila de otra alumna no existe para ella', async () => {
      const { entryId } = await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      await expect(tomarLugar(db, sofia, { entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
      await expect(tomarLugar(db, sofia, {}, T)).rejects.toThrow('Ya no estás en esa lista.');
      // Salir de una fila ajena no hace nada (y no dice nada).
      expect(await salirDeLista(db, sofia, { entryId }, T)).toEqual({ kind: 'fuera' });
      expect((await espera(mariana, T))!.estado).toBe('ofrecida');
    });
  });
```

Y en los imports del archivo: `import { and, eq } from 'drizzle-orm';`, `booking` en el import de `@/db/schema` (queda `import { booking, setting } from '@/db/schema';`), `import { loadPackages } from '@/lib/booking/core';`, y el import de `@/lib/alumna/espera` pasa a:

```ts
import { SIN_CLASE_AL_TOMAR, YA_TOMADO, anotarme, loadEspera, loadFilas, ofertaUsa, salirDeLista, tomarLugar } from '@/lib/alumna/espera';
```

- [ ] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-espera.test.ts`
Expected: FAIL: `anotarme`, `salirDeLista`, `tomarLugar`, `SIN_CLASE_AL_TOMAR` y `YA_TOMADO` no existen.

- [ ] **Step 3: Los imports.** En `src/lib/alumna/espera.ts`, cambiar estas líneas de arriba:

```ts
import { classSession, reformer, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
```

```ts
import { SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR } from '@/lib/booking/waitlist';
```

```ts
import { isUuid } from '@/lib/validation';
```

por:

```ts
import { booking, classSession, reformer, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
```

```ts
import { NOT_IN_LIST, NotInListError, SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR, acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
```

```ts
import { isUuid, parseInput } from '@/lib/validation';
```

y agregar `import { z } from 'zod';` debajo del import de `drizzle-orm`.

- [ ] **Step 4: Las operaciones.** Al final de `src/lib/alumna/espera.ts`:

```ts
// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`).
const ELIGE_CLASE = 'Elige una clase.';
const anotarmeSchema = z.object({ classId: z.string({ error: ELIGE_CLASE }).min(1, ELIGE_CLASE) }, { error: ELIGE_CLASE });
const filaSchema = z.object({ entryId: z.string({ error: NOT_IN_LIST }).min(1, NOT_IN_LIST) }, { error: NOT_IN_LIST });

/**
 * Anotarse en la lista de una clase llena, siempre por la alumna de la sesión. No cuesta (lectura 1) y se puede hasta
 * que empieza la clase (lectura 18).
 */
export async function anotarme(db: Db, studentId: string, raw: unknown, now: Date): Promise<{ entryId: string }> {
  const { classId } = parseInput(anotarmeSchema, raw);
  return joinWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, classId }, now);
}

/** Su reserva en pie en la clase de esa fila, si la fila ya se cerró porque tomó el lugar (o reservó por su cuenta). */
async function reservaDeLaFila(db: DbOrTx, entryId: string, studentId: string): Promise<{ classId: string; reformerNumber: number } | null> {
  if (!isUuid(entryId)) return null;
  const [row] = await db
    .select({ classId: booking.classId, reformerNumber: reformer.number })
    .from(waitlistEntry)
    .innerJoin(booking, and(eq(booking.classId, waitlistEntry.classId), eq(booking.studentId, waitlistEntry.studentId)))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'aceptada'), eq(booking.status, 'reservada')));
  return row ?? null;
}

/** Lectura 7. Texto por revisar con Fable. */
export const YA_TOMADO = 'Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.';

export type SalirResult =
  /** Salió de la lista, o ya no estaba (tocó dos veces, se le acabó el tiempo, o la fila no es suya). */
  | { kind: 'fuera' }
  /** Ya había tomado ese lugar (en otro aparato, o reservó la clase): su reserva sigue en pie. La pantalla dice `YA_TOMADO`. */
  | { kind: 'ya_tomado'; classId: string; reformerNumber: number };

/**
 * «Salir de la lista», «Ya no puedo» y «No lo quiero»: sale de la fila y, si tenía un lugar apartado, pasa de una vez
 * a la siguiente (lectura 2). Si ya no estaba, no es error (lectura 7), salvo que ya tomó ese lugar: entonces no se
 * suelta nada y se le dice, para que no deje de ir creyendo que lo soltó.
 */
export async function salirDeLista(db: Db, studentId: string, raw: unknown, now: Date): Promise<SalirResult> {
  const { entryId } = parseInput(filaSchema, raw);
  try {
    await leaveWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, entryId }, now);
    return { kind: 'fuera' };
  } catch (err) {
    if (!(err instanceof NotInListError)) throw err;
    const ya = await reservaDeLaFila(db, entryId, studentId);
    return ya ? { kind: 'ya_tomado', ...ya } : { kind: 'fuera' };
  }
}

/** Lectura 14. No está en el diseño: va a `PENDIENTES-FABLE.md`. */
export const SIN_CLASE_AL_TOMAR = 'Ya no tienes una clase disponible para ese día, así que el lugar pasó a quien seguía en la lista.';

export type TomarResult =
  /** Tomó el lugar: aquí se descontó la clase. La pantalla lleva a la reserva hecha. */
  | { kind: 'hecha'; classId: string; reformerNumber: number }
  /** Ya no se pudo tomar (se acabó el tiempo, o la clase se canceló o empezó): no se descontó nada. La pantalla se vuelve a pintar (lectura 19). */
  | { kind: 'tiempo' }
  /** Ya no tenía clase para ese día: no se descontó nada y el lugar pasó a la siguiente. */
  | { kind: 'sin_clase'; text: string };

/**
 * «Tomar mi lugar», siempre por la alumna de la sesión. La clase se descuenta dentro de `acceptOffer` (2a), con la
 * clase y la alumna bloqueadas: una sola vez aunque toque dos veces o en dos aparatos (lectura 6). La segunda vez el
 * 2a contesta «ya no estás en esa lista» (su fila ya está «aceptada»): si tiene su reserva en esa clase, es lo mismo
 * que la primera, «hecha».
 */
export async function tomarLugar(db: Db, studentId: string, raw: unknown, now: Date): Promise<TomarResult> {
  const { entryId } = parseInput(filaSchema, raw);
  try {
    const r = await acceptOffer(db, { kind: 'alumna', id: studentId }, { studentId, entryId }, now);
    if (!r.ok) return r.reason === 'sin_clase' ? { kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR } : { kind: 'tiempo' };
    const [b] = await db.select({ classId: booking.classId }).from(booking).where(eq(booking.id, r.booking.bookingId));
    return { kind: 'hecha', classId: b.classId, reformerNumber: r.booking.reformerNumber };
  } catch (err) {
    if (!(err instanceof NotInListError)) throw err;
    const ya = await reservaDeLaFila(db, entryId, studentId);
    if (ya) return { kind: 'hecha', ...ya };
    throw err;
  }
}
```

`acceptOffer` puede lanzar además «Esta clase está llena.» (`ClassFullError`) si el estudio sacó de uso el reformer apartado y no queda otro libre; su oferta sigue hasta su hora. Pasa tal cual como error de la acción (la tarea 11 lo pinta).

- [ ] **Step 5: Correr y ver que pasan.**

Run: `P test tests/alumna-espera.test.ts tests/booking-waitlist.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/alumna/espera.ts tests/alumna-espera.test.ts
git commit -m "Lista de espera: anotarse, salir y tomar el lugar por la alumna de la sesión, sin descontar dos veces"
```

---

### Task 7: Las acciones de servidor

**Files:**
- Create: `src/app/alumna/_acciones/espera.ts`
- Test: `tests/alumna-espera-acciones.test.ts` (nuevo)

- [ ] **Step 1: La prueba que falla.** Crear `tests/alumna-espera-acciones.test.ts`. Las acciones usan la hora real (`new Date()`), así que la clase va dos días adelante de hoy:

```ts
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled } from './helpers/booking';
import { createTestDb } from './helpers/db';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean }, refresh: 0 }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', async (original) => ({
  ...(await original<typeof import('next/cache')>()),
  refresh: () => {
    state.refresh++;
  },
}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/espera');

let db: Db;
let sofia: string;
let pkg: string;
let cls: string;
let llena: Filled[];

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  const studio = await makeStudio(db);
  const now = new Date();
  cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
  llena = await fillClass(db, cls, now);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
  state.alumna = { id: sofia, profileComplete: true };
  state.refresh = 0;
});
afterAll(() => {
  g.__lumaDb = undefined;
});

const liberar = () => cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, new Date());
const anotada = async () => {
  const r = await acciones.anotarmeAction({ classId: cls });
  if (!r.ok) throw new Error(r.message);
  return r.data.entryId;
};

describe('las acciones de la lista de espera', () => {
  it('anotarse no cuesta y vuelve a pintar; sin clase elegida, en español y sin volver a pintar', async () => {
    await anotada();
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(state.refresh).toBe(1);
    expect(await acciones.anotarmeAction({})).toMatchObject({ ok: false, message: 'Elige una clase.' });
    expect(state.refresh).toBe(1);
  });

  it('tomar el lugar: hecha, descuenta una vez aunque toque dos veces, y vuelve a pintar', async () => {
    const entryId = await anotada();
    await liberar();
    const a = await acciones.tomarLugarAction({ entryId });
    const b = await acciones.tomarLugarAction({ entryId });
    expect(a).toEqual({ ok: true, data: { kind: 'hecha', classId: cls, reformerNumber: llena[0].reformerNumber } });
    expect(b).toEqual(a);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.studentId, sofia)))).toHaveLength(1);
    expect(state.refresh).toBe(3);
  });

  it('salir dos veces no es error; después de tomar el lugar, se lo dice', async () => {
    const entryId = await anotada();
    expect(await acciones.salirDeListaAction({ entryId })).toEqual({ ok: true, data: { kind: 'fuera' } });
    expect(await acciones.salirDeListaAction({ entryId })).toEqual({ ok: true, data: { kind: 'fuera' } });
    const otra = await anotada();
    await liberar();
    await acciones.tomarLugarAction({ entryId: otra });
    expect(await acciones.salirDeListaAction({ entryId: otra })).toEqual({ ok: true, data: { kind: 'ya_tomado', classId: cls, reformerNumber: llena[0].reformerNumber } });
  });

  it('la fila de otra alumna no existe para ella; sin sesión, a entrar', async () => {
    const entryId = await anotada();
    await liberar();
    state.alumna = { id: await makeStudent(db, 'Mariana'), profileComplete: true };
    expect(await acciones.tomarLugarAction({ entryId })).toMatchObject({ ok: false, message: 'Ya no estás en esa lista.' });
    state.alumna = null;
    expect(await acciones.tomarLugarAction({ entryId })).toMatchObject({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(await balanceOf(db, pkg)).toBe(12);
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-espera-acciones.test.ts`
Expected: FAIL: no existe `@/app/alumna/_acciones/espera`.

- [ ] **Step 3: Las acciones.** Crear `src/app/alumna/_acciones/espera.ts`:

```ts
'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { anotarme, salirDeLista, tomarLugar, type SalirResult, type TomarResult } from '@/lib/alumna/espera';

/*
 * La lista de espera desde la app (2e-espera). Siempre por la alumna de la sesión: del navegador solo llegan la clase
 * o la fila. Cada una vuelve a pintar la página y el armazón (el saldo del menú) cuando algo cambió (lectura 16);
 * con error, no. `refresh` no lanza: la acción sigue y devuelve su resultado en la misma respuesta.
 */

/** «Anotarme en la lista de espera» y «Anotarme otra vez». */
export async function anotarmeAction(raw: unknown): Promise<ActionResult<{ entryId: string }>> {
  return runAlumnaAction(async (alumna) => {
    const r = await anotarme(db, alumna.id, raw, new Date());
    refresh();
    return r;
  });
}

/** «Salir de la lista», «Ya no puedo» y «No lo quiero». Con `ya_tomado`, la pantalla dice `YA_TOMADO` (lectura 7). */
export async function salirDeListaAction(raw: unknown): Promise<ActionResult<SalirResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await salirDeLista(db, alumna.id, raw, new Date());
    refresh();
    return r;
  });
}

/** «Tomar mi lugar». Con `hecha`, la pantalla lleva a `/clase/<id>/hecha`; con lo demás, se vuelve a pintar. */
export async function tomarLugarAction(raw: unknown): Promise<ActionResult<TomarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await tomarLugar(db, alumna.id, raw, new Date());
    // La fila cambió en los tres casos (y con `hecha`, el saldo): el lugar pasó a ella o a la siguiente.
    refresh();
    return r;
  });
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/alumna-espera-acciones.test.ts tests/write-guard.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores (`write-guard` revisa que cada acción pase por `runAlumnaAction`).

- [ ] **Step 5: Commit.**

```bash
git add src/app/alumna/_acciones/espera.ts tests/alumna-espera-acciones.test.ts
git commit -m "Lista de espera: las acciones de servidor (anotarse, salir y tomar el lugar)"
```

---

### Task 8: Con Postgres real

Lo que toca el saldo, encimado de verdad (spec, sección 9). PGlite corre una transacción a la vez: estas solo se pueden probar con dos conexiones. En archivo propio, con su propio Postgres y sus propias horas, para no correr las de `booking.pg.test.ts`.

**Files:**
- Create: `tests/pg/espera.pg.test.ts`

- [ ] **Step 1: Las pruebas.** Crear `tests/pg/espera.pg.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, waitlistEntry } from '@/db/schema';
import { salirDeLista, tomarLugar, type SalirResult, type TomarResult } from '@/lib/alumna/espera';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { NotInListError, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
/** Cuando se libera el lugar: más de 6 horas antes de cualquier clase de abajo, así que cancelar es a tiempo y va por turnos. */
const T = new Date(NOW.getTime() + 60 * 60_000);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

/** Cada clase en su propia hora (un solo salón por hora): seis por día, de 8:00 a 18:00 cada dos horas. */
let n = 0;
const nextSlot = () => ({ date: `2026-11-${String(24 + Math.floor(n / 6)).padStart(2, '0')}`, time: `${String(8 + (n++ % 6) * 2).padStart(2, '0')}:00` });

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

/** Una clase llena con la alumna en la fila (y las que se pidan detrás); al cancelar la primera, el lugar se le ofrece. */
async function conOferta(quien: { id: string }, detras: { id: string }[] = []) {
  const { date, time } = nextSlot();
  const cls = await makeClass(ctx.db, studio, date, time);
  const llena = await fillClass(ctx.db, cls, NOW);
  const { entryId } = await joinWaitlist(ctx.db, alumna(quien.id), { studentId: quien.id, classId: cls }, NOW);
  for (const d of detras) await joinWaitlist(ctx.db, alumna(d.id), { studentId: d.id, classId: cls }, NOW);
  await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, T);
  return { cls, date, entryId, reformerNumber: llena[0].reformerNumber };
}

const reservadas = (studentId: string, classId: string) =>
  ctx.db
    .select()
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
const filaDe = async (entryId: string) => (await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0];

describe('la lista de espera, con Postgres real', () => {
  it('dos toques a la vez en «Tomar mi lugar»: una reserva, una clase descontada, y los dos dicen hecho', async () => {
    const a = await withPackage('E1');
    const o = await conOferta(a);
    const r = await overlap<TomarResult>(holdClass(o.cls), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => tomarLugar(ctx.newDb(), a.id, { entryId: o.entryId }, T)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    for (const x of r) expect((x as PromiseFulfilledResult<TomarResult>).value).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
    expect(await reservadas(a.id, o.cls)).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('toma el lugar con su última clase mientras reserva otra a la vez: solo una la usa y el saldo no baja de cero', async () => {
    const a = await withPackage('E2', 'muestra');
    const o = await conOferta(a);
    const otra = await makeClass(ctx.db, studio, o.date, nextSlot().time);
    const r = await overlap<unknown>(holdStudent(a.id), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: otra }, T)]);
    expect(r[0].status).toBe('fulfilled');
    const tomar = (r[0] as PromiseFulfilledResult<TomarResult>).value;
    if (tomar.kind === 'hecha') {
      expect(reason(r[1])).toBeInstanceOf(NoCreditError);
    } else {
      expect(tomar.kind).toBe('sin_clase');
      expect(r[1].status).toBe('fulfilled');
    }
    expect((await reservadas(a.id, o.cls)).length + (await reservadas(a.id, otra)).length).toBe(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(0);
  });

  it('«Tomar» llega antes que «No lo quiero» (dos aparatos): tomó el lugar y salir se lo dice sin soltarlo', async () => {
    const a = await withPackage('E3');
    const b = await withPackage('B3');
    const o = await conOferta(a, [b]);
    const r = await overlap<unknown>(holdClass(o.cls), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => salirDeLista(ctx.newDb(), a.id, { entryId: o.entryId }, T)], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r[1] as PromiseFulfilledResult<SalirResult>).value).toEqual({ kind: 'ya_tomado', classId: o.cls, reformerNumber: o.reformerNumber });
    expect((await filaDe(o.entryId)).status).toBe('aceptada');
    expect(await reservadas(a.id, o.cls)).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('«No lo quiero» llega antes que «Tomar»: el lugar pasó a la siguiente y no se descontó nada', async () => {
    const a = await withPackage('E4');
    const b = await withPackage('B4');
    const o = await conOferta(a, [b]);
    const r = await overlap<unknown>(holdClass(o.cls), [() => salirDeLista(ctx.db, a.id, { entryId: o.entryId }, T), () => tomarLugar(ctx.newDb(), a.id, { entryId: o.entryId }, T)], { inOrder: true });
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toBeInstanceOf(NotInListError);
    expect((await filaDe(o.entryId)).status).toBe('retirada');
    expect(await reservadas(a.id, o.cls)).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
    const [deB] = await ctx.db
      .select()
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, o.cls), eq(waitlistEntry.studentId, b.id)));
    expect(deB.status).toBe('ofrecida');
  });

  it('para todas: dos de la lista reservan a la vez el único lugar; una lo toma y la otra ve la clase llena', async () => {
    const a = await withPackage('E5');
    const b = await withPackage('B5');
    const { date, time } = nextSlot();
    const cls = await makeClass(ctx.db, studio, date, time);
    const llena = await fillClass(ctx.db, cls, NOW);
    for (const x of [a, b]) await joinWaitlist(ctx.db, alumna(x.id), { studentId: x.id, classId: cls }, NOW);
    // Media hora antes: ya es para todas (lectura 17). Se cancela tarde y nadie aparta el lugar.
    const casi = new Date(at(date, time).getTime() - 30 * 60_000);
    await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'tarde' }, casi);
    const r = await overlap<unknown>(holdClass(cls), [() => book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, casi), () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cls }, casi)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(ClassFullError);
    expect((await balanceOf(ctx.db, a.pkg)) + (await balanceOf(ctx.db, b.pkg))).toBe(23);
  });
});
```

- [ ] **Step 2: Correrlas.**

Run: `P test:pg tests/pg/espera.pg.test.ts`
Expected: PASS (tarda: levanta su propio Postgres).

Si «dos toques» da `rejected` en el segundo: revisar que `tomarLugar` atrapa `NotInListError` y busca la reserva (`reservaDeLaFila`) **después** de que la primera terminó (la segunda espera el candado de la clase). Si la segunda prueba falla con un error de candado: las dos operaciones bloquean primero su clase y después a la alumna (`lockClass` → `lockStudent`), en clases distintas, así que no se cruzan; revisar que `otra` es otra clase.

- [ ] **Step 3: Todo `test:pg`.**

Run: `P test:pg`
Expected: PASS, con los archivos de antes sin cambios.

- [ ] **Step 4: Commit.**

```bash
git add tests/pg/espera.pg.test.ts
git commit -m "Lista de espera: con Postgres real, tomar el lugar dos veces, con la última clase, contra «No lo quiero» y el lugar para todas"
```

---

### Task 9: Revisión del servidor, README y unir

- [ ] **Step 1: Todo en verde.**

Run: `P test`, `P test:pg`, `P exec tsc --noEmit` y `P lint`
Expected: PASS; lint sin errores (los avisos de siempre, ninguno en los archivos de este paquete).

- [ ] **Step 2: README.** En `README.md`, sección «La app de las alumnas», después del renglón «**Horario y reservar.** …», agregar:

```md
- **Lista de espera.** Las reglas son del módulo de reservas (`src/lib/booking/waitlist.ts` y `offers.ts`): anotarse no cuesta y se puede hasta que empieza la clase; la clase se descuenta al tomar el lugar. Por turnos (el lugar se aparta a la primera, con `esperaMinutosOferta`) hasta `esperaDejaDeOfrecerMinutos` antes de la clase; después, o siempre con `esperaSinTurnos`, el lugar es para todas: queda libre en el horario y a la fila le llega «Se liberó un lugar» (`modoEspera` en `decide.ts`). Lo que leen las pantallas y las operaciones de la alumna están en `src/lib/alumna/espera.ts` (`loadEspera` para `/clase/<id>`, que antes vence las ofertas pasadas de su hora; `loadFilas` para Mis clases y el aviso al abrir la app; `anotarme`, `salirDeLista` y `tomarLugar`), con sus acciones en `src/app/alumna/_acciones/espera.ts`. «Se acabó el tiempo» se reconoce por su aviso (`tiempoKey`), no por el estado de la fila: no borrar esos avisos de la bandeja. El lugar en la fila solo se enseña con la regla `esperaEnsenaLugar`.
```

- [ ] **Step 3: Revisión en agente aparte** (Opus en high): que revise las tareas 1 a 8 contra este plan, la spec (regla 7 con las correcciones de arriba, secciones 5, 7 y 9) y el código de `reservas-2`, con atención a: que la clase se descuente una sola vez y solo al tomar el lugar o al reservar; que para todas nadie aparte el lugar y el aviso llegue solo a las que siguen en la fila y pueden tomarlo; que ninguna acción confíe en un id del navegador sin pasar por el módulo de reglas; que lo que sale hacia el navegador no traiga fechas de JavaScript ni datos de otra alumna; y que por turnos todo siga como en el 2a. Arreglar lo que bloquee; lo demás, decírselo al usuario. Commit del arreglo si lo hay.

- [ ] **Step 4: Avance en el plan.** Agregar arriba de «Reglas para todas las tareas» una sección «Avance de la ejecución» con la tabla de commits por tarea, lo que cambió respecto al texto de las tareas y lo que dejó la revisión, como en los planes del 2d y del 2e-avisos. Commit «Plan del 2e-espera: avance de la ejecución del servidor».

- [ ] **Step 5: Unir a `reservas-2` en local.** Sin migración, no debería chocar. Primero traer la integración a esta rama:

```bash
git merge reservas-2
```

Si trajo algo, correr otra vez `P test`, `P test:pg`, `P exec tsc --noEmit` y `P lint` en verde. Después unir, como los demás paquetes, en `luma\reservas` (la carpeta de `reservas-2`; una unión a la vez, regla de la ruta): `git merge --no-ff reservas-2e-espera -m "Unir reservas-2e-espera: el servidor de la lista de espera (tareas 1 a 9, sin migración)"`. Si ahí hay otra sesión trabajando, preguntarle antes al usuario. Nada se sube.

- [ ] **Step 6: La ruta y los pendientes de Fable.** En `..\..\RUTA-EJECUCION-2.md`: el renglón de `reservas-2e-espera` en «Ramas y worktrees» (servidor unido, con su commit) y lo que se puede abrir (Fable, las pantallas de la lista de espera; el carril del panel, los controles de las reglas de la lista). Decírselo al usuario con el prompt «Fable, pantallas de un paquete» con `2e`.

---

## Pantallas — pendientes de Fable

**Ninguna de estas tareas se programa hasta que Fable entregue su dibujo con la línea de la web** (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, sección 6). Aquí no se inventa diseño: cada tarea dice qué pantalla es, de qué datos y acciones sale, qué estados tiene que cubrir, qué deja decidido la spec y qué pruebas lleva. Con el dibujo, quien ejecute escribe los pasos con código, como las tareas 10 a 14 del 2c (Sonnet en medium; revisión aparte con Opus en high), y los agrega aquí antes de empezar.

**Lo que ya está cerrado de diseño** (no se vuelve a dibujar): el aviso con tiempo contado, «Se liberó tu lugar» (línea de dirección, «Aviso con tiempo contado»; `CORRECCIONES-CODIGO.md`, sección D): hoja que sube en celular y ventana al centro en computadora; el reloj grande (148 px en celular) al centro, sobre un círculo blanco, con «para tomarlo» abajo, que pasa a tierra con menos de 5 minutos; dos renglones con ícono, «Te lo guardamos hasta las 7:39 AM» (`oferta.hasta`) y «Usas 1 clase de tu paquete y te quedan 6» (`oferta.usa`); «Tomar mi lugar» y «No lo quiero»; la ✕ cierra sin decidir y deja un renglón arriba del horario con su contador; y su final al llegar a cero («Se acabó el tiempo.», «Ese lugar pasó a quien seguía en la lista.» y «Ver el horario»; `fuente\mas-comp2.js:196`, `ur-fin`). Cómo se ve: `node herramientas\arma.cjs b3` en `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\`.

**Referencia de contenido de las demás** (prototipos del 24 de noviembre, celular `cel2`, capa `c9.js`, «Lista de espera, con menos texto»; computadora `app`): `espera-llena`, `espera-fila`, `espera-mis`, `espera-mis-libre` y `espera-tiempo` (spec, sección 5). Sin «Eres la segunda» (lectura 12).

Las pruebas de navegador usan el puerto 3100: **avisar al usuario antes de correrlas.**

### Task 10: Esta clase está llena, Estás en la lista y Se acabó el tiempo — **pendiente de Fable**

- **Dónde:** `/clase/[id]` (`src/app/alumna/(app)/clase/[id]/page.tsx`): el horario con la hoja encima (celular) o en la columna derecha (computadora), como Elegir lugar. Las piezas nuevas en `src/components/alumna/espera/`.
- **Datos:** `loadEspera` **primero** (vence lo vencido, lectura 5) y después `loadClase`. El orden de lo que se enseña es la lectura 9 (con lugar libre, Elegir lugar aunque esté anotada). `modo` cambia los textos de «llena» (por turnos: «Tendrás 30 minutos para tomar el lugar.», con `minutosOferta`; para todas: que se le avisa y es de quien lo reserve primero, texto de Fable); `otras` y `coaches` para «las clases de ese día que sí tienen lugar» (lectura 10); `lugar` solo si viene (lectura 12). «Ver paquetes» cuando no se puede anotar por no tener clase se decide con `clase.credit.paquetes`, no comparando el texto.
- **Acciones:** `anotarmeAction({ classId })` («Anotarme en la lista de espera», «Anotarme otra vez») y `salirDeListaAction({ entryId })` («Salir de la lista»; con `ya_tomado`, `YA_TOMADO`). Con error, el texto de la acción junto al botón, sin cajas de color.
- **Estados:** llena y se puede anotar, por turnos y para todas; llena y no se puede (`noPuedeAnotarse`: sin clase ese día, con «Ver paquetes» según `credit.paquetes`); en la lista, con y sin `lugar`; se acabó el tiempo (con «Anotarme otra vez» solo si `noPuedeAnotarse` es null); con y sin `otras`; enviando; error.
- **El horario:** tocar una clase llena lleva a `/clase/<id>` (hoy no se toca: `apagada` en `day-list.tsx` y su celda en `week-grid.tsx`). «Ya pasó» y «Ya cerró» siguen sin tocarse. Cómo se ve una clase con `lista` (`esperando` u `ofrecida`) lo dibuja Fable. En «cambiar de clase» (2d, tarea 14, con `overlay`) la clase llena sigue sin ofrecer la lista.
- **Textos del prototipo** (`c9.js`, «llena» y «tiempo6»): «Esta clase está llena.», «Te avisamos si alguien cancela.», «Tendrás 30 minutos para tomar el lugar.», «Anotarte no usa clases.», «Anotarme en la lista de espera»; «Estás en la lista.», «Te avisamos si se libera un lugar.», «Ver mis clases», «Salir de la lista»; «Se acabó el tiempo.», «No se usó ninguna clase de tu paquete.», «Anotarme otra vez», «Ver otras clases». El texto que explica que salió de la lista al vencer (`r2.js` dice «Saliste de la lista de esta clase…»; el aviso cerrado dice «Ese lugar pasó a quien seguía en la lista.») lo unifica Fable.
- **No cambia:** la prueba de navegador del 2c «si le ganan el último lugar, dice "Esta clase está llena."» (`tests/e2e/reservar.alumna.ts`): ese caso lleva a «Ver el horario» (`CORRECCIONES-CODIGO.md`, sección F, F1), no a la lista.
- **Pruebas:** de navegador a 390 y 1440 px: anotarse en una clase llena (y que el saldo no baje), salir de la lista, «Se acabó el tiempo» al llegar con la oferta vencida y anotarse otra vez, y anotada con un lugar para todas abre Elegir lugar y reserva; axe.

### Task 11: Se liberó tu lugar, en la clase y al abrir la app — **pendiente de Fable** (el aviso ya está cerrado; falta su renglón arriba del horario y los estados)

- **Dónde:** en `/clase/[id]` cuando `loadEspera` da `ofrecida`; y **al abrir la app**, encima de lo que esté viendo (lectura 13): el layout `src/app/alumna/(app)/layout.tsx` lee `loadFilas(db, alumna.id, now, { soloOfertas: true })` dentro del `Promise.all` que ya tiene (con el saldo y `unreadCount`), con el mismo `now` que pasa como `ahora` (`now.toISOString()`), y se lo da a una pieza del navegador. El layout es compartido (2b, 2c, 2e-avisos, la meta del 2d): se agrega sin quitar ni rehacer nada, y si la lectura falla, la página sale sin el aviso:

  ```ts
  loadFilas(db, alumna.id, now, { soloOfertas: true }).catch((err: unknown) => {
    console.error('[alumna] no se pudieron leer sus ofertas de la lista de espera:', errorSummary(err));
    return [];
  }),
  ```

  (`errorSummary` de `@/lib/alumna/safe-log`). Que no salga en `/clase/<esa clase>` lo decide la pieza con `usePathname()`. Con dos ofertas a la vez (pasa poco), la primera por hora y lo que dibuje Fable para la segunda.
- **El reloj:** con `expiresAt` y `ahora` (lectura 8): la pieza calcula una vez la diferencia entre `ahora` y su reloj y cuenta hacia abajo; con menos de 5 minutos, el aro en tierra; al llegar a cero, en el aviso, su final dibujado («Se acabó el tiempo.», «Ese lugar pasó a quien seguía en la lista.», «Ver el horario»); en `/clase/[id]`, `router.refresh()` y la página enseña «Se acabó el tiempo». Con «reducir movimiento», el número cambia sin animar.
- **Acciones:** `tomarLugarAction({ entryId })`: con `hecha`, a `/clase/<classId>/hecha` (la reserva hecha del 2c ya la encuentra: `loadHecha` busca su reserva en pie en esa clase); con `tiempo`, solo se vuelve a pintar (lectura 19); con `sin_clase`, su `text`; si la acción da «Esta clase está llena.» (el estudio sacó de uso el reformer apartado y no hay otro), ese texto, y la oferta sigue hasta su hora. `salirDeListaAction({ entryId })` para «No lo quiero»; con `ya_tomado`, `YA_TOMADO` (lectura 7). El botón es un `AButton` con `loading` mientras corre la acción.
- **La ✕:** cierra sin soltar el lugar y deja el renglón arriba del horario con su contador; se recuerda en el aparato por fila (lectura 13).
- **El aviso para todas** («Se liberó un lugar») lleva a `/clase/<id>`, que con lugar libre abre Elegir lugar (lectura 9): no tiene pantalla propia.
- **Estados:** con tiempo; con menos de 5 minutos; se acabó mientras lo veía; «sin clase» al tomarlo (lectura 14); «ya tomado» al soltarlo; `usa` con «Va con tu Ilimitado», «Usas tu última clase» y con la frase de sin clases; la clase llena por reformer fuera de uso; enviando; error; dos ofertas.
- **Pruebas:** de navegador a 390 y 1440 px: con una oferta preparada (`scripts/e2e-prepare.ts`: una clase llena con la alumna de la prueba en la fila y su oferta en pie), el aviso sale al abrir la app, «Tomar mi lugar» lleva a la reserva hecha y el saldo baja una; en otra, «No lo quiero» la saca de la lista; la ✕ deja el renglón; axe.

### Task 12: La lista en Mis clases — **pendiente de Fable y de la tarea 12 del 2d**

- **Dónde:** Mis clases (`/mis-clases`, la página de la tarea 12 del 2d). Se agrega a esa pantalla sin rehacerla.
- **Datos:** `MisClases.espera` (tarea 5): cada fila con su clase, `estado` y, con oferta, `oferta` (`reformer`, `expiresAt`, `hasta`, `usa`); `MisClases.ahora` para el contador («Reformer 3 · te quedan 29:39»). `coachViews` del 2c para el nombre corto y la foto.
- **Acciones:** «Salir» y «Ya no puedo» con `salirDeListaAction` (con `ya_tomado`, `YA_TOMADO`); «Tomar mi lugar» con `tomarLugarAction`, igual que en la tarea 11.
- **Estados:** sin filas (no sale nada); una o varias esperando (`espera-mis`); con oferta (`espera-mis-libre`, el contador en un renglón); con `lugar` (regla encendida).
- **Pruebas:** de navegador: la fila sale en Mis clases y «Salir» la quita; con oferta, «Tomar mi lugar» desde Mis clases; axe.

### Task 13: Pruebas de navegador, fidelidad, README, la spec y unir el 2e-espera completo — **pendiente de Fable**

- [ ] Datos de prueba en `scripts/e2e-prepare.ts`: una clase llena de mañana con la alumna de la prueba anotada; otra llena con su oferta en pie (la preparación corre justo antes de las pruebas: `offerExpiresAt` = la hora de la preparación + 30 minutos alcanza); una con su oferta ya vencida y su aviso `tiempo:<fila>` para «Se acabó el tiempo»; y una con un lugar libre y la alumna anotada (para todas). Las clases, en horas que no choquen con las del 2c ni del 2d (un solo salón: `class_session_start_idx`).
- [ ] Las pruebas de navegador de las tareas 10 a 12 en `tests/e2e/espera.alumna.ts`, a 390 y 1440 px, con axe (spec, sección 9: «anotarse en la lista de espera y tomar el lugar»). **Avisar al usuario antes de correrlas.**
- [ ] Fidelidad: cada pantalla lado a lado contra el dibujo de Fable, en los dos anchos. Las diferencias por accesibilidad o por la spec se anotan en el commit.
- [ ] README: lo que agregan las pantallas (sin variables nuevas).
- [ ] Pasar a la spec las «Correcciones para la spec 2A» que el usuario haya aprobado.
- [ ] `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint` y las de navegador en verde.
- [ ] Unir a `reservas-2` en local. Decirle al usuario que el 2e-espera está completo y, si los demás paquetes ya están unidos, que se cumple **C8**.

## Pendientes que deja este paquete

Para Fable (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, sección 6):

- Las siete pantallas de la lista de espera (spec, sección 5) con la línea, en los dos anchos, con sus estados (tareas 10 a 12). El aviso «Se liberó tu lugar» ya está cerrado, con su final; faltan su renglón arriba del horario tras la ✕, la hoja en la clase, Mis clases y los estados.
- Los textos de «llena» para todas (lectura 17) y el aviso «Se liberó un lugar · es de quien lo reserve primero».
- «Se acabó el tiempo» también cuando llega desde el aviso, el correo o la campana de «Se liberó tu lugar» con la oferta ya vencida (pendiente del 2e-avisos, lectura 18), y un solo texto para «saliste de la lista» y «ese lugar pasó a quien seguía».
- Los textos nuevos sin dibujo: «ya no tenía clase al tomar» (lectura 14), «Ya tomaste este lugar…» (lectura 7), «Usas tu última clase», «Va con tu Ilimitado», las frases de sin clase en la línea de qué usa, y que «te quedan N» suma todos sus paquetes, como el saldo.
- Cómo se ve en el horario una clase en la que está anotada o tiene su oferta (`ClassView.lista`), y que la clase con su oferta se ve llena para todas (lectura 11).
- El lugar en la fila cuando el estudio lo enciende (`esperaEnsenaLugar`).
- Dos ofertas a la vez al abrir la app.

Para el panel (2B):

- **Los controles de la lista en Políticas** (pedido del usuario el 2026-12-02): «Por turnos hasta N horas antes» (`esperaDejaDeOfrecerMinutos`, de 0 a 12 horas), «Sin turnos: desde que alguien cancela, para todas» (`esperaSinTurnos`), los minutos para tomar el lugar (`esperaMinutosOferta`) y enseñar o no el lugar en la fila (`esperaEnsenaLugar`). Conviene que el panel avise si `cierraMinutos` es mayor que el límite de turnos: una oferta podría quedar en pie después de cerrar la reserva.
- Ver quién está en la lista de una clase (no hay lectura para el equipo todavía).

Para quien algún día borre avisos viejos de la bandeja (hoy nadie lo hace):

- «Se acabó el tiempo» se reconoce por su aviso `tiempo:<fila>` (lectura 4). No borrar esos avisos mientras la clase no haya empezado, o la página dirá «Esta clase está llena» en vez de «Se acabó el tiempo». Es lo mismo que pide el 2d para los avisos `meta:`.

Para el usuario o para la entrega:

- Las «Correcciones para la spec 2A» de arriba, con su OK.
- Las dudas de la lista de espera para las dueñas (spec, sección 11): cuántas horas antes deja de ser por turnos (o si es para todas desde que alguien cancela), los 30 minutos, qué pasa al vencer, si «No lo quiero» suelta de una vez y si se ofrece de noche. El código hace lo del diseño y lo decidido mientras no respondan (lecturas 2, 3, 15 y 17).

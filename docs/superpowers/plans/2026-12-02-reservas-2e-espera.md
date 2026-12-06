# Reservas 2e-espera (la lista de espera): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la alumna se anote en una clase llena sin que le cueste, sepa que está en la lista, tome con un toque el lugar que se le libera (ahí se descuenta la clase, una sola vez) o lo suelte, y entienda cuando se le acabó el tiempo; y que cerca de la clase (o siempre, si el estudio lo elige) el lugar que se libera sea para todas, de quien lo reserve primero.

**Architecture:** Las reglas de la lista ya existen y están probadas desde el 2a (`src/lib/booking/waitlist.ts` y `offers.ts`): anotarse, ofrecer por turnos, vencer, tomar, soltar y cerrar la lista al empezar la clase; el reloj y los avisos (2e-avisos) también. Este paquete **cambia una sola regla**, decidida por el usuario el 2026-12-02: en lugar de no ofrecer nada en la última hora, el lugar que se libera ahí es **para todas** (se avisa a toda la lista y lo toma quien reserve primero), con el límite y un «sin turnos» editables desde el panel. Encima agrega una capa de lectura para las pantallas (`src/lib/alumna/espera.ts`), tres operaciones de la alumna, sus acciones de servidor, su parte en Mis clases y en el horario, y pruebas con Postgres real de lo que toca el saldo. **Sin migración.** Las pantallas van al final, en tareas aparte, pendientes de los dibujos de Fable.

**Tech Stack:** Next.js 16 (acciones de servidor, `refresh()` de `next/cache`), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`: «Decisiones del usuario» (lista de espera), secciones 1 («Lista de espera completa»), 2 («El reloj»), 3 (`waitlist_entry` y `reglasReservas`), 4 (regla 7, y las reglas 1, 2 y 10 que toca), 5 («Lista de espera»), 7 («Se liberó tu lugar» y «Se acabó el tiempo»), 9 (lo que se prueba), 10 (paquete 2e) y 11 (las dudas de la lista de espera). La regla 7 y la tabla de la sección 7 cambian («Correcciones para la spec 2A»).

**Escrito el 2026-12-02** en la rama `reservas-2e-espera` (worktree `luma\.worktrees\r-2e-espera`), salida de `reservas-2` en `b3ce1f3`: ya trae el 2a, el 2b, el 2c hasta su tarea 15, el servidor del 2d con la tarea 11, el 2f-cuenta y el servidor del 2e-avisos. **C6 cumplido** (`b3ce1f3`).

**Revisado el 2026-12-02 en agente aparte** (Opus en high; informe en `luma\research\revisiones\plan-2e-espera-2026-12-02.md`: nada bloqueaba, 5 que convenía arreglar y 10 menores) **y corregido el mismo día** con todo lo del informe y con lo que decidió el usuario al leerlo: el lugar que se libera cerca de la clase es para todas (lectura 17), anotarse se puede hasta que empieza la clase (lectura 18), quien se vuelve a anotar recibe el aviso para todas, ese aviso va a la app y por correo solo si no le llegó, y «No lo quiero» después de haber tomado el lugar en otro aparato se lo dice (lectura 7).

**Puesto al día el 2026-12-03 con las pantallas cerradas** (`ELECCIONES-2E.md`, artifact Ph2sLSpRjCaENKQS3sTv4t v4): la spec 2A ya dice lo que cambió (`4c02edb`); las tareas 10 a 13 tienen sus pasos con código y se suman la 14 y la 15 (lo que el dibujo le pide al servidor: G15, G17 a G19 y G21, aprobados por el usuario ese día) y la 16 (el horario). Sección «Las pantallas cerradas del 2e-espera». Las pantallas esperan a que las del 2c (tareas 16 a 27) estén unidas; la 12, además, la tarea 12 del 2d.

---

## Avance de la ejecución (2026-12-02)

Las tareas 1 a 9 (el servidor) están hechas en `reservas-2e-espera`, sobre `reservas-2` traída en `4493ad6` (`58ea0d8`, con las correcciones de diseño; no tocaban nada de este plan, así que la revisión de nombres de «Antes de empezar» salió sin cambios). Cada tarea la programó Opus en high y la revisó otro Opus en high aparte (contra el plan y después calidad); la tarea 9 tuvo además la revisión final de la rama. Sin migración. Las pantallas (10 a 16) tienen su dibujo cerrado desde el 2026-12-02 y su plan desde el 2026-12-03 (sección «Las pantallas cerradas del 2e-espera»).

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

## Avance de la ejecución: tareas 14 y 15 (2026-12-04)

Hechas en `reservas-2e-espera`, **sin unir y sin subir, sin migración**. Antes se trajo `reservas-2` (`a08ac64`, con las pantallas del 2c de `b248a9e`; **sin choques**) y se hizo «Antes de la tarea 14»: todos los nombres del 2c y los que usan la 14 y la 15 están con la forma del plan, así que el plan no cambió; base 2000 de 2000, `tsc` limpio y `prueba-e1` 129 de 129. Por tarea: las pruebas que fallan, Sonnet en medium; el código, Opus en high; la revisión contra el plan y la spec y después calidad, Opus en high en agente aparte.

| Tarea | Commits |
|---|---|
| 14 | `92dff0d`; arreglos de la revisión: `848823a` |
| 15 | `574a623`; arreglos de la revisión: `fe33aa9` |

**Lo que cambió respecto al plan:**

- T14: la prueba «anotarse con lugar libre: "hay_lugar"…» estaba mal: llamaba `anotarseResultado(…, NOW)` esperando `anotada` «antes de liberar», pero la cancelación ya está en la base y una hora anterior no la deshace. Ahora Mariana reserva el lugar libre y después Sofía se anota (`anotada`). La revisión lo dio por bueno.
- T14 (`848823a`): `reservoDespues` compara con `gte`, no `gt`: `book` puede vencer la oferta (`settleDueOffers`) y reservar en la misma operación, con la misma hora; con `gt`, «Se acabó el tiempo» se volvía a quedar pegado. Con su prueba. Además: el comentario de `Espera.otras` dice que van vacías si la clase tiene lugar, y «Ya no puedo» pasó a «No lo quiero» en el comentario de `leaveWaitlist` y en el título de su prueba (G20).
- T15 (`fe33aa9`): **la clave de «Se liberó tu lugar» lleva la hora en que se ofreció** (`liberado:<fila>:<offeredAt en ms>`), no la de vencimiento: el vencimiento se corta en la hora de la clase, y si el estudio pone `esperaDejaDeOfrecerMinutos` menor que `esperaMinutosOferta` (el panel lo permite), dos ofertas a la misma fila vencían a la misma hora, salía la misma clave y la segunda no avisaba. `notices.lugarLiberado` recibe `offeredAt` (`offers.ts` le pasa `now`). Y en `vigencia.ts` el aviso de una oferta anterior ya no sirve para la nueva (compara la hora de la clave con `offeredAt`; las claves viejas sin hora, como antes). Con una prueba en cada archivo.

**Pruebas al cerrar la 15:** Vitest 2036 de 2036 (160 archivos), `test:pg` 32 de 32, `tsc` limpio, lint 0 errores (los mismos 30 avisos). Sin pruebas de navegador.

**Lo que dejaron las revisiones, sin arreglar** (ninguno bloquea):

- Tras `fuera_de_uso`, un segundo toque en otro aparato contesta «Todavía no se libera un lugar para ti.» (error con texto) en vez del final. El texto es correcto; la pantalla apaga el botón mientras toma.
- Tras volver a esperar (G18), la bandeja de la app le guarda dos «Se liberó tu lugar» de la misma clase (el de la primera oferta y el de la segunda). Es lo que pide la prueba del plan; en el celular el segundo reemplaza al primero (mismo tag).
- Si se salta una oferta en `loadOfertasAviso` por no hallar a la coach, no hay aviso: no pasa en la práctica (`loadFilas` ya une con `teamMember`).

**Lo que sigue:** la 16 (el horario), la 10 y la 11, con Opus en high y la comprobación visual (cambio del 2026-12-04); la 12 espera la tarea 12 del 2d; la 13 cierra. Las pantallas usan el puerto de navegador.

## Avance de la ejecución: las pantallas (2026-12-05)

Las tareas 16, 10, 11, 12 y 13 están hechas en `reservas-2e-espera`, **sin unir y sin subir, sin migración**. Cada pantalla la programó Opus en high con la comprobación visual a 390 y 1280 px (cambio del 2026-12-04), con los valores tomados del CSS del prototipo. Antes de la 12 se trajo `reservas-2` en `740cbd9`; al cerrar, otra vez (`f0b2401`, con las tareas 13 a 17 del 2d de `1bccee9`).

| Tarea | Commits |
|---|---|
| 16 | `2427770` (datos de prueba adelantados de la 13), `af8537f`, `6b20db4` |
| 10 | `f25bbe4`, `db6b0e0` |
| 11 | `80e63ff`, `027ecd8` |
| 12 | `5a4a538`, `9f83b6b` |
| 13 | `fc81545` (pruebas de navegador), `188ecc2` (README) |
| Traer `reservas-2` | `740cbd9`; `f0b2401` (chocaron `horario-con-cuenta.tsx`, `layout.tsx`, `horario-view.tsx`, `mis-clases-vista.tsx` y `alumna-helpers.ts`; quedó lo de los dos lados) |
| Revisión final | `2c2011c` (Cambiar sin lista), `8845196` (una lectura de ofertas por carga), `4dffdd8` (la meta espera a la oferta) y el de este avance |

**Lo que cambió respecto al plan:**

- En cada tarea, los espacios, tamaños, colores y letras salen del CSS del prototipo (`fuente\mas-*.css`), no de los valores que traía el plan.
- El `<em>` de los títulos va en carbón, no en tierra (tierra solo de acento).
- La pausa: con el paquete en pausa, la clase llena y «Se acabó el tiempo» dicen la frase de la pausa y ofrecen «Quitar la pausa», como Elegir lugar (decidido por el usuario el 2026-12-05).
- Los finales de la ventana van sin ✕ y se cierran con Esc; la ventana lleva `onSale`, `yendo`, `saliendo` y `mostrada` para no perder la oferta al cambiar de página ni al llegar a cero con ella abierta.
- El número del reloj, con 100 minutos o más, va a 24 px dentro del aro.
- La ✕ de la ventana se llama «Cerrar y decidir después» y devuelve el foco al cerrar.
- Mis clases: si al soltar la oferta ya la había tomado, el aviso «Listo» de la página dice `YA_TOMADO_MIS_CLASES` (no un error junto al botón).
- Mis clases (tarea 12) se acomodó a la estructura que dejó el 2d (sus renglones, `useAvisoAlVolver`, `coachDe` con `Pick`).
- `revisarAccesibilidad(page, include)`: axe revisa solo la pieza nueva (la hoja, la columna o la ventana), no el horario de atrás.
- **La meta espera a la oferta** (decidido por el usuario el 2026-12-05): mientras haya un lugar liberado con su reloj corriendo, el layout no lee ni pinta `MetaLograda` (`metaEspera` en `espera-textos.ts`), así que no se anota como vista; sale en la siguiente carga. Anotado en la spec 2A, junto a la meta lograda.
- **Cambiar de clase no ofrece la lista:** las dos páginas de cambiar pasan `listaDeEspera={false}`, `HorarioView` la apaga con cualquier `claseHref` y `HorarioConCuenta` no pinta el renglón «Verlo» en ese flujo. Con su prueba de navegador (Olga ocupa el quinto lugar de `anotada`; `espera.json` suma `cambiar` y `llenaDia`).
- `loadOfertasAviso` se lee una vez por carga: `ofertasDeLaCarga` (`app/alumna/(app)/ofertas-de-la-carga.ts`) con `cache()` de React, por alumna.

**Decisiones del usuario de hoy:**

- El contraste de la clase «Llena» (hora y coach al 45-50 %) lo decide Fable; mientras, unas 13 pruebas de navegador viejas del horario quedan en rojo por axe `color-contrast`. Las nuevas revisan solo su pieza.
- La pausa: «Quitar la pausa» desde la lista.
- La meta: primero el lugar, después la meta.

**Pruebas al cerrar:** Vitest 2312 de 2312 (173 archivos), `test:pg` 54 de 54, `tsc` limpio, lint 0 errores (los mismos 30 avisos). Navegador de la alumna (`alumna-preparar`, `alumna-telefono`, `alumna-computadora`, puerto 3103): 231 pasan, 200 se saltan (las de un ancho en el proyecto del otro) y 13 fallan, todas por axe `color-contrast` en la hora y la coach de la clase «Llena» del horario (la decisión para Fable); ninguna de la lista de espera. La prueba nueva de Cambiar pasa en los dos anchos.

**Lo que queda:** la fidelidad con Fable en medium (tarea 13, paso 3), los casos para romper con Fable en agente aparte y unir a `reservas-2` con el OK del usuario (tarea 13, paso 6). Sin prueba de navegador de la meta que espera: pide una alumna con meta por celebrar y una oferta en pie, y los datos del 2d y del 2e se preparan en bloques separados; queda la prueba unitaria de `metaEspera`.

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
| Las tareas 10, 11, 13, 14, 15 y 16 terminaron y `reservas-2e-espera` está unida (con su OK) | Anotarse en la lista y tomar el lugar funcionan de punta a punta, en los dos anchos. Si la 12 (Mis clases) sigue esperando la tarea 12 del 2d, el 2e-espera no está completo: se dice. |
| La tarea 12 terminó y está unida | El 2e-espera está completo. Si ya están unidos los demás paquetes, se cumple **C8**. |

**Migración:** este paquete **no crea migración**: lo que usa ya está en la 0016 (`waitlist_entry`) y en la 0019 (los envíos del 2e-avisos); la regla nueva es un campo de `reglasReservas`, que lee lo ya guardado con su valor de arranque. Si al unir aparece una, es de otra rama.

**Orden de las tareas:** la 1 primero. Después la 2 (la regla para todas) y la 3 (su aviso), en ese orden. Luego 4, 5 (usa la 4), 6 (usa la 4), 7 (usa la 6) y 8 (usa la 2 y la 6). La 9 cierra el servidor. Las pantallas (dibujo cerrado el 2026-12-02) van en fila en este orden: 14, 15, 16, 10, 11, 12 y 13 (tabla «Orden y modelos» de su sección); esperan las pantallas del 2c unidas, y la 12 además la tarea 12 del 2d.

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
| Lo que las pantallas le piden al servidor: la marca de la liga del aviso para todas (G15), la oferta sabe si ya no tiene clase (G17), los minutos como frase (G21), los textos sin base para el navegador, el aviso al abrir la app por hora de vencimiento (G10) y «Se acabó el tiempo» que se quedaba pegado | 14 |
| El reformer apartado que sale de uso: vuelve a esperar con su turno (G18) | 15 |
| El horario: la clase llena se toca y las marcas de su lista (G1 a G3) | 16 |
| La clase: Esta clase está llena, Estás en la lista (sus tres títulos) y Se acabó el tiempo (G4 a G7, G12, G16) | 10 |
| Se liberó tu lugar: la ventana con su reloj al abrir la app y en la clase, sus finales, dos a la vez y el renglón que deja la ✕ (G8 a G11, G17 a G19) | 11 |
| **Espera la tarea 12 del 2d:** la lista en Mis clases (G13, G14) | 12 |
| Pruebas de navegador, fidelidad, README y unir | 13 |

**No entra en el 2e-espera:**

- **Rehacer lo del 2a.** Ofrecer por turnos, vencer, tomar, soltar, cerrar la lista al empezar y la clase cancelada por el estudio se quedan como están, con sus pruebas (`tests/booking-waitlist.test.ts`, `tests/booking-clock.test.ts`, `tests/pg/booking.pg.test.ts`). La tarea 2 solo cambia lo que pasa cuando ya no es por turnos y que anotarse ya no se cierra una hora antes. La cuenta de lugares (`takenReformers`, la única) no se toca.
- **Los avisos que ya existen.** «Se liberó tu lugar» y «Se acabó el tiempo» ya salen por correo y al celular desde el 2e-avisos (`src/lib/avisos/`), con su vigencia y su etiqueta propia. La tarea 3 solo suma el aviso nuevo.
- **WhatsApp** (4).
- **En el panel** (2B): los controles de las reglas de la lista (`esperaDejaDeOfrecerMinutos`, `esperaSinTurnos`, `esperaMinutosOferta`, `esperaEnsenaLugar`), ver la lista de una clase y ofrecer a mano. Aquí quedan las reglas con su valor de arranque.
- **Cambiar de clase hacia una clase llena** (2d, tarea 14): ahí la clase llena sigue diciendo «Esta clase está llena.» y no ofrece la lista.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **La clase se cobra al tomar el lugar, no al anotarse** (regla 7; memoria de las reglas de la entrega 2: «la clase se descuenta solo cuando consigue el lugar; anotarse no cuesta»). Anotarse no mueve el saldo. Tomar el lugar (por turnos) descuenta una clase con el mismo paquete que usaría reservar (regla 1), en la misma transacción que la reserva (`acceptOffer` → `insertBooking`); reservar un lugar para todas es una reserva normal (`book`), que además la saca de la fila. Si al tomarlo ya no tiene clase para ese día, no se descuenta nada y el lugar pasa a la siguiente.
2. **«No lo quiero» y «Salir de la lista» son la misma operación** (Mis clases decía «Ya no puedo»; desde las pantallas cerradas es «No lo quiero» en todos lados, G20) (`leaveWaitlist`): sale de la fila y, si tenía un lugar apartado, se le ofrece a la siguiente **de una vez**, sin esperar los 30 minutos. Es lo que dibujó el diseño y lo que hace el 2a. Cerrar el aviso con la ✕ no suelta nada: el lugar la sigue esperando hasta su hora. La duda sigue para las dueñas (spec, sección 11); si responden que el botón solo cierra el aviso, basta con que «No lo quiero» haga lo que hace la ✕.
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
    - **A quién no le llega:** a las que ya dijeron que no a su turno («No lo quiero») y a las que se les acabaron sus 30 minutos: esas ya salieron de la fila (lecturas 2 y 3). **Si se vuelven a anotar, sí les llega** (decidido por el usuario el 2026-12-02): ella lo pidió.
    - **Cuándo se avisa:** cada vez que se libera un lugar en modo para todas: alguien cancela (a tiempo o tarde), se cambia a otra clase, se le acaba el tiempo a una oferta o la suelta («No lo quiero»), o una que tenía oferta reserva por su cuenta otro reformer. Todo eso ya pasa por `offerFreePlaces`, que es donde vive el cambio. Un aviso por cada vez que se libera.
    - **Una oferta dada antes del límite conserva sus minutos** aunque terminen dentro del límite; si se vence o la sueltan ya dentro, el lugar pasa a ser para todas.
    - **Por dónde sale el aviso** (decidido por el usuario el 2026-12-02, con la recomendación): a la app y, si no le llegó, por correo, como «Se liberó tu lugar»; lo apaga el interruptor «Se liberó un lugar». No se obliga a tener la app: en iPhone solo llega instalada, y el correo de respaldo casi no gasta cupo (pocas alumnas por lugar). Deja de servir cuando ella ya no está en la fila (reservó o salió) o empieza la clase.
18. **Anotarse se puede hasta que empieza la clase** (decidido por el usuario el 2026-12-02): antes se cerraba una hora antes («Ya falta poco…»). Con el aviso para todas tiene sentido anotarse en la última hora: si se libera un lugar, le llega. Sigue sin poder anotarse si la clase tiene lugar (que reserve), si ya tiene lugar en ella o si no tiene clase para ese día.
19. **«Se acabó el tiempo» de `acceptOffer` no siempre es el tiempo**: el 2a contesta `se_acabo_el_tiempo` también a un segundo toque después de «sin clase» y con la clase cancelada o empezada. En ninguno hay aviso `tiempo:`, así que la página no enseña «Se acabó el tiempo» ahí: con `tiempo`, la pantalla solo se vuelve a pintar (lecturas 4 y 9).

## Correcciones para la spec 2A

**Ya pasadas a la spec el 2026-12-03** (`4c02edb`, con el OK del usuario), junto con lo que cambiaron las pantallas cerradas y G17 a G19. Se dejan aquí como registro; la tarea 13 ya no las pasa.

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
| `ofertaCosto()`, `loadOfertasAviso()`, `anotarseResultado()`, tipos `OfertaVista` y `AnotarseResult`; `Oferta.sinClase`, `Oferta.paquetes`, `Oferta.totalSeg`; `Espera.tiempoOferta`; `TomarResult` `fuera_de_uso` | `src/lib/alumna/espera.ts` | Lo que suman las tareas 14 y 15. `anotarmeAction` devuelve `AnotarseResult`. |
| `AcceptResult` con `sin_lugar` | `src/lib/booking/waitlist.ts` | **Para quien llame a `acceptOffer`:** el reformer apartado salió de uso y no hay otro; la fila vuelve a `esperando` con su turno (G18). |
| La clave `liberado:<fila>:<ofrecida>` (la hora en que se ofreció, en ms; cambio de la revisión de la tarea 15) | `src/lib/booking/notices.ts` | La fila sigue en `split(':')[1]`; la hora, en `split(':')[2]` (`vigencia.ts` la compara con `offeredAt`). Las claves viejas sin hora valen como antes. |
| `AVISO_LUGAR`, `duracionTexto`, `pantallaEspera`, `momentoLista`, `tituloLista`, `lineasLlena`, `lineasLista`, `segundosRestantes`, `relojTexto` y los textos | `src/lib/alumna/espera-textos.ts` | Sin base: lo usan las pantallas. |
| `listaDeEspera` en `HorarioView` y `HorarioConCuenta` | `src/components/alumna/horario/horario-view.tsx`, `src/app/alumna/(app)/horario-con-cuenta.tsx` | **Para el 2d (tarea 14, cambiar de clase):** pasar `false` para que la clase llena no abra la lista. |
| `OfertaVentana`, `OfertaAviso`, `OfertaRenglones`, `EsperaMarco`, `recordarCerrada`, `useHoraServidor`, `Reloj`, `EsperaRail`, `EsperaHoja`, `ListaEsperaBloque`, `OfertasMisClases` | `src/components/alumna/espera/` | Las piezas de la lista de espera. **`EsperaMarco` va en el hueco `overlay` de todas las ramas de `/clase/[id]`:** quien agregue una rama a esa página la envuelve también. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/booking/waitlist.ts` | Los textos con nombre, `NotInListError` y anotarse hasta que empieza la clase; tarea 15: `acceptOffer` con `sin_lugar` (G18). |
| `src/lib/booking/rules.ts`, `decide.ts`, `offers.ts`, `notices.ts` | La regla para todas: `esperaSinTurnos`, `modoEspera`, el aviso a la fila y `lugarParaTodas`; `tiempoKey`. Tarea 14: la liga del aviso para todas con `?aviso=lugar`; tarea 15: la clave `liberado:<fila>:<ofrecida>`. |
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
| `src/lib/alumna/espera-textos.ts` (nuevo), `tests/alumna-espera-textos.test.ts` (nuevo) | Tarea 14: textos y decisiones sin base. |
| Pantallas (tareas 10 a 13 y 16): `src/app/alumna/(app)/clase/[id]/page.tsx`, `src/app/alumna/(app)/layout.tsx`, `src/app/alumna/(app)/horario-con-cuenta.tsx`, `src/components/alumna/espera/` (nueva: `piezas.tsx`, `clase-espera.tsx`, `reloj.tsx`, `oferta.tsx`, `oferta-aviso.tsx`, `marco.tsx`, `mis-clases.tsx`), `src/components/alumna/horario/day-list.tsx`, `week-grid.tsx` y `horario-view.tsx`, la página de Mis clases del 2d, `scripts/e2e-prepare.ts`, `tests/e2e/alumna-helpers.ts`, `tests/e2e/espera.alumna.ts` | Según el dibujo cerrado (`ELECCIONES-2E.md`). |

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

## Las pantallas cerradas del 2e-espera (tareas 10 a 16)

**Puesto al día el 2026-12-03**, con las pantallas cerradas el 2026-12-02 en tres vueltas: `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2E.md`, la sección G de `CORRECCIONES-CODIGO.md` de esa carpeta y el artifact Ph2sLSpRjCaENKQS3sTv4t, **versión 4** (14 pantallas, 7 por ancho). Para verlo en local: en esa carpeta, `node herramientas\arma.cjs e1` arma `2e-espera-pantallas.html`, que abre como eligió el usuario (fuente: `fuente\mas-2e.js`, `fuente\mas-2e.css` y `fuente\e1.js`; el aviso con tiempo contado viene de `fuente\mas-comp2.js` y `mas-comp3.js`), y `node herramientas\prueba-e1.cjs` da 129 de 129. La spec ya está al día (`4c02edb`).

**Aprobado por el usuario el 2026-12-03** (las tres propuestas de diseño que le piden algo al servidor):

- **G17:** la oferta trae si ya no tiene clase para ese día. «Tomar mi lugar» sale apagado, con la frase del motivo y «Ver paquetes»: puede comprar y volver dentro de su tiempo.
- **G18:** si el estudio sacó de uso el reformer apartado y no queda otro, no se descuenta nada, **vuelve a esperar con su mismo turno** y la ventana pasa a un final sin reloj: «No se pudo tomar el lugar.», «Ese reformer salió de uso y la clase quedó llena. Si se libera otro lugar, te avisamos.» y «Ver el horario» (no el error bajo el botón que dibujó Fable: el reloj ya no significa nada).
- **G19:** con el aviso abierto cuando el reloj llega a cero, «Anotarme otra vez» sale solo si tiene clase para ese día. Usa la marca de G17; no hace falta otro dato.

### Antes de la tarea 14

- [x] **Las tareas 14 y 15 (solo servidor) no esperan a nadie. La 16 y las que siguen esperan a que las pantallas del 2c (tareas 16 a 27) estén unidas a `reservas-2`:** este dibujo usa piezas que hace la tarea 22 del 2c (`Clase.razon`, `ASheetHeader` con `center` e `icon`, la forma de «la clase ya no se puede reservar») y las tareas 23, 24 y 25 rehacen `day-list.tsx` y `week-grid.tsx`, que aquí se tocan. Si no están unidas, se hacen la 14 y la 15 y se le dice al usuario.
- [x] `git merge reservas-2` en `reservas-2e-espera`.
- [x] **Revisar los nombres del 2c.** Cada búsqueda tiene que encontrar lo que dice la tabla; si algo cambió, corregir este plan (todas las tareas que lo usan) y decírselo al usuario antes de empezar.

| Lo que usa esta parte | Dónde | Búsqueda |
|---|---|---|
| `Clase.razon` (`'empezo' \| 'cerro' \| 'abre' \| 'quito' \| 'mia' \| 'llena'`), `Clase.day`, `Clase.coach`, `Clase.credit` | `src/lib/alumna/clase.ts` | `grep -n "razon\|export type Razon\|day: DayParts\|credit: Credit" src/lib/alumna/clase.ts` |
| `ASheetHeader` con `center` e `icon` | `src/components/alumna/sheet.tsx` | `grep -n "center\|icon" src/components/alumna/sheet.tsx` |
| La página de la clase con la rama de la clase que ya no existe (`ClaseNoEstaRail`) | `src/app/alumna/(app)/clase/[id]/page.tsx` | `grep -n "ClaseNoEsta\|isUuid\|noClassesNoticeDue" "src/app/alumna/(app)/clase/[id]/page.tsx"` |
| `ClaseRow`, `Estado` y `DayList` con sus props, con lo de las tareas 23 y 25 del 2c (`onVerTodas`; `dimmed` con `max-lg:hidden`) | `src/components/alumna/horario/day-list.tsx` | `grep -n "function ClaseRow\|function Estado\|export function DayList\|type Props\|onVerTodas\|max-lg:hidden" src/components/alumna/horario/day-list.tsx` |
| `Celda` con `col: SemanaCol`, `WeekGrid` con `semana`, y la nota de la semana («Toca una clase para apartar tu lugar.») | `src/components/alumna/horario/week-grid.tsx` | `grep -n "function Celda\|export function WeekGrid\|Toca una clase" src/components/alumna/horario/week-grid.tsx` |
| `HorarioView` y cómo pasa `href` a `DayList` y `WeekGrid` | `src/components/alumna/horario/horario-view.tsx` | `grep -n "<DayList\|<WeekGrid\|type Props" src/components/alumna/horario/horario-view.tsx` |
| `HorarioConCuenta` con `rail`, `railLabel`, `overlay`, `dia`, `selectedId` | `src/app/alumna/(app)/horario-con-cuenta.tsx` | `grep -n "type Props" -A16 "src/app/alumna/(app)/horario-con-cuenta.tsx"` |

- [x] `P test` y `P exec tsc --noEmit` en verde.
- [x] En la carpeta del diseño, `node herramientas\prueba-e1.cjs` → 129 de 129 (el dibujo que se abre es el cerrado).

### Orden y modelos

| Tarea | Qué | Modelo | Va después de |
|---|---|---|---|
| 14 | Lo que las pantallas le piden al servidor (G15, G17, G21, los textos para el navegador, el aviso al abrir la app y «Se acabó el tiempo» pegado) | Opus, high | — |
| 15 | El reformer apartado que sale de uso (G18) | Opus, high | 14 |
| 16 | El horario: la clase llena se toca y las marcas de su lista | Sonnet, medium | 2c unido (hasta su tarea 27) |
| 10 | La clase: Esta clase está llena, Estás en la lista y Se acabó el tiempo | Sonnet, medium | 14 y 16 |
| 11 | Se liberó tu lugar: la ventana con su reloj, al abrir la app y en la clase, y el renglón que deja la ✕ | Sonnet, medium | 10 y 15 |
| 12 | La lista en Mis clases | Sonnet, medium | 11 **y la tarea 12 del 2d unida** |
| 13 | Pruebas de navegador, fidelidad, README y unir | Fable (comparar, medium) y Opus (revisar, high) | 11 (y 12 si ya se hizo) |

**Van en fila, en `r-2e-espera`**, en ese orden (14, 15, 16, 10, 11, 12, 13): comparten `espera.ts`, `espera-textos.ts`, la página de la clase y el puerto 3100. Cada tarea se revisa contra la spec con Opus en high, en agente aparte. Las pruebas de navegador usan el puerto 3100: **avisar al usuario antes de correrlas.**

**No cambia:** la prueba del 2c «si le ganan el último lugar…» (`tests/e2e/reservar.alumna.ts`, F1 de `CORRECCIONES-CODIGO.md`); en «cambiar de clase» (2d, tarea 14) la clase llena sigue sin ofrecer la lista (lo deja listo la tarea 16 con `listaDeEspera`).

### Lo que dejó la revisión del plan (2026-12-03)

Revisión en agente aparte (Opus, high): `..\..\research\revisiones\plan-2e-espera-pantallas-2026-12-03.md`. Corregido en las tareas el mismo día:

- **Lo que bloqueaba (4):** B1, los datos de prueba se eligen por lo que son y no por el índice del día (tarea 13); B2, las pruebas de navegador con el patrón `ANCHOS` y la marca del horario solo en computadora (tarea 13); B3, el marco `EsperaMarco` en todas las ramas de `/clase/[id]` para que el final no se pierda (tarea 11, lectura 22); B4, la ✕ de la clase se recuerda (tarea 11, lectura 26).
- **Lo que convenía (10):** C1 `useCerradas` con `useSyncExternalStore`; C2 `reservoDespues` mira la fecha; C3 `hay_lugar` al anotarse y «No lo quiero» regresa al horario; C4 sin `loadHorario` con lugar libre; C5 ofertas de prueba de 4 horas; C6 la nota de la semana con su código; C7 la tarea 25 del 2c en «Antes de la tarea 14»; C8 el aro con `totalSeg`; C9 Mis clases dice el porqué en su tarjeta; C10 el marco sigue enseñando la ventana mientras va a `/hecha`.
- **Menores:** 1 (la prueba de la línea 192), 2 (el reloj arriba en computadora; el resto, a la fidelidad), 3 (el renglón solo después de la ✕), 4 (el reloj no corre sin ofertas; **no** se pide la página otra vez con una diferencia grande, que podría repetirse sin fin: lectura 23), 5 (`key` de la hoja al pasar al final), 6 («de hoy»), 7 (`aInlineLink`), 8 (`claseHref` con el filtro de coach), 9 (la oferta dejada se recuerda por fila y hora), 10 («por turnos» en el comentario), 11 (a la fidelidad), 12 (el aviso no sale en Mis clases; decidido al corregir, lectura 26), 13 y 14 (encabezados), 15 (se deja: no hay `generateMetadata` en las páginas de la alumna).
- **Sin prueba de navegador** (lo dijo la revisión en B3): el final cuando el paquete vence o el reformer sale de uso entre que abre y toca. La base de prueba no se puede cambiar mientras corren; se mira a mano (tarea 11, paso 7).

### Lecturas de las pantallas cerradas

Siguen la numeración de «Lecturas de este plan». Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

20. **Qué enseña `/clase/[id]`** (cambia la lectura 9 solo en los nombres del 2c): ya tiene lugar → lo del 2c (`razon: 'mia'`); la clase se quitó, empezó o aún no abre (`razon` `quito`, `empezo`, `abre`) → lo del 2c; **su oferta en pie** → «Se liberó tu lugar» (aunque `razon` sea `cerro`: `acceptOffer` la acepta, lectura 9); **con lugar libre** → Elegir lugar del 2c, aunque esté anotada; `razon: 'cerro'` sin oferta → lo del 2c; anotada → «Estás en la lista»; se le acabó el tiempo → «Se acabó el tiempo»; si no → «Esta clase está llena». Lo decide una función sin base, `pantallaEspera` (tarea 14), con pruebas.
21. **El título de «Estás en la lista»** (G6, G16): con `?anotada=1` en la dirección, «Ya estás en la lista.» (lo pone la pantalla al terminar de anotarse, en la clase o desde la ventana); con `?aviso=lugar` (la liga del aviso para todas, G15), «Ese lugar ya lo tomaron.»; si no, «Sigues en la lista.». Las dos marcas se quitan al salir de la lista (la pantalla regresa a `/clase/<id>`). Si recarga con `?anotada=1`, ve otra vez «Ya estás en la lista.»: no hace daño.
22. **La ventana «Se liberó tu lugar» es una sola pieza** (`OfertaVentana`) para los dos lugares donde sale: al abrir la app (el layout, sobre cualquier pantalla menos las de una clase, `/clase/…`) y en `/clase/<id>`. Es una `ASheet` de 440 px: hoja que sube en celular y ventana al centro en computadora, como el dibujo. Su final («Se acabó el tiempo», «No se pudo tomar el lugar») lo guarda quien la contiene, para que no se pierda cuando la acción vuelve a pintar la página (`refresh()`, lectura 16). **En `/clase/[id]` la contiene `EsperaMarco`, que va en el hueco `overlay` de todas las ramas de la página** (la lista, Elegir lugar, «sin clases», la clase que ya no se puede reservar o ya no existe): con una sola alumna en la lista, que es lo normal, el lugar queda libre al vencer o al soltarlo y la página pasa a la rama de Elegir lugar; si el marco no fuera el mismo en todas, React lo desmontaría con su final (revisión del plan, B3). Al tomar el lugar (`hecha`), el marco sigue enseñando la ventana cargando hasta que llega `/hecha`, para que no asome un instante «Ya tienes lugar en esta clase.» (C10).
23. **El reloj cuenta con la hora del servidor** (lectura 8): quien contiene la ventana (o el renglón) llama `useHoraServidor(ahora, activo)`, que toma una vez la diferencia entre `ahora` y el reloj del aparato cada vez que llega un `ahora` nuevo y da la hora del servidor cada segundo, solo mientras `activo` (si no hay ofertas, no corre). No se pide la página otra vez cuando la diferencia es grande: puede ser el reloj del celular mal puesto, y se repetiría sin fin. Si al volver atrás el router reusa una página guardada con un `ahora` viejo, el reloj enseña de más; al tocar, el servidor contesta lo cierto (`tiempo`). El aro es la parte que queda del tiempo que se le dio a **esa** oferta (`offerExpiresAt − offeredAt`, `Oferta.totalSeg`), no de la regla de hoy: la oferta nunca pasa de la hora de la clase y el estudio puede cambiar la regla mientras corre. Los segundos que quedan salen de `segundosRestantes(expiresAt, servidor)`. Con 5 minutos o menos, el aro y el número en tierra.
24. **Al llegar a cero con la ventana abierta**, pasa a «Se acabó el tiempo» y la página se vuelve a pedir (`router.refresh()`), para que el servidor venza la oferta y el lugar pase a la siguiente (lectura 5). Si «Tomar mi lugar» contesta `tiempo` (lectura 19: puede no ser el tiempo), la ventana se cierra y la página se vuelve a pintar, sin final.
25. **«Anotarme otra vez» desde la ventana** (G19): sale si `oferta.sinClase` es falso; si es verdadero, «Ver el horario» y «Para anotarte otra vez necesitas tener una clase disponible para ese día.» con «Ver paquetes» si `oferta.paquetes`. Al anotarse lleva a `/clase/<id>?anotada=1`. Anotarse ya vence primero la oferta vencida (`joinWaitlist` → `settleDueOffers`), así que funciona aunque el reloj del servidor no haya pasado. **Si nadie más esperaba, el lugar quedó libre:** la acción contesta `hay_lugar` (tarea 14) y la pantalla la lleva a `/clase/<id>`, que abre Elegir lugar, en vez de poner «Esta clase todavía tiene lugar» bajo un texto que dice que el lugar pasó a otra (C3). Con otro error (la reserva cerró), su texto va bajo el botón. Lo mismo al anotarse desde «Esta clase está llena» o «Se acabó el tiempo» de la página.
26. **La ✕ y «dos a la vez»** (G10, G11): el aviso al abrir la app enseña primero el que vence antes (`loadOfertasAviso` ya los da en ese orden). La ✕ no suelta nada: se recuerda en el aparato por oferta (`sessionStorage`, `luma-oferta-cerrada:<fila>:<vence>`, dentro de `try/catch`; si no se puede guardar, sale otra vez) y sale la siguiente. **La ✕ de la ventana de la página de la clase también la recuerda** (`recordarCerrada`, exportada de `oferta-aviso.tsx`): el aviso del layout no se vuelve a pintar al navegar y la abriría otra vez al llegar al horario (B4). El aviso del layout tampoco enseña una oferta cuya hora ya pasó con la hora del servidor (su lista puede ser de la primera carga). No sale en las páginas de una clase (`/clase/…`: si es la de su oferta, la pinta la página; si es otra, dos ventanas una sobre otra no se entienden) ni en Mis clases (`/mis-clases`: ahí está su tarjeta arriba de todo, G14). Mientras la oferta siga en pie, en Reservar (`HorarioConCuenta`) queda un renglón arriba del horario con su contador y «Verlo» (a `/clase/<id>`), salvo en la clase de esa misma oferta. El renglón sale solo después de la ✕ (como el dibujo: con la ventana abierta encima, el lector de pantalla lo encontraría al cerrarla) o en una página de clase, donde la ventana del layout no sale. «No lo quiero» en la página de la clase la regresa al horario de ese día (el aviso «se va», `OPC.oferta`), no a Elegir lugar del lugar que acaba de soltar (C3).
27. **«Otras clases de hoy con lugar»**: con una clase de otro día, «Otras clases de ese día con lugar» (no está dibujado).
28. **Lo que le cuesta tomarlo** va en texto plano: el dibujo pone en negritas «te quedan 5», «última clase» e «Ilimitado», pero la frase viene armada del servidor (`oferta.usa`). Se anota en la fidelidad (tarea 13).
29. **La última palabra del título** («Esta clase está *llena.*», «Se acabó el *tiempo.*»): va en `<em>` con `not-italic`, derecha y en carbón como el resto del título (`.t2 em` de la línea usa `--l-c-tit-ac`, que vale `#2c2c2c`; los títulos van completos en carbón, `LINEA-DE-DIRECCION.md`). No va en tierra (corregido en la tarea 10, 2026-12-05).
30. **Los errores** van bajo su botón con `AButtonError` (ícono y letra en tierra, sin caja). Sin internet (la acción no llegó), el texto del dibujo («No pudimos anotarte. Revisa tu internet e inténtalo otra vez.»); si el servidor contestó un error, su texto.
31. **`loadEspera` no lee el horario cuando la clase tiene lugar** (C4): Elegir lugar es el camino que más se usa. Con `nada` o `tiempo` y lugar libre, `porQueNoSeAnota` ya da «todavía tiene lugar» y la página va a Elegir lugar: no se calculan «otras» (`loadHorario`).
32. **Ligas dentro de un texto** («Ver paquetes» en el renglón de lo que le cuesta): `aInlineLink` de `text-link.tsx` (decisión del 2026-12-02), no clases a mano.
33. **El filtro de coach se queda** al anotarse o salir: las direcciones que arma la pantalla (`/clase/<id>?anotada=1`, `/clase/<id>`) conservan `?coach=` si lo trae, para que «Cerrar» regrese al horario con su filtro (`claseHref`, tarea 14).

---

### Task 14: Lo que las pantallas le piden al servidor

G15 (la marca en la liga del aviso para todas), G17 (la oferta sabe si ya no tiene clase), G21 (los minutos como frase), el texto de «ya no tenía clase» del dibujo, los textos que necesita el navegador sin traer la base, el aviso al abrir la app con su día y su coach (G10: primero el que vence antes), «Se acabó el tiempo» que se quedaba pegado (pendiente de la revisión del servidor), el aro con el tiempo de esa oferta (C8), «anotarse» que dice si en realidad hay lugar (C3) y `loadEspera` sin leer el horario cuando la clase tiene lugar (C4). Opus en high: toca lo que leen las pantallas de la lista.

**Files:**
- Create: `src/lib/alumna/espera-textos.ts`, `tests/alumna-espera-textos.test.ts`
- Modify: `src/lib/alumna/espera.ts`, `src/lib/booking/notices.ts`, `src/app/alumna/_acciones/espera.ts`
- Test: `tests/alumna-espera.test.ts`, `tests/alumna-espera-acciones.test.ts`, `tests/booking-waitlist.test.ts`

- [x] **Step 1: Pruebas que fallan de los textos.** Crear `tests/alumna-espera-textos.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  AVISO_LUGAR,
  claseHref,
  duracionTexto,
  frases,
  lineasLista,
  lineasLlena,
  momentoLista,
  pantallaEspera,
  relojTexto,
  relojVoz,
  segundosRestantes,
  tituloLista,
} from '@/lib/alumna/espera-textos';

describe('los minutos para tomar el lugar, como frase (G21)', () => {
  it.each([
    [30, '30 minutos'],
    [15, '15 minutos'],
    [1, '1 minuto'],
    [60, '1 hora'],
    [120, '2 horas'],
    [90, '1 hora y 30 minutos'],
    [61, '1 hora y 1 minuto'],
    [240, '4 horas'],
  ])('%i → %s', (min, texto) => {
    expect(duracionTexto(min)).toBe(texto);
  });
});

describe('el reloj', () => {
  const vence = '2026-11-30T13:39:00.000Z';
  it('cuenta con la hora del servidor y no baja de cero', () => {
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:12:19.000Z'))).toBe(1601);
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:38:59.500Z'))).toBe(1);
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:40:00.000Z'))).toBe(0);
  });
  it('se lee «26:41» y se dice en palabras', () => {
    expect(relojTexto(1601)).toBe('26:41');
    expect(relojTexto(65)).toBe('1:05');
    expect(relojTexto(0)).toBe('0:00');
    expect(relojVoz(1601)).toBe('27 minutos');
    expect(relojVoz(60)).toBe('1 minuto');
    expect(relojVoz(45)).toBe('45 segundos');
    expect(relojVoz(1)).toBe('1 segundo');
  });
});

describe('qué enseña la clase (lectura 20)', () => {
  const base = { mine: false, razon: 'llena', hayLugar: false } as const;
  it.each([
    ['ya tiene lugar: lo del 2c', 'nada', { ...base, mine: true, razon: 'mia' }, null],
    ['la clase se quitó, empezó o aún no abre: lo del 2c', 'ofrecida', { ...base, razon: 'empezo' }, null],
    ['con su oferta en pie, la oferta', 'ofrecida', base, 'ofrecida'],
    ['con su oferta, aunque la reserva ya cerró', 'ofrecida', { ...base, razon: 'cerro' }, 'ofrecida'],
    ['con lugar libre, Elegir lugar aunque esté anotada', 'en_lista', { ...base, razon: null, hayLugar: true }, null],
    ['la reserva cerró y no tiene oferta: lo del 2c', 'en_lista', { ...base, razon: 'cerro' }, null],
    ['anotada', 'en_lista', base, 'en_lista'],
    ['se le acabó el tiempo', 'tiempo', base, 'tiempo'],
    ['llena', 'nada', base, 'llena'],
  ] as const)('%s', (_, estado, c, pantalla) => {
    expect(pantallaEspera(estado, c)).toBe(pantalla);
  });
});

describe('«Estás en la lista»: el título según el momento (G6)', () => {
  it('recién anotada, llegó tarde al aviso o volvió a abrir la clase', () => {
    expect(momentoLista({ anotada: '1' })).toBe('recien');
    expect(momentoLista({ aviso: AVISO_LUGAR })).toBe('tarde');
    expect(momentoLista({ anotada: '1', aviso: AVISO_LUGAR })).toBe('recien');
    expect(momentoLista({})).toBe('vuelve');
  });
  it('los tres títulos del dibujo', () => {
    expect(tituloLista('recien')).toEqual({ antes: 'Ya estás en la', enfasis: 'lista.', lead: [], palomita: true });
    expect(tituloLista('vuelve')).toEqual({ antes: 'Sigues en la', enfasis: 'lista.', lead: ['Aún no hay lugar.', 'Te avisamos en cuanto se libere uno.'], palomita: false });
    expect(tituloLista('tarde')).toEqual({ antes: 'Ese lugar ya lo', enfasis: 'tomaron.', lead: ['Sigues en la lista.', 'Te avisamos si se libera otro.'], palomita: false });
  });
});

describe('los renglones', () => {
  it('«Esta clase está llena», por turnos y para todas', () => {
    expect(lineasLlena('turnos', '2 horas')).toEqual([
      { icono: 'campana', antes: 'Te avisamos si alguien cancela', fuerte: '', despues: '' },
      { icono: 'reloj', antes: 'Tendrás ', fuerte: '2 horas', despues: ' para tomar el lugar' },
    ]);
    expect(lineasLlena('todas', '30 minutos')[1]).toEqual({ icono: 'gente', antes: 'El lugar es de ', fuerte: 'quien lo reserve primero', despues: '' });
  });
  it('«Estás en la lista»: su lugar solo si viene, y para todas si llegó tarde', () => {
    expect(lineasLista('turnos', '30 minutos', null, 'vuelve')).toEqual([
      { icono: 'reloj', antes: 'Tendrás ', fuerte: '30 minutos', despues: ' para tomarlo' },
      { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' },
    ]);
    expect(lineasLista('turnos', '30 minutos', 2, 'tarde')).toEqual([
      { icono: 'gente', antes: 'Vas en el ', fuerte: 'lugar 2', despues: ' de la lista' },
      { icono: 'gente', antes: 'Será de ', fuerte: 'quien lo reserve primero', despues: '' },
      { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' },
    ]);
  });
  it('una frase por renglón', () => {
    expect(frases('Ese lugar pasó a quien seguía en la lista. No se usó ninguna clase de tu paquete.')).toEqual(['Ese lugar pasó a quien seguía en la lista.', 'No se usó ninguna clase de tu paquete.']);
  });
});

describe('la dirección de la clase conserva el filtro de coach (lectura 33)', () => {
  it('con y sin marca, con y sin coach', () => {
    expect(claseHref('c1', { anotada: true, coach: 'k9' })).toBe('/clase/c1?anotada=1&coach=k9');
    expect(claseHref('c1', { anotada: true, coach: null })).toBe('/clase/c1?anotada=1');
    expect(claseHref('c1', { coach: 'k9' })).toBe('/clase/c1?coach=k9');
    expect(claseHref('c1', {})).toBe('/clase/c1');
  });
});
```

Run: `P test tests/alumna-espera-textos.test.ts` → FAIL («Cannot find module»).

- [x] **Step 2: Los textos.** Crear `src/lib/alumna/espera-textos.ts` (sin base ni servidor: lo importan las piezas del navegador y `espera.ts`):

```ts
/*
 * Los textos y las decisiones sin base de la lista de espera (spec 2A, regla 7 y sección 5, «Lista de espera»;
 * dibujo cerrado en ELECCIONES-2E.md). Lo importan las piezas del navegador: aquí no entra nada del servidor.
 */

/** La marca de la liga del aviso para todas (G15): `/clase/<id>?aviso=lugar`. */
export const AVISO_LUGAR = 'lugar';

/** «30 minutos», «1 hora», «2 horas», «1 hora y 30 minutos» (G21). La regla va de 5 a 240 minutos. */
export function duracionTexto(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const horas = h === 1 ? '1 hora' : `${h} horas`;
  const mins = m === 1 ? '1 minuto' : `${m} minutos`;
  if (h === 0) return mins;
  if (m === 0) return horas;
  return `${horas} y ${mins}`;
}

/** Los segundos que le quedan, con la hora del servidor (lectura 23). Nunca menos de cero. */
export function segundosRestantes(expiresAt: string, servidor: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - servidor) / 1000));
}

/** «26:41» */
export function relojTexto(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/** Para el lector de pantalla: «27 minutos», «45 segundos». */
export function relojVoz(seg: number): string {
  if (seg >= 60) {
    const m = Math.ceil(seg / 60);
    return m === 1 ? '1 minuto' : `${m} minutos`;
  }
  return seg === 1 ? '1 segundo' : `${seg} segundos`;
}

/** Con 5 minutos o menos, el reloj va en tierra. */
export const POCO_TIEMPO = 300;

export type PantallaEspera = 'ofrecida' | 'en_lista' | 'tiempo' | 'llena';

/**
 * Qué enseña `/clase/[id]` de la lista de espera (lectura 20), o null si es lo del 2c (Elegir lugar o la clase que ya no
 * se puede reservar). `razon` es `Clase.razon` del 2c; `hayLugar`, si algún reformer está libre.
 */
export function pantallaEspera(estado: 'nada' | 'en_lista' | 'ofrecida' | 'tiempo', c: { mine: boolean; razon: string | null; hayLugar: boolean }): PantallaEspera | null {
  if (c.mine) return null;
  if (c.razon === 'quito' || c.razon === 'empezo' || c.razon === 'abre') return null;
  if (estado === 'ofrecida') return 'ofrecida';
  if (c.hayLugar || c.razon === 'cerro') return null;
  if (estado === 'en_lista') return 'en_lista';
  if (estado === 'tiempo') return 'tiempo';
  return 'llena';
}

export type MomentoLista = 'recien' | 'vuelve' | 'tarde';

/** El momento de «Estás en la lista» (lectura 21), de las marcas de la dirección. */
export function momentoLista(q: { anotada?: string | null; aviso?: string | null }): MomentoLista {
  if (q.anotada === '1') return 'recien';
  if (q.aviso === AVISO_LUGAR) return 'tarde';
  return 'vuelve';
}

/** Un título del dibujo: lo de antes y la última palabra, que va en tierra (lectura 29). */
export type Titulo = { antes: string; enfasis: string };

const TITULOS_LISTA: Record<MomentoLista, Titulo & { lead: string[]; palomita: boolean }> = {
  recien: { antes: 'Ya estás en la', enfasis: 'lista.', lead: [], palomita: true },
  vuelve: { antes: 'Sigues en la', enfasis: 'lista.', lead: ['Aún no hay lugar.', 'Te avisamos en cuanto se libere uno.'], palomita: false },
  tarde: { antes: 'Ese lugar ya lo', enfasis: 'tomaron.', lead: ['Sigues en la lista.', 'Te avisamos si se libera otro.'], palomita: false },
};

export function tituloLista(m: MomentoLista): Titulo & { lead: string[]; palomita: boolean } {
  return TITULOS_LISTA[m];
}

export const TITULO_LLENA: Titulo = { antes: 'Esta clase está', enfasis: 'llena.' };
export const TITULO_TIEMPO: Titulo = { antes: 'Se acabó el', enfasis: 'tiempo.' };
export const TITULO_OFERTA: Titulo = { antes: 'Se liberó tu', enfasis: 'lugar.' };
export const TITULO_NO_SE_PUDO: Titulo = { antes: 'No se pudo tomar el', enfasis: 'lugar.' };

/** Un renglón con ícono, con una parte en negritas (`.ur-d` y `.e2-d` del dibujo). */
export type Linea = { icono: 'campana' | 'reloj' | 'gente' | 'boleto'; antes: string; fuerte: string; despues: string };

const NO_USA: Linea = { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' };
const PARA_TODAS = (antes: string): Linea => ({ icono: 'gente', antes, fuerte: 'quien lo reserve primero', despues: '' });

/** «Esta clase está llena» (G4). */
export function lineasLlena(modo: 'turnos' | 'todas', tiempo: string): Linea[] {
  return [
    { icono: 'campana', antes: 'Te avisamos si alguien cancela', fuerte: '', despues: '' },
    modo === 'todas' ? PARA_TODAS('El lugar es de ') : { icono: 'reloj', antes: 'Tendrás ', fuerte: tiempo, despues: ' para tomar el lugar' },
  ];
}

/** «Estás en la lista» (G7). Quien llegó tarde al aviso para todas lee lo de para todas. */
export function lineasLista(modo: 'turnos' | 'todas', tiempo: string, lugar: number | null, momento: MomentoLista): Linea[] {
  const out: Linea[] = [];
  if (lugar !== null) out.push({ icono: 'gente', antes: 'Vas en el ', fuerte: `lugar ${lugar}`, despues: ' de la lista' });
  out.push(modo === 'todas' || momento === 'tarde' ? PARA_TODAS('Será de ') : { icono: 'reloj', antes: 'Tendrás ', fuerte: tiempo, despues: ' para tomarlo' });
  out.push(NO_USA);
  return out;
}

/** `/clase/<id>`, con la marca de recién anotada y el filtro de coach que traía (lectura 33). */
export function claseHref(classId: string, q: { anotada?: boolean; coach?: string | null }): string {
  const s = new URLSearchParams();
  if (q.anotada) s.set('anotada', '1');
  if (q.coach) s.set('coach', q.coach);
  const t = s.toString();
  return `/clase/${classId}${t ? `?${t}` : ''}`;
}

/** Una frase por renglón (`dosR` del dibujo). */
export function frases(texto: string): string[] {
  return texto.split(/(?<=\.)\s+/).filter(Boolean);
}

export const TIEMPO_TEXTO = 'Ese lugar pasó a quien seguía en la lista. No se usó ninguna clase de tu paquete.';
export const SIN_CLASE_OTRA_VEZ = 'Para anotarte otra vez necesitas tener una clase disponible para ese día.';
/** Lectura 14 del plan; el texto es el del dibujo (G9). */
export const SIN_CLASE_AL_TOMAR = 'Ya no tienes una clase disponible para ese día. El lugar pasó a quien seguía en la lista.';
/** G18. */
export const FUERA_DE_USO = 'Ese reformer salió de uso y la clase quedó llena. Si se libera otro lugar, te avisamos.';
/** Lectura 7. */
export const YA_TOMADO = 'Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.';
export const ERROR_ANOTAR = 'No pudimos anotarte. Revisa tu internet e inténtalo otra vez.';
export const ERROR_SALIR = 'No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.';
export const ERROR_TOMAR = 'No pudimos tomar tu lugar. Revisa tu internet e inténtalo otra vez.';
```

Run: `P test tests/alumna-espera-textos.test.ts` → PASS.

- [x] **Step 3: Pruebas que fallan del servidor.** En `tests/alumna-espera.test.ts`:

  Imports: sumar `creditFor` de `@/lib/alumna/clase` y, de `@/lib/alumna/espera`, `loadOfertasAviso` y `ofertaCosto`.

  En «qué pasa con su saldo si toma el lugar», agregar:

```ts
  it('sin clase para ese día: la frase de Elegir lugar, la marca y si va «Ver paquetes», del mismo cálculo (G17)', () => {
    const pkgs = [pkg({ balance: 0 })];
    const c = ofertaCosto(pkgs, '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30');
    const credit = creditFor(pkgs, '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30');
    expect(credit.kind).toBe('sin');
    expect(c).toEqual({ usa: 'Ya no te quedan clases.', sinClase: true, paquetes: credit.kind === 'sin' && credit.paquetes });
    expect(ofertaCosto([pkg({})], '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30')).toEqual({ usa: 'Usas 1 clase de tu paquete y te quedan 6', sinClase: false, paquetes: false });
  });
```

  En «la lista de una clase», la primera prueba pasa a pedir también la frase:

```ts
    it('llena y sin anotarse: se puede anotar, por turnos, con los minutos de la oferta (también como frase) y la hora del servidor', async () => {
      expect(await espera(sofia)).toMatchObject({ estado: 'nada', modo: 'turnos', entryId: null, lugar: null, oferta: null, noPuedeAnotarse: null, minutosOferta: 30, tiempoOferta: '30 minutos', ahora: NOW.toISOString() });
    });
```

  En «se liberó: la oferta…», el `oferta` esperado suma `sinClase: false, paquetes: false, totalSeg: 1800`. En «las que esperan y las que tienen oferta, por hora de la clase…» (hoy en la línea 192), el `toEqual` de `filas[0].oferta` suma los mismos tres campos: `sinClase: false, paquetes: false, totalSeg: 1800`. En «por qué no se puede anotar…», después de liberar, la clase con lugar no lee el horario (lectura 31):

```ts
      expect(await espera(sofia, T)).toMatchObject({ noPuedeAnotarse: 'Esta clase todavía tiene lugar: resérvala.', otras: [], coaches: [] });
```

  En «anotarse, salir y tomar el lugar», con lugar libre «anotarse» lo dice con nombre (C3; importar `anotarseResultado` de `@/lib/alumna/espera`):

```ts
    it('anotarse con lugar libre: «hay_lugar», sin error y sin anotarla', async () => {
      await liberar();
      expect(await anotarseResultado(db, sofia, { classId: cls }, T)).toEqual({ kind: 'hay_lugar' });
      expect(await espera(sofia, T)).toMatchObject({ estado: 'nada' });
      expect(await anotarseResultado(db, sofia, { classId: cls }, NOW)).toEqual({ kind: 'anotada', entryId: expect.any(String) });
    });
```

  (la segunda llamada usa `NOW`, antes de liberar: la clase está llena.) Y agregar en «la lista de una clase»:

```ts
    it('sin clase para ese día mientras el lugar la espera: la oferta lo dice (G17)', async () => {
      await join(sofia);
      await liberar();
      await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.studentId, sofia));
      const e = await espera(sofia, new Date(T.getTime() + 5 * MIN));
      expect(e).toMatchObject({ estado: 'ofrecida', oferta: { sinClase: true, usa: 'Tu paquete vence antes de esta clase.' } });
    });

    it('«Se acabó el tiempo» no se queda pegado si después tuvo una reserva en la clase', async () => {
      await join(sofia);
      await liberar();
      // Nadie más en la fila: al vencer, el lugar queda libre y ella lo reserva por su cuenta; luego cancela y otra lo toma.
      const vencio = new Date(T.getTime() + 31 * MIN);
      expect(await espera(sofia, vencio)).toMatchObject({ estado: 'tiempo' });
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + 32 * MIN));
      await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, new Date(T.getTime() + 33 * MIN));
      const otra = await makeStudent(db, 'Otra');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 34 * MIN));
      expect(await espera(sofia, new Date(T.getTime() + 35 * MIN))).toMatchObject({ estado: 'nada' });
    });

    it('una reserva de antes de anotarse no le quita «Se acabó el tiempo» (C2)', async () => {
      // Sofía reserva el lugar que se libera, cancela, otra lo toma y ella se anota; luego se le ofrece otro y no lo toma.
      await liberar();
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + MIN));
      await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, new Date(T.getTime() + 2 * MIN));
      const otra = await makeStudent(db, 'Otra');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 3 * MIN));
      await join(sofia, new Date(T.getTime() + 4 * MIN));
      await liberar(new Date(T.getTime() + 5 * MIN), llena[1]);
      expect(await espera(sofia, new Date(T.getTime() + 36 * MIN))).toMatchObject({ estado: 'tiempo' });
    });
```

  En `tests/alumna-espera-acciones.test.ts`, el ayudante `anotada` lee el resultado con nombre:

```ts
const anotada = async () => {
  const r = await acciones.anotarmeAction({ classId: cls });
  if (!r.ok) throw new Error(r.message);
  if (r.data.kind !== 'anotada') throw new Error('La clase tenía lugar');
  return r.data.entryId;
};
```

  En «sus filas (Mis clases y al abrir la app)», agregar:

```ts
    it('el aviso al abrir la app: sus ofertas en pie con su día y su coach, primero la que vence antes (G10)', async () => {
      const temprano = await makeClass(db, studio, '2026-11-25', '08:00');
      const llenaTemprano = await fillClass(db, temprano, NOW);
      await join(sofia);
      await join(sofia, NOW, temprano);
      // Se libera primero el de las 6:00 PM y diez minutos después el de las 8:00 AM: vence antes el de la tarde.
      await liberar();
      await cancelBooking(db, alumna(llenaTemprano[0].studentId), { studentId: llenaTemprano[0].studentId, bookingId: llenaTemprano[0].bookingId }, new Date(T.getTime() + 10 * MIN));
      const v = await loadOfertasAviso(db, sofia, new Date(T.getTime() + 11 * MIN), { storage });
      expect(v.map((o) => o.classId)).toEqual([cls, temprano]);
      expect(v[0]).toMatchObject({ time: '18:00', duration: 50, day: { date: '2026-11-25' }, coach: { short: 'Gaby' }, oferta: { sinClase: false } });
      expect(await loadOfertasAviso(db, mariana, new Date(T.getTime() + 11 * MIN), { storage })).toEqual([]);
    });
```

  (Si la clase de prueba no dura 50 minutos, poner la duración de `makeClass`: `grep -n "durationMinutes" tests/helpers/booking.ts`.)

  En `tests/booking-waitlist.test.ts`, en «en la última hora no se aparta…», la liga del aviso para todas lleva la marca (G15):

```ts
    expect(n).toMatchObject({ title: 'Se liberó un lugar', body: 'Mié 25 nov · 6:00 PM con Gaby. Es de quien lo reserve primero.', href: `/clase/${cls}?aviso=lugar` });
```

Run: `P test tests/alumna-espera.test.ts tests/booking-waitlist.test.ts` → FAIL.

- [x] **Step 4: La liga del aviso para todas (G15).** En `src/lib/booking/notices.ts`, en `lugarParaTodas`:

```ts
    // La marca le dice a la clase que llegó por este aviso: si ya lo tomaron, «Ese lugar ya lo tomaron.» (G15,
    // `AVISO_LUGAR` de `src/lib/alumna/espera-textos.ts`; aquí va escrita para no traer código de pantallas).
    href: `/clase/${classId}?aviso=lugar`,
```

  `appLink` (`src/lib/avisos/entrega.ts`) deja pasar la búsqueda y `noticeButton` mira solo el principio: no cambian.

- [x] **Step 5: `espera.ts`.** En `src/lib/alumna/espera.ts`:

  Imports: sumar `coachViews`, `dayParts` y el tipo `DayParts` a lo que ya trae de `./horario`; y de `./espera-textos`, `SIN_CLASE_AL_TOMAR`, `YA_TOMADO` y `duracionTexto`.

  Quitar las dos constantes de aquí (`YA_TOMADO` y `SIN_CLASE_AL_TOMAR`) y volverlas a dar desde el archivo de textos, para que el navegador las use sin traer la base y las pruebas sigan importándolas de aquí:

```ts
/** Lecturas 7 y 14: viven en `espera-textos.ts` porque las usa el navegador. */
export { SIN_CLASE_AL_TOMAR, YA_TOMADO };
```

  `Oferta` suma:

```ts
  /** Ya no tiene clase para ese día: «Tomar mi lugar» sale apagado y `usa` dice por qué (G17). */
  sinClase: boolean;
  /** Con `sinClase`, si la frase lleva «Ver paquetes» (como Elegir lugar). */
  paquetes: boolean;
  /** Los segundos que se le dieron a esta oferta (`offerExpiresAt − offeredAt`): el aro del reloj es la parte que queda (C8). */
  totalSeg: number;
```

  `ofertaUsa` pasa a salir de `ofertaCosto`:

```ts
/**
 * Lo que pasa con su saldo si toma el lugar, y si ya no tiene clase para ese día (G17). El paquete sale de la misma
 * regla que usa `acceptOffer` (`pickPackage`, reglas 1 y 2) y lo que le queda se cuenta como el saldo (`clasesQuedan`).
 * Sin clase, la frase de Elegir lugar (`creditFor`): si toca «Tomar mi lugar», el lugar pasa a la siguiente (lectura 14).
 */
export function ofertaCosto(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): { usa: string; sinClase: boolean; paquetes: boolean } {
  const credit = creditFor(pkgs, date, used, rules, today);
  if (credit.kind === 'sin') return { usa: credit.text, sinClase: true, paquetes: credit.paquetes };
  if (pickPackage(pkgs, date, used, rules)?.classes === null) return { usa: 'Va con tu Ilimitado', sinClase: false, paquetes: false };
  const left = clasesQuedan(pkgs, today) - 1;
  if (left <= 0) return { usa: 'Usas tu última clase', sinClase: false, paquetes: false };
  return { usa: `Usas 1 clase de tu paquete y te ${left === 1 ? 'queda 1' : `quedan ${left}`}`, sinClase: false, paquetes: false };
}

/** «Usas 1 clase de tu paquete y te quedan 6» (línea de dirección). */
export function ofertaUsa(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): string {
  return ofertaCosto(pkgs, date, used, rules, today).usa;
}
```

  `ofertaDe`:

```ts
async function ofertaDe(db: DbOrTx, studentId: string, p: { date: string; reformer: number; expiresAt: Date; offeredAt: Date | null }, pkgs: PackageView[], rules: BookingRules, today: string): Promise<Oferta> {
  return {
    reformer: p.reformer,
    expiresAt: p.expiresAt.toISOString(),
    hasta: timeLabel(studioTime(p.expiresAt)),
    ...ofertaCosto(pkgs, p.date, await usedThatDay(db, studentId, p.date), rules, today),
    // `offerFreePlaces` escribe las dos horas juntas; sin `offeredAt` (no debería pasar), la regla de hoy.
    totalSeg: p.offeredAt ? Math.round((p.expiresAt.getTime() - p.offeredAt.getTime()) / 1000) : rules.esperaMinutosOferta * 60,
  };
}
```

  Sus dos llamadas pasan `offeredAt`: en `loadEspera`, `offeredAt: last.offeredAt`; en `loadFilas`, sumar `offeredAt: waitlistEntry.offeredAt` al `select` y pasar `offeredAt: r.offeredAt`.

  «Anotarse» con nombre (C3), debajo de `anotarme` (que se queda igual: la usan las pruebas):

```ts
export type AnotarseResult = { kind: 'anotada'; entryId: string } | { kind: 'hay_lugar' };

/**
 * «Anotarme en la lista de espera» y «Anotarme otra vez», desde la app. Si la clase ya tiene lugar (nadie más esperaba
 * y el que se soltó quedó libre), no es error: la pantalla la lleva a Elegir lugar (lectura 25).
 */
export async function anotarseResultado(db: Db, studentId: string, raw: unknown, now: Date): Promise<AnotarseResult> {
  try {
    const { entryId } = await anotarme(db, studentId, raw, now);
    return { kind: 'anotada', entryId };
  } catch (err) {
    if (err instanceof UserFacingError && err.message === TODAVIA_HAY_LUGAR) return { kind: 'hay_lugar' };
    throw err;
  }
}
```

  En `src/app/alumna/_acciones/espera.ts`, `anotarmeAction` devuelve `ActionResult<AnotarseResult>` y llama `anotarseResultado` (con `refresh()` en los dos casos: con `hay_lugar` la clase se ve distinta).

  Sin leer el horario cuando la clase tiene lugar (lectura 31): en `loadEspera`, después de `out.noPuedeAnotarse = await porQueNoSeAnota(…)`:

```ts
  // Con lugar libre la página abre Elegir lugar: no hacen falta «otras» (es el camino que más se usa).
  if (out.noPuedeAnotarse === TODAVIA_HAY_LUGAR) return out;
```

  `Espera` suma, junto a `minutosOferta`:

```ts
  /** Los mismos minutos como frase: «30 minutos», «2 horas» (G21). */
  tiempoOferta: string;
```

  y `base` en `loadEspera`: `tiempoOferta: duracionTexto(rules.esperaMinutosOferta),`.

  «Se acabó el tiempo» pegado: arriba de `tuvoTiempoAcabado`,

```ts
/**
 * ¿Reservó esta clase después de que se le acabó el tiempo? Pudo reservar el lugar para todas y cancelarlo: entonces ya
 * no es «Se acabó el tiempo», es una clase llena más (pendiente de la revisión del servidor). Las reservas de antes de
 * esa fila no cuentan (C2). `insertBooking` guarda `createdAt` con el `now` de la operación.
 */
async function reservoDespues(db: DbOrTx, classId: string, studentId: string, desde: Date): Promise<boolean> {
  const [b] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), gt(booking.createdAt, desde)))
    .limit(1);
  return !!b;
}
```

  y la condición de `tiempo` en `loadEspera` queda:

```ts
  if (last && (last.status === 'ofrecida' || (last.status === 'vencida' && (await tuvoTiempoAcabado(db, studentId, last.id)) && !(await reservoDespues(db, cls.id, studentId, last.updatedAt))))) {
```

  El aviso al abrir la app, después de `loadFilas`:

```ts
/** Un lugar liberado en pie, como lo pinta la ventana «Se liberó tu lugar» y el renglón de arriba del horario. */
export type OfertaVista = {
  entryId: string;
  classId: string;
  date: string;
  /** "18:00" */
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  oferta: Oferta;
};

/**
 * Sus lugares liberados en pie, para el aviso al abrir la app (lectura 13) y el renglón de Reservar: primero el que vence
 * antes (G10). Con su día y su coach (nombre corto y foto). No vence nada (lectura 5).
 */
export async function loadOfertasAviso(db: DbOrTx, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<OfertaVista[]> {
  const filas = await loadFilas(db, studentId, now, { soloOfertas: true });
  if (filas.length === 0) return [];
  const coaches = new Map((await coachViews(db, filas.map((f) => f.coachId), opts.storage)).map((c) => [c.id, c]));
  const today = studioDate(now);
  const out: OfertaVista[] = [];
  for (const f of filas) {
    const coach = coaches.get(f.coachId);
    if (!f.oferta || !coach) continue;
    out.push({ entryId: f.entryId, classId: f.classId, date: f.date, time: f.time, duration: f.duration, day: dayParts(f.date, today), coach, oferta: f.oferta });
  }
  return out.sort((a, b) => a.oferta.expiresAt.localeCompare(b.oferta.expiresAt));
}
```

  (`coachViews` usa `getPhotoStorage()` si no se le pasa `storage`: con `opts.storage` en `undefined` toma ese.)

  Un nombre para lo mismo (G20): en los comentarios de `salirDeLista` (aquí) y de `salirDeListaAction` (`src/app/alumna/_acciones/espera.ts`), «"Salir de la lista", "Ya no puedo" y "No lo quiero"» pasa a «"Salir de la lista" y "No lo quiero"».

Run: `P test tests/alumna-espera-textos.test.ts tests/alumna-espera.test.ts tests/booking-waitlist.test.ts tests/alumna-espera-acciones.test.ts` → PASS. Luego `P test`, `P exec tsc --noEmit` y `P lint` → PASS. Si alguna otra prueba compara un `Oferta` completo con `toEqual`, sumarle `sinClase`, `paquetes` y `totalSeg`.

- [x] **Step 6: Commit.**

```bash
git add src/lib/alumna/espera-textos.ts src/lib/alumna/espera.ts src/lib/booking/notices.ts src/app/alumna/_acciones/espera.ts tests/alumna-espera-textos.test.ts tests/alumna-espera.test.ts tests/alumna-espera-acciones.test.ts tests/booking-waitlist.test.ts
git commit -m "Lista de espera: lo que piden las pantallas (la oferta sabe si ya no tiene clase y cuánto tiempo se le dio, los minutos como frase, la marca del aviso para todas, el aviso al abrir la app por hora de vencimiento, anotarse dice si hay lugar, «Se acabó el tiempo» que ya no se queda pegado y sin leer el horario cuando la clase tiene lugar)"
```

---

### Task 15: El reformer apartado que sale de uso (G18)

Hoy, si el estudio saca de uso el reformer apartado y no queda otro libre, `acceptOffer` (2a) lanza «Esta clase está llena.» y la oferta sigue corriendo: al vencer le llega «Se acabó el tiempo» y sale de la lista sin culpa. Con este cambio vuelve a esperar con su mismo turno (su `position` no cambia), sin descontar nada, y el siguiente lugar que se libere es para ella primero (spec, regla 7). Cambia una regla del 2a: Opus en high.

Para que el aviso de esa segunda oferta sí salga, la clave de «Se liberó tu lugar» pasa a llevar la hora en que vence (`liberado:<fila>:<ms>`): con la clave de hoy (`liberado:<fila>`), la segunda oferta a la misma fila no daría aviso (`notifyStudent` no repite claves). `vigencia.ts` y `canales.ts` leen la fila con `split(':')[1]`: siguen igual.

**Files:**
- Modify: `src/lib/booking/waitlist.ts`, `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts` (solo el comentario de la clave), `src/lib/alumna/espera.ts`, `src/app/alumna/_acciones/espera.ts` (solo el comentario)
- Test: `tests/booking-waitlist.test.ts`, `tests/alumna-espera.test.ts`

- [x] **Step 1: Quién más llama a `acceptOffer`.** `grep -rn "acceptOffer(" src` → solo `src/lib/alumna/espera.ts` (`tomarLugar`). Si hay otro, decírselo al usuario antes de seguir: el resultado nuevo `sin_lugar` le llegaría.

- [x] **Step 2: Pruebas que fallan.** En `tests/booking-waitlist.test.ts`, en «tomar o pasar el lugar», reemplazar «si el estudio dejó de usar el reformer apartado y no queda otro, la clase está llena y la oferta sigue hasta su hora» por:

```ts
  it('si el estudio dejó de usar el reformer apartado y no queda otro, vuelve a esperar con su turno y no descuenta nada (G18)', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r).toEqual({ ok: false, reason: 'sin_lugar' });
    expect(await entryOf(s.entryId)).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(await balanceOf(db, pkgSofia)).toBe(12);
    expect(await db.select().from(booking).where(eq(booking.studentId, sofia))).toHaveLength(0);
  });

  it('después de volver a esperar, el siguiente lugar es para ella primero y le llega otro aviso', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId }, new Date(T.getTime() + 10 * MIN));
    expect(await entryOf(s.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[1].reformerId });
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(2);
  });
```

  Si `ClassFullError` ya no se usa en ese archivo, quitarlo del import (`grep -n "ClassFullError" tests/booking-waitlist.test.ts`: lo siguen usando las pruebas de `book`).

  En `tests/alumna-espera.test.ts`, en «anotarse, salir y tomar el lugar» (sumar `reformer` al import de `@/db/schema`):

```ts
    it('el reformer apartado salió de uso y no queda otro: «fuera_de_uso», no descuenta y sigue en la lista (G18)', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
      expect(await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 5 * MIN))).toEqual({ kind: 'fuera_de_uso' });
      expect(await espera(sofia, new Date(T.getTime() + 6 * MIN))).toMatchObject({ estado: 'en_lista', entryId });
    });
```

Run: `P test tests/booking-waitlist.test.ts tests/alumna-espera.test.ts` → FAIL.

- [x] **Step 3: `acceptOffer`.** En `src/lib/booking/waitlist.ts`, `AcceptResult`:

```ts
export type AcceptResult = { ok: true; booking: BookResult } | { ok: false; reason: 'se_acabo_el_tiempo' | 'sin_clase' | 'sin_lugar' };
```

  Importar `heldReformer` de `./offers` (junto a `reformerForStudent`). En `acceptOffer`, después de `await assertNotBooked(tx, input.studentId, cls.id);`, el comentario y el arranque quedan:

```ts
      // El reformer apartado, o, si el estudio lo dejó de usar, otro libre (como al reservar). Si no queda ninguno, vuelve
      // a esperar con su mismo turno y sin descontar nada: si es por turnos, el siguiente lugar que se libere es para ella
      // primero; si ya es para todas, le llega el aviso como a las demás (G18).
      if (!(await heldReformer(tx, input.studentId, cls.id, now)) && (await freeReformers(tx, cls.id)).length === 0) {
        await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
        return { ok: false, reason: 'sin_lugar' };
      }
      const chosen = await reformerForStudent(tx, cls.id, input.studentId, undefined, now);
```

  Corregir el comentario de arriba de `acceptOffer`: «Si el tiempo ya pasó, o ya no tiene clase para ese día, el lugar pasa a la siguiente; si el reformer apartado salió de uso y no hay otro, vuelve a esperar. Se devuelve el motivo (no se lanza: lo que se escribió tiene que quedar guardado).»

- [x] **Step 4: La clave del aviso.** En `src/lib/booking/notices.ts`, en `lugarLiberado`:

```ts
    // Con la hora en que vence: si vuelve a esperar (G18) y se le ofrece otro lugar, ese aviso también sale.
    // `vigencia.ts` y `canales.ts` leen la fila con `split(':')[1]`.
    dedupeKey: `liberado:${entryId}:${expiresAt.getTime()}`,
```

  En `src/lib/avisos/canales.ts`, el comentario de `topic`: «La clave es "liberado:<fila>:<vence>" o "tiempo:<fila>": la misma fila de espera.». Correr `grep -rn "liberado:\${" src tests`: si alguna prueba arma la clave que da `notices.lugarLiberado` y la compara entera, ponerle la hora.

- [x] **Step 5: `tomarLugar`.** En `src/lib/alumna/espera.ts`, `TomarResult` suma:

```ts
  /** El estudio sacó de uso el reformer apartado y no queda otro: no se descontó nada y vuelve a esperar con su turno (G18). */
  | { kind: 'fuera_de_uso' }
```

  y en `tomarLugar`:

```ts
    if (!r.ok) {
      if (r.reason === 'sin_clase') return { kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR };
      if (r.reason === 'sin_lugar') return { kind: 'fuera_de_uso' };
      return { kind: 'tiempo' };
    }
```

  En `src/app/alumna/_acciones/espera.ts`, el comentario de `tomarLugarAction`: «Con `hecha`, la pantalla lleva a `/clase/<id>/hecha`; con `sin_clase` y `fuera_de_uso`, su final; con `tiempo`, se vuelve a pintar.»

Run: `P test tests/booking-waitlist.test.ts tests/alumna-espera.test.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts tests/avisos-entrega.test.ts` → PASS. Luego `P test`, `P test:pg` (toca `acceptOffer`), `P exec tsc --noEmit` y `P lint` → PASS.

- [x] **Step 6: Commit.**

```bash
git add src/lib/booking/waitlist.ts src/lib/booking/notices.ts src/lib/avisos/canales.ts src/lib/alumna/espera.ts src/app/alumna/_acciones/espera.ts tests/booking-waitlist.test.ts tests/alumna-espera.test.ts
git commit -m "Lista de espera: si el estudio saca de uso el reformer apartado y no queda otro, vuelve a esperar con su turno sin descontar nada, y el aviso de la siguiente oferta sí sale"
```

---

### Task 16: El horario: la clase llena se toca y las marcas de su lista

Dibujo: grupo F del artifact («Reservar, con la lista de espera», control «La clase de hoy a las 7:00 PM»: esperando, ofrecida y nada; por día y por semana, en los dos anchos). G1 a G3. Sonnet en medium. Las marcas solo van en una clase **llena** (`state: 'llena'`): una clase de su lista con lugar libre se ve y se reserva como cualquiera (lectura 9).

**Files:**
- Modify: `src/components/alumna/horario/day-list.tsx`, `src/components/alumna/horario/week-grid.tsx`, `src/components/alumna/horario/horario-view.tsx`, `src/app/alumna/(app)/horario-con-cuenta.tsx`

- [x] **Step 1: El interruptor.** En `horario-view.tsx`, `Props` suma:

```ts
  /** La clase llena se toca y abre su lista de espera (2e-espera). Sin cuenta, no; en «cambiar de clase» (2d), tampoco. */
  listaDeEspera?: boolean;
```

  En `HorarioView`, `const lista = cuenta && (listaDeEspera ?? true);` y pasar `lista={lista}` a `<DayList …>` y a `<WeekGrid …>`. Si alguien más pinta `DayList` o `WeekGrid` (`grep -rn "<DayList\|<WeekGrid" src`; por ejemplo la vitrina sin cuenta), pasarle `lista={false}`. En `horario-con-cuenta.tsx`, `Props` suma el mismo `listaDeEspera?: boolean` (mismo comentario) y se pasa a `<HorarioView … listaDeEspera={listaDeEspera} />`.

- [x] **Step 2: Por día.** En `day-list.tsx`, importar `ChevronRight`, `Ticket` y `Users` de `lucide-react`. `Estado` pasa a:

```tsx
function Estado({ c, lista }: { c: ClassView; lista: boolean }) {
  const base = 'inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap';
  if (lista && c.state === 'llena' && c.lista === 'ofrecida') {
    // G3: en tierra y sin reloj; el reloj va en el renglón de arriba del horario (tarea 11).
    return (
      <span className={cn(base, 'font-medium text-em')}>
        <Ticket aria-hidden className="size-3.5" strokeWidth={1.8} />
        Tu lugar te espera
      </span>
    );
  }
  if (lista && c.state === 'llena' && c.lista === 'esperando') {
    // G2: en carbón (el color queda para lo que pide actuar).
    return (
      <span className={cn(base, 'font-medium text-ink')}>
        <Users aria-hidden className="size-3.5" strokeWidth={1.8} />
        Estás en la lista
      </span>
    );
  }
  if (lista && c.state === 'llena') {
    // G1: «Llena» y debajo «Lista de espera ›» (en computadora, el botón de la derecha lo dice).
    return (
      <span className="flex flex-col items-end gap-0.5 lg:items-start">
        <span className={cn(base, 'text-(--a-txt2)')}>{c.label}</span>
        <span className={cn(base, 'gap-0.5 font-medium text-ink lg:hidden')}>
          Lista de espera
          <ChevronRight aria-hidden className="size-3.5" strokeWidth={2} />
        </span>
      </span>
    );
  }
  const acento = c.state === 'ultimo' || c.state === 'mia';
  return (
    <span className={cn(base, 'text-(--a-txt2)', acento && 'font-medium text-em')}>
      {c.state === 'mia' ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : null}
      {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
      {c.label}
    </span>
  );
}
```

  (Si la tarea 23 del 2c cambió el cuerpo de `Estado`, se conserva lo suyo en la última rama y se agregan las tres de arriba antes.)

  En `ClaseRow`, que recibe `lista: boolean`:

```tsx
  // G1: con cuenta, la clase llena se toca y abre su lista (la de su lista también). Las de otra coach no (`dimmed`).
  const conLista = lista && c.state === 'llena' && !dimmed;
  const reservable = ((c.state === 'libre' || c.state === 'ultimo') && !dimmed) || conLista;
  const apagada = (c.state === 'llena' && !conLista) || c.state === 'paso' || c.state === 'cerrada';
```

  Las dos `<Estado c={c} />` pasan a `<Estado c={c} lista={lista} />`. El botón de la derecha en computadora:

```tsx
      {conLista ? (
        c.lista === 'ofrecida' ? (
          <span aria-hidden className={cn(aButton({ variant: 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex')}>
            Verlo
          </span>
        ) : (
          // «Ver» y «Lista de espera»: letra subrayada, sin contorno (`.e2-lb`).
          <span aria-hidden className="hidden min-h-11 items-center px-3 text-sm font-medium underline decoration-1 underline-offset-4 lg:inline-flex">
            {c.lista === 'esperando' ? 'Ver' : 'Lista de espera'}
          </span>
        )
      ) : reservable ? (
        <span aria-hidden className={cn(aButton({ variant: selected ? 'primary' : 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex')}>
          {selected ? 'Elegida' : 'Reservar'}
        </span>
      ) : null}
```

  y el nombre del enlace:

```tsx
  const voz = !conLista ? `${c.label}. Reservar` : c.lista === 'ofrecida' ? 'tu lugar te espera' : c.lista === 'esperando' ? 'estás en la lista de espera' : 'llena. Abre la lista de espera';
  …
      aria-label={`${timeLabel(c.time)} con ${coach.short}, ${voz}`}
```

  `DayList` recibe `lista: boolean` en `Props` y lo pasa a cada `<ClaseRow … lista={lista} />`.

- [x] **Step 3: Por semana.** En `week-grid.tsx`, importar `Ticket` y `Users`. `Celda` recibe `lista: boolean`; antes de `if (c.state === 'libre' || c.state === 'ultimo') {`:

```tsx
  if (lista && c.state === 'llena') {
    // G1 a G3: la celda llena se toca. Celular: la raya, o el ícono de su lista; computadora: «Llena», «En lista» o «Te espera».
    const of = c.lista === 'ofrecida';
    const en = c.lista === 'esperando';
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${of ? 'tu lugar te espera' : en ? 'estás en la lista de espera' : 'llena. Abre la lista de espera'}`}
        className={cn(
          CELDA,
          'outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          of && 'bg-(--a-card) font-medium text-em shadow-[inset_0_0_0_1.5px_var(--em)]',
          en && 'bg-background font-medium text-ink',
          !of && !en && 'bg-background text-ink/35 hover:text-ink lg:bg-transparent lg:text-ink/65',
          selected && !of && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        {of ? <Ticket aria-hidden className="size-4 lg:size-3.5" strokeWidth={1.6} /> : en ? <Users aria-hidden className="size-4 lg:size-3.5" strokeWidth={1.6} /> : null}
        <span aria-hidden className="lg:hidden">
          {of || en ? '' : '–'}
        </span>
        <span aria-hidden className="hidden lg:inline">
          {of ? 'Te espera' : en ? 'En lista' : 'Llena'}
        </span>
      </Link>
    );
  }
```

  `WeekGrid` recibe `lista: boolean` y lo pasa a cada `<Celda … lista={lista} />`. Debajo del cuadro, la nota de la semana del 2c (tarea 24) suma la frase del dibujo (`notaSem` de mas-2e.js) y, solo en celular, si alguna clase llena de la semana es de su lista, un renglón con ícono arriba de la nota (`.e2-ley`). En `WeekGrid`, junto a `falta`:

```tsx
  // 2e-espera: la frase de la lista y la leyenda de su clase (`notaSem` y `.e2-ley` de mas-2e.js).
  const suya = lista ? semana.cols.flatMap((col) => col.dia?.classes ?? []).filter((c) => c.state === 'llena' && c.lista) : [];
  const ley = suya.length === 0 ? null : suya.some((c) => c.lista === 'ofrecida') ? { Icon: Ticket, texto: 'Tu lugar te espera' } : { Icon: Users, texto: 'Estás en la lista de espera' };
  const notaListaCel = lista ? 'La raya es una clase llena: tócala para anotarte en la lista de espera. ' : '';
  const notaListaPc = lista ? 'Toca una clase llena para anotarte en su lista de espera. ' : '';
```

  y el final de la `<section>` (lo que dejó la tarea 24, desde la línea de celular) queda:

```tsx
      <div aria-hidden className="h-px bg-(--a-hair) lg:hidden" />
      {ley ? (
        <p className="mb-1.5 flex items-center gap-1.5 text-sm text-ink lg:hidden">
          <ley.Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
          {ley.texto}
        </p>
      ) : null}
      <p className="text-xs leading-[1.4] text-(--a-txt2) lg:hidden">
        {`Toca una clase para apartar tu lugar. El número dice cuántos lugares quedan; con punto, es el último. ${notaListaCel}${gris ? 'Con un punto gris, ya pasó o ya cerró. ' : ''}${falta}`.trim()}
      </p>
      {notaListaPc || falta ? (
        <>
          <div aria-hidden className="hidden h-px bg-(--a-hair) lg:block" />
          <p className="hidden text-sm text-(--a-txt2) lg:block">{`${notaListaPc}${falta}`.trim()}</p>
        </>
      ) : null}
    </section>
```

  (El orden de las frases es el de `notaSem`: la de la lista va antes de la del punto gris.)

  (Los nombres `semana.cols` y `col.dia.classes` son los de la tarea 24 del 2c: confirmarlos en «Antes de la tarea 14».)

- [x] **Step 4: Comprobar.** `P exec tsc --noEmit` y `P lint` → PASS. Avisar al usuario (puerto 3100) y correr `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario reservar` → PASS (las del 2c no cambian: sus clases no están llenas). La prueba de navegador de esto va en la tarea 13. Mirar a 390 y 1440 contra «Reservar, con la lista de espera» (por día y por semana, con los tres casos del control).

- [x] **Step 5: Commit.**

```bash
git add src/components/alumna/horario "src/app/alumna/(app)/horario-con-cuenta.tsx"
git commit -m "Alumnas: la clase llena se toca y abre su lista de espera, y el horario marca la clase de su lista y la de su lugar liberado"
```

---

### Task 10: La clase: Esta clase está llena, Estás en la lista y Se acabó el tiempo

Dibujo: grupos A, B y D del artifact (controles «Qué pasa», «Cómo se reparte el lugar», «El tiempo que da el estudio», «Otras clases ese día» y «Su lugar en la fila»). G4 a G7, G12 y G16. Sonnet en medium. La forma es la de «la clase ya no se puede reservar» del 2c: hoja en celular (`ASheetHeader` con `center` e `icon`) y columna derecha en computadora.

Antes de tocar la página, leer `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md` (en Next 16 `searchParams` es una promesa) y `04-functions/use-router.md`.

**Files:**
- Create: `src/components/alumna/espera/piezas.tsx`, `src/components/alumna/espera/clase-espera.tsx`
- Modify: `src/app/alumna/(app)/clase/[id]/page.tsx`

- [x] **Step 1: Las piezas que se repiten.** Crear `src/components/alumna/espera/piezas.tsx` (sin estado; lo usan la clase, la ventana y Mis clases):

```tsx
import { Bell, ChevronRight, Clock, Ticket, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import type { Linea, Titulo } from '@/lib/alumna/espera-textos';
import type { ClassView, CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

const ICONOS: Record<Linea['icono'], LucideIcon> = { campana: Bell, reloj: Clock, gente: Users, boleto: Ticket };

/** Un título del dibujo con su última palabra en tierra (lectura 29). */
export function TituloE({ t }: { t: Titulo }) {
  return (
    <>
      {t.antes} <em className="text-em not-italic">{t.enfasis}</em>
    </>
  );
}

/** El ícono en círculo de arriba (`.np-i`); con la palomita de «Ya estás en la lista», en carbón. */
export function IconoCirculo({ icon: Icon, oscuro = false }: { icon: LucideIcon; oscuro?: boolean }) {
  return (
    <span aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-full shadow-(--a-card-shadow)', oscuro ? 'bg-ink text-background' : 'bg-(--a-card) text-ink')}>
      <Icon className="size-6" strokeWidth={1.6} />
    </span>
  );
}

/** Una frase por renglón (`dosR`). */
export function Frases({ lineas }: { lineas: string[] }) {
  return (
    <>
      {lineas.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
    </>
  );
}

/** Los renglones con ícono, al centro como grupo (`.e2-d`); en computadora, en un recuadro blanco (`.e2-dt`). */
export function Lineas({ lineas, caja = false }: { lineas: Linea[]; caja?: boolean }) {
  const lista = (
    <ul className="mx-auto flex w-fit max-w-full flex-col gap-2 text-left">
      {lineas.map((l) => {
        const Icon = ICONOS[l.icono];
        return (
          <li key={`${l.antes}${l.fuerte}`} className="flex items-center gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
            <Icon aria-hidden className="size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
            <span>
              {l.antes}
              {l.fuerte ? <b className="font-medium text-ink">{l.fuerte}</b> : null}
              {l.despues}
            </span>
          </li>
        );
      })}
    </ul>
  );
  if (!caja) return lista;
  return <div className="w-full rounded-[20px] bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow)">{lista}</div>;
}

/** «Otras clases de hoy con lugar» (`.e2-o`), en renglones que se tocan y llevan a Elegir lugar (lectura 10 y 27). */
export function OtrasClases({ otras, coaches, hoy }: { otras: ClassView[]; coaches: CoachView[]; hoy: boolean }) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const filas = otras.filter((c) => byId.has(c.coachId));
  if (filas.length === 0) return null;
  return (
    <div className="flex w-full flex-col text-left">
      <p className={cn(ET, 'pb-2')}>{hoy ? 'Otras clases de hoy con lugar' : 'Otras clases de ese día con lugar'}</p>
      {filas.map((c) => {
        const coach = byId.get(c.coachId)!;
        return (
          <Link
            key={c.id}
            href={`/clase/${c.id}`}
            aria-label={`Reservar ${timeLabel(c.time)} con ${coach.short}`}
            className="flex min-h-[52px] w-full items-center gap-3 border-t border-(--a-hair) py-2 outline-none last:border-b focus-visible:ring-2 focus-visible:ring-ink"
          >
            <CoachAvatar coach={coach} size="s" />
            <span className="mr-auto flex min-w-0 flex-col gap-px">
              <b className="font-medium">{timeLabel(c.time)}</b>
              <span className="text-sm text-(--a-txt2)">con {coach.short}</span>
            </span>
            <span className={cn('inline-flex items-center gap-1.5 text-sm whitespace-nowrap', c.state === 'ultimo' ? 'font-medium text-em' : 'text-(--a-txt2)')}>
              {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
              {c.label}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-(--a-txt2)" />
          </Link>
        );
      })}
    </div>
  );
}

/** «Ver paquetes» junto a la frase de por qué no (`.ap-r`), como el botón apagado de Elegir lugar. */
export function SinClaseRenglon({ texto, paquetes }: { texto: string; paquetes: boolean }) {
  return (
    <div className="flex w-full items-center justify-between gap-3 pt-1">
      <span className="text-left text-sm text-(--a-txt2)">{texto}</span>
      {paquetes ? (
        <Link href="/paquetes" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-ink px-6 text-sm font-medium">
          Ver paquetes
        </Link>
      ) : null}
    </div>
  );
}
```

  («Ver paquetes» usa `aButton({ variant: 'outline', size: 'sm' })` si se prefiere: es lo mismo que Elegir lugar. Que quede igual que allá.)

- [x] **Step 2: Lo que hace cada botón.** Crear `src/components/alumna/espera/clase-espera.tsx`. Primero el gancho y el cuerpo, que comparten la hoja y la columna:

```tsx
'use client';

import { Check, Clock, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { anotarmeAction, salirDeListaAction } from '@/app/alumna/_acciones/espera';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { Clase } from '@/lib/alumna/clase';
import type { Espera } from '@/lib/alumna/espera';
import {
  ERROR_ANOTAR,
  ERROR_SALIR,
  SIN_CLASE_OTRA_VEZ,
  TIEMPO_TEXTO,
  claseHref,
  TITULO_LLENA,
  TITULO_TIEMPO,
  YA_TOMADO,
  frases,
  lineasLista,
  lineasLlena,
  tituloLista,
  type MomentoLista,
  type PantallaEspera,
} from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { Frases, IconoCirculo, Lineas, OtrasClases, SinClaseRenglon, TituloE } from './piezas';

type Props = { espera: Espera; clase: Clase; pantalla: Exclude<PantallaEspera, 'ofrecida'>; momento: MomentoLista };

/** Anotarse y salir, en la hoja y en la columna (lecturas 16, 21 y 30). */
function useLista(espera: Espera, clase: Clase) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'anotar' | 'salir' | null>(null);
  const [error, setError] = useState<{ en: 'anotar' | 'salir'; texto: string } | null>(null);

  function anotar() {
    setError(null);
    setAccion('anotar');
    start(async () => {
      const r = await anotarmeAction({ classId: clase.id }).catch(() => null);
      if (!r) return setError({ en: 'anotar', texto: ERROR_ANOTAR });
      if (!r.ok) return setError({ en: 'anotar', texto: r.message });
      // Con lugar libre, Elegir lugar (lectura 25); si no, «Ya estás en la lista.» (lectura 21). Con su filtro (lectura 33).
      router.replace(claseHref(clase.id, { anotada: r.data.kind === 'anotada', coach }));
    });
  }

  function salir() {
    if (!espera.entryId) return;
    const entryId = espera.entryId;
    setError(null);
    setAccion('salir');
    start(async () => {
      const r = await salirDeListaAction({ entryId }).catch(() => null);
      if (!r) return setError({ en: 'salir', texto: ERROR_SALIR });
      if (!r.ok) return setError({ en: 'salir', texto: r.message });
      if (r.data.kind === 'ya_tomado') return setError({ en: 'salir', texto: YA_TOMADO });
      // Sin preguntar (G7): de regreso a «Esta clase está llena», sin las marcas de la dirección.
      router.replace(claseHref(clase.id, { coach }));
    });
  }

  return { anotar, salir, pending, accion, error };
}

type Partes = { icono: ReactNode; titulo: ReactNode; lead: ReactNode | null; cuerpo: ReactNode; pie: ReactNode };

/** Lo que pinta cada pantalla (`vLlena`, `vEnLista` y `vTiempo` de mas-2e.js). `caja`: en computadora, los renglones van en el recuadro blanco. */
function usePartes({ espera, clase, pantalla, momento }: Props, caja: boolean): Partes {
  const l = useLista(espera, clase);
  const [coach] = useHorarioParam('coach');
  const errorId = useId();
  const horario = horarioHref(clase.date, coach);
  const hoy = clase.day.tag === 'HOY';
  const sinClase = clase.credit.kind === 'sin';
  const paquetes = clase.credit.kind === 'sin' && clase.credit.paquetes;
  const anotando = l.pending && l.accion === 'anotar';
  const saliendo = l.pending && l.accion === 'salir';
  const err = (en: 'anotar' | 'salir') => (l.error?.en === en ? <AButtonError id={errorId}>{l.error.texto}</AButtonError> : null);

  if (pantalla === 'en_lista') {
    const t = tituloLista(momento);
    return {
      icono: <IconoCirculo icon={t.palomita ? Check : Users} oscuro={t.palomita} />,
      titulo: <TituloE t={t} />,
      lead: t.lead.length ? <Frases lineas={t.lead} /> : null,
      cuerpo: <Lineas lineas={lineasLista(espera.modo, espera.tiempoOferta, espera.lugar, momento)} caja={caja} />,
      pie: (
        <>
          <Link href="/mis-clases" className={aButton({ block: true })}>
            Ver mis clases
          </Link>
          <AButton variant="outline" block loading={saliendo} disabled={anotando} failed={l.error?.en === 'salir'} aria-describedby={l.error?.en === 'salir' ? errorId : undefined} onClick={l.salir}>
            {saliendo ? 'Saliendo de la lista…' : 'Salir de la lista'}
          </AButton>
          {err('salir')}
        </>
      ),
    };
  }

  if (pantalla === 'tiempo') {
    return {
      icono: <IconoCirculo icon={Clock} />,
      titulo: <TituloE t={TITULO_TIEMPO} />,
      lead: <Frases lineas={frases(TIEMPO_TEXTO)} />,
      cuerpo: <OtrasClases otras={espera.otras} coaches={espera.coaches} hoy={hoy} />,
      pie:
        espera.noPuedeAnotarse !== null ? (
          <>
            <Link href={horario} className={aButton({ block: true })}>
              Ver el horario
            </Link>
            <SinClaseRenglon texto={sinClase ? SIN_CLASE_OTRA_VEZ : espera.noPuedeAnotarse} paquetes={paquetes} />
          </>
        ) : (
          <>
            <AButton block loading={anotando} failed={l.error?.en === 'anotar'} aria-describedby={l.error?.en === 'anotar' ? errorId : undefined} onClick={l.anotar}>
              {anotando ? 'Anotándote…' : 'Anotarme otra vez'}
            </AButton>
            {err('anotar')}
            <Link href={horario} aria-disabled={anotando || undefined} className={cn(aButton({ variant: 'outline', block: true }), anotando && 'pointer-events-none opacity-50')}>
              Ver el horario
            </Link>
          </>
        ),
    };
  }

  // Llena.
  return {
    icono: <IconoCirculo icon={Users} />,
    titulo: <TituloE t={TITULO_LLENA} />,
    lead: null,
    cuerpo: (
      <>
        <Lineas lineas={lineasLlena(espera.modo, espera.tiempoOferta)} caja={caja} />
        <OtrasClases otras={espera.otras} coaches={espera.coaches} hoy={hoy} />
      </>
    ),
    pie:
      espera.noPuedeAnotarse !== null ? (
        <>
          <AButton block disabled>
            Anotarme en la lista de espera
          </AButton>
          <SinClaseRenglon texto={espera.noPuedeAnotarse} paquetes={paquetes} />
        </>
      ) : (
        <>
          <AButton block loading={anotando} failed={l.error?.en === 'anotar'} aria-describedby={l.error?.en === 'anotar' ? errorId : undefined} onClick={l.anotar}>
            {anotando ? 'Anotándote…' : 'Anotarme en la lista de espera'}
          </AButton>
          {l.error?.en === 'anotar' ? err('anotar') : <small className="text-sm leading-[21px] text-(--a-txt2)">Anotarte no usa clases.</small>}
        </>
      ),
  };
}
```

  (importar `cn` de `@/lib/utils`.)

- [x] **Step 3: La columna y la hoja.** En el mismo archivo:

```tsx
/** Computadora: la columna derecha (`hoja2e` con `S.pc` de mas-2e.js), como la clase que ya no se puede reservar. */
export function EsperaRail(props: Props) {
  const { clase } = props;
  const p = usePartes(props, true);
  const [coach] = useHorarioParam('coach');
  // Como Elegir lugar: al abrir, el foco va al título.
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), [props.pantalla]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Lista de espera</p>
        <Link href={horarioHref(clase.date, coach)} className={aTextLink}>
          <span>Cerrar</span>
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={clase.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className={ET}>{clase.day.eyebrow}</span>
          <Hora time={clase.time} />
          <span className="text-sm text-(--a-txt2)">
            Con {clase.coach.short} · {clase.duration} minutos
          </span>
        </span>
      </div>
      <div className="flex flex-col items-center gap-2.5 text-center">
        {p.icono}
        <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl leading-6 outline-none">
          {p.titulo}
        </h2>
        {p.lead ? <p className="text-(--a-txt2) [text-wrap:balance]">{p.lead}</p> : null}
      </div>
      {p.cuerpo}
      <div className="flex flex-col items-center gap-2">{p.pie}</div>
    </div>
  );
}

/** Celular: la hoja sobre el horario (`hoja2e` de mas-2e.js), con las dos pastillas de la clase. */
export function EsperaHoja(props: Props) {
  const { clase } = props;
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const p = usePartes(props, false);
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      <ASheetHeader compact center icon={p.icono} step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title={p.titulo} lead={p.lead ?? undefined} />
      <div className="flex flex-wrap justify-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-2 text-sm font-medium">
          <CoachAvatar coach={clase.coach} size="xs" className="size-6" />
          {clase.coach.short}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
          <Clock aria-hidden className="size-4" strokeWidth={1.6} />
          {clase.duration} min
        </span>
      </div>
      {p.cuerpo}
      <div className="flex flex-col items-center gap-2 pt-3">{p.pie}</div>
    </ASheet>
  );
}
```

  (La tarea 11 envuelve esta hoja, y todo lo que va en el hueco `overlay` de la página, en `EsperaMarco`.)

  `ASheetHeader` envuelve `lead` en `Dialog.Description` (un `<p>`): `Frases` da `<span className="block">`, que sí cabe en un `<p>`.

- [x] **Step 4: La página.** En `src/app/alumna/(app)/clase/[id]/page.tsx` (lo que dejó el 2c se queda; esto se agrega):

  Firma y redirección (G15: la marca sobrevive a Entrar):

```tsx
export default async function ClasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const uno = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);
  const aviso = uno(q.aviso);
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí, con la marca del aviso para todas si la traía.
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}${aviso === AVISO_LUGAR ? `?aviso=${AVISO_LUGAR}` : ''}`)}`);
  const now = new Date();
  // Lectura 9: primero la lista (vence lo vencido, lectura 5) y después la clase, con la misma hora.
  const espera = await loadEspera(db, id, alumna.id, now);
  const clase = await loadClase(db, id, alumna.id, now);
```

  (antes, `loadClase(db, id, alumna.id, new Date())`.) Después del bloque `if (!clase) { … }` del 2c y **antes** del aviso de «sin clases»:

```tsx
  // La lista de espera (lectura 20): su oferta, «Estás en la lista», «Se acabó el tiempo» o «Esta clase está llena».
  const pantalla = espera ? pantallaEspera(espera.estado, { mine: clase.mine !== null, razon: clase.razon, hayLugar: clase.seats.some((s) => s.free) }) : null;
  if (espera && pantalla && pantalla !== 'ofrecida') {
    const props = { espera, clase, pantalla, momento: momentoLista({ anotada: uno(q.anotada), aviso }) };
    return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<EsperaRail {...props} />} railLabel="Lista de espera" overlay={<EsperaHoja {...props} />} />;
  }
```

  Imports: `loadEspera` de `@/lib/alumna/espera`; `AVISO_LUGAR`, `momentoLista` y `pantallaEspera` de `@/lib/alumna/espera-textos`; `EsperaHoja` y `EsperaRail` de `@/components/alumna/espera/clase-espera`. El `metadata` se queda («Elige tu lugar»). La rama `ofrecida` la pone la tarea 11; mientras, esa clase cae en lo del 2c, como hoy.

- [x] **Step 5: Comprobar.** `P exec tsc --noEmit` y `P lint` → PASS. Avisar al usuario (puerto 3100), levantar la app con los datos de prueba de la tarea 13 si ya existen o, si no, con una clase llena hecha a mano en la base local, y mirar a 390 y 1440 contra los grupos A, B y D, caso por caso: llena (por turnos y para todas, con y sin otras clases, sin clase para ese día, anotándote, error), en la lista (los tres títulos, con y sin su lugar, saliendo, error) y se acabó el tiempo (puede, no puede, anotándote). Las pruebas de navegador van en la tarea 13.

- [x] **Step 6: Commit.**

```bash
git add src/components/alumna/espera "src/app/alumna/(app)/clase/[id]/page.tsx"
git commit -m "Alumnas: la clase llena abre su lista de espera: anotarse, «Estás en la lista» con el título según el momento, salir sin preguntar y «Se acabó el tiempo» con «Anotarme otra vez»"
```

---

### Task 11: Se liberó tu lugar: la ventana con su reloj, al abrir la app y en la clase, y el renglón que deja la ✕

Dibujo: grupo C del artifact (controles «Qué pasa» y «Lo que le cuesta tomarlo») y el aviso cerrado de la línea (`node herramientas\arma.cjs b3`, «Aviso con tiempo contado»; reloj grande sobre círculo blanco). G8 a G12, G17 a G19. Sonnet en medium. **No existe en el código:** se construye aquí. Lecturas 22 a 26.

Antes, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-pathname.md` y `use-router.md`.

**Files:**
- Create: `src/components/alumna/espera/reloj.tsx`, `src/components/alumna/espera/oferta.tsx`, `src/components/alumna/espera/oferta-aviso.tsx`, `src/components/alumna/espera/marco.tsx`
- Modify: `src/app/alumna/(app)/clase/[id]/page.tsx`, `src/app/alumna/(app)/layout.tsx`, `src/app/alumna/(app)/horario-con-cuenta.tsx`

- [x] **Step 1: El reloj.** Crear `src/components/alumna/espera/reloj.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import { POCO_TIEMPO, relojTexto, relojVoz } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';

/**
 * La hora del servidor, cada segundo (lectura 23): la diferencia con el reloj del aparato se toma una vez cada vez que
 * llega un `ahora` nuevo. Solo corre mientras `activo` (sin ofertas, no hace nada). Lo llama quien contiene la ventana o
 * el renglón, que vive mientras la página.
 */
export function useHoraServidor(ahora: string, activo = true): number {
  const [t, setT] = useState(() => Date.parse(ahora));
  useEffect(() => {
    if (!activo) return;
    const diferencia = Date.parse(ahora) - Date.now();
    const id = setInterval(() => setT(Date.now() + diferencia), 1000);
    return () => clearInterval(id);
  }, [ahora, activo]);
  return t;
}

/** El reloj grande (`reloj3('blanco')`): el aro es lo que queda del tiempo que se le dio a esta oferta. 148 px en celular. */
export function Reloj({ seg, total }: { seg: number; total: number }) {
  const poco = seg <= POCO_TIEMPO;
  const parte = total > 0 ? Math.min(1, seg / total) : 0;
  return (
    <span role="timer" aria-label={`Te quedan ${relojVoz(seg)} para tomarlo`} className="relative grid size-[148px] shrink-0 place-items-center rounded-full bg-(--a-card) shadow-[0_8px_28px_rgb(178_102_90/0.14),0_0_0_1px_rgb(44_44_44/0.05)] lg:size-[132px]">
      <svg viewBox="0 0 104 104" aria-hidden className="absolute inset-[10px] size-[calc(100%-20px)]">
        <circle cx="52" cy="52" r="46" fill="none" strokeWidth="4.5" className="stroke-ink/12" />
        <circle
          cx="52"
          cy="52"
          r="46"
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={`${(289 * parte).toFixed(1)} 289`}
          transform="rotate(-90 52 52)"
          className={cn('transition-[stroke-dasharray] duration-1000 ease-linear motion-reduce:transition-none', poco ? 'stroke-em' : 'stroke-ink')}
        />
      </svg>
      <span aria-hidden className="relative flex flex-col items-center leading-none">
        <b className={cn('font-heading text-[36px] font-normal tabular-nums', poco && 'text-em')}>{relojTexto(seg)}</b>
        <i className="mt-[5px] text-[11px] font-semibold tracking-[.14em] text-(--a-txt2) uppercase not-italic">min</i>
      </span>
    </span>
  );
}
```

- [x] **Step 2: Lo que se recuerda en el aparato.** Crear `src/components/alumna/espera/oferta-aviso.tsx` con, por ahora, solo esto (el aviso y el renglón van en los pasos 4 y 6):

```tsx
'use client';

import { useSyncExternalStore } from 'react';
import type { OfertaVista } from '@/lib/alumna/espera';

/** Una oferta concreta: la misma fila puede recibir otra si vuelve a esperar (G18). */
export const claveOferta = (o: OfertaVista) => `${o.entryId}:${o.oferta.expiresAt}`;

const EVENTO = 'luma-oferta-cerrada';
let version = 0;
const suscribir = (aviso: () => void) => {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
};

/**
 * Cuántas veces se ha cerrado una oferta con la ✕ en este aparato; -1 en el servidor. Las piezas lo leen para volver a
 * pintarse al cerrar y para saber que ya están en el navegador (`sessionStorage` solo existe ahí).
 */
export function useCerradas(): number {
  return useSyncExternalStore(
    suscribir,
    () => version,
    () => -1,
  );
}

/** ¿La cerró con la ✕? Si no se puede leer, no: sale otra vez, que es lo seguro (lectura 26). */
export function fueCerrada(o: OfertaVista): boolean {
  try {
    return window.sessionStorage.getItem(`luma-oferta-cerrada:${claveOferta(o)}`) === '1';
  } catch {
    return false;
  }
}

/** La ✕: no suelta nada. La recuerdan el aviso del layout y la ventana de la clase (B4). */
export function recordarCerrada(o: OfertaVista) {
  try {
    window.sessionStorage.setItem(`luma-oferta-cerrada:${claveOferta(o)}`, '1');
  } catch {
    // Sin dónde guardarlo, la próxima página la enseña otra vez.
  }
  version += 1;
  window.dispatchEvent(new Event(EVENTO));
}
```

- [x] **Step 3: La ventana.** Crear `src/components/alumna/espera/oferta.tsx`:

```tsx
'use client';

import { Clock, Info, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, useTransition } from 'react';
import { anotarmeAction, salirDeListaAction, tomarLugarAction } from '@/app/alumna/_acciones/espera';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { aInlineLink } from '@/components/alumna/text-link';
import type { OfertaVista } from '@/lib/alumna/espera';
import {
  ERROR_ANOTAR,
  ERROR_SALIR,
  ERROR_TOMAR,
  FUERA_DE_USO,
  SIN_CLASE_AL_TOMAR,
  SIN_CLASE_OTRA_VEZ,
  TIEMPO_TEXTO,
  TITULO_NO_SE_PUDO,
  TITULO_OFERTA,
  TITULO_TIEMPO,
  VER_PAQUETES,
  YA_TOMADO,
  claseHref,
  frases,
  segundosRestantes,
} from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { Frases, IconoCirculo, SinClaseRenglon, TituloE } from './piezas';
import { Reloj } from './reloj';

/** Cómo terminó: lo guarda quien contiene la ventana, para que no se pierda al volver a pintar la página (lectura 22). */
export type FinalOferta = 'tiempo' | 'sin_clase' | 'fuera_de_uso';

type Props = {
  o: OfertaVista;
  /** La hora del servidor (`useHoraServidor`). */
  servidor: number;
  /** Con dos a la vez: la que sigue (G10). */
  siguiente: OfertaVista | null;
  total: number;
  final: FinalOferta | null;
  setFinal: (f: FinalOferta) => void;
  /** La ✕, Esc o tocar fuera: no suelta nada. También «Ver el horario» y «Ver paquetes» de los finales. */
  onCerrar: () => void;
  /** Soltó el lugar con «No lo quiero». */
  onSuelta: () => void;
  /** Ya no hay oferta que enseñar y la pantalla va a otro lado (se anotó otra vez, o `tiempo` al tomar): solo se suelta. */
  onListo: () => void;
  /** Tomó el lugar y va camino a la reserva hecha: quien la contiene la sigue enseñando, cargando (C10). */
  onYendo?: () => void;
};

/** «Se liberó tu lugar» con su reloj, y sus finales (`ofertaWin` y `ofertaNo` de mas-2e.js; `ur-fin` de mas-comp2.js). */
export function OfertaVentana({ o, servidor, siguiente, total, final, setFinal, onCerrar, onSuelta, onListo, onYendo }: Props) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const seg = segundosRestantes(o.oferta.expiresAt, servidor);
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'tomar' | 'soltar' | 'anotar' | null>(null);
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<{ en: 'tomar' | 'soltar' | 'anotar'; texto: string } | null>(null);
  const errorId = useId();
  const horario = horarioHref(o.date, coach);

  // Lectura 24: al llegar a cero con la ventana abierta, su final, y el servidor vence la oferta.
  useEffect(() => {
    if (seg === 0 && !final && !pending && !yendo) {
      setFinal('tiempo');
      router.refresh();
    }
  }, [seg, final, pending, yendo, setFinal, router]);

  function tomar() {
    setError(null);
    setAccion('tomar');
    start(async () => {
      const r = await tomarLugarAction({ entryId: o.entryId }).catch(() => null);
      if (!r) return setError({ en: 'tomar', texto: ERROR_TOMAR });
      if (!r.ok) return setError({ en: 'tomar', texto: r.message });
      if (r.data.kind === 'hecha') {
        setYendo(true);
        onYendo?.();
        router.push(`/clase/${r.data.classId}/hecha`);
        return;
      }
      if (r.data.kind === 'sin_clase' || r.data.kind === 'fuera_de_uso') return setFinal(r.data.kind);
      // `tiempo` (lectura 19): puede no ser el tiempo; se cierra y la página se vuelve a pedir.
      onListo();
      router.refresh();
    });
  }

  function soltar() {
    setError(null);
    setAccion('soltar');
    start(async () => {
      const r = await salirDeListaAction({ entryId: o.entryId }).catch(() => null);
      if (!r) return setError({ en: 'soltar', texto: ERROR_SALIR });
      if (!r.ok) return setError({ en: 'soltar', texto: r.message });
      if (r.data.kind === 'ya_tomado') return setError({ en: 'soltar', texto: YA_TOMADO });
      onSuelta();
    });
  }

  function anotar() {
    setError(null);
    setAccion('anotar');
    start(async () => {
      const r = await anotarmeAction({ classId: o.classId }).catch(() => null);
      if (!r) return setError({ en: 'anotar', texto: ERROR_ANOTAR });
      if (!r.ok) return setError({ en: 'anotar', texto: r.message });
      onListo();
      // Con lugar libre, Elegir lugar; si no, «Ya estás en la lista.» (lecturas 21 y 25).
      router.push(claseHref(o.classId, { anotada: r.data.kind === 'anotada', coach }));
    });
  }

  const fallo = (en: 'tomar' | 'soltar' | 'anotar') => (error?.en === en ? <AButtonError id={errorId}>{error.texto}</AButtonError> : null);
  const ocupado = (en: 'tomar' | 'soltar' | 'anotar') => (pending || yendo) && accion === en;
  const verHorario = (variant: 'primary' | 'outline') => (
    <Link href={horario} onClick={onCerrar} className={aButton({ variant, block: true })}>
      Ver el horario
    </Link>
  );

  if (final) {
    // Los finales: «Se acabó el tiempo» (G12, G19), «ya no tenía clase» (G9) y «el reformer salió de uso» (G18).
    // Otra `key`: el foco pasa al título nuevo (el botón que lo tenía ya no existe).
    const tiempo = final === 'tiempo';
    const lead = tiempo ? TIEMPO_TEXTO : final === 'sin_clase' ? SIN_CLASE_AL_TOMAR : FUERA_DE_USO;
    return (
      <ASheet key={`final-${final}`} open onClose={onCerrar} size="md">
        <ASheetHeader compact center icon={<IconoCirculo icon={tiempo ? Clock : Info} />} title={<TituloE t={tiempo ? TITULO_TIEMPO : TITULO_NO_SE_PUDO} />} lead={<Frases lineas={frases(lead)} />} />
        <div className="flex w-full flex-col gap-2 pt-1">
          {tiempo && o.oferta.sinClase ? (
            <>
              {verHorario('primary')}
              <SinClaseRenglon texto={SIN_CLASE_OTRA_VEZ} accion={o.oferta.paquetes ? VER_PAQUETES : null} />
            </>
          ) : tiempo ? (
            <>
              <AButton block loading={ocupado('anotar')} failed={error?.en === 'anotar'} aria-describedby={error?.en === 'anotar' ? errorId : undefined} onClick={anotar}>
                {ocupado('anotar') ? 'Anotándote…' : 'Anotarme otra vez'}
              </AButton>
              {fallo('anotar')}
              {verHorario('outline')}
            </>
          ) : final === 'sin_clase' ? (
            <>
              <Link href="/paquetes" onClick={onCerrar} className={aButton({ block: true })}>
                Ver paquetes
              </Link>
              {verHorario('outline')}
            </>
          ) : (
            verHorario('primary')
          )}
        </div>
      </ASheet>
    );
  }

  const tomando = ocupado('tomar');
  const soltando = ocupado('soltar');
  const reloj = <Reloj seg={seg} total={o.oferta.totalSeg} />;
  return (
    <ASheet key="oferta" open onClose={onCerrar} size="md">
      {/* Computadora: el reloj arriba del título (`ur-cen`); celular: debajo, con «para tomarlo». */}
      <div className="hidden justify-center lg:flex">{reloj}</div>
      <ASheetHeader compact step={<p className={ET}>{total > 1 ? `Lista de espera · 1 de ${total}` : 'Lista de espera'}</p>} title={<TituloE t={TITULO_OFERTA} />} />
      <div className="flex flex-col items-center gap-1.5 lg:hidden">
        {reloj}
        <span className="text-sm text-(--a-txt2)">para tomarlo</span>
      </div>
      {/* La clase (`.ur-c`), en su tarjeta blanca. */}
      <div className="flex w-full items-center gap-4 rounded-[20px] bg-(--a-card) p-3.5 text-left shadow-(--a-card-shadow)">
        <CoachAvatar coach={o.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ET}>{o.day.title}</span>
          <Hora time={o.time} />
          <span className="text-sm text-(--a-txt2)">
            con {o.coach.short} · {o.duration} min
          </span>
        </span>
      </div>
      <ul className="mx-auto flex w-fit max-w-full flex-col gap-2 text-left">
        <li className="flex items-start gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
          <Clock aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
          <span>
            Te lo guardamos hasta las <b className="font-medium text-ink">{o.oferta.hasta}</b>
          </span>
        </li>
        {o.oferta.sinClase ? (
          // G17: sin clase para ese día, la frase del motivo en tierra y «Ver paquetes».
          <li className="flex items-start gap-2.5 text-sm leading-[1.4] text-em">
            <Info aria-hidden className="mt-px size-[18px] shrink-0" strokeWidth={1.6} />
            <span>
              {o.oferta.usa}{' '}
              {o.oferta.paquetes ? (
                <Link href="/paquetes" className={aInlineLink}>
                  Ver paquetes
                </Link>
              ) : null}
            </span>
          </li>
        ) : (
          <li className="flex items-start gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
            <Ticket aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
            <span>{o.oferta.usa}</span>
          </li>
        )}
      </ul>
      <div className="flex w-full flex-col gap-2">
        <AButton block loading={tomando} disabled={o.oferta.sinClase || soltando} failed={error?.en === 'tomar'} aria-describedby={error?.en === 'tomar' ? errorId : undefined} onClick={tomar}>
          {tomando ? 'Tomando tu lugar…' : 'Tomar mi lugar'}
        </AButton>
        {fallo('tomar')}
        <AButton variant="outline" block loading={soltando} disabled={tomando} failed={error?.en === 'soltar'} aria-describedby={error?.en === 'soltar' ? errorId : undefined} onClick={soltar}>
          {soltando ? 'Saliendo de la lista…' : 'No lo quiero'}
        </AButton>
        {fallo('soltar')}
      </div>
      {siguiente ? (
        <p className="w-full border-t border-(--a-hair) pt-3 text-center text-sm text-(--a-txt2) [text-wrap:balance]">
          También se liberó tu lugar {siguiente.day.tag === 'HOY' ? 'de hoy' : `del ${siguiente.day.title.toLowerCase()}`} a las {timeLabel(siguiente.time)}. Te lo enseñamos enseguida.
        </p>
      ) : null}
    </ASheet>
  );
}
```

  (El reloj se pinta dos veces, uno por ancho; uno siempre va con `hidden`, así que el lector de pantalla oye uno solo.)

- [x] **Step 4: Al abrir la app.** En `oferta-aviso.tsx`, debajo de lo del paso 2 (sumar a los imports `usePathname`, `useRouter` de `next/navigation`, `useState` de `react`, `segundosRestantes` de `@/lib/alumna/espera-textos`, `OfertaVentana` y `FinalOferta` de `./oferta` y `useHoraServidor` de `./reloj`):

```tsx
/** Donde el aviso no sale (lectura 26): las páginas de una clase y Mis clases, que ya enseña su tarjeta (G14). */
const sinAviso = (pathname: string) => pathname.startsWith('/clase/') || pathname === '/mis-clases' || pathname.startsWith('/mis-clases/');

/**
 * «Se liberó tu lugar» al abrir la app, sobre lo que esté viendo (lectura 13). Primero la que vence antes (G10).
 * Su lista es la de la primera carga (el layout no se vuelve a pintar al navegar): las que ya pasaron de su hora no salen.
 */
export function OfertaAviso({ ofertas, ahora }: { ofertas: OfertaVista[]; ahora: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const cerradas = useCerradas();
  const [quitadas, setQuitadas] = useState<string[]>([]);
  // Con un final, la oferta se queda fija aunque la página se vuelva a pintar sin ella (lectura 22).
  const [fija, setFija] = useState<{ o: OfertaVista; final: FinalOferta } | null>(null);
  const servidor = useHoraServidor(ahora, ofertas.length > 0 || fija !== null);

  // `cerradas` es -1 en el servidor: ahí no se enseña nada (la primera pintura es la del servidor).
  const pendientes = cerradas < 0 ? [] : ofertas.filter((o) => !quitadas.includes(claveOferta(o)) && !fueCerrada(o) && segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  const o = fija?.o ?? pendientes[0] ?? null;
  if (!o || sinAviso(pathname)) return null;

  const quitar = (x: OfertaVista) => {
    setQuitadas((q) => [...q, claveOferta(x)]);
    setFija(null);
  };
  return (
    <OfertaVentana
      key={claveOferta(o)}
      o={o}
      servidor={servidor}
      siguiente={fija ? null : (pendientes[1] ?? null)}
      total={fija ? 1 : pendientes.length}
      final={fija?.final ?? null}
      setFinal={(final) => setFija({ o, final })}
      onCerrar={() => {
        if (!fija) recordarCerrada(o);
        quitar(o);
      }}
      onSuelta={() => {
        quitar(o);
        router.refresh();
      }}
      onListo={() => quitar(o)}
    />
  );
}
```

  (Al tomar el lugar desde aquí la app va a `/clase/<id>/hecha`, donde el aviso no sale: no hace falta `onYendo`.)

  En `src/app/alumna/(app)/layout.tsx`, dentro del `Promise.all` que ya tiene (sin quitar nada), con la misma hora:

```tsx
  const now = new Date();
  const [saldo, unread, ofertas] = await Promise.all([
    loadSaldo(db, alumna.id, now).then(saldoTexto),
    unreadCount(db, alumna.id),
    // El aviso «Se liberó tu lugar» al abrir la app (lectura 13). Si la lectura falla, la página sale sin el aviso.
    loadOfertasAviso(db, alumna.id, now).catch((err: unknown) => {
      console.error('[alumna] no se pudieron leer sus ofertas de la lista de espera:', errorSummary(err));
      return [];
    }),
  ]);
```

  y, dentro de `<AlumnaShell>` después de `{children}`: `<OfertaAviso ofertas={ofertas} ahora={now.toISOString()} />`. Imports: `loadOfertasAviso` de `@/lib/alumna/espera`, `errorSummary` de `@/lib/alumna/safe-log`, `OfertaAviso` de `@/components/alumna/espera/oferta-aviso`. (Antes `loadSaldo` recibía `new Date()`; ahora el mismo `now`.)

- [x] **Step 5: En la clase, un solo marco para todas las ramas** (lectura 22, B3). Crear `src/components/alumna/espera/marco.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import type { OfertaVista } from '@/lib/alumna/espera';
import { OfertaVentana, type FinalOferta } from './oferta';
import { claveOferta, recordarCerrada } from './oferta-aviso';
import { useHoraServidor } from './reloj';

/**
 * Lo que va encima en `/clase/[id]`, en **todas** sus ramas: la ventana «Se liberó tu lugar» (los dos anchos, G8) o lo
 * que toque (`children`: la hoja de la lista, Elegir lugar, «sin clases», la clase que ya no se puede reservar o ya no
 * existe). Como es siempre la misma pieza, el final de la ventana y «tomando» se quedan aunque la acción vuelva a pintar
 * la página y esta cambie de rama (con una sola alumna en la lista, el lugar queda libre: B3 y C10).
 */
export function EsperaMarco({ vista, ahora, date, children }: { vista: OfertaVista | null; ahora: string; date: string; children: ReactNode }) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const [fija, setFija] = useState<{ o: OfertaVista; final: FinalOferta } | null>(null);
  const [yendo, setYendo] = useState<OfertaVista | null>(null);
  // La oferta que ya soltó o dejó: aunque la página tarde en volver a pintarse, no sale otra vez. Una nueva (otra hora) sí.
  const [dejada, setDejada] = useState<string | null>(null);
  const servidor = useHoraServidor(ahora, vista !== null || fija !== null);
  const vigente = vista && claveOferta(vista) !== dejada ? vista : null;
  const o = fija?.o ?? yendo ?? vigente;
  if (!o) return <>{children}</>;

  const horario = horarioHref(date, coach);
  const soltar = () => {
    setFija(null);
    setDejada(claveOferta(o));
  };
  return (
    <OfertaVentana
      key={claveOferta(o)}
      o={o}
      servidor={servidor}
      siguiente={null}
      total={1}
      final={fija?.final ?? null}
      setFinal={(final) => setFija({ o, final })}
      onCerrar={() => {
        // La ✕ no suelta nada y se recuerda (B4): al horario de ese día, donde queda el renglón con su contador.
        if (!fija) recordarCerrada(o);
        soltar();
        router.push(horario);
      }}
      onSuelta={() => {
        // «No lo quiero»: el aviso se va, de regreso al horario (C3), no a Elegir lugar del lugar que soltó.
        soltar();
        router.replace(horario);
      }}
      onListo={soltar}
      onYendo={() => setYendo(o)}
    />
  );
}
```

  En la página (`src/app/alumna/(app)/clase/[id]/page.tsx`), lo de la lista queda así (reemplaza la rama de la tarea 10):

```tsx
  // La lista de espera (lectura 20): su oferta, «Estás en la lista», «Se acabó el tiempo» o «Esta clase está llena».
  const pantalla = espera ? pantallaEspera(espera.estado, { mine: clase.mine !== null, razon: clase.razon, hayLugar: clase.seats.some((s) => s.free) }) : null;
  // El marco va en el hueco `overlay` de todas las ramas de abajo (lectura 22).
  const vista = espera && pantalla === 'ofrecida' ? ofertaDeLaClase(espera, clase) : null;
  const marco = (children: ReactNode) => (
    <EsperaMarco vista={vista} ahora={now.toISOString()} date={clase.date}>
      {children}
    </EsperaMarco>
  );
  if (espera && pantalla) {
    const props = { espera, clase, momento: momentoLista({ anotada: uno(q.anotada), aviso }) };
    return (
      <HorarioConCuenta
        alumna={alumna}
        dia={clase.date}
        selectedId={clase.id}
        // Con la oferta, la columna de siempre (la ventana va al centro); si no, la de la lista.
        rail={pantalla === 'ofrecida' ? undefined : <EsperaRail {...props} pantalla={pantalla} />}
        railLabel={pantalla === 'ofrecida' ? undefined : 'Lista de espera'}
        overlay={marco(pantalla === 'ofrecida' ? null : <EsperaHoja {...props} pantalla={pantalla} />)}
      />
    );
  }
```

  y **en cada `return <HorarioConCuenta … overlay={X} … />` que sigue** (el aviso de «sin clases» y Elegir lugar del 2c), `overlay={marco(X)}`. En la rama de la clase que ya no existe (`if (!clase) { … }`, arriba), el mismo marco sin oferta: `overlay={<EsperaMarco vista={null} ahora={now.toISOString()} date={id}>{X}</EsperaMarco>}` (`date` no se usa sin oferta). Así el hueco `overlay` es siempre `EsperaMarco` y React no lo desmonta al cambiar de rama.

  La oferta en la forma de la ventana, en la misma página (todo viene de `espera` y `clase`):

```tsx
/** La oferta de esta clase como la pinta la ventana (`OfertaVista`). */
function ofertaDeLaClase(espera: Espera, clase: Clase): OfertaVista | null {
  if (!espera.entryId || !espera.oferta) return null;
  return { entryId: espera.entryId, classId: clase.id, date: clase.date, time: clase.time, duration: clase.duration, day: clase.day, coach: clase.coach, oferta: espera.oferta };
}
```

  Imports: los tipos `Espera` y `OfertaVista` de `@/lib/alumna/espera`, `Clase` de `@/lib/alumna/clase` y `ReactNode` de `react`; `EsperaMarco` de `@/components/alumna/espera/marco`. `EsperaRail` y `EsperaHoja` siguen con `pantalla: Exclude<PantallaEspera, 'ofrecida'>`. `Clase.day` es un `DayParts` desde el 2c.

- [x] **Step 6: El renglón que deja la ✕ (G11).** En `oferta-aviso.tsx` (sumar a los imports `Clock` y `Ticket` de `lucide-react`, `Link` de `next/link`, `aButton` de `@/components/alumna/button`, `POCO_TIEMPO` y `relojTexto` de `@/lib/alumna/espera-textos`, `timeLabel` de `@/lib/booking/time` y `cn` de `@/lib/utils`):

```tsx
/**
 * Solo en Reservar, arriba del horario (`tiraE` de mas-2e.js): uno por oferta en pie, menos la de la clase abierta. Sale
 * después de la ✕ (lectura 26) o en una página de clase, donde la ventana del layout no sale.
 */
export function OfertaRenglones({ ofertas, ahora, excluir }: { ofertas: OfertaVista[]; ahora: string; excluir?: string }) {
  const pathname = usePathname();
  const cerradas = useCerradas();
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  if (cerradas < 0) return null;
  const enClase = pathname.startsWith('/clase/');
  const filas = ofertas.filter((o) => o.classId !== excluir && (enClase || fueCerrada(o)) && segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  if (filas.length === 0) return null;
  return (
    <div className="flex flex-col">
      {filas.map((o) => {
        const seg = segundosRestantes(o.oferta.expiresAt, servidor);
        return (
          <div key={claveOferta(o)} className="flex items-center gap-3 border-y border-(--a-hair) py-3 not-first:border-t-0">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-(--a-card) text-em shadow-(--a-card-shadow)">
              <Ticket className="size-5" strokeWidth={1.6} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-medium">Se liberó tu lugar</b>
              <span className="truncate text-sm text-(--a-txt2)">
                {o.day.short} {timeLabel(o.time)} con {o.coach.short}
              </span>
              <span className={cn('inline-flex items-center gap-1.5 text-sm', seg <= POCO_TIEMPO ? 'text-em' : 'text-(--a-txt2)')}>
                <Clock aria-hidden className="size-3.5" strokeWidth={1.8} />
                Te quedan <b className="font-medium tabular-nums">{relojTexto(seg)}</b>
              </span>
            </span>
            <Link href={`/clase/${o.classId}`} className={cn(aButton({ size: 'sm' }), 'shrink-0 px-5')}>
              Verlo
            </Link>
          </div>
        );
      })}
    </div>
  );
}
```

  En `horario-con-cuenta.tsx`: leer las ofertas junto al horario y pintar el renglón arriba de `HorarioView` (entre el renglón de `Marca` de celular y `HorarioView`):

```tsx
  const [horario, prefs, ofertas] = await Promise.all([
    loadHorario(db, alumna.id, now),
    readPreferences(db, alumna.id),
    loadOfertasAviso(db, alumna.id, now).catch((err: unknown) => {
      console.error('[alumna] no se pudieron leer sus ofertas para el renglón del horario:', errorSummary(err));
      return [];
    }),
  ]);
  …
      {/* G11: arriba del horario, sus lugares liberados con su contador (menos el de la clase abierta). */}
      <OfertaRenglones ofertas={ofertas} ahora={now.toISOString()} excluir={selectedId} />
      <HorarioView … />
```

- [x] **Step 7: Comprobar.** `P exec tsc --noEmit` y `P lint` → PASS. Avisar al usuario (puerto 3100) y mirar a 390 y 1440 contra el grupo C, caso por caso: con tiempo, con menos de 5 minutos, tomando, sin internet, «ya no tenía clase» al tomarlo (con otra alumna en la lista **y sola**: debe salir el final, no Elegir lugar), el reformer salió de uso, «ya tomado» al soltarlo, dos a la vez, lo que le cuesta (paquete, última, Ilimitado, sin clase con «Ver paquetes»), se acabó con la ventana abierta (puede y no puede anotarse; sola en la lista, «Anotarme otra vez» lleva a Elegir lugar), la ✕ en el aviso y en la clase (al llegar al horario no vuelve a salir y queda el renglón), «No lo quiero» en la clase (regresa al horario) y con «reducir movimiento». Para forzar los estados en la base local: una oferta en pie (`update waitlist_entry set status='ofrecida', reformer_id=…, offered_at=now(), offer_expires_at=now()+interval '30 min'`), con `offer_expires_at=now()+interval '20 seconds'` para verla llegar a cero, y `update reformer set in_use=false` para el reformer fuera de uso.

- [x] **Step 8: Commit.**

```bash
git add src/components/alumna/espera "src/app/alumna/(app)/clase/[id]/page.tsx" "src/app/alumna/(app)/layout.tsx" "src/app/alumna/(app)/horario-con-cuenta.tsx"
git commit -m "Alumnas: «Se liberó tu lugar» con su reloj al abrir la app y en la clase, sus finales (que no se pierden al volver a pintar), dos a la vez y el renglón arriba del horario al cerrarlo"
```

---

### Task 12: La lista en Mis clases — **espera la tarea 12 del 2d**

**No se empieza hasta que la tarea 12 del 2d (la página `/mis-clases`) esté unida a `reservas-2`.** Hoy esa página no existe y el 2d no tiene su dibujo. Si no está, se deja y se le dice al usuario; la tarea 13 puede hacerse sin esta.

Dibujo: grupo E del artifact (control «Dónde va la lista de espera»: **en su propio bloque**, la manera A en los dos anchos; «Qué tiene»: una, tres, o una oferta y otra esperando; «Su lugar en la fila»). G13 y G14. Sonnet en medium. Se agrega a la página del 2d sin rehacerla.

**Files:**
- Create: `src/components/alumna/espera/mis-clases.tsx`
- Modify: la página de Mis clases del 2d (`src/app/alumna/(app)/mis-clases/page.tsx`) y, si la lectura falla, `src/lib/alumna/mis-clases.ts`

- [x] **Step 1: Que una falla de la lista no tumbe Mis clases** (pendiente de la revisión del servidor). En `loadMisClases`, `espera: await loadFilas(db, studentId, now)` pasa a:

```ts
    // Si la lista de espera no se puede leer, Mis clases sale igual, sin ella.
    espera: await loadFilas(db, studentId, now).catch((err: unknown) => {
      console.error('[alumna] no se pudo leer su lista de espera en Mis clases:', errorSummary(err));
      return [];
    }),
```

  (importar `errorSummary` de `./safe-log`). Sin prueba propia: hacer fallar solo esa lectura pide un espía sobre el orden de las consultas de `loadMisClases`, que no es fijo. Es el mismo patrón que la lectura del layout (lectura 13), que tampoco la tiene; lo mira la revisión.

- [x] **Step 2: Las piezas.** Crear `src/components/alumna/espera/mis-clases.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Clock } from 'lucide-react';
import { salirDeListaAction, tomarLugarAction } from '@/app/alumna/_acciones/espera';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { Spinner } from '@/components/publish/spinner';
import type { MiFila } from '@/lib/alumna/espera';
import { aInlineLink } from '@/components/alumna/text-link';
import { ERROR_SALIR, ERROR_TOMAR, FUERA_DE_USO, SIN_CLASE_AL_TOMAR, TIEMPO_TEXTO, YA_TOMADO, frases, relojTexto, segundosRestantes } from '@/lib/alumna/espera-textos';
import type { CoachView, DayParts } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { useHoraServidor } from './reloj';

type Fila = MiFila & { day: DayParts; coach: CoachView };

/** «Saliendo…» con su rueda (`.e2-s`). */
function Saliendo() {
  return (
    <span className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm whitespace-nowrap text-(--a-txt2)">
      <Spinner className="size-3.5 border-2 border-current/30 border-t-current" />
      Saliendo…
    </span>
  );
}

/** «Salir» de una fila: no pregunta (G13); el renglón se va al volver a pintar. */
function SalirBoton({ f }: { f: Fila }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (pending) return <Saliendo />;
  return (
    <span className="flex shrink-0 flex-col items-end">
      <button
        type="button"
        aria-label={`Salir de la lista de espera del ${f.day.short} a las ${timeLabel(f.time)}`}
        className="min-h-11 px-1 text-sm font-medium underline decoration-1 underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ink"
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await salirDeListaAction({ entryId: f.entryId }).catch(() => null);
            if (!r) setError(ERROR_SALIR);
            else if (!r.ok) setError(r.message);
            else if (r.data.kind === 'ya_tomado') setError(YA_TOMADO);
          })
        }
      >
        Salir
      </button>
      {error ? <span className="max-w-48 text-right text-xs text-em">{error}</span> : null}
    </span>
  );
}

/** El bloque «Lista de espera» (manera A): debajo de sus reservas, con su número. Sin filas que esperan, no sale. */
export function ListaEsperaBloque({ filas }: { filas: Fila[] }) {
  const esperando = filas.filter((f) => f.estado === 'esperando');
  if (esperando.length === 0) return null;
  return (
    <section aria-labelledby="lista-espera" className="flex flex-col rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow) lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
      <div className="flex items-center justify-between gap-3">
        <h2 id="lista-espera" className="font-heading text-xl leading-6">
          Lista de espera
        </h2>
        <span className="grid min-w-7 place-items-center rounded-full bg-background px-2 text-sm font-medium">{esperando.length}</span>
      </div>
      <p className="mt-2 mb-3 text-sm text-(--a-txt2) lg:hidden">Te avisamos si se libera un lugar. Anotarte no usa clases.</p>
      <div className="flex flex-col lg:mt-3 lg:rounded-[24px] lg:bg-(--a-card) lg:px-5 lg:py-1 lg:shadow-(--a-card-shadow)">
        {esperando.map((f) => (
          <div key={f.entryId} className="flex min-h-[68px] items-center gap-3 border-t border-(--a-hair) py-2.5 first:border-t-0">
            <CoachAvatar coach={f.coach} size="s" />
            <span className="mr-auto flex min-w-0 flex-col gap-0.5">
              <b className="font-medium">
                {f.day.short} · {timeLabel(f.time)}
              </b>
              <span className="text-sm text-(--a-txt2)">
                Con {f.coach.short}
                {f.lugar !== null ? ` · vas en el lugar ${f.lugar}` : ''}
              </span>
            </span>
            <SalirBoton f={f} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Con su lugar liberado, arriba de todo, antes de «Tu próxima clase» (G14). Uno por oferta, primero el que vence antes. */
export function OfertasMisClases({ filas, ahora }: { filas: Fila[]; ahora: string }) {
  const ofertas = filas.filter((f) => f.estado === 'ofrecida' && f.oferta).sort((a, b) => a.oferta!.expiresAt.localeCompare(b.oferta!.expiresAt));
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  // «No se pudo tomar el lugar»: la tarjeta se va al volver a pintar la página; su aviso se queda hasta «Entendido» (C9).
  const [avisos, setAvisos] = useState<{ id: string; f: Fila; texto: string }[]>([]);
  if (ofertas.length === 0 && avisos.length === 0) return null;
  return (
    <>
      {avisos.map((a) => (
        <section key={a.id} role="status" className="flex flex-col gap-3 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow)">
          <p className={ET}>
            {a.f.day.short} · {timeLabel(a.f.time)}
          </p>
          <h2 className="font-heading text-xl leading-6">
            No se pudo tomar el <em className="text-em not-italic">lugar.</em>
          </h2>
          <p className="text-(--a-txt2)">
            {frases(a.texto).map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </p>
          <AButton size="sm" variant="outline" className="self-start" onClick={() => setAvisos((xs) => xs.filter((x) => x.id !== a.id))}>
            Entendido
          </AButton>
        </section>
      ))}
      {ofertas
        .filter((f) => !avisos.some((a) => a.f.entryId === f.entryId))
        .map((f) => (
          <OfertaTarjeta
            key={`${f.entryId}:${f.oferta!.expiresAt}`}
            f={f}
            seg={segundosRestantes(f.oferta!.expiresAt, servidor)}
            onFinal={(texto) => setAvisos((xs) => [...xs, { id: `${f.entryId}:${f.oferta!.expiresAt}`, f, texto }])}
          />
        ))}
    </>
  );
}

function OfertaTarjeta({ f, seg, onFinal }: { f: Fila; seg: number; onFinal: (texto: string) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'tomar' | 'soltar' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const o = f.oferta!;
  if (seg === 0) return null;
  const tomar = () => {
    setAccion('tomar');
    start(async () => {
      setError(null);
      const r = await tomarLugarAction({ entryId: f.entryId }).catch(() => null);
      if (!r) return setError(ERROR_TOMAR);
      if (!r.ok) return setError(r.message);
      if (r.data.kind === 'hecha') return router.push(`/clase/${r.data.classId}/hecha`);
      // Lo demás se dice aquí (C9): la acción ya volvió a pintar la página y esta tarjeta se va; el aviso lo guarda el bloque.
      if (r.data.kind === 'sin_clase') onFinal(SIN_CLASE_AL_TOMAR);
      else if (r.data.kind === 'fuera_de_uso') onFinal(FUERA_DE_USO);
      else onFinal(TIEMPO_TEXTO);
    });
  };
  const soltar = () => {
    setAccion('soltar');
    start(async () => {
      setError(null);
      const r = await salirDeListaAction({ entryId: f.entryId }).catch(() => null);
      if (!r) return setError(ERROR_SALIR);
      if (!r.ok) return setError(r.message);
      if (r.data.kind === 'ya_tomado') setError(YA_TOMADO);
    });
  };
  return (
    <section aria-label="Se liberó tu lugar" className="flex flex-col gap-4 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow) lg:flex-row lg:items-center lg:gap-6">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <CoachAvatar coach={f.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ET}>
            <span className="lg:hidden">Se liberó tu lugar</span>
            <span className="hidden lg:inline">Se liberó tu lugar · {f.day.short}</span>
          </span>
          <Hora time={f.time} />
          <b className="font-medium lg:hidden">{f.day.title}</b>
          <span className="text-sm text-(--a-txt2)">
            Con {f.coach.short}
            <span className="lg:hidden"> · reformer {o.reformer}</span>
          </span>
          <span role="timer" className="inline-flex items-center gap-1.5 text-sm text-em">
            <Clock aria-hidden className="size-3.5" strokeWidth={1.8} />
            Te quedan <b className="font-medium tabular-nums">{relojTexto(seg)}</b>
          </span>
        </span>
      </div>
      {/* En computadora, el talón con su reformer. */}
      <div className="hidden flex-col items-center gap-1 lg:flex">
        <p className={ET}>Reformer</p>
        <span className="font-heading text-[40px] leading-none">{o.reformer}</span>
      </div>
      <div className="flex flex-col gap-2 lg:w-44">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          <AButton size="sm" loading={pending && accion === 'tomar'} disabled={o.sinClase || (pending && accion === 'soltar')} onClick={tomar}>
            {pending && accion === 'tomar' ? 'Tomando…' : 'Tomar mi lugar'}
          </AButton>
          <AButton size="sm" variant="outline" loading={pending && accion === 'soltar'} disabled={pending && accion === 'tomar'} onClick={soltar}>
            {pending && accion === 'soltar' ? 'Saliendo…' : 'No lo quiero'}
          </AButton>
        </div>
        {o.sinClase ? (
          <p className="text-sm text-em">
            {o.usa}{' '}
            {o.paquetes ? (
              <Link href="/paquetes" className={aInlineLink}>
                Ver paquetes
              </Link>
            ) : null}
          </p>
        ) : null}
        {error ? <AButtonError id={`oferta-${f.entryId}`}>{error}</AButtonError> : null}
      </div>
    </section>
  );
}
```

  (El contador va en tierra siempre, como el dibujo de Mis clases.)

- [x] **Step 3: En la página del 2d.** En `src/app/alumna/(app)/mis-clases/page.tsx` (la del 2d): con `MisClases.espera`, armar las filas con su día y su coach (en el servidor, con lo que ya lee la página):

```tsx
  const coachesEspera = new Map((await coachViews(db, mis.espera.map((f) => f.coachId))).map((c) => [c.id, c]));
  const hoy = studioDate(new Date(mis.ahora));
  const filas = mis.espera.flatMap((f) => {
    const coach = coachesEspera.get(f.coachId);
    return coach ? [{ ...f, coach, day: dayParts(f.date, hoy) }] : [];
  });
```

  (si la página ya llama `coachViews` para sus reservas, sumar los `coachId` de `mis.espera` a esa misma llamada). Y en el cuerpo:
  - `<OfertasMisClases filas={filas} ahora={mis.ahora} />` arriba de todo, antes de «Tu próxima clase» (celular) o de los boletos (computadora).
  - `<ListaEsperaBloque filas={filas} />` debajo de sus reservas (celular: después de «Después»; computadora: debajo de los boletos, antes de «Tu camino»).
  - «Después» cuenta solo reservas: no sumar las filas a su número.
  - En la columna derecha de computadora, en sus notas, el renglón con `Users`: «Anotarte en una lista de espera no usa clases.» (solo si `filas.length > 0`).

  Los nombres exactos de la página son los que deje la tarea 12 del 2d: buscarlos antes y anotarlos aquí si difieren.

  **Cómo quedó (2026-12-05, hecha con Opus en high; navegador en el puerto 3103).** La página del 2d es corta y delega: `page.tsx` lee y `src/components/alumna/mis-clases/mis-clases-vista.tsx` (`MisClasesVista`) pinta. Se usaron estos nombres en lugar de los supuestos:
  - **Las filas no se arman en la página.** `MisClasesVista` ya recibe `mis` (con `mis.espera` y `mis.ahora`), `coaches` y `today`; la página solo suma los `coachId` de `mis.espera` a la llamada de `coachViews` que ya hacía. Las piezas reciben `MiFila[]` y el `coachDe` de la vista (ahora acepta `{ coachId, coachName }`). Los días se escriben con `diaCorto` y `diaLargo` del 2d («Jue 3», «Hoy, lunes 30», «Mañana, martes 1»), no con `dayParts`, para que la página diga los días igual en todos lados.
  - **Las piezas** (`src/components/alumna/espera/mis-clases.tsx`): `OfertasMisClases` (una tarjeta por lugar liberado; dentro, `OfertaTarjeta` con su árbol de celular `.prox.e2-ofc` y su boleto de computadora `.mis-b.e2-bo`, y `NoSePudoTarjeta` para C9), `ListaEsperaCelular` (`.e2-sec`, con «Te avisamos si se libera un lugar. Anotarte no usa clases.») y `ListaEsperaComputadora` (`.e2-lt` y `.e2-ll`: el título con su número fuera de la tarjeta y los renglones dentro). Lo que no tiene base va en `espera-textos.ts`: `filasMisClases` (las que esperan y las ofertas, primero la que vence antes) y `delDia` («de hoy», «del jueves 3», para los nombres de los botones), con sus pruebas en `tests/alumna-espera-textos.test.ts`.
  - **Dónde.** `<OfertasMisClases>` va entre el encabezado y los dos bloques del 2d (el de celular y el de computadora): así queda arriba de «Tu próxima clase» en celular y arriba de los boletos en computadora con una sola copia del reloj y de los avisos. `<ListaEsperaCelular>` va donde el 2d dejó su marca, después de `DespuesCelular` y antes de «Tu camino»; `<ListaEsperaComputadora>`, después de los boletos (o de `SinClases`) y antes de «Tu camino». «Después» (`DespuesCelular`) ya contaba solo reservas: no se tocó. La nota de la columna derecha pasó de un `<p>` a una lista (`.notas`), con el renglón de `Users` solo si `mis.espera` no está vacía.
  - **Lo que ganó de las tareas 10 y 11 sobre el código de arriba:** el reloj con `useHoraServidor` (solo corre con ofertas a la vista); el título de C9 con `TituloE` en carbón (lectura 29, no `text-em`); con `tiempo` al tomar, nada de final: la acción ya volvió a pintar y la tarjeta se va (lectura 19 y 24, como la ventana); al tomar (`hecha`) la tarjeta sigue cargando hasta `/hecha` (C10); sin clase, el renglón `.e2-no` de la ventana (ícono de información en tierra, `usa` y «Ver paquetes» con `aInlineLink`); C9 con «Ver paquetes» y «Entendido» si ya no tenía clase (como el final de la ventana) y solo «Entendido» si el reformer salió de uso, y el foco pasa a su título.
  - **Lo que ganó del CSS del dibujo sobre la descripción:** «Salir» y, en computadora, «No lo quiero» son ligas de 17 px y 500 (`.lnk`, `ATextLink`; en celular con su línea fija), no texto de 14 px; los renglones de celular llevan la foto de 48 × 64 (`.rg`), no la chica; en computadora, la foto en arco de 48 × 64, renglones de 68 px (`.pc-r`) y «Vas en el lugar N» como marca a la derecha (en celular va en el renglón: «Con Valeria · vas en el lugar 2»); la tarjeta de celular sin talón y con «reformer 3» en su renglón; los botones de celular de 8 px a los lados (`.e2-ofc .dos .btn`); 16 px hasta «Tu próxima clase» y 20 px hasta los boletos (`.e2-bo`, margen de −4).
  - Las tarjetas de la oferta y de C9 van en `<article>`, no en regiones: con dos lugares liberados, axe marcaba dos regiones con el mismo nombre (`landmark-unique`).

- [x] **Step 4: Comprobar y commit.** `P test`, `P exec tsc --noEmit` y `P lint` → PASS. Avisar al usuario (puerto 3100) y mirar a 390 y 1440 contra el grupo E (una, tres, oferta y otra esperando; con y sin su lugar; «Salir» cargando). La prueba de navegador va en la tarea 13 (`describe` de Mis clases).

```bash
git add src/components/alumna/espera/mis-clases.tsx "src/app/alumna/(app)/mis-clases/page.tsx" src/lib/alumna/mis-clases.ts tests/alumna-espera-textos.test.ts
git commit -m "Alumnas: la lista de espera en Mis clases, en su propio bloque, y su lugar liberado arriba de todo"
```

---

### Task 13: Pruebas de navegador, fidelidad, README y unir

- [x] **Step 1: Datos de prueba.** En `scripts/e2e-prepare.ts`, después de lo del 2c (usa `ultima`, `fechas`, `otra`, `sistema`, `ahora`, `book` y `grantPackage`, que ya están). Una alumna por ancho para la lista (Elena) y otra para las ofertas (Olga: el aviso al abrir la app taparía las demás pruebas). Las clases de cada caso se guardan en `tests/e2e/.auth/espera.json` (la carpeta ya está fuera de git).

  El horario de prueba es el de arranque (`src/lib/booking/seed-data.ts`): 6 clases de lunes a jueves (8, 9 y 10 AM; 6, 7 y 8 PM), 5 el viernes, 3 el sábado y ninguna el domingo; 5 reformers. **Las clases se eligen por lo que son, no por el índice del día** (revisión del plan, B1): de los próximos seis días con clases se dejan fuera la primera de cada día (la abren las pruebas del 2c con `abrirUnaClase`), la reserva de Sofía (`ultima`) y las dos de «Último lugar» del 2c (la última de `fechas[2]` y de `fechas[3]`). Quedan más de 12 cualquier día de la semana.

```ts
    // El 2e-espera (tarea 13). Por ancho, Elena (la lista) y Olga (sus lugares liberados, que salen al abrir la app).
    const { joinWaitlist } = await import('../src/lib/booking/waitlist');
    const { cancelBooking } = await import('../src/lib/booking/cancel');
    const { expireOffers } = await import('../src/lib/booking/clock');
    const { waitlistEntry } = await import('../src/db/schema');
    const candidatas: string[] = [];
    for (const [i, fecha] of fechas.slice(0, 6).entries()) {
      const delDia = (await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt))).map((r) => r.id);
      const ultimoLugar2c = i === 2 || i === 3 ? delDia.at(-1) : undefined;
      candidatas.push(...delDia.slice(1).filter((id) => id !== ultima.id && id !== ultimoLugar2c));
    }
    if (candidatas.length < 12) throw new Error(`Las pruebas de la lista de espera necesitan 12 clases y hay ${candidatas.length}.`);
    // Seis llenadoras con 16 clases: reservan varias clases del mismo día (con 12 no alcanza).
    const llenadoras = Array.from({ length: 6 }, (_, i) => otra(`lista${i + 1}@prueba.mx`, 'Lista'));
    await db.insert(student).values(llenadoras);
    for (const l of llenadoras) await grantPackage(db, sistema, { studentId: l.id, typeKey: '16' }, ahora);
    const reservar = async (classId: string, n: number) => {
      const out: { studentId: string; bookingId: string }[] = [];
      for (const l of llenadoras.slice(0, n)) {
        const b = await book(db, { kind: 'alumna', id: l.id }, { studentId: l.id, classId }, ahora);
        out.push({ studentId: l.id, bookingId: b.bookingId });
      }
      return out;
    };
    const anotar = (studentId: string, classId: string) => joinWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, classId }, ahora);
    const soltarUna = (r: { studentId: string; bookingId: string }) => cancelBooking(db, { kind: 'alumna', id: r.studentId }, r, ahora);
    // Las ofertas de prueba duran 4 horas, no 30 minutos: la corrida completa puede tardar más (C5).
    const alargar = (studentId: string, classId: string) =>
      db
        .update(waitlistEntry)
        .set({ offerExpiresAt: new Date(ahora.getTime() + 4 * 60 * 60_000) })
        .where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida')));
    const casos: Record<string, Record<string, string>> = {};
    for (const [k, ancho] of (['cel', 'compu'] as const).entries()) {
      const elena = otra(`espera-${ancho}@prueba.mx`, 'Elena');
      const olga = otra(`oferta-${ancho}@prueba.mx`, 'Olga');
      await db.insert(student).values([elena, olga]);
      await grantPackage(db, sistema, { studentId: elena.id, typeKey: '12' }, ahora);
      await grantPackage(db, sistema, { studentId: olga.id, typeKey: '12' }, ahora);
      const [llena, anotada, tiempo, libre, oferta, noLoQuiero] = candidatas.slice(k * 6, k * 6 + 6);
      // Llena: Elena se anota en la prueba.
      await reservar(llena, 5);
      // Anotada: Elena ya está en la lista.
      await reservar(anotada, 5);
      await anotar(elena.id, anotada);
      // Se acabó el tiempo: su oferta venció y el lugar pasó a la sexta, que sigue con él apartado (la clase sigue llena).
      const enTiempo = await reservar(tiempo, 5);
      const fila = await anotar(elena.id, tiempo);
      await anotar(llenadoras[5].id, tiempo);
      await soltarUna(enTiempo[0]);
      await db.update(waitlistEntry).set({ offerExpiresAt: new Date(ahora.getTime() - 60_000) }).where(eq(waitlistEntry.id, fila.entryId));
      await expireOffers(db, ahora);
      await alargar(llenadoras[5].id, tiempo);
      // Lugar libre estando anotada: tres reservas («2 lugares», no «Último lugar», que busca otra prueba del 2c) y Elena en
      // la fila, directo a la tabla (anotarse pide la clase llena). Faltan días: va por turnos.
      await reservar(libre, 3);
      await db.insert(waitlistEntry).values({ classId: libre, studentId: elena.id, createdAt: ahora, updatedAt: ahora });
      // Olga: dos lugares liberados por turnos, sola en cada lista: «No lo quiero» y «Tomar mi lugar».
      for (const classId of [oferta, noLoQuiero]) {
        const r = await reservar(classId, 5);
        await anotar(olga.id, classId);
        await soltarUna(r[0]);
        await alargar(olga.id, classId);
      }
      casos[ancho] = { llena, anotada, tiempo, libre, oferta, noLoQuiero };
    }
    mkdirSync('tests/e2e/.auth', { recursive: true });
    writeFileSync('tests/e2e/.auth/espera.json', JSON.stringify(casos));
```

  Importar `writeFileSync` de `node:fs` y `and` y `asc` de `drizzle-orm` si no están. Confirmar el paquete `'16'` en el catálogo de prueba (`grep -n "'16'" src/lib/booking/seed-data.ts`); si no existe, el más grande que haya. La oferta de 4 horas no pasa de la hora de la clase: la primera candidata es la segunda clase de mañana (9 AM o más tarde), a más de 9 horas de cualquier hora del día.

  Las sesiones: en `tests/e2e/alumna-helpers.ts`, junto a las demás,

```ts
export const ESPERA_CEL = 'tests/e2e/.auth/espera-cel.json';
export const ESPERA_COMPU = 'tests/e2e/.auth/espera-compu.json';
export const OFERTA_CEL = 'tests/e2e/.auth/oferta-cel.json';
export const OFERTA_COMPU = 'tests/e2e/.auth/oferta-compu.json';
```

  y en `CORREOS_2C` (el mapa que `reservar.alumna.setup.ts` recorre para entrar una vez y guardar la sesión):

```ts
  [ESPERA_CEL]: 'espera-cel@prueba.mx',
  [ESPERA_COMPU]: 'espera-compu@prueba.mx',
  [OFERTA_CEL]: 'oferta-cel@prueba.mx',
  [OFERTA_COMPU]: 'oferta-compu@prueba.mx',
```

- [x] **Step 2: Las pruebas.** Crear `tests/e2e/espera.alumna.ts`, con el patrón de `reservar.alumna.ts` (`ANCHOS`, sesión por ancho y `test.skip` en cada prueba; B2):

```ts
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, ESPERA_CEL, ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

type Caso = 'llena' | 'anotada' | 'tiempo' | 'libre' | 'oferta' | 'noLoQuiero';
/** Las clases que preparó `scripts/e2e-prepare.ts` para cada ancho. */
const casos = (ancho: 'cel' | 'compu') => (JSON.parse(readFileSync('tests/e2e/.auth/espera.json', 'utf8')) as Record<'cel' | 'compu', Record<Caso, string>>)[ancho];
/** La lista: la hoja en celular, la columna derecha en computadora. */
const lista = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Lista de espera' }) : page.getByRole('dialog'));
const ventana = (page: Page) => page.getByRole('dialog', { name: /Se liberó tu/ });
const OTRO = 'Su cuenta es del otro ancho';

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La lista de espera (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU });

    test('una clase llena: anotarse no cuesta y dice «Ya estás en la lista.»; salir no pregunta', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).llena}`);
      await expect(lista(page).getByText('Te avisamos si alguien cancela')).toBeVisible();
      await expect(lista(page).getByText('Anotarte no usa clases.')).toBeVisible();
      await revisarAccesibilidad(page);
      await lista(page).getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
      await expect(page).toHaveURL(/anotada=1/);
      await expect(lista(page).getByText('Ya estás en la')).toBeVisible();
      await revisarAccesibilidad(page);
      await lista(page).getByRole('button', { name: 'Salir de la lista' }).click();
      await expect(lista(page).getByRole('button', { name: 'Anotarme en la lista de espera' })).toBeVisible();
    });

    test('ya anotada: «Sigues en la lista.»; en computadora el horario la marca', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}`);
      await expect(lista(page).getByText('Aún no hay lugar.')).toBeVisible();
      // En celular la hoja es modal y lo de fuera queda oculto para el lector de pantalla: la marca se mira en computadora.
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /estás en la lista de espera/ }).first()).toBeVisible();
      await revisarAccesibilidad(page);
    });

    test('desde el aviso para todas con la clase otra vez llena: «Ese lugar ya lo tomaron.»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).anotada}?aviso=lugar`);
      await expect(lista(page).getByText('Ese lugar ya lo')).toBeVisible();
      await expect(lista(page).getByText('quien lo reserve primero')).toBeVisible();
    });

    test('se acabó el tiempo: un solo texto y «Anotarme otra vez»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).tiempo}`);
      await expect(lista(page).getByText('No se usó ninguna clase de tu paquete.')).toBeVisible();
      await revisarAccesibilidad(page);
      await lista(page).getByRole('button', { name: 'Anotarme otra vez' }).click();
      await expect(lista(page).getByText('Ya estás en la')).toBeVisible();
    });

    test('anotada en una clase con lugar libre: abre Elegir lugar y reserva', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).libre}`);
      const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await p.getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });
  });

  test.describe(`Se liberó tu lugar (${ancho})`, () => {
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU });

    test('sale al abrir la app, con «1 de 2»; la ✕ deja el renglón arriba del horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, '/');
      await expect(ventana(page).getByText('Lista de espera · 1 de 2')).toBeVisible();
      await expect(ventana(page).getByRole('timer').first()).toBeAttached();
      await revisarAccesibilidad(page);
      await ventana(page).getByRole('button', { name: 'Cerrar' }).click();
      // Sale la segunda; se cierra también.
      await ventana(page).getByRole('button', { name: 'Cerrar' }).click();
      await expect(ventana(page)).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Verlo' })).toHaveCount(2);
    });

    test('«No lo quiero» en la clase la saca de la lista y regresa al horario', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).noLoQuiero}`);
      await ventana(page).getByRole('button', { name: 'No lo quiero' }).click();
      await expect(page).toHaveURL(/\/\?dia=/);
      // Queda una sola oferta: el aviso del layout la enseña, ya sin «1 de 2».
      await expect(ventana(page).getByText('Lista de espera', { exact: true })).toBeVisible();
    });

    test('la ✕ en la clase se recuerda: al llegar al horario no vuelve a salir (B4)', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Cerrar' }).click();
      await expect(page).toHaveURL(/\/\?dia=/);
      await expect(ventana(page)).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Verlo' })).toHaveCount(1);
    });

    test('«Tomar mi lugar» lleva a la reserva hecha', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, OTRO);
      await visit(page, `/clase/${casos(ancho).oferta}`);
      await ventana(page).getByRole('button', { name: 'Tomar mi lugar' }).click();
      await expect(page).toHaveURL(/\/hecha$/);
    });
  });
}
```

  El nombre del diálogo sale de su título («Se liberó tu lugar.»); si `ASheetHeader` lo da distinto, ajustar el patrón. El reloj sale dos veces en el árbol (uno por ancho, el otro oculto): por eso `first()` y `toBeAttached`. Mis clases (tarea 12), si ya se hizo: un `test` en el `describe` de la lista que abre `/mis-clases` con la sesión de Elena, ve «Lista de espera» con su número y toca «Salir».

  **Lo que no tiene prueba de navegador** (se mira a mano en la tarea 11, paso 7): el final de la ventana cuando el paquete vence o el reformer sale de uso entre que abre y toca, y el reloj que llega a cero con la ventana abierta. La base de prueba está abierta por el servidor mientras corren las pruebas y no se puede cambiar desde ellas. Con `retries` en la CI, la segunda vuelta de «Anotarme…» encuentra a Elena ya anotada: si falla una vez, revisar la primera.

  **Avisar al usuario antes de correrlas (puerto 3100).** Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora` (todas las de la alumna: las clases llenas nuevas no deben romper las del 2c, del 2d ni del 2f) → PASS.

- [ ] **Step 3: Fidelidad.** Con Fable en medium, en agente aparte: cada pantalla de los grupos A a F lado a lado contra el artifact (versión 4) a 390 y 1440, con sus estados. Enseñar las diferencias al usuario **antes** de corregirlas. Ya se sabe que difieren, a propósito o por las piezas que hay:
  - las negritas de lo que le cuesta (lectura 28);
  - el final de G18 (aprobado por el usuario);
  - en computadora, la ✕ de la ventana va en el renglón del título (`ASheetHeader`) y no en la esquina, y el título no va al centro (el reloj sí va arriba, como el dibujo);
  - una clase de su lista con oferta y otro lugar libre dice «Último lugar» o «N lugares», no «Tu lugar te espera» (las marcas solo van con la clase llena, lectura 11).

- [x] **Step 4: README.** En «La app de las alumnas», la lista de espera ya tiene su párrafo (tarea 9): sumarle las pantallas (la clase llena se toca, la ventana al abrir la app y en la clase, el renglón de Reservar y su parte de Mis clases si ya está). Sin variables nuevas.

- [x] **Step 5: Todo en verde.** `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint` y las de navegador → PASS.

- [ ] **Step 6: Revisión final y unir.** Revisión de la rama completa con Opus en high, en agente aparte (contra la spec y este plan). Con el OK del usuario, unir a `reservas-2` en local (`git merge --no-ff reservas-2e-espera` desde `luma\reservas`, rama `reservas-2`) y marcar el avance en la ruta. Si la tarea 12 quedó pendiente, decirlo: el 2e-espera no está completo hasta que se haga. Si ya está y los demás paquetes están unidos, se cumple **C8**.

## Casos de Fable y lo que se decidió (2026-12-05)

Fable (agente aparte, high) escribió 56 casos para romper la lista y sus avisos (`dd78286` a `d59afd8`; informe en `luma-docs`, `research\revisiones\fable-casos-2e-espera-2026-12-05.md`). Nada de dinero. Lo que decidió el usuario ese día, arreglado con Opus:

- **ROMPE 1, opción b: la oferta no pasa del cierre de la reserva.** `finOferta` (`decide.ts`) corta la vigencia en `startsAt − cierraMinutos`; con la reserva ya cerrada (o sin abrir) `offerFreePlaces` no aparta ni avisa, y `acceptOffer` trata el cierre como vencimiento (por si el estudio subió `cierraMinutos` con una oferta en pie). Cambia la lectura 9.2 del 2a y la nota de la lectura 9 de aquí: ya no hay oferta en pie con la reserva cerrada, así que el horario nunca enseña «Reservas cerradas» con un lugar apartado.
- **ROMPE 2: «hasta la 1:10 PM».** El aviso (`notices.lugarLiberado`) y la ventana (`oferta.tsx`, con `laOLasEtiqueta`) dicen «la» a la 1. De paso, el lector de pantalla del reloj dice «Te queda 1 minuto» (`relojVozFrase`).
- **DUDA 1, sí: el reformer apartado sale de uso y no toca nada.** Al vencer, si su reformer no está en uso y no queda otro libre, `expireOffer` la regresa a esperar con su turno, sin «Se acabó el tiempo» (devuelve `false`). Tocar después contesta `sin_lugar` (el final de G18), también en un segundo aparato: ya no sale «Todavía no se libera un lugar para ti.» (lo que dejó la revisión de la 15).
- **DUDAS 2 y 3, sí: un lugar libre que nadie ofreció.** Paso nuevo del reloj, `lugares` (`offerFreePlacesTick`, entre `ofertas` y `filas`): cada clase futura con fila `esperando` y lugar libre se bloquea y pasa por `ofrecerLugaresLibres`. Por turnos aparta como al cancelar; para todas avisa solo a quien de esa fila nunca recibió «Se liberó un lugar» (así la vuelta de cada minuto no repite). Cubre el reformer que vuelve a estar en uso y a quien se saltaron porque no podía y ya puede (soltó, se le venció, canceló, compró o quitó la pausa), a más tardar al minuto.

Casos: los de Fable cambiados a lo decidido (sin `it.fails` ni `it.todo`) y uno nuevo en Postgres real, la vuelta del reloj contra reservar el mismo lugar desde fuera, en los dos órdenes.

**Revisión contra la spec (Opus, agente aparte, 2026-12-05): se puede unir.** Nada de dinero, sin bloqueos mutuos ni avisos repetidos. Arreglado con su caso:

- Hallazgo 1: para todas, la vuelta del reloj solo avisaba a quien *nunca* había recibido «Se liberó un lugar» de esa fila; a la que se saltaron en un aviso posterior no le llegaba. Ahora avisa a quien le falta **el último** aviso de la clase (`faltaUltimoAviso`); los avisos de la vuelta llevan «:r» en la clave y no cuentan como un lugar nuevo (si no, cada vuelta le volvía a avisar a las demás).
- Hallazgo 3: `expireDueOffers` vence primero las ofertas con su reformer fuera de uso; así el lugar que suelta la de adelante le llega con su turno a la que vuelve a esperar.
- Hallazgo 5: con la reserva cerrada, `acceptOffer` siempre vence (`expireOffer` con `cerrada`), sin regresarla a esperar: ya nadie le avisaría.
- Hallazgo 6, en parte: la vuelta lee las reglas una vez, deja fuera las clases con la reserva cerrada o sin abrir, junta lo ocupado en una sola lectura (`takenReformers`) y revisa el aviso antes que `couldTake`.
- Hallazgo 8: la ruta del informe en este plan.

Quedan, sin arreglar:

- **Antes del control del panel para sacar o volver a poner reformers en uso (hoy nada en `src` lo cambia):**
  - Hallazgo 2: para todas, un reformer que vuelve no se le anuncia a quien ya tenía el último aviso. El control del panel tiene que llamar `offerFreePlaces` en cada clase futura con lista (para todas avisa a toda la fila, como una cancelación).
  - Hallazgo 4: una oferta en pie cuyo reformer salió de uso no recibe el lugar libre que aparece mientras tanto; se le aparta a la siguiente. Arreglo: pasar esas ofertas a un reformer libre antes de ofrecer a las que esperan. **Duda para el usuario:** ¿su tiempo sigue igual o empieza de nuevo?
- Hallazgo 7 (de antes): `couldTake` lee el saldo sin bloquear a la alumna; si en ese instante gasta su última clase, la oferta se desperdicia (al tocar, `sin_clase` y el lugar sigue a la siguiente). Sin cobro doble.
- Hallazgo 9: «la/las» vive en `notices.ts` (`laOLas` local), `fechas.ts` (`laOLas`) y `laOLasEtiqueta`. Los textos están bien.
- Si `cierraMinutos` es mayor que `esperaDejaDeOfrecerMinutos`, una oferta hecha justo antes del cierre dura segundos («Se liberó tu lugar» seguido de «Se acabó el tiempo»). Es lo decidido; que el panel lo advierta.

## Pendientes que deja este paquete

Para Fable: **las siete pantallas quedaron cerradas el 2026-12-02** (`ELECCIONES-2E.md`). Lo que quedó sin dibujo y se resolvió al planear (lecturas 27 a 29): «Otras clases de ese día con lugar» con una clase de otro día, lo que le cuesta tomarlo sin negritas, y el final de G18 (como el de «ya no tenía clase», aprobado por el usuario el 2026-12-03). Se mira en la fidelidad (tarea 13).

Para el 2d:

- **Tarea 12 (Mis clases):** la tarea 12 de aquí se monta en su página (`ListaEsperaBloque` y `OfertasMisClases`); «Después» cuenta solo reservas.
- **Tarea 14 (cambiar de clase):** pasar `listaDeEspera={false}` a `HorarioConCuenta`: ahí la clase llena no abre la lista.

Para el panel (2B):

- **Los controles de la lista en Políticas** (pedido del usuario el 2026-12-02): «Por turnos hasta N horas antes» (`esperaDejaDeOfrecerMinutos`, de 0 a 12 horas), «Sin turnos: desde que alguien cancela, para todas» (`esperaSinTurnos`), los minutos para tomar el lugar (`esperaMinutosOferta`) y enseñar o no el lugar en la fila (`esperaEnsenaLugar`). Desde el 2026-12-05 la oferta no pasa del cierre de la reserva (`finOferta`), así que ya no hace falta ese aviso; sí conviene decir que, si `cierraMinutos` es mayor que el límite de turnos, la parte «para todas» no llega a ocurrir.
- **Al cambiar un reformer de uso** (cuando exista ese control): la vuelta del reloj (`offerFreePlacesTick`) ya ofrece el lugar a más tardar al minuto; si se quiere al instante, llamar `ofrecerLugaresLibres` (o `offerFreePlaces`, que para todas avisa a toda la fila como una cancelación) en cada clase futura con lista, con la clase bloqueada.
- Ver quién está en la lista de una clase (no hay lectura para el equipo todavía).

Para quien algún día borre avisos viejos de la bandeja (hoy nadie lo hace):

- «Se acabó el tiempo» se reconoce por su aviso `tiempo:<fila>` (lectura 4). No borrar esos avisos mientras la clase no haya empezado, o la página dirá «Esta clase está llena» en vez de «Se acabó el tiempo». Es lo mismo que pide el 2d para los avisos `meta:`.

Para el usuario o para la entrega:

- ~~Las «Correcciones para la spec 2A» de arriba, con su OK.~~ Hecho el 2026-12-03 (`4c02edb`).
- Las dudas de la lista de espera para las dueñas (spec, sección 11): cuántas horas antes deja de ser por turnos (o si es para todas desde que alguien cancela), los 30 minutos, qué pasa al vencer, si «No lo quiero» suelta de una vez y si se ofrece de noche. El código hace lo del diseño y lo decidido mientras no respondan (lecturas 2, 3, 15 y 17).

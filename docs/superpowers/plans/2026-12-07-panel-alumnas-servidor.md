# Panel del equipo, servidor de Alumnas (bloque 2 del diseño): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, lo que el bloque 2 del panel (Alumnas) le pide: la lista con filtros y señas, la ficha con su paquete en círculos, sus clases, lo que ha pasado y sus datos; dar de alta a una alumna con celular internacional; recibir a quien llegó sin reserva; vender un paquete con «¿Cómo paga?» (lo que no es Caja); devolver una clase (también con el paquete vencido); ajustar clases y vigencia; deshacer; la nota del equipo por alumna; corregir sus datos; con nueve permisos nuevos repartidos en `scripts/release.ts`.

**Architecture:** Igual que el servidor del bloque 1 (`2026-12-06-panel-servidor.md`): las reglas que tocan saldo y reservas viven en `src/lib/booking/` y reciben un `StudioActor`; encima, `src/lib/equipo/` decide quién puede (`puede`, por permiso de la persona), arma las lecturas y escribe la bitácora en la misma transacción; `src/app/panel/alumnas/actions.ts` solo traduce sesión → `Equipo` → servicio → `ActionResult`. Los caminos de varios pasos («Alumna nueva», «Llegó sin reserva», reservar a una alumna sin clases) guardan todo en **una sola transacción** al último botón (D-38, 7): para eso `book` y `grantPackage` se parten en una versión que recibe la transacción (`bookTx`, `grantPackageTx`) sin cambiar lo que hacen.

**Tech Stack:** Next.js 16 (acciones de servidor), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas. **Una migración** (`0022_panel-alumnas`, tarea 2): cuatro tablas nuevas (`student_note`, `package_sale`, `package_sale_payment`, `package_adjustment`), ninguna columna en tablas que ya existen, sin tocar datos; las dos de la venta, solo de agregar (disparador como el de `credit_movement`). **El usuario tiene que aprobarla antes de programar.**

**Escrito el 2026-12-07** en la rama `reservas-panel-alumnas` (worktree `luma\.worktrees\r-panel-alumnas`), salida de `reservas-2` en `1e3aa14`. Puerto de navegador: `E2E_PORT=3106`.

**Revisado el 2026-12-07** (`luma\research\revisiones\plan-panel-alumnas-2026-12-07.md`, 7 que bloquean, 15 que conviene arreglar, 15 menores) y con las respuestas del usuario a sus 8 preguntas: lo cambiado está al final, en «Cambios por la revisión del 2026-12-07».

**Fuentes de lo decidido:** `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\ELECCIONES-P2.md` (sobre todo «Quién puede qué», «Lo que decidió Claude y el usuario no objetó» y «Cambios a lo acordado para programar»); D-36, D-37 y D-38 de `luma\DESIGN_DECISIONS.md`; memoria `luma-permisos`; el plan del bloque 1 (`docs/superpowers/plans/2026-12-06-panel-servidor.md`) y su código (`src/lib/equipo/*`, `src/app/panel/clases/actions.ts`).

---

## Qué entra y qué no

**Entra:**

| Pieza | Qué decide el servidor | Tarea |
|---|---|---|
| Permisos | Nueve permisos nuevos, sus textos, su grupo «Alumnas» en Usuarios y sus plantillas; repartidos una vez a las cuentas que ya existen | 1 |
| Migración | `student_note`, `package_sale`, `package_sale_payment`, `package_adjustment` | 2 |
| Una sola transacción | `bookTx` (con `avisar: false` para la llegada) y `grantPackageTx`; la ventana de «Llegó sin reserva» | 3 |
| Alta y datos | Alta por el equipo (nombre, apellido, celular con lada y correo, los cuatro obligatorios), «ese correo ya es de una alumna», corregir nombre, celular y correo; el doble envío no crea dos | 4 |
| Vender | Qué paquete y cómo paga: una o varias formas (Efectivo, Tarjeta, Transferencia) que suman el precio; Cortesía solo con su permiso; queda quién vendió, cuánto, el precio de lista y cada pago; el doble envío no vende dos veces | 5 |
| Llegó sin reserva | Quién es (o alumna nueva), con qué entra, en qué lugar y cómo paga, todo al final; clase de hoy no cerrada; sin avisos a la alumna; sirve también para reservarle a una alumna sin clases | 6 |
| Devolver una clase | Una clase concreta perdida (faltó o canceló tarde), con motivo; con el paquete vencido, darle 7, 15 o 30 días (solo con su permiso) y queda con esa sola clase; corregir la lista no la pasa a «tomada» | 7 |
| Ajustar | Clases que le quedan y día en que vence, con motivo (solo Gerencia); no antes de una clase en pie | 8 |
| Deshacer | Devolver y ajustar, dentro de 15 minutos y solo si nada cambió después (mismos movimientos, mismo vencimiento, la fila sin mover) | 9 |
| Nota por alumna | La escriben Gerencia y Recepción; la ve quien ve la clase donde viene; la alumna nunca | 10 |
| Lista | Buscador (nombre, apellido, correo o teléfono), filtros con su cuenta, una seña por alumna, quedan, vence y su próxima clase | 11 |
| Ficha | Quién es, su paquete en círculos, los de la fila, sus clases (con «devolver» y «cambiar»), sus datos, lo de salud solo con su permiso, la nota, qué puede hacer quien la ve y qué paquetes se le pueden vender | 12 |
| Lo que ha pasado | Cada movimiento con quién lo hizo, en tercera persona | 13 |
| Acciones | `src/app/panel/alumnas/actions.ts` | 14 |
| Postgres real | Lo que se encima | 15 |
| Cierre | Spec 2A (reglas y sección 11), memoria `luma-permisos`, navegador completo | 16 |

**No entra:** las pantallas (esperan a D1 y a su plan); el recibo, el corte del día, devolver dinero y **deshacer una venta** (Caja, 3c; ver decisión 6); **repartir el monto entre varias formas de pago en la pantalla «¿Cómo paga?»**: se dibujó con una sola forma, así que necesita dibujo de Fable (va al plan de pantallas; el servidor ya lo acepta, decisión 14); cobrar en línea (3); avisos nuevos a la alumna (decisión 9); «Para seguimiento», cumpleaños y nuevas del día (bloque 4); el menú (`NAV_ITEMS`): como en el bloque 1, un renglón sin página da 404, así que «Alumnas» (`/panel/alumnas`, `anyOf: ['alumnas.ver']`) lo suma el plan de pantallas.

**Ya existe y no se toca:** reservar, cambiar y cancelar por una alumna (`src/lib/equipo/reservas.ts`, permiso `reservas.alumnas`). «Cambiarla de clase» de la ficha es `cambiarPorAlumna`; su «Deshacer» es volver a cambiarla. Si con menos de 6 horas el equipo puede cambiarla sin costo es duda para las dueñas (hoy, como a la alumna: no se puede).

## Decisiones que pide este plan (para aprobar con el plan)

1. **Migración `0022_panel-alumnas`** (tarea 2), cuatro tablas nuevas, ninguna columna en tablas que ya existen:
   - `student_note`: la nota del equipo, una por alumna, de 1 a 280 letras (CHECK). **Tabla aparte y no columna en `student`** para que ninguna lectura de la alumna (que toma filas enteras de `student`) pueda llevársela.
   - `package_sale`: una por paquete vendido desde el panel: lo cobrado (`total_cents`), el precio de lista (`list_price_cents`, para valorar cortesías y descuentos en el corte), si fue cortesía (`cortesia = (total = 0)`) y quién vendió. Su `id` lo manda la pantalla (`ventaId`): la misma venta dos veces devuelve la primera. Es lo que el 3c usará para el corte del día; no trae recibo ni devoluciones. **Solo de agregar** (disparador sin UPDATE ni DELETE, como `credit_movement` desde la `0016`).
   - `package_sale_payment`: cómo se pagó, una línea por forma (`efectivo`, `tarjeta`, `transferencia`; única por venta y forma), con monto positivo. **Solo de agregar.**
   - `package_adjustment`: cada «devolver» y «ajustar» con su motivo, las clases que movió (y las que quitó del paquete vencido), el vencimiento de antes y el de después, cuántos movimientos tenía el paquete justo después, si movió la fila, quién y cuándo, y si se deshizo; un `orden` que siempre crece. Con eso «Lo que ha pasado» dice el motivo y «Deshacer» sabe qué regresar y si algo cambió. Una sola devolución en pie por reserva (índice único).
2. **Nueve permisos nuevos** (tabla abajo). Lo de salud en la ficha **no es permiso nuevo**: es «Ver lo de salud en todas las clases» (`salud.ver_todas`), que solo trae Gerencia; cambia su descripción para decir que también es en la ficha.
3. **«Llegó sin reserva»** (decidido por el usuario el 2026-12-07): solo en una clase de hoy que el reloj no haya cerrado, desde que se puede reservar hasta que **termina** la clase (aunque ya esté cerrada la reserva para la alumna o haya empezado). **Sin aviso a la alumna** de «reserva hecha» ni de «pocas clases»: ya está en el estudio (decidido por el usuario el 2026-12-07). Pide «Reservar por una alumna»; si es nueva, también «Dar de alta»; si compra, «Vender un paquete» (o «Cortesía»). No marca «Llegó»: pasar lista sigue siendo de la coach.
4. **Alta por el equipo**: nombre, apellido, celular y correo, los cuatro obligatorios (decidido por el usuario el 2026-12-07; cambia lo dibujado, que solo exigía el correo: el celular le sirve al mostrador para buscarla y ella lo tendría que dar al entrar). El correo se guarda en minúsculas y sin verificar: lo verifica ella al entrar con su código (prueba en la tarea 4). Fecha de nacimiento, términos y lo de salud los contesta ella al entrar («Tus datos» y «Conócete» le salen igual). Si el correo ya es de otra alumna: «Ese correo ya es de otra alumna.» con `code: 'correo_existe'` y no se guarda nada; la pantalla pide su ficha con `alumnaPorCorreoAction`.
5. **Corregir el correo** desde el panel cambia con qué correo entra ella. **Se le avisa al correo anterior** con el correo que ya existe («Cambió tu correo de LÜMA»), igual que cuando lo cambia ella. Queda en la bitácora.
6. **Deshacer una venta no entra en el 2** (decidido por el usuario el 2026-12-07; cambia D-38 en ese punto). Quitar un paquete vendido es devolver dinero (Caja, 3c); además las ventas y los movimientos no se borran y quitar un paquete tocaría todas las lecturas del saldo. En el 2 el aviso «Listo» de vender sale **sin** «Deshacer». Devolver y ajustar sí se deshacen (decisión 7).
7. **Deshacer devolver o ajustar** (decidido por el usuario el 2026-12-07): dentro de 15 minutos y solo si nada cambió después: es el último cambio sin deshacer del paquete (por `orden`, no por hora), el paquete tiene los mismos movimientos que justo después del cambio (si ella reservó o canceló, ya no), el mismo vencimiento, ninguna clase en pie después del vencimiento de antes, y el cambio no movió la fila (si la movió, el aviso «Listo» no ofrece «Deshacer»). Con el mismo permiso que pidió el cambio. Escribe los movimientos contrarios como `ajuste`; ninguno se borra.
8. **Devolver**: solo una reserva `falta` o `cancelada_tarde` de un paquete de clases (el Ilimitado no gasta clases). Con el paquete vigente no se dan días. Con el paquete vencido, los días cuentan desde hoy (vence hoy + 7, 15 o 30), **queda exactamente con la clase devuelta**: las que no usó no regresan (D-37, 3; decidido por el usuario el 2026-12-07), y sin «Devolver con el paquete vencido» sale «Su paquete ya venció. Pídele a Gerencia que se la devuelva.». Una clase devuelta no se puede pasar a «tomada» al corregir la lista («Esa clase ya se le devolvió.»).
9. **Sin avisos nuevos a la alumna**: devolver, ajustar y vender no le mandan aviso; lo ve en Tus movimientos (ya dice «El estudio te regresó una clase» y «El estudio ajustó tus clases»; deshacer se lee como ajuste). Va a la sección 11 como duda.
10. **Ajustar**: el número que se escribe es **cuántas le quedan** (no cuántas se suman); entre 0 y 200. Un paquete en fila no se ajusta: sus fechas las acomoda la fila (decidido por el usuario el 2026-12-07). Un Ilimitado solo cambia su vencimiento. Cambiar solo el vencimiento no escribe movimiento de clases. El vencimiento no puede quedar antes de una clase en pie de ese paquete.
11. **Filtros y seña** (D-36; los números los decidió Claude): «Sin clases» = no le queda ninguna clase vigente ni Ilimitado; «Vencen pronto» = lo último que tiene vigente vence en 5 días o menos; «En pausa» = una pausa aceptada cubre hoy; «Nuevas» = se dio de alta hace 30 días o menos. Una sola seña, en este orden: Sin clases, Vence hoy / Vence en N días, En pausa, Nueva. Solo alumnas activas.
12. **Nota por alumna**: hasta 280 letras (dos renglones de la ficha); vacía la borra. La bitácora dice que la cambió, nunca el texto. La ven, en la lista de la clase, todos los que ven esa clase (Gerencia, Recepción y su coach).
13. **Vender**: solo paquetes visibles; el precio lo pone el servidor y la pantalla manda el que enseñó (`precioVisto`): si cambió, «El precio de ese paquete cambió. Revísalo antes de cobrar.» y no se guarda. Cortesía guarda $0, sin pagos y con su precio de lista. La pantalla manda un `ventaId` (y un `altaId` en el alta sin paquete): el doble envío devuelve lo que ya se guardó.
14. **Pagos mixtos** (decidido por el usuario el 2026-12-07): una venta se puede pagar con una, dos o tres formas distintas (efectivo, tarjeta, transferencia), una línea por forma en `package_sale_payment`. La suma tiene que ser exactamente el precio del paquete; si no: «Los pagos no suman el precio del paquete.»; una forma repetida: «Cada forma de pago va una sola vez.». Cortesía: sin pagos. La pantalla «¿Cómo paga?» se dibujó con una sola forma: repartir el monto necesita dibujo de Fable («No entra»).

**Los nueve permisos y sus plantillas de arranque** (Soporte recibe todos; ninguno es de salud):

| Clave | Nombre | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `alumnas.ver` | Ver las alumnas | sí | sí | no |
| `alumnas.alta` | Dar de alta a una alumna | sí | sí | no |
| `alumnas.datos` | Corregir los datos de una alumna | sí | sí | no |
| `alumnas.nota` | Escribir la nota de una alumna | sí | sí | no |
| `paquetes.vender` | Vender un paquete | sí | sí | no |
| `paquetes.cortesia` | Dar un paquete de cortesía | sí | no | no |
| `clases.devolver` | Devolver una clase | sí | sí | no |
| `clases.devolver_vencido` | Devolver con el paquete vencido | sí | no | no |
| `saldo.ajustar` | Ajustar clases y vigencia | sí | no | no |

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-alumnas`, rama `reservas-panel-alumnas`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se toca nada. Rutas absolutas; nada de `cd` a otra carpeta.
- **Commits:** en español y en el estilo del repo («Panel: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir la unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Migración:** solo la de la tarea 2 y solo con el OK del usuario a este plan. Si otra rama une una migración antes, al traer `reservas-2` se borra la `0022` de aquí y se vuelve a generar (regla de la ruta).
- **Next.js 16:** antes de la tarea 14, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), `P exec tsc --noEmit` y `P lint`. Postgres real: `P test:pg`. Navegador (solo en la tarea 16): `$env:E2E_PORT='3106'; P test:e2e`.
- **Al equipo se le habla de ella:** ningún texto que salga de estos servicios dice «tu», «tus», «tienes» ni «te» (la red de `tests/equipo-reservas.test.ts` se copia en las pruebas nuevas).
- **Salud y notas:** nada de `student_health` ni el texto de una nota va a `console.*`, a `logAudit` ni a un mensaje de error.
- **Modelo:** cada tarea con Opus en high; revisión de cada tarea en agente aparte (Opus, high). Casos para romper (Fable), solo si el usuario lo aprueba.

## Antes de empezar

- [ ] El usuario aprobó este plan, con la migración. Si no, no empezar.
- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] `git merge reservas-2` (si avanzó). Debe entrar sin conflictos.
- [ ] Revisar que existe cada nombre que usa el plan:

| Lo que usa | Dónde | Búsqueda |
|---|---|---|
| `PERMISSION_CATALOG`, `DEFAULT_ROLE_TEMPLATES` | `src/lib/permissions/catalog.ts` | `grep -n "^export" src/lib/permissions/catalog.ts` |
| `PERMISSION_GROUPS` | `src/lib/permissions/groups.ts` | `grep -n "id: '" src/lib/permissions/groups.ts` |
| `LOTE_RESERVAS`, `repartirPermisosNuevos`, `Lote` | `src/lib/permissions/reparto.ts`; llamadas en `scripts/release.ts:12`, `scripts/seed.ts:9` | `grep -rn "LOTE_RESERVAS" scripts src` |
| `StateKey` | `src/lib/system-state.ts:6` | `grep -n "permisos.reparto" src/lib/system-state.ts` |
| `book`, `assertBookable`, `insertBooking` | `src/lib/booking/book.ts:30,59,83` | `grep -n "^export" src/lib/booking/book.ts` |
| `grantPackage` | `src/lib/booking/packages.ts:16` | — |
| `inBookingTx`, `lockClass`, `lockStudent`, `loadPackages`, `addMovement`, `balanceOf`, `NoCreditError` | `src/lib/booking/core.ts` | `grep -n "^export" src/lib/booking/core.ts` |
| `acomodarFila`, `ultimoDeLaFila` | `src/lib/booking/fila.ts:44,82` | — |
| `settleDueOffers` | `src/lib/booking/offers.ts:210` | — |
| `saldoResumen`, `clasesQuedan`, `Saldo` | `src/lib/alumna/saldo.ts` | — |
| `haySiguiente`, `PackageView` | `src/lib/booking/decide.ts:18,120` | — |
| `studioDate`, `studioTime`, `addDays`, `daysBetween`, `dayLabelShort`, `timeLabel`, `dayMonth`, `isRealDate` | `src/lib/booking/time.ts` | `grep -n "^export" src/lib/booking/time.ts` |
| `Equipo`, `puede`, `acceso`, `SIN_PERMISO`, `NO_ENCONTRADA` | `src/lib/equipo/acceso.ts` | — |
| `paraEquipo` (exportada), `planoJs`/`plano` (privadas: la tarea 11 las exporta) | `src/lib/equipo/reservas.ts` | `grep -n "planoJs\|export function paraEquipo" src/lib/equipo/reservas.ts` |
| `saludDe` (privada: la tarea 12 la exporta), `ReservaEquipo` | `src/lib/equipo/dia.ts:22,164` | — |
| `entrada`, `id`, `idAlumna`, `texto`, `runEquipoAction`, `runEquipoRead` | `src/lib/equipo/sesion.ts` | — |
| `UserFacingError`, `ErrorCode`, `isUniqueViolation` | `src/lib/errors.ts:5,8,42` | — |
| `normalizePhone` | `src/lib/phone.ts:54` | — |
| `formatMXN` («$2,100») | `src/lib/alumna/precios.ts:40` | — |
| `emailChangedEmail`, `sendEmail`, `emailAssetsBase` y el pie del correo | `src/lib/email/templates.ts:105`; cómo los llama `tellOldEmail` en `src/lib/alumna/email-change.ts:101-105` | `sed -n 95,115p src/lib/alumna/email-change.ts` |
| `logAudit`, `shownName` | `src/lib/audit.ts:8,31` | — |
| `isStudentId` | `src/lib/validation.ts:24` | — |
| `isUuid` | `src/lib/validation.ts:17` | — |
| `HOLDING` (reexportada), `lockClass`, `balanceOf` | `src/lib/booking/core.ts:13,112,175` | — |
| `cancelKind`, `movidaDespues` | `src/lib/booking/decide.ts:413,421` | — |
| `markAttendance` (corregir la lista) | `src/lib/booking/attendance.ts` | `grep -n "export async function markAttendance" src/lib/booking/attendance.ts` |
| `invariantesReservas` | `tests/helpers/invariantes-reservas.ts:26` | — |
| El disparador de `credit_movement` (molde de los de la venta) | `drizzle/0016_reservas-2a.sql:191-196` | `grep -n "no_change" drizzle/0016_reservas-2a.sql` |
| Ayudantes de prueba: `makeStudio` (tipos `muestra` $150, `12` $2,100, `3` $600, `ilimitado` $3,400), `makeStudent`, `makeClass`, `fillClass`, `idDeAlumna`, `at`, `SISTEMA`, `alumna`; `createTestDb`, `makeMember`; `makeEquipo` | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/helpers/equipo.ts` | `grep -n "^export" tests/helpers/*.ts` |
| Entrar con código en pruebas: `askCode`, `enter` | `tests/alumna-auth.test.ts:75,80` | — |
| Postgres real: `startRealPostgres`, `overlapTools`, `holdStudent`, `holdClass`, `reason` | `tests/pg/helpers.ts`, `tests/pg/overlap.ts` | — |

- [ ] `P test tests/permissions.test.ts tests/equipo-reservas.test.ts tests/booking-packages.test.ts tests/equipo-dia.test.ts` → pasan (si alguno no existe con ese nombre, `ls tests | grep -i "packages\|permissions"`).

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/permissions/catalog.ts`, `groups.ts`, `reparto.ts` (cambian) | Los nueve permisos, su grupo «Alumnas» y su lote de reparto. |
| `src/lib/system-state.ts`, `scripts/release.ts`, `scripts/seed.ts` (cambian) | La clave del lote y las dos llamadas al reparto. |
| `src/db/schema/booking.ts` (cambia), `drizzle/0022_panel-alumnas.sql` (nuevo, con los disparadores a mano) | Las cuatro tablas. |
| `src/lib/booking/book.ts`, `packages.ts` (cambian) | `bookTx` (con `avisar`), `grantPackageTx` y la ventana de la llegada. |
| `src/lib/alumna/espera.ts` (cambia) | Solo el `Pick` de `porQueNoSeAnota` suma `durationMinutes`. |
| `src/lib/booking/attendance.ts` (cambia) | Corregir la lista no pasa a «tomada» una clase devuelta. |
| `src/lib/booking/class-cancel.ts` (cambia) | Cancelar la clase no regresa otra vez una clase ya devuelta. |
| `tests/helpers/invariantes-reservas.ts` (cambia) | La invariante 3 cuenta devoluciones y ajustes (los de una reserva, solo si sigue gastada). |
| `src/lib/booking/core.ts` (cambia) | `loadPackagesMany` (la lista lee todas a la vez); `loadPackages` la usa. |
| `src/lib/errors.ts` (cambia) | `ErrorCode` suma `'correo_existe'`. |
| `src/lib/equipo/alumna-datos.ts` (nuevo) | Esquemas de los datos, `crearAlumnaEnTx`, `darDeAlta`, `corregirDatos`, `alumnaPorCorreo`. |
| `src/lib/equipo/ventas.ts` (nuevo) | Formas de pago (una o varias), `venderEnTx`, `ventaHecha` y `unaSolaVez` (la venta repetida solo si es la misma), `venderPaquete`, `darDeAltaConPaquete`. |
| `src/lib/equipo/llegada.ts` (nuevo) | `recibirAlumna`: alta, venta y reserva en una transacción. |
| `src/lib/equipo/saldo.ts` (nuevo) | Motivos, `devolverClase`, `ajustarPaquete`, `porQueNoSeDeshace`, `deshacerCambio`. |
| `src/lib/equipo/nota-alumna.ts` (nuevo) | `guardarNotaAlumna`. |
| `src/lib/equipo/dia.ts` (cambia) | La nota de cada alumna en la lista de la clase; exporta `saludDe`. |
| `src/lib/equipo/reservas.ts` (cambia) | `buscarAlumnas` también por teléfono; exporta `planoJs`. |
| `src/lib/equipo/senas.ts` (nuevo) | `senaDe`, `filtrosDe`: la seña y los filtros, funciones puras. |
| `src/lib/equipo/alumnas.ts` (nuevo) | `listaAlumnas`. |
| `src/lib/equipo/ficha.ts` (nuevo) | `fichaAlumna`. |
| `src/lib/equipo/historial.ts` (nuevo) | `historialAlumna`. |
| `src/app/panel/alumnas/actions.ts` (nuevo) | Acciones de servidor (sin páginas). |
| `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (cambia) | Reglas del panel de Alumnas y dudas para las dueñas (sección 11). |

---

### Tarea 1: Los nueve permisos y su reparto

**Files:**
- Modify: `src/lib/permissions/catalog.ts`, `src/lib/permissions/groups.ts`, `src/lib/permissions/reparto.ts`, `src/lib/system-state.ts`, `scripts/release.ts`, `scripts/seed.ts`
- Test: `tests/permissions-alumnas.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/permissions-alumnas.test.ts
import { describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_ALUMNAS, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

const NUEVOS: PermissionKey[] = [
  'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
  'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
];
const RECEPCION: PermissionKey[] = ['alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver'];

describe('permisos de Alumnas', () => {
  it('están en el catálogo, en el grupo «Alumnas» y en las plantillas de Gerencia y Recepción; la coach no trae ninguno', () => {
    const keys = PERMISSION_CATALOG.map((p) => p.key as string);
    for (const k of NUEVOS) expect(keys).toContain(k);
    expect(PERMISSION_GROUPS.find((g) => g.id === 'alumnas')!.items.map((i) => i.key)).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(RECEPCION);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('la descripción de «Ver lo de salud en todas las clases» dice que también es en la ficha', () => {
    expect(PERMISSION_CATALOG.find((p) => p.key === 'salud.ver_todas')!.description).toMatch(/ficha/);
  });

  it('el reparto da a cada cuenta lo de su plantilla, a Soporte los nueve, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(9 + 6 + 9);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual([...RECEPCION].sort());
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(0);
    // Filtra por las cuatro cuentas creadas: no depende de que createTestDb no siembre ninguna.
    expect(await db.select({ id: user.id }).from(user).where(inArray(user.id, [g.id, r.id, c.id, s.id]))).toHaveLength(4);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/permissions-alumnas.test.ts`
Expected: FAIL (`LOTE_ALUMNAS` no existe).

- [ ] **Step 3: El catálogo.** En `src/lib/permissions/catalog.ts`, cambiar la descripción de `salud.ver_todas` y sumar los nueve después de `clases.coach`:

```ts
  { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
```

```ts
  { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista de alumnas y la ficha de cada una, con su teléfono, su paquete y lo que ha pasado.' },
  { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registra a una alumna nueva con su nombre, celular y correo.' },
  { key: 'alumnas.datos', label: 'Corregir los datos de una alumna', description: 'Cambia su nombre, su celular o su correo. Si cambia el correo, se le avisa al de antes.' },
  { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Una nota para el equipo en su ficha; la ve su coach en sus clases. La alumna nunca la ve.' },
  { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Anota qué paquete se llevó y cómo pagó: efectivo, tarjeta o transferencia.' },
  { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Le da un paquete sin cobrar.' },
  { key: 'clases.devolver', label: 'Devolver una clase', description: 'Le regresa una clase que perdió por faltar o cancelar tarde, con su motivo.' },
  { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Le regresa una clase de un paquete que ya venció y le da días para tomarla.' },
  { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cambia cuántas clases le quedan y el día en que vence su paquete, con su motivo.' },
```

y en `DEFAULT_ROLE_TEMPLATES`:

```ts
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
  ],
  recepcion: [
    'clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
  ],
```

- [ ] **Step 4: El grupo.** En `src/lib/permissions/groups.ts`, después del grupo `clases`, y en el texto del `salud.ver_todas` del grupo `clases` sumar «y en la ficha de cada alumna»:

```ts
      { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lo mismo, en cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
```

```ts
  {
    id: 'alumnas',
    title: 'Alumnas',
    items: [
      { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista y la ficha de cada una, con su teléfono.' },
      { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registrar a una alumna nueva.' },
      { key: 'alumnas.datos', label: 'Corregir sus datos', description: 'Nombre, celular y correo.' },
      { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Su coach la ve en sus clases. La alumna nunca.' },
      { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Y anotar cómo pagó.' },
      { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Sin cobrar.' },
      { key: 'clases.devolver', label: 'Devolver una clase', description: 'La que perdió por faltar o cancelar tarde.' },
      { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Y darle días para tomarla.' },
      { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cuántas le quedan y cuándo vence.' },
    ],
  },
```

- [ ] **Step 5: El lote.** En `src/lib/system-state.ts`, sumar a `StateKey` (después de la de reservas):

```ts
  | 'permisos.reparto.alumnas-panel' // cuándo se repartieron los permisos de Alumnas del panel a las cuentas que ya existían
```

En `src/lib/permissions/reparto.ts`, después de `LOTE_RESERVAS`:

```ts
/** Los permisos de Alumnas del panel (plan del 2026-12-07). */
export const LOTE_ALUMNAS: Lote = {
  key: 'permisos.reparto.alumnas-panel',
  keys: [
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
  ],
};
```

En `scripts/release.ts` y `scripts/seed.ts`, importar `LOTE_ALUMNAS` junto a `LOTE_RESERVAS` y, justo después de la línea que reparte `LOTE_RESERVAS`, la misma con el lote nuevo:

```ts
  console.log('[release] permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
```

```ts
  console.log('Permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
```

- [ ] **Step 6: Correr las pruebas de permisos**

Run: `P test tests/permissions-alumnas.test.ts tests/permissions.test.ts tests/permissions-groups.test.ts`
Expected: PASS. Si alguna prueba de antes cuenta los permisos del catálogo o de una plantilla (`grep -rn "PERMISSION_CATALOG.length\|toHaveLength(2[0-9])" tests e2e`), se sube su número con un comentario («+9 de Alumnas, 2026-12-07»).

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/permissions src/lib/system-state.ts scripts/release.ts scripts/seed.ts tests/permissions-alumnas.test.ts
git commit -m "Panel: los nueve permisos de Alumnas, su grupo y su reparto a las cuentas que ya existen"
```

---

### Tarea 2: La migración

**Files:**
- Modify: `src/db/schema/booking.ts`
- Create: `drizzle/0022_panel-alumnas.sql` (generada, más los disparadores escritos a mano al final), `drizzle/meta/*` (generados)
- Test: `tests/panel-alumnas-esquema.test.ts` (nuevo)

Cuatro tablas nuevas, ninguna columna en tablas que ya existen: `student_note`, `package_sale`, `package_sale_payment` y `package_adjustment`. Las dos de la venta son **solo de agregar** (el mismo disparador que `credit_movement` desde la `0016`): el corte del día del 3c las lee tal cual se guardaron.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/panel-alumnas-esquema.test.ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { booking, packageAdjustment, packageSale, packageSalePayment, studentNote, user } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';

const NOW = at('2026-11-23', '10:00');

describe('tablas de Alumnas del panel', () => {
  it('una venta por paquete, con el id que manda la pantalla; cortesía si y solo si el total es $0', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const venta = { id: randomUUID(), packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: NOW };
    await db.insert(packageSale).values(venta);
    // El mismo paquete no se vende dos veces, ni se repite el id de una venta.
    await expect(db.insert(packageSale).values({ ...venta, id: randomUUID() })).rejects.toThrow();
    const otro = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(db.insert(packageSale).values({ ...venta, packageId: otro })).rejects.toThrow();
    const nueva = { id: randomUUID(), packageId: otro, studentId: ana, listPriceCents: 60000, createdAt: NOW };
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: -1 })).rejects.toThrow();
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 0 })).rejects.toThrow(); // $0 sin ser cortesía
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 60000, cortesia: true })).rejects.toThrow(); // cortesía con monto
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 0, listPriceCents: -1, cortesia: true })).rejects.toThrow();
    await db.insert(packageSale).values({ ...nueva, totalCents: 0, cortesia: true });
  });

  it('borrar a quien vendió no choca con el disparador: `sold_by` no es llave foránea (como `credit_movement.actor_id`)', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const vendedora = await makeMember(db, { role: 'recepcion' });
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const id = randomUUID();
    await db.insert(packageSale).values({ id, packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, soldBy: vendedora.id, createdAt: NOW });
    await db.delete(user).where(eq(user.id, vendedora.id));
    expect((await db.select().from(packageSale).where(eq(packageSale.id, id)))[0].soldBy).toBe(vendedora.id);
  });

  it('los pagos: forma conocida, monto positivo, una línea por forma; ventas y pagos no se editan ni se borran', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const saleId = randomUUID();
    await db.insert(packageSale).values({ id: saleId, packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: NOW });
    await db.insert(packageSalePayment).values([
      { saleId, method: 'efectivo', amountCents: 100000, createdAt: NOW },
      { saleId, method: 'tarjeta', amountCents: 110000, createdAt: NOW },
    ]);
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'efectivo', amountCents: 1, createdAt: NOW })).rejects.toThrow();
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'cheque' as never, amountCents: 1, createdAt: NOW })).rejects.toThrow();
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'transferencia', amountCents: 0, createdAt: NOW })).rejects.toThrow();
    await expect(db.update(packageSale).set({ totalCents: 1 }).where(eq(packageSale.id, saleId))).rejects.toThrow();
    await expect(db.delete(packageSale).where(eq(packageSale.id, saleId))).rejects.toThrow();
    await expect(db.update(packageSalePayment).set({ amountCents: 1 }).where(eq(packageSalePayment.saleId, saleId))).rejects.toThrow();
    await expect(db.delete(packageSalePayment).where(eq(packageSalePayment.saleId, saleId))).rejects.toThrow();
    expect(await db.select().from(packageSalePayment)).toHaveLength(2);
  });

  it('una sola devolución en pie por reserva; deshecha, se puede devolver otra vez; el orden siempre crece', async () => {
    const db = await createTestDb();
    await syncCatalog(db); // `makeMember` reparte permisos: el catálogo tiene que estar (llave foránea a `permission`).
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, '2026-11-25', '08:00');
    const [f] = await fillClass(db, cls, NOW);
    const gerencia = await makeMember(db, { role: 'duena' });
    const [{ p: packageId }] = await db.select({ p: booking.packageId }).from(booking).where(eq(booking.id, f.bookingId));
    const fila = {
      studentId: f.studentId, packageId, kind: 'devolver' as const, bookingId: f.bookingId, reason: 'se_enfermo' as const, classesDelta: 1,
      expiresBefore: '2026-12-23', expiresAfter: '2026-12-23', movimientosDespues: 3, createdBy: gerencia.id, createdAt: NOW,
    };
    const [a] = await db.insert(packageAdjustment).values(fila).returning();
    await expect(db.insert(packageAdjustment).values(fila)).rejects.toThrow();
    await db.update(packageAdjustment).set({ undoneAt: NOW, undoneBy: gerencia.id }).where(eq(packageAdjustment.id, a.id));
    const [b] = await db.insert(packageAdjustment).values(fila).returning();
    expect(b.orden).toBeGreaterThan(a.orden);
    expect(b).toMatchObject({ vencidasQuitadas: 0, filaMovida: false });
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'otra' as never })).rejects.toThrow();
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'porque si' as never })).rejects.toThrow();
    // Quitar las que no usó solo pasa al devolver con el paquete vencido.
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'correccion', vencidasQuitadas: 3 })).rejects.toThrow();
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'correccion', movimientosDespues: -1 })).rejects.toThrow();
  });

  it('una nota por alumna, de 1 a 280 letras', async () => {
    const db = await createTestDb();
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    await db.insert(studentNote).values({ studentId: ana, text: 'Prefiere el reformer 3' });
    await expect(db.insert(studentNote).values({ studentId: ana, text: 'otra' })).rejects.toThrow();
    await expect(db.insert(studentNote).values({ studentId: bea, text: '' })).rejects.toThrow();
    await expect(db.insert(studentNote).values({ studentId: bea, text: 'a'.repeat(281) })).rejects.toThrow();
    await db.insert(studentNote).values({ studentId: bea, text: 'a'.repeat(280) });
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/panel-alumnas-esquema.test.ts`
Expected: FAIL (las tablas no existen).

- [ ] **Step 3: El esquema.** En `src/db/schema/booking.ts`, sumar `bigint` al import de `drizzle-orm/pg-core` (renglón 2) y, al final del archivo:

```ts
/**
 * La nota del equipo sobre una alumna (panel, D-36): la escriben Gerencia y Recepción y la ve su coach en sus clases.
 * Tabla aparte, no columna de `student`: las lecturas de la alumna toman filas enteras de `student` y así nunca se la llevan.
 */
export const studentNote = pgTable(
  'student_note',
  {
    studentId: text('student_id')
      .primaryKey()
      .references(() => student.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [check('student_note_text_check', sql`char_length(${t.text}) between 1 and 280`)],
);

/** Las formas de pago del mostrador. La cortesía no es forma de pago: es una venta a $0 sin pagos (`cortesia`). */
export const PAY_METHODS = ['efectivo', 'tarjeta', 'transferencia'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/**
 * Un paquete vendido en el panel (D-38): cuánto se cobró, cuánto costaba, si fue cortesía y quién lo vendió. El equipo
 * cobra por fuera (terminal, efectivo, transferencia); aquí queda anotado. Cómo pagó va en `package_sale_payment` (una o
 * varias formas: decidido por el usuario el 2026-12-07, pregunta 6). El `id` lo manda la pantalla (`ventaId`): si llega dos
 * veces, la segunda devuelve la que ya existe. Solo de agregar: un disparador impide editarla o borrarla. El recibo, el
 * corte del día y devolver dinero son del 3c. `created_at` sin default: lo pone el servicio con su `now`.
 */
export const packageSale = pgTable(
  'package_sale',
  {
    id: uuid('id').primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .unique()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    /** Lo que se cobró (la suma de sus pagos); 0 en cortesía. */
    totalCents: integer('total_cents').notNull(),
    /** El precio del paquete ese día: sirve para valorar cortesías y descuentos en el corte. */
    listPriceCents: integer('list_price_cents').notNull(),
    cortesia: boolean('cortesia').notNull().default(false),
    /**
     * Quién vendió (id de `user`). Sin llave foránea, como `credit_movement.actor_id`: con `onDelete: 'set null'` borrar a
     * alguien del equipo haría un UPDATE que el disparador de solo agregar no deja (el repo borra cuentas del equipo).
     */
    soldBy: text('sold_by'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    index('package_sale_student_idx').on(t.studentId, t.createdAt),
    index('package_sale_created_idx').on(t.createdAt),
    check('package_sale_total_check', sql`${t.totalCents} >= 0`),
    check('package_sale_list_price_check', sql`${t.listPriceCents} >= 0`),
    check('package_sale_cortesia_check', sql`${t.cortesia} = (${t.totalCents} = 0)`),
  ],
);

/** Cómo se pagó una venta: una línea por forma de pago (efectivo, tarjeta, transferencia). Solo de agregar. */
export const packageSalePayment = pgTable(
  'package_sale_payment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => packageSale.id, { onDelete: 'restrict' }),
    method: text('method', { enum: PAY_METHODS }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    // Una línea por forma de pago; sirve también de índice por venta.
    uniqueIndex('package_sale_payment_sale_method_idx').on(t.saleId, t.method),
    check('package_sale_payment_method_check', sql`${t.method} in ('efectivo', 'tarjeta', 'transferencia')`),
    check('package_sale_payment_amount_check', sql`${t.amountCents} > 0`),
  ],
);

export const ADJUST_REASONS = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion'] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];

/**
 * Devolver una clase o ajustar un paquete desde el panel (D-37), con su motivo, lo que movió y quién. Los movimientos de
 * clases siguen en `credit_movement`; esto guarda el porqué y lo que hace falta para deshacer. No se borra: deshacer lo marca.
 * `orden` crece siempre (identidad): el «último cambio» de un paquete se busca por él, no por la hora, que puede empatar.
 */
export const packageAdjustment = pgTable(
  'package_adjustment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orden: bigint('orden', { mode: 'number' }).notNull().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    /** 'devolver' | 'ajustar'. */
    kind: text('kind', { enum: ['devolver', 'ajustar'] }).notNull(),
    /** La clase que se le devolvió (solo en 'devolver'). */
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    reason: text('reason', { enum: ADJUST_REASONS }).notNull(),
    /** Cuántas clases movió (+1 al devolver; lo que haga falta al ajustar; 0 si solo cambió el vencimiento). */
    classesDelta: integer('classes_delta').notNull().default(0),
    /** Al devolver con el paquete vencido: las clases sin usar que se le quitaron antes del +1, para que quede con esa sola. */
    vencidasQuitadas: integer('vencidas_quitadas').notNull().default(0),
    expiresBefore: date('expires_before').notNull(),
    expiresAfter: date('expires_after').notNull(),
    /** Cuántos movimientos tenía el paquete justo después del cambio: si hoy tiene otro número, algo pasó y no se deshace. */
    movimientosDespues: integer('movimientos_despues').notNull(),
    /** Si `acomodarFila` movió otro paquete con este cambio: entonces no se ofrece deshacer (no regresaría la fila). */
    filaMovida: boolean('fila_movida').notNull().default(false),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull(),
    undoneAt: ts('undone_at'),
    undoneBy: text('undone_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('package_adjustment_student_idx').on(t.studentId, t.createdAt),
    index('package_adjustment_package_idx').on(t.packageId, t.createdAt),
    index('package_adjustment_package_orden_idx').on(t.packageId, t.orden),
    uniqueIndex('package_adjustment_devolver_idx').on(t.bookingId).where(sql`${t.kind} = 'devolver' and ${t.undoneAt} is null`),
    check('package_adjustment_kind_check', sql`${t.kind} in ('devolver', 'ajustar')`),
    check('package_adjustment_reason_check', sql`${t.reason} in ('se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion')`),
    check('package_adjustment_booking_check', sql`(${t.kind} = 'devolver') = (${t.bookingId} is not null)`),
    check('package_adjustment_vencidas_check', sql`${t.vencidasQuitadas} >= 0 and (${t.kind} = 'devolver' or ${t.vencidasQuitadas} = 0)`),
    check('package_adjustment_movimientos_check', sql`${t.movimientosDespues} >= 0`),
  ],
);
```

- [ ] **Step 4: Generar la migración y sumarle los disparadores**

Run: `P db:generate --name panel-alumnas`
Expected: `drizzle/0022_panel-alumnas.sql` con cuatro `CREATE TABLE` (con la identidad de `orden`), sus índices, llaves y `CHECK`, **ningún** `ALTER` ni `DROP` sobre tablas que ya existen. Leerla entera antes de seguir; si trae otra cosa, parar y avisar.

Luego, a mano, al final de `drizzle/0022_panel-alumnas.sql` (igual que se hizo con `credit_movement` al final de `0016_reservas-2a.sql`):

```sql
--> statement-breakpoint
CREATE FUNCTION package_sale_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Las ventas y sus pagos no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER package_sale_no_change BEFORE UPDATE OR DELETE ON "package_sale" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();--> statement-breakpoint
CREATE TRIGGER package_sale_payment_no_change BEFORE UPDATE OR DELETE ON "package_sale_payment" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();
```

Si al traer `reservas-2` hay que borrar y volver a generar la `0022` (regla de la ruta), estos tres renglones se vuelven a pegar: el generador no los conoce.

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/panel-alumnas-esquema.test.ts tests/panel-esquema.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/db/schema/booking.ts drizzle tests/panel-alumnas-esquema.test.ts
git commit -m "Panel: migración 0022 con la nota por alumna, las ventas del panel con sus pagos y las devoluciones y ajustes"
```

---

### Tarea 3: Reservar y dar un paquete dentro de una transacción; la ventana de la llegada

**Files:**
- Modify: `src/lib/booking/book.ts`, `src/lib/booking/packages.ts`, `src/lib/alumna/espera.ts` (solo el `Pick` de `porQueNoSeAnota`)
- Test: `tests/booking-llegada.test.ts` (nuevo)

Nada cambia para la alumna ni para el bloque 1: `book` y `grantPackage` quedan como envolturas de las versiones nuevas, y `bookTx` avisa como siempre salvo que se le pida `avisar: false` (solo «Llegó sin reserva», pregunta 7).

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/booking-llegada.test.ts
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { studentNotification, studentPackage } from '@/db/schema';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { assertBookable, bookTx } from '@/lib/booking/book';
import { grantPackageTx } from '@/lib/booking/packages';
import { inBookingTx, lockClass } from '@/lib/booking/core';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudent, makeStudio, SISTEMA } from './helpers/booking';

const cls = { status: 'programada', startsAt: at('2026-11-25', '08:00'), durationMinutes: 50, closedAt: null };
// La regla de arranque cierra la reserva al empezar (`cierraMinutos: 0`); con 10, a las 7:58 ya está cerrada para la alumna.
const CIERRA_10 = { ...DEFAULT_BOOKING_RULES, cierraMinutos: 10 };

describe('la ventana de «Llegó sin reserva»', () => {
  it('sin llegada, a las 7:58 ya está cerrada; con llegada se puede hasta que termina la clase', () => {
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10)).toThrow('Ya no se puede reservar esta clase.');
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:50'), DEFAULT_BOOKING_RULES, { llegada: true })).toThrow('Esta clase ya terminó.');
    expect(() => assertBookable({ ...cls, status: 'cancelada' }, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES, { llegada: true })).toThrow('El estudio canceló esta clase.');
  });
  it('una clase que el reloj ya cerró no recibe a nadie, aunque falten minutos (C1)', () => {
    expect(() => assertBookable({ ...cls, closedAt: at('2026-11-25', '08:20') }, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, { llegada: true })).toThrow('Esta clase ya terminó.');
  });
});

describe('grantPackageTx y bookTx en una sola transacción', () => {
  it('si la reserva falla, el paquete tampoco queda', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const ana = await makeStudent(db, 'Ana');
    const NOW = at('2026-11-25', '09:00'); // la clase ya terminó
    await expect(
      inBookingTx(db, async (tx) => {
        await lockClass(tx, c);
        await grantPackageTx(tx, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
        return bookTx(tx, SISTEMA, { studentId: ana, classId: c }, NOW, { llegada: true });
      }),
    ).rejects.toThrow('Esta clase ya terminó.');
    expect(await db.select().from(studentPackage)).toEqual([]);
  });

  it('con `avisar: false` no se encola ningún aviso (ni «reserva hecha» ni «pocas clases»); sin la opción, sí', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    const NOW = at('2026-11-25', '08:20');
    for (const [id, avisar] of [[ana, false], [bea, undefined]] as const) {
      await inBookingTx(db, async (tx) => {
        await lockClass(tx, c);
        // 3 clases: al reservar le quedan 2, lo que con la regla de arranque dispararía «pocas clases».
        await grantPackageTx(tx, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
        return bookTx(tx, SISTEMA, { studentId: id, classId: c }, NOW, { llegada: true, avisar });
      });
    }
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana))).toEqual([]);
    expect((await db.select().from(studentNotification).where(eq(studentNotification.studentId, bea))).length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/booking-llegada.test.ts`
Expected: FAIL (`bookTx` y `grantPackageTx` no existen).

- [ ] **Step 3: `assertBookable` con la llegada.** En `src/lib/booking/book.ts`, reemplazar `assertBookable`:

```ts
/**
 * La clase sigue en pie y dentro de su ventana para reservar (regla 3). Con `llegada` (el equipo recibe a quien llegó sin
 * reserva, plan de Alumnas del panel, decisión 3) se puede aunque ya se haya cerrado la reserva o haya empezado, hasta que
 * termina la clase y mientras el reloj no la haya cerrado (`closedAt`): una reserva en una clase cerrada gastaría una clase
 * y nunca pasaría a `tomada` ni a `falta`. `closedAt` es opcional en el tipo porque la alumna no lo lee
 * (`CLASE_PARA_ALUMNA`); la llegada siempre pasa la fila entera de `lockClass`, que lo trae.
 */
export function assertBookable(
  cls: Pick<ClassRow, 'status' | 'startsAt' | 'durationMinutes'> & Partial<Pick<ClassRow, 'closedAt'>>,
  now: Date,
  rules: BookingRules,
  opts: { llegada?: boolean } = {},
) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  const window = bookingWindow(cls.startsAt, now, rules);
  if (window === 'cerrada') {
    if (opts.llegada) {
      if (cls.closedAt || now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000) throw new UserFacingError('Esta clase ya terminó.');
      return;
    }
    // Con `cierraMinutos` la reserva se cierra un rato antes de que empiece la clase.
    throw new UserFacingError(now.getTime() >= cls.startsAt.getTime() ? 'Esta clase ya empezó.' : 'Ya no se puede reservar esta clase.');
  }
  if (window === 'aun_no') throw new UserFacingError(`Esta clase se abre ${rules.abreDias} ${rules.abreDias === 1 ? 'día' : 'días'} antes.`);
}
```

Las demás llamadas (`grep -rn "assertBookable(" src`): `book.ts`, `move.ts:80` y `waitlist.ts:69` pasan la fila entera; `clase.ts:261` pasa `CLASE_PARA_ALUMNA`, que ya trae `durationMinutes`. **`porQueNoSeAnota` en `src/lib/alumna/espera.ts:130` declara `cls: Pick<ClassRow, 'id' | 'localDate' | 'status' | 'startsAt'>`**: sumarle `'durationMinutes'` (el objeto que le llega, de `CLASE_PARA_ALUMNA` en `clase.ts:234`, ya lo trae). Sin eso `tsc` falla.

- [ ] **Step 4: `bookTx`.** En el mismo archivo, `insertBooking` suma la opción de no avisar y `book` se parte:

En `insertBooking`, el tipo de `p` suma `avisar?: boolean` y el aviso de «pocas clases» queda:

```ts
  if (p.reason === 'reserva' && p.avisar !== false) {
    const pocas = pocasQuedan(await loadPackages(tx, p.studentId), studioDate(p.now));
    if (pocas && pocas.quedan <= p.rules.pocasClases) await notifyStudent(tx, p.studentId, notices.pocasClases(pocas.packageId, pocas.quedan));
  }
```

(Las demás llamadas a `insertBooking`, en `move.ts:98` y `waitlist.ts:161`, no pasan `avisar` y avisan como hoy.) Luego reemplazar `book` por:

```ts
/**
 * Reservar dentro de una transacción ya abierta (los caminos del panel que guardan todo al final: alta, venta y reserva).
 * Bloquea la clase y luego a la alumna, como siempre; quien llama y ya bloqueó la clase puede volver a pedirla (mismo
 * candado). Lo que hace `settleDueOffers` va antes, fuera de la transacción: lo hace quien llama.
 * Con `avisar: false` no encola «reserva hecha» ni «pocas clases» (quien llegó sin reserva ya está en el estudio; decidido
 * por el usuario el 2026-12-07, pregunta 7). Los demás usos avisan como siempre.
 */
export async function bookTx(
  tx: Tx,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  opts: { llegada?: boolean; avisar?: boolean } = {},
): Promise<BookResult & { cls: ClassRow }> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  const avisar = opts.avisar !== false;
  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, input.classId);
  // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado.
  await expireDueOffers(tx, cls, rules, now);
  assertBookable(cls, now, rules, { llegada: opts.llegada });
  await lockStudent(tx, input.studentId);
  await assertNotBooked(tx, input.studentId, cls.id);
  const chosen = await reformerForStudent(tx, cls.id, input.studentId, input.reformerId, now);
  const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
  if (!pkg) throw new NoCreditError();
  const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now, avisar });
  if (avisar) await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
  // Si estaba en la fila de esta clase, sale de ella. Si tenía apartado otro reformer, ese queda libre para la fila;
  // si reservó el mismo, no se liberó nada (para todas, no se vuelve a avisar).
  const held = await closeOwnEntries(tx, input.studentId, cls.id, now);
  if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, cls, rules, now);
  return { ...result, cls };
}

/**
 * Reservar un lugar. Sin `reformerId` aparta el sugerido. `alGuardar` corre al final, en la misma transacción y con la
 * clase bloqueada: ahí el panel escribe la bitácora cuando reserva el equipo (casos de Fable del panel, 2).
 */
export async function book(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; bookingId: string }) => Promise<void>,
): Promise<BookResult> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  await settleDueOffers(db, input.classId, now);
  return inBookingTx(
    db,
    async (tx) => {
      const { cls, ...result } = await bookTx(tx, actor, input, now);
      await alGuardar?.(tx, { cls, bookingId: result.bookingId });
      return result;
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 5: `grantPackageTx`.** En `src/lib/booking/packages.ts`, partir `grantPackage`:

```ts
/** Lo mismo que `grantPackage`, dentro de una transacción ya abierta (la alumna se bloquea aquí). Devuelve el paquete y su tipo. */
export async function grantPackageTx(
  tx: Tx,
  actor: StudioActor,
  input: { studentId: string; typeKey: string; startsOn?: string },
  now: Date,
): Promise<{ id: string; name: string; classes: number | null; priceCents: number; isTrial: boolean; visible: boolean }> {
  assertStudio(actor, 'Ese paquete no existe.');
  await lockStudent(tx, input.studentId);
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  if (!type) throw new UserFacingError('Ese paquete no existe.');
  // … el cuerpo de antes sin cambios, desde `if (type.isTrial) {` hasta `if (leader) await acomodarFila(...)` …
  return { id: pkg.id, name: type.name, classes: type.classes, priceCents: type.priceCents, isTrial: type.isTrial, visible: type.visible };
}

export async function grantPackage(db: Db, actor: StudioActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  assertStudio(actor, 'Ese paquete no existe.');
  return inBookingTx(db, async (tx) => (await grantPackageTx(tx, actor, input, now)).id);
}
```

El cuerpo de en medio se **mueve tal cual** (es el de hoy, `packages.ts:22-55`): no se reescribe. Importar `type Tx` de `@/db`. El comentario de arriba de `grantPackage` se queda sobre `grantPackageTx`.

- [ ] **Step 6: Correr las pruebas de reservas**

Run: `P test tests/booking-llegada.test.ts tests/booking*.test.ts tests/equipo-reservas.test.ts tests/alumna-espera*.test.ts`
Expected: PASS (las de antes, sin cambios).

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/book.ts src/lib/booking/packages.ts src/lib/alumna/espera.ts tests/booking-llegada.test.ts
git commit -m "Panel: reservar y dar un paquete dentro de una transacción ya abierta, y la ventana de quien llegó sin reserva"
```

---

### Tarea 4: Alta por el equipo y corregir sus datos

**Files:**
- Modify: `src/lib/errors.ts`, `tests/alumna-auth.test.ts`
- Create: `src/lib/equipo/alumna-datos.ts`
- Test: `tests/equipo-alumna-datos.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-alumna-datos.test.ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, student } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { ALTA_REPETIDA, CORREO_EXISTE, alumnaPorCorreo, corregirDatos, darDeAlta, datosSchema, datosCambioSchema, idDeAlta } from '@/lib/equipo/alumna-datos';
import { STUDENT_ID } from '@/lib/validation';
import { createTestDb } from './helpers/db';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));
const { sendEmail } = await import('@/lib/email');

const NOW = at('2026-11-23', '10:00');
const LUCIA = { name: ' Lucía ', lastName: 'Gómez', phone: '+52 9982145530', email: ' Lucia@Correo.MX ' };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  vi.mocked(sendEmail).mockClear();
});

describe('los datos que escribe el equipo', () => {
  it('limpia nombre y correo y acomoda el celular con su lada', () => {
    expect(datosSchema.parse(LUCIA)).toEqual({ name: 'Lucía', lastName: 'Gómez', phone: '+52 998 214 5530', email: 'lucia@correo.mx' });
    expect(datosSchema.parse({ ...LUCIA, phone: '+1 415 555 2671' }).phone).toBe('+1 415 555 2671');
  });
  it('los cuatro son obligatorios y el error dice cuál, hablándole al equipo', () => {
    const r = datosSchema.safeParse({ ...LUCIA, phone: '998' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]).toMatchObject({ path: ['phone'], message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(datosSchema.safeParse({ ...LUCIA, email: '' }).error!.issues[0].message).toBe('Escribe su correo.');
    expect(datosSchema.safeParse({ ...LUCIA, name: '' }).error!.issues[0].message).toBe('Escribe su nombre.');
    expect(datosSchema.safeParse({ ...LUCIA, name: 'a\u0000' }).success).toBe(false);
  });
  it('para corregir, cada campo es opcional', () => {
    expect(datosCambioSchema.parse({ phone: '9982145530' })).toEqual({ phone: '+52 998 214 5530' });
  });
});

describe('dar de alta', () => {
  it('Recepción la da de alta: id como los de Better Auth, sin verificar, sin términos, con la hora del servicio; queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    const { studentId } = await darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse(LUCIA) }, NOW);
    expect(studentId).toMatch(STUDENT_ID);
    expect(studentId).toBe(idDeAlta(altaId));
    const [s] = await db.select().from(student).where(eq(student.id, studentId));
    expect(s).toMatchObject({ name: 'Lucía', email: 'lucia@correo.mx', phone: '+52 998 214 5530', emailVerified: false, termsAcceptedAt: null, memberSince: null, active: true });
    expect(s.createdAt).toEqual(NOW);
    expect(s.updatedAt).toEqual(NOW);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ actorId: recepcion.id, action: 'alumna.alta', entity: 'alumna', entityId: studentId, summary: 'Dio de alta a Lucía Gómez' });
  });
  it('el doble envío (mismo `altaId`) devuelve la misma alumna y no escribe otra vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    const datos = datosSchema.parse(LUCIA);
    const [x, y] = await Promise.all([darDeAlta(db, recepcion, { altaId, datos }, NOW), darDeAlta(db, recepcion, { altaId, datos }, NOW)]);
    expect(y.studentId).toBe(x.studentId);
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });
  it('el mismo `altaId` con otro correo no devuelve a la alumna que ya existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    await darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse(LUCIA) }, NOW);
    await expect(darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse({ ...LUCIA, email: 'otra@correo.mx' }) }, NOW)).rejects.toThrow(ALTA_REPETIDA);
    expect(await db.select().from(student)).toHaveLength(1);
  });
  it('si el correo ya es de otra alumna, no guarda nada y lo dice con su código', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await darDeAlta(db, recepcion, { altaId: randomUUID(), datos: datosSchema.parse(LUCIA) }, NOW);
    await expect(darDeAlta(db, recepcion, { altaId: randomUUID(), datos: datosSchema.parse({ ...LUCIA, email: 'LUCIA@correo.mx' }) }, NOW)).rejects.toMatchObject({
      message: CORREO_EXISTE, field: 'email', code: 'correo_existe',
    });
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await alumnaPorCorreo(db, recepcion, 'lucia@correo.mx')).toMatchObject({ name: 'Lucía' });
  });
  it('la coach no da de alta', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(darDeAlta(db, coach, { altaId: randomUUID(), datos: datosSchema.parse(LUCIA) }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('corregir sus datos', () => {
  it('cambia nombre y celular; el correo, en minúsculas, sin verificar y avisándole al de antes', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ emailVerified: true }).where(eq(student.id, ana));
    const [antes] = await db.select().from(student).where(eq(student.id, ana));
    // Tal cual, sin pasar por el esquema: el servicio también lo limpia.
    await corregirDatos(db, recepcion, { studentId: ana, lastName: 'Ruiz', email: ' ANA@nuevo.mx ' }, NOW);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s).toMatchObject({ lastName: 'Ruiz', email: 'ana@nuevo.mx', emailVerified: false, updatedAt: NOW });
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe(antes.email);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.datos', summary: 'Corrigió los datos de Ana Ruiz: apellido y correo' });
  });
  it('sin cambios no escribe; correo de otra: «Ese correo ya es de otra alumna.»; alumna que no existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    const [b] = await db.select().from(student).where(eq(student.id, bea));
    await expect(corregirDatos(db, recepcion, { studentId: ana, email: b.email }, NOW)).rejects.toMatchObject({ code: 'correo_existe' });
    await expect(corregirDatos(db, recepcion, { studentId: ana, email: ` ${b.email.toUpperCase()} ` }, NOW)).rejects.toMatchObject({ code: 'correo_existe' });
    await expect(corregirDatos(db, recepcion, { studentId: ana }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(corregirDatos(db, recepcion, { studentId: 'nadie', name: 'X' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-alumna-datos.test.ts`
Expected: FAIL (el módulo no existe).

- [ ] **Step 3: El código de error.** En `src/lib/errors.ts`: `export type ErrorCode = 'conflict' | 'ya_es_tarde' | 'correo_existe';`.

- [ ] **Step 4: `alumna-datos.ts`**

```ts
// src/lib/equipo/alumna-datos.ts
import { randomInt } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { student } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { sendEmail } from '@/lib/email';
import { emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { errorSummary } from '@/lib/alumna/safe-log';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';

/*
 * Alta por el equipo y corregir los datos de una alumna (D-36, 5; D-38, 4 y 5). Mismo formato que la app de la alumna:
 * nombre y apellido de 1 a 60 letras, el celular con su lada ("+52 998 214 5530", `normalizePhone`) y el correo en
 * minúsculas (Better Auth la busca así al entrar con su código). Fecha de nacimiento, términos y salud los contesta ella.
 */

const sinNulo = (v: string) => !v.includes('\u0000');
const nombre = (vacio: string) =>
  z.string({ error: 'Revisa los datos.' }).refine(sinNulo, 'Revisa los datos.').trim().min(1, vacio).max(60, 'Es muy largo. Usa hasta 60 letras.');
const celular = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .min(1, 'Escribe su celular.')
  .transform((v, ctx) => {
    const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Revisa el celular: le faltan o le sobran números.' });
      return z.NEVER;
    }
    return phone.display;
  });
const correo = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .toLowerCase()
  .min(1, 'Escribe su correo.')
  .max(254, 'Revisa el correo.')
  .pipe(z.email('Revisa el correo.'));

export const datosSchema = z.object({ name: nombre('Escribe su nombre.'), lastName: nombre('Escribe su apellido.'), phone: celular, email: correo });
export type DatosAlumna = z.output<typeof datosSchema>;
export const datosCambioSchema = datosSchema.partial();

export const CORREO_EXISTE = 'Ese correo ya es de otra alumna.';
export const NO_ALUMNA = 'No encontramos a esa alumna.';

/** «Ese correo ya es de otra alumna.»: la pantalla ofrece abrir su ficha (`alumnaPorCorreo`) y no deja seguir. */
export class CorreoExisteError extends UserFacingError {
  readonly code = 'correo_existe' as const;
  constructor() {
    super(CORREO_EXISTE, 'email');
  }
}

/** Un id como los de Better Auth: 32 letras y números (`STUDENT_ID`). */
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const nuevoIdAlumna = () => Array.from({ length: 32 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
/**
 * El id de la alumna que se da de alta sin paquete sale del `altaId` (uuid) que manda la pantalla, sin guiones: 32 letras y
 * números, como los de Better Auth. Así, si el mismo alta llega dos veces (doble clic), la segunda encuentra a la alumna por
 * su id y la devuelve, sin columna nueva en `student` (C3).
 */
export const idDeAlta = (altaId: string) => altaId.replaceAll('-', '').toLowerCase();

const nombreCompleto = (d: { name: string; lastName: string }) => `${d.name} ${d.lastName}`.trim();

/**
 * Crea a la alumna dentro de una transacción ya abierta (alta, alta con paquete y «Llegó sin reserva»). Sin verificar
 * su correo: lo verifica ella al entrar con su código. Exige «Dar de alta».
 */
export async function crearAlumnaEnTx(tx: Tx, e: Equipo, datos: DatosAlumna, now: Date, id: string = nuevoIdAlumna()): Promise<string> {
  puede(e, 'alumnas.alta');
  // El esquema ya lo limpia; el servicio también, por si lo llaman sin pasar por él (C5).
  const email = datos.email.trim().toLowerCase();
  const [ya] = await tx.select({ id: student.id }).from(student).where(eq(student.email, email));
  if (ya) throw new CorreoExisteError();
  try {
    // La hora del servicio, no la de la base: el filtro «Nuevas» y `test:e2e:hora` leen `createdAt` (C2).
    await tx.insert(student).values({ id, ...datos, email, emailVerified: false, createdAt: now, updatedAt: now });
  } catch (err) {
    // Dos altas con el mismo correo a la vez: la segunda choca con el índice único.
    if (isUniqueViolation(err)) throw new CorreoExisteError();
    throw err;
  }
  await logAudit(tx, { actorId: e.id, action: 'alumna.alta', entity: 'alumna', entityId: id, summary: `Dio de alta a ${nombreCompleto(datos)}` });
  return id;
}

/**
 * «Alumna nueva» sin paquete («Sin paquete por ahora»). Con paquete, la llama `darDeAltaConPaquete` (tarea 5). El mismo
 * `altaId` dos veces devuelve la alumna ya creada, sin volver a escribir (C3). Solo cuenta como el mismo envío si la
 * alumna con ese id tiene **el mismo correo** (decidido por el usuario el 2026-12-07): si no, `ALTA_REPETIDA` y no se
 * devuelve nada de ella, para que un id ajeno nunca abra los datos de otra alumna.
 */
export const ALTA_REPETIDA = 'No pudimos dar de alta a esta alumna. Vuelve a abrir «Alumna nueva».';

export async function darDeAlta(db: Db, e: Equipo, input: { altaId: string; datos: DatosAlumna }, now: Date): Promise<{ studentId: string }> {
  puede(e, 'alumnas.alta');
  const id = idDeAlta(input.altaId);
  if (!isStudentId(id)) throw new UserFacingError('Revisa los datos.');
  const email = input.datos.email.trim().toLowerCase();
  /** `true` si ya existe con ese correo (mismo envío); lanza si existe con otro correo; `false` si no existe. */
  const yaCreada = async () => {
    const [s] = await db.select({ email: student.email }).from(student).where(eq(student.id, id));
    if (!s) return false;
    if (s.email !== email) throw new UserFacingError(ALTA_REPETIDA);
    return true;
  };
  if (await yaCreada()) return { studentId: id };
  try {
    return await inBookingTx(db, async (tx) => ({ studentId: await crearAlumnaEnTx(tx, e, input.datos, now, id) }));
  } catch (err) {
    // Las dos llegaron a la vez: la segunda choca con el correo (o con el id) de la primera.
    if (err instanceof CorreoExisteError && (await yaCreada())) return { studentId: id };
    throw err;
  }
}

/** Para «Abrir su ficha» cuando el correo ya existe. Solo alumnas activas; solo con «Ver las alumnas». */
export async function alumnaPorCorreo(db: DbOrTx, e: Equipo, email: string) {
  puede(e, 'alumnas.ver');
  const [s] = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName })
    .from(student)
    .where(and(eq(student.email, email.trim().toLowerCase()), eq(student.active, true)));
  return s ?? null;
}

const CAMPOS = { name: 'nombre', lastName: 'apellido', phone: 'celular', email: 'correo' } as const;
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/**
 * Corrige nombre, apellido, celular o correo (`alumnas.datos`). Si cambia el correo, cambia con qué correo entra ella y se
 * le avisa al de antes, como cuando lo cambia ella (decisión 5). El correo sale después de guardar.
 */
export async function corregirDatos(db: Db, e: Equipo, input: { studentId: string } & Partial<DatosAlumna>, now: Date): Promise<void> {
  puede(e, 'alumnas.datos');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const { studentId, ...cambios } = input;
  // El esquema ya lo limpia; el servicio también (C5).
  if (cambios.email !== undefined) cambios.email = cambios.email.trim().toLowerCase();
  const avisar = await inBookingTx(db, async (tx) => {
    const [s] = await tx.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true))).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    const cambia = (Object.keys(CAMPOS) as (keyof typeof CAMPOS)[]).filter((k) => cambios[k] !== undefined && cambios[k] !== s[k]);
    if (cambia.length === 0) throw new UserFacingError('No cambiaste nada.');
    if (cambia.includes('email')) {
      const [otra] = await tx.select({ id: student.id }).from(student).where(and(eq(student.email, cambios.email!), ne(student.id, studentId)));
      if (otra) throw new CorreoExisteError();
    }
    const set = Object.fromEntries(cambia.map((k) => [k, cambios[k]]));
    // Correo nuevo, sin verificar: lo verifica ella al entrar con su código (C5). La hora es la del servicio (C2).
    if (cambia.includes('email')) Object.assign(set, { emailVerified: false });
    try {
      await tx.update(student).set({ ...set, updatedAt: now }).where(eq(student.id, studentId));
    } catch (err) {
      if (isUniqueViolation(err)) throw new CorreoExisteError();
      throw err;
    }
    const despues = { name: cambios.name ?? s.name, lastName: cambios.lastName ?? s.lastName };
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.datos', entity: 'alumna', entityId: studentId,
      summary: `Corrigió los datos de ${nombreCompleto(despues)}: ${lista(cambia.map((k) => CAMPOS[k]))}`,
    });
    return cambia.includes('email') ? { email: s.email, name: despues.name } : null;
  });
  if (avisar) await avisarCorreoAnterior(db, avisar);
}

/** Igual que `tellOldEmail` (email-change.ts): si el correo no sale, no se deshace el cambio; se anota sin el correo. */
async function avisarCorreoAnterior(db: Db, who: { email: string; name: string }) {
  try {
    const footer = await loadEmailFooter(db);
    await sendEmail({ to: who.email, ...emailChangedEmail({ name: who.name, donde: 'app', footer, assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error('[correo] no salió el aviso de correo cambiado de una alumna (panel)', errorSummary(err));
  }
}
```

Es el mismo cuerpo que `tellOldEmail` (`email-change.ts:101`). Si es más limpio, exportar de `email-change.ts` una función `avisarCambioDeCorreo(db, who)` con el cuerpo de `tellOldEmail` y llamarla desde los dos lados (sin cambiar lo que hace para la alumna).

- [ ] **Step 5: Que entre con su código.** En `tests/alumna-auth.test.ts`, dentro de `describe('entrar con un código', …)`, sumar (usa sus `askCode` y `enter`, y su `db`):

```ts
  it('una alumna que dio de alta el equipo (sin verificar) entra con su código y queda verificada', async () => {
    // `student` y `eq` ya están importados arriba en este archivo (renglones 5 y 8).
    const { nuevoIdAlumna } = await import('@/lib/equipo/alumna-datos');
    const id = nuevoIdAlumna();
    await db.insert(student).values({ id, name: 'Lucía', lastName: 'Gómez', email: 'lucia@correo.mx', phone: '+52 998 214 5530', emailVerified: false });
    await enter('lucia@correo.mx'); // falla si no entra
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.emailVerified).toBe(true);
    // No se creó otra alumna con el mismo correo.
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
  });
```

Si Better Auth **no** deja entrar o no la marca verificada, parar y avisar: la decisión 4 cambia a guardar `emailVerified: true`.

- [ ] **Step 6: Correr las pruebas**

Run: `P test tests/equipo-alumna-datos.test.ts tests/alumna-auth.test.ts`
Expected: PASS.

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/errors.ts src/lib/equipo/alumna-datos.ts tests/equipo-alumna-datos.test.ts tests/alumna-auth.test.ts
git commit -m "Panel: alta de una alumna por el equipo con celular internacional y corregir sus datos"
```

---

### Tarea 5: Vender un paquete

**Files:**
- Create: `src/lib/equipo/ventas.ts`
- Test: `tests/equipo-ventas.test.ts` (nuevo)

Una venta puede pagarse con una, dos o tres formas (efectivo, tarjeta, transferencia), una línea por forma; la suma tiene que ser exactamente el precio del paquete, que pone el servidor (decidido por el usuario el 2026-12-07, pregunta 6). Cortesía: sin pagos, a $0, solo con su permiso. La pantalla manda un `ventaId` (uuid) que se guarda como `package_sale.id`: si la misma venta llega dos veces (doble clic), la segunda devuelve la primera y no crea otro paquete (C3). Solo cuenta como «la misma» si coincide todo: la alumna (o el correo, si es alta), el paquete, la cortesía y cada pago (forma y monto); si no, `VENTA_REPETIDA` y no se enseña nada de la venta que ya existe (revisión en xhigh, 2).

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-ventas.test.ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, creditMovement, packageSale, packageSalePayment, packageType, student, studentPackage } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { PAGOS_NO_SUMAN, PAGOS_REPETIDOS, PRECIO_CAMBIO, VENTA_REPETIDA, darDeAltaConPaquete, pagoSchema, venderPaquete } from '@/lib/equipo/ventas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { grantPackage } from '@/lib/booking/packages';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
/** Todo en una sola forma de pago, por el precio que enseñó la pantalla. */
const en = (method: 'efectivo' | 'tarjeta' | 'transferencia', cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method, amountCents: cents }] });
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
});

describe('vender un paquete', () => {
  it('Recepción vende 12 clases en efectivo: el paquete, su venta con su pago, la hora del servicio y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', pago: en('efectivo', 210000) }, NOW);
    expect(r).toMatchObject({ ventaId, studentId: ana, totalCents: 210000, cortesia: false, pagos: [{ method: 'efectivo', amountCents: 210000 }], name: '12 clases', classes: 12 });
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    expect(p).toMatchObject({ origin: 'recepcion', createdBy: recepcion.id });
    expect(await db.select().from(packageSale)).toMatchObject([
      { id: ventaId, packageId: r.packageId, studentId: ana, totalCents: 210000, listPriceCents: 210000, cortesia: false, soldBy: recepcion.id, createdAt: NOW },
    ]);
    expect(await db.select().from(packageSalePayment)).toMatchObject([{ saleId: ventaId, method: 'efectivo', amountCents: 210000, createdAt: NOW }]);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.vender', entity: 'alumna', entityId: ana, summary: 'Le vendió 12 clases a Ana Pérez · $2,100 en efectivo' });
  });
  it('pago mixto: efectivo y tarjeta, una línea por forma', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const pago = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'tarjeta' as const, amountCents: 110000 }] };
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago }, NOW);
    expect(r.totalCents).toBe(210000);
    expect((await db.select().from(packageSalePayment)).map((x) => [x.method, x.amountCents]).sort()).toEqual([['efectivo', 100000], ['tarjeta', 110000]]);
    expect((await db.select().from(auditLog))[0].summary).toBe('Le vendió 12 clases a Ana Pérez · $2,100: $1,000 en efectivo y $1,100 con tarjeta');
  });
  it('si los pagos no suman el precio o repiten forma, no guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const corto = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'tarjeta' as const, amountCents: 100000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: corto }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
    const repetido = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'efectivo' as const, amountCents: 110000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: repetido }, NOW)).rejects.toThrow(PAGOS_REPETIDOS);
    expect(pagoSchema.safeParse(repetido).success).toBe(false);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('si el precio cambió mientras se cobraba, no guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: en('tarjeta', 200000) }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
  it('cortesía: solo con su permiso, a $0, sin pagos y con el precio de lista', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago: { cortesia: true } }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    const r = await venderPaquete(db, gerencia, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago: { cortesia: true } }, NOW);
    expect(r).toMatchObject({ totalCents: 0, cortesia: true, pagos: [] });
    expect(await db.select().from(packageSale)).toMatchObject([{ totalCents: 0, listPriceCents: 60000, cortesia: true }]);
    expect(await db.select().from(packageSalePayment)).toEqual([]);
    expect((await db.select().from(auditLog))[0].summary).toBe('Le dio 3 clases de cortesía a Ana Pérez');
  });
  it('el doble envío con el mismo `ventaId`: una sola venta y un solo paquete', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: en('efectivo', 210000) };
    const [x, y] = await Promise.all([venderPaquete(db, recepcion, input, NOW), venderPaquete(db, recepcion, input, NOW)]);
    expect(y.packageId).toBe(x.packageId);
    const z = await venderPaquete(db, recepcion, input, NOW);
    expect(z.packageId).toBe(x.packageId);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(packageSalePayment)).toHaveLength(1);
  });
  it('el mismo `ventaId` con otro paquete, otros pagos u otra alumna: VENTA_REPETIDA, sin enseñar la que ya existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', pago: en('efectivo', 210000) }, NOW);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '3', pago: en('efectivo', 60000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    const mixto = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 10000 }, { method: 'tarjeta' as const, amountCents: 200000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', pago: mixto }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', pago: en('tarjeta', 210000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    const bea = await makeStudent(db, 'Bea');
    await expect(venderPaquete(db, recepcion, { studentId: bea, ventaId, typeKey: '12', pago: en('efectivo', 210000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
  });
  it('sin «Vender un paquete» no vende; un paquete oculto no se vende; la clase muestra, una vez', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(venderPaquete(db, coach, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: en('efectivo', 210000) }, NOW)).rejects.toThrow(SIN_PERMISO);
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago: en('efectivo', 60000) }, NOW)).rejects.toThrow('Ese paquete ya no se vende.');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: 'muestra', pago: en('efectivo', 15000) }, NOW);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: 'muestra', pago: en('efectivo', 15000) }, NOW)).rejects.toThrow('La clase muestra es una sola vez.');
  });
  it('con uno vigente, el nuevo espera en fila', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago: en('transferencia', 60000) }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    expect(p.followsId).not.toBeNull();
  });
});

describe('alumna nueva con paquete', () => {
  it('alta y venta juntas; si la venta falla, tampoco queda la alumna; el doble envío no crea otra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const datos = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' });
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { ventaId: randomUUID(), typeKey: '12', pago: en('efectivo', 1) } }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    const paquete = { ventaId: randomUUID(), typeKey: '12', pago: en('efectivo', 210000) };
    const r = await darDeAltaConPaquete(db, recepcion, { datos, paquete }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.studentId, r.studentId))).toHaveLength(1);
    // La misma venta otra vez: devuelve la de antes, no dice «Ese correo ya es de otra alumna.».
    expect((await darDeAltaConPaquete(db, recepcion, { datos, paquete }, NOW)).studentId).toBe(r.studentId);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    // El mismo `ventaId` con otro correo u otro paquete no devuelve la venta de Lucía.
    const otra = datosSchema.parse({ name: 'Marta', lastName: 'Ruiz', phone: '9982145539', email: 'marta@correo.mx' });
    await expect(darDeAltaConPaquete(db, recepcion, { datos: otra, paquete }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { ...paquete, typeKey: '3', pago: en('efectivo', 60000) } }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(student).where(eq(student.email, 'marta@correo.mx'))).toEqual([]);
    expect(await db.select().from(packageSale)).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-ventas.test.ts`
Expected: FAIL.

- [ ] **Step 3: `ventas.ts`**

```ts
// src/lib/equipo/ventas.ts
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { PAY_METHODS, packageSale, packageSalePayment, packageType, student, studentPackage, type PayMethod } from '@/db/schema';
// (packageType y student también se leen en `ventaHecha`, para comparar el paquete y el correo.)
import { formatMXN } from '@/lib/alumna/precios';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackageTx } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';

/*
 * «Vender paquete» y el paso «¿Cómo paga?» (D-38). El equipo cobra por fuera, como siempre; aquí queda anotado quién
 * vendió, cuánto, a qué precio de lista y cómo (`package_sale` y sus líneas en `package_sale_payment`). Se puede pagar con
 * varias formas a la vez, una línea por forma, y la suma tiene que ser el precio (decidido por el usuario el 2026-12-07,
 * pregunta 6). El precio lo pone el servidor; la pantalla manda el que enseñó (`precioVisto`) para no anotar otro.
 * Cortesía: solo con su permiso, a $0 y sin pagos. La pantalla manda `ventaId`: la misma venta dos veces devuelve la
 * primera (C3). Recibo, corte del día, devolver dinero y deshacer una venta: 3c (decisión 6).
 */

/** Cómo lo dice un renglón: «$2,100 en efectivo». */
export const FORMA_TEXTO: Record<PayMethod, string> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' };

const unPago = z.object({ method: z.enum(PAY_METHODS, { error: 'Elige cómo paga.' }), amountCents: z.number().int().positive().max(10_000_000) });
export const pagoSchema = z.discriminatedUnion('cortesia', [
  z.object({
    cortesia: z.literal(false),
    precioVisto: z.number().int().min(0).max(10_000_000),
    pagos: z
      .array(unPago)
      .min(1, 'Elige cómo paga.')
      .max(PAY_METHODS.length)
      .refine((ps) => new Set(ps.map((p) => p.method)).size === ps.length, 'Cada forma de pago va una sola vez.'),
  }),
  z.object({ cortesia: z.literal(true) }),
]);
export type Pago = z.output<typeof pagoSchema>;
export const paqueteSchema = z.object({ ventaId: z.guid(), typeKey: z.string().min(1).max(40), pago: pagoSchema });
export type PaqueteAVender = z.output<typeof paqueteSchema>;

export const PRECIO_CAMBIO = 'El precio de ese paquete cambió. Revísalo antes de cobrar.';
export const PAGOS_NO_SUMAN = 'Los pagos no suman el precio del paquete.';
export const PAGOS_REPETIDOS = 'Cada forma de pago va una sola vez.';
/** El mismo `ventaId` llegó con otra venta (otra alumna, otro paquete u otros pagos): no se guarda ni se enseña la que existe. */
export const VENTA_REPETIDA = 'No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».';

/** Lo que se lleva, como lo dicen la bitácora y «Lo que ha pasado»: «12 clases»; si no cuenta clases o es la muestra, su nombre. */
export const loQueSeLleva = (p: { name: string; classes: number | null; isTrial?: boolean }) =>
  p.classes !== null && !p.isTrial ? `${p.classes} ${p.classes === 1 ? 'clase' : 'clases'}` : p.name;

const yLista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
type LineaDePago = { method: PayMethod; amountCents: number };
/** «$2,100 en efectivo» o, con varias formas, «$2,100: $1,000 en efectivo y $1,100 con tarjeta». */
export const comoPago = (totalCents: number, pagos: LineaDePago[]) =>
  pagos.length === 1
    ? `${formatMXN(totalCents)} ${FORMA_TEXTO[pagos[0].method]}`
    : `${formatMXN(totalCents)}: ${yLista(pagos.map((p) => `${formatMXN(p.amountCents)} ${FORMA_TEXTO[p.method]}`))}`;

export type Venta = {
  ventaId: string; studentId: string; packageId: string; name: string; classes: number | null;
  totalCents: number; cortesia: boolean; pagos: LineaDePago[];
};

/** Lo que se espera de la venta repetida: la alumna (o, en un alta, el correo), el paquete y cómo paga. */
export type VentaEsperada = { alumna: { studentId: string } | { email: string }; typeKey: string; pago: Pago };
const clavePagos = (ps: LineaDePago[]) => ps.map((p) => `${p.method}:${p.amountCents}`).sort().join(',');

/**
 * La venta ya guardada con ese id (doble clic, o la respuesta se perdió), o null. Solo se devuelve si es la misma venta:
 * la misma alumna (o el mismo correo, si fue un alta), el mismo paquete, la misma cortesía y los mismos pagos (forma y
 * monto). Si no, `VENTA_REPETIDA`, sin nada de la otra (revisión en xhigh, 2).
 */
export async function ventaHecha(db: DbOrTx, ventaId: string, esperada: VentaEsperada): Promise<Venta | null> {
  const [v] = await db
    .select({ s: packageSale, name: studentPackage.name, classes: studentPackage.classes, typeKey: packageType.key, email: student.email })
    .from(packageSale)
    .innerJoin(studentPackage, eq(studentPackage.id, packageSale.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .innerJoin(student, eq(student.id, packageSale.studentId))
    .where(eq(packageSale.id, ventaId));
  if (!v) return null;
  const pagos = await db
    .select({ method: packageSalePayment.method, amountCents: packageSalePayment.amountCents })
    .from(packageSalePayment)
    .where(eq(packageSalePayment.saleId, ventaId))
    .orderBy(asc(packageSalePayment.method));
  const misma =
    ('studentId' in esperada.alumna ? v.s.studentId === esperada.alumna.studentId : v.email === esperada.alumna.email.trim().toLowerCase()) &&
    v.typeKey === esperada.typeKey &&
    v.s.cortesia === esperada.pago.cortesia &&
    clavePagos(pagos) === clavePagos(esperada.pago.cortesia ? [] : esperada.pago.pagos);
  if (!misma) throw new UserFacingError(VENTA_REPETIDA);
  return { ventaId, studentId: v.s.studentId, packageId: v.s.packageId, name: v.name, classes: v.classes, totalCents: v.s.totalCents, cortesia: v.s.cortesia, pagos };
}

/**
 * Vende dentro de una transacción ya abierta (alta con paquete, «Llegó sin reserva»). **Bloquea a la alumna** (en
 * `grantPackageTx`): quien la use junto con una clase tiene que bloquear la clase antes, para no invertir el orden de los
 * candados (clase, luego alumna). No revisa `ventaId` repetido: lo hacen las funciones de afuera, antes y después de la
 * transacción; si dos llegan a la vez, la segunda choca con la llave de `package_sale` y se deshace entera.
 */
export async function venderEnTx(tx: Tx, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date): Promise<Venta> {
  const pago = input.pago;
  const actor = puede(e, pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isUuid(input.ventaId)) throw new UserFacingError('Revisa los datos.');
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  if (!type || !type.visible) throw new UserFacingError('Ese paquete ya no se vende.');
  const pagos: LineaDePago[] = pago.cortesia ? [] : pago.pagos.map((p) => ({ method: p.method, amountCents: p.amountCents }));
  if (!pago.cortesia) {
    if (pago.precioVisto !== type.priceCents) throw new UserFacingError(PRECIO_CAMBIO);
    // El esquema ya lo revisa; el servicio también, por si lo llaman sin pasar por él.
    if (pagos.length === 0 || pagos.length > PAY_METHODS.length || new Set(pagos.map((p) => p.method)).size !== pagos.length) throw new UserFacingError(PAGOS_REPETIDOS);
    if (pagos.some((p) => !Number.isInteger(p.amountCents) || p.amountCents <= 0)) throw new UserFacingError(PAGOS_NO_SUMAN);
    if (pagos.reduce((s, p) => s + p.amountCents, 0) !== type.priceCents) throw new UserFacingError(PAGOS_NO_SUMAN);
  }
  const pkg = await grantPackageTx(tx, actor, { studentId: input.studentId, typeKey: input.typeKey }, now);
  const totalCents = pago.cortesia ? 0 : type.priceCents;
  await tx.insert(packageSale).values({
    id: input.ventaId, packageId: pkg.id, studentId: input.studentId, totalCents, listPriceCents: type.priceCents,
    cortesia: pago.cortesia, soldBy: e.id, createdAt: now,
  });
  if (pagos.length > 0) await tx.insert(packageSalePayment).values(pagos.map((p) => ({ saleId: input.ventaId, ...p, createdAt: now })));
  const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, input.studentId));
  const quien = `${s.name} ${s.lastName}`.trim();
  const que = loQueSeLleva(pkg);
  await logAudit(tx, {
    actorId: e.id, action: 'alumna.vender', entity: 'alumna', entityId: input.studentId,
    summary: pago.cortesia ? `Le dio ${que} de cortesía a ${quien}` : `Le vendió ${que} a ${quien} · ${comoPago(totalCents, pagos)}`,
  });
  return { ventaId: input.ventaId, studentId: input.studentId, packageId: pkg.id, name: pkg.name, classes: pkg.classes, totalCents, cortesia: pago.cortesia, pagos };
}

/**
 * Corre `hacer` y, si el `ventaId` ya estaba guardado (antes, o porque la otra llegó a la vez y ganó), devuelve esa venta,
 * solo si es la misma (`esperada`; si no, `VENTA_REPETIDA`). La usan las tres entradas que venden: vender, alta con
 * paquete y «Llegó sin reserva».
 */
export async function unaSolaVez<T>(db: Db, ventaId: string, esperada: VentaEsperada, ya: (v: Venta) => Promise<T> | T, hacer: () => Promise<T>): Promise<T> {
  if (!isUuid(ventaId)) throw new UserFacingError('Revisa los datos.');
  const previa = await ventaHecha(db, ventaId, esperada);
  if (previa) return ya(previa);
  try {
    return await hacer();
  } catch (err) {
    const otra = await ventaHecha(db, ventaId, esperada);
    if (otra) return ya(otra);
    throw err;
  }
}

export async function venderPaquete(db: Db, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date): Promise<Venta> {
  puede(e, input.pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const esperada = { alumna: { studentId: input.studentId }, typeKey: input.typeKey, pago: input.pago };
  return unaSolaVez(db, input.ventaId, esperada, (v) => v, () =>
    inBookingTx(db, async (tx) => {
      try {
        return await venderEnTx(tx, e, input, now);
      } catch (err) {
        // `lockStudent` le habla a la alumna («No encontramos tu cuenta.»).
        if (err instanceof UserFacingError && err.message === 'No encontramos tu cuenta.') throw new UserFacingError(NO_ALUMNA);
        throw err;
      }
    }),
  );
}

/** «Alumna nueva» con «con qué empieza» y «cómo paga» (D-38, 4): todo al último botón, en una transacción. */
export async function darDeAltaConPaquete(db: Db, e: Equipo, input: { datos: DatosAlumna; paquete: PaqueteAVender }, now: Date): Promise<Venta> {
  puede(e, 'alumnas.alta');
  // Si el mismo envío llega dos veces, la segunda devuelve la venta (y la alumna) de la primera, sin «Ese correo ya es de otra alumna.».
  // Una alta todavía no tiene id: se compara el correo.
  const esperada = { alumna: { email: input.datos.email }, typeKey: input.paquete.typeKey, pago: input.paquete.pago };
  return unaSolaVez(db, input.paquete.ventaId, esperada, (v) => v, () =>
    inBookingTx(db, async (tx) => {
      const studentId = await crearAlumnaEnTx(tx, e, input.datos, now);
      return venderEnTx(tx, e, { studentId, ...input.paquete }, now);
    }),
  );
}
```

Un paquete con precio $0 que no sea cortesía no se puede vender (los pagos piden monto positivo y la tabla exige `cortesia = (total = 0)`): hoy ninguno cuesta $0; si el estudio crea uno, se da como cortesía o se le pone precio.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-ventas.test.ts`
Expected: PASS. Si `formatMXN(210000)` no da `$2,100` en el Node de pruebas (ICU), parar y avisar.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/ventas.ts tests/equipo-ventas.test.ts
git commit -m "Panel: vender un paquete con «¿Cómo paga?» en una o varias formas, cortesía solo con su permiso y alumna nueva con paquete"
```

---

### Tarea 6: Llegó sin reserva (y reservarle a una alumna sin clases)

**Files:**
- Create: `src/lib/equipo/llegada.ts`
- Test: `tests/equipo-llegada.test.ts` (nuevo)

Un solo servicio para los dos caminos que terminan en una reserva con venta o alta: «Llegó sin reserva» (`llegada: true`, clase de hoy no cerrada, hasta que termina; decidido por el usuario el 2026-12-07, pregunta 3) y «ya es alumna y no tiene clases» dentro de «Reservar por una alumna» (`llegada: false`, la ventana de siempre). Con `llegada: true` no se le manda a la alumna el aviso de «reserva hecha» ni el de «pocas clases»: ya está en el estudio (decidido por el usuario el 2026-12-07, pregunta 7). Con venta, el `ventaId` hace que el doble envío devuelva la primera llegada (C3).

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-llegada.test.ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, packageSale, student, studentNotification, studentPackage } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
const HOY = '2026-11-25';
const YA_EMPEZO = at(HOY, '08:10');
/** 12 clases en efectivo, con un `ventaId` nuevo cada vez. */
const doce = () => ({ ventaId: randomUUID(), typeKey: '12', pago: { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] } });
const LUCIA = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' });
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, HOY, '08:00');
});

describe('llegó sin reserva', () => {
  it('nueva: alta, paquete y lugar en una sola vez, con la clase ya empezada, y sin avisos a la alumna', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true }, YA_EMPEZO);
    const [b] = await db.select().from(booking).where(eq(booking.id, r.bookingId));
    expect(b).toMatchObject({ studentId: r.studentId, status: 'reservada', attendance: null });
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect((await db.select().from(auditLog)).map((a) => a.action).sort()).toEqual(['alumna.alta', 'alumna.vender', 'reserva.reservar']);
    // Pregunta 7: ni «reserva hecha» ni «pocas clases».
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, r.studentId))).toEqual([]);
  });
  it('el doble envío (mismo `ventaId`) devuelve la primera llegada: una alumna, una venta, un paquete y un lugar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true };
    const [x, y] = await Promise.all([recibirAlumna(db, recepcion, input, YA_EMPEZO), recibirAlumna(db, recepcion, input, YA_EMPEZO)]);
    expect(y).toMatchObject({ studentId: x.studentId, bookingId: x.bookingId, packageId: x.packageId });
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select().from(booking).where(eq(booking.studentId, x.studentId))).toHaveLength(1);
  });
  it('ya es alumna y le quedan clases: solo el lugar; si ya tiene lugar, se lo dice al equipo en tercera persona', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO);
    expect(r.studentId).toBe(ana);
    expect(r.packageId).toBeDefined();
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO)).rejects.toThrow('Ya tiene lugar en esta clase.');
  });
  it('si el lugar ya no está, no se guarda nada: ni la alumna ni la venta', async () => {
    await fillClass(db, cls, at('2026-11-23', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow();
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('sin paquete y sin clases: «No le quedan clases para este día.»; ya terminó o el reloj ya la cerró: «Esta clase ya terminó.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO)).rejects.toThrow('No le quedan clases para este día.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: doce(), llegada: true }, at(HOY, '09:00'))).rejects.toThrow('Esta clase ya terminó.');
    // C1: el reloj la cerró entre el `now` de la acción y la transacción.
    await db.update(classSession).set({ closedAt: at(HOY, '08:05') }).where(eq(classSession.id, cls));
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow('Esta clase ya terminó.');
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('llegada solo en una clase de hoy; sin llegada, la ventana de siempre (y con sus avisos)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const manana = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow('Esa clase no es de hoy.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: doce(), llegada: false }, YA_EMPEZO)).rejects.toThrow('Esta clase ya empezó.');
    const r = await recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: doce(), llegada: false }, YA_EMPEZO);
    expect(r.bookingId).toBeDefined();
    expect((await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana))).length).toBeGreaterThan(0);
  });
  it('permisos: la coach no; sin «Dar de alta» no hay nueva; una clase que no ve no existe', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(recibirAlumna(db, coach, { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const soloReservar = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'paquetes.vender'] });
    await expect(recibirAlumna(db, soloReservar, { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const sinVer = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] });
    await expect(recibirAlumna(db, sinVer, { classId: cls, alumna: { nueva: LUCIA }, paquete: doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(NO_ENCONTRADA);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-llegada.test.ts`
Expected: FAIL.

- [ ] **Step 3: Exportar lo que hace falta de `reservas.ts`.** En `src/lib/equipo/reservas.ts`, exportar `cuando` y `nombreDe` (hoy privadas) sin cambiarlas: `export const cuando = …`, `export async function nombreDe(…)`.

- [ ] **Step 4: `llegada.ts`**

```ts
// src/lib/equipo/llegada.ts
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, reformer } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { bookTx } from '@/lib/booking/book';
import { CancelChangedError } from '@/lib/booking/cancel';
import { HOLDING, inBookingTx, lockClass } from '@/lib/booking/core';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';
import { cuando, nombreDe, paraEquipo } from './reservas';
import { unaSolaVez, venderEnTx, type PaqueteAVender, type Venta } from './ventas';

export type Recibir = {
  classId: string;
  reformerId?: string;
  alumna: { studentId: string } | { nueva: DatosAlumna };
  paquete?: PaqueteAVender;
  /** «Llegó sin reserva»: clase de hoy no cerrada, hasta que termina (decisión 3). Sin esto, la ventana de siempre. */
  llegada: boolean;
};
export type Recibida = { studentId: string; bookingId: string; reformerNumber: number; packageId: string; venta: Venta | null };

/**
 * «Llegó sin reserva» (D-38, 6) y reservarle a una alumna sin clases: quién es, con qué entra, en qué lugar y cómo paga,
 * guardado todo al final en una transacción (D-38, 7). Orden de candados: la clase primero, luego la alumna (la regla de
 * siempre; `venderEnTx` bloquea a la alumna). Si algo falla (el lugar se tomó, ya terminó), no queda ni la alumna nueva
 * ni la venta. Con `llegada`, sin avisos a la alumna (`avisar: false`, pregunta 7). `settleDueOffers` corre antes de
 * revisar que quien actúa ve la clase, igual que en el bloque 1: solo resuelve ofertas vencidas y no hace daño.
 */
export async function recibirAlumna(db: Db, e: Equipo, input: Recibir, now: Date): Promise<Recibida> {
  const actor = puede(e, 'reservas.alumnas');
  if ('nueva' in input.alumna) puede(e, 'alumnas.alta');
  else if (!isStudentId(input.alumna.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (input.paquete) puede(e, input.paquete.pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isUuid(input.classId)) throw new UserFacingError(NO_ENCONTRADA);

  const recibir = async (): Promise<Recibida> => {
    await settleDueOffers(db, input.classId, now);
    try {
      return await inBookingTx(
        db,
        async (tx) => {
          const cls = await lockClass(tx, input.classId);
          if (!acceso(e, cls, now, await getBookingRules(tx)).ver) throw new UserFacingError(NO_ENCONTRADA);
          if (input.llegada && cls.localDate !== studioDate(now)) throw new UserFacingError('Esa clase no es de hoy.');
          const studentId = 'nueva' in input.alumna ? await crearAlumnaEnTx(tx, e, input.alumna.nueva, now) : input.alumna.studentId;
          const venta = input.paquete ? await venderEnTx(tx, e, { studentId, ...input.paquete }, now) : null;
          const r = await bookTx(tx, actor, { studentId, classId: input.classId, reformerId: input.reformerId }, now, { llegada: input.llegada, avisar: !input.llegada });
          const como = input.llegada ? 'Recibió sin reserva a' : 'Reservó a';
          await logAudit(tx, { actorId: e.id, action: 'reserva.reservar', entity: 'reserva', entityId: r.bookingId, summary: `${como} ${await nombreDe(tx, studentId)} en la clase del ${cuando(r.cls)}` });
          return { studentId, bookingId: r.bookingId, reformerNumber: r.reformerNumber, packageId: r.packageId, venta };
        },
        { placeTaken: true },
      );
    } catch (err) {
      // `paraEquipo` también cambia «Ya tienes lugar en esta clase.» por «Ya tiene lugar en esta clase.».
      if (err instanceof UserFacingError && !(err instanceof CancelChangedError)) {
        err.message = err.message === 'No encontramos tu cuenta.' ? NO_ALUMNA : paraEquipo(err.message);
      }
      throw err;
    }
  };
  if (!input.paquete) return recibir();

  // Con venta: si la misma llegada ya se guardó (doble clic), se devuelve esa, con su lugar en esta clase (C3).
  const yaRecibida = async (venta: Venta): Promise<Recibida> => {
    const [b] = await db
      .select({ id: booking.id, packageId: booking.packageId, n: reformer.number })
      .from(booking)
      .innerJoin(reformer, eq(reformer.id, booking.reformerId))
      .where(and(eq(booking.classId, input.classId), eq(booking.studentId, venta.studentId), inArray(booking.status, HOLDING)));
    if (!b) throw new UserFacingError('Revisa los datos.');
    return { studentId: venta.studentId, bookingId: b.id, reformerNumber: b.n, packageId: b.packageId, venta };
  };
  // Lo que se espera de la venta repetida: su id si ya es alumna; el correo si es nueva (revisión en xhigh, 2).
  const esperada = {
    alumna: 'studentId' in input.alumna ? { studentId: input.alumna.studentId } : { email: input.alumna.nueva.email },
    typeKey: input.paquete.typeKey,
    pago: input.paquete.pago,
  };
  return unaSolaVez(db, input.paquete.ventaId, esperada, yaRecibida, recibir);
}
```

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-llegada.test.ts tests/equipo-reservas.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/llegada.ts src/lib/equipo/reservas.ts tests/equipo-llegada.test.ts
git commit -m "Panel: llegó sin reserva y reservarle a una alumna sin clases, con alta, venta y lugar en una sola vez"
```

---

### Tarea 7: Devolverle una clase

**Files:**
- Create: `src/lib/equipo/saldo.ts`
- Create: `src/lib/booking/notas.ts` (la nota `SIN_USAR_VENCIDO`, Step 5b)
- Modify: `src/lib/booking/class-cancel.ts` (cancelar la clase no regresa otra vez una clase ya devuelta, Step 5c), `src/lib/booking/attendance.ts` (corregir la lista no pasa a `tomada` una clase ya devuelta, C8), `tests/helpers/invariantes-reservas.ts` (la invariante 3 cuenta devoluciones y ajustes, C10), `src/lib/alumna/movimientos.ts` y `tests/alumna-movimientos.test.ts` (el renglón amable, Step 5b)
- Test: `tests/equipo-saldo.test.ts` (nuevo; las tareas 8 y 9 le suman casos)

Con el paquete vencido, la alumna queda **exactamente con la clase devuelta** y los días que se le den: las que no usó no regresan (D-37, 3; decidido por el usuario el 2026-12-07, pregunta 5). Para eso, antes del +1 se escribe un `ajuste` de menos lo que le quedaba sin usar.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-saldo.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, studentPackage } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { devolverClase } from '@/lib/equipo/saldo';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { book } from '@/lib/booking/book';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

let db: Db;
let studio: Studio;
let ana: string;
let pkg: string;
let perdida: string;
let clasePerdida: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  clasePerdida = await makeClass(db, studio, '2026-11-25', '08:00');
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: clasePerdida }, DIO)).bookingId;
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
});

describe('devolverle una clase', () => {
  it('Recepción le regresa la clase que faltó, con su motivo; queda el movimiento, el porqué y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg);
    const r = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(r).toMatchObject({ quedan: antes + 1, vence: '2026-12-23', puedeDeshacer: true });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'));
    expect(m).toMatchObject({ delta: 1, bookingId: perdida, actorKind: 'equipo', actorId: recepcion.id, note: 'Se enfermó' });
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg));
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({
      id: r.adjustmentId, kind: 'devolver', reason: 'se_enfermo', classesDelta: 1, vencidasQuitadas: 0, expiresBefore: '2026-12-23', expiresAfter: '2026-12-23',
      movimientosDespues: movimientos.length, filaMovida: false, createdAt: NOW,
    });
    expect((await db.select().from(auditLog))[0].summary).toBe('Le regresó a Ana una clase · Se enfermó');
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('no dos veces; no una que no se perdió; no en el Ilimitado; la coach no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase ya se le devolvió.');
    const c2 = await makeClass(db, studio, '2026-11-27', '08:00');
    const viva = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, NOW)).bookingId;
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: viva, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase no se perdió: no hay nada que devolver.');
    await expect(devolverClase(db, await makeEquipo(db, 'coach'), { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('con el paquete vencido: Recepción no; Gerencia le da días desde hoy y queda exactamente con esa clase', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 7 }, LUEGO)).rejects.toThrow(
      'Su paquete ya venció. Pídele a Gerencia que se la devuelva.',
    );
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro' }, LUEGO)).rejects.toMatchObject({ field: 'dias' });
    expect(await balanceOf(db, pkg)).toBe(11); // 12 menos la que faltó: 11 sin usar
    const r = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 15 }, LUEGO);
    expect(r.vence).toBe('2027-01-20');
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-20');
    // B4: las 11 que no usó no regresan; solo la devuelta.
    expect(await balanceOf(db, pkg)).toBe(1);
    expect(r.quedan).toBe(1);
    const [quitadas] = await db.select().from(creditMovement).where(and(eq(creditMovement.packageId, pkg), eq(creditMovement.reason, 'ajuste')));
    expect(quitadas).toMatchObject({ delta: -11, note: 'Clases sin usar del paquete vencido' });
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 1, vencidasQuitadas: 11 });
    // La 5 (vence a lo más su vigencia y sus pausas) no vale cuando el equipo le da días a propósito.
    expect((await invariantesReservas(db, ana, LUEGO)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });
  it('con el paquete vigente no se dan días', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, NOW)).rejects.toThrow('Su paquete sigue vigente: no hace falta darle días.');
    expect(await db.select().from(packageAdjustment).where(and(eq(packageAdjustment.studentId, ana)))).toEqual([]);
  });
  it('C8: ya devuelta, corregir la lista no la pasa a «tomada»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(classSession).set({ closedAt: at('2026-11-25', '09:00') }).where(eq(classSession.id, clasePerdida));
    await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, NOW);
    await expect(markAttendance(db, { kind: 'equipo', id: recepcion.id }, { bookingId: perdida, mark: 'llego' }, NOW)).rejects.toThrow('Esa clase ya se le devolvió.');
    const [b] = await db.select().from(booking).where(eq(booking.id, perdida));
    expect(b.status).toBe('falta');
  });
});

describe('devolver y luego cancelar la clase (revisión en xhigh, 1)', () => {
  // Una clase de hoy que ya terminó: el estudio todavía la puede cancelar (hasta que acaba el día).
  let hoy: string;
  let faltaHoy: string;
  beforeEach(async () => {
    hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
  });
  it('devolver y luego cancelar la clase: saldo sin doble +1', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg); // 10: perdió dos
    await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'se_enfermo' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, faltaHoy), eq(creditMovement.reason, 'clase_cancelada')))).toEqual([]);
    const [b] = await db.select().from(booking).where(eq(booking.id, faltaHoy));
    expect(b.status).toBe('cancelada');
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('lo mismo con una que canceló tarde', async () => {
    await db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.id, faltaHoy));
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg);
    await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('sin devolución, cancelar la clase le regresa la que faltó como siempre', async () => {
    const antes = await balanceOf(db, pkg);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
});
```

(`makeStudent(db, 'Ana')` deja `lastName` vacío: la bitácora dice solo «Ana».)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL.

- [ ] **Step 3: La invariante 3 cuenta devoluciones y ajustes (C10).** En `tests/helpers/invariantes-reservas.ts`, la invariante 3 supone saldo = clases − gastadas; con devolver y ajustar ya no es cierto. Una devolución (y el `ajuste` que la deshace, que lleva la misma reserva: tarea 9) cuenta solo si su reserva sigue gastada (`falta` o `cancelada_tarde`): si el estudio canceló después la clase, la reserva ya no es gastada y la devolución ocupa el lugar del +1 de `clase_cancelada` (revisión en xhigh, 1). Así, un +1 doble sale como error. Sumar `inArray` al import de `drizzle-orm` y, después de `const sums = …`:

```ts
  // Devolver y ajustar (panel de Alumnas) mueven el saldo sin reserva gastada de por medio: cuentan aparte. Los que van
  // con una reserva cuentan solo mientras esa reserva siga gastada (falta o cancelada tarde).
  const extrasMov = await db
    .select({ packageId: creditMovement.packageId, delta: creditMovement.delta, bookingStatus: booking.status })
    .from(creditMovement)
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .where(and(eq(creditMovement.studentId, studentId), inArray(creditMovement.reason, ['devolucion', 'ajuste'])));
  const cuentaExtra = (m: (typeof extrasMov)[number]) => m.bookingStatus === null || m.bookingStatus === 'falta' || m.bookingStatus === 'cancelada_tarde';
```

y, en el `else` de clases, cambiar la comparación por:

```ts
      const extra = extrasMov.filter((m) => m.packageId === p.id && cuentaExtra(m)).reduce((t, m) => t + m.delta, 0);
      if (p.balance !== p.classes - gastadas + extra) out.push(`3: el saldo de ${corto(p.id)} es ${p.balance} y debería ser ${p.classes} - ${gastadas} + ${extra}`);
```

(Si `booking` no está en el import de `@/db/schema` del archivo, sumarlo.) Correr `P test tests/casos-fable*.test.ts tests/booking*.test.ts`: siguen en verde (sin devoluciones ni ajustes, `extra` es 0).

La invariante 5 (un paquete vence a lo más a su vigencia más sus pausas) tampoco vale cuando el equipo alarga el vencimiento a propósito (devolver con el paquete vencido, ajustar la fecha): no se cambia; las pruebas de esas acciones la filtran (`!x.startsWith('5:')`) y, si los casos de Fable o las de Postgres mezclan estas acciones, hacen lo mismo.

- [ ] **Step 4: `saldo.ts` (devolver)**

```ts
// src/lib/equipo/saldo.ts
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, creditMovement, packageAdjustment, studentPackage, type AdjustReason } from '@/db/schema';
import { clasesQuedan } from '@/lib/alumna/saldo';
import { logAudit } from '@/lib/audit';
import { addMovement, balanceOf, inBookingTx, loadPackages, lockClass, lockStudent } from '@/lib/booking/core';
import { acomodarFila } from '@/lib/booking/fila';
import { addDays, studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { nombreDe } from './reservas';

/*
 * Devolver una clase, ajustar un paquete y deshacer (D-37). Los movimientos de clases van a `credit_movement` (que no se
 * edita ni se borra); el porqué y lo necesario para deshacer, a `package_adjustment`. Con la alumna bloqueada, en una
 * transacción, con su bitácora.
 */

export const MOTIVOS_DEVOLVER = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro'] as const;
export const MOTIVOS_AJUSTAR = ['salud_viaje', 'correccion', 'cortesia', 'otro'] as const;
export const MOTIVO_TEXTO: Record<AdjustReason, string> = {
  se_enfermo: 'Se enfermó', error_nuestro: 'Error nuestro', cortesia: 'Cortesía', otro: 'Otro', salud_viaje: 'Salud o viaje', correccion: 'Corrección',
};
/** Días que se le dan con el paquete vencido (D-37, 3). */
export const DIAS_VENCIDO = [7, 15, 30] as const;
export const SIN_USAR_VENCIDO = 'Clases sin usar del paquete vencido';

const NO_CLASE = 'No encontramos esa clase.';

/** La alumna bloqueada, con el texto para el equipo. */
async function bloquear(tx: Tx, studentId: string) {
  try {
    await lockStudent(tx, studentId);
  } catch (err) {
    if (err instanceof UserFacingError) throw new UserFacingError(NO_ALUMNA);
    throw err;
  }
}

/** Cuántos movimientos tiene el paquete: deshacer compara este número con el de justo después del cambio (B6). */
export async function movimientosDe(tx: Tx, packageId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(creditMovement).where(eq(creditMovement.packageId, packageId));
  return n;
}

const resumen = async (tx: Tx, studentId: string, packageId: string, today: string) => {
  const pkgs = await loadPackages(tx, studentId);
  return { quedan: clasesQuedan(pkgs, today), vence: pkgs.find((p) => p.id === packageId)!.expiresOn };
};

/**
 * Le regresa una clase concreta que perdió (faltó o canceló tarde). Con el paquete vencido, pide `dias` (7, 15 o 30, desde
 * hoy) y «Devolver con el paquete vencido»; sin ese permiso, se lo pide a Gerencia. Con el paquete vencido queda con esa
 * sola clase: antes del +1 se le quitan las que no usó (B4). Nunca sale sola: es para un error.
 * Candados: la clase de esa reserva y luego la alumna, como `markAttendance` (C8): así no se cruza con corregir la lista.
 */
export async function devolverClase(
  db: Db,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: (typeof MOTIVOS_DEVOLVER)[number]; dias?: (typeof DIAS_VENCIDO)[number] },
  now: Date,
) {
  const actor = puede(e, 'clases.devolver');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  const today = studioDate(now);
  const [seen] = await db.select({ classId: booking.classId }).from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId)));
  if (!seen) throw new UserFacingError(NO_CLASE);
  return inBookingTx(db, async (tx) => {
    await lockClass(tx, seen.classId);
    await bloquear(tx, input.studentId);
    const [b] = await tx.select().from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId))).for('no key update');
    if (!b || b.classId !== seen.classId) throw new UserFacingError(NO_CLASE);
    if (b.status !== 'falta' && b.status !== 'cancelada_tarde') throw new UserFacingError('Esa clase no se perdió: no hay nada que devolver.');
    const [ya] = await tx
      .select({ id: packageAdjustment.id })
      .from(packageAdjustment)
      .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
    if (ya) throw new UserFacingError('Esa clase ya se le devolvió.');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, b.packageId));
    if (pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no hay clase que devolver.');
    const vencido = pkg.expiresOn < today;
    let expiresAfter = pkg.expiresOn;
    let vencidasQuitadas = 0;
    if (vencido) {
      if (!e.permissions.has('clases.devolver_vencido')) throw new UserFacingError('Su paquete ya venció. Pídele a Gerencia que se la devuelva.');
      if (!input.dias) throw new UserFacingError('Su paquete ya venció: elige cuántos días darle.', 'dias');
      expiresAfter = addDays(today, input.dias);
      await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
      // Las que no usó no regresan (decidido por el usuario el 2026-12-07, pregunta 5): queda exactamente con la devuelta.
      const sinUsar = await balanceOf(tx, pkg.id);
      if (sinUsar > 0) {
        await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -sinUsar, reason: 'ajuste', note: SIN_USAR_VENCIDO });
        vencidasQuitadas = sinUsar;
      }
    } else if (input.dias) {
      throw new UserFacingError('Su paquete sigue vigente: no hace falta darle días.', 'dias');
    }
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'devolucion', bookingId: b.id, note: MOTIVO_TEXTO[input.motivo] });
    const filaMovida = (await acomodarFila(tx, input.studentId, today)) > 0;
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'devolver', bookingId: b.id, reason: input.motivo, classesDelta: 1, vencidasQuitadas,
        expiresBefore: pkg.expiresOn, expiresAfter, movimientosDespues: await movimientosDe(tx, pkg.id), filaMovida, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    const dias = vencido ? ` y ${input.dias} días` : '';
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.devolver', entity: 'alumna', entityId: input.studentId,
      summary: `Le regresó a ${await nombreDe(tx, input.studentId)} una clase${dias} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}
```

- [ ] **Step 5: Corregir la lista no pasa a «tomada» una clase devuelta (C8).** En `src/lib/booking/attendance.ts`, sumar `isNull` al import de `drizzle-orm` y `packageAdjustment` al de `@/db/schema`; en `markAttendance`, después de calcular `status` y antes del `if (b.attendance === attendance …)`:

```ts
    // Si el equipo ya le devolvió esta clase (devolver, panel de Alumnas), no puede quedar además como tomada: primero se
    // deshace la devolución. La devolución bloquea esta misma clase, así que las dos no se cruzan.
    if (b.status !== 'tomada' && status === 'tomada') {
      const [devuelta] = await tx
        .select({ id: packageAdjustment.id })
        .from(packageAdjustment)
        .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
      if (devuelta) throw new UserFacingError('Esa clase ya se le devolvió.');
    }
```

- [ ] **Step 5b: «Tus movimientos» dice amable lo de las clases sin usar (decidido por el usuario el 2026-12-07).** El −11 del paquete vencido no debe leerse como «El estudio ajustó tus clases», como si le quitaran algo vigente.
  - Mover la constante a un archivo neutral, para que la app de la alumna no dependa de `src/lib/equipo`: crear `src/lib/booking/notas.ts` con `export const SIN_USAR_VENCIDO = 'Clases sin usar del paquete vencido';`, y en `saldo.ts` (Step 4) cambiar su `export const SIN_USAR_VENCIDO = …` por `import { SIN_USAR_VENCIDO } from '@/lib/booking/notas';` (con `export { SIN_USAR_VENCIDO };` si alguna prueba lo toma de ahí).
  - En `src/lib/alumna/movimientos.ts`, importar `SIN_USAR_VENCIDO` y, en el `default:` (el `ajuste`), antes del renglón de siempre:

```ts
      default:
        // El equipo le devolvió una clase con el paquete vencido: las que no usó se cierran (B4). Renglón propio y amable.
        if (m.note === SIN_USAR_VENCIDO) {
          filas.push({ ...base, icono: 'ajuste', titulo: 'Se cerraron las clases que no usaste', detalle: 'Tu paquete ya había vencido' });
          break;
        }
        // `ajuste`: la nota del equipo no sale (puede ser interna). No es algo que regresó: va en carbón.
        filas.push({ ...base, icono: 'ajuste', titulo: 'El estudio ajustó tus clases', detalle: 'Lo hizo el estudio' });
```

  - Prueba en `tests/alumna-movimientos.test.ts` (copiar cómo arma sus casos): con un paquete de 12, una falta y la devolución con el paquete vencido (`devolverClase` con `dias: 15`), los renglones de ese paquete traen «El estudio te regresó una clase» y «Se cerraron las clases que no usaste» (con su −11), y **ninguno** «El estudio ajustó tus clases». Si deshace (tarea 9), el +11 de «Se deshizo» sale como ajuste de siempre.
  - Agregar `src/lib/booking/notas.ts`, `src/lib/alumna/movimientos.ts` y `tests/alumna-movimientos.test.ts` a los archivos de esta tarea.

- [ ] **Step 5c: Cancelar la clase no regresa otra vez una clase ya devuelta (revisión en xhigh, 1).** `cancelClassInTx` le suma +1 a cada reserva en `falta` o `cancelada_tarde` (una clase que ya terminó se cancela hasta que acaba ese día). Si esa reserva ya tiene una devolución en pie, el +1 ya se le dio: la reserva pasa a `cancelada` igual (y el aviso sale igual), pero sin otro movimiento. En `src/lib/booking/class-cancel.ts`, sumar `isNull` al import de `drizzle-orm` y `packageAdjustment` al de `@/db/schema`. Justo después del `for (const studentId of alumnas) await lockStudentRow(tx, studentId);` (después, no antes: deshacer una devolución bloquea a la alumna, así que leerlas con ella ya bloqueada ve la devolución deshecha o la deshace después y choca con la reserva ya `cancelada`, tarea 9):

```ts
  // Las que el equipo ya le devolvió (devolver, panel de Alumnas) ya le regresaron la clase: no se suma otra vez (revisión
  // en xhigh del plan de Alumnas, 1). Solo pueden estar en falta o cancelada tarde (corregir la lista no pasa a tomada una
  // devuelta).
  const perdidas = [...rows, ...tarde].filter((b) => b.status === 'falta' || b.status === 'cancelada_tarde').map((b) => b.id);
  const devueltas = new Set(
    perdidas.length === 0
      ? []
      : (
          await tx
            .select({ bookingId: packageAdjustment.bookingId })
            .from(packageAdjustment)
            .where(and(inArray(packageAdjustment.bookingId, perdidas), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
        ).map((d) => d.bookingId),
  );
```

y, en los dos `for` (el de `rows` y el de `tarde`), cambiar el `await addMovement(…, delta: 1, reason: 'clase_cancelada', …)` por la misma llamada dentro de `if (!devueltas.has(b.id))`. En el de `rows`:

```ts
    if (!devueltas.has(b.id)) {
      await addMovement(tx, actor, { pkg: await packageOf(tx, b.packageId), studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
    }
```

y en el de `tarde`:

```ts
    if (!devueltas.has(b.id)) await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
```

Correr `P test tests/booking-class-cancel*.test.ts tests/casos-fable*.test.ts` (o lo que dé `ls tests | grep -i cancel`): siguen en verde.

- [ ] **Step 6: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts tests/booking-attendance.test.ts tests/alumna-movimientos.test.ts tests/casos-fable*.test.ts`
Expected: PASS.

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts src/lib/booking/notas.ts src/lib/booking/attendance.ts src/lib/booking/class-cancel.ts src/lib/alumna/movimientos.ts tests/helpers/invariantes-reservas.ts tests/equipo-saldo.test.ts tests/alumna-movimientos.test.ts
git commit -m "Panel: devolverle una clase perdida con su motivo, y con el paquete vencido darle días con esa sola clase (solo Gerencia)"
```

---

### Tarea 8: Ajustar clases y vigencia

**Files:**
- Modify: `src/lib/equipo/saldo.ts`, `tests/equipo-saldo.test.ts`

Un paquete que espera en fila no se ajusta: sus fechas las pone la fila (decidido por el usuario el 2026-12-07, pregunta 8). El vencimiento nuevo no puede quedar antes de una clase en pie de ese paquete (C6). Si el ajuste hace que la fila se mueva (por ejemplo, dejarle 0 hace empezar hoy al de la fila), queda anotado (`filaMovida`) y ese cambio ya no se deshace (C7, tarea 9).

- [ ] **Step 1: Sumar la prueba que falla** (en `tests/equipo-saldo.test.ts`; importar `ajustarPaquete`, `QUEDAN_MAX`, `QUEDAN_FUERA` y `FECHA_NO_EXISTE`)

```ts
describe('ajustar lo suyo', () => {
  it('Gerencia le deja 9 clases hasta el 30 dic: un movimiento por la diferencia y el porqué', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg); // 11
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 9, vence: '2026-12-30', motivo: 'correccion' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(9);
    expect(r).toMatchObject({ quedan: 9, vence: '2026-12-30' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'));
    expect(m).toMatchObject({ delta: 9 - antes, note: 'Corrección' });
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg));
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({
      kind: 'ajustar', reason: 'correccion', classesDelta: 9 - antes, expiresBefore: '2026-12-23', expiresAfter: '2026-12-30', bookingId: null,
      movimientosDespues: movimientos.length, filaMovida: false, createdAt: NOW,
    });
    expect((await db.select().from(auditLog))[0].summary).toBe('Ajustó el paquete de Ana: le dejó 9 clases, hasta el 30 dic · Corrección');
  });
  it('solo la fecha: sin movimiento de clases', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-06', motivo: 'salud_viaje' }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'))).toEqual([]);
  });
  it('no lo deja vencer antes de una clase que ya tiene con ese paquete (C6)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const c = await makeClass(db, studio, '2026-11-30', '08:00'); // dentro de los 7 días en que se abre
    await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-28', motivo: 'correccion' }, NOW)).rejects.toMatchObject({
      message: 'Tiene una clase el 30 nov con ese paquete: no puede vencer antes.', field: 'vence',
    });
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-30', motivo: 'correccion' }, NOW);
  });
  it('si deja sin clases al que usa y el de la fila empieza hoy, queda anotado que movió la fila (C7)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW);
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, r.adjustmentId));
    expect(a.filaMovida).toBe(true);
    expect(r.puedeDeshacer).toBe(false);
    const [f] = await db.select().from(studentPackage).where(eq(studentPackage.id, fila));
    expect(f.startsOn).toBe('2026-11-26');
  });
  it('solo Gerencia; sin cambios; antes de empezar; Ilimitado sin clases; uno en fila no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(ajustarPaquete(db, recepcion, { studentId: ana, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: await balanceOf(db, pkg), motivo: 'otro' }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-01', motivo: 'otro' }, NOW)).rejects.toThrow('No puede vencer antes de empezar.');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: fila, quedan: 1, motivo: 'otro' }, NOW)).rejects.toThrow('Ese paquete todavía espera en fila: ajusta el que está usando.');
    const bea = await makeStudent(db, 'Bea');
    const ili = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: ili, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('Su paquete es ilimitado: no lleva cuenta de clases.');
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('No encontramos ese paquete.');
  });
  it('el servicio no deja un número negativo, con decimales o de más, ni una fecha que no existe (revisión en xhigh, 4)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg);
    for (const quedan of [-3, 2.5, QUEDAN_MAX + 1]) {
      await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan, motivo: 'otro' }, NOW)).rejects.toMatchObject({ message: QUEDAN_FUERA, field: 'quedan' });
    }
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-02-30', motivo: 'otro' }, NOW)).rejects.toMatchObject({ message: FECHA_NO_EXISTE, field: 'vence' });
    expect(await balanceOf(db, pkg)).toBe(antes);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL (`ajustarPaquete` no existe).

- [ ] **Step 3: `ajustarPaquete`** (en `saldo.ts`). Imports que se suman: `desc` e `inArray` a los de `drizzle-orm`; `classSession` a los de `@/db/schema`; `HOLDING` a los de `@/lib/booking/core`; `dayMonth` e `isRealDate` a los de `@/lib/booking/time`.

```ts
/** Lo más que se le puede dejar al ajustar (decisión 10). */
export const QUEDAN_MAX = 200;
export const QUEDAN_FUERA = `Las clases van de 0 a ${QUEDAN_MAX}.`;
export const FECHA_NO_EXISTE = 'Esa fecha no existe.';

/** La última clase en pie (reservada, tomada o falta) de ese paquete, o null. El vencimiento no puede quedar antes (invariante 1). */
async function ultimaClaseDe(tx: Tx, packageId: string): Promise<string | null> {
  const [u] = await tx
    .select({ d: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.packageId, packageId), inArray(booking.status, HOLDING)))
    .orderBy(desc(classSession.localDate))
    .limit(1);
  return u?.d ?? null;
}

/**
 * Solo Gerencia (`saldo.ajustar`): cuántas clases le quedan (`quedan`, el número final, no lo que se suma) y el día en que
 * vence, con su motivo. Un paquete en fila no se ajusta (decidido por el usuario el 2026-12-07, pregunta 8); un Ilimitado
 * solo cambia su vencimiento. Cambiar solo la fecha no escribe movimiento de clases. El vencimiento no queda antes de una
 * clase en pie de ese paquete (C6). Si la fila se movió con el cambio, queda anotado y no se deshace (C7).
 */
export async function ajustarPaquete(
  db: Db,
  e: Equipo,
  input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: (typeof MOTIVOS_AJUSTAR)[number] },
  now: Date,
) {
  const actor = puede(e, 'saldo.ajustar');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.packageId)) throw new UserFacingError('No encontramos ese paquete.');
  // El esquema de la acción ya lo revisa; el servicio también, por si lo llaman sin pasar por él (como `venderEnTx`;
  // revisión en xhigh, 4): un −3 o un 2.5 no llegan a `addMovement`, ni un «2026-02-30» a `expires_on`.
  if (input.quedan !== undefined && (!Number.isInteger(input.quedan) || input.quedan < 0 || input.quedan > QUEDAN_MAX)) throw new UserFacingError(QUEDAN_FUERA, 'quedan');
  if (input.vence !== undefined && !isRealDate(input.vence)) throw new UserFacingError(FECHA_NO_EXISTE, 'vence');
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [pkg] = await tx.select().from(studentPackage).where(and(eq(studentPackage.id, input.packageId), eq(studentPackage.studentId, input.studentId)));
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    if (pkg.followsId !== null && pkg.startsOn > today) throw new UserFacingError('Ese paquete todavía espera en fila: ajusta el que está usando.');
    if (input.quedan !== undefined && pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no lleva cuenta de clases.', 'quedan');
    const saldo = await balanceOf(tx, pkg.id);
    const delta = input.quedan === undefined ? 0 : input.quedan - saldo;
    const expiresAfter = input.vence ?? pkg.expiresOn;
    if (expiresAfter < pkg.startsOn) throw new UserFacingError('No puede vencer antes de empezar.', 'vence');
    if (delta === 0 && expiresAfter === pkg.expiresOn) throw new UserFacingError('No cambiaste nada.');
    if (expiresAfter < pkg.expiresOn) {
      const ultima = await ultimaClaseDe(tx, pkg.id);
      if (ultima && ultima > expiresAfter) throw new UserFacingError(`Tiene una clase el ${dayMonth(ultima)} con ese paquete: no puede vencer antes.`, 'vence');
    }
    if (delta !== 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta, reason: 'ajuste', note: MOTIVO_TEXTO[input.motivo] });
    if (expiresAfter !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
    const filaMovida = (await acomodarFila(tx, input.studentId, today)) > 0;
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'ajustar', reason: input.motivo, classesDelta: delta,
        expiresBefore: pkg.expiresOn, expiresAfter, movimientosDespues: await movimientosDe(tx, pkg.id), filaMovida, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    const partes = [delta !== 0 ? `le dejó ${input.quedan} ${input.quedan === 1 ? 'clase' : 'clases'}` : null, expiresAfter !== pkg.expiresOn ? `hasta el ${dayMonth(expiresAfter)}` : null].filter(Boolean);
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.ajustar', entity: 'alumna', entityId: input.studentId,
      summary: `Ajustó el paquete de ${await nombreDe(tx, input.studentId)}: ${partes.join(', ')} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}
```

`dayMonth('2026-12-30')` da «30 dic» (`time.ts:89`).

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts tests/equipo-saldo.test.ts
git commit -m "Panel: ajustar las clases que le quedan y el día en que vence, solo Gerencia y con motivo"
```

---

### Tarea 9: Deshacer devolver y ajustar

**Files:**
- Modify: `src/lib/equipo/saldo.ts`, `tests/equipo-saldo.test.ts`

Deshacer dura 15 minutos y solo si nada cambió después (decidido por el usuario el 2026-12-07, pregunta 4). «Nada cambió» se mide sin relojes (los movimientos toman la hora de la base y los cambios la del servicio): el cambio es el último sin deshacer del paquete por `orden` (B5); el paquete tiene los mismos movimientos que justo después del cambio (`movimientosDespues`: si ella reservó, canceló o hubo otro movimiento, ya no, B6); el vencimiento sigue igual; ninguna clase en pie del paquete queda después del vencimiento de antes (B6); y la fila no se movió con el cambio (C7). Deshacer una devolución se escribe como `ajuste` («El estudio ajustó tus clases»), no como `devolucion`, para que la alumna no lea que le regresaron una clase junto a un −1 (C9).

- [ ] **Step 1: Sumar la prueba que falla** (importar `deshacerCambio`, `DESHACER_MINUTOS`, `CAMBIO_DESPUES`, `FILA_MOVIDA`, `CLASE_CANCELADA`)

```ts
describe('deshacer', () => {
  it('deshace una devolución con el paquete vencido: los dos movimientos contrarios, como ajuste; la fecha de antes y la marca; se puede volver a devolver', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg); // 11
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, LUEGO);
    expect(await balanceOf(db, pkg)).toBe(1);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, at('2027-01-05', '10:05'));
    expect(await balanceOf(db, pkg)).toBe(antes);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2026-12-23');
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, adjustmentId));
    expect(a.undoneBy).toBe(gerencia.id);
    // C9: la devolución queda una sola; lo que la deshace es «ajuste».
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'))).toHaveLength(1);
    const deshechos = await db.select().from(creditMovement).where(and(eq(creditMovement.reason, 'ajuste'), eq(creditMovement.note, 'Se deshizo')));
    expect(deshechos.map((m) => m.delta).sort((x, y) => x - y)).toEqual([-1, 11]);
    await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, at('2027-01-05', '10:06'));
  });
  it('no después de 15 minutos, no dos veces, no sin el permiso del cambio; el último cambio se toma por orden, no por hora (B5)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const tarde = new Date(NOW.getTime() + (DESHACER_MINUTOS + 1) * 60_000);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, tarde)).rejects.toThrow('Ya pasó mucho tiempo para deshacerlo.');
    const gerencia = await makeEquipo(db, 'duena');
    const UN_MINUTO = new Date(NOW.getTime() + 60_000);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 5, motivo: 'correccion' }, UN_MINUTO);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO)).rejects.toThrow(SIN_PERMISO);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO)).rejects.toThrow('Eso ya se deshizo.');
    // La devolución vuelve a ser el último cambio sin deshacer, pero el paquete tuvo movimientos después.
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, UN_MINUTO)).rejects.toThrow(CAMBIO_DESPUES);
  });
  it('B5: dos cambios con la misma hora; se deshace el último aunque empaten', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 5, motivo: 'correccion' }, NOW);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW);
    expect(await balanceOf(db, pkg)).toBe(12);
  });
  it('B6, caso 1: se alargó solo la fecha y ella reservó entre la fecha de antes y la nueva: no se deshace', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const T = at('2026-12-22', '10:00'); // su paquete vence el 23 dic
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-06', motivo: 'salud_viaje' }, T);
    const c = await makeClass(db, studio, '2026-12-26', '08:00'); // entre el vencimiento de antes y el nuevo
    await book(db, alumna(ana), { studentId: ana, classId: c }, T);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, T)).rejects.toThrow(CAMBIO_DESPUES);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-06');
  });
  it('B6, caso 2: devolvió con el paquete vencido y ella ya reservó con esa clase: no se deshace', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 15 }, LUEGO);
    const c = await makeClass(db, studio, '2027-01-10', '08:00');
    await book(db, alumna(ana), { studentId: ana, classId: c }, LUEGO);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, LUEGO)).rejects.toThrow(CAMBIO_DESPUES);
    expect(await balanceOf(db, pkg)).toBe(0);
  });
  it('C7: si el cambio movió la fila, no se deshace', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW)).rejects.toThrow(FILA_MOVIDA);
  });
  it('revisión en xhigh, 1: devolvió y el estudio canceló la clase: ya no se deshace', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    const faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    const saldo = await balanceOf(db, pkg);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, NOW)).rejects.toThrow(CLASE_CANCELADA);
    expect(await balanceOf(db, pkg)).toBe(saldo);
  });
  it('revisión en xhigh, 1: deshizo la devolución y luego se canceló la clase: la clase regresa una sola vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    const faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
    const antes = await balanceOf(db, pkg);
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
});
```

(Sumar `alumna` al import de `./helpers/booking`; `cancelClass` ya está importado desde la tarea 7.)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL.

- [ ] **Step 3: `deshacerCambio`** (en `saldo.ts`; los imports de `desc`, `inArray`, `classSession`, `HOLDING`, `balanceOf` y `dayMonth` ya están desde las tareas 7 y 8; si alguno falta, sumarlo a su import, no «si hace falta»)

```ts
/** Cuánto dura «Deshacer» (decisión 7; decidido por el usuario el 2026-12-07, pregunta 4). */
export const DESHACER_MINUTOS = 15;
export const CAMBIO_DESPUES = 'Su paquete cambió después (reservó, canceló o hubo otro cambio): ya no se puede deshacer.';
export const FILA_MOVIDA = 'Ese cambio movió el paquete que esperaba en fila: ya no se puede deshacer.';
export const CLASE_CANCELADA = 'El estudio canceló esa clase después: ya no se puede deshacer.';

/**
 * ¿Se puede deshacer este cambio? null si sí; si no, el porqué. Lo usan `deshacerCambio` y la ficha (tarea 12), para no
 * ofrecer «Deshacer» cuando va a fallar. Sin relojes de por medio: el último por `orden`, el número de movimientos y las
 * fechas.
 */
export async function porQueNoSeDeshace(
  tx: Tx,
  a: typeof packageAdjustment.$inferSelect,
  pkg: { id: string; classes: number | null; expiresOn: string },
  now: Date,
): Promise<string | null> {
  if (a.undoneAt) return 'Eso ya se deshizo.';
  if (now.getTime() - a.createdAt.getTime() > DESHACER_MINUTOS * 60_000) return 'Ya pasó mucho tiempo para deshacerlo.';
  if (a.filaMovida) return FILA_MOVIDA;
  // La reserva devuelta tiene que seguir perdida: si el estudio canceló la clase, la devolución ya hace las veces de su
  // +1 (tarea 7, Step 5c) y deshacerla le quitaría la clase (revisión en xhigh, 1). Cancelar la clase bloquea a la alumna
  // antes de tocar la reserva, igual que aquí: o esto ve la reserva ya cancelada, o la cancelación ve la devolución deshecha.
  if (a.kind === 'devolver' && a.bookingId) {
    const [b] = await tx.select({ status: booking.status }).from(booking).where(eq(booking.id, a.bookingId));
    if (!b || (b.status !== 'falta' && b.status !== 'cancelada_tarde')) return CLASE_CANCELADA;
  }
  const [ultimo] = await tx
    .select({ id: packageAdjustment.id })
    .from(packageAdjustment)
    .where(and(eq(packageAdjustment.packageId, a.packageId), isNull(packageAdjustment.undoneAt)))
    .orderBy(desc(packageAdjustment.orden))
    .limit(1);
  if (ultimo?.id !== a.id || pkg.expiresOn !== a.expiresAfter) return CAMBIO_DESPUES;
  if ((await movimientosDe(tx, pkg.id)) !== a.movimientosDespues) return CAMBIO_DESPUES;
  if (a.expiresBefore < a.expiresAfter) {
    const ultima = await ultimaClaseDe(tx, pkg.id);
    if (ultima && ultima > a.expiresBefore) return `Tiene una clase el ${dayMonth(ultima)}, después del vencimiento de antes: ya no se puede deshacer.`;
  }
  if (pkg.classes !== null && (await balanceOf(tx, pkg.id)) - a.classesDelta + a.vencidasQuitadas < 0) return CAMBIO_DESPUES;
  return null;
}

/**
 * Deshace una devolución o un ajuste: escribe los movimientos contrarios (como `ajuste`, C9), regresa el vencimiento de
 * antes y lo marca. Pide el mismo permiso que el cambio (devolver con días: también el de paquete vencido). Solo si nada
 * cambió después (`porQueNoSeDeshace`).
 */
export async function deshacerCambio(db: Db, e: Equipo, input: { studentId: string; adjustmentId: string }, now: Date) {
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.adjustmentId)) throw new UserFacingError('No encontramos ese cambio.');
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [a] = await tx.select().from(packageAdjustment).where(and(eq(packageAdjustment.id, input.adjustmentId), eq(packageAdjustment.studentId, input.studentId)));
    if (!a) throw new UserFacingError('No encontramos ese cambio.');
    const actor = puede(e, a.kind === 'ajustar' ? 'saldo.ajustar' : 'clases.devolver');
    if (a.kind === 'devolver' && a.expiresAfter !== a.expiresBefore) puede(e, 'clases.devolver_vencido');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, a.packageId));
    const no = await porQueNoSeDeshace(tx, a, pkg, now);
    if (no) throw new UserFacingError(no);
    // C9: todo como «ajuste»: la alumna lee «El estudio ajustó tus clases», no que le regresaron una.
    // El −1 de una devolución deshecha lleva su reserva: la invariante 3 lo cuenta junto con la devolución (tarea 7, Step 3).
    if (a.classesDelta !== 0) {
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -a.classesDelta, reason: 'ajuste', note: 'Se deshizo', ...(a.bookingId ? { bookingId: a.bookingId } : {}) });
    }
    if (a.vencidasQuitadas > 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: a.vencidasQuitadas, reason: 'ajuste', note: 'Se deshizo' });
    if (a.expiresBefore !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: a.expiresBefore }).where(eq(studentPackage.id, pkg.id));
    await tx.update(packageAdjustment).set({ undoneAt: now, undoneBy: e.id }).where(eq(packageAdjustment.id, a.id));
    await acomodarFila(tx, input.studentId, today);
    const que = a.kind === 'devolver' ? 'la clase que le regresó' : 'el ajuste del paquete';
    await logAudit(tx, { actorId: e.id, action: 'alumna.deshacer', entity: 'alumna', entityId: input.studentId, summary: `Deshizo ${que} a ${await nombreDe(tx, input.studentId)}` });
    return resumen(tx, input.studentId, pkg.id, today);
  });
}
```

Nota: `createdAt` de `package_adjustment` se escribe con el `now` del servicio (la columna no tiene default), así la ventana de 15 minutos se mide con el mismo reloj que las pruebas. Ninguna regla de «nada cambió» compara la hora de un movimiento con la de un cambio.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts tests/equipo-saldo.test.ts
git commit -m "Panel: deshacer una devolución o un ajuste dentro de 15 minutos, si nada cambió después"
```

---

### Tarea 10: La nota del equipo por alumna, y en la lista de la clase

**Files:**
- Create: `src/lib/equipo/nota-alumna.ts`
- Modify: `src/lib/equipo/dia.ts`
- Test: `tests/equipo-nota-alumna.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-nota-alumna.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, studentNote } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { NOTA_ALUMNA_MAX, guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
});

describe('la nota de una alumna', () => {
  it('Recepción la escribe; la coach la ve en su clase; la bitácora no lleva el texto', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '  Prefiere el reformer 3  ' }, NOW);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, coach, cls, NOW);
    const r = c.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!;
    expect(r.notaAlumna).toBe('Prefiere el reformer 3');
    const [d] = await diaParaEquipo(db, coach, '2026-11-25', NOW);
    expect(d.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.notaAlumna).toBe('Prefiere el reformer 3');
    const [a] = await db.select().from(auditLog);
    expect(a.summary).not.toContain('reformer 3');
  });
  it('vacía la borra; muy larga no; la coach no la escribe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'hola' }, NOW);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '   ' }, NOW);
    expect(await db.select().from(studentNote)).toEqual([]);
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'x'.repeat(NOTA_ALUMNA_MAX + 1) }, NOW)).rejects.toThrow(`Usa hasta ${NOTA_ALUMNA_MAX} letras.`);
    await expect(guardarNotaAlumna(db, await makeEquipo(db, 'coach'), { studentId: llena[0].studentId, text: 'x' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('lo que lee la app de la alumna no la trae', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'NOTA-SECRETA' }, NOW);
    expect(JSON.stringify(await loadAlumna(db, llena[0].studentId))).not.toContain('NOTA-SECRETA');
  });
});
```

Revisar la firma de `loadAlumna` (`grep -n "export async function loadAlumna" src/lib/alumna/student.ts`) y llamarla como pida.

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-nota-alumna.test.ts`
Expected: FAIL.

- [ ] **Step 3: `nota-alumna.ts`**

```ts
// src/lib/equipo/nota-alumna.ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNote } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';

/** Lo más largo de la nota de una alumna: dos renglones de la ficha (decisión 12). */
export const NOTA_ALUMNA_MAX = 280;

/**
 * La nota del equipo sobre una alumna (D-36, 4): la escriben quienes tienen «Escribir la nota de una alumna» (Gerencia y
 * Recepción). Una sola: quien guarda al último la reemplaza; vacía, se borra. La bitácora dice que cambió, nunca el texto.
 */
export async function guardarNotaAlumna(db: Db, e: Equipo, input: { studentId: string; text: string }, now: Date) {
  puede(e, 'alumnas.nota');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const text = input.text.trim();
  if ([...text].length > NOTA_ALUMNA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_ALUMNA_MAX} letras.`, 'text');
  return db.transaction(async (tx) => {
    const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, input.studentId)).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    if (text) {
      await tx
        .insert(studentNote)
        .values({ studentId: input.studentId, text, updatedAt: now, updatedBy: e.id })
        .onConflictDoUpdate({ target: studentNote.studentId, set: { text, updatedAt: now, updatedBy: e.id } });
    } else {
      await tx.delete(studentNote).where(eq(studentNote.studentId, input.studentId));
    }
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.nota', entity: 'alumna', entityId: input.studentId,
      summary: `${text ? 'Cambió' : 'Borró'} la nota de ${`${s.name} ${s.lastName}`.trim()}`,
    });
    return { text: text || null };
  });
}
```

- [ ] **Step 4: En la lista de la clase.** En `src/lib/equipo/dia.ts`:
  - En `ReservaEquipo`, sumar `/** La nota del equipo sobre ella (D-36, 4): la ve quien ve la clase. */ notaAlumna: string | null;`.
  - En `armar`, después de leer las reservas (`reservas`), leer las notas de esas alumnas:

```ts
  // `armar` ya tiene un `const ids` (dia.ts:64), por eso este se llama `alumnasIds`.
  const alumnasIds = [...new Set(reservas.map((r) => r.s.id))];
  const notas = new Map(
    alumnasIds.length > 0
      ? (await db.select({ id: studentNote.studentId, text: studentNote.text }).from(studentNote).where(inArray(studentNote.studentId, alumnasIds))).map((n) => [n.id, n.text])
      : [],
  );
```

  y en el objeto `reserva` sumar `notaAlumna: notas.get(r.s.id) ?? null,`. Importar `studentNote`.

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-nota-alumna.test.ts tests/equipo-dia.test.ts tests/equipo-acciones.test.ts`
Expected: PASS (si alguna prueba de antes compara la reserva entera con `toEqual`, sumarle `notaAlumna: null`).

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/nota-alumna.ts src/lib/equipo/dia.ts tests/equipo-nota-alumna.test.ts tests/equipo-dia.test.ts tests/equipo-acciones.test.ts
git commit -m "Panel: la nota del equipo por alumna, a la vista en la lista de su clase y nunca en su app"
```

---

### Tarea 11: Alumnas, la lista

**Files:**
- Modify: `src/lib/booking/core.ts`, `src/lib/equipo/reservas.ts`
- Create: `src/lib/equipo/senas.ts`, `src/lib/equipo/alumnas.ts`
- Test: `tests/equipo-senas.test.ts`, `tests/equipo-alumnas.test.ts` (nuevos)

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// tests/equipo-senas.test.ts
import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { filtrosDe, senaDe } from '@/lib/equipo/senas';

const HOY = '2026-12-07';
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o });

describe('la seña de una alumna', () => {
  it('sin paquete o sin clases: «Sin clases», aunque sea nueva', () => {
    expect(senaDe([], HOY, HOY)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ balance: 0 })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ expiresOn: '2026-12-06' })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
  });
  it('vence hoy, en 5 días; con otro detrás cuenta el último', () => {
    expect(senaDe([p({ expiresOn: HOY })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 0 });
    expect(senaDe([p({ expiresOn: '2026-12-12' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 5 });
    expect(senaDe([p({ expiresOn: '2026-12-13' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ classes: null, balance: 0, expiresOn: '2026-12-08' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('en pausa; nueva (30 días); la más urgente gana', () => {
    expect(senaDe([p({ pauses: [{ from: '2026-12-01', to: '2026-12-15' }], expiresOn: '2027-01-10' })], HOY, '2026-01-01')).toEqual({ tipo: 'en_pausa' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-07')).toEqual({ tipo: 'nueva' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-06')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-08', pauses: [{ from: '2026-12-01', to: '2026-12-15' }] })], HOY, HOY)).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('filtros: una alumna puede estar en varios', () => {
    expect(filtrosDe([p({ expiresOn: '2026-12-08' })], HOY, HOY)).toEqual(['vencen_pronto', 'nuevas']);
  });
});
```

```ts
// tests/equipo-alumnas.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { buscarAlumnas } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
let ana: string;
let bea: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 214 5530', createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, ana));
  await db.update(student).set({ createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, bea));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const c = await makeClass(db, studio, '2026-11-25', '08:00');
  await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
});

describe('Alumnas, la lista', () => {
  it('cada renglón: quedan, de, vence y su próxima clase; la seña; las cuentas por filtro', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW);
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 1, vencen_pronto: 0, en_pausa: 0, nuevas: 0 });
    const a = r.alumnas.find((x) => x.id === ana)!;
    expect(a).toMatchObject({ name: 'Ana', lastName: 'Pérez', phone: '+52 998 214 5530', quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(a.proxima).toMatchObject({ localDate: '2026-11-25', time: '08:00' });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 0, sena: { tipo: 'sin_clases' }, proxima: null });
    expect((await listaAlumnas(db, recepcion, { filtro: 'sin_clases', q: '' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
  });
  it('busca por nombre sin acentos o por teléfono; una dada de baja no sale; la coach no entra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'PEREZ' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '214 55' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW)).cuentas.todas).toBe(1);
    await expect(listaAlumnas(db, await makeEquipo(db, 'coach'), { filtro: 'todas', q: '' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('«Reservar por una alumna» también la encuentra por teléfono', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, '9982145')).map((x) => x.id)).toEqual([ana]);
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `P test tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts`
Expected: FAIL.

- [ ] **Step 3: `loadPackagesMany`.** En `src/lib/booking/core.ts`, reemplazar `loadPackages` por una versión para varias alumnas y dejar `loadPackages` encima (mismo resultado):

```ts
/** Los paquetes de varias alumnas a la vez (la lista del panel), con su saldo y sus pausas aceptadas. Tres consultas. */
export async function loadPackagesMany(db: DbOrTx, studentIds: string[]): Promise<Map<string, PackageView[]>> {
  const out = new Map<string, PackageView[]>(studentIds.map((id) => [id, []]));
  if (studentIds.length === 0) return out;
  const pkgs = await db
    .select({
      studentId: studentPackage.studentId,
      id: studentPackage.id,
      classes: studentPackage.classes,
      startsOn: studentPackage.startsOn,
      expiresOn: studentPackage.expiresOn,
      followsId: studentPackage.followsId,
      validityDays: studentPackage.validityDays,
      createdAt: studentPackage.createdAt,
    })
    .from(studentPackage)
    .where(inArray(studentPackage.studentId, studentIds));
  if (pkgs.length === 0) return out;
  const sums = await db
    .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(inArray(creditMovement.studentId, studentIds))
    .groupBy(creditMovement.packageId);
  const pauses = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.studentId, studentIds), eq(freezeRequest.status, 'aceptada')));
  const balance = new Map(sums.map((s) => [s.packageId, s.total]));
  for (const { studentId, createdAt, ...p } of pkgs) {
    out.get(studentId)!.push({
      ...p,
      grantedAt: createdAt.getTime(),
      balance: balance.get(p.id) ?? 0,
      pauses: pauses.filter((x) => x.packageId === p.id).map(({ from, to }) => ({ from, to })),
    });
  }
  return out;
}

/** Los paquetes de la alumna con su saldo (la suma de sus movimientos) y sus pausas aceptadas. */
export async function loadPackages(db: DbOrTx, studentId: string): Promise<PackageView[]> {
  return (await loadPackagesMany(db, [studentId])).get(studentId)!;
}
```

Importar `inArray` si falta. Correr `P test tests/booking*.test.ts` antes de seguir: deben pasar igual (el orden de los paquetes no cambia: el mismo `select` sin `orderBy`).

- [ ] **Step 4: `senas.ts`**

```ts
// src/lib/equipo/senas.ts
import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import { addDays, daysBetween } from '@/lib/booking/time';

/*
 * La seña de una alumna en la lista y en su ficha (D-36, 1; decisión 11): una sola, la que más urge, y los filtros de
 * arriba. Funciones puras: `hoy` y `altaDia` son días de Cancún ('YYYY-MM-DD').
 */

export const FILTROS = ['todas', 'sin_clases', 'vencen_pronto', 'en_pausa', 'nuevas'] as const;
export type Filtro = (typeof FILTROS)[number];
export type Sena = { tipo: 'sin_clases' } | { tipo: 'vence'; dias: number } | { tipo: 'en_pausa' } | { tipo: 'nueva' };

/** «Vencen pronto»: lo último que tiene vigente vence en estos días o menos. */
export const VENCE_PRONTO_DIAS = 5;
/** «Nuevas»: dadas de alta en estos días o menos. */
export const NUEVA_DIAS = 30;

/** El último día en que todavía tiene algo que tomar: el vencimiento más lejano de lo que le sirve (con clases o Ilimitado). */
export function ultimoDia(pkgs: PackageView[], hoy: string): string | null {
  const sirven = pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0));
  return sirven.length === 0 ? null : sirven.map((p) => p.expiresOn).sort().at(-1)!;
}

const sinClases = (pkgs: PackageView[], hoy: string) => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'nunca' || s.kind === 'terminado';
};
const enPausa = (pkgs: PackageView[], hoy: string) => pkgs.some((p) => p.pauses.some((x) => x.from <= hoy && hoy <= x.to));
const esNueva = (altaDia: string, hoy: string) => altaDia >= addDays(hoy, -NUEVA_DIAS);

export function senaDe(pkgs: PackageView[], hoy: string, altaDia: string): Sena | null {
  if (sinClases(pkgs, hoy)) return { tipo: 'sin_clases' };
  const ultimo = ultimoDia(pkgs, hoy);
  if (ultimo) {
    const dias = daysBetween(hoy, ultimo);
    if (dias <= VENCE_PRONTO_DIAS) return { tipo: 'vence', dias };
  }
  if (enPausa(pkgs, hoy)) return { tipo: 'en_pausa' };
  if (esNueva(altaDia, hoy)) return { tipo: 'nueva' };
  return null;
}

/** En qué filtros cae (además de «todas»). */
export function filtrosDe(pkgs: PackageView[], hoy: string, altaDia: string): Exclude<Filtro, 'todas'>[] {
  const out: Exclude<Filtro, 'todas'>[] = [];
  const sin = sinClases(pkgs, hoy);
  if (sin) out.push('sin_clases');
  const ultimo = ultimoDia(pkgs, hoy);
  if (!sin && ultimo && daysBetween(hoy, ultimo) <= VENCE_PRONTO_DIAS) out.push('vencen_pronto');
  if (enPausa(pkgs, hoy)) out.push('en_pausa');
  if (esNueva(altaDia, hoy)) out.push('nuevas');
  return out;
}
```

Revisar que `daysBetween(from, to)` da `to - from` en días (`sed -n 55,60p src/lib/booking/time.ts`); si es al revés, invertir los argumentos.

- [ ] **Step 5: Búsqueda por teléfono.** En `src/lib/equipo/reservas.ts`, exportar `plano` y `planoJs` (`export const`), y en `buscarAlumnas` cambiar el `where` para que también busque por los dígitos del teléfono cuando el texto trae 3 o más:

```ts
  const digitos = q.replace(/\D/g, '');
  const porTexto = sql`${plano(sql`${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}`)} like ${like}`;
  const porTelefono = digitos.length >= 3 ? sql`regexp_replace(coalesce(${student.phone}, ''), '\\D', '', 'g') like ${`%${digitos}%`}` : null;
  // …
    .where(and(eq(student.active, true), porTelefono ? or(porTexto, porTelefono) : porTexto))
```

(importar `or`). La regla de «al menos 2 letras» se queda para el texto.

- [ ] **Step 6: `alumnas.ts`**

```ts
// src/lib/equipo/alumnas.ts
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student } from '@/db/schema';
import { saldoResumen } from '@/lib/alumna/saldo';
import { loadPackagesMany } from '@/lib/booking/core';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { planoJs } from './reservas';
import { filtrosDe, senaDe, ultimoDia, type Filtro, type Sena } from './senas';

export type RenglonAlumna = {
  id: string;
  name: string;
  lastName: string;
  phone: string | null;
  /** Su foto (la de Google, si entró así), o null: el renglón lleva su círculo (`c-av`, p2-linea.js:49) y sin foto va su inicial. */
  image: string | null;
  sena: Sena | null;
  /** Cuántas le quedan hoy, o 'ilimitado'. */
  quedan: number | 'ilimitado';
  /** De cuántas era su paquete (para la barra), si es uno solo de clases. */
  de: number | null;
  /** Hasta cuándo tiene algo que tomar. */
  vence: string | null;
  proxima: { classId: string; localDate: string; time: string } | null;
};

/**
 * Alumnas (D-36, 1): las activas, con buscador (nombre, apellido o correo sin acentos; o los dígitos del teléfono) y un
 * filtro; trae la cuenta de cada filtro con la búsqueda aplicada. Lee todas a la vez (cuatro consultas): el estudio tiene
 * cientos, no miles. Solo con «Ver las alumnas». Nada de salud ni la nota.
 */
export async function listaAlumnas(db: DbOrTx, e: Equipo, input: { filtro: Filtro; q: string }, now: Date) {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const todas = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone, image: student.image, createdAt: student.createdAt })
    .from(student)
    .where(eq(student.active, true))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id));
  const t = planoJs(input.q.trim());
  const digitos = input.q.replace(/\D/g, '');
  const halladas = t.length < 2 && digitos.length < 3
    ? todas
    : todas.filter((s) => (t.length >= 2 && planoJs(`${s.name} ${s.lastName} ${s.email}`).includes(t)) || (digitos.length >= 3 && (s.phone ?? '').replace(/\D/g, '').includes(digitos)));
  const ids = halladas.map((s) => s.id);
  const paquetes = await loadPackagesMany(db, ids);
  const proximas = ids.length === 0 ? [] : await db
    .selectDistinctOn([booking.studentId], { studentId: booking.studentId, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(inArray(booking.studentId, ids), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(booking.studentId, asc(classSession.startsAt));
  const proxima = new Map(proximas.map((p) => [p.studentId, { classId: p.classId, localDate: p.localDate, time: studioTime(p.startsAt) }]));
  const cuentas: Record<Filtro, number> = { todas: 0, sin_clases: 0, vencen_pronto: 0, en_pausa: 0, nuevas: 0 };
  const alumnas: RenglonAlumna[] = [];
  for (const s of halladas) {
    const pkgs = paquetes.get(s.id)!;
    const alta = studioDate(s.createdAt);
    const en = filtrosDe(pkgs, hoy, alta);
    cuentas.todas++;
    for (const f of en) cuentas[f]++;
    if (input.filtro !== 'todas' && !en.includes(input.filtro)) continue;
    const saldo = saldoResumen(pkgs, hoy);
    alumnas.push({
      id: s.id, name: s.name, lastName: s.lastName, phone: s.phone, image: s.image,
      sena: senaDe(pkgs, hoy, alta),
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(pkgs, hoy),
      proxima: proxima.get(s.id) ?? null,
    });
  }
  return { cuentas, alumnas };
}
```

El botón «Alumna nueva» no sale de la lista: sale de los permisos de la sesión (`alumnas.alta` en `Equipo.permissions`), que la página ya tiene, igual que en el bloque 1.

Si `selectDistinctOn` no está en esta versión de Drizzle (`grep -rn "selectDistinctOn" node_modules/drizzle-orm/pg-core/db.d.ts`), traer todas las reservas en pie futuras ordenadas y quedarse con la primera de cada alumna en JS.

- [ ] **Step 7: Correr las pruebas**

Run: `P test tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts tests/equipo-reservas.test.ts tests/booking*.test.ts`
Expected: PASS.

- [ ] **Step 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/core.ts src/lib/equipo/senas.ts src/lib/equipo/alumnas.ts src/lib/equipo/reservas.ts tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts
git commit -m "Panel: Alumnas, la lista con buscador por nombre o teléfono, filtros con su cuenta y una seña por alumna"
```

---

### Tarea 12: La ficha de una alumna

**Files:**
- Modify: `src/lib/equipo/dia.ts` (exportar `saludDe`)
- Create: `src/lib/equipo/ficha.ts`
- Test: `tests/equipo-ficha.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-ficha.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, student, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ana: string;
let tomada: string;
let perdida: string;
let reservada: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  const [c1, c2, c3] = [await makeClass(db, studio, '2026-11-24', '08:00'), await makeClass(db, studio, '2026-11-25', '08:00'), await makeClass(db, studio, '2026-11-28', '08:00')];
  tomada = (await book(db, SISTEMA, { studentId: ana, classId: c1 }, DIO)).bookingId;
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, DIO)).bookingId;
  reservada = (await book(db, SISTEMA, { studentId: ana, classId: c3 }, DIO)).bookingId;
  await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, tomada));
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
  await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1' });
});

describe('la ficha', () => {
  it('su paquete en círculos: tomada, perdida (se toca para devolver), reservada y las que le quedan', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.paquete).toMatchObject({ name: '12 clases', classes: 12, quedan: 9, vencido: false });
    expect(f.paquete!.circulos.map((c) => c.estado)).toEqual(['tomada', 'perdida', 'reservada', ...Array(9).fill('queda')]);
    // C15: el círculo de la perdida trae su `puedeDevolver`, aunque la clase quede fuera de las 20 pasadas.
    expect(f.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida, puedeDevolver: true });
    expect(f.clases.proximas.map((c) => c.bookingId)).toEqual([reservada]);
    expect(f.clases.pasadas.map((c) => [c.bookingId, c.puedeDevolver])).toEqual([[perdida, true], [tomada, false]]);
    expect(f.clases.proximas[0].puedeCambiar).toBe(true);
  });
  it('C14: con menos de las horas de cancelar, ya no ofrece «Cambiarla»', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, at('2026-11-28', '04:00')); // 4 horas antes; la regla pide 6
    expect(f.clases.proximas[0].puedeCambiar).toBe(false);
  });
  it('C15: vencido, sin círculos «queda» y quedan 0; Ilimitado, quedan null y sin círculos', async () => {
    const v = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, at('2027-01-05', '10:00'));
    expect(v.paquete).toMatchObject({ vencido: true, quedan: 0 });
    expect(v.paquete!.circulos.some((c) => c.estado === 'queda')).toBe(false);
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, DIO);
    const i = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), bea, NOW);
    expect(i.paquete).toMatchObject({ classes: null, quedan: null, circulos: [] });
  });
  it('Recepción: puede vender, devolver y la nota; no ajustar ni cortesía; sin salud', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.puede).toEqual({ reservar: true, vender: true, cortesia: false, ajustar: false, devolver: true, devolverVencido: false, nota: true, datos: true });
    expect(f.salud).toBeNull();
    expect(f.paquetesParaVender.map((p) => [p.key, p.yaLaTomo])).toEqual([['muestra', false], ['12', false], ['3', false], ['ilimitado', false]]);
  });
  it('Gerencia ve lo de salud y a quién llamar; la nota con quién la escribió', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await guardarNotaAlumna(db, gerencia, { studentId: ana, text: 'Hombro' }, NOW);
    const f = await fichaAlumna(db, gerencia, ana, NOW);
    expect(f.salud).toMatchObject({ lesion: 'Rodilla', emergencia: { nombre: 'Luis' } });
    expect(f.nota).toMatchObject({ texto: 'Hombro', por: gerencia.name });
  });
  it('la coach no entra; una dada de baja o que no existe: «No encontramos a esa alumna.»', async () => {
    await expect(fichaAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow(SIN_PERMISO);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
```

(Si `fillClass`/`book` con `DIO` no deja reservar la clase del 28 porque aún no abre, mover `DIO` o sus fechas para que las tres queden dentro de `abreDias`.)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-ficha.test.ts`
Expected: FAIL.

- [ ] **Step 3: Exportar `saludDe`** en `src/lib/equipo/dia.ts` (`export async function saludDe`), sin cambiarla.

- [ ] **Step 4: `ficha.ts`**

```ts
// src/lib/equipo/ficha.ts
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageAdjustment, packageType, student, studentNote, studentPackage, teamMember, user } from '@/db/schema';
import { saldoResumen, type Saldo } from '@/lib/alumna/saldo';
import { shownName } from '@/lib/audit';
import { loadPackages } from '@/lib/booking/core';
import { cancelKind, movidaDespues } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, termino, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { saludDe, type SaludParaEquipo } from './dia';
import { senaDe, type Sena } from './senas';

export type Circulo =
  | { estado: 'tomada' | 'reservada'; bookingId: string }
  /** La perdida se toca para devolverla: trae aquí si se puede, aunque la clase no esté entre las pasadas que se leen. */
  | { estado: 'perdida'; bookingId: string; puedeDevolver: boolean }
  | { estado: 'queda' };
export type ClaseFicha = {
  bookingId: string; classId: string; localDate: string; time: string; coach: string;
  status: 'reservada' | 'tomada' | 'falta' | 'cancelada_tarde'; devuelta: boolean; puedeDevolver: boolean; puedeCambiar: boolean;
};
export type Ficha = {
  alumna: { id: string; name: string; lastName: string; email: string; phone: string | null; birthDate: string | null; memberSince: string | null; image: string | null };
  sena: Sena | null;
  saldo: Saldo;
  /**
   * El paquete que usa (o el último, si ya no tiene vigente: para devolver con el paquete vencido). Ilimitado: sin círculos
   * y `quedan: null`. Vencido: sin círculos «queda» y `quedan: 0` (las que no usó ya no las puede tomar).
   */
  paquete: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string; vencido: boolean; quedan: number | null; circulos: Circulo[] } | null;
  enFila: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string }[];
  clases: { proximas: ClaseFicha[]; pasadas: ClaseFicha[] };
  /** Solo con «Ver lo de salud en todas las clases» (`salud.ver_todas`); si no, null. */
  salud: SaludParaEquipo | null;
  nota: { texto: string; at: Date; por: string | null } | null;
  puede: { reservar: boolean; vender: boolean; cortesia: boolean; ajustar: boolean; devolver: boolean; devolverVencido: boolean; nota: boolean; datos: boolean };
  /** Lo que se le puede vender (vacío sin «Vender» ni «Cortesía»). La muestra sale apagada si ya la tomó. */
  paquetesParaVender: { key: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; recommended: boolean; yaLaTomo: boolean }[];
};

/** Cuántas clases pasadas trae «Sus clases» (las demás, en «Lo que ha pasado»). */
export const PASADAS_MAX = 20;

/** La ficha de una alumna activa (D-36, 2), con «Ver las alumnas». La salud, con `salud.ver_todas`; la nota, si hay. */
export async function fichaAlumna(db: DbOrTx, e: Equipo, studentId: string, now: Date): Promise<Ficha> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const hoy = studioDate(now);
  const has = (k: Parameters<Equipo['permissions']['has']>[0]) => e.permissions.has(k);
  const rules = await getBookingRules(db);
  const pkgs = await loadPackages(db, studentId);
  const nombres = new Map((await db.select({ id: studentPackage.id, name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).map((p) => [p.id, p.name]));
  // El que usa: el vigente con algo que tomar que vence primero y ya empezó; si no hay, el último que empezó.
  const empezados = pkgs.filter((p) => p.startsOn <= hoy);
  const enUso =
    empezados.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))[0] ??
    empezados.sort((a, b) => (b.grantedAt ?? 0) - (a.grantedAt ?? 0))[0] ??
    null;

  const reservas = await db
    .select({ b: booking, c: classSession, coach: teamMember.name })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada', 'falta', 'cancelada_tarde'])))
    .orderBy(asc(classSession.startsAt));
  const devueltas = new Set(
    (await db.select({ id: packageAdjustment.bookingId }).from(packageAdjustment).where(and(eq(packageAdjustment.studentId, studentId), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt))))
      .map((x) => x.id),
  );
  const perdida = (st: string) => st === 'falta' || st === 'cancelada_tarde';
  const puedeDevolverla = (r: (typeof reservas)[number]) =>
    has('clases.devolver') && perdida(r.b.status) && !devueltas.has(r.b.id) && pkgs.find((p) => p.id === r.b.packageId)?.classes !== null;
  const aClase = (r: (typeof reservas)[number]): ClaseFicha => ({
    bookingId: r.b.id, classId: r.c.id, localDate: r.c.localDate, time: studioTime(r.c.startsAt), coach: r.coach,
    status: r.b.status as ClaseFicha['status'], devuelta: devueltas.has(r.b.id),
    puedeDevolver: puedeDevolverla(r),
    // C14: la misma regla de horas que `moveBooking` (move.ts:75): si la rechazaría, la ficha no la ofrece.
    puedeCambiar:
      has('reservas.alumnas') && r.b.status === 'reservada' && r.c.status === 'programada' &&
      cancelKind(r.c.startsAt, now, rules, movidaDespues(r.c, r.b)) === 'a_tiempo',
  });
  const proximas = reservas.filter((r) => r.b.status === 'reservada' && !termino(r.c, now)).map(aClase);
  const pasadas = reservas.filter((r) => !(r.b.status === 'reservada' && !termino(r.c, now))).reverse().slice(0, PASADAS_MAX).map(aClase);

  let paquete: Ficha['paquete'] = null;
  if (enUso) {
    const suyas = reservas.filter((r) => r.b.packageId === enUso.id);
    const vencido = enUso.expiresOn < hoy;
    // C15: vencido, las que no usó ya no «le quedan»; el Ilimitado guarda 0 en sus movimientos (core.ts:298): no cuenta clases.
    const quedan = enUso.classes === null ? null : vencido ? 0 : Math.max(enUso.balance, 0);
    const circulos: Circulo[] =
      enUso.classes === null
        ? []
        : [
            ...suyas.filter((r) => r.b.status === 'tomada' || (perdida(r.b.status) && !devueltas.has(r.b.id)) || r.b.status === 'reservada')
              .map((r): Circulo =>
                r.b.status === 'tomada' || r.b.status === 'reservada'
                  ? { estado: r.b.status === 'tomada' ? 'tomada' : 'reservada', bookingId: r.b.id }
                  : { estado: 'perdida', bookingId: r.b.id, puedeDevolver: puedeDevolverla(r) },
              ),
            ...Array.from({ length: quedan ?? 0 }, (): Circulo => ({ estado: 'queda' })),
          ];
    paquete = {
      id: enUso.id, name: nombres.get(enUso.id)!, classes: enUso.classes, startsOn: enUso.startsOn, expiresOn: enUso.expiresOn,
      vencido, quedan, circulos,
    };
  }
  const enFila = pkgs.filter((p) => p.startsOn > hoy).sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((p) => ({ id: p.id, name: nombres.get(p.id)!, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn }));

  const [nota] = await db
    .select({ texto: studentNote.text, at: studentNote.updatedAt, por: shownName })
    .from(studentNote)
    .leftJoin(user, eq(user.id, studentNote.updatedBy))
    .where(eq(studentNote.studentId, studentId));
  const salud = has('salud.ver_todas') ? ((await saludDe(db, [studentId])).get(studentId) ?? null) : null;

  const vende = has('paquetes.vender') || has('paquetes.cortesia');
  const tipos = vende ? await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder)) : [];
  const tomoMuestra = tipos.some((t) => t.isTrial) && (await db.select({ id: studentPackage.id }).from(studentPackage).innerJoin(packageType, eq(packageType.id, studentPackage.typeId)).where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true))).limit(1)).length > 0;

  return {
    alumna: { id: s.id, name: s.name, lastName: s.lastName, email: s.email, phone: s.phone, birthDate: s.birthDate, memberSince: s.memberSince, image: s.image },
    sena: senaDe(pkgs, hoy, studioDate(s.createdAt)),
    saldo: saldoResumen(pkgs, hoy),
    paquete,
    enFila,
    clases: { proximas, pasadas },
    salud,
    nota: nota ? { texto: nota.texto, at: nota.at, por: nota.por } : null,
    puede: {
      reservar: has('reservas.alumnas'), vender: has('paquetes.vender'), cortesia: has('paquetes.cortesia'), ajustar: has('saldo.ajustar'),
      devolver: has('clases.devolver'), devolverVencido: has('clases.devolver_vencido'), nota: has('alumnas.nota'), datos: has('alumnas.datos'),
    },
    paquetesParaVender: tipos.map((t) => ({
      key: t.key, name: t.name, classes: t.classes, validityDays: t.validityDays, priceCents: t.priceCents, isTrial: t.isTrial, recommended: t.recommended,
      yaLaTomo: t.isTrial && tomoMuestra,
    })),
  };
}
```

`saludDe(db, ids)` es la lectura que ya respeta el permiso de la alumna (lesión y embarazo solo con su permiso; el contacto de emergencia sí). Si su firma pide otra cosa (revisarla en `dia.ts:164`), llamarla como pida.

«Deshacer» no está en la ficha: sale en el aviso «Listo» justo después de devolver o ajustar, y solo si la respuesta de esa acción trae `puedeDeshacer: true` (tareas 7 y 8: es `false` cuando el cambio movió la fila, C7; el servicio también lo rechaza, tarea 9).

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-ficha.test.ts tests/equipo-dia.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/ficha.ts src/lib/equipo/dia.ts tests/equipo-ficha.test.ts
git commit -m "Panel: la ficha de una alumna con su paquete en círculos, sus clases, sus datos, la nota y lo que puede hacer quien la ve"
```

---

### Tarea 13: Lo que ha pasado

**Files:**
- Create: `src/lib/equipo/historial.ts`
- Test: `tests/equipo-historial.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-historial.test.ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { historialAlumna } from '@/lib/equipo/historial';
import { cambiarPorAlumna, cuando, reservarPorAlumna } from '@/lib/equipo/reservas';
import { deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { comoEquipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { addDays, studioDate, studioInstant } from '@/lib/booking/time';

let db: Db;
let studio: Studio;
let ana: string;
const NOW = at('2026-11-23', '10:00');
/** Todo en efectivo, por el precio de lista. */
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
beforeEach(async () => {
  db = await createTestDb();
  // `makeMember` reparte permisos: el catálogo tiene que estar (llave foránea a `permission`, B7).
  await syncCatalog(db);
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

describe('lo que ha pasado', () => {
  it('cada cosa con quién la hizo, del más nuevo al más viejo; cambiar de clase, en un solo renglón', async () => {
    // Reloj real: los movimientos se fechan con la hora de la base y los cambios del equipo con el `now` del servicio.
    const ahora = () => new Date();
    const dia = (n: number) => addDays(studioDate(new Date()), n);
    const m = await makeMember(db, { name: 'Ximena', role: 'recepcion', permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion] });
    const ximena = await comoEquipo(db, { ...m, role: 'recepcion' });
    await venderPaquete(db, ximena, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, ahora());
    const c1 = await makeClass(db, studio, dia(2), '08:00');
    const c2 = await makeClass(db, studio, dia(3), '08:00');
    const c3 = await makeClass(db, studio, dia(4), '08:00');
    const b1 = (await book(db, alumna(ana), { studentId: ana, classId: c1 }, ahora())).bookingId;
    const b2 = (await reservarPorAlumna(db, ximena, { studentId: ana, classId: c2 }, ahora())).bookingId;
    await cambiarPorAlumna(db, ximena, { studentId: ana, bookingId: b2, toClassId: c3 }, ahora());
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b1));
    const d = await devolverClase(db, ximena, { studentId: ana, bookingId: b1, motivo: 'se_enfermo' }, ahora());
    await deshacerCambio(db, ximena, { studentId: ana, adjustmentId: d.adjustmentId }, ahora());
    const h = await historialAlumna(db, ximena, ana, ahora());
    const etiqueta = (n: number) => cuando({ localDate: dia(n), startsAt: studioInstant(dia(n), '08:00') });
    expect(h.map((r) => r.texto)).toEqual([
      'Ximena deshizo: le regresó una clase',
      'Ximena le regresó una clase · Se enfermó',
      `Ximena la cambió de la clase del ${etiqueta(3)} a la del ${etiqueta(4)}`,
      `Ximena le reservó la clase del ${etiqueta(3)}`,
      `Reservó la clase del ${etiqueta(2)}`,
      'Ximena le vendió 12 clases · $2,100 en efectivo',
    ]);
  });
  it('acomodar la fila por una pausa (+1 «pausa» y −1 «reserva» en la misma reserva) no inventa un «le reservó» (C11)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, NOW);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const r = await book(db, alumna(ana), { studentId: ana, classId: c }, NOW);
    // Lo que escribe fila.ts:186-187, con la misma hora (misma transacción).
    const t = at('2026-11-24', '09:00');
    await db.insert(creditMovement).values([
      { packageId: r.packageId, studentId: ana, delta: 1, reason: 'pausa', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
      { packageId: r.packageId, studentId: ana, delta: -1, reason: 'reserva', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
    ]);
    const textos = (await historialAlumna(db, recepcion, ana, NOW)).map((x) => x.texto);
    expect(textos.filter((x) => x.startsWith('Reservó'))).toHaveLength(1);
    expect(textos).toContain('Su pausa le regresó una clase');
  });
  it('lo que hizo Soporte sale como «El estudio»; un pago mixto dice cuánto con cada forma; sin «Ver las alumnas» no se lee; dada de baja, no se encuentra', async () => {
    const soporte = await comoEquipo(db, { ...(await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: [...DEFAULT_ROLE_TEMPLATES.duena] })), role: 'duena' });
    const pago = { cortesia: false as const, precioVisto: 60000, pagos: [{ method: 'tarjeta' as const, amountCents: 40000 }, { method: 'transferencia' as const, amountCents: 20000 }] };
    await venderPaquete(db, soporte, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago }, NOW);
    expect((await historialAlumna(db, soporte, ana, NOW))[0].texto).toBe('El estudio le vendió 3 clases · $600: $400 con tarjeta y $200 por transferencia');
    await expect(historialAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow();
    const { student } = await import('@/db/schema');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(historialAlumna(db, soporte, ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
```

(`makeMember` acepta `name` y `support`: revisarlo en `tests/helpers/db.ts`.)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-historial.test.ts`
Expected: FAIL.

- [ ] **Step 3: `historial.ts`**

```ts
// src/lib/equipo/historial.ts
import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, packageSale, packageSalePayment, student, studentPackage, user } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { dayMonth } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { cuando } from './reservas';
import { MOTIVO_TEXTO } from './saldo';
import { comoPago, loQueSeLleva } from './ventas';

export type RenglonHistorial = { id: string; at: Date; texto: string };

/** Cuántos renglones trae «Lo que ha pasado». */
export const HISTORIAL_MAX = 60;

/**
 * «Lo que ha pasado» en la ficha (D-36; «Ximena le vendió 12 clases · $2,100 en efectivo»): sus movimientos de clases,
 * cada venta con cuánto y cómo (una o varias formas), cada devolución o ajuste con su motivo (y si se deshizo) y su alta por
 * el equipo, con quién lo hizo. Lo de Soporte y lo del sistema salen como «El estudio» (`shownName`). Los movimientos de
 * devolver y ajustar salen de `package_adjustment` (con su motivo), no de `credit_movement`. Solo alumnas activas, como la
 * ficha. Con «Ver las alumnas».
 */
export async function historialAlumna(db: DbOrTx, e: Equipo, studentId: string, _now: Date): Promise<RenglonHistorial[]> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select({ id: student.id }).from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const quien = (n: string | null) => n ?? 'El estudio';
  // `k` desempata los renglones con la misma hora (dentro de una transacción la base da la misma a todo): el que se
  // armó después va arriba. Los de cada fuente se leen en orden (`createdAt` y luego `orden`).
  const out: (RenglonHistorial & { k: number })[] = [];
  let k = 0;

  const pagos = new Map<string, { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[]>();
  for (const p of await db
    .select({ saleId: packageSalePayment.saleId, method: packageSalePayment.method, amountCents: packageSalePayment.amountCents })
    .from(packageSalePayment)
    .innerJoin(packageSale, eq(packageSale.id, packageSalePayment.saleId))
    .where(eq(packageSale.studentId, studentId))
    .orderBy(asc(packageSalePayment.method))) {
    pagos.set(p.saleId, [...(pagos.get(p.saleId) ?? []), { method: p.method, amountCents: p.amountCents }]);
  }

  const movs = await db
    .select({ m: creditMovement, c: classSession, bCreated: booking.createdAt, pkgName: studentPackage.name, pkgClasses: studentPackage.classes, por: shownName, venta: packageSale })
    .from(creditMovement)
    .innerJoin(studentPackage, eq(studentPackage.id, creditMovement.packageId))
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(user, eq(user.id, creditMovement.actorId))
    .leftJoin(packageSale, and(eq(packageSale.packageId, creditMovement.packageId), eq(creditMovement.reason, 'alta')))
    .where(and(eq(creditMovement.studentId, studentId), inArray(creditMovement.reason, ['alta', 'reserva', 'cambio', 'cancelacion', 'cancelacion_tarde', 'clase_cancelada', 'pausa'])))
    .orderBy(asc(creditMovement.createdAt));

  // C11: acomodar la fila por una pausa escribe «pausa» +1 y «reserva» −1 sobre la misma reserva, en la misma transacción
  // (fila.ts:186-187): ese «reserva» no lo hizo nadie y no sale.
  const deUnaPausa = new Set(movs.filter((x) => x.m.reason === 'pausa').map((x) => `${x.m.bookingId}|${x.m.createdAt.getTime()}`));
  // C11: cambiar de clase escribe dos «cambio» en la misma transacción (move.ts:89, la vieja; book.ts:66, la nueva), con la
  // misma hora de la base: van juntos en un renglón. La vieja es la reserva más antigua del par.
  const cambios = new Map<number, (typeof movs)[number][]>();
  for (const x of movs.filter((x) => x.m.reason === 'cambio')) cambios.set(x.m.createdAt.getTime(), [...(cambios.get(x.m.createdAt.getTime()) ?? []), x]);

  for (const { m, c, pkgName, pkgClasses, por, venta } of movs) {
    if (m.reason === 'reserva' && deUnaPausa.has(`${m.bookingId}|${m.createdAt.getTime()}`)) continue;
    const equipo = m.actorKind === 'equipo';
    const clase = c ? ` la clase del ${cuando(c)}` : ' una clase';
    const que = loQueSeLleva({ name: pkgName, classes: pkgClasses });
    let texto: string | null;
    switch (m.reason) {
      case 'alta':
        if (venta?.cortesia) texto = `${quien(por)} le dio ${que} de cortesía`;
        else if (venta) texto = `${quien(por)} le vendió ${que} · ${comoPago(venta.totalCents, pagos.get(venta.id) ?? [])}`;
        // Sin venta: lo dio el equipo sin cobro anotado (o el sistema): dice quién (menor 8).
        else texto = `${equipo ? quien(por) : 'El estudio'} le dio ${que}`;
        break;
      case 'reserva':
        texto = equipo ? `${quien(por)} le reservó${clase}` : `Reservó${clase}`;
        break;
      case 'cambio': {
        const key = m.createdAt.getTime();
        const par = cambios.get(key);
        if (par?.length === 2) {
          cambios.delete(key); // el otro del par ya no sale
          const [vieja, nueva] = [...par].sort((x, y) => (x.bCreated?.getTime() ?? 0) - (y.bCreated?.getTime() ?? 0));
          const de = vieja.c ? `la clase del ${cuando(vieja.c)}` : 'una clase';
          const a = nueva.c ? `la del ${cuando(nueva.c)}` : 'otra';
          texto = equipo ? `${quien(por)} la cambió de ${de} a ${a}` : `Se cambió de ${de} a ${a}`;
        } else if (!par) {
          texto = null; // ya salió con su par
        } else {
          texto = equipo ? `${quien(por)} la cambió a${clase}` : `Se cambió a${clase}`;
        }
        break;
      }
      case 'cancelacion':
        texto = equipo ? `${quien(por)} canceló a tiempo${clase}` : `Canceló a tiempo${clase}`;
        break;
      case 'cancelacion_tarde':
        texto = equipo ? `${quien(por)} canceló tarde${clase}` : `Canceló tarde${clase}`;
        break;
      case 'clase_cancelada':
        texto = `El estudio canceló${clase}`;
        break;
      default:
        texto = 'Su pausa le regresó una clase';
    }
    if (texto) out.push({ id: m.id, at: m.createdAt, texto, k: k++ });
  }

  const deshizo = alias(user, 'deshizo');
  const ajustes = await db
    .select({ a: packageAdjustment, por: shownName, porDeshacer: deshizo.name, soporteDeshacer: deshizo.support })
    .from(packageAdjustment)
    .leftJoin(user, eq(user.id, packageAdjustment.createdBy))
    .leftJoin(deshizo, eq(deshizo.id, packageAdjustment.undoneBy))
    .where(eq(packageAdjustment.studentId, studentId))
    .orderBy(asc(packageAdjustment.orden));
  for (const { a, por, porDeshacer, soporteDeshacer } of ajustes) {
    const lo =
      a.kind === 'devolver'
        ? `le regresó una clase${a.expiresAfter !== a.expiresBefore ? ` y le dio hasta el ${dayMonth(a.expiresAfter)}` : ''}`
        : [a.classesDelta !== 0 ? `ajustó sus clases (${a.classesDelta > 0 ? '+' : ''}${a.classesDelta})` : null, a.expiresAfter !== a.expiresBefore ? `movió su vencimiento al ${dayMonth(a.expiresAfter)}` : null]
            .filter(Boolean)
            .join(' y ');
    out.push({ id: a.id, at: a.createdAt, texto: `${quien(por)} ${lo} · ${MOTIVO_TEXTO[a.reason]}`, k: k++ });
    if (a.undoneAt) out.push({ id: `${a.id}-deshecho`, at: a.undoneAt, texto: `${quien(soporteDeshacer ? null : porDeshacer)} deshizo: ${lo}`, k: k++ });
  }

  const altas = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, por: shownName })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, studentId), eq(auditLog.action, 'alumna.alta')));
  for (const a of altas) out.push({ id: a.id, at: a.at, texto: `${quien(a.por)} la dio de alta`, k: k++ });

  return out
    .sort((x, y) => y.at.getTime() - x.at.getTime() || y.k - x.k)
    .slice(0, HISTORIAL_MAX)
    .map(({ id, at, texto }) => ({ id, at, texto }));
}
```

Notas para quien programa:
- El renglón del cambio: el `Map` `cambios` se vacía al escribir el par, así sale una sola vez. Si el par trae dos paquetes distintos, el texto es el mismo (es de la clase, no del paquete).
- `shownName` es la expresión de `audit.ts:8` sobre la tabla `user` (sin alias). Por eso «quién deshizo» se arma con el alias y su columna `support` a mano.
- Empates de hora: `k` sigue el orden de lectura (movimientos por `createdAt`, cambios por `orden`), no la hora de otro reloj (menor 9).

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-historial.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/historial.ts tests/equipo-historial.test.ts
git commit -m "Panel: lo que ha pasado en la ficha, con quién hizo cada cosa, cuánto pagó y por qué se devolvió o ajustó"
```

---

### Tarea 14: Acciones de servidor

**Files:**
- Create: `src/app/panel/alumnas/actions.ts`
- Test: `tests/equipo-acciones-alumnas.test.ts` (nuevo)

Antes: leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md`.

- [ ] **Step 1: Escribir la prueba que falla** (misma base que `tests/equipo-acciones.test.ts`: sesión de prueba con `vi.mock('@/lib/session')`, `revalidatePath` vacío y `globalThis.__lumaDb`)

```ts
// tests/equipo-acciones-alumnas.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { makeStudent, makeStudio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));

const A = await import('@/app/panel/alumnas/actions');
const BAD = { ok: false, message: 'Revisa los datos.' };
const efectivo = (cents: number) => ({ cortesia: false, precioVisto: cents, pagos: [{ method: 'efectivo', amountCents: cents }] });
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1' });
  state.session = null;
});
const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};

describe('acciones de Alumnas', () => {
  it('alta: el doble envío devuelve la misma; el correo repetido llega con su campo y su código; la ficha se busca por correo', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const datos = { name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' };
    const altaId = crypto.randomUUID();
    const r = await A.darDeAltaAction({ altaId, datos });
    expect(r.ok).toBe(true);
    expect(await A.darDeAltaAction({ altaId, datos })).toEqual(r);
    expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos })).toEqual({ ok: false, message: 'Ese correo ya es de otra alumna.', field: 'email', code: 'correo_existe' });
    expect(await A.alumnaPorCorreoAction('LUCIA@correo.mx')).toMatchObject({ ok: true, data: { name: 'Lucía' } });
    expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos: { ...datos, phone: '12' } })).toMatchObject({ ok: false, field: 'datos.phone', message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(await A.darDeAltaAction({ datos })).toEqual(BAD); // sin `altaId`
  });
  it('llegó sin reserva: el celular mal escrito de una alumna nueva llega a su campo (C12)', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const nueva = { tipo: 'nueva', datos: { name: 'Lucía', lastName: 'Gómez', phone: '12', email: 'lucia@correo.mx' } };
    const r = await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: nueva, paquete: { ventaId: crypto.randomUUID(), typeKey: '12', pago: efectivo(210000) }, llegada: true });
    expect(r).toMatchObject({ ok: false, field: 'alumna.datos.phone', message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: { tipo: 'otra' }, llegada: true })).toEqual(BAD);
  });
  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await A.fichaAlumnaAction(5 as never)).toEqual(BAD);
    expect(await A.listaAlumnasAction({ filtro: 'raras', q: '' } as never)).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: 'x', motivo: 'se_enfermo' })).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: crypto.randomUUID(), motivo: 'porque' } as never)).toEqual(BAD);
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), quedan: 201, motivo: 'otro' })).toEqual(BAD);
    const ventaId = crypto.randomUUID();
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId, typeKey: '12', pago: { cortesia: false, precioVisto: 1, pagos: [{ method: 'cheque', amountCents: 1 }] } })).toEqual(BAD);
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId, typeKey: '12', pago: { cortesia: false, precioVisto: 1, pagos: [] } })).toMatchObject({ ok: false, message: 'Elige cómo paga.' });
    expect(
      await A.venderPaqueteAction({ studentId: ana, ventaId, typeKey: '12', pago: { cortesia: false, precioVisto: 2, pagos: [{ method: 'efectivo', amountCents: 1 }, { method: 'efectivo', amountCents: 1 }] } }),
    ).toMatchObject({ ok: false, message: 'Cada forma de pago va una sola vez.' });
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: 'x', typeKey: '12', pago: efectivo(210000) })).toEqual(BAD);
  });
  it('en «Ver como» no guarda; lo de salud en la ficha solo si la cuenta real lo puede ver', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(gerencia, recepcion);
    expect(await A.guardarNotaAlumnaAction({ studentId: ana, text: 'hola' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    const f = await A.fichaAlumnaAction(ana);
    expect(f.ok && f.data.salud).toBeNull(); // la persona vista (Recepción) no ve salud
    await entra(gerencia);
    const g = await A.fichaAlumnaAction(ana);
    expect(g.ok && g.data.salud).toMatchObject({ lesion: 'Rodilla' });
  });
  it('corregir datos y vender, de punta a punta', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await A.corregirDatosAction({ studentId: ana, lastName: 'Ruiz' })).toEqual({ ok: true, data: undefined });
    expect((await db.select().from(student).where(eq(student.id, ana)))[0].lastName).toBe('Ruiz');
    const venta = { studentId: ana, ventaId: crypto.randomUUID(), typeKey: '12', pago: efectivo(210000) };
    const r = await A.venderPaqueteAction(venta);
    expect(r).toMatchObject({ ok: true, data: { totalCents: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } });
    expect(await A.venderPaqueteAction(venta)).toEqual(r); // doble clic: la misma venta
    const mixto = { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 10000 }, { method: 'transferencia', amountCents: 50000 }] };
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: crypto.randomUUID(), typeKey: '3', pago: mixto })).toMatchObject({ ok: true, data: { totalCents: 60000 } });
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-acciones-alumnas.test.ts`
Expected: FAIL (no existe el archivo de acciones).

- [ ] **Step 3: `actions.ts`**

```ts
// src/app/panel/alumnas/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { alumnaPorCorreo, corregirDatos, darDeAlta, datosCambioSchema, datosSchema } from '@/lib/equipo/alumna-datos';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { historialAlumna } from '@/lib/equipo/historial';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { DIAS_VENCIDO, MOTIVOS_AJUSTAR, MOTIVOS_DEVOLVER, QUEDAN_MAX, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { FILTROS } from '@/lib/equipo/senas';
import { entrada, id, idAlumna, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
import { darDeAltaConPaquete, paqueteSchema, venderPaquete } from '@/lib/equipo/ventas';

/*
 * Acciones del panel para Alumnas (sin páginas todavía). Solo traducen: sesión → `Equipo` → servicio → ActionResult. Leer
 * usa a la persona que se ve («Ver como», con `permisosParaLeer`: lo de salud solo si la cuenta real lo puede ver); guardar,
 * la cuenta real. Cada servicio revisa su permiso; aquí solo la forma de lo que llega (zod). Sin `export type`.
 */

const opcionalId = z.union([id, z.literal(''), z.null()]).optional().transform((v) => v || undefined);
const listaSchema = z.object({ filtro: z.enum(FILTROS), q: texto.max(200).optional().default('') });
// `altaId` (uuid que genera la pantalla al abrir «Alumna nueva») hace que el doble envío sin paquete devuelva la misma alumna;
// con paquete, eso lo hace el `ventaId` del paquete (C3).
const altaSchema = z.object({ altaId: id, datos: datosSchema, paquete: paqueteSchema.optional() });
const corregirSchema = z.object({ studentId: idAlumna }).and(datosCambioSchema);
const venderSchema = z.object({ studentId: idAlumna }).and(paqueteSchema);
const recibirSchema = z.object({
  classId: id,
  reformerId: opcionalId,
  // C12: con `discriminatedUnion`, el error de un campo de la nueva llega con su ruta (`alumna.datos.phone`); con `union`,
  // zod 4 da `invalid_union` en `['alumna']` y la pantalla no sabría qué marcar. Se traduce a la forma del servicio.
  alumna: z
    .discriminatedUnion('tipo', [z.object({ tipo: z.literal('existe'), studentId: idAlumna }), z.object({ tipo: z.literal('nueva'), datos: datosSchema })])
    .transform((a) => (a.tipo === 'existe' ? { studentId: a.studentId } : { nueva: a.datos })),
  paquete: paqueteSchema.optional(),
  llegada: z.boolean(),
});
const devolverSchema = z.object({
  studentId: idAlumna,
  bookingId: id,
  motivo: z.enum(MOTIVOS_DEVOLVER),
  dias: z.union([z.literal(DIAS_VENCIDO[0]), z.literal(DIAS_VENCIDO[1]), z.literal(DIAS_VENCIDO[2])]).optional(),
});
const ajustarSchema = z.object({
  studentId: idAlumna,
  packageId: id,
  quedan: z.number().int().min(0).max(QUEDAN_MAX).optional(),
  vence: z.string().refine(isRealDate).optional(),
  motivo: z.enum(MOTIVOS_AJUSTAR),
});
const deshacerSchema = z.object({ studentId: idAlumna, adjustmentId: id });
// La nota mide su largo en el servicio (después de recortar); aquí solo se frena lo que no es texto o es enorme.
const notaSchema = z.object({ studentId: idAlumna, text: texto.max(4000) });
const correoSchema = texto.max(254);

const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function listaAlumnasAction(input: { filtro: string; q?: string }) {
  return runEquipoRead(async (e) => listaAlumnas(db, e, entrada(listaSchema, input), new Date()));
}
export async function fichaAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => fichaAlumna(db, e, entrada(idAlumna, studentId), new Date()));
}
export async function historialAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => historialAlumna(db, e, entrada(idAlumna, studentId), new Date()));
}
export async function alumnaPorCorreoAction(email: string) {
  return runEquipoRead(async (e) => alumnaPorCorreo(db, e, entrada(correoSchema, email)));
}

/** «Alumna nueva»: con paquete o «Sin paquete por ahora». Si el correo ya existe: `code: 'correo_existe'`, campo `email`. */
export async function darDeAltaAction(input: unknown) {
  return refrescar(
    await runEquipoAction(async (e) => {
      const v = entrada(altaSchema, input);
      return v.paquete
        ? darDeAltaConPaquete(db, e, { datos: v.datos, paquete: v.paquete }, new Date())
        : darDeAlta(db, e, { altaId: v.altaId, datos: v.datos }, new Date());
    }),
  );
}
export async function corregirDatosAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => corregirDatos(db, e, entrada(corregirSchema, input), new Date())));
}
export async function venderPaqueteAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => venderPaquete(db, e, entrada(venderSchema, input), new Date())));
}
/** «Llegó sin reserva» (`llegada: true`) y reservarle a una alumna sin clases con su paquete (`llegada: false`). */
export async function recibirAlumnaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => recibirAlumna(db, e, entrada(recibirSchema, input), new Date())));
}
export async function devolverClaseAction(input: { studentId: string; bookingId: string; motivo: string; dias?: number }) {
  return refrescar(await runEquipoAction(async (e) => devolverClase(db, e, entrada(devolverSchema, input), new Date())));
}
export async function ajustarPaqueteAction(input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: string }) {
  return refrescar(await runEquipoAction(async (e) => ajustarPaquete(db, e, entrada(ajustarSchema, input), new Date())));
}
export async function deshacerCambioAction(input: { studentId: string; adjustmentId: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerCambio(db, e, entrada(deshacerSchema, input), new Date())));
}
export async function guardarNotaAlumnaAction(input: { studentId: string; text: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarNotaAlumna(db, e, entrada(notaSchema, input), new Date())));
}
```

`entrada` devuelve el campo con su ruta (`datos.phone`, `alumna.datos.phone`, `pago.pagos`): así la pantalla sabe qué campo marcar. Si zod 4 pone otra ruta en `z.object(…).and(…)`, ajustar la prueba a la que dé y anotarlo. La pantalla genera `altaId` y `ventaId` (`crypto.randomUUID()`) una vez al abrir el camino y los manda igual en cada intento.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-acciones-alumnas.test.ts tests/equipo-acciones.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint, build y commit**

```bash
P exec tsc --noEmit; P lint; P build
git add src/app/panel/alumnas/actions.ts tests/equipo-acciones-alumnas.test.ts
git commit -m "Panel: acciones de servidor de Alumnas (lista, ficha, lo que ha pasado, alta, datos, vender, llegada, devolver, ajustar, deshacer y nota)"
```

---

### Tarea 15: Postgres real y lo que se encima

**Files:**
- Create: `tests/pg/panel-alumnas.pg.test.ts`

Con el mismo arranque que `tests/pg/panel.pg.test.ts` (`startRealPostgres`, `makeStudio`, `makeEquipo`, `overlapTools`, `holdStudent`, `holdClass`, `reason`). Cada caso dice su `hold` (C13): la otra conexión toma ese candado, las operaciones se forman detrás y, con `inOrder`, Postgres las deja pasar en el orden del arreglo. Cada caso usa sus propios días y alumnas.

- [ ] **Step 1: Escribir los casos**

```ts
// tests/pg/panel-alumnas.pg.test.ts
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { booking, classSession, packageSale, student, studentPackage } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { CorreoExisteError, darDeAlta, datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { CAMBIO_DESPUES, CLASE_CANCELADA, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { CONCURRENT_CHANGE } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
/** Las altas no tienen fila de alumna que bloquear todavía: se bloquea la tabla para que los dos `insert` se formen. */
const holdStudentTable = (tx: Tx) => tx.execute(sql`lock table student in share row exclusive mode`);

async function withPackage(name: string, typeKey = '12', now = NOW) {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, now);
  return { id, pkg };
}
/** Una reserva suya que quedó como falta. */
async function faltaEn(studentId: string, date: string, time: string) {
  const cls = await makeClass(ctx.db, studio, date, time);
  const b = (await book(ctx.db, alumna(studentId), { studentId, classId: cls }, NOW)).bookingId;
  await ctx.db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b));
  return { cls, b };
}

describe('Alumnas del panel con Postgres real', () => {
  it('1. dos devoluciones de la misma clase a la vez: una entra, la otra «Esa clase ya se le devolvió.»; el saldo sube 1', async () => {
    const s = await withPackage('Devuelta dos veces');
    const { cls, b } = await faltaEn(s.id, '2026-11-25', '08:00');
    const antes = await balanceOf(ctx.db, s.pkg);
    const devolver = () => devolverClase(ctx.newDb(), recepcion, { studentId: s.id, bookingId: b, motivo: 'se_enfermo' }, NOW);
    const r = await overlap<unknown>(holdClass(cls), [devolver, devolver]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe('Esa clase ya se le devolvió.');
    expect(await balanceOf(ctx.db, s.pkg)).toBe(antes + 1);
  });

  it('2. dos altas con el mismo correo a la vez: una entra, la otra «Ese correo ya es de otra alumna.»; una sola fila', async () => {
    const datos = datosSchema.parse({ name: 'Doble', lastName: 'Alta', phone: '9982145531', email: 'doble.alta@correo.mx' });
    const alta = () => darDeAlta(ctx.newDb(), recepcion, { altaId: randomUUID(), datos }, NOW);
    const r = await overlap<unknown>(holdStudentTable, [alta, alta]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const err = reason(r.find((x) => x.status === 'rejected')!);
    expect(err).toBeInstanceOf(CorreoExisteError);
    expect(err).toMatchObject({ code: 'correo_existe' });
    expect(await ctx.db.select().from(student).where(eq(student.email, 'doble.alta@correo.mx'))).toHaveLength(1);
  });

  it('3. «Llegó sin reserva» contra una alumna que toma el último lugar, en los dos órdenes; si la llegada pierde, no queda nada', async () => {
    for (const [primero, date, correo] of [
      ['llegada', '2026-11-29', 'llega.primero@correo.mx'],
      ['alumna', '2026-11-30', 'llega.despues@correo.mx'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, date, '08:00');
      const llena = await fillClass(ctx.db, cls, NOW);
      await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'a_tiempo' }, NOW);
      const otra = await withPackage(`Último lugar ${primero}`);
      const nueva = datosSchema.parse({ name: 'Llega', lastName: primero, phone: '9982145532', email: correo });
      const llegar = () =>
        recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { nueva }, paquete: { ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, llegada: true }, at(date, '08:10'));
      const reservar = () => book(ctx.newDb(), alumna(otra.id), { studentId: otra.id, classId: cls }, at(date, '07:00'));
      const r = await overlap<unknown>(holdClass(cls), primero === 'llegada' ? [llegar, reservar] : [reservar, llegar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(r[1]), primero).toMatch(/llena|lugar/);
      const [s] = await ctx.db.select().from(student).where(eq(student.email, correo));
      if (primero === 'llegada') {
        expect(s).toBeDefined();
        expect(await ctx.db.select().from(packageSale).where(eq(packageSale.studentId, s.id))).toHaveLength(1);
      } else {
        expect(s, primero).toBeUndefined(); // ni la alumna nueva ni su venta
      }
    }
  });

  it('4. devolver contra corregir la lista de esa misma clase (C8), en los dos órdenes: nunca devuelta y tomada a la vez', async () => {
    for (const [primero, date] of [
      ['devolver', '2026-11-24'],
      ['lista', '2026-11-26'],
    ] as const) {
      const s = await withPackage(`Lista ${primero}`);
      const { cls, b } = await faltaEn(s.id, date, '08:00');
      await ctx.db.update(classSession).set({ closedAt: at(date, '09:00') }).where(eq(classSession.id, cls));
      const luego = at(date, '10:00');
      const devolver = () => devolverClase(ctx.newDb(), recepcion, { studentId: s.id, bookingId: b, motivo: 'error_nuestro' }, luego);
      const lista = () => markAttendance(ctx.newDb(), { kind: 'equipo', id: gerencia.id }, { bookingId: b, mark: 'llego' }, luego);
      const r = await overlap<unknown>(holdClass(cls), primero === 'devolver' ? [devolver, lista] : [lista, devolver], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      const [bk] = await ctx.db.select().from(booking).where(eq(booking.id, b));
      if (primero === 'devolver') {
        expect(motivo(r[1])).toBe('Esa clase ya se le devolvió.');
        expect(bk.status).toBe('falta');
        expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
      } else {
        expect(motivo(r[1])).toBe('Esa clase no se perdió: no hay nada que devolver.');
        expect(bk.status).toBe('tomada');
        expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      }
      expect(await invariantesReservas(ctx.db, s.id, luego), primero).toEqual([]);
    }
  });

  it('5. deshacer una devolución contra reservar con esa clase, en los dos órdenes: el saldo nunca queda en −1', async () => {
    for (const [primero, d1, d2] of [
      ['deshacer', '2026-11-25', '2026-11-27'],
      ['reservar', '2026-11-26', '2026-11-28'],
    ] as const) {
      const s = await withPackage(`Deshacer ${primero}`);
      const { b } = await faltaEn(s.id, d1, '10:00');
      await ajustarPaquete(ctx.db, gerencia, { studentId: s.id, packageId: s.pkg, quedan: 0, motivo: 'correccion' }, NOW);
      const { adjustmentId } = await devolverClase(ctx.db, gerencia, { studentId: s.id, bookingId: b, motivo: 'otro' }, NOW);
      expect(await balanceOf(ctx.db, s.pkg)).toBe(1);
      const c2 = await makeClass(ctx.db, studio, d2, '10:00');
      const deshacer = () => deshacerCambio(ctx.newDb(), gerencia, { studentId: s.id, adjustmentId }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: c2 }, NOW);
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(r[1])).toBe(primero === 'deshacer' ? 'No te quedan clases para este día.' : CAMBIO_DESPUES);
      expect(await balanceOf(ctx.db, s.pkg), primero).toBe(0);
    }
  });

  it('6. vender contra ajustar a la misma alumna: ninguno se traba y el nuevo espera detrás del ajustado', async () => {
    const s = await withPackage('Vender y ajustar');
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId: randomUUID(), typeKey: '3', pago: efectivo(60000) }, NOW);
    const ajustar = () => ajustarPaquete(ctx.newDb(), gerencia, { studentId: s.id, packageId: s.pkg, quedan: 5, motivo: 'correccion' }, NOW);
    const r = await overlap<unknown>(holdStudent(s.id), [vender, ajustar]);
    expect(r.map((x) => motivo(x))).not.toContain(CONCURRENT_CHANGE);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const nuevo = (await ctx.db.select().from(studentPackage).where(and(eq(studentPackage.studentId, s.id)))).find((p) => p.id !== s.pkg)!;
    expect(nuevo.followsId).toBe(s.pkg);
    expect(await balanceOf(ctx.db, s.pkg)).toBe(5);
    expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
  });

  it('7. la misma venta dos veces a la vez (mismo `ventaId`): las dos responden con la misma; un solo paquete y una sola venta (C3)', async () => {
    const s = await withPackage('Doble clic');
    const ventaId = randomUUID();
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId, typeKey: '3', pago: efectivo(60000) }, NOW);
    const r = await overlap<{ packageId: string }>(holdStudent(s.id), [vender, vender]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const [x, y] = r as PromiseFulfilledResult<{ packageId: string }>[];
    expect(y.value.packageId).toBe(x.value.packageId);
    expect(await ctx.db.select().from(packageSale).where(eq(packageSale.studentId, s.id))).toHaveLength(1);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, s.id))).toHaveLength(2); // el de 12 y el vendido
  });

  it('8. deshacer una devolución contra cancelar esa clase, en los dos órdenes: la clase regresa una sola vez (revisión en xhigh, 1)', async () => {
    // Devolver y cancelar la clase bloquean la clase: no se enciman. Deshacer bloquea solo a la alumna, y cancelar la clase
    // también la bloquea antes de leer las devoluciones: se forman detrás de ella.
    for (const [primero, date] of [
      ['deshacer', '2026-11-27'],
      ['cancelar', '2026-11-28'],
    ] as const) {
      const s = await withPackage(`Cancelada ${primero}`);
      const { cls, b } = await faltaEn(s.id, date, '18:00');
      const luego = at(date, '19:30'); // ya terminó, el mismo día: todavía se cancela
      const antes = await balanceOf(ctx.db, s.pkg); // 11
      const { adjustmentId } = await devolverClase(ctx.db, recepcion, { studentId: s.id, bookingId: b, motivo: 'otro' }, luego);
      const deshacer = () => deshacerCambio(ctx.newDb(), recepcion, { studentId: s.id, adjustmentId }, luego);
      const cancelar = () => cancelClass(ctx.newDb(), SISTEMA, { classId: cls }, luego);
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'deshacer' ? [deshacer, cancelar] : [cancelar, deshacer], { inOrder: true });
      if (primero === 'deshacer') {
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']); // deshecha, y la cancelación le regresa la clase
      } else {
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1])).toBe(CLASE_CANCELADA);
      }
      expect(await balanceOf(ctx.db, s.pkg), primero).toBe(antes + 1);
      expect(await invariantesReservas(ctx.db, s.id, luego), primero).toEqual([]);
    }
  });
});
```

El caso 4 de la versión anterior («devolver contra el reloj que cierra la clase, con el paquete vencido») no puede pasar: una clase que el reloj cierra hoy no es de un paquete ya vencido. Lo que sí se encima es devolver contra corregir la lista de esa misma clase (C8), y ese es el caso 4.

- [ ] **Step 2: Correrlos**

Run: `P test:pg tests/pg/panel-alumnas.pg.test.ts`
Expected: PASS. Si uno falla, `superpowers:systematic-debugging` antes de cambiar el servicio. Si un `overlap` no llega a juntar sus esperas (`Las operaciones no llegaron a esperar el candado`), revisar que el `hold` sea el primer candado que toma cada operación.

- [ ] **Step 3: Toda la batería de Postgres**

Run: `P test:pg`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add tests/pg/panel-alumnas.pg.test.ts
git commit -m "Panel: Alumnas con Postgres real (devoluciones, altas, llegadas y ventas que se enciman, devolver contra la lista, deshacer contra reservar)"
```

---

### Tarea 16: Cierre

**Files:**
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (reglas y sección 11)

- [ ] **Step 1: La spec.** En la sección donde están las reglas del panel (buscar con `grep -n "panel" docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md | head`), sumar un apartado «Alumnas en el panel (2026-12-07)» con las decisiones 3 a 14 de este plan, una por renglón, en el formato de las de al lado (las que decidió el usuario el 2026-12-07 lo dicen así).

En la **sección 11** («Dudas para las dueñas»), sumar al final, justo antes de `## 12.`, un bloque. Ubicar los dos encabezados con `grep -n "^## 11\.\|^## 12\." docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, no por número de renglón (otras ramas la cambian):

```md
Salieron del bloque 2 del panel (Alumnas, 2026-12-06) y de su servidor (2026-12-07); lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Devolver una clase:** ¿qué cubre y con qué motivos? (dibujado: la que faltó o canceló tarde; «Se enfermó», «Error nuestro», «Cortesía», «Otro»).
- **Paquete vencido:** ¿se puede devolver una clase de un paquete que ya venció, y cuántos días se le dan? (dibujado: sí, solo Gerencia, 7, 15 o 30 días desde hoy).
- **Ajustar:** ¿qué puede ajustar Gerencia y hasta cuánto? (decidido: las clases que le quedan, de 0 a 200, y el día en que vence).
- **Nota de la alumna:** ¿la coach también la escribe? (dibujado: no; la ve en su clase).
- **Cambiarla de clase:** ¿el equipo la puede cambiar sin costo con menos de 6 horas? (hoy: no, como a la alumna).
- **Formas de pago en mostrador:** ¿efectivo, tarjeta en la terminal y transferencia, o hay otra? (decidido por el usuario el 2026-12-07: se puede pagar una venta con varias a la vez).
- **Cortesía:** ¿hay paquetes de cortesía y quién los da? (dibujado: solo Gerencia).
- **Avisos a la alumna:** ¿le llega un aviso cuando el equipo le vende un paquete, le devuelve una clase o le ajusta el paquete? (decidido: no; lo ve en Tus movimientos).
- **Deshacer una venta:** ¿quién puede anular una venta hecha por error y cómo se regresa el dinero? (decidido por el usuario el 2026-12-07: en el 2 no se deshace; va con Caja, 3c).
- **Llegó sin reserva:** ¿hasta cuándo se puede recibir a alguien sin reserva? (decidido por el usuario el 2026-12-07: hasta que termina la clase, solo en clases de hoy que el reloj no haya cerrado, y sin aviso a la alumna).
- **Devolver con el paquete vencido:** ¿regresan también las clases que no usó? (decidido por el usuario el 2026-12-07: no; queda exactamente con la clase devuelta y los días que se le den).
- **«Nuevas» y «Vencen pronto»:** ¿cuántos días cuentan? (decidido: 30 y 5).
```

- [ ] **Step 2: Toda la batería**

Run, uno por uno: `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint`, `P build`, y el navegador completo: `$env:E2E_PORT='3106'; P test:e2e`.
Expected: todo en verde. Si el navegador falla en `reservar.alumna.ts:42` en lunes, es la falla conocida de la ruta (ola 1a), no de esta rama: anotarlo sin arreglarlo aquí.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md
git commit -m "Spec 2A: reglas de Alumnas en el panel y sus dudas para las dueñas"
git log --format=%B reservas-2..HEAD | grep -ci claude   # debe dar 0
```

- [ ] **Step 4: Fuera del repo (lo hace la sesión principal, no un subagente):** la memoria `luma-permisos` (los nueve permisos aprobados y programados, con su tabla), `luma\RUTA-EJECUCION-2.md` (nota de estado: 1c programado, sin unir ni subir) y la tabla de olas de `luma\HOJA-DE-RUTA.md`. No une ni sube: pide el OK del usuario.

---

## Revisión propia contra lo pedido

- **Lista y ficha con sus datos:** tareas 11 (lista, filtros, señas, búsqueda por teléfono), 12 (ficha) y 13 (lo que ha pasado).
- **Alta por el equipo con celular internacional:** tarea 4 (`datosSchema` con `normalizePhone`; prueba con +1); alta con paquete en la 5.
- **Llegó sin reserva:** tareas 3 (ventana y transacción) y 6.
- **Devolver una clase:** tarea 7 (y con el paquete vencido); deshacer en la 9.
- **Ajustar el saldo:** tarea 8; deshacer en la 9.
- **Vender un paquete:** tarea 5, con una o varias formas de pago (decisión 14); lo de Caja (recibo, corte, devolver dinero, deshacer una venta) queda para el 3c (decisión 6).
- **Nota por alumna:** tarea 10 (y en la lista de la clase).
- **Corregir sus datos:** tarea 4 (con aviso al correo de antes).
- **Permisos nuevos y su reparto en `scripts/release.ts`:** tarea 1.
- **«Ya es alumna y no tiene clases» dentro de reservar por ella:** tarea 6 (`llegada: false`).
- **Dudas para las dueñas:** tarea 16, sección 11 de la spec 2A.
- **Migración:** solo la de la tarea 2 (cuatro tablas), que pide el OK del usuario antes de programar.

## Cambios por la revisión del 2026-12-07

Revisión: `luma\research\revisiones\plan-panel-alumnas-2026-12-07.md`. Respuestas del usuario a sus 8 preguntas (2026-12-07): 1 a (vender sin «Deshacer»), 2 a (celular obligatorio), 3 a (hasta que termina, hoy y no cerrada), 4 a (15 minutos, nada cambió después), 5 a (vencido: queda con esa clase), 6 **pagos mixtos desde ya** (tabla de pagos aparte), 7 a (sin avisos al recibirla), 8 a (en fila no se ajusta).

**Bloquean:**
- B1: la prueba del esquema llama `syncCatalog` antes de `makeMember` (tarea 2).
- B2: las dos llamadas de las 7:58 usan `{ ...DEFAULT_BOOKING_RULES, cierraMinutos: 10 }` (tarea 3).
- B3: `porQueNoSeAnota` (`espera.ts:130`) suma `'durationMinutes'` a su `Pick`; `espera.ts` va en los archivos de la tarea 3.
- B4: con el paquete vencido, un `ajuste` de −saldo («Clases sin usar del paquete vencido») antes del +1, guardado en `vencidas_quitadas`; deshacer regresa los dos; prueba con saldo 1 (tareas 2, 7 y 9).
- B5: `package_adjustment.orden` (identidad) y el «último cambio» por `orden desc`; prueba con el segundo cambio a NOW + 1 min y otra con la misma hora (tareas 2 y 9).
- B6: `movimientos_despues` (cuántos movimientos tenía el paquete justo después) y rechazo si hay clases en pie después del vencimiento de antes; pruebas de los dos casos (tareas 2, 7, 8 y 9).
- B7: `syncCatalog` en el `beforeEach` del historial (tarea 13).

**Conviene arreglar:**
- C1: la llegada rechaza una clase con `closedAt` («Esta clase ya terminó.»), con prueba (tareas 3 y 6).
- C2: la venta, sus pagos, el alta (`createdAt`/`updatedAt`) y corregir datos (`updatedAt`) usan el `now` del servicio; las columnas de venta y ajuste no tienen default (tareas 2, 4 y 5).
- C3: `ventaId` como `package_sale.id` en vender, alta con paquete y llegada (`unaSolaVez`); el alta sin paquete usa `altaId` (uuid sin guiones = id de la alumna), sin columna nueva en `student`; pruebas de doble envío (tareas 4, 5, 6, 14 y 15).
- C4: `package_sale` y `package_sale_payment` solo de agregar (disparador), `list_price_cents`, `cortesia`, índices de `package_adjustment` por paquete (fecha y `orden`), CHECK de 1 a 280 en la nota (tarea 2).
- C5: corregir el correo lo deja sin verificar y el servicio lo limpia (minúsculas, sin espacios); también al dar de alta (tarea 4).
- C6: ajustar no deja el vencimiento antes de una clase en pie del paquete («Tiene una clase el … con ese paquete: no puede vencer antes.») (tarea 8).
- C7: `fila_movida`; si el cambio movió la fila, `puedeDeshacer: false` y deshacer lo rechaza (tareas 2, 7, 8, 9 y 12).
- C8: devolver bloquea la clase antes que a la alumna; corregir la lista no pasa a «tomada» una clase devuelta («Esa clase ya se le devolvió.»), con prueba y caso de Postgres (tareas 7 y 15).
- C9: deshacer una devolución se escribe como `ajuste` (tarea 9).
- C10: la invariante 3 suma devoluciones y ajustes, paso propio en la tarea 7; la 5 se filtra donde el equipo da días a propósito.
- C11: cambiar de clase sale en un renglón («la cambió de X a Y») y se salta el `reserva` pegado a un `pausa`, con prueba (tarea 13).
- C12: `recibirSchema.alumna` con `discriminatedUnion('tipo', …)` y prueba del campo `alumna.datos.phone` (tarea 14).
- C13: cada caso de Postgres con su código y su `hold` (las altas, `lock table student`); suma el caso de la venta repetida (tarea 15).
- C14: `puedeCambiar` usa `cancelKind` con la regla de horas (tarea 12).
- C15: Ilimitado `quedan: null`; vencido sin círculos «queda» y `quedan: 0`; el círculo de la perdida trae su `puedeDevolver` (tarea 12).

**Menores:**
- 1: la prueba de entrar con código filtra por correo y sin `await import` de lo ya importado (tarea 4).
- 2: «Ya tienes lugar…» ya lo traduce `paraEquipo` en `recibirAlumna`; se sumó la prueba (tarea 6).
- 3: `venderEnTx` dice que bloquea a la alumna y que quien la use con una clase bloquea antes la clase (tarea 5).
- 4: lo resuelve la pregunta 7 (`avisar: false`, tareas 3 y 6).
- 5: solo nota en `recibirAlumna`: `settleDueOffers` antes de revisar el acceso, como en el bloque 1 (tarea 6).
- 6: los imports de `saldo.ts` se dicen explícitos (tareas 7, 8 y 9).
- 7: `alumnasIds` en `armar` (tarea 10).
- 8: «Se le dio» pasa a «{quién} le dio» / «El estudio le dio» (dice quién) (tarea 13).
- 9: desempate por orden de lectura (`k`, y los cambios por `orden`) (tarea 13).
- 10: sin `sql` en `alumnas.ts`; sin `student` ni `SISTEMA` sin usar en la prueba del historial (tareas 11 y 13).
- 11: `historialAlumna` pide alumna activa, como la ficha (tarea 13).
- 12: el renglón del dibujo lleva el círculo de la alumna (`c-av`, `p2-linea.js:49`, con su inicial): se suma `image` para que la pantalla ponga su foto si la hay (tarea 11).
- 13: nota: «Alumna nueva» sale de los permisos de la sesión (tarea 11).
- 14: la sección 11 de la spec se ubica con grep (tarea 16).
- 15: la prueba del reparto filtra por los ids creados (tarea 1).

**Además:** la tarea 15 cambia su caso 4 (devolver contra el reloj con el paquete vencido no puede pasar) por devolver contra corregir la lista (C8); la sección 11 marca como decididas por el usuario las dudas de deshacer la venta, la llegada, el vencido y las formas de pago.


**Respuestas del usuario a las dos dudas de la corrección (2026-12-07):** (1) el `altaId` repetido solo cuenta como el mismo envío si el correo coincide; si no, `ALTA_REPETIDA` y no se devuelve nada de la otra alumna (tarea 4, con su prueba). (2) Las clases sin usar del paquete vencido salen en «Tus movimientos» con un renglón propio: «Se cerraron las clases que no usaste · Tu paquete ya había vencido» (tarea 7, Step 5b, con su prueba; la nota vive en `src/lib/booking/notas.ts`).

### Revisión corta en xhigh

- 1 (bloquea): devolver y luego cancelar la clase ya no regresa la clase dos veces. `cancelClassInTx` no suma +1 a una reserva con devolución en pie y lee las devoluciones ya con la alumna bloqueada (tarea 7, Step 5c, con `class-cancel.ts` en sus archivos). `porQueNoSeDeshace` dice `CLASE_CANCELADA` si la reserva ya no está en falta ni cancelada tarde (tarea 9). El −1 que deshace una devolución lleva su reserva. La invariante 3 cuenta esos movimientos solo si la reserva sigue gastada (tarea 7, Step 3). Pruebas en PGlite (tareas 7 y 9) y caso 8 en Postgres real: deshacer contra cancelar la clase, en los dos órdenes (tarea 15).
- 2 (bloquea): un `ventaId` repetido devuelve la venta de antes solo si coinciden la alumna (o el correo, en un alta), el paquete, la cortesía y cada pago (forma y monto). Si algo no coincide, sale `VENTA_REPETIDA` y no se enseña nada de la otra venta. `ventaHecha` y `unaSolaVez` reciben `VentaEsperada` (tareas 5 y 6). Pruebas: con otro paquete, con otros pagos, con otra alumna y con otro correo.
- 3 (conviene): `package_sale.sold_by` queda como texto sin llave foránea, como `credit_movement.actor_id`. Con `set null`, borrar a alguien del equipo chocaba con el disparador de solo agregar. Tarea 2, con su prueba que borra a quien vendió.
- 4 (conviene): `ajustarPaquete` revisa también en el servicio que `quedan` sea un entero de 0 a `QUEDAN_MAX` (`QUEDAN_FUERA`) y que `vence` sea una fecha real con `isRealDate` (`FECHA_NO_EXISTE`). Tarea 8, con su prueba de −3, 2.5, 201 y 30 de febrero.

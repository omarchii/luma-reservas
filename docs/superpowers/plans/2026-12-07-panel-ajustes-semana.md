# Panel del equipo, servidor de ajustes (2b), rama 1: la semana y el horario. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, lo que la sección 11 de la spec del panel (parte 1) pide para armar la semana: leer la semana, abrir una clase en un hueco, abrir días antes, volver a abrir un día (o su mañana o su tarde), cancelar tarde y regresar la clase en un paso, quién canceló y cómo se cerró, el horario de siempre por turnos con la fecha desde la que vale (y lo que hace con las clases ya creadas), cuántos días ven las alumnas, los reformers, la alumna desde la clase, «dos personas a la vez» y los 6 permisos nuevos con su reparto.

**Architecture:** Como los servidores de los bloques 1 y 2 (`2026-12-06-panel-servidor.md`, `2026-12-07-panel-alumnas-servidor.md`): las reglas que tocan clases, reservas y saldo viven en `src/lib/booking/` y reciben un `StudioActor`; encima, `src/lib/equipo/` decide quién puede (`puede`, por permiso de la persona), arma las lecturas y escribe la bitácora en la misma transacción; `src/app/panel/clases/actions.ts` y `src/app/panel/ajustes/actions.ts` solo traducen sesión → `Equipo` → servicio → `ActionResult`. Lo que se guarda en Ajustes compara la **marca** de lo que se leyó, pieza por pieza (`src/lib/ajustes/marca.ts`).

**Tech Stack:** Next.js 16 (acciones de servidor), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas. **Una migración** (`0023_panel-ajustes`, tarea 2), aprobada en idea por el usuario el 2026-12-07 antes de escribirla.

**Escrito el 2026-12-07** en la rama `reservas-panel-ajustes` (worktree `luma\.worktrees\r-panel-ajustes`), salida de `reservas-2` en `ab1e519`; el 2026-12-07 trajo `reservas-2` en `a9d648c` (`1c70878`: la tarea 1 del plan del Inicio, con `sinVenirDias` y `nuevaDias` en las reglas, sin migración) y, en la sesión 3 del mismo día, en `7bb02ec` (`35c1207`: la tarea 2 del plan del Inicio, `avisarCoach` dentro de cancelar, mover y cambiar la coach). **Corregido el 2026-12-07 (sesión 3) y el 2026-12-08 (regla 7: el horario nuevo solo llega a fechas sin publicar)** con los tres informes de revisión y las respuestas del usuario: lo que se cambió por cada hallazgo está en `luma\research\revisiones\plan-panel-ajustes-2026-12-07-revision.md`. Puerto de navegador: `E2E_PORT=3107`. **Es la rama 1 de 2** (decidido por el usuario el 2026-12-07: el plan de la 2b pasaba de 18 tareas). La rama 2 (`2026-12-07-panel-ajustes-venta.md`: paquetes, políticas, textos legales con su aviso, ícono, «Regresar a lo de su puesto», la web) sale de esta ya terminada, en este mismo worktree, sin migración. **S1 se cumple al unir las dos** (y con la 1c ya unida).

**Fuentes de lo decidido:** spec del panel, parte 1 (`reservas-panel-spec`, `docs/superpowers/specs/2026-12-07-panel-reservas-parte-1-design.md`, secciones 9 a 12 y 16); las respuestas del usuario a las reglas que puso Claude (`luma\research\revisiones\plan-panel-ajustes-2026-12-07-respuestas.md`, **mandan sobre la spec**); `ELECCIONES-P3.md`, D-35 y D-39 a D-41; memorias `luma-permisos` y `luma-horario-real`; el dibujo del bloque 3 (`luma\research\diseno-ui-ux\panel-reservas-2026-12-05\fuente\p3-linea.js`).

---

## Qué entra y qué no

| Pieza | Qué decide el servidor | Tarea |
|---|---|---|
| Permisos | Los 6 nuevos, sus textos, su grupo y sus plantillas; repartidos una vez a las cuentas que ya existen | 1 |
| Migración | Versiones del horario por turno; extra, ajustada, quién canceló y cómo en cada clase; días abiertos antes | 2 |
| Días abiertos | Lo que ve la alumna = de hoy a hoy + `abreDias`, más los días abiertos antes; el equipo reserva también en días que ella aún no ve | 3 |
| El reloj | Crea hasta hoy + `abreDias` + 7, cada fecha con la versión del horario que le toca, y solo fechas nuevas; avisa a la coach de cada clase extra a los 5 minutos de abierta | 4 |
| Quién canceló y volver a abrir | Cada cancelación guarda quién y cómo (sola, día, mañana, tarde, horario); volver a abrir el día, la mañana o la tarde; la coach se entera en la campana | 5 |
| Abrir una clase | A cualquier hora en punto de 6:00 AM a 9:00 PM (bloque 6; antes «en un hueco»), con coach, solo en días ya armados; «Deshacer» mientras nadie la reserve; la coach se entera a los 5 minutos (y, si se quita después, de que se quitó); el cuadro de un día con las horas de siempre y las tachadas | 6 y 6b |
| Abrir días antes | Un día (con o sin los de en medio, lo elige quien abre) o toda la semana, con su «Deshacer» | 7 |
| Leer la semana | Lunes a sábado (domingo si trae), cada clase con lo suyo (y cuántas faltaron, bloque 6), qué días ya ven las alumnas y cuándo se abren, los huecos (las horas de siempre sin clase) para quien abre clases | 8 y 6b |
| Cancelar tarde y regresar | Cancelar como tarde y devolver la clase en una sola transacción, con motivo | 9 |
| La alumna desde la clase | Su paquete, su teléfono (no para la coach), su salud por permiso | 10 |
| La marca y el horario (leer, comparar, vista previa) | Dos personas a la vez; el horario por turnos; qué le haría un cambio a las clases ya creadas | 11 |
| Guardar el horario | Una versión del turno desde una fecha y aplicarla a las clases ya creadas que las alumnas aún no ven | 12 |
| Cuántos días ven | `abreDias` se cambia en el horario; bajarlo no cierra días ya abiertos | 13 |
| Reformers | Agregar, decir dónde está, sacar de uso (sus reservas y ofertas) y volver a usar | 14 |
| Acciones | `src/app/panel/clases/actions.ts` (suma) y `src/app/panel/ajustes/actions.ts` (nuevo) | 15 |
| Postgres real | Lo que se encima | 16 |
| Cierre | Spec 2A, dudas para las dueñas, memoria `luma-permisos`, navegador completo | 17 |

**No entra (va en la rama 2):** paquetes, políticas, textos legales y su aviso, ícono, «Regresar a lo de su puesto», el endpoint de la web y su reconstrucción (también al guardar el horario: la rama 2 la pide desde la **acción** `guardarHorarioAction`, con `conLaWeb`; los servicios no la piden), y la tarea en el repo de la web.

**No entra en ninguna:** las pantallas (plan de Ajustes y plan de Hoy y Clases de la ola 3c, cuando se cumpla S1); el calendario de la alumna que se desliza con más de 7 días (espera dibujo, 3a): el servidor ya le da los días abiertos, salteados o no.

## Decisiones que pide este plan (para aprobar con el plan)

1. **Migración `0023_panel-ajustes`** (tarea 2), aprobada en idea por el usuario el 2026-12-07:
   - `schedule_version` (nueva): una versión de **un turno** (día de la semana y `manana` o `tarde`) desde una fecha: `id`, `weekday` (0 lunes a 6 domingo), `turno` (`manana` | `tarde`), `desde` (date), `created_by` (usuario, nulo si fue la carga), `created_at`; única por `(weekday, turno, desde)`. El turno se cambia completo (como en el dibujo: «Quitar este turno desde el…»); una versión sin horas quita el turno.
   - `schedule_slot.version_id` (nueva, no nula, borra en cascada): las horas de hoy pasan a una versión «desde siempre» (`2000-01-01`) de su día y su turno. El índice único pasa de `(weekday, start_time)` a `(version_id, start_time)`.
   - `class_session`: `extra` (bool, falso; abierta por Gerencia en un hueco), `ajustada_at` (Gerencia la movió o le cambió la coach desde Clases; las ya movidas toman su `moved_at`), `cancelled_by` (usuario), `cancel_origen` (`clase` | `dia` | `manana` | `tarde` | `horario`; nulo en las canceladas de antes, que cuentan como canceladas a mano) y `aviso_coach_at` (cuándo se le avisó a la coach que se abrió esta clase extra, o que no hacía falta; nulo en una extra = aviso pendiente; decisión 16).
   - `dia_abierto` (nueva): `local_date` (llave), `lote` (uuid nulo: los días de un mismo «Abrir ya toda la semana», para su «Deshacer»), `por` (usuario, nulo al bajar `abreDias`), `created_at`. Sin índice en `lote`.
   - `schedule_slot` conserva `weekday` y `active`. El `check` de `cancel_origen` solo revisa los valores (no lo cruza con `status`).
   - Los cambios de coach de antes de la 0023 no quedan con `ajustada_at` (no hay fecha que lo diga); solo las movidas, con su `moved_at`.
   - No borra ni cambia clases, reservas, paquetes ni precios.
2. **Mañana y tarde** se parten a las 14:00 (como `turnoOf` de `src/lib/alumna/horario.ts:131`, que pasa a `src/lib/booking/turno.ts` y se usa en todo).
3. **Un cambio al horario es de un turno** y vale desde una fecha de ese mismo día de la semana **que las alumnas aún no ven** (regla 7, cambiada por el usuario el 2026-12-08: lo ya publicado no lo cambia el horario). `leerHorario` da por día las tres primeras fechas sin publicar (`fechas: { weekday, opciones }[]`, para el selector de la pantalla); el servidor acepta cualquiera sin publicar de hoy a un año y, con una que ya ven, responde «Las alumnas ya ven ese día; el horario nuevo puede empezar desde el <fecha>.» (`revisarDesde`, que se vuelve a revisar dentro de la transacción, después de `luma:horario` y `candadoDeDias`). Lo publicado se cambia clase por clase desde Clases (mover, cambiar la coach, cancelar, abrir una clase); no hay casilla para aplicarle el horario. Guardar desde D borra las versiones de ese turno con `desde ≥ D` (lo que se veía al editar ya las traía) y crea la nueva.
4. **Lo que el horario nuevo hace con las clases ya creadas** (regla 7, cambiada el 2026-12-08): solo en las fechas desde D que las alumnas aún no ven (`loQueVen`; un día abierto antes se salta: `fechasPorAplicar(db, desde, ven)`), y solo clases que no han empezado, se comparan las clases del turno con las horas nuevas:
   - **No se tocan** (lo hecho a mano gana): las extra, las ajustadas (`ajustada_at`) y las canceladas que no fueron por horario (`cancel_origen` distinto de `horario`, o nulo). Ocupan su hora: una hora nueva igual a la suya no crea otra clase. **Una extra o una cancelada a mano solo se empareja con su misma hora** (P2-I3, decidido por el usuario el 2026-12-07). Una ajustada en pie, además, puede quedarse con una hora nueva distinta al emparejar en orden (abajo): la ocupa y no se mueve. **Tampoco se toca una clase con alumnas** (`conAlumnas`: una reserva reservada, tomada, perdida o cancelada tarde, o alguien esperando u ofrecido en su lista; el equipo puede reservar en días que ellas aún no ven): solo ocupa su misma hora, y si una hora nueva se le encima, no deja guardar («… ya tiene alumnas y quedaría encimada… Para guardar, primero hay que moverla o cancelarla desde Clases.»; en la vista previa sale en `choque`).
   - Las canceladas por un horario anterior no cuentan (como si no estuvieran).
   - Las demás se emparejan: primero misma hora con misma hora; lo que sobra **en pie** (las del horario y las ajustadas juntas, por hora y luego id), en orden con las horas nuevas sin pareja (la primera con la primera; así no se cruzan). Emparejada con otra hora: **se mueve** (como «Mover una clase», sin marcarla ajustada). Con otra coach: **cambia la coach**. La duración nueva se pone. Sin pareja: **se cancela** con `cancel_origen = 'horario'` (no se borra: la app de la alumna no enseña canceladas y una con reservas ya canceladas no se puede borrar). **Ninguna alumna recibe aviso por un cambio de horario** (ninguna clase con alumnas se toca); la coach sí, desde `moveClassInTx`, `changeCoachInTx` y `cancelClassInTx` (decisión 16). Hora nueva sin pareja: **crea su clase** (si no ha pasado).
   - Si la fecha cae más allá de lo creado (`reservas.clases_hasta`; si esa clave no existe, nada está creado), solo se guarda (el reloj la arma después).
   - Si no cambia nada y no hay versiones después de esa fecha, responde «Así ya está el horario desde esa fecha.» y no guarda (P2-M2). Si hay versiones después, guardar crea una versión nueva aunque traiga las mismas horas; `leerHorario` no enseña como cambio una versión igual a la anterior.
5. **Días que ven las alumnas** (D-35 y reglas 1, 2, 4, 5, 6): ven de hoy a hoy + `abreDias` más los días de `dia_abierto` desde hoy. «Abrir ya» un día pregunta (en la pantalla) si abre también los de en medio: el servidor recibe `conIntermedios`. Sin «Deshacer». «Abrir ya toda la semana» abre de lunes a domingo lo que falte, con un `lote`; su «Deshacer» cierra los de ese lote sin reservas ni lista de espera, y los demás se quedan. Al bajar `abreDias`, los días que se dejarían de ver se anotan en `dia_abierto` (sin `por`), y los que ya estaban anotados por una semana pierden su `lote` (su «Deshacer» ya no los cierra). **El equipo puede reservarle a una alumna en una clase ya creada aunque ella aún no vea ese día** (regla 6, cambió la spec); lo cerrado sigue cerrado.
   - **Cómo lo lleva el código** (tarea 3): `bookingWindow(startsAt, now, rules, abiertos)` y `assertBookable(cls, now, rules, abiertos, opts: { llegada?, equipo? })` reciben los días abiertos; `book.ts` y `move.ts` pasan `equipo` cuando reserva o mueve el equipo; `joinWaitlist` no (la lista de espera usa la ventana de la alumna). `acceso().reservar` ya no mira `abreDias` (la prueba que hoy espera `false` pasa a `true`). `Horario.abiertos` y `MisClases.abiertos` (los días abiertos después de `hasta`) llegan a la app; `semanas()` los recibe opcionales. `loadClase` en un día que ella aún no ve, con una reserva que le hizo el equipo: razón `'mia'`.
   - **Deshacer la semana** (tarea 7): un día con cualquier reserva (en cualquier estado) o alguien en su lista de espera se queda abierto y sale del lote; `cerrados` y `siguenAbiertos` solo cuentan días más allá de hoy + `abreDias`. Sin nada que abrir, «Abrir ya toda la semana» responde error (no un lote vacío).
6. **El reloj** crea hasta hoy + `abreDias` + 7 y **solo fechas que aún no había creado** (`reservas.clases_hasta`): las fechas ya creadas solo cambian por las acciones del equipo y por guardar el horario. Así una clase ajustada a mano de una versión vieja no se duplica. `generateSessionsIfDue` corre en `inBookingTx` (reintenta si choca; P1-M3) con el candado `luma:horario` (el mismo que guardar el horario) antes de crear fechas, y `generateSessions(db: DbOrTx, now, opts?)` sirve dentro de una transacción (tarea 12). `seedBooking` carga el horario si `schedule_version` está vacía; `scripts/reservas-cargar.ts` llena el horizonte solo si `seedBooking` acaba de cargar, y si no, llama a `generateSessionsIfDue`. `loadEstudio(db, now)` toma solo las horas vigentes de hoy a hoy + 6 (`horasPara`); todas las llamadas le pasan su `now` (P1-M1, P2-M1). Cada vuelta del reloj manda también los avisos pendientes de las clases extra (`avisarExtras`, llave `extras` en su resultado; decisión 16).
7. **Abrir una clase** (extra; **cambió con el bloque 6**: ya no la limita el horario de atención, ver «Cambios del bloque 6» y la tarea 6b): en una hora que cabe en el horario de atención de ese día (Estudio, `horario`) y no se encima con otra clase en pie; la coach debe ser instructora y no dar otra clase a esa hora. Duración: la más común del horario (`loadEstudio().minutos`), o la que se mande (30 a 120). Si el día ya lo ven las alumnas, se reserva desde ese momento. «Deshacer» la borra si nadie la ha reservado (ninguna reserva en ningún estado) ni está en lista de espera. Solo se abre en días ya armados por el reloj (`armadoHasta(db)`: `reservas.clases_hasta`, leído dentro de la transacción; sin esa clave, nada; P1-I2), porque ahí sus clases ya existen y `seEncima` las ve; un día sin renglón en el horario de atención está cerrado todo el día. Va con el candado de su día (`candadoDelDia`, como mover y volver a abrir). A su coach se le avisa a los 5 minutos (decisión 16).
8. **Volver a abrir** (lectura 5): solo las canceladas por un cierre (`cancel_origen` `dia`, `manana` o `tarde`) que aún no empiezan, del día y la parte pedidos (`dia` abre las tres; `manana` abre las de la mañana de un cierre del día o de la mañana; igual la tarde). Quedan vacías, sin avisos a las alumnas (la coach, ver la decisión 16). Si a esa hora ya hay otra clase en pie, esa no se abre y se cuenta aparte (`ocupadas`). Pide solo `clases.abrir`. Si no se volvió a abrir nada, no escribe bitácora.
9. **«Cerrar el día» guarda su parte:** `closeDay` y `cerrarDia` reciben `parte` (`dia` por omisión, `manana`, `tarde`) para `cancel_origen`, y con `manana` o `tarde` **cancelan solo las clases de esa parte** (corte de las 14:00). `cerrarDiaAction` acepta `parte` (tarea 15).
10. **Cancelar tarde y regresar** (decisión 3 del usuario en la spec): pide `reservas.alumnas` y `clases.devolver`. En una transacción: cancela como tarde y devuelve con su motivo (`se_enfermo`, `error_nuestro`, `cortesia`, `otro`). El aviso a la alumna es «El estudio canceló tu reserva» con el texto de la clase que regresó («La clase regresó a tu paquete.»), no el de «sí se usó». Si al guardar ya no es tarde (por ejemplo, el estudio movió la clase), se cancela a tiempo y no hay devolución: el resultado dice `kind: 'a_tiempo'`; si sí era tarde, `{ kind: 'tarde', quedan, vence }`. **Sin «Deshacer»** (P2-M3): el de Alumnas solo quitaría la devolución y la cancelación tarde se quedaría, así que no se devuelve `adjustmentId`. No aplica al Ilimitado. Con el paquete vencido, como `devolverClase`, y acepta `dias?` como ella (lo pasa la acción). Una sola entrada de bitácora (`reserva.cancelar_regresar`), sin el nombre de la alumna: `devolverEnTx` no escribe la suya.
11. **La alumna desde la clase:** quien ve la clase ve su paquete; el teléfono, solo con `alumnas.ver` (Gerencia y Recepción; la coach no); la salud, con la misma regla que la lista de la clase (`acceso().salud`); la nota del equipo, como en la lista.
12. **Reformers** (regla 8): sacar uno de uso vale para las clases que aún no empiezan. Cada reserva en él pasa al primer reformer libre de su clase (por número) y se le avisa con un tipo nuevo, `lugar_cambiado` («Cambiamos tu lugar», con liga a su clase para elegir otro). Sin lugar libre: se cancela, se le regresa la clase y se le avisa con «El estudio canceló tu reserva» (texto propio, mismo tipo `reserva_cancelada`). Una oferta de la lista que apartaba ese reformer pasa a otro libre o, sin lugar, vuelve a esperar sin aviso (como G18 en `expireOffer`). **La reserva confirmada va antes que la lista** (P2-I2, decidido por el usuario el 2026-12-07): el lugar de cada reserva se busca primero entre los reformers sin reserva ni oferta en pie; si no hay, en el primero sin reserva (`takenReformers` con `soloReservas`), y la oferta en pie que lo apartaba cede el lugar (pasa a otro libre o vuelve a esperar sin aviso). Una reserva solo se cancela si todos los reformers en uso tienen reserva. Agregar uno: el número que sigue, en uso; las listas de espera lo toman con el siguiente paso del reloj. Volver a usar uno: solo lo marca. Su nombre (`label`) es obligatorio, de hasta 40 letras. Al agregar se manda el número que se vio como siguiente; si ya no es, `CambioMientrasError`. Los candados, en «Reglas para todas las tareas».
13. **Dos personas a la vez** (regla 11, por pieza): cada lectura de Ajustes trae una `marca` por pieza (un turno del horario, `abreDias`, cada reformer); cada guardado la manda. Si no coincide con la de ese momento: `code: 'conflict'`, «Alguien cambió esto mientras lo veías.» y lo nuevo en `actual`. Para eso el error de `ActionResult` suma `actual?: unknown` y `toActionError` lo pasa cuando le llega un `CambioMientrasError` (el error es de la tarea 11; `actual` en `ActionResult` y `toActionError` llega en la tarea 15). En los reformers, `actual` es siempre la `ReformersVista` completa.
14. **Los 6 permisos** (sección 12 de la spec): `clases.abrir` entra al grupo «Clases» que ya existe; los otros 5 a un grupo nuevo «Ajustes» de `groups.ts`. Reacomodar los grupos a los 6 de la pantalla Permisos (Salud aparte, Tu página) es del plan de Ajustes (pantallas), no de aquí. Leer la semana pide ver clases; los huecos y lo que se abre, `clases.abrir`; leer y cambiar el horario, `abreDias` y los reformers, `horario.editar`. En la descripción de los permisos de una persona (`describe.ts`), «Ver Ajustes» (`ajustes.ver`) no se lista si ya tiene `paquetes.editar` y `politicas.editar`.
15. **Sin avisos nuevos a las alumnas** al abrir días o clases extra ni al volver a abrir (no lo pide el dibujo). Va a la sección 11 de la spec 2A como duda. Lo de la coach es la decisión 16.
16. **Avisarle a la coach** (spec parte 2, sección 7; respuestas del usuario del 2026-12-07). La tarea 2 del plan del Inicio ya está en `reservas-2` (`7bb02ec`, traída a esta rama en `35c1207`, con el OK del usuario): `avisarCoach(tx, cambio, quien)` (`src/lib/equipo/avisos-coach.ts`) va dentro de `cancelClassInTx`, `moveClass` y `changeClassCoach`. Esta rama la conserva al pasar esas funciones a `moveClassInTx`, `changeCoachInTx` y `cancelClassInTx` (tarea 5; por estar ahí, también avisa lo que hagan el horario de siempre, tarea 12, y sacar un reformer, tarea 14), y suma:
   - **Volver a abrir** (tarea 5): `reabierta` por cada clase que vuelve, al momento.
   - **Abrir una clase extra** (tareas 2, 4 y 6; decidido por el usuario): **no se avisa al abrir**. El reloj manda «Te toca una clase nueva…» a los 5 minutos (`avisarExtras`, `ESPERA_AVISO_EXTRA_MIN = 5`, marca `class_session.aviso_coach_at`); si la clase ya empezó o la coach no tiene cuenta, solo la marca. Si quien abre es la cuenta de esa misma coach, la marca se pone al abrir y no le llega nada (`cuentaDeCoach`).
   - **Deshacer una extra** (tarea 6): antes del aviso, nada; después, el tipo nuevo `quitada`: «Se quitó la clase extra del <día> a <hora>.», con liga al día.
   - **Mientras el aviso de una extra está pendiente**, `avisarCoach` calla `cancelada`, `movida`, `coach` y `reabierta` de esa clase: a los 5 minutos el reloj anuncia cómo quedó.
   - A quien hace el cambio nunca se le avisa; una cuenta desactivada tampoco recibe.
   - **Para el plan del Inicio:** tras deshacer una extra ya avisada, «Te esperan» puede tener el aviso viejo «Te toca una clase nueva» con el `refId` de una clase borrada; debe tolerarlo.

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-ajustes`, rama `reservas-panel-ajustes`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se toca nada. Rutas absolutas; nada de `cd` a otra carpeta.
- **Commits:** en español y en el estilo del repo («Panel: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir la unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Migración:** solo la de la tarea 2 y solo con el OK del usuario a este plan; **antes de generarla se le avisa otra vez**. Si otra rama une una migración antes, al traer `reservas-2` se borra la `0023` de aquí y se vuelve a generar (regla de la ruta).
- **Next.js 16:** antes de la tarea 15, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), `P exec tsc --noEmit` y `P lint`. Postgres real: `P test:pg`. Navegador (solo en la tarea 17): `$env:E2E_PORT='3107'; P test:e2e`.
- **Al equipo se le habla de ella:** ningún texto que salga de los servicios del equipo dice «tu», «tus», «tienes» ni «te» (`const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;` en cada archivo de prueba nuevo, como `tests/equipo-reservas.test.ts:18`). Los avisos a la alumna sí le hablan de tú.
- **Salud y notas:** nada de `student_health` ni el texto de una nota va a `console.*`, a `logAudit` ni a un mensaje de error.
- **Orden de los candados** (uno solo para todo el plan; las tareas 4, 5, 6, 7, 12, 13, 14 y 16 lo respetan): `luma:horario` → `candadoDeDias` (`luma:dias-abiertos`) → `candadoDelDia` de cada fecha, en orden de fecha (`luma:clases.mover:<fecha>`) → clases por id (`lockClasses`) → alumnas por id (`lockStudentRow`). Ninguna transacción toma un candado de aviso después de bloquear una fila (por ejemplo, `moveClassInTx` no toma otro después de `lockClass`). Los reformers van aparte: `candadoReformers` (`luma:reformers`) y luego `LOCK TABLE class_session IN SHARE ROW EXCLUSIVE MODE` (nadie crea, vuelve a abrir ni mueve clases mientras; con quien ya bloqueó una clase en pie y la va a escribir, como mover, cambiar la coach, cancelar, cerrar un día, deshacer una extra o guardar el horario, no es una espera sino un **interbloqueo**: Postgres aborta una con 40P01 e `inBookingTx` la reintenta; lo prueba el caso 7 de la tarea 16, P2-I1), luego las clases en pie sin empezar por id, las alumnas y la fila del reformer (tarea 14). Todo lo que escribe va en `inBookingTx`.
- **Modelo:** cada tarea con Opus en high; revisión de cada tarea en agente aparte (Opus, high: primero contra el plan y luego la calidad). Al final, revisión de la rama y casos para romper de Fable en xhigh (migración), en agente aparte.

## Nombres comunes (todas las tareas los usan igual)

| Nombre | Dónde | Qué es |
|---|---|---|
| `Turno = 'manana' \| 'tarde'`, `turnoDe(time: string): Turno`, `TURNOS`, `DESDE_SIEMPRE = '2000-01-01'` | `src/lib/booking/turno.ts` (nuevo, tarea 2) | Corte a las 14:00. `src/lib/alumna/horario.ts` usa este y borra su `turnoOf` |
| `CancelOrigen = 'clase' \| 'dia' \| 'manana' \| 'tarde' \| 'horario'`; `ParteDelDia`, `PARTES`, `enLaParte`, `PARTE_NO_VALE` | `src/lib/booking/class-cancel.ts` (tarea 5) | Va a `class_session.cancel_origen`; la parte del día de cerrar y volver a abrir |
| `diasAbiertos(db: DbOrTx, desde: string): Promise<Set<string>>`, `diasQueVe(today, rules, abiertos)` | `src/lib/booking/dias-abiertos.ts` (nuevo, tarea 3) | Fechas de `dia_abierto` desde `desde`; los días que ve la alumna |
| `veLaAlumna(fecha: string, today: string, rules: Pick<BookingRules,'abreDias'>, abiertos: ReadonlySet<string>): boolean` | `src/lib/booking/decide.ts` (va en el paquete del navegador); `dias-abiertos.ts` la vuelve a exportar | `fecha <= today + abreDias \|\| abiertos.has(fecha)` |
| `reservaCerrada(startsAt, now, rules: Pick<BookingRules,'cierraMinutos'>)` | `src/lib/booking/decide.ts` (nuevo, tarea 3) | La usan `acceso`, `classState` y `acceptOffer` |
| `bookingWindow(startsAt, now, rules, abiertos: ReadonlySet<string>)` | `src/lib/booking/decide.ts:402` (cambia, tarea 3) | `abiertos` es **obligatorio**: TypeScript obliga a revisar cada llamada |
| `assertBookable(cls, now, rules, abiertos, opts: { llegada?, equipo? })` | `src/lib/booking/book.ts:36` (cambia, tarea 3) | `equipo` deja reservar en un día que la alumna aún no ve (decisión 5); `book.ts` y `move.ts` lo pasan, `joinWaitlist` no |
| `makeSlots(db, horas[])` | `tests/helpers/booking.ts` (tarea 3) | Ayudante de prueba; lo usan las tareas 4, 11 y 12 |
| `horizonteDias(rules: Pick<BookingRules,'abreDias'>): number` | `src/lib/booking/clock.ts` (tarea 4) | `rules.abreDias + 7`; reemplaza a `SESSIONS_AHEAD_DAYS` |
| `generateSessions(db: DbOrTx, now, opts?)` | `src/lib/booking/clock.ts` (cambia, tarea 4) | Sirve dentro de una transacción (tarea 12) |
| `loadEstudio(db, now)` | `src/lib/alumna/estudio.ts` (cambia, tarea 4) | Solo las horas vigentes de hoy a hoy + 6 (`horasPara`); siempre con su `now` (en la tarea 6, `loadEstudio(tx, now)`) |
| `horasPara(db: DbOrTx, desde: string, hasta: string): Promise<Map<string, SlotVigente[]>>` | `src/lib/booking/horario-version.ts` (nuevo, tarea 4) | Por fecha, las horas que le tocan (la versión de su día y turno con el `desde` más alto que no pasa de la fecha). `SlotVigente = { slotId, versionId, weekday, turno, startTime, coachId, durationMinutes }` |
| `cancelClassInTx(tx, actor, cls, reason, now, origen: CancelOrigen)` | `src/lib/booking/class-cancel.ts` (cambia, tarea 5) | Guarda `cancelled_by` (si el actor es del equipo) y `cancel_origen` |
| `alGuardar?: (tx, r) => Promise<void>` | último parámetro, opcional, de `reabrir`, `abrirClase`, `deshacerClaseExtra`, `abrirDia`, `abrirSemana` y `deshacerSemana` (tareas 5 a 7) | Corre al final, dentro de la transacción: ahí la capa del equipo escribe su bitácora. `deshacerSemana` recibe también `lunes` |
| `reabrir(db, actor, { date, parte: 'dia' \| 'manana' \| 'tarde' }, now, alGuardar?): Promise<{ reabiertas: number; ocupadas: number }>` | `src/lib/booking/reabrir.ts` (nuevo, tarea 5) | Volver a abrir |
| `moveClassInTx(tx, actor, cls, time, now, opts: { manual: boolean })`, `changeCoachInTx(tx, actor, cls, coachId, now, opts: { manual: boolean })`, ambas `Promise<{ notified; cls }>` | `src/lib/booking/class-move.ts` (cambian, tarea 5) | Lo que hoy hacen `moveClass` y `changeClassCoach` dentro de la transacción; `manual` pone `ajustada_at`. No toman candados de aviso: quien las llama ya tomó el del día |
| `candadoDelDia(tx, date)`, `seEncima(db, inicio, fin, { menos?, coachId? })`, `HORA`, `YA_HAY_OTRA`, `UNA_POR_HORA` | `src/lib/booking/class-move.ts` (exporta, tarea 5) | Candado `luma:clases.mover:<fecha>`; si una clase en pie se encima |
| `abrirClase(db, actor, { date, time, coachId, durationMinutes? }, now, alGuardar?): Promise<{ classId: string }>`, `deshacerClaseExtra(db, actor, { classId }, now, alGuardar?): Promise<void>` | `src/lib/booking/clase-extra.ts` (nuevo, tarea 6) | Exporta también `horarioDeAtencion(db)`, `armadoHasta(db): Promise<string \| null>` (lee `reservas.clases_hasta`; nulo = nada armado), `aunSinClases(hasta, que?: 'Ese día' \| 'Esa semana')`, `DURACION_MIN`, `DURACION_MAX` |
| `huecosDelDia(atencion: readonly TurnoAtencion[], clases: { startsAt, durationMinutes }[], date, duracion): string[]`, `cabeEnAtencion` | `src/lib/booking/huecos.ts` (nuevo, tarea 6) | Horas en punto del horario de atención en que cabe una clase sin encimarse. `TurnoAtencion` es el `Turno` de `hours.ts`, renombrado para no chocar con el de `turno.ts`. **Cambia en la tarea 6b** (bloque 6): `huecosDelDia(deSiempre, clases, date, duracion)` y sin `cabeEnAtencion` |
| `abrirDia(db, actor, { fecha, conIntermedios }, now, alGuardar?): Promise<{ dias: string[] }>`, `abrirSemana(db, actor, { lunes }, now, alGuardar?): Promise<{ lote: string; dias: string[] }>` (sin nada que abrir, error), `deshacerSemana(db, actor, { lote, lunes }, now, alGuardar?): Promise<{ cerrados: string[]; siguenAbiertos: string[]; horasQueNoEntraron: { fecha; hora }[]; diasSinPonerAlDia: { fecha; motivo }[] }>` | `src/lib/booking/abrir-dias.ts` (nuevo, tarea 7) | Exporta también `candadoDeDias(tx)` (`luma:dias-abiertos`), `YA_LO_VEN`, `YA_SE_DESHIZO`. `deshacerSemana` pone al día con el horario vigente los días que cierra (`ponerAlDia` de `horario-cambio.ts`, un punto de guardado por día, sin `luma:horario`; caso 1 de Fable de la 2b, decisión del usuario del 2026-12-08) |
| `semanaParaEquipo(db, e, lunes, now, opts?: { storage? }): Promise<SemanaEquipo>`, `SemanaEquipo = { lunes, vistaHasta, dias }` | `src/lib/equipo/semana.ts` (nuevo, tarea 8) | `cancelada.por` sale de `shownName` (nulo si fue el sistema o Soporte); `cancelOrigen` nulo se lee `'clase'`; sin permiso, `SIN_PERMISO`; `huecos` vacío en días pasados o fuera del horizonte |
| `cancelBookingTx(tx, actor, input /* con classId */, now, rules, opts?: { regresa?: boolean }): Promise<{ cls; bookingId; kind }>` | `src/lib/booking/cancel.ts` (cambia, tarea 9) | El cuerpo de `cancelBooking` dentro de la transacción; `classOfBooking` va antes y `settleDueOffers` después, fuera de ella |
| `devolverEnTx(tx, e, input /* con dias? */, now)` | `src/lib/equipo/saldo.ts` (cambia, tarea 9) | El cuerpo de `devolverClase` dentro de la transacción; no escribe bitácora y devuelve `vencido` |
| `cancelarTardeYRegresar(db, e, { studentId, bookingId, motivo, dias? }, now): Promise<{ kind: 'a_tiempo' } \| { kind: 'tarde'; quedan; vence }>` | `src/lib/equipo/reservas.ts` (cambia, tarea 9) | Su acción acepta `dias?`, como `devolverClase`. Sin «Deshacer» (decisión 10) |
| `alumnaDeLaClase(db, e, { classId, bookingId }, now)`, `AlumnaDeLaClase`, `NO_RESERVA` | `src/lib/equipo/alumna-clase.ts` (nuevo, tarea 10) | |
| `marcaDe(valor: unknown): string`, `MIENTRAS_LO_VEIAS`, `CambioMientrasError` | `src/lib/ajustes/marca.ts` (nuevo, tarea 11) | La rama 2 los usa igual |
| `ActionResult` (error con `actual?: unknown`), `toActionError` | `src/lib/action-result.ts` (cambian, tarea 15) | `toActionError` pasa `actual` cuando le llega un `CambioMientrasError` |
| `compararTurno(existentes: ClaseDelTurno[], nuevas: HoraNueva[]): CambioDeClase[]` | `src/lib/booking/horario-cambio.ts` (nuevo, tarea 11; función pura) | Decisión 4 (una extra o una cancelada a mano, solo con su misma hora; lo que sobra en pie, en orden; una clase con alumnas, tipo `'conAlumnas'`, solo con su misma hora, y si una hora nueva se le encima, `choque`). `HoraNueva` trae `slotId`; `CambioDeClase` es `mano`, `queda`, `cambia`, `cancelar` o `crear`. Exporta también `ResumenCambio`, `resumirCambios`, `sumarResumen`, `fechasPorAplicar(db, desde, ven)`, `LoQueVen`, `loQueVen(db, now)`, `fechasSinVer(weekday, ven, n = 3)`, `revisarDesde(desde, ven)`, `planDelDia`, `bloquearFechas` |
| `leerHorario(db, e, now, opts?: { storage? })`, `vistaPreviaHorario(db, e, EntradaHorario, now)`, `guardarHorario(db, e, EntradaHorario & { marca }, now): Promise<{ turno; cambios; soloSeGuarda; diasQueSeQuedan }>` | `src/lib/equipo/horario.ts` (nuevo, tareas 11 y 12) | `leerHorario` trae `fechas: { weekday, opciones: string[] }[]` (las tres primeras sin publicar); la vista previa, `{ mover, coach, cancelar, crear, desde, seQuedan, choque, soloSeGuarda, cerrados, diasQueSeQuedan }` (`diasQueSeQuedan`: las fechas desde `desde` que se salta porque las alumnas ya las ven, abiertas antes; caso 1 de Fable de la 2b, 2026-12-08). Exporta también `versionesDe`, `turnoHorario`, `revisarEntrada(db, input, now, ven)`, `nuevasDe`, `DIAS`. Ayudante de prueba: `tests/helpers/horario.ts` |
| `aplicarTurno(tx, actor, { weekday, turno, desde }, now, ven)` | `src/lib/booking/horario-cambio.ts` (tarea 12) | |
| `guardarAbreDias(db, e, { abreDias, marca }, now): Promise<{ abreDias: { valor; hasta; marca }; anotados: string[] }>` | `src/lib/equipo/horario.ts` (tarea 13) | Toma `candadoDeDias` primero. La rama 2 (tarea 2) puede pasarlo a `guardarReglasTx` |
| `leerReformers(db, e, now): Promise<ReformersVista>`, `ReformersVista = { reformers: { id, number, label, inUse, reservas, marca }[]; enUso; siguiente }`, `agregarReformer(db, e, { label, numero }, now)`, `cambiarReformer`, `sacarDeUso` y `volverAUsar` (con `{ reformerId, marca }`) | `src/lib/equipo/reformers.ts` (nuevo, tarea 14) | Sobre `sacarReformerEnTx` de `src/lib/booking/reformer-fuera.ts` (nuevo), que exporta también `candadoReformers(tx)`, `NOTA_SIN_LUGAR` y `ReformerFuera = { movidas, canceladas, ofertasMovidas, ofertasEsperando }`; `takenReformers` (`core.ts`) suma la opción `soloReservas` (decisión 12) |
| `notices.lugarCambiado(bookingId, classId, c, numero, now)`, `notices.reservaSinLugar(bookingId, c, ilimitado)` | `src/lib/booking/notices.ts` (tarea 14) | Tipo nuevo `lugar_cambiado` (canales, ícono y vigencia; clave `lugar:<reserva>:<ms>`); `reservaSinLugar` usa `reserva_cancelada` |
| `avisarCoach(tx, cambio, quien)` con el tipo nuevo `quitada`; `cuentaDeCoach(db, coachId)`, `avisarExtras(db, now): Promise<number>`, `ESPERA_AVISO_EXTRA_MIN = 5` | `src/lib/equipo/avisos-coach.ts` (de la tarea 2 del Inicio; cambia en las tareas 4 y 6) | Decisión 16. `avisarExtras` es un paso del reloj (llave `extras`); `avisarCoach` calla los avisos de una extra con el suyo pendiente |
| `class_session.aviso_coach_at` (`avisoCoachAt`) | migración 0023 (tarea 2) | En una extra, nulo = el aviso a la coach aún no sale |
| `LOTE_AJUSTES` | `src/lib/permissions/reparto.ts` (tarea 1) | Clave `permisos.reparto.ajustes-panel` |

**Bitácora** (`logAudit`, entidad entre paréntesis): `clase.abrir` y `clase.abrir_deshacer` (clase), `dia.abrir`, `semana.abrir`, `semana.abrir_deshacer` y `dia.reabrir` (dia), `reserva.cancelar_regresar` (reserva), `horario.guardar` y `horario.dias` (horario), `reformer.agregar`, `reformer.cambiar`, `reformer.fuera` y `reformer.en_uso` (reformer). Resúmenes en tercera persona, sin nombres de alumnas ni salud.

## Cambios del bloque 6 (2026-12-08)

La spec del panel, parte 1, se corrigió con el bloque 6 del diseño (D-50) y el usuario la aprobó el 2026-12-08 (rama `reservas-panel-spec`, sección 11, «Lo que el bloque 6 le cambia a la 2b»; sección 6.2, «Abrir una clase» y «La semana»; lectura 3). **Manda sobre lo que este plan decía antes.** Lo que cambia, regla por regla:

- **Decisión 7, abrir una clase** (la spec la llama «la regla 7 del encabezado»; no es la regla 7 del usuario sobre el horario de siempre, la de las fechas que las alumnas aún no ven, que no cambia):
  - Se abre a **cualquier hora en punto de 6:00 AM a 9:00 PM** (la última clase empieza a las 9:00 PM). El horario de siempre es una ayuda, no un límite, y el horario de atención (Estudio) ya no cuenta: se quitan `cabeEnAtencion`, «A esa hora la clase no cabe en el horario del estudio…» y «Ese día el estudio está cerrado.» con su prueba del domingo. Gerencia abre una clase también el día que el estudio no atiende.
  - Una hora que no es en punto o queda fuera de ese rango: «Elige una hora en punto de 6:00 AM a 9:00 PM.» (`FUERA_DE_HORA`, campo `time`). Una hora mal escrita sigue con «Revisa la hora.».
  - Si a esa hora ya hay una clase en pie que se encimaría (alguien la abrió mientras se veía el cuadro, o el índice de una clase por hora frena a dos que llegan juntas): «Alguien acaba de abrir una clase a las 8:00 PM. Elige otra hora.» (`alguienAbrio(time)`, campo `time`, para que la pantalla tache esa hora). Reemplaza a `YA_HAY_OTRA` solo aquí: mover y volver a abrir lo siguen usando.
  - **Se queda igual:** que no se encime (un solo salón); la coach, instructora y libre a esa hora; hoy, solo una hora que aún se puede reservar (después de ahora + `cierraMinutos`, decisión del usuario en la 1.8); solo hasta lo armado (`armadoHasta`); la duración; «Deshacer»; el candado del día; los avisos a la coach (decisión 16).
- **Lectura 3, «hueco»:** una **hora de siempre** de ese día (las que el horario de siempre vigente le da a esa fecha; si no le da ninguna, como el domingo, las de toda esa semana) que sea hora para abrir y en la que no hay clase ni se encimaría una. La firma cambia: `huecosDelDia(deSiempre, clases, date, duracion)` ya no recibe el horario de atención; las horas de siempre las arma `horasDeSiempre(porFecha, fecha)` con lo que da `horasPara`. El horario de atención solo decide si el domingo sale en la semana a quien abre clases (decisión del usuario en la 1.8, **se queda**) y el «descansa» del día vacío (pantalla).
- **Leer la semana (tarea 8):** cada clase trae `faltaron`: en una que ya terminó y no se canceló, cuántas reservas tienen falta (marcada en la lista o ya cerrada por el reloj); si no, `null`. Las que llegaron son `ocupados − faltaron` (decisión 10 de la spec: las reservas menos las faltas), para «llegaron X de Y · N faltaron». Los huecos, con la definición nueva. Lo demás no cambia.
- **Lo que pide el cuadro «Abrir una clase»** (las 16 horas con «De siempre» y las tachadas, quién da la mañana y la tarde, las coaches con su foto, el cupo y si las alumnas ya ven ese día) va en una **lectura corta del día**, `cuadroAbrirClase(db, e, fecha, now)` (`src/lib/equipo/cuadro-abrir.ts`), **no en `semana.ts`**, por tres razones:
  1. Celular no tiene semana: abre desde el día (`dias6`) y necesita lo mismo con una sola fecha.
  2. Las tachadas se leen al abrir el cuadro (hoy cambian con la hora, y si alguien abrió una clase se ve). En la semana serían 7 × 16 horas más la lista de coaches en cada lectura, también para Recepción y la coach, que no abren.
  3. La semana se queda con sus `huecos` (las fichas de computadora), con la misma regla (`huecosDelDia`), así que las dos no se contradicen.
- **Quién da la mañana y la tarde** (el sol y la luna): la coach de la primera clase en pie de ese turno, ese día (corte de las 2:00 PM, `turnoDe`); sin clase en pie en ese turno, nadie (`null`: todas salen «Libre»). Las clases de un día armado ya están creadas, así que no hace falta mirar el horario de siempre.

**Las tareas que cambian:**

| Tarea | Estado al 2026-12-08 | Qué hace ahora | Depende de | Archivos |
|---|---|---|---|---|
| 6 y 8 | Hechas (`34c445f`, `76ec0e6`, la 1.8; la 8 traída en `ac2a93e`) | No se rehacen: las corrige la 6b | | |
| **6b** (nueva, va después de la 8) | Sin hacer | Abrir a cualquier hora en punto, los huecos de siempre, `faltaron` y el cuadro de un día | 6 y 8 | `src/lib/booking/huecos.ts`, `src/lib/booking/clase-extra.ts`, `src/lib/equipo/semana.ts`, `src/lib/equipo/cuadro-abrir.ts` (nuevo); `tests/booking-huecos.test.ts`, `tests/equipo-abrir-clase.test.ts`, `tests/equipo-semana.test.ts`, `tests/equipo-cuadro-abrir.test.ts` (nuevo) |
| 15 | Sin hacer | Suma `cuadroAbrirAction`; abrir una clase con la regla y el mensaje nuevos | 6b (y las de antes) | los suyos, sin archivos nuevos |
| 16 | Sin hacer | El caso 4 con el mensaje nuevo; un caso 11 con las horas | 6b | `tests/pg/panel-ajustes.pg.test.ts` |
| 17 | Sin hacer | La spec 2A: «a cualquier hora en punto de 6:00 AM a 9:00 PM» | todas | la spec 2A |

**Tandas:** la 6b no toca ningún archivo de las tareas 9 a 14, así que puede ir a la vez que ellas. La 15 y la 16 van después de la 6b; la 17, al final, como antes.

**Nombres nuevos o cambiados** (sustituyen a los de la tabla de arriba donde choquen):

| Nombre | Dónde | Qué es |
|---|---|---|
| `HORAS_PARA_ABRIR` (`'06:00'` … `'21:00'`), `esHoraParaAbrir(time)`, `FUERA_DE_HORA` | `src/lib/booking/huecos.ts` (tarea 6b) | Las 16 horas en que se abre una clase |
| `chocaEnElDia(clases, date, time, duracion): boolean` | `src/lib/booking/huecos.ts` (tarea 6b) | Si una clase a esa hora se encima con alguna de las en pie de ese día (puro; `seEncima` de `class-move.ts` es el de la base) |
| `horasDeSiempre(porFecha, fecha): string[]` | `src/lib/booking/huecos.ts` (tarea 6b) | Las horas de siempre de esa fecha o, si no trae, las de toda la semana del mapa |
| `huecosDelDia(deSiempre: readonly string[], clases, date, duracion): string[]` | `src/lib/booking/huecos.ts` (cambia, tarea 6b) | Sin el horario de atención; se quita `cabeEnAtencion` |
| `alguienAbrio(time): string` | `src/lib/booking/clase-extra.ts` (tarea 6b) | «Alguien acaba de abrir una clase a las 8:00 PM. Elige otra hora.» |
| `ClaseDeLaSemana.faltaron: number \| null` | `src/lib/equipo/semana.ts` (cambia, tarea 6b) | Las faltas de una clase que ya terminó |
| `cuadroAbrirClase(db, e, fecha, now, opts?: { storage? }): Promise<CuadroAbrir>`, `CuadroAbrir = { fecha, horas: HoraParaAbrir[], manana, tarde, coaches, cupo, loVen, durationMinutes }`, `HoraParaAbrir = { time, deSiempre, libre }` | `src/lib/equipo/cuadro-abrir.ts` (nuevo, tarea 6b) | La lectura corta del cuadro; pide `clases.abrir` |
| `cuadroAbrirAction(dia)` | `src/app/panel/clases/actions.ts` (tarea 15) | |


## Tareas

### Tarea 1: Los seis permisos de la semana y de Ajustes, y su reparto

Los seis permisos de la sección 12 de la spec: `clases.abrir` (abrir una clase o un día antes) entra al grupo «Clases y reservas» que ya existe; `ajustes.ver`, `horario.editar`, `paquetes.editar`, `politicas.editar` y `textos.editar` van a un grupo nuevo «Ajustes» (decisión 14). Gerencia trae los seis, Recepción solo `ajustes.ver` y la coach ninguno. A las cuentas que ya existen se les reparten una sola vez, con `LOTE_AJUSTES`, igual que se hizo con los de Reservas y los de Alumnas. Los textos cortos de los grupos son los del dibujo del bloque 3 (`PG` en `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\fuente\p3-linea.js`, renglones 308 a 315). Las descripciones largas del catálogo son más llanas y dicen qué pasa con las alumnas. El acomodo de los grupos en los 6 de la pantalla Permisos es del plan de pantallas, no de aquí.

**Files:**
- Modify: `src/lib/permissions/catalog.ts` (renglones 21 y 30: los seis en el catálogo; 64 a 76: las plantillas)
- Modify: `src/lib/permissions/groups.ts` (renglón 48: `clases.abrir` al final de «Clases y reservas»; renglón 65: el grupo nuevo «Ajustes» después de «Alumnas»)
- Modify: `src/lib/permissions/describe.ts` (`PHRASE` y `SHORT` son `Record<PermissionKey, string>`: sin los seis, `tsc` falla. Además «ver paquetes y políticas» sobra si también puede cambiar los paquetes y las políticas, como pasa con `estudio.ver`)
- Modify: `src/lib/permissions/reparto.ts` (después de `LOTE_ALUMNAS`, renglón 60), `src/lib/system-state.ts` (renglón 12), `scripts/release.ts` (renglones 5 y 14), `scripts/seed.ts` (renglones 4 y 10)
- Modify: `tests/permissions-groups.test.ts` (renglones 18 a 24: «Clases y reservas» pasa de doce a trece y termina en `clases.abrir`)
- Test: `tests/permissions-ajustes.test.ts` (nuevo)

Sin cambios en `src/app/panel/usuarios/[id]/permissions-card.tsx`: pinta `PERMISSION_GROUPS` por `g.id`, así que el grupo nuevo sale solo.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/permissions-ajustes.test.ts
import { describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, shortPermissions } from '@/lib/permissions/describe';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_AJUSTES, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

const NUEVOS: PermissionKey[] = ['clases.abrir', 'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'];
const DE_AJUSTES: PermissionKey[] = ['ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'];

// Los nombres de la sección 12 de la spec del panel (parte 1).
const NOMBRES: Record<string, string> = {
  'clases.abrir': 'Abrir una clase o un día antes',
  'ajustes.ver': 'Ver paquetes y políticas',
  'horario.editar': 'Cambiar el horario y los reformers',
  'paquetes.editar': 'Cambiar los paquetes',
  'politicas.editar': 'Cambiar las políticas',
  'textos.editar': 'Cambiar los textos y el ícono',
};

// Los textos cortos del dibujo del bloque 3 (p3-linea.js, `PG`).
const CORTOS: Record<string, string> = {
  'clases.abrir': 'Fuera del horario de siempre.',
  'ajustes.ver': 'Sin cambiarlos.',
  'horario.editar': 'El horario de siempre y los lugares.',
  'paquetes.editar': 'Precios, vigencias y cuáles se venden.',
  'politicas.editar': 'Cancelar, lista de espera, pausas y avisos.',
  'textos.editar': 'Términos, privacidad y el ícono de la app.',
};

describe('permisos de la semana y de Ajustes', () => {
  it('están en el catálogo con el nombre de la spec y una descripción en tercera persona', () => {
    for (const k of NUEVOS) {
      const p = PERMISSION_CATALOG.find((x) => x.key === k);
      expect(p, k).toBeDefined();
      expect(p!.label).toBe(NOMBRES[k]);
      expect(p!.description).not.toBe('');
      expect(p!.description).not.toMatch(A_LA_ALUMNA);
    }
  });

  it('«Abrir una clase o un día antes» cierra el grupo «Clases y reservas»; los otros cinco forman el grupo «Ajustes»', () => {
    const clases = PERMISSION_GROUPS.find((g) => g.id === 'clases')!;
    expect(clases.items.at(-1)).toEqual({ key: 'clases.abrir', label: NOMBRES['clases.abrir'], description: CORTOS['clases.abrir'] });
    const ajustes = PERMISSION_GROUPS.find((g) => g.id === 'ajustes')!;
    expect(ajustes.title).toBe('Ajustes');
    expect(ajustes.items.map((i) => i.key)).toEqual(DE_AJUSTES);
    for (const i of ajustes.items) {
      expect(i.label).toBe(NOMBRES[i.key]);
      expect(i.description).toBe(CORTOS[i.key]);
      expect(i.description).not.toMatch(A_LA_ALUMNA);
    }
    // Ajustes va después de Alumnas.
    expect(PERMISSION_GROUPS.map((g) => g.id).slice(-2)).toEqual(['alumnas', 'ajustes']);
  });

  it('Gerencia trae los seis, Recepción solo ver paquetes y políticas, la coach ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(['ajustes.ver']);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('en palabras: «ver paquetes y políticas» sobra si también puede cambiar los dos', () => {
    expect(describePermissions('Vero', ['ajustes.ver'])).toBe('Vero puede ver los paquetes y las políticas. Nada más.');
    expect(describePermissions('Vero', ['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Vero puede cambiar los paquetes y cambiar las políticas. Nada más.');
    expect(shortPermissions(['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Los paquetes y las políticas');
    expect(shortPermissions(['clases.abrir', 'horario.editar'])).toBe('Abrir clases y días y el horario y los reformers');
    // La plantilla de Gerencia sigue siendo «todo».
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
  });

  it('el reparto da a Gerencia los seis, a Recepción solo ajustes.ver, a la coach nada, a Soporte los seis, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(6 + 1 + 0 + 6);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual(['ajustes.ver']);
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(0);
    // Filtra por las cuatro cuentas creadas: no depende de que createTestDb no siembre ninguna.
    expect(await db.select({ id: user.id }).from(user).where(inArray(user.id, [g.id, r.id, c.id, s.id]))).toHaveLength(4);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/permissions-ajustes.test.ts`
Expected: FAIL. En el catálogo no hay `clases.abrir` (`expect(p, 'clases.abrir').toBeDefined()`), no existe el grupo `ajustes` y `LOTE_AJUSTES` es `undefined`.

- [ ] **Paso 3: El catálogo.** En `src/lib/permissions/catalog.ts`, justo después del renglón de `clases.coach` (renglón 21):

```ts
  { key: 'clases.abrir', label: 'Abrir una clase o un día antes', description: 'Abre una clase fuera del horario de siempre, deja reservar un día antes de que se abra solo y vuelve a abrir un día que se cerró.' },
```

y después del renglón de `saldo.ajustar` (renglón 30, el último del catálogo):

```ts
  { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Ve los paquetes con sus precios y las políticas del estudio, sin cambiarlos.' },
  { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre de cada turno y desde cuándo vale, cuántos días antes reservan las alumnas y los reformers en uso. A las alumnas a quienes les cambia una clase se les avisa.' },
  { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden. Lo que ya se compró conserva su precio.' },
  { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Las reglas para cancelar, la lista de espera, las pausas y los avisos.' },
  { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Los términos, el aviso de privacidad y el ícono de la app. Si un cambio es de fondo, a las alumnas les llega un aviso.' },
```

En `DEFAULT_ROLE_TEMPLATES` (renglones 64 a 76) queda así:

```ts
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach', 'clases.abrir',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
    'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar',
  ],
  recepcion: [
    'clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
    'ajustes.ver',
  ],
  coach: ['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'],
```

(sin cambiar el renglón `};` que cierra el objeto).

- [ ] **Paso 4: Los grupos.** En `src/lib/permissions/groups.ts`, después del renglón de `clases.coach` del grupo `clases` (renglón 48):

```ts
      { key: 'clases.abrir', label: 'Abrir una clase o un día antes', description: 'Fuera del horario de siempre.' },
```

y después del grupo `alumnas` (su `},` del renglón 65, antes del `];` final):

```ts
  {
    id: 'ajustes',
    title: 'Ajustes',
    items: [
      { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Sin cambiarlos.' },
      { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre y los lugares.' },
      { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden.' },
      { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Cancelar, lista de espera, pausas y avisos.' },
      { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Términos, privacidad y el ícono de la app.' },
    ],
  },
```

- [ ] **Paso 5: En palabras.** En `src/lib/permissions/describe.ts`, en `PHRASE`, después de `'saldo.ajustar': 'ajustar clases y vigencia',`:

```ts
  'clases.abrir': 'abrir una clase o un día antes',
  'ajustes.ver': 'ver los paquetes y las políticas',
  'horario.editar': 'cambiar el horario y los reformers',
  'paquetes.editar': 'cambiar los paquetes',
  'politicas.editar': 'cambiar las políticas',
  'textos.editar': 'cambiar los textos y el ícono',
```

En `SHORT`, después de `'saldo.ajustar': 'ajustar clases y vigencia',`:

```ts
  'clases.abrir': 'abrir clases y días',
  'ajustes.ver': 'ver paquetes y políticas',
  'horario.editar': 'el horario y los reformers',
  'paquetes.editar': 'los paquetes',
  'politicas.editar': 'las políticas',
  'textos.editar': 'los textos y el ícono',
```

Y `shownKeys` (el «ver» sobra si también puede cambiar) queda:

```ts
/** En orden del catálogo; "ver" sobra si también puede cambiar, y "sus clases" si trae la de todas. */
function shownKeys(set: ReadonlySet<PermissionKey>): PermissionKey[] {
  const verSobra = (k: PermissionKey) =>
    (k === 'estudio.ver' && set.has('estudio.editar')) || (k === 'ajustes.ver' && set.has('paquetes.editar') && set.has('politicas.editar'));
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => set.has(k) && !verSobra(k) && !covered(set, k));
}
```

- [ ] **Paso 6: El lote.** En `src/lib/system-state.ts`, sumar a `StateKey` después de la de Alumnas (renglón 12):

```ts
  | 'permisos.reparto.ajustes-panel' // cuándo se repartieron los permisos de la semana y de Ajustes del panel a las cuentas que ya existían
```

En `src/lib/permissions/reparto.ts`, después de `LOTE_ALUMNAS`:

```ts
/** Los permisos de la semana y de Ajustes del panel (plan de la 2b, 2026-12-07). */
export const LOTE_AJUSTES: Lote = {
  key: 'permisos.reparto.ajustes-panel',
  keys: ['clases.abrir', 'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'],
};
```

En `scripts/release.ts` (renglón 5) y `scripts/seed.ts` (renglón 4) el import queda:

```ts
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_RESERVAS, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
```

y justo después del renglón que reparte `LOTE_ALUMNAS` (release, renglón 14; seed, renglón 10), uno con el lote nuevo. En `scripts/release.ts`:

```ts
  console.log('[release] permisos de Ajustes repartidos:', await repartirPermisosNuevos(db, LOTE_AJUSTES));
```

En `scripts/seed.ts`:

```ts
  console.log('Permisos de Ajustes repartidos:', await repartirPermisosNuevos(db, LOTE_AJUSTES));
```

- [ ] **Paso 7: La prueba de los grupos de antes.** `tests/permissions-groups.test.ts`, el caso «"Clases y reservas" trae los doce…» (renglones 18 a 24), corta el catálogo hasta `clases.coach`. Ahora el grupo termina en `clases.abrir`, que va justo después en el catálogo. Queda así:

```ts
  it('«Clases y reservas» trae los trece en el orden del catálogo, con su nombre del catálogo', () => {
    const grupo = PERMISSION_GROUPS.find((g) => g.title === 'Clases y reservas')!;
    // Hasta `clases.abrir` (+1 de la 2b, 2026-12-07): después vienen los nueve de Alumnas y los cinco de Ajustes, en sus grupos.
    const delCatalogo = PERMISSION_CATALOG.slice(
      PERMISSION_CATALOG.findIndex((p) => p.key === 'clases.ver_todas'),
      PERMISSION_CATALOG.findIndex((p) => p.key === 'clases.abrir') + 1,
    );
    expect(delCatalogo).toHaveLength(13);
```

(lo que sigue del caso no cambia).

- [ ] **Paso 8: Correr las pruebas de permisos**

Run: `P test tests/permissions-ajustes.test.ts tests/permissions-groups.test.ts tests/permissions-alumnas.test.ts tests/permissions-describe.test.ts tests/permissions.test.ts tests/permisos-reparto.test.ts tests/nav.test.ts`
Expected: PASS. «dueña completa» sigue dando «puede hacer todo» porque la plantilla de Gerencia trae los seis. El caso «usa la plantilla guardada» de `permissions-describe` no cambia porque la coach no recibe ninguno.

- [ ] **Paso 9: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/permissions src/lib/system-state.ts scripts/release.ts scripts/seed.ts tests/permissions-ajustes.test.ts tests/permissions-groups.test.ts
git commit -m "Panel: los seis permisos de la semana y de Ajustes, sus grupos y su reparto a las cuentas que ya existen"
```

---

---

### Tarea 2: La migración `0023_panel-ajustes`: versiones del horario, lo nuevo de cada clase y los días abiertos antes

Es la única migración del plan (decisión 1). Trae cuatro cosas:
- `schedule_version`: una versión de un turno (día de la semana y `manana` o `tarde`) que vale desde una fecha. Las horas de hoy pasan a una versión «desde siempre» (`2000-01-01`) de su día y su turno, con el corte de las 14:00 (decisión 2).
- `schedule_slot.version_id`, no nulo, que borra en cascada. El índice único pasa de `(weekday, start_time)` a `(version_id, start_time)`: la misma hora puede estar en dos versiones.
- En `class_session`: `extra`, `ajustada_at`, `cancelled_by`, `cancel_origen` y `aviso_coach_at`. Las clases ya movidas toman su `moved_at` como `ajustada_at`. `aviso_coach_at` (decisión 16, con lo que decidió el usuario el 2026-12-07 a la revisión del plan) dice cuándo se le avisó a la coach que se abrió esa clase extra, o que no hacía falta (ya empezada, sin cuenta, o la abrió ella misma); nula mientras el aviso está pendiente. El reloj solo la mira en las clases `extra` (tarea 4), así que las de antes quedan en nulo sin que cuente.
- `dia_abierto`: los días que el equipo abrió antes.

No borra ni cambia clases, reservas, paquetes ni precios. El paso de datos va escrito a mano al final del SQL que genera Drizzle, como el relleno de `0020_reservas-2d-fila.sql`. El corte de las 14:00 deja de vivir en `src/lib/alumna/horario.ts` (`turnoOf`) y pasa a `src/lib/booking/turno.ts` para que todo lo use igual. `seedBooking` y las pruebas que insertan horas cargan cada hora en su versión.

**Files:**
- Create: `src/lib/booking/turno.ts`
- Create: `drizzle/0023_panel-ajustes.sql`, `drizzle/meta/0023_snapshot.json` y el renglón nuevo de `drizzle/meta/_journal.json`, que se generan con `P db:generate`. Al SQL se le hace un cambio a mano (Paso 7).
- Modify: `src/db/schema/booking.ts`:
  - `scheduleVersion` nueva, antes de `scheduleSlot` (renglón 59)
  - `scheduleSlot`, renglones 60 a 80
  - `classSession`, renglones 83 a 119
  - `diaAbierto` nueva, después de `classSession`
  - El índice `src/db/schema/index.ts` ya exporta todo `./booking`, así que no cambia.
- Modify: `src/lib/booking/seed.ts`. Cada hora de arranque va en su versión «desde siempre». El horario se carga solo si no hay ninguna versión.
- Modify: `src/lib/alumna/horario.ts`. El renglón 31 queda `turno: Turno`, se borra `turnoOf` (renglón 131) y el renglón 186 usa `turnoDe`.
- Modify: `tests/helpers/booking.ts`. Se suma `makeSlots`: horas con su versión, para esta tarea y las 4, 11 y 12.
- Modify: `tests/booking-clock.test.ts`. Los renglones 54 a 58 y 290 insertaban en `schedule_slot` sin versión y ahora usan `makeSlots`. `scheduleSlot` sale del import del renglón 4.
- Modify: `tests/booking-seed.test.ts`. Un caso nuevo con las 11 versiones de arranque.
- Sin cambios:
  - `scripts/e2e-prepare.ts`: carga el horario con `seedBooking` (renglón 88) y no inserta horas.
  - `src/lib/booking/clock.ts`: sigue leyendo las horas activas con su `weekday`, que no cambia. La tarea 4 lo cambia a versiones.
  - `src/lib/alumna/estudio.ts`.
  - `src/components/alumna/horario/day-list.tsx` y `week-grid.tsx`: su `'manana' | 'tarde'` es el mismo tipo que `Turno`.
  - `grep -rn "insert(scheduleSlot)" src scripts tests` no encuentra otro lugar.
- Test: `tests/panel-ajustes-esquema.test.ts` (nuevo)

- [ ] **Paso 1: Avisar al usuario y esperar su OK antes de generar la migración**

Lo pidió el usuario: antes de tocar el esquema se le avisa otra vez. Mensaje (en el chat de la sesión):

> Voy a generar la migración `0023_panel-ajustes` (la única del plan de la 2b, decisión 1):
> - `schedule_version` (nueva): cada día y turno del horario con la fecha desde la que vale. Las horas de hoy quedan en una versión «desde siempre» de su día y su turno, con el corte a las 2 PM.
> - `schedule_slot.version_id` (no nula). La misma hora puede estar en dos versiones, pero no dos veces en una.
> - En `class_session`: `extra`, `ajustada_at` (las ya movidas toman su `moved_at`), `cancelled_by`, `cancel_origen` y `aviso_coach_at` (cuándo se le avisó a la coach de una clase extra; el aviso sale a los 5 minutos).
> - `dia_abierto` (nueva).
>
> No borra ni cambia clases, reservas, paquetes ni precios. ¿Le sigo?

Sin un OK explícito del usuario no se sigue con esta tarea. Si otra rama unió una `0023` a `reservas-2` antes, primero se trae `reservas-2` y esta migración sale con el número que siga (regla de la ruta). En ese caso `tests/panel-ajustes-esquema.test.ts` no cambia: busca la migración por su nombre (`_panel-ajustes`), no por su número.

- [ ] **Paso 2: Escribir las pruebas que fallan**

```ts
// tests/panel-ajustes-esquema.test.ts
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import type * as schema from '@/db/schema';
import { classSession, diaAbierto, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { studioInstant } from '@/lib/booking/time';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
import { createTestDb } from './helpers/db';
import { makeClass, makeStudio } from './helpers/booking';

const CARPETA = path.join(process.cwd(), 'drizzle');
type Journal = { entries: { idx: number; tag: string; when: number }[] } & Record<string, unknown>;

/** El código de Postgres de un error (Drizzle lo envuelve en «Failed query: …»: el de Postgres viene en `cause`). */
const codigo = (q: PromiseLike<unknown>) =>
  Promise.resolve(q).then(
    () => null,
    (err: { code?: string; cause?: { code?: string } }) => err.cause?.code ?? err.code ?? null,
  );

/**
 * Una carpeta con las migraciones de antes de `panel-ajustes`: la base queda como está hoy en producción. El migrador de
 * Drizzle corre todas las del `_journal.json` más nuevas que la última aplicada; con la carpeta de verdad, después, solo
 * corre esta (y las que vengan detrás).
 */
function carpetaAntes(): string {
  const journal = JSON.parse(readFileSync(path.join(CARPETA, 'meta', '_journal.json'), 'utf-8')) as Journal;
  const hasta = journal.entries.findIndex((e) => e.tag.endsWith('_panel-ajustes'));
  if (hasta < 1) throw new Error('No encontré la migración panel-ajustes en drizzle/meta/_journal.json');
  const dir = mkdtempSync(path.join(tmpdir(), 'luma-antes-ajustes-'));
  mkdirSync(path.join(dir, 'meta'));
  const antes = journal.entries.slice(0, hasta);
  writeFileSync(path.join(dir, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: antes }));
  for (const e of antes) copyFileSync(path.join(CARPETA, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  return dir;
}

describe('la migración panel-ajustes con datos de antes', () => {
  let db: Db;
  let dir: string;
  let coachId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    dir = carpetaAntes();
    db = createDb('pglite:memory');
    const lite = db as unknown as PgliteDatabase<typeof schema>;
    await migrate(lite, { migrationsFolder: dir });
    // `team_member` no cambia con esta migración: se puede insertar con el esquema de hoy.
    const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    coachId = coach.id;
    // Horas y clases con el esquema de antes (SQL suelto: todavía no existen `version_id` ni las columnas nuevas).
    const hora = async (clave: string, weekday: number, time: string, o: { duracion?: number; activa?: boolean } = {}) => {
      const r = await db.execute<{ id: string }>(
        sql`insert into schedule_slot (weekday, start_time, coach_id, duration_minutes, active) values (${weekday}, ${time}, ${coachId}, ${o.duracion ?? 50}, ${o.activa ?? true}) returning id`,
      );
      ids[clave] = r.rows[0].id;
    };
    await hora('lunes8', 0, '08:00');
    await hora('lunes9', 0, '09:00');
    await hora('lunes18', 0, '18:00', { duracion: 55 });
    await hora('miercoles1330', 2, '13:30', { activa: false });
    await hora('sabado14', 5, '14:00');
    const clase = async (clave: string, slot: string, date: string, time: string, o: { movida?: Date; cancelada?: boolean } = {}) => {
      const r = await db.execute<{ id: string }>(sql`
        insert into class_session (slot_id, local_date, starts_at, duration_minutes, coach_id, status, cancelled_at, moved_at, moved_from)
        values (${slot}, ${date}, ${studioInstant(date, time).toISOString()}, 50, ${coachId}, ${o.cancelada ? 'cancelada' : 'programada'},
          ${o.cancelada ? new Date('2026-11-20T15:00:00Z').toISOString() : null}, ${o.movida?.toISOString() ?? null},
          ${o.movida ? studioInstant(date, '08:00').toISOString() : null})
        returning id`);
      ids[clave] = r.rows[0].id;
    };
    await clase('movida', ids.lunes8, '2026-11-30', '09:30', { movida: new Date('2026-11-21T18:00:00Z') });
    await clase('quieta', ids.lunes9, '2026-11-30', '09:00');
    await clase('cancelada', ids.lunes18, '2026-11-30', '18:00', { cancelada: true });
    await migrate(lite, { migrationsFolder: CARPETA });
  }, 120_000);

  afterAll(async () => {
    await closeDb(db);
    rmSync(dir, { recursive: true, force: true });
  });

  it('crea una versión «desde siempre» por día y turno que tenía horas, con el corte a las 14:00', async () => {
    const versiones = await db.select().from(scheduleVersion).orderBy(scheduleVersion.weekday, scheduleVersion.turno);
    expect(versiones.map((v) => [v.weekday, v.turno, v.desde, v.createdBy])).toEqual([
      [0, 'manana', DESDE_SIEMPRE, null],
      [0, 'tarde', DESDE_SIEMPRE, null],
      [2, 'manana', DESDE_SIEMPRE, null],
      [5, 'tarde', DESDE_SIEMPRE, null],
    ]);
  });

  it('cada hora queda en la versión de su día y su turno, con su duración y si estaba apagada', async () => {
    const horas = await db
      .select({ id: scheduleSlot.id, weekday: scheduleSlot.weekday, startTime: scheduleSlot.startTime, durationMinutes: scheduleSlot.durationMinutes, active: scheduleSlot.active, versionId: scheduleSlot.versionId, vWeekday: scheduleVersion.weekday, vTurno: scheduleVersion.turno })
      .from(scheduleSlot)
      .innerJoin(scheduleVersion, eq(scheduleVersion.id, scheduleSlot.versionId));
    expect(horas).toHaveLength(5);
    for (const h of horas) expect([h.vWeekday, h.vTurno], h.startTime).toEqual([h.weekday, turnoDe(h.startTime)]);
    const de = (clave: string) => horas.find((h) => h.id === ids[clave])!;
    // Las dos de la mañana del lunes comparten versión; la de la tarde, no.
    expect(de('lunes8').versionId).toBe(de('lunes9').versionId);
    expect(de('lunes18').versionId).not.toBe(de('lunes8').versionId);
    expect(de('lunes18')).toMatchObject({ durationMinutes: 55, active: true, vTurno: 'tarde' });
    expect(de('miercoles1330')).toMatchObject({ active: false, vTurno: 'manana' });
    expect(de('sabado14')).toMatchObject({ vTurno: 'tarde' });
  });

  it('ya no hay horas sin versión', async () => {
    expect(await codigo(db.execute(sql`insert into schedule_slot (weekday, start_time, coach_id) values (1, '08:00', ${coachId})`))).toBe('23502');
  });

  it('las clases ya movidas quedan ajustadas; ninguna es extra ni dice quién ni cómo se canceló', async () => {
    const clases = await db.select().from(classSession);
    const de = (clave: string) => clases.find((c) => c.id === ids[clave])!;
    expect(de('movida').ajustadaAt).not.toBeNull();
    expect(de('movida').ajustadaAt).toEqual(de('movida').movedAt);
    expect(de('quieta').ajustadaAt).toBeNull();
    expect(de('cancelada')).toMatchObject({ status: 'cancelada', ajustadaAt: null });
    for (const c of clases) expect(c).toMatchObject({ extra: false, cancelledBy: null, cancelOrigen: null, avisoCoachAt: null });
    // Las clases siguen con su hora de horario.
    expect(de('quieta').slotId).toBe(ids.lunes9);
  });
});

describe('las tablas nuevas', () => {
  it('la misma hora cabe en dos versiones, pero no dos veces en la misma; una versión por día, turno y fecha', async () => {
    const t = await createTestDb();
    const { coachId } = await makeStudio(t);
    const [v1] = await t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: DESDE_SIEMPRE }).returning();
    const [v2] = await t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: '2026-12-07' }).returning();
    await t.insert(scheduleSlot).values({ versionId: v1.id, weekday: 0, startTime: '18:00', coachId });
    await t.insert(scheduleSlot).values({ versionId: v2.id, weekday: 0, startTime: '18:00', coachId });
    expect(await codigo(t.insert(scheduleSlot).values({ versionId: v1.id, weekday: 0, startTime: '18:00', coachId }))).toBe('23505');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: '2026-12-07' }))).toBe('23505');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 7, turno: 'tarde', desde: '2026-12-14' }))).toBe('23514');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 0, turno: 'noche' as never, desde: '2026-12-14' }))).toBe('23514');
    // Borrar una versión borra sus horas.
    await t.delete(scheduleVersion).where(eq(scheduleVersion.id, v2.id));
    expect((await t.select().from(scheduleSlot)).map((s) => s.versionId)).toEqual([v1.id]);
  });

  it('un día se abre una sola vez; el origen de una cancelación es uno de la lista', async () => {
    const t = await createTestDb();
    const studio = await makeStudio(t);
    await t.insert(diaAbierto).values({ localDate: '2026-12-03' });
    expect(await codigo(t.insert(diaAbierto).values({ localDate: '2026-12-03' }))).toBe('23505');
    expect(await t.select().from(diaAbierto)).toMatchObject([{ localDate: '2026-12-03', lote: null, por: null }]);
    const id = await makeClass(t, studio, '2026-12-03', '08:00');
    const [nueva] = await t.select().from(classSession).where(eq(classSession.id, id));
    expect(nueva).toMatchObject({ extra: false, ajustadaAt: null, cancelledBy: null, cancelOrigen: null, avisoCoachAt: null });
    for (const origen of ['clase', 'dia', 'manana', 'tarde', 'horario'] as const) {
      await t.update(classSession).set({ cancelOrigen: origen }).where(eq(classSession.id, id));
    }
    expect(await codigo(t.update(classSession).set({ cancelOrigen: 'semana' as never }).where(eq(classSession.id, id)))).toBe('23514');
  });
});

describe('mañana y tarde', () => {
  it('se parten a las 14:00', () => {
    expect(['00:00', '08:00', '13:59'].map(turnoDe)).toEqual(['manana', 'manana', 'manana']);
    expect(['14:00', '18:00', '23:30'].map(turnoDe)).toEqual(['tarde', 'tarde', 'tarde']);
  });
});
```

En `tests/booking-seed.test.ts`, sumar al import del esquema `scheduleVersion` y un import nuevo:

```ts
import { classSession, packageType, reformer, scheduleSlot, scheduleVersion, setting } from '@/db/schema';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
```

y, dentro de `describe('pnpm reservas:cargar', …)`, después del caso «la segunda vez no agrega nada…»:

```ts
  it('el horario de arranque queda en versiones «desde siempre», una por día y turno', async () => {
    await seedBooking(db);
    const versiones = await db.select().from(scheduleVersion);
    // Lunes a viernes, mañana y tarde (10), y el sábado solo la mañana.
    expect(versiones).toHaveLength(11);
    expect(versiones.every((v) => v.desde === DESDE_SIEMPRE && v.createdBy === null)).toBe(true);
    const horas = await db.select({ weekday: scheduleSlot.weekday, startTime: scheduleSlot.startTime, versionId: scheduleSlot.versionId }).from(scheduleSlot);
    expect(horas).toHaveLength(32);
    for (const h of horas) {
      const v = versiones.find((x) => x.id === h.versionId)!;
      expect([v.weekday, v.turno], `${h.weekday} ${h.startTime}`).toEqual([h.weekday, turnoDe(h.startTime)]);
    }
  });
```

- [ ] **Paso 3: Correrlas y ver que fallan**

Run: `P test tests/panel-ajustes-esquema.test.ts tests/booking-seed.test.ts`
Expected: FAIL. No existe `@/lib/booking/turno` («Failed to resolve import») y `scheduleVersion` no está en el esquema.

- [ ] **Paso 4: El turno.** Crear `src/lib/booking/turno.ts`:

```ts
/**
 * Mañana y tarde: el día se parte a las 14:00 (decisión 2 del plan de la 2b). Lo usan el horario de siempre (cada versión
 * es de un turno), el horario de la alumna, cerrar o volver a abrir la mañana o la tarde y la semana del equipo.
 */
export const TURNOS = ['manana', 'tarde'] as const;
export type Turno = (typeof TURNOS)[number];

/** El turno de una hora de Cancún «HH:MM»: antes de las 14:00, la mañana. */
export function turnoDe(time: string): Turno {
  return Number(time.slice(0, 2)) < 14 ? 'manana' : 'tarde';
}

/**
 * El `desde` de las versiones del horario que ya existían antes de que tuviera fechas (migración 0023) y de las que carga
 * `seedBooking`: vale «desde siempre».
 */
export const DESDE_SIEMPRE = '2000-01-01';
```

- [ ] **Paso 5: El esquema.** En `src/db/schema/booking.ts`, justo antes del comentario `/** El horario semanal: …` (renglón 59):

```ts
/**
 * Una versión del horario de siempre: las horas de un turno (un día de la semana, mañana o tarde, corte a las 14:00) desde
 * una fecha (plan de la 2b, decisiones 1 y 3). A cada fecha le toca, por turno, la versión de su día con el `desde` más alto
 * que no pasa de ella (`horasPara`). Una versión sin horas quita el turno desde su fecha. Las horas de antes de la 0023
 * quedaron en una versión «desde siempre» (`2000-01-01`). `created_by` es nulo en las de la carga y la migración.
 */
export const scheduleVersion = pgTable(
  'schedule_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** 0 = lunes … 6 = domingo. */
    weekday: integer('weekday').notNull(),
    turno: text('turno', { enum: ['manana', 'tarde'] }).notNull(),
    desde: date('desde').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('schedule_version_turno_desde_idx').on(t.weekday, t.turno, t.desde),
    check('schedule_version_weekday_check', sql`${t.weekday} between 0 and 6`),
    check('schedule_version_turno_check', sql`${t.turno} in ('manana', 'tarde')`),
  ],
);
```

`scheduleSlot` queda así:

```ts
/** Una hora del horario de siempre, dentro de la versión de su turno: de aquí salen las clases de cada fecha. */
export const scheduleSlot = pgTable(
  'schedule_slot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** La versión de su día y su turno. Borrar la versión borra sus horas. */
    versionId: uuid('version_id')
      .notNull()
      .references(() => scheduleVersion.id, { onDelete: 'cascade' }),
    /** 0 = lunes … 6 = domingo. El mismo de su versión. */
    weekday: integer('weekday').notNull(),
    /** Hora de Cancún, "07:00". */
    startTime: text('start_time').notNull(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'restrict' }),
    durationMinutes: integer('duration_minutes').notNull().default(50),
    active: boolean('active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    // La misma hora puede estar en dos versiones (antes y después de un cambio), pero no dos veces en una.
    uniqueIndex('schedule_slot_version_time_idx').on(t.versionId, t.startTime),
    check('schedule_slot_weekday_check', sql`${t.weekday} between 0 and 6`),
    check('schedule_slot_time_check', sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);
```

En `classSession`, después de `movedFrom: ts('moved_from'),` (renglón 108):

```ts
    /** La abrió Gerencia en un hueco, fuera del horario de siempre (plan de la 2b, decisión 7). */
    extra: boolean('extra').notNull().default(false),
    /**
     * Cuándo la movió el equipo o le cambió la coach desde Clases (no por un cambio del horario). Un horario nuevo no la toca
     * (decisión 4). Las movidas antes de la 0023 tomaron su `moved_at`.
     */
    ajustadaAt: ts('ajustada_at'),
    /** Quién del equipo la canceló; nulo si fue el sistema o una cancelación de antes de la 0023. */
    cancelledBy: text('cancelled_by').references(() => user.id, { onDelete: 'set null' }),
    /**
     * Cómo se canceló: sola (`clase`), al cerrar el día o su mañana o su tarde (`dia`, `manana`, `tarde`) o por un cambio del
     * horario (`horario`). Nulo en las canceladas de antes, que cuentan como canceladas a mano.
     */
    cancelOrigen: text('cancel_origen', { enum: ['clase', 'dia', 'manana', 'tarde', 'horario'] }),
    /**
     * Solo en las `extra`: cuándo se le avisó a su coach que se abrió («Te toca una clase nueva», a los 5 minutos y por el
     * reloj), o que no hacía falta (ya empezada, su coach sin cuenta, o la abrió ella misma). Nula = aviso pendiente:
     * mientras tanto, cancelarla, moverla o cambiarle la coach no le avisa, y deshacerla no le dice nada (plan de la 2b,
     * decisión 16). Sin default: las clases de antes de la 0023 quedan en nulo y, como no son extra, no cuentan.
     */
    avisoCoachAt: ts('aviso_coach_at'),
```

y en sus restricciones, después de `class_session_staff_note_check`:

```ts
    check('class_session_cancel_origen_check', sql`${t.cancelOrigen} is null or ${t.cancelOrigen} in ('clase', 'dia', 'manana', 'tarde', 'horario')`),
```

Después del cierre de `classSession` (`);`), antes de `/** Lo que vende el estudio. */`:

```ts
/**
 * Un día que el equipo abrió antes de que se abriera solo (D-35; plan de la 2b, decisión 5): las alumnas lo ven y reservan
 * aunque pase de hoy + `abreDias`. `lote` junta los días de un mismo «Abrir ya toda la semana», para su «Deshacer». `por`
 * es nulo cuando lo anotó el servidor al bajar `abreDias` (para no cerrar días que ya se veían).
 */
export const diaAbierto = pgTable('dia_abierto', {
  localDate: date('local_date').primaryKey(),
  lote: uuid('lote'),
  por: text('por').references(() => user.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
});
```

- [ ] **Paso 6: Generar la migración**

Run: `P db:generate --name panel-ajustes`
Expected: `drizzle/0023_panel-ajustes.sql`, `drizzle/meta/0023_snapshot.json` y el renglón 23 de `_journal.json`, sin preguntas de renombres porque no se quita ninguna tabla ni columna. El SQL debe traer solo esto, en el orden que lo ponga Drizzle:
- `CREATE TABLE "schedule_version"` (con sus dos `CHECK`) y `CREATE TABLE "dia_abierto"`.
- `DROP INDEX "schedule_slot_day_time_idx";`
- Seis `ADD COLUMN`:
  - `"extra" boolean DEFAULT false NOT NULL`
  - `"ajustada_at" timestamp with time zone`
  - `"cancelled_by" text`
  - `"cancel_origen" text`
  - `"aviso_coach_at" timestamp with time zone` (sin default ni `NOT NULL`)
  - `ALTER TABLE "schedule_slot" ADD COLUMN "version_id" uuid NOT NULL;`
- Cuatro llaves:
  - `schedule_slot_version_id_schedule_version_id_fk` (`ON DELETE cascade`)
  - `schedule_version_created_by_user_id_fk`
  - `class_session_cancelled_by_user_id_fk`
  - `dia_abierto_por_user_id_fk`
- `CREATE UNIQUE INDEX "schedule_version_turno_desde_idx"` y `CREATE UNIQUE INDEX "schedule_slot_version_time_idx"`.
- `ADD CONSTRAINT "class_session_cancel_origen_check"`.

Leerlo entero antes de seguir. Si trae cualquier `DROP TABLE`, `DROP COLUMN`, otro `ALTER` sobre una tabla que no sea `schedule_slot` o `class_session`, o algo que no está en la lista: parar y avisar al usuario.

- [ ] **Paso 7: El paso de datos, a mano.** En `drizzle/0023_panel-ajustes.sql`:

1. En el renglón `ALTER TABLE "schedule_slot" ADD COLUMN "version_id" uuid NOT NULL;--> statement-breakpoint`, borrar ` NOT NULL`. Queda `ALTER TABLE "schedule_slot" ADD COLUMN "version_id" uuid;--> statement-breakpoint`. Con horas ya cargadas, la columna no puede nacer no nula. Mientras está vacía, la llave y el índice único `(version_id, start_time)` aceptan los nulos.
2. Al final del archivo (después del último `;`, como en `0022_panel-alumnas.sql`), pegar:

```sql
--> statement-breakpoint
-- Paso de datos escrito a mano (plan de la 2b, tarea 2). Si se vuelve a generar esta migración: quitar otra vez el NOT NULL del ADD COLUMN "version_id" y pegar de nuevo estas cuatro sentencias al final.
INSERT INTO "schedule_version" ("weekday", "turno", "desde") SELECT DISTINCT "schedule_slot"."weekday", CASE WHEN "schedule_slot"."start_time" < '14:00' THEN 'manana' ELSE 'tarde' END, DATE '2000-01-01' FROM "schedule_slot";--> statement-breakpoint
UPDATE "schedule_slot" SET "version_id" = "schedule_version"."id" FROM "schedule_version" WHERE "schedule_version"."weekday" = "schedule_slot"."weekday" AND "schedule_version"."desde" = DATE '2000-01-01' AND "schedule_version"."turno" = CASE WHEN "schedule_slot"."start_time" < '14:00' THEN 'manana' ELSE 'tarde' END;--> statement-breakpoint
ALTER TABLE "schedule_slot" ALTER COLUMN "version_id" SET NOT NULL;--> statement-breakpoint
UPDATE "class_session" SET "ajustada_at" = "moved_at" WHERE "moved_at" IS NOT NULL;
```

`start_time` siempre es «HH:MM» con dos cifras (`schedule_slot_time_check`), así que compararlo como texto con `'14:00'` es el mismo corte que `turnoDe`. Las horas apagadas también reciben versión: siguen apagadas dentro de ella. El migrador corre toda la migración en una sola transacción. Si algo falla, no queda nada a medias.

- [ ] **Paso 8: La carga de arranque.** `src/lib/booking/seed.ts` queda así:

```ts
import { count, isNull, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, reformer, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { seedBookingRules } from './rules';
import { SEED_PACKAGE_TYPES, SEED_REFORMERS, SEED_SCHEDULE } from './seed-data';
import { DESDE_SIEMPRE, turnoDe } from './turno';

/**
 * Pone los datos de arranque de reservas, solo donde faltan. Se puede correr muchas veces:
 * - reformers y tipos de paquete: agrega los que no están (por número y por clave) y no toca los demás;
 * - horario: solo se carga si no hay ninguna versión del horario. Cada hora va en la versión «desde siempre» de su día y su
 *   turno, como dejó la migración 0023 las que ya existían. Una vez que el estudio lo edite, no se toca;
 * - reglas: solo si no hay.
 * Devuelve cuánto agregó de cada cosa.
 *
 * Es una carga de arranque, no una forma de sincronizar: si el estudio borra todas las versiones del horario,
 * o borra un reformer o un tipo de paquete (en vez de apagarlo), al volver a correrla regresan los de arranque.
 */
export async function seedBooking(db: Db): Promise<{ rules: boolean; reformers: number; types: number; slots: number }> {
  return db.transaction(async (tx) => {
    // Dos cargas a la vez se ponen en fila (si no, las dos verían el horario vacío).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reservas.cargar'))`);

    // El horario se arma primero: si falta una coach, no se carga nada.
    const [{ n }] = await tx.select({ n: count() }).from(scheduleVersion);
    const horas: { weekday: number; startTime: string; coachId: string }[] = [];
    if (n === 0) {
      const team = await tx.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(isNull(teamMember.removedAt));
      const byName = new Map(team.map((t) => [t.name, t.id]));
      for (const [startTime, coaches] of Object.entries(SEED_SCHEDULE)) {
        coaches.forEach((name, weekday) => {
          // Esa hora, ese día, no hay clase.
          if (name === null) return;
          const coachId = byName.get(name);
          if (!coachId) {
            throw new UserFacingError(`No encontré a "${name}" en el equipo. Revisa que su ficha exista con ese nombre; en una base nueva, corre primero pnpm db:seed.`);
          }
          horas.push({ weekday, startTime, coachId });
        });
      }
    }

    const rules = await seedBookingRules(tx);
    const reformers = await tx.insert(reformer).values(SEED_REFORMERS).onConflictDoNothing({ target: reformer.number }).returning({ id: reformer.id });
    const types = await tx.insert(packageType).values(SEED_PACKAGE_TYPES).onConflictDoNothing({ target: packageType.key }).returning({ id: packageType.id });
    let slots = 0;
    if (horas.length > 0) {
      const llave = (weekday: number, startTime: string) => `${weekday}|${turnoDe(startTime)}`;
      const pares = new Map(horas.map((h) => [llave(h.weekday, h.startTime), { weekday: h.weekday, turno: turnoDe(h.startTime), desde: DESDE_SIEMPRE }]));
      const versiones = await tx
        .insert(scheduleVersion)
        .values([...pares.values()])
        .returning({ id: scheduleVersion.id, weekday: scheduleVersion.weekday, turno: scheduleVersion.turno });
      const idDe = new Map(versiones.map((v) => [`${v.weekday}|${v.turno}`, v.id]));
      const filas = await tx
        .insert(scheduleSlot)
        .values(horas.map((h) => ({ ...h, versionId: idDe.get(llave(h.weekday, h.startTime))! })))
        .returning({ id: scheduleSlot.id });
      slots = filas.length;
    }
    return { rules, reformers: reformers.length, types: types.length, slots };
  });
}
```

- [ ] **Paso 9: El horario de la alumna usa `turnoDe`.** En `src/lib/alumna/horario.ts`:
  - Sumar el import `import { turnoDe, type Turno } from '@/lib/booking/turno';` junto a los de `@/lib/booking/…`.
  - En `ClassView` (renglón 31), `turno: 'manana' | 'tarde';` pasa a `turno: Turno;`.
  - Borrar el renglón 131 (`const turnoOf = …`).
  - En el renglón 186, cambiar `turno: turnoOf(time)` por `turno: turnoDe(time)`.

- [ ] **Paso 10: Las horas en las pruebas.** En `tests/helpers/booking.ts`, los imports de arriba quedan:

```ts
import { randomInt } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, packageType, reformer, scheduleSlot, scheduleVersion, student, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { studioInstant } from '@/lib/booking/time';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
```

y, después de `makeClass`:

```ts
/**
 * Horas del horario de siempre, cada una en la versión de su día y su turno que vale desde `desde` («desde siempre» si no
 * se dice). La versión se crea si falta. Devuelve los ids de las horas en el orden en que llegaron.
 */
export async function makeSlots(
  db: Db,
  horas: { weekday: number; startTime: string; coachId: string; durationMinutes?: number; active?: boolean; desde?: string }[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const { desde = DESDE_SIEMPRE, ...h } of horas) {
    const turno = turnoDe(h.startTime);
    await db.insert(scheduleVersion).values({ weekday: h.weekday, turno, desde }).onConflictDoNothing();
    const [v] = await db
      .select({ id: scheduleVersion.id })
      .from(scheduleVersion)
      .where(and(eq(scheduleVersion.weekday, h.weekday), eq(scheduleVersion.turno, turno), eq(scheduleVersion.desde, desde)));
    const [s] = await db.insert(scheduleSlot).values({ ...h, versionId: v.id }).returning({ id: scheduleSlot.id });
    ids.push(s.id);
  }
  return ids;
}
```

En `tests/booking-clock.test.ts`:
- El renglón 4 queda `import { booking, classSession, setting, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';`.
- El renglón 28 queda `import { SISTEMA, alumna, at, fillClass, makeClass, makeSlots, makeStudent, makeStudio, type Studio } from './helpers/booking';`.
- El `beforeEach` de `describe('crear las clases desde el horario semanal')` queda:

```ts
  beforeEach(async () => {
    await makeSlots(db, [
      { weekday: 0, startTime: '07:00', coachId: studio.coachId }, // lunes
      { weekday: 5, startTime: '18:00', coachId: studio.coachId }, // sábado
      { weekday: 2, startTime: '09:00', coachId: studio.coachId, active: false }, // miércoles, apagada
    ]);
  });
```

y el renglón 290 queda:

```ts
    await makeSlots(db, [{ weekday: 5, startTime: '09:00', coachId: studio.coachId }]); // sábado
```

- [ ] **Paso 11: Correr las pruebas**

Run: `P test tests/panel-ajustes-esquema.test.ts tests/booking-seed.test.ts tests/booking-clock.test.ts tests/alumna-horario.test.ts tests/alumna-estudio.test.ts tests/test-db.test.ts`
Expected: PASS. `test-db` cuenta 24 migraciones, las mismas del journal. `booking-seed` sigue dando `slots: 32` y 31 tras borrar una hora (las versiones siguen, así que no vuelve a cargar).

- [ ] **Paso 12: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add drizzle/0023_panel-ajustes.sql drizzle/meta src/db/schema/booking.ts src/lib/booking/turno.ts src/lib/booking/seed.ts src/lib/alumna/horario.ts tests/helpers/booking.ts tests/booking-clock.test.ts tests/booking-seed.test.ts tests/panel-ajustes-esquema.test.ts
git commit -m "Panel: migración 0023, el horario por turnos con fecha (versiones desde siempre para lo que ya había), lo nuevo de cada clase y los días abiertos antes"
```

---

---

### Tarea 3: Los días que ve la alumna, con los abiertos antes, y el equipo que reserva en días ocultos

La alumna ve y reserva de hoy a hoy + `abreDias`, más los días de `dia_abierto` (D-35; decisión 5), aunque queden días sin abrir en medio. El equipo puede reservarle, o cambiarla, a una clase ya creada de un día que ella todavía no ve (regla 6 del usuario, que cambió la spec). Lo cerrado sigue cerrado para todos: una clase que ya empezó, que está dentro de `cierraMinutos` o que el estudio canceló.

`bookingWindow` recibe `abiertos`, que ahora es obligatorio. Así TypeScript obliga a revisar cada llamada.
- Donde solo importa si la reserva ya cerró (el horario de la alumna, aceptar una oferta, `acceso`), se usa la parte nueva `reservaCerrada`.
- Donde se reserva, los días abiertos se leen dentro de la transacción y después del candado de la clase. «Deshacer» de la semana (tarea 7) bloquea esas clases antes de cerrar un día, así que reservar y deshacer no se cruzan.

`veLaAlumna` es pura y vive en `decide.ts`: ese módulo llega a pantallas de la alumna (por `mis-clases-textos.ts`) y no puede leer la base. `dias-abiertos.ts` la vuelve a exportar, así que se importa de donde dice el armazón.

**Files:**
- Create: `src/lib/booking/dias-abiertos.ts` (`diasAbiertos`, `veLaAlumna` exportada de nuevo, `diasQueVe`)
- Modify: `src/lib/booking/decide.ts`, renglones 399 a 405: `reservaCerrada`, `veLaAlumna` y `bookingWindow` con `abiertos`.
- Modify: `src/lib/booking/book.ts`:
  - renglones 29 a 53: `assertBookable` con `abiertos` y `opts.equipo`
  - renglón 114: `bookTx` lee los días abiertos con la clase bloqueada.
- Modify: `src/lib/booking/move.ts`, renglón 80. El equipo cambia también a un día oculto.
- Modify: `src/lib/booking/waitlist.ts`:
  - renglón 7, el import
  - renglón 69, `joinWaitlist`
  - renglón 139, `acceptOffer` con `reservaCerrada`
- Modify: `src/lib/booking/offers.ts`, renglones 96 y 199.
- Modify: `src/lib/booking/clock.ts`, renglones 97 a 104 (`offerFreePlacesTick`).
- Modify: `src/lib/equipo/acceso.ts`:
  - renglón 4, el import
  - renglones 71 y 72, el comentario
  - renglón 93, `reservar`
- Modify: `src/lib/equipo/reservas.ts`, renglones 15 a 20: el comentario de arriba, que decía que el equipo reserva con las mismas reglas que la alumna.
- Modify: `src/lib/alumna/horario.ts`:
  - renglón 6, el import
  - renglones 60 a 69, `Horario.abiertos`
  - renglones 93 a 99, `classState`
  - renglones 133 a 146 y 198, `loadHorario`
- Modify: `src/components/alumna/horario/semanas.ts`, renglones 15 a 34. Un día abierto antes no sale apagado. Las páginas sin ningún día que vea no salen.
- Modify: `src/lib/alumna/clase.ts`, renglones 259 a 277 (`loadClase`).
- Modify: `src/lib/alumna/espera.ts`, renglón 132 (`porQueNoSeAnota`).
- Modify: `src/lib/alumna/cambiar-clase.ts`:
  - renglón 10, el import
  - renglón 20, el comentario
  - renglones 58 a 65: las fechas son las que ve.
- Modify: `src/lib/alumna/mis-clases.ts`:
  - renglón 7, el import
  - `MisClases.abiertos`, después de `reglas` (renglón 90)
  - el `return` de `loadMisClases`, renglón 200
- Modify: `src/lib/alumna/mis-clases-vista.ts`, renglones 253 a 273. «Ver el horario» en pausa cuenta también los días abiertos antes.
- Modify (pruebas que llaman las firmas que cambian, o que dicen la regla vieja):
  - `tests/booking-decide.test.ts`, renglones 125 a 140: `bookingWindow` con `abiertos`.
  - `tests/booking-llegada.test.ts`, renglones 12 a 27: `assertBookable` con `abiertos`.
  - `tests/equipo-acceso.test.ts`, renglones 68 a 79. A 10 días el equipo ya puede reservar. Antes la prueba decía que no: es la regla 6 del usuario.
  - `tests/alumna-mis-clases-vista.test.ts`: un caso nuevo dentro de `describe('sin clases reservadas')`.
  - `tests/alumna-semanas.test.ts`: un caso nuevo.
- Sin cambios:
  - `tests/equipo-clases.test.ts`, renglones 189 a 224 («lo que dice `acceso` coincide con los servicios»). A 10 días, `acceso` y `reservarPorAlumna` cambian juntos: los dos dicen que sí.
  - `src/components/alumna/horario/week-grid.tsx`: su nota «Los días que faltan se abren N días antes» sigue saliendo cuando una página tiene días apagados.
- Test: `tests/dias-abiertos.test.ts` (nuevo)

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
// tests/dias-abiertos.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, diaAbierto, reformer, waitlistEntry } from '@/db/schema';
import { semanas } from '@/components/alumna/horario/semanas';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { offerFreePlacesTick } from '@/lib/booking/clock';
import { bookingWindow, reservaCerrada } from '@/lib/booking/decide';
import { diasAbiertos, diasQueVe, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { acceso } from '@/lib/equipo/acceso';
import { cambiarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
/** Lunes 23 de noviembre, 10:00 AM. Con `abreDias` 7, la alumna ve hasta el lunes 30. */
const NOW = at('2026-11-23', '10:00');
const storage = { url: (key: string) => `/fotos/${key}` };
const NINGUNO: ReadonlySet<string> = new Set();

describe('qué días ve la alumna', () => {
  it('de hoy a hoy + abreDias, más los abiertos antes, aunque queden días sin abrir en medio', () => {
    expect(veLaAlumna('2026-11-30', '2026-11-23', R, NINGUNO)).toBe(true);
    expect(veLaAlumna('2026-12-01', '2026-11-23', R, NINGUNO)).toBe(false);
    const abiertos = new Set(['2026-12-03']);
    expect(veLaAlumna('2026-12-03', '2026-11-23', R, abiertos)).toBe(true);
    expect(veLaAlumna('2026-12-02', '2026-11-23', R, abiertos)).toBe(false);
    // Uno ya dentro de la ventana o que ya pasó no se repite ni se suma.
    expect(diasQueVe('2026-11-23', { abreDias: 2 }, new Set(['2026-12-03', '2026-11-24', '2026-11-20']))).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-12-03']);
  });

  it('la ventana: abierta en un día abierto antes; lo cerrado sigue cerrado aunque el día esté abierto', () => {
    const lejos = at('2026-12-03', '08:00');
    expect(bookingWindow(lejos, NOW, R, NINGUNO)).toBe('aun_no');
    expect(bookingWindow(lejos, NOW, R, new Set(['2026-12-03']))).toBe('abierta');
    expect(bookingWindow(at('2026-11-23', '09:00'), NOW, R, new Set(['2026-11-23']))).toBe('cerrada');
    expect(reservaCerrada(at('2026-11-23', '10:30'), NOW, { cierraMinutos: 30 })).toBe(true);
    expect(reservaCerrada(at('2026-11-23', '10:31'), NOW, { cierraMinutos: 30 })).toBe(false);
  });
});

describe('con la base', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  const abrir = (...fechas: string[]) => db.insert(diaAbierto).values(fechas.map((localDate) => ({ localDate })));

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('diasAbiertos trae los de esa fecha en adelante', async () => {
    await abrir('2026-11-20', '2026-12-03', '2026-12-10');
    expect([...(await diasAbiertos(db, '2026-11-23'))].sort()).toEqual(['2026-12-03', '2026-12-10']);
    expect([...(await diasAbiertos(db, '2026-12-03'))].sort()).toEqual(['2026-12-03', '2026-12-10']);
  });

  it('la alumna no reserva un día que todavía no ve; sí uno que el equipo abrió antes', async () => {
    const lejos = await makeClass(db, studio, '2026-12-03', '08:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await abrir('2026-12-03');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).bookingId).toBeTruthy();
  });

  it('días salteados: abrir el jueves 3 no abre el miércoles 2, ni para reservar ni para la lista de espera', async () => {
    const miercoles = await makeClass(db, studio, '2026-12-02', '08:00');
    const jueves = await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: miercoles }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: miercoles }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await book(db, alumna(sofia), { studentId: sofia, classId: jueves }, NOW);
  });

  it('cambiarse: la alumna, solo a un día que ve; el equipo, también a uno que ella todavía no ve', async () => {
    const martes = await makeClass(db, studio, '2026-11-24', '18:00');
    const lejos = await makeClass(db, studio, '2026-12-04', '08:00');
    const reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: martes }, NOW)).bookingId;
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await cambiarPorAlumna(db, await makeEquipo(db, 'recepcion'), { studentId: sofia, bookingId: reserva, toClassId: lejos }, NOW);
    const [nueva] = await db.select({ status: booking.status }).from(booking).where(and(eq(booking.studentId, sofia), eq(booking.classId, lejos)));
    expect(nueva.status).toBe('reservada');
  });

  it('el equipo reserva por ella un día que ella todavía no ve; una clase cerrada o cancelada, no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const lejos = await makeClass(db, studio, '2026-12-08', '08:00');
    expect((await reservarPorAlumna(db, recepcion, { studentId: sofia, classId: lejos }, NOW)).bookingId).toBeTruthy();
    // Lo que dice `acceso` coincide con el servicio.
    const [c] = await db.select().from(classSession).where(eq(classSession.id, lejos));
    expect(acceso(recepcion, c, NOW, R).reservar).toBe(true);
    // Ya empezó: cerrada para todos, con un texto para el equipo.
    const empezada = await makeClass(db, studio, '2026-11-23', '09:30');
    const err = await reservarPorAlumna(db, recepcion, { studentId: sofia, classId: empezada }, NOW).then(
      () => null,
      (e: Error) => e.message,
    );
    expect(err).toBe('Esta clase ya empezó.');
    expect(err).not.toMatch(A_LA_ALUMNA);
    const cancelada = await makeClass(db, studio, '2026-12-09', '08:00');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    await expect(reservarPorAlumna(db, recepcion, { studentId: sofia, classId: cancelada }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('el horario trae los días abiertos antes, salteados; `abiertos` dice cuáles pasan de `hasta`', async () => {
    await makeClass(db, studio, '2026-11-25', '08:00');
    await makeClass(db, studio, '2026-12-02', '08:00'); // no se ve
    await makeClass(db, studio, '2026-12-03', '08:00'); // abierto antes
    await makeClass(db, studio, '2026-12-05', '18:00'); // abierto antes
    // Uno dentro de la ventana y uno que ya pasó no cuentan en `abiertos`.
    await abrir('2026-11-20', '2026-11-27', '2026-12-03', '2026-12-05');
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.hasta).toBe('2026-11-30');
    expect(h.days.map((d) => d.date)).toEqual(['2026-11-25', '2026-12-03', '2026-12-05']);
    expect(h.abiertos).toEqual(['2026-12-03', '2026-12-05']);
    expect(h.days[1].classes[0]).toMatchObject({ state: 'libre', free: 5 });
    // En computadora, los días abiertos no salen apagados; los de en medio, sí.
    const cols = semanas(h).flatMap((s) => s.cols);
    const fuera = (date: string) => cols.find((c) => c.date === date)!.fuera;
    expect(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map(fuera)).toEqual([true, true, false, true, false]);
  });

  it('sin clases en la ventana, el horario trae igual el día abierto antes; sin nada, `abiertos` viene vacío', async () => {
    expect(await loadHorario(db, null, NOW, { storage })).toMatchObject({ days: [], abiertos: [] });
    await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    expect((await loadHorario(db, null, NOW, { storage })).days.map((d) => d.date)).toEqual(['2026-12-03']);
  });

  it('Elegir lugar: un día abierto antes se reserva; en un día que no ve, con lugar que le dio el equipo, «Ya tienes lugar»', async () => {
    const abierto = await makeClass(db, studio, '2026-12-03', '08:00');
    const oculto = await makeClass(db, studio, '2026-12-04', '08:00');
    expect(await loadClase(db, abierto, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase se abre 7 días antes.', razon: 'abre', abreEl: '2026-11-26' });
    await abrir('2026-12-03');
    expect(await loadClase(db, abierto, sofia, NOW, { storage })).toMatchObject({ closed: null, razon: null, abreEl: null });
    await reservarPorAlumna(db, await makeEquipo(db, 'recepcion'), { studentId: sofia, classId: oculto }, NOW);
    expect(await loadClase(db, oculto, sofia, NOW, { storage })).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', razon: 'mia', abreEl: null });
  });

  it('Cambiar de clase ofrece también los días abiertos antes', async () => {
    const martes = await makeClass(db, studio, '2026-11-24', '18:00');
    const reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: martes }, NOW)).bookingId;
    await abrir('2026-12-03');
    expect((await loadCambio(db, sofia, reserva, NOW))?.fechas).toEqual([
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-03',
    ]);
  });

  it('el paso de lugares libres del reloj solo ofrece en días que la alumna ve, con los abiertos antes', async () => {
    const lejos = await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    // Cuatro reformers en uso y cuatro reservas: llena. Sofía se anota en la lista.
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    for (let i = 1; i <= 4; i++) {
      const s = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
      await book(db, alumna(s), { studentId: s, classId: lejos }, NOW);
    }
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW);
    const estado = async () => (await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].s;
    // El reformer 5 vuelve a estar en uso: hay lugar.
    await db.update(reformer).set({ inUse: true }).where(eq(reformer.number, 5));
    // Si el día ya no estuviera abierto, no se le ofrece.
    await db.delete(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-03'));
    expect(await offerFreePlacesTick(db, NOW)).toBe(0);
    expect(await estado()).toBe('esperando');
    await abrir('2026-12-03');
    expect(await offerFreePlacesTick(db, NOW)).toBe(1);
    expect(await estado()).toBe('ofrecida');
  });
});
```

En `tests/alumna-mis-clases-vista.test.ts`, dentro de `describe('sin clases reservadas', …)`, después del caso «"Ver el horario" en pausa abre en el día "desde" si ya está abierto…»:

```ts
  it('en pausa, con un día abierto antes de cuando vuelve: «Ver el horario» abre en ese día (plan de la 2b, tarea 3)', () => {
    const conAbiertos = (abiertos: string[]) => ({ ...mis({ paquetes: [paq({ pausa: enPausa })] }), reglas: { abreDias: 5 }, abiertos });
    // Vuelve el 6 y se abre solo hasta el 5: el 8, abierto antes, ya lo ve.
    expect(reservaFuera(conAbiertos(['2026-12-08']), HOY)).toBe(false);
    expect(vacio(conAbiertos(['2026-12-08']), HOY).accion).toEqual({ label: 'Ver el horario', href: '/?dia=2026-12-08' });
    // Uno abierto antes de que vuelva no le sirve: sin botón, como antes.
    expect(reservaFuera(conAbiertos(['2026-12-04']), HOY)).toBe(true);
    expect(vacio(conAbiertos(['2026-12-04']), HOY).accion).toBeNull();
  });
```

En `tests/alumna-semanas.test.ts`, dentro del `describe`, al final:

```ts
  it('con un día abierto antes lejos, las páginas de en medio, sin ningún día que vea, no salen (plan de la 2b, tarea 3)', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', abiertos: ['2026-12-31'], days: ['2026-11-30', '2026-12-31'].map(dia) });
    expect(s.map((x) => [x.nombre, x.cols[0].date, x.falta])).toEqual([
      ['Estos 7 días', '2026-11-30', false],
      ['Los 7 que siguen', '2026-12-07', true],
      ['Más adelante', '2026-12-28', true],
    ]);
    expect(s[2].cols.map((c) => [c.day, c.fuera])).toEqual([[28, true], [29, true], [30, true], [31, false], [1, true], [2, true]]);
  });
```

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `P test tests/dias-abiertos.test.ts tests/alumna-mis-clases-vista.test.ts tests/alumna-semanas.test.ts`
Expected: FAIL. No existe `@/lib/booking/dias-abiertos`. `reservaCerrada` no está en `decide.ts`. En las vistas, el día 8 abierto antes sigue «fuera».

- [ ] **Paso 3: La regla.** En `src/lib/booking/decide.ts`, `bookingWindow` (renglones 401 a 405) se reemplaza por:

```ts
/** La reserva ya se cerró: empezó la clase o faltan menos de `cierraMinutos` (regla 3). Vale para la alumna y el equipo. */
export function reservaCerrada(startsAt: Date, now: Date, rules: Pick<BookingRules, 'cierraMinutos'>): boolean {
  return now.getTime() >= startsAt.getTime() - rules.cierraMinutos * MIN;
}

/**
 * La alumna ve ese día (de Cancún) en el horario y lo puede reservar: de hoy a hoy + `abreDias` días de calendario, más
 * los días que el equipo abrió antes (`abiertos`, de `diasAbiertos`; D-35), aunque queden días sin abrir en medio. Vive
 * aquí, y `dias-abiertos.ts` la vuelve a exportar, porque este módulo llega a pantallas de la alumna y no lee la base.
 */
export function veLaAlumna(fecha: string, today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>): boolean {
  return daysBetween(today, fecha) <= rules.abreDias || abiertos.has(fecha);
}

/**
 * Regla 3, como la ve la alumna: se abre cuando ve ese día (`veLaAlumna`) y se cierra `cierraMinutos` antes de empezar.
 * El equipo reserva también en `aun_no` (`assertBookable` con `equipo`); lo cerrado está cerrado para todos.
 */
export function bookingWindow(startsAt: Date, now: Date, rules: Pick<BookingRules, 'abreDias' | 'cierraMinutos'>, abiertos: ReadonlySet<string>): BookingWindow {
  if (reservaCerrada(startsAt, now, rules)) return 'cerrada';
  return veLaAlumna(studioDate(startsAt), studioDate(now), rules, abiertos) ? 'abierta' : 'aun_no';
}
```

(`MIN`, `daysBetween` y `studioDate` ya están en el archivo.)

- [ ] **Paso 4: Los días abiertos.** Crear `src/lib/booking/dias-abiertos.ts`:

```ts
import { gte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { diaAbierto } from '@/db/schema';
import type { BookingRules } from './rules';
import { addDays } from './time';

export { veLaAlumna } from './decide';

/**
 * Las fechas que el equipo abrió antes (`dia_abierto`, D-35) de `desde` en adelante. Quien reserva la lee dentro de su
 * transacción y después de bloquear la clase: «Deshacer» de la semana bloquea las clases de esos días antes de cerrarlos,
 * así que o ve el día abierto con la reserva hecha, o cerrado sin ella.
 */
export async function diasAbiertos(db: DbOrTx, desde: string): Promise<Set<string>> {
  const rows = await db.select({ fecha: diaAbierto.localDate }).from(diaAbierto).where(gte(diaAbierto.localDate, desde));
  return new Set(rows.map((r) => r.fecha));
}

/** Los días que ve la alumna, en orden: de hoy a hoy + `abreDias`, y después los abiertos antes que pasan de ahí. */
export function diasQueVe(today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>): string[] {
  const ventana = Array.from({ length: rules.abreDias + 1 }, (_, i) => addDays(today, i));
  const hasta = ventana.at(-1)!;
  return [...ventana, ...[...abiertos].filter((d) => d > hasta).sort()];
}
```

- [ ] **Paso 5: Reservar, cambiarse, la lista y el reloj.**

En `src/lib/booking/book.ts`, sumar `import { diasAbiertos } from './dias-abiertos';` y reemplazar `assertBookable` (con su comentario, renglones 29 a 53):

```ts
/**
 * La clase sigue en pie y dentro de su ventana para reservar (regla 3, con los días que el equipo abrió antes: `abiertos`,
 * de `diasAbiertos`, leídos con la clase ya bloqueada). Con `equipo` (el equipo reserva o cambia por ella) vale también un
 * día que la alumna todavía no ve (regla 6 del usuario, 2026-12-07); lo cerrado sigue cerrado. Con `llegada` (el equipo
 * recibe a quien llegó sin reserva, plan de Alumnas del panel, decisión 3) se puede aunque ya se haya cerrado la reserva o
 * haya empezado, hasta que termina la clase y mientras el reloj no la haya cerrado (`closedAt`): una reserva en una clase
 * cerrada gastaría una clase y nunca pasaría a `tomada` ni a `falta`. `closedAt` es opcional en el tipo porque la alumna no
 * lo lee (`CLASE_PARA_ALUMNA`); la llegada siempre pasa la fila entera de `lockClass`, que lo trae.
 */
export function assertBookable(
  cls: Pick<ClassRow, 'status' | 'startsAt' | 'durationMinutes'> & Partial<Pick<ClassRow, 'closedAt'>>,
  now: Date,
  rules: BookingRules,
  abiertos: ReadonlySet<string>,
  opts: { llegada?: boolean; equipo?: boolean } = {},
) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  const window = bookingWindow(cls.startsAt, now, rules, abiertos);
  if (window === 'cerrada') {
    if (opts.llegada) {
      if (cls.closedAt || now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000) throw new UserFacingError('Esta clase ya terminó.');
      return;
    }
    // Con `cierraMinutos` la reserva se cierra un rato antes de que empiece la clase.
    throw new UserFacingError(now.getTime() >= cls.startsAt.getTime() ? 'Esta clase ya empezó.' : 'Ya no se puede reservar esta clase.');
  }
  if (window === 'aun_no' && !opts.equipo) throw new UserFacingError(`Esta clase se abre ${rules.abreDias} ${rules.abreDias === 1 ? 'día' : 'días'} antes.`);
}
```

y en `bookTx` (renglón 114) cambiar `assertBookable(cls, now, rules, { llegada: opts.llegada });` por:

```ts
  // Los días abiertos, con la clase ya bloqueada (la carrera con «Deshacer» de la semana).
  assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate), { llegada: opts.llegada, equipo: actor.kind === 'equipo' });
```

En `src/lib/booking/move.ts`, sumar `import { diasAbiertos } from './dias-abiertos';` y cambiar el renglón 80 (`assertBookable(to, now, rules);`) por:

```ts
      // El equipo la cambia también a un día que ella todavía no ve (regla 6 del 2026-12-07); ella, solo a uno que ve.
      assertBookable(to, now, rules, await diasAbiertos(tx, to.localDate), { equipo: actor.kind === 'equipo' });
```

En `src/lib/booking/waitlist.ts`:
- El renglón 7 queda `import { reservaCerrada } from './decide';` y se suma `import { diasAbiertos } from './dias-abiertos';`.
- En `joinWaitlist` (renglón 69), `assertBookable(cls, now, rules);` queda `assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate));`.
- En `acceptOffer` (renglón 139), `const cerrada = bookingWindow(cls.startsAt, now, rules) === 'cerrada';` queda `const cerrada = reservaCerrada(cls.startsAt, now, rules);`.

En `src/lib/booking/offers.ts`, sumar `import { diasAbiertos } from './dias-abiertos';`. Los renglones 96 (`offerFreePlaces`) y 199 (`ofrecerLugaresLibres`) quedan los dos:

```ts
  if (bookingWindow(cls.startsAt, now, rules, await diasAbiertos(tx, cls.localDate)) !== 'abierta') return 0;
```

En `src/lib/booking/clock.ts`, sumar `import { diasAbiertos } from './dias-abiertos';`. En `offerFreePlacesTick`, el principio (renglones 97 a 104) queda:

```ts
export async function offerFreePlacesTick(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  // Solo días que ve la alumna, con los abiertos antes. Adentro, `ofrecerLugaresLibres` lo vuelve a ver con la clase bloqueada.
  const abiertos = await diasAbiertos(db, studioDate(now));
  const waiting = (
    await db
      .selectDistinct({ classId: waitlistEntry.classId, startsAt: classSession.startsAt })
      .from(waitlistEntry)
      .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
      .where(and(eq(waitlistEntry.status, 'esperando'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
  ).filter((w) => bookingWindow(w.startsAt, now, rules, abiertos) === 'abierta');
```

(lo demás de la función no cambia).

- [ ] **Paso 6: El equipo.** En `src/lib/equipo/acceso.ts`, el renglón 4 queda `import { reservaCerrada } from '@/lib/booking/decide';`. El comentario de los renglones 71 y 72 queda:

```ts
  // Lo que aplican los servicios (casos de Fable del panel, 6): mover y reservar, hasta que empieza (`moveClass`,
  // `assertBookable`); reservar, además, hasta `cierraMinutos` antes. El equipo reserva también en un día que las alumnas
  // todavía no ven (regla 6 del usuario, 2026-12-07): `abreDias` no cuenta aquí.
```

y el renglón 93:

```ts
    reservar: enPie && !reservaCerrada(c.startsAt, now, rules) && has('reservas.alumnas'),
```

(El tipo de `rules` en `acceso` se queda igual: quien llama ya manda las reglas enteras.)

En `src/lib/equipo/reservas.ts`, el comentario de arriba (renglones 15 a 20) queda:

```ts
/**
 * «Reservar por una alumna» (`reservas.alumnas`). El equipo reserva, cambia y cancela con las mismas reglas que la
 * alumna (tope, saldo, Ilimitado, fila, horas para cancelar), salvo una: también reserva o la cambia a una clase de un día
 * que ella todavía no ve (regla 6 del usuario, 2026-12-07). Los servicios de `booking/` son los mismos y el movimiento queda
 * a nombre de quien lo hizo (`actorKind: 'equipo'`). Solo en las clases que ve (`acceso().ver`): una coach con este permiso
 * y sin «Ver todas las clases» reserva, cambia y cancela solo en las suyas.
 */
```

- [ ] **Paso 7: Lo que ve la alumna.**

`src/lib/alumna/horario.ts`:
- El renglón 6 queda `import { reservaCerrada } from '@/lib/booking/decide';` y se suma `import { diasAbiertos } from '@/lib/booking/dias-abiertos';`.
- En `Horario`, después de `abreDias: number;`:

```ts
  /**
   * Los días después de `hasta` que el equipo abrió antes (D-35), en orden: ya se ven y se reservan. Entre `hasta` y ellos
   * puede haber días sin abrir (salteados). El calendario que se desliza con más de 7 días espera su dibujo (3a).
   */
  abiertos: string[];
```

- En `classState`, el renglón `if (bookingWindow(c.startsAt, now, rules) === 'cerrada') return 'cerrada';` queda `if (reservaCerrada(c.startsAt, now, rules)) return 'cerrada';`.
- El comentario y el principio de `loadHorario` (de `/**` antes de la función hasta el `if (rows.length === 0) …`) quedan:

```ts
/**
 * El horario de hoy a hoy + abreDias, más los días que el equipo abrió antes: todo lo que ya se puede reservar (lectura 1;
 * la misma cuenta que `bookingWindow`). Con `studentId`, sus clases salen como suyas.
 */
export async function loadHorario(db: DbOrTx, studentId: string | null, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'>; rules?: BookingRules } = {}): Promise<Horario> {
  const rules = opts.rules ?? (await getBookingRules(db));
  const today = studioDate(now);
  const last = addDays(today, rules.abreDias);
  // Los días que el equipo abrió antes (D-35; plan de la 2b, decisión 5): se ven aunque pasen de `last`, salteados o no.
  const abiertos = [...(await diasAbiertos(db, addDays(last, 1)))].sort();
  const enVentana = and(gte(classSession.localDate, today), lte(classSession.localDate, last));
  const rows = await db
    .select({ id: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), abiertos.length > 0 ? or(enVentana, inArray(classSession.localDate, abiertos)) : enVentana))
    .orderBy(asc(classSession.startsAt));
  if (rows.length === 0) return { today, days: [], coaches: [], range: '', hasta: last, abreDias: rules.abreDias, abiertos };
```

- El `return` final (renglón 198) queda:

```ts
  return { today, days, coaches: await coachViews(db, rows.map((r) => r.coachId), opts.storage), range: rangeLabel(first, end), hasta: last, abreDias: rules.abreDias, abiertos };
```

`src/components/alumna/horario/semanas.ts`. El comentario de `SemanaCol.fuera` y la función quedan:

```ts
export type SemanaCol = { date: string; tag: string; day: number; hoy: boolean; /** Un día que todavía no ve (después de `hasta` y sin abrir antes): sin clases abiertas y apagado. */ fuera: boolean; dia: DayView | null };
```

```ts
/**
 * La semana por páginas de 7 días desde hoy (decidido por el usuario el 2026-12-04, en lugar de las semanas de calendario de
 * la lectura 29): los días que ya pasaron no le sirven a la alumna. Hoy es la primera columna; sin clases en domingo, el
 * domingo no lleva columna (6 columnas para 7 días), igual que antes. Los días abiertos antes (`abiertos`, D-35) no salen
 * apagados y alargan las páginas hasta el último. Una página sin ningún día que vea no sale (y un domingo sin clases al final
 * de la ventana no abre una página sin nada).
 */
export function semanas(h: Pick<Horario, 'today' | 'hasta' | 'days'> & Partial<Pick<Horario, 'abiertos'>>): Semana[] {
  if (h.days.length === 0) return [];
  const domingo = h.days.some((d) => weekdayOf(d.date) === 6);
  const porFecha = new Map(h.days.map((d) => [d.date, d]));
  const abiertos = new Set(h.abiertos ?? []);
  const tope = [h.hasta, ...abiertos].sort().at(-1)!;
  const fuera = (date: string) => date > h.hasta && !abiertos.has(date);
  const out: Semana[] = [];
  for (let inicio = h.today; inicio <= tope; inicio = addDays(inicio, 7)) {
    const cols = Array.from({ length: 7 }, (_, i) => addDays(inicio, i))
      .filter((date) => domingo || weekdayOf(date) !== 6)
      .map((date) => ({ date, tag: DOW[weekdayOf(date)], day: Number(date.slice(8)), hoy: date === h.today, fuera: fuera(date), dia: porFecha.get(date) ?? null }));
    if (cols.every((c) => c.fuera)) continue;
    const first = cols[0].date;
    const last = cols.at(-1)!.date;
    const { eyebrow: mes, title } = weekTitle(first, last);
    // Una página de un solo mes lleva el año («Diciembre 2026»), como el dibujo; la que cruza de mes queda «Noviembre y diciembre».
    const eyebrow = first.slice(5, 7) === last.slice(5, 7) ? `${mes} ${first.slice(0, 4)}` : mes;
    out.push({ nombre: NOMBRES[out.length] ?? 'Más adelante', eyebrow, titulo: title, rango: rangeLabel(first, last), cols, falta: cols.some((c) => c.fuera) });
  }
  return out;
}
```

`src/lib/alumna/clase.ts`. Sumar `import { diasAbiertos } from '@/lib/booking/dias-abiertos';`. En `loadClase`, el bloque de `let closed: string | null = null;` hasta `else if (free.length === 0) razon = 'llena';` (renglones 259 a 277) queda:

```ts
  // Con los días que el equipo abrió antes (D-35).
  const abiertos = await diasAbiertos(db, cls.localDate);
  const ventana = bookingWindow(cls.startsAt, now, rules, abiertos);
  let closed: string | null = null;
  try {
    assertBookable(cls, now, rules, abiertos);
  } catch (err) {
    if (!(err instanceof UserFacingError)) throw err;
    closed = err.message;
  }
  // El equipo pudo reservarle un día que ella todavía no ve (regla 6 del 2026-12-07): lo que cuenta es que ya es suya.
  if (mine && cls.status === 'programada' && ventana === 'aun_no') closed = 'Ya tienes lugar en esta clase.';
  if (!closed && mine) closed = 'Ya tienes lugar en esta clase.';
  // El 2e cambia esto por «Esta clase está llena» con la lista de espera.
  if (!closed && free.length === 0) closed = 'Esta clase está llena.';
  // La razón sale de los hechos, en el mismo orden que `closed` (no de su texto: el 2e-espera puede cambiar la frase de la llena).
  let razon: Razon | null = null;
  if (cls.status !== 'programada') razon = 'quito';
  else if (ventana === 'aun_no' && !mine) razon = 'abre';
  else if (ventana === 'cerrada') razon = now.getTime() >= cls.startsAt.getTime() ? 'empezo' : 'cerro';
  else if (mine) razon = 'mia';
  else if (free.length === 0) razon = 'llena';
```

`abreEl` (renglón 304) no cambia: solo se llena con `razon === 'abre'`.

`src/lib/alumna/espera.ts`. Sumar `import { diasAbiertos } from '@/lib/booking/dias-abiertos';`. En `porQueNoSeAnota` (renglón 132), `assertBookable(cls, now, rules);` queda `assertBookable(cls, now, rules, await diasAbiertos(db, cls.localDate));`.

`src/lib/alumna/cambiar-clase.ts`:
- El renglón 10 queda `import { studioDate, studioTime } from '@/lib/booking/time';` y se suma `import { diasAbiertos, diasQueVe } from '@/lib/booking/dias-abiertos';`.
- El comentario de `Cambio.fechas` (renglón 20) queda `/** Las fechas que ve en el horario (de hoy a hoy + \`abreDias\`, más los días abiertos antes) en que una clase se puede tomar de alguno de sus paquetes (regla 5). */`.
- El `for` de los renglones 60 a 65 queda:

```ts
  // Los días que ve en el horario: de hoy a hoy + `abreDias`, más los que el equipo abrió antes (plan de la 2b, tarea 3).
  for (const date of diasQueVe(today, rules, await diasAbiertos(db, today))) {
    const motivo = fueraDelPaquete(sueltos, date, await usedThatDay(db, studentId, date, rules, bookingId), rules, today);
    if (motivo === null) fechas.push(date);
    else fuera[date] = motivo;
  }
```

`src/lib/alumna/mis-clases.ts`:
- El import del renglón 7 queda `import { addDays, daysBetween, studioDate, studioTime } from '@/lib/booking/time';` y se suma `import { diasAbiertos } from '@/lib/booking/dias-abiertos';`.
- En `MisClases`, después de `reglas: …;`:

```ts
  /**
   * Los días que el equipo abrió antes y pasan de hoy + `abreDias` (D-35), en orden: ya los ve en el horario («Ver el
   * horario» en pausa, `vacio`).
   */
  abiertos: string[];
```

- En el `return` de `loadMisClases`, después de la línea de `reglas`:

```ts
    abiertos: [...(await diasAbiertos(db, addDays(today, rules.abreDias + 1)))].sort(),
```

`src/lib/alumna/mis-clases-vista.ts`. De `type ConReglas` hasta el final de `horarioDesde` (renglones 253 a 273) queda:

```ts
type ConReglas = Pick<MisClases, 'sinPaquete' | 'vencio' | 'paquetes'> & { reglas?: Pick<MisClases['reglas'], 'abreDias'>; abiertos?: readonly string[] };

/**
 * El primer día que ya ve en el horario desde `desde`: el mismo si cae en hoy + `abreDias`; si no, el primero de los que el
 * equipo abrió antes (D-35) que no es anterior. null si no ve ninguno o no hay reglas.
 */
function primerDiaQueVe(mis: ConReglas, desde: string, today: string): string | null {
  const abreDias = mis.reglas?.abreDias;
  if (abreDias === undefined) return null;
  if (desde <= addDays(today, abreDias)) return desde;
  return [...(mis.abiertos ?? [])].sort().find((d) => d >= desde) ?? null;
}

/**
 * En pausa, el día «desde» (`reservaDesde`) cae más allá de los días que ve en el horario (hoy + `abreDias` y los abiertos
 * antes): todavía no hay nada que pueda reservar, así que ni «Ver el horario» ni «Reservar otra clase» (decidido por el
 * usuario el 2026-12-05, I2 opción a). Sin las reglas (`abreDias`), no se sabe: false.
 */
export function reservaFuera(mis: ConReglas, today: string): boolean {
  const desde = reservaDesde(mis.paquetes, today);
  return !!desde && mis.reglas?.abreDias !== undefined && primerDiaQueVe(mis, desde, today) === null;
}

/**
 * «Ver el horario» en pausa: abre en el primer día que ya ve desde «desde» (revisión del 2026-12-05, M1; con los abiertos
 * antes, plan de la 2b); si no ve ninguno, sin botón (`reservaFuera`).
 */
function horarioDesde(mis: ConReglas, desde: string, today: string) {
  if (reservaFuera(mis, today)) return null;
  const dia = primerDiaQueVe(mis, desde, today);
  return dia ? { ...VER_HORARIO, href: `/?dia=${dia}` } : VER_HORARIO;
}
```

(`src/components/alumna/mis-clases/mis-clases-vista.tsx` ya pasa `mis` entero, que ahora trae `abiertos`: no cambia.)

- [ ] **Paso 8: Las pruebas de antes que llaman las firmas nuevas**

`tests/booking-decide.test.ts`, el `describe('cuándo se puede reservar (regla 3)')` queda:

```ts
describe('cuándo se puede reservar (regla 3)', () => {
  const clase = studioInstant('2026-12-02', '07:00');
  // Sin días abiertos antes (con ellos: `tests/dias-abiertos.test.ts`).
  const NINGUNO: ReadonlySet<string> = new Set();
  it('se abre 7 días de calendario antes', () => {
    expect(bookingWindow(clase, studioInstant('2026-11-24', '23:59'), R, NINGUNO)).toBe('aun_no');
    expect(bookingWindow(clase, studioInstant('2026-11-25', '00:00'), R, NINGUNO)).toBe('abierta');
  });
  it('se cierra al empezar', () => {
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:59'), R, NINGUNO)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '07:00'), R, NINGUNO)).toBe('cerrada');
  });
  it('con minutos de cierre, se cierra antes', () => {
    const r = { ...R, cierraMinutos: 30 };
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:29'), r, NINGUNO)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:30'), r, NINGUNO)).toBe('cerrada');
  });
});
```

`tests/booking-llegada.test.ts`. Después de `const CIERRA_10 = …;` (renglón 14) se suma:

```ts
// Sin días abiertos antes: la clase es de hoy.
const NINGUNO: ReadonlySet<string> = new Set();
```

y el `describe('la ventana de «Llegó sin reserva»')` queda:

```ts
describe('la ventana de «Llegó sin reserva»', () => {
  it('sin llegada, a las 7:58 ya está cerrada; con llegada se puede hasta que termina la clase', () => {
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10, NINGUNO)).toThrow('Ya no se puede reservar esta clase.');
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10, NINGUNO, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:50'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('Esta clase ya terminó.');
    expect(() => assertBookable({ ...cls, status: 'cancelada' }, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('El estudio canceló esta clase.');
  });
  it('una clase que el reloj ya cerró no recibe a nadie, aunque falten minutos (C1)', () => {
    expect(() => assertBookable({ ...cls, closedAt: at('2026-11-25', '08:20') }, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('Esta clase ya terminó.');
  });
});
```

`tests/equipo-acceso.test.ts`. El caso de los renglones 68 a 79 queda así, porque la regla 6 del usuario cambió lo que decía para «a 10 días»:

```ts
  it('mover y reservar valen hasta que empieza, como en los servicios; reservar, hasta que se cierra la reserva, también en días que las alumnas aún no ven', () => {
    // A media clase: cancelar sí (el estudio la puede cancelar ya empezada), mover y reservar no.
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:10'), RULES)).toMatchObject({ cancelar: true, mover: false, reservar: false });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:59'), RULES)).toMatchObject({ mover: true, reservar: true });
    // El equipo reserva también un día que las alumnas todavía no ven (regla 6 del usuario, 2026-12-07): a 10 días, sí.
    expect(acceso(GERENCIA, cls, at('2026-11-29', '10:00'), RULES)).toMatchObject({ mover: true, reservar: true });
    expect(acceso(GERENCIA, cls, at('2026-12-02', '10:00'), RULES).reservar).toBe(true);
    // Con `cierraMinutos`, la reserva se cierra antes de que empiece.
    const cierra = { ...RULES, cierraMinutos: 60 };
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:01'), cierra)).toMatchObject({ mover: true, reservar: false });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '06:59'), cierra).reservar).toBe(true);
  });
```

- [ ] **Paso 9: Correr las pruebas**

Run: `P test tests/dias-abiertos.test.ts tests/alumna-mis-clases-vista.test.ts tests/alumna-semanas.test.ts tests/booking-decide.test.ts tests/booking-llegada.test.ts tests/equipo-acceso.test.ts tests/equipo-clases.test.ts tests/equipo-reservas.test.ts tests/booking-book.test.ts tests/booking-move.test.ts tests/alumna-horario.test.ts tests/alumna-clase.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-espera.test.ts tests/booking-clock.test.ts`
Expected: PASS. Sin días abiertos todo sigue igual: `booking-book` (renglones 121 y 138) y `booking-move` (renglón 91) siguen rechazando a la alumna con «Esta clase se abre 7 días antes.».

- [ ] **Paso 10: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/booking/dias-abiertos.ts src/lib/booking/decide.ts src/lib/booking/book.ts src/lib/booking/move.ts src/lib/booking/waitlist.ts src/lib/booking/offers.ts src/lib/booking/clock.ts src/lib/equipo/acceso.ts src/lib/equipo/reservas.ts src/lib/alumna/horario.ts src/components/alumna/horario/semanas.ts src/lib/alumna/clase.ts src/lib/alumna/espera.ts src/lib/alumna/cambiar-clase.ts src/lib/alumna/mis-clases.ts src/lib/alumna/mis-clases-vista.ts tests/dias-abiertos.test.ts tests/alumna-mis-clases-vista.test.ts tests/alumna-semanas.test.ts tests/booking-decide.test.ts tests/booking-llegada.test.ts tests/equipo-acceso.test.ts
git commit -m "Panel: la alumna ve también los días abiertos antes (salteados o no) y el equipo reserva en días que ella aún no ve; lo cerrado sigue cerrado"
```

---

---

### Tarea 4: El reloj crea cada fecha con su versión del horario, hasta hoy + `abreDias` + 7, y solo fechas nuevas

El horario ya tiene versiones por turno y fecha (tarea 2). `horasPara` dice, para cada fecha, qué horas le tocan: por turno, la versión de su día con el `desde` más alto que no pasa de la fecha. Una versión sin horas quita el turno. `generateSessions` crea con eso.

El horizonte deja de ser 14 días fijos. Ahora es `horizonteDias` = `abreDias` + 7 (decisión 6): lo que ven las alumnas más una semana para el equipo. Subir `abreDias` alarga el horizonte y el reloj crea las fechas que faltan.

`generateSessionsIfDue` solo crea fechas nuevas: de `max(hoy, clases_hasta + 1)` a `hoy + horizonteDias`. Las fechas ya creadas solo cambian por lo que hace el equipo y por guardar el horario (tarea 12). Así, una clase ajustada a mano con una versión vieja no se duplica cuando entra una versión nueva con otra hora para esa fecha.

`loadEstudio` (la duración más común, que la tarea 6 usa para una clase extra) pasa a contar solo las horas que valen esa semana, no las de versiones viejas o futuras.

**El aviso de una clase extra** (decisión 16, con lo que decidió el usuario el 2026-12-07 a la revisión del plan): al abrir una clase extra (tarea 6) a su coach no se le avisa en ese momento, sino a los 5 minutos, desde el reloj: si Gerencia la deshace antes, no le llega nada. Este paso nuevo del reloj, `avisarExtras`, toma las clases `extra` en pie con `aviso_coach_at` nulo (tarea 2) abiertas hace 5 minutos o más (`created_at`), le manda a su coach «Te toca una clase nueva…» con la hora y la coach que tengan entonces (`avisarCoach`, tipo `abierta`) y las marca. Corre en cada vuelta del reloj, con la llave `extras` en el resultado de `runBookingTick`.

**Files:**
- Create: `src/lib/booking/horario-version.ts` (`SlotVigente`, `horasPara`)
- Modify: `src/lib/booking/clock.ts`:
  - renglones 3 y 12, los imports
  - renglones 15 y 16: `SESSIONS_AHEAD_DAYS` se va y entra `horizonteDias`
  - renglones 36 a 65: `generateSessions` y `generateSessionsIfDue`
  - `runBookingTick` (renglones 316 a 337): el paso `extras`
- Modify: `src/lib/equipo/avisos-coach.ts` (`ESPERA_AVISO_EXTRA_MIN`, `avisarExtras`)
- Modify: `src/lib/alumna/estudio.ts` (`loadEstudio(db, now = new Date())`, con `horasPara`) y su llamada en `src/app/alumna/(app)/vitrina-horario.tsx` (renglón 17).
- Modify: `scripts/reservas-cargar.ts`. Con un horario recién cargado crea todo el horizonte; si ya había horario, solo las fechas nuevas, como el reloj. El texto ya no dice «14 días».
- Modify: el comentario de `scripts/e2e-prepare.ts` (renglón 78). La llamada `generateSessions(db, ahora)` no cambia y crea hasta hoy + `abreDias` + 7.
- Modify: el comentario de `closeDay` en `src/lib/booking/class-cancel.ts` (renglón 137), que decía «el reloj las crea 14 días antes».
- Modify: los títulos de `tests/booking-clock.test.ts` (renglón 61) y `tests/booking-seed.test.ts` (renglón 81), que decían «14 días». Sus cuentas no cambian: con `abreDias` 7 el horizonte sigue siendo 14. Con solo fechas nuevas, la secuencia de `generateSessionsIfDue` (renglones 76 a 83: 4, 0, 0, 2) también da lo mismo. En «con todo a la vez…», los dos `toEqual` del resultado de `runBookingTick` (renglones 314 y 327) suman `extras: 0`.
- Modify: `tests/alumna-estudio.test.ts`, un caso nuevo.
- Modify: `tests/equipo-avisos-coach.test.ts` (plan del Inicio, tarea 2): las pruebas de `avisarExtras`.
- Test: `tests/booking-horario-version.test.ts` (nuevo)

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
// tests/booking-horario-version.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, scheduleVersion, setting, teamMember } from '@/db/schema';
import { generateSessions, generateSessionsIfDue, horizonteDias } from '@/lib/booking/clock';
import { horasPara } from '@/lib/booking/horario-version';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioTime } from '@/lib/booking/time';
import { readState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at, makeSlots, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
/** Lunes 23 de noviembre de 2026, 10:00 AM. */
const NOW = at('2026-11-23', '10:00');
const clases = async () =>
  (await db.select({ d: classSession.localDate, t: classSession.startsAt, slot: classSession.slotId }).from(classSession).orderBy(classSession.startsAt)).map((c) => [c.d, studioTime(c.t)]);

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

describe('las horas que le tocan a cada fecha', () => {
  it('por turno, la versión de su día con el desde más alto que no pasa de la fecha', async () => {
    const [ocho, dieciocho] = await makeSlots(db, [
      { weekday: 0, startTime: '08:00', coachId: studio.coachId },
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
    ]);
    // Desde el lunes 7 de diciembre la tarde del lunes cambia (7 y 8 PM con otra coach); la mañana sigue igual.
    const [andy] = await db.insert(teamMember).values({ name: 'Andy', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [s19, s20] = await makeSlots(db, [
      { weekday: 0, startTime: '19:00', coachId: andy.id, desde: '2026-12-07' },
      { weekday: 0, startTime: '20:00', coachId: andy.id, desde: '2026-12-07', durationMinutes: 55 },
    ]);
    const h = await horasPara(db, '2026-11-30', '2026-12-07');
    expect([...h.keys()]).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
    expect(h.get('2026-11-30')!.map((x) => [x.startTime, x.turno, x.slotId])).toEqual([
      ['08:00', 'manana', ocho],
      ['18:00', 'tarde', dieciocho],
    ]);
    expect(h.get('2026-12-01')).toEqual([]);
    expect(h.get('2026-12-07')!.map((x) => [x.startTime, x.turno, x.slotId, x.coachId, x.durationMinutes])).toEqual([
      ['08:00', 'manana', ocho, studio.coachId, 50],
      ['19:00', 'tarde', s19, andy.id, 50],
      ['20:00', 'tarde', s20, andy.id, 55],
    ]);
    expect(h.get('2026-12-07')![1]).toMatchObject({ weekday: 0, versionId: expect.any(String) });
    expect(h.get('2026-12-07')![1].versionId).not.toBe(h.get('2026-12-07')![0].versionId);
  });

  it('una versión sin horas quita el turno desde su fecha; las horas apagadas no cuentan', async () => {
    await makeSlots(db, [
      { weekday: 1, startTime: '08:00', coachId: studio.coachId },
      { weekday: 1, startTime: '09:00', coachId: studio.coachId, active: false },
      { weekday: 1, startTime: '18:00', coachId: studio.coachId },
    ]);
    // «Quitar este turno desde el martes 8».
    await db.insert(scheduleVersion).values({ weekday: 1, turno: 'tarde', desde: '2026-12-08' });
    const h = await horasPara(db, '2026-12-01', '2026-12-08');
    expect(h.get('2026-12-01')!.map((x) => x.startTime)).toEqual(['08:00', '18:00']);
    expect(h.get('2026-12-08')!.map((x) => x.startTime)).toEqual(['08:00']);
  });

  it('una versión que empieza después del rango no cuenta; un rango al revés no trae fechas', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId, desde: '2026-12-14' }]);
    expect((await horasPara(db, '2026-11-30', '2026-12-07')).get('2026-12-07')).toEqual([]);
    expect((await horasPara(db, '2026-12-14', '2026-12-14')).get('2026-12-14')!.map((x) => x.startTime)).toEqual(['18:00']);
    expect((await horasPara(db, '2026-12-08', '2026-12-07')).size).toBe(0);
  });
});

describe('el reloj con versiones', () => {
  const reglas = (abreDias: number) => ({ ...DEFAULT_BOOKING_RULES, abreDias });

  it('el horizonte es abreDias + 7', () => {
    expect(horizonteDias({ abreDias: 7 })).toBe(14);
    expect(horizonteDias({ abreDias: 1 })).toBe(8);
  });

  it('cada fecha sale con la versión que le toca, y cambia de versión en su fecha', async () => {
    await makeSlots(db, [
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
      { weekday: 0, startTime: '19:00', coachId: studio.coachId, desde: '2026-12-07' },
    ]);
    // De hoy (lunes 23, ya pasaron las 10 AM, no las 6 PM) al lunes 7.
    expect(await generateSessions(db, NOW)).toBe(3);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
      ['2026-12-07', '19:00'],
    ]);
  });

  it('con desde y hasta: solo ese rango, y nunca antes de hoy', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await generateSessions(db, NOW, { desde: '2026-11-30', hasta: '2026-11-30' })).toBe(1);
    expect(await generateSessions(db, NOW, { desde: '2026-11-01', hasta: '2026-11-23' })).toBe(1);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
    ]);
  });

  it('solo crea fechas nuevas: una versión nueva no rehace lo ya creado ni duplica una clase movida a mano', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    // Lunes 23, 30 y 7.
    expect(await generateSessionsIfDue(db, NOW)).toBe(3);
    // El equipo movió la del 30 a las 7 PM (ajustada a mano).
    const [del30] = await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-30'));
    await db.update(classSession).set({ startsAt: at('2026-11-30', '19:00'), movedAt: NOW, movedFrom: del30.startsAt, ajustadaAt: NOW }).where(eq(classSession.id, del30.id));
    // Una versión nueva de la tarde del lunes desde el 30 (la misma hora, otra versión): a las 6 PM ya no hay clase en pie
    // ese día, pero lo ya creado no se rehace.
    const [s18] = await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId, desde: '2026-11-30' }]);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    // Martes 24: entra el martes 8, sin clases.
    expect(await generateSessionsIfDue(db, at('2026-11-24', '06:00'))).toBe(0);
    expect((await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-30'))).map((c) => c.id)).toEqual([del30.id]);
    // Lunes 30: entran del 9 al 14; el lunes 14 sale con la versión nueva.
    expect(await generateSessionsIfDue(db, at('2026-11-30', '06:00'))).toBe(1);
    const [del14] = await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-14'));
    expect(del14.slotId).toBe(s18);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
  });

  it('el horizonte sigue a abreDias: subirlo crea las fechas que faltan; bajarlo no borra ni crea nada', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await generateSessionsIfDue(db, NOW)).toBe(3);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-07');
    // A 14 días: el horizonte llega al lunes 14 (hoy + 21) y solo crea esa fecha.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas(14) });
    expect(await generateSessionsIfDue(db, at('2026-11-23', '11:00'))).toBe(1);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
    // A 3 días: el horizonte (martes 24 + 10 = jueves 4) queda antes de lo creado; nada se borra.
    await db.update(setting).set({ value: reglas(3) }).where(eq(setting.key, BOOKING_RULES_KEY));
    expect(await generateSessionsIfDue(db, at('2026-11-24', '06:00'))).toBe(0);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
      ['2026-12-07', '18:00'],
      ['2026-12-14', '18:00'],
    ]);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
  });
});
```

En `tests/alumna-estudio.test.ts`:
- El import del esquema queda `import { reformer, scheduleSlot, teamMember } from '@/db/schema';`.
- Se suma `import { at, makeSlots } from './helpers/booking';`.
- Al final del `describe`:

```ts
  it('cuenta las horas que valen esa semana, cada fecha con su versión; una que empieza después no cuenta (plan de la 2b, tarea 4)', async () => {
    const [coach] = await db.select({ id: teamMember.id }).from(teamMember).limit(1);
    await makeSlots(db, [
      { weekday: 0, startTime: '08:00', coachId: coach.id },
      { weekday: 1, startTime: '08:00', coachId: coach.id },
      // Desde el lunes 7, la mañana del lunes dura 60 y suma una hora: la semana del 30 no lo ve; la del 7, sí.
      { weekday: 0, startTime: '08:00', coachId: coach.id, durationMinutes: 60, desde: '2026-12-07' },
      { weekday: 0, startTime: '09:00', coachId: coach.id, durationMinutes: 60, desde: '2026-12-07' },
    ]);
    expect((await loadEstudio(db, at('2026-11-30', '10:00'))).minutos).toBe(50);
    expect((await loadEstudio(db, at('2026-12-07', '10:00'))).minutos).toBe(60);
  });
```

En `tests/equipo-avisos-coach.test.ts` (plan del Inicio, tarea 2):
- El import del esquema queda `import { classSession, notification, studentNotification, teamMember, user } from '@/db/schema';`.
- El de `avisos-coach` queda `import { ESPERA_AVISO_EXTRA_MIN, avisarExtras, avisosDe } from '@/lib/equipo/avisos-coach';`, y se suma `import { runBookingTick } from '@/lib/booking/clock';`.
- Al final del archivo (las clases extra se insertan directo, con `extra: true` y `createdAt`: abrirlas desde el panel es de la tarea 6):

```ts
describe('el reloj: el aviso de una clase extra, a los 5 minutos (plan de la 2b, decisión 16)', () => {
  /** Una clase extra abierta a las 7:00 del 9 (`NOW`), el jueves 10 a las 9:00, con su aviso pendiente. */
  const extra = async (o: Partial<typeof classSession.$inferInsert> = {}) =>
    (
      await db
        .insert(classSession)
        .values({ localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), durationMinutes: 50, coachId: studio.coachId, extra: true, createdAt: NOW, ...o })
        .returning()
    )[0];
  const despues = (m: number) => new Date(NOW.getTime() + m * 60_000);
  const marca = async (id: string) => (await db.select({ a: classSession.avisoCoachAt }).from(classSession).where(eq(classSession.id, id)))[0].a;

  it('a los 4 minutos, nada; a los 5, «Te toca una clase nueva…» a su coach y la marca; la vuelta siguiente no repite', async () => {
    expect(ESPERA_AVISO_EXTRA_MIN).toBe(5);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await extra();
    expect(await avisarExtras(db, despues(4))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    expect(await marca(cls.id)).toBeNull();
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await avisosDeLaCoach(coach.id)).toEqual([
      { message: 'Te toca una clase nueva: el jueves 10 a las 9:00 AM.', href: `/panel/clases?dia=2026-12-10&clase=${cls.id}`, refId: cls.id },
    ]);
    expect(await marca(cls.id)).toEqual(despues(5));
    expect(await avisarExtras(db, despues(6))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(1);
  });

  it('una cancelada o una del horario de siempre, nada; una que ya empezó, solo la marca', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cancelada = await extra({ status: 'cancelada', cancelledAt: NOW });
    await db.insert(classSession).values({ localDate: '2026-12-10', startsAt: at('2026-12-10', '18:00'), durationMinutes: 50, coachId: studio.coachId, createdAt: NOW });
    const empezada = await extra({ localDate: '2026-12-09', startsAt: at('2026-12-09', '07:03') });
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    expect(await marca(empezada.id)).toEqual(despues(5));
    expect(await marca(cancelada.id)).toBeNull();
  });

  it('una coach sin cuenta: solo la marca, y no se vuelve a intentar', async () => {
    const cls = await extra();
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await db.select().from(notification)).toHaveLength(0);
    expect(await marca(cls.id)).toEqual(despues(5));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await avisarExtras(db, despues(10))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
  });

  it('va en el paso del reloj de cada minuto, con la llave `extras`', async () => {
    await extra();
    expect((await runBookingTick(db, despues(5))).extras).toBe(1);
    expect((await runBookingTick(db, despues(6))).extras).toBe(0);
  });
});
```

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `P test tests/booking-horario-version.test.ts tests/alumna-estudio.test.ts tests/equipo-avisos-coach.test.ts`
Expected: FAIL. No existe `@/lib/booking/horario-version`. `horizonteDias` no está en `clock.ts`. `loadEstudio` cuenta también la versión del 7 y da 60 para la semana del 30. `avisarExtras` y `ESPERA_AVISO_EXTRA_MIN` no se exportan de `avisos-coach.ts`.

- [ ] **Paso 3: Las horas de cada fecha.** Crear `src/lib/booking/horario-version.ts`:

```ts
import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { scheduleSlot, scheduleVersion } from '@/db/schema';
import { addDays, weekdayOf } from './time';
import { TURNOS, type Turno } from './turno';

/** Una hora del horario de siempre que vale en una fecha, con la versión de la que sale. */
export type SlotVigente = { slotId: string; versionId: string; weekday: number; turno: Turno; startTime: string; coachId: string; durationMinutes: number };

/**
 * Por fecha, de `desde` a `hasta` (las dos incluidas), las horas del horario de siempre que le tocan. Para cada turno de su
 * día de la semana vale la versión con el `desde` más alto que no pasa de la fecha (plan de la 2b, decisión 3); una versión
 * sin horas quita el turno desde su fecha. Solo horas activas, en orden de hora. Cada fecha del rango trae su lista (vacía
 * si ese día no hay clases); con `desde` después de `hasta`, el mapa va vacío.
 */
export async function horasPara(db: DbOrTx, desde: string, hasta: string): Promise<Map<string, SlotVigente[]>> {
  const out = new Map<string, SlotVigente[]>();
  if (desde > hasta) return out;
  // Del `desde` más alto al más bajo: para cada fecha, la primera que ya empezó es la que vale.
  const versiones = await db
    .select({ id: scheduleVersion.id, weekday: scheduleVersion.weekday, turno: scheduleVersion.turno, desde: scheduleVersion.desde })
    .from(scheduleVersion)
    .where(lte(scheduleVersion.desde, hasta))
    .orderBy(desc(scheduleVersion.desde));
  const horas =
    versiones.length === 0
      ? []
      : await db
          .select({ id: scheduleSlot.id, versionId: scheduleSlot.versionId, startTime: scheduleSlot.startTime, coachId: scheduleSlot.coachId, durationMinutes: scheduleSlot.durationMinutes })
          .from(scheduleSlot)
          .where(
            and(
              eq(scheduleSlot.active, true),
              inArray(
                scheduleSlot.versionId,
                versiones.map((v) => v.id),
              ),
            ),
          )
          .orderBy(asc(scheduleSlot.startTime));
  const deVersion = new Map<string, typeof horas>();
  for (const h of horas) deVersion.set(h.versionId, [...(deVersion.get(h.versionId) ?? []), h]);
  for (let fecha = desde; fecha <= hasta; fecha = addDays(fecha, 1)) {
    const weekday = weekdayOf(fecha);
    const lista: SlotVigente[] = [];
    for (const turno of TURNOS) {
      const v = versiones.find((x) => x.weekday === weekday && x.turno === turno && x.desde <= fecha);
      if (!v) continue;
      for (const h of deVersion.get(v.id) ?? []) {
        lista.push({ slotId: h.id, versionId: v.id, weekday, turno, startTime: h.startTime, coachId: h.coachId, durationMinutes: h.durationMinutes });
      }
    }
    lista.sort((a, b) => a.startTime.localeCompare(b.startTime));
    out.set(fecha, lista);
  }
  return out;
}
```

- [ ] **Paso 4: El reloj.** En `src/lib/booking/clock.ts`:
- El renglón 3 queda `import { booking, classSession, freezeRequest, reformer, student, studentNotification, studentPackage, systemState, waitlistEntry } from '@/db/schema';`. `scheduleSlot` ya no se usa aquí.
- El renglón 12 queda `import { addDays, studioDate, studioInstant } from './time';`. `weekdayOf` ya no se usa aquí.
- Se suma `import { horasPara } from './horario-version';` y, después del de `@/db/schema`, `import { avisarExtras } from '@/lib/equipo/avisos-coach';` (como ya hacen `class-move.ts` y `class-cancel.ts`; `avisos-coach.ts` no importa nada del reloj).
- El candado `luma:horario` de abajo usa `sql`, que ya viene en el renglón 1 (`from 'drizzle-orm'`), y `inBookingTx`, que ya viene en el de `./core`: no se suma nada.
- Los renglones 15 y 16 (`SESSIONS_AHEAD_DAYS`) se reemplazan por:

```ts
/**
 * Hasta cuántos días adelante existen las clases: los que ven las alumnas (`abreDias`) más una semana de margen para el
 * equipo (abrir días antes, reservar por una alumna, armar la semana). Plan de la 2b, decisión 6; antes eran 14 fijos.
 */
export function horizonteDias(rules: Pick<BookingRules, 'abreDias'>): number {
  return rules.abreDias + 7;
}
```

- De `/** 1. Crea las clases de hoy a 14 días…` hasta el final de `generateSessionsIfDue` (renglones 36 a 65) queda:

```ts
/**
 * 1. Crea las clases de `desde` a `hasta` (por omisión, de hoy a hoy + `horizonteDias`), cada fecha con las horas que le
 * tocan (`horasPara`: la versión del horario de su día y su turno). Lo que ya existe no se toca: los índices únicos (hora
 * del horario y fecha; una sola clase en pie por hora) hacen que repetirla no duplique, y una clase movida o cancelada sigue
 * como la dejó el equipo. No crea horas que ya pasaron ni fechas antes de hoy.
 */
export async function generateSessions(db: DbOrTx, now: Date, opts: { desde?: string; hasta?: string } = {}): Promise<number> {
  const today = studioDate(now);
  const desde = opts.desde !== undefined && opts.desde > today ? opts.desde : today;
  const hasta = opts.hasta ?? addDays(today, horizonteDias(await getBookingRules(db)));
  const rows: (typeof classSession.$inferInsert)[] = [];
  for (const [date, horas] of await horasPara(db, desde, hasta)) {
    for (const h of horas) {
      const startsAt = studioInstant(date, h.startTime);
      if (startsAt.getTime() > now.getTime()) rows.push({ slotId: h.slotId, localDate: date, startsAt, durationMinutes: h.durationMinutes, coachId: h.coachId });
    }
  }
  if (rows.length === 0) return 0;
  const made = await db.insert(classSession).values(rows).onConflictDoNothing().returning({ id: classSession.id });
  return made.length;
}

/**
 * El reloj corre cada minuto, pero las clases solo se crean cuando entra un día nuevo al horizonte (hoy + `horizonteDias`:
 * subir `abreDias` lo alarga y crea las que faltan). Solo fechas que aún no había creado (`reservas.clases_hasta`, decisión
 * 6): las ya creadas cambian solo por lo que hace el equipo y por guardar el horario, así una clase ajustada a mano con una
 * versión vieja no se duplica cuando entra una nueva. Bajar `abreDias` no borra nada: lo creado se queda y no se crea nada
 * hasta que el horizonte pase de lo ya creado.
 */
export async function generateSessionsIfDue(db: Db, now: Date): Promise<number> {
  // En una transacción con el candado del horario (el mismo que toma `guardarHorario`, tarea 12, antes que nada): así el
  // reloj nunca crea fechas nuevas con una versión que un guardado está a punto de borrar, ni lee `clases_hasta` a medias.
  // Con `inBookingTx` (revisión del plan, P1-M3): si choca con otra transacción, se repite en vez de perder la vuelta.
  return inBookingTx(db, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    const today = studioDate(now);
    const until = addDays(today, horizonteDias(await getBookingRules(tx)));
    const antes = await readState<string>(tx, 'reservas.clases_hasta');
    if (antes !== null && antes >= until) return 0;
    const siguiente = antes !== null ? addDays(antes, 1) : today;
    const made = await generateSessions(tx, now, { desde: siguiente > today ? siguiente : today, hasta: until });
    await writeState(tx, 'reservas.clases_hasta', until);
    return made;
  });
}
```

- En `runBookingTick`, después del paso `['clases', () => generateSessionsIfDue(db, now)],`:

```ts
    ['extras', () => avisarExtras(db, now)],
```

En `src/lib/equipo/avisos-coach.ts` (del plan del Inicio, tarea 2):
- El renglón 1 queda `import { and, asc, eq, isNull, lte } from 'drizzle-orm';`, el 2 `import type { Db, DbOrTx } from '@/db';` y el 3 `import { classSession, teamMember, user } from '@/db/schema';`.
- Se suma, antes del de `@/lib/booking/time`, `import { inBookingTx } from '@/lib/booking/core';` (`core.ts` no importa nada de los avisos: no hay ciclo).
- Al final del archivo:

```ts
/** Cuántos minutos espera el aviso de una clase extra (plan de la 2b, decisión 16): si se deshace antes, a su coach no le llega nada. */
export const ESPERA_AVISO_EXTRA_MIN = 5;

/**
 * Paso del reloj, cada minuto (plan de la 2b, decisión 16): a la coach de cada clase extra abierta hace
 * `ESPERA_AVISO_EXTRA_MIN` minutos o más (`created_at`), en pie y aún sin aviso (`aviso_coach_at` nulo), le llega «Te toca
 * una clase nueva…» como quedó (su hora y su coach de ahora), y la clase queda marcada con `aviso_coach_at`. Si ya empezó,
 * solo se marca. Si su coach no tiene cuenta, también se marca: no se vuelve a intentar. Las clases se bloquean por id
 * (`for no key update` con `order by id`, como `lockClasses`) y no se toma ningún candado de aviso: lo que a la vez la
 * deshace, la cancela o la mueve espera y la encuentra ya marcada (y avisa como a cualquier clase), o va antes y aquí ya no
 * sale (Postgres vuelve a revisar el `where` con la fila nueva) o sale ya como quedó. Devuelve cuántas marcó.
 */
export async function avisarExtras(db: Db, now: Date): Promise<number> {
  const abiertaAntesDe = new Date(now.getTime() - ESPERA_AVISO_EXTRA_MIN * 60_000);
  return inBookingTx(db, async (tx) => {
    const extras = await tx
      .select()
      .from(classSession)
      .where(and(eq(classSession.extra, true), eq(classSession.status, 'programada'), isNull(classSession.avisoCoachAt), lte(classSession.createdAt, abiertaAntesDe)))
      .orderBy(asc(classSession.id))
      .for('no key update');
    for (const cls of extras) {
      if (now.getTime() < cls.startsAt.getTime()) await avisarCoach(tx, { tipo: 'abierta', cls }, null);
      await tx.update(classSession).set({ avisoCoachAt: now }).where(eq(classSession.id, cls.id));
    }
    return extras.length;
  });
}
```

- [ ] **Paso 5: La duración de la vitrina.** `src/lib/alumna/estudio.ts`, de los imports hasta el final de `loadEstudio`, queda:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { reformer } from '@/db/schema';
import { horasPara } from '@/lib/booking/horario-version';
import { addDays, studioDate } from '@/lib/booking/time';

export type Estudio = {
  /** Lo que dura una clase, en minutos. */
  minutos: number;
  /** Cuántas personas caben: los reformers en uso. */
  cupo: number;
};

/**
 * Lo que la vitrina dice del estudio (`Vitrina`, `Precios`; y la duración de una clase extra, plan de la 2b). Sale de las
 * horas del horario que valen esa semana (de hoy a hoy + 6, cada fecha con su versión: `horasPara`) y de los reformers en
 * uso, no de constantes. La duración es la que más se repite entre las clases de esa semana.
 */
export async function loadEstudio(db: DbOrTx, now: Date = new Date()): Promise<Estudio> {
  const today = studioDate(now);
  const [horas, reformers] = await Promise.all([
    horasPara(db, today, addDays(today, 6)),
    db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)),
  ]);
  return { minutos: masComun([...horas.values()].flat().map((h) => h.durationMinutes)) ?? 50, cupo: reformers.length };
}
```

(`masComun` no cambia.) En `src/app/alumna/(app)/vitrina-horario.tsx`, renglón 17, `loadEstudio(db)` queda `loadEstudio(db, now)`.

Los casos de antes de `tests/alumna-estudio.test.ts` siguen igual. Con el horario de arranque cada hora sale una vez en los 7 días, así que contar por clase de la semana da lo mismo que contar por hora.

- [ ] **Paso 6: Los scripts y los comentarios.**

`scripts/reservas-cargar.ts` queda:

```ts
import './_env';
import { closeDb, db } from '../src/db';
import { generateSessions, generateSessionsIfDue } from '../src/lib/booking/clock';
import { seedBooking } from '../src/lib/booking/seed';
import { UserFacingError } from '../src/lib/errors';
import { seedLegalTexts } from '../src/lib/legal/texts';

async function main() {
  try {
    const r = await seedBooking(db);
    const legal = await seedLegalTexts(db);
    const now = new Date();
    // Con un horario recién cargado se crean todas las del horizonte (hoy + abreDias + 7), aunque el reloj ya hubiera
    // pasado sin horario. Si ya había horario, solo las fechas que el reloj aún no creó: las ya creadas solo cambian por el
    // equipo y por guardar el horario (plan de la 2b, decisión 6).
    const classes = r.slots > 0 ? await generateSessions(db, now) : await generateSessionsIfDue(db, now);
    console.log(
      `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases nuevas${r.rules ? ', más las reglas de arranque' : ''}${legal ? ', más los textos legales' : ''}.`,
    );
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error instanceof UserFacingError ? error.message : error);
  process.exit(1);
});
```

En `scripts/e2e-prepare.ts`, el renglón 78 queda:

```ts
    // El 2c: el horario real con sus clases (de hoy a hoy + abreDias + 7, el horizonte del reloj), un paquete para Sofía y las alumnas de las pruebas de reservar.
```

En `src/lib/booking/class-cancel.ts`, en el comentario de `closeDay` (renglón 137), `(el reloj las crea 14 días antes).` queda `(el reloj las crea hasta hoy + abreDias + 7).`.

En `tests/booking-clock.test.ts`, el título del renglón 61 queda `'crea las de hoy a hoy + abreDias + 7 (14 días con la regla de arranque), sin las horas que ya pasaron ni las apagadas'`. En «con todo a la vez…», los dos `toEqual` del resultado de `runBookingTick` suman la llave nueva después de `clases` (no hay clases extra):

```ts
    expect(first).toEqual({ clases: 2, extras: 0, ofertas: 1, lugares: 0, filas: 1, terminadas: 1, recordatorios: 1, vencimientos: 1, pausas: 0 });
```

```ts
    expect(second).toEqual({ clases: 0, extras: 0, ofertas: 0, lugares: 0, filas: 0, terminadas: 0, recordatorios: 0, vencimientos: 0, pausas: 0 });
```

En `tests/booking-seed.test.ts`, el del renglón 81 queda `'con el horario cargado, el reloj crea las clases de hoy a hoy + abreDias + 7 (14 días)'`.

- [ ] **Paso 7: Correr las pruebas**

Run: `P test tests/booking-horario-version.test.ts tests/booking-clock.test.ts tests/booking-seed.test.ts tests/alumna-estudio.test.ts tests/dias-abiertos.test.ts tests/alumna-horario.test.ts tests/equipo-avisos-coach.test.ts`
Expected: PASS. En `booking-clock`, «el reloj solo la corre cuando falta un día por crear» sigue dando 4, 0, 0 y 2. El lunes 30 ya no repasa del 30 al 8, solo crea del 9 al 14, y el sábado 12 y el lunes 14 son las dos. «con todo a la vez…» sigue dando `clases: 2`, ahora con `extras: 0`.

- [ ] **Paso 8: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/booking/horario-version.ts src/lib/booking/clock.ts src/lib/booking/class-cancel.ts src/lib/equipo/avisos-coach.ts src/lib/alumna/estudio.ts "src/app/alumna/(app)/vitrina-horario.tsx" scripts/reservas-cargar.ts scripts/e2e-prepare.ts tests/booking-horario-version.test.ts tests/booking-clock.test.ts tests/booking-seed.test.ts tests/alumna-estudio.test.ts tests/equipo-avisos-coach.test.ts
git commit -m "Panel: el reloj crea cada fecha con su versión del horario, hasta hoy + abreDias + 7 y solo fechas nuevas, y a los 5 minutos le avisa a la coach de una clase extra"
```

---

---

### Tarea 5: Quién canceló, cómo se cerró y volver a abrir

Cada cancelación guarda en la clase quién la hizo (`cancelled_by`, nulo si fue el sistema) y cómo (`cancel_origen`): «Cancelar una clase» guarda `clase`; «Cerrar este día» guarda la parte que se cerró (`dia`, `manana` o `tarde`; decisión 9). Con `manana` o `tarde`, `closeDay` cancela solo las clases de esa parte (corte de las 14:00, `turnoDe`), como la hoja del dibujo («Todo el día», «La mañana», «La tarde»). Mover una clase o cambiarle la coach desde Clases la marca `ajustada_at` (decisión 4: lo hecho a mano gana sobre un horario nuevo); para que el horario (tarea 12) haga lo mismo sin marcarla, el cuerpo de las dos sale a `moveClassInTx` y `changeCoachInTx` con `opts.manual`. «Volver a abrir» (decisión 8, lectura 5) deja en pie y vacías las clases cerradas por un cierre que aún no empiezan, del día y la parte pedidos: sin avisos a las alumnas (decisión 15) y, a la coach de cada una, «Se volvió a abrir tu clase…» al momento (decisión 16).

**Los avisos a la coach** (decisión 16; revisión del plan, P1-B1): esta rama ya trae la tarea 2 del plan del Inicio (unida a `reservas-2` en `7bb02ec` con el OK del usuario y traída aquí en `35c1207`): `avisarCoach(tx, cambio, quien)` en `src/lib/equipo/avisos-coach.ts`, llamada dentro de `cancelClassInTx`, de `moverEnTx` (aviso `movida`) y de `changeClassCoach` (aviso `coach`), con sus pruebas en `tests/equipo-avisos-coach.test.ts`. Esta tarea reescribe `class-move.ts` completo: los dos avisos pasan tal cual a `moveClassInTx` y `changeCoachInTx` (así también avisa el horario de siempre, tarea 12), `class-cancel.ts` conserva el suyo y `reabrir` suma `reabierta`.

Usa de la tarea 2 las columnas `classSession.cancelledBy`, `classSession.cancelOrigen` y `classSession.ajustadaAt`, y `turnoDe` de `src/lib/booking/turno.ts`. Si la tarea 2 les dio otro nombre en TypeScript, se usa el suyo.

**Files:**
- Modify: `src/lib/booking/class-move.ts` (completo, Paso 3: `candadoDelDia`, `seEncima`, `moveClassInTx`, `changeCoachInTx`, con los avisos a la coach; exporta `HORA`, `YA_HAY_OTRA` y `UNA_POR_HORA`, que usa la tarea 6)
- Modify: `src/lib/booking/class-cancel.ts` (`CancelOrigen`, `ParteDelDia`, `PARTES`, `enLaParte`; `cancelClassInTx` con `origen` en :51; `cancelClass` en :40; `closeDay` con `parte` en :132-184)
- Create: `src/lib/booking/reabrir.ts` (con el aviso `reabierta`)
- Modify: `src/lib/equipo/clases.ts` (`cerrarDia` con `parte` en :86-97; `reabrirDia` nuevo)
- Test: `tests/equipo-cerrar-reabrir.test.ts` (nuevo); `tests/equipo-avisos-coach.test.ts` (sin cambios: la red de los avisos)

Nada más llama a `cancelClassInTx` (`grep -rn "cancelClassInTx" src scripts tests` solo da `class-cancel.ts`): el `origen` obligatorio no rompe otras llamadas. `moveClass`, `changeClassCoach`, `closeDay` y `cerrarDia` no cambian por fuera (el `parte` es opcional), así que `src/app/panel/clases/actions.ts` sigue igual hasta la tarea 15.

- [ ] **Paso 0: Comprobar que la rama trae los avisos a la coach**

Run: `git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-ajustes merge-base --is-ancestor 905b7e7 HEAD; echo $?`
Expected: `0` (la tarea 2 del Inicio, `dd29601` y `905b7e7`, traída en `35c1207`). Si da `1`, no se sigue y se le avisa al usuario: sin esa tarea no existe `src/lib/equipo/avisos-coach.ts` y los pasos 3 a 5 no compilan.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-cerrar-reabrir.test.ts
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, notification, studentNotification, teamMember } from '@/db/schema';
import { cancelClass, cancelClassInTx, closeDay } from '@/lib/booking/class-cancel';
import { candadoDelDia, changeCoachInTx, moveClass, moveClassInTx } from '@/lib/booking/class-move';
import { balanceOf, inBookingTx, lockClass } from '@/lib/booking/core';
import { reabrir } from '@/lib/booking/reabrir';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as clases from '@/lib/equipo/clases';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de cerrar y volver a abrir en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const cerrarDia = red(clases.cerrarDia);
const reabrirDia = red(clases.reabrirDia);
const { cancelarClase, cambiarCoach, moverClase } = clases;
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

let db: Db;
let studio: Studio;
let ocho: string;
let diez: string;
let seis: string;
const NOW = at('2026-11-23', '10:00'); // lunes
const DIA = '2026-11-25'; // miércoles: dos clases en la mañana y una en la tarde
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, DIA, '08:00');
  diez = await makeClass(db, studio, DIA, '10:00');
  seis = await makeClass(db, studio, DIA, '18:00');
});

const clase = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const otraCoach = async () =>
  (await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;
/** Los avisos de la campana del panel de esa cuenta (los de la coach, `avisarCoach`). */
const campana = async (userId: string) =>
  db.select({ message: notification.message, href: notification.href }).from(notification).where(eq(notification.userId, userId));

describe('quién canceló y cómo se cerró', () => {
  it('cancelar sola guarda «clase» y quién; si fue el sistema, a nadie', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: ocho }, NOW);
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: gerencia.id });
    await cancelClass(db, SISTEMA, { classId: diez }, NOW);
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: null });
  });

  it('cerrar la mañana cancela solo las de antes de las 14:00 y guarda «manana»; la tarde, «tarde»; sin parte, todo el día con «dia»', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const m = await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    expect(m.classes).toEqual([ocho, diez]);
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana', cancelledBy: gerencia.id });
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana' });
    expect((await clase(seis)).status).toBe('programada');
    await expect(cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).rejects.toThrow('La mañana de ese día ya no tiene clases por cancelar.');
    const t = await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    expect(t.classes).toEqual([seis]);
    expect(await clase(seis)).toMatchObject({ cancelOrigen: 'tarde', cancelledBy: gerencia.id });
    expect((await bitacora('dia.cerrar')).map((a) => a.summary).sort()).toEqual(['Cerró la mañana del 25 nov (2 clases)', 'Cerró la tarde del 25 nov (1 clase)']);
    // Sin parte, como hasta hoy: todo el día, con «dia».
    const jueves = [await makeClass(db, studio, '2026-11-26', '08:00'), await makeClass(db, studio, '2026-11-26', '18:00')];
    await cerrarDia(db, gerencia, { date: '2026-11-26' }, NOW);
    for (const id of jueves) expect(await clase(id)).toMatchObject({ status: 'cancelada', cancelOrigen: 'dia' });
    expect((await bitacora('dia.cerrar')).map((a) => a.summary)).toContain('Cerró el día 26 nov (2 clases)');
  });

  it('con clases elegidas, todas tienen que ser de esa parte', async () => {
    await expect(closeDay(db, SISTEMA, { date: DIA, parte: 'manana', classIds: [ocho, seis] }, NOW)).rejects.toThrow('Alguna de esas clases ya empezó o ya no está.');
    expect((await clase(ocho)).status).toBe('programada');
    expect((await closeDay(db, SISTEMA, { date: DIA, parte: 'manana', classIds: [diez] }, NOW)).classes).toEqual([diez]);
    expect(await clase(diez)).toMatchObject({ cancelOrigen: 'manana', cancelledBy: null });
  });

  it('mover y cambiar la coach desde Clases la marcan ajustada; desde adentro sin `manual` (el horario), no', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const mary = await otraCoach();
    await moverClase(db, gerencia, { classId: ocho, time: '09:00' }, NOW);
    expect((await clase(ocho)).ajustadaAt).toEqual(NOW);
    await cambiarCoach(db, gerencia, { classId: diez, coachId: mary }, NOW);
    expect((await clase(diez)).ajustadaAt).toEqual(NOW);
    // `moveClass` (el núcleo de «Mover una clase») también es a mano.
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await moveClass(db, SISTEMA, { classId: otra, time: '09:00' }, NOW);
    expect((await clase(otra)).ajustadaAt).toEqual(NOW);
    // Como lo hará el horario de siempre: se mueve y cambia de coach en la misma transacción, sin marcarla.
    const r = await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, DIA);
      const movida = await moveClassInTx(tx, SISTEMA, await lockClass(tx, seis), '19:00', NOW, { manual: false });
      expect(movida.cls.startsAt).toEqual(at(DIA, '19:00'));
      return changeCoachInTx(tx, SISTEMA, movida.cls, mary, NOW, { manual: false });
    });
    expect(r.cls.coachId).toBe(mary);
    expect(await clase(seis)).toMatchObject({ startsAt: at(DIA, '19:00'), coachId: mary, movedAt: NOW, ajustadaAt: null });
  });
});

describe('volver a abrir el día, la mañana o la tarde', () => {
  it('abre lo cerrado que aún no empieza: vacío, sin avisos, y las reservas siguen canceladas', async () => {
    const llena = await fillClass(db, diez, NOW);
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, reason: 'Se fue la luz' }, NOW);
    const avisos = (await db.select().from(studentNotification)).length;
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 3, ocupadas: 0 });
    for (const id of [ocho, diez, seis]) {
      expect(await clase(id)).toMatchObject({ status: 'programada', cancelledAt: null, cancelReason: null, cancelledBy: null, cancelOrigen: null });
    }
    const reservas = await db.select().from(booking).where(eq(booking.classId, diez));
    expect(reservas.every((b) => b.status === 'cancelada')).toBe(true);
    for (const b of reservas) expect(await balanceOf(db, b.packageId)).toBe(12);
    expect(await db.select().from(studentNotification)).toHaveLength(avisos);
    expect((await bitacora('dia.reabrir'))[0]).toMatchObject({ entity: 'dia', entityId: DIA, actorId: gerencia.id, summary: 'Volvió a abrir el día 25 nov (3 clases)' });
    for (const l of llena) expect(await invariantesReservas(db, l.studentId, NOW)).toEqual([]);
  });

  it('por parte: la mañana abre lo de la mañana de un cierre del día o de la mañana; la tarde, igual', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).toEqual({ reabiertas: 1, ocupadas: 0 });
    expect([(await clase(ocho)).status, (await clase(diez)).status, (await clase(seis)).status]).toEqual(['cancelada', 'cancelada', 'programada']);
    await expect(reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).rejects.toThrow('La tarde de ese día no tiene clases cerradas que volver a abrir.');
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0 });
    // Un cierre de la mañana no lo abre «la tarde»; «el día» sí.
    await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    await expect(reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).rejects.toThrow('La tarde de ese día no tiene clases cerradas que volver a abrir.');
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0 });
    expect((await bitacora('dia.reabrir')).map((a) => a.summary).sort()).toEqual([
      'Volvió a abrir el día 25 nov (2 clases)',
      'Volvió a abrir la mañana del 25 nov (2 clases)',
      'Volvió a abrir la tarde del 25 nov (1 clase)',
    ]);
  });

  it('no abre las canceladas solas, las de un horario nuevo ni las que ya empezaron', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: ocho }, NOW);
    await inBookingTx(db, async (tx) => cancelClassInTx(tx, SISTEMA, await lockClass(tx, diez), undefined, NOW, 'horario'));
    await cerrarDia(db, gerencia, { date: DIA }, NOW); // solo quedaba la de las 18:00
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 1, ocupadas: 0 });
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase' });
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
    expect((await clase(seis)).status).toBe('programada');
    // Cerrado el lunes para el martes; el martes a las 9:00 la de las 8:00 ya empezó: solo se abre la de la tarde.
    const martes = [await makeClass(db, studio, '2026-11-24', '08:00'), await makeClass(db, studio, '2026-11-24', '18:00')];
    await cerrarDia(db, gerencia, { date: '2026-11-24' }, NOW);
    const nueve = at('2026-11-24', '09:00');
    expect(await reabrirDia(db, gerencia, { date: '2026-11-24', parte: 'dia' }, nueve)).toEqual({ reabiertas: 1, ocupadas: 0 });
    expect((await clase(martes[0])).status).toBe('cancelada');
    expect((await clase(martes[1])).status).toBe('programada');
    await expect(reabrirDia(db, gerencia, { date: '2026-11-24', parte: 'dia' }, nueve)).rejects.toThrow('Ese día no tiene clases cerradas que volver a abrir.');
  });

  it('si a esa hora ya hay otra clase en pie, esa no se abre y se cuenta aparte', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    await makeClass(db, studio, DIA, '18:30'); // se encima con la de las 18:00
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 1 });
    expect(await clase(seis)).toMatchObject({ status: 'cancelada', cancelOrigen: 'dia' });
    expect((await bitacora('dia.reabrir'))[0].summary).toBe('Volvió a abrir el día 25 nov (2 clases) · 1 no se abrió: a esa hora ya hay otra clase');
  });

  it('si ninguna se pudo abrir, no queda renglón en la bitácora', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    await makeClass(db, studio, DIA, '18:00'); // otra a la misma hora (la cerrada ya no está en pie)
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).toEqual({ reabiertas: 0, ocupadas: 1 });
    expect(await bitacora('dia.reabrir')).toEqual([]);
  });

  it('si no se puede escribir la bitácora, no se abre nada', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    // `cerrarDia` ya escribió su renglón `dia.cerrar`: sin `not valid`, Postgres revisaría ese renglón y el `alter` mismo
    // fallaría (revisión del plan, P1-I1; como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(clases.reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow();
    expect((await clase(ocho)).status).toBe('cancelada');
  });

  it('a la coach de cada clase que vuelve le llega «Se volvió a abrir tu clase…», al momento (decisión 16)', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    expect(await campana(gaby.id)).toEqual([
      { message: 'Se canceló tu clase de las 6:00 PM del miércoles 25.', href: `/panel/clases?dia=${DIA}&clase=${seis}` },
      { message: 'Se volvió a abrir tu clase de las 6:00 PM del miércoles 25.', href: `/panel/clases?dia=${DIA}&clase=${seis}` },
    ]);
  });

  it('si la vuelve a abrir la misma coach (una de Gerencia que también da clases), a ella no le llega nada', async () => {
    const ella = await makeEquipo(db, 'duena', { coachId: studio.coachId });
    await cerrarDia(db, ella, { date: DIA }, NOW);
    expect(await reabrirDia(db, ella, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 3, ocupadas: 0 });
    expect(await campana(ella.id)).toEqual([]);
  });

  it('sin permiso, Recepción y la coach no; y las fechas que no sirven', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    await expect(reabrirDia(db, await makeEquipo(db, 'recepcion'), { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(reabrirDia(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(reabrirDia(db, gerencia, { date: '2026-02-30', parte: 'dia' }, NOW)).rejects.toThrow('Revisa la fecha.');
    await expect(reabrirDia(db, gerencia, { date: '2026-11-22', parte: 'dia' }, NOW)).rejects.toThrow('Ese día ya pasó.');
    await expect(reabrir(db, SISTEMA, { date: DIA, parte: 'noche' as 'dia' }, NOW)).rejects.toThrow('Revisa qué parte del día.');
    expect((await clase(ocho)).status).toBe('cancelada');
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-cerrar-reabrir.test.ts`
Expected: FAIL (`@/lib/booking/reabrir` no existe; `candadoDelDia`, `moveClassInTx` y `changeCoachInTx` no se exportan).

- [ ] **Paso 3: `class-move.ts`.** Reemplazar el archivo completo. Lo de `moverEnTx` pasa a `moveClassInTx` (con la clase ya bloqueada) y el de `changeClassCoach` a `changeCoachInTx`; las dos búsquedas de choques pasan a `seEncima`, y el candado del día a `candadoDelDia`, con la misma llave de hoy (`luma:clases.mover:<fecha>`). Por fuera, `moveClass` y `changeClassCoach` hacen lo mismo que hoy, con `manual: true`. Los avisos a la coach de la tarea 2 del Inicio (el import de `avisarCoach`, `actorId` en el de `./core`, el aviso `movida` y el aviso `coach`) pasan tal cual a `moveClassInTx` y `changeCoachInTx`, después de guardar la hora o la coach nueva: así también avisa el horario de siempre (`manual: false`, tarea 12), como pide la spec del panel, parte 2, sección 7. Antes de reemplazarlo, `git diff dd29601~1 905b7e7 -- src/lib/booking/class-move.ts` enseña qué trajo esa tarea: nada de eso puede faltar abajo.

```ts
// src/lib/booking/class-move.ts
import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, teamMember, waitlistEntry } from '@/db/schema';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { coachShortName } from './coach-name';
import { SIN_MARCA, actorId, assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, pgConstraint, type ClassRow, type StudioActor } from './core';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules } from './rules';
import { addDays, studioInstant, studioTime } from './time';

export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const YA_HAY_OTRA = 'A esa hora ya hay otra clase.';
/** Un solo salón: no hay dos clases en pie a la misma hora (`class_session_start_idx`). */
export const UNA_POR_HORA = 'class_session_start_idx';
const MIN = 60_000;

/**
 * El candado de un día (`pg_advisory_xact_lock`). Lo que crea, mueve o vuelve a poner en pie clases de ese día (mover,
 * abrir una clase, volver a abrir, el horario de siempre, el «Deshacer» de la semana) va uno detrás del otro: cada uno
 * busca choques sin ver lo que el otro no ha guardado. Va antes que cualquier fila y, si son varios días, en orden de
 * fecha. La llave es la de siempre de «Mover una clase».
 */
export async function candadoDelDia(tx: Tx, date: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:clases.mover:${date}`}))`);
}

/**
 * Si alguna clase en pie se encima con [inicio, fin) (un solo salón), sin contar `menos`; con `coachId`, solo las de esa
 * coach. Lo usan mover, cambiar la coach, abrir una clase y volver a abrir.
 */
export async function seEncima(db: DbOrTx, inicio: Date, fin: Date, opts: { menos?: string; coachId?: string } = {}): Promise<boolean> {
  const [choca] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(
      and(
        eq(classSession.status, 'programada'),
        opts.menos ? ne(classSession.id, opts.menos) : undefined,
        opts.coachId ? eq(classSession.coachId, opts.coachId) : undefined,
        sql`${classSession.startsAt} < ${fin.toISOString()}::timestamptz`,
        sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${inicio.toISOString()}::timestamptz`,
      ),
    )
    .limit(1);
  return choca !== undefined;
}

/**
 * Mover una clase a otra hora del mismo día (2026-11-25, punto 2; decisión 4): las reservas se quedan, cada alumna recibe
 * aviso y puede cancelar sin costo aunque falten menos de las horas de cancelar (`movidaDespues`). Del mismo día para no
 * tocar el tope del Ilimitado, las pausas ni la vigencia. La fila de espera también se entera, y una oferta en pie no
 * dura más allá del nuevo cierre (decisión 15). Si la coach ya había pasado lista (se abre antes de empezar), se borra:
 * una falta marcada a la hora vieja no cuenta para la nueva.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes de moverla (su hora
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no se mueve nada.
 * Dos movimientos del mismo día van uno detrás del otro (casos de Fable del panel, 10): antes del candado de la clase se
 * toma el del día (`candadoDelDia`), siempre antes que cualquier fila, así que no cambia el orden clase → alumnas →
 * reservas ni se cruza con `closeDay` o `cancelClass` (que no lo piden). Si otra cosa crea una clase a esa misma hora a la
 * vez, el índice de una clase por hora lo frena y se dice igual: «A esa hora ya hay otra clase.».
 * Desde Clases es un ajuste a mano (`manual: true`): la clase queda `ajustada_at` y un horario de siempre nuevo ya no la
 * toca (plan de la 2b, decisión 4).
 */
export async function moveClass(
  db: Db,
  actor: StudioActor,
  input: { classId: string; time: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  try {
    return await inBookingTx(db, async (tx) => {
      // El día de la clase se lee sin candado (mover no lo cambia) para tomar el candado del día antes que el de la clase.
      const [dia] = isUuid(input.classId) ? await tx.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, input.classId)) : [];
      if (dia) await candadoDelDia(tx, dia.localDate);
      const cls = await lockClass(tx, input.classId);
      const { notified } = await moveClassInTx(tx, actor, cls, input.time, now, { manual: true });
      await alGuardar?.(tx, cls);
      return { notified };
    });
  } catch (err) {
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}

/**
 * El cuerpo de «Mover una clase», con el candado del día (`candadoDelDia`) y la clase ya bloqueada (`lockClass`): revisa
 * todo con la clase bloqueada. Lo usan `moveClass` (desde Clases, `manual: true`) y el horario de siempre al aplicarse a
 * las clases ya creadas (`manual: false`, plan de la 2b, decisión 4: se mueve con sus reservas y su aviso, sin marcarla
 * ajustada). Quien llama traduce el choque con el índice de una clase por hora (`UNA_POR_HORA`). Devuelve la clase ya
 * movida, para seguir con ella en la misma transacción.
 */
export async function moveClassInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  time: string,
  now: Date,
  opts: { manual: boolean },
): Promise<{ notified: number; cls: ClassRow }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (!HORA.test(time)) throw new UserFacingError('Revisa la hora.');
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
  const to = studioInstant(cls.localDate, time);
  if (to.getTime() === cls.startsAt.getTime()) throw new UserFacingError('Elige una hora distinta.');
  if (to.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  const fin = new Date(to.getTime() + cls.durationMinutes * MIN);
  // Del mismo día (decisión 4): también tiene que terminar ese día, antes de la medianoche de Cancún.
  if (fin.getTime() > studioInstant(addDays(cls.localDate, 1), '00:00').getTime()) throw new UserFacingError('A esa hora la clase terminaría al día siguiente. Elige una más temprano.');
  if (await seEncima(tx, to, fin, { menos: cls.id })) throw new UserFacingError(YA_HAY_OTRA);
  const rules = await getBookingRules(tx);
  // Antes de tocar las ofertas, se vencen las que ya vencieron con la hora de antes (como lo haría el reloj).
  await expireDueOffers(tx, cls, rules, now);
  // `moved_from` es la hora de origen (la primera, si se mueve otra vez); `moved_at`, cuándo se movió. Si regresa a su
  // hora de origen, `moved_from` se vacía (el panel ya no dice «antes a las …»; casos de Fable del panel, 14), pero
  // `moved_at` se queda: el aviso de este movimiento sale y quien tenía lugar conserva el cancelar sin costo.
  const origen = cls.movedFrom ?? cls.startsAt;
  const [movida] = await tx
    .update(classSession)
    .set({ startsAt: to, movedAt: now, movedFrom: origen.getTime() === to.getTime() ? null : origen, ...(opts.manual ? { ajustadaAt: now } : {}) })
    .where(eq(classSession.id, cls.id))
    .returning();
  // La lista ya marcada (desde `listaAbreMinutos` antes de la hora vieja) se borra: se vuelve a pasar a la hora nueva.
  await tx
    .update(booking)
    .set({ ...SIN_MARCA, updatedAt: now })
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada'), isNotNull(booking.attendance)));
  const ofrecidas = and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida'));
  const cierre = new Date(to.getTime() - rules.cierraMinutos * MIN);
  if (cierre.getTime() <= now.getTime()) {
    // Con la hora nueva la reserva ya cerró: nadie podría tomar el lugar apartado. No fue culpa suya, así que vuelve a
    // esperar con su turno y sin «Se acabó el tiempo» (decisión 15; la misma regla que el reformer que sale de uso, G18).
    await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(ofrecidas);
  } else {
    // Una oferta nunca pasa del cierre de la reserva (`finOferta`, 2026-12-05): con la hora nueva, tampoco.
    await tx
      .update(waitlistEntry)
      .set({ offerExpiresAt: sql`least(${waitlistEntry.offerExpiresAt}, ${cierre.toISOString()}::timestamptz)`, updatedAt: now })
      .where(ofrecidas);
  }
  const label = await classLabel(tx, { ...cls, startsAt: to });
  const rows = await tx
    .select({ id: booking.id, studentId: booking.studentId })
    .from(booking)
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
  // Con la hora real de la base (casos de Fable del panel, 9): un recordatorio escrito antes, con la clase bloqueada,
  // queda antes que este aviso y no sale con la hora vieja (`vigencia.ts`, `movidaDespues`).
  for (const b of rows) await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now), { horaReal: true });
  // La fila de espera también se entera (decisión 15).
  const fila = await tx
    .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  // También con la hora real de la base: «Se liberó un lugar» armado antes, con la clase bloqueada, ya no sale (`vigencia.ts`).
  for (const w of fila) await notifyStudent(tx, w.studentId, notices.esperaMovida(w.id, cls.id, label, now), { horaReal: true });
  // Si se movió más tarde y la reserva vuelve a estar abierta, los lugares libres los ofrece la vuelta del reloj
  // (`ofrecerLugaresLibres`), como siempre.
  // A la coach, en la campana (spec del panel, parte 2, sección 7): «de antes» es la hora que tenía hasta ahora. También
  // cuando la mueve el horario de siempre (`manual: false`).
  await avisarCoach(tx, { tipo: 'movida', cls: { ...cls, startsAt: to }, antes: cls.startsAt }, actorId(actor));
  return { notified: rows.length + fila.length, cls: movida };
}

/**
 * Cambiar la coach de una sola clase (panel, tarea 11). Avisa a quien tiene lugar («Cambió tu coach»); el horario semanal
 * no cambia. Se puede hasta que termina (decisión del usuario, 2026-12-06; casos de Fable del panel, 5): la suplente que
 * llega con la clase empezada la gana y ve lo de salud y pasa lista; ya empezada, a las alumnas no se les avisa (ya están
 * ahí); a la coach, sí. El acceso de la coach (ver la clase, lo de salud, pasar lista) sale de `clases.coach_id` (`acceso`),
 * así que la de antes lo pierde y la nueva lo gana con el mismo cambio. La lista ya marcada se queda: la clase es a la misma hora y la nueva
 * coach puede corregirla mientras siga abierta.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes del cambio (su coach
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no cambia nada. Desde Clases es un ajuste a mano
 * (`manual: true`, `ajustada_at`).
 */
export async function changeClassCoach(
  db: Db,
  actor: StudioActor,
  input: { classId: string; coachId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    const { notified } = await changeCoachInTx(tx, actor, cls, input.coachId, now, { manual: true });
    await alGuardar?.(tx, cls);
    return { notified };
  });
}

/**
 * El cuerpo de «Cambiar la coach de un día», con la clase ya bloqueada. Lo usan `changeClassCoach` (`manual: true`) y el
 * horario de siempre (`manual: false`: cambia la coach y conserva sus reservas, con aviso, sin marcarla ajustada). Si la
 * clase se movió antes en la misma transacción, quien llama pasa la fila ya movida (la que devuelve `moveClassInTx`): el
 * choque de la coach se busca a la hora nueva. Devuelve la clase ya cambiada.
 */
export async function changeCoachInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  coachId: string,
  now: Date,
  opts: { manual: boolean },
): Promise<{ notified: number; cls: ClassRow }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  const fin = new Date(cls.startsAt.getTime() + cls.durationMinutes * MIN);
  if (cls.closedAt || now.getTime() >= fin.getTime()) throw new UserFacingError('Esta clase ya terminó.');
  const empezo = now.getTime() >= cls.startsAt.getTime();
  if (cls.coachId === coachId) throw new UserFacingError('Ya es su coach.');
  // Solo fichas de instructora: las fundadoras de la web (barista, nutrióloga) no dan clases. Una fundadora que dé clases
  // tendría que cambiar su ficha a instructora en Equipo.
  const [coach] = isUuid(coachId)
    ? await tx
        .select({ id: teamMember.id, name: teamMember.name })
        .from(teamMember)
        .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt), eq(teamMember.kind, 'instructora')))
    : [];
  if (!coach) throw new UserFacingError('No encontramos a esa coach.');
  // Una coach no da dos clases a la vez (no lo dice el plan; se valida porque cuesta una consulta).
  if (await seEncima(tx, cls.startsAt, fin, { menos: cls.id, coachId: coach.id })) throw new UserFacingError(`${coachShortName(coach.name)} ya da otra clase a esa hora.`);
  const [cambiada] = await tx
    .update(classSession)
    .set({ coachId: coach.id, ...(opts.manual ? { ajustadaAt: now } : {}) })
    .where(eq(classSession.id, cls.id))
    .returning();
  // Ya empezada, a las alumnas no se les avisa: ya están en el salón con la suplente.
  let notified = 0;
  if (!empezo) {
    const label = await classLabel(tx, { ...cls, coachId: coach.id });
    const rows = await tx
      .select({ id: booking.id, studentId: booking.studentId })
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.coachCambiada(b.id, label, now));
    notified = rows.length;
  }
  // A la de antes y a la nueva, en la campana (spec del panel, parte 2, sección 7). A la coach sí, también ya empezada:
  // la suplente tiene que saber que la clase es suya. También cuando la cambia el horario de siempre (`manual: false`).
  await avisarCoach(tx, { tipo: 'coach', cls: { ...cls, coachId: coach.id }, coachAntes: cls.coachId, nombreNueva: coachShortName(coach.name) }, actorId(actor));
  return { notified, cls: cambiada };
}
```

- [ ] **Paso 4: `class-cancel.ts`.** El import de `./core` ya trae `actorId` (lo sumó la tarea 2 del Inicio, con el de `avisarCoach`): no se toca, porque repetirlo hace fallar a `tsc`. En los imports solo se suma, después del de `./time`:

```ts
import { turnoDe } from './turno';
```

Después de los imports:

```ts
/**
 * Cómo se canceló una clase (`class_session.cancel_origen`, plan de la 2b): sola (`clase`), al cerrar el día, la mañana
 * o la tarde, o porque un horario nuevo la quitó (`horario`, tarea 12). Las canceladas de antes lo traen vacío y cuentan
 * como canceladas solas. «Volver a abrir» solo abre las de un cierre (`dia`, `manana`, `tarde`).
 */
export type CancelOrigen = 'clase' | 'dia' | 'manana' | 'tarde' | 'horario';
/** Qué parte de un día se cierra o se vuelve a abrir. La mañana y la tarde se parten a las 14:00 (`turnoDe`). */
export type ParteDelDia = 'dia' | 'manana' | 'tarde';
export const PARTES: readonly ParteDelDia[] = ['dia', 'manana', 'tarde'];
/** Si una clase cae en esa parte del día, con su hora de ahora (una movida cuenta donde quedó). */
export const enLaParte = (parte: ParteDelDia, startsAt: Date) => parte === 'dia' || turnoDe(studioTime(startsAt)) === parte;
export const PARTE_NO_VALE = 'Revisa qué parte del día.';
```

En `cancelClass`, la llamada `const r = await cancelClassInTx(tx, actor, cls, input.reason, now);` pasa a:

```ts
    const r = await cancelClassInTx(tx, actor, cls, input.reason, now, 'clase');
```

En `cancelClassInTx`, el comentario, la firma y el primer `update` (del comentario que empieza «El cuerpo de `cancelClass` (regla 10)» hasta el primer `.where(eq(classSession.id, cls.id));`) pasan a:

```ts
/**
 * El cuerpo de `cancelClass` (regla 10), ya con la clase bloqueada y revisada (en pie; terminada, solo ese mismo día).
 * Lo usan `cancelClass` (`clase`), `closeDay` (la parte que se cerró) y el horario de siempre (`horario`, tarea 12): quien
 * llama bloquea antes las clases y revisa. Las reservas que el reloj ya pasó a tomada o falta (una clase que no se dio:
 * casos de Fable del panel, 1) regresan igual que las en pie. Guarda quién la canceló (null si fue el sistema) y cómo,
 * para pintarla en la semana y para volver a abrir.
 */
export async function cancelClassInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  reason: string | undefined,
  now: Date,
  origen: CancelOrigen,
): Promise<{ returned: number }> {
  await tx
    .update(classSession)
    .set({ status: 'cancelada', cancelledAt: now, cancelReason: reason?.trim() || null, cancelledBy: actorId(actor), cancelOrigen: origen })
    .where(eq(classSession.id, cls.id));
```

(el resto del cuerpo, igual; el aviso a la coach del final, `await avisarCoach(tx, { tipo: 'cancelada', cls }, actorId(actor));`, se queda donde está). Reemplazar desde el renglón `const CLASE_YA_EMPEZO = 'Alguna de esas clases ya empezó o ya no está. Vuelve a abrir el día.';` hasta el final del archivo por:

```ts
const CLASE_YA_EMPEZO = 'Alguna de esas clases ya empezó o ya no está. Vuelve a abrir el día.';
const SIN_CLASES_POR_CANCELAR: Record<ParteDelDia, string> = {
  dia: 'Ese día ya no tiene clases por cancelar.',
  manana: 'La mañana de ese día ya no tiene clases por cancelar.',
  tarde: 'La tarde de ese día ya no tiene clases por cancelar.',
};

/**
 * Cerrar un día (D-30, «Cerrar este día»): cancela con la regla 10, en una sola transacción, las clases de ese día que
 * aún no empiezan (o las elegidas, que también deben no haber empezado). Las que ya empezaron se quedan («Se cancelan
 * las clases de hoy que aún no empiezan»). Solo días con clases ya creadas.
 * Con `parte` (la hoja: «Todo el día», «La mañana», «La tarde»; plan de la 2b, decisión 9), solo las de esa parte (corte
 * de las 14:00), y cada una guarda la parte en `cancel_origen`: «Volver a abrir» la usa. Las elegidas también tienen que
 * ser de esa parte. Sin `parte`, todo el día.
 * Si una clase falla, no se cancela ninguna (todo va en la misma transacción). `alGuardar` corre al final, en esa misma
 * transacción y con las clases bloqueadas: ahí el panel escribe la bitácora.
 */
export async function closeDay(
  db: Db,
  actor: StudioActor,
  input: { date: string; classIds?: string[]; reason?: string; parte?: ParteDelDia },
  now: Date,
  alGuardar?: (tx: Tx, r: { classes: string[]; returned: number }) => Promise<void>,
): Promise<{ classes: string[]; returned: number }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (input.date < studioDate(now)) throw new UserFacingError('Ese día ya pasó.');
  if (input.classIds && input.classIds.length === 0) throw new UserFacingError('Elige al menos una clase.');
  const parte = input.parte ?? 'dia';
  if (!PARTES.includes(parte)) throw new UserFacingError(PARTE_NO_VALE);
  const delDia = await db
    .select({ id: classSession.id, status: classSession.status, startsAt: classSession.startsAt })
    .from(classSession)
    .where(eq(classSession.localDate, input.date));
  if (delDia.length === 0) throw new UserFacingError('Ese día no tiene clases.');
  // Las que aún se pueden cancelar: en pie, sin empezar y de esa parte (la misma regla se revisa abajo, ya con candado).
  const sePuede = (c: { status: string; startsAt: Date }) => c.status === 'programada' && c.startsAt.getTime() > now.getTime() && enLaParte(parte, c.startsAt);
  const porCancelar = new Set(delDia.filter(sePuede).map((c) => c.id));
  const ids = input.classIds ? [...new Set(input.classIds)] : [...porCancelar];
  if (input.classIds && ids.some((id) => !porCancelar.has(id))) throw new UserFacingError(CLASE_YA_EMPEZO);
  if (ids.length === 0) throw new UserFacingError(SIN_CLASES_POR_CANCELAR[parte]);
  return inBookingTx(db, async (tx) => {
    // Las clases primero y en orden (como toda operación de reservas); luego se revisa otra vez, ya bloqueadas, por si
    // otra operación la canceló o la movió (también de la mañana a la tarde) entre la lectura de arriba y aquí.
    const classes = await lockClasses(tx, ids);
    for (const c of classes.values()) {
      if (c.localDate !== input.date || !sePuede(c)) throw new UserFacingError(CLASE_YA_EMPEZO);
    }
    // Todas sus alumnas, bloqueadas antes y en orden: cancelClassInTx vuelve a bloquear a las de cada clase, y así
    // nunca toma a una después de otra con id mayor (lo que podría trabarse con otra cancelación a la vez).
    const alumnas = await tx
      .selectDistinct({ id: booking.studentId })
      .from(booking)
      .where(and(inArray(booking.classId, ids), inArray(booking.status, ['reservada', 'cancelada_tarde'])));
    for (const id of alumnas.map((a) => a.id).sort()) await lockStudentRow(tx, id);
    let returned = 0;
    for (const c of classes.values()) returned += (await cancelClassInTx(tx, actor, c, input.reason, now, parte)).returned;
    // Se bloquean y cancelan por id (el orden de los candados); a la pantalla se le dan por hora, como se leen en el día.
    const porHora = [...classes.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map((c) => c.id);
    const r = { classes: porHora, returned };
    await alGuardar?.(tx, r);
    return r;
  });
}
```

- [ ] **Paso 5: `reabrir.ts`**

```ts
// src/lib/booking/reabrir.ts
import { eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { classSession } from '@/db/schema';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError } from '@/lib/errors';
import { PARTES, PARTE_NO_VALE, enLaParte, type CancelOrigen, type ParteDelDia } from './class-cancel';
import { candadoDelDia, seEncima } from './class-move';
import { actorId, assertStudio, inBookingTx, lockClasses, type ClassRow, type StudioActor } from './core';
import { isRealDate, studioDate } from './time';

/*
 * Volver a abrir un día, su mañana o su tarde (spec del panel, sección 11 y lectura 5; plan de la 2b, decisión 8). Solo lo
 * que se cerró con «Cerrar este día» (`cancel_origen` `dia`, `manana` o `tarde`) y aún no empieza: una clase cancelada
 * sola, o por un horario nuevo, no se reabre (se abre otra en su hueco). Quedan en pie y vacías: sus reservas siguen
 * canceladas (a cada alumna ya se le regresó la clase y se le avisó), su lista de espera sigue cerrada y a las alumnas no
 * se les avisa (decisión 15). A la coach de cada clase que vuelve, sí, al momento y en la campana (decisión 16; spec del
 * panel, parte 2, sección 7), salvo que sea ella quien la vuelve a abrir. Si a esa hora ya hay otra clase en pie (una
 * extra en su hueco), esa no se abre y se cuenta aparte.
 * Candados: el del día (como mover y abrir una clase), luego las clases por id. El aviso no toma candados.
 */

const MIN = 60_000;
/** Qué cierres abre cada parte: el día, los tres; la mañana, lo de la mañana de un cierre del día o de la mañana; igual la tarde. */
const ABRE: Record<ParteDelDia, readonly CancelOrigen[]> = { dia: ['dia', 'manana', 'tarde'], manana: ['dia', 'manana'], tarde: ['dia', 'tarde'] };
const NADA_QUE_ABRIR: Record<ParteDelDia, string> = {
  dia: 'Ese día no tiene clases cerradas que volver a abrir.',
  manana: 'La mañana de ese día no tiene clases cerradas que volver a abrir.',
  tarde: 'La tarde de ese día no tiene clases cerradas que volver a abrir.',
};

/**
 * Vuelve a poner en pie lo cerrado de ese día y esa parte. `alGuardar` corre al final, en la misma transacción y con las
 * clases bloqueadas: ahí el panel escribe la bitácora. Si falla, no se abre nada.
 */
export async function reabrir(
  db: Db,
  actor: StudioActor,
  input: { date: string; parte: ParteDelDia },
  now: Date,
  alGuardar?: (tx: Tx, r: { reabiertas: number; ocupadas: number }) => Promise<void>,
): Promise<{ reabiertas: number; ocupadas: number }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!PARTES.includes(input.parte)) throw new UserFacingError(PARTE_NO_VALE);
  if (input.date < studioDate(now)) throw new UserFacingError('Ese día ya pasó.');
  const porAbrir = (c: Pick<ClassRow, 'status' | 'localDate' | 'startsAt' | 'cancelOrigen'>) =>
    c.status === 'cancelada' &&
    c.localDate === input.date &&
    c.startsAt.getTime() > now.getTime() &&
    ABRE[input.parte].includes(c.cancelOrigen as CancelOrigen) &&
    enLaParte(input.parte, c.startsAt);
  const delDia = await db.select().from(classSession).where(eq(classSession.localDate, input.date));
  const ids = delDia.filter(porAbrir).map((c) => c.id);
  if (ids.length === 0) throw new UserFacingError(NADA_QUE_ABRIR[input.parte]);
  return inBookingTx(db, async (tx) => {
    await candadoDelDia(tx, input.date);
    // Se revisa otra vez con candado (pudo empezar o abrirse entre la lectura y aquí) y se abren por hora.
    const clases = [...(await lockClasses(tx, ids)).values()].filter(porAbrir).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    if (clases.length === 0) throw new UserFacingError(NADA_QUE_ABRIR[input.parte]);
    let reabiertas = 0;
    let ocupadas = 0;
    for (const c of clases) {
      // Un solo salón: si otra clase en pie se encima (también una que se acaba de volver a abrir), esta se queda cerrada.
      if (await seEncima(tx, c.startsAt, new Date(c.startsAt.getTime() + c.durationMinutes * MIN), { menos: c.id })) {
        ocupadas++;
        continue;
      }
      await tx
        .update(classSession)
        .set({ status: 'programada', cancelledAt: null, cancelReason: null, cancelledBy: null, cancelOrigen: null })
        .where(eq(classSession.id, c.id));
      // A su coach, «Se volvió a abrir tu clase…» (a quien la vuelve a abrir, no).
      await avisarCoach(tx, { tipo: 'reabierta', cls: c }, actorId(actor));
      reabiertas++;
    }
    const r = { reabiertas, ocupadas };
    await alGuardar?.(tx, r);
    return r;
  });
}
```

- [ ] **Paso 6: `src/lib/equipo/clases.ts`.** Cambiar los imports de `class-cancel` y de `./acceso`, y sumar el de `reabrir`:

```ts
import { cancelClass, closeDay, type ParteDelDia } from '@/lib/booking/class-cancel';
import { reabrir } from '@/lib/booking/reabrir';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, puede, type Equipo } from './acceso';
```

Después de `const equipo = …`:

```ts
/** «el día 25 nov», «la mañana del 25 nov», «la tarde del 25 nov»: la bitácora de cerrar y de volver a abrir. */
const parteEnTexto = (parte: ParteDelDia, date: string) => (parte === 'dia' ? `el día ${dayMonth(date)}` : `la ${parte === 'manana' ? 'mañana' : 'tarde'} del ${dayMonth(date)}`);
const nClases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
```

Reemplazar `cerrarDia` (:81-97) por:

```ts
/**
 * «Cerrar este día» (D-30): con el mismo permiso que cancelar una clase y, como toca las clases de todo el estudio,
 * también con «Ver todas las clases» (una coach que solo ve las suyas no cierra el día de las demás). Con `parte`, solo la
 * mañana o la tarde (plan de la 2b, decisión 9). La bitácora dice qué cerró y cuántas, en la misma transacción.
 */
export async function cerrarDia(db: Db, e: Equipo, input: { date: string; classIds?: string[]; reason?: string; parte?: ParteDelDia }, now: Date) {
  if (!e.permissions.has('clases.cancelar') || !e.permissions.has('clases.ver_todas')) throw new UserFacingError(SIN_PERMISO);
  return closeDay(db, equipo(e), input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'dia.cerrar',
      entity: 'dia',
      entityId: input.date,
      summary: `Cerró ${parteEnTexto(input.parte ?? 'dia', input.date)} (${nClases(r.classes.length)})`,
    }),
  );
}

/**
 * «Volver a abrir» el día, la mañana o la tarde (spec del panel, lectura 5; plan de la 2b, decisión 8), con «Abrir una
 * clase o un día antes». Solo lo cerrado con «Cerrar este día» que aún no empieza; quedan vacías, sin avisos a las alumnas
 * (a la coach de cada una, sí: `reabrir`). La bitácora
 * dice cuántas se abrieron y cuántas no (a esa hora ya hay otra clase), en la misma transacción; si no se abrió ninguna,
 * no hay nada que anotar.
 */
export async function reabrirDia(db: Db, e: Equipo, input: { date: string; parte: ParteDelDia }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return reabrir(db, actor, input, now, async (tx, r) => {
    if (r.reabiertas === 0) return;
    const no = r.ocupadas === 0 ? '' : ` · ${r.ocupadas} no ${r.ocupadas === 1 ? 'se abrió' : 'se abrieron'}: a esa hora ya hay otra clase`;
    await logAudit(tx, {
      actorId: e.id,
      action: 'dia.reabrir',
      entity: 'dia',
      entityId: input.date,
      summary: `Volvió a abrir ${parteEnTexto(input.parte, input.date)} (${nClases(r.reabiertas)})${no}`,
    });
  });
}
```

- [ ] **Paso 7: Correr las pruebas**

Run: `P test tests/equipo-cerrar-reabrir.test.ts tests/equipo-avisos-coach.test.ts tests/booking-class-cancel tests/booking-class-move tests/equipo-clases tests/equipo-acciones tests/equipo-entrega tests/equipo-dia tests/avisos-vigencia tests/casos-fable`
Expected: PASS. Las de antes no cambian: sin `parte`, cerrar es todo el día con los mismos textos («Cerró el día 25 nov (2 clases)», «Ese día ya no tiene clases por cancelar.»), y mover y cambiar la coach dicen lo mismo. `equipo-avisos-coach` (plan del Inicio, tarea 2) es la red de los avisos a la coach: si el paso 3 perdió el de mover o el de cambiar la coach, falla aquí y no hasta la batería de la tarea 17.

Run: `P test:pg tests/pg/panel.pg.test.ts tests/pg/booking.pg.test.ts`
Expected: PASS (mover, cambiar la coach, cancelar y cerrar a la vez siguen igual: el candado del día es el mismo y los choques se buscan igual).

- [ ] **Paso 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/class-move.ts src/lib/booking/class-cancel.ts src/lib/booking/reabrir.ts src/lib/equipo/clases.ts tests/equipo-cerrar-reabrir.test.ts
git commit -m "Panel: cada clase cancelada guarda quién y cómo (sola, el día, la mañana o la tarde); mover y cambiar la coach desde Clases la marcan ajustada; volver a abrir el día, la mañana o la tarde"
```

---

### Tarea 6: Abrir una clase en un hueco y deshacerla

> **Cambio del bloque 6 (2026-12-08):** hecha. Lo que dice abajo del horario de atención (`cabeEnAtencion`, «Ese día el estudio está cerrado.», los huecos del horario de atención, `YA_HAY_OTRA` al abrir) ya no vale: lo corrige la **tarea 6b**, después de la 8.

Gerencia abre una clase fuera del horario de siempre (decisión 7; el botón de cada hueco y la hoja «Abrir una clase» del dibujo del bloque 1). Un hueco es una hora del horario de atención del estudio (Estudio, ajuste `horario`) en la que no hay clase (lectura 3). La clase nueva se marca `extra`. Así el horario de siempre no la toca (decisión 4) y su «Deshacer» la puede borrar. Si las alumnas ya ven ese día, se reserva desde ese momento. Si no, cuando el día se abra (tarea 7 o el paso de los días). Solo se abre hasta el último día con clases armadas: `armadoHasta` lee, dentro de la transacción, lo que el reloj ya creó (`reservas.clases_hasta`; revisión del plan, P1-I2). No sirve la cuenta de hoy + `horizonteDias`: al empezar el día o al subir `abreDias` se adelanta al reloj, y una extra a las 8:30 quedaría encimada con la de las 9:00 que el reloj crea un minuto después (`onConflictDoNothing` solo frena dos a la misma hora); al bajar `abreDias` se queda corta. El reloj escribe las clases y `clases_hasta` en la misma transacción: hasta esa fecha, las clases de siempre ya están y `seEncima` las ve. Sin nada creado (`null`), no se abre nada.

**Avisos** (decisiones 15 y 16, con lo que decidió el usuario el 2026-12-07 a la revisión del plan): a las alumnas no se les avisa. A la coach, **no al momento**: el reloj le manda «Te toca una clase nueva…» a los 5 minutos de abierta (`avisarExtras`, tarea 4), ya con cómo quedó. Así, si Gerencia se equivoca y la deshace enseguida, a la coach no le llega nada. Para eso:
- `abrirClase` no llama a `avisarCoach`. Guarda `created_at = now` (de eso cuentan los 5 minutos) y `aviso_coach_at` nulo (pendiente), o `now` si quien abre es la cuenta de esa misma coach (`cuentaDeCoach`): ella ya lo sabe y nunca le llega «Te toca una clase nueva».
- `deshacerClaseExtra`: si la coach ya recibió el aviso (`aviso_coach_at` no nulo), antes de borrarla le llega «Se quitó la clase extra del viernes 27 a las 8:00 PM.», con liga al día (la clase ya no existe). Si aún no, nada.
- En `avisarCoach`: mientras el aviso de una extra no sale (`extra` y `aviso_coach_at` nulo), cancelarla, moverla, cambiarle la coach o volver a abrirla no le avisa a nadie: a los 5 minutos el reloj anuncia cómo quedó (si sigue en pie) a la coach que tenga entonces.

`huecosDelDia` es pura. La tarea 8 la usa para pintar los huecos de la semana y esta tarea, para revisar la hora. Usa `candadoDelDia`, `seEncima`, `HORA`, `YA_HAY_OTRA` y `UNA_POR_HORA` de la tarea 5, las columnas `classSession.extra` y `classSession.avisoCoachAt` de la tarea 2, `avisarExtras` de la tarea 4 (en las pruebas) y `avisarCoach` de `src/lib/equipo/avisos-coach.ts` (plan del Inicio, tarea 2, ya en esta rama).

**Files:**
- Create: `src/lib/booking/huecos.ts`
- Create: `src/lib/booking/clase-extra.ts`
- Create: `src/lib/equipo/abrir.ts`
- Modify: `src/lib/equipo/avisos-coach.ts` (`cuentaDeCoach` exportada; tipo `quitada`; nada mientras el aviso de una extra no sale)
- Test: `tests/booking-huecos.test.ts` (nuevo, función pura)
- Test: `tests/equipo-abrir-clase.test.ts` (nuevo)
- Test: `tests/equipo-avisos-coach.test.ts` (la frase de `quitada`)

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
// tests/booking-huecos.test.ts
import { describe, expect, it } from 'vitest';
import { cabeEnAtencion, huecosDelDia } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';
import type { Turno as TurnoAtencion } from '@/lib/settings/hours';

const DIA = '2026-11-27';
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const clase = (time: string, durationMinutes = 50) => ({ startsAt: studioInstant(DIA, time), durationMinutes });

describe('huecosDelDia', () => {
  it('sin clases: cada hora en punto en la que cabe una clase entera antes de cerrar', () => {
    expect(huecosDelDia(TURNOS, [], DIA, 50)).toEqual(['06:00', '07:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
  });

  it('quita las horas que se enciman con una clase en pie (un solo salón)', () => {
    // 18:30 a 19:20 tapa las 18:00 (hasta las 18:50) y las 19:00.
    expect(huecosDelDia(TURNOS, [clase('08:00'), clase('18:30')], DIA, 50)).toEqual(['06:00', '07:00', '09:00', '10:00', '17:00', '20:00', '21:00']);
    // Una que acaba justo a las 8:00 deja libre las 8:00.
    expect(huecosDelDia(TURNOS, [clase('07:10')], DIA, 50)).toEqual(['06:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
  });

  it('con otra duración cambia lo que cabe antes de cerrar', () => {
    expect(huecosDelDia(TURNOS, [], DIA, 90)).toEqual(['06:00', '07:00', '08:00', '09:00', '17:00', '18:00', '19:00', '20:00']);
  });

  it('un turno que no empieza en punto, uno que cierra a medianoche y un día cerrado', () => {
    expect(huecosDelDia([['06:30', '09:00']], [], DIA, 50)).toEqual(['07:00', '08:00']);
    expect(huecosDelDia([['22:00', '24:00']], [], DIA, 50)).toEqual(['22:00', '23:00']);
    expect(huecosDelDia([], [], DIA, 50)).toEqual([]);
  });
});

describe('cabeEnAtencion', () => {
  it('cabe si empieza dentro de un turno y acaba antes de que cierre', () => {
    expect(cabeEnAtencion(TURNOS, '10:10', 50)).toBe(true);
    expect(cabeEnAtencion(TURNOS, '10:11', 50)).toBe(false);
    expect(cabeEnAtencion(TURNOS, '05:59', 50)).toBe(false);
    expect(cabeEnAtencion(TURNOS, '12:00', 50)).toBe(false);
    expect(cabeEnAtencion([['22:00', '24:00']], '23:10', 50)).toBe(true);
    expect(cabeEnAtencion([], '08:00', 50)).toBe(false);
  });
});
```

```ts
// tests/equipo-abrir-clase.test.ts
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, notification, setting, teamMember, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { abrirClase } from '@/lib/booking/clase-extra';
import { grantPackage } from '@/lib/booking/packages';
import * as abrir from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { avisarExtras } from '@/lib/equipo/avisos-coach';
import { cambiarCoach, cancelarClase, moverClase } from '@/lib/equipo/clases';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de abrir y deshacer en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const abrirClaseEquipo = red(abrir.abrirClaseEquipo);
const deshacerClaseExtraEquipo = red(abrir.deshacerClaseExtraEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
const VIERNES = '2026-11-27';
/** El horario de atención (Estudio): de lunes a sábado de 6 a 11 y de 5 a 10; el domingo, cerrado. */
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];
const minutosDespues = (m: number) => new Date(NOW.getTime() + m * 60_000);

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya creó (hoy + `horizonteDias`): se abre hasta aquí (`armadoHasta`).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  gerencia = await makeEquipo(db, 'duena');
});

const clase = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const conPaquete = async () => {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return s;
};
const otraCoach = async (name: string, kind: 'instructora' | 'fundadora' = 'instructora') =>
  (await db.insert(teamMember).values({ name, role: kind === 'instructora' ? 'Instructora' : 'Fundadora', kind, sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;

describe('abrir una clase', () => {
  it('en un hueco de un día que las alumnas ya ven: queda extra y se reserva desde ese momento', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect(await clase(classId)).toMatchObject({
      localDate: VIERNES,
      startsAt: at(VIERNES, '20:00'),
      durationMinutes: 50, // la más común del horario (sin horario, 50)
      coachId: studio.coachId,
      status: 'programada',
      extra: true,
      slotId: null,
      ajustadaAt: null,
      // El aviso a la coach queda pendiente: lo manda el reloj a los 5 minutos de `createdAt` (decisión 16).
      createdAt: NOW,
      avisoCoachAt: null,
    });
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
    expect((await bitacora('clase.abrir'))[0]).toMatchObject({
      entity: 'clase',
      entityId: classId,
      actorId: gerencia.id,
      summary: 'Abrió una clase extra el 27 nov a las 8:00 PM con Gaby',
    });
  });

  it('en un día que las alumnas aún no ven: se crea, pero ellas la reservan hasta que el día se abra', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: '2026-12-04', time: '08:00', coachId: studio.coachId }, NOW);
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId }, NOW)).rejects.toThrow(/se abre/);
  });

  it('con otra duración, de 30 a 120 minutos, y tiene que caber antes de que cierre', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:30', coachId: studio.coachId, durationMinutes: 90 }, NOW);
    expect((await clase(classId)).durationMinutes).toBe(90);
    for (const durationMinutes of [25, 121, 45.5]) {
      await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId, durationMinutes }, NOW)).rejects.toThrow('La clase dura de 30 a 120 minutos.');
    }
    await expect(abrirClaseEquipo(db, gerencia, { date: '2026-11-28', time: '21:00', coachId: studio.coachId, durationMinutes: 90 }, NOW)).rejects.toThrow(
      'A esa hora la clase no cabe en el horario del estudio. Ese día abre de 6:00 AM a 11:00 AM y de 5:00 PM a 10:00 PM.',
    );
  });

  it('fuera del horario de atención, en domingo cerrado, en una hora que ya pasó o más allá de las clases armadas, no', async () => {
    const pide = (date: string, time: string) => abrirClaseEquipo(db, gerencia, { date, time, coachId: studio.coachId }, NOW);
    const fuera = 'A esa hora la clase no cabe en el horario del estudio. Ese día abre de 6:00 AM a 11:00 AM y de 5:00 PM a 10:00 PM.';
    await expect(pide(VIERNES, '12:00')).rejects.toThrow(fuera);
    await expect(pide(VIERNES, '10:30')).rejects.toThrow(fuera); // acabaría a las 11:20
    await expect(pide('2026-11-29', '18:00')).rejects.toThrow('Ese día el estudio está cerrado.');
    await expect(pide('2026-11-25', '09:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-11-24', '18:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-12-10', '08:00')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(pide('2026-02-30', '08:00')).rejects.toThrow('Revisa la fecha.');
    await expect(pide(VIERNES, '8pm')).rejects.toThrow('Revisa la hora.');
    await expect(pide(VIERNES, '24:00')).rejects.toThrow('Revisa la hora.');
    // El último día armado sí se puede.
    await expect(pide('2026-12-09', '08:00')).resolves.toMatchObject({ classId: expect.any(String) });
    expect((await db.select().from(classSession)).length).toBe(1);
  });

  it('el último día armado es lo que el reloj ya creó, no hoy + horizonteDias (revisión del plan, P1-I2)', async () => {
    const pide = (date: string) => abrirClaseEquipo(db, gerencia, { date, time: '08:30', coachId: studio.coachId }, NOW);
    // El reloj solo llegó al 5 dic: el 7 aún no tiene la clase de siempre de las 9:00, y una extra a las 8:30 se le
    // encimaría cuando el reloj la creara. No se abre, aunque hoy + `horizonteDias` llegue al 9.
    await writeState(db, 'reservas.clases_hasta', '2026-12-05');
    await expect(pide('2026-12-07')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 5 dic.');
    await expect(pide('2026-12-05')).resolves.toMatchObject({ classId: expect.any(String) });
    // Se bajó `abreDias` y el reloj ya había creado hasta el 11: ahí sí se abre (la cuenta diría hasta el 9).
    await writeState(db, 'reservas.clases_hasta', '2026-12-11');
    await expect(pide('2026-12-11')).resolves.toMatchObject({ classId: expect.any(String) });
    // Sin nada creado (el reloj nunca corrió), no se abre nada.
    await db.execute(sql`delete from system_state where key = 'reservas.clases_hasta'`);
    await expect(pide('2026-12-04')).rejects.toThrow('Ese día aún no tiene clases.');
    expect((await db.select().from(classSession)).length).toBe(2);
  });

  it('no se encima con otra clase en pie, la coach no da dos a la vez y tiene que ser instructora', async () => {
    await makeClass(db, studio, VIERNES, '18:00');
    const mary = await otraCoach('Mary Tere');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:30', coachId: mary }, NOW)).rejects.toThrow('A esa hora ya hay otra clase.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '17:30', coachId: mary }, NOW)).rejects.toThrow('A esa hora ya hay otra clase.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:30', coachId: studio.coachId }, NOW)).rejects.toThrow('Gaby ya da otra clase a esa hora.');
    const lu = await otraCoach('Lu Pérez', 'fundadora');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: lu }, NOW)).rejects.toThrow('Lu Pérez no da clases: elige a una coach.');
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, mary));
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: mary }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: 'no-es-uuid' }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    // Donde la cancelada estaba, sí: una cancelada no ocupa su hora.
    const cancelada = await makeClass(db, studio, VIERNES, '08:00');
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });

  it('si no se puede escribir la bitácora, no se abre', async () => {
    // `not valid`: la restricción no revisa los renglones que ya hubiera (como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(abrir.abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW)).rejects.toThrow();
    expect(await db.select().from(classSession)).toEqual([]);
  });
});

describe('el aviso a la coach (decisión 16: a los 5 minutos, por el reloj)', () => {
  const avisosDe = async (userId: string) =>
    db.select({ message: notification.message, href: notification.href }).from(notification).where(eq(notification.userId, userId));
  const mensajesDe = async (userId: string) => (await avisosDe(userId)).map((n) => n.message);
  const TE_TOCA = 'Te toca una clase nueva: el viernes 27 a las 8:00 PM.';

  it('abrir no le avisa al momento; el reloj, a los 5 minutos, una sola vez', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect(await mensajesDe(gaby.id)).toEqual([]);
    expect(await avisarExtras(db, minutosDespues(4))).toBe(0);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(1);
    expect(await avisosDe(gaby.id)).toEqual([{ message: TE_TOCA, href: `/panel/clases?dia=${VIERNES}&clase=${classId}` }]);
    expect(await avisarExtras(db, minutosDespues(6))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([TE_TOCA]);
  });

  it('deshacerla antes del aviso: no le llega nada, ni después', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await deshacerClaseExtraEquipo(db, gerencia, { classId }, minutosDespues(2));
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([]);
  });

  it('deshacerla después del aviso: «Se quitó la clase extra…», con liga al día (la clase ya no existe)', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await avisarExtras(db, minutosDespues(5));
    await deshacerClaseExtraEquipo(db, gerencia, { classId }, minutosDespues(10));
    expect(await avisosDe(gaby.id)).toEqual([
      { message: TE_TOCA, href: `/panel/clases?dia=${VIERNES}&clase=${classId}` },
      { message: 'Se quitó la clase extra del viernes 27 a las 8:00 PM.', href: `/panel/clases?dia=${VIERNES}` },
    ]);
  });

  it('cancelarla mientras el aviso no sale: no le avisa, y el reloj ya no la anuncia', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await cancelarClase(db, gerencia, { classId }, minutosDespues(1));
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([]);
  });

  it('moverla o cambiarle la coach mientras el aviso no sale: nadie recibe nada; a los 5 minutos, la coach nueva, con la hora nueva', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const fichaDeRoss = await otraCoach('Ross');
    const ross = await makeEquipo(db, 'coach', { coachId: fichaDeRoss });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await moverClase(db, gerencia, { classId, time: '21:00' }, minutosDespues(1));
    await cambiarCoach(db, gerencia, { classId, coachId: fichaDeRoss }, minutosDespues(2));
    expect(await mensajesDe(gaby.id)).toEqual([]);
    expect(await mensajesDe(ross.id)).toEqual([]);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(1);
    expect(await mensajesDe(ross.id)).toEqual(['Te toca una clase nueva: el viernes 27 a las 9:00 PM.']);
    expect(await mensajesDe(gaby.id)).toEqual([]);
    // Ya avisada, mover le avisa como a cualquier clase.
    await moverClase(db, gerencia, { classId, time: '20:00' }, minutosDespues(7));
    expect(await mensajesDe(ross.id)).toEqual(['Te toca una clase nueva: el viernes 27 a las 9:00 PM.', 'Tu clase de las 9:00 PM del viernes 27 pasó a las 8:00 PM.']);
  });

  it('si quien abre es la cuenta de esa misma coach, el reloj no le avisa; si ella misma la deshace, tampoco', async () => {
    // Una de Gerencia que también da clases.
    const ella = await makeEquipo(db, 'duena', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, ella, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, classId)))[0].avisoCoachAt).toEqual(NOW);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    await deshacerClaseExtraEquipo(db, ella, { classId }, minutosDespues(10));
    expect(await mensajesDe(ella.id)).toEqual([]);
  });
});

describe('deshacer una clase extra', () => {
  const abrirExtra = async (date = VIERNES, time = '20:00') => (await abrirClase(db, SISTEMA, { date, time, coachId: studio.coachId }, NOW)).classId;

  it('sin reservas ni lista de espera se borra, y una segunda vez ya no está', async () => {
    const id = await abrirExtra();
    await deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW);
    expect(await db.select().from(classSession)).toEqual([]);
    expect((await bitacora('clase.abrir_deshacer'))[0]).toMatchObject({ entity: 'clase', entityId: id, summary: 'Deshizo la clase extra del 27 nov a las 8:00 PM' });
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });

  it('con una reserva, aunque ya se haya cancelado, no se borra', async () => {
    const id = await abrirExtra();
    const s = await conPaquete();
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: id }, NOW);
    const yaReservada = 'Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.';
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(yaReservada);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(yaReservada);
    expect((await clase(id)).status).toBe('programada');
  });

  it('con alguien en su lista de espera (en cualquier estado), no se borra', async () => {
    const id = await abrirExtra();
    await db.insert(waitlistEntry).values({ classId: id, studentId: await makeStudent(db), status: 'retirada' });
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(
      'Alguien ya se anotó en su lista de espera: ya no se puede deshacer. Si hace falta, cancélala.',
    );
    expect(await clase(id)).toBeDefined();
  });

  it('una del horario de siempre, una cancelada o una que ya empezó, no', async () => {
    const deSiempre = await makeClass(db, studio, VIERNES, '08:00');
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: deSiempre }, NOW)).rejects.toThrow(
      'Esa clase es del horario de siempre: no se puede deshacer. Si hace falta, cancélala.',
    );
    const cancelada = await abrirExtra();
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: cancelada }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    const hoy = await abrirExtra('2026-11-25', '20:00');
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: hoy }, at('2026-11-25', '20:10'))).rejects.toThrow('Esta clase ya empezó.');
    expect((await db.select().from(classSession)).length).toBe(3);
  });
});

describe('quién puede', () => {
  it('Recepción y la coach no abren ni deshacen', async () => {
    const id = (await abrirClase(db, SISTEMA, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW)).classId;
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirClaseEquipo(db, e, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(deshacerClaseExtraEquipo(db, e, { classId: id }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await db.select().from(classSession)).length).toBe(1);
  });
});
```

En `tests/equipo-avisos-coach.test.ts` (plan del Inicio, tarea 2):
- El import de `avisos-coach` (con lo que sumó la tarea 4) queda `import { ESPERA_AVISO_EXTRA_MIN, avisarCoach, avisarExtras, avisosDe, type CambioDeClase } from '@/lib/equipo/avisos-coach';`.
- En «las frases», después del renglón de `reabierta`:

```ts
    // Decisión 16 del plan de la 2b: deshacer una clase extra ya avisada. Lleva al día: la clase ya no existe.
    expect(avisosDe({ tipo: 'quitada', cls })).toEqual([{ para: 'actual', message: 'Se quitó la clase extra del jueves 10 a las 9:00 AM.', href: '/panel/clases?dia=2026-12-10' }]);
```

- Al final de «a quién le llega»:

```ts
  it('una clase extra cuyo «Te toca una clase nueva» aún no sale: cancelar, mover, cambiar la coach o volver a abrir no avisa (plan de la 2b, decisión 16)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const id = await makeClass(db, studio, '2026-12-10', '09:00');
    const cls = { id, localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), coachId: studio.coachId, extra: true, avisoCoachAt: null };
    const cambios: CambioDeClase[] = [
      { tipo: 'cancelada', cls },
      { tipo: 'movida', cls, antes: at('2026-12-10', '08:00') },
      { tipo: 'coach', cls, coachAntes: studio.coachId, nombreNueva: 'Gaby' },
      { tipo: 'reabierta', cls },
    ];
    for (const c of cambios) await avisarCoach(db, c, null);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    // Ya avisada (o abierta por ella misma), como cualquier clase.
    await avisarCoach(db, { tipo: 'cancelada', cls: { ...cls, avisoCoachAt: NOW } }, null);
    expect((await avisosDeLaCoach(coach.id)).map((x) => x.message)).toEqual(['Se canceló tu clase de las 9:00 AM del jueves 10.']);
  });
```

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `P test tests/booking-huecos.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-avisos-coach.test.ts`
Expected: FAIL (no existen `@/lib/booking/huecos`, `@/lib/booking/clase-extra` ni `@/lib/equipo/abrir`; `avisosDe` no conoce `quitada` y `avisarCoach` avisa aunque el aviso de la extra no haya salido).

- [ ] **Paso 3: `huecos.ts`**

```ts
// src/lib/booking/huecos.ts
import { minutesOf, timeOf, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { studioInstant } from './time';

/*
 * Los huecos de un día (spec del panel, lectura 3): una hora del horario de atención del estudio (Estudio, `horario`) en
 * la que no hay clase. Funciones puras: quien llama lee el horario de atención, las clases en pie y la duración.
 */

const MIN = 60_000;

/** Si una clase de `duracion` minutos que empieza a `time` cabe entera en alguno de los turnos de atención de ese día. */
export function cabeEnAtencion(atencion: readonly TurnoAtencion[], time: string, duracion: number): boolean {
  const inicio = minutesOf(time);
  // `minutesOf('24:00')` es 1440: un turno que cierra a medianoche deja acabar a las 24:00.
  return atencion.some(([abre, cierra]) => minutesOf(abre) <= inicio && inicio + duracion <= minutesOf(cierra));
}

/**
 * Las horas en punto de ese día en las que cabe una clase de `duracion` minutos dentro del horario de atención y sin
 * encimarse con ninguna de `clases` (las en pie de ese día, de todas las coaches: un solo salón; una cancelada deja su
 * hora libre). En orden. No quita las horas que ya pasaron: eso lo hace quien llama, con su `now`.
 */
export function huecosDelDia(
  atencion: readonly TurnoAtencion[],
  clases: readonly { startsAt: Date; durationMinutes: number }[],
  date: string,
  duracion: number,
): string[] {
  const out: string[] = [];
  for (let h = 0; h < 24; h++) {
    const time = timeOf(h * 60);
    if (!cabeEnAtencion(atencion, time, duracion)) continue;
    const inicio = studioInstant(date, time).getTime();
    const fin = inicio + duracion * MIN;
    if (clases.some((c) => c.startsAt.getTime() < fin && c.startsAt.getTime() + c.durationMinutes * MIN > inicio)) continue;
    out.push(time);
  }
  return out;
}
```

- [ ] **Paso 4: `clase-extra.ts`**

```ts
// src/lib/booking/clase-extra.ts
import { and, eq, isNull } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, setting, teamMember, waitlistEntry } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { avisarCoach, cuentaDeCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { readWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { readState } from '@/lib/system-state';
import { isUuid } from '@/lib/validation';
import { HORA, UNA_POR_HORA, YA_HAY_OTRA, candadoDelDia, seEncima } from './class-move';
import { coachShortName } from './coach-name';
import { actorId, assertStudio, inBookingTx, lockClass, pgConstraint, type ClassRow, type StudioActor } from './core';
import { cabeEnAtencion } from './huecos';
import { dayMonth, isRealDate, studioInstant, timeLabel, weekdayOf } from './time';

/*
 * Abrir una clase fuera del horario de siempre (plan de la 2b, decisión 7; spec del panel, sección 11). Queda `extra`: el
 * horario de siempre no la toca (decisión 4) y su «Deshacer» la puede borrar mientras nadie la haya reservado ni esté en su
 * lista de espera. A las alumnas no se les avisa (decisión 15). A la coach, a los 5 minutos y por el reloj (decisión 16,
 * `avisarExtras`): abrirla deja su aviso pendiente (`aviso_coach_at` nulo), salvo que la abra su misma coach; deshacerla
 * ya avisada le dice «Se quitó la clase extra…». Candados: el del día (`candadoDelDia`, como mover y volver a abrir) y,
 * para deshacer, la clase.
 */

const MIN = 60_000;
export const DURACION_MIN = 30;
export const DURACION_MAX = 120;
const ES_DEL_HORARIO = 'Esa clase es del horario de siempre: no se puede deshacer. Si hace falta, cancélala.';
const YA_RESERVADA = 'Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.';
const YA_EN_ESPERA = 'Alguien ya se anotó en su lista de espera: ya no se puede deshacer. Si hace falta, cancélala.';

/**
 * El horario de atención del estudio (Estudio › Horario, ajuste `horario`), por día de la semana (0 lunes … 6 domingo).
 * Un día que no se entiende o que no está, cerrado. Se lee directo de `setting`, como `getBookingRules`.
 */
export async function horarioDeAtencion(db: DbOrTx): Promise<Semana> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, 'horario'));
  const renglones = (row?.value as { renglones?: unknown } | undefined)?.renglones;
  return readWeek(renglones).week;
}

/**
 * El último día con clases armadas: lo que el reloj ya creó (`reservas.clases_hasta`, tarea 4), no la cuenta de hoy +
 * `horizonteDias`, que se le adelanta al empezar el día o al subir `abreDias` y se queda corta al bajarlo (revisión del plan,
 * P1-I2). `null`: el reloj nunca ha creado nada. Se lee dentro de la transacción de quien abre: el reloj escribe las clases
 * y esta fecha en la misma transacción, así que hasta aquí las clases de siempre ya están y `seEncima` las ve.
 */
export async function armadoHasta(db: DbOrTx): Promise<string | null> {
  return readState<string>(db, 'reservas.clases_hasta');
}

/** «Ese día aún no tiene clases: se arman hasta el 9 dic.»; sin nada armado, sin la fecha. */
export const aunSinClases = (hasta: string | null, que: 'Ese día' | 'Esa semana' = 'Ese día') =>
  hasta === null ? `${que} aún no tiene clases.` : `${que} aún no tiene clases: se arman hasta el ${dayMonth(hasta)}.`;

/** «6:00 AM»; el cierre de medianoche («24:00») se lee «12:00 AM». */
const hora = (t: string) => timeLabel(t === '24:00' ? '00:00' : t);
const abreEnTexto = (atencion: readonly TurnoAtencion[]) => atencion.map(([a, b]) => `de ${hora(a)} a ${hora(b)}`).join(' y ');

/**
 * Abre una clase `extra` en ese día y hora, con esa coach. La hora tiene que caber en el horario de atención de ese día y
 * no encimarse con otra clase en pie; la coach, ser instructora y no dar otra clase a esa hora. La duración, la más común
 * del horario (`loadEstudio`) o la que se mande (30 a 120). Solo hasta el último día armado (`armadoHasta`). Si las alumnas
 * ya ven ese día, se reserva desde ese momento (las reservas solo miran la clase y el día). A la coach no se le avisa aquí:
 * `created_at` es `now` y el reloj le avisa a los 5 minutos (`avisarExtras`); si quien abre es la cuenta de esa misma coach,
 * `aviso_coach_at` ya sale puesto y nunca le llega. `alGuardar` corre al final, en la misma transacción y con la clase ya
 * creada: ahí el panel escribe la bitácora. Si falla, no se abre.
 */
export async function abrirClase(
  db: Db,
  actor: StudioActor,
  input: { date: string; time: string; coachId: string; durationMinutes?: number },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ classId: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  const pedida = input.durationMinutes;
  if (pedida !== undefined && (!Number.isInteger(pedida) || pedida < DURACION_MIN || pedida > DURACION_MAX)) {
    throw new UserFacingError(`La clase dura de ${DURACION_MIN} a ${DURACION_MAX} minutos.`, 'durationMinutes');
  }
  const inicio = studioInstant(input.date, input.time);
  if (inicio.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  try {
    return await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, input.date);
      const hasta = await armadoHasta(tx);
      if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
      const duracion = pedida ?? (await loadEstudio(tx, now)).minutos;
      const atencion = (await horarioDeAtencion(tx))[weekdayOf(input.date)];
      if (atencion.length === 0) throw new UserFacingError('Ese día el estudio está cerrado.');
      if (!cabeEnAtencion(atencion, input.time, duracion)) {
        throw new UserFacingError(`A esa hora la clase no cabe en el horario del estudio. Ese día abre ${abreEnTexto(atencion)}.`);
      }
      // Solo fichas de instructora que siguen en el equipo (como «Cambiar la coach de un día»).
      const [coach] = isUuid(input.coachId)
        ? await tx
            .select({ id: teamMember.id, name: teamMember.name, kind: teamMember.kind })
            .from(teamMember)
            .where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt)))
        : [];
      if (!coach) throw new UserFacingError('No encontramos a esa coach.');
      if (coach.kind !== 'instructora') throw new UserFacingError(`${coachShortName(coach.name)} no da clases: elige a una coach.`);
      const fin = new Date(inicio.getTime() + duracion * MIN);
      // Primero lo de la coach (dice más que «ya hay otra clase» cuando la que choca es suya).
      if (await seEncima(tx, inicio, fin, { coachId: coach.id })) throw new UserFacingError(`${coachShortName(coach.name)} ya da otra clase a esa hora.`);
      if (await seEncima(tx, inicio, fin)) throw new UserFacingError(YA_HAY_OTRA);
      // El aviso a la coach queda pendiente (lo manda el reloj a los 5 minutos de `createdAt`, decisión 16), salvo que la
      // abra ella misma: entonces ya lo sabe y se marca como avisada.
      const quien = actorId(actor);
      const laAbreSuCoach = quien !== null && quien === (await cuentaDeCoach(tx, coach.id));
      const [cls] = await tx
        .insert(classSession)
        .values({ localDate: input.date, startsAt: inicio, durationMinutes: duracion, coachId: coach.id, extra: true, createdAt: now, avisoCoachAt: laAbreSuCoach ? now : null })
        .returning();
      await alGuardar?.(tx, cls);
      return { classId: cls.id };
    });
  } catch (err) {
    // Otra cosa creó una clase a esa misma hora a la vez (el reloj, el horario): el índice de una clase por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}

/**
 * «Deshacer» una clase extra: la borra si aún no empieza y si nadie la ha reservado (ninguna reserva, en ningún estado:
 * una cancelada también deja historia en el paquete) ni se ha anotado en su lista de espera. Si no, se cancela como
 * cualquier otra. Con la clase bloqueada, una reserva a la vez espera y, al soltarse, ya no la encuentra; el reloj también
 * (`avisarExtras`): o ya le avisó a la coach (y aquí le llega «Se quitó la clase extra…») o al soltarse ya no la encuentra
 * (y no le llega nada). `alGuardar` corre al final, en la misma transacción, con la clase como estaba: ahí el panel escribe
 * la bitácora.
 */
export async function deshacerClaseExtra(
  db: Db,
  actor: StudioActor,
  input: { classId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<void> {
  assertStudio(actor, 'No encontramos esa clase.');
  await inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (!cls.extra) throw new UserFacingError(ES_DEL_HORARIO);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    const [reserva] = await tx.select({ id: booking.id }).from(booking).where(eq(booking.classId, cls.id)).limit(1);
    if (reserva) throw new UserFacingError(YA_RESERVADA);
    const [espera] = await tx.select({ id: waitlistEntry.id }).from(waitlistEntry).where(eq(waitlistEntry.classId, cls.id)).limit(1);
    if (espera) throw new UserFacingError(YA_EN_ESPERA);
    // Si la coach ya recibió «Te toca una clase nueva», se le dice que se quitó (con liga al día: la clase ya no existe).
    // Si su aviso seguía pendiente, no se entera de nada (decisión 16).
    if (cls.avisoCoachAt !== null) await avisarCoach(tx, { tipo: 'quitada', cls }, actorId(actor));
    await tx.delete(classSession).where(eq(classSession.id, cls.id));
    await alGuardar?.(tx, cls);
  });
}
```

- [ ] **Paso 5: `src/lib/equipo/avisos-coach.ts`** (el archivo del plan del Inicio, tarea 2, con `avisarExtras` de la tarea 4):

1. `type Clase` queda (las dos llaves nuevas son opcionales: las pruebas de las frases no las mandan; las filas de `class_session` sí las traen):

```ts
/** `extra` y `avisoCoachAt` vienen con la fila de la clase: una extra con `avisoCoachAt` nulo aún no se le anuncia a su coach. */
type Clase = { id: string; localDate: string; startsAt: Date; coachId: string; extra?: boolean; avisoCoachAt?: Date | null };
```

2. En `CambioDeClase`, después de `| { tipo: 'reabierta'; cls: Clase }`, sumar (y quitar el `;` del renglón de `reabierta`):

```ts
  /** Se deshizo una clase extra que la coach ya conocía (plan de la 2b, decisión 16): la clase ya no existe. */
  | { tipo: 'quitada'; cls: Clase };
```

3. En `avisosDe`, el comentario queda `/** Las frases y a dónde llevan. Pura. «Ya no das la clase» y «Se quitó la clase extra» llevan al día: esa clase ya no es suya, o ya no existe. */` y, después del `case 'reabierta'`:

```ts
    case 'quitada':
      return [{ para: 'actual', message: `Se quitó la clase extra del ${dia} a ${h}.`, href: hrefDelDia(c.cls.localDate) }];
```

4. `cuentaDe` se exporta con otro nombre (la usa `abrirClase` para saber si quien abre es la misma coach). Su renglón `async function cuentaDe(db: DbOrTx, coachId: string): Promise<string | null> {` queda `export async function cuentaDeCoach(db: DbOrTx, coachId: string): Promise<string | null> {`, y en `avisarCoach`, `await cuentaDe(tx, coachId)` queda `await cuentaDeCoach(tx, coachId)`.

5. `avisarCoach`, con su comentario, queda:

```ts
/** Una clase extra cuyo «Te toca una clase nueva» aún no sale (plan de la 2b, decisión 16): su coach todavía no sabe de ella. */
const avisoPendiente = (cls: Clase) => cls.extra === true && !cls.avisoCoachAt;

/**
 * Le avisa a la coach de la clase (y, al cambiarla, a la de antes). Sin cuenta, no se avisa a nadie; a quien hizo el
 * cambio, tampoco (lectura 8 de la spec). `quien` es el id de la cuenta que hizo el cambio, o null si fue el sistema.
 * Mientras el aviso de una clase extra no sale, cancelarla, moverla, cambiarle la coach o volver a abrirla no le avisa a
 * nadie: a los 5 minutos el reloj (`avisarExtras`) le anuncia cómo quedó a la coach que tenga entonces, si sigue en pie.
 */
export async function avisarCoach(tx: DbOrTx, c: CambioDeClase, quien: string | null): Promise<void> {
  if (c.tipo !== 'abierta' && c.tipo !== 'quitada' && avisoPendiente(c.cls)) return;
  for (const a of avisosDe(c)) {
    const coachId = a.para === 'antes' && c.tipo === 'coach' ? c.coachAntes : c.cls.coachId;
    const userId = await cuentaDeCoach(tx, coachId);
    if (!userId || userId === quien) continue;
    await notifyUsers(tx, [userId], { message: a.message, href: a.href, refId: c.cls.id, actorId: quien });
  }
}
```

`moveClassInTx`, `changeCoachInTx` y `cancelClassInTx` le pasan la fila de la clase (`ClassRow`, con `extra` y `avisoCoachAt`), y `reabrir` también: no cambian.

- [ ] **Paso 6: `src/lib/equipo/abrir.ts`**

```ts
// src/lib/equipo/abrir.ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { coachShortName } from '@/lib/booking/coach-name';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';

/*
 * «Abrir una clase o un día antes» desde el panel (sección 12 de la spec; plan de la 2b, decisiones 5 y 7): todo pide
 * `clases.abrir` y deja su renglón en la bitácora, en la misma transacción. Resúmenes en tercera persona, sin alumnas.
 */

const cuando = (c: { localDate: string; startsAt: Date }) => `${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

/** Abre una clase extra en un hueco (decisión 7). */
export async function abrirClaseEquipo(db: Db, e: Equipo, input: { date: string; time: string; coachId: string; durationMinutes?: number }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirClase(db, actor, input, now, async (tx, cls) => {
    const [coach] = await tx.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, cls.coachId));
    await logAudit(tx, {
      actorId: e.id,
      action: 'clase.abrir',
      entity: 'clase',
      entityId: cls.id,
      summary: `Abrió una clase extra el ${cuando(cls)} con ${coachShortName(coach.name)}`,
    });
  });
}

/** «Deshacer» una clase extra que nadie ha reservado ni espera. */
export async function deshacerClaseExtraEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return deshacerClaseExtra(db, actor, input, now, (tx, cls) =>
    logAudit(tx, { actorId: e.id, action: 'clase.abrir_deshacer', entity: 'clase', entityId: cls.id, summary: `Deshizo la clase extra del ${cuando(cls)}` }),
  );
}
```

- [ ] **Paso 7: Correr las pruebas**

Run: `P test tests/booking-huecos.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-avisos-coach.test.ts tests/equipo-cerrar-reabrir.test.ts tests/booking-class-move tests/equipo-clases tests/booking-clock.test.ts`
Expected: PASS. `equipo-avisos-coach` (del plan del Inicio) es la red de los avisos de cancelar, mover y cambiar la coach: con la regla del aviso pendiente, una clase que no es extra sigue avisando igual.

- [ ] **Paso 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/huecos.ts src/lib/booking/clase-extra.ts src/lib/equipo/abrir.ts src/lib/equipo/avisos-coach.ts tests/booking-huecos.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-avisos-coach.test.ts
git commit -m "Panel: abrir una clase extra en un hueco del horario de atención (sin encimarse, con una coach libre) y deshacerla si nadie la ha reservado ni espera; a la coach se le avisa a los 5 minutos y, si ya sabía, que se quitó"
```

---

### Tarea 7: Abrir días antes y deshacer la semana

«Abrir ya» un día (D-35, regla 1 cambiada: pregunta si abre también los de en medio; se puede saltear) y «Abrir ya toda la semana» con su «Deshacer» (decisión 5; tarjeta «Se abre el …» y renglón «Las alumnas ven hasta el …» del dibujo del bloque 1). Abrir un día es anotarlo en `dia_abierto` (tarea 2): `diasAbiertos` y `veLaAlumna` (tarea 3) ya lo cuentan para la alumna, para `bookingWindow` y para el reloj. Abrir un día no tiene «Deshacer». La semana se abre con un `lote`, y su «Deshacer» cierra los días de ese lote en los que nadie ha reservado ni espera lugar. Los demás se quedan abiertos.

Solo se abre hasta el último día con clases armadas (`armadoHasta`, tarea 6): lo que el reloj ya creó, `reservas.clases_hasta`, leído dentro de la transacción (revisión del plan, P1-I2: no la cuenta de hoy + `horizonteDias`, que se adelanta al reloj al empezar el día o al subir `abreDias`, y se queda corta al bajarlo). Más allá, no hay clases que reservar; sin nada creado, no se abre nada. Hasta esa fecha las clases ya existen (el reloj escribe las clases y `clases_hasta` en la misma transacción), así que abrir un día no crea clases. No se avisa a nadie (decisión 15).

**Files:**
- Create: `src/lib/booking/abrir-dias.ts`
- Modify: `src/lib/equipo/abrir.ts` (imports; `abrirDiaEquipo`, `abrirSemanaEquipo` y `deshacerSemanaEquipo` al final)
- Test: `tests/equipo-abrir-dias.test.ts` (nuevo)

Usa la tabla `diaAbierto` (`localDate`, `lote`, `por`, `createdAt`) de la tarea 2 y `diasAbiertos` y `veLaAlumna` de la tarea 3. Si la tarea 2 les dio otro nombre en TypeScript, se usa el suyo.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-abrir-dias.test.ts
import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, diaAbierto, systemState, waitlistEntry } from '@/db/schema';
import { abrirSemana, deshacerSemana } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { grantPackage } from '@/lib/booking/packages';
import * as abrir from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de abrir días y deshacer en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const abrirDiaEquipo = red(abrir.abrirDiaEquipo);
const abrirSemanaEquipo = red(abrir.abrirSemanaEquipo);
const deshacerSemanaEquipo = red(abrir.deshacerSemanaEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
let db: Db;
let studio: Studio;
let gerencia: Equipo;
/** Una clase a las 8:00 de cada día del 2 al 6 dic. */
const clase: Record<string, string> = {};
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  for (const d of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) clase[d] = await makeClass(db, studio, d, '08:00');
  // Lo que el reloj ya creó (hoy + `horizonteDias`): se abre hasta aquí (`armadoHasta`, tarea 6).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
});

const abiertos = async () => db.select().from(diaAbierto).orderBy(asc(diaAbierto.localDate));
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const conPaquete = async () => {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return s;
};

describe('abrir ya un día', () => {
  it('solo ese día: las alumnas lo reservan y los de en medio siguen cerrados', async () => {
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW)).toEqual({ dias: ['2026-12-04'] });
    expect(await abiertos()).toMatchObject([{ localDate: '2026-12-04', lote: null, por: gerencia.id }]);
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId: clase['2026-12-04'] }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
    await expect(book(db, alumna(s), { studentId: s, classId: clase['2026-12-03'] }, NOW)).rejects.toThrow(/se abre/);
    expect((await bitacora('dia.abrir'))[0]).toMatchObject({ entity: 'dia', entityId: '2026-12-04', actorId: gerencia.id, summary: 'Abrió antes el día 4 dic' });
  });

  it('con los de en medio: desde el día después del último que ya ven, sin repetir los ya abiertos', async () => {
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-05', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-03', '2026-12-04', '2026-12-05'] });
    expect((await bitacora('dia.abrir'))[0].summary).toBe('Abrió antes 3 días: 3, 4 y 5 dic');
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-07', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-06', '2026-12-07'] });
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
  });

  it('salteado: abre uno suelto y luego otro con los de en medio, que se salta el ya abierto', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-06', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-03', '2026-12-05', '2026-12-06'] });
    // La bitácora dice los días que abrió, no un rango que pasaría por el 4 (revisión del plan, P1-M4).
    expect((await bitacora('dia.abrir')).map((a) => a.summary)).toEqual(['Abrió antes el día 4 dic', 'Abrió antes 3 días: 3, 5 y 6 dic']);
  });

  it('un día que ya ven, uno que ya pasó, uno sin clases armadas o una fecha que no existe, no', async () => {
    const pide = (fecha: string) => abrirDiaEquipo(db, gerencia, { fecha, conIntermedios: false }, NOW);
    await expect(pide('2026-12-02')).rejects.toThrow('Las alumnas ya ven ese día.');
    await expect(pide('2026-11-25')).rejects.toThrow('Las alumnas ya ven ese día.');
    await expect(pide('2026-11-24')).rejects.toThrow('Ese día ya pasó.');
    await expect(pide('2026-12-10')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(pide('mañana')).rejects.toThrow('Revisa la fecha.');
    await pide('2026-12-09'); // el último día armado sí
    await expect(pide('2026-12-09')).rejects.toThrow('Las alumnas ya ven ese día.');
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-09']);
  });

  it('el último día armado es lo que el reloj ya creó, no hoy + horizonteDias (revisión del plan, P1-I2)', async () => {
    // El reloj solo llegó al 5 dic (por ejemplo, aún no da su vuelta tras subir `abreDias`): el 7 no se abre aunque hoy +
    // `horizonteDias` llegue al 9.
    await writeState(db, 'reservas.clases_hasta', '2026-12-05');
    await expect(abrirDiaEquipo(db, gerencia, { fecha: '2026-12-07', conIntermedios: false }, NOW)).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 5 dic.');
    expect((await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW)).dias).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-07' }, NOW)).rejects.toThrow('Esa semana aún no tiene clases: se arman hasta el 5 dic.');
    // Sin nada creado (el reloj nunca corrió), no se abre nada.
    await db.delete(systemState).where(eq(systemState.key, 'reservas.clases_hasta'));
    await expect(abrirDiaEquipo(db, gerencia, { fecha: '2026-12-06', conIntermedios: false }, NOW)).rejects.toThrow('Ese día aún no tiene clases.');
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
  });

  it('si no se puede escribir la bitácora, no se abre', async () => {
    // `not valid`: la restricción no revisa los renglones que ya hubiera (como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(abrir.abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW)).rejects.toThrow();
    expect(await abiertos()).toEqual([]);
  });
});

describe('abrir ya toda la semana', () => {
  it('abre de lunes a domingo lo que falte, con un lote, y una segunda vez ya no hay nada', async () => {
    const r = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(r).toEqual({ lote: expect.any(String), dias: ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] });
    expect((await abiertos()).every((d) => d.lote === r.lote && d.por === gerencia.id)).toBe(true);
    expect((await bitacora('semana.abrir'))[0]).toMatchObject({ entity: 'dia', entityId: '2026-11-30', summary: 'Abrió antes la semana del 30 nov (4 días)' });
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW)).rejects.toThrow('Las alumnas ya ven toda esa semana.');
  });

  it('un día ya abierto suelto no entra al lote', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const r = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(r.dias).toEqual(['2026-12-03', '2026-12-05', '2026-12-06']);
    expect((await abiertos()).find((d) => d.localDate === '2026-12-04')?.lote).toBeNull();
  });

  it('solo hasta el último día armado; y las semanas que no sirven', async () => {
    expect((await abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-07' }, NOW)).dias).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-14' }, NOW)).rejects.toThrow('Esa semana aún no tiene clases: se arman hasta el 9 dic.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-23' }, NOW)).rejects.toThrow('Las alumnas ya ven toda esa semana.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-16' }, NOW)).rejects.toThrow('Esa semana ya pasó.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-01' }, NOW)).rejects.toThrow('Revisa la semana.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: 'lunes' }, NOW)).rejects.toThrow('Revisa la semana.');
  });
});

describe('deshacer la semana', () => {
  it('cierra los días sin reservas ni lista de espera; los demás se quedan, y una segunda vez ya se deshizo', async () => {
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    const s = await conPaquete();
    await book(db, alumna(s), { studentId: s, classId: clase['2026-12-04'] }, NOW);
    await db.insert(waitlistEntry).values({ classId: clase['2026-12-05'], studentId: await makeStudent(db) });
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-06'], siguenAbiertos: ['2026-12-04', '2026-12-05'] });
    // Los que se quedan ya no son del lote: otro «Deshacer» no los cierra.
    expect(await abiertos()).toMatchObject([
      { localDate: '2026-12-04', lote: null },
      { localDate: '2026-12-05', lote: null },
    ]);
    expect((await bitacora('semana.abrir_deshacer'))[0]).toMatchObject({
      entity: 'dia',
      entityId: '2026-11-30',
      summary: 'Deshizo abrir antes la semana del 30 nov (2 días siguen abiertos: alguien ya reservó o espera lugar)',
    });
    const otra = await conPaquete();
    await expect(book(db, alumna(otra), { studentId: otra, classId: clase['2026-12-03'] }, NOW)).rejects.toThrow(/se abre/);
    await expect(deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).rejects.toThrow('Eso ya se deshizo.');
  });

  it('una reserva ya cancelada también cuenta; sin nada, se cierran todos', async () => {
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    const s = await conPaquete();
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: clase['2026-12-06'] }, NOW);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-04', '2026-12-05'], siguenAbiertos: ['2026-12-06'] });
    expect((await bitacora('semana.abrir_deshacer'))[0].summary).toBe('Deshizo abrir antes la semana del 30 nov (1 día sigue abierto: alguien ya reservó o espera lugar)');
    const otro = await abrirSemana(db, SISTEMA, { lunes: '2026-12-07' }, NOW);
    expect(await deshacerSemana(db, SISTEMA, { lote: otro.lote }, NOW)).toEqual({ cerrados: ['2026-12-07', '2026-12-08', '2026-12-09'], siguenAbiertos: [] });
  });

  it('no toca los días abiertos sueltos', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-05', '2026-12-06'], siguenAbiertos: [] });
    expect((await bitacora('semana.abrir_deshacer'))[0].summary).toBe('Deshizo abrir antes la semana del 30 nov');
    expect(await abiertos()).toMatchObject([{ localDate: '2026-12-04', lote: null }]);
  });

  it('un lote que no existe o que no es uuid', async () => {
    await expect(deshacerSemanaEquipo(db, gerencia, { lote: 'x' }, NOW)).rejects.toThrow('Eso ya se deshizo.');
    await expect(deshacerSemanaEquipo(db, gerencia, { lote: '00000000-0000-4000-8000-000000000000' }, NOW)).rejects.toThrow('Eso ya se deshizo.');
  });
});

describe('quién puede', () => {
  it('Recepción y la coach no abren días ni deshacen', async () => {
    const { lote } = await abrirSemana(db, SISTEMA, { lunes: '2026-11-30' }, NOW);
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirDiaEquipo(db, e, { fecha: '2026-12-07', conIntermedios: false }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(abrirSemanaEquipo(db, e, { lunes: '2026-12-07' }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(deshacerSemanaEquipo(db, e, { lote }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect((await abiertos()).every((d) => d.por === null)).toBe(true); // abierto por el sistema
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'semana.abrir'))).toEqual([]);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-abrir-dias.test.ts`
Expected: FAIL (no existe `@/lib/booking/abrir-dias`; `abrirDiaEquipo`, `abrirSemanaEquipo` y `deshacerSemanaEquipo` no se exportan).

- [ ] **Paso 3: `abrir-dias.ts`**

```ts
// src/lib/booking/abrir-dias.ts
import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { armadoHasta, aunSinClases } from './clase-extra';
import { candadoDelDia } from './class-move';
import { actorId, assertStudio, inBookingTx, lockClasses, type StudioActor } from './core';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { getBookingRules } from './rules';
import { addDays, isRealDate, studioDate, weekdayOf } from './time';

/*
 * Abrir días antes (D-35; plan de la 2b, decisión 5): las alumnas ven de hoy a hoy + `abreDias` y, además, los días de
 * `dia_abierto` (`veLaAlumna`). «Abrir ya» un día lo anota (con los de en medio, si se pide) y no tiene «Deshacer». «Abrir
 * ya toda la semana» anota lo que falte de lunes a domingo con un `lote`; su «Deshacer» cierra los de ese lote donde nadie
 * ha reservado ni espera lugar. Solo hasta el último día con clases armadas (lo que el reloj ya creó, `armadoHasta`). No
 * se avisa a nadie (decisión 15).
 * Candados: primero `candadoDeDias` (todo lo que anota o borra en `dia_abierto` va en fila); el «Deshacer», después, el de
 * cada día (`candadoDelDia`, en orden de fecha) y las clases de esos días (`lockClasses`), así nadie crea, mueve ni reserva
 * una clase de esos días mientras revisa.
 */

export const YA_LO_VEN = 'Las alumnas ya ven ese día.';
export const YA_SE_DESHIZO = 'Eso ya se deshizo.';

/** El candado de `dia_abierto`: va antes que el de cualquier día (`candadoDelDia`) y que cualquier fila. */
export async function candadoDeDias(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'luma:dias-abiertos'}))`);
}

/** Las fechas de `desde` a `hasta`, las dos incluidas. */
const fechasEntre = (desde: string, hasta: string) => {
  const out: string[] = [];
  for (let d = desde; d <= hasta; d = addDays(d, 1)) out.push(d);
  return out;
};

/** Anota esos días, en orden, y devuelve los que de verdad anotó. */
async function anotarDias(tx: Tx, actor: StudioActor, fechas: string[], lote: string | null, now: Date): Promise<string[]> {
  if (fechas.length === 0) return [];
  const hechos = await tx
    .insert(diaAbierto)
    .values(fechas.map((localDate) => ({ localDate, lote, por: actorId(actor), createdAt: now })))
    .onConflictDoNothing()
    .returning({ localDate: diaAbierto.localDate });
  return hechos.map((h) => h.localDate).sort();
}

/**
 * «Abrir ya» un día que las alumnas aún no ven. Con `conIntermedios`, también los de en medio (del día después del último
 * que ya ven hasta ese); los que ya estaban abiertos no se repiten. `alGuardar` corre al final, en la misma transacción:
 * ahí el panel escribe la bitácora.
 */
export async function abrirDia(
  db: Db,
  actor: StudioActor,
  input: { fecha: string; conIntermedios: boolean },
  now: Date,
  alGuardar?: (tx: Tx, r: { dias: string[] }) => Promise<void>,
): Promise<{ dias: string[] }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.fecha)) throw new UserFacingError('Revisa la fecha.');
  const today = studioDate(now);
  if (input.fecha < today) throw new UserFacingError('Ese día ya pasó.');
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const rules = await getBookingRules(tx);
    const abiertos = await diasAbiertos(tx, today);
    if (veLaAlumna(input.fecha, today, rules, abiertos)) throw new UserFacingError(YA_LO_VEN);
    const hasta = await armadoHasta(tx);
    if (hasta === null || input.fecha > hasta) throw new UserFacingError(aunSinClases(hasta));
    const desde = input.conIntermedios === true ? addDays(today, rules.abreDias + 1) : input.fecha;
    const faltan = fechasEntre(desde, input.fecha).filter((f) => !veLaAlumna(f, today, rules, abiertos));
    const r = { dias: await anotarDias(tx, actor, faltan, null, now) };
    await alGuardar?.(tx, r);
    return r;
  });
}

/**
 * «Abrir ya toda la semana»: anota con un mismo `lote` los días de esa semana (lunes a domingo) que las alumnas aún no ven,
 * de hoy al último día armado. `alGuardar` corre al final, en la misma transacción.
 */
export async function abrirSemana(
  db: Db,
  actor: StudioActor,
  input: { lunes: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { lote: string; dias: string[] }) => Promise<void>,
): Promise<{ lote: string; dias: string[] }> {
  assertStudio(actor, 'No encontramos esa semana.');
  if (!isRealDate(input.lunes) || weekdayOf(input.lunes) !== 0) throw new UserFacingError('Revisa la semana.');
  const today = studioDate(now);
  const semana = fechasEntre(input.lunes, addDays(input.lunes, 6));
  if (semana.every((f) => f < today)) throw new UserFacingError('Esa semana ya pasó.');
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const rules = await getBookingRules(tx);
    const abiertos = await diasAbiertos(tx, today);
    const faltan = semana.filter((f) => f >= today && !veLaAlumna(f, today, rules, abiertos));
    if (faltan.length === 0) throw new UserFacingError('Las alumnas ya ven toda esa semana.');
    const hasta = await armadoHasta(tx);
    const armados = hasta === null ? [] : faltan.filter((f) => f <= hasta);
    if (armados.length === 0) throw new UserFacingError(aunSinClases(hasta, 'Esa semana'));
    const lote = randomUUID();
    const r = { lote, dias: await anotarDias(tx, actor, armados, lote, now) };
    await alGuardar?.(tx, r);
    return r;
  });
}

/**
 * «Deshacer» de «Abrir ya toda la semana»: cierra los días de ese lote en los que nadie ha reservado (ninguna reserva, en
 * ningún estado) ni se ha anotado en una lista de espera; los demás se quedan abiertos y salen del lote (otro «Deshacer»
 * ya no los toca). `cerrados` son los que las alumnas dejan de ver; `siguenAbiertos`, los que se quedan y aún no verían
 * solos. `alGuardar` corre al final, en la misma transacción, con el lunes de esa semana.
 */
export async function deshacerSemana(
  db: Db,
  actor: StudioActor,
  input: { lote: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { lunes: string; cerrados: string[]; siguenAbiertos: string[] }) => Promise<void>,
): Promise<{ cerrados: string[]; siguenAbiertos: string[] }> {
  assertStudio(actor, 'No encontramos esa semana.');
  if (!isUuid(input.lote)) throw new UserFacingError(YA_SE_DESHIZO);
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const fechas = (await tx.select({ localDate: diaAbierto.localDate }).from(diaAbierto).where(eq(diaAbierto.lote, input.lote)).orderBy(asc(diaAbierto.localDate))).map(
      (f) => f.localDate,
    );
    if (fechas.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
    for (const f of fechas) await candadoDelDia(tx, f);
    const clases = await tx.select({ id: classSession.id, localDate: classSession.localDate }).from(classSession).where(inArray(classSession.localDate, fechas));
    // Con las clases bloqueadas, una reserva a la vez espera: o ya está (y el día se queda) o llega cuando el día ya cerró.
    await lockClasses(tx, clases.map((c) => c.id));
    const ids = clases.map((c) => c.id);
    const conReserva = ids.length > 0 ? await tx.selectDistinct({ classId: booking.classId }).from(booking).where(inArray(booking.classId, ids)) : [];
    const conEspera = ids.length > 0 ? await tx.selectDistinct({ classId: waitlistEntry.classId }).from(waitlistEntry).where(inArray(waitlistEntry.classId, ids)) : [];
    const tocadas = new Set([...conReserva, ...conEspera].map((r) => r.classId));
    const tocados = new Set(clases.filter((c) => tocadas.has(c.id)).map((c) => c.localDate));
    const quedan = fechas.filter((f) => tocados.has(f));
    const quitar = fechas.filter((f) => !tocados.has(f));
    if (quitar.length > 0) await tx.delete(diaAbierto).where(and(eq(diaAbierto.lote, input.lote), inArray(diaAbierto.localDate, quitar)));
    if (quedan.length > 0) await tx.update(diaAbierto).set({ lote: null }).where(and(eq(diaAbierto.lote, input.lote), inArray(diaAbierto.localDate, quedan)));
    // Solo cuentan los que sin este lote las alumnas no verían (ni ya pasaron ni entraron solos a su semana).
    const today = studioDate(now);
    const rules = await getBookingRules(tx);
    const soloPorElLote = (f: string) => !veLaAlumna(f, today, rules, new Set());
    const r = { lunes: addDays(fechas[0], -weekdayOf(fechas[0])), cerrados: quitar.filter(soloPorElLote), siguenAbiertos: quedan.filter(soloPorElLote) };
    await alGuardar?.(tx, r);
    return { cerrados: r.cerrados, siguenAbiertos: r.siguenAbiertos };
  });
}
```

`veLaAlumna(f, today, rules, new Set())` también da `true` para un día que ya pasó (`f <= today + abreDias`), así que los días pasados no salen en ninguna de las dos listas.

- [ ] **Paso 4: `src/lib/equipo/abrir.ts`.** Los imports quedan así:

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { abrirDia, abrirSemana, deshacerSemana } from '@/lib/booking/abrir-dias';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { coachShortName } from '@/lib/booking/coach-name';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
```

Y al final del archivo:

```ts
const nDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

/**
 * Los días, en orden y con el mes solo al cerrar cada mes: «3, 5 y 6 dic»; «30 nov, 1 y 2 dic». Uno por uno, no un rango:
 * con uno ya abierto en medio, «del 3 al 6» diría que también abrió el 4 (revisión del plan, P1-M4).
 */
function listaDeDias(fechas: string[]): string {
  const partes = fechas.map((f, i) => {
    const [dia, mes] = dayMonth(f).split(' ');
    const siguiente = fechas[i + 1];
    return siguiente !== undefined && dayMonth(siguiente).split(' ')[1] === mes ? dia : `${dia} ${mes}`;
  });
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** «Abrir ya» un día, con o sin los de en medio (D-35, regla 1). Sin «Deshacer». */
export async function abrirDiaEquipo(db: Db, e: Equipo, input: { fecha: string; conIntermedios: boolean }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirDia(db, actor, input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'dia.abrir',
      entity: 'dia',
      entityId: input.fecha,
      summary: r.dias.length === 1 ? `Abrió antes el día ${dayMonth(r.dias[0])}` : `Abrió antes ${nDias(r.dias.length)}: ${listaDeDias(r.dias)}`,
    }),
  );
}

/** «Abrir ya toda la semana» (decisión 5): devuelve el `lote` para su «Deshacer». */
export async function abrirSemanaEquipo(db: Db, e: Equipo, input: { lunes: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirSemana(db, actor, input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'semana.abrir',
      entity: 'dia',
      entityId: input.lunes,
      summary: `Abrió antes la semana del ${dayMonth(input.lunes)} (${nDias(r.dias.length)})`,
    }),
  );
}

/** «Deshacer» de la semana: cierra los días donde nadie reservó ni espera; la bitácora dice cuántos se quedan. */
export async function deshacerSemanaEquipo(db: Db, e: Equipo, input: { lote: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return deshacerSemana(db, actor, input, now, (tx, r) => {
    const n = r.siguenAbiertos.length;
    const quedan = n === 0 ? '' : ` (${n} ${n === 1 ? 'día sigue abierto' : 'días siguen abiertos'}: alguien ya reservó o espera lugar)`;
    return logAudit(tx, {
      actorId: e.id,
      action: 'semana.abrir_deshacer',
      entity: 'dia',
      entityId: r.lunes,
      summary: `Deshizo abrir antes la semana del ${dayMonth(r.lunes)}${quedan}`,
    });
  });
}
```

- [ ] **Paso 5: Correr las pruebas**

Run: `P test tests/equipo-abrir-dias.test.ts tests/equipo-abrir-clase.test.ts tests/booking-huecos.test.ts`
Expected: PASS. Si «solo ese día» falla en el `book` del 4 dic con «Esta clase se abre…», la tarea 3 no está pasando los días abiertos a `bookingWindow` en `assertBookable`: se arregla allá, no aquí.

- [ ] **Paso 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/abrir-dias.ts src/lib/equipo/abrir.ts tests/equipo-abrir-dias.test.ts
git commit -m "Panel: abrir ya un día (con o sin los de en medio) y toda la semana, con su deshacer que deja abiertos los días donde alguien ya reservó o espera lugar"
```

---

### Tarea 8: Leer la semana para el equipo

> **Cambio del bloque 6 (2026-12-08):** hecha y traída (`ac2a93e`). Los huecos cambian de definición y cada clase suma `faltaron`: lo hace la **tarea 6b**, que va enseguida de esta.

La lectura de la vista «Semana» de Clases (dibujo del bloque 1): de lunes a sábado, y el domingo solo si ese domingo tiene alguna clase o si el horario de siempre que le toca trae horas en domingo. Cada día dice:
- si ya pasó;
- si las alumnas ya lo ven;
- cuándo se abre solo («Se abre el …», con «Abrir ya»);
- si se abrió antes (tarea 7);
- sus clases, las que esta persona puede ver.

Cada clase trae su hora, coach, lugares ocupados y cupo, y si es extra (tarea 6), si se ajustó a mano o se canceló (cómo y quién; tarea 5). Los huecos (lectura 3) salen solo a quien tiene `clases.abrir`; a los demás ni siquiera les llega la llave. Una coach con «Ver sus clases» solo recibe las suyas, con la misma regla de siempre (`acceso().ver`).

Sin alumnas ni salud: la semana no lee reservas más que para contarlas.

**Files:**
- Create: `src/lib/equipo/semana.ts`
- Test: `tests/equipo-semana.test.ts` (nuevo)

Usa `diasAbiertos` y `veLaAlumna` (tarea 3), `horasPara` (tarea 4), las columnas `extra`, `ajustadaAt`, `cancelledBy` y `cancelOrigen` (tarea 2), `CancelOrigen` (tarea 5) y `huecosDelDia`, `horarioDeAtencion` y `armadoHasta` (tarea 6: lo que el reloj ya creó, `reservas.clases_hasta`; más allá no hay huecos, y sin nada creado, ninguno).

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-semana.test.ts
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { abrirClaseEquipo, abrirDiaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cerrarDia, moverClase } from '@/lib/equipo/clases';
import * as semana from '@/lib/equipo/semana';
import { memoryStorage } from '@/lib/photos/storage';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de leer la semana en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const semanaParaEquipo = red(semana.semanaParaEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(2)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
const LUNES = '2026-11-23';
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];
const TODOS = ['06:00', '07:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00', '21:00'];
const storage = memoryStorage();

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya creó (hoy + `horizonteDias`): los huecos llegan hasta aquí (`armadoHasta`, tarea 6).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  gerencia = await makeEquipo(db, 'duena');
});

/**
 * La semana del 23 nov: el lunes una que ya pasó; el miércoles una terminada y una llena; el jueves la mañana cerrada por
 * Gerencia; el viernes una movida de 9:00 a 10:00; el sábado una extra.
 */
async function armar() {
  const lun = await makeClass(db, studio, '2026-11-23', '08:00');
  const mie8 = await makeClass(db, studio, '2026-11-25', '08:00');
  const mie18 = await makeClass(db, studio, '2026-11-25', '18:00');
  await fillClass(db, mie18, NOW);
  const jue8 = await makeClass(db, studio, '2026-11-26', '08:00');
  const jue18 = await makeClass(db, studio, '2026-11-26', '18:00');
  await cerrarDia(db, gerencia, { date: '2026-11-26', parte: 'manana' }, NOW);
  const vie = await makeClass(db, studio, '2026-11-27', '09:00');
  await moverClase(db, gerencia, { classId: vie, time: '10:00' }, NOW);
  const sab = (await abrirClaseEquipo(db, gerencia, { date: '2026-11-28', time: '18:00', coachId: studio.coachId }, NOW)).classId;
  return { lun, mie8, mie18, jue8, jue18, vie, sab };
}

describe('la semana para Gerencia', () => {
  it('cada día con sus clases: pasadas, terminadas, llenas, cerradas, ajustadas y extra, y sus huecos', async () => {
    const c = await armar();
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.lunes).toBe(LUNES);
    expect(s.vistaHasta).toBe('2026-12-02');
    expect(s.dias.map((d) => d.fecha)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']);
    const [lun, mar, mie, jue, vie, sab] = s.dias;
    expect(lun).toMatchObject({ pasado: true, abierto: false, abreEl: null, abiertoAntes: false, huecos: [] });
    expect(lun.clases).toMatchObject([{ id: c.lun, time: '08:00', status: 'programada', terminada: true }]);
    expect(mar).toMatchObject({ pasado: true, clases: [], huecos: [] });
    // Hoy: sin las horas que ya pasaron y sin la de las 18:00.
    expect(mie).toMatchObject({ pasado: false, abierto: true, abreEl: null, abiertoAntes: false, huecos: ['17:00', '19:00', '20:00', '21:00'] });
    expect(mie.clases).toEqual([
      expect.objectContaining({ id: c.mie8, time: '08:00', durationMinutes: 50, terminada: true, ocupados: 0, cupo: 5, extra: false, ajustada: false, cancelada: null }),
      expect.objectContaining({ id: c.mie18, time: '18:00', terminada: false, ocupados: 5, cupo: 5, coach: expect.objectContaining({ id: studio.coachId, name: 'Gaby' }) }),
    ]);
    // La mañana cerrada: la de las 8:00 dice cómo y quién, y su hora vuelve a ser un hueco.
    expect(jue.clases).toMatchObject([
      { id: c.jue8, status: 'cancelada', cancelada: { origen: 'manana', por: gerencia.name } },
      { id: c.jue18, status: 'programada', cancelada: null },
    ]);
    expect(jue.huecos).toEqual(TODOS.filter((t) => t !== '18:00'));
    expect(vie.clases).toMatchObject([{ id: c.vie, time: '10:00', ajustada: true, extra: false }]);
    expect(sab.clases).toMatchObject([{ id: c.sab, time: '18:00', extra: true, ajustada: false }]);
    // Ni nombres de alumnas ni nada suyo.
    expect(JSON.stringify(s)).not.toMatch(/Llena/);
  });

  it('la semana que sigue: lo que ya ven, cuándo se abre lo demás y lo que se abrió antes', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const s = await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage });
    expect(s.dias.map((d) => [d.fecha, d.pasado, d.abierto, d.abreEl, d.abiertoAntes])).toEqual([
      ['2026-11-30', false, true, null, false],
      ['2026-12-01', false, true, null, false],
      ['2026-12-02', false, true, null, false],
      ['2026-12-03', false, false, '2026-11-26', false],
      ['2026-12-04', false, true, null, true],
      ['2026-12-05', false, false, '2026-11-28', false],
    ]);
    expect(s.dias.every((d) => d.huecos?.length === TODOS.length)).toBe(true);
  });

  it('más allá del último día armado no hay huecos', async () => {
    const s = await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage });
    expect(s.dias.map((d) => d.huecos?.length)).toEqual([10, 10, 10, 0, 0, 0]);
    expect(s.dias[3]).toMatchObject({ fecha: '2026-12-10', abierto: false, abreEl: '2026-12-03' });
  });

  it('el último día armado es lo que el reloj ya creó, no la cuenta de hoy + horizonteDias', async () => {
    // El reloj aún no da su vuelta del día: el 9 todavía no tiene sus clases y no enseña huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-08');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([10, 10, 0, 0, 0, 0]);
    // Se bajó `abreDias` y el reloj ya había creado más: esos días sí enseñan sus huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-11');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([10, 10, 10, 10, 10, 0]);
  });

  it('el cupo cuenta un reformer fuera de uso solo en la clase donde alguien lo tiene', async () => {
    const c = await armar();
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const [, , mie] = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias;
    expect(mie.clases.map((x) => [x.id, x.ocupados, x.cupo])).toEqual([
      [c.mie8, 0, 4],
      [c.mie18, 5, 5],
    ]);
  });

  it('quién canceló: el sistema, una cancelada de antes (sin origen) y Soporte salen sin nombre; sola es «clase»', async () => {
    const porSistema = await makeClass(db, studio, '2026-11-27', '08:00');
    await cancelClass(db, SISTEMA, { classId: porSistema }, NOW);
    const deAntes = await makeClass(db, studio, '2026-11-27', '18:00');
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, deAntes));
    const soporte = await makeMember(db, { support: true });
    const porSoporte = await makeClass(db, studio, '2026-11-27', '20:00');
    await cancelClass(db, { kind: 'equipo', id: soporte.id }, { classId: porSoporte }, NOW);
    const vie = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[4];
    expect(vie.clases.map((x) => x.cancelada)).toEqual([
      { origen: 'clase', por: null },
      { origen: 'clase', por: null },
      { origen: 'clase', por: null },
    ]);
  });
});

describe('el domingo', () => {
  it('sale si ese domingo tiene alguna clase', async () => {
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
    await makeClass(db, studio, '2026-11-29', '10:00');
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', huecos: [] }); // el estudio cierra en domingo
    expect(s.dias[6].clases).toHaveLength(1);
  });

  it('sale si el horario de siempre que le toca a ese domingo trae horas', async () => {
    const [v] = await db.insert(scheduleVersion).values({ weekday: 6, turno: 'manana', desde: '2026-11-30' }).returning({ id: scheduleVersion.id });
    await db.insert(scheduleSlot).values({ versionId: v.id, weekday: 6, startTime: '09:00', coachId: studio.coachId, durationMinutes: 50 });
    expect((await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage })).dias.map((d) => d.fecha).at(-1)).toBe('2026-12-06');
    // La versión empieza después del domingo 29: esa semana no lo trae.
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
  });
});

describe('quién ve qué', () => {
  it('Recepción ve todas las clases, pero sin la llave de los huecos', async () => {
    const c = await armar();
    const s = await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage });
    expect(s.dias.every((d) => !('huecos' in d))).toBe(true);
    expect(s.dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18]);
  });

  it('la coach con «Ver sus clases» solo recibe las suyas; sin ver clases, nada', async () => {
    const c = await armar();
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const deRoss = (
      await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: at('2026-11-25', '19:30'), durationMinutes: 50, coachId: ross.id }).returning({ id: classSession.id })
    )[0].id;
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18, deRoss]);
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const s = await semanaParaEquipo(db, gaby, LUNES, NOW, { storage });
    expect(s.dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18]);
    expect(s.dias.every((d) => !('huecos' in d))).toBe(true);
    const sinVer = await makeEquipo(db, 'coach', { permissions: ['clases.nota'] });
    await expect(semanaParaEquipo(db, sinVer, LUNES, NOW, { storage })).rejects.toThrow(SIN_PERMISO);
  });

  it('una semana que no empieza en lunes o una fecha que no existe', async () => {
    for (const lunes of ['2026-11-24', 'semana', '2026-02-30']) {
      await expect(semanaParaEquipo(db, gerencia, lunes, NOW, { storage })).rejects.toThrow('Revisa la semana.');
    }
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-semana.test.ts`
Expected: FAIL (no existe `@/lib/equipo/semana`).

- [ ] **Paso 3: `semana.ts`**

```ts
// src/lib/equipo/semana.ts
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, user } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { shownName } from '@/lib/audit';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
import { armadoHasta, horarioDeAtencion } from '@/lib/booking/clase-extra';
import type { ClassRow } from '@/lib/booking/core';
import { HOLDING } from '@/lib/booking/decide';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { horasPara } from '@/lib/booking/horario-version';
import { huecosDelDia } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioInstant, studioTime, weekdayOf } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { SIN_PERMISO, acceso, termino, type Equipo } from './acceso';

/*
 * La semana de Clases como la ve el equipo (dibujo del bloque 1; plan de la 2b, tarea 8). Sin alumnas ni salud: de las
 * reservas solo se cuentan los lugares.
 */

export type ClaseDeLaSemana = {
  id: string;
  /** Hora de Cancún, "08:00" (la de ahora, si se movió). */
  time: string;
  durationMinutes: number;
  coach: CoachView;
  /** Lugares tomados (reservas en pie, tomadas o con falta). */
  ocupados: number;
  /** Los reformers en uso, más los fuera de uso que alguien tiene en esta clase (como los lugares del día). */
  cupo: number;
  status: 'programada' | 'cancelada';
  terminada: boolean;
  /** Abierta por Gerencia en un hueco (tarea 6). */
  extra: boolean;
  /** Movida o con otra coach desde Clases: un horario nuevo no la toca (decisión 4). */
  ajustada: boolean;
  /**
   * Solo si se canceló: cómo (`clase` si fue sola o es de antes de guardarse el origen; `dia`, `manana` o `tarde` si fue
   * al cerrar; `horario` si la quitó un horario nuevo) y quién, por su nombre; `null` si fue el sistema o Soporte (en la
   * pantalla, «El estudio»).
   */
  cancelada: { origen: CancelOrigen; por: string | null } | null;
};

export type DiaDeLaSemana = {
  fecha: string;
  /** Ya pasó (antes de hoy). */
  pasado: boolean;
  /** Las alumnas ya lo ven (su semana o abierto antes). */
  abierto: boolean;
  /** Si aún no lo ven: el día en que se abre solo («Se abre el …»). */
  abreEl: string | null;
  /** Lo ven porque Gerencia lo abrió antes («Abrir ya»). */
  abiertoAntes: boolean;
  /** Las clases que esta persona puede ver, por hora (también las canceladas). */
  clases: ClaseDeLaSemana[];
  /**
   * Solo con `clases.abrir` (si no, la llave no viene): las horas en punto en que cabe abrir una clase (lectura 3), de
   * ahora en adelante. Vacío si el día ya pasó, si está más allá del último día armado o si el estudio cierra.
   */
  huecos?: string[];
};

export type SemanaEquipo = {
  lunes: string;
  /** El último día que las alumnas ven solas: hoy + `abreDias` («Las alumnas ven hasta el …»). */
  vistaHasta: string;
  /** De lunes a sábado; el domingo solo si tiene alguna clase o si el horario de siempre de ese domingo trae horas. */
  dias: DiaDeLaSemana[];
};

/**
 * La semana que empieza ese lunes. Pide ver clases («Ver todas las clases» o «Ver sus clases»); quien solo ve las suyas
 * recibe solo esas (`acceso().ver`). Los huecos, solo con `clases.abrir`.
 */
export async function semanaParaEquipo(
  db: DbOrTx,
  e: Equipo,
  lunes: string,
  now: Date,
  opts: { storage?: Pick<PhotoStorage, 'url'> } = {},
): Promise<SemanaEquipo> {
  if (!e.permissions.has('clases.ver_todas') && !e.permissions.has('clases.ver_propias')) throw new UserFacingError(SIN_PERMISO);
  if (!isRealDate(lunes) || weekdayOf(lunes) !== 0) throw new UserFacingError('Revisa la semana.');
  const today = studioDate(now);
  const domingo = addDays(lunes, 6);
  const rules = await getBookingRules(db);
  const abiertos = await diasAbiertos(db, today);
  const vistaHasta = addDays(today, rules.abreDias);
  const filas = await db
    .select()
    .from(classSession)
    .where(and(gte(classSession.localDate, lunes), lte(classSession.localDate, domingo)))
    .orderBy(asc(classSession.startsAt));
  const conDomingo = filas.some((c) => c.localDate === domingo) || ((await horasPara(db, domingo, domingo)).get(domingo)?.length ?? 0) > 0;
  const fechas = Array.from({ length: conDomingo ? 7 : 6 }, (_, i) => addDays(lunes, i));
  const visibles = filas.filter((c) => acceso(e, c, now, rules).ver);
  const ids = visibles.map((c) => c.id);
  const coaches = new Map((await coachViews(db, visibles.map((c) => c.coachId), opts.storage)).map((c) => [c.id, c]));
  const reservas =
    ids.length > 0
      ? await db
          .select({ classId: booking.classId, reformerId: booking.reformerId })
          .from(booking)
          .where(and(inArray(booking.classId, ids), inArray(booking.status, HOLDING)))
      : [];
  const enUso = new Set((await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true))).map((r) => r.id));
  // Quién canceló, con el nombre como lo ve el estudio (`shownName`: el de Soporte no sale).
  const porIds = [...new Set(visibles.map((c) => c.cancelledBy).filter((id): id is string => id !== null))];
  const nombres = new Map(
    porIds.length > 0 ? (await db.select({ id: user.id, name: shownName }).from(user).where(inArray(user.id, porIds))).map((u) => [u.id, u.name]) : [],
  );
  const conHuecos = e.permissions.has('clases.abrir');
  const atencion = conHuecos ? await horarioDeAtencion(db) : null;
  const minutos = conHuecos ? (await loadEstudio(db, now)).minutos : 0;
  // Lo que el reloj ya creó (`reservas.clases_hasta`, revisión del plan P1-I2): más allá, las horas de siempre aún no tienen
  // sus clases y no serían huecos de verdad. Sin nada creado (`null`), ningún día tiene huecos.
  const hasta = conHuecos ? await armadoHasta(db) : null;

  const clase = (c: ClassRow): ClaseDeLaSemana => {
    const suyas = reservas.filter((r) => r.classId === c.id);
    const fueraDeUso = new Set(suyas.map((r) => r.reformerId).filter((id) => !enUso.has(id)));
    return {
      id: c.id,
      time: studioTime(c.startsAt),
      durationMinutes: c.durationMinutes,
      coach: coaches.get(c.coachId)!,
      ocupados: suyas.length,
      cupo: enUso.size + fueraDeUso.size,
      status: c.status as ClaseDeLaSemana['status'],
      terminada: termino(c, now),
      extra: c.extra,
      ajustada: c.ajustadaAt !== null,
      cancelada:
        c.status === 'cancelada'
          ? { origen: (c.cancelOrigen ?? 'clase') as CancelOrigen, por: c.cancelledBy ? (nombres.get(c.cancelledBy) ?? null) : null }
          : null,
    };
  };

  const dias = fechas.map((fecha): DiaDeLaSemana => {
    const pasado = fecha < today;
    const abierto = !pasado && veLaAlumna(fecha, today, rules, abiertos);
    const dia: DiaDeLaSemana = {
      fecha,
      pasado,
      abierto,
      abreEl: pasado || abierto ? null : addDays(fecha, -rules.abreDias),
      abiertoAntes: !pasado && fecha > vistaHasta && abiertos.has(fecha),
      clases: visibles.filter((c) => c.localDate === fecha).map(clase),
    };
    if (atencion) {
      // Un solo salón: las clases en pie de todas las coaches ocupan su hora, aunque esta persona no las vea.
      const enPie = filas.filter((c) => c.localDate === fecha && c.status === 'programada');
      dia.huecos =
        pasado || hasta === null || fecha > hasta
          ? []
          : huecosDelDia(atencion[weekdayOf(fecha)], enPie, fecha, minutos).filter((t) => studioInstant(fecha, t).getTime() > now.getTime());
    }
    return dia;
  });
  return { lunes, vistaHasta, dias };
}
```

- [ ] **Paso 4: Correr las pruebas**

Run: `P test tests/equipo-semana.test.ts tests/equipo-abrir-dias.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-cerrar-reabrir.test.ts tests/equipo-dia`
Expected: PASS.

- [ ] **Paso 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/semana.ts tests/equipo-semana.test.ts
git commit -m "Panel: la semana de Clases para el equipo (días que ven las alumnas, cuándo se abren, clases extra, ajustadas y cerradas con quién y cómo, y los huecos solo para quien abre clases)"
```

---

### Tarea 6b: Abrir una clase a cualquier hora en punto y los huecos de siempre

Bloque 6 (D-50; «Cambios del bloque 6» del encabezado). Corrige lo ya hecho en las tareas 6 y 8, **partiendo del código de hoy** (punta `ac2a93e`): `abrirClase` acepta cualquier hora en punto de 6:00 AM a 9:00 PM sin mirar el horario de atención; los huecos son las horas de siempre; la semana dice cuántas faltaron; y una lectura corta del día da lo que pide el cuadro «Abrir una clase» (computadora y celular). Se quedan las decisiones del usuario de la 1.8: el domingo sale en la semana a quien tiene `clases.abrir` si ese día el estudio atiende, y los huecos de hoy y `abrirClase` solo en horas que aún se pueden reservar (después de ahora + `cierraMinutos`).

**Depende de:** las tareas 6 y 8 (hechas). **La necesitan:** 15 y 16. **Puede ir a la vez que** 9 a 14: no comparten archivos.

**Files:**
- Modify: `src/lib/booking/huecos.ts` (se reescribe: horas para abrir, `chocaEnElDia`, `horasDeSiempre`, `huecosDelDia` sin el horario de atención; se quita `cabeEnAtencion`)
- Modify: `src/lib/booking/clase-extra.ts` (`abrirClase` sin el horario de atención; `FUERA_DE_HORA`; `alguienAbrio`)
- Modify: `src/lib/equipo/semana.ts` (huecos de siempre; `faltaron`)
- Create: `src/lib/equipo/cuadro-abrir.ts`
- Test: `tests/booking-huecos.test.ts` (se reescribe), `tests/equipo-abrir-clase.test.ts` (cuatro casos), `tests/equipo-semana.test.ts` (el horario de siempre de prueba, los huecos y las faltas), `tests/equipo-cuadro-abrir.test.ts` (nuevo)

- [ ] **Paso 1: Las pruebas puras.** `tests/booking-huecos.test.ts` queda:

```ts
import { describe, expect, it } from 'vitest';
import { FUERA_DE_HORA, HORAS_PARA_ABRIR, chocaEnElDia, esHoraParaAbrir, horasDeSiempre, huecosDelDia } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';

const DIA = '2026-11-27';
/** Las horas de siempre de prueba: dos en la mañana y tres en la tarde. */
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
const clase = (time: string, durationMinutes = 50) => ({ startsAt: studioInstant(DIA, time), durationMinutes });

describe('las horas para abrir una clase (D-50)', () => {
  it('en punto, de 6:00 AM a 9:00 PM', () => {
    expect(HORAS_PARA_ABRIR).toEqual(['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
    for (const t of ['06:00', '13:00', '21:00']) expect(esHoraParaAbrir(t)).toBe(true);
    for (const t of ['05:00', '22:00', '18:30', '6:00', '']) expect(esHoraParaAbrir(t)).toBe(false);
    expect(FUERA_DE_HORA).toBe('Elige una hora en punto de 6:00 AM a 9:00 PM.');
  });
});

describe('chocaEnElDia', () => {
  it('se encima si las dos clases comparten algún minuto; acabar justo cuando la otra empieza no choca', () => {
    expect(chocaEnElDia([clase('18:30')], DIA, '18:00', 50)).toBe(true);
    expect(chocaEnElDia([clase('18:30')], DIA, '19:00', 50)).toBe(true);
    expect(chocaEnElDia([clase('07:10')], DIA, '08:00', 50)).toBe(false);
    expect(chocaEnElDia([clase('19:00')], DIA, '18:00', 60)).toBe(false);
    expect(chocaEnElDia([clase('19:00')], DIA, '18:00', 61)).toBe(true);
    expect(chocaEnElDia([], DIA, '18:00', 50)).toBe(false);
  });
});

describe('horasDeSiempre (lectura 3)', () => {
  const semana = new Map([
    ['2026-11-23', [{ startTime: '18:00' }, { startTime: '08:00' }]],
    ['2026-11-24', [{ startTime: '09:00' }, { startTime: '18:00' }]],
    ['2026-11-29', []],
  ]);
  it('las de su día; si ese día no trae ninguna, las de toda la semana, sin repetir y en orden', () => {
    expect(horasDeSiempre(semana, '2026-11-24')).toEqual(['09:00', '18:00']);
    expect(horasDeSiempre(semana, '2026-11-23')).toEqual(['08:00', '18:00']);
    expect(horasDeSiempre(semana, '2026-11-29')).toEqual(['08:00', '09:00', '18:00']);
    expect(horasDeSiempre(new Map(), '2026-11-29')).toEqual([]);
  });
});

describe('huecosDelDia', () => {
  it('sin clases: todas las horas de siempre', () => {
    expect(huecosDelDia(SIEMPRE, [], DIA, 50)).toEqual(SIEMPRE);
  });

  it('quita las que ya tienen clase o se encimarían con una (un solo salón)', () => {
    // 18:30 a 19:20 tapa las 18:00 (hasta las 18:50) y las 19:00.
    expect(huecosDelDia(SIEMPRE, [clase('08:00'), clase('18:30')], DIA, 50)).toEqual(['09:00', '20:00']);
    // Una que acaba justo a las 8:00 deja libre las 8:00.
    expect(huecosDelDia(SIEMPRE, [clase('07:10')], DIA, 50)).toEqual(SIEMPRE);
  });

  it('con otra duración cambia lo que se encima', () => {
    // De 90 minutos, la de las 18:00 acabaría a las 19:30 y se encimaría con la de las 19:00.
    expect(huecosDelDia(SIEMPRE, [clase('19:00')], DIA, 90)).toEqual(['08:00', '09:00', '20:00']);
  });

  it('una hora de siempre que no es en punto o cae fuera de 6:00 AM a 9:00 PM no es hueco: ahí no se abre', () => {
    expect(huecosDelDia(['05:00', '07:30', '08:00', '21:00', '22:00'], [], DIA, 50)).toEqual(['08:00', '21:00']);
  });
});
```

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `P test tests/booking-huecos.test.ts`
Expected: FAIL (`HORAS_PARA_ABRIR`, `chocaEnElDia` y `horasDeSiempre` no existen; `huecosDelDia` recibe otra cosa).

- [ ] **Paso 3: `src/lib/booking/huecos.ts`** queda:

```ts
import { timeOf } from '@/lib/settings/hours';
import { studioInstant } from './time';

/*
 * Las horas de abrir una clase y los huecos de un día (spec del panel, sección 6.2 y lectura 3; D-50, bloque 6). Una clase
 * se abre a cualquier hora en punto de 6:00 AM a 9:00 PM: el horario de siempre es una ayuda, no un límite, y el horario
 * de atención del estudio (Estudio) ya no cuenta aquí. Un hueco es una hora de siempre de ese día en que no hay clase.
 * Funciones puras: quien llama lee las clases en pie, las horas de siempre y la duración.
 */

const MIN = 60_000;
export const FUERA_DE_HORA = 'Elige una hora en punto de 6:00 AM a 9:00 PM.';
/** Las horas en que se abre una clase, en orden: "06:00" … "21:00" (la última empieza a las 9:00 PM). */
export const HORAS_PARA_ABRIR: readonly string[] = Object.freeze(Array.from({ length: 16 }, (_, i) => timeOf((6 + i) * 60)));
export const esHoraParaAbrir = (time: string): boolean => HORAS_PARA_ABRIR.includes(time);

type EnPie = { startsAt: Date; durationMinutes: number };

/** Si una clase de `duracion` minutos que empieza a `time` de `date` se encima con alguna de `clases` (un solo salón). */
export function chocaEnElDia(clases: readonly EnPie[], date: string, time: string, duracion: number): boolean {
  const inicio = studioInstant(date, time).getTime();
  const fin = inicio + duracion * MIN;
  return clases.some((c) => c.startsAt.getTime() < fin && c.startsAt.getTime() + c.durationMinutes * MIN > inicio);
}

/**
 * Las horas de siempre de `fecha` (lectura 3): las que el horario de siempre vigente le da a esa fecha; si no le da
 * ninguna (el domingo, o un día sin turnos), las de toda la semana que trae `porFecha` (lo que da `horasPara` de lunes a
 * domingo). Sin repetir y en orden.
 */
export function horasDeSiempre(porFecha: ReadonlyMap<string, readonly { startTime: string }[]>, fecha: string): string[] {
  const propias = porFecha.get(fecha) ?? [];
  const de = propias.length > 0 ? propias : [...porFecha.values()].flat();
  return [...new Set(de.map((h) => h.startTime))].sort();
}

/**
 * Los huecos: de las horas de siempre (`horasDeSiempre`), las que son hora para abrir y en las que una clase de `duracion`
 * minutos no se encima con ninguna de `clases` (las en pie de ese día, de todas las coaches; una cancelada deja su hora
 * libre). En orden. No quita las horas que ya pasaron o ya no se reservan: eso lo hace quien llama, con su `now`.
 */
export function huecosDelDia(deSiempre: readonly string[], clases: readonly EnPie[], date: string, duracion: number): string[] {
  return deSiempre.filter((t) => esHoraParaAbrir(t) && !chocaEnElDia(clases, date, t, duracion));
}
```

- [ ] **Paso 4: Correrlas**

Run: `P test tests/booking-huecos.test.ts`
Expected: PASS. (`tsc` aún falla en `clase-extra.ts` y `semana.ts`, que usan lo de antes: los pasos que siguen lo arreglan.)

- [ ] **Paso 5: Las pruebas de abrir una clase.** En `tests/equipo-abrir-clase.test.ts`:

Sumar el import:

```ts
import { FUERA_DE_HORA } from '@/lib/booking/huecos';
```

Cambiar el caso `'con otra duración, de 30 a 120 minutos, y tiene que caber antes de que cierre'` por:

```ts
  it('con otra duración, de 30 a 120 minutos; el horario de atención ya no la limita (D-50)', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId, durationMinutes: 90 }, NOW);
    expect((await clase(classId)).durationMinutes).toBe(90);
    for (const durationMinutes of [25, 121, 45.5]) {
      await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId, durationMinutes }, NOW)).rejects.toThrow('La clase dura de 30 a 120 minutos.');
    }
    // A las 9:00 PM con 120 minutos acaba a las 11:00 PM, después de que el estudio cierra (10:00 PM): se abre igual.
    await expect(abrirClaseEquipo(db, gerencia, { date: '2026-11-28', time: '21:00', coachId: studio.coachId, durationMinutes: 120 }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });
```

Cambiar el caso `'fuera del horario de atención, en domingo cerrado, en una hora que ya pasó o más allá de las clases armadas, no'` por:

```ts
  it('a cualquier hora en punto de 6:00 AM a 9:00 PM, también fuera del horario de atención y en domingo; a otra hora, en una que ya pasó o más allá de lo armado, no', async () => {
    const pide = (date: string, time: string) => abrirClaseEquipo(db, gerencia, { date, time, coachId: studio.coachId }, NOW);
    // El estudio atiende de 6 a 11 y de 5 a 10: a las 12:00 también se abre (el horario de siempre es una ayuda, no un límite).
    for (const time of ['06:00', '12:00', '21:00']) await expect(pide(VIERNES, time)).resolves.toMatchObject({ classId: expect.any(String) });
    // El domingo el estudio no atiende: Gerencia abre igual (se quitó «Ese día el estudio está cerrado.»).
    await expect(pide('2026-11-29', '18:00')).resolves.toMatchObject({ classId: expect.any(String) });
    for (const time of ['05:00', '22:00', '23:00', '18:30', '10:15']) {
      await expect(pide(VIERNES, time)).rejects.toMatchObject({ message: FUERA_DE_HORA, field: 'time' });
    }
    await expect(pide('2026-11-25', '09:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-11-24', '18:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-12-10', '08:00')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(pide('2026-02-30', '08:00')).rejects.toThrow('Revisa la fecha.');
    await expect(pide(VIERNES, '8pm')).rejects.toThrow('Revisa la hora.');
    await expect(pide(VIERNES, '24:00')).rejects.toThrow('Revisa la hora.');
    // El último día armado sí se puede.
    await expect(pide('2026-12-09', '08:00')).resolves.toMatchObject({ classId: expect.any(String) });
    expect((await db.select().from(classSession)).length).toBe(5);
  });
```

En el caso `'el último día armado es lo que el reloj ya creó, no hoy + horizonteDias (revisión del plan, P1-I2)'`, la hora pasa de `'08:30'` (ya no es en punto) a `'09:00'`, y el comentario queda: «El reloj solo llegó al 5 dic: el 7 aún no tiene la clase de siempre de las 9:00, y una extra a las 9:00 chocaría con ella cuando el reloj la creara.».

Cambiar el caso `'no se encima con otra clase en pie, la coach no da dos a la vez y tiene que ser instructora'` por:

```ts
  it('no se encima con otra clase en pie («Alguien acaba de abrir…»), la coach no da dos a la vez y tiene que ser instructora', async () => {
    // De 5:30 a 6:20 PM (una movida, por ejemplo): tapa las 5:00 PM y las 6:00 PM.
    await makeClass(db, studio, VIERNES, '17:30');
    const mary = await otraCoach('Mary Tere');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: mary }, NOW)).rejects.toMatchObject({
      message: 'Alguien acaba de abrir una clase a las 6:00 PM. Elige otra hora.',
      field: 'time',
    });
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '17:00', coachId: mary }, NOW)).rejects.toThrow('Alguien acaba de abrir una clase a las 5:00 PM. Elige otra hora.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: studio.coachId }, NOW)).rejects.toThrow('Gaby ya da otra clase a esa hora.');
    const lu = await otraCoach('Lu Pérez', 'fundadora');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: lu }, NOW)).rejects.toThrow('Lu Pérez no da clases: elige a una coach.');
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, mary));
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: mary }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: 'no-es-uuid' }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    // Donde la cancelada estaba, sí: una cancelada no ocupa su hora.
    const cancelada = await makeClass(db, studio, VIERNES, '08:00');
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });
```

Los demás casos del archivo no cambian (usan horas en punto dentro del rango).

- [ ] **Paso 6: Correrlas y ver que fallan**

Run: `P test tests/equipo-abrir-clase.test.ts`
Expected: FAIL (a las 12:00, en domingo y con 120 minutos a las 9:00 PM aún dice que no cabe; los mensajes nuevos no existen).

- [ ] **Paso 7: `src/lib/booking/clase-extra.ts`.** Cambia solo lo de arriba de `abrirClase` y su cuerpo; `deshacerClaseExtra` queda igual. Los imports quedan:

```ts
import { and, eq, isNull } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, setting, teamMember, waitlistEntry } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { avisarCoach, cuentaDeCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { closeNotifications } from '@/lib/notifications/service';
import { readWeek, type Semana } from '@/lib/settings/hours';
import { readState } from '@/lib/system-state';
import { isUuid } from '@/lib/validation';
import { HORA, UNA_POR_HORA, candadoDelDia, seEncima } from './class-move';
import { coachShortName } from './coach-name';
import { actorId, assertStudio, inBookingTx, lockClass, pgConstraint, type ClassRow, type StudioActor } from './core';
import { reservaCerrada } from './decide';
import { FUERA_DE_HORA, esHoraParaAbrir } from './huecos';
import { getBookingRules, type BookingRules } from './rules';
import { dayMonth, isRealDate, laHora, studioInstant } from './time';
```

El comentario de arriba del archivo cambia su primera frase a: «Abrir una clase fuera del horario de siempre, a cualquier hora en punto de 6:00 AM a 9:00 PM (plan de la 2b, decisión 7 con el bloque 6; spec del panel, sección 6.2).». Se borran `hora` y `abreEnTexto` (ya no se usan). El comentario de `horarioDeAtencion` suma al final: «Ya no limita abrir una clase (D-50): solo decide si el domingo sale en la semana a quien abre clases (`semana.ts`).». Después de `aunSinClases` va:

```ts
/**
 * «Alguien acaba de abrir una clase a las 8:00 PM. Elige otra hora.» A esa hora ya hay una clase en pie que se encimaría:
 * otra persona la abrió mientras se veía el cuadro (o llegaron juntas y el índice de una por hora frenó a una). Va con el
 * campo `time`, para que la pantalla tache esa hora (spec del panel, sección 6.2).
 */
export const alguienAbrio = (time: string) => `Alguien acaba de abrir una clase a ${laHora(time)}. Elige otra hora.`;
```

y `abrirClase` queda:

```ts
/**
 * Abre una clase `extra` en ese día y hora, con esa coach. La hora: en punto, de 6:00 AM a 9:00 PM (D-50; el horario de
 * atención no cuenta), que aún se pueda reservar (`cierraMinutos`) y que no se encime con otra clase en pie; la coach,
 * instructora y sin otra clase a esa hora. La duración, la más común del horario (`loadEstudio`) o la que se mande (30 a
 * 120). Solo hasta el último día armado (`armadoHasta`). Si las alumnas ya ven ese día, se reserva desde ese momento. A la
 * coach no se le avisa aquí: el reloj le avisa a los 5 minutos (`avisarExtras`); si quien abre es la cuenta de esa misma
 * coach, `aviso_coach_at` ya sale puesto. `alGuardar` corre al final, en la misma transacción y con la clase ya creada:
 * ahí el panel escribe la bitácora. Si falla, no se abre.
 */
export async function abrirClase(
  db: Db,
  actor: StudioActor,
  input: { date: string; time: string; coachId: string; durationMinutes?: number },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ classId: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  if (!esHoraParaAbrir(input.time)) throw new UserFacingError(FUERA_DE_HORA, 'time');
  const pedida = input.durationMinutes;
  if (pedida !== undefined && (!Number.isInteger(pedida) || pedida < DURACION_MIN || pedida > DURACION_MAX)) {
    throw new UserFacingError(`La clase dura de ${DURACION_MIN} a ${DURACION_MAX} minutos.`, 'durationMinutes');
  }
  const inicio = studioInstant(input.date, input.time);
  if (inicio.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  try {
    return await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, input.date);
      const hasta = await armadoHasta(tx);
      if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
      // Solo una hora que aún se puede reservar (como los huecos de la semana y el cuadro de abrir).
      const rules = await getBookingRules(tx);
      if (reservaCerrada(inicio, now, rules)) throw new UserFacingError(yaNoSeReserva(rules));
      const duracion = pedida ?? (await loadEstudio(tx, now)).minutos;
      // Solo fichas de instructora que siguen en el equipo (como «Cambiar la coach de un día»).
      const [coach] = isUuid(input.coachId)
        ? await tx
            .select({ id: teamMember.id, name: teamMember.name, kind: teamMember.kind })
            .from(teamMember)
            .where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt)))
        : [];
      if (!coach) throw new UserFacingError('No encontramos a esa coach.');
      if (coach.kind !== 'instructora') throw new UserFacingError(`${coachShortName(coach.name)} no da clases: elige a una coach.`);
      const fin = new Date(inicio.getTime() + duracion * MIN);
      // Primero lo de la coach (dice más que «alguien acaba de abrir…» cuando la que choca es suya).
      if (await seEncima(tx, inicio, fin, { coachId: coach.id })) throw new UserFacingError(`${coachShortName(coach.name)} ya da otra clase a esa hora.`);
      if (await seEncima(tx, inicio, fin)) throw new UserFacingError(alguienAbrio(input.time), 'time');
      // El aviso a la coach queda pendiente (lo manda el reloj a los 5 minutos de `createdAt`, decisión 16), salvo que la
      // abra ella misma: entonces ya lo sabe y se marca como avisada.
      const quien = actorId(actor);
      const laAbreSuCoach = quien !== null && quien === (await cuentaDeCoach(tx, coach.id));
      const [cls] = await tx
        .insert(classSession)
        .values({ localDate: input.date, startsAt: inicio, durationMinutes: duracion, coachId: coach.id, extra: true, createdAt: now, avisoCoachAt: laAbreSuCoach ? now : null })
        .returning();
      await alGuardar?.(tx, cls);
      return { classId: cls.id };
    });
  } catch (err) {
    // Otra cosa creó una clase a esa misma hora a la vez (otra persona, el reloj, el horario): el índice de una por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(alguienAbrio(input.time), 'time');
    throw err;
  }
}
```

- [ ] **Paso 8: Correrlas**

Run: `P test tests/equipo-abrir-clase.test.ts tests/booking-huecos.test.ts`
Expected: PASS.

- [ ] **Paso 9: Las pruebas de la semana.** En `tests/equipo-semana.test.ts`:
  - imports: sumar `booking` al de `@/db/schema` y `makeSlots` al de `./helpers/booking`;
  - cambiar `const TODOS = [...]` por:

```ts
/** El horario de siempre de prueba, de lunes a sábado con Gaby (lo carga `beforeEach`): los huecos salen de aquí (lectura 3). */
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
```

  - en `beforeEach`, después de `writeState(…)`:

```ts
  await makeSlots(db, [0, 1, 2, 3, 4, 5].flatMap((weekday) => SIEMPRE.map((startTime) => ({ weekday, startTime, coachId: studio.coachId }))));
```

  - y todo lo que va de `describe('la semana para Gerencia'` hasta antes de `describe('quién ve qué'` queda:

```ts
describe('la semana para Gerencia', () => {
  it('cada día con sus clases: pasadas, terminadas, llenas, cerradas, ajustadas y extra, y sus huecos', async () => {
    const c = await armar();
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.lunes).toBe(LUNES);
    expect(s.vistaHasta).toBe('2026-12-02');
    expect(s.dias.map((d) => d.fecha)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']);
    const [lun, mar, mie, jue, vie, sab] = s.dias;
    expect(lun).toMatchObject({ pasado: true, abierto: false, abreEl: null, abiertoAntes: false, huecos: [] });
    expect(lun.clases).toMatchObject([{ id: c.lun, time: '08:00', status: 'programada', terminada: true }]);
    expect(mar).toMatchObject({ pasado: true, clases: [], huecos: [] });
    // Hoy: de las horas de siempre, sin las que ya pasaron y sin la de las 18:00, que tiene clase.
    expect(mie).toMatchObject({ pasado: false, abierto: true, abreEl: null, abiertoAntes: false, huecos: ['19:00', '20:00'] });
    expect(mie.clases).toEqual([
      expect.objectContaining({ id: c.mie8, time: '08:00', durationMinutes: 50, terminada: true, ocupados: 0, faltaron: 0, cupo: 5, extra: false, ajustada: false, cancelada: null }),
      expect.objectContaining({ id: c.mie18, time: '18:00', terminada: false, ocupados: 5, faltaron: null, cupo: 5, coach: expect.objectContaining({ id: studio.coachId, name: 'Gaby' }) }),
    ]);
    // La mañana cerrada: la de las 8:00 dice cómo y quién, y su hora vuelve a ser un hueco.
    expect(jue.clases).toMatchObject([
      { id: c.jue8, status: 'cancelada', cancelada: { origen: 'manana', por: gerencia.name } },
      { id: c.jue18, status: 'programada', cancelada: null },
    ]);
    expect(jue.huecos).toEqual(SIEMPRE.filter((t) => t !== '18:00'));
    expect(vie.clases).toMatchObject([{ id: c.vie, time: '10:00', ajustada: true, extra: false }]);
    expect(sab.clases).toMatchObject([{ id: c.sab, time: '18:00', extra: true, ajustada: false }]);
    // Ni nombres de alumnas ni nada suyo.
    expect(JSON.stringify(s)).not.toMatch(/Llena/);
  });

  it('una clase que ya terminó dice cuántas faltaron (marcadas o ya cerradas por el reloj); a una que no ha terminado, nada', async () => {
    const lun = await makeClass(db, studio, '2026-11-23', '08:00');
    const llena = await fillClass(db, lun, at('2026-11-22', '10:00'));
    // La 1 faltó y el reloj ya la cerró; la 2, marcada «Faltó» sin cerrar; la 3 llegó; las otras dos, sin marcar.
    await db.update(booking).set({ status: 'falta', attendance: 'falta' }).where(eq(booking.id, llena[0].bookingId));
    await db.update(booking).set({ attendance: 'falta' }).where(eq(booking.id, llena[1].bookingId));
    await db.update(booking).set({ status: 'tomada', attendance: 'llego' }).where(eq(booking.id, llena[2].bookingId));
    const mie18 = await makeClass(db, studio, '2026-11-25', '18:00');
    const dias = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias;
    // Llegaron 3 de 5 (las reservas menos las faltas, decisión 10 de la spec): la pantalla resta.
    expect(dias[0].clases).toMatchObject([{ id: lun, terminada: true, ocupados: 5, faltaron: 2 }]);
    expect(dias[2].clases).toMatchObject([{ id: mie18, terminada: false, faltaron: null }]);
    // Recepción también la ve: es de la clase, no de una alumna.
    expect((await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage })).dias[0].clases[0]).toMatchObject({ faltaron: 2 });
  });

  it('la semana que sigue: lo que ya ven, cuándo se abre lo demás y lo que se abrió antes', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const s = await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage });
    expect(s.dias.map((d) => [d.fecha, d.pasado, d.abierto, d.abreEl, d.abiertoAntes])).toEqual([
      ['2026-11-30', false, true, null, false],
      ['2026-12-01', false, true, null, false],
      ['2026-12-02', false, true, null, false],
      ['2026-12-03', false, false, '2026-11-26', false],
      ['2026-12-04', false, true, null, true],
      ['2026-12-05', false, false, '2026-11-28', false],
    ]);
    expect(s.dias.every((d) => d.huecos?.length === SIEMPRE.length)).toBe(true);
  });

  it('más allá del último día armado no hay huecos', async () => {
    const s = await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage });
    expect(s.dias.map((d) => d.huecos?.length)).toEqual([5, 5, 5, 0, 0, 0]);
    expect(s.dias[3]).toMatchObject({ fecha: '2026-12-10', abierto: false, abreEl: '2026-12-03' });
  });

  it('el último día armado es lo que el reloj ya creó, no la cuenta de hoy + horizonteDias', async () => {
    // El reloj aún no da su vuelta del día: el 9 todavía no tiene sus clases y no enseña huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-08');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([5, 5, 0, 0, 0, 0]);
    // Se bajó `abreDias` y el reloj ya había creado más: esos días sí enseñan sus huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-11');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([5, 5, 5, 5, 5, 0]);
  });

  it('el cupo cuenta un reformer fuera de uso solo en la clase donde alguien lo tiene', async () => {
    const c = await armar();
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const [, , mie] = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias;
    expect(mie.clases.map((x) => [x.id, x.ocupados, x.cupo])).toEqual([
      [c.mie8, 0, 4],
      [c.mie18, 5, 5],
    ]);
  });

  it('quién canceló: el sistema, una cancelada de antes (sin origen) y Soporte salen sin nombre; sola es «clase»', async () => {
    const porSistema = await makeClass(db, studio, '2026-11-27', '08:00');
    await cancelClass(db, SISTEMA, { classId: porSistema }, NOW);
    const deAntes = await makeClass(db, studio, '2026-11-27', '18:00');
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, deAntes));
    const soporte = await makeMember(db, { support: true });
    const porSoporte = await makeClass(db, studio, '2026-11-27', '20:00');
    await cancelClass(db, { kind: 'equipo', id: soporte.id }, { classId: porSoporte }, NOW);
    const vie = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[4];
    expect(vie.clases.map((x) => [x.cancelada, x.faltaron])).toEqual([
      [{ origen: 'clase', por: null }, null],
      [{ origen: 'clase', por: null }, null],
      [{ origen: 'clase', por: null }, null],
    ]);
  });
});

describe('los huecos (las horas de siempre sin clase, lectura 3)', () => {
  it('de hoy, solo los que aún se pueden reservar: después de ahora más cierraMinutos (decisión del usuario, 2026-12-08)', async () => {
    const mie = async (now: Date) => (await semanaParaEquipo(db, gerencia, LUNES, now, { storage })).dias[2].huecos;
    expect(await mie(at('2026-11-25', '17:30'))).toEqual(['18:00', '19:00', '20:00']);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(await mie(at('2026-11-25', '17:30'))).toEqual(['19:00', '20:00']);
    // Justo en el corte ya cierra (como `reservaCerrada`); un minuto antes, no.
    expect(await mie(at('2026-11-25', '17:00'))).toEqual(['19:00', '20:00']);
    expect(await mie(at('2026-11-25', '16:59'))).toEqual(['18:00', '19:00', '20:00']);
    // Los días que siguen no cambian.
    expect((await semanaParaEquipo(db, gerencia, LUNES, at('2026-11-25', '17:30'), { storage })).dias[3].huecos).toEqual(SIEMPRE);
  });

  it('«hoy» es el día de Cancún: a las 19:30 del miércoles (ya jueves en UTC) los huecos de hoy son los de después de ahora', async () => {
    const noche = at('2026-11-25', '19:30'); // 00:30 UTC del 26: en UTC ya sería jueves
    const dias = (await semanaParaEquipo(db, gerencia, LUNES, noche, { storage })).dias;
    expect(dias[2].huecos).toEqual(['20:00']); // con la fecha de UTC el miércoles sería «pasado» y saldría sin huecos
    expect(dias[3].huecos).toEqual(SIEMPRE); // el jueves aún no es hoy: sale completo
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const cierra = (await semanaParaEquipo(db, gerencia, LUNES, noche, { storage })).dias;
    expect(cierra[2].huecos).toEqual([]); // las 20:00 ya cierran (19:30 + 60 min)
    expect(cierra[3].huecos).toEqual(SIEMPRE);
  });

  it('una clase a las 19:30 tapa dos horas, y quien abre con «Ver sus clases» cuenta también las que no ve', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: at('2026-11-25', '19:30'), durationMinutes: 50, coachId: ross.id });
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[2].huecos).toEqual(['18:00']);
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.abrir'] });
    const mie = (await semanaParaEquipo(db, gaby, LUNES, NOW, { storage })).dias[2];
    expect(mie.clases).toEqual([]);
    expect(mie.huecos).toEqual(['18:00']);
  });

  it('el horario de atención ya no cuenta: un día en que el estudio no atiende enseña sus horas de siempre', async () => {
    await db.update(setting).set({ value: { renglones: rowsFromWeek([[], ...ATENCION.slice(1)] as Semana) } }).where(eq(setting.key, 'horario'));
    expect((await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage })).dias[0].huecos).toEqual(SIEMPRE);
  });
});

describe('el domingo', () => {
  it('sale si ese domingo tiene alguna clase; sin horas de siempre ese día, sus huecos son las de toda la semana', async () => {
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
    await makeClass(db, studio, '2026-11-29', '10:00');
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    // El estudio no atiende el domingo, pero eso ya no limita (D-50); la clase de las 10:00 no tapa ninguna de siempre.
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', huecos: SIEMPRE });
    expect(s.dias[6].clases).toHaveLength(1);
  });

  it('a quien abre clases le sale si ese domingo el estudio atiende, aunque no tenga clases ni horario de siempre', async () => {
    await db.update(setting).set({ value: { renglones: rowsFromWeek([...ATENCION.slice(0, 6), [['09:00', '13:00']]] as Semana) } }).where(eq(setting.key, 'horario'));
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', clases: [], huecos: SIEMPRE });
    // A los demás, como siempre: sin clases ni horario de siempre, no sale.
    expect((await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage })).dias).toHaveLength(6);
  });

  it('sale si el horario de siempre que le toca a ese domingo trae horas, y entonces sus huecos son las suyas', async () => {
    const [v] = await db.insert(scheduleVersion).values({ weekday: 6, turno: 'manana', desde: '2026-11-30' }).returning({ id: scheduleVersion.id });
    await db.insert(scheduleSlot).values({ versionId: v.id, weekday: 6, startTime: '09:00', coachId: studio.coachId, durationMinutes: 50 });
    const s = await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage });
    expect(s.dias.at(-1)).toMatchObject({ fecha: '2026-12-06', huecos: ['09:00'] });
    // La versión empieza después del domingo 29: esa semana no lo trae.
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
  });
});
```

En `describe('quién ve qué')` no cambia nada (la semana que cruza el año está más allá de lo armado: sus huecos siguen en 0).

- [ ] **Paso 10: Correrlas y ver que fallan**

Run: `P test tests/equipo-semana.test.ts`
Expected: FAIL (`faltaron` no existe; los huecos aún salen del horario de atención).

- [ ] **Paso 11: `src/lib/equipo/semana.ts`.** Cambia en cuatro lugares:

  1. El import de los huecos: `import { horasDeSiempre, huecosDelDia } from '@/lib/booking/huecos';`
  2. En `ClaseDeLaSemana`, después de `ocupados`:

```ts
  /**
   * Solo en una clase que ya terminó y no se canceló: cuántas de sus reservas tienen falta (marcada en la lista o ya
   * cerrada por el reloj). Las que llegaron son `ocupados - faltaron` (decisión 10 de la spec: las reservas menos las
   * faltas; «llegaron X de Y · N faltaron»). `null` si aún no termina o se canceló.
   */
  faltaron: number | null;
```

  y el comentario de `DiaDeLaSemana.huecos` queda: «Solo con `clases.abrir` (si no, la llave no viene): las horas de siempre de ese día (si no trae, las de toda la semana; lectura 3, bloque 6) en que no hay clase ni se encimaría una, y que aún se pueden reservar (después de ahora más `cierraMinutos`, como lo pide `abrirClase`). Vacío si el día ya pasó o está más allá del último día armado.»

  3. En `semanaParaEquipo`, desde `const conHuecos` hasta `const fechas` queda (el horario de siempre de toda la semana se lee una vez; el de atención solo para el domingo):

```ts
  const conHuecos = e.permissions.has('clases.abrir');
  // El horario de atención ya no limita los huecos ni abrir una clase (D-50): solo decide si el domingo sale a quien abre
  // clases (decisión del usuario, 2026-12-08).
  const atencion = conHuecos ? await horarioDeAtencion(db) : null;
  const siempre = await horasPara(db, lunes, domingo);
  const conDomingo =
    filas.some((c) => c.localDate === domingo) ||
    (atencion !== null && atencion[weekdayOf(domingo)].length > 0) ||
    (siempre.get(domingo)?.length ?? 0) > 0;
  const fechas = Array.from({ length: conDomingo ? 7 : 6 }, (_, i) => addDays(lunes, i));
```

  las reservas se leen con su estado y su marca de lista:

```ts
  const reservas: { classId: string; reformerId: string; status: string; attendance: string | null }[] =
    ids.length > 0
      ? await db
          .select({ classId: booking.classId, reformerId: booking.reformerId, status: booking.status, attendance: booking.attendance })
          .from(booking)
          .where(and(inArray(booking.classId, ids), inArray(booking.status, HOLDING)))
      : [];
```

  en `clase(c)`, después de `ocupados: suyas.length,`:

```ts
      faltaron: c.status === 'programada' && termino(c, now) ? suyas.filter((r) => r.status === 'falta' || r.attendance === 'falta').length : null,
```

  4. Los huecos de cada día (en lugar de `if (atencion) { … }`):

```ts
    if (conHuecos) {
      // Un solo salón: las clases en pie de todas las coaches ocupan su hora, aunque esta persona no las vea. Solo se miran
      // las de ese día: las horas para abrir van de 6:00 AM a 9:00 PM, así que una de la víspera no las alcanza.
      const enPie = filas.filter((c) => c.localDate === fecha && c.status === 'programada');
      dia.huecos =
        pasado || hasta === null || fecha > hasta
          ? []
          : huecosDelDia(horasDeSiempre(siempre, fecha), enPie, fecha, minutos).filter((t) => !reservaCerrada(studioInstant(fecha, t), now, rules));
    }
```

- [ ] **Paso 12: Correrlas**

Run: `P test tests/equipo-semana.test.ts tests/equipo-abrir-clase.test.ts tests/booking-huecos.test.ts`
Expected: PASS.

- [ ] **Paso 13: La prueba del cuadro** (`tests/equipo-cuadro-abrir.test.ts`, nuevo):

```ts
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, setting, teamMember } from '@/db/schema';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { abrirClaseEquipo, abrirDiaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cancelarClase } from '@/lib/equipo/clases';
import * as cuadro from '@/lib/equipo/cuadro-abrir';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { memoryStorage } from '@/lib/photos/storage';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const cuadroAbrirClase = red(cuadro.cuadroAbrirClase);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(2));

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó hasta el 9 dic
const VIERNES = '2026-11-27';
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
const storage = memoryStorage();

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await makeSlots(db, [0, 1, 2, 3, 4, 5].flatMap((weekday) => SIEMPRE.map((startTime) => ({ weekday, startTime, coachId: studio.coachId }))));
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  gerencia = await makeEquipo(db, 'duena');
});

const leer = (fecha: string, now = NOW) => cuadroAbrirClase(db, gerencia, fecha, now, { storage });
const libres = (c: CuadroAbrir) => c.horas.filter((h) => h.libre).map((h) => h.time);
const tachadas = (c: CuadroAbrir) => c.horas.filter((h) => !h.libre).map((h) => h.time);
const deSiempre = (c: CuadroAbrir) => c.horas.filter((h) => h.deSiempre).map((h) => h.time);

describe('el cuadro «Abrir una clase» de un día (bloque 6, abrir6)', () => {
  it('las 16 horas en punto de 6:00 AM a 9:00 PM, cuáles son de siempre y cuáles están tachadas', async () => {
    await makeClass(db, studio, VIERNES, '08:00');
    await makeClass(db, studio, VIERNES, '18:30'); // tapa las 6:00 PM y las 7:00 PM
    const c = await leer(VIERNES);
    expect(c.horas.map((h) => h.time)).toEqual(HORAS_PARA_ABRIR);
    expect(deSiempre(c)).toEqual(SIEMPRE);
    expect(tachadas(c)).toEqual(['08:00', '18:00', '19:00']);
    expect(c).toMatchObject({ fecha: VIERNES, cupo: 5, loVen: true, durationMinutes: 50 });
  });

  it('lo libre se abre y lo tachado no: el cuadro y abrirClase dicen lo mismo', async () => {
    await makeClass(db, studio, VIERNES, '18:30');
    const c = await leer(VIERNES);
    expect(libres(c)).toContain('07:00');
    expect(tachadas(c)).toContain('19:00');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '07:00', coachId: studio.coachId }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '19:00', coachId: studio.coachId }, NOW)).rejects.toThrow();
    expect(tachadas(await leer(VIERNES))).toContain('07:00');
  });

  it('quién da la mañana y la tarde: la coach de la primera clase en pie de cada turno; sin clase en pie, nadie', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(teamMember).values({ name: 'Lu Pérez', role: 'Fundadora', kind: 'fundadora', sortOrder: 3 });
    await db.insert(teamMember).values({ name: 'Ya No', role: 'Instructora', kind: 'instructora', sortOrder: 4, removedAt: NOW });
    await makeClass(db, studio, VIERNES, '08:00');
    const [tarde] = await db.insert(classSession).values({ localDate: VIERNES, startsAt: at(VIERNES, '18:00'), durationMinutes: 50, coachId: ross.id }).returning({ id: classSession.id });
    const c = await leer(VIERNES);
    expect(c).toMatchObject({ manana: studio.coachId, tarde: ross.id });
    // Solo instructoras que siguen en el equipo, en su orden.
    expect(c.coaches.map((x) => x.name)).toEqual(['Gaby', 'Ross']);
    await cancelarClase(db, gerencia, { classId: tarde.id }, NOW);
    expect((await leer(VIERNES)).tarde).toBeNull();
  });

  it('el domingo sin horario de siempre: «De siempre» son las de toda la semana; el cupo, los reformers en uso', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const c = await leer('2026-11-29');
    expect(deSiempre(c)).toEqual(SIEMPRE);
    expect(libres(c)).toEqual(HORAS_PARA_ABRIR);
    expect(c).toMatchObject({ cupo: 4, manana: null, tarde: null });
  });

  it('hoy, tachadas también las que ya no se pueden reservar (antes de ahora + cierraMinutos)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(libres(await leer('2026-11-25', at('2026-11-25', '17:30')))).toEqual(['19:00', '20:00', '21:00']);
  });

  it('si las alumnas ya ven ese día: un día que aún no ven dice que no; abierto antes, que sí', async () => {
    expect((await leer('2026-12-04')).loVen).toBe(false);
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    expect((await leer('2026-12-04')).loVen).toBe(true);
  });

  it('un día que ya pasó, más allá de lo armado o una fecha que no existe: su mensaje', async () => {
    await expect(leer('2026-11-24')).rejects.toThrow('Este día ya pasó.');
    await expect(leer('2026-12-10')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(leer('2026-02-30')).rejects.toThrow('Revisa la fecha.');
  });

  it('solo con «Abrir una clase o un día antes»: Recepción y la coach no', async () => {
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(cuadroAbrirClase(db, await makeEquipo(db, rol), VIERNES, NOW, { storage })).rejects.toThrow(SIN_PERMISO);
    }
  });
});
```

- [ ] **Paso 14: Correrla y ver que falla**

Run: `P test tests/equipo-cuadro-abrir.test.ts`
Expected: FAIL (`@/lib/equipo/cuadro-abrir` no existe).

- [ ] **Paso 15: `src/lib/equipo/cuadro-abrir.ts`**

```ts
import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, reformer, teamMember } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { armadoHasta, aunSinClases } from '@/lib/booking/clase-extra';
import { reservaCerrada, veLaAlumna } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { horasPara } from '@/lib/booking/horario-version';
import { HORAS_PARA_ABRIR, chocaEnElDia, horasDeSiempre } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioInstant, studioTime, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { puede, type Equipo } from './acceso';

/*
 * Lo que pide el cuadro «Abrir una clase» de un día (bloque 6, `abrir6`; spec del panel, sección 6.2). Una lectura corta y
 * no una llave más de la semana: celular no tiene semana y abre desde el día, y las tachadas se leen al abrir el cuadro.
 * Pide `clases.abrir`. Sin alumnas ni salud.
 */

export type HoraParaAbrir = {
  /** "06:00" … "21:00". */
  time: string;
  /** Una hora de siempre de ese día (si no trae, de la semana; lectura 3): sale primero, con «De siempre». */
  deSiempre: boolean;
  /** Se puede elegir. Tachada: ya tiene clase o se encimaría con una, o (hoy) ya no se puede reservar. */
  libre: boolean;
};

export type CuadroAbrir = {
  fecha: string;
  /** Las 16 horas en punto, en orden. */
  horas: HoraParaAbrir[];
  /** Quién da la mañana y la tarde ese día (el sol y la luna): la coach de la primera clase en pie del turno; `null`, nadie. */
  manana: string | null;
  tarde: string | null;
  /** Quienes pueden darla: las instructoras que siguen en el equipo, en su orden, con su foto. */
  coaches: CoachView[];
  /** Con cuántos lugares se abre: los reformers en uso («Se abre con 5 lugares…»). */
  cupo: number;
  /** Las alumnas ya ven ese día (si no: «…se reserva cuando se abra ese día»). */
  loVen: boolean;
  /** La duración con que se abre (la más común del horario). */
  durationMinutes: number;
};

export async function cuadroAbrirClase(db: DbOrTx, e: Equipo, fecha: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<CuadroAbrir> {
  puede(e, 'clases.abrir');
  if (!isRealDate(fecha)) throw new UserFacingError('Revisa la fecha.');
  const today = studioDate(now);
  if (fecha < today) throw new UserFacingError('Este día ya pasó.');
  // Como `abrirClase`: solo hasta lo que el reloj ya creó.
  const hasta = await armadoHasta(db);
  if (hasta === null || fecha > hasta) throw new UserFacingError(aunSinClases(hasta));
  const rules = await getBookingRules(db);
  const lunes = addDays(fecha, -weekdayOf(fecha));
  const siempre = await horasPara(db, lunes, addDays(lunes, 6));
  const deSiempre = new Set(horasDeSiempre(siempre, fecha));
  const enPie = await db
    .select()
    .from(classSession)
    .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt));
  const duracion = (await loadEstudio(db, now)).minutos;
  const horas = HORAS_PARA_ABRIR.map((time) => ({
    time,
    deSiempre: deSiempre.has(time),
    libre: !chocaEnElDia(enPie, fecha, time, duracion) && !reservaCerrada(studioInstant(fecha, time), now, rules),
  }));
  const daElTurno = (t: Turno) => enPie.find((c) => turnoDe(studioTime(c.startsAt)) === t)?.coachId ?? null;
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder));
  const coaches = await coachViews(db, ids.map((c) => c.id), opts.storage);
  const [{ n }] = await db.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true));
  const loVen = veLaAlumna(fecha, today, rules, await diasAbiertos(db, today));
  return { fecha, horas, manana: daElTurno('manana'), tarde: daElTurno('tarde'), coaches, cupo: n, loVen, durationMinutes: duracion };
}
```

- [ ] **Paso 16: Correr todo lo que toca**

Run: `P test tests/equipo-cuadro-abrir.test.ts tests/equipo-semana.test.ts tests/equipo-abrir-clase.test.ts tests/booking-huecos.test.ts tests/equipo-abrir-dias.test.ts tests/equipo-cerrar-reabrir.test.ts tests/equipo-dia`
Expected: PASS.

Run: `grep -rn "cabeEnAtencion\|Ese día el estudio está cerrado" src tests`
Expected: nada.

- [ ] **Paso 17: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/huecos.ts src/lib/booking/clase-extra.ts src/lib/equipo/semana.ts src/lib/equipo/cuadro-abrir.ts tests/booking-huecos.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-semana.test.ts tests/equipo-cuadro-abrir.test.ts
git commit -m "Panel: abrir una clase a cualquier hora en punto de 6:00 AM a 9:00 PM; los huecos son las horas de siempre; la semana dice cuántas faltaron; el cuadro de abrir de un día (bloque 6)"
```

---

### Tarea 9: Cancelar tarde y regresar la clase en un solo paso

«Se le regresa» al cancelar tarde por una alumna (decisión 3 del usuario en la spec del panel; decisión 10 de este plan): con «Reservar por una alumna» y «Devolver una clase», en **una sola transacción** se cancela la reserva con la regla de siempre y, si fue tarde, se le devuelve esa clase con su motivo. Si algo falla (también la bitácora), no pasa nada. Para no copiar reglas, se sacan dos cuerpos que hoy viven dentro de su transacción: `cancelBookingTx` (de `cancelBooking`) y `devolverEnTx` (de `devolverClase`); `cancelBooking` y `devolverClase` siguen haciendo exactamente lo mismo, con la misma firma y el mismo resultado.

Lo que decide esta tarea (además de la decisión 10):

- **Ya no es tarde al guardar** (el estudio movió la clase después de que reservó, o faltan más de `cancelarHoras`): se cancela a tiempo, la clase regresa sola y no hay devolución; el resultado es `{ kind: 'a_tiempo' }`. Si fue tarde: `{ kind: 'tarde'; quedan; vence }`.
- **Sin «Deshacer»** (revisión del plan, P2-M3; decidido el 2026-12-07): el resultado no trae `adjustmentId` y el aviso «Listo» no ofrece deshacer. El «Deshacer» de «Devolver una clase» (`deshacerAjuste`) solo quitaría la devolución: la cancelación tarde se quedaría y ella terminaría perdiendo la clase, justo lo contrario de lo que se quiso. Si el equipo se equivocó, vuelve a reservarla por ella.
- **El aviso** es «El estudio canceló tu reserva» con «La clase regresó a tu paquete.» (`opts.regresa`), no el de «sí se usó».
- **Ilimitado:** no aplica («Su paquete es ilimitado: no hay clase que devolver.»), ni tarde ni a tiempo, y no se cancela nada.
- **Paquete vencido:** en la práctica no pasa (una reserva en pie cae dentro de la vigencia de su paquete; lo dice la spec), pero si pasa se porta como `devolverClase`: Recepción no puede; Gerencia, con `dias`. Por eso la entrada lleva `dias?` opcional (cambio al armazón).
- **Bitácora:** un solo renglón, `reserva.cancelar_regresar` (entidad `reserva`, con el id de la reserva), en tercera persona, **sin el nombre de la alumna ni salud** (regla de la bitácora de este plan; `reserva.cancelar` de la 1c sí lo trae, esta no). `devolverEnTx` no escribe bitácora: la escribe quien llama.

**Files:**
- Modify: `src/lib/booking/cancel.ts` (sacar `cancelBookingTx`; `cancelBooking` la usa)
- Modify: `src/lib/equipo/saldo.ts` (sacar `devolverEnTx`; `devolverClase` la usa; tipos `MotivoDevolver` y `DiasVencido`)
- Modify: `src/lib/equipo/reservas.ts` (`cancelarTardeYRegresar`)
- Test: `tests/equipo-cancelar-regresar.test.ts` (nuevo)
- Siguen en verde sin tocarlas: `tests/booking-cancel.test.ts`, `tests/booking-waitlist.test.ts`, `tests/booking-ilimitado-tarde.test.ts`, `tests/equipo-reservas.test.ts`, `tests/equipo-saldo.test.ts`, `tests/equipo-acciones-alumnas.test.ts`, `tests/alumna-tu-clase.test.ts`, `tests/casos-fable-2d.test.ts`, `tests/casos-fable-2e-espera.test.ts` y, con Postgres real, `tests/pg/panel-alumnas.pg.test.ts` y `tests/pg/booking.pg.test.ts`.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-cancelar-regresar.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, creditMovement, packageAdjustment, student, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as reservas from '@/lib/equipo/reservas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `cancelarTardeYRegresar` se revisa. «No tienes permiso…» queda fuera: le habla a quien
// está en el panel y sale del permiso, no del servicio. La prueba de la bitácora rota llama al servicio sin la red (el
// error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const cancelarTardeYRegresar = async (...a: Parameters<typeof reservas.cancelarTardeYRegresar>) => {
  try {
    return await reservas.cancelarTardeYRegresar(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
let pkg: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
/** La clase es el miércoles 25 a las 8:00 AM: a las 5:00 faltan 3 horas (a tiempo es hasta 6 antes), así que es tarde. */
const TARDE = at('2026-11-25', '05:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  reserva = (await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW)).bookingId;
});

const reservaDe = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];
const movimientos = async (bookingId: string) =>
  (await db.select().from(creditMovement).where(eq(creditMovement.bookingId, bookingId))).map((m) => `${m.reason}:${m.delta}`).sort();
const avisos = (studentId: string, kind: string) =>
  db.select().from(studentNotification).where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));

describe('cancelar tarde y regresar la clase', () => {
  it('Recepción, ya tarde: cancela tarde, le regresa la clase con su motivo y queda un solo renglón en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'se_enfermo' }, TARDE);
    // Sin «Deshacer»: el resultado no trae el id de la devolución (revisión del plan, P2-M3).
    expect(r).toEqual({ kind: 'tarde', quedan: 12, vence: '2026-12-23' });
    expect((await reservaDe(reserva)).status).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion_tarde:0', 'devolucion:1', 'reserva:-1']);
    // La devolución queda como cualquier «Devolver una clase»: con su porqué, para la ficha.
    const ajustes = await db.select().from(packageAdjustment);
    expect(ajustes).toHaveLength(1);
    expect(ajustes[0]).toMatchObject({
      kind: 'devolver', reason: 'se_enfermo', bookingId: reserva, classesDelta: 1, vencidasQuitadas: 0, createdBy: recepcion.id,
    });
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({
        actorId: recepcion.id, action: 'reserva.cancelar_regresar', entity: 'reserva', entityId: reserva,
        summary: 'Canceló tarde una reserva del mié 25 nov · 8:00 AM y regresó la clase a su paquete · Se enfermó',
      }),
    ]);
    expect((await db.select().from(auditLog))[0].summary).not.toMatch(/Ana|Pérez/);
    expect(await invariantesReservas(db, ana, TARDE)).toEqual([]);
  });

  it('el aviso a la alumna dice que la clase regresó a su paquete, no que se usó', async () => {
    await cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE);
    const a = await avisos(ana, 'reserva_cancelada');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ title: 'El estudio canceló tu reserva', body: 'Mié 25 nov · 8:00 AM con Gaby. La clase regresó a tu paquete.' });
  });

  it('todo o nada: si no se puede escribir la bitácora, no se cancela, no se devuelve y no se avisa', async () => {
    // `not valid`: el `check` no revisa los renglones que ya están (si el armado ya escribió en la bitácora, el `alter` fallaría).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(
      reservas.cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE),
    ).rejects.toThrow();
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await movimientos(reserva)).toEqual(['reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    expect(await avisos(ana, 'reserva_cancelada')).toEqual([]);
  });

  it('un permiso solo no basta: hacen falta «Reservar por una alumna» y «Devolver una clase»', async () => {
    const soloUno: PermissionKey[][] = [
      ['clases.ver_todas', 'reservas.alumnas'],
      ['clases.ver_todas', 'clases.devolver'],
    ];
    for (const permissions of soloUno) {
      const e = await makeEquipo(db, 'recepcion', { permissions });
      await expect(cancelarTardeYRegresar(db, e, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow(SIN_PERMISO);
    }
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'coach'), { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow(SIN_PERMISO);
    expect((await reservaDe(reserva)).status).toBe('reservada');
  });

  it('con Ilimitado no aplica y no se cancela nada', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const suya = (await book(db, alumna(bea), { studentId: bea, classId: cls }, NOW)).bookingId;
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: bea, bookingId: suya, motivo: 'cortesia' }, TARDE)).rejects.toThrow(
      'Su paquete es ilimitado: no hay clase que devolver.',
    );
    expect((await reservaDe(suya)).status).toBe('reservada');
  });

  it('si al guardar ya no es tarde (el estudio movió la clase después), se cancela a tiempo y no hay devolución', async () => {
    // Se mueve un día después de que reservó (`movidaDespues` compara con la hora de la reserva).
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE);
    expect(r).toEqual({ kind: 'a_tiempo' });
    expect((await reservaDe(reserva)).status).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion:1', 'reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    expect((await avisos(ana, 'reserva_cancelada'))[0].body).toBe('Mié 25 nov · 9:00 AM con Gaby. La clase regresó a tu paquete.');
    expect((await db.select().from(auditLog))[0].summary).toBe('Canceló a tiempo una reserva del mié 25 nov · 9:00 AM (ya no era tarde: la clase regresó sola)');
    expect(await invariantesReservas(db, ana, TARDE)).toEqual([]);
  });

  it('dos veces seguidas: la segunda ya no encuentra la reserva en pie y no devuelve otra vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE);
    await expect(cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion_tarde:0', 'devolucion:1', 'reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toHaveLength(1);
  });

  it('el lugar pasa a la lista de espera, como en cualquier cancelación', async () => {
    const llenaId = await makeClass(db, studio, '2026-11-25', '18:00');
    const llena = await fillClass(db, llenaId, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: llenaId }, NOW);
    // A las 2:00 PM faltan 4 horas: tarde, y todavía por turnos (más de 60 minutos antes).
    const tarde = at('2026-11-25', '14:00');
    await cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'cortesia' }, tarde);
    const [w] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
    expect(w).toMatchObject({ status: 'ofrecida', reformerId: llena[0].reformerId });
    expect(await avisos(sofia, 'lugar_liberado')).toHaveLength(1);
    expect(await invariantesReservas(db, llena[0].studentId, tarde)).toEqual([]);
  });

  it('con el paquete vencido, como «Devolver una clase»: Recepción no; Gerencia, con días y esa sola clase', async () => {
    // En la práctica no pasa (una reserva en pie cae dentro de su vigencia); se fuerza para ver que se porta igual.
    await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.id, pkg));
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE)).rejects.toThrow(
      'Su paquete ya venció. Pídele a Gerencia que se la devuelva.',
    );
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await avisos(ana, 'reserva_cancelada')).toEqual([]);
    const gerencia = await makeEquipo(db, 'duena');
    await expect(cancelarTardeYRegresar(db, gerencia, { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE)).rejects.toMatchObject({ field: 'dias' });
    expect((await reservaDe(reserva)).status).toBe('reservada');
    const r = await cancelarTardeYRegresar(db, gerencia, { studentId: ana, bookingId: reserva, motivo: 'error_nuestro', dias: 7 }, TARDE);
    expect(r).toMatchObject({ kind: 'tarde', quedan: 1, vence: '2026-12-02' });
    expect(await balanceOf(db, pkg)).toBe(1);
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 1, vencidasQuitadas: 11, expiresAfter: '2026-12-02' });
    expect((await db.select().from(auditLog))[0].summary).toBe(
      'Canceló tarde una reserva del mié 25 nov · 8:00 AM y regresó la clase a su paquete con 7 días · Error nuestro',
    );
    // La 5 (vence a lo más su vigencia y sus pausas) no vale cuando el equipo le da días a propósito (como en equipo-saldo).
    expect((await invariantesReservas(db, ana, TARDE)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-cancelar-regresar.test.ts`
Expected: FAIL (`reservas.cancelarTardeYRegresar` no existe: «is not a function»).

- [ ] **Paso 3: `cancelBookingTx`.** En `src/lib/booking/cancel.ts`, sumar `type BookingRules` al import de `./rules` (queda `import { getBookingRules, type BookingRules } from './rules';`) y cambiar la función `cancelBooking` entera (renglones 45 a 98, con su comentario) por estas dos:

```ts
/**
 * Cancelar una reserva (regla 4). A tiempo, la clase regresa a su paquete; tarde, se pierde.
 * En los dos casos el lugar queda libre. La pantalla pregunta antes de llamar aquí y manda en `expected` lo que
 * le preguntó: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`).
 * Sin `expected`, la alumna cuenta como «a tiempo»: nunca pierde una clase sin que se lo digamos. El equipo y el
 * sistema, sin `expected`, cancelan sin preguntar.
 * Si la cancela el equipo, la alumna recibe «El estudio canceló tu reserva» (casos de Fable del panel, 2). `alGuardar`
 * corre al final, en la misma transacción y con la clase bloqueada: ahí el panel escribe la bitácora (si falla, no se
 * cancela nada).
 */
export async function cancelBooking(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; expected?: 'a_tiempo' | 'tarde' },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; bookingId: string; kind: 'a_tiempo' | 'tarde' }) => Promise<void>,
): Promise<{ kind: 'a_tiempo' | 'tarde' }> {
  assertActsFor(actor, input.studentId, NOT_FOUND);
  const classId = await classOfBooking(db, input.bookingId, input.studentId);
  await settleDueOffers(db, classId, now);
  return inBookingTx(db, async (tx) => {
    const r = await cancelBookingTx(tx, actor, { ...input, classId }, now, await getBookingRules(tx));
    await alGuardar?.(tx, r);
    return { kind: r.kind };
  });
}

/**
 * El cuerpo de `cancelBooking` en una transacción ya abierta (plan de la 2b, tarea 9): bloquea la clase (`classId`, que
 * quien llama leyó antes y sin candado con `classOfBooking`), vence sus ofertas pasadas, bloquea a la alumna y su reserva,
 * cancela con la regla 4, acomoda la fila, ofrece el lugar y, si cancela el equipo, le avisa. Lo de `settleDueOffers` va
 * antes, fuera de la transacción: lo hace quien llama.
 * Con `opts.regresa`, quien llama le devuelve la clase en esta misma transacción («Cancelar tarde y regresar» del panel):
 * el aviso dice «La clase regresó a tu paquete.» y no que sí se usó (decisión 10 del plan de la 2b).
 */
export async function cancelBookingTx(
  tx: Tx,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; classId: string; expected?: 'a_tiempo' | 'tarde' },
  now: Date,
  rules: BookingRules,
  opts: { regresa?: boolean } = {},
): Promise<{ cls: ClassRow; bookingId: string; kind: 'a_tiempo' | 'tarde' }> {
  assertActsFor(actor, input.studentId, NOT_FOUND);
  const expected = input.expected ?? (actor.kind === 'alumna' ? 'a_tiempo' : undefined);
  const cls = await lockClass(tx, input.classId);
  // Las ofertas que ya pasaron de su hora se vencen aquí, aunque el reloj no haya pasado.
  await expireDueOffers(tx, cls, rules, now);
  await lockStudent(tx, input.studentId);
  const b = await lockOwnBooking(tx, input.bookingId, input.studentId);
  const kind = cancelKind(cls.startsAt, now, rules, movidaDespues(cls, b));
  if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');
  if (expected === 'a_tiempo' && kind === 'tarde') throw new CancelChangedError(rules.cancelarHoras);
  await tx
    .update(booking)
    .set({ status: kind === 'a_tiempo' ? 'cancelada' : 'cancelada_tarde', cancelledAt: now, updatedAt: now, ...SIN_MARCA })
    .where(eq(booking.id, b.id));
  const pkg = await packageOf(tx, b.packageId);
  await addMovement(tx, actor, {
    pkg,
    studentId: input.studentId,
    delta: kind === 'a_tiempo' ? 1 : 0,
    reason: kind === 'a_tiempo' ? 'cancelacion' : 'cancelacion_tarde',
    bookingId: b.id,
  });
  // Regla 1: una clase que suelta el de la fila puede regresarlo a su lugar. Si ya empezó, no se mueve.
  await acomodarFila(tx, input.studentId, studioDate(now));
  // El lugar queda libre: si hay fila, se aparta para la primera (regla 7).
  await offerFreePlaces(tx, cls, rules, now);
  if (actor.kind === 'equipo') {
    // Con `regresa`, la clase vuelve a su paquete en esta misma transacción: el texto es el de «a tiempo».
    const como = opts.regresa ? 'a_tiempo' : kind;
    await notifyStudent(tx, input.studentId, notices.reservaCancelada(b.id, await classLabel(tx, cls), como, pkg.classes === null, rules.ilimitadoTardeGastaDia));
  }
  return { cls, bookingId: b.id, kind };
}
```

(`changeReformer`, abajo, no cambia.)

- [ ] **Paso 4: `devolverEnTx`.** En `src/lib/equipo/saldo.ts`:

  - Después de `export const DIAS_VENCIDO = [7, 15, 30] as const;`, sumar:

```ts
export type MotivoDevolver = (typeof MOTIVOS_DEVOLVER)[number];
export type DiasVencido = (typeof DIAS_VENCIDO)[number];
```

  - Cambiar la función `devolverClase` entera (con su comentario, renglones 55 a 120) por estas dos. El cuerpo de `devolverEnTx` es el de hoy, renglón por renglón, salvo que lee la clase de la reserva dentro de la transacción y no escribe la bitácora:

```ts
/**
 * Le regresa una clase concreta que perdió (faltó o canceló tarde). Con el paquete vencido, pide `dias` (7, 15 o 30, desde
 * hoy) y «Devolver con el paquete vencido»; sin ese permiso, se lo pide a Gerencia. Con el paquete vencido queda con esa
 * sola clase: antes del +1 se le quitan las que no usó (B4). Nunca sale sola: es para un error.
 * Candados: la clase de esa reserva y luego la alumna, como `markAttendance` (C8): así no se cruza con corregir la lista.
 * El cuerpo vive en `devolverEnTx` (lo usa también `cancelarTardeYRegresar`); aquí, la transacción y la bitácora.
 */
export async function devolverClase(db: Db, e: Equipo, input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido }, now: Date) {
  puede(e, 'clases.devolver');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  return inBookingTx(db, async (tx) => {
    const r = await devolverEnTx(tx, e, input, now);
    const dias = r.vencido ? ` y ${input.dias} días` : '';
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.devolver', entity: 'alumna', entityId: input.studentId,
      summary: `Le regresó a ${await nombreDe(tx, input.studentId)} una clase${dias} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: r.adjustmentId, puedeDeshacer: r.puedeDeshacer, quedan: r.quedan, vence: r.vence };
  });
}

/**
 * El cuerpo de `devolverClase` en una transacción ya abierta, sin la bitácora: la escribe quien llama (`devolverClase`,
 * «Le regresó…»; `cancelarTardeYRegresar`, la suya). Pide «Devolver una clase» y, con el paquete vencido, «Devolver con el
 * paquete vencido». Toma los candados de `devolverClase` en su orden (la clase de la reserva y luego la alumna); si quien
 * llama ya los tiene, volver a pedirlos no cambia nada. `vencido`: se le dieron días (para el texto de la bitácora).
 */
export async function devolverEnTx(
  tx: Tx,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido },
  now: Date,
): Promise<{ adjustmentId: string; puedeDeshacer: boolean; quedan: number; vence: string; vencido: boolean }> {
  const actor = puede(e, 'clases.devolver');
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  const today = studioDate(now);
  // De qué clase es, sin candado, solo para saber qué clase bloquear (como `classOfBooking`); ya bloqueada, se vuelve a ver.
  const [seen] = await tx.select({ classId: booking.classId }).from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId)));
  if (!seen) throw new UserFacingError(NO_CLASE);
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
  return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, vencido, ...(await resumen(tx, input.studentId, pkg.id, today)) };
}
```

  - Los imports de `saldo.ts` no cambian (ya trae todo lo que usan las dos).

- [ ] **Paso 5: `cancelarTardeYRegresar`.** En `src/lib/equipo/reservas.ts`:

  - Imports: `studentPackage` al de `@/db/schema` (queda `import { booking, classSession, student, studentPackage } from '@/db/schema';`); `cancelBookingTx` al de `@/lib/booking/cancel` (queda `import { CancelChangedError, cancelBooking, cancelBookingTx } from '@/lib/booking/cancel';`); cambiar `import type { ClassRow } from '@/lib/booking/core';` por `import { inBookingTx, type ClassRow } from '@/lib/booking/core';`; y sumar:

```ts
import { settleDueOffers } from '@/lib/booking/offers';
import { MOTIVO_TEXTO, devolverEnTx, type DiasVencido, type MotivoDevolver } from './saldo';
```

  (`saldo.ts` ya importa `nombreDe` de este archivo. El ciclo no molesta: ninguno de los dos usa lo del otro al cargarse, solo dentro de sus funciones.)

  - Al final del archivo, después de `cancelarPorAlumna`:

```ts
const ILIMITADO = 'Su paquete es ilimitado: no hay clase que devolver.';

/**
 * «Se le regresa» al cancelar tarde por una alumna (decisión 3 del usuario en la spec del panel; decisión 10 del plan de
 * la 2b). Pide «Reservar por una alumna» y «Devolver una clase». En una sola transacción cancela con la regla de siempre
 * (`cancelBookingTx`) y, si fue tarde, le devuelve esa clase con su motivo (`devolverEnTx`, como «Devolver una clase»; con
 * el paquete vencido, también como allí: pide «Devolver con el paquete vencido» y `dias`). Si algo falla, no pasa nada: ni
 * la cancelación, ni la devolución, ni el aviso, ni la bitácora.
 * Si al guardar ya no es tarde (el estudio movió la clase después de que reservó, o faltan más de las horas de cancelar),
 * se cancela a tiempo: la clase regresa sola y no hay devolución (`kind: 'a_tiempo'`). No aplica al Ilimitado.
 * El lugar pasa a la lista de espera como en cualquier cancelación. A la alumna le llega «El estudio canceló tu reserva»
 * con «La clase regresó a tu paquete.». En la bitácora, un solo renglón (`reserva.cancelar_regresar`), sin su nombre ni salud.
 * Sin «Deshacer»: el de «Devolver una clase» solo quitaría la devolución y la cancelación tarde se quedaría (ella perdería
 * la clase). Por eso el resultado no trae `adjustmentId`.
 */
export async function cancelarTardeYRegresar(
  db: Db,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido },
  now: Date,
): Promise<{ kind: 'a_tiempo' } | { kind: 'tarde'; quedan: number; vence: string }> {
  const actor = puede(e);
  puedeCon(e, 'clases.devolver');
  return porElEquipo(input.studentId, async () => {
    const classId = await claseDeLaReserva(db, input.studentId, input.bookingId);
    if (!classId) throw new UserFacingError('No encontramos esa reserva.');
    await laVe(db, e, classId, now);
    await settleDueOffers(db, classId, now);
    return inBookingTx(db, async (tx) => {
      // El Ilimitado no tiene clase que devolver: no se cancela nada (el tipo del paquete no cambia, se lee sin candado).
      const [p] = await tx
        .select({ classes: studentPackage.classes })
        .from(booking)
        .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
        .where(eq(booking.id, input.bookingId));
      if (p?.classes === null) throw new UserFacingError(ILIMITADO);
      const r = await cancelBookingTx(tx, actor, { studentId: input.studentId, bookingId: input.bookingId, classId }, now, await getBookingRules(tx), { regresa: true });
      await sigueViendo(tx, e, now, [r.cls]);
      const cual = `una reserva del ${cuando(r.cls)}`;
      if (r.kind === 'a_tiempo') {
        await anotar(tx, e, 'reserva.cancelar_regresar', r.bookingId, `Canceló a tiempo ${cual} (ya no era tarde: la clase regresó sola)`);
        return { kind: 'a_tiempo' as const };
      }
      const d = await devolverEnTx(tx, e, input, now);
      const dias = d.vencido ? ` con ${input.dias} días` : '';
      await anotar(tx, e, 'reserva.cancelar_regresar', r.bookingId, `Canceló tarde ${cual} y regresó la clase a su paquete${dias} · ${MOTIVO_TEXTO[input.motivo]}`);
      // Sin «Deshacer» (revisión del plan, P2-M3): no se devuelve el id de la devolución.
      return { kind: 'tarde' as const, quedan: d.quedan, vence: d.vence };
    });
  });
}
```

  Los errores de los servicios de reservas pasan por `porElEquipo` (`paraEquipo`): «No encontramos tu cuenta.» llega como «No encontramos a esa alumna.». Los de `devolverEnTx` ya hablan de ella.

- [ ] **Paso 6: Correr las pruebas**

Run: `P test tests/equipo-cancelar-regresar.test.ts tests/booking-cancel.test.ts tests/booking-waitlist.test.ts tests/booking-ilimitado-tarde.test.ts tests/equipo-reservas.test.ts tests/equipo-saldo.test.ts tests/equipo-acciones-alumnas.test.ts tests/alumna-tu-clase.test.ts tests/casos-fable-2d.test.ts tests/casos-fable-2e-espera.test.ts`
Expected: PASS. Las de antes no se tocan: `cancelBooking` y `devolverClase` dan lo mismo que antes.

- [ ] **Paso 7: Batería completa y Postgres real** (la tarea toca el cuerpo de cancelar y de devolver, que usan muchas)

Run: `P test`, luego `P test:pg tests/pg/panel-alumnas.pg.test.ts tests/pg/booking.pg.test.ts`
Expected: PASS (los candados son los mismos y en el mismo orden).

- [ ] **Paso 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/cancel.ts src/lib/equipo/saldo.ts src/lib/equipo/reservas.ts tests/equipo-cancelar-regresar.test.ts
git commit -m "Panel: cancelar tarde y regresar la clase en un solo paso, con su motivo (cancelBookingTx y devolverEnTx, sin cambiar cancelar ni devolver)"
```

---

---

### Tarea 10: La alumna desde la clase

Al tocar a una alumna en la lista de una clase, el panel abre su hoja (decisión 11; sección 9 de la spec del panel, «La alumna desde la clase»). Esta tarea arma lo que esa hoja enseña, con lo que cada puesto puede ver: **quien ve la clase ve su paquete** (cuántas le quedan y hasta cuándo); **el teléfono, solo con «Ver alumnas»** (`alumnas.ver`: Gerencia y Recepción, la coach no); **la salud, con la misma regla que la lista de la clase** (`acceso().salud`, leída solo por `saludDe`); **la nota del equipo, como en la lista** (la ve quien ve la clase). Además dice qué puede hacer desde ahí: cancelar (a tiempo o tarde, con la regla de `cancelBooking`), cancelar tarde y regresar (tarea 9) y abrir su ficha.

Solo lectura, sin candados. Si no ve la clase o la clase no existe, «No encontramos esa clase.» (`NO_ENCONTRADA`, como `claseParaEquipo`); si la reserva no es de esa clase o ya no está en pie, «No encontramos esa reserva.». Nada de salud va a un error ni al registro.

**Files:**
- Create: `src/lib/equipo/alumna-clase.ts`
- Test: `tests/equipo-alumna-clase.test.ts`

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-alumna-clase.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentHealth, studentNote, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveClass } from '@/lib/booking/class-move';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import * as alumnaClase from '@/lib/equipo/alumna-clase';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `alumnaDeLaClase` se revisa («No tienes permiso…» no aplica: aquí no hay permiso propio).
const mensajes: string[] = [];
const alumnaDeLaClase = async (...a: Parameters<typeof alumnaClase.alumnaDeLaClase>) => {
  try {
    return await alumnaClase.alumnaDeLaClase(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
let reserva: string;
let numero: number;
const NOW = at('2026-11-23', '10:00');
/** La clase es el miércoles 25 a las 8:00 AM: a las 5:00 ya es tarde para cancelar (6 horas antes). */
const TARDE = at('2026-11-25', '05:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 111 2233' }).where(eq(student.id, ana));
  await db.insert(studentHealth).values({
    studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1',
  });
  await db.insert(studentNote).values({ studentId: ana, text: 'Prefiere el reformer de la ventana' });
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const r = await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
  reserva = r.bookingId;
  numero = r.reformerNumber;
});

const SALUD = { lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } };

describe('la alumna desde la clase', () => {
  it('Gerencia ve todo: su paquete, su teléfono, su salud y la nota, y puede cancelar y abrir su ficha', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: cls, bookingId: reserva }, NOW);
    expect(r).toEqual({
      reserva: { id: reserva, status: 'reservada', reformer: { number: numero, label: '' } },
      alumna: { id: ana, name: 'Ana', lastName: 'Pérez', image: null },
      telefono: '+52 998 111 2233',
      paquete: { name: '12 clases', classes: 12, quedan: 11, expiresOn: '2026-12-23', vencido: false },
      salud: SALUD,
      notaAlumna: 'Prefiere el reformer de la ventana',
      puede: { cancelar: 'a_tiempo', regresar: false, ficha: true },
    });
  });

  it('Recepción ve el paquete y el teléfono, no la salud', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: reserva }, NOW);
    expect(r.telefono).toBe('+52 998 111 2233');
    expect(r.salud).toBeNull();
    expect(r.paquete).toMatchObject({ quedan: 11, expiresOn: '2026-12-23' });
    expect(r.notaAlumna).toBe('Prefiere el reformer de la ventana');
    expect(r.puede).toEqual({ cancelar: 'a_tiempo', regresar: false, ficha: true });
  });

  it('la coach de la clase ve su paquete y su salud, no su teléfono ni su ficha, y no cancela', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const r = await alumnaDeLaClase(db, coach, { classId: cls, bookingId: reserva }, NOW);
    expect(r.paquete).toEqual({ name: '12 clases', classes: 12, quedan: 11, expiresOn: '2026-12-23', vencido: false });
    expect(r.salud).toEqual(SALUD);
    expect(r.telefono).toBeNull();
    expect(r.notaAlumna).toBe('Prefiere el reformer de la ventana');
    expect(r.puede).toEqual({ cancelar: null, regresar: false, ficha: false });
  });

  it('el teléfono sale del permiso, no del puesto: con solo «Ver todas las clases» no hay teléfono, salud ni ficha', async () => {
    const e = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    const r = await alumnaDeLaClase(db, e, { classId: cls, bookingId: reserva }, NOW);
    expect(r.telefono).toBeNull();
    expect(r.salud).toBeNull();
    expect(r.paquete.quedan).toBe(11);
    expect(r.puede).toEqual({ cancelar: null, regresar: false, ficha: false });
  });

  it('ya tarde: cancelar es «tarde» y, con «Devolver una clase», también puede regresarla', async () => {
    const recepcion = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: reserva }, TARDE);
    expect(recepcion.puede).toEqual({ cancelar: 'tarde', regresar: true, ficha: true });
    const sinDevolver = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'alumnas.ver'] });
    expect((await alumnaDeLaClase(db, sinDevolver, { classId: cls, bookingId: reserva }, TARDE)).puede).toEqual({ cancelar: 'tarde', regresar: false, ficha: true });
  });

  it('si el estudio movió la clase después de que reservó, cancelar sigue siendo a tiempo', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: reserva }, at('2026-11-25', '06:30'));
    expect(r.puede).toEqual({ cancelar: 'a_tiempo', regresar: false, ficha: true });
  });

  it('con Ilimitado no hay cuántas le quedan ni se le regresa', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const suya = (await book(db, alumna(bea), { studentId: bea, classId: cls }, NOW)).bookingId;
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: suya }, TARDE);
    expect(r.paquete).toEqual({ name: 'Ilimitado', classes: null, quedan: null, expiresOn: '2026-12-23', vencido: false });
    expect(r.puede).toEqual({ cancelar: 'tarde', regresar: false, ficha: true });
    expect(r.salud).toBeNull();
    expect(r.notaAlumna).toBeNull();
  });

  it('ya empezada, no se cancela desde aquí', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: cls, bookingId: reserva }, at('2026-11-25', '08:10'));
    expect(r.puede.cancelar).toBeNull();
    expect(r.puede.regresar).toBe(false);
  });

  it('una reserva de otra clase, una cancelada o un id que no es: «No encontramos esa reserva.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const otra = await makeClass(db, studio, '2026-11-25', '18:00');
    const deOtra = (await book(db, alumna(ana), { studentId: ana, classId: otra }, NOW)).bookingId;
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: deOtra }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: reserva }, NOW);
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: 'no-es' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
  });

  it('una clase que no ve (la de otra coach) o que no existe: «No encontramos esa clase.»', async () => {
    const [lia] = await db.insert(teamMember).values({ name: 'Lía', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otraCoach = await makeEquipo(db, 'coach', { coachId: lia.id });
    await expect(alumnaDeLaClase(db, otraCoach, { classId: cls, bookingId: reserva }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: 'no-es', bookingId: reserva }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(
      alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: '00000000-0000-4000-8000-000000000000', bookingId: reserva }, NOW),
    ).rejects.toThrow(NO_ENCONTRADA);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-alumna-clase.test.ts`
Expected: FAIL (no existe `@/lib/equipo/alumna-clase`).

- [ ] **Paso 3: Escribir `src/lib/equipo/alumna-clase.ts`**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, student, studentNote, studentPackage } from '@/db/schema';
import { balanceOf } from '@/lib/booking/core';
import { HOLDING, cancelKind, movidaDespues } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, type Equipo } from './acceso';
import { saludDe, type SaludParaEquipo } from './dia';

/*
 * La alumna desde la clase (decisión 11 del plan de la 2b; sección 9 de la spec del panel): lo que enseña la hoja que se
 * abre al tocarla en la lista. Quien ve la clase ve su paquete y la nota del equipo; el teléfono, solo con «Ver alumnas»;
 * la salud, con la misma regla que la lista (`acceso().salud`) y solo por `saludDe`. Solo lectura: lo que se hace desde
 * aquí (cancelar, cancelar tarde y regresar) lo vuelven a revisar sus servicios con candado. Nada de salud va a un error.
 */

export const NO_RESERVA = 'No encontramos esa reserva.';

export type AlumnaDeLaClase = {
  reserva: { id: string; status: 'reservada' | 'tomada' | 'falta'; reformer: { number: number; label: string } };
  alumna: { id: string; name: string; lastName: string; image: string | null };
  /** Solo con «Ver alumnas» (`alumnas.ver`); si no, null. */
  telefono: string | null;
  /** El paquete de esta reserva. `quedan`: las que no ha usado de ese paquete; null en el Ilimitado. */
  paquete: { name: string; classes: number | null; quedan: number | null; expiresOn: string; vencido: boolean };
  /** Con `acceso().salud` y solo si queda algo que enseñar (`saludDe`); si no, null. */
  salud: SaludParaEquipo | null;
  /** La nota del equipo sobre ella (D-36, 4), como en la lista. */
  notaAlumna: string | null;
  puede: {
    /** Con «Reservar por una alumna», la reserva en pie y la clase sin empezar: «a tiempo» o «tarde» con la regla de `cancelBooking`. */
    cancelar: 'a_tiempo' | 'tarde' | null;
    /** «Cancelar tarde y regresar» (tarea 9): ya es tarde, tiene «Devolver una clase» y su paquete no es Ilimitado. */
    regresar: boolean;
    /** Abrir su ficha (Alumnas): con «Ver alumnas». */
    ficha: boolean;
  };
};

/** La hoja de una alumna desde la lista de una clase. Si no ve la clase, la clase no existe; si la reserva no es de ella, tampoco. */
export async function alumnaDeLaClase(db: DbOrTx, e: Equipo, input: { classId: string; bookingId: string }, now: Date): Promise<AlumnaDeLaClase> {
  if (!isUuid(input.classId)) throw new UserFacingError(NO_ENCONTRADA);
  const [c] = await db.select().from(classSession).where(eq(classSession.id, input.classId));
  if (!c) throw new UserFacingError(NO_ENCONTRADA);
  const rules = await getBookingRules(db);
  const a = acceso(e, c, now, rules);
  if (!a.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_RESERVA);
  const [r] = await db
    .select({
      b: booking,
      s: { id: student.id, name: student.name, lastName: student.lastName, image: student.image, phone: student.phone },
      rf: { number: reformer.number, label: reformer.label },
      p: { id: studentPackage.id, name: studentPackage.name, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn },
    })
    .from(booking)
    .innerJoin(student, eq(student.id, booking.studentId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
    .where(and(eq(booking.id, input.bookingId), eq(booking.classId, c.id), inArray(booking.status, HOLDING)));
  if (!r) throw new UserFacingError(NO_RESERVA);
  const has = (k: PermissionKey) => e.permissions.has(k);
  const [nota] = await db.select({ text: studentNote.text }).from(studentNote).where(eq(studentNote.studentId, r.s.id));
  const salud = a.salud ? ((await saludDe(db, [r.s.id])).get(r.s.id) ?? null) : null;
  const ilimitado = r.p.classes === null;
  // La misma regla que `cancelBooking` (también la de «el estudio la movió después de que reservó»): la pantalla pregunta
  // con este texto y el servicio lo vuelve a revisar con candado.
  const kind = cancelKind(c.startsAt, now, rules, movidaDespues(c, r.b));
  const cancelar = has('reservas.alumnas') && c.status === 'programada' && r.b.status === 'reservada' && kind !== 'ya_empezo' ? kind : null;
  return {
    reserva: { id: r.b.id, status: r.b.status as AlumnaDeLaClase['reserva']['status'], reformer: r.rf },
    alumna: { id: r.s.id, name: r.s.name, lastName: r.s.lastName, image: r.s.image },
    telefono: has('alumnas.ver') ? r.s.phone : null,
    paquete: {
      name: r.p.name,
      classes: r.p.classes,
      quedan: ilimitado ? null : await balanceOf(db, r.p.id),
      expiresOn: r.p.expiresOn,
      vencido: r.p.expiresOn < studioDate(now),
    },
    salud,
    notaAlumna: nota?.text ?? null,
    puede: {
      cancelar,
      regresar: cancelar === 'tarde' && has('clases.devolver') && !ilimitado,
      ficha: has('alumnas.ver'),
    },
  };
}
```

- [ ] **Paso 4: Correr la prueba**

Run: `P test tests/equipo-alumna-clase.test.ts`
Expected: PASS.

- [ ] **Paso 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/alumna-clase.ts tests/equipo-alumna-clase.test.ts
git commit -m "Panel: la alumna desde la clase, con su paquete, su teléfono y su salud según el permiso de cada puesto"
```

---

---

### Tarea 11: La marca, y el horario por turnos (leer, comparar y vista previa)

Tres piezas que usa todo lo que se guarda en Ajustes y, en especial, el horario de siempre:

1. **La marca** (decisión 13): cada pieza que se lee para editar trae una huella de su valor (`marcaDe`: sha-256 del JSON con las llaves en orden). Al guardar, quien guarda manda la marca de lo que vio; si ya no es la de ahora, no se guarda: `CambioMientrasError` (`code: 'conflict'`, «Alguien cambió esto mientras lo veías.») con lo de ahora en `actual`, para que la pantalla lo enseñe sin recargar. La rama 2 la usa igual (paquetes, políticas).
2. **`compararTurno`** (decisión 4, función pura): con las clases ya creadas de un turno en una fecha y las horas nuevas, dice qué pasa con cada una: no se toca (lo hecho a mano, o del horario con alumnas), se queda, cambia (hora, coach o duración), se cancela o se crea. Con las respuestas del usuario del 2026-12-07 a la revisión del plan: una extra o una cancelada a mano solo se empareja con su misma hora (P2-I3); lo que sobra en pie (las del horario sin alumnas y las ajustadas, juntas, por hora) se empareja en orden con las horas nuevas sin pareja, así nada se cruza (corregido el 2026-12-07: poner las ajustadas al final hacía que una del horario pasara a una hora más temprana que una ajustada y se le encimara); la duración nueva no cuenta en el resumen. **Regla del usuario del 2026-12-08:** una clase del horario con alumnas (alguna reserva que cuenta o alguien en su lista de espera) no se toca y, como una extra, solo ocupa su misma hora (`conAlumnas`).
3. **Leer el horario y la vista previa** (`src/lib/equipo/horario.ts`, permiso `horario.editar`): `leerHorario` da por día y turno lo vigente hoy, los cambios guardados para después y su marca; por día de la semana, **las tres primeras fechas que las alumnas aún no ven** (las que ofrece «desde el…»; el dibujo ofrecía «las tres que siguen», `function fechas` de `p3-linea.js`), las coaches que pueden dar clase y `abreDias` con su marca. `vistaPreviaHorario` dice, sin escribir nada, desde qué fecha empieza, cuántas clases ya creadas se moverían, cambiarían de coach, se quitarían y se crearían, cuáles se quedan como están porque ya tienen alumnas (`seQuedan`) y qué impide guardar si algo quedaría encimado (`choque`).

Lo que decide esta tarea:

- **Desde qué fecha** (regla del usuario del 2026-12-08; manda sobre la regla 7 de la spec y sobre lo que decía la decisión 4): lo que las alumnas ya ven no lo cambia el horario («si esos horarios ya están ofrecidos es porque sí van a pasar»). El horario nuevo de un turno empieza en una fecha de ese día de la semana que las alumnas **aún no ven** (`!veLaAlumna`), de esa fecha a un año. Si ya la ven: «Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.» (campo `desde`, con la primera de ese día que aún no ven; `revisarDesde`, dentro de `revisarEntrada`). Lo que ven se calcula igual al leer, en la vista previa y al guardar (`loQueVen`: hoy, `abreDias` y los días abiertos antes; al guardar, ya con `candadoDeDias`, tarea 12). Cambiar lo ya publicado se hace clase por clase desde Clases (mover, cambiar la coach, cancelar, abrir una clase); no hay casilla para aplicar el horario a lo publicado.
- **Qué fechas toca un cambio:** las de ese día de la semana desde `desde` hasta lo ya creado (`reservas.clases_hasta`, decisión 6), **sin las que las alumnas ya ven** (un día posterior abierto antes, `dia_abierto`, se queda como está). Lo de más allá solo se guarda (`soloSeGuarda`): el reloj lo arma con la versión nueva. Sin `clases_hasta` (el reloj nunca corrió), solo se guarda.
- **Qué clases cuentan:** las del turno en esa fecha que aún no empiezan (el turno sale de su hora de ahora, con `turnoDe`), cada una con si tiene alumnas: una reserva en pie, tomada, perdida o cancelada tarde (`CON_ALGO`: cancelar la clase se la regresaría), o alguien en su lista de espera (`esperando` u `ofrecida`). El equipo puede reservarle a una alumna en un día que ella aún no ve (decisión 5): alguien ya cuenta con esa clase. Las horas nuevas que ya pasaron no se emparejan ni se crean.
- **Encimes:** antes de tocar nada se revisa cómo quedaría el día entero (las clases del otro turno y las ya empezadas incluidas). Si una clase movida, alargada o nueva se encimaría con otra, no se guarda: «El lun 21 dic quedarían encimadas la clase de las 4:30 PM y la de las 5:00 PM. Mueve o cancela una antes de guardar.». Si la otra es una clase con alumnas, el mensaje la nombra: «El lun 21 dic la clase de las 6:00 PM ya tiene alumnas y quedaría encimada con la de las 6:30 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.». `planDelDia` lo devuelve en `choque`: la vista previa lo enseña junto con lo demás (sin error) y el guardado no sigue.
- **Validación** (mensajes claros, con su campo): el día (0 lunes a 6 domingo), el turno, la fecha (real, de ese día de la semana, de hoy a un año y que las alumnas aún no vean), las horas (formato, sin repetir, del turno: la mañana antes de las 2:00 PM y la tarde desde las 2:00 PM, sin pasar de la medianoche y sin encimarse entre ellas), la duración (30 a 120 minutos; si no viene, la más común del horario de esta semana, `loadEstudio(db, now).minutos`, tarea 4) y la coach (con horas es obligatoria y tiene que ser instructora en el equipo; sin horas, se quita el turno y la coach no importa).
- **Las coaches** para elegir: las fichas de instructora que siguen en el equipo, en su orden (las fundadoras no dan clases, como en `changeClassCoach`).
- **La marca de un turno** es la de todas sus versiones (fecha y horas): no cambia sola cuando pasa el día y cambia con cualquier guardado del turno. Los cambios que se enseñan son los que difieren de la versión anterior (una versión igual a la de antes no se enseña como cambio; la tarea 12 explica por qué existe).

**Files:**
- Create: `src/lib/ajustes/marca.ts`
- Create: `src/lib/booking/horario-cambio.ts` (`compararTurno` y lo que comparten la lectura, la vista previa y el guardado: `LoQueVen`, `loQueVen`, `fechasSinVer`, `revisarDesde`, `resumirCambios`, `sumarResumen`, `fechasPorAplicar`, `planDelDia`)
- Create: `src/lib/equipo/horario.ts` (`leerHorario`, `vistaPreviaHorario`, la validación y la lectura de versiones)
- Create: `tests/helpers/horario.ts` (la semana de prueba; la usan también las tareas 12 y 13)
- Test: `tests/ajustes-marca.test.ts`, `tests/booking-horario-cambio.test.ts`, `tests/equipo-horario.test.ts`

Nombres de la migración (tarea 2) que usa esta tarea: `scheduleVersion` (`id`, `weekday`, `turno`, `desde`, `createdBy`, `createdAt`), `scheduleSlot.versionId` (el renglón conserva `weekday`, `startTime`, `coachId`, `durationMinutes` y `active`), `classSession.extra`, `classSession.ajustadaAt`, `classSession.cancelledBy`, `classSession.cancelOrigen` y `diaAbierto` (`localDate`, `lote`, `por`, `createdAt`). De la tarea 3, `diasAbiertos` y `veLaAlumna`; de la 4, el reloj (`generateSessionsIfDue`) que crea hasta hoy + `abreDias` + 7 y solo fechas nuevas.

- [ ] **Paso 1: Escribir las pruebas de la marca**

```ts
// tests/ajustes-marca.test.ts
import { describe, expect, it } from 'vitest';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { ConflictError, UserFacingError } from '@/lib/errors';

describe('la marca de lo que se leyó', () => {
  it('no depende del orden de las llaves, sí de los valores y del orden de las listas', () => {
    expect(marcaDe({ a: 1, b: { c: 'x', d: [1, 2] } })).toBe(marcaDe({ b: { d: [1, 2], c: 'x' }, a: 1 }));
    expect(marcaDe({ a: 1 })).not.toBe(marcaDe({ a: 2 }));
    expect(marcaDe([1, 2])).not.toBe(marcaDe([2, 1]));
    expect(marcaDe(7)).not.toBe(marcaDe('7'));
    expect(marcaDe(7)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('una fecha vale lo mismo que su texto ISO, y lo que no está es igual a lo indefinido', () => {
    const d = new Date('2026-12-07T16:00:00.000Z');
    expect(marcaDe({ cuando: d })).toBe(marcaDe({ cuando: '2026-12-07T16:00:00.000Z' }));
    expect(marcaDe({ a: 1, b: undefined })).toBe(marcaDe({ a: 1 }));
    expect(marcaDe(undefined)).toBe(marcaDe(null));
  });

  it('el error del cambio mientras lo veía es un conflicto, con lo de ahora', () => {
    const err = new CambioMientrasError({ valor: 3 });
    expect(err).toBeInstanceOf(ConflictError);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.code).toBe('conflict');
    expect(err.message).toBe(MIENTRAS_LO_VEIAS);
    expect(MIENTRAS_LO_VEIAS).toBe('Alguien cambió esto mientras lo veías.');
    expect(err.actual).toEqual({ valor: 3 });
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/ajustes-marca.test.ts`
Expected: FAIL (no existe `@/lib/ajustes/marca`).

- [ ] **Paso 3: Escribir `src/lib/ajustes/marca.ts`**

```ts
import { createHash } from 'node:crypto';
import { ConflictError } from '@/lib/errors';

/*
 * «Dos personas a la vez» (decisión 13 del plan de la 2b): cada pieza que se lee para editar trae su marca (la huella de
 * su valor). Al guardar se manda la marca de lo que se vio; si ya no es la de ahora, no se guarda y se devuelve lo de ahora.
 * Pieza por pieza: un cambio a otro turno o a otra regla no estorba.
 */

export const MIENTRAS_LO_VEIAS = 'Alguien cambió esto mientras lo veías.';

/** El valor con las llaves en orden (y las fechas como texto ISO), para que la huella no dependa del orden. */
function ordenado(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(ordenado);
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(o)
        .sort()
        .filter((k) => o[k] !== undefined)
        .map((k) => [k, ordenado(o[k])]),
    );
  }
  return v;
}

/** La marca de un valor: sha-256 de su JSON con las llaves en orden. */
export function marcaDe(valor: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(ordenado(valor) ?? null))
    .digest('hex');
}

/** Lo que se guardaba cambió desde que se leyó. `actual`: lo de ahora, con su marca nueva, para enseñarlo sin recargar. */
export class CambioMientrasError extends ConflictError {
  constructor(readonly actual: unknown) {
    super(MIENTRAS_LO_VEIAS);
    this.name = 'CambioMientrasError';
  }
}
```

- [ ] **Paso 4: Correrla**

Run: `P test tests/ajustes-marca.test.ts`
Expected: PASS.

- [ ] **Paso 5: Escribir las pruebas de `compararTurno`**

```ts
// tests/booking-horario-cambio.test.ts
import { describe, expect, it } from 'vitest';
import { compararTurno, resumirCambios, type CambioDeClase, type ClaseDelTurno, type HoraNueva } from '@/lib/booking/horario-cambio';

/** Una clase del turno: por omisión de José, de 50 minutos, en pie, del horario (ni extra ni ajustada) y sin alumnas. */
const clase = (time: string, o: Partial<ClaseDelTurno> = {}): ClaseDelTurno => ({
  id: `c${time}`, time, coachId: 'jose', durationMinutes: 50, status: 'programada', extra: false, ajustada: false, conAlumnas: false, cancelOrigen: null, ...o,
});
const hora = (time: string, coachId = 'jose', durationMinutes = 50): HoraNueva => ({ slotId: `s${time}`, time, coachId, durationMinutes });

/** Cada cambio en una línea corta, en orden, para comparar sin depender del orden en que salen. */
const ver = (cambios: CambioDeClase[]) =>
  cambios
    .map((c) => {
      switch (c.tipo) {
        case 'mano':
          return `mano ${c.classId}${c.ocupa ? ` ocupa ${c.ocupa.time}` : ''}`;
        case 'conAlumnas':
          return `conAlumnas ${c.classId}${c.ocupa ? ` ocupa ${c.ocupa.time}` : ''}`;
        case 'queda':
          return `queda ${c.classId}`;
        case 'cambia':
          return `cambia ${c.classId} a ${c.nueva.time} ${c.nueva.coachId} ${c.nueva.durationMinutes}${c.mover ? ' mover' : ''}${c.coach ? ' coach' : ''}${c.duracion ? ' duracion' : ''}`;
        case 'cancelar':
          return `cancelar ${c.classId}`;
        case 'crear':
          return `crear ${c.nueva.time} ${c.nueva.coachId}`;
      }
    })
    .sort();

describe('compararTurno (decisión 4)', () => {
  it('el ejemplo del usuario: lunes 6, 7 y 8 PM con José pasa a 7 y 8 PM con Andy', () => {
    const cambios = compararTurno([clase('18:00'), clase('19:00'), clase('20:00')], [hora('19:00', 'andy'), hora('20:00', 'andy')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 19:00 andy 50 coach', 'cambia c20:00 a 20:00 andy 50 coach', 'cancelar c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
  });

  it('lo que no cambia se queda', () => {
    const cambios = compararTurno([clase('18:00'), clase('19:00')], [hora('18:00'), hora('19:00')]);
    expect(ver(cambios)).toEqual(['queda c18:00', 'queda c19:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
  });

  it('la duración nueva no cuenta en el resumen', async () => {
    // Decidido por el usuario el 2026-12-07 (revisión del plan, P2-M5). Desde la regla del 2026-12-08 no hay aviso: las
    // clases que cambian no tienen alumnas.
    const cambios = compararTurno([clase('18:00')], [hora('18:00', 'jose', 45)]);
    expect(ver(cambios)).toEqual(['cambia c18:00 a 18:00 jose 45 duracion']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
  });

  it('primero misma hora con misma hora; lo que sobra, en orden (la primera con la primera)', () => {
    expect(ver(compararTurno([clase('17:00'), clase('18:00')], [hora('19:00'), hora('20:00')]))).toEqual([
      'cambia c17:00 a 19:00 jose 50 mover',
      'cambia c18:00 a 20:00 jose 50 mover',
    ]);
    const cambios = compararTurno([clase('18:00'), clase('19:00'), clase('20:00')], [hora('17:00', 'andy'), hora('19:00', 'andy'), hora('20:00', 'andy'), hora('21:00', 'andy')]);
    expect(ver(cambios)).toEqual([
      'cambia c18:00 a 17:00 andy 50 mover coach',
      'cambia c19:00 a 19:00 andy 50 coach',
      'cambia c20:00 a 20:00 andy 50 coach',
      'crear 21:00 andy',
    ]);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 3, cancelar: 0, crear: 1 });
  });

  it('una hora nueva sin clase crea la suya', () => {
    expect(ver(compararTurno([], [hora('18:00'), hora('19:00')]))).toEqual(['crear 18:00 jose', 'crear 19:00 jose']);
  });

  it('una extra solo se empareja con su misma hora y nunca se toca', () => {
    expect(ver(compararTurno([clase('18:00'), clase('21:00', { extra: true, coachId: 'gaby' })], [hora('19:00', 'andy'), hora('21:00', 'andy')]))).toEqual([
      'cambia c18:00 a 19:00 andy 50 mover coach',
      'mano c21:00 ocupa 21:00',
    ]);
    // Con otra hora libre, la extra no la toma: la hora crea su clase y la extra se queda como está.
    expect(ver(compararTurno([clase('21:00', { extra: true, coachId: 'gaby' })], [hora('19:00')]))).toEqual(['crear 19:00 jose', 'mano c21:00']);
  });

  it('una ajustada a mano gana y puede quedarse con una hora nueva distinta al emparejar en orden', () => {
    const cambios = compararTurno([clase('18:30', { ajustada: true }), clase('19:00'), clase('20:00')], [hora('18:00'), hora('19:00'), hora('20:00')]);
    expect(ver(cambios)).toEqual(['mano c18:30 ocupa 18:00', 'queda c19:00', 'queda c20:00']);
  });

  it('una cancelada a mano ocupa su hora: no se crea otra (también las canceladas de antes, sin origen)', () => {
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'clase' }), clase('19:00')], [hora('18:00', 'andy'), hora('19:00', 'andy')]))).toEqual([
      'cambia c19:00 a 19:00 andy 50 coach',
      'mano c18:00 ocupa 18:00',
    ]);
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: null })], [hora('18:00')]))).toEqual(['mano c18:00 ocupa 18:00']);
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'tarde' })], [hora('18:00')]))).toEqual(['mano c18:00 ocupa 18:00']);
  });

  it('una cancelada a mano solo ocupa su misma hora: no le quita la hora a una clase con reservas', () => {
    // Revisión del plan, P2-I3 (decidido por el usuario el 2026-12-07). La de las 6 la canceló el equipo y la de las 7 tiene
    // reservas; el horario nuevo es solo 8 PM: la de las 7 pasa a las 8 con sus reservas y nada se cancela (antes, la
    // cancelada se quedaba con las 8 y la de las 7 se cancelaba).
    const cambios = compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'clase' }), clase('19:00')], [hora('20:00')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 20:00 jose 50 mover', 'mano c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    // Sola, una cancelada a mano de otra hora no aparta nada: la hora nueva crea su clase.
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: null })], [hora('20:00')]))).toEqual(['crear 20:00 jose', 'mano c18:00']);
  });

  it('lo que sobra en pie (del horario y ajustadas, juntas) va en orden de hora: no se cruzan', () => {
    // Corregido el 2026-12-07: con las ajustadas al final, la de las 7:30 se iba a las 6:00 y quedaba encimada con la
    // ajustada de las 6:30. En orden, la ajustada se queda en su hora y ocupa las 6:00; la de las 7:30 pasa a las 8:00.
    const cambios = compararTurno([clase('18:30', { ajustada: true }), clase('19:30')], [hora('18:00'), hora('20:00')]);
    expect(ver(cambios)).toEqual(['cambia c19:30 a 20:00 jose 50 mover', 'mano c18:30 ocupa 18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    // Con una sola hora nueva, la primera en orden (la ajustada) la ocupa sin moverse y la del horario que sobra se cancela.
    expect(ver(compararTurno([clase('18:30', { ajustada: true }), clase('19:00')], [hora('20:00')]))).toEqual(['cancelar c19:00', 'mano c18:30 ocupa 20:00']);
    expect(ver(compararTurno([clase('18:30', { ajustada: true }), clase('19:00')], [hora('20:00'), hora('21:00')]))).toEqual([
      'cambia c19:00 a 21:00 jose 50 mover',
      'mano c18:30 ocupa 20:00',
    ]);
  });

  it('las canceladas por un horario anterior no cuentan', () => {
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'horario' })], [hora('18:00')]))).toEqual(['crear 18:00 jose']);
    // A la misma hora, una cancelada por horario y una en pie: solo cuenta la en pie.
    expect(
      ver(compararTurno([clase('18:00', { id: 'vieja', status: 'cancelada', cancelOrigen: 'horario' }), clase('18:00', { id: 'nueva' })], [hora('18:00', 'andy')])),
    ).toEqual(['cambia nueva a 18:00 andy 50 coach']);
  });

  it('dos a la misma hora (en pie y cancelada a mano): la en pie se empareja y la otra no se toca', () => {
    expect(
      ver(compararTurno([clase('18:00', { id: 'b', status: 'cancelada', cancelOrigen: 'clase' }), clase('18:00', { id: 'a' })], [hora('18:00', 'andy')])),
    ).toEqual(['cambia a a 18:00 andy 50 coach', 'mano b']);
  });

  it('quitar el turno: las del horario se cancelan; lo hecho a mano se queda', () => {
    const cambios = compararTurno(
      [clase('18:00', { ajustada: true }), clase('19:00'), clase('20:00', { status: 'cancelada', cancelOrigen: 'dia' }), clase('21:00', { extra: true })],
      [],
    );
    expect(ver(cambios)).toEqual(['cancelar c19:00', 'mano c18:00', 'mano c20:00', 'mano c21:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 1, crear: 0 });
  });

  it('una del horario con alumnas no se toca y solo ocupa su misma hora (regla del usuario del 2026-12-08)', () => {
    // Sin hora nueva: se queda como está (no se cancela) y las demás se acomodan.
    const cambios = compararTurno([clase('18:00', { conAlumnas: true }), clase('19:00'), clase('20:00')], [hora('19:00', 'andy'), hora('20:00', 'andy')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 19:00 andy 50 coach', 'cambia c20:00 a 20:00 andy 50 coach', 'conAlumnas c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 2, cancelar: 0, crear: 0 });
    // A su misma hora con otra coach: no le cambia la coach, pero esa hora no crea otra clase.
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true })], [hora('18:00', 'andy')]))).toEqual(['conAlumnas c18:00 ocupa 18:00']);
    // A su misma hora e igual: se queda (toma el renglón nuevo, nada más).
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true })], [hora('18:00')]))).toEqual(['queda c18:00']);
  });

  it('una del horario con alumnas no aparta otra hora: la que sobra en pie la toma (y si se le encima, lo frena el guardado)', () => {
    // Sin alumnas, la de las 6 iría a las 6:30 y la de las 7 a las 8. Con alumnas, la de las 6 se queda y la de las 7 toma
    // las 6:30: queda encimada con la de las 6 y `planDelDia` lo dice en `choque` (tareas 11 y 12).
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true }), clase('19:00')], [hora('18:30'), hora('20:00')]))).toEqual([
      'cambia c19:00 a 18:30 jose 50 mover',
      'conAlumnas c18:00',
      'crear 20:00 jose',
    ]);
  });

  it('lo hecho a mano con alumnas sigue su regla de siempre', () => {
    // La ajustada se queda en su hora y puede ocupar otra al emparejar en orden; la extra, solo su misma hora.
    expect(ver(compararTurno([clase('18:30', { ajustada: true, conAlumnas: true }), clase('19:00'), clase('20:00')], [hora('18:00'), hora('19:00'), hora('20:00')]))).toEqual([
      'mano c18:30 ocupa 18:00',
      'queda c19:00',
      'queda c20:00',
    ]);
    expect(ver(compararTurno([clase('21:00', { extra: true, conAlumnas: true })], [hora('19:00')]))).toEqual(['crear 19:00 jose', 'mano c21:00']);
  });
});
```

- [ ] **Paso 6: Correrla y ver que falla**

Run: `P test tests/booking-horario-cambio.test.ts`
Expected: FAIL (no existe `@/lib/booking/horario-cambio`).

- [ ] **Paso 7: Escribir `src/lib/booking/horario-cambio.ts`**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { readState } from '@/lib/system-state';
import type { CancelOrigen } from './class-cancel';
import type { ClassRow } from './core';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { getBookingRules, type BookingRules } from './rules';
import { addDays, dayLabelShort, laHora, studioDate, studioInstant, studioTime, weekdayOf } from './time';
import { turnoDe, type Turno } from './turno';

/*
 * Lo que un horario nuevo le hace a las clases ya creadas (decisión 4 del plan de la 2b, con la regla del usuario del
 * 2026-12-08: empieza en una fecha que las alumnas aún no ven y solo toca fechas que aún no ven; una clase con alumnas no
 * se toca). Aquí, lo que comparten la lectura (`leerHorario`: las fechas que ofrece), la vista previa (`vistaPreviaHorario`,
 * no escribe) y el guardado (`aplicarTurno`, tarea 12): qué días ven, qué fechas toca, qué clases cuentan, cómo se
 * emparejan y si el día quedaría encimado.
 */

const MIN = 60_000;

/** Reservas con las que una alumna ya cuenta con la clase: en pie, tomada, perdida o cancelada tarde (cancelar la clase se la regresaría). */
const CON_ALGO = ['reservada', 'tomada', 'falta', 'cancelada_tarde'];
/** Alguien en la lista de espera de la clase. */
const EN_ESPERA = ['esperando', 'ofrecida'];

/**
 * Lo que hace falta para saber qué días ven las alumnas (`veLaAlumna`): hoy, `abreDias` y los días abiertos antes. Se
 * calcula igual al leer, en la vista previa y al guardar (ahí, ya con `candadoDeDias`: «Abrir ya» no se cuela).
 */
export type LoQueVen = { today: string; rules: Pick<BookingRules, 'abreDias'>; abiertos: ReadonlySet<string> };

export async function loQueVen(db: DbOrTx, now: Date): Promise<LoQueVen> {
  const today = studioDate(now);
  return { today, rules: await getBookingRules(db), abiertos: await diasAbiertos(db, today) };
}

/** Las `n` primeras fechas de ese día de la semana (desde mañana) que las alumnas aún no ven: las que ofrece «desde el…». */
export function fechasSinVer(weekday: number, ven: LoQueVen, n = 3): string[] {
  const out: string[] = [];
  // Termina: los días abiertos antes son pocos y `abreDias` llega a 60.
  for (let f = addDays(ven.today, (weekday - weekdayOf(ven.today) + 7) % 7 || 7); out.length < n; f = addDays(f, 7)) {
    if (!veLaAlumna(f, ven.today, ven.rules, ven.abiertos)) out.push(f);
  }
  return out;
}

/**
 * El horario nuevo empieza en una fecha que las alumnas aún no ven (regla del usuario del 2026-12-08: lo que ya ven va a
 * pasar). Si ya la ven, el error dice la primera fecha de ese día de la semana que aún no ven.
 */
export function revisarDesde(desde: string, ven: LoQueVen): void {
  if (!veLaAlumna(desde, ven.today, ven.rules, ven.abiertos)) return;
  const primera = fechasSinVer(weekdayOf(desde), ven, 1)[0];
  throw new UserFacingError(`Las alumnas ya ven ese día; el horario nuevo puede empezar desde el ${dayLabelShort(primera).toLowerCase()}.`, 'desde');
}

/**
 * Una clase ya creada del turno, con lo que importa para emparejarla. `ajustada`: Gerencia la movió o le cambió la coach.
 * `conAlumnas`: alguna reserva que cuenta (`CON_ALGO`) o alguien en su lista de espera.
 */
export type ClaseDelTurno = {
  id: string;
  time: string;
  coachId: string;
  durationMinutes: number;
  status: 'programada' | 'cancelada';
  extra: boolean;
  ajustada: boolean;
  conAlumnas: boolean;
  cancelOrigen: CancelOrigen | null;
};

/** Una hora del horario nuevo. `slotId`: su renglón (null en la vista previa, que no guarda nada). */
export type HoraNueva = { slotId: string | null; time: string; coachId: string; durationMinutes: number };

/**
 * Qué pasa con cada clase y con cada hora nueva:
 * - `mano`: hecha a mano (extra, ajustada o cancelada que no fue por horario); no se toca. `ocupa`: la hora nueva que se
 *   queda con ella (esa hora no crea otra clase).
 * - `conAlumnas`: del horario, en pie y con alumnas (regla del usuario del 2026-12-08: alguien ya cuenta con ella); no se
 *   toca y no es como el horario nuevo. `ocupa`: la hora nueva de su misma hora, si hay (esa hora no crea otra clase).
 *   Si su hora nueva es igual (hora, coach y duración), es `queda`.
 * - `queda`: emparejada con una hora igual (misma hora, coach y duración).
 * - `cambia`: sin alumnas y emparejada con otra hora (`mover`, se mueve), otra coach (`coach`) u otra duración
 *   (`duracion`, no cuenta en `ResumenCambio`).
 * - `cancelar`: del horario, sin alumnas y sin pareja; se cancela como «Cancelar una clase» (`cancel_origen = 'horario'`).
 * - `crear`: hora nueva sin pareja; crea su clase.
 */
export type CambioDeClase =
  | { tipo: 'mano'; classId: string; ocupa: HoraNueva | null }
  | { tipo: 'conAlumnas'; classId: string; ocupa: HoraNueva | null }
  | { tipo: 'queda'; classId: string; nueva: HoraNueva }
  | { tipo: 'cambia'; classId: string; nueva: HoraNueva; mover: boolean; coach: boolean; duracion: boolean }
  | { tipo: 'cancelar'; classId: string }
  | { tipo: 'crear'; nueva: HoraNueva };

/** Cuántas clases se mueven, cambian de coach, se cancelan y se crean. Una que se mueve con otra coach cuenta en las dos. */
export type ResumenCambio = { mover: number; coach: number; cancelar: number; crear: number };

/**
 * Compara las clases ya creadas de un turno en una fecha con las horas nuevas (decisión 4):
 * 1. Las canceladas por un horario anterior no cuentan.
 * 2. Misma hora con misma hora (si a esa hora hay una en pie y una cancelada a mano, la en pie primero; la otra no se toca).
 * 3. Lo que sobra en pie (las del horario sin alumnas y las ajustadas, juntas, por hora e id) se empareja en orden con las
 *    horas nuevas sin pareja (la primera con la primera): así se conserva el orden y nada se cruza. La del horario se
 *    mueve; la ajustada se queda en su hora y no se toca, pero ocupa esa hora nueva (ya no crea otra clase). Una extra, una
 *    cancelada a mano o una del horario con alumnas no entra aquí: solo se empareja con su misma hora (paso 2) y, si no, se
 *    queda como está sin apartar ninguna hora (revisión del plan, P2-I3, decidido por el usuario el 2026-12-07; la de
 *    alumnas, regla del usuario del 2026-12-08).
 * 4. Sin pareja: la del horario sin alumnas se cancela; las demás se quedan. Hora nueva sin pareja: se crea.
 * Una ajustada se queda en su hora aunque ocupe otra, y una extra o una con alumnas no se mueve: una del horario que se
 * mueve, o una hora nueva, puede quedar encimada con alguna de ellas. Eso lo dice `revisarEncimes` antes de guardar (con su
 * mensaje), como cualquier otro encime.
 */
export function compararTurno(existentes: ClaseDelTurno[], nuevas: HoraNueva[]): CambioDeClase[] {
  const out: CambioDeClase[] = [];
  const cuentan = existentes.filter((c) => !(c.status === 'cancelada' && c.cancelOrigen === 'horario'));
  const aMano = (c: ClaseDelTurno) => c.extra || c.ajustada || c.status === 'cancelada';
  // Del horario, en pie y con alumnas: no se toca y solo ocupa su misma hora. Lo hecho a mano con alumnas sigue su regla.
  const fijaPorAlumnas = (c: ClaseDelTurno) => !aMano(c) && c.conAlumnas;
  const emparejar = (c: ClaseDelTurno, h: HoraNueva): CambioDeClase => {
    if (aMano(c)) return { tipo: 'mano', classId: c.id, ocupa: h };
    const mover = c.time !== h.time;
    const coach = c.coachId !== h.coachId;
    const duracion = c.durationMinutes !== h.durationMinutes;
    if (!mover && !coach && !duracion) return { tipo: 'queda', classId: c.id, nueva: h };
    if (c.conAlumnas) return { tipo: 'conAlumnas', classId: c.id, ocupa: h };
    return { tipo: 'cambia', classId: c.id, nueva: h, mover, coach, duracion };
  };
  const usadas = new Set<string>();
  const sinPareja: HoraNueva[] = [];
  for (const h of [...nuevas].sort((a, b) => a.time.localeCompare(b.time))) {
    const ahi = cuentan
      .filter((c) => c.time === h.time && !usadas.has(c.id))
      .sort((a, b) => (a.status === b.status ? a.id.localeCompare(b.id) : a.status === 'programada' ? -1 : 1));
    if (ahi.length === 0) {
      sinPareja.push(h);
      continue;
    }
    out.push(emparejar(ahi[0], h));
    // A una misma hora solo puede haber una en pie (índice de la base): las demás son canceladas a mano y no se tocan.
    for (const c of ahi) usadas.add(c.id);
    for (const c of ahi.slice(1)) out.push({ tipo: 'mano', classId: c.id, ocupa: null });
  }
  const quedan = cuentan.filter((c) => !usadas.has(c.id)).sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  // Una extra, una cancelada a mano o una del horario con alumnas solo se empareja con su misma hora (paso 2): aquí se
  // queda como está y no aparta nada.
  const fijas = quedan.filter((c) => c.extra || c.status === 'cancelada' || fijaPorAlumnas(c));
  // Paso 3: las en pie que sobran (del horario sin alumnas y ajustadas, juntas y por hora), en orden con las horas sin
  // pareja. Juntas y no las ajustadas al final: así una del horario nunca pasa antes que una ajustada más temprana.
  const enPie = quedan.filter((c) => !c.extra && c.status === 'programada' && !fijaPorAlumnas(c));
  let i = 0;
  for (const c of enPie) {
    const h = sinPareja[i];
    if (h) {
      out.push(emparejar(c, h));
      i++;
    } else {
      out.push(aMano(c) ? { tipo: 'mano', classId: c.id, ocupa: null } : { tipo: 'cancelar', classId: c.id });
    }
  }
  for (const c of fijas) out.push(fijaPorAlumnas(c) ? { tipo: 'conAlumnas', classId: c.id, ocupa: null } : { tipo: 'mano', classId: c.id, ocupa: null });
  for (const h of sinPareja.slice(i)) out.push({ tipo: 'crear', nueva: h });
  return out;
}

export function resumirCambios(cambios: CambioDeClase[]): ResumenCambio {
  const r: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  for (const c of cambios) {
    if (c.tipo === 'cambia') {
      if (c.mover) r.mover++;
      if (c.coach) r.coach++;
    } else if (c.tipo === 'cancelar') r.cancelar++;
    else if (c.tipo === 'crear') r.crear++;
  }
  return r;
}

export function sumarResumen(a: ResumenCambio, b: ResumenCambio): ResumenCambio {
  return { mover: a.mover + b.mover, coach: a.coach + b.coach, cancelar: a.cancelar + b.cancelar, crear: a.crear + b.crear };
}

/**
 * Las fechas ya creadas que toca un cambio desde `desde` (una fecha de ese día de la semana que las alumnas aún no ven,
 * `revisarDesde`): de `desde` a lo que ya creó el reloj (`reservas.clases_hasta`, decisión 6), cada 7 días, **sin las que
 * las alumnas ya ven** (un día posterior abierto antes no se toca; regla del usuario del 2026-12-08). Lo de más allá solo
 * se guarda: el reloj lo arma con la versión nueva. Sin `clases_hasta`, ninguna.
 */
export async function fechasPorAplicar(db: DbOrTx, desde: string, ven: LoQueVen): Promise<string[]> {
  const hasta = await readState<string>(db, 'reservas.clases_hasta');
  if (!hasta) return [];
  const out: string[] = [];
  for (let f = desde; f <= hasta; f = addDays(f, 7)) if (!veLaAlumna(f, ven.today, ven.rules, ven.abiertos)) out.push(f);
  return out;
}

const delTurno = (c: ClassRow, conAlumnas: boolean): ClaseDelTurno => ({
  id: c.id,
  time: studioTime(c.startsAt),
  coachId: c.coachId,
  durationMinutes: c.durationMinutes,
  status: c.status as ClaseDelTurno['status'],
  extra: c.extra,
  ajustada: c.ajustadaAt !== null,
  conAlumnas,
  cancelOrigen: c.cancelOrigen as CancelOrigen | null,
});

/** De `ids`, las clases con alumnas: alguna reserva que cuenta (`CON_ALGO`) o alguien en su lista de espera. */
async function clasesConAlumnas(db: DbOrTx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const reservas = await db.selectDistinct({ id: booking.classId }).from(booking).where(and(inArray(booking.classId, ids), inArray(booking.status, CON_ALGO)));
  const espera = await db
    .selectDistinct({ id: waitlistEntry.classId })
    .from(waitlistEntry)
    .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, EN_ESPERA)));
  return new Set([...reservas, ...espera].map((r) => r.id));
}

/**
 * El plan de una fecha: las clases de ese día (todas, para revisar encimes), qué pasa con las del turno que aún no empiezan
 * (con quién tiene alumnas, leído aquí: al guardar, ya con las clases bloqueadas) y las horas nuevas que no han pasado.
 * `choque`: si el día quedaría encimado, el mensaje (el guardado no sigue; la vista previa lo enseña). No escribe nada.
 */
export async function planDelDia(
  db: DbOrTx,
  fecha: string,
  turno: Turno,
  nuevas: HoraNueva[],
  now: Date,
): Promise<{ delDia: ClassRow[]; cambios: CambioDeClase[]; choque: string | null }> {
  const delDia = await db.select().from(classSession).where(eq(classSession.localDate, fecha));
  const porEmpezar = delDia.filter((c) => c.startsAt.getTime() > now.getTime() && turnoDe(studioTime(c.startsAt)) === turno);
  const conAlumnas = await clasesConAlumnas(db, porEmpezar.map((c) => c.id));
  const existentes = porEmpezar.map((c) => delTurno(c, conAlumnas.has(c.id)));
  const porVenir = nuevas.filter((h) => studioInstant(fecha, h.time).getTime() > now.getTime());
  const cambios = compararTurno(existentes, porVenir);
  return { delDia, cambios, choque: revisarEncimes(fecha, delDia, cambios) };
}

/**
 * Cómo quedaría el día entero (las del otro turno y las ya empezadas, como están). Si una clase movida, con otra duración o
 * nueva se encimaría con otra, da el mensaje (y si la otra tiene alumnas, la nombra: esa no la cambia el horario). Un
 * encime entre dos que no cambian no es de este cambio y no lo frena.
 */
function revisarEncimes(fecha: string, delDia: ClassRow[], cambios: CambioDeClase[]): string | null {
  const porClase = new Map<string, CambioDeClase>();
  for (const c of cambios) if (c.tipo !== 'crear') porClase.set(c.classId, c);
  type Tramo = { ini: number; fin: number; time: string; nuevo: boolean; conAlumnas: boolean };
  const tramo = (time: string, minutos: number, nuevo: boolean, conAlumnas = false): Tramo => {
    const ini = studioInstant(fecha, time).getTime();
    return { ini, fin: ini + minutos * MIN, time, nuevo, conAlumnas };
  };
  const tramos: Tramo[] = [];
  for (const c of delDia) {
    if (c.status !== 'programada') continue;
    const cambio = porClase.get(c.id);
    if (cambio?.tipo === 'cancelar') continue;
    if (cambio?.tipo === 'queda') tramos.push(tramo(cambio.nueva.time, cambio.nueva.durationMinutes, false));
    else if (cambio?.tipo === 'cambia') tramos.push(tramo(cambio.nueva.time, cambio.nueva.durationMinutes, cambio.mover || cambio.duracion));
    else tramos.push(tramo(studioTime(c.startsAt), c.durationMinutes, false, cambio?.tipo === 'conAlumnas'));
  }
  for (const c of cambios) if (c.tipo === 'crear') tramos.push(tramo(c.nueva.time, c.nueva.durationMinutes, true));
  tramos.sort((a, b) => a.ini - b.ini);
  const dia = dayLabelShort(fecha).toLowerCase();
  for (let i = 0; i < tramos.length; i++) {
    for (let j = i + 1; j < tramos.length && tramos[j].ini < tramos[i].fin; j++) {
      const [a, b] = [tramos[i], tramos[j]];
      if (!a.nuevo && !b.nuevo) continue;
      const fija = a.conAlumnas ? a : b.conAlumnas ? b : null;
      if (fija) {
        const otra = fija === a ? b : a;
        return `El ${dia} la clase de ${laHora(fija.time)} ya tiene alumnas y quedaría encimada con la de ${laHora(otra.time)} del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.`;
      }
      return `El ${dia} quedarían encimadas la clase de ${laHora(a.time)} y la de ${laHora(b.time)}. Mueve o cancela una antes de guardar.`;
    }
  }
  return null;
}
```

- [ ] **Paso 8: Correrla**

Run: `P test tests/booking-horario-cambio.test.ts`
Expected: PASS.

- [ ] **Paso 9: La semana de prueba** (`tests/helpers/horario.ts`, la usan las pruebas de esta tarea y de las tareas 12 y 13)

```ts
// tests/helpers/horario.ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import type { Turno } from '@/lib/booking/turno';
import { at, makeStudio, type Studio } from './booking';

/** La versión «desde siempre» que la migración les da a las horas de antes. */
export const SIEMPRE = '2000-01-01';
/** Lunes 7 de diciembre de 2026, 10:00 AM en Cancún. */
export const LUNES = at('2026-12-07', '10:00');

/** Una versión de un turno con sus horas (sin horas, quita el turno), como la guardaría `guardarHorario`. */
export async function version(
  db: Db,
  v: { weekday: number; turno: Turno; desde: string; horas: string[]; coachId: string; durationMinutes?: number },
): Promise<string> {
  const [row] = await db.insert(scheduleVersion).values({ weekday: v.weekday, turno: v.turno, desde: v.desde }).returning({ id: scheduleVersion.id });
  if (v.horas.length > 0) {
    await db
      .insert(scheduleSlot)
      .values(v.horas.map((startTime) => ({ versionId: row.id, weekday: v.weekday, startTime, coachId: v.coachId, durationMinutes: v.durationMinutes ?? 50 })));
  }
  return row.id;
}

export type Semana = { studio: Studio; jose: string; andy: string; ross: string; ximena: string; ida: string };

/**
 * El estudio de las pruebas del horario. Dan clases Gaby (de `makeStudio`), José, Andy y Ross; Ximena es fundadora e Ida
 * ya no está. Lunes: Ross a las 8 y 9 AM, José a las 6, 7 y 8 PM; miércoles: José a las 6 y 7 PM. El reloj corre el lunes
 * 7 a las 10:00 y crea del 7 al 21 (`abreDias` 7 + 7): el lunes 7 solo la tarde (la mañana ya pasó), los lunes 14 y 21
 * completos y los miércoles 9 y 16.
 */
export async function semanaDePrueba(db: Db): Promise<Semana> {
  const studio = await makeStudio(db);
  const [jose, andy, ross, ximena, ida] = await db
    .insert(teamMember)
    .values([
      { name: 'José', role: 'Instructor', kind: 'instructora', sortOrder: 2 },
      { name: 'Andy', role: 'Instructora', kind: 'instructora', sortOrder: 3 },
      { name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 4 },
      { name: 'Ximena', role: 'Co-Fundadora', kind: 'fundadora', sortOrder: 5 },
      { name: 'Ida', role: 'Instructora', kind: 'instructora', sortOrder: 6, removedAt: LUNES },
    ])
    .returning({ id: teamMember.id });
  await version(db, { weekday: 0, turno: 'manana', desde: SIEMPRE, horas: ['08:00', '09:00'], coachId: ross.id });
  await version(db, { weekday: 0, turno: 'tarde', desde: SIEMPRE, horas: ['18:00', '19:00', '20:00'], coachId: jose.id });
  await version(db, { weekday: 2, turno: 'tarde', desde: SIEMPRE, horas: ['18:00', '19:00'], coachId: jose.id });
  await generateSessionsIfDue(db, LUNES);
  return { studio, jose: jose.id, andy: andy.id, ross: ross.id, ximena: ximena.id, ida: ida.id };
}

/** La clase de esa fecha y hora (la que está en pie, si a esa hora también hay una cancelada). */
export async function claseEn(db: Db, fecha: string, time: string) {
  const rows = await db.select().from(classSession).where(eq(classSession.startsAt, at(fecha, time)));
  const c = rows.find((r) => r.status === 'programada') ?? rows[0];
  if (!c) throw new Error(`No hay clase el ${fecha} a las ${time}`);
  return c;
}
```

- [ ] **Paso 10: Escribir las pruebas de leer el horario y de la vista previa**

```ts
// tests/equipo-horario.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { count } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, diaAbierto, scheduleVersion, studentNotification, waitlistEntry } from '@/db/schema';
import { marcaDe } from '@/lib/ajustes/marca';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as horario from '@/lib/equipo/horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, semanaDePrueba, version, type Semana } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `vistaPreviaHorario` y todo `choque` que devuelve se revisan («No tienes permiso…» queda
// fuera: sale del permiso).
const mensajes: string[] = [];
const vistaPreviaHorario = async (...a: Parameters<typeof horario.vistaPreviaHorario>) => {
  try {
    const r = await horario.vistaPreviaHorario(...a);
    if (r.choque) mensajes.push(r.choque);
    return r;
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(5); // la red sí atrapó mensajes
});

let db: Db;
let s: Semana;
let gerencia: Equipo;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
});

const H = (time: string, coachId: string, durationMinutes = 50) => ({ time, coachId, durationMinutes });
const leer = () => horario.leerHorario(db, gerencia, LUNES, { storage });
const turno = async (weekday: number, t: 'manana' | 'tarde') => (await leer()).turnos.find((x) => x.weekday === weekday && x.turno === t)!;

describe('leer el horario', () => {
  it('por día y turno: lo vigente hoy, sin cambios guardados, con su marca', async () => {
    const h = await leer();
    expect(h.turnos).toHaveLength(14);
    expect(await turno(0, 'tarde')).toEqual({ weekday: 0, turno: 'tarde', hoy: [H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)], cambios: [], marca: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect((await turno(0, 'manana')).hoy).toEqual([H('08:00', s.ross), H('09:00', s.ross)]);
    expect(await turno(1, 'tarde')).toEqual({ weekday: 1, turno: 'tarde', hoy: [], cambios: [], marca: marcaDe([]) });
  });

  it('un cambio guardado para después sale aparte y cambia la marca solo de su turno', async () => {
    const antes = await leer();
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: ['19:00', '20:00'], coachId: s.andy });
    const despues = await leer();
    const lunes = despues.turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!;
    expect(lunes.hoy).toEqual([H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)]);
    expect(lunes.cambios).toEqual([{ desde: '2026-12-21', horas: [H('19:00', s.andy), H('20:00', s.andy)] }]);
    expect(lunes.marca).not.toBe(antes.turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!.marca);
    expect(despues.turnos.find((x) => x.weekday === 2 && x.turno === 'tarde')!.marca).toBe(antes.turnos.find((x) => x.weekday === 2 && x.turno === 'tarde')!.marca);
  });

  it('una versión igual a la anterior no se enseña como cambio', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: ['18:00', '19:00', '20:00'], coachId: s.jose });
    expect((await turno(0, 'tarde')).cambios).toEqual([]);
  });

  it('el día en que ya vale un cambio, es lo de hoy', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-07', horas: ['19:00'], coachId: s.andy });
    expect(await turno(0, 'tarde')).toMatchObject({ hoy: [H('19:00', s.andy)], cambios: [] });
  });

  it('las fechas para «desde el…»: las tres primeras de ese día que las alumnas aún no ven (regla del 2026-12-08)', async () => {
    // Lunes 7: las alumnas ven hasta el lunes 14.
    const h = await leer();
    expect(h.fechas.find((f) => f.weekday === 0)!.opciones).toEqual(['2026-12-21', '2026-12-28', '2027-01-04']);
    expect(h.fechas.find((f) => f.weekday === 2)!.opciones).toEqual(['2026-12-16', '2026-12-23', '2026-12-30']);
    expect(h.fechas.find((f) => f.weekday === 6)!.opciones).toEqual(['2026-12-20', '2026-12-27', '2027-01-03']);
    // Un día abierto antes ya lo ven: se salta.
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: null, createdAt: LUNES });
    expect((await leer()).fechas.find((f) => f.weekday === 0)!.opciones).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
  });

  it('las coaches para elegir son las instructoras del equipo, en su orden; abreDias con su marca', async () => {
    const h = await leer();
    expect(h.coaches.map((c) => c.name)).toEqual(['Gaby', 'José', 'Andy', 'Ross']);
    expect(h.abreDias).toEqual({ valor: 7, hasta: '2026-12-14', marca: marcaDe(7) });
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(horario.leerHorario(db, await makeEquipo(db, 'recepcion'), LUNES, { storage })).rejects.toThrow(SIN_PERMISO);
    await expect(horario.leerHorario(db, await makeEquipo(db, 'coach'), LUNES, { storage })).rejects.toThrow(SIN_PERMISO);
  });
});

describe('vista previa del horario', () => {
  /** El equipo le reserva a una alumna en un día que ella aún no ve (decisión 5). */
  async function reservaDelEquipo(nombre: string, fecha: string, hora: string) {
    const id = await makeStudent(db, nombre);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, LUNES);
    await reservarPorAlumna(db, gerencia, { studentId: id, classId: (await claseEn(db, fecha, hora)).id }, LUNES);
    return id;
  }
  const ejemplo = (desde: string) => ({ weekday: 0, turno: 'tarde' as const, desde, coachId: s.andy, horas: ['19:00', '20:00'] });
  const cuantas = async () => ({
    clases: (await db.select({ n: count() }).from(classSession))[0].n,
    versiones: (await db.select({ n: count() }).from(scheduleVersion))[0].n,
    avisos: (await db.select({ n: count() }).from(studentNotification))[0].n,
  });

  it('el ejemplo del usuario desde el 21 (el primer lunes que las alumnas aún no ven): lo que haría, sin escribir nada', async () => {
    const antes = await cuantas();
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toEqual({
      mover: 0, coach: 2, cancelar: 1, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false,
    });
    expect(await cuantas()).toEqual(antes);
    expect((await claseEn(db, '2026-12-21', '18:00')).status).toBe('programada');
  });

  it('una clase con alumnas (reserva o lista de espera) se queda como está: la vista previa dice cuál', async () => {
    await reservaDelEquipo('Ana', '2026-12-21', '18:00');
    const bea = await makeStudent(db, 'Bea');
    const ochoPM = await claseEn(db, '2026-12-21', '20:00');
    await db.insert(waitlistEntry).values({ classId: ochoPM.id, studentId: bea });
    // La de las 6 se queda sin hora nueva; la de las 8, con José (su hora nueva es con Andy). Solo la de las 7 cambia.
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toEqual({
      mover: 0, coach: 1, cancelar: 0, crear: 0, desde: '2026-12-21', choque: null, soloSeGuarda: false,
      seQuedan: [
        { classId: (await claseEn(db, '2026-12-21', '18:00')).id, fecha: '2026-12-21', time: '18:00' },
        { classId: ochoPM.id, fecha: '2026-12-21', time: '20:00' },
      ],
    });
  });

  it('desde el 28: no hay fechas creadas que aún no vean, solo se guarda', async () => {
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-28'), LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 0, crear: 0, desde: '2026-12-28', seQuedan: [], choque: null, soloSeGuarda: true,
    });
  });

  it('un día ya creado que abrieron antes no se cuenta', async () => {
    // El reloj del lunes 14 deja creado hasta el 28; el 28 se abrió antes: desde el 21 solo cuenta el 21.
    await generateSessionsIfDue(db, at('2026-12-14', '00:10'));
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toMatchObject({ coach: 4, cancelar: 2 });
    await db.insert(diaAbierto).values({ localDate: '2026-12-28', lote: null, por: null, createdAt: LUNES });
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toMatchObject({ coach: 2, cancelar: 1 });
  });

  it('si abrieron antes ese mismo día, dice el siguiente que aún no ven', async () => {
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: null, createdAt: LUNES });
    await expect(vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).rejects.toMatchObject({
      message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 28 dic.',
      field: 'desde',
    });
  });

  it('mover y crear: la de las 6 PM pasa a las 5 PM y se suma una a las 9 PM', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: ['17:00', '19:00', '20:00', '21:00'] }, LUNES)).toMatchObject({
      mover: 1, coach: 3, cancelar: 0, crear: 1,
    });
  });

  it('cambiar solo la duración no cuenta en el resumen', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), coachId: s.jose, horas: ['18:00', '19:00', '20:00'], durationMinutes: 60 }, LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 0, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false,
    });
  });

  it('si el día quedaría encimado, lo dice en `choque`, sin error y sin escribir nada', async () => {
    // Una extra el lunes 21 a las 4:30 PM: la de las 6 movida a las 5 se le encimaría.
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '16:30'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: ['17:00', '19:00', '20:00'] }, LUNES)).toMatchObject({
      mover: 1,
      choque: 'El lun 21 dic quedarían encimadas la clase de las 4:30 PM y la de las 5:00 PM. Mueve o cancela una antes de guardar.',
    });
  });

  it('una hora nueva que se encima con una clase con alumnas: el choque dice cuál es', async () => {
    // El equipo le reservó a Ana el lunes 21 a las 6 PM. Con 6:30 y 7:30, la de las 7 pasaría a las 6:30.
    await reservaDelEquipo('Ana', '2026-12-21', '18:00');
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: ['18:30', '19:30'] }, LUNES)).toMatchObject({
      choque:
        'El lun 21 dic la clase de las 6:00 PM ya tiene alumnas y quedaría encimada con la de las 6:30 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.',
    });
  });

  it('revisa lo que llega, con su campo', async () => {
    const yaLaVen = 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.';
    const casos: [Partial<horario.EntradaHorario>, string, string | undefined][] = [
      [{ weekday: 9 }, 'Revisa el día.', undefined],
      [{ turno: 'noche' as unknown as 'tarde' }, 'Revisa el turno.', undefined],
      [{ desde: '2026-02-30' }, 'Revisa la fecha.', 'desde'],
      [{ desde: '2026-12-15' }, 'Esa fecha no cae en lunes.', 'desde'],
      [{ desde: '2026-11-30' }, 'Esa fecha ya pasó.', 'desde'],
      [{ desde: '2027-12-13' }, 'Elige una fecha de aquí a un año.', 'desde'],
      // Regla del 2026-12-08: hoy y el 14 ya los ven.
      [{ desde: '2026-12-07' }, yaLaVen, 'desde'],
      [{ desde: '2026-12-14' }, yaLaVen, 'desde'],
      [{ horas: ['7pm'] }, 'Revisa las horas.', 'horas'],
      [{ horas: ['19:00', '19:00'] }, 'Hay una hora repetida.', 'horas'],
      [{ horas: ['10:00'] }, 'Las clases de la tarde empiezan a las 2:00 PM o después.', 'horas'],
      [{ turno: 'manana', horas: ['15:00'] }, 'Las clases de la mañana empiezan antes de las 2:00 PM.', 'horas'],
      [{ durationMinutes: 200 }, 'La clase dura de 30 a 120 minutos.', 'durationMinutes'],
      [{ coachId: null }, 'Elige quién da la clase.', 'coachId'],
      [{ coachId: s.ximena }, 'No encontramos a esa coach.', 'coachId'],
      [{ coachId: s.ida }, 'No encontramos a esa coach.', 'coachId'],
      [{ horas: ['23:30'] }, 'A las 11:30 PM la clase terminaría al día siguiente.', 'horas'],
      [{ horas: ['19:00', '19:30'] }, 'Las clases de las 7:00 PM y de las 7:30 PM se enciman.', 'horas'],
    ];
    for (const [cambio, mensaje, field] of casos) {
      await expect(vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), ...cambio }, LUNES)).rejects.toMatchObject({ message: mensaje, field });
    }
  });

  it('sin horas se quita el turno y la coach no importa', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: [], coachId: null }, LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 3, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false,
    });
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(vistaPreviaHorario(db, await makeEquipo(db, 'recepcion'), ejemplo('2026-12-21'), LUNES)).rejects.toThrow(SIN_PERMISO);
  });
});
```

- [ ] **Paso 11: Correrla y ver que falla**

Run: `P test tests/equipo-horario.test.ts`
Expected: FAIL (no existe `@/lib/equipo/horario`).

- [ ] **Paso 12: Escribir `src/lib/equipo/horario.ts`**

```ts
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import {
  fechasPorAplicar,
  fechasSinVer,
  loQueVen,
  planDelDia,
  resumirCambios,
  revisarDesde,
  sumarResumen,
  type HoraNueva,
  type LoQueVen,
  type ResumenCambio,
} from '@/lib/booking/horario-cambio';
import { addDays, isRealDate, laHora, studioTime, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/*
 * El horario de siempre, por turnos (decisiones 3, 4 y 13 del plan de la 2b; sección 11 de la spec del panel). Cada turno
 * (día y mañana o tarde) tiene versiones con la fecha desde la que valen. Leer, la vista previa y guardar piden
 * «Cambiar el horario y los reformers» (`horario.editar`). Lo que se guarda compara la marca de cada turno.
 */

export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
const TURNOS: readonly Turno[] = ['manana', 'tarde'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutosDe = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export type HoraDelTurno = { time: string; coachId: string; durationMinutes: number };
/** Un turno: sus horas de hoy, los cambios guardados para después y la marca (de todas sus versiones). */
export type TurnoHorario = { weekday: number; turno: Turno; hoy: HoraDelTurno[]; cambios: { desde: string; horas: HoraDelTurno[] }[]; marca: string };
export type HorarioEquipo = {
  /** Lunes a domingo, mañana y tarde: 14. */
  turnos: TurnoHorario[];
  /**
   * Por día de la semana, las tres primeras fechas que las alumnas aún no ven: las que ofrece «desde el…» (regla del
   * usuario del 2026-12-08; el dibujo ofrecía «las tres que siguen»).
   */
  fechas: { weekday: number; opciones: string[] }[];
  /** Las fichas de instructora que siguen en el equipo, en su orden. */
  coaches: CoachView[];
  /** Cuántos días ven las alumnas, hasta qué día llega hoy y su marca (tarea 13). */
  abreDias: { valor: number; hasta: string; marca: string };
};

/** Lo que llega para cambiar un turno desde una fecha. Sin horas, se quita el turno (y `coachId` no importa). */
export type EntradaHorario = { weekday: number; turno: Turno; desde: string; coachId: string | null; horas: string[]; durationMinutes?: number };
export type Revisada = { weekday: number; turno: Turno; desde: string; coach: { id: string; name: string } | null; horas: string[]; durationMinutes: number };

export type VersionDelTurno = { id: string; weekday: number; turno: Turno; desde: string; horas: HoraDelTurno[] };

/** Las versiones (de un turno, o todas), de la más vieja a la más nueva, con sus horas en orden. */
export async function versionesDe(db: DbOrTx, donde?: { weekday: number; turno: Turno }): Promise<VersionDelTurno[]> {
  const vs = await db
    .select()
    .from(scheduleVersion)
    .where(donde ? and(eq(scheduleVersion.weekday, donde.weekday), eq(scheduleVersion.turno, donde.turno)) : undefined)
    .orderBy(asc(scheduleVersion.desde));
  if (vs.length === 0) return [];
  const slots = await db
    .select()
    .from(scheduleSlot)
    .where(and(inArray(scheduleSlot.versionId, vs.map((v) => v.id)), eq(scheduleSlot.active, true)))
    .orderBy(asc(scheduleSlot.startTime));
  return vs.map((v) => ({
    id: v.id,
    weekday: v.weekday,
    turno: v.turno as Turno,
    desde: v.desde,
    horas: slots.filter((x) => x.versionId === v.id).map((x) => ({ time: x.startTime, coachId: x.coachId, durationMinutes: x.durationMinutes })),
  }));
}

/**
 * Un turno como lo ve la pantalla. `hoy`: la versión con el `desde` más alto que no pasa de hoy. `cambios`: las de después
 * que cambian algo respecto a la anterior (una versión igual a la de antes existe para que sus renglones sean nuevos; no se
 * enseña). La marca es la de todas sus versiones: no cambia sola al pasar el día.
 */
export function turnoHorario(weekday: number, turno: Turno, todas: VersionDelTurno[], today: string): TurnoHorario {
  const suyas = todas.filter((v) => v.weekday === weekday && v.turno === turno);
  const cambios: TurnoHorario['cambios'] = [];
  suyas.forEach((v, i) => {
    if (v.desde > today && (i === 0 || marcaDe(v.horas) !== marcaDe(suyas[i - 1].horas))) cambios.push({ desde: v.desde, horas: v.horas });
  });
  return {
    weekday,
    turno,
    hoy: suyas.filter((v) => v.desde <= today).at(-1)?.horas ?? [],
    cambios,
    marca: marcaDe(suyas.map((v) => ({ desde: v.desde, horas: v.horas }))),
  };
}

/** El horario para la pantalla de Ajustes: los turnos, las fechas que ofrece, las coaches y `abreDias`. */
export async function leerHorario(db: DbOrTx, e: Equipo, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<HorarioEquipo> {
  puede(e, 'horario.editar');
  // Lo que ven las alumnas, con la misma cuenta que la vista previa y el guardado.
  const ven = await loQueVen(db, now);
  const todas = await versionesDe(db);
  const semana = [0, 1, 2, 3, 4, 5, 6];
  const turnos = semana.flatMap((w) => TURNOS.map((t) => turnoHorario(w, t, todas, ven.today)));
  const fechas = semana.map((weekday) => ({ weekday, opciones: fechasSinVer(weekday, ven) }));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder));
  const coaches = await coachViews(db, ids.map((c) => c.id), opts.storage);
  const { abreDias } = ven.rules;
  return { turnos, fechas, coaches, abreDias: { valor: abreDias, hasta: addDays(ven.today, abreDias), marca: marcaDe(abreDias) } };
}

/**
 * Revisa lo que llega para cambiar un turno. Los mensajes hablan de lo que hay que corregir, con su campo. `ven`: lo que ven
 * las alumnas (`loQueVen`; al guardar, leído ya con `candadoDeDias`): la fecha tiene que ser una que aún no ven
 * (`revisarDesde`, regla del usuario del 2026-12-08).
 */
export async function revisarEntrada(db: DbOrTx, input: EntradaHorario, now: Date, ven: LoQueVen): Promise<Revisada> {
  const today = ven.today;
  if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) throw new UserFacingError('Revisa el día.');
  if (input.turno !== 'manana' && input.turno !== 'tarde') throw new UserFacingError('Revisa el turno.');
  if (typeof input.desde !== 'string' || !isRealDate(input.desde)) throw new UserFacingError('Revisa la fecha.', 'desde');
  if (weekdayOf(input.desde) !== input.weekday) throw new UserFacingError(`Esa fecha no cae en ${DIAS[input.weekday]}.`, 'desde');
  if (input.desde < today) throw new UserFacingError('Esa fecha ya pasó.', 'desde');
  if (input.desde > addDays(today, 365)) throw new UserFacingError('Elige una fecha de aquí a un año.', 'desde');
  revisarDesde(input.desde, ven);
  if (!Array.isArray(input.horas) || input.horas.some((h) => typeof h !== 'string' || !HORA.test(h))) throw new UserFacingError('Revisa las horas.', 'horas');
  const horas = [...input.horas].sort();
  if (new Set(horas).size !== horas.length) throw new UserFacingError('Hay una hora repetida.', 'horas');
  if (horas.some((h) => turnoDe(h) !== input.turno)) {
    throw new UserFacingError(
      input.turno === 'manana' ? 'Las clases de la mañana empiezan antes de las 2:00 PM.' : 'Las clases de la tarde empiezan a las 2:00 PM o después.',
      'horas',
    );
  }
  // La más común de las horas que valen esta semana (tarea 4: `loadEstudio(db, now)`), no la de versiones viejas o futuras.
  const durationMinutes = input.durationMinutes ?? (await loadEstudio(db, now)).minutos;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 120) throw new UserFacingError('La clase dura de 30 a 120 minutos.', 'durationMinutes');
  let coach: Revisada['coach'] = null;
  if (horas.length > 0) {
    if (!input.coachId) throw new UserFacingError('Elige quién da la clase.', 'coachId');
    // Solo fichas de instructora que siguen en el equipo (como `changeClassCoach`).
    const [c] = isUuid(input.coachId)
      ? await db
          .select({ id: teamMember.id, name: teamMember.name })
          .from(teamMember)
          .where(and(eq(teamMember.id, input.coachId), eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
      : [];
    if (!c) throw new UserFacingError('No encontramos a esa coach.', 'coachId');
    coach = c;
  }
  for (const h of horas) {
    if (minutosDe(h) + durationMinutes > 24 * 60) throw new UserFacingError(`A ${laHora(h)} la clase terminaría al día siguiente.`, 'horas');
  }
  for (let i = 1; i < horas.length; i++) {
    if (minutosDe(horas[i - 1]) + durationMinutes > minutosDe(horas[i])) throw new UserFacingError(`Las clases de ${laHora(horas[i - 1])} y de ${laHora(horas[i])} se enciman.`, 'horas');
  }
  return { weekday: input.weekday, turno: input.turno, desde: input.desde, coach, horas, durationMinutes };
}

/** Las horas nuevas para comparar (en la vista previa aún no tienen renglón). */
export const nuevasDe = (v: Revisada): HoraNueva[] => v.horas.map((time) => ({ slotId: null, time, coachId: v.coach!.id, durationMinutes: v.durationMinutes }));

export type VistaPrevia = ResumenCambio & {
  /** Desde qué fecha vale (ya revisada: las alumnas aún no la ven). */
  desde: string;
  /**
   * Las clases ya creadas que se quedan como están porque ya tienen alumnas (reserva o lista de espera) y no son como el
   * horario nuevo, por fecha y hora. Se cambian una por una desde Clases.
   */
  seQuedan: { classId: string; fecha: string; time: string }[];
  /** Lo que impide guardar (el día quedaría encimado), con el mismo mensaje que daría guardar; `null` si se puede. */
  choque: string | null;
  /** Ninguna fecha ya creada que las alumnas aún no vean: solo se guarda y el reloj lo arma después. */
  soloSeGuarda: boolean;
};

/**
 * Lo que haría guardar este cambio a las clases ya creadas que las alumnas aún no ven, sin escribir nada. Da los mismos
 * errores de la entrada que guardar (también «Las alumnas ya ven ese día…»); un encime no es error aquí: sale en `choque`.
 */
export async function vistaPreviaHorario(db: DbOrTx, e: Equipo, input: EntradaHorario, now: Date): Promise<VistaPrevia> {
  puede(e, 'horario.editar');
  const ven = await loQueVen(db, now);
  const v = await revisarEntrada(db, input, now, ven);
  const fechas = await fechasPorAplicar(db, v.desde, ven);
  let total: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  const seQuedan: VistaPrevia['seQuedan'] = [];
  let choque: string | null = null;
  for (const fecha of fechas) {
    const plan = await planDelDia(db, fecha, v.turno, v.coach ? nuevasDe(v) : [], now);
    total = sumarResumen(total, resumirCambios(plan.cambios));
    for (const c of plan.cambios) {
      if (c.tipo !== 'conAlumnas') continue;
      const cls = plan.delDia.find((x) => x.id === c.classId)!;
      seQuedan.push({ classId: c.classId, fecha, time: studioTime(cls.startsAt) });
    }
    if (!choque) choque = plan.choque;
  }
  seQuedan.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.time.localeCompare(b.time));
  return { ...total, desde: v.desde, seQuedan, choque, soloSeGuarda: fechas.length === 0 };
}
```

- [ ] **Paso 13: Correr las tres pruebas**

Run: `P test tests/ajustes-marca.test.ts tests/booking-horario-cambio.test.ts tests/equipo-horario.test.ts`
Expected: PASS.

- [ ] **Paso 14: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/ajustes/marca.ts src/lib/booking/horario-cambio.ts src/lib/equipo/horario.ts tests/helpers/horario.ts tests/ajustes-marca.test.ts tests/booking-horario-cambio.test.ts tests/equipo-horario.test.ts
git commit -m "Panel: la marca de lo que se edita y el horario por turnos (leer, comparar con las clases creadas y vista previa)"
```

---

---

### Tarea 12: Guardar el horario de un turno y aplicarlo a las clases ya creadas

`guardarHorario` guarda una versión de un turno desde una fecha que las alumnas aún no ven (decisión 3: borra las de ese turno con `desde ≥ D` y crea la nueva) y `aplicarTurno` la aplica a las clases ya creadas **de las fechas que las alumnas aún no ven**, con las reglas de `compararTurno` (decisión 4, tarea 11). **Regla del usuario del 2026-12-08** (manda sobre la regla 7 de la spec): lo que las alumnas ya ven no lo cambia el horario («si esos horarios ya están ofrecidos es porque sí van a pasar; la modificación del horario llega para fechas no publicadas»); se cambia clase por clase desde Clases (mover, cambiar la coach, cancelar, abrir una clase), con las acciones y los avisos que ya existen, y no hay casilla para aplicar el horario a lo publicado. En las fechas que aún no ven, una clase con alumnas (reserva o lista de espera) no se toca; las demás se mueven (como «Mover una clase», sin marcarla ajustada), cambian de coach, toman la duración nueva, se cancelan (`cancel_origen = 'horario'`) o se crean. Ninguna de las que se tocan tiene alumnas: **no hay avisos a las alumnas**; a la coach sí, desde `moveClassInTx`, `changeCoachInTx` y `cancelClassInTx`. Lo hecho a mano no se toca; lo que cae más allá de lo creado solo se guarda.

Lo que decide esta tarea:

- **Entrada:** `guardarHorario(db, e, { weekday, turno, desde, coachId, horas: string[], durationMinutes?, marca }, now)`. Horas vacías quitan el turno; con horas, `coachId` es obligatoria. La validación es la de la tarea 11 (`revisarEntrada`, con `revisarDesde`), con sus mensajes: si las alumnas ya ven esa fecha, «Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.» (campo `desde`, con la primera de ese día que aún no ven). Si la marca del turno ya no es la que se vio: `CambioMientrasError` con el turno de ahora. Si desde esa fecha ya está así (y no hay cambios después): «Así ya está el horario desde esa fecha.» (se queda).
- **La fecha se revisa con el candado de los días:** `guardarHorario` toma `luma:horario` y luego `candadoDeDias` (`luma:dias-abiertos`: el de «Abrir ya», «Abrir ya toda la semana», su «Deshacer» y `guardarAbreDias`), y solo entonces lee lo que ven las alumnas (`loQueVen`) y revisa la fecha. Así «Abrir ya» ese mismo día no se cuela: o el día se abre antes y el guardado da el error, o el guardado entra y el día se abre después, ya acomodado (caso 10 de la tarea 16). Con esa misma lectura `fechasPorAplicar` salta un día posterior que ya ven por estar abierto antes.
- **Las clases con alumnas se leen con las clases ya bloqueadas:** `planDelDia` lee quién tiene reserva o está en lista de espera después de `bloquearFechas`. Si el equipo le reserva a alguien a la vez, o va antes (y la clase se queda como está) o espera (y reserva en la clase ya acomodada, o recibe «El estudio canceló esta clase.» si se quitó; caso 3 de la tarea 16).
- **Una clase que se queda sin hora y sin alumnas se cancela, no se borra** (decidido al aplicar la regla del 2026-12-08): la app de la alumna no enseña clases canceladas (`loadHorario` solo lee las `programada`, `src/lib/alumna/horario.ts:144`, y así sigue con la tarea 3; «Mis clases» y el camino solo leen reservas en pie de clases en pie; la página de una clase cancelada, `razon: 'quito'`, solo se abre con su liga, que nadie tiene de un día que no veía), así que cuando ese día se abra ella no la ve. Cancelarla con `cancelClassInTx` deja quién y cómo (`cancel_origen = 'horario'`, que `compararTurno` ya no cuenta) y le avisa a su coach como siempre; borrarla, como `deshacerClaseExtra`, no se puede si tiene reservas ya canceladas (llaves `restrict`) y dejaría el aviso de la coach con la liga a una clase que no existe. Las reservas ya canceladas (a tiempo) se quedan como están: no hay nada que regresar ni a quién avisar (una cancelada tarde cuenta como alumna con algo, `CON_ALGO`, y esa clase no se toca). En la semana del equipo (tarea 8) sale como cancelada por el horario.
- **Siempre una versión nueva**, aunque sea igual a la de antes (por ejemplo, volver al horario de siempre después de quitar un turno): sus renglones (`schedule_slot`) son nuevos y ninguna clase los tiene, así que el índice de un renglón por fecha (`class_session_slot_date_idx`) nunca choca con una clase cancelada por un horario anterior que se quedó con el renglón viejo. La lectura (tarea 11) no enseña como cambio una versión igual a la anterior.
- **Candados, en el orden de siempre:** `luma:horario` (un cambio de horario a la vez); `candadoDeDias`; el del día de cada fecha que toca (`luma:clases.mover:<fecha>`, el de «Mover una clase», en orden de fecha); todas las clases de esas fechas (por id); sus alumnas (por id). Se toman **antes** de borrar versiones: borrar una versión vacía el renglón (`slot_id`) de sus clases, y eso las bloquea; así nunca se bloquea una clase antes que un candado de día. `aplicarTurno` vuelve a pedir los de los días, las clases y las alumnas (no cambia nada: ya los tiene).
- **Orden dentro de cada fecha:** cancelar, cambiar coach, acortar, mover de una en una en un orden en que ninguna choque con otra en pie (si no hay orden posible: «El lun 21 dic no se pudieron acomodar las clases. Mueve una a mano y vuelve a guardar.»), poner la duración y el renglón nuevos, y crear. Los encimes del resultado ya los frenó `planDelDia` (`choque`; si la otra es una clase con alumnas, el mensaje la nombra).
- **Avisos a la coach:** cancelar, mover y cambiar la coach (`cancelClassInTx`, `moveClassInTx`, `changeCoachInTx`) ya le avisan a la coach en la campana del panel (`avisarCoach`, tabla `notification`), también cuando lo hace el horario; no a quien guardó ni a una coach sin cuenta. Esta tarea no los cambia; la prueba de la campana lo deja escrito.
- **Bitácora:** `horario.guardar` (entidad `horario`, id `<día>-<turno>`), en tercera persona y sin alumnas: «Cambió el lunes en la tarde desde el lun 21 dic: Andy, 7:00 PM y 8:00 PM» o «Quitó las clases del lunes en la tarde desde el lun 21 dic». En la misma transacción: si falla, no se guarda nada.
- **Resultado:** `{ turno: TurnoHorario, cambios: ResumenCambio, soloSeGuarda }` (el turno como queda, con su marca nueva).

**Files:**
- Modify: `src/lib/booking/horario-cambio.ts` (imports; `bloquearFechas` y `aplicarTurno` al final)
- Modify: `src/lib/equipo/horario.ts` (imports; `guardarHorario` al final)
- Test: `tests/equipo-horario-guardar.test.ts` (nuevo)

Usa de la tarea 4 `horasPara(db, desde, hasta)` (por fecha, las horas de la versión que le toca, con `turno` y `slotId`); de la tarea 5 `cancelClassInTx(tx, actor, cls, reason, now, origen)`, `moveClassInTx(tx, actor, cls, time, now, { manual })` y `changeCoachInTx(tx, actor, cls, coachId, now, { manual })`, y que «Cambiar coach» y «Cancelar» del panel marcan `ajustada_at` y `cancel_origen = 'clase'`; de la tarea 7 `candadoDeDias(tx)`; de la tarea 11 `loQueVen`, `revisarEntrada` (con `revisarDesde`), `fechasPorAplicar` y `planDelDia` (con `choque`); y de la tarea 3 que el equipo reserva en un día que la alumna aún no ve (`reservarPorAlumna`).

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-horario-guardar.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, diaAbierto, notification, scheduleSlot, scheduleVersion, studentNotification, waitlistEntry } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { balanceOf, type ClassRow } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { studioTime } from '@/lib/booking/time';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cambiarCoach, cancelarClase } from '@/lib/equipo/clases';
import * as horario from '@/lib/equipo/horario';
import { cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, semanaDePrueba, type Semana } from './helpers/horario';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `guardarHorario` se revisa («No tienes permiso…» queda fuera: sale del permiso). La
// prueba de la bitácora rota llama al servicio sin la red (el error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const guardarHorario = async (...a: Parameters<typeof horario.guardarHorario>) => {
  try {
    return await horario.guardarHorario(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let s: Semana;
let gerencia: Equipo;
let ana: string;
let bea: string;
let anaPkg: string;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
  // Ana tiene lugar el lunes 14 a las 6 PM y Bea a las 7 PM: un día que las alumnas ya ven (el horario nuevo no lo toca).
  ana = await makeStudent(db, 'Ana');
  anaPkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, LUNES);
  await book(db, alumna(ana), { studentId: ana, classId: (await claseEn(db, '2026-12-14', '18:00')).id }, LUNES);
  bea = await makeStudent(db, 'Bea');
  await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, LUNES);
  await book(db, alumna(bea), { studentId: bea, classId: (await claseEn(db, '2026-12-14', '19:00')).id }, LUNES);
});

const H = (time: string, coachId: string, durationMinutes = 50) => ({ time, coachId, durationMinutes });
const lunesTarde = (desde: string, coachId: string | null, horas: string[]) => ({ weekday: 0, turno: 'tarde' as const, desde, coachId, horas });
/** La marca del lunes en la tarde, como la leería la pantalla a esa hora. */
const marca = async (now = LUNES) => (await horario.leerHorario(db, gerencia, now, { storage })).turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!.marca;
const guardar = async (input: ReturnType<typeof lunesTarde> & { durationMinutes?: number }, now = LUNES) =>
  guardarHorario(db, gerencia, { ...input, marca: await marca(now) }, now);
/** Las clases de la tarde de esa fecha, en orden («18:00 José», «18:00 cancelada horario»). */
async function tarde(fecha: string) {
  const nombres = new Map([[s.jose, 'José'], [s.andy, 'Andy'], [s.ross, 'Ross'], [s.studio.coachId, 'Gaby']]);
  const rows: ClassRow[] = await db.select().from(classSession).where(eq(classSession.localDate, fecha));
  return rows
    .filter((c) => studioTime(c.startsAt) >= '14:00')
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.status.localeCompare(b.status))
    .map((c) => `${studioTime(c.startsAt)} ${c.status === 'programada' ? nombres.get(c.coachId) : `cancelada ${c.cancelOrigen}`}`);
}
/** Lo de siempre del lunes en la tarde: así sigue lo que las alumnas ya ven. */
const comoSiempre = ['18:00 José', '19:00 José', '20:00 José'];
/** Los avisos de un cambio de clase a las alumnas: con la regla del 2026-12-08, el horario no manda ninguno. */
const avisosDeCambio = async () =>
  (await db.select({ n: count() }).from(studentNotification).where(inArray(studentNotification.kind, ['clase_cancelada', 'coach_cambiada', 'clase_movida'])))[0].n;
const versiones = async () => (await db.select({ n: count() }).from(scheduleVersion))[0].n;
/** El equipo le reserva a una alumna en un día que ella aún no ve (decisión 5). */
async function reservaDelEquipo(nombre: string, fecha: string, hora: string) {
  const id = await makeStudent(db, nombre);
  const pkg = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, LUNES);
  const { bookingId } = await reservarPorAlumna(db, gerencia, { studentId: id, classId: (await claseEn(db, fecha, hora)).id }, LUNES);
  return { id, pkg, bookingId };
}

describe('guardar el horario de un turno', () => {
  it('el ejemplo del usuario desde el 21 (el primer lunes que las alumnas aún no ven): quita la de las 6 PM y cambia la coach de las otras; lo que ya ven no cambia', async () => {
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    expect(r.soloSeGuarda).toBe(false);
    expect(r.turno).toMatchObject({
      weekday: 0, turno: 'tarde',
      hoy: [H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)],
      cambios: [{ desde: '2026-12-21', horas: [H('19:00', s.andy), H('20:00', s.andy)] }],
      marca: await marca(),
    });
    for (const f of ['2026-12-07', '2026-12-14']) expect(await tarde(f)).toEqual(comoSiempre);
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await claseEn(db, '2026-12-21', '18:00')).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario', cancelledBy: gerencia.id });
    expect(await claseEn(db, '2026-12-21', '19:00')).toMatchObject({ ajustadaAt: null, extra: false });
    // Las que siguen quedan en el renglón de la versión nueva.
    const [v] = await db
      .select()
      .from(scheduleVersion)
      .where(and(eq(scheduleVersion.weekday, 0), eq(scheduleVersion.turno, 'tarde'), eq(scheduleVersion.desde, '2026-12-21')));
    const renglones = await db.select().from(scheduleSlot).where(eq(scheduleSlot.versionId, v.id));
    expect((await claseEn(db, '2026-12-21', '20:00')).slotId).toBe(renglones.find((x) => x.startTime === '20:00')!.id);
    // A Ana y a Bea (el lunes 14, que ya ven) no les cambió nada; ninguna alumna recibe aviso.
    expect(await balanceOf(db, anaPkg)).toBe(11);
    expect(await avisosDeCambio()).toBe(0);
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({
        actorId: gerencia.id, action: 'horario.guardar', entity: 'horario', entityId: '0-tarde',
        summary: 'Cambió el lunes en la tarde desde el lun 21 dic: Andy, 7:00 PM y 8:00 PM',
      }),
    ]);
    for (const id of [ana, bea]) expect(await invariantesReservas(db, id, LUNES)).toEqual([]);
  });

  it('si las alumnas ya ven esa fecha, no guarda nada y dice desde cuándo puede empezar', async () => {
    const antes = await versiones();
    for (const desde of ['2026-12-07', '2026-12-14']) {
      await expect(guardar(lunesTarde(desde, s.andy, ['19:00', '20:00']))).rejects.toMatchObject({
        message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.',
        field: 'desde',
      });
    }
    // Un día abierto antes también lo ven: el siguiente que no ven es el 28.
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: gerencia.id, createdAt: LUNES });
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']))).rejects.toMatchObject({
      message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 28 dic.',
      field: 'desde',
    });
    expect(await versiones()).toBe(antes);
    for (const f of ['2026-12-14', '2026-12-21']) expect(await tarde(f)).toEqual(comoSiempre);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it('un día posterior que las alumnas ya ven (abierto antes) no se toca', async () => {
    // El reloj del lunes 14 deja creado hasta el 28; el 28 se abrió antes. Desde el 21, solo cambia el 21.
    await generateSessionsIfDue(db, at('2026-12-14', '00:10'));
    await db.insert(diaAbierto).values({ localDate: '2026-12-28', lote: null, por: gerencia.id, createdAt: LUNES });
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
  });

  it('una clase con alumnas en un día que aún no ven se queda como está; las demás se acomodan', async () => {
    // El equipo le reservó a Carla el lunes 21 a las 6 PM y Dani espera lugar en la de las 8 PM.
    const carla = await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    const dani = await makeStudent(db, 'Dani');
    await db.insert(waitlistEntry).values({ classId: (await claseEn(db, '2026-12-21', '20:00')).id, studentId: dani });
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    // Solo la de las 7 cambia de coach; la de las 6 se queda sin hora nueva y la de las 8, con José.
    expect(r.cambios).toEqual({ mover: 0, coach: 1, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 José', '19:00 Andy', '20:00 José']);
    expect((await db.select().from(booking).where(eq(booking.id, carla.bookingId)))[0].status).toBe('reservada');
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, dani)))[0].status).toBe('esperando');
    expect(await avisosDeCambio()).toBe(0);
    expect(await invariantesReservas(db, carla.id, LUNES)).toEqual([]);
  });

  it('una hora nueva que se encima con una clase con alumnas no deja guardar y dice cuál es', async () => {
    // Carla tiene la de las 6 PM del 21. Con 6:30 y 7:30, la de las 7 pasaría a las 6:30, encima de la suya.
    await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    const antes = await versiones();
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['18:30', '19:30']))).rejects.toThrow(
      'El lun 21 dic la clase de las 6:00 PM ya tiene alumnas y quedaría encimada con la de las 6:30 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.',
    );
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
  });

  it('la que se queda sin hora y sin alumnas se cancela (aunque tenga reservas ya canceladas), sin regresar nada; la alumna no la ve cuando el día se abre', async () => {
    // Decidido al aplicar la regla del 2026-12-08: cancelar y no borrar, porque la app de la alumna no enseña canceladas.
    const carla = await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    await cancelarPorAlumna(db, gerencia, { studentId: carla.id, bookingId: carla.bookingId, expected: 'a_tiempo' }, LUNES);
    expect(await balanceOf(db, carla.pkg)).toBe(12);
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(await claseEn(db, '2026-12-21', '18:00')).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
    expect((await db.select().from(booking).where(eq(booking.id, carla.bookingId)))[0].status).toBe('cancelada');
    expect(await balanceOf(db, carla.pkg)).toBe(12);
    expect(await avisosDeCambio()).toBe(0);
    // El lunes 14 el 21 ya entra en lo que ven: la de las 6 no sale.
    const h = await loadHorario(db, null, at('2026-12-14', '10:00'), { storage });
    expect(h.days.find((d) => d.date === '2026-12-21')!.classes.map((c) => c.time)).toEqual(['08:00', '09:00', '19:00', '20:00']);
    expect(await invariantesReservas(db, carla.id, LUNES)).toEqual([]);
  });

  it('mover y crear en un día que aún no ven: la de las 6 PM pasa a las 5 PM y se crea la de las 9 PM', async () => {
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00', '20:00', '21:00']));
    expect(r.cambios).toEqual({ mover: 1, coach: 3, cancelar: 0, crear: 1 });
    expect(await tarde('2026-12-21')).toEqual(['17:00 Andy', '19:00 Andy', '20:00 Andy', '21:00 Andy']);
    expect(await tarde('2026-12-14')).toEqual(comoSiempre);
    expect(await claseEn(db, '2026-12-21', '17:00')).toMatchObject({ movedFrom: at('2026-12-21', '18:00'), ajustadaAt: null });
    expect(await claseEn(db, '2026-12-21', '21:00')).toMatchObject({ extra: false, slotId: expect.any(String), durationMinutes: 50 });
    expect(await avisosDeCambio()).toBe(0);
  });

  it('lo hecho a mano gana: la ajustada, la cancelada a mano y la extra no se tocan ni se duplican', async () => {
    await cambiarCoach(db, gerencia, { classId: (await claseEn(db, '2026-12-21', '18:00')).id, coachId: s.ross }, LUNES);
    await cancelarClase(db, gerencia, { classId: (await claseEn(db, '2026-12-21', '20:00')).id }, LUNES);
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '21:00'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    // «Cambiar coach» del panel la marca ajustada (tarea 5).
    expect((await claseEn(db, '2026-12-21', '18:00')).ajustadaAt).not.toBeNull();
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00', '21:00']));
    // Solo la de las 7 cambia de coach.
    expect(r.cambios).toEqual({ mover: 0, coach: 1, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 Ross', '19:00 Andy', '20:00 cancelada clase', '21:00 Gaby']);
  });

  it('más allá de lo creado solo se guarda; el reloj arma esa fecha con la versión nueva', async () => {
    const r = await guardar(lunesTarde('2026-12-28', s.andy, ['19:00', '20:00']));
    expect(r).toMatchObject({ cambios: { mover: 0, coach: 0, cancelar: 0, crear: 0 }, soloSeGuarda: true });
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
    await generateSessionsIfDue(db, at('2026-12-15', '00:10'));
    expect(await tarde('2026-12-28')).toEqual(['19:00 Andy', '20:00 Andy']);
  });

  it('guardar desde antes reemplaza un cambio que ya estaba guardado para después', async () => {
    await guardar(lunesTarde('2026-12-28', s.andy, ['19:00', '20:00']));
    const r = await guardar(lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    expect(r.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [H('18:00', s.ross), H('19:00', s.ross)] }]);
    await generateSessionsIfDue(db, at('2026-12-15', '00:10'));
    expect(await tarde('2026-12-28')).toEqual(['18:00 Ross', '19:00 Ross']);
  });

  it('dos personas a la vez: con la marca vieja no se guarda y se devuelve el turno de ahora', async () => {
    const vieja = await marca();
    await guardarHorario(db, gerencia, { ...lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']), marca: vieja }, LUNES);
    const err = await guardarHorario(db, gerencia, { ...lunesTarde('2026-12-28', s.ross, ['18:00']), marca: vieja }, LUNES).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ weekday: 0, turno: 'tarde', cambios: [{ desde: '2026-12-21' }], marca: await marca() });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('quitar el turno, «Así ya está» y volver al de siempre (las canceladas por horario no cuentan)', async () => {
    await expect(guardar(lunesTarde('2026-12-21', s.jose, ['18:00', '19:00', '20:00']))).rejects.toThrow('Así ya está el horario desde esa fecha.');
    const quitar = await guardar(lunesTarde('2026-12-21', null, []));
    expect(quitar.cambios).toEqual({ mover: 0, coach: 0, cancelar: 3, crear: 0 });
    expect(quitar.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [] }]);
    expect((await db.select().from(auditLog))[0].summary).toBe('Quitó las clases del lunes en la tarde desde el lun 21 dic');
    await expect(guardar(lunesTarde('2026-12-21', null, []))).rejects.toThrow('Así ya está el horario desde esa fecha.');
    const vuelve = await guardar(lunesTarde('2026-12-21', s.jose, ['18:00', '19:00', '20:00']));
    expect(vuelve.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 3 });
    // Igual a la de siempre: no se enseña como cambio.
    expect(vuelve.turno.cambios).toEqual([]);
    expect(await tarde('2026-12-21')).toEqual([
      '18:00 cancelada horario', '18:00 José', '19:00 cancelada horario', '19:00 José', '20:00 cancelada horario', '20:00 José',
    ]);
    expect(await tarde('2026-12-14')).toEqual(comoSiempre);
    expect(await avisosDeCambio()).toBe(0);
    for (const id of [ana, bea]) expect(await invariantesReservas(db, id, LUNES)).toEqual([]);
  });

  it('si el día quedaría encimado, no se guarda nada', async () => {
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '16:30'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    const antes = await versiones();
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00', '20:00']))).rejects.toThrow(
      'El lun 21 dic quedarían encimadas la clase de las 4:30 PM y la de las 5:00 PM. Mueve o cancela una antes de guardar.',
    );
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(['16:30 Gaby', ...comoSiempre]);
  });

  it('todo o nada: si no se puede escribir la bitácora, no cambia ninguna clase ni la versión', async () => {
    const m = await marca();
    const antes = await versiones();
    // `not valid`: el `check` no revisa los renglones que ya están (el armado de la prueba puede haber escrito en la bitácora).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(horario.guardarHorario(db, gerencia, { ...lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']), marca: m }, LUNES)).rejects.toThrow();
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
  });

  it('revisa lo que llega y pide «Cambiar el horario y los reformers»', async () => {
    await expect(guardar(lunesTarde('2026-12-15', s.andy, ['19:00']))).rejects.toMatchObject({ message: 'Esa fecha no cae en lunes.', field: 'desde' });
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(guardarHorario(db, await makeEquipo(db, rol), { ...lunesTarde('2026-12-21', s.andy, ['19:00']), marca: await marca() }, LUNES)).rejects.toThrow(SIN_PERMISO);
    }
  });

  it('la duración nueva se pone en las clases que aún no ven, sin avisos; lo que ya ven sigue igual', async () => {
    // Todo pasa a 60 minutos y la de las 6 PM a las 5:30 PM (de 5:30 a 6:30 no choca con la de las 7). La duración no
    // cuenta en el resumen; mover, sí.
    const r = await guardar({ ...lunesTarde('2026-12-21', s.jose, ['17:30', '19:00', '20:00']), durationMinutes: 60 });
    expect(r.cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['17:30 José', '19:00 José', '20:00 José']);
    for (const h of ['17:30', '19:00', '20:00']) expect((await claseEn(db, '2026-12-21', h)).durationMinutes).toBe(60);
    for (const h of ['18:00', '19:00']) expect((await claseEn(db, '2026-12-14', h)).durationMinutes).toBe(50);
    expect(await avisosDeCambio()).toBe(0);
  });

  it('una cancelada a mano no se queda con otra hora: la que sobra en pie pasa a la hora nueva y no se cancela', async () => {
    // Revisión del plan, P2-I3 (decidido por el usuario el 2026-12-07). Miércoles 16, que las alumnas aún no ven: la de
    // las 6 PM la canceló el equipo. El horario nuevo del miércoles en la tarde es solo 8 PM.
    await cancelarClase(db, gerencia, { classId: (await claseEn(db, '2026-12-16', '18:00')).id }, LUNES);
    const m = (await horario.leerHorario(db, gerencia, LUNES, { storage })).turnos.find((t) => t.weekday === 2 && t.turno === 'tarde')!.marca;
    const r = await guardarHorario(db, gerencia, { weekday: 2, turno: 'tarde', desde: '2026-12-16', coachId: s.jose, horas: ['20:00'], marca: m }, LUNES);
    // El 16: la de las 7 pasa a las 8; la cancelada a mano se queda como está. El miércoles 9 ya lo ven: sigue igual.
    expect(r.cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-16')).toEqual(['18:00 cancelada clase', '20:00 José']);
    expect(await tarde('2026-12-09')).toEqual(['18:00 José', '19:00 José']);
  });

  it('a la coach con cuenta en el panel le llega a la campana lo que el horario le cancela, le quita o le da', async () => {
    // `cancelClassInTx`, `moveClassInTx` y `changeCoachInTx` ya avisan a la coach (`avisarCoach`, tabla `notification`);
    // las coaches de `semanaDePrueba` no tienen cuenta, así que en las demás pruebas no les llega nada.
    const jose = await makeEquipo(db, 'coach', { coachId: s.jose });
    const andy = await makeEquipo(db, 'coach', { coachId: s.andy });
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    const campana = async (id: string) => (await db.select({ message: notification.message }).from(notification).where(eq(notification.userId, id))).map((n) => n.message).sort();
    // José: la de las 6 PM del 21 que se quita y las dos que ya no da. Andy: las dos que le tocan. A quien guardó, nada.
    expect(await campana(jose.id)).toHaveLength(3);
    const deAndy = await campana(andy.id);
    expect(deAndy).toHaveLength(2);
    expect(deAndy[0]).toMatch(/^Te toca la clase de las 7:00 PM del /);
    expect(await campana(gerencia.id)).toEqual([]);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-horario-guardar.test.ts`
Expected: FAIL (`horario.guardarHorario` no existe: «is not a function»).

- [ ] **Paso 3: `bloquearFechas` y `aplicarTurno`.** En `src/lib/booking/horario-cambio.ts`, cambiar el bloque de imports entero por:

```ts
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { readState } from '@/lib/system-state';
import { cancelClassInTx, type CancelOrigen } from './class-cancel';
import { changeCoachInTx, moveClassInTx } from './class-move';
import { lockClasses, lockStudentRow, type ClassRow, type StudioActor } from './core';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { horasPara } from './horario-version';
import { getBookingRules, type BookingRules } from './rules';
import { addDays, dayLabelShort, laHora, studioDate, studioInstant, studioTime, weekdayOf } from './time';
import { turnoDe, type Turno } from './turno';
```

y sumar al final del archivo:

```ts
/**
 * Los candados de un cambio al horario, en el orden de siempre: el del día de cada fecha (el de «Mover una clase», en
 * orden de fecha), luego todas las clases de esas fechas (por id) y luego sus alumnas (por id, las de `CON_ALGO`). Quien
 * llama ya tiene `luma:horario` y `candadoDeDias`. Pedirlos otra vez no cambia nada.
 */
export async function bloquearFechas(tx: Tx, fechas: string[]): Promise<void> {
  if (fechas.length === 0) return;
  for (const f of [...fechas].sort()) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:clases.mover:${f}`}))`);
  const ids = (await tx.select({ id: classSession.id }).from(classSession).where(inArray(classSession.localDate, fechas))).map((c) => c.id);
  if (ids.length === 0) return;
  await lockClasses(tx, ids);
  const alumnas = await tx
    .selectDistinct({ id: booking.studentId })
    .from(booking)
    .where(and(inArray(booking.classId, ids), inArray(booking.status, CON_ALGO)));
  for (const id of alumnas.map((a) => a.id).sort()) await lockStudentRow(tx, id);
}

/**
 * Aplica a las fechas ya creadas desde `desde` que las alumnas aún no ven (`fechasPorAplicar` con `ven`, lo que se leyó ya
 * con `candadoDeDias`) la versión que le toca a cada una (`horasPara`), turno por turno (decisión 4). Quien llama ya revisó
 * la fecha (`revisarDesde`), guardó la versión (con renglones nuevos) y tiene `luma:horario` y `candadoDeDias`. Si un día
 * quedaría encimado, no sigue (`UserFacingError` con el `choque` de `planDelDia`). Devuelve cuántas se movieron,
 * cambiaron de coach, se cancelaron y se crearon.
 */
export async function aplicarTurno(
  tx: Tx,
  actor: StudioActor,
  input: { weekday: number; turno: Turno; desde: string },
  now: Date,
  ven: LoQueVen,
): Promise<ResumenCambio> {
  let total: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  const fechas = await fechasPorAplicar(tx, input.desde, ven);
  if (fechas.length === 0) return total;
  await bloquearFechas(tx, fechas);
  const vigentes = await horasPara(tx, fechas[0], fechas[fechas.length - 1]);
  for (const fecha of fechas) {
    const nuevas: HoraNueva[] = (vigentes.get(fecha) ?? [])
      .filter((x) => x.turno === input.turno)
      .map((x) => ({ slotId: x.slotId, time: x.startTime, coachId: x.coachId, durationMinutes: x.durationMinutes }));
    const { cambios, choque } = await planDelDia(tx, fecha, input.turno, nuevas, now);
    if (choque) throw new UserFacingError(choque);
    await aplicarDia(tx, actor, fecha, cambios, now);
    total = sumarResumen(total, resumirCambios(cambios));
  }
  return total;
}

const filaDe = async (tx: Tx, id: string): Promise<ClassRow> => (await tx.select().from(classSession).where(eq(classSession.id, id)))[0];

/**
 * Los cambios de una fecha que las alumnas aún no ven, ya revisados (sin encimes al final). Ninguna clase que se toca tiene
 * alumnas (las que tienen son `conAlumnas` y no se tocan): no hay avisos a las alumnas. Cancelar, mover y cambiar la coach
 * sí le avisan a la coach en la campana del panel (`avisarCoach`, dentro de cada `*InTx`). Orden: cancelar, cambiar coach,
 * acortar, mover de una en una sin chocar, duración y renglón nuevos, crear. Nada queda marcado como ajustado.
 */
async function aplicarDia(tx: Tx, actor: StudioActor, fecha: string, cambios: CambioDeClase[], now: Date) {
  const cambian = cambios.filter((c): c is Extract<CambioDeClase, { tipo: 'cambia' }> => c.tipo === 'cambia');
  // 1. Las del horario que se quedan sin hora (sin alumnas): como «Cancelar una clase», con `cancel_origen = 'horario'`. No
  //    se borran: la app de la alumna no enseña canceladas, y así queda quién y cómo (decidido el 2026-12-08).
  for (const c of cambios) if (c.tipo === 'cancelar') await cancelClassInTx(tx, actor, await filaDe(tx, c.classId), undefined, now, 'horario');
  // 2. Otra coach.
  for (const c of cambian) if (c.coach) await changeCoachInTx(tx, actor, await filaDe(tx, c.classId), c.nueva.coachId, now, { manual: false });
  // 3. Las que se acortan, antes de mover: dejan lugar.
  for (const c of cambian) {
    if (c.duracion && c.nueva.durationMinutes < (await filaDe(tx, c.classId)).durationMinutes) {
      await tx.update(classSession).set({ durationMinutes: c.nueva.durationMinutes }).where(eq(classSession.id, c.classId));
    }
  }
  // 4. Mover de una en una: siempre una cuya hora nueva no choque con otra en pie ese día (como lo revisa «Mover una clase»).
  const porMover = cambian.filter((c) => c.mover);
  while (porMover.length > 0) {
    const enPie = await tx
      .select({ id: classSession.id, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
      .from(classSession)
      .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')));
    const cabe = (c: (typeof porMover)[number]) => {
      const propia = enPie.find((o) => o.id === c.classId)!;
      const ini = studioInstant(fecha, c.nueva.time).getTime();
      const fin = ini + propia.durationMinutes * MIN;
      return enPie.every((o) => o.id === c.classId || o.startsAt.getTime() >= fin || o.startsAt.getTime() + o.durationMinutes * MIN <= ini);
    };
    const i = porMover.findIndex(cabe);
    if (i < 0) throw new UserFacingError(`El ${dayLabelShort(fecha).toLowerCase()} no se pudieron acomodar las clases. Mueve una a mano y vuelve a guardar.`);
    const [c] = porMover.splice(i, 1);
    await moveClassInTx(tx, actor, await filaDe(tx, c.classId), c.nueva.time, now, { manual: false });
  }
  // 5. La duración nueva y el renglón de la versión nueva.
  for (const c of cambios) {
    if (c.tipo === 'queda' || c.tipo === 'cambia') {
      await tx.update(classSession).set({ durationMinutes: c.nueva.durationMinutes, slotId: c.nueva.slotId }).where(eq(classSession.id, c.classId));
    }
  }
  // 6. Las horas nuevas sin pareja, cada una con su renglón.
  const crear = cambios.filter((c): c is Extract<CambioDeClase, { tipo: 'crear' }> => c.tipo === 'crear');
  if (crear.length > 0) {
    await tx.insert(classSession).values(
      crear.map((c) => ({ slotId: c.nueva.slotId, localDate: fecha, startsAt: studioInstant(fecha, c.nueva.time), durationMinutes: c.nueva.durationMinutes, coachId: c.nueva.coachId })),
    );
  }
}
```

- [ ] **Paso 4: `guardarHorario`.** En `src/lib/equipo/horario.ts`, cambiar el bloque de imports entero por:

```ts
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { logAudit } from '@/lib/audit';
import { candadoDeDias } from '@/lib/booking/abrir-dias';
import { coachShortName } from '@/lib/booking/coach-name';
import { inBookingTx, pgConstraint } from '@/lib/booking/core';
import {
  aplicarTurno,
  bloquearFechas,
  fechasPorAplicar,
  fechasSinVer,
  loQueVen,
  planDelDia,
  resumirCambios,
  revisarDesde,
  sumarResumen,
  type HoraNueva,
  type LoQueVen,
  type ResumenCambio,
} from '@/lib/booking/horario-cambio';
import { addDays, dayLabelShort, isRealDate, laHora, studioDate, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
```

y sumar al final del archivo:

```ts
const UNA_POR_HORA = 'class_session_start_idx';
const enElTurno = (turno: Turno) => (turno === 'manana' ? 'en la mañana' : 'en la tarde');

/**
 * Guarda un turno desde una fecha que las alumnas aún no ven y lo aplica a las clases ya creadas que aún no ven
 * (decisiones 3 y 4, con la regla del usuario del 2026-12-08). Con la marca de lo que se vio (si cambió:
 * `CambioMientrasError` con el turno de ahora). Borra las versiones de ese turno con `desde ≥ desde`, crea la nueva
 * (siempre, aunque sea igual a la anterior: sus renglones son nuevos y ninguna clase los tiene) y la aplica
 * (`aplicarTurno`). Candados: `luma:horario`, `candadoDeDias` (con él se lee lo que ven las alumnas y se revisa la fecha:
 * «Abrir ya» no se cuela), los días, las clases y las alumnas, todos antes de borrar versiones (borrar vacía el renglón de
 * sus clases). La bitácora va en la misma transacción: si falla, no se guarda nada.
 */
export async function guardarHorario(
  db: Db,
  e: Equipo,
  input: EntradaHorario & { marca: string },
  now: Date,
): Promise<{ turno: TurnoHorario; cambios: ResumenCambio; soloSeGuarda: boolean }> {
  const actor = puede(e, 'horario.editar');
  const today = studioDate(now);
  try {
    return await inBookingTx(db, async (tx) => {
      // Un cambio de horario a la vez; el reloj también lo pide antes de crear fechas nuevas.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
      // Luego el de los días abiertos (regla de candados): con él, lo que ven las alumnas no cambia hasta guardar.
      await candadoDeDias(tx);
      const ven = await loQueVen(tx, now);
      const v = await revisarEntrada(tx, input, now, ven);
      const donde = { weekday: v.weekday, turno: v.turno };
      const antes = await versionesDe(tx, donde);
      const actual = turnoHorario(v.weekday, v.turno, antes, today);
      if (input.marca !== actual.marca) throw new CambioMientrasError(actual);
      const horas: HoraDelTurno[] = v.coach ? v.horas.map((time) => ({ time, coachId: v.coach!.id, durationMinutes: v.durationMinutes })) : [];
      const enD = antes.filter((x) => x.desde <= v.desde).at(-1);
      if (!antes.some((x) => x.desde > v.desde) && marcaDe(enD?.horas ?? []) === marcaDe(horas)) throw new UserFacingError('Así ya está el horario desde esa fecha.');
      const fechas = await fechasPorAplicar(tx, v.desde, ven);
      await bloquearFechas(tx, fechas);
      await tx
        .delete(scheduleVersion)
        .where(and(eq(scheduleVersion.weekday, v.weekday), eq(scheduleVersion.turno, v.turno), gte(scheduleVersion.desde, v.desde)));
      const [nueva] = await tx
        .insert(scheduleVersion)
        .values({ weekday: v.weekday, turno: v.turno, desde: v.desde, createdBy: e.id, createdAt: now })
        .returning({ id: scheduleVersion.id });
      if (horas.length > 0) {
        await tx
          .insert(scheduleSlot)
          .values(horas.map((h) => ({ versionId: nueva.id, weekday: v.weekday, startTime: h.time, coachId: h.coachId, durationMinutes: h.durationMinutes })));
      }
      const cambios = await aplicarTurno(tx, actor, { weekday: v.weekday, turno: v.turno, desde: v.desde }, now, ven);
      const desde = `desde el ${dayLabelShort(v.desde).toLowerCase()}`;
      await logAudit(tx, {
        actorId: e.id,
        action: 'horario.guardar',
        entity: 'horario',
        entityId: `${v.weekday}-${v.turno}`,
        summary: v.coach
          ? `Cambió el ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}: ${coachShortName(v.coach.name)}, ${joinEs(v.horas.map(timeLabel))}`
          : `Quitó las clases del ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}`,
      });
      return { turno: turnoHorario(v.weekday, v.turno, await versionesDe(tx, donde), today), cambios, soloSeGuarda: fechas.length === 0 };
    });
  } catch (err) {
    // Otra clase creada a esa hora a la vez (el índice de una clase en pie por hora), como en «Mover una clase».
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError('A esa hora ya hay otra clase.');
    throw err;
  }
}
```

(Lo de la tarea 11 en este archivo no cambia; `DIAS`, `revisarEntrada`, `versionesDe` y `turnoHorario` ya están arriba.)

- [ ] **Paso 5: Correr las pruebas**

Run: `P test tests/equipo-horario-guardar.test.ts tests/equipo-horario.test.ts tests/booking-horario-cambio.test.ts`
Expected: PASS.

- [ ] **Paso 6: Batería completa** (toca cancelar, mover y cambiar coach por dentro)

Run: `P test`
Expected: PASS. Mover, cambiar la coach y cancelar ya le avisan a la coach en la campana del panel (`avisarCoach`, tabla `notification`), también cuando lo hace el horario. Ninguna prueba de esta tarea cuenta esa tabla salvo la de la campana: las coaches de `semanaDePrueba` no tienen cuenta, así que no reciben nada. Si una prueba de otro archivo cuenta los renglones de `notification` y ahora sale con más, se revisa que sean los de la coach (no se cambia la cuenta a ciegas).

- [ ] **Paso 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/horario-cambio.ts src/lib/equipo/horario.ts tests/equipo-horario-guardar.test.ts
git commit -m "Panel: guardar el horario de un turno desde una fecha que las alumnas aún no ven y acomodar ahí las clases ya creadas sin alumnas"
```

---

---

### Tarea 13: Cuántos días ven las alumnas

`abreDias` se cambia desde el horario («Las alumnas ven 7 días», D-35; decisión 5). `guardarAbreDias(db, e, { abreDias, marca }, now)`: de 1 a 60, con la marca de lo que se vio (la que da `leerHorario().abreDias.marca`, tarea 11) y su renglón en la bitácora (`horario.dias`).

- **Bajarlo no cierra días ya abiertos** (regla 5): los días que se dejarían de ver (de hoy + nuevo + 1 a hoy + anterior) se anotan en `dia_abierto` sin `por` (decisión 5). Si alguno ya estaba anotado por «Abrir ya toda la semana», pierde su `lote`: ya no lo cierra el «Deshacer» de esa semana, porque ahora se queda abierto por haber bajado los días (antes de bajar ya se veía).
- **Subirlo no anota nada:** el reloj (tarea 4) crea las clases hasta hoy + `abreDias` + 7 en su siguiente vuelta.
- **Sin tocar las demás reglas:** todavía no hay quien guarde las reglas de reservas (lo trae la rama 2, con Políticas), así que aquí se escribe la fila `reglasReservas` de `setting` con lo guardado tal cual y solo `abreDias` cambiado, sumando 1 a su `version` y con `updatedBy`. La fila se bloquea (`for update`): dos cambios a la vez van uno detrás del otro y el segundo ya ve la marca nueva. Si la fila no existe, se crea con las de arranque (`seedBookingRules`) y luego se cambia.
- **Igual que ahora:** no cambia nada, no suma versión ni escribe bitácora, y devuelve lo de ahora (aunque la marca sea vieja: ya está como lo pidió).
- **Marca vieja** (otro valor): `CambioMientrasError` con lo de ahora (`{ valor, hasta, marca }`).

**Files:**
- Modify: `src/lib/equipo/horario.ts` (un import cambia y otro se suma; `guardarAbreDias` al final)
- Test: `tests/equipo-horario-dias.test.ts` (nuevo)

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-horario-dias.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, classSession, diaAbierto, setting } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, getBookingRules, seedBookingRules } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as horario from '@/lib/equipo/horario';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { LUNES, semanaDePrueba } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `guardarAbreDias` se revisa («No tienes permiso…» queda fuera: sale del permiso). La
// prueba de la bitácora rota llama al servicio sin la red (el error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const guardarAbreDias = async (...a: Parameters<typeof horario.guardarAbreDias>) => {
  try {
    return await horario.guardarAbreDias(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  await semanaDePrueba(db); // el reloj ya creó del 7 al 21
  await seedBookingRules(db);
  gerencia = await makeEquipo(db, 'duena');
});

const fila = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0];
const delDia = (fecha: string) => db.select().from(classSession).where(eq(classSession.localDate, fecha));

describe('cuántos días ven las alumnas', () => {
  it('subir: guarda el número sin tocar las demás reglas, no anota días y el reloj crea lo que falta', async () => {
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 8 }, version: 3 }).where(eq(setting.key, BOOKING_RULES_KEY));
    const r = await guardarAbreDias(db, gerencia, { abreDias: 20, marca: marcaDe(7) }, LUNES);
    expect(r).toEqual({ abreDias: { valor: 20, hasta: '2026-12-27', marca: marcaDe(20) }, anotados: [] });
    expect(await getBookingRules(db)).toMatchObject({ abreDias: 20, cancelarHoras: 8 });
    expect(await fila()).toMatchObject({ version: 4, updatedBy: gerencia.id });
    expect(await db.select().from(diaAbierto)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({ actorId: gerencia.id, action: 'horario.dias', entity: 'horario', entityId: 'abreDias', summary: 'Cambió los días que ven las alumnas de 7 a 20' }),
    ]);
    expect(await delDia('2026-12-28')).toEqual([]);
    await generateSessionsIfDue(db, LUNES);
    // Lunes 28: Ross a las 8 y 9 AM, José a las 6, 7 y 8 PM.
    expect(await delDia('2026-12-28')).toHaveLength(5);
  });

  it('bajar: anota los días que se dejarían de ver, que siguen viéndose; bajar otra vez anota solo los nuevos', async () => {
    const r = await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    expect(r).toEqual({ abreDias: { valor: 3, hasta: '2026-12-10', marca: marcaDe(3) }, anotados: ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'] });
    const filas = await db.select().from(diaAbierto);
    expect(filas.map((f) => f.localDate).sort()).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(filas.every((f) => f.lote === null && f.por === null)).toBe(true);
    const rules = await getBookingRules(db);
    const abiertos = await diasAbiertos(db, '2026-12-07');
    expect(veLaAlumna('2026-12-14', '2026-12-07', rules, abiertos)).toBe(true);
    expect(veLaAlumna('2026-12-15', '2026-12-07', rules, abiertos)).toBe(false);
    const r2 = await guardarAbreDias(db, gerencia, { abreDias: 1, marca: marcaDe(3) }, LUNES);
    expect(r2.anotados).toEqual(['2026-12-09', '2026-12-10']);
    expect(await db.select().from(diaAbierto)).toHaveLength(6);
    expect((await db.select().from(auditLog)).map((a) => a.summary).sort()).toEqual([
      'Cambió los días que ven las alumnas de 3 a 1',
      'Cambió los días que ven las alumnas de 7 a 3',
    ]);
  });

  it('un día abierto con «toda la semana» que se anota al bajar ya no lo cierra su «Deshacer»', async () => {
    await db.insert(diaAbierto).values({ localDate: '2026-12-12', lote: randomUUID(), por: gerencia.id, createdAt: LUNES });
    await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    const [f] = await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-12'));
    expect(f).toMatchObject({ lote: null, por: gerencia.id });
  });

  it('dos personas a la vez: con la marca vieja no se guarda y se devuelve lo de ahora', async () => {
    await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    const err = await guardarAbreDias(db, gerencia, { abreDias: 10, marca: marcaDe(7) }, LUNES).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { valor: 3, hasta: '2026-12-10', marca: marcaDe(3) } });
    expect((await getBookingRules(db)).abreDias).toBe(3);
  });

  it('igual que ahora: no cambia nada', async () => {
    const antes = (await fila()).version;
    expect(await guardarAbreDias(db, gerencia, { abreDias: 7, marca: marcaDe(7) }, LUNES)).toEqual({
      abreDias: { valor: 7, hasta: '2026-12-14', marca: marcaDe(7) }, anotados: [],
    });
    expect((await fila()).version).toBe(antes);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it('sin la fila de las reglas, la crea con las de arranque y la cambia', async () => {
    await db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await guardarAbreDias(db, gerencia, { abreDias: 5, marca: marcaDe(7) }, LUNES);
    const f = await fila();
    expect(f.version).toBe(2);
    expect(f.value).toMatchObject({ abreDias: 5, cancelarHoras: DEFAULT_BOOKING_RULES.cancelarHoras });
  });

  it('de 1 a 60 días', async () => {
    for (const abreDias of [0, 61, 2.5, Number.NaN]) {
      await expect(guardarAbreDias(db, gerencia, { abreDias, marca: marcaDe(7) }, LUNES)).rejects.toMatchObject({ message: 'Elige de 1 a 60 días.', field: 'abreDias' });
    }
    expect((await getBookingRules(db)).abreDias).toBe(7);
  });

  it('todo o nada: si no se puede escribir la bitácora, no cambia el número ni se anotan días', async () => {
    // `not valid`: el `check` no revisa los renglones que ya están (si alguno ya escribió en la bitácora, el `alter` fallaría).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(horario.guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES)).rejects.toThrow();
    expect((await getBookingRules(db)).abreDias).toBe(7);
    expect(await db.select().from(diaAbierto)).toEqual([]);
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(guardarAbreDias(db, await makeEquipo(db, 'recepcion'), { abreDias: 3, marca: marcaDe(7) }, LUNES)).rejects.toThrow(SIN_PERMISO);
  });
});
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-horario-dias.test.ts`
Expected: FAIL (`horario.guardarAbreDias` no existe: «is not a function»).

- [ ] **Paso 3: `guardarAbreDias`.** En `src/lib/equipo/horario.ts`, cambiar un import y sumar otro:

  - `import { scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';` por `import { diaAbierto, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';`
  - sumar `import { BOOKING_RULES_KEY, getBookingRules, seedBookingRules } from '@/lib/booking/rules';` (desde la regla del 2026-12-08 este archivo ya no lo importa: lee las reglas con `loQueVen`). `candadoDeDias` ya lo importa desde la tarea 12.

  y sumar al final del archivo:

```ts
/**
 * Cuántos días ven las alumnas (D-35; decisión 5 del plan de la 2b), de 1 a 60, con la marca de lo que se vio. Bajarlo no
 * cierra días ya abiertos: los que se dejarían de ver se anotan en `dia_abierto` sin `por` (y sin `lote`: el «Deshacer»
 * de una semana ya no los cierra). Subirlo no anota nada: el reloj crea las clases que falten. Se guarda en la fila de
 * las reglas de reservas sin tocar las demás (la fila bloqueada; `version` + 1). Igual que ahora: no cambia nada.
 */
export async function guardarAbreDias(
  db: Db,
  e: Equipo,
  input: { abreDias: number; marca: string },
  now: Date,
): Promise<{ abreDias: HorarioEquipo['abreDias']; anotados: string[] }> {
  puede(e, 'horario.editar');
  const n = input.abreDias;
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new UserFacingError('Elige de 1 a 60 días.', 'abreDias');
  const today = studioDate(now);
  const vista = (valor: number) => ({ valor, hasta: addDays(today, valor), marca: marcaDe(valor) });
  return inBookingTx(db, async (tx) => {
    // Primero el candado de los días abiertos (tarea 7: va antes que cualquier candado de día y que cualquier fila), porque
    // bajar el número escribe en `dia_abierto`, igual que abrir días y su «Deshacer».
    await candadoDeDias(tx);
    // Sin fila, las de arranque; luego, la fila bloqueada: dos cambios a la vez van uno detrás del otro.
    await seedBookingRules(tx);
    const [fila] = await tx.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
    const antes = (await getBookingRules(tx)).abreDias;
    if (n === antes) return { abreDias: vista(antes), anotados: [] };
    if (input.marca !== marcaDe(antes)) throw new CambioMientrasError(vista(antes));
    // Lo guardado tal cual (aunque traiga una regla que no pasa su esquema: no es de aquí arreglarla), con el número nuevo.
    const guardado = fila.value !== null && typeof fila.value === 'object' && !Array.isArray(fila.value) ? (fila.value as Record<string, unknown>) : {};
    await tx
      .update(setting)
      .set({ value: { ...guardado, abreDias: n }, version: fila.version + 1, updatedBy: e.id, updatedAt: now })
      .where(eq(setting.key, BOOKING_RULES_KEY));
    const anotados: string[] = [];
    for (let d = n + 1; d <= antes; d++) anotados.push(addDays(today, d));
    if (anotados.length > 0) {
      await tx
        .insert(diaAbierto)
        .values(anotados.map((localDate) => ({ localDate, lote: null, por: null, createdAt: now })))
        .onConflictDoUpdate({ target: diaAbierto.localDate, set: { lote: null } });
    }
    await logAudit(tx, {
      actorId: e.id, action: 'horario.dias', entity: 'horario', entityId: 'abreDias',
      summary: `Cambió los días que ven las alumnas de ${antes} a ${n}`,
    });
    return { abreDias: vista(n), anotados };
  });
}
```

- [ ] **Paso 4: Correr las pruebas**

Run: `P test tests/equipo-horario-dias.test.ts tests/equipo-horario.test.ts tests/equipo-horario-guardar.test.ts`
Expected: PASS.

- [ ] **Paso 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/horario.ts tests/equipo-horario-dias.test.ts
git commit -m "Panel: cuántos días ven las alumnas desde el horario; bajarlo deja abiertos los días que ya se veían"
```

---

---

### Tarea 14: Los reformers

Agregar uno, decir dónde está, sacarlo de uso y volverlo a usar (decisión 12; spec del panel, secciones 9 y 11; dibujo `reformersP` de `fuente\p3-linea.js`). Sacar uno vale para las clases en pie que aún no empiezan: cada reserva en él pasa al primer reformer libre de su clase (por número) con el aviso nuevo `lugar_cambiado`; si no hay libre, toma el que apartaba una oferta en pie (la reserva va antes que la lista de espera); solo si todos los demás tienen reserva, se cancela, se le regresa la clase y se le avisa con «El estudio canceló tu reserva». Una oferta en pie que lo apartaba, o que apartaba el lugar que tomó una reserva, pasa a otro libre o vuelve a esperar sin aviso (G18). Sacarlo no mueve, cancela ni cambia ninguna clase: no le avisa a ninguna coach. Cada reformer es una pieza con su marca (decisión 13).

Tres decisiones de detalle de esta tarea (van en «Cambios al armazón» de la respuesta; la segunda la decidió el usuario el 2026-12-07):

- **Nadie queda en un reformer guardado, tampoco en una clase nueva.** Además del orden del armazón (`luma:reformers`, luego todas las clases en pie que no han empezado por id, luego alumnas), `sacarReformerEnTx` toma la tabla `class_session` en modo `SHARE ROW EXCLUSIVE` justo después del candado de aviso: mientras se saca (milisegundos), ninguna clase se crea, se vuelve a abrir, se mueve, se cancela ni se borra (choca con `insert`, `update` y `delete`; no con leer ni con bloquear una fila, así que reservar, que bloquea la clase pero no la escribe, no choca así). Sin esto, una clase creada o vuelta a abrir mientras (abrir una clase, guardar el horario, volver a abrir, el reloj) podía recibir una reserva en ese reformer que no estaba en la lista. **Con quien ya bloqueó una clase en pie sin empezar y la va a escribir** (mover, cambiar la coach, cancelar, cerrar un día, deshacer una extra, guardar el horario) **no es una espera sino un interbloqueo** (revisión del plan, P2-I1): el `LOCK TABLE` entra (es compatible con su `for no key update`), sacar espera esa fila y la otra, al escribir, espera la tabla. Postgres corta una de las dos con 40P01 y, como las dos van en `inBookingTx`, se repite y terminan las dos. Es el arreglo mínimo y se queda así; lo prueba el caso 7 de la tarea 16 (en los dos órdenes).
- **La reserva va antes que la lista de espera** (decidido por el usuario el 2026-12-07, revisión del plan P2-I2). El lugar de cada reserva se busca en dos pasos: primero el primer reformer que nadie tiene, ni reserva ni oferta en pie (`takenReformers` con `now`: una oferta ya vencida no aparta); si no hay, el primero que no tiene reserva, contando **solo las reservas** (`takenReformers` con la opción nueva `soloReservas`, que se suma en `core.ts`): lo apartaba una oferta en pie, y esa oferta le cede el lugar por el mismo camino que las ofertas del reformer que sale (pasa a otro libre o vuelve a esperar con su turno, sin aviso, G18). Solo si todos los demás tienen reserva, la reserva se cancela. Se busca primero uno del todo libre para no mover una oferta sin necesidad. Una oferta vencida que apartaba el reformer que sale (o el que toma una reserva) se queda como está y la vence el reloj por el camino de siempre (`expireOffer`, G18). Solo se mueven las ofertas en pie.
- **`notices.lugarCambiado` lleva `now`** (`lugarCambiado(bookingId, classId, c, numero, now)`): su clave es `lugar:<reserva>:<ms>`, para que, si el reformer nuevo también sale de uso, el segundo aviso entre a la bandeja (con la clave sin hora no entraría). Y **`notices.reservaSinLugar` lleva `ilimitado`** (`reservaSinLugar(bookingId, c, ilimitado)`): con Ilimitado no hay clase que regresar, se le dice lo de su día, como `reservaCancelada`.

`agregarReformer` recibe `numero`, el que enseñó la hoja («Agregar el reformer 6»): si ya no es el que sigue, es «Alguien cambió esto mientras lo veías.» con la lista nueva (así el doble clic tampoco agrega dos). `actual`, en todo choque de reformers, es la lista entera (`ReformersVista`), para que la pantalla la vuelva a pintar.

**Files:**
- Modify: `src/lib/booking/core.ts` (`takenReformers` suma la opción `soloReservas`)
- Create: `src/lib/booking/reformer-fuera.ts` (`candadoReformers`, `sacarReformerEnTx`, `ReformerFuera`, `NOTA_SIN_LUGAR`)
- Create: `src/lib/equipo/reformers.ts` (`leerReformers`, `agregarReformer`, `cambiarReformer`, `sacarDeUso`, `volverAUsar`, sus tipos y textos)
- Modify: `src/lib/booking/notices.ts` (`lugar_cambiado` en `NoticeKind`; `notices.lugarCambiado` y `notices.reservaSinLugar`)
- Modify: `src/lib/avisos/canales.ts` (`CHANNELS.lugar_cambiado`), `src/lib/avisos/bandeja-vista.ts` (`ICONOS.lugar_cambiado`), `src/lib/avisos/vigencia.ts` (`deliverableUntil` del tipo nuevo)
- Test: `tests/equipo-reformers.test.ts` (nuevo); `tests/avisos-canales.test.ts` (la tabla trae el tipo nuevo: sin este cambio, «la tabla trae todos los tipos de aviso» falla), `tests/avisos-bandeja-vista.test.ts`, `tests/avisos-vigencia.test.ts`

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/equipo-reformers.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, creditMovement, reformer, studentNotification, waitlistEntry } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { expireOffers, offerFreePlacesTick } from '@/lib/booking/clock';
import { balanceOf, freeReformers } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { NOTA_SIN_LUGAR } from '@/lib/booking/reformer-fuera';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as reformers from '@/lib/equipo/reformers';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de los servicios de reformers en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const leerReformers = red(reformers.leerReformers);
const agregarReformer = red(reformers.agregarReformer);
const cambiarReformer = red(reformers.cambiarReformer);
const sacarDeUso = red(reformers.sacarDeUso);
const volverAUsar = red(reformers.volverAUsar);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(5)); // la red sí atrapó mensajes

let db: Db;
let studio: Studio;
let gerencia: Equipo;
const DIO = at('2026-11-20', '10:00');
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
});

type Reserva = { studentId: string; bookingId: string; pkg: string };
/** Una alumna nueva, con su paquete, que reserva ese reformer (por número) en la clase. */
async function reservaEn(classId: string, numero: number, nombre: string, typeKey = '12'): Promise<Reserva> {
  const studentId = await makeStudent(db, nombre);
  const pkg = await grantPackage(db, SISTEMA, { studentId, typeKey }, DIO);
  const { bookingId } = await book(db, alumna(studentId), { studentId, classId, reformerId: studio.reformers[numero - 1].id }, DIO);
  return { studentId, bookingId, pkg };
}
/** La clase con los cinco reformers reservados, por número; `ilimitada` es el número que reserva con Ilimitado. */
async function llena(classId: string, ilimitada?: number): Promise<Record<number, Reserva>> {
  const out: Record<number, Reserva> = {};
  for (const n of [1, 2, 3, 4, 5]) out[n] = await reservaEn(classId, n, `Llena ${n}`, n === ilimitada ? 'ilimitado' : '12');
  return out;
}
/** Una alumna con paquete que se anota en la lista de espera de la clase (llena). */
async function enEspera(classId: string, nombre: string) {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, DIO);
  const { entryId } = await joinWaitlist(db, alumna(studentId), { studentId, classId }, DIO);
  return { studentId, entryId };
}
const soltar = (r: Reserva, now = NOW) => cancelBooking(db, alumna(r.studentId), { studentId: r.studentId, bookingId: r.bookingId, expected: 'a_tiempo' }, now);
const reservaDe = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];
const filaDe = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0];
const avisosDe = (studentId: string) => db.select().from(studentNotification).where(eq(studentNotification.studentId, studentId));
const rf = (n: number) => studio.reformers[n - 1].id;
/** El reformer `n` como lo lee la pantalla, con su marca. */
const leido = async (n: number) => (await leerReformers(db, gerencia, NOW)).reformers.find((r) => r.number === n)!;
const sacar = async (n: number, now = NOW) => {
  const r = await leido(n);
  return sacarDeUso(db, gerencia, { reformerId: r.id, marca: r.marca }, now);
};
const logsDe = (action: string) => db.select().from(auditLog).where(eq(auditLog.action, action));

describe('leer los reformers', () => {
  it('cada uno con dónde está, si está en uso, sus reservas por venir y su marca; cuántos en uso y el número que sigue', async () => {
    await db.update(reformer).set({ label: 'junto a la entrada' }).where(eq(reformer.id, rf(1)));
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    await reservaEn(c, 1, 'Ana');
    const yaEmpezo = await makeClass(db, studio, '2026-11-23', '09:30');
    await reservaEn(yaEmpezo, 1, 'Bea'); // ya empezó: no cuenta
    const v = await leerReformers(db, gerencia, NOW);
    expect(v).toMatchObject({ enUso: 5, siguiente: 6 });
    expect(v.reformers.map((r) => r.number)).toEqual([1, 2, 3, 4, 5]);
    expect(v.reformers[0]).toMatchObject({ id: rf(1), label: 'junto a la entrada', inUse: true, reservas: 1 });
    expect(v.reformers[1].reservas).toBe(0);
    expect(v.reformers[0].marca).toMatch(/\S/);
    expect(v.reformers[0].marca).not.toBe(v.reformers[1].marca);
  });
});

describe('sacar un reformer de uso', () => {
  it('su reserva pasa al primer reformer libre de su clase, con aviso; la clase que ya empezó no se toca', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const bea = await reservaEn(c, 1, 'Bea');
    const ana = await reservaEn(c, 4, 'Ana');
    const enCurso = await makeClass(db, studio, '2026-11-23', '09:30');
    const dora = await reservaEn(enCurso, 4, 'Dora');
    expect(await sacar(4)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await reservaDe(ana.bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(2) }); // el 1 es de Bea
    expect((await reservaDe(dora.bookingId)).reformerId).toBe(rf(4));
    expect(await balanceOf(db, ana.pkg)).toBe(11);
    const [aviso] = (await avisosDe(ana.studentId)).filter((n) => n.kind === 'lugar_cambiado');
    expect(aviso).toMatchObject({ title: 'Cambiamos tu lugar', href: `/clase/${c}` });
    expect(aviso.body).toMatch(/reformer 2\b/);
    expect((await avisosDe(dora.studentId)).filter((n) => n.kind === 'lugar_cambiado')).toEqual([]);
    expect((await freeReformers(db, c)).map((x) => x.number)).toEqual([3, 5]);
    expect((await db.select().from(reformer).where(eq(reformer.id, rf(4))))[0].inUse).toBe(false);
    const [log] = await logsDe('reformer.fuera');
    expect(log).toMatchObject({ actorId: gerencia.id, entity: 'reformer', entityId: rf(4), summary: 'Sacó de uso el reformer 4 · 1 reserva cambió de lugar' });
    for (const s of [ana, bea, dora]) expect(await invariantesReservas(db, s.studentId, NOW)).toEqual([]);
  });

  it('en una clase llena se cancela su reserva, se le regresa la clase y se le avisa; con Ilimitado no hay clase que regresar', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c, 3);
    const tres = await leido(3); // su marca no cambia al sacar otro reformer: cada uno es su pieza
    expect(await sacar(4)).toMatchObject({ movidas: 0, canceladas: 1 });
    expect(await reservaDe(s[4].bookingId)).toMatchObject({ status: 'cancelada', cancelledAt: NOW });
    expect(await balanceOf(db, s[4].pkg)).toBe(12);
    const [mov] = await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, s[4].bookingId), eq(creditMovement.reason, 'cancelacion')));
    expect(mov).toMatchObject({ delta: 1, actorKind: 'equipo', actorId: gerencia.id, note: NOTA_SIN_LUGAR });
    const [aviso] = (await avisosDe(s[4].studentId)).filter((n) => n.kind === 'reserva_cancelada');
    expect(aviso).toMatchObject({ title: 'El estudio canceló tu reserva', href: '/mis-clases', dedupeKey: `reserva-cancelada:${s[4].bookingId}` });
    expect(aviso.body).toContain('ya no quedó lugar');
    expect(aviso.body).toContain('La clase regresó a tu paquete.');
    // El Ilimitado también se cancela: su movimiento queda en 0 y el aviso habla de su día.
    expect(await sacarDeUso(db, gerencia, { reformerId: tres.id, marca: tres.marca }, NOW)).toMatchObject({ movidas: 0, canceladas: 1 });
    const [movIl] = await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, s[3].bookingId), eq(creditMovement.reason, 'cancelacion')));
    expect(movIl.delta).toBe(0);
    const [avisoIl] = (await avisosDe(s[3].studentId)).filter((n) => n.kind === 'reserva_cancelada');
    expect(avisoIl.body).toContain('Puedes reservar otra clase ese día.');
    const [log] = (await logsDe('reformer.fuera')).filter((l) => l.entityId === rf(4));
    expect(log.summary).toBe('Sacó de uso el reformer 4 · 1 reserva se canceló por falta de lugar');
    for (const n of [1, 2, 3, 4, 5]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
  });

  it('la oferta de la lista que apartaba ese reformer pasa a otro libre, sin aviso', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2]); // a Wendy se le aparta el 2
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
    await soltar(s[4]); // nadie más espera: el 4 queda libre
    const antes = await filaDe(w.entryId);
    expect(await sacar(2)).toMatchObject({ movidas: 0, canceladas: 0, ofertasMovidas: 1, ofertasEsperando: 0 });
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(4), offerExpiresAt: antes.offerExpiresAt });
    const tipos = (await avisosDe(w.studentId)).map((n) => n.kind);
    expect(tipos.filter((k) => k === 'lugar_liberado')).toHaveLength(1);
    expect(tipos).not.toContain('tiempo_acabado');
    expect(tipos).not.toContain('lugar_cambiado');
  });

  it('sin lugar libre, la oferta vuelve a esperar con su turno y sin aviso (G18); al volver a usarlo, el reloj se lo aparta otra vez', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2]);
    const r = await sacar(2);
    expect(r).toMatchObject({ ofertasMovidas: 0, ofertasEsperando: 1 });
    const fila = await filaDe(w.entryId);
    expect(fila).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(fila.offeredAt).not.toBeNull();
    expect((await avisosDe(w.studentId)).map((n) => n.kind)).not.toContain('tiempo_acabado');
    await volverAUsar(db, gerencia, { reformerId: rf(2), marca: r.marca }, NOW);
    const [log] = await logsDe('reformer.en_uso');
    expect(log).toMatchObject({ entity: 'reformer', entityId: rf(2), summary: 'Volvió a poner en uso el reformer 2' });
    expect(await offerFreePlacesTick(db, at('2026-11-23', '10:01'))).toBe(1);
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
  });

  it('una oferta ya vencida en ese reformer no se mueve: la vence el reloj, como siempre (G18)', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2], at('2026-11-23', '09:00')); // la oferta vence a las 9:30
    expect(await sacar(2)).toMatchObject({ ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
    await expireOffers(db, NOW);
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'esperando', reformerId: null });
    expect((await avisosDe(w.studentId)).map((n) => n.kind)).not.toContain('tiempo_acabado');
  });

  it('una reserva va antes que la fila: el lugar de una oferta ya vencida es para ella', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2], at('2026-11-23', '09:00')); // a Wendy se le aparta el 2 hasta las 9:30
    expect(await sacar(4)).toMatchObject({ movidas: 1, canceladas: 0 });
    expect((await reservaDe(s[4].bookingId)).reformerId).toBe(rf(2));
    await expireOffers(db, NOW);
    expect((await filaDe(w.entryId)).status).toBe('vencida');
    for (const n of [1, 2, 3, 4, 5]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
  });

  it('la reserva le gana el lugar a una oferta en pie: sin otro libre, la oferta se lo cede y vuelve a esperar sin aviso; nadie se cancela', async () => {
    // Decidido por el usuario el 2026-12-07 (revisión del plan, P2-I2): la reserva confirmada va antes que la lista de espera.
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[5]); // a Wendy se le aparta el 5 hasta las 10:30: a las 10:00 sigue en pie
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(5) });
    expect(await sacar(2)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 1 });
    expect(await reservaDe(s[2].bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(5) });
    for (const n of [1, 3, 4]) expect((await reservaDe(s[n].bookingId)).status).toBe('reservada');
    const [aviso] = (await avisosDe(s[2].studentId)).filter((n) => n.kind === 'lugar_cambiado');
    expect(aviso.body).toMatch(/reformer 5\b/);
    expect((await avisosDe(s[2].studentId)).filter((n) => n.kind === 'reserva_cancelada')).toEqual([]);
    // La oferta cedió el lugar: vuelve a esperar con su turno, sin «Se acabó el tiempo» ni otro aviso (G18).
    const fila = await filaDe(w.entryId);
    expect(fila).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(fila.offeredAt).not.toBeNull();
    const tipos = (await avisosDe(w.studentId)).map((n) => n.kind);
    expect(tipos).not.toContain('tiempo_acabado');
    expect(tipos).not.toContain('lugar_cambiado');
    expect(await logsDe('reformer.fuera')).toEqual([expect.objectContaining({ summary: 'Sacó de uso el reformer 2 · 1 reserva cambió de lugar' })]);
    for (const n of [1, 2, 3, 4]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
    expect(await invariantesReservas(db, w.studentId, NOW)).toEqual([]);
  });

  it('con un reformer que nadie tiene, la reserva va ahí y la oferta en pie se queda con el suyo', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[4]); // a Wendy se le aparta el 4
    await soltar(s[5]); // nadie más espera: el 5 queda libre
    expect(await sacar(2)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect((await reservaDe(s[2].bookingId)).reformerId).toBe(rf(5));
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(4) });
  });

  it('no se puede sacar el último en uso; uno ya fuera de uso no se saca otra vez; uno en uso no se vuelve a poner', async () => {
    for (const n of [1, 2, 3, 4]) await sacar(n);
    await expect(sacar(5)).rejects.toThrow(reformers.ULTIMO_EN_USO);
    expect((await db.select().from(reformer).where(eq(reformer.inUse, true))).map((r) => r.number)).toEqual([5]);
    const uno = await leido(1);
    await expect(sacarDeUso(db, gerencia, { reformerId: uno.id, marca: uno.marca }, NOW)).rejects.toThrow(reformers.YA_FUERA);
    const cinco = await leido(5);
    await expect(volverAUsar(db, gerencia, { reformerId: cinco.id, marca: cinco.marca }, NOW)).rejects.toThrow(reformers.YA_EN_USO);
    await expect(sacarDeUso(db, gerencia, { reformerId: crypto.randomUUID(), marca: 'x' }, NOW)).rejects.toThrow(reformers.NO_REFORMER);
    await expect(sacarDeUso(db, gerencia, { reformerId: 'x', marca: 'x' }, NOW)).rejects.toThrow(reformers.NO_REFORMER);
  });
});

describe('agregar y cambiar dónde está', () => {
  it('agregar: el número que sigue, en uso; cada clase gana un lugar; el doble envío no agrega dos', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const v = await leerReformers(db, gerencia, NOW);
    const r = await agregarReformer(db, gerencia, { label: '  junto al espejo ', numero: v.siguiente }, NOW);
    expect(r).toMatchObject({ number: 6 });
    expect((await db.select().from(reformer).where(eq(reformer.id, r.reformerId)))[0]).toMatchObject({ number: 6, label: 'junto al espejo', inUse: true });
    expect(await freeReformers(db, c)).toHaveLength(6);
    const err = await agregarReformer(db, gerencia, { label: 'otro', numero: v.siguiente }, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ enUso: 6, siguiente: 7 });
    expect(await db.select().from(reformer)).toHaveLength(6);
    const [log] = await logsDe('reformer.agregar');
    expect(log).toMatchObject({ entity: 'reformer', entityId: r.reformerId, summary: 'Agregó el reformer 6 · junto al espejo' });
    // Los números no se repiten: con el 6 fuera de uso, el que sigue es el 7.
    await sacar(6);
    expect((await leerReformers(db, gerencia, NOW)).siguiente).toBe(7);
  });

  it('dónde está: se escribe y no pasa de 40 letras', async () => {
    const v = await leerReformers(db, gerencia, NOW);
    await expect(agregarReformer(db, gerencia, { label: '   ', numero: v.siguiente }, NOW)).rejects.toMatchObject({ message: 'Escribe dónde está.', field: 'label' });
    await expect(agregarReformer(db, gerencia, { label: '​', numero: v.siguiente }, NOW)).rejects.toMatchObject({ field: 'label' });
    await expect(agregarReformer(db, gerencia, { label: 'a'.repeat(41), numero: v.siguiente }, NOW)).rejects.toThrow('Es muy largo. Usa hasta 40 letras.');
    const tres = v.reformers[2];
    await expect(cambiarReformer(db, gerencia, { reformerId: tres.id, label: '', marca: tres.marca }, NOW)).rejects.toMatchObject({ field: 'label' });
    expect(await db.select().from(reformer)).toHaveLength(5);
  });

  it('cambiar dónde está con su marca; dos personas a la vez: la segunda recibe lo nuevo, y otra pieza no choca', async () => {
    const otra = await makeEquipo(db, 'duena');
    const v = await leerReformers(db, gerencia, NOW);
    const [tres, cinco] = [v.reformers[2], v.reformers[4]];
    const r = await cambiarReformer(db, gerencia, { reformerId: tres.id, label: 'al centro del salón', marca: tres.marca }, NOW);
    expect(r.marca).not.toBe(tres.marca);
    const err = await cambiarReformer(db, otra, { reformerId: tres.id, label: 'cerca del espejo', marca: tres.marca }, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    const actual = (err as CambioMientrasError).actual as reformers.ReformersVista;
    expect(actual.reformers.find((x) => x.number === 3)).toMatchObject({ label: 'al centro del salón', marca: r.marca });
    // Sacarlo de uso con la marca de antes tampoco: lo que vio ya no es lo que hay.
    await expect(sacarDeUso(db, otra, { reformerId: tres.id, marca: tres.marca }, NOW)).rejects.toBeInstanceOf(CambioMientrasError);
    // El 5 es otra pieza: su marca de antes sigue valiendo.
    await cambiarReformer(db, otra, { reformerId: cinco.id, label: 'junto al ventanal', marca: cinco.marca }, NOW);
    expect((await leerReformers(db, gerencia, NOW)).reformers.map((x) => x.label)).toEqual(['', '', 'al centro del salón', '', 'junto al ventanal']);
    expect((await logsDe('reformer.cambiar')).map((l) => l.summary).sort()).toEqual([
      'Cambió dónde está el reformer 3: al centro del salón',
      'Cambió dónde está el reformer 5: junto al ventanal',
    ]);
  });
});

describe('permisos', () => {
  it('Recepción y la coach no leen ni cambian los reformers', async () => {
    const v = await leerReformers(db, gerencia, NOW);
    const uno = v.reformers[0];
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(leerReformers(db, e, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(agregarReformer(db, e, { label: 'nuevo', numero: v.siguiente }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cambiarReformer(db, e, { reformerId: uno.id, label: 'otro', marca: uno.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(sacarDeUso(db, e, { reformerId: uno.id, marca: uno.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(volverAUsar(db, e, { reformerId: uno.id, marca: uno.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
    expect(await db.select().from(auditLog).where(eq(auditLog.entity, 'reformer'))).toEqual([]);
  });
});
```

En `tests/avisos-vigencia.test.ts`, al final (antes de `describe('los demás'`):

```ts
describe('«Cambiamos tu lugar» (un reformer salió de uso)', () => {
  it('sirve hasta la clase mientras la reserva siga en pie, y solo el del último cambio de lugar de esa reserva', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const label = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    const primero = notices.lugarCambiado(bookingId, cls, label, 2, at('2026-11-23', '10:00'));
    expect(primero).toMatchObject({ kind: 'lugar_cambiado', href: `/clase/${cls}` });
    await notifyStudent(db, sofia, primero);
    expect(await deliverableUntil(db, aviso('lugar_cambiado', primero.dedupeKey), NOW)).toEqual(at('2026-11-23', '18:00'));
    // El reformer 2 también salió de uso: el aviso de antes ya nombra otro número.
    const segundo = notices.lugarCambiado(bookingId, cls, label, 3, at('2026-11-23', '11:00'));
    expect(await notifyStudent(db, sofia, segundo)).toBe(true);
    expect(await deliverableUntil(db, aviso('lugar_cambiado', primero.dedupeKey), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), NOW)).toEqual(at('2026-11-23', '18:00'));
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), at('2026-11-23', '18:00'))).toBeNull();
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), NOW)).toBeNull();
  });
});
```

En `tests/avisos-canales.test.ts`, en el `it.each` de «por dónde sale cada aviso», después del renglón de `reserva_cancelada`:

```ts
    ['lugar_cambiado', 'enviar', 'enviar', true],
```

y en «la tabla trae todos los tipos de aviso», sumar `'lugar_cambiado'` al arreglo:

```ts
      ['clase_cancelada', 'clase_movida', 'coach_cambiada', 'espera_movida', 'lugar_cambiado', 'lugar_liberado', 'lugar_para_todas', 'meta', 'paquete_vence', 'pausa_aceptada', 'pausa_no_aceptada', 'pocas_clases', 'recordatorio', 'reserva_cambiada', 'reserva_cancelada', 'reserva_hecha', 'tiempo_acabado'].sort(),
```

En `tests/avisos-bandeja-vista.test.ts`, en «uno por tipo; lo desconocido, la campana», después del de `lugar_para_todas`:

```ts
    expect(iconoDe('lugar_cambiado')).toBe('boleto');
```

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/equipo-reformers.test.ts tests/avisos-vigencia.test.ts tests/avisos-canales.test.ts tests/avisos-bandeja-vista.test.ts`
Expected: FAIL (`@/lib/equipo/reformers` y `@/lib/booking/reformer-fuera` no existen; `notices.lugarCambiado` no existe; la tabla de canales no trae `lugar_cambiado`; el ícono sale «campana»).

- [ ] **Paso 3: Los avisos nuevos.** En `src/lib/booking/notices.ts`, sumar el tipo a `NoticeKind` (después de `'coach_cambiada'`):

```ts
  | 'lugar_cambiado'
```

y en `notices`, después de `coachCambiada`:

```ts
  /**
   * Un reformer salió de uso y su reserva pasó a otro de su clase (decisión 12 del plan de la 2b). La liga lleva a su clase,
   * donde puede elegir otro. La clave lleva la reserva en su segundo pedazo (`vigencia.ts`) y la hora del cambio: si su
   * reformer nuevo también sale de uso, este segundo aviso entra y el de antes ya no sale.
   */
  lugarCambiado: (bookingId: string, classId: string, c: ClassLabel, numero: number, now: Date): Notice => ({
    kind: 'lugar_cambiado',
    title: 'Cambiamos tu lugar',
    body: `${c.when} con ${c.coach}. Ahora tienes el reformer ${numero}; si prefieres otro, puedes cambiarlo.`,
    href: `/clase/${classId}`,
    dedupeKey: `lugar:${bookingId}:${now.getTime()}`,
  }),
```

y después de `reservaCancelada`:

```ts
  /**
   * Un reformer salió de uso y su clase ya no tenía otro libre: se canceló su reserva y se le regresó la clase (decisión 12
   * del plan de la 2b). El tipo, el título, el destino y la clave de «El estudio canceló tu reserva» (`reservaCancelada`):
   * sale por los mismos canales y hasta la misma hora. Con Ilimitado no hay clase que regresar: se le dice lo de su día.
   */
  reservaSinLugar: (bookingId: string, c: ClassLabel, ilimitado: boolean): Notice => ({
    kind: 'reserva_cancelada',
    title: 'El estudio canceló tu reserva',
    body: `${c.when} con ${c.coach}. Uno de los reformers dejó de usarse y ya no quedó lugar para ti en esa clase. ${
      ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresó a tu paquete.'
    }`,
    href: '/mis-clases',
    dedupeKey: `reserva-cancelada:${bookingId}`,
  }),
```

En `src/lib/avisos/canales.ts`, en `CHANNELS`, después de `coach_cambiada`:

```ts
  // Un reformer salió de uso y su reserva pasó a otro (decisión 12 del plan de la 2b): como «Cambió tu coach».
  lugar_cambiado: { email: 'respaldo', app: true, type: null },
```

En `src/lib/avisos/bandeja-vista.ts`, en `ICONOS`, después de `lugar_para_todas`:

```ts
  lugar_cambiado: 'boleto',
```

En `src/lib/avisos/vigencia.ts`, después de `delUltimoCambioDeCoach`:

```ts
/**
 * «Cambiamos tu lugar» sale solo si es del último cambio de lugar de esa reserva: si su reformer nuevo también salió de uso,
 * el aviso de antes nombraría un número que ya no es el suyo. Se compara la hora que lleva la clave (`lugar:<reserva>:<ms>`).
 */
async function delUltimoCambioDeLugar(db: DbOrTx, n: Notice, studentId: string) {
  const [, ref] = n.dedupeKey.split(':');
  const cuando = horaDeLaClave(n.dedupeKey);
  if (!Number.isFinite(cuando)) return false;
  const suyos = await db
    .select({ key: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), like(studentNotification.dedupeKey, `lugar:${ref}:%`)));
  return suyos.every((x) => horaDeLaClave(x.key) <= cuando);
}
```

y en el `switch` de `deliverableUntil`, antes de `case 'clase_cancelada':`:

```ts
    case 'lugar_cambiado': {
      // Como «Cambió tu coach»: mientras la reserva siga en pie y la clase también, hasta que empieza (o 24 horas), y solo el
      // del último cambio de lugar. Si después se movió la clase, sale igual: es el único aviso que le dice su reformer.
      const b = await bookingClass(db, ref);
      const sigue = b && b.status === 'reservada' && b.classStatus === 'programada' && (await delUltimoCambioDeLugar(db, n, b.studentId));
      until = sigue ? earliest(b.startsAt, maxAge) : null;
      break;
    }
```

- [ ] **Paso 4: `takenReformers` con `soloReservas`, y `reformer-fuera.ts`**

En `src/lib/booking/core.ts`, `takenReformers` (renglones 224 a 250, con su comentario) queda así (suma la opción `soloReservas`; sin ella cuenta exactamente lo mismo que hoy):

```ts
/**
 * Los reformers ocupados de cada clase: los de sus reservas en pie y los apartados por una oferta.
 * Es la única cuenta de lugares del sistema: la usan reservar (`freeReformers`), el horario y Elegir lugar (2c).
 * Con `now`, una oferta vencida ya no aparta (para lo que solo lee y no puede vencerla); sin `now`, cuenta toda oferta
 * en pie (las operaciones vencen antes las suyas con `expireDueOffers`). Una oferta sin hora de vencimiento sigue
 * apartando también con `now`, porque `expireDueOffers` nunca la vence. El 3 suma aquí el lugar apartado mientras
 * paga (regla 14 de la spec).
 * Con `soloReservas`, solo los de sus reservas en pie, sin las ofertas: sacar un reformer de uso lo usa para que una
 * reserva le gane el lugar a una oferta de la lista de espera (plan de la 2b, tarea 14; decidido por el usuario el
 * 2026-12-07). Nadie más lo pide: para reservar, una oferta sí aparta.
 *
 * Caso pasajero, a propósito: con `now`, el horario deja de contar una oferta recién vencida y enseña ese lugar libre.
 * Pero si en esa clase hay alguien «esperando», `book` vence la oferta y le pasa el lugar a la siguiente de la fila
 * (`offerFreePlaces`), así que contesta `ClassFullError`. Dura hasta que pasa el reloj (cada minuto); en pantalla lo
 * cubre la lectura 10 del plan del 2c.
 */
export async function takenReformers(
  db: DbOrTx,
  classIds: string[],
  opts: { now?: Date; soloReservas?: boolean } = {},
): Promise<Map<string, Set<string>>> {
  const out = new Map(classIds.map((id) => [id, new Set<string>()]));
  if (classIds.length === 0) return out;
  const booked = await db
    .select({ classId: booking.classId, reformerId: booking.reformerId })
    .from(booking)
    .where(and(inArray(booking.classId, classIds), inArray(booking.status, HOLDING)));
  const held = opts.soloReservas
    ? []
    : await db
        .select({ classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
        .from(waitlistEntry)
        .where(and(inArray(waitlistEntry.classId, classIds), eq(waitlistEntry.status, 'ofrecida'), opts.now ? or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, opts.now)) : undefined));
  for (const r of [...booked, ...held]) if (r.reformerId) out.get(r.classId)?.add(r.reformerId);
  return out;
}
```

Y el archivo nuevo:

```ts
// src/lib/booking/reformer-fuera.ts
import { and, asc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { booking, classSession, reformer, waitlistEntry } from '@/db/schema';
import { SIN_MARCA, addMovement, classLabel, freeReformers, lockStudentRow, notifyStudent, packageOf, takenReformers, type StudioActor } from './core';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { studioDate } from './time';

/** Lo que pasó al sacar un reformer de uso. */
export type ReformerFuera = {
  /** Reservas que pasaron a otro reformer de su clase («Cambiamos tu lugar»). */
  movidas: number;
  /** Reservas canceladas porque su clase ya no tenía otro libre (se les regresó la clase, con aviso). */
  canceladas: number;
  /** Ofertas en pie de la lista de espera (en este reformer, o en el que tomó una reserva) que pasaron a otro libre (sin aviso). */
  ofertasMovidas: number;
  /** Ofertas en pie (en este reformer, o en el que tomó una reserva) que, sin otro libre, volvieron a esperar con su turno (sin aviso, G18). */
  ofertasEsperando: number;
};

/** La nota del movimiento que le regresa la clase a quien se quedó sin lugar (la alumna no la ve). */
export const NOTA_SIN_LUGAR = 'Un reformer salió de uso y su clase se quedó sin lugar';

/** Todo lo que cambia los reformers va uno detrás del otro: agregar, decir dónde está, sacar de uso y volver a usar. */
export async function candadoReformers(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reformers'))`);
}

/**
 * Sacar un reformer de uso (decisión 12 del plan de la 2b; regla 8 del usuario). Vale para las clases en pie que aún no
 * empiezan; las que ya empezaron siguen como estaban. Cada reserva en él pasa al primer reformer en uso que nadie tiene en
 * su clase (por número; una oferta ya vencida no lo aparta, `takenReformers` con `now`) y se le avisa («Cambiamos tu
 * lugar»). La reserva va antes que la lista de espera (decidido por el usuario el 2026-12-07, revisión del plan P2-I2): si
 * no hay ninguno libre, toma el primero que no tiene reserva (`takenReformers` con `soloReservas`), que apartaba una oferta
 * en pie, y esa oferta le cede el lugar. Solo si todos los demás tienen reserva, la suya se cancela como si el estudio la
 * cancelara a tiempo: se le regresa la clase (en el Ilimitado, el movimiento queda en 0), se le acomoda la fila (regla 1) y
 * se le avisa («El estudio canceló tu reserva»). Después, cada oferta en pie que apartaba este reformer, o el lugar que tomó
 * una reserva, pasa a otro libre (sin aviso: el suyo no dice número) o, sin lugar, vuelve a esperar con su turno y sin
 * aviso, como en `expireOffer` (G18). Una oferta ya vencida no se toca: el reloj la vence por el camino de siempre
 * (`expireOffer` ya sabe de reformers fuera de uso). Quien llama revisa antes que esté en uso y que no sea el último; todo
 * va en su transacción. No mueve, cancela ni cambia ninguna clase, así que no le avisa a ninguna coach.
 * Candados: `luma:reformers` (quien llama ya lo tiene: se vuelve a pedir y pasa); la tabla `class_session` en modo
 * `SHARE ROW EXCLUSIVE`, para que mientras tanto ninguna clase se cree, se vuelva a abrir, se mueva, se cancele ni se borre
 * (choca con insert, update y delete; no con leer ni con bloquear una fila): así la lista de abajo son todas las clases
 * donde alguien podría tener este reformer; luego esas clases, por id (Postgres las bloquea en el orden del ORDER BY, como
 * `lockClasses`); luego las alumnas a las que se les cancela, por id; al final la fila del reformer. Quien reservaba a la
 * vez en una de esas clases (reservar bloquea la clase pero no la escribe) ya guardó (y su reserva se mueve aquí) o espera
 * a que esto termine y ya no lo ve en uso. Quien crea una clase o vuelve a abrir una cancelada solo espera la tabla.
 * Con quien ya bloqueó una clase en pie sin empezar y la va a escribir (mover, cambiar la coach, cancelar, cerrar un día,
 * deshacer una extra, guardar el horario) no es una espera sino un **interbloqueo** (revisión del plan, P2-I1): este `LOCK
 * TABLE` entra (es compatible con el ROW SHARE de su `for no key update`), aquí se espera su fila y ella, al escribir, pide
 * ROW EXCLUSIVE y espera la tabla. Postgres lo detecta (`deadlock_timeout`, un segundo) y corta una de las dos con 40P01;
 * las dos van en `inBookingTx`, que la repite, así que terminan las dos (caso 7 de la tarea 16).
 */
export async function sacarReformerEnTx(tx: Tx, actor: StudioActor, reformerId: string, now: Date): Promise<ReformerFuera> {
  const out: ReformerFuera = { movidas: 0, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 };
  await candadoReformers(tx);
  await tx.execute(sql`lock table class_session in share row exclusive mode`);
  const clases = await tx
    .select()
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.id))
    .for('no key update');
  const porId = new Map(clases.map((c) => [c.id, c]));
  const ids = [...porId.keys()];
  const reservas =
    ids.length === 0
      ? []
      : await tx
          .select()
          .from(booking)
          .where(and(inArray(booking.classId, ids), eq(booking.reformerId, reformerId), eq(booking.status, 'reservada')))
          .for('no key update');
  // A dónde va cada una (la reserva va antes que la lista de espera; decidido por el usuario el 2026-12-07): el primer
  // reformer en uso (sin este) que nadie tiene en su clase, ni una reserva ni una oferta en pie (`apartados`; una oferta ya
  // vencida no aparta); si no hay, el primero que no tiene reserva (`reservados`, solo reservas): lo apartaba una oferta en
  // pie, que le cede el lugar (abajo). Si tampoco hay, ninguno: se cancela. En una clase hay a lo más una reserva en este
  // reformer (índice `booking_class_reformer_idx`), así que dos reservas nunca piden el mismo lugar.
  const enUso = (await tx.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number))).filter(
    (r) => r.id !== reformerId,
  );
  const suyas = reservas.map((b) => b.classId);
  const apartados = await takenReformers(tx, suyas, { now });
  const reservados = await takenReformers(tx, suyas, { soloReservas: true });
  const destino = new Map(
    reservas.map((b) => [
      b.id,
      enUso.find((r) => !apartados.get(b.classId)!.has(r.id)) ?? enUso.find((r) => !reservados.get(b.classId)!.has(r.id)) ?? null,
    ]),
  );
  // Las alumnas a las que se les cancela, bloqueadas antes de tocar nada suyo (por id, como `cancelClassInTx`).
  const sinLugar = [...new Set(reservas.filter((b) => destino.get(b.id) === null).map((b) => b.studentId))].sort();
  for (const studentId of sinLugar) await lockStudentRow(tx, studentId);
  await tx.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId));
  for (const b of reservas) {
    const cls = porId.get(b.classId)!;
    const label = await classLabel(tx, cls);
    const otro = destino.get(b.id);
    if (otro) {
      await tx.update(booking).set({ reformerId: otro.id, updatedAt: now }).where(eq(booking.id, b.id));
      await notifyStudent(tx, b.studentId, notices.lugarCambiado(b.id, cls.id, label, otro.number, now));
      out.movidas++;
      continue;
    }
    await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = await packageOf(tx, b.packageId);
    await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'cancelacion', bookingId: b.id, note: NOTA_SIN_LUGAR });
    await notifyStudent(tx, b.studentId, notices.reservaSinLugar(b.id, label, pkg.classes === null));
    out.canceladas++;
  }
  // Regla 1: a quien se le regresó una clase se le acomoda la fila (ya bloqueada arriba).
  const today = studioDate(now);
  for (const studentId of sinLugar) await acomodarFila(tx, studentId, today);
  // Las ofertas en pie que se mueven: las que apartaban este reformer y las que apartaban el lugar que tomó una reserva
  // (`cedidos`, «clase:reformer»: le ceden el lugar). En una clase hay a lo más una oferta por reformer, así que ninguna se
  // repite. Por la hora en que se ofrecieron: si dos de una misma clase buscan lugar, la primera elige primero.
  const cedidos = new Set(
    reservas.flatMap((b) => {
      const d = destino.get(b.id);
      return d ? [`${b.classId}:${d.id}`] : [];
    }),
  );
  const tomados = [...new Set([...destino.values()].flatMap((d) => (d ? [d.id] : [])))];
  const ofertas =
    ids.length === 0
      ? []
      : (
          await tx
            .select({ id: waitlistEntry.id, classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
            .from(waitlistEntry)
            .where(
              and(
                inArray(waitlistEntry.classId, ids),
                inArray(waitlistEntry.reformerId, [reformerId, ...tomados]),
                eq(waitlistEntry.status, 'ofrecida'),
                or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, now)),
              ),
            )
            .orderBy(asc(waitlistEntry.offeredAt), asc(waitlistEntry.id))
        ).filter((o) => o.reformerId === reformerId || cedidos.has(`${o.classId}:${o.reformerId}`));
  for (const o of ofertas) {
    // `freeReformers` cuenta toda oferta en pie (también las vencidas): así dos ofertas nunca apartan el mismo reformer
    // (índice `waitlist_class_reformer_idx`).
    const [libre] = await freeReformers(tx, o.classId);
    if (libre) {
      await tx.update(waitlistEntry).set({ reformerId: libre.id, updatedAt: now }).where(eq(waitlistEntry.id, o.id));
      out.ofertasMovidas++;
    } else {
      await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(eq(waitlistEntry.id, o.id));
      out.ofertasEsperando++;
    }
  }
  return out;
}
```

- [ ] **Paso 5: `reformers.ts` del equipo**

```ts
// src/lib/equipo/reformers.ts
import { and, asc, count, eq, gt, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { candadoReformers, sacarReformerEnTx, type ReformerFuera } from '@/lib/booking/reformer-fuera';
import { UserFacingError } from '@/lib/errors';
import { isUuid, sinTextoVisible } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/*
 * Los reformers (Ajustes › Los reformers, p5 y p6 del bloque 3; decisión 12 del plan de la 2b). Solo con «Cambiar el horario
 * y los reformers» (`horario.editar`). Cada reformer es una pieza con su marca (decisión 13): quien guarda manda la marca de
 * lo que leyó y, si alguien lo cambió mientras, recibe «Alguien cambió esto mientras lo veías.» con la lista nueva en
 * `actual`. Todo lo que cambia reformers va uno detrás del otro (`candadoReformers`) y con su bitácora en la misma
 * transacción. El cupo de cada clase sale de los que están en uso (`freeReformers`): agregar uno o volverlo a usar da un
 * lugar más en cada clase al momento, y las listas de espera lo toman con el siguiente paso del reloj (`offerFreePlacesTick`).
 */

export const LUGAR_MAX = 40;
export const NO_REFORMER = 'No encontramos ese reformer.';
export const ULTIMO_EN_USO = 'Es el único reformer en uso: sin él, las clases se quedarían sin lugares.';
export const YA_FUERA = 'Ese reformer ya está fuera de uso.';
export const YA_EN_USO = 'Ese reformer ya está en uso.';

export type ReformerVista = {
  id: string;
  number: number;
  /** Dónde está, como se le dice a la alumna («junto a la entrada»). */
  label: string;
  inUse: boolean;
  /** Reservas en pie en él, en clases que aún no empiezan: las que cuenta la hoja de «¿Sacar de uso…?». */
  reservas: number;
  /** La marca de esta pieza: la mandan `cambiarReformer`, `sacarDeUso` y `volverAUsar`. */
  marca: string;
};
export type ReformersVista = {
  reformers: ReformerVista[];
  /** Cuántos están en uso: los lugares de cada clase. */
  enUso: number;
  /** El número del que se agregaría («Agregar el reformer 6»): `agregarReformer` lo recibe de vuelta. */
  siguiente: number;
};

type Fila = { id: string; number: number; label: string; inUse: boolean };
const marcaDeReformer = (r: Fila) => marcaDe({ number: r.number, label: r.label, inUse: r.inUse });

/** Dónde está, como se escribió: sin espacios en las orillas, con algo visible y hasta `LUGAR_MAX` letras. */
function lugarValido(raw: string): string {
  const v = raw.trim();
  if (sinTextoVisible(v)) throw new UserFacingError('Escribe dónde está.', 'label');
  if ([...v].length > LUGAR_MAX) throw new UserFacingError(`Es muy largo. Usa hasta ${LUGAR_MAX} letras.`, 'label');
  return v;
}

async function vista(db: DbOrTx, now: Date): Promise<ReformersVista> {
  const filas = await db.select({ id: reformer.id, number: reformer.number, label: reformer.label, inUse: reformer.inUse }).from(reformer).orderBy(asc(reformer.number));
  const porVenir = await db
    .select({ reformerId: booking.reformerId, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .groupBy(booking.reformerId);
  const reservas = new Map(porVenir.map((x) => [x.reformerId, x.n]));
  return {
    reformers: filas.map((r) => ({ ...r, reservas: reservas.get(r.id) ?? 0, marca: marcaDeReformer(r) })),
    enUso: filas.filter((r) => r.inUse).length,
    // Los números no se repiten: uno fuera de uso conserva el suyo.
    siguiente: filas.reduce((m, r) => Math.max(m, r.number), 0) + 1,
  };
}

/** El reformer, ya con el candado de reformers (nadie más lo cambia mientras). */
async function elReformer(tx: Tx, reformerId: string): Promise<Fila> {
  const [r] = isUuid(reformerId)
    ? await tx.select({ id: reformer.id, number: reformer.number, label: reformer.label, inUse: reformer.inUse }).from(reformer).where(eq(reformer.id, reformerId))
    : [];
  if (!r) throw new UserFacingError(NO_REFORMER);
  return r;
}

/** Si no es lo que se leyó: «Alguien cambió esto mientras lo veías.» con la lista de ahora. */
async function mismaMarca(tx: Tx, r: Fila, marca: string, now: Date): Promise<void> {
  if (marcaDeReformer(r) !== marca) throw new CambioMientrasError(await vista(tx, now));
}

function resumenFuera(numero: number, r: ReformerFuera): string {
  const partes = [
    r.movidas > 0 ? `${r.movidas} ${r.movidas === 1 ? 'reserva cambió' : 'reservas cambiaron'} de lugar` : '',
    r.canceladas > 0 ? `${r.canceladas} ${r.canceladas === 1 ? 'reserva se canceló' : 'reservas se cancelaron'} por falta de lugar` : '',
  ].filter(Boolean);
  return `Sacó de uso el reformer ${numero}${partes.length ? ` · ${partes.join(', ')}` : ''}`;
}

/** La lista de Ajustes › Los reformers. */
export async function leerReformers(db: DbOrTx, e: Equipo, now: Date): Promise<ReformersVista> {
  puede(e, 'horario.editar');
  return vista(db, now);
}

/**
 * Agregar uno (p6, «Agregar el reformer 6»): el número que sigue, en uso desde que se guarda. `numero` es el que enseñó la
 * hoja: si ya no es el que sigue, otra persona (o el mismo botón dos veces) agregó uno mientras.
 */
export async function agregarReformer(db: Db, e: Equipo, input: { label: string; numero: number }, now: Date): Promise<{ reformerId: string; number: number; marca: string }> {
  puede(e, 'horario.editar');
  const label = lugarValido(input.label);
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const antes = await vista(tx, now);
    if (input.numero !== antes.siguiente) throw new CambioMientrasError(antes);
    const [r] = await tx.insert(reformer).values({ number: antes.siguiente, label, inUse: true }).returning({ id: reformer.id, number: reformer.number });
    await logAudit(tx, { actorId: e.id, action: 'reformer.agregar', entity: 'reformer', entityId: r.id, summary: `Agregó el reformer ${r.number} · ${label}` });
    return { reformerId: r.id, number: r.number, marca: marcaDeReformer({ id: r.id, number: r.number, label, inUse: true }) };
  });
}

/** Cambiar dónde está (lo ve la alumna al elegir su lugar). */
export async function cambiarReformer(db: Db, e: Equipo, input: { reformerId: string; label: string; marca: string }, now: Date): Promise<{ marca: string }> {
  puede(e, 'horario.editar');
  const label = lugarValido(input.label);
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (r.label === label) return { marca: input.marca };
    await tx.update(reformer).set({ label }).where(eq(reformer.id, r.id));
    await logAudit(tx, { actorId: e.id, action: 'reformer.cambiar', entity: 'reformer', entityId: r.id, summary: `Cambió dónde está el reformer ${r.number}: ${label}` });
    return { marca: marcaDeReformer({ ...r, label }) };
  });
}

/** Sacar de uso (p5, «Sí, sacarlo de uso»): sus reservas y sus ofertas, con `sacarReformerEnTx`. Nunca el último en uso. */
export async function sacarDeUso(db: Db, e: Equipo, input: { reformerId: string; marca: string }, now: Date): Promise<ReformerFuera & { marca: string }> {
  const actor = puede(e, 'horario.editar');
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (!r.inUse) throw new UserFacingError(YA_FUERA);
    const [{ n }] = await tx.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true));
    if (n <= 1) throw new UserFacingError(ULTIMO_EN_USO);
    const fuera = await sacarReformerEnTx(tx, actor, r.id, now);
    await logAudit(tx, { actorId: e.id, action: 'reformer.fuera', entity: 'reformer', entityId: r.id, summary: resumenFuera(r.number, fuera) });
    return { ...fuera, marca: marcaDeReformer({ ...r, inUse: false }) };
  });
}

/** Volver a ponerlo en uso: solo lo marca; las listas de espera lo toman con el siguiente paso del reloj. */
export async function volverAUsar(db: Db, e: Equipo, input: { reformerId: string; marca: string }, now: Date): Promise<{ marca: string }> {
  puede(e, 'horario.editar');
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (r.inUse) throw new UserFacingError(YA_EN_USO);
    await tx.update(reformer).set({ inUse: true }).where(eq(reformer.id, r.id));
    await logAudit(tx, { actorId: e.id, action: 'reformer.en_uso', entity: 'reformer', entityId: r.id, summary: `Volvió a poner en uso el reformer ${r.number}` });
    return { marca: marcaDeReformer({ ...r, inUse: true }) };
  });
}
```

(`CambioMientrasError` se construye con lo nuevo: `new CambioMientrasError(actual)`, como lo deja la tarea 11.)

- [ ] **Paso 6: Correr las pruebas**

Run: `P test tests/equipo-reformers.test.ts tests/avisos-vigencia.test.ts tests/avisos-canales.test.ts tests/avisos-bandeja-vista.test.ts`
Expected: PASS.

Run: `P test`
Expected: PASS (la batería completa: el tipo nuevo de aviso no cambia ningún otro; si alguna prueba enumera los tipos de aviso o los íconos con `toEqual`, se le suma `lugar_cambiado` con un comentario «reformers, 2026-12-07». `takenReformers` sin `soloReservas` cuenta igual que antes, así que reservar, el horario y Elegir lugar no cambian).

- [ ] **Paso 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/core.ts src/lib/booking/reformer-fuera.ts src/lib/equipo/reformers.ts src/lib/booking/notices.ts src/lib/avisos/canales.ts src/lib/avisos/bandeja-vista.ts src/lib/avisos/vigencia.ts tests/equipo-reformers.test.ts tests/avisos-vigencia.test.ts tests/avisos-canales.test.ts tests/avisos-bandeja-vista.test.ts
git commit -m "Panel: los reformers (agregar, dónde está, sacar de uso con sus reservas y ofertas, la reserva antes que la lista de espera, volver a usar) y el aviso «Cambiamos tu lugar»"
```

---

---

### Tarea 15: Las acciones del panel (Clases y Ajustes)

> **Cambio del bloque 6 (2026-12-08).** Depende también de la tarea 6b; no suma archivos. Lo que cambia sobre lo de abajo:
> - **Paso 5, imports:** sumar `import { cuadroAbrirClase } from '@/lib/equipo/cuadro-abrir';`.
> - **Paso 5, el comentario de `abrirClaseSchema`** queda: «La hora (en punto, de 6:00 AM a 9:00 PM) y la duración se revisan en el servicio, con su mensaje y su campo.». El esquema no cambia.
> - **Paso 5, las lecturas:** después de `semanaAction`, una más:
>
> ```ts
> /** El cuadro «Abrir una clase» de ese día (celular y computadora): las 16 horas, las de siempre, las tachadas, quién da la mañana y la tarde, las coaches y el cupo. */
> export async function cuadroAbrirAction(dia: string) {
>   return runEquipoRead(async (e) => cuadroAbrirClase(db, e, entrada(fecha, dia), new Date()));
> }
> ```
>
> - **El comentario de `abrirClaseAction`** queda: «Abrir una clase aparte (extra) a cualquier hora en punto de 6:00 AM a 9:00 PM. Si el día ya lo ven las alumnas, se reserva desde ese momento.».
> - **Paso 2, `tests/equipo-acciones-ajustes.test.ts`:** sumar `teamMember` al import de `@/db/schema`, `import { FUERA_DE_HORA } from '@/lib/booking/huecos';` y `const cuadroAbrirAction = red(clases.cuadroAbrirAction);` junto a las demás. En el caso «datos que no son de fiar», `expect(await cuadroAbrirAction('2026-02-30')).toEqual(BAD);`. En «la semana, abrir un día antes…», después de `semanaAction`, `expect(await cuadroAbrirAction(DIA)).toMatchObject({ ok: true, data: { fecha: DIA } });`. En «sin permiso», con Recepción, `expect(await cuadroAbrirAction(DIA)).toEqual(SIN);`. Y un caso nuevo, antes de «en «Ver como» no se guarda nada…»:
>
> ```ts
>   it('abrir una clase: a cualquier hora en punto de 6:00 AM a 9:00 PM; fuera de eso, o si alguien ya abrió a esa hora, el mensaje llega con su campo', async () => {
>     await entra(await makeMember(db, { role: 'duena' }));
>     expect(await abrirClaseAction({ date: DIA, time: '06:00', coachId: studio.coachId })).toMatchObject({ ok: true, data: { classId: expect.any(String) } });
>     expect(await abrirClaseAction({ date: DIA, time: '05:00', coachId: studio.coachId })).toMatchObject({ ok: false, message: FUERA_DE_HORA, field: 'time' });
>     // A las 6:00 PM ya está `cls` (de Gaby): con otra coach, el error de la carrera.
>     const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
>     expect(await abrirClaseAction({ date: DIA, time: '18:00', coachId: ross.id })).toMatchObject({
>       ok: false,
>       message: 'Alguien acaba de abrir una clase a las 6:00 PM. Elige otra hora.',
>       field: 'time',
>     });
>   });
> ```
>
> - **Paso 7:** se corre también `tests/equipo-cuadro-abrir.test.ts`.

Las acciones que usarán las pantallas de la ola 3c. Solo traducen, como las de hoy: sesión → `Equipo` → servicio → `ActionResult`. Leer usa a la persona que se ve («Ver como», con `permisosParaLeer`); guardar, la cuenta real (`assertWritable`). Cada servicio revisa su permiso; aquí solo se revisa la forma de lo que llega (zod), y lo que no es de fiar es «Revisa los datos.» sin llegar al servicio. Los textos con reglas propias (dónde está un reformer, las horas del horario, la duración, `abreDias`) se miden en el servicio, que da el mensaje claro; aquí solo se frena lo que no es texto, no es número entero o es enorme. Al guardar bien, el panel se vuelve a leer (`revalidatePath('/panel', 'layout')`); un choque no refresca: la pantalla pinta `actual`.

El choque de marca (decisión 13) llega con `code: 'conflict'`, «Alguien cambió esto mientras lo veías.» y lo nuevo en `actual`: `ActionResult` suma `actual?: unknown` a su rama de error y `toActionError` (que usan `runEquipoAction` y `runEquipoRead`) lo pasa cuando el error es `CambioMientrasError`. Los demás choques no lo traen.

Lo que esta tarea da por hecho de las anteriores (sus firmas en el armazón y en el encargo): `semanaParaEquipo(db, e, lunes, now)`; en `src/lib/equipo/abrir.ts`, `abrirClaseEquipo(db, e, { date, time, coachId, durationMinutes? }, now)`, `deshacerClaseExtraEquipo(db, e, { classId }, now)`, `abrirDiaEquipo(db, e, { fecha, conIntermedios }, now)`, `abrirSemanaEquipo(db, e, { lunes }, now)` y `deshacerSemanaEquipo(db, e, { lote }, now)` (las de `src/lib/booking/` con `e` en lugar del actor, y lo mismo que devuelven); `reabrirDia(db, e, { date, parte }, now)` y `cerrarDia` con `parte` en `src/lib/equipo/clases.ts`; `cancelarTardeYRegresar(db, e, { studentId, bookingId, motivo, dias? }, now)` con `motivo` de `MOTIVOS_DEVOLVER`, `dias` de `DIAS_VENCIDO` (como `devolverClase`) y un resultado con `kind` (si fue tarde, también `quedan` y `vence`; sin `adjustmentId`: no ofrece «Deshacer»); abrir un día o una clase solo hasta lo que el reloj ya armó (`armadoHasta(db)`, que lee `reservas.clases_hasta`; tarea 6); `alumnaDeLaClase(db, e, { classId, bookingId }, now)`; en `src/lib/equipo/horario.ts`, `leerHorario(db, e, now)` y `vistaPreviaHorario(db, e, input: EntradaHorario, now)` de la tarea 11 (`EntradaHorario = { weekday, turno, desde, coachId: string | null, horas, durationMinutes? }`, nulo al quitar el turno), `guardarHorario(db, e, EntradaHorario & { marca }, now)` y `guardarAbreDias(db, e, { abreDias, marca }, now)`; toda `marca` es texto (`marcaDe`; la de `abreDias` viene en `leerHorario(...).abreDias.marca`). Si alguna quedó distinta en su tarea, aquí se ajusta la llamada a la suya y el esquema a su tipo, sin cambiar lo que prueba esta tarea.

**Files:**
- Modify: `src/lib/action-result.ts` (`actual?: unknown` en la rama de error de `ActionResult`; `toActionError` lo pasa)
- Modify: `src/app/panel/clases/actions.ts` (suma `semanaAction`, `abrirClaseAction`, `deshacerClaseExtraAction`, `abrirDiaAction`, `abrirSemanaAction`, `deshacerSemanaAction`, `reabrirAction`, `cancelarTardeYRegresarAction`, `alumnaDeLaClaseAction`; `cerrarDiaAction` recibe `parte`)
- Create: `src/app/panel/ajustes/actions.ts` (`horarioAction`, `vistaPreviaHorarioAction`, `guardarHorarioAction`, `guardarAbreDiasAction`, `reformersAction`, `agregarReformerAction`, `cambiarReformerAction`, `sacarDeUsoAction`, `volverAUsarAction`)
- Test: `tests/action-result-keys.test.ts` (un caso más), `tests/equipo-acciones-ajustes.test.ts` (nuevo)

`tests/equipo-acciones.test.ts` no cambia: `cerrarDiaAction` sin `parte` sigue igual (`dia` por omisión).

- [ ] **Paso 1: Leer la guía de Next 16**

Leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`). Lo que usa esta tarea: en una acción del servidor, `revalidatePath('/panel', 'layout')` refresca al momento lo que se está viendo bajo `/panel` (el layout, sus layouts anidados y sus páginas); el tipo `'layout'` va porque se refresca todo lo de abajo. Es lo mismo que ya hace `refrescar` en `src/app/panel/clases/actions.ts`.

- [ ] **Paso 2: Escribir las pruebas que fallan**

En `tests/action-result-keys.test.ts`, sumar el import (junto a los de arriba):

```ts
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
```

y al final del archivo:

```ts
describe('toActionError con «Alguien cambió esto mientras lo veías.» (plan de la 2b, decisión 13)', () => {
  it('lleva lo nuevo en `actual`, para que la pantalla vuelva a pintar la pieza', () => {
    const r = toActionError(new CambioMientrasError({ abreDias: 9, marca: 'm2' }));
    expect(r).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect(r.actual).toEqual({ abreDias: 9, marca: 'm2' });
  });
  it('los demás choques y errores no lo traen', () => {
    expect(toActionError(new ConflictError())).not.toHaveProperty('actual');
    expect(toActionError(new UserFacingError('Revisa los datos.'))).not.toHaveProperty('actual');
  });
});
```

Y el archivo nuevo:

```ts
// tests/equipo-acciones-ajustes.test.ts
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer } from '@/db/schema';
import type { ActionResult } from '@/lib/action-result';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { writeState } from '@/lib/system-state';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

// Las acciones leen la sesión de Next: aquí se reemplaza por una de prueba. `revalidados` junta cada `revalidatePath`.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, revalidados: [] as unknown[][] }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => state.revalidados.push(a) }));

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje de error que devuelven las acciones de este archivo se revisa (menos el del permiso y el de
// «Ver como», que ya existían y no son de este plan).
const mensajes: string[] = [];
const red =
  <A extends unknown[], T>(fn: (...a: A) => Promise<ActionResult<T>>) =>
  async (...a: A): Promise<ActionResult<T>> => {
    const r = await fn(...a);
    if (!r.ok && r.message !== SIN_PERMISO && r.message !== VIEW_AS_BLOCKED) mensajes.push(r.message);
    return r;
  };
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(5)); // la red sí atrapó mensajes

const clases = await import('@/app/panel/clases/actions');
const ajustes = await import('@/app/panel/ajustes/actions');
const semanaAction = red(clases.semanaAction);
const abrirClaseAction = red(clases.abrirClaseAction);
const deshacerClaseExtraAction = red(clases.deshacerClaseExtraAction);
const abrirDiaAction = red(clases.abrirDiaAction);
const abrirSemanaAction = red(clases.abrirSemanaAction);
const deshacerSemanaAction = red(clases.deshacerSemanaAction);
const reabrirAction = red(clases.reabrirAction);
const cerrarDiaAction = red(clases.cerrarDiaAction);
const cancelarTardeYRegresarAction = red(clases.cancelarTardeYRegresarAction);
const alumnaDeLaClaseAction = red(clases.alumnaDeLaClaseAction);
const horarioAction = red(ajustes.horarioAction);
const vistaPreviaHorarioAction = red(ajustes.vistaPreviaHorarioAction);
const guardarHorarioAction = red(ajustes.guardarHorarioAction);
const guardarAbreDiasAction = red(ajustes.guardarAbreDiasAction);
const reformersAction = red(ajustes.reformersAction);
const agregarReformerAction = red(ajustes.agregarReformerAction);
const cambiarReformerAction = red(ajustes.cambiarReformerAction);
const sacarDeUsoAction = red(ajustes.sacarDeUsoAction);
const volverAUsarAction = red(ajustes.volverAUsarAction);

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
// Las acciones usan `new Date()`: las fechas salen de hoy de verdad.
const HOY = studioDate(new Date());
const DIA = addDays(HOY, 3);
const diaDeLaSemana = (f: string) => new Date(`${f}T12:00:00Z`).getUTCDay(); // 0 domingo … 6 sábado
const lunesDe = (f: string) => addDays(f, -((diaDeLaSemana(f) + 6) % 7));
/** El lunes que sigue a `f` (si `f` es lunes, el de la semana siguiente). */
const lunesDespues = (f: string) => addDays(lunesDe(f), 7);
const BAD = { ok: false, message: 'Revisa los datos.' };
const BLOQUEADO = { ok: false, message: VIEW_AS_BLOCKED };
const SIN = { ok: false, message: SIN_PERMISO };

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  studio = await makeStudio(db);
  // Lo que el reloj ya armó (decisión 6): abrir un día o una clase solo llega hasta ahí (`armadoHasta`, tarea 6). Sin esto,
  // no hay nada armado y «Abrir ya» no abre nada.
  await writeState(db, 'reservas.clases_hasta', addDays(HOY, 14));
  cls = await makeClass(db, studio, DIA, '18:00');
  llena = await fillClass(db, cls, new Date());
  state.session = null;
  state.revalidados.length = 0;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
const claseRow = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const datos = <T>(r: ActionResult<T>): T => {
  if (!r.ok) throw new Error(r.message);
  return r.data;
};
/**
 * El turno del lunes en la tarde con Gaby, desde un lunes que las alumnas aún no ven (el de la semana después de la que
 * sigue: más allá de hoy + 7; regla del 2026-12-08): lo que manda la pantalla del horario.
 */
const turno = () => ({ weekday: 0, turno: 'tarde' as const, desde: lunesDespues(addDays(HOY, 7)), coachId: studio.coachId, horas: ['18:00', '19:00'] });

describe('acciones de la semana y de Ajustes', () => {
  it('datos que no son de fiar: «Revisa los datos.» sin llegar al servicio', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const [uno] = await db.select().from(reformer).where(eq(reformer.number, 1));
    expect(await semanaAction('2026-02-30')).toEqual(BAD);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: 'gaby' })).toEqual(BAD);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId, durationMinutes: 50.5 })).toEqual(BAD);
    expect(await deshacerClaseExtraAction({ classId: `${cls}' or 1=1` })).toEqual(BAD);
    expect(await abrirDiaAction({ fecha: DIA, conIntermedios: 'sí' } as never)).toEqual(BAD);
    expect(await abrirSemanaAction({ lunes: 'lunes' })).toEqual(BAD);
    expect(await deshacerSemanaAction({ lote: 'x' })).toEqual(BAD);
    expect(await reabrirAction({ date: DIA, parte: 'noche' } as never)).toEqual(BAD);
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'noche' } as never)).toEqual(BAD);
    expect(await cancelarTardeYRegresarAction({ studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'porque sí' } as never)).toEqual(BAD);
    expect(await alumnaDeLaClaseAction({ classId: 'x', bookingId: llena[0].bookingId })).toEqual(BAD);
    expect(await vistaPreviaHorarioAction({ ...turno(), weekday: 7 })).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), turno: 'noche', marca: 'm' } as never)).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), horas: '18:00', marca: 'm' } as never)).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), marca: '' })).toEqual(BAD);
    expect(await guardarAbreDiasAction({ abreDias: '9', marca: 'm' } as never)).toEqual(BAD);
    expect(await agregarReformerAction({ label: 5, numero: 6 } as never)).toEqual(BAD);
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6.5 })).toEqual(BAD);
    expect(await cambiarReformerAction({ reformerId: 'x', label: 'aquí', marca: 'm' })).toEqual(BAD);
    expect(await cambiarReformerAction({ reformerId: uno.id, label: 'a\u0000b', marca: 'm' })).toEqual(BAD);
    expect(await sacarDeUsoAction({ reformerId: uno.id, marca: '' })).toEqual(BAD);
    expect(await volverAUsarAction(null as never)).toEqual(BAD);
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
    expect((await claseRow(cls)).status).toBe('programada');
    expect(state.revalidados).toEqual([]);
  });

  it('los reformers: lo que llega, y el choque trae lo nuevo en `actual` sin refrescar', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const v = datos(await reformersAction());
    expect(v).toMatchObject({ enUso: 5, siguiente: 6 });
    const tres = v.reformers.find((r) => r.number === 3)!;
    expect(tres).toMatchObject({ number: 3, label: '', inUse: true, reservas: 1 }); // la clase llena de `beforeEach`
    expect(await cambiarReformerAction({ reformerId: tres.id, label: '  al centro del salón ', marca: tres.marca })).toMatchObject({ ok: true, data: { marca: expect.any(String) } });
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
    const choque = await cambiarReformerAction({ reformerId: tres.id, label: 'cerca del espejo', marca: tres.marca });
    expect(choque).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { enUso: 5, siguiente: 6 } });
    const actual = (choque as { actual: { reformers: { number: number; label: string }[] } }).actual;
    expect(actual.reformers.find((x) => x.number === 3)).toMatchObject({ label: 'al centro del salón' });
    expect(state.revalidados).toHaveLength(1); // el choque no refresca: la pantalla pinta `actual`
    // Agregar: el doble envío choca con la lista nueva.
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toMatchObject({ ok: true, data: { number: 6 } });
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toMatchObject({ ok: false, code: 'conflict', actual: { enUso: 6, siguiente: 7 } });
    // Sacar de uso: su reserva pasa al 6, el único libre de la clase llena.
    const tresAhora = datos(await reformersAction()).reformers.find((x) => x.number === 3)!;
    expect(await sacarDeUsoAction({ reformerId: tresAhora.id, marca: tresAhora.marca })).toMatchObject({ ok: true, data: { movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 } });
    const fuera = datos(await reformersAction()).reformers.find((x) => x.number === 3)!;
    expect(fuera).toMatchObject({ inUse: false, reservas: 0 });
    expect(await volverAUsarAction({ reformerId: fuera.id, marca: fuera.marca })).toMatchObject({ ok: true });
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(6);
  });

  it('el horario y cuántos días ven: con una marca vieja, el choque trae lo nuevo y nada se guarda', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const antes = await horarioAction();
    expect(antes).toMatchObject({ ok: true });
    expect(await vistaPreviaHorarioAction(turno())).toMatchObject({ ok: true });
    const choque = await guardarHorarioAction({ ...turno(), marca: 'no-es-la-marca' });
    expect(choque).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((choque as { actual?: unknown }).actual).toBeDefined();
    const dias = await guardarAbreDiasAction({ abreDias: 9, marca: 'no-es-la-marca' });
    expect(dias).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((dias as { actual?: unknown }).actual).toBeDefined();
    expect(await horarioAction()).toEqual(antes);
    expect(state.revalidados).toEqual([]);
  });

  it('la semana, abrir un día antes y volver a abrir la parte que se cerró: llega lo de cada servicio', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await semanaAction(lunesDe(DIA))).toMatchObject({ ok: true });
    // Un día que las alumnas aún no ven (más allá de hoy + 7), con su clase ya creada.
    const lejos = addDays(HOY, 9);
    await makeClass(db, studio, lejos, '18:00');
    expect(await abrirDiaAction({ fecha: lejos, conIntermedios: false })).toMatchObject({ ok: true, data: { dias: [lejos] } });
    // Cerrar la mañana y la tarde por separado (la pantalla manda sus clases y la parte) y volver a abrir cada una.
    const manana = await makeClass(db, studio, DIA, '09:00');
    expect(await cerrarDiaAction({ date: DIA, classIds: [manana], parte: 'manana' })).toMatchObject({ ok: true });
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'tarde' })).toMatchObject({ ok: true });
    expect(await reabrirAction({ date: DIA, parte: 'tarde' })).toEqual({ ok: true, data: { reabiertas: 1, ocupadas: 0 } });
    expect((await claseRow(cls)).status).toBe('programada');
    expect((await claseRow(manana)).status).toBe('cancelada');
    expect(await reabrirAction({ date: DIA, parte: 'manana' })).toEqual({ ok: true, data: { reabiertas: 1, ocupadas: 0 } });
    expect((await claseRow(manana)).status).toBe('programada');
    expect(state.revalidados.length).toBeGreaterThanOrEqual(5);
  });

  it('cancelar tarde y regresar llega con su motivo; la alumna desde la clase se lee', async () => {
    // Una clase en dos horas: ya es tarde para cancelar sin costo (6 horas de arranque).
    const pronto = new Date(Date.now() + 2 * 3_600_000);
    const c = await makeClass(db, studio, studioDate(pronto), studioTime(pronto));
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: c }, new Date());
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await alumnaDeLaClaseAction({ classId: c, bookingId })).toMatchObject({ ok: true });
    const regreso = await cancelarTardeYRegresarAction({ studentId: sofia, bookingId, motivo: 'se_enfermo' });
    expect(regreso).toMatchObject({ ok: true, data: { kind: 'tarde' } });
    // Sin «Deshacer» (tarea 9): no trae el id de la devolución.
    expect(Object.keys(datos(regreso)).sort()).toEqual(['kind', 'quedan', 'vence']);
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
  });

  it('en «Ver como» no se guarda nada; leer usa los permisos de la persona vista', async () => {
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'recepcion' }));
    const [uno] = await db.select().from(reformer).where(eq(reformer.number, 1));
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toEqual(BLOQUEADO);
    expect(await cambiarReformerAction({ reformerId: uno.id, label: 'aquí', marca: 'm' })).toEqual(BLOQUEADO);
    expect(await sacarDeUsoAction({ reformerId: uno.id, marca: 'm' })).toEqual(BLOQUEADO);
    expect(await volverAUsarAction({ reformerId: uno.id, marca: 'm' })).toEqual(BLOQUEADO);
    expect(await guardarHorarioAction({ ...turno(), marca: 'm' })).toEqual(BLOQUEADO);
    expect(await guardarAbreDiasAction({ abreDias: 9, marca: 'm' })).toEqual(BLOQUEADO);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId })).toEqual(BLOQUEADO);
    expect(await deshacerClaseExtraAction({ classId: cls })).toEqual(BLOQUEADO);
    expect(await abrirDiaAction({ fecha: addDays(HOY, 9), conIntermedios: true })).toEqual(BLOQUEADO);
    expect(await abrirSemanaAction({ lunes: lunesDespues(addDays(HOY, 7)) })).toEqual(BLOQUEADO);
    expect(await deshacerSemanaAction({ lote: crypto.randomUUID() })).toEqual(BLOQUEADO);
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'tarde' })).toEqual(BLOQUEADO);
    expect(await reabrirAction({ date: DIA, parte: 'dia' })).toEqual(BLOQUEADO);
    expect(await cancelarTardeYRegresarAction({ studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'cortesia' })).toEqual(BLOQUEADO);
    expect(await db.select().from(reformer)).toHaveLength(5);
    expect((await claseRow(cls)).status).toBe('programada');
    expect(state.revalidados).toEqual([]);
    // Leer, con los permisos de Recepción: ve la semana, pero no el horario ni los reformers.
    expect(await semanaAction(lunesDe(DIA))).toMatchObject({ ok: true });
    expect(await reformersAction()).toEqual(SIN);
    expect(await horarioAction()).toEqual(SIN);
  });

  it('sin permiso: Recepción no abre clases ni días; la coach no ve los ajustes', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId })).toEqual(SIN);
    expect(await abrirDiaAction({ fecha: addDays(HOY, 9), conIntermedios: false })).toEqual(SIN);
    expect(await reabrirAction({ date: DIA, parte: 'dia' })).toEqual(SIN);
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toEqual(SIN);
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await reformersAction()).toEqual(SIN);
    expect(await horarioAction()).toEqual(SIN);
    expect(await vistaPreviaHorarioAction(turno())).toEqual(SIN);
    expect(await db.select().from(reformer)).toHaveLength(5);
  });
});
```

- [ ] **Paso 3: Correrlas y ver que fallan**

Run: `P test tests/action-result-keys.test.ts tests/equipo-acciones-ajustes.test.ts`
Expected: FAIL (`@/app/panel/ajustes/actions` no existe; `semanaAction` y las demás no están en `@/app/panel/clases/actions`; `toActionError` no trae `actual`).

- [ ] **Paso 4: `actual` en el resultado.** En `src/lib/action-result.ts`, sumar el import:

```ts
import { CambioMientrasError } from '@/lib/ajustes/marca';
```

cambiar el tipo:

```ts
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      message: string;
      field?: string;
      code?: ErrorCode;
      conflictKeys?: string[];
      /** Con «Alguien cambió esto mientras lo veías.» (plan de la 2b, decisión 13): lo que hay ahora, para volver a pintar. */
      actual?: unknown;
    };
```

y en `toActionError`, la rama de `UserFacingError`:

```ts
  if (err instanceof UserFacingError) {
    const conflict = err instanceof ConflictError;
    return {
      ok: false,
      message: err.message,
      field: err.field,
      code: err.code,
      ...(conflict && err.keys ? { conflictKeys: err.keys } : {}),
      // Solo el choque de marca trae lo nuevo: lo lee quien ya tiene el permiso de la pieza (el servicio lo revisó antes).
      ...(err instanceof CambioMientrasError ? { actual: err.actual } : {}),
    };
  }
```

`runEquipoAction` y `runEquipoRead` ya pasan todo error por `toActionError`: no cambian.

- [ ] **Paso 5: Las de Clases.** En `src/app/panel/clases/actions.ts`, los imports quedan:

```ts
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { abrirClaseEquipo, abrirDiaEquipo, abrirSemanaEquipo, deshacerClaseExtraEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import { alumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase, reabrirDia } from '@/lib/equipo/clases';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { TIPOS_AVISO_CLASE, entregaDeAvisos, type TipoAvisoClase } from '@/lib/equipo/entrega';
import { pasarLista } from '@/lib/equipo/lista';
import { guardarNota } from '@/lib/equipo/nota';
import { buscarAlumnas, cambiarPorAlumna, cancelarPorAlumna, cancelarTardeYRegresar, reservarPorAlumna } from '@/lib/equipo/reservas';
import { DIAS_VENCIDO, MOTIVOS_DEVOLVER } from '@/lib/equipo/saldo';
import { semanaParaEquipo } from '@/lib/equipo/semana';
import { entrada, id, idAlumna, motivo, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
```

El esquema de cerrar el día cambia a:

```ts
// Qué se cierra o se vuelve a abrir (decisiones 8 y 9 del plan de la 2b): el día entero, la mañana o la tarde.
const parte = z.enum(['dia', 'manana', 'tarde']);
// Hasta 50 clases elegidas: un día del estudio tiene unas cuantas. `parte` dice qué se cerró (sin ella, el día).
const cerrarDiaSchema = z.object({ date: fecha, classIds: z.array(id).max(50).optional(), reason: motivo, parte: parte.default('dia') });
```

y después de `cancelarPorAlumnaSchema` van los nuevos:

```ts
// La hora y la duración se revisan en el servicio (horario de atención, que no se encime, de 30 a 120 minutos), con su mensaje.
const abrirClaseSchema = z.object({ date: fecha, time: z.string().min(1).max(5), coachId: id, durationMinutes: z.number().int().optional() });
const claseIdSchema = z.object({ classId: id });
const abrirDiaSchema = z.object({ fecha, conIntermedios: z.boolean() });
const abrirSemanaSchema = z.object({ lunes: fecha });
const deshacerSemanaSchema = z.object({ lote: id });
const reabrirSchema = z.object({ date: fecha, parte });
// Como `devolverSchema` de Alumnas: `dias` solo con el paquete vencido (el servicio dice si hace falta).
const cancelarTardeYRegresarSchema = z.object({
  studentId: idAlumna,
  bookingId: id,
  motivo: z.enum(MOTIVOS_DEVOLVER),
  dias: z.union([z.literal(DIAS_VENCIDO[0]), z.literal(DIAS_VENCIDO[1]), z.literal(DIAS_VENCIDO[2])]).optional(),
});
const alumnaDeLaClaseSchema = z.object({ classId: id, bookingId: id });
```

Las lecturas, después de `buscarAlumnasAction`:

```ts
/** La semana de Clases (de lunes a sábado; el domingo si trae): `lunes` es el lunes de esa semana. */
export async function semanaAction(lunes: string) {
  return runEquipoRead(async (e) => semanaParaEquipo(db, e, entrada(fecha, lunes), new Date()));
}
/** La alumna desde la clase: su paquete; su teléfono y su salud, según el permiso de quien la ve. */
export async function alumnaDeLaClaseAction(input: { classId: string; bookingId: string }) {
  return runEquipoRead(async (e) => alumnaDeLaClase(db, e, entrada(alumnaDeLaClaseSchema, input), new Date()));
}
```

`cerrarDiaAction` queda:

```ts
export async function cerrarDiaAction(input: { date: string; classIds?: string[]; reason?: string; parte?: 'dia' | 'manana' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => cerrarDia(db, e, entrada(cerrarDiaSchema, input), new Date())));
}
```

y al final del archivo:

```ts
/** Abrir una clase en un hueco (extra). Si el día ya lo ven las alumnas, se reserva desde ese momento. */
export async function abrirClaseAction(input: { date: string; time: string; coachId: string; durationMinutes?: number }) {
  return refrescar(await runEquipoAction(async (e) => abrirClaseEquipo(db, e, entrada(abrirClaseSchema, input), new Date())));
}
/** «Deshacer» de la clase que se acaba de abrir: solo si nadie la ha reservado ni está en su lista de espera. */
export async function deshacerClaseExtraAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerClaseExtraEquipo(db, e, entrada(claseIdSchema, input), new Date())));
}
/** «Abrir ya» un día que las alumnas aún no ven; con `conIntermedios`, también los de en medio. */
export async function abrirDiaAction(input: { fecha: string; conIntermedios: boolean }) {
  return refrescar(await runEquipoAction(async (e) => abrirDiaEquipo(db, e, entrada(abrirDiaSchema, input), new Date())));
}
/** «Abrir ya toda la semana»: devuelve el `lote` para su «Deshacer». */
export async function abrirSemanaAction(input: { lunes: string }) {
  return refrescar(await runEquipoAction(async (e) => abrirSemanaEquipo(db, e, entrada(abrirSemanaSchema, input), new Date())));
}
/** «Deshacer» de la semana: cierra los días de ese lote sin reservas ni lista de espera; los demás siguen abiertos. */
export async function deshacerSemanaAction(input: { lote: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerSemanaEquipo(db, e, entrada(deshacerSemanaSchema, input), new Date())));
}
/** Volver a abrir lo que se cerró del día: el día entero, la mañana o la tarde. */
export async function reabrirAction(input: { date: string; parte: 'dia' | 'manana' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => reabrirDia(db, e, entrada(reabrirSchema, input), new Date())));
}
/**
 * Cancelar como tarde y regresar la clase, con su motivo, en un solo paso. Si ya no era tarde, `kind: 'a_tiempo'`. No trae
 * con qué deshacer (sin «Deshacer», tarea 9): `{ kind: 'tarde', quedan, vence }`.
 */
export async function cancelarTardeYRegresarAction(input: { studentId: string; bookingId: string; motivo: (typeof MOTIVOS_DEVOLVER)[number]; dias?: number }) {
  return refrescar(await runEquipoAction(async (e) => cancelarTardeYRegresar(db, e, entrada(cancelarTardeYRegresarSchema, input), new Date())));
}
```

- [ ] **Paso 6: Las de Ajustes**

```ts
// src/app/panel/ajustes/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { guardarAbreDias, guardarHorario, leerHorario, vistaPreviaHorario } from '@/lib/equipo/horario';
import { agregarReformer, cambiarReformer, leerReformers, sacarDeUso, volverAUsar } from '@/lib/equipo/reformers';
import { entrada, id, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';

/*
 * Acciones del panel para Ajustes › El horario y Los reformers (sin páginas todavía). Solo traducen: sesión → `Equipo` →
 * servicio → ActionResult. Leer usa a la persona que se ve («Ver como», con `permisosParaLeer`); guardar, la cuenta real.
 * Cada servicio revisa su permiso (`horario.editar`) y la marca de su pieza: si alguien la cambió mientras, el resultado
 * trae `code: 'conflict'`, «Alguien cambió esto mientras lo veías.» y lo nuevo en `actual`. Aquí solo se revisa la forma
 * de lo que llega (zod); las horas, la duración, `abreDias` y dónde está un reformer se miden en el servicio, que da el
 * mensaje claro. Sin `export type`: un archivo 'use server' solo exporta funciones async.
 */

const fecha = z.string().refine(isRealDate);
const marca = texto.min(1).max(200);
const turnoSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  desde: fecha,
  // Sin horas (quitar el turno) puede no venir; con horas, el servicio la pide.
  coachId: z
    .union([id, z.literal(''), z.null()])
    .optional()
    .transform((v) => v || null),
  horas: z.array(z.string().min(1).max(5)).max(24),
  durationMinutes: z.number().int().optional(),
});
const guardarHorarioSchema = turnoSchema.extend({ marca });
const abreDiasSchema = z.object({ abreDias: z.number().int(), marca });
// Dónde está mide su largo en el servicio (40 letras, después de recortar); aquí solo se frena lo que no es texto o es enorme.
const lugar = texto.max(400);
const agregarSchema = z.object({ label: lugar, numero: z.number().int().min(1).max(100_000) });
const cambiarSchema = z.object({ reformerId: id, label: lugar, marca });
const reformerSchema = z.object({ reformerId: id, marca });

type TurnoEntrada = { weekday: number; turno: 'manana' | 'tarde'; desde: string; coachId?: string | null; horas: string[]; durationMinutes?: number };

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

/** El horario por día y turno, con su marca, las fechas que se ofrecen, las coaches y `abreDias` con su marca. */
export async function horarioAction() {
  return runEquipoRead(async (e) => leerHorario(db, e, new Date()));
}
/** Qué le haría el cambio a las clases ya creadas, sin guardar nada. */
export async function vistaPreviaHorarioAction(input: TurnoEntrada) {
  return runEquipoRead(async (e) => vistaPreviaHorario(db, e, entrada(turnoSchema, input), new Date()));
}
export async function guardarHorarioAction(input: TurnoEntrada & { marca: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarHorario(db, e, entrada(guardarHorarioSchema, input), new Date())));
}
export async function guardarAbreDiasAction(input: { abreDias: number; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarAbreDias(db, e, entrada(abreDiasSchema, input), new Date())));
}
/** Los reformers, cada uno con su marca; cuántos en uso y el número del que se agregaría. */
export async function reformersAction() {
  return runEquipoRead(async (e) => leerReformers(db, e, new Date()));
}
/** `numero` es el que enseñó la hoja («Agregar el reformer 6»): si ya no es el que sigue, choca. */
export async function agregarReformerAction(input: { label: string; numero: number }) {
  return refrescar(await runEquipoAction(async (e) => agregarReformer(db, e, entrada(agregarSchema, input), new Date())));
}
export async function cambiarReformerAction(input: { reformerId: string; label: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarReformer(db, e, entrada(cambiarSchema, input), new Date())));
}
export async function sacarDeUsoAction(input: { reformerId: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => sacarDeUso(db, e, entrada(reformerSchema, input), new Date())));
}
export async function volverAUsarAction(input: { reformerId: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => volverAUsar(db, e, entrada(reformerSchema, input), new Date())));
}
```

- [ ] **Paso 7: Correr las pruebas**

Run: `P test tests/action-result-keys.test.ts tests/equipo-acciones-ajustes.test.ts tests/equipo-acciones.test.ts tests/equipo-acciones-alumnas.test.ts`
Expected: PASS.

Run: `P test`
Expected: PASS (la batería completa: `ActionResult` solo suma un campo opcional).

- [ ] **Paso 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/action-result.ts src/app/panel/clases/actions.ts src/app/panel/ajustes/actions.ts tests/action-result-keys.test.ts tests/equipo-acciones-ajustes.test.ts
git commit -m "Panel: acciones de la semana (abrir, volver a abrir, cancelar tarde y regresar, la alumna desde la clase) y de Ajustes (horario, días y reformers); el choque de marca trae lo nuevo"
```

---

---

### Tarea 16: Postgres real: lo que se encima

> **Cambio del bloque 6 (2026-12-08).** Depende también de la tarea 6b; mismo archivo (`tests/pg/panel-ajustes.pg.test.ts`). Las pruebas de abrir una clase ya no usan el horario de atención como límite. Sobre lo de abajo:
> - **Imports:** `YA_HAY_OTRA` ya no se usa (queda `import { candadoDelDia } from '@/lib/booking/class-move';`); sumar `import { alguienAbrio } from '@/lib/booking/clase-extra';` y `import { FUERA_DE_HORA } from '@/lib/booking/huecos';`. El horario de atención (`ATENCION`) se queda en `beforeAll`: así los casos prueban que no limita.
> - **Caso 4:** el que pierde recibe el error de la carrera: `expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(alguienAbrio('07:00'));` («Alguien acaba de abrir una clase a las 7:00 AM. Elige otra hora.»).
> - **Reparto:** un renglón más, `| 11 | Domingo 29 (el estudio no atiende): 6 AM y 9 PM |`.
> - **Caso 11, nuevo** (al final del `describe`):
>
> ```ts
>   it('11. abrir una clase a cualquier hora en punto de 6:00 AM a 9:00 PM, también el domingo que el estudio no atiende; a otra hora, no (D-50)', async () => {
>     const date = '2026-11-29';
>     const abrir = (time: string) => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time, coachId: studio.coachId, durationMinutes: 50 }, NOW);
>     await expect(abrir('06:00')).resolves.toMatchObject({ classId: expect.any(String) });
>     await expect(abrir('21:00')).resolves.toMatchObject({ classId: expect.any(String) });
>     for (const time of ['05:00', '22:00', '18:30']) await expect(abrir(time)).rejects.toThrow(FUERA_DE_HORA);
>     const clases = await ctx.db.select().from(classSession).where(eq(classSession.localDate, date));
>     expect(clases.map((c) => [studioTime(c.startsAt), c.extra]).sort()).toEqual([['06:00', true], ['21:00', true]]);
>   });
> ```
>
>   (`studioTime` de `@/lib/booking/time`, si el archivo aún no lo importa.)
> - **El mensaje del commit** suma «; abrir una clase a cualquier hora en punto».

Lo que puede pasar a la vez, con un Postgres de verdad (`startRealPostgres`) y `overlapTools`: otra conexión toma un candado (`hold`), las operaciones se forman detrás y, con `inOrder`, Postgres las deja pasar en el orden del arreglo. Cada operación va en su propia conexión (`ctx.newDb()`), como dos personas. La base es una sola para todo el archivo, así que cada caso usa sus propios días, turnos, reformers y alumnas (abajo, el reparto). No cambia código de `src/`: si un caso falla, el arreglo va en la tarea dueña del servicio y se vuelve a correr aquí. Los casos 1 y 8 toman, como `hold`, el candado de aviso `luma:horario` (el primero que toman `guardarHorario`, tarea 12, y el reloj, tarea 4; si su tarea lo escribió con otra clave, `holdHorario` usa la suya). `beforeAll` anota `reservas.clases_hasta` (tarea 4): sin ella, guardar el horario solo guarda y no toca clases (`fechasPorAplicar`, tarea 11) y no hay días ni clases que abrir (`armadoHasta`, tarea 6); los casos 3, 8 y 9 la vuelven a anotar.

Los casos (del encargo):

1. Dos `guardarHorario` con la misma marca: uno guarda, el otro `conflict` con lo nuevo.
2. Sacar un reformer de uso mientras alguien reserva ese reformer, en los dos órdenes: nadie queda en un reformer fuera de uso.
3. Guardar el horario (mueve una clase y quita otra) mientras el equipo le reserva a una alumna la que se quitaría, en un día que las alumnas aún no ven, en los dos órdenes: o se quita y la reserva no entra, o la reserva entra y la clase se queda (regla del 2026-12-08); sus invariantes.
4. Dos `abrirClase` a la misma hora: se abre una sola.
5. «Deshacer» de la semana mientras alguien reserva ese día, en los dos órdenes: o queda abierto con su reserva o cerrado sin ella.
6. `cancelarTardeYRegresar` dos veces a la vez: una sola devolución.
7. Sacar un reformer de uso mientras el equipo mueve o cancela una clase con una reserva en él, en los dos órdenes (revisión del plan, P2-I1): la otra parte ya bloqueó la clase y la va a escribir, así que en un orden es un interbloqueo (Postgres corta una con 40P01 e `inBookingTx` la repite). Las dos terminan bien, nadie queda en un reformer fuera de uso y se cumple `invariantesReservas`.
8. El reloj (`generateSessionsIfDue`) y `guardarHorario` con `luma:horario` tomado, en los dos órdenes, sobre una fecha que el reloj crea en ese momento y que las alumnas aún no ven (P2-M4): una sola clase por hora y la fecha nueva sale con la versión que ganó.
9. `cancelarClase` y `guardarHorario` sobre la misma clase (sin reservas, en un día que las alumnas aún no ven), en los dos órdenes (P2-M4): la cancelada a mano no se toca; si el horario llega antes, la mueve y después se cancela ya movida.
10. «Abrir ya» un día y `guardarHorario` desde ese mismo día, con `candadoDeDias` tomado, en los dos órdenes (regla del 2026-12-08): o el día queda abierto y el guardado da «Las alumnas ya ven ese día…», o el guardado entra y el día se abre después con las clases ya acomodadas.

El reparto de la base (NOW es el lunes 23 de noviembre a las 10:00: las alumnas ven hasta el lunes 30 y las clases se arman hasta el lunes 7 de diciembre, `reservas.clases_hasta`, que `beforeAll` anota):

| Caso | Días y piezas |
|---|---|
| 1 | El turno del martes en la mañana desde el 1 de diciembre |
| 2 | Miércoles 25, 6 y 7 PM; reformers 6 y 7 (se agregan y quedan fuera de uso: los 5 de siempre no se tocan) |
| 3 | El turno del lunes en la tarde desde el 7 de diciembre (clases del 7, que las alumnas aún no ven; el caso 5 usa solo la mañana del 7) |
| 4 | Jueves 26, 7 AM; una segunda coach |
| 5 | La semana del 30 (clase del miércoles 2 de diciembre, 6 PM) y la del 7 (clase del lunes 7, 9 AM: es mañana, el caso 3 solo toca la tarde) |
| 6 | Lunes 23, 12 PM (mañana: en dos horas ya es tarde) |
| 7 | Viernes 27: 6 y 7 AM (se mueven a las 8 y 9) y 6 y 7 PM (se cancelan); cuatro reformers nuevos, los que siguen (quedan fuera de uso) |
| 8 | El turno del martes en la tarde (el reloj crea el martes 8 de diciembre, a las 6:00 AM del 24) y el del miércoles en la tarde (el miércoles 9, a las 6:00 AM del 25); los dos días, más allá de lo que ven ese día; de paso, el 8 también sale la hora del martes en la mañana del caso 1 |
| 9 | Sábado 5 y jueves 3 de diciembre en la tarde (las alumnas aún no los ven), cada uno con su turno nuevo; el caso 4 solo usa la mañana del jueves 26 |
| 10 | Viernes 4 de diciembre en la tarde (6 PM pasa a 7 PM) |

**Files:**
- Test: `tests/pg/panel-ajustes.pg.test.ts` (nuevo)

- [ ] **Paso 1: Escribir las pruebas**

```ts
// tests/pg/panel-ajustes.pg.test.ts
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { booking, classSession, creditMovement, diaAbierto, packageAdjustment, reformer, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { candadoDeDias } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { YA_HAY_OTRA, candadoDelDia } from '@/lib/booking/class-move';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { grantPackage } from '@/lib/booking/packages';
import type { ReformerFuera } from '@/lib/booking/reformer-fuera';
import { abrirClaseEquipo, abrirDiaEquipo, abrirSemanaEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import type { Equipo } from '@/lib/equipo/acceso';
import { cancelarClase, moverClase } from '@/lib/equipo/clases';
import { agregarReformer, leerReformers, sacarDeUso } from '@/lib/equipo/reformers';
import { cancelarTardeYRegresar } from '@/lib/equipo/reservas';
import { UserFacingError } from '@/lib/errors';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';
import { studioTime } from '@/lib/booking/time';
import { guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { writeState } from '@/lib/system-state';

/*
 * Tarea 16 con Postgres real: lo de la semana y de Ajustes del panel que se encima. Cada caso dice su `hold`: otra conexión
 * toma ese candado, las operaciones se forman detrás y, con `inOrder`, Postgres las deja pasar en el orden del arreglo.
 * La base es una sola: cada caso usa sus propios días, turnos, reformers y alumnas.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30; las clases se arman hasta el 7 de diciembre
/** El horario de atención (Estudio): de lunes a sábado de 6 a 11 y de 5 a 10; el domingo, cerrado. */
const TURNOS: TurnoAtencion[] = [
  ['06:00', '11:00'],
  ['17:00', '22:00'],
];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  await ctx.db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya armó (decisión 6): abrir una clase o un día solo llega hasta ahí (`armadoHasta`, tarea 6), y guardar
  // el horario solo toca hasta ahí (por eso el caso 1, de paso, crea la clase del martes 1 de diciembre en la mañana). Los
  // casos 3, 8 y 9 lo vuelven a escribir para no depender del orden.
  await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const valor = <T>(r: PromiseSettledResult<unknown>) => (r as PromiseFulfilledResult<T>).value;

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

/** Reservas en pie en un reformer fuera de uso, en clases en pie que aún no empiezan: nunca debe haber. */
const enReformerFuera = () =>
  ctx.db
    .select({ id: booking.id })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(reformer.inUse, false), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, NOW)));

/** La marca de un turno, como la lee la pantalla del horario (`leerHorario`, tarea 11). */
const marcaDel = async (weekday: number, turno: 'manana' | 'tarde') =>
  (await leerHorario(ctx.db, gerencia, NOW)).turnos.find((t) => t.weekday === weekday && t.turno === turno)!.marca;
/** El candado de aviso que `guardarHorario` toma antes que nada (tarea 12): con él tomado, los dos guardados llegan juntos. */
const holdHorario = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
/** El candado de los días abiertos (tarea 7), que toman «Abrir ya» y `guardarHorario` (después de `luma:horario`). */
const holdDias = (tx: Tx) => candadoDeDias(tx);
/**
 * Que las alumnas aún no vean esas fechas (regla del 2026-12-08: el horario solo cambia lo que no ven): quita lo que otro
 * caso haya abierto antes (el 5 abre la semana del 30 y la del 7), para no depender del orden.
 */
const sinAbrir = (...fechas: string[]) => ctx.db.delete(diaAbierto).where(inArray(diaAbierto.localDate, fechas));

describe('la semana y Ajustes del panel con Postgres real', () => {
  it('1. dos guardados del mismo turno con la misma marca: uno guarda y el otro recibe «Alguien cambió esto mientras lo veías.» con lo nuevo', async () => {
    const marca = await marcaDel(1, 'manana');
    const guardar = (hora: string) => () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 1, turno: 'manana', desde: '2026-12-01', coachId: studio.coachId, horas: [hora], marca }, NOW);
    const r = await overlap<unknown>(holdHorario, [guardar('08:00'), guardar('09:00')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const perdio = reason(r.find((x) => x.status === 'rejected')!);
    expect(perdio).toBeInstanceOf(CambioMientrasError);
    expect(perdio).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((perdio as CambioMientrasError).actual).toBeDefined();
    // Queda solo lo de quien guardó primero: un solo cambio desde el martes 1, con su hora.
    const gano = r[0].status === 'fulfilled' ? '08:00' : '09:00';
    const turno = (await leerHorario(ctx.db, gerencia, NOW)).turnos.find((t) => t.weekday === 1 && t.turno === 'manana')!;
    expect(turno.cambios.map((c) => ({ desde: c.desde, horas: c.horas.map((h) => h.time) }))).toEqual([{ desde: '2026-12-01', horas: [gano] }]);
  });

  it('2. sacar un reformer de uso mientras una alumna lo reserva, en los dos órdenes: nadie queda en un reformer fuera de uso', async () => {
    for (const [primero, time] of [
      ['sacar', '18:00'],
      ['reservar', '19:00'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, '2026-11-25', time);
      // Uno nuevo (el que sigue) para no tocar los 5 de los demás casos: al final queda fuera de uso.
      const v = await leerReformers(ctx.db, gerencia, NOW);
      const nuevo = await agregarReformer(ctx.db, gerencia, { label: `junto al espejo ${primero}`, numero: v.siguiente }, NOW);
      const s = await withPackage(`Reformer ${primero}`);
      const sacar = () => sacarDeUso(ctx.newDb(), gerencia, { reformerId: nuevo.reformerId, marca: nuevo.marca }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'sacar' ? [sacar, reservar] : [reservar, sacar], { inOrder: true });
      const [rSacar, rReservar] = primero === 'sacar' ? r : [r[1], r[0]];
      expect(reason(rSacar), primero).toBeNull();
      expect((await ctx.db.select().from(reformer).where(eq(reformer.id, nuevo.reformerId)))[0].inUse, primero).toBe(false);
      expect(await enReformerFuera(), primero).toEqual([]);
      const suyas = await ctx.db.select().from(booking).where(and(eq(booking.studentId, s.id), eq(booking.classId, cls)));
      if (primero === 'sacar') {
        // Llegó cuando ya no estaba en uso: ese lugar ya no existe y no se guarda nada.
        expect(reason(rReservar)).toBeInstanceOf(PlaceTakenError);
        expect(suyas).toEqual([]);
      } else {
        // Reservó primero: al sacarlo, su reserva pasó a otro reformer libre de su clase.
        expect(reason(rReservar)).toBeNull();
        expect(valor<ReformerFuera>(rSacar)).toMatchObject({ movidas: 1, canceladas: 0 });
        expect(suyas).toHaveLength(1);
        expect(suyas[0]).toMatchObject({ status: 'reservada' });
        expect(suyas[0].reformerId).not.toBe(nuevo.reformerId);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('3. guardar el horario (mueve una clase y quita otra) mientras el equipo le reserva a una alumna la que se quitaría, en los dos órdenes', async () => {
    // Las fechas ya creadas por el reloj (decisión 6): sin `clases_hasta`, guardar solo guarda y no toca clases. El lunes 7
    // de diciembre las alumnas aún no lo ven (ven hasta el 30): solo el equipo puede reservar ahí (decisión 5).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-07');
    // Las dos vueltas en el lunes 7 en la tarde. En la primera (guarda primero): 6 PM pasa a 8 PM y 7 PM se quita. En la
    // segunda hay otra vez 6 y 7 PM (la de 7 de antes quedó cancelada) y la de 7 ya tiene alumna: se queda; 8 PM se queda y
    // 6 PM pasa a 9 PM.
    for (const [primero, horas, nuevaHora] of [
      ['guardar', ['20:00'], '20:00'],
      ['reservar', ['20:00', '21:00'], '21:00'],
    ] as const) {
      const mueve = await makeClass(ctx.db, studio, '2026-12-07', '18:00');
      const quita = await makeClass(ctx.db, studio, '2026-12-07', '19:00');
      const s = await withPackage(`Horario ${primero}`);
      const marca = await marcaDel(0, 'tarde');
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-07', coachId: studio.coachId, horas: [...horas], marca }, NOW);
      const reservar = () => book(ctx.newDb(), { kind: 'equipo', id: gerencia.id }, { studentId: s.id, classId: quita }, NOW);
      const r = await overlap<unknown>(holdClass(quita), primero === 'guardar' ? [guardar, reservar] : [reservar, guardar], { inOrder: true });
      const [rGuardar, rReservar] = primero === 'guardar' ? r : [r[1], r[0]];
      expect(reason(rGuardar), primero).toBeNull();
      const clase = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];
      const movida = await clase(mueve);
      expect(movida.status, primero).toBe('programada');
      expect(studioTime(movida.startsAt), primero).toBe(nuevaHora);
      const suyas = await ctx.db.select().from(booking).where(and(eq(booking.studentId, s.id), eq(booking.classId, quita)));
      if (primero === 'guardar') {
        // Llegó con la clase ya quitada: no se guarda nada.
        expect(await clase(quita)).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
        expect(motivo(rReservar)).toBe('El estudio canceló esta clase.');
        expect(suyas).toEqual([]);
      } else {
        // Reservó primero: la clase ya tiene alumna y el horario no la toca.
        expect(reason(rReservar)).toBeNull();
        expect(await clase(quita)).toMatchObject({ status: 'programada', cancelOrigen: null });
        expect(suyas.map((b) => b.status)).toEqual(['reservada']);
        expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
  });

  it('4. dos «Abrir una clase» a la misma hora a la vez, con dos coaches: se abre una sola', async () => {
    const date = '2026-11-26';
    const [mary] = await ctx.db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const abrir = (coachId: string) => () => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time: '07:00', coachId, durationMinutes: 50 }, NOW);
    // Las dos esperan el candado del día (el de mover, abrir y volver a abrir), como si llegaran juntas.
    const r = await overlap<unknown>((tx) => candadoDelDia(tx, date), [abrir(studio.coachId), abrir(mary.id)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(YA_HAY_OTRA);
    const clases = await ctx.db
      .select()
      .from(classSession)
      .where(and(eq(classSession.localDate, date), eq(classSession.startsAt, at(date, '07:00')), eq(classSession.status, 'programada')));
    expect(clases).toHaveLength(1);
    expect(clases[0]).toMatchObject({ extra: true });
  });

  it('5. «Deshacer» de la semana mientras una alumna reserva ese día, en los dos órdenes: o abierto con su reserva o cerrado sin ella', async () => {
    for (const [primero, lunes, fecha, time] of [
      ['deshacer', '2026-11-30', '2026-12-02', '18:00'],
      ['reservar', '2026-12-07', '2026-12-07', '09:00'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, fecha, time);
      const { lote, dias } = await abrirSemanaEquipo(ctx.db, gerencia, { lunes }, NOW);
      expect(dias, primero).toContain(fecha);
      const s = await withPackage(`Semana ${primero}`);
      const deshacer = () => deshacerSemanaEquipo(ctx.newDb(), gerencia, { lote }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: cls }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      const abierto = (await diasAbiertos(ctx.db, '2026-11-23')).has(fecha);
      const reservas = await ctx.db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
      // Nunca una reserva en un día que la alumna ya no ve, ni un día abierto por una reserva que no quedó.
      expect(abierto, primero).toBe(reservas.length === 1);
      if (primero === 'deshacer') {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1])).toBe('Esta clase se abre 7 días antes.');
        expect(abierto).toBe(false);
      } else {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
        expect(abierto).toBe(true);
        expect(valor<{ cerrados: string[]; siguenAbiertos: string[] }>(r[1])).toEqual({ cerrados: [], siguenAbiertos: [fecha] });
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
  });

  it('6. «Cancelar tarde y regresar» dos veces a la vez: una entra y la otra no; una sola devolución', async () => {
    const s = await withPackage('Tarde dos veces');
    const cls = await makeClass(ctx.db, studio, '2026-11-23', '12:00'); // en dos horas: ya es tarde (6 horas)
    const { bookingId } = await book(ctx.db, alumna(s.id), { studentId: s.id, classId: cls }, NOW);
    const regresar = () => cancelarTardeYRegresar(ctx.newDb(), recepcion, { studentId: s.id, bookingId, motivo: 'se_enfermo' }, NOW);
    const r = await overlap<unknown>(holdClass(cls), [regresar, regresar]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(valor<{ kind: string }>(r.find((x) => x.status === 'fulfilled')!).kind).toBe('tarde');
    // La otra es un error para el equipo (la reserva ya no está en pie), no un choque de transacciones ni un error raro.
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(UserFacingError);
    expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
    expect(await ctx.db.select().from(packageAdjustment).where(eq(packageAdjustment.bookingId, bookingId))).toHaveLength(1);
    const movs = await ctx.db.select({ reason: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.bookingId, bookingId));
    expect(movs.map((m) => m.reason).sort()).toEqual(['cancelacion_tarde', 'devolucion', 'reserva']);
    expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
  });

  it('7. sacar un reformer de uso mientras el equipo mueve o cancela una clase con una reserva en él, en los dos órdenes: las dos terminan y nadie queda en el reformer fuera de uso', async () => {
    // Mover y cancelar bloquean la clase y después la escriben. Si ya la tenían bloqueada cuando sacar toma la tabla de
    // clases (`SHARE ROW EXCLUSIVE`), sacar espera esa clase y ellas esperan la tabla: es un interbloqueo, Postgres corta una
    // (40P01) e `inBookingTx` la repite (tarea 14). En el otro orden, sacar termina primero y la otra después, sin repetir.
    // Todo el viernes 27: cada vuelta con su clase, su alumna y un reformer nuevo (el que sigue), que queda fuera de uso.
    const casos = [
      ['mover', 'otra', '06:00', '08:00'],
      ['mover', 'sacar', '07:00', '09:00'],
      ['cancelar', 'otra', '18:00', null],
      ['cancelar', 'sacar', '19:00', null],
    ] as const;
    for (const [que, primero, time, nuevaHora] of casos) {
      const nombre = `${que}, primero ${primero}`;
      const cls = await makeClass(ctx.db, studio, '2026-11-27', time);
      const v = await leerReformers(ctx.db, gerencia, NOW);
      const nuevo = await agregarReformer(ctx.db, gerencia, { label: `junto a la ventana ${v.siguiente}`, numero: v.siguiente }, NOW);
      const s = await withPackage(`Choque ${nombre}`);
      const { bookingId } = await book(ctx.db, alumna(s.id), { studentId: s.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const sacar = () => sacarDeUso(ctx.newDb(), gerencia, { reformerId: nuevo.reformerId, marca: nuevo.marca }, NOW);
      const otra = () =>
        nuevaHora ? moverClase(ctx.newDb(), gerencia, { classId: cls, time: nuevaHora }, NOW) : cancelarClase(ctx.newDb(), gerencia, { classId: cls }, NOW);
      // Las dos esperan la clase (la tiene otra conexión); con `inOrder`, la primera del arreglo la toma primero.
      const r = await overlap<unknown>(holdClass(cls), primero === 'otra' ? [otra, sacar] : [sacar, otra], { inOrder: true });
      expect(r.map((x) => reason(x)), nombre).toEqual([null, null]);
      expect((await ctx.db.select().from(reformer).where(eq(reformer.id, nuevo.reformerId)))[0].inUse, nombre).toBe(false);
      expect(await enReformerFuera(), nombre).toEqual([]);
      const [suya] = await ctx.db.select().from(booking).where(eq(booking.id, bookingId));
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      if (nuevaHora) {
        // Movida con su reserva, que ya no está en el reformer que salió.
        expect(clase.status, nombre).toBe('programada');
        expect(studioTime(clase.startsAt), nombre).toBe(nuevaHora);
        expect(suya.status, nombre).toBe('reservada');
        expect(suya.reformerId, nombre).not.toBe(nuevo.reformerId);
      } else {
        // Cancelada a mano, con la clase de regreso en su paquete una sola vez.
        expect(clase, nombre).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase' });
        expect(suya.status, nombre).not.toBe('reservada');
        expect(await balanceOf(ctx.db, s.pkg), nombre).toBe(12);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), nombre).toEqual([]);
    }
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('8. el reloj crea una fecha nueva mientras se guarda el horario de ese turno, en los dos órdenes: una sola clase por hora, con la versión que ganó', async () => {
    // Los dos toman `luma:horario` antes que nada (decisión 6; tareas 4 y 12) y leen `reservas.clases_hasta` ya con él. Cada
    // vuelta, un turno de la tarde con su versión de antes (6 PM con Gaby) y la fecha que el reloj crea a esa hora: el martes
    // 8 de diciembre a las 6:00 AM del martes 24, y el miércoles 9 a las 6:00 AM del miércoles 25. Las dos, 14 días después
    // de ese día: las alumnas aún no las ven (regla del 2026-12-08).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-08', '2026-12-09');
    for (const [primero, weekday, desde, fecha, now] of [
      ['reloj', 1, '2026-11-24', '2026-12-08', at('2026-11-24', '06:00')],
      ['guardar', 2, '2026-11-25', '2026-12-09', at('2026-11-25', '06:00')],
    ] as const) {
      const [antes] = await ctx.db.insert(scheduleVersion).values({ weekday, turno: 'tarde', desde }).returning({ id: scheduleVersion.id });
      await ctx.db.insert(scheduleSlot).values({ versionId: antes.id, weekday, startTime: '18:00', coachId: studio.coachId, durationMinutes: 50 });
      const marca = await marcaDel(weekday, 'tarde');
      const reloj = () => generateSessionsIfDue(ctx.newDb(), now);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, now);
      const r = await overlap<unknown>(holdHorario, primero === 'reloj' ? [reloj, guardar] : [guardar, reloj], { inOrder: true });
      const [rReloj, rGuardar] = primero === 'reloj' ? r : [r[1], r[0]];
      expect(reason(rReloj), primero).toBeNull();
      expect(reason(rGuardar), primero).toBeNull();
      // Si el reloj llegó primero, creó la de las 6 con la versión de antes y el guardado la movió a las 7; si no, el guardado
      // solo guardó (la fecha aún no estaba creada) y el reloj la creó con la versión nueva.
      expect(valor<{ cambios: unknown; soloSeGuarda: boolean }>(rGuardar), primero).toMatchObject(
        primero === 'reloj' ? { cambios: { mover: 1, coach: 0, cancelar: 0, crear: 0 }, soloSeGuarda: false } : { soloSeGuarda: true },
      );
      const tarde = (await ctx.db.select().from(classSession).where(eq(classSession.localDate, fecha))).filter((c) => studioTime(c.startsAt) >= '14:00');
      const enPie = tarde.filter((c) => c.status === 'programada');
      expect(enPie.map((c) => studioTime(c.startsAt)), primero).toEqual(['19:00']);
      const [nueva] = await ctx.db
        .select({ id: scheduleSlot.id })
        .from(scheduleSlot)
        .innerJoin(scheduleVersion, eq(scheduleVersion.id, scheduleSlot.versionId))
        .where(and(eq(scheduleVersion.weekday, weekday), eq(scheduleVersion.turno, 'tarde'), eq(scheduleVersion.desde, fecha)));
      expect(enPie[0].slotId, primero).toBe(nueva.id);
    }
  });

  it('9. cancelar una clase a mano mientras se guarda el horario de su turno, en los dos órdenes: la cancelada a mano no se toca', async () => {
    // Los dos bloquean la clase: uno espera al otro. Sábado 5 y jueves 3 de diciembre en la tarde (días que las alumnas aún
    // no ven; regla del 2026-12-08): una clase de las 6 PM sin reservas (con una, el horario no la tocaría); el horario
    // nuevo de ese turno, desde ese día, es 7 PM. La semana siguiente ya pasa de lo creado: solo se guarda.
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-05', '2026-12-03');
    for (const [primero, weekday, fecha] of [
      ['cancelar', 5, '2026-12-05'],
      ['guardar', 3, '2026-12-03'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, fecha, '18:00');
      const marca = await marcaDel(weekday, 'tarde');
      const cancelar = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls }, NOW);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'cancelar' ? [cancelar, guardar] : [guardar, cancelar], { inOrder: true });
      const [rCancelar, rGuardar] = primero === 'cancelar' ? r : [r[1], r[0]];
      expect(reason(rCancelar), primero).toBeNull();
      expect(reason(rGuardar), primero).toBeNull();
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      expect(clase, primero).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: gerencia.id });
      const enPie = (await ctx.db.select().from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))).map((c) =>
        studioTime(c.startsAt),
      );
      if (primero === 'cancelar') {
        // Ya cancelada a mano: el horario no la toca (sigue a las 6, cancelada) ni se queda con las 7; la hora nueva crea su
        // clase (decisión 4 con la respuesta del usuario a P2-I3).
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 1 });
        expect(studioTime(clase.startsAt)).toBe('18:00');
        expect(enPie).toEqual(['19:00']);
      } else {
        // El horario la movió a las 7 (sin reservas, no hay a quién avisar); después se canceló a mano, ya a las 7.
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
        expect(studioTime(clase.startsAt)).toBe('19:00');
        expect(enPie).toEqual([]);
      }
    }
  });

  it('10. «Abrir ya» un día mientras se guarda el horario desde ese mismo día, en los dos órdenes: o se abre y el horario no entra, o el horario entra y el día se abre ya acomodado', async () => {
    // Regla del 2026-12-08: el horario nuevo empieza en una fecha que las alumnas aún no ven. Los dos toman `candadoDeDias`
    // (guardar, después de `luma:horario`) y el guardado lee lo que ven ya con él: «Abrir ya» no se le cuela. Viernes 4 de
    // diciembre en la tarde (las alumnas ven hasta el 30), una clase de las 6 PM sin reservas; el horario nuevo es 7 PM.
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    const fecha = '2026-12-04';
    const cls = await makeClass(ctx.db, studio, fecha, '18:00');
    for (const primero of ['abrir', 'guardar'] as const) {
      await sinAbrir(fecha);
      const marca = await marcaDel(4, 'tarde');
      const abrir = () => abrirDiaEquipo(ctx.newDb(), gerencia, { fecha, conIntermedios: false }, NOW);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 4, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdDias, primero === 'abrir' ? [abrir, guardar] : [guardar, abrir], { inOrder: true });
      const [rAbrir, rGuardar] = primero === 'abrir' ? r : [r[1], r[0]];
      expect(reason(rAbrir), primero).toBeNull();
      expect((await diasAbiertos(ctx.db, '2026-11-23')).has(fecha), primero).toBe(true);
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      expect(clase.status, primero).toBe('programada');
      if (primero === 'abrir') {
        // El día ya se ve: el horario no entra y dice desde cuándo puede empezar (el viernes 11, el primero que no ven).
        expect(motivo(rGuardar)).toBe('Las alumnas ya ven ese día; el horario nuevo puede empezar desde el vie 11 dic.');
        expect(studioTime(clase.startsAt)).toBe('18:00');
      } else {
        // Entró antes: cuando el día se abrió, la clase ya estaba a las 7.
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
        expect(studioTime(clase.startsAt)).toBe('19:00');
      }
    }
  });
});
```

- [ ] **Paso 2: Correrlas**

Run: `P test:pg tests/pg/panel-ajustes.pg.test.ts`
Expected: PASS. Si un caso falla, no se cambia la prueba para que pase: se busca el candado que falta o está en otro orden en el servicio (tareas 6, 7, 9, 12 o 14), se arregla ahí con su prueba, y se vuelve a correr.

Run: `P test:pg`
Expected: PASS (los demás archivos de Postgres real siguen igual). El candado de la tabla de clases al sacar un reformer choca con quien crea, vuelve a abrir, mueve, cancela o borra una clase en ese momento. Con quien ya bloqueó una clase en pie y la va a escribir (mover, cambiar la coach, cancelar, cerrar un día, deshacer una extra, guardar el horario) no es una espera sino un **interbloqueo**: Postgres corta una de las dos con 40P01 e `inBookingTx` la repite (caso 7). Si el caso 7 sale con «rejected» y el mensaje de `CONCURRENT_CHANGE`, la que se repite volvió a chocar tres veces: se revisa en la tarea 14 que `sacarDeUso` y la otra vayan las dos en `inBookingTx`.

- [ ] **Paso 3: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add tests/pg/panel-ajustes.pg.test.ts
git commit -m "Panel: pruebas con Postgres real de lo que se encima en la semana y en Ajustes (horario con el reloj, con cancelar, con reservar y con abrir ese día; reformers con reservar, mover y cancelar; abrir una clase, deshacer la semana, cancelar tarde y regresar)"
```

---

---

### Tarea 17: Cierre: la spec 2A, las dudas para las dueñas y la batería completa

> **Cambio del bloque 6 (2026-12-08).** Depende de todas (también de la 6b); mismo archivo. En la spec 2A, donde se diga «clase extra», «aparte» o «en un hueco»: Gerencia abre una clase a cualquier hora en punto de 6:00 AM a 9:00 PM. Sobre lo de abajo:
> - **Paso 1, «El reloj»:** en el texto nuevo, «abrir una clase» pasa a «abrir una clase (a cualquier hora en punto de 6:00 AM a 9:00 PM)».
> - **Paso 2, el renglón de `class_session`:** «si la abrió Gerencia aparte en un hueco (`extra`)» pasa a «si la abrió Gerencia aparte, a cualquier hora en punto (`extra`)».
> - **Paso 5, el renglón «Abrir una clase aparte (extra)»** queda:
>
> ```markdown
> - **Abrir una clase aparte (extra):** Gerencia la abre a cualquier hora en punto de 6:00 AM a 9:00 PM (D-50, 2026-12-08: el horario de siempre es una ayuda, no un límite, y el horario de atención del estudio no cuenta), también un día que el estudio no atiende, si no se encima con otra clase en pie y con una coach que no da otra clase a esa hora; hoy, solo a una hora que aún se puede reservar. Si mientras tanto alguien abrió una a esa hora: «Alguien acaba de abrir una clase a las …. Elige otra hora.». Dura lo más común del horario, o lo que se elija (de 30 a 120 minutos). Si el día ya lo ven las alumnas, se reserva desde ese momento. «Deshacer» la borra mientras nadie la haya reservado (ni siquiera una reserva ya cancelada) ni haya nadie en su lista de espera.
> - **Huecos y faltas en la semana del panel:** un hueco es una hora de siempre de ese día (si ese día no trae, las de toda la semana) en que no hay clase. En una clase que ya pasó, la semana dice cuántas faltaron; las que llegaron son las reservas menos las faltas.
> ```
>
> - **Paso 6, la duda «Domingo»** queda: «- **Domingo:** el horario de hoy va de lunes a sábado. Se puede guardar un turno en domingo; la semana del panel enseña el domingo si esa semana tiene clase ese día, si el horario lo trae o, a Gerencia, si el estudio atiende ese domingo, y Gerencia puede abrir ahí una clase suelta. ¿Abren algún domingo?».

La spec 2A (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`) es la que manda en las reglas de la alumna, y este plan cambia varias: qué días ve, que el equipo reserva en días que ella aún no ve, hasta dónde crea clases el reloj, el horario por turno con fecha y lo que hace con lo ya creado (desde el 2026-12-08, solo con lo que las alumnas aún no ven), los reformers, las clases abiertas aparte y volver a abrir. Se anotan donde ya vive cada tema (el reloj, los datos, la regla 3, la tabla de avisos) y, como hizo el plan de Alumnas, en una subsección nueva de la sección 8 con las reglas del servidor. Las dudas de este plan van a la sección 11 («toda duda nueva va a la sección 11»), con lo que hace el código mientras no respondan. Después, la batería completa, Postgres real, `tsc`, `lint`, `build` y el navegador. La memoria (`luma-permisos`), la ruta y la hoja de ruta las pone al día la sesión, no esta tarea.

**Para el plan de pantallas de Ajustes** (no es de esta rama; se le dice a la sesión que lo escriba): el selector de «desde el…» ofrece las tres primeras fechas de ese día que las alumnas aún no ven (`leerHorario().fechas[].opciones`, regla del 2026-12-08), no «las tres que siguen» del dibujo (`function fechas` de `p3-linea.js`). La vista previa ya no cuenta alumnas avisadas ni dice si cae en días que ven: dice desde qué fecha empieza, cuántas clases se acomodan, cuáles se quedan porque ya tienen alumnas (`seQuedan`, con liga a la clase en Clases para cambiarla a mano) y, si algo quedaría encimado, el `choque` (y entonces «Guardar» no sirve). Cambiar lo ya publicado es clase por clase desde Clases: no hay casilla para aplicar el horario a lo publicado.

**Files:**
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (sección 2, «El reloj»; sección 3, tabla de datos; sección 4, regla 3; sección 7, tabla de avisos; sección 8, subsección nueva; sección 11, dudas nuevas)

- [ ] **Paso 1: El reloj (sección 2).** Cambiar el renglón:

```markdown
  1. Crea las clases de los próximos 14 días desde el horario semanal.
```

por:

```markdown
  1. Crea las clases hasta hoy + `abreDias` + 7 días (14 con los 7 de arranque), cada fecha con la versión del horario de su turno que le toca, y solo fechas que aún no había creado (`reservas.clases_hasta`, cambió el 2026-12-07): una fecha ya creada solo cambia por lo que hace el equipo (mover, cambiar la coach, cancelar, abrir una clase y, en los días que las alumnas aún no ven, guardar el horario). Así una clase que el equipo ajustó a mano no se duplica.
```

- [ ] **Paso 2: Los datos (sección 3).** En la tabla, cambiar los renglones de `reformer`, `schedule_slot` y `class_session`:

```markdown
| `reformer` | Los 5: número, texto de dónde está («al centro del salón») y si está en uso. El cupo de una clase es el número de reformers en uso. |
| `schedule_slot` | El horario semanal: día, hora, coach (`team_member`) y duración (50 min). |
| `class_session` | Cada clase con su fecha y hora, su coach y su estado (programada o cancelada). Sale del horario semanal, pero cada una se puede mover o cancelar sola. |
```

por:

```markdown
| `reformer` | Los 5 al arrancar: número (no se repite: uno fuera de uso conserva el suyo), texto de dónde está («al centro del salón», hasta 40 letras) y si está en uso. El cupo de una clase es el número de reformers en uso. El panel los agrega, los saca de uso y los vuelve a usar (sección 8, «La semana y Ajustes en el panel»). |
| `schedule_slot` | Las horas de una versión del horario: día, hora, coach (`team_member`) y duración (50 min). |
| `schedule_version` | Una versión de un turno (día de la semana, y mañana o tarde) desde una fecha, con quién la guardó (2026-12-07). Lo que había antes quedó como la versión «desde siempre» de cada turno. A cada fecha le toca la versión de su turno con la fecha más alta que no pasa de ella. |
| `class_session` | Cada clase con su fecha y hora, su coach y su estado (programada o cancelada). Sale del horario semanal, pero cada una se puede mover o cancelar sola. Desde el 2026-12-07 guarda también si la abrió Gerencia aparte en un hueco (`extra`), si el equipo la movió o le cambió la coach desde Clases (`ajustada_at`) y, al cancelarse, quién (`cancelled_by`) y cómo (`cancel_origen`: sola, el día, la mañana, la tarde o el horario). |
| `dia_abierto` | Los días que la alumna ve antes de tiempo (2026-12-07): los que abrió el estudio (con el `lote` de «Abrir ya toda la semana», para su «Deshacer», y quién) y los que se siguen viendo al bajar `abreDias`. |
```

- [ ] **Paso 3: Cuándo se puede reservar (sección 4, regla 3).** Cambiar:

```markdown
3. **Cuándo se puede reservar.** Desde 7 días antes (7) y hasta que empieza la clase (0 minutos).
```

por:

```markdown
3. **Cuándo se puede reservar.** Desde 7 días antes (7) y hasta que empieza la clase (0 minutos).
   - **Días abiertos antes** (2026-12-07): la alumna ve de hoy a hoy + 7 y, además, los días que el estudio abrió antes de tiempo, aunque queden salteados (el calendario que se desliza con más de 7 días espera su dibujo). Bajar los 7 no le quita días que ya veía. Cómo se abren: sección 8, «La semana y Ajustes en el panel».
   - **El equipo reserva por ella en días que ella aún no ve** (cambió el 2026-12-07; antes, la misma ventana que ella): en cualquier clase ya creada y en pie, hasta que empieza. Lo cerrado sigue cerrado.
```

- [ ] **Paso 4: El aviso nuevo (sección 7).** En la tabla, después del renglón:

```markdown
| El estudio canceló tu clase | sí | sí | solo los de canal |
```

sumar:

```markdown
| Cambiamos tu lugar (un reformer salió de uso; 2026-12-07) | solo si no le llegó a la app | sí | solo los de canal |
```

- [ ] **Paso 5: Las reglas del servidor (sección 8).** Inmediatamente antes del título `## 9. Pruebas`, sumar esta subsección (con un renglón en blanco antes y después):

```markdown
### La semana y Ajustes en el panel (2026-12-07)

Reglas del servidor de la semana de Clases y de Ajustes › El horario y Los reformers (plan `2026-12-07-panel-ajustes-semana.md`, decisiones 2 a 16, con las respuestas del usuario del 2026-12-07 a su revisión). Las dudas que dejan están en la sección 11.

- **Mañana y tarde** se parten a las 2:00 PM, en todo: el horario, cerrar y volver a abrir.
- **Días que ven las alumnas** (D-35): de hoy a hoy + `abreDias` (7), más los días que el estudio abrió antes. Gerencia abre un día con «Abrir ya» y elige si abre también los de en medio; no tiene «Deshacer». «Abrir ya toda la semana» abre de lunes a domingo lo que falte; su «Deshacer» cierra los días que abrió que todavía no tienen reservas ni lista de espera, y los demás se quedan abiertos. Solo se abre un día que ya tiene sus clases creadas. Al bajar `abreDias`, los días que se dejarían de ver se quedan abiertos; subirlo no anota nada (el reloj alarga lo creado).
- **Hasta dónde hay clases:** el reloj crea hasta hoy + `abreDias` + 7, y solo fechas nuevas (sección 2). El equipo ve y trabaja esas clases aunque las alumnas todavía no las vean, y puede reservar ahí por una alumna (regla 3).
- **El horario por turno y con fecha:** cada cambio es de un turno (un día de la semana, mañana o tarde) y vale desde una fecha de ese mismo día de la semana **que las alumnas aún no ven** (regla del 2026-12-08: lo que ya ven ya está ofrecido y va a pasar). La pantalla ofrece las tres primeras que aún no ven; el servidor acepta cualquiera de esas, hasta un año. Si ya la ven, no se guarda: «Las alumnas ya ven ese día; el horario nuevo puede empezar desde el…», con la primera posible. Guardar desde una fecha reemplaza los cambios ya guardados de ese turno para esa fecha o después. Un turno sin horas se quita desde esa fecha. Antes de guardar, la pantalla enseña desde qué fecha empieza, cuántas clases ya creadas se mueven, cambian de coach, se quitan y se crean, cuáles se quedan porque ya tienen alumnas y, si algo quedaría encimado, qué es. **Cambiar lo ya publicado** se hace clase por clase desde Clases (mover, cambiar la coach, cancelar, abrir una clase), con sus avisos; no hay forma de aplicar el horario a lo que ya ven.
- **Lo que el horario nuevo hace con las clases ya creadas** (solo en las fechas que las alumnas aún no ven; un día posterior que ya ven por haberse abierto antes se queda como está): lo hecho a mano gana. No se tocan las clases abiertas aparte, las que el equipo movió o les cambió la coach desde Clases, ni las canceladas a mano o al cerrar el día. **Tampoco una clase con alumnas** (una reserva, aunque se la haya hecho el equipo en un día que ella aún no ve, o alguien en su lista de espera): alguien ya cuenta con ella; se queda como está y solo ocupa su misma hora. Si una hora nueva se le encimaría, no se guarda y el mensaje dice cuál es (día y hora). Las demás se emparejan con las horas nuevas: primero misma hora con misma hora; lo que sobra en pie, en orden de hora (la primera con la primera), las del horario junto con las que el equipo movió o les cambió la coach, así nada se cruza (estas últimas se quedan como están, pero la hora con la que se emparejan ya no crea otra clase). Una clase abierta aparte o cancelada a mano solo ocupa su misma hora (una hora nueva igual no crea otra clase) y nunca se queda con una distinta. Emparejada con otra hora, la clase se mueve; con otra coach, cambia la coach; con otra duración, toma la nueva. Sin pareja, se cancela (como cancelada por el horario: la alumna no ve las canceladas, así que cuando ese día se abra no le aparece). Una hora nueva sin clase crea la suya. Como ninguna de las que se tocan tiene alumnas, **no hay avisos a las alumnas por un cambio de horario**; a la coach sí. Una fecha que el reloj todavía no crea solo se guarda: el reloj la arma después con la versión nueva.
- **Cuántos días ven** (`abreDias`, de 1 a 60) se cambia junto al horario.
- **Dos personas a la vez:** cada pieza de Ajustes (un turno del horario, `abreDias`, cada reformer) se guarda con lo que se leyó. Si alguien la cambió mientras, no se guarda: sale «Alguien cambió esto mientras lo veías.» y la pantalla enseña lo nuevo.
- **Abrir una clase aparte (extra):** Gerencia la abre en un hueco del día, a una hora que cabe en el horario de atención del estudio (Datos del estudio) y que no se encima con otra clase en pie, con una coach que no da otra clase a esa hora. Dura lo más común del horario, o lo que se elija (de 30 a 120 minutos). Si el día ya lo ven las alumnas, se reserva desde ese momento. «Deshacer» la borra mientras nadie la haya reservado (ni siquiera una reserva ya cancelada) ni haya nadie en su lista de espera.
- **Volver a abrir:** lo que se canceló al cerrar el día, la mañana o la tarde, y que aún no empieza, se vuelve a abrir por parte (el día abre las tres). Las clases quedan vacías: las reservas canceladas no vuelven y no se avisa a nadie. Si a esa hora ya hay otra clase en pie, esa no se abre. Las canceladas una por una o por el horario no se vuelven a abrir así. Cada cancelación guarda quién la hizo y cómo fue.
- **Reformers:** agregar uno le da el número que sigue, en uso desde que se guarda: cada clase gana un lugar y su lista de espera lo toma con el siguiente paso del reloj (regla 7). Sacar uno de uso vale para las clases que no han empezado: cada reserva en él pasa al primer reformer libre de su clase (por número; una oferta que ya venció no lo aparta) y le llega «Cambiamos tu lugar», con liga a su clase para elegir otro. **La reserva va antes que la lista de espera** (decidido el 2026-12-07): si no hay ninguno libre, toma el primero que apartaba una oferta en pie, y esa oferta le cede el lugar: pasa a otro libre o, sin lugar, vuelve a esperar con su turno y sin aviso (regla 7). Solo si todos los demás reformers de su clase tienen reserva, la suya se cancela, la clase regresa a su paquete (con Ilimitado, el día queda libre) y le llega «El estudio canceló tu reserva». Una oferta en pie que apartaba ese reformer pasa a otro libre sin aviso; sin lugar, vuelve a esperar con su turno y sin aviso (regla 7). No se puede sacar el último en uso. Volver a usar uno solo lo marca. Dónde está («junto a la entrada») se escribe siempre, hasta 40 letras: es lo que lee la alumna al elegir su lugar.
- **Cancelar tarde y regresar** (quien reserva por las alumnas y puede devolver clases): en un solo paso, cancela como tarde y le regresa la clase con su motivo. A la alumna le llega «El estudio canceló tu reserva» con «La clase regresó a tu paquete.». Si al guardar ya no era tarde (por ejemplo, el estudio movió la clase), se cancela a tiempo y no hay devolución. No aplica al Ilimitado. No tiene «Deshacer»: el de Alumnas solo quitaría la devolución y la cancelación tarde se quedaría, así que ella terminaría perdiendo la clase.
- **La alumna desde la clase:** quien ve la clase ve su paquete; su teléfono, Gerencia y Recepción (la coach no); su salud, con la misma regla que la lista de la clase.
- **Permisos nuevos** (sección 12 de la spec del panel): «Abrir clases y días» (`clases.abrir`) en Clases; en Ajustes, `ajustes.ver`, `horario.editar`, `paquetes.editar`, `politicas.editar` y `textos.editar`. El horario, `abreDias` y los reformers piden `horario.editar`. Gerencia trae los seis, Recepción solo `ajustes.ver` y la coach ninguno.
- **Sin avisos nuevos a las alumnas** al abrir días o clases aparte ni al volver a abrir: lo ven en el horario (duda en la sección 11).
- **Avisos a la coach** (en la campana del panel; spec del panel, parte 2, sección 7; 2026-12-07): cancelar, mover o cambiar la coach de una clase (también cuando lo hace el horario de siempre) y volver a abrir le avisan al momento. Abrir una clase aparte le avisa a los 5 minutos, por el reloj («Te toca una clase nueva…», ya con cómo quedó): si se deshace antes, no le llega nada; si se deshace después, le llega «Se quitó la clase extra…». Mientras ese aviso no sale, mover, cambiar la coach o cancelar esa clase aparte no le avisa. A quien hizo el cambio no se le avisa, y una coach sin cuenta en el panel no recibe nada.
```

- [ ] **Paso 6: Las dudas (sección 11).** Inmediatamente antes del título `## 12. Lecturas de esta spec`, después del renglón `- **«Nuevas» y «Vencen pronto»:** ¿cuántos días cuentan? (decidido: 30 y 5).`, sumar (con un renglón en blanco antes y después):

```markdown
Salieron del plan de la semana y Ajustes del panel (2026-12-07). Mientras no respondan, el código hace lo que dice cada punto:

- **Avisar al abrir:** cuando el estudio abre un día antes, abre toda la semana, abre una clase aparte o vuelve a abrir lo que cerró, ¿les avisamos a las alumnas (a todas, o solo a las de la lista de espera de ese día)? (hoy: sin aviso; lo ven en el horario).
- **El horario nuevo y lo ya publicado:** un horario nuevo empieza en el primer día que las alumnas aún no ven; lo que ya ven, y cualquier clase con alumnas, se cambia clase por clase desde Clases, con sus avisos. ¿Les sirve así, o quieren poder aplicarlo también a lo ya publicado? (decidido por el usuario el 2026-12-08: así, sin casilla para aplicarlo a lo publicado).
- **Varios salones:** todo supone un solo salón: los mismos reformers en todas las clases y nunca dos clases a la misma hora. ¿Piensan tener otro salón o dos clases a la vez? (hoy: no se puede).
- **Domingo:** el horario de hoy va de lunes a sábado. Se puede guardar un turno en domingo, y la semana del panel enseña el domingo solo si esa semana tiene clase ese día o el horario lo trae. ¿Abren algún domingo?
```

- [ ] **Paso 7: La batería completa**

Run: `P test`
Expected: PASS, sin fallas.

Run: `P test:pg`
Expected: PASS (con `tests/pg/panel-ajustes.pg.test.ts` de la tarea 16).

Run: `P exec tsc --noEmit`
Expected: sin errores.

Run: `P lint`
Expected: sin errores.

Run: `P build`
Expected: termina sin errores (las acciones nuevas en `'use server'` solo exportan funciones async).

- [ ] **Paso 8: El navegador completo** (PowerShell, en la carpeta del worktree):

```powershell
$env:E2E_PORT='3107'; npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm test:e2e
```

Expected: PASS. Si una falla, se corre sola (`... pnpm test:e2e <archivo>`) y se busca si la causa es de esta rama: lo que más se movió para la alumna son los días que ve (tarea 3), hasta dónde crea clases el reloj (tarea 4, que reemplazó los 14 días fijos) y el cupo por reformers en uso (tarea 14). Se arregla en esta tarea, con el porqué en el mensaje del commit; si es de una prueba que depende de la hora (lo que cubre `pnpm test:e2e:hora`), se dice en el informe de la tarea con el nombre de la prueba.

- [ ] **Paso 9: Revisar los mensajes y commit**

```bash
git log --format=%B reservas-2..HEAD | grep -ci claude
```

Expected: `0`.

```bash
git add docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md
git commit -m "Panel: la spec 2A con los días abiertos, el horario por turno, los reformers, las clases aparte y volver a abrir, y sus dudas para las dueñas"
```

Expected: la rama queda con la batería, Postgres real, `tsc`, `lint`, `build` y el navegador en verde. Nada se une a `reservas-2` ni se sube sin el OK del usuario.

---

---


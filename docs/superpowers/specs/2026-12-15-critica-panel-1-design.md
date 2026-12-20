# Primera crítica del panel: lo dibujado (F1 a F9)

Fecha: 2026-12-15. Estado: **aprobada por el usuario el 2026-12-15**, con sus dos textos nuevos (secciones 5 y 8).

Esta spec dice qué hace el sistema en cada punto de la primera crítica del panel que pidió dibujo (F1 a F9): qué cambia en el servidor y en la base, quién puede hacerlo, qué pantalla lo enseña y dónde está su dibujo. **Medidas, textos y estados no se repiten aquí: los manda el dibujo aprobado** (sección 1). Si esta spec y el dibujo no dicen lo mismo, se detiene esa parte y se pregunta al usuario (regla de `CLAUDE.md`).

## 1. De dónde sale

- **Lo decidido:** `luma\research\diseno-ui-ux\critica-panel-2026-12-15\ELECCIONES-CRITICA-1.md` (luma-docs), secciones 1 y 3, y la sección 7 que esta sesión le suma (lo aprobado por texto el 2026-12-15). Manda ELECCIONES sobre los dibujos, y la vuelta 2 sobre la 1.
- **Clases, Ajustes, Inicio y Cuenta (F1 a F7 y F9):** artifact HgmVfhHmg8rhCDqxPpbV7y (slug `871fa56a-40e1-4abf-9de0-deb6e6281e44`). Se programa la **versión `1797336715-9b52`** (vuelta 2), que lleva encima la vuelta 1 (`1797333064-94f4`). En la carpeta del dibujo:
  - `DIBUJO-a.md` (F1, F2 y F4), `DIBUJO-b.md` (F3, F5, F7 y F9) y `DIBUJO-c.md` (vuelta 2: F1, F5 y F7). Cada uno con «Textos nuevos», «Medidas» y «Hojas de celular».
  - Los valores exactos, del CSS del prototipo: `fuente\c1-a.css`, `c1-b.css`, `c1-c.css` y `c1-base.css` (clases `c1a-`, `c1b-` y `c1c-`). Se arma con `node arma.cjs` (`C1_V=2` para la vuelta 2).
- **Correos (F8):** artifact ViUdFTgXgE5HRTMWeXgHHu, versión `1797328432-19f5`; `correos\DIBUJO-correos.md` (medidas, sección 3; textos, sección 4) y `correos\fuente\plantillas.js` (objeto `CORREOS`: asunto, vista previa y textos exactos de cada correo).
- **Lo que no entra:**
  - F6 (círculos de la ficha) y las barras de la lista de Alumnas: el usuario los dejó como están.
  - Las fallas de la sección 4 de ELECCIONES: van aparte; ya están en `reservas-2` salvo la de Safari.
  - El atajo «Cobrar» del Inicio: llega con la caja, en el 3.

## 2. Lo común

- **Hojas y ventanas** como siempre (`DESIGN_RULES.md` §6):
  - En celular, la hoja sube de abajo, con tope de 85 % y un renglón de apoyo como máximo.
  - En tableta y computadora, ventana al centro.
  - La ✕ o el «No…», según D-69. Mientras guarda, sin salida.
  - Las alturas medidas de cada hoja están en los «Hojas de celular» de cada dibujo.
- **Movimiento:** todo efecto se apaga con `prefers-reduced-motion`.
- **Responsivo:** cada pantalla se programa para los anchos que trae su dibujo (390, 600, 768, 1023, 1024, 1280 y 1440).
- **Cómo se revisa este bloque** (decidido por el usuario el 2026-12-15; vale para F1 a F9):
  - El usuario revisa a ojo. Sin fotos para aprobar, sin comparación de Fable y sin navegador local.
  - Sí corren `tsc`, `lint`, las pruebas rápidas de lo tocado (Vitest y `test:pg`) y la CI al subir la rama.
  - Hay migración y pantallas, así que antes de unir la CI de la rama tiene que salir en verde. La «Red» corre sola en GitHub; su lista se lee antes de unir, solo para ver que no cambió nada fuera de esta crítica.
  - Las pruebas de navegador que hoy prueban lo que cambia (textos, hojas, el atajo) se ponen al día. Se corren en la CI, no aquí.
- **Se une en el lote C3** («Cuándo se une cada cosa», `HOJA-DE-RUTA.md`): una rama, `reservas-critica-dibujo`, con `--ff-only` y con el OK del usuario.
- **El repo es público:** en el código, las pruebas y esta spec, los ejemplos van sin nombres reales de coaches ni precios.

## 3. La base: una migración, la 0029 (después de la 0027 de la contraseña y la 0028 de la crítica de la alumna)

Una sola migración para toda la rama, en la primera tanda; dos en la misma rama chocan en `drizzle\meta`. Se genera con `pnpm db:generate`.

| Tabla | Columna | Para qué |
|---|---|---|
| `class_session` | `abierta_sola_at timestamptz null` | La clase se abrió a las alumnas antes que su día (F1). Nulo: sigue la regla del día. |
| `class_session` | `abierta_sola_por text null`, FK a `user` (`set null`) | Quién la abrió, como `dia_abierto.por`. |
| `student_notification` | `datos jsonb null` | Los datos sueltos del aviso para su correo (F8, sección 11.3). Nulo en los avisos de antes y en los que no tienen correo. |

Nada más cambia en la base:
- F3: `schedule_slot` ya guarda la coach de cada hora.
- F5: `package_type.visible` ya es «se vende», y la FK `restrict` de `student_package` protege al eliminar.

## 4. F1 · Lo abierto y lo sin abrir en Clases

**Qué se ve** (dibujo: vuelta 1, grupos F1·1 a F1·4; vuelta 2, grupos 1 y 2):
- Lo que está sin abrir lleva «Sin abrir» en letra (tarjetas del día, siete días, cabeza del día en la semana); lo abierto, fondo blanco.
- Tocar una clase sin abrir abre «¿Abrir solo esta clase?», con ✕ y la liga «Ver la clase».

**Abrir una sola clase (nuevo).**
- `abrirClaseSola(db, actor, { classId }, now)` en `src/lib/booking/abrir-dias.ts`. Toma `candadoDeDias`, luego `candadoDelDia` de su fecha, y bloquea la clase.
- Rechaza si:
  - la clase está cancelada o ya empezó;
  - las alumnas ya ven su día (`veLaAlumna`);
  - ya estaba abierta sola. En ese caso responde «ya abierta» sin error, para que un doble toque no falle.
- Guarda `abierta_sola_at = now` y `abierta_sola_por = actor`.
- Permiso: el de abrir días, `puedeAbrir` (`clases.ver_todas` y `clases.abrir`).
- Al guardar, «Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.» No se le avisa a nadie.

**Lo que ve la alumna (aprobado por el usuario el 2026-12-15).**
- La clase se puede reservar si **su día** se ve o si **la clase** se abrió sola.
- Se agrega `claseVisible(clase, today, rules, abiertos)` = `veLaAlumna(fecha, …) || clase.abiertaSolaAt != null`, en `decide.ts`, junto a `veLaAlumna`.
- `bookingWindow` pasa a recibir la clase, o su `abiertaSolaAt`.
- **Hay que revisar cada lugar que hoy decide por el día** y que hable de una clase concreta: `src/lib/alumna/clase.ts`, `horario.ts`, `mis-clases.ts`, `espera.ts`, `cambiar-clase.ts`, `src/lib/booking/book.ts`, `offers.ts`, `clock.ts`, `horario-cambio.ts` y `src/lib/panel/alumnas/ficha.ts`. Lo que habla del día entero (abrir días, «Abrir ya», el horario de siempre) sigue por día.
- En el horario de la alumna, un día que no ve pero trae una clase abierta sola aparece **solo con esa clase**, con las piezas de siempre. Sin pantalla nueva.

**Cerrar esa clase, sin alumnas (vuelta 2, elegido «tocándola, igual que se abrió»).**
- Tocar una clase abierta sola cuyo día sigue sin abrir abre «¿Cerrar esta clase?», con ✕. Al cerrar, vuelve a «Sin abrir».
- `cerrarClaseSola(db, actor, { classId }, now)`, con los mismos candados que abrir. Se puede si:
  - la clase no ha empezado y su día sigue sin abrir;
  - no tiene reservas en pie (`reservada`, `tomada` o `falta`);
  - no tiene nadie activo en la lista de espera (`esperando` u `ofrecida`).
- Las reservas canceladas y la espera vencida o retirada **no cuentan** (aprobado por texto el 2026-12-15: «la misma regla que al cancelar una clase»).
- Guarda `abierta_sola_at = null`. Permiso: `puedeAbrir`.
- Si alguien reservó mientras tanto, el error es «Alguien acaba de reservar: ya no se puede cerrar.» y el botón pasa a «Ver la clase».
- La pantalla sabe de antes si se puede cerrar: la lectura del día y de la semana trae `abiertaSola` y `cerrable` por clase.

**Con alumnas en pie.** El toque entra a la clase, como hoy, y se usa «Cancelar la clase» (`cancelarClaseAction`), sin cambios (vuelta 2, punto 4). No hay hoja nueva: el usuario lo confirmó el 2026-12-15 al ver que esa función ya existe.

**Cuando se abre su día.**
- «Abrir ya» (un día o la semana) y `deshacerSemana` no leen ni cambian `abierta_sola_at`.
- Con el día abierto, la clase es como las demás: ya no ofrece «¿Cerrar esta clase?».
- Si un «Deshacer» de la semana vuelve a cerrar el día, la clase que se abrió sola antes sigue abierta sola.

**«Abrir ya» un día (vuelta 2).**
- La hoja lleva la pista «Solo el jueves 17» / «Desde el miércoles 16». Abre en «Solo», y el botón dice qué se abre («Abrir el jueves 17» / «Abrir los dos días»).
- Manda `conIntermedios: false` con «Solo» y `true` con «Desde». `abrirDia` ya lo acepta; hoy `guardar-abrir-ya.ts:35` manda siempre `true`.
- La pista no sale si no hay días sin abrir antes. Hasta tres días se nombran; con más, «Del mié 16 al mar 22». El domingo cerrado no cuenta.
- Sin «no se puede volver a cerrar»: el día se cierra con «Cerrar este día», como hoy.

## 5. F2 · Agregar desde la semana

**Qué se ve** (dibujo: vuelta 1, grupos F2·1 y F2·2):
- En la semana de computadora, un renglón «Agregar» al pie de cada día que no ha pasado (elegido).
- Si el domingo no sale en la semana, una liga arriba: «Agregar el domingo 13», con su fecha (elegido).
- Ambos abren la hoja «Agregar una clase» de siempre, con la pista «Solo esta semana» / «Todos los lunes» (el día que toque: «Todos los domingos»).
- La hoja pierde su ícono de arriba, «Es solo esta vez…» y «Mejor no».
- Un solo renglón de apoyo, en este orden: error, choque, coach sin cuenta, nada.

**«Solo esta semana».** Igual que hoy: `abrirClase` crea una clase extra y «Listo» trae su «Deshacer» (`deshacerClaseExtra`, sin cambios).

**«Todos los lunes» (nuevo; aprobado: entra al horario de siempre de Ajustes).**
- `agregarAlHorario(db, actor, { date, time, coachId, durationMinutes? }, now)`, en una sola transacción, con los candados de guardar el horario y de agregar una clase.
- Permiso: `puedeAbrir` **y** `horario.editar`. Sin `horario.editar` la pista no sale y la clase es solo de esa vez (aprobado por texto el 2026-12-15).
- El turno sale de la hora (corte de las 14:00, `turno.ts`).
- **Desde cuándo:** la primera fecha de ese día de la semana que las alumnas aún no ven, contando desde `date` (`revisarDesde`).
- **Qué se escribe:** se suma la hora, con su coach, a la versión del turno vigente en esa fecha **y a cada versión posterior del mismo día y turno**. No se borra ningún cambio ya programado (a diferencia de guardar desde Ajustes, que borra las posteriores).
  - Si en alguna de esas versiones la hora se encima con otra, no se guarda nada: «Ese turno ya cambia más adelante: agrégala desde Ajustes.» (aprobado con esta spec el 2026-12-15; no está en el dibujo).
- **La fecha tocada:**
  - Si es la fecha «desde», la clase se crea al aplicar la versión, como en Ajustes (`aplicarTurno`).
  - Si las alumnas ya ven esa fecha, se crea como clase extra (`abrirClase`) y la versión empieza en la siguiente.
- **Choques:** las fechas ya armadas que tengan una clase a esa hora se quedan como están (lo hecho a mano no se toca, como hoy).
  - Con una fecha: «El lunes 28 ya hay clase a esa hora: se queda como está.»
  - Con dos o más: «El lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.» (aprobado por texto el 2026-12-15).
  - Para decirlo antes de guardar, la vista previa de la hoja revisa esas fechas.
- **Listo:** «Listo. Hay clase todos los lunes a las 11:00 AM con <coach>.», con «Deshacer».
- **Deshacer:**
  - Regresa cada versión que se tocó a como estaba y la vuelve a aplicar con la lógica de guardar el horario.
  - Quita la clase de la fecha tocada con la regla de `deshacerClaseExtra`.
  - Si alguna de esas clases ya tiene una reserva o alguien en espera, no se deshace nada y sale el error de hoy («Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.»).
- **El domingo:** «Todos los domingos» abre los domingos en el horario de siempre. Es lo mismo que «Abrir los domingos» en Ajustes (F3).

## 6. F3 · El horario de siempre

**Qué se ve** (dibujo: vuelta 1, grupos F3·1 y F3·2):
- **La semana:** siete columnas; el domingo cerrado va más angosto, con «Cerrado» y «Abrir los domingos». Cada coach del turno, en su renglón.
- **La hoja del turno:** «Quién y a qué horas», un renglón por coach con sus horas (elegido), «Agregar» y «Las horas de <coach>».
  - Con cuatro coaches: «Son cuatro, lo más que caben en un turno.»
  - Ya no lleva el renglón «Hoy: …».

**Una coach por hora, hasta cuatro por turno** (aprobado: una sola coach por hora).
- La entrada de guardar y de la vista previa (`turnoSchema`, `ajustes/actions.ts:30-42`) cambia `coachId` + `horas` por `horas: [{ hora, coachId }]`.
- `revisarEntrada` (`lib/equipo/horario.ts:157-199`) revisa:
  - que cada coach sea instructora activa;
  - que no se repita ninguna hora;
  - que no se enciman las horas con su duración;
  - que no haya más de cuatro coaches distintas.
- `guardarHorario` escribe la coach de cada hora (hoy pone la misma en todas, `:317` y `:334`).
- Hay que buscar quién más supone una coach por turno y ponerlo al día: `ajustes/horario/logica.ts:43-44`, la tarjeta de la semana y la vista previa. Lo que lee `schedule_slot` hora por hora (el reloj, `horasPara`) ya funciona.
- «Ya tiene alumnas», la fecha «desde» y «Listo. El miércoles en la mañana cambia desde el 16.» siguen como hoy.

**El domingo.**
- Sale siempre en Ajustes, cerrado de entrada (hoy, `diasVisibles` lo esconde si no tiene horas).
- «Abrir los domingos» deja el domingo abierto con sus turnos vacíos, como el dibujo (manda sobre lo que decía aquí antes: «abre la hoja del turno»). Un domingo abierto no se guarda hasta que tiene su primer turno.
- Para cerrarlo se quitan sus turnos con la hoja de siempre. No hace falta ningún dato nuevo.

## 7. F4 · El margen de computadora

**Qué se ve** (dibujo: vuelta 1, grupos F4·1 y F4·2; elegido «tope 1280»):
- Un solo ancho para todo el panel en computadora: relleno a cada lado de `max(40px, (100% - 1280px) / 2)`, igual que Ajustes hoy.
- Con dos columnas (Mi perfil, una clase abierta, una ficha), el tope cuenta las dos juntas: 1360 con sus rellenos.
- El buscador y la campana no se mueven.

**Cómo.**
- Una pieza compartida del kit (`src/components/kit/`) para el ancho de página. Hoy no existe: cada pantalla pone su `max-w`.
- Combina con `ConLado`: su columna lateral queda dentro del tope de 1360.
- La usan Inicio, Clases (día y semana), Alumnas, Mi perfil, Cuentas (hoy `max-w-6xl`, 1152) y Ajustes, que hoy lo escribe a mano.
- Cuenta se queda en 960. Avisos, en su ancho de hoy.

**Mañana y tarde en el día (elegido: título con sol o luna).**
- La vista de día de computadora lleva los títulos «Mañana» y «Tarde», como celular y tableta (hoy se ocultan desde `lg`, `vista-dia.tsx:260`), con sol y luna de Lucide (18, trazo 1.8, tierra).
- Desde 1100 de contenido, cuatro tarjetas por renglón.

## 8. F5 · Paquetes

**Qué se ve** (dibujo: vuelta 1, grupos F5·2 y F5·3; vuelta 2, grupo 3, que manda sobre las pestañas):
- **La lista, sin pestañas:** los que se venden arriba y, debajo de todo, «Ya no se venden» con su número. Es desplegable, siempre cerrada al abrir, y no sale si está vacía.
- En la hoja del paquete:
  - «Dejar de vender», con su pregunta («4 alumnas lo usan hasta que venza.»);
  - en uno que ya no se vende, «Volver a vender»;
  - «Eliminar» si nunca se vendió.
- «4 lo tienen», «1 lo tiene», «Nadie lo tiene».

**El servidor** (`src/lib/equipo/paquetes.ts`; permiso `paquetes.editar`, sin cambios).
- **La lectura de la lista** trae, por paquete, `seVende` (`visible`), cuántas alumnas lo tienen (como hoy) y `seVendio`: si existe algún `student_package` de ese tipo, en cualquier estado.
- **Dejar de vender:** `visible = false` (hoy `ponerALaVenta`). Lo que ya tienen las alumnas sigue hasta que vence.
- **Volver a vender:** guarda los cambios de la hoja y `visible = true` en un solo paso, en la misma acción que guardar el paquete.
- **Eliminar (nuevo):** `eliminarPaquete(db, actor, { id })`.
  - En una transacción, bloquea el paquete y revisa que nunca se haya vendido y que no sea la clase muestra (`is_trial`). Borra la fila; la FK `restrict` es el respaldo.
  - Si se vendió mientras tanto, la pregunta enseña en su renglón de error «Alguien acaba de comprarlo: ya no se puede eliminar.» y deja de ofrecer «Eliminar» (aprobado con esta spec el 2026-12-15; el dibujo solo trae el error de internet).
  - Si era el recomendado, ya no queda recomendado.
- **La web:** eliminar, dejar de vender y volver a vender disparan la reconstrucción, igual que editar un paquete.
- **La clase muestra** nunca lleva «Eliminar».

## 9. F7 · Cerrar sesión en Cuenta

**Qué se ve** (dibujo: vuelta 1, F7; vuelta 2, grupo 4):
- «Cerrar sesión» y «Cerrar en todos mis dispositivos» como dos botones iguales, lado a lado.
- Texto corto, «Cerrar en todos», en celular y a 600 (el lector de pantalla oye la frase completa).
- Centrados en tableta y computadora (172 de ancho en computadora y 268 en tableta). Con letra grande crecen, igualados al más largo.
- La pregunta «¿Cerrar en todos tus dispositivos?» y su error siguen como hoy.

**Dónde:** solo `src/app/panel/cuenta/sessions-card.tsx` y `account-actions.tsx`. «Cerrar sesión» en la hoja «Más» del celular no cambia. Sin servidor.

## 10. F9 · «Cancelar» desde el Inicio

**Qué se ve** (dibujo: vuelta 1, grupos F9·1 y F9·2; elegido el nombre corto):
- El atajo de «Hacer algo» se llama «Cancelar». Al tocarlo, sin salir del Inicio:
  1. «¿Qué clase?»: el día con sus flechas, como `ElegirDia` al reservar.
  2. «¿A quién le cancelas?»: las alumnas de esa clase y, aparte, «Cancelar toda la clase».
  3. Las dos preguntas de Clases, que ya existen («¿Cancelar la reserva de…?», a tiempo o tarde con su motivo, y «¿Cancelar esta clase?» con su mensaje), con el boleto de la clase (hora y coach) en la de la reserva.
- Al terminar se queda en el Inicio, ya con el cambio.
- Estados: «Hoy ya no quedan clases», «Busca en otro día con la flecha.», «Cargando las clases…», «No pudimos cargar las clases», «Nadie ha reservado».

**Quién lo ve (aprobado).**
- Quien tiene `clases.cancelar` o `reservas.alumnas`; así también Recepción. La coach no lo tiene.
- «Cancelar toda la clase» pide `clases.cancelar`; cancelar tarde y regresar la clase, `clases.devolver`, como en Clases.
- Recepción solo ve las clases con alumnas.
- Hoy la regla está en `app/panel/inicio/circulos.ts:46` y sale solo con `clases.cancelar`. El resto de los atajos de Recepción, como el dibujo.

**El servidor: nada nuevo.**
- Lee con `diaAction(date)` (`diaParaEquipo`), solo las clases que aún no empiezan.
- Cancela con `cancelarPorAlumnaAction`, `cancelarTardeYRegresarAction` y `cancelarClaseAction`, que ya revisan sus permisos.
- Las hojas de cancelar de Clases (`guardar-cancelacion.ts` y `hoja-cancelar-clase.tsx`) se reusan; no se copian.

## 11. F8 · Correos

**Lo elegido** (ELECCIONES, «F8 · Correos»): plantilla **El boleto**, **con foto de la coach** y **sin despedida**. Se quedan 11 y 11 ya no se envían.

### 11.1 Los que ya no se envían

- **Avisos a la alumna (8 a 16):** en `CHANNELS` (`src/lib/avisos/canales.ts`) pasan a `email: 'no'` estos: `coach_cambiada`, `lugar_liberado`, `lugar_para_todas`, `lugar_cambiado`, `espera_movida`, `pausa_aceptada`, `pausa_no_aceptada`, `paquete_vence` y `pocas_clases`.
  - El aviso de la app y el del celular siguen igual. Solo se quita el correo, también el de respaldo.
- **21, «Una coach propone un cambio»:** se quita el envío en `src/lib/team/requests.ts:176`. La solicitud sigue en el panel.
- **22, «El botón Publicar deja de funcionar pronto»:** se quita el envío en `src/lib/maintenance/run.ts` (`checkToken`). Se sigue guardando cuándo vence la llave (`github.token_vence`). El usuario confirmó el 2026-12-15 que deja de enviarse, sabiendo que solo le llegaba a él.
- Se borran sus plantillas (`requestEmail`, `tokenEmail`) y sus pruebas.

### 11.2 Los que se quedan y su plantilla

| # | Correo | Plantilla | Hoy |
|---|---|---|---|
| 1 | Código para entrar | código | `codeEmail` |
| 2 | Código para cambiar su correo | código | `emailChangeCodeEmail` |
| 3 | Cambió tu correo (alumna) | cuenta | `emailChangedEmail` (`app`) |
| 4 | Recordatorio | clase | `noticeEmail` (`recordatorio`) |
| 5 | La clase cambió de hora | cambio | `noticeEmail` (`clase_movida`) |
| 6 | Cancelamos tu clase (y la que ya había cancelado tarde) | cambio | `noticeEmail` (`clase_cancelada`) |
| 7 | Cancelamos tu reserva (sus dos versiones) | cambio | `noticeEmail` (`reserva_cancelada`) |
| 17 | Invitación al equipo | cuenta | `accountEmail` |
| 18 | Contraseña nueva | cuenta | `accountEmail` |
| 19 | Confirma tu correo | cuenta | `emailChangeEmail` |
| 20 | Cambió tu correo (equipo) | cuenta | `emailChangedEmail` (`panel`) |

- Son cuatro plantillas de El boleto (código, cuenta, clase y cambio), cada una con su versión en texto simple. La de paquete no se programa: sus correos ya no se envían.
- Se arman con strings, como hoy (`src/lib/email/layout.ts`, `renderEmail`). El boleto reemplaza a «La diéresis».
- Medidas, colores (claro y oscuro), textos, asuntos y vistas previas: `DIBUJO-correos.md`, secciones 3 y 4, y `fuente\plantillas.js`.
- También entran los casos que no se dibujaron y llevan la misma plantilla (sección 4 de ese archivo): cancelada tarde, ilimitado, clase devuelta, y «mañana» u «hoy» solo si lo son al mandarlo.
- **El pie:** WhatsApp, la dirección que abre el mapa, Instagram y la web. Todo sale de los datos del estudio, editables en el admin (`loadEmailFooter`).
  - En los avisos, «Apaga estos correos en Tu cuenta › Avisos».
  - WhatsApp no sale si el botón ya lleva a WhatsApp.
- **Si la alumna apaga los correos,** tampoco le llegan el 5, el 6 y el 7, como hoy.

### 11.3 Los datos de cada aviso

Hoy el aviso guarda solo su título y su cuerpo ya armados, y `noticeEmail` no tiene de dónde sacar la hora, la coach ni lo de antes.

- **Al crear el aviso,** quien lo crea llena `student_notification.datos` (migración 0029) con una foto del momento, con versión. Solo para los cuatro que tienen correo:

| Aviso | Dónde se crea | Datos |
|---|---|---|
| Recordatorio | `clock.ts:280` | inicio, coach (nombre e id de su foto), reformer |
| Clase movida | `class-move.ts:166` | inicio nuevo y el de antes, coach, reformer |
| Clase cancelada | `class-cancel.ts:141` y `:149` | inicio, coach, si fue la cancelada tarde (y se le devolvió la clase), mensaje del estudio |
| Reserva cancelada | `cancel.ts:126` y `reformer-fuera.ts:148` | inicio, coach, si fue tarde, si su paquete es ilimitado, cuál de las dos versiones |

- **Al mandar el correo,** `entrega.ts` arma la plantilla con `datos`. «Mañana» y «hoy» se calculan a la hora de enviarlo.
  - Un aviso sin `datos` (creado antes del despliegue) sale con una versión sencilla de la plantilla «cambio», con su título y su cuerpo.
- **El título, el asunto y la vista previa** del correo son propios: salen de la plantilla, no del título de la campana.

### 11.4 La foto de la coach

- Los correos necesitan un JPG cuadrado de 160 × 160 en una dirección pública y fija. Las fotos de hoy son WebP y Outlook de escritorio no las abre.
- **Una ruta pública,** `/correo/coach/<photoId>.jpg`:
  - Lee la foto chica de la coach (`team_member.photo_id`) del almacenamiento (R2, o disco en local).
  - La recorta cuadrada por arriba, donde va la cara (es retrato 3:4), y la devuelve en JPG con sharp.
  - Responde con `Cache-Control: public, max-age=31536000, immutable`: el id de la foto cambia si cambia la foto.
  - Así no hay que convertir las fotos que ya existen.
  - La ruta no pide sesión. Hay que revisar el `proxy` y los hosts, como en `/fotos`.
- **Sin foto,** o con las imágenes apagadas: el círculo arena con las iniciales.

### 11.5 Junto con `reservas-acceso`

La rama `reservas-acceso` (contraseña de la alumna, plan escrito y sin programar) puede tocar los correos de la alumna. La que se una segunda pasa sus correos a El boleto (plantilla «código» o «cuenta»).

## 12. Permisos

No hay permisos nuevos. Cambia quién ve qué:

| Qué | Pide |
|---|---|
| Abrir o cerrar una clase sola | `clases.ver_todas` + `clases.abrir` |
| «Todos los lunes» al agregar | lo anterior + `horario.editar` |
| Atajo «Cancelar» del Inicio | `clases.cancelar` **o** `reservas.alumnas` |
| «Cancelar toda la clase» en ese atajo | `clases.cancelar` |
| Eliminar, dejar de vender y volver a vender un paquete | `paquetes.editar` |

Se anota en la memoria de permisos (`luma-permisos`) al cerrar el bloque.

## 13. Pruebas

- **Postgres real (`test:pg`):**
  - abrir y cerrar una clase sola, con una reserva que llega a la vez (el candado);
  - que «Abrir ya» y `deshacerSemana` no la tocan;
  - que la alumna la ve y la reserva, y no ve las demás de ese día;
  - «Todos los lunes»: con versiones posteriores, con choques en una y dos fechas, y su «Deshacer»;
  - el horario con cuatro coaches y una hora repetida;
  - eliminar un paquete que se vende a la vez.
- **Vitest:**
  - `claseVisible`, `bookingWindow` y la regla de cerrable;
  - la entrada nueva del horario;
  - `seVendio`;
  - `CHANNELS` (los nueve en `no`);
  - las cuatro plantillas en claro y en texto simple, con y sin `datos`, con letra de 16 o más;
  - la ruta de la foto (JPG de 160, caché, sin foto);
  - el atajo según el permiso.
- **Navegador, en la CI:** se ponen al día las pruebas que hoy esperan lo que cambia: los textos de «Agregar una clase» y «Abrir ya», el interruptor «Se vende», la hoja del turno, el atajo «Cancelar clase» y su enlace, y los dos botones de Cuenta. Las capturas nuevas de la Red las revisa el usuario a ojo.

## 14. Qué va a la vez (para el plan)

1. **Primero, sola** (cuando A1 y C2 estén en `reservas-2`): la migración 0029 y `claseVisible` y `bookingWindow`, porque F1 lo lee todo.
2. **Luego, cuatro líneas a la vez** (no comparten archivos):
   - **Clases:** F1 y F2, en `clases\`, `abrir-dias.ts`, `clase-extra.ts` y `semana.ts`. F2 escribe el horario, así que su parte de servidor va después de la de F3.
   - **Ajustes:** F3 (horario) y F5 (paquetes).
   - **Inicio y Cuenta:** F9 y F7.
   - **Correos:** F8.
3. **Al final:** F4 (el margen), que toca el armazón de las mismas pantallas, y la puesta al día de las pruebas de navegador.

Hasta tres agentes de código a la vez (regla de `CLAUDE.md`).

# Reservas 2A: la app de la alumna y las reglas

Fecha: 2026-11-25. Estado: diseño aprobado por el usuario en cinco partes. Es la primera de las dos specs del sub-proyecto 2 (`HOJA-DE-RUTA.md`); la 2B (el panel del equipo) se escribe cuando se cierre su diseño.

Cambiada el 2026-12-01 con la línea de la web: la lista de cambios y las respuestas del usuario están en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\CAMBIOS-SPEC-2A.md` y `ELECCIONES-V7.md`. Cambiada otra vez el mismo día con el servidor del 2f-cuenta: las siete correcciones de su plan (`docs/superpowers/plans/2026-12-01-reservas-2f-cuenta.md`, «Correcciones para la spec 2A»). Cambiada el 2026-12-02 con dos decisiones del usuario de la cuarta vuelta de Fable (`research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-4.md`): el menú de computadora y la tarjeta «LÜMA en tu celular» con QR. Cambiada otra vez el 2026-12-02 con las pantallas del paquete 2c, cerradas ese día (`research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2C.md`, artifact Qfe894A7UzRmeU1fLYapUW, versión 3): Paquetes, «Ver movimientos», «Congelar», quitar la pausa, lugar tomado, el botón apagado, la clase que ya no se puede reservar y lo que el horario resolvió sin dibujo.

Cambiada el 2026-12-04 con las pantallas del paquete 2d dibujadas (`research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2D.md`, sección H de `CORRECCIONES-CODIGO.md` y D-27; artifact PdoU52us1aAYHz8tmC9cJP, versión 5): una sola pausa por paquete, los paquetes en fila, «Congelar» y «Quitar la pausa» en Mis clases, el ajuste del Ilimitado al cancelar tarde, sin «Renovar» y los textos nuevos de Mis clases, cancelar, cambiar de clase, Tu camino, la meta y congelar. Con la revisión del plan (mismo día), el usuario decidió además que cambiar de clase ya no exige el mismo paquete (regla 5), el estado «Pausa aceptada» para una pausa que todavía no empieza y el texto de Congelar cuando quitó la pausa antes de que empezara (sección 5). **Ojo al unir con el 2c:** el 2c cambió esta spec en su rama (Paquetes con «Congelar» en el pie del boleto, y «Quitar la pausa» devolviendo los días a sus 15); lo de aquí manda sobre eso.

## De dónde sale

- **La fuente visual y de textos es la línea de la web**, cerrada en tres artifacts. Fuente de los tres en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\` (`pantallas.js` y `linea.css`; cómo se arman, en su `LEEME.md`):
  - **Celular, la línea:** artifact WAqhytWRXdAYhPBUuapPiq, versión 11 (`index.html`, taller `taller.js`, «Mi línea de celular, cerrada»).
  - **Celular, la primera vez:** artifact 96FYUUwqcbBpmSGNHifQUf, versión 6 (`celular-2.html`).
  - **Computadora:** artifact SQ1EewskWa6habf3MVkDzc, versión 7 (`compu.html`), con las dos elecciones de `ELECCIONES-V7.md`. Cerrada el 2026-12-01.
- Cada pantalla de esta spec lleva el nombre de su renglón en esos artifacts. Los renglones de computadora son `PASOS` en `taller-compu.js` (17, en tres grupos).
- **Las pantallas que no se redibujaron** (lugar tomado, cambiar de clase, cancelar, Tu camino, meta, congelar, Tu cuenta, Tus avisos, Mis datos, Tu salud, Elegir qué me avisan, Políticas e instalar; Escríbenos ya se redibujó: `esc3` y `esc3pc`, 2026-12-02) conservan su contenido, sus textos y su flujo de los prototipos del 24 de noviembre, que siguen como referencia:
  - computadora: artifact JhGWtRj7PAvb3YTYDv1aWu, versión 19, fuente en `research\diseno-ui-ux\reservas-compu-cuenta\app\`;
  - celular: artifact JCGEyViJmBNDFbNRTPL73B, versión 6, fuente en `research\diseno-ui-ux\reservas-celular-desde-compu\cel2\` (capa `c11.js`); nombres en `research\diseno-ui-ux\reservas-celular-desde-compu\herramientas\pantallas.cjs`, grupos `cel2` y `app`.
- **Esas pantallas se redibujan con Fable antes de programarlas, en dos pasadas** (decidido por el usuario el 2026-12-01): primero las que comparten varios sub-proyectos, con el lugar de lo del 3 y el 4 ya puesto; después, las de cada paquete. Lo pendiente está en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`.
- Lo acordado antes de escribirla: `research\diseno-ui-ux\reservas-spec-2a-acuerdos-2026-11-25.md`.
- Si el código y el diseño no coinciden, se ajusta el código, salvo por accesibilidad o por lo que esta spec dice distinto; esas diferencias se anotan en el commit.

## Decisiones del usuario

| Tema | Decisión |
|---|---|
| Lista de espera | Completa en el 2: oferta con reloj y aviso. El WhatsApp queda en el 4. |
| Specs | Dos: 2A la alumna y las reglas (esta); 2B el equipo, después de diseñar su panel. |
| Orden | Se programa la alumna mientras se diseña el panel. Hasta la 2B, los datos reales se cargan por script. |
| Pantallas del 3 y del 4 | Se programan en su sub-proyecto: pagar en línea, comprar en Paquetes, Pagos y recibos, tarjeta de regalo, Mi lugar de siempre, invitada, Invita a una amiga, promoción y WhatsApp. |
| Direcciones | Un solo sistema y un solo servicio de Railway, en dos direcciones: `app.lumapilates.mx` (panel) y `reservas.lumapilates.mx` (alumna). |
| Cuentas | Segunda instancia de Better Auth, con tablas propias para las alumnas. |
| Entrega | Nadie usa la app mientras se construye: se programa la versión final, sin estados de transición. |
| Forma de trabajo | Seis paquetes (2a a 2f), un plan y una rama cada uno. |
| Lo visual (2026-11-28) | La app lleva la línea de la web: sus piezas y sus efectos, con cambios pequeños. Tierra solo de acento. |
| Entrar | Con código por correo o con Google; sin contraseña. Sin Bienvenida: de la web se llega al horario y Entrar va encima. |
| La primera vez (2026-11-30) | Un paso a paso: Tus datos, Tu plan y pago (3), y al final Conócete. |
| Sin clases | Con cuenta y sin clases no se le obliga a comprar: un aviso amigable a quien se le acabaron, una vez cada vez que se le acaban (decidido el 2026-12-01). Quien nunca ha tenido paquete llega directo a Elegir lugar con el botón apagado. |
| Celular y computadora | En Entrar, el código, Tus datos y Conócete se usa lo de computadora en los dos anchos. Las demás diferencias se quedan como se cerraron (sección 5). |
| La cuenta (2026-12-01) | Se pasaron a esta spec, con el servidor del 2f-cuenta, las siete correcciones de su plan: los textos legales con el permiso de salud y sus versiones, sin volver a pedirlos; Términos y privacidad sin cuenta; Escríbenos; el aviso al correo de antes y el tope por alumna al cambiar el correo; sin QR en computadora (cambió el 2026-12-02: renglón de abajo). |
| Menú de computadora y QR (2026-12-02) | El menú de computadora lleva las mismas cuatro del celular: Reservar, Mis clases, Paquetes y Cuenta. «Cuenta» abre la página Tu cuenta, y ahí va «Cerrar sesión». La tarjeta «LÜMA en tu celular», con QR, sí va en Tu cuenta de computadora. |
| Paquetes y la pausa (2026-12-02) | Paquetes enseña tu paquete en un boleto con «Ver movimientos» en su pie (desde el 2026-12-04, H3: «Congelar» y «Quitar la pausa» viven en Mis clases; el boleto dice el estado de la pausa en palabras y lleva ahí), y abajo lo que vende el estudio. «Ver movimientos» es pantalla nueva. **La alumna quita su pausa cuando quiera, sin pasar por el estudio**; solo pedir congelar necesita que el equipo acepte. |
| Lo que ya no se puede reservar (2026-12-02) | La clase llena abre la lista de espera, no una pantalla de «está llena». La clase que el estudio cancela desaparece del horario. Si le ganan el lugar, nada se cierra: el salón se pone al día en su lugar. |
| Mis clases dibujada (2026-12-04) | **Una sola pausa por paquete**, de hasta 15 días; quitarla antes de tiempo cuenta como usada. **Los paquetes van en fila:** el segundo empieza cuando se acaba el primero y sus días cuentan desde entonces. «Congelar», «Quitar la pausa» y los estados de la pausa viven en Mis clases; Paquetes solo dice el estado en palabras y lleva ahí. Con Ilimitado, cancelar tarde gasta la clase del día: es un ajuste que arranca encendido. Sin «Renovar». |

## 1. Alcance

### Entra funcionando

- **Entrar y crear cuenta.** Sin Bienvenida: de la web se llega directo al horario y Entrar es una hoja que sube (celular) o una ventana (computadora) encima de él. Con Google o con un código por correo; sin contraseña. La primera vez es un paso a paso que termina en **Conócete** (lo de salud, con permiso fechado), y se pide una sola vez.
- **Horario.** Sin cuenta, con el estudio, el horario por semana y abajo los precios. Con cuenta: por día y por semana en los dos anchos (sin mosaico), filtro de coach, todo lo que ya se puede reservar: de hoy a hoy + `abreDias`, más los días que el estudio abrió antes (regla 3) (con 7, de martes 1 a martes 8; decidido el 2026-12-01).
- **Reservar.** Reformer sugerido, reserva hecha, Ilimitado con una clase por día. Sin clases: a quien se le acabaron (tuvo paquete), un aviso amigable al centro, **una vez cada vez que se le acaban**, con «Ver paquetes» y «Ahora no»; las siguientes veces, y a quien nunca ha tenido paquete, llega a «Elegir lugar» con el botón apagado y «Ver paquetes».
- **Mis clases.** Las próximas, cambiar de lugar o de clase, cancelar. Lo pasado son las clases tomadas, en Tu camino (plan del 2d, lectura 5).
- **Tu camino.** Tablero, metas y celebración.
- **Congelar.** Desde Mis clases: solicitud con calendario, retirarla mientras está en revisión, sus estados y quitar la pausa cuando quiera. Una sola pausa por paquete (2026-12-04).
- **Lista de espera completa.** Anotarse, oferta de 30 minutos, tomar el lugar o pasarlo.
- **Avisos.** Campana y Tus avisos; por correo y en la app; se apagan por tipo. «¿Te recordamos tu clase?» sale tras la primera reserva en los dos anchos.
- **Cuenta.** Menú, Mis datos, Escríbenos, Políticas e instalar. La página «Pon LÜMA en tu inicio» es solo de celular. En computadora, Tu cuenta lleva la tarjeta «LÜMA en tu celular» con un QR que abre LÜMA en su celular (decidido por el usuario el 2026-12-02; antes, el 2026-12-01, no había QR).
- **App instalable**, con avisos en el celular.
- **Paquetes.** Tu paquete en un boleto, con «Ver movimientos» (el estado de la pausa, en un renglón que lleva a Mis clases: H3); abajo, los paquetes que vende el estudio con su precio, sin comprar. La clase muestra solo se le enseña a quien no ha tomado clase.
- **Datos reales por script:** coaches (ya están en el sistema), horario de clases, reformers, tipos de paquete y reglas.

### No entra

- Todo lo que hace el equipo desde su panel (2B): pasar lista, aceptar pausas, cancelar o mover una clase, vender o ajustar paquetes, editar horario, paquetes, reformers y reglas. Las reglas del servidor ya quedan hechas en la 2A; la 2B les pone pantalla.
- Cobrar (3) y lo del 4. Ver «Lo que el prototipo enseña y llega después».
- Traer alumnas, saldos e historial de Acuity. Se decide en la entrega.
- Borrar la cuenta desde la app. Se pide por Escríbenos.
- «A mi calendario» (el archivo `.ics`) y «Cómo llegar»: ya no salen en ninguna pantalla cerrada.

### Lo que el diseño enseña y llega después

Estas piezas están dibujadas dentro de pantallas que sí entran. En la 2A no se pintan; su sub-proyecto las agrega en el lugar que ya tienen en el diseño. No se pone ningún texto de «próximamente».

| Pieza | Dónde sale en el diseño | Llega en |
|---|---|---|
| «Tu plan y pago» dentro del paso a paso de la primera vez: Elige tu plan, Pago y Pago listo | Renglones 5, 6 y 8 de computadora; 96FYU… | 3 |
| Elige tu paquete y «Comprar otro igual» (desde Sin clases) | Renglones 15 a 17 de computadora; 96FYU… | 3 |
| Precios del horario sin cuenta que se tocan y llevan a elegir plan | Renglón 1 de computadora | 3 |
| Las tarjetas «Comprar paquete» y «Regalar clases» de la columna derecha | Renglones 9 y 10 de computadora | 3 |
| «Pagos y recibos» en el menú de computadora | Renglones 9 a 14 de computadora | 3 |
| Botones «Comprar» y la hoja de pago | `paquetes`, `pagar`, `pago-*` | 3 |
| «Para alguien más · Tarjeta de regalo» | `paquetes`, `cuenta`, `regalo9*`, `regalo*` | 3 |
| «Pagos y recibos» | `cuenta`, `pagos9`, `recibo9`, `factura9`, `pagos`, `factura` | 3 |
| «Tus recibos» en «Quizá ya está aquí» | `escribe-tema`, `ayuda` | 3 |
| «Mi lugar de siempre» | `cuenta`, `lugarB`, `clase7-siempre`, `lugar` | 4 |
| «Invita a una amiga» | `cuenta`, `listo`, `hecha`, `meta9`, `meta`, `amiga9`, `inv10`, `amiga` | 4 |
| Reservar sin cuenta y llevar invitada | `invitada`, `clase7-dos` | 4 |
| Canal «WhatsApp» y «Novedades del estudio» | `avisos9`, `avisos` | 4 |

El menú de la cuenta se arma desde una sola lista; cada sub-proyecto agrega su renglón a esa lista. El paso a paso de la primera vez también (sección 2).

## 2. Arquitectura

### Dos direcciones, un sistema

- La dirección de la alumna llega en la variable `ALUMNA_HOST` (`reservas.lumapilates.mx`; en local, `reservas.localhost:3000`). Cualquier otra dirección es el panel.
- Las páginas de la alumna viven en `src/app/alumna/`. `src/proxy.ts` las sirve sin ese prefijo cuando la petición llega por la dirección de la alumna: `/mis-clases` muestra `src/app/alumna/mis-clases`.
- Lo de un lado da 404 en el otro:
  - Por la dirección de la alumna no existen `/panel`, las páginas de entrar del equipo ni sus `/api`.
  - Por la del panel no existen las páginas de la alumna ni `/api/alumna`.
  - `/alumna/...` escrito a mano da 404 en las dos.
- En las dos direcciones responden `/fotos/*` (fotos de coaches), `/api/salud` y los archivos de Next.
- El manifiesto y el service worker solo se sirven por la dirección de la alumna.
- Alta de `reservas.lumapilates.mx` en Cloudflare y como dominio del mismo servicio en Railway.

### Cuentas de alumna

- Segunda instancia de Better Auth (`src/lib/alumna-auth.ts`), montada en `/api/alumna/auth`, con tablas propias: `student`, `student_session`, `student_account` y `student_verification`. No comparte nada con las cuentas del equipo: una coach que toma clases tiene dos cuentas con el mismo correo.
- Cookies con otro nombre y solo para su dirección.
- **Código por correo:** 6 números, vale 10 minutos, 3 intentos por código. Límite de códigos pedidos por correo y por IP (`src/lib/rate-limit.ts`). Es código y no enlace: en iPhone el enlace abre Safari y deja sin sesión a la app instalada.
- **Google:** con un proyecto de la cuenta de Google del estudio. Si el correo de Google ya tiene cuenta por código, es la misma cuenta.
- **Dentro de Instagram o Facebook** (su navegador bloquea Google): solo se ofrece el código, con el aviso «Ábrela en tu navegador».
- **La primera vez es un paso a paso:** Tus datos → Tu plan y pago → Conócete. En celular va en la hoja que sube y en computadora en una ventana al centro, las dos con el letrero «Paso x de N» y sus barras.
  - El paso a paso se arma desde una lista, igual que el menú: el 2b registra «Tus datos» y «Conócete»; el 3 agrega «Tu plan» en medio. El letrero «Paso x de N» sale de esa lista. Quien ya trae clases (se las dio el estudio) no ve «Tu plan».
  - Si cierra la app a la mitad, al volver sigue en el paso donde se quedó.
- **Tus datos:** nombre, apellido, celular y fecha de nacimiento, y la casilla «Acepto los Términos y el Aviso de privacidad.» (D-62, 2026-12-11): nunca viene marcada y sin ella no se crea la cuenta, entre con código o con Google. El servidor también la exige: si aún no los aceptó y no llega marcada, no guarda nada. Se guarda cuándo y qué versión (la que vio). A quien ya los aceptó no se le enseña. Sin eso no puede reservar. Ese paso no se puede cerrar ni saltar; trae «Usar otro correo» por si entró con uno que no era.
- **El celular** lleva su país: lada con bandera y la lista de países, que nace en México, en los dos anchos. Se guarda en formato internacional (`+52 998 214 5530`), para que el estudio pueda marcar o escribir por WhatsApp sin adivinar el país.
- **Conócete** (antes «Cuéntanos de tu salud») es el último paso de la primera vez: lesión o molestia («No / Sí» y, con «Sí», cuál), embarazo («No / Sí»), contacto de emergencia y la casilla del permiso. «No / Sí» nacen sin nada marcado. Sin la pregunta «¿Has hecho Pilates Reformer?». Guarda lo mismo de `student_health`; para guardarlo tiene que marcar el permiso.
  - Se pide una vez, al terminar la primera vez (cuando exista el pago, después de pagar). Ya no es «antes de confirmar la primera reserva».
  - **Lo de salud no se salta** (decidido por el usuario el 2026-12-11): ya no hay «Ahora no, se lo digo a mi coach». Lesión y embarazo se contestan siempre («No» o «Sí»; con «Sí» sale el cuadro para escribir cuál) y la casilla del permiso es obligatoria para terminar la primera vez. El servidor lo exige mientras no haya terminado Conócete; ya en su cuenta, Tu salud (2f) sigue como estaba.
  - **El contacto de emergencia es opcional:** nombre y celular se pueden dejar vacíos; si escribe el celular, se revisa como siempre. Conócete va en dos páginas cortas, «Tu salud» (las dos preguntas y la casilla) y «Tu contacto» (nombre y celular), y lo de las dos se guarda junto al final; «Tu contacto» se termina vacío con el botón o con su «Ahora no».
  - Si llegó tocando una clase, el botón dice «Guardar y elegir mi lugar» y la lleva a esa clase; si no, «Guardar».
- **Sesión:** dura 90 días y se renueva al usarla. «Cerrar sesión» cierra la de ese aparato; «Cerrar en todos mis dispositivos» cierra todas.
- **Cambiar el correo:** se manda un código al correo nuevo; hasta confirmarlo sigue entrando con el anterior.
  - Al confirmar, al correo de antes le llega «Cambió tu correo de LÜMA» (como en el panel), por si no fue ella (aprobado el 2026-12-01). Desde la app suma «Tus clases, tu paquete y tus datos siguen igual.» y no dice cuál es el nuevo (2026-12-04). También le dice que con el de antes se crearía una cuenta aparte (2026-12-05, sección 11).
  - El correo con el código, que llega al correo nuevo, no lleva su nombre ni su correo de antes: si escribió mal la dirección, quien lo reciba no sabe de quién es. El código va en el asunto y en la ficha, como el de Entrar (decidido por el usuario el 2026-12-04, al comparar con el dibujo).
  - Tope de códigos cada 15 minutos: 5 por alumna, 5 por correo nuevo y 20 por IP (el de la alumna, decidido por el usuario el 2026-12-01).
  - Si el correo nuevo ya tiene cuenta, no se manda nada y la respuesta es la misma. En producción el código sale en segundo plano, para que pedirlo tarde lo mismo en los dos casos (2026-12-01). Si alguien se queda con ese correo entre pedir y confirmar, al confirmar sale «Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.»
- Una cuenta desactivada (`student.active = false`) no puede entrar.

### El módulo de reglas

- Todo lo que decide el sistema vive en `src/lib/booking/`, sin pantallas. Lo usan las páginas de la alumna, el reloj, los scripts, y después la 2B y el 3.
- Cada operación recibe la base, quién la hace (alumna, persona del equipo o el sistema) y la hora (`now`), para poder probarla con cualquier fecha.
- Operaciones: reservar, cancelar, cambiar de reformer, cambiar de clase, anotarse y salir de la lista de espera, tomar o pasar un lugar ofrecido, pedir y retirar una pausa, resolver una pausa, cancelar una clase, dar un paquete, y el paso del reloj. Las cuatro últimas no tienen pantalla en la 2A: las usan los scripts y las pruebas, y la 2B les pone la suya.
- Las decisiones (¿puede reservar?, ¿qué paquete se usa?, ¿a tiempo o tarde?) son funciones puras, separadas de las que escriben en la base.
- Cada operación que toca una clase corre en una transacción que primero bloquea la fila de esa clase. Los índices únicos son la última defensa.
- Los errores para la alumna salen como `UserFacingError`, con el texto del prototipo.
- Todas las fechas se calculan en la hora del estudio (`America/Cancun`, la de `src/lib/dates.ts`).

### El reloj

- Corre dentro del servidor cada minuto, con el patrón de `src/lib/maintenance/run.ts`: se marca en `system_state` antes de correr para que dos procesos no lo hagan a la vez, y nunca lanza.
- En cada paso:
  1. Crea las clases hasta hoy + `abreDias` + 7 días (14 con los 7 de arranque), cada fecha con la versión del horario de su turno que le toca, y solo fechas que aún no había creado (`reservas.clases_hasta`, cambió el 2026-12-07): una fecha ya creada solo cambia por lo que hace el equipo (mover, cambiar la coach, cancelar, abrir una clase y, en los días que las alumnas aún no ven, guardar el horario). Así una clase que el equipo ajustó a mano no se duplica.
  2. Vence las ofertas de la lista de espera y ofrece el lugar a la siguiente.
  3. Al empezar una clase, cierra su lista de espera.
  4. Al terminar una clase, marca como tomadas las reservas que siguen en pie y revisa las metas.
  5. Manda los recordatorios y los avisos de vencimiento.
  6. **La web** (servidor de ajustes, 2026-12-07): pide reconstruirla cuando toca y vuelve a pedir la que quedó pendiente (el detalle, en «La web lee el horario, los paquetes y los textos legales», abajo).
- Cada tarea se puede repetir sin duplicar nada.
- Además, toda regla de tiempo se comprueba al abrir o tocar: una oferta vencida no se puede tomar aunque el reloj aún no la haya marcado.

### Correo y avisos en el celular

- Los correos salen por el sistema del 1 (`src/lib/email`), con el pie del estudio y plantillas en el estilo de las de hoy. Se revisan con `pnpm correos:vista`.
- Los avisos de la app son push web con claves propias (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). En iPhone solo funcionan con la app instalada. El permiso se pide con un toque, después de la primera reserva («¿Te recordamos tu clase?»), nunca al abrir. También en computadora, donde sale el aviso del sistema de Mac o de Windows.
- Si un correo o un push falla, el aviso igual queda en la campana y el error se anota en el registro del servidor. Un aparato que ya no acepta push se da de baja.

### Dependencias nuevas

`web-push` y `@number-flow/react` (0.6.2, en el 2c). Motion ya está. Los papelitos de Reserva hecha y de Sin clases se hacen con CSS, como el diseño: `canvas-confetti` no entra en el 2c; la meta (2d) y Pago listo (3) deciden en su plan si la usan. Las versiones se fijan en el plan de cada paquete. El QR de «LÜMA en tu celular» (Tu cuenta de computadora, decidido el 2026-12-02) se dibuja en el servidor como SVG con `qrcode` (decidido el 2026-12-02 en la tarea 15b del 2f; versión exacta en su plan).

### La web lee el horario, los paquetes y los textos legales (2026-12-07)

`/api/public/site` trae, además de lo publicado, `clases` (el horario de siempre como lo ve la app en los próximos 7 días, por día y turno: horas, duración y la coach si su ficha sale en la página), `paquetes` (los que se venden, en el orden de Ajustes) y `textos` (Términos y Privacidad como los guarda Ajustes › Textos legales, en texto llano; sin el permiso de salud ni la versión). Esos tres se leen **al momento**, fuera de la foto de la publicación: salen en la web al guardarlos, sin «Publicar»; lo demás sigue esperando a «Publicar». Al guardar un paquete o un texto de Términos o Privacidad («Solo corregí algo» o «Es un cambio de fondo») se pide a GitHub reconstruir la web con la publicación vigente (sin crear otra). Un turno del horario la pide al guardar solo si lo guardado empieza dentro de los próximos 7 días (lo que la web enseña; también al borrar un cambio que venía o deshacerlo); si empieza después, la pide el reloj el día en que su primera fecha entra a los próximos 7 días (`desde − 6`, decidido por el usuario el 2026-12-08). Las guardadas seguidas se juntan: la primera pide en seguida y las que llegan dentro del minuto dejan una pendiente que el reloj pide al cerrarse ese minuto, con todo lo guardado (una ráfaga da dos corridas). Si falla (GitHub da error), lo guardado se queda y el reloj la vuelve a pedir cada 5 minutos hasta que sale. **Reintentar y revisar** (caso 7 de Fable de la 2b, decidido por el usuario el 2026-12-08): 10 minutos después de cada pedido, el reloj revisa cómo terminó su corrida y, si falló, no aparece o no termina en 30 minutos, la vuelve a pedir, hasta 3 veces por cambio (después lo anota en el registro y la deja); si GitHub no contestó a tiempo, la busca a los 3 minutos y, si no la recibió, la vuelve a pedir dentro del mismo tope; una corrida cancelada porque GitHub la reemplazó por otra no cuenta como fallo y se vuelve a pedir; `estadoWeb` dice si la última falló, para el aviso de las pantallas de Ajustes. Con una publicación en curso no se pide (le quitaría su turno en GitHub): queda pendiente igual. La web (rama `web-horario-paquetes`) pinta Precios, «Horarios», Términos y Privacidad con eso, siempre como texto (nunca como HTML); si el sistema no los manda, usa lo suyo (`content.ts`, el horario de atención y los textos de arranque). Si no contesta al armar una publicación o una reconstrucción, el build falla y la página publicada se queda como estaba. `SITE_FORMAT` sigue en 1: la web ignora los campos que no conoce.

## 3. Datos

Tablas nuevas, con nombres en inglés como las del 1. Cada paquete trae su migración.

| Tabla | Qué guarda |
|---|---|
| `student`, `student_session`, `student_account`, `student_verification` | Las cuentas de alumna. `student` lleva nombre, apellido, correo, celular, fecha de nacimiento, términos aceptados (fecha y versión), `active` y desde cuándo es alumna. |
| `student_health` | Lesión o molestia, embarazo, contacto de emergencia, y el permiso: fecha, versión del texto y fecha en que lo retiró. |
| `reformer` | Los 5 al arrancar: número (no se repite: uno fuera de uso conserva el suyo), texto de dónde está («al centro del salón», hasta 40 letras) y si está en uso. El cupo de una clase es el número de reformers en uso. El panel los agrega, los saca de uso y los vuelve a usar (sección 8, «La semana y Ajustes en el panel»). |
| `schedule_slot` | Las horas de una versión del horario: día, hora, coach (`team_member`) y duración (50 min). |
| `schedule_version` | Una versión de un turno (día de la semana, y mañana o tarde) desde una fecha, con quién la guardó (2026-12-07). Lo que había antes quedó como la versión «desde siempre» de cada turno. A cada fecha le toca la versión de su turno con la fecha más alta que no pasa de ella. |
| `class_session` | Cada clase con su fecha y hora, su coach y su estado (programada o cancelada). Sale del horario semanal, pero cada una se puede mover o cancelar sola. Desde el 2026-12-07 guarda también si la abrió Gerencia aparte, a cualquier hora en punto (`extra`), si el equipo la movió o le cambió la coach desde Clases (`ajustada_at`) y, al cancelarse, quién (`cancelled_by`) y cómo (`cancel_origen`: sola, el día, la mañana, la tarde o el horario). |
| `dia_abierto` | Los días que la alumna ve antes de tiempo (2026-12-07): los que abrió el estudio (con el `lote` de «Abrir ya toda la semana», para su «Deshacer», y quién) y los que se siguen viendo al bajar `abreDias`. |
| `package_type` | Nombre, precio, número de clases o ilimitado, vigencia en días, si es la clase muestra, si es el recomendado, orden y si se enseña. |
| `student_package` | El paquete de una alumna: tipo, clases, cuándo empieza, cuándo vence y de dónde salió (script o recepción; pago y regalo llegan en el 3). |
| `credit_movement` | Cada movimiento de clases de un paquete: cuánto (+1, −1, o 0 en Ilimitado), por qué, qué reserva, quién y cuándo. No se edita ni se borra. El saldo es la suma. |
| `booking` | Alumna, clase, reformer, paquete y estado: reservada, cancelada, cancelada tarde, tomada o falta. |
| `waitlist_entry` | Alumna, clase, orden de llegada y estado: esperando, ofrecida (con reformer y hora de vencimiento), aceptada, vencida o retirada. |
| `freeze_request` | Paquete, fechas, motivo (viaje, enfermedad u otro), el texto de «Otro» (`reason_note`, hasta 140 letras; solo con «Otro»), estado (en revisión, aceptada, no aceptada, retirada o quitada), nota del equipo, quién la resolvió, cuándo vio «No se pudo» (`seen_at`) y cuándo quitó la pausa (`lifted_at`). |
| `student_notification` | La bandeja de la campana: tipo, texto, a dónde lleva, leída o no, y una clave para no repetir el mismo aviso. |
| `student_notification_pref` | Los interruptores: por dónde (correo, app) y de qué. |
| `push_subscription` | Cada aparato con avisos de la app. |

Índices que cuidan los choques:

- Un reformer por clase: único en `booking (class_session, reformer)` mientras la reserva esté reservada, tomada o falta.
- Una oferta por reformer: único en `waitlist_entry (class_session, reformer)` mientras la oferta esté en pie. Que una oferta y una reserva no ocupen el mismo reformer lo cuida la operación, con la clase bloqueada.
- Una reserva por alumna y clase: único en `booking (class_session, student)` en esos mismos estados.
- Una vez en cada lista: único en `waitlist_entry (class_session, student)` mientras espera o tiene oferta.

Las reglas son un ajuste nuevo, `reglasReservas`, en la tabla `setting` del 1 (un campo por regla, con su valor de arranque). Tiene su propio esquema en `src/lib/booking/rules.ts` y no entra en `SETTING_SCHEMAS`: esa lista es la de Datos del estudio y de «Publicar en mi página», y las reglas no se publican en la web. El contacto, la dirección y el WhatsApp salen de los ajustes que ya existen.

Los textos legales son otro ajuste, `textosLegales`, con el mismo patrón: fila propia en `setting`, esquema en `src/lib/legal/texts.ts` y fuera de `SETTING_SCHEMAS`. Sin fila, o con una que no pasa el esquema, valen los de arranque.

- Guarda Términos y Privacidad (cargados desde `web\src\pages\terminos.astro` y `privacidad.astro`), **el texto del permiso de salud** y las versiones: `version`, la de Términos y Privacidad, que la alumna acepta juntas en Tus datos, con una casilla (D-62); y `permisoSalud.version`, la del permiso de Conócete y Tu salud (aprobado el 2026-12-01).
- El contacto del estudio no va escrito dentro de los textos: un bloque `{ tipo: 'contacto' }` marca el lugar y la página pone ahí lo de «Datos del estudio».
- Cuando cambia el texto de Términos, de Privacidad o del permiso de salud, Gerencia elige en el panel (Ajustes › Textos, 2026-12-07) «Solo corregí algo» (cambia el texto y su fecha, no la versión; no se le pide nada a nadie) o «Es un cambio de fondo» (sube la versión). **Términos y Privacidad (bloque 6, 2026-12-08):** comparten su versión. Un cambio de fondo guarda qué partes cambiaron y desde cuándo vale. La alumna que ya los había aceptado lo acepta en una pantalla al entrar («Acepto», o «Acepto los dos» si cambiaron los dos), con una tarjeta por texto, los nombres de las partes que cambiaron y «Vale desde…». Mientras no acepte, la app solo le enseña esa pantalla. «Ahora no» cierra su sesión y sus clases reservadas siguen en pie. Aceptar guarda la versión y cuándo (`terms_version`, `terms_accepted_at`). Varios cambios de fondo el mismo día son varias versiones (`AAAA-MM-DD`, luego `.2`, `.3`…). **El permiso de salud:** no se le vuelve a pedir. Sube su versión y le llega `textos_cambiaron` en la campana y como aviso emergente (R23), a quien lo dio y no lo retiró. Si después guarda Tu salud, el permiso queda con la versión vigente. Términos y Privacidad salen también en la web: guardarlos, de las dos formas, la reconstruye.
- El panel los edita con su permiso (2B); aquí quedan el ajuste, su esquema y su lectura.

Los datos de salud no se escriben en la bitácora ni en el registro del servidor.

### Script de carga

`pnpm reservas:cargar` deja el estudio real y se puede correr varias veces sin duplicar:

- 5 reformers en uso.
- Horario real de lunes a sábado: 8, 9 y 10 AM, y 6, 7 y 8 PM; el viernes sin la de 8 PM y el sábado sin tarde. La coach de cada hora se toma de un archivo del script; mientras el estudio no lo confirme, es un reparto de ejemplo. (El 2a lo dejó con 7 AM y todas las tardes; lo corrige el 2b.)
- Tipos de paquete:

  | Paquete | Precio | Clases | Vigencia |
  |---|---|---|---|
  | Clase muestra | $150 | 1, una sola vez | 30 días (por confirmar) |
  | Clase suelta | $200 | 1 | 30 días (por confirmar) |
  | 8 clases | $1,450 | 8 | 30 días |
  | 12 clases (recomendado) | $2,100 | 12 | 30 días |
  | 16 clases | $2,650 | 16 | 45 días |
  | Ilimitado | $3,400 | sin tope, una por día | 30 días |

- Las reglas con sus valores de arranque.
- Los textos legales de arranque (`textosLegales`), si todavía no hay (los agregó el 2f).

`pnpm reservas:paquete` le da un paquete a una alumna (para probar y, si hiciera falta, antes de la 2B).

## 4. Reglas

Cada valor es un campo de `reglasReservas`. Entre paréntesis, el valor de arranque.

1. **Qué paquete se usa.** El que vence primero entre los que tienen clases y cubren la fecha de la clase: la clase cae entre su inicio y su vencimiento, y fuera de una pausa aceptada. Si vencen el mismo día, el Ilimitado (no gasta clases, y la del otro le queda para ese día) y luego el más viejo: el que el otro espera en fila, si no el que empezó antes, si no el que se le dio antes (decidido por el usuario el 2026-12-05; antes desempataba un id al azar). Pasa, por ejemplo, si la muestra se gasta el día que empieza y el paquete que esperaba detrás empieza ese día: vencen igual, y si recupera la clase de la muestra, la siguiente sale de la muestra.

   **Los paquetes van en fila** (decidido por el usuario el 2026-12-04). Un paquete que recibe mientras tiene otro con clases (o un Ilimitado) que no ha vencido no corre a la vez: espera en fila y empieza cuando ese se acaba, lo que pase antes:
   - se le acaban las clases (reserva la última): el de la fila empieza **ese mismo día**, para que pueda seguir reservando;
   - vence: el de la fila empieza **al día siguiente**.

   Sus días cuentan desde que empieza. Mientras espera, su inicio es provisional (el día siguiente al vencimiento del de adelante) y se mueve con él: si al de adelante se le acaban antes las clases, y cada vez que su pausa cambia el vencimiento: al aceptarse y al descongelarse, sea porque la alumna la quita o porque se acabaron sus días (decidido por el usuario el 2026-12-04). Una vez que empezó, ya no se mueve, aunque al de adelante le regrese una clase. Con tres o más, cada uno espera al de adelante.
   - **Una clase para después del vencimiento del primero** se reserva con el de la fila: ese día ya lo cubre (aprobado por el usuario el 2026-12-04). Si después se le acaban antes las clases al primero, el de la fila empieza antes y vence antes, pero nunca antes de las clases que ya reservó con él.
   - **Al aceptarse una pausa del primero, el de la fila se recorre con él** («si se mueve una se mueve la otra», decidido por el usuario el 2026-12-04): empieza el día siguiente al vencimiento nuevo. Sus clases de los días de la pausa se cancelan y regresan a él (regla 8). Una clase suya que queda dentro del vencimiento nuevo del primero pasa al primero si le alcanza (con clases, si le quedan; Ilimitado, si ese día no tiene ya la suya): en «Ver movimientos», «Tu pausa pasó una clase a tu otro paquete» (+1) en el de la fila y «Tu pausa pasó una clase a este paquete» (−1) en el primero. Si no le alcanza, se queda y el de la fila empieza el día de esa clase. Si la que pasa le gasta su última clase al primero, el de la fila empieza ese mismo día, como siempre que se le acaban. Con tres o más, cada uno se recorre detrás del suyo.
   - Un paquete en fila no se puede congelar hasta que empieza.
   - El aviso «Tu paquete vence» (y «Vence en…» de Mis clases) no sale si tiene detrás otro paquete que todavía le sirve: uno que espera en fila, o uno que ya empezó, no ha vencido y le quedan clases (o es Ilimitado). «Te quedan pocas clases» cuenta las clases de todos sus paquetes vigentes, el que usa y los de la fila, como el saldo del menú; con un Ilimitado vigente no sale (decidido por el usuario el 2026-12-04).
   - Dónde se ve: en Mis clases, «Después: Paquete 12 clases · Empieza cuando se acabe este. Sus días cuentan desde entonces.», bajo la tarjeta del paquete al que espera (con dos que corren a la vez, el suyo; si espera a otro de la fila, el primero de adelante que corre), en el orden en que empiezan y sin los que ya reservaron todas sus clases; en el boleto de Paquetes, el que está usando y un renglón «Después: Paquete 12 clases», sin la frase. El saldo del menú suma todas sus clases (casos de Fable de las pantallas del 2d, 2026-12-05).
   - **El de adelante empieza otro día y ya no tiene clases** (el caso raro; decidido por Fable el 2026-12-05 a pedido del usuario): solo pasa con un paquete dado con fecha de inicio (`grantPackage` con `startsOn`), otro detrás y todas las clases del primero reservadas. El de la fila empieza el mismo día que el primero, así que ya no espera a nada: para lo que ve la alumna deja de contar como «en fila» y se pinta como un paquete que empieza otro día. Boleto y menú: «12 · clases te esperan · Empieza el 26 nov» con «Empieza el jueves 26 de noviembre. Ya puedes apartar clases de ese día en adelante.», sin «Después: …»; Tu cuenta, como siempre («12 · clases te quedan · de 12 · vence 26 dic»); Mis clases, dos tarjetas y ningún «Después»: primero la del de 12 y luego «0 · clases te quedan · de 3». Es lo mismo que verá el día que empiecen. Si recupera una clase del primero, vuelve a esperar en fila. Las reglas del servidor no cambian (sigue sin poder congelarse hasta que empiece).
2. **Ilimitado.** Una clase por día (1).

   «Tener una clase disponible para una fecha» quiere decir, en toda la spec: hay un paquete que cumple la regla 1 con saldo, o un Ilimitado que cubre esa fecha sin otra reserva ese día.
3. **Cuándo se puede reservar.** Desde 7 días antes (7) y hasta que empieza la clase (0 minutos).
   - **Días abiertos antes** (2026-12-07): la alumna ve de hoy a hoy + 7 y, además, los días que el estudio abrió antes de tiempo, aunque queden salteados (el calendario que se desliza con más de 7 días espera su dibujo). Bajar los 7 no le quita días que ya veía. Cómo se abren: sección 8, «La semana y Ajustes en el panel».
   - **El equipo reserva por ella en días que ella aún no ve** (cambió el 2026-12-07; antes, la misma ventana que ella): en cualquier clase ya creada y en pie, hasta que empieza. Lo cerrado sigue cerrado.
4. **Cancelar.** Siempre pregunta, y la ventana le dice si es a tiempo o tarde. Si al confirmar ya es tarde y se le preguntó a tiempo, no cancela: le vuelve a preguntar con lo de tarde (plan del 2d, lectura 1). Hasta 6 horas antes (6) la clase regresa a su paquete. Después queda como cancelada tarde: la clase se pierde y el lugar se libera. Siempre se puede cancelar, también tarde.
   - **Con Ilimitado, cancelar tarde gasta la clase del día** (encendido): ese día ya no reserva otra. Es un ajuste del estudio (decidido por el usuario el 2026-12-04); apagado, la cancelada tarde no cuenta para el tope del día y puede reservar otra.
5. **Cambiar.**
   - De reformer: hasta que empiece la clase.
   - De clase: solo mientras cancelar todavía sea a tiempo (hasta 6 horas antes de la clase que deja, igual que la regla 4), y en un solo paso. O se hacen las dos cosas (soltar una y tomar la otra) o ninguna. Es cancelar a tiempo y reservar: la vieja regresa a su paquete y la nueva se toma del paquete que toque, como al reservar (regla 1), el de la fila incluido (cambiado por el usuario el 2026-12-04; antes tenía que caber en el mismo paquete). Si ninguno sirve, no se cambia.
6. **Choques.** La base impide dos personas en el mismo reformer y dos reservas de la misma alumna en una clase. La segunda en llegar ve el aviso de lugar tomado (`conflicto`) y elige otro.
7. **Lista de espera.**
   - Para anotarse hay que tener una clase disponible para esa fecha. Se puede hasta que empieza la clase (o hasta que cierra la reserva, si el estudio cierra antes con la regla 3). Anotarse no cuesta.
   - **Por turnos**, mientras falten más de 60 minutos para la clase (60): el lugar que se libera se aparta a la primera que tenga clase disponible; las que no tienen se saltan y siguen esperando. La oferta dura 30 minutos (30), nunca más allá del cierre de la reserva (regla 3; con la reserva ya cerrada no se aparta ni se avisa: decidido por el usuario el 2026-12-05), y aparta ese reformer. Al tomarlo se revisa otra vez que tenga clase; ahí se descuenta. Si ya no tiene, pasa a la siguiente. Si el estudio sacó de uso ese reformer y no queda otro libre, no se descuenta nada y vuelve a esperar con su mismo turno: el siguiente lugar que se libere es para ella primero (decidido por el usuario el 2026-12-03). Lo mismo si no toca nada y se le acaba el tiempo con ese reformer fuera de uso y sin otro libre: vuelve a esperar con su turno, sin «Se acabó el tiempo» (decidido por el usuario el 2026-12-05).
   - **Un lugar libre que nadie ofreció** (decidido por el usuario el 2026-12-05): el estudio vuelve a poner en uso un reformer (o agrega uno) en una clase llena con lista, o a una alumna se la saltaron porque no podía tomarlo y después ya puede (soltó o se le venció otra oferta, canceló, compró, quitó la pausa). A más tardar al minuto, el reloj lo trata como un lugar que se liberó: por turnos se aparta a la primera de la fila que puede tomarlo, con su aviso; para todas, «Se liberó un lugar» a las de la fila que puedan tomarlo y no lo habían recibido.
   - Si se acaba el tiempo o dice «No lo quiero» (en el aviso o en Mis clases), sale de la lista y el lugar pasa a la siguiente de una vez. Cerrar el aviso con la ✕ no suelta el lugar. A quien se le acabó el tiempo le llega «Se acabó el tiempo» y puede anotarse otra vez, al final.
   - **Para todas**, dentro de los últimos 60 minutos, o siempre si el estudio elige «sin turnos» (apagado): el lugar no se aparta; queda libre en el horario para cualquiera y a cada una de la lista que puede tomarlo le llega «Se liberó un lugar», de quien lo reserve primero. A las que ya salieron de la lista no les llega; si se vuelven a anotar, sí. (Decidido por el usuario el 2026-12-02; antes, en la última hora no se ofrecía y no se podía anotar.)
   - «Salir de la lista» no pregunta: no pierde clases y puede anotarse otra vez con un toque.
   - Al empezar la clase, la lista se cierra sin aviso.
   - Nunca se enseña el lugar en la fila. Enseñarlo es un ajuste (apagado).
8. **Congelar.**
   - **Una sola pausa por paquete** (decidido por el usuario el 2026-12-04; antes se podían sumar varias), de hasta 15 días (15); una solicitud en revisión a la vez; no con el paquete vencido ni con uno que todavía no empieza, en fila (regla 1) o con fecha de inicio por venir (decidido por el usuario el 2026-12-05: el servidor lo niega al pedirla, «Tu paquete todavía no empieza: lo puedes congelar cuando empiece.», y al aceptarla el equipo, «Ese paquete todavía no empieza.»). Una solicitud que no se aceptó o que ella retiró no la gasta. Una pausa aceptada sí, aunque la quite antes de tiempo o antes de que empiece.
   - Motivos: viaje, enfermedad u otro. «Otro» lleva un texto corto obligatorio, de 1 a 140 letras, que ve el equipo al contestar; debajo dice «No hace falta que nos des detalles de salud.» (decidido por el usuario el 2026-12-01; plan del 2d, lectura 16).
   - El primer día de la pausa puede ser hasta el día que vence el paquete; el último puede caer después, y el vencimiento se recorre todos los días pedidos (decidido por el usuario el 2026-12-01; plan del 2d, lectura 17). Paquete al 23 de diciembre, pausa del 20 al 30: vence el 3 de enero. Empezar el 24 no se puede.
   - En revisión, nada cambia y la alumna la puede retirar.
   - Al aceptarse: el vencimiento se recorre esos días, las reservas de esas fechas se cancelan y cada una regresa al paquete con el que se tomó, sea cual sea (también la del paquete que espera en fila; decidido por el usuario el 2026-12-04; confirmado por el usuario el 2026-12-05 también con un segundo paquete que ya corre junto al primero), sale de las listas de espera de esos días y no puede reservar en ellos. El paquete que espera en fila detrás se recorre con él (regla 1).
   - Si no se acepta, el paquete sigue igual y la alumna ve la nota del equipo.
   - **Quitar la pausa:** la alumna quita una pausa aceptada cuando quiera, desde Mis clases y sin pasar por el estudio. Antes se le pregunta y se le dice la fecha en que vencerá su paquete (el servidor la calcula). Si la pausa ya empezó, termina el día anterior; si todavía no empieza, se quita entera. El vencimiento se recorre de regreso los días que no usó, pero nunca queda antes de su última clase todavía reservada con ese paquete (el tope, decidido por el usuario el 2026-12-04): ninguna clase reservada queda después del vencimiento, y la fecha que se le dice antes de confirmar ya lo cuenta. El tope también cuenta un lugar que la lista de espera le está apartando con ese paquete o con uno que lo espera en fila, para que lo pueda tomar después de quitarla. Si la fecha cambió desde que abrió la ventana (reservó en otra pestaña), no se quita y se le dice la fecha nueva para que confirme otra vez. Ya usó su pausa: ese paquete no se vuelve a congelar, aunque la haya quitado antes de que empezara. Las clases que la pausa canceló no vuelven a reservarse solas.
9. **Clases tomadas.** Mientras no haya pase de lista (2B), una reserva que sigue en pie al terminar la clase cuenta como tomada. Tu camino cuenta las tomadas.
10. **Si el estudio cancela una clase.** Todas sus reservas regresan a su paquete, su lista de espera se cierra y se avisa a cada alumna. Si una alumna ya la había cancelado tarde, se le regresa lo que le costó cancelarla tarde y se le avisa (decidido por el usuario el 2026-12-04): con un paquete de clases, la clase regresa a su paquete; con Ilimitado, el día queda libre y puede reservar otra ese día (aunque el ajuste diga que cancelar tarde gasta el día). La reserva queda como cancelada por el estudio. El aviso, en la app y por correo: «El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos la clase a tu paquete.» o, con Ilimitado, «… Te devolvimos tu día: puedes reservar otra.». Con Ilimitado y el ajuste apagado, cancelar tarde no le costó nada: la reserva cambia igual, sin aviso. Si después de cancelarla tarde volvió a reservar esa misma clase, recibe un solo aviso, el de siempre («…La clase regresó a tu paquete.»), y lo de la cancelada tarde se le regresa igual, sin otro aviso (decidido por el usuario el 2026-12-05). A la que la canceló a tiempo no se le da nada más: ya tenía su clase de vuelta.
11. **Reformer sugerido.** El que más ha usado, si está libre; si no, el libre más cercano a ese. La primera vez, el libre más cercano al centro.
12. **Metas de Tu camino.** 1, 10, 25, 50, 75 y 100 clases.
13. **Avisos con tiempo.** Recordatorio 3 horas antes (3); «tu paquete vence» 5 días antes (5); «te quedan pocas clases» cuando la suma de las clases de todos sus paquetes vigentes llega a 2 (2; con un Ilimitado vigente no sale; decidido por el usuario el 2026-12-04).

Llegan con el 3 (pagar), pero se anotan ya:

14. **Lugar apartado mientras paga.** Si llegó tocando una clase, su lugar queda apartado mientras paga (10 minutos). Si se acaba el tiempo, el lugar se libera. El 3 agrega el campo a `reglasReservas`.
15. **«Comprar otro igual»** arma la compra del último paquete que tuvo.

Textos que también salen de las reglas: «Llega 10 minutos antes» y «Cancela sin costo hasta 6 horas antes».

**Cambiar las reglas desde el panel (2026-12-07).** Todas las de `reglasReservas` menos `abreDias` (vive en «El horario de siempre») se cambian en Ajustes › Políticas, por grupos, cada una con su marca (si otra persona la cambió mientras se veía: «Alguien cambió esto mientras lo veías.»). Un número se guarda; un interruptor cambia al instante con «Deshacer». Si la regla sale en un texto legal («hasta 6 horas antes»), la respuesta dice en qué documento y sección, y la hoja avisa con un botón: el texto no cambia solo.

**Una regla que vale desde una fecha** (decidido por el usuario el 2026-12-08). Subir «Cancela sin perder su clase» le quita tiempo a lo ya reservado, así que Gerencia elige desde cuándo vale: hoy u otro día, hasta 90 días adelante. Hasta ese día vale la de antes para todas; desde sus 00:00 de Cancún, la nueva. Cada cancelación y cada cambio de clase usan la regla del momento en que se hacen. Bajarla vale ya (nadie pierde nada) y quita un cambio que viniera. Hay un solo cambio que viene a la vez: otro lo reemplaza. Antes de guardar, la ventana dice cuántas reservas de pie y de cuántas alumnas pierden tiempo. Al guardar, ofrece avisar a las alumnas en la campana y abrir los Términos en la parte que lo dice. En Mis clases, «hasta cuándo» y la nota de cada clase siguen la regla de su momento; las notas generales dicen la nueva desde que se guarda. Las demás reglas valen al guardar. Se guarda en el mismo ajuste (`valeDesde`), sin migración.

- **El aviso** (`regla_cambia`, en la campana y como aviso emergente, sin correo, R23; entra sin entregar y sale por la entrega normal; con liga a Mis clases) sale solo si Gerencia lo pide al guardar, a las alumnas que usan la app (activas y con los términos aceptados), una vez por cambio. Con fecha: «Cambia cuándo puedes cancelar sin costo» («Desde el 12 dic, hasta 24 horas antes de tu clase. Mientras, hasta 6 horas antes.» (R30, 2026-12-21)); si vale ya, «Cambió cuándo puedes cancelar sin costo» («Ahora cancelas sin costo hasta 24 horas antes de tu clase.»). Si ya se avisó lo último que se guardó, «Avisar» no manda nada otra vez.
- **«Quitar el cambio»:** Gerencia deja la regla como vale hoy y el cambio que venía ya no llega. Si a las alumnas se les había avisado que venía, la hoja ofrece «Ya no cambia cuándo puedes cancelar sin costo» («Cancelar sin costo sigue igual.» (R30)), solo a las que tenían ese aviso y siguen usando la app (decidido por el usuario el 2026-12-08). Si no se les había avisado, no hay nada que avisar.
- Qué aviso toca lo dice lo último que se guardó de esa regla (la bitácora, en el orden en que se guardó), así que la hoja y «Avisar» nunca deciden distinto, aunque dos personas guarden y avisen a la vez.

## 5. Pantallas

Una sola app. Con menos de 1024 px de ancho se ve el diseño de celular; desde 1024 px, el de computadora. Decide el ancho de la ventana, no el aparato. La computadora tiene pantallas propias: no es el celular estirado.

- **El armazón del celular:** barra de abajo con Reservar, Mis clases, Paquetes y Cuenta, del color del fondo y con una línea fina arriba; la sección en la que está va en arena y en negrita.
- **El armazón de computadora:** menú a un lado, claro, de 232 px: el logotipo y las mismas cuatro del celular, Reservar, Mis clases, Paquetes y Cuenta (decidido por el usuario el 2026-12-02). Sin el grupo «Tu cuenta» (Mis datos, Avisos, Pagos y recibos): eso se abre desde la página Tu cuenta, que se abre con «Cuenta» y la marca. Abajo, tu saldo en una tarjeta blanca y tu nombre, con su inicial en un círculo carbón: solo dice quién eres, no se toca y no lleva el ícono de salir. «Cerrar sesión» va dentro de Tu cuenta, con palabra y sin confirmación. Entre 1024 y 1199 px, el menú se queda en puros íconos. Al centro, el contenido. A la derecha, en el horario: el saludo, tu próxima clase (solo la próxima; «2 clases más» lleva a Mis clases) y «Tu camino». Sin foto del estudio y sin recomendaciones en esa columna.
- **La campana en computadora** quedó decidida en la primera pasada de Fable (2026-12-02): va arriba, en el renglón del título, junto a «Por día / Semana», y abre la bandeja sin cambiar de página; la construye el 2e-avisos (`CORRECCIONES-CODIGO.md`, sección D). «Avisos» ya no es un renglón del menú: la bandeja se abre desde la campana y «Avisos» de Tu cuenta lleva a elegir qué te avisan (2026-12-04). **En celular** la campana va arriba a la derecha, en la cabecera de Reservar, Mis clases, Paquetes y Cuenta, con un punto si hay avisos nuevos (tercera vuelta, 2026-12-02); el punto ya no va en la pestaña Cuenta.

Los textos se copian del diseño tal cual. Donde el diseño usa datos de ejemplo (Sofía, sus clases, la coach de cada hora), van los reales.

En las tablas, «Computadora» es el renglón del artifact SQ1Ee… y «Celular» la pantalla de WAqhy… o de 96FYU…. Las pantallas que no se redibujaron llevan su nombre del prototipo del 24 de noviembre (`cel2` y `app`) y se visten con la línea al redibujarlas.

### Entrar y cuenta nueva

**Cambia con la contraseña (2026-12-15):** Entrar pasa a correo y contraseña con la liga «¿Sin contraseña? Entra con un código», y «Crea tu cuenta» va en dos pasos. Lo de abajo sobre Entrar vale hasta que eso se programe; manda `2026-12-15-alumna-contrasena-design.md`.

| Pantalla | Dirección | Celular | Computadora |
|---|---|---|---|
| Entrar | `/entrar` | La de computadora, en la hoja que sube sobre el horario | 2 · Entrar |
| Escribe tu código, y código equivocado | `/entrar` | La de computadora, en la misma hoja | 3 · Código |
| Tus datos (paso 1) | `/entrar` | La de computadora, en la misma hoja | 4 · Tus datos |
| Elige tu plan y Pago (3) | `/entrar` | 96FYU… | 5 y 6 |
| Conócete (el último paso) | `/entrar` | La de computadora, en la misma hoja | 7 · Conócete |
| Pago listo (3) | `/entrar` | 96FYU… | 8 |

- **En Entrar, el código, Tus datos y Conócete se usa lo de computadora en los dos anchos** (decidido por el usuario el 2026-12-01). En celular van en la hoja que sube, con las piezas de computadora ajustadas a 390 px. Fable revisa cómo quedan, sobre todo que Conócete quepa sin bajar (`PENDIENTES-FABLE.md`).
- **Entrar:** «Qué gusto verte.» y «Con tu correo entras a tu cuenta o creas una nueva.», sin foto. Primero el correo con «Enviarme un código»; después «o» y «Continuar con Google»; nada más abajo: el renglón «Al continuar aceptas…» salió (D-62, 2026-12-11), porque por aquí también entra quien ya tiene cuenta; los Términos se aceptan en Tus datos. Se cierra con la ✕.
- **Escribe tu código:** seis casillas; «Reenviar en 0:28» (cuenta hacia atrás) y «Cambiar correo». Si el código no es, las casillas se sacuden y, pegado a ellas, con un ícono y en tierra: «Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?». Abajo, «Enviarme otro código» y «Cambiar correo». Con el error (D-60, 2026-12-11), el borde de las seis va en tierra y el aro solo en la primera: teclear, pegar o borrar las limpia todas y empieza desde ahí, y el error se va; el código completo que ponga el teléfono o que ella pegue se manda solo, menos si es el mismo equivocado (si no se supo, por falta de internet o porque el servidor falló, el mismo sí se vuelve a mandar). Las dos ligas van juntas al centro en todos los anchos; en celular y tableta, el aviso también, con su ícono en el primer renglón. Cambiar el correo, en Mis datos, hace lo mismo; en tableta sus casillas van juntas al centro, como aquí.
- **Tus datos:** «Paso 1 de N · Tus datos» con sus barras, «¿Cómo te llamas?», Nombre y Apellido lado a lado, Celular con lada (bandera y lista de países), Fecha de nacimiento (día, mes y año); un ícono de línea en cada etiqueta (persona, celular, pastel); la casilla «Acepto los Términos y el Aviso de privacidad.», con sus dos ligas, que abren cada texto en otra pestaña sin marcarla, y «Continuar». Sin marcarla: «Marca la casilla para crear tu cuenta.», junto a ella y en tierra (D-62, 2026-12-11). No se cierra: abajo dice con qué correo entró y trae «Usar otro correo» (no está dibujado; va en `PENDIENTES-FABLE.md`).
- **Conócete:** «Paso N de N · Conócete», «Cuéntale a tu coach cómo llegas.», las dos preguntas con su ícono y «No / Sí» en el mismo renglón, el contacto de emergencia (su nombre y su celular, lado a lado), la casilla del permiso y el botón, sin «Ahora no, se lo digo a mi coach» (2026-12-11: lo de salud no se salta; el contacto, en su página, sí trae su «Ahora no»). Lo elegido en «No / Sí» y la casilla van en carbón, y pasan por tierra al tocarlos. **Sin liga al Aviso de privacidad** (2026-12-01): ya lo aceptó en Tus datos, con la casilla (D-62), y el Aviso dice que lo de salud se guarda solo con su permiso. La casilla se queda, porque lo de salud pide un permiso propio y por escrito.
- `/entrar` es el horario sin cuenta con Entrar encima. Con sesión y el paso a paso terminado, lleva al Horario. Si tocó una clase sin tener cuenta, al terminar regresa a esa clase.

### Horario y reservar

| Pantalla | Dirección | Celular | Computadora |
|---|---|---|---|
| Horario sin cuenta | `/` | Horario sin cuenta (WAqhy…) | 1 · Horario sin cuenta |
| Horario por día | `/` | Horario (WAqhy…) | 9 · Horario por día |
| Horario por semana | `/` | El cuadro de la semana (WAqhy…) | 10 · Horario por semana |
| Filtro de coach | `/` | Como lo trae Horario (WAqhy…) | Caritas junto al título (9 y 10) |
| Elegir lugar | `/clase/[id]` | Elegir lugar, en hoja (WAqhy…) | 11 · Elegir lugar (la columna derecha) |
| Sin clases: el aviso, una vez cada vez que se le acaban | `/clase/[id]` | Ventana al centro (96FYU…) | 15 |
| Sin clases: las siguientes veces | `/clase/[id]` | Elegir lugar con el botón apagado (96FYU…) | 16 |
| Lugar tomado | `/clase/[id]` | Dentro de Elegir lugar, sin cambiar de pantalla (Qfe894A7… v3, «Le ganaron el lugar») | Lo mismo en la columna derecha |
| El botón apagado | `/clase/[id]` | Elegir lugar con su frase y un botón (Qfe894A7… v3) | Lo mismo en la columna derecha |
| La clase ya no se puede reservar | `/clase/[id]` | Hoja sin salón, al centro (Qfe894A7… v3) | Lo mismo en la columna derecha |
| Reserva hecha | Tras reservar | Reserva hecha (WAqhy…; 96FYU… si viene de pagar) | 12 · Reserva hecha |
| ¿Te recordamos tu clase? | Tras la primera reserva | ¿Te recordamos tu clase? (WAqhy…) | 13 |
| Pon LÜMA en tu inicio | Tras la primera reserva y desde Reserva hecha | Pon LÜMA en tu inicio (WAqhy… v11, paso 11; iPhone y Android) | No hay |

- **Horario sin cuenta (computadora):** el estudio en una columna angosta con foto alta, el horario por semana, un solo botón «Entrar» arriba, y abajo «¿Primera vez en LÜMA?», los precios en tira (crecen al pasar el cursor), tres notas y el pie. Sin «Crear mi cuenta para comprar».
- **Horario con cuenta:** «Día / Semana» con íconos (en computadora, solo íconos), y en computadora el filtro de coach son caritas junto al título. La semana también existe en celular (el cuadro, sin «Mañana / Tarde»). Sin mosaico.
- Día o Semana lo elige la alumna y se recuerda en su cuenta.
- El horario enseña todo lo que ya se puede reservar: de hoy a hoy + `abreDias`, más los días que el estudio abrió antes (regla 3; el calendario que se desliza con más de 7 días espera su dibujo), sin los días que no tienen clases (con 7, si hoy es martes 1 se ve hasta el martes 8: el mismo día de la semana sale dos veces). Es la misma cuenta de la regla 3: una clase se puede reservar desde que aparece. El filtro de coach enseña sus clases de esos días. (Decidido por el usuario el 2026-12-01.)
- Estados de una clase en el horario: con lugares, último lugar, llena, «Tu lugar · N», «Ya pasó» y «Reservas cerradas» (no «Ya cerró», que se lee como que el estudio cerró).
- **Lo que el horario resolvió sin dibujo** (cerrado el 2026-12-02, Qfe894A7… v3, grupo C):
  - La tira de días en celular se desliza: seis a la vista y el siguiente asomado. En computadora caben los siete.
  - La semana va por páginas de **7 días desde hoy**, no de lunes a sábado (lectura 29, como la construyó el 2c el 2026-12-04): arriba el mes y «Del 4 al 10», y las flechas avanzan o regresan 7 días («Estos 7 días», «Los 7 que siguen»), en los dos anchos; así el mismo día no sale dos veces. Al elegir un día, la semana abre en la página de ese día. Los días que todavía no se abren salen apagados, con «Los días que faltan se abren 7 días antes de cada clase.».
  - Las clases que ya pasaron se quedan cada una en su tarjeta, apagada. Cuando ya pasó todo un turno, en la vista por día se junta en un renglón («Las clases de la mañana ya pasaron.») y el siguiente turno sube; en la semana, lo que ya pasó o ya cerró es un punto gris, sin número (en computadora, «Ya pasó» y «Cerrada»).
  - Dos coaches en un turno: sus dos caritas; en celular dice «Dos», en computadora sus dos nombres.
  - El filtro de coach en celular: la pastilla «Coach» se queda y de ella sale un menú del mismo color, pegado a la pastilla, con «Todas» y cada coach con sus clases de la semana. Al elegir una, su carita queda en la pastilla, el día enseña solo sus clases y en la tira se apagan los días en que no da clase; «Ver todas» va a la altura del primer turno. Si no da clase ese día, al centro: «Valeria no da clase este día.». En computadora siguen las caritas junto al título, que atenúan las clases de las demás, con «Solo las clases de Valeria. Ver todas».
  - Sin clases publicadas, al centro: «Todavía no hay clases en el horario», «El estudio las publica pronto. Date una vuelta más tarde o escríbenos.» y «Escríbenos».
  - La clase que el estudio cancela ya no sale en el horario.
  - Tocar una clase llena abre la lista de espera (2e).
  - Una clase con las reservas cerradas por el estudio (el interruptor «Se puede reservar» del panel, 2B) se ve, con «Reservas cerradas».
- **Elegir lugar:** la nota de llegada va en dos renglones, una frase en cada uno («Llega 10 minutos antes.» / «Cancela sin costo hasta 6 horas antes.»).
- **Reservar y lugar tomado** (cerrado el 2026-12-02): al tocar «Reservar» el botón dice «Reservando…» con su aro. Si el lugar era suyo, pasa a Reserva hecha. Si alguien se lo ganó, nada se cierra: **se sacude todo el salón** (quieto con «reducir movimiento»), el reformer que le ganaron dice «Ocupado» en tierra, queda marcado el sugerido y, dentro del salón, al centro y en dos renglones: «Alguien acaba de tomar ese lugar.» / «Elige otro.». El botón dice «Reservar el lugar N». Si le ganaron el último: todo ocupado, «Alguien tomó el último lugar y la clase se llenó.», el botón «Ver el horario» y abajo «No se usó ninguna clase de tu paquete.».
- **El botón apagado:** no se toca, y justo abajo dice por qué, con el dato y un botón para resolverlo:
  - «Todavía no tienes paquete. Elige uno y aparta este lugar.» · «Ver paquetes»;
  - «Ya usaste todas tus clases. Con otro paquete apartas este lugar.» · «Ver paquetes»;
  - «Tu paquete vence el miércoles 2, antes de esta clase.» · «Ver paquetes»;
  - «Tu paquete empieza el lunes 7, después de esta clase.» · «Ver paquetes»;
  - «Tu paquete está en pausa y sigue el miércoles 16. Quítala y reservas.» · «Quitar la pausa» (la fecha es el día en que sigue, la misma que el boleto de Paquetes);
  - «Con tu Ilimitado va una clase por día, y hoy ya tienes la de las 8:00 AM.» (o «van 2 clases por día… las de 8:00 y 9:00 AM») · «Ver mi reserva»;
  - si la que gastó el día la canceló tarde: «Con tu Ilimitado va una clase por día, y hoy ya usaste la de las 8:00 AM.» · «Ver mis clases». Con las dos (tope de 2 o más), en una sola frase: «…y hoy ya tienes la de las 8:00 AM y usaste la de las 9:00 AM.» · «Ver mi reserva». Solo cuentan las clases del Ilimitado, en pie o canceladas tarde, las mismas que el tope del día (decidido por el usuario el 2026-12-04).
- **La clase que ya no se puede reservar** (al abrir su dirección, o porque cambió mientras la veía): sin salón; un ícono en círculo, la frase al centro y un solo botón. «Esta clase ya empezó.» (Ver el horario), «Ya no se puede reservar.» (las reservas cerraron), «Ya tienes lugar en esta clase.» (con el ícono en carbón y «Ver mi reserva»), «Esa clase ya no está en el horario.» (la quitó o la canceló el estudio) y «Todavía no se puede reservar.» (el enlace de una clase de más adelante: dice qué día se abre). La llena no sale aquí: es la lista de espera.
- **Sin clases** (con cuenta): no se le obliga a comprar. A quien se le acabaron las clases (tuvo paquete y hoy no le queda ninguno con clases) le sale un aviso al centro **una vez cada vez que se le acaban**: si después recibe otro paquete y se le vuelve a acabar, le sale otra vez (se anota en `student.noClassesNoticeAt` y se compara con el paquete más nuevo). Las siguientes veces, y quien nunca ha tenido paquete, llegan a «Elegir lugar» con el botón apagado, su frase y «Ver paquetes». (Decidido por el usuario el 2026-12-01.)
  - Celular: el aro en cero y «Uy, se acabaron tus clases.», con «Ver paquetes» y «Ahora no».
  - Computadora: tus 8 clases con palomita (se llenan una por una al entrar), «¿Lista para otra ronda?», y «Comprar otro igual» en tarjeta blanca (3). Si el paquete **venció con clases sin usar**, sin palomitas ni cuenta: «Tu paquete venció.» y «Venció el 28 de noviembre. Elige el siguiente y aparta tu lugar.» (2026-12-02).
- **Reserva hecha:** en celular, el boleto con foto y sello; sin la barra de abajo solo cuando viene de pagar. En computadora, el boleto con el talón suelto en carbón, sin papelitos. En los dos anchos el boleto se mece al entrar, luego se corta el talón, y después se inclina con el dedo o el cursor y la luz lo sigue (D-23); con «reducir movimiento», quieto y ya cortado; «Ver mis clases» y «Seguir en el horario». Cambiar el lugar o cancelar se hace desde Mis clases.
- **¿Te recordamos tu clase?** sale en los dos anchos; en computadora, con el aviso de ejemplo de Mac o de Windows.

### Mis clases, Tu camino y congelar

| Pantalla | Dirección | Celular | Computadora |
|---|---|---|---|
| Mis clases | `/mis-clases` | Mis clases (WAqhy…) | 14 · Mis clases |
| Sin clases reservadas | `/mis-clases` | `vacio` (`cel2`) | `mis`, vacía (`app`) |
| Tu clase | `/mis-clases` | La hoja «Tu clase» (WAqhy…) | «Cambiar» y «Cancelar» en su boleto |
| Cambiar a otra clase | `/` con el aviso «Elige tu nueva clase» | `mover` (`cel2`) | Igual, sobre el horario (`app`) |
| Cancelar | Ventana | `cancelar` (`cel2`) | La misma ventana |
| Tu camino | `/mis-clases/camino` | `camino9` (`cel2`) | `camino` (`app`) |
| Todas mis clases en lista | `/mis-clases/camino` | `camino9-lista` (`cel2`) | «Ver todas mis clases en lista» en `camino` |
| Meta lograda | Ventana | `meta9` (`cel2`) | `meta` (`app`) |
| Congela tu paquete | `/congelar` | `congelar`, `cong-cal` (`cel2`) | `congelar` (panel al lado) |
| En revisión | `/mis-clases` | `cong-rev` | `cong-rev` |
| En pausa | `/mis-clases` | `cong-ok` | `cong-ok` |
| No se pudo | `/mis-clases` | `cong-no` | `cong-no` |

**Dibujadas el 2026-12-04** (artifact PdoU52us1aAYHz8tmC9cJP, versión 5; `ELECCIONES-2D.md` y la sección H de `CORRECCIONES-CODIGO.md`). Ese dibujo manda sobre los nombres de `cel2` y `app` de la tabla.

- **Mis clases:** solo las próximas; lo pasado son las clases tomadas, en Tu camino (plan del 2d, lectura 5). En celular, tu próxima clase primero y sin título. En computadora, cada clase en su boleto, «Tu camino» abajo de las clases y a la derecha tus paquetes vigentes, cada uno con su saldo, su vencimiento y su estado de pausa (casi siempre es uno; lectura 6). Sin clases reservadas, «Aún no tienes clases reservadas.» con «Ver el horario»; si todos los paquetes que le sirven hoy están en pausa, «No tienes clases reservadas. Puedes reservar desde el martes 8.» («desde mañana, martes 8» si vuelve mañana), también con «Ver el horario»: ya puede reservar los días de después de la pausa (decidido por el usuario el 2026-12-05; el dibujo decía «Cuando termine tu pausa podrás reservar.» sin botón). Por lo mismo, la tarjeta de la pausa ya no dice «y no puedes reservar» («Sigue el jueves 10 de diciembre. Mientras, tus días no corren.»), y «Ver el horario» abre en ese día si ya está entre los días abiertos del horario (hoy + los días que se abren); si cae más lejos, solo el texto («No tienes clases reservadas. Puedes reservar desde el martes 22.»), sin «Ver el horario» y, en computadora, sin «Reservar otra clase»: todavía no hay nada que pueda reservar (decidido por el usuario el 2026-12-05, I2 opción a). La fecha cuenta también un paquete con fecha de inicio por venir, como el boleto (revisión del 2026-12-05). Por lo mismo, «Reservar otra clase» de computadora también sale en pausa (salvo si ese día cae fuera de los días abiertos, como arriba). «Congelar» se ofrece si el paquete ya empezó (ni en fila ni con fecha de inicio por venir), no usó su pausa y no tiene una solicitud en revisión (casos de Fable del 2d, 2026-12-05).
- **Las fechas** (confirmado por el usuario el 2026-12-05): en la versión larga «Hoy, lunes 30», «Mañana, martes 1» y «Miércoles 2»; en la corta «Hoy 30» y «Mar 1».
- **Tu paquete en Mis clases,** sin «Renovar», sin aro y sin tiritas. Celular: una tarjeta con el número, «clases te quedan», «de 8 · Vence el 30 dic» y un botón redondo con el copo, sin palabra («Congelar tu paquete» para el lector); «Vence en 2 días» y «Ver paquetes» en un segundo renglón. Computadora: el número grande, una ficha por clase (llenas las que le quedan; el Ilimitado sin fichas) y un pie de botones como el del boleto de Paquetes: «Congelar»; en revisión, «Ver mi solicitud» y «Retirar solicitud»; en pausa, «Quitar la pausa»; si no se pudo, «Entendido» y «Escríbenos». «Ver paquetes» solo sale si se le acabaron las clases o el paquete está por vencer. En pausa no dice «Vence en…» (sus días no corren), como el boleto de Paquetes (2026-12-05). Con un paquete en fila: «Después: Paquete 12 clases · Empieza cuando se acabe este. Sus días cuentan desde entonces.». Paquete vencido: «Tu paquete venció el 30 de noviembre.» con «Ver paquetes».
- **Los estados de la pausa, en Mis clases y centrados:** en revisión, las fechas y «Si se acepta, tu paquete vencería el…», sin contar días, con «Retirar solicitud» («Retirando…», y después «Retiraste tu solicitud. Tu paquete sigue igual.»); en pausa, «Sigue el domingo 6 de diciembre. Mientras, tus días no corren.» (sin «y no puedes reservar» desde el 2026-12-05, por la decisión de Mis clases en pausa sin clases: ya puede reservar los días de después y, con dos en pausa, se contradecía con «Puedes reservar desde…»; también en Congelar; el día en que vuelve a reservar, el siguiente al último de la pausa: una sola fecha en toda la app, como el boleto de Paquetes y el botón apagado; el dibujo decía «Hasta el sábado 5», y se cambió el 2026-12-04); no se pudo, con la nota del equipo entre comillas o «El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.», y «Entendido» lo quita; ya la usó, «Ya usaste la pausa de este paquete.» con sus fechas («Este lo congelaste del 10 al 16 de noviembre.»). **Aceptada y todavía sin empezar** (decidido por el usuario el 2026-12-04; el dibujo no la trae): «Pausa aceptada» y «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.» (un solo día: «El 8 de diciembre. Ese día no corre y no podrás reservar.»); hoy sus días corren y puede reservar, así que no se dice «En pausa». La misma frase va en Congelar y en el boleto de Paquetes, que antes decía «En pausa desde el 8 dic». **Congelar cuando la quitó antes de que empezara:** «Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.», sin fechas, porque nunca estuvo congelado (decidido por el usuario el 2026-12-04).
- **Quitar la pausa** se confirma en una ventana en Mis clases: «Tus días vuelven a correr desde hoy y ya puedes reservar. Tu paquete vencerá el 3 de enero.» y «Cada paquete se congela una sola vez: este ya no lo podrás congelar de nuevo.»; «Quitando la pausa…», «No pudimos quitar la pausa. Inténtalo de nuevo.» (o lo que diga el servidor, como en Cancelar) y el aviso «Listo: quitaste la pausa. Tu paquete vence el 3 de enero.». Si todavía no empieza, arriba del título dice «Pausa aceptada» y el texto es «Tu paquete vuelve a vencer el 30 de diciembre.» (2026-12-04). El botón apagado de Elegir lugar en pausa («… Quítala y reservas.» · «Quitar la pausa», del 2c) abre esta ventana en Mis clases. La dirección lleva su paquete, `/mis-clases?quitar=pausa&paquete=<id>`, desde la tarjeta, Congelar y Elegir lugar: con dos paquetes en pausa, cada uno abre la suya y nunca la del otro (quitarla no se deshace). Si ese paquete ya no tiene una pausa que quitar, no se abre ninguna; sin `paquete` (una dirección de antes), la primera (casos de Fable del 2d, 2026-12-05).
- **Tu camino dentro de Mis clases:** una línea de 0 a la meta más alta del ajuste (con las de siempre, 100) con las metas marcadas y «Te faltan 23 para llegar a 50.», que se llena cuando llega a la vista.
- **Cancelar:** centrada y sin texto bajo el título; la clase en una tarjeta y, bajo una línea fina, un renglón que dice qué pasa con ella. A tiempo: «Estás a tiempo», «¿Cancelar tu clase?», «La clase regresa a tu paquete.» (Ilimitado: «Puedes reservar otra clase ese día.»), «Sí, cancelar» y «Mejor me quedo». Tarde: «¿Segura que quieres cancelarla?», en tierra «Faltan menos de 6 horas: sí se usa de tu paquete.» (Ilimitado: «…cuenta como tu clase de hoy.», o «de mañana» si la clase es mañana temprano; con el ajuste apagado, «Puedes reservar otra clase para hoy.» o «para mañana»), primero «Mejor sí voy» y luego «Sí, cancelarla». Si se hizo tarde mientras leía: «Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.» (con Ilimitado, el renglón de tarde de siempre; Fable lo revisa). El aviso de después sale arriba: «Cancelaste tu clase de hoy y tu lugar quedó libre. …». Si el servidor no la cancela y dice por qué, se ve su mensaje («Esta clase ya empezó.», «No encontramos esa reserva.»); solo si no trae uno propio (el genérico), «No pudimos cancelar tu clase. Inténtalo de nuevo.». Sin internet, el aviso de siempre (decidido por el usuario el 2026-12-05).
- **Cambiar a otra clase:** en celular, sus dos pasos van sin la barra de abajo (se sale con «No cambiar»), como el dibujo (decidido por el usuario el 2026-12-05). Mientras cambia, cada clase del horario dice «Elegir» y no «Reservar» (también para el lector de pantalla), y la elegida «Elegida»; el horario de siempre sigue con «Reservar» (2026-12-05). Si le ganan el lugar, el cambio se hace con otro reformer: «Alguien acaba de tomar el lugar 3. Te pasamos al 5; puedes elegir otro.» y «Me quedo con el 5». Fuera del paquete: «Esa clase queda fuera de tu paquete: vence antes de ese día.». Solo si ninguno de sus paquetes sirve; con varios, «Esa clase queda fuera de tus paquetes: vencen antes de ese día.» (o «…de tus paquetes. Elige otra fecha.»). Si la nueva sale de su siguiente paquete, el aviso suma «Se toma de tu siguiente paquete.» (regla 5, cambiada el 2026-12-04).
- **Tu camino:** seis sellos de tinta; cada sello logrado guarda la fecha y la coach de la clase con la que llegó. «Desde cuándo» es el día de su primera clase tomada («Desde el 20 de agosto.»), no el día que abrió su cuenta, en Tu camino y en la meta (plan del 2d, lectura 7). Todas mis clases, solo en lista, por mes.
- **La meta lograda** sale una vez, la siguiente vez que abre la app después de lograrla, con 20 papelitos y «Tu sello guarda esta clase» con su día y su coach. Primero el lugar, después la meta (decidido por el usuario el 2026-12-05): mientras tenga un lugar liberado de la lista de espera con su reloj corriendo, la meta espera; no sale ni se anota como vista, y sale en la siguiente carga sin ofertas en pie (la meta no vence). Así no se enciman la meta y «Se liberó tu lugar».
- **Congela tu paquete:** una sola página, primero el motivo y después las fechas; el copo en la esquina, decorativo. En celular va sin la barra de abajo: el resumen («7 días · del miércoles 2 al martes 8…», que cambia mientras elige) y «Enviar solicitud» van fijos abajo, siempre a la vista, y los estados de después llevan su botón hasta abajo, como el dibujo (decidido por el usuario el 2026-12-05). «Otro» abre «Cuéntanos en pocas palabras» (obligatorio) con «No hace falta que nos des detalles de salud.» debajo (regla 8).
- **Los avisos de «listo»** salen abajo, salvo el de cancelar, que sale arriba. Sin «Deshacer» (decidido por el usuario el 2026-12-01; plan del 2d, lectura 18): lo que no tiene vuelta se pregunta antes; cancelar abre su ventana y cambiar de clase pide tocar «Cambiar a esta clase · lugar N». Cambiar de lugar no pregunta: si se equivoca, elige otro. Los errores van junto a su botón con 16 px de aire arriba y abajo, en toda la app. Todos los avisos de «listo» se van solos a los 6 segundos; con el cursor encima o el foco dentro, esperan, y la ✕ los cierra antes (casos de Fable del 2f, decidido por el usuario el 2026-12-05).

### Lista de espera

Cerrada el 2026-12-02 en tres vueltas: artifact Ph2sLSpRjCaENKQS3sTv4t, versión 4 (14 pantallas, 7 por ancho); lo que eligió el usuario, en `research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2E.md`, y lo que pide al código, en la sección G de `CORRECCIONES-CODIGO.md` de esa carpeta. El aviso «Se liberó tu lugar» ya estaba cerrado en la línea («Aviso con tiempo contado»).

| Pantalla | Dirección | Celular | Computadora |
|---|---|---|---|
| La clase llena y la de su lista, en el horario | `/` | Por día y por semana | Por día y por semana |
| Esta clase está llena | `/clase/[id]` | Hoja | Columna derecha |
| Estás en la lista | `/clase/[id]` | Hoja | Columna derecha |
| Se liberó tu lugar | `/clase/[id]` y al abrir la app, sobre lo que esté viendo | Hoja que sube | Ventana al centro (también en `/clase/[id]`) |
| El renglón que deja la ✕ | `/` (solo en Reservar) | Arriba del horario | Arriba del horario |
| Se acabó el tiempo | `/clase/[id]`, o la misma ventana del aviso | Hoja | Columna derecha o la ventana |
| En Mis clases | `/mis-clases` | Su propio bloque | Su propio bloque |

- **El horario.** La clase llena ya se toca y abre su lista: por día, «Llena» y debajo «Lista de espera ›»; en computadora, donde las demás dicen «Reservar», «Lista de espera» en letra subrayada; en la semana, la celda «Llena» se toca. «Ya pasó» y «Reservas cerradas» siguen sin tocarse. La clase donde está anotada va en carbón con el ícono de personas: «Estás en la lista» por día, «En lista» en la semana y «Ver» en computadora. La clase con su lugar apartado dice «Tu lugar te espera» en tierra con el ícono de boleto, **sin reloj** («Te espera» con contorno en la semana; «Verlo» en computadora): el reloj va en el renglón de arriba del horario. En «cambiar de clase» la clase llena sigue sin ofrecer la lista.
- **Esta clase está llena.** La forma de «la clase ya no se puede reservar» (el ícono en círculo y el título al centro). Dos renglones con ícono, al centro como grupo (en computadora, en un recuadro blanco): «Te avisamos si alguien cancela» y «Tendrás **30 minutos** para tomar el lugar»; para todas, «El lugar es de **quien lo reserve primero**». Los minutos se dicen como frase: «15 minutos», «1 hora», «2 horas». Abajo, «Otras clases de hoy con lugar», en renglones que se tocan. «Anotarme en la lista de espera» y, chico, «Anotarte no usa clases.». Sin clase para ese día: el botón apagado, «Para anotarte necesitas tener una clase disponible para ese día.» y «Ver paquetes». Con el paquete en pausa, lo mismo que Elegir lugar: la frase de la pausa y «Quitar la pausa»; también en «Se acabó el tiempo» (decidido el 2026-12-05).
- **Estás en la lista: el título dice lo que acaba de pasar.**
  - Recién anotada: palomita y «Ya estás en la lista.», sin frase debajo.
  - Al volver a abrir la clase: «Sigues en la lista.» y «Aún no hay lugar. Te avisamos en cuanto se libere uno.».
  - Si llega desde el aviso «Se liberó un lugar» (para todas) y ese lugar ya lo tomaron: «Ese lugar ya lo tomaron.» y «Sigues en la lista. Te avisamos si se libera otro.». La liga de ese aviso lleva una marca para distinguirlo de volver a abrir la clase.
  - Debajo, al centro: «Vas en el **lugar 2** de la lista» (solo con el ajuste encendido), «Tendrás **30 minutos** para tomarlo» o «Será de **quien lo reserve primero**», y «No usas clases hasta tomar el lugar». «Ver mis clases» y «Salir de la lista».
  - **«Salir de la lista» no pregunta:** «Saliendo de la lista…» y regresa a «Esta clase está llena».
- **Con lugar libre, la clase abre Elegir lugar aunque esté anotada** (el lugar para todas, o el que se libera cuando no hay a quién ofrecerlo). Reservar la saca de la lista sin cobrar dos veces.
- **Se liberó tu lugar.** El aviso cerrado en la línea no cambia de forma: el reloj grande, «Te lo guardamos hasta las 7:39 AM» («hasta la 1:10 PM» a la 1, también en el aviso; 2026-12-05), lo que le cuesta y «Tomar mi lugar» y «No lo quiero» (el mismo nombre en todos lados; antes Mis clases decía «Ya no puedo»). Lo que le cuesta: «Usas 1 clase de tu paquete y te quedan 5», «Usas tu última clase» o «Va con tu Ilimitado». Mientras toma, «Tomando tu lugar…» y el otro botón apagado.
  - **Sin clase para ese día mientras el lugar la espera** (decidido por el usuario el 2026-12-03): «Tomar mi lugar» sale apagado y el renglón de lo que le cuesta dice por qué, con la misma frase de Elegir lugar («Ya no te quedan clases.», «Ese día tu paquete está en pausa.»…) y «Ver paquetes» cuando aplica. Puede comprar y volver antes de que se acabe su tiempo.
  - **El estudio sacó de uso el reformer apartado y no queda otro** (decidido por el usuario el 2026-12-03): la ventana pasa a su final, sin reloj: «No se pudo tomar el lugar.», «Ese reformer salió de uso y la clase quedó llena. Si se libera otro lugar, te avisamos.» y «Ver el horario». Sigue en la lista con su turno (regla 7).
  - Si al tomarlo ya no tenía clase: «No se pudo tomar el lugar.», «Ya no tienes una clase disponible para ese día. El lugar pasó a quien seguía en la lista.», «Ver paquetes» y «Ver el horario».
  - «No lo quiero» después de tomarlo en otro aparato: «Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.».
  - La ✕ lo cierra sin soltar el lugar y deja, solo en Reservar, un renglón arriba del horario: «Se liberó tu lugar», la clase, «Te quedan 26:41» y «Verlo».
  - Dos lugares a la vez: uno por uno, primero el que vence antes. Arriba, «Lista de espera · 1 de 2», y abajo «También se liberó tu lugar del jueves 3 a las 10:00 AM. Te lo enseñamos enseguida.».
- **Se acabó el tiempo.** Un solo texto, llegue como llegue: «Ese lugar pasó a quien seguía en la lista. No se usó ninguna clase de tu paquete.». «Anotarme otra vez» y, de segundo, «Ver el horario». Si ya no puede anotarse: «Ver el horario» y «Para anotarte otra vez necesitas tener una clase disponible para ese día.» con «Ver paquetes». Si llega desde el aviso, el correo o la campana con la hora ya pasada, también las otras clases de ese día con lugar. Con el aviso abierto cuando el reloj llega a cero, la misma ventana cambia a esto; «Anotarme otra vez» sale solo si tiene clase para ese día (decidido por el usuario el 2026-12-03).
- **En Mis clases**, en su propio bloque, «Lista de espera», debajo de sus reservas, con su número. Celular: «Te avisamos si se libera un lugar. Anotarte no usa clases.» y un renglón por clase con «Salir». Computadora: renglones ligeros bajo los boletos, sin talón, y en la columna derecha «Anotarte en una lista de espera no usa clases.». «Salir» tampoco pregunta («Saliendo…» y el renglón se va). «Después» cuenta solo reservas. Con su lugar liberado, sube arriba de todo, antes de «Tu próxima clase»: la clase, el reformer, «Te quedan 26:41» en tierra, «Tomar mi lugar» y «No lo quiero» (en computadora, un boleto con su reformer en el talón).
- **Los errores** van bajo su botón, con ícono y letra en tierra, sin caja: «No pudimos anotarte.», «No pudimos sacarte de la lista.» o «No pudimos tomar tu lugar.», cada uno con «Revisa tu internet e inténtalo otra vez.».
- El reloj de la oferta cuenta con la hora del servidor; con 5 minutos o menos, en tierra.
- «Esta clase está llena» y «Se acabó el tiempo» enseñan las clases de ese día que sí tienen lugar.

### Paquetes

Cerrada el 2026-12-02 en celular y computadora (Qfe894A7… v3, grupo B; antes, primera pasada: `ELECCIONES-3.md`).

| Pantalla | Dirección | Celular | Computadora |
|---|---|---|---|
| Paquetes | `/paquetes` | Paquetes (Qfe894A7… v3) | Paquetes (Qfe894A7… v3) |
| Ver movimientos | `/paquetes` | Hoja que sube | Ventana al centro, de 560 px |

- **Tu paquete,** en un boleto con el talón carbón (el número y «clases»). Lo que dice, según el caso:
  - con clases: «7 · clases te quedan · de 8 · vence 30 dic»; por vencer, «vence en 5 días» en tierra, salvo que tenga otro paquete que lo siga: entonces la fecha de siempre, sin tierra, como Mis clases, el menú y Tu cuenta (sus clases siguen con el otro; decidido por el usuario el 2026-12-05);
  - Ilimitado: «Paquete ilimitado · vence 30 dic»;
  - en pausa: «7 · clases, en pausa · de 8 · vence 30 dic», con el número apagado, y un renglón «En pausa · sigue el 16 dic» con el copo (pausa hasta el 15: dice el día en que sigue) que lleva a Mis clases (H3, 2026-12-04);
  - con una pausa aceptada que todavía no empieza: como «con clases», y el renglón «Pausa aceptada» con «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.», que lleva a Mis clases;
  - se le terminó: «0 · clases te quedan · Se terminó»;
  - nunca ha tenido: «Aún sin paquete · Elige el tuyo»;
  - con una solicitud de congelar en revisión: como «con clases», y el renglón «En revisión», que lleva a Mis clases (sin aviso abajo);
  - con uno en fila: el que está usando, y un renglón «Después: Paquete 12 clases», sin la frase; el de la fila no cuenta para «varios» ni para «empieza otro día»;
  - con varios paquetes a la vez: «14 · clases te quedan · en 2 paquetes», y dentro, uno por renglón («2 de 8 clases · vencen el 12 dic») y «Se usan primero las que vencen antes.»; con otro en fila, también «Después: Paquete 3 clases» (el primero de la fila, sin los que ya no tienen clases, como Mis clases); con todos los que corren en pausa hoy, la pausa como con uno: «15 · clases, en pausa · en 2 paquetes» con el número apagado y «En pausa · sigue el 29 nov» (el día más próximo en que vuelve a poder usar uno; decididos por el usuario el 2026-12-05);
  - un paquete que empieza otro día: «8 · clases te esperan · Empieza el 7 dic», y abajo «Empieza el lunes 7 de diciembre. Ya puedes apartar clases de ese día en adelante.». Así se ve también uno de la fila cuyo paquete de adelante empieza otro día y ya no tiene clases (el caso raro de la regla 1, 2026-12-05).
- **El pie del boleto:** solo «Ver movimientos»; sin paquete, sin pie. «Congelar», «Quitar la pausa» y la solicitud viven en Mis clases (H3, 2026-12-04).
- **La tarjeta del saldo del menú de computadora** dice lo mismo que el boleto, salvo dos casos: en pausa, «7 · clases, en pausa · Sigue el 16 dic» con el copo y el número apagado; con uno en fila, la suma de todas sus clases, como Tu cuenta: «20 · clases te quedan · en 2 paquetes» (en pausa, el número sumado con «Sigue el…»). Con varios a la vez y todos en pausa hoy, igual: el número sumado, apagado, con el copo y «Sigue el 29 nov» (2026-12-05).
- **Lo que vende el estudio:** «Sin contratos, sin permanencia» y «Más clases» («Elige tu paquete» si nunca ha tenido).
  - Celular: en lista, una tarjeta por paquete con su nombre, su vigencia, su precio y su precio por clase.
  - Computadora: al centro, «¿Cuántas clases quieres?» con una ficha por paquete (el número y, abajo, su nombre sin el número: «8 clases de mañana» → «clases de mañana», «Clase muestra» → «muestra»; con más de seis, dos renglones). La elegida sale en grande, con «Para venir 2 veces por semana.» y sus palomitas; abajo, «Lo que te sale cada clase» en barras. Abre con el recomendado elegido. A la derecha, «Tu paquete» y «Bueno saber».
  - El recomendado lleva su sello tierra y no va en carbón, en toda la app.
  - «Para venir N veces por semana» se calcula: las clases entre las semanas de vigencia; si la parte decimal es menor a 0.3, hacia abajo; mayor a 0.7, hacia arriba; en medio, «N o N+1». Ilimitado: «Para venir las veces que quieras». Una sola clase: no sale (se dice su subtítulo).
  - Sin paquetes a la venta: «Por ahora no hay paquetes a la venta.» y «Escríbenos y te ayudamos a conseguir el tuyo.».
- **Bueno saber,** en una tarjeta con tres renglones: «Antes de venir», «Si no puedes ir» y «Si viajas», con los valores de las reglas.
- Sin comprar: con el 3 cada paquete abre la compra, y llegan «Regala clases» y «¿Te regalaron una? Actívala aquí». La clase muestra solo sale a quien no ha tomado clase.
- **Ver movimientos:** «Tu paquete», «Tus movimientos.» y su resumen («Te quedan 7 de 8 · vence 30 dic»). Cada paquete en su tarjeta blanca, lo más nuevo arriba, con «te quedan 7» arriba a la derecha. Cada renglón: un ícono, qué pasó, el detalle y, a la derecha, solo lo que cambió (−1, +1; en tierra solo lo que regresó a su paquete, y lo demás en carbón, también el +12 del paquete que recibió) y cuándo. Renglones: recibió su paquete («Te lo registró el estudio»; con el 3, «Compraste»), reservó, canceló a tiempo (regresó), canceló tarde (no regresa), el estudio canceló la clase (regresó), la pausa (entró en pausa; el estudio aceptó la solicitud) y lo que el equipo ajustó. De los paquetes que ya terminaron sale solo el último, cerrado («Paquete anterior · 8 clases · lo terminaste el 27 nov»), y se abre al tocarlo; los más viejos no salen (el historial completo lo tiene el equipo en el panel). Abajo: «Aquí sale cada clase que reservas o cancelas y cada paquete que recibes.».

**Desde el panel (Ajustes › Paquetes, 2026-12-07).** Gerencia crea, cambia (nombre, renglón de apoyo, precio de $1 a $99,999 en pesos enteros, clases, vigencia, recomendado, lugar en la lista) y deja de vender o vuelve a vender; nada se borra. Un paquete a $0 no existe: se da como cortesía. Uno solo es el recomendado, y nunca la clase muestra (cualquier otro sí). La clase muestra es fija: se cambia su precio, nombre, vigencia y si se vende, no cuál es (que ya la tomó se revisa por tipo de paquete, no por nombre). **La muestra es una vez por persona, por cuenta y por celular** (2026-12-08): si otra cuenta con los mismos dígitos de celular ya la tuvo, aunque esté dada de baja, no se da, ni vendida ni de cortesía («Ya tomó la clase muestra con otra cuenta (mismo celular): …», con el nombre de esa cuenta, solo para el equipo); sin celular no se compara. La ficha la enseña apagada con ese nombre y la app no le ofrece «¿Primera vez?». Dos ventas a la vez a dos cuentas del mismo celular pueden pasar las dos (riesgo aceptado). Lo ya comprado no cambia; quien estaba cobrando con el precio de antes recibe «El precio de ese paquete cambió», y si cambiaron las clases o la vigencia que enseñaba su hoja, «Ese paquete cambió». Si se cambia la vigencia y los Términos dicen la de antes («vigencia de 30 días»), la respuesta lo avisa con un botón a esa sección; el texto no cambia solo. Lo que deja de venderse sale de Paquetes, de recepción y de la web. Recepción los ve sin cambiarlos. «Cuántas alumnas lo tienen» cuenta solo las que lo usan hoy: activas, con clases de ese paquete y sin vencer (decidido por el usuario el 2026-12-08).

### Avisos y cuenta

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Tu cuenta | `/cuenta` | `cuenta`, `cuenta-fin` | Página propia en mosaico, que abre «Cuenta» del menú (cuarta vuelta de Fable, `b4`) |
| Tus avisos | `/avisos` | `avisos11`, `avisos11-vistos`; sus estados, pantalla G del 2f (X1Mvrd… v3) | La bandeja de la campana (pantalla F, `camp-pc`); la dirección enseña la página de avisos de computadora (pantalla F, `avpc-a`) |
| Mis datos | `/cuenta/datos` | Paquete 2f, pantalla A (`ELECCIONES-2F.md`, X1Mvrd… v3) | Pantalla A, centrada |
| Cambiar tu correo | `/cuenta/datos` | Pantalla B (hoja, dos pasos) | Pantalla B (ventana chica) |
| Tu salud | `/cuenta/salud` | Pantalla C, página propia | Pantalla C: ventana sobre Mis datos (2026-12-04) |
| Borrar lo de salud | `/cuenta/salud` | Pantalla C, la pregunta en ventana sola | La misma |
| Elegir qué me avisan | `/cuenta/avisos` | `avisos9`, `avisos9-fin`, `avisos9-cero`; sus estados, pantalla G del 2f (X1Mvrd… v3) | La misma página de avisos de computadora (pantalla F, `avpc-a`) |
| Escríbenos | `/cuenta/escribenos` | `esc3` de la tercera vuelta de pantallas compartidas (cerrado el 2026-12-02) | `esc3pc`: los temas al centro y la columna del estudio con tres renglones que se tocan |
| Términos y privacidad | `/cuenta/politicas` (también sin cuenta; `?ver=privacidad`) | Pantalla D: secciones que se abren (2026-12-04) | Pantalla D: todo corrido con el índice fijo a la derecha |
| Pon LÜMA en tu inicio | `/instalar` (sin cuenta; 2026-12-02, antes `/cuenta/instalar`) | Pantalla E, con sus seis casos | Pantalla E: el QR al centro (2026-12-04) |

- **Tu cuenta (celular):** tu nombre con tu inicial y «Tu paquete» como número con una ficha por clase (2026-12-02, deja el aro; tocarlo lleva a Paquetes), Mis datos, Avisos, Pon LÜMA en tu inicio, Escríbenos («Te contestamos por WhatsApp», un renglón del grupo «Ayuda» que también es tarjeta del mosaico de computadora; 2026-12-06), Términos y privacidad y «Cerrar sesión». «Avisos» lleva a Elegir qué me avisan (`/cuenta/avisos`), no a la bandeja (2026-12-04). La campana va arriba a la derecha, como en Reservar, Mis clases y Paquetes; al tocarla, Tus avisos crece desde ella y trae una ✕ en su lugar.
- **Tu cuenta (computadora, 2026-12-02):** se abre con «Cuenta» del menú. Va en mosaico, con «Hola, <nombre>» arriba del título. Arriba, tú (inicial, nombre, correo, celular y «Mis datos») y tu paquete como número con una ficha por clase (tocarlo lleva a Paquetes); abajo, una tarjeta por renglón del menú, «Tu próxima clase» con «Ver mi reserva» si tiene una, y «Cerrar sesión» con «Entraste con <correo>» al lado. Abajo va también la tarjeta «LÜMA en tu celular», con un QR: «Apunta la cámara y ábrela ahí. Te decimos cómo ponerla en tu inicio.». El QR lleva a `https://<ALUMNA_HOST>/instalar`, la página «Pon LÜMA en tu inicio», **que abre sin cuenta** (decidido por el usuario el 2026-12-02): en iPhone la app instalada no comparte la sesión con Safari, así que pedir entrar antes de instalar la haría entrar dos veces; entra una sola vez, ya dentro de la app. Ningún navegador instala desde un enlace: en Android la página trae el botón «Instalar LÜMA» (la ventana del propio teléfono) y en iPhone, los pasos. El QR se dibuja en el servidor como SVG con `qrcode`. La tarjeta la construye el 2f (tarea 15b).
- **El dibujo de la cuenta** (paquete 2f, cerrado el 2026-12-04): `research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2F.md` y la sección I de `CORRECCIONES-CODIGO.md` de esa carpeta (D-28), artifact X1Mvrd… v3, que se arma con `node herramientas\arma.cjs f1`.
- **Los avisos de «Listo» de la cuenta salen arriba** (2026-12-04), no abajo como en el resto de la app: Mis datos, cambiar el correo y Tu salud, en los dos anchos. En computadora van centrados sobre el panel. Así no tapan «Cerrar en todos mis dispositivos» ni la barra de abajo.
- **Mis datos:** cada dato es un renglón con «Cambiar» (nombre y apellido, celular, cumpleaños, correo). «Cambiar» abre una hoja (ventana chica en computadora) con solo ese campo, «Guardar» y «Cancelar». Abajo, el recuadro «Tu salud» con la fecha del permiso («Nos diste tu permiso el 12 de octubre de 2026.» y «Actualizar»); sin permiso, «Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.» y «Llenarlo». Después, «Cerrar en todos mis dispositivos», de contorno: no pregunta. Al final, «¿Quieres borrar tu cuenta? Escríbenos», donde «Escríbenos» abre el WhatsApp del estudio (2026-12-04). En computadora, la columna (560 px) va centrada.
  - **Solo se borra lo de salud** (2026-12-04). Borrar la cuenta no se hace desde la app: se pide por WhatsApp.
- **Cambiar el correo** (2026-12-04): dos pasos en la misma hoja. Paso 1: «Tu correo nuevo» y «Enviarme un código». Paso 2: el código de 6 números, que se confirma solo al sexto, como en Entrar, con «Reenviar en 0:30» (cuenta hacia atrás), «Escribir otro correo», «Mientras, sigues entrando con <correo de ahora>.» y «¿No te llega? Búscalo en Spam o en Promociones.» (sirve también cuando el correo nuevo ya tiene cuenta y no se mandó nada). Los textos de error son los de Entrar (el del tope y el de los intentos, decidido por el usuario el 2026-12-04). Con «Ese correo ya tiene una cuenta en LÜMA…», «Escríbenos» abre el WhatsApp del estudio.
- **Tu salud:** los mismos campos de Conócete, con lo guardado; la casilla del permiso nace sin marcar cada vez. Arriba dice desde cuándo: «Nos diste tu permiso el 12 de octubre de 2026.» o, si lo borró, «Borraste tus datos de salud el 20 de noviembre. Si quieres, cuéntanos de nuevo.» (`getHealth` entrega las dos fechas; la del borrado se sumó el 2026-12-04). Ya no dice quién lo ve (2026-12-04; sección 11). «Borrar mis datos de salud» (solo si tiene datos con permiso) pregunta en una ventana sola, con lo que pasa y el botón seguro primero («No, dejarlos» y «Sí, borrar»); nunca encima de otra ventana. Borrar deja la lesión y lo de embarazo como «no contestó» y retira el permiso; el contacto de emergencia se queda. Con el permiso retirado, nadie lee lesión ni embarazo: `getHealth` los devuelve vacíos aunque quedara algo en la base (decidido por el usuario el 2026-12-01). El Aviso de privacidad de arranque dice que lo borrado puede quedarse un tiempo en las copias de seguridad de la base, hasta que se renuevan solas (una base que ya tiene `textosLegales` guardado no lo recibe sola: se agrega desde el panel, con su versión); el celular de emergencia se enseña sin lada, como el de Mis datos (los dos, decididos por el usuario el 2026-12-05).
  - **En celular es página propia; en computadora, una ventana sobre Mis datos** (elegido el 2026-12-04, contra la página propia). «Actualizar» la abre ahí mismo. `/cuenta/salud` en computadora (a esa dirección lleva «Anotarlo tú misma» de Escríbenos) enseña Mis datos con la ventana abierta, y la dirección pasa enseguida a `/cuenta/datos` sin recargar (si recarga, queda Mis datos sin la ventana; decidido por el usuario el 2026-12-04, para no perder el aviso de «Listo»). Al guardar o borrar, la ventana se cierra y el aviso sale arriba.
- **Avisos en computadora: una sola página** (elegido el 2026-12-04, contra dos páginas como en celular): la bandeja al centro («Cuenta · Avisos», «Tus avisos» y «N nuevos») y «Qué te avisamos» en la columna derecha. **Las dos direcciones, `/avisos` y `/cuenta/avisos`, enseñan esa misma página en computadora**, sin redirección y sin cambiar la dirección (aprobado por el usuario el 2026-12-05). En celular siguen siendo dos páginas: `/avisos` es Tus avisos (con la ✕ donde estaba la campana y «Elegir qué me avisan» abajo) y `/cuenta/avisos` es Elegir qué me avisan. Abrir la bandeja marca los avisos como vistos: en computadora, al abrir la bandeja de la campana o cualquiera de las dos direcciones; en celular, solo `/avisos`. «Elegir qué me avisan» de la campana y «Avisos» de Tu cuenta llevan a `/cuenta/avisos`.
- **La bandeja** (campana de computadora, Tus avisos y la página de computadora): «Nuevos» (con un punto tierra en el ícono) y «Antes»; si todo está visto, «Ya los viste»; sin avisos, «Aquí llegan tus avisos.». Cada aviso lleva su ícono, su título, su texto y cuándo llegó («Hace 3 min», «Ayer», «Sáb 28», «3 oct»), y al tocarlo abre su pantalla. «Se liberó tu lugar» con la oferta en pie dice cuánto le queda («Te quedan 27 min para tomarlo») y, en la página, trae «Tomar mi lugar», que abre la clase. Mientras carga, nada el primer segundo y después un esqueleto; si no se pudo cargar, «No pudimos cargar tus avisos.», «Revisa tu internet y vuelve a intentar.» y «Reintentar» (2026-12-04).
- **Elegir qué me avisan:** «Por dónde» trae En la app y Correo (bajo «Correo», su correo). «De qué» trae Recordatorio de tu clase, Se liberó un lugar y Tu paquete está por vencer. Abajo, «Si el estudio cancela tu clase o contesta tu pausa, te avisamos siempre por donde tengas prendido.». Con los dos canales apagados: «Con los dos apagados, tus avisos solo quedan en la campana.» (2026-12-04). **«En la app» es de la cuenta, no del aparato** (2026-12-04): se prende para todos sus aparatos, y cada aparato necesita además el permiso de su navegador. En computadora se llama «En esta computadora» y abajo dice «Avisos de tu navegador». Según el aparato:
  - **Prendido y con permiso aquí:** el interruptor prendido.
  - **Apagado:** el interruptor apagado; si este aparato aún no tiene permiso, abajo dice «Al prenderlo, tu navegador te pide permiso». Prenderlo pide el permiso en ese mismo toque.
  - **Prendido en la cuenta, sin permiso aquí:** el interruptor prendido y, abajo, «En este celular todavía no · Activar aquí» («En esta computadora…»), que pide el permiso. Sin lista de aparatos.
  - **Guardando:** el interruptor deshabilitado, con «Guardando…». **No se guardó:** el interruptor regresa y sale «No pudimos guardar el cambio. Inténtalo de nuevo.».
  - **Dijo que no al permiso** (en ese momento): el interruptor se queda como estaba la cuenta, y abajo solo «No se prendieron porque dijiste que no. Si cambias de opinión: …» con cómo activarlo. Si lo estaba prendiendo (la cuenta apagada), queda apagado. Si la cuenta ya estaba prendida y tocó «Activar aquí», la cuenta sigue prendida (apagarla le quitaría los avisos de sus otros aparatos) y ese texto sale en lugar de «todavía no · Activar aquí» (decidido el 2026-12-05). **Bloqueado** (al abrir): «Bloqueados» en lugar del interruptor y «Cómo activarlos: … Mientras, te llegan por correo.». En celular: «En los ajustes de tu celular: Notificaciones, LÜMA y "Permitir".»; en computadora: «Toca el candado junto a la dirección, entra a "Notificaciones" y elige "Permitir".».
  - **iPhone o iPad sin LÜMA en su inicio:** sin interruptor, «Hace falta tenerla en tu inicio» y «Pon LÜMA en tu inicio para recibirlos» con «Ver cómo», que lleva a `/instalar`.
  - **Navegador que no puede:** sin interruptor, «Este navegador no puede mostrar avisos» y «Aquí te llegan por correo.».
- **Escríbenos** (dibujo cerrado el 2026-12-02; construido el 2026-12-06): «¿En qué te ayudamos?» y los cuatro temas, cada uno con su ícono en tierra; cada tema se abre en su lugar con «Quizá ya está aquí» (ligas a Mis clases o a Tu salud, según el tema), «Tu mensaje ya va empezado: «…»» y el botón principal «Escribir por WhatsApp», que abre el chat del estudio con el mensaje ya escrito. **Celular:** abajo, «¿Prefieres llamar?» y el botón de contorno «Llamar al 998 …». **Computadora:** en la columna derecha, la foto del estudio, «El estudio» / «Aquí estamos.» y tres renglones que se tocan, con su ícono en tierra y el dato siempre escrito: WhatsApp («Abrir el chat», con el mensaje de «Otra cosa»), Teléfono («Llamar») y Dónde (la calle y la ciudad, «Abrir en Maps»).
  - Todo sale de «Datos del estudio»: el WhatsApp, el teléfono, la calle, la ciudad y el enlace del mapa (sin enlace, una búsqueda de Google Maps con la dirección guardada). Lo que falta no sale: sin WhatsApp, ni el botón ni «Abrir el chat»; sin teléfono, ni «¿Prefieres llamar?» ni «Llamar»; sin calle, ni «Dónde». Los números se escriben sin lada, como en Mis datos; las ligas llevan el +52 (2026-12-06).
  - «Tu paquete» de «Quizá ya está aquí» dice el saldo de hoy: «Vence el 30 de diciembre y te quedan 7» (Ilimitado: «Ilimitado, vence el …»; sin clases: «Ya no te quedan clases»); sin paquete, no sale. «Tus recibos» llega con el 3.
  - «Una lesión o embarazo» lleva a **Tu salud** (`/cuenta/salud`), no a Mis datos (aprobado el 2026-12-01). Su renglón dice «Anotarlo tú misma» / «En Mis datos; solo lo ven tu coach y la gerencia», como el dibujo (2026-12-06).
  - **Sin horario de atención** (2026-12-06): el dibujo final no lo trae. Si las dueñas contestan el WhatsApp en un horario (sección 11), se agrega el campo «Horario del WhatsApp» a «Datos del estudio» y Escríbenos lo enseña.
- **Términos y privacidad:** los textos de `textosLegales` (sección 3), en página propia, con pestañas cortas y cada título en un renglón; la pestaña va en la dirección (`?ver=privacidad`). **Abre también sin cuenta**, sin el armazón, y también con la primera vez a medias: la casilla de Tus datos abre cada texto en otra pestaña antes de aceptarlo (D-62, 2026-12-11); con cuenta se llega desde el menú (aprobado el 2026-12-01). Es la única página de la app que se ve sin terminar la primera vez. Sin armazón, cambiar de pestaña recarga la página: si mientras terminó su cuenta en la otra, ya sale con su barra y su menú.
  - **Cómo se ve** (2026-12-04): dos pestañas cortas («Términos», «Privacidad») que son ligas (`aria-current`), el título («Términos y condiciones», «Aviso de privacidad»), «Última actualización: <fecha>» y la intro. **Términos va sin intro** (D-62, 2026-12-11), en la app y en la web: se aceptan con la casilla de Tus datos. El ajuste la puede traer vacía solo en Términos; Privacidad siempre lleva la suya. Las palabras antes de los dos puntos van en negritas: las pone la página, no el texto guardado (al inicio de un párrafo o de un punto, hasta unos 40 letras). **En celular, secciones que se abren**, todas cerradas al llegar (elegido el 2026-12-04, contra todo corrido con índice). **En computadora, todo corrido** en una columna de unos 620 px, con el índice «En esta página» fijo a la derecha que marca la sección que se está leyendo. Con cuenta va dentro del armazón; sin cuenta, solo con la marca y «Entrar»; con la primera vez a medias (las ligas de la casilla), solo con la marca.
- **Instalar** (`/instalar`, 2026-12-04): **abre sin cuenta y sin menú** (2026-12-02), con o sin sesión. Arriba, «Pon LÜMA en tu inicio.» y, según el aparato:
  - **iPhone con Safari:** los pasos siguen su versión (D-62, 2026-12-11). Safari 27 o más, «En iPhone · 4 toques»: Toca el menú de la página · Elige Compartir · Toca **Agregar a Inicio** · Toca **Agregar** («Deja encendido "Abrir como app web"»). Safari 26: igual, pero empieza en •••. Safari 18 o anterior, «En iPhone · 3 toques»: Compartir · Agregar a Inicio · Agregar. Después, «¿No te aparece "Agregar a Inicio"?», que se abre, y «¿La abriste desde otra app? Ábrela en Safari.» con «Copiar la liga» (es una ayuda a la vista, no se detecta; aprobado por el usuario el 2026-12-11).
  - **iPhone desde otra app o navegador** (2026-12-11; la lista está en `src/lib/alumna/instalar.ts`: Instagram, Facebook, TikTok, Chrome, Firefox, Opera, Brave y otros), **o que no dice su versión de Safari:** «Primero ábrela en Safari», «Desde aquí no se puede.», tres pasos y «Copiar la liga». Ahí la hoja y la tarjeta de Reserva hecha no salen.
  - **Android con el botón:** si el navegador lo ofrece (`beforeinstallprompt`), «Instalar LÜMA» abre la ventana del teléfono; abajo, «¿No pasa nada al tocarlo?», que se abre con los pasos del menú.
  - **Android sin el botón:** «En Android · 3 toques», los pasos.
  - **Ya instalada** (abierta desde el inicio): «Ya tienes LÜMA en tu inicio.» e «Ir a reservar».
  - **En computadora:** el mismo QR de Tu cuenta, al centro, con «Ábrela en tu celular.», la dirección escrita para quien no pueda escanear e «Ir al horario». La tarjeta «LÜMA en tu celular» de Tu cuenta lleva aquí.
  - Al final de los pasos: «Ábrela desde tu inicio. Te pedirá entrar una vez.»
  - **Los textos de iPhone son los de su versión** (2026-12-11; antes, solo los de iOS 26) y valen también para la hoja «Pon LÜMA en tu inicio» que sale tras la primera reserva (2c): la acción se llama «Agregar a Inicio», y en el último paso de iOS 26 y 27, «Deja encendido "Abrir como app web"».

## 6. Lo visual y la accesibilidad

- **La línea de la web**, con los valores de «como abre» de los artifacts (`linea.css` y `pantallas.js`):
  - fondo marfil (`#f9f3e8`) y tarjetas blancas de radio grande (24 px), con sombra suave;
  - botón principal en pastilla carbón (`#2c2c2c`) que pasa a tierra (`#9c5449`) al pasar el cursor o al tocarlo; secundario de contorno carbón, que se llena de tierra al pasar el cursor; los dos se hunden un poco al tocarlos;
  - campos en pastilla blanca con contorno fino; etiquetas en mayúsculas espaciadas (12 px, `.2em`);
  - Young Serif en títulos, horas y números; Outfit en el texto, de 17 px.
  - Títulos de 40 y 28 px en computadora, como se cerró.
- **Tierra solo de acento:** lo elegido al tocarlo, el subrayado, el «Último lugar», el aviso de código equivocado. Salen «tierra en lo que se toca», el beige `#efe7d6` de los recuadros y el botón secundario gris.
- **Para avisar:** ícono, letra y línea fina. Sin cajas, franjas ni pastillas rellenas de color. El copo va en azul apagado (`#557a96`).
- Efectos aprobados:
  - el subrayado que se dibuja al pasar el cursor por una liga;
  - lo elegido pasa por tierra al tocarlo y se queda en su color;
  - las piezas suben al entrar a una pantalla;
  - las casillas del código se sacuden si el código no es;
  - el talón que se corta (Reserva hecha y Pago listo) y los papelitos (Pago listo y la meta; en Reserva hecha ya no, D-23);
  - el boleto de Reserva hecha que se inclina con el dedo o el cursor y la luz que lo sigue (D-23);
  - el número que sube contando (saldo, clases de Tu camino, el reloj de la oferta);
  - las palomitas que se llenan una por una (Sin clases);
  - precios, planes y paquetes que crecen al pasar el cursor, y los demás se apagan;
  - transiciones de vista entre pantallas.
  - Sale «la luz ámbar que sigue al cursor». La campana que crece hasta ser Tus avisos se revisa en la primera pasada de Fable.
- Con «reducir movimiento» activado, todo queda quieto.
- En computadora nada crece con el monitor: el contenido tiene un ancho máximo y va centrado. El menú de un lado se queda fijo; desde 1024 px siempre cabe.
- Botones y renglones que se tocan de al menos 44 px de alto, letra de lectura de 16 px o más, contraste AA. Ninguna acción depende de un enlace chico subrayado.
- El contacto, la dirección y los textos legales salen de los ajustes; las fotos de las coaches, de su ficha.
- Manifiesto con el ícono elegido en Ajustes › Ícono (la Ü sobre tierra, marfil, arena o carbón; los PNG los hace `scripts/hacer-iconos.ts`). El ícono de los avisos y el del iPhone (`/apple-icon.png` por la dirección de la alumna) también. **Quien ya la instaló** (documentación revisada el 2026-12-07): en Android, Chrome lo cambia solo, en uno o dos días, y si el dibujo cambia mucho le pregunta si lo acepta (web.dev, «How Chrome handles updates to the web app manifest»); en computadora sale «Revisar actualización de la app» en el menú; en iPhone no cambia hasta que quite la app y la vuelva a agregar (Apple no lo documenta; WebKit, reporte 216197). El de los avisos cambia en todas. El service worker es mínimo: recibe los avisos y enseña una pantalla de «sin conexión». No guarda el horario.

## 7. Avisos

Todos llegan a la campana. Si la alumna apaga el correo, deja de recibir correos de avisos: ninguno se salta su interruptor.

El código para entrar no es un aviso: lo pide ella en ese momento y sin él no puede entrar, así que sale siempre y no aparece en «Elegir qué me avisan».

| Aviso | Correo | App | Interruptor |
|---|---|---|---|
| Código para entrar | siempre (no es un aviso) | no | ninguno |
| Reserva hecha o cambiada (por el estudio o por su compra; R21 y R23, 2026-12-20) | no | sí (aviso emergente) | ninguno |
| Recordatorio 3 h antes | solo si no le llegó a la app | sí | Recordatorio de tu clase |
| Se liberó tu lugar | solo si no le llegó a la app | sí | Se liberó un lugar |
| Se liberó un lugar (para todas, regla 7) | solo si no le llegó a la app | sí | Se liberó un lugar |
| Se acabó el tiempo | no | sí | Se liberó un lugar |
| El estudio canceló tu clase (si el equipo escribió algo en «Qué les decimos» al cancelar la clase o cerrar el día, va al final: «Mensaje del estudio: …»; nunca el motivo de un horario nuevo; 2026-12-10) | sí | sí | solo los de canal |
| Cambiamos tu lugar (un reformer salió de uso; 2026-12-07) | solo si no le llegó a la app | sí | solo los de canal |
| Pausa aceptada o no | sí | sí | solo los de canal |
| Vence en 5 días · te quedan 2 clases | solo si no le llegó a la app | sí | Tu paquete está por vencer |
| Lograste una meta | no | sí (aviso emergente, R23) | ninguno |
| Cambió el permiso de salud (cambio de fondo) | no | sí (aviso emergente, R23) | ninguno |
| Cambió cuándo cancelar sin costo, o ya no cambia (solo si Gerencia lo pide al guardar) | no | sí (aviso emergente, R23) | ninguno |

- **Todo aviso de la campana sale también como aviso emergente** en el celular o la computadora (R23, decidido por el usuario el 2026-12-20): los que antes eran «solo campana» (reserva hecha o cambiada, meta, cambió el permiso de salud, cambió la regla de cancelar) ya van por la app, sin correo. Valen sus interruptores y el permiso del aparato; los de la campana del panel del equipo no entran.
- Un aviso sale por un canal si la tabla lo marca, el canal está encendido y su tipo está encendido.
- **Términos y Privacidad no tienen aviso** (bloque 6, 2026-12-08): un cambio de fondo se acepta en una pantalla al entrar (sección 3). El del permiso de salud va a quien lo dio y no lo retiró.
- **Cuándo cancelar sin costo** (`regla_cambia`, sección 4): «Cambia…» o «Cambió…» va a las alumnas activas que aceptaron los términos, una vez por cambio; «Ya no cambia…», solo a las que tenían el aviso del cambio que se quitó.
- **El correo solo cuando hace falta** (decidido el 2026-12-01, plan del 2e, lectura 18): la reserva la ve en la pantalla al hacerla. «Solo si no le llegó a la app» quiere decir que sale por correo si no tiene aparato con avisos, si apagó «En la app» o si el aviso al celular falló. Así el plan gratis de Resend (100 correos al día) alcanza y no se come el cupo de los códigos para entrar.
- El recordatorio no sale si reservó con menos de 3 horas.
- «Vence en 5 días» solo sale si le quedan clases. «Te quedan 2 clases» sale una vez cada vez que la suma baja: vuelve a salir cuando recibe otro paquete (decidido por el usuario el 2026-12-04).
- Cada aviso de la campana lleva a su pantalla: la clase, Mis clases, Paquetes o Tu camino.
- «En la app» se prende o se apaga para toda la cuenta (2026-12-04). Al celular solo llega a los aparatos que dieron permiso; si ninguno lo tiene, el aviso cuenta como «no le llegó a la app» y sale por correo según la tabla.
- Con los dos canales apagados, «El estudio canceló tu clase» solo queda en la campana. Para la 2B: al cancelar una clase, el panel le enseña al equipo a quién no le llegó por ningún canal, para que le avise de otra forma.
- Sin WhatsApp: es del 4.

## 8. Permisos y seguridad

- La 2A no agrega permisos al panel.
- El servidor revisa en cada operación que la reserva, la pausa, el paquete o el dato sea de la alumna que lo pide. Nunca se confía en un identificador que llega del navegador.
- Los datos de salud solo los lee su dueña. Quién más los ve (su coach y Gerencia) se define en la 2B.
- Quedan anotados para la 2B, sin crearse todavía (lo hecho ya está en «Alumnas en el panel» y «La semana y Ajustes en el panel»): aceptar o rechazar pausas, devolver una clase perdida, reservar por una alumna, ajustar saldos, editar el horario, los paquetes, los reformers y las políticas, cancelar una clase, y ver alumnas y su salud.
- **Para la 2B (2026-12-02):** por clase, un interruptor «Se puede reservar», prendido al crearla; las dueñas lo apagan y lo prenden cuando quieran. Con el interruptor apagado la clase se sigue viendo en el horario, con «Reservas cerradas». Lleva una columna nueva en `class_session` y un permiso; la 2B la crea y el horario de la alumna la lee ahí.

### Alumnas en el panel (2026-12-07)

Reglas del servidor del bloque 2 del panel (plan `2026-12-07-panel-alumnas-servidor.md`, decisiones 3 a 14). Las dudas que dejan están en la sección 11.

- **Llegó sin reserva:** solo en una clase de hoy que el reloj no haya cerrado, desde que se puede reservar hasta que termina la clase (aunque ya esté cerrada la reserva para la alumna o haya empezado). Si la clase ya empezó o su reserva ya cerró, va sin aviso a la alumna de «reserva hecha» ni de «pocas clases»; si todavía se puede reservar, es una reserva normal, con sus avisos (2026-12-09). Pide «Reservar por una alumna»; si es nueva, también «Dar de alta»; si compra, «Vender un paquete» (o «Cortesía»). Alta, venta y reserva se guardan juntas al último botón. No marca «Llegó»: pasar lista sigue siendo de la coach (decidido por el usuario el 2026-12-07).
- **Alta por el equipo:** nombre, apellido, celular con lada y correo, los cuatro obligatorios (decidido por el usuario el 2026-12-07). El correo se guarda en minúsculas y sin verificar: lo verifica ella al entrar con su código. Fecha de nacimiento, términos y salud los contesta ella al entrar. Si el correo ya es de otra alumna: «Ese correo ya es de otra alumna.» y no se guarda nada; la pantalla ofrece su ficha. El doble envío no crea dos.
- **Corregir el correo** desde el panel cambia con qué correo entra ella; al correo anterior le llega «Cambió tu correo de LÜMA», como cuando lo cambia ella. Queda en la bitácora.
- **Deshacer una venta** no entra en el 2: es devolver dinero y va con Caja (3c). El «Listo» de vender sale sin «Deshacer» (decidido por el usuario el 2026-12-07; cambia D-38 en ese punto).
- **Deshacer devolver o ajustar:** dentro de 15 minutos y solo si nada cambió después: es el último cambio sin deshacer del paquete, el paquete tiene los mismos movimientos y el mismo vencimiento que justo después del cambio, ninguna clase en pie queda después del vencimiento de antes, y el cambio no movió la fila (si la movió, el «Listo» no ofrece «Deshacer»). Con el mismo permiso que pidió el cambio. Escribe los movimientos contrarios como ajuste; ninguno se borra (decidido por el usuario el 2026-12-07).
- **Devolver una clase:** solo una reserva que faltó o canceló tarde, de un paquete de clases (el Ilimitado no gasta clases), con motivo: «Se enfermó», «Error nuestro», «Cortesía» u «Otro». Con el paquete vigente no se dan días. Con el paquete vencido, 7, 15 o 30 días desde hoy, solo con «Devolver con el paquete vencido» (si no: «Su paquete ya venció. Pídele a Gerencia que se la devuelva.»), y queda exactamente con la clase devuelta: las que no usó no regresan (decidido por el usuario el 2026-12-07). Una clase devuelta no pasa a «tomada» al corregir la lista («Esa clase ya se le devolvió.»), y cancelar después la clase no se la regresa otra vez.
- **Sin avisos nuevos a la alumna:** devolver, ajustar y vender no le mandan aviso; lo ve en Tus movimientos («El estudio te regresó una clase», «El estudio ajustó tus clases»; deshacer se lee como ajuste).
- **Ajustar** (solo Gerencia): se escribe cuántas clases le quedan, de 0 a 200, y el día en que vence, con motivo («Salud o viaje», «Corrección», «Cortesía» u «Otro»). Un paquete en fila no se ajusta: sus fechas las acomoda la fila (decidido por el usuario el 2026-12-07). Un Ilimitado solo cambia su vencimiento. Cambiar solo el vencimiento no escribe movimiento de clases. El vencimiento no puede quedar antes del inicio ni de una clase en pie de ese paquete.
- **Filtros y seña de la lista** (D-36; los números los decidió Claude): «Sin clases» = no le queda ninguna clase vigente ni Ilimitado; «Vencen pronto» = lo último que tiene vigente vence en 5 días o menos; «En pausa» = una pausa aceptada cubre hoy; «Nuevas» = se dio de alta hace 30 días o menos. Una sola seña, en este orden: Sin clases, Vence hoy / Vence en N días, En pausa, Nueva. Solo alumnas activas.
- **Nota por alumna:** la escriben Gerencia y Recepción, hasta 280 letras; vacía la borra. La bitácora dice que la cambió, nunca el texto. La ven, en la lista de la clase, todos los que ven esa clase (Gerencia, Recepción y su coach); la alumna nunca.
- **Vender:** solo paquetes visibles; el precio lo pone el servidor y, si cambió desde que la pantalla lo enseñó, «El precio de ese paquete cambió. Revísalo antes de cobrar.» y no se guarda. Cortesía, solo con su permiso: guarda $0, sin pagos y con su precio de lista. Queda quién vendió, cuánto, el precio de lista y cada pago. El doble envío no vende dos veces.
- **Pagos mixtos:** una venta se paga con una, dos o tres formas distintas (efectivo, tarjeta, transferencia) que suman exactamente el precio; si no, «Los pagos no suman el precio del paquete.»; una forma repetida, «Cada forma de pago va una sola vez.» (decidido por el usuario el 2026-12-07). Repartir el monto en «¿Cómo paga?» espera dibujo.

### La semana y Ajustes en el panel (2026-12-07)

Reglas del servidor de la semana de Clases y de Ajustes › El horario y Los reformers (plan `2026-12-07-panel-ajustes-semana.md`, decisiones 2 a 16, con las respuestas del usuario del 2026-12-07 a su revisión). Las dudas que dejan están en la sección 11.

- **Mañana y tarde** se parten a las 2:00 PM, en todo: el horario, cerrar y volver a abrir.
- **Días que ven las alumnas** (D-35): de hoy a hoy + `abreDias` (7), más los días que el estudio abrió antes. Gerencia abre un día con «Abrir ya» y elige si abre también los de en medio; no tiene «Deshacer». «Abrir ya toda la semana» abre de lunes a domingo lo que falte; su «Deshacer» cierra los días que abrió que todavía no tienen reservas ni lista de espera, y los demás se quedan abiertos. Los días que cierra se ponen al día con el horario que vale en cada uno, con las reglas de guardar el horario (un cambio guardado mientras estaban abiertos se los saltó; decidido por el usuario el 2026-12-08). El «Deshacer» nunca se traba: una hora nueva que se encimaría con una clase extra o movida a mano no se crea (esa clase se queda) y el «Deshacer» dice cuál no entró; un día que no se puede poner al día (por ejemplo, la coach del horario ya no está en el equipo) se cierra igual, se queda como estaba y el «Deshacer» lo dice con su motivo. La bitácora del «Deshacer» dice qué clases cambió. Casos raros que se aceptan: una clase del horario que solo se alarga y chocaría se cancela en lugar de quedarse corta, y una hora de la mañana que chocaría con una clase de la tarde que se va a mover se queda fuera. Solo se abre un día que ya tiene sus clases creadas. Al bajar `abreDias`, los días que se dejarían de ver se quedan abiertos; subirlo no anota nada (el reloj alarga lo creado).
- **Hasta dónde hay clases:** el reloj crea hasta hoy + `abreDias` + 7, y solo fechas nuevas (sección 2). El equipo ve y trabaja esas clases aunque las alumnas todavía no las vean, y puede reservar ahí por una alumna (regla 3).
- **El horario por turno y con fecha:** cada cambio es de un turno (un día de la semana, mañana o tarde) y vale desde una fecha de ese mismo día de la semana **que las alumnas aún no ven** (regla del 2026-12-08: lo que ya ven ya está ofrecido y va a pasar). La pantalla ofrece las tres primeras que aún no ven; el servidor acepta cualquiera de esas, hasta un año. Si ya la ven, no se guarda: «Las alumnas ya ven ese día; el horario nuevo puede empezar desde el…», con la primera posible. Guardar desde una fecha reemplaza los cambios ya guardados de ese turno para esa fecha o después. Un turno sin horas se quita desde esa fecha. Antes de guardar, la pantalla enseña desde qué fecha empieza, cuántas clases ya creadas se mueven, cambian de coach, se quitan y se crean, cuáles se quedan porque ya tienen alumnas, qué días desde esa fecha se quedan como están porque las alumnas ya los ven (se abrieron antes: «El mar 22 dic ya lo ven las alumnas: se queda como está; cámbialo desde Clases»; lo mismo dice el guardado; decidido por el usuario el 2026-12-08) y, si algo quedaría encimado, qué es. **Cambiar lo ya publicado** se hace clase por clase desde Clases (mover, cambiar la coach, cancelar, abrir una clase), con sus avisos; no hay forma de aplicar el horario a lo que ya ven.
- **Lo que el horario nuevo hace con las clases ya creadas** (solo en las fechas que las alumnas aún no ven; un día posterior que ya ven por haberse abierto antes se queda como está): lo hecho a mano gana. No se tocan las clases abiertas aparte, las que el equipo movió o les cambió la coach desde Clases, ni las canceladas a mano o al cerrar el día. **Tampoco una clase con alumnas** (una reserva, aunque se la haya hecho el equipo en un día que ella aún no ve, o alguien en su lista de espera): alguien ya cuenta con ella; se queda como está y solo ocupa su misma hora. Si una hora nueva se le encimaría, no se guarda y el mensaje dice cuál es (día y hora). Las demás se emparejan con las horas nuevas: primero misma hora con misma hora; lo que sobra en pie, en orden de hora (la primera con la primera), las del horario junto con las que el equipo movió o les cambió la coach, así nada se cruza (estas últimas se quedan como están, pero la hora con la que se emparejan ya no crea otra clase). Una clase abierta aparte o cancelada a mano solo ocupa su misma hora (una hora nueva igual no crea otra clase) y nunca se queda con una distinta. Emparejada con otra hora, la clase se mueve; con otra coach, cambia la coach; con otra duración, toma la nueva. Sin pareja, se cancela (como cancelada por el horario: la alumna no ve las canceladas, así que cuando ese día se abra no le aparece). Una hora nueva sin clase crea la suya. Como ninguna de las que se tocan tiene alumnas, **no hay avisos a las alumnas por un cambio de horario**; a la coach sí. Una fecha que el reloj todavía no crea solo se guarda: el reloj la arma después con la versión nueva.
- **Cuántos días ven** (`abreDias`, de 1 a 60) se cambia junto al horario.
- **Dos personas a la vez:** cada pieza de Ajustes (un turno del horario, `abreDias`, cada reformer) se guarda con lo que se leyó. Si alguien la cambió mientras, no se guarda: sale «Alguien cambió esto mientras lo veías.» y la pantalla enseña lo nuevo.
- **Abrir una clase aparte (extra):** Gerencia la abre a cualquier hora en punto de 6:00 AM a 9:00 PM (D-50, 2026-12-08: el horario de siempre es una ayuda, no un límite, y el horario de atención del estudio no cuenta), también un día que el estudio no atiende, si no se encima con otra clase en pie y con una coach que no da otra clase a esa hora; hoy, solo a una hora que aún se puede reservar. Si mientras tanto alguien abrió una a esa hora: «Alguien acaba de agregar una clase a las …. Elige otra hora.». Dura lo más común del horario, o lo que se elija (de 30 a 120 minutos). Si el día ya lo ven las alumnas, se reserva desde ese momento. «Deshacer» la borra mientras nadie la haya reservado (ni siquiera una reserva ya cancelada) ni haya nadie en su lista de espera.
- **Huecos y faltas en la semana del panel:** un hueco es una hora de siempre de ese día (si ese día no trae, las de toda la semana) en que no hay clase. En una clase que ya pasó, la semana dice cuántas faltaron; las que llegaron son las reservas menos las faltas.
- **Volver a abrir:** lo que se canceló al cerrar el día, la mañana o la tarde, y que aún no empieza, se vuelve a abrir por parte (el día abre las tres). Las clases quedan vacías: las reservas canceladas no vuelven y no se avisa a nadie. Si a esa hora ya hay otra clase en pie, esa no se abre. Las canceladas una por una o por el horario no se vuelven a abrir así. Cada cancelación guarda quién la hizo y cómo fue.
- **Reformers:** agregar uno le da el número que sigue, en uso desde que se guarda: cada clase gana un lugar y su lista de espera lo toma con el siguiente paso del reloj (regla 7). Sacar uno de uso vale para las clases que no han empezado: cada reserva en él pasa al primer reformer libre de su clase (por número; una oferta que ya venció no lo aparta) y le llega «Cambiamos tu lugar», con liga a su clase para elegir otro. **La reserva va antes que la lista de espera** (decidido el 2026-12-07): si no hay ninguno libre, toma el primero que apartaba una oferta en pie, y esa oferta le cede el lugar: pasa a otro libre o, sin lugar, vuelve a esperar con su turno y sin aviso (regla 7). Solo si todos los demás reformers de su clase tienen reserva, la suya se cancela, la clase regresa a su paquete (con Ilimitado, el día queda libre) y le llega «El estudio canceló tu reserva». Una oferta en pie que apartaba ese reformer pasa a otro libre sin aviso; sin lugar, vuelve a esperar con su turno y sin aviso (regla 7). No se puede sacar el último en uso. Volver a usar uno solo lo marca. Dónde está («junto a la entrada») se escribe siempre, hasta 40 letras: es lo que lee la alumna al elegir su lugar.
- **Cancelar tarde y regresar** (quien reserva por las alumnas y puede devolver clases): en un solo paso, cancela como tarde y le regresa la clase con su motivo. A la alumna le llega «El estudio canceló tu reserva» con «La clase regresó a tu paquete.». Si al guardar ya no era tarde (por ejemplo, el estudio movió la clase), se cancela a tiempo y no hay devolución. No aplica al Ilimitado. No tiene «Deshacer»: el de Alumnas solo quitaría la devolución y la cancelación tarde se quedaría, así que ella terminaría perdiendo la clase.
- **La alumna desde la clase:** quien ve la clase ve su paquete; su teléfono, Gerencia y Recepción (la coach no); su salud, con la misma regla que la lista de la clase.
- **Permisos nuevos** (sección 12 de la spec del panel): «Abrir clases y días» (`clases.abrir`) en Clases; en Ajustes, `ajustes.ver`, `horario.editar`, `paquetes.editar`, `politicas.editar` y `textos.editar`. El horario, `abreDias` y los reformers piden `horario.editar`. Gerencia trae los seis, Recepción solo `ajustes.ver` y la coach ninguno.
- **Sin avisos nuevos a las alumnas** al abrir días o clases aparte ni al volver a abrir: lo ven en el horario (duda en la sección 11).
- **Avisos a la coach** (en la campana del panel; spec del panel, parte 2, sección 7; 2026-12-07): cancelar, mover o cambiar la coach de una clase (también cuando lo hace el horario de siempre) y volver a abrir le avisan al momento. Abrir una clase aparte le avisa a los 5 minutos, por el reloj («Te toca una clase nueva…», ya con cómo quedó): si se deshace antes, no le llega nada; si se deshace después, le llega «Se quitó la clase extra…». Mientras ese aviso no sale, mover, cambiar la coach o cancelar esa clase aparte no le avisa. A quien hizo el cambio no se le avisa, y una coach sin cuenta en el panel no recibe nada.
- **La alumna que cambia de lugar o la clase que movió el estudio** (tarea 10, 2026-12-08; es de la pantalla de la alumna, no del panel): en celular, en la tarjeta «Tu próxima clase» de Mis clases (`ProximaCelular`, `src/components/alumna/mis-clases/clases.tsx:68`; la de Inicio y la computadora no la usan), el renglón de apoyo lo da `tocaPara` (`src/lib/alumna/mis-clases-vista.ts:56`). Si todavía puede cancelarla: «Toca para cambiarla o cancelarla». Si ya la marcaron como que llegó, ya no se cancela: «Toca para cambiarla» cuando el estudio movió la clase y se puede cambiar de clase, y «Toca para cambiar de lugar» si no. Son textos propuestos, no del dibujo; falta que Fable los mire al comparar, también «Toca para cambiarla o cancelarla» cuando la cancelación ya es tarde y solo puede cambiar de lugar.

## 9. Pruebas

- **Reglas** (`pnpm test`): las funciones puras con sus casos borde. Justo en las 6 horas, a un minuto del inicio, un paquete que vence ese día, Ilimitado con clase ese día, una pausa que toca el vencimiento, y dos paquetes vigentes.
- **Contra la base real** (`pnpm test:pg`):
  - dos alumnas por el mismo reformer a la vez;
  - una oferta que vence mientras se acepta;
  - una pausa aceptada que devuelve clases y saca de listas;
  - una clase cancelada por el estudio;
  - el reloj corrido dos veces sin duplicar nada.
- **Navegador** (`pnpm test:e2e`), a 390 y a 1440 px: entrar con código, reservar, cambiar de lugar y de clase, cancelar a tiempo y tarde, anotarse en la lista de espera y tomar el lugar, pedir y retirar una pausa. Cada pantalla pasa la revisión de accesibilidad (axe).
- **Fidelidad:** cada pantalla lado a lado contra su pantalla en los artifacts de la línea (sección «De dónde sale»), a los dos anchos. Las que no se redibujaron, contra el dibujo de Fable que las reemplace.
- Las dos direcciones se prueban: lo de un lado da 404 en el otro.

## 10. Paquetes de trabajo

Un plan y una rama cada uno, en este orden. Cada uno termina con sus pruebas en verde.

| Paquete | Qué trae | Queda hecho cuando |
|---|---|---|
| **2a · Datos y reglas** | Las tablas de reformers, horario, clases, paquetes, movimientos, reservas, lista de espera, pausas y la bandeja de avisos (`student_notification`); `student` en su forma mínima; el módulo `src/lib/booking/`; el ajuste `reglasReservas`; el paso del reloj; `reservas:cargar` y `reservas:paquete`. | Todas las reglas de la sección 4 pasan sus pruebas, sin ninguna pantalla. |
| **2b · Entrar y armazón** | La segunda dirección en el proxy; las cuentas de alumna con código y Google; Entrar, el código, Tus datos y Conócete, con el paso a paso armado desde una lista; el armazón de celular y de computadora con su menú; manifiesto y service worker; el horario real en `reservas:cargar`. | Una alumna entra por `reservas.` en celular y computadora, y lo de cada lado da 404 en el otro. |
| **2c · Horario y reservar** | Horario sin cuenta, Horario (día, semana y coach, sin mosaico), elegir lugar, lugar tomado, sin clases (el aviso una vez cada vez que se le acaban y las siguientes veces), reserva hecha, «¿Te recordamos tu clase?», la hoja «Pon LÜMA en tu inicio» (tras la primera reserva y desde Reserva hecha, solo en celular), Paquetes con tu paquete en el boleto y «Ver movimientos». | Reserva de punta a punta en los dos anchos. |
| **2d · Mis clases** | Mis clases, cambiar de lugar y de clase, cancelar, Tu camino con metas y congelar con sus estados; quitar la pausa, una pausa por paquete, los paquetes en fila y el ajuste del Ilimitado al cancelar tarde (2026-12-04). | Cambiar, cancelar y pedir una pausa de punta a punta. |
| **2e · Lista de espera y avisos** | La lista de espera con su oferta; la campana y Tus avisos; los correos; el push y su permiso; los recordatorios del reloj. | La oferta corre completa y cada aviso de la sección 7 sale por donde debe. |
| **2f · La cuenta y pulido** | Mis datos y salud, elegir qué me avisan, Escríbenos, Términos y privacidad, instalar (la página `/instalar`, sin cuenta, y su renglón del menú, con `InstallSteps` del 2c), y el repaso de fidelidad de todas las pantallas. | Todas las pantallas de la sección 5 pasan fidelidad y accesibilidad. |

- El 2a deja `student` con lo mínimo (identificador, nombre y correo) para que las demás tablas apunten a ella; el 2b la completa con las tablas de Better Auth y `student_health`.
- Las reglas del 2a ya escriben cada aviso en la bandeja, en la misma transacción que lo causa. El 2e agrega los interruptores, los aparatos con push, los envíos por correo y app, y las pantallas.
- **El 3 suma**, en el lugar que ya tienen en el diseño: «Tu plan» en el paso a paso (Elige tu plan, Pago y Pago listo), Elige tu paquete, apartar el lugar mientras paga (regla 14) y «Comprar otro igual» (regla 15).

## 11. Dudas para las dueñas

No frenan nada: cada una arranca con su valor y se cambia desde los ajustes.

- **Congelar:** si piden comprobante, si se puede partir en varias pausas, si aplica al Ilimitado, si tiene costo y qué otros motivos aceptan.
- **Lista de espera:** cuántos minutos para tomar el lugar, y hasta cuántas horas antes de la clase va por turnos (el lugar se aparta para la primera de la lista); después, el lugar es para todas: queda libre en el horario y a toda la lista le llega el aviso, de quien lo reserve primero. O si prefieren que sea para todas desde que alguien cancela. Mientras no respondan: 30 minutos y por turnos hasta 1 hora antes (decidido por el usuario el 2026-12-02; los dos se cambian desde el panel; plan del 2e-espera, lectura 17).
- **Vigencia** de la clase muestra y de la clase suelta.
- **Reformers:** si los 5 son iguales.
- **Ícono** de la app.
- **Entrar con Google:** hay que registrar la app con la cuenta de Google del estudio (da dos claves). Mientras no estén, se entra con el código por correo y el botón de Google no aparece.
- **Metas:** si llevan premio.
- **Escríbenos:** en qué horario contestan el WhatsApp. Mientras, Escríbenos no enseña ningún horario (2026-12-06).
- **Textos legales de la web:** hablan de un paquete «Ilimitado» y de reservar «por WhatsApp».
- **Permiso de salud:** que un abogado revise el texto. Ya se cambia sin desplegar: está en `textosLegales`.
- **Coach de cada hora:** el reparto real del horario, una coach por turno, con las que hoy no tienen ficha en el equipo (Cami, José, Ross y Andy). Mientras, el horario usa un reparto de ejemplo.
- **Nombre de cada coach en la app:** con una o dos palabras va completo («Gaby», «Mary Tere»); con tres o más, la primera («Valeria», no «Valeria de Santiago Ruiz»). Si prefieren otro nombre corto, se cambia en la ficha. Las dos Valerias del equipo no dan clase las dos, así que no se confunden (dicho por el usuario el 2026-12-02).
- **Dónde está cada reformer:** el mapa del salón (hoy van con un acomodo provisional).

Salieron al cerrar el diseño (2026-12-01):

- **Clase muestra:** cómo evitar que la misma persona la tome dos veces. Opciones: celular único y verificado por cuenta; la huella de tarjeta que da la pasarela; que recepción vea «ya tomó clase muestra» y las coincidencias de nombre con fecha de nacimiento. Ninguna es infalible; qué tan estricto se pone es decisión suya. (Spec 3, duda 6: de las pasarelas, solo Stripe confirmó la huella de tarjeta; la 2b ya la limita por cuenta y por celular. Frena la spec 3b.)
- **Apple Pay y Google Pay:** si quieren ofrecerlos. Depende de la pasarela que elijan; en computadora Apple Pay solo sale en Safari. (Spec 3, duda 4: Conekta documenta, en Chrome, Edge y Firefox, pagar escaneando un código con el iPhone; Stripe pide registrar el dominio; las pruebas de carteras de Conekta solo se hacen con tarjetas reales. Frena la spec 3b.)
- **Regalar clases:** si quieren que se pueda regalar un paquete desde el horario (llega con la tarjeta de regalo del 3). (Lo demás del regalo, en «Salieron de la spec 3», abajo.)

Salieron al programar el 2a (2026-11-25). Mientras no respondan, el código hace lo que dice cada punto:

- **El estudio cancela una clase:** quien ya había cancelado tarde no recupera su clase, y a quien estaba en lista de espera no se le avisa.
- **Horas de los avisos** (el plan del 2e los manda a cualquier hora, en cuanto se producen; lo decidió el usuario el 2026-12-01): el recordatorio sale 3 horas antes, así que el de la clase de 8:00 llega a las 5:00, y «Tu paquete vence» a la medianoche. ¿Les parece, o prefieren otra cantidad de horas para el recordatorio (se cambia desde los ajustes) o el de las clases de la mañana la noche anterior?
- **«Se liberó tu lugar» de noche:** si alguien cancela de noche una clase de la mañana, la oferta de 30 minutos puede despertar a la siguiente de la lista o pasársele dormida. ¿Se ofrece de noche o se espera a la mañana?
- **Vigencia contada con los dos días:** un paquete de 30 días que empieza el 23 de noviembre sirve hasta el 23 de diciembre, ambos incluidos (31 días de uso).
- **Pausa aceptada tarde:** cuenta desde el día en que se acepta, no desde la fecha pedida, y no toca las clases que ya tomó.
- **Solicitudes de pausa:** una en revisión por paquete (una alumna con dos paquetes puede tener dos).
- **Pausa y lista de espera:** la pausa la saca de todas las listas de espera de esos días, aunque otro paquete suyo cubra esas fechas.

Salieron al escribir el plan del 2d (2026-12-01). Mientras no respondan, el código hace lo que dice cada punto:

- **Cambiar de lugar en las últimas 6 horas:** la regla 5 deja cambiar de reformer hasta que empieza la clase; el diseño de «Tu clase» solo deja cancelar cuando faltan menos de 6 horas. Se queda como dice la regla: se puede cambiar de lugar hasta que empieza; cambiar de clase, no.
- **Pausa contestada después del vencimiento:** una pausa puede empezar hasta el día que vence el paquete y terminar después (decidido por el usuario). Si el equipo la contesta cuando el paquete ya venció (pide del 20 al 30 con un paquete al 23 y la contestan el 24), ya no se puede aceptar y la alumna pierde esos días. Mientras no respondan, así queda; el panel lo avisa antes de tocar «Aceptar». Opciones: contestarlas a tiempo, o aceptarla igual y recorrer el vencimiento desde el día que se acepta.

Salieron al dibujar las pantallas compartidas (2026-12-02). El diseño ya trae un valor para cada una; se cambia si responden otra cosa. Mientras no respondan, el código hace lo del diseño: al vencer, sale de la lista y puede anotarse otra vez, al final; «No lo quiero» suelta el lugar de una vez.

- **Al vencer los 30 minutos del lugar liberado:** qué pasa con la alumna que no lo tomó. Opciones: sale de la lista de esa clase, o se queda en la lista y el lugar pasa a la siguiente. El diseño solo le dice «Se acabó el tiempo. Ese lugar pasó a quien seguía en la lista.»
- **«No lo quiero» en el aviso del lugar liberado:** si ese botón suelta el lugar de una vez, para ofrecerlo a la siguiente sin esperar los 30 minutos, o si solo cierra el aviso y el lugar la sigue esperando. El diseño lo suelta de una vez; cerrar con la ✕ no lo suelta.
- **«Para venir 3 veces por semana»** (el usuario eligió calcularlo, 2026-12-02; la pregunta sigue): en Paquetes, bajo cada paquete, se dice para qué alcanza en lugar de solo la vigencia («Para venir 2 veces por semana · 30 días»; con 12 clases, 3 veces; con 16, «2 o 3 veces»; el Ilimitado, «las veces que quieras»). Sale de dividir las clases entre las semanas de vigencia. ¿Les parece el texto, o prefieren solo la vigencia?

Salieron al cerrar las pantallas del 2c (2026-12-02). Mientras no respondan, el código hace lo que dice cada punto:

- **A qué hora cierran las reservas de una clase:** hoy, hasta que empieza (regla 3, 0 minutos; ya es un ajuste). Con 0, «Reservas cerradas» casi nunca sale. ¿Prefieren cerrarlas un rato antes?
- **Paquete que vence el 25 y clase del 26:** hoy cuenta la fecha de la clase (regla 1): con un paquete que vence el 25 no se puede reservar una clase del 26, aunque se reserve el 24. ¿Así está bien?
- **Quitar la pausa antes de tiempo:** ¿los días que no usó regresan a sus 15? Mientras, sí regresan (regla 8).
- **Congelar un Ilimitado:** ya estaba arriba («Congelar», si aplica al Ilimitado); se volvió a preguntar al dibujar Paquetes. Mientras, sí se puede.
- **Ilimitado con cancelación tardía:** ¿la clase del día cuenta como usada? Mientras, sí: quien canceló tarde la de las 8:00 ya no reserva otra ese día, y el botón apagado le dice «…y hoy ya usaste la de las 8:00 AM.» (2026-12-04).
- **Cerrar las reservas de una clase a mano:** el interruptor «Se puede reservar» de cada clase (sección 8, para la 2B). ¿Lo quieren, y quién lo puede mover?

Salieron al cerrar las pantallas de la cuenta (2f, 2026-12-04). Mientras no respondan, el código hace lo que dice cada punto:

- **El aviso de privacidad** es del 14 de febrero de 2026, anterior a que la app guarde datos de salud. ¿Lo actualizan antes de abrir? Mientras, sale el de hoy (se cambia en `textosLegales`, sin desplegar).
- **Quién ve lo de salud:** la pantalla ya no lo dice (lo ven la coach de esa clase y Gerencia). ¿Lo debe decir el aviso de privacidad?
- **Borrar la cuenta** se pide por WhatsApp («¿Quieres borrar tu cuenta? Escríbenos», en Mis datos). ¿Quién lo atiende y en cuánto tiempo?
- **El WhatsApp y la ciudad** que salen en «Contacto» de Términos y en los correos: salen de «Datos del estudio». Confirmar que esos datos son los reales.

Salieron al dibujar Mis clases (2d, 2026-12-04). Mientras no respondan, el código hace lo que dice cada punto:

- **Una sola pausa por paquete:** ¿de acuerdo, aunque la alumna la quite antes de tiempo? Mientras, sí: quitarla cuenta como usada (regla 8). Antes se podían sumar varias pausas hasta 15 días.
- **Los paquetes en fila:** ¿de acuerdo con que el segundo paquete empiece cuando se acaba el primero (se le acaban las clases o vence) y sus días cuenten desde entonces? Mientras, sí (regla 1). También aplica si el segundo es un Ilimitado.
- **Ilimitado y cancelar tarde:** ¿la clase de ese día se pierde? Mientras, sí: ese día ya no reserva otra. Es un ajuste que se apaga desde el panel.
- **Motivos de la pausa:** ¿son Viaje, Enfermedad y Otro? Mientras, esos tres.

Salieron con los casos de Fable de las pantallas del 2d (2026-12-05). Mientras no respondan, el código hace lo que dice cada punto:

- **Una solicitud de pausa sigue en revisión cuando vence el paquete:** la alumna la pide a tiempo (por ejemplo, el día que vence) y el equipo no la contesta antes de la medianoche. Al vencer, la alumna ya no la ve en ningún lado (Mis clases dice «Tu paquete venció…»), no la puede retirar, y el equipo ya no la puede aceptar («Ese paquete ya venció.»). Mientras, así queda. Opciones: contestarlas antes de que venza el paquete; o aceptarla igual y recorrer el vencimiento desde el día que se acepta (como la «Pausa contestada después del vencimiento», arriba).

Salieron con los casos de Fable de los avisos (2e-avisos, 2026-12-05). Mientras no respondan, el código hace lo que dice cada punto:

- **«Se liberó un lugar» apagado y en lista de espera:** cuando le toca, el lugar se le aparta 30 minutos igual, pero nada le avisa (solo queda en la campana): nadie más lo puede tomar y ella no se entera. Mientras, se le sigue apartando. Opciones: que la fila se la salte, o que «Elegir qué me avisan» le diga que así puede perder lugares. (Casos de Fable del 2e-avisos, 2026-12-05.)
- **La bandeja que no llegó a pintarse:** al abrir la campana o Tus avisos, el servidor deja vistos los avisos antes de saber si la lista se pintó. Si la respuesta se pierde (toca «Reintentar») o cierra el panel antes de que conteste, al volver a abrirla ya salen bajo «Ya los viste». Mientras, así queda. ¿Deben seguir como «Nuevos»? Arreglarlo pide que el navegador confirme lo que pintó. Es más del usuario que de las dueñas. (Casos de Fable del 2e-avisos, 2026-12-05.)
- **Avisos de hace más de un año:** dicen «23 nov» sin año, igual que uno de la semana pasada. Hoy nadie tiene avisos tan viejos y la bandeja no los borra. Mientras, sin año; ¿lo llevan («23 nov 2025»)? (Casos de Fable del 2e-avisos, 2026-12-05.)

Salieron de los casos de Fable del 2f-cuenta (2026-12-05). Decididos por el usuario; se cambian si las dueñas dicen otra cosa:

- **Entrar con el correo de antes:** después de cambiar el correo, el de antes queda libre, y Entrar crea la cuenta si el correo no existe. Si entra con él por costumbre (o porque el navegador se lo autocompleta), queda en una cuenta nueva, vacía, sin su paquete ni sus clases. Decidido por el usuario el 2026-12-05: el correo «Cambió tu correo de LÜMA» que llega al de antes se lo dice («Este ya no sirve para entrar; con él se crearía una cuenta aparte.»). Entrar no guarda el correo de antes ni la reconoce; si pasa, el equipo lo arregla a mano.
- **«Escríbenos» sin WhatsApp:** si «Datos del estudio» no trae WhatsApp, «¿Quieres borrar tu cuenta? Escríbenos» queda sin liga. Se deja así (decidido por el usuario el 2026-12-05): el panel no deja guardar esos datos sin WhatsApp.

Salieron de los casos de Fable del servidor del panel (2026-12-06). Mientras no respondan, el código hace lo que dice cada punto:

- **Contacto de emergencia en Recepción:** hoy va con lo de salud, así que Recepción no lo ve. ¿Debe verlo para poder llamar si pasa algo en la clase?
- **Cancelada tarde y luego el estudio mueve la clase:** quien canceló tarde antes del cambio de hora no recupera su clase. ¿Se le regresa?
- **Lista de espera desde el panel:** el equipo no puede anotar ni sacar a una alumna de la lista de espera; solo ella desde su app. ¿Hace falta?

Decididos por el usuario al cerrar el servidor del panel (2026-12-06); se cambian si las dueñas dicen otra cosa:

- **Salud para la coach:** solo en sus clases de hoy en adelante y de los últimos 2 días (ajuste `saludDiasAtras` en las reglas). Gerencia, sin límite.
- **Nota de la clase:** la coach la escribe solo en las clases que da; Recepción y Gerencia, en cualquiera. Al escribirla, la pantalla pedirá no poner datos de salud.
- **Clase que no se dio:** Gerencia puede cancelarla hasta que acabe ese día aunque ya haya terminado; la clase regresa a todas y se les avisa.
- **Suplente:** la coach se puede cambiar hasta que termine la clase; si ya empezó, no se avisa a las alumnas.
- **Pausas:** el texto libre del motivo solo se ve mientras la solicitud está en revisión.
- **Lo que el equipo hace por una alumna:** reservar o cambiar le llega a la campana y como aviso emergente (R23); cancelar le llega también por correo. Todo queda en la bitácora con su nombre.

Salieron del bloque 2 del panel (Alumnas, 2026-12-06) y de su servidor (2026-12-07); lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Devolver una clase:** ¿qué cubre y con qué motivos? (dibujado: la que faltó o canceló tarde; «Se enfermó», «Error nuestro», «Cortesía», «Otro»).
- **Paquete vencido:** ¿se puede devolver una clase de un paquete que ya venció, y cuántos días se le dan? (dibujado: sí, solo Gerencia, 7, 15 o 30 días desde hoy).
- **Ajustar:** ¿qué puede ajustar Gerencia y hasta cuánto? (decidido: las clases que le quedan, de 0 a 200, y el día en que vence).
- **Nota de la alumna:** ¿la coach también la escribe? (dibujado: no; la ve en su clase).
- **Cambiarla de clase:** ¿el equipo la puede cambiar sin costo con menos de 6 horas? (hoy: no, como a la alumna).
- **Formas de pago en mostrador:** ¿efectivo, tarjeta en la terminal y transferencia, o hay otra? (decidido por el usuario el 2026-12-07: se puede pagar una venta con varias a la vez). Y qué terminal usan, BBVA o Clip: solo se registra, no se conecta (spec 3, duda 12; no frena: es un ajuste).
- **Cortesía:** ¿hay paquetes de cortesía y quién los da? (dibujado: solo Gerencia).
- **Avisos a la alumna:** ¿le llega un aviso cuando el equipo le vende un paquete, le devuelve una clase o le ajusta el paquete? (decidido: no; lo ve en Tus movimientos).
- **Deshacer una venta:** ¿quién puede anular una venta hecha por error y cómo se regresa el dinero? (decidido por el usuario el 2026-12-07: en el 2 no se deshace; va con Caja, 3c).
- **Llegó sin reserva:** ¿hasta cuándo se puede recibir a alguien sin reserva? (decidido por el usuario el 2026-12-07: hasta que termina la clase, solo en clases de hoy que el reloj no haya cerrado, y sin aviso a la alumna; corregido el 2026-12-09: sin aviso solo si la clase ya empezó o su reserva ya cerró; si todavía se puede reservar, es una reserva normal y sí se le avisa).
- **Devolver con el paquete vencido:** ¿regresan también las clases que no usó? (decidido por el usuario el 2026-12-07: no; queda exactamente con la clase devuelta y los días que se le den).
- **«Nuevas» y «Vencen pronto»:** ¿cuántos días cuentan? (decidido: 30 y 5).
- **Correo de bienvenida:** ¿quieren que a la alumna dada de alta por el equipo le llegue un correo de bienvenida? (hoy: no; el servidor no manda ninguno y ninguna pantalla lo promete. Si lo quieren, es servidor nuevo. Salió del plan de Alumnas, 2026-12-09).

Salieron del plan de la semana y Ajustes del panel (2026-12-07 y 2026-12-08). Mientras no respondan, el código hace lo que dice cada punto; lo decidido por el usuario va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Avisar al abrir:** cuando el estudio abre un día antes, abre toda la semana, abre una clase aparte o vuelve a abrir lo que cerró, ¿les avisamos a las alumnas (a todas, o solo a las de la lista de espera de ese día)? (hoy: sin aviso; lo ven en el horario).
- **Cerrar un día y volver a abrirlo:** si el estudio cierra un día y luego lo vuelve a abrir, a quien había cancelado tarde ese día se le regresó la clase al cerrar y no se le vuelve a cobrar al reabrir. ¿Así está bien, o al reabrir se le vuelve a quitar? (hoy: el sistema se la perdona; no hay doble devolución, porque un segundo cierre solo mira las reservas nuevas. Menor 3 de la revisión de la rama de la 2b).
- **El horario nuevo y lo ya publicado:** un horario nuevo empieza en el primer día que las alumnas aún no ven; lo que ya ven, y cualquier clase con alumnas, se cambia clase por clase desde Clases, con sus avisos. ¿Les sirve así, o quieren poder aplicarlo también a lo ya publicado? (decidido por el usuario el 2026-12-08: así, sin casilla para aplicarlo a lo publicado).
- **Varios salones:** todo supone un solo salón: los mismos reformers en todas las clases y nunca dos clases a la misma hora. ¿Piensan tener otro salón o dos clases a la vez? (hoy: no se puede).
- **Domingo:** el horario de hoy va de lunes a sábado. Se puede guardar un turno en domingo; la semana del panel enseña el domingo si esa semana tiene clase ese día, si el horario lo trae o, a Gerencia, si el estudio atiende ese domingo, y Gerencia puede abrir ahí una clase suelta. ¿Abren algún domingo?
- **Pausa más corta:** si Gerencia baja los días máximos de pausa (`pausaDiasMax`), vale al guardar y una pausa ya aceptada no cambia (decidido por el usuario el 2026-12-08: así). Una solicitud en revisión que pase del nuevo máximo ya no se puede aceptar (así lo hace hoy el código). ¿Les parece bien?
- **«Puedes reservar otra clase ese día.»:** a la alumna con Ilimitado se le dice esa frase en tres momentos: cuando ella cancela a tiempo, cuando el estudio le cancela la reserva desde el panel (a tiempo, o tarde con `ilimitadoTardeGastaDia` apagado) y cuando se queda sin lugar porque sacaron un reformer. Puede no ser cierto si ese día ya no queda otra clase que pueda reservar (ya pasaron o están llenas). ¿Lo dejamos o prefieren un texto que no prometa, como «Ese día no cuenta en tu Ilimitado.»? (hoy: se queda el texto actual en los tres; está en `notices.ts` y `mis-clases-textos.ts`).

Salieron de Ajustes de venta del panel (paquetes, políticas, textos, ícono y la web; 2026-12-07 y 2026-12-08). Mientras no respondan, el código hace lo que dice cada punto; lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Preguntas frecuentes de la web:** dicen precios, vigencias y reglas («6 horas», «10 minutos») escritos a mano; no siguen a Ajustes. ¿Se pasan al sistema? (hoy: fijas en la web).
- **Acuity y los precios:** mientras se venda por Acuity, el precio, las clases o la vigencia cambiados en el panel cambian la web y la app, pero no el carrito de Acuity de 8 y 12 clases. ¿Quién lo cambia allá? (hasta el 3, que cobra en la app).
- **Si dejan de vender todos los paquetes:** la web enseña los de antes (los de su código). ¿O prefieren que Precios no salga? (hoy: los de antes).
- **La coach de cada turno en la web:** el sistema ya la manda; ¿la web la enseña junto a las horas? (hoy: no).
- **La clase muestra:** en el panel se cambia su precio, nombre, vigencia y si se vende, pero no cuál paquete es la muestra, y nunca es la recomendada (confirmado por el usuario el 2026-12-07).
- **La clase muestra con otra cuenta:** no se da si otra cuenta con el mismo celular ya la tomó. Dos personas que comparten celular (mamá e hija) no pueden tomarla las dos, salvo que se le cambie el celular a una en su ficha. ¿Así? (hoy: sí; decidido por el usuario el 2026-12-08). **Riesgo aceptado:** una alumna que pone en Mi cuenta el celular de otra persona y abre Paquetes sabe, por si le sale o no «¿Primera vez?», si ese número ya tomó una clase en LÜMA (un sí o un no, sin nombre; revisión de la tarea 2.1, M-5).
- **Términos y Privacidad en la web:** salen del panel, en texto llano; lo de antes de los dos puntos de un punto va en negritas, como en la app. ¿Así? (hoy: sí; antes algunas palabras iban en negritas a mano).
- **Cambio de fondo en Términos o Privacidad:** la alumna lo acepta al entrar; mientras no, solo ve esa pantalla (bloque 6, decidido por el usuario el 2026-12-08). ¿Les avisamos también por correo cuando cambien? (hoy: no).
- **Avisar un cambio de reglas:** hoy, en la campana y como aviso emergente (R23), y solo si Gerencia lo pide al guardar. ¿También por correo?
- **El ícono para quien ya instaló la app:** en iPhone no cambia hasta que la vuelva a agregar. ¿Se le avisa de alguna forma? (hoy: no).
- **La pestaña del navegador:** con cualquier ícono elegido, la pestaña de la app abierta en el navegador sigue con la Ü en tierra (la comparten la app y el panel). ¿Así? (hoy: sí; revisión P3-M8).

Salieron del panel, parte 1 (bloques 1 y 3 y la spec `2026-12-07-panel-reservas-parte-1-design.md`, 2026-12-07); lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Cerrar hoy:** ¿la clase que ya empezó se queda? (dibujado: sí; solo se cancelan las que no han empezado).
- **Cerrar parte del día:** ¿se puede cerrar todo el día, solo la mañana o solo la tarde? (dibujado: las tres). ¿Les gusta el nombre «Cerrar este día»?
- **Cancelar tarde por la alumna:** con menos de 6 horas, ¿quien cancela por ella decide si la clase se le descuenta o se le regresa? (dibujado: sí; regresarla pide un motivo y el permiso de devolver una clase).
- **Volver a abrir un día cerrado:** (decidido: las clases vuelven vacías; a quien tenía reserva no se le vuelve a reservar, porque ya se le avisó y se le regresó su clase).
- **Cuántos días ven las alumnas:** (dibujado: 7; se reserva de hoy a hoy + 7, la ventana avanza un día cada día y Gerencia puede abrir antes un día o toda la semana).
- **Reformer que sale de uso con reservas:** (dibujado: a cada alumna se le avisa para que elija otro lugar).
- **Varios salones:** ¿hay o habrá más de un salón, cada uno con sus reformers? (no está dibujado; hoy hay uno).
- **Textos legales con números de las reglas:** los Términos dicen «hasta 6 horas antes», «10 minutos» y «30 días» (decidido: si se cambia una de esas reglas, el panel avisa que el texto dice otra cosa; el texto lo cambia Gerencia, que decide si es un cambio de fondo).
- **Puestos que piensan agregar** (2026-12-08, «Agregar un puesto»): ¿qué otros puestos tienen o piensan tener (por ejemplo, alguien que lleve las redes o una coach que también atiende recepción)? Sirve para ver si los permisos de hoy alcanzan (decidido: Gerencia arma un puesto de cero con nombre y permisos; a los tres de siempre no se les cambia el nombre).
- **La nota de la clase de una coach que ve todas las clases** (2026-12-08): ¿debe poder escribirla en las clases de otras? (decidido: no; la lee en todas y la escribe en las que da; Gerencia se lo puede dar con «Escribir la nota en todas las clases»).

Salieron del panel, parte 2 (el Inicio: bloque 4 y la spec `2026-12-07-panel-reservas-parte-2-design.md`, 2026-12-07); lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Metas que se celebran en el Inicio:** ¿cuáles? (dibujada «su clase 25»; mientras: las de Tu camino, 10, 25, 50, 75 y 100, más la primera clase; se cambian en Políticas › Tu camino).
- **Sin venir:** ¿cuántos días sin venir cuentan? (dibujado: 30, sin clase y sin reserva, sin contar a las que están en pausa; decidido: solo las que tienen paquete vigente; se cambia en Políticas › Para seguimiento).
- **Sin venir, con una pausa que todavía no empieza:** si la alumna ya tiene aceptada una pausa para más adelante, ¿sale en «Sin venir» mientras llega? (mientras: sí; la pausa la saca de «Sin venir» solo mientras dura y, al terminar, los días se cuentan desde su fin. Salió de la revisión de la tarea 1 del plan del Inicio, 2026-12-07).
- **Sin venir, con dos paquetes a la vez:** si se le da un paquete con su fecha de inicio mientras todavía le sirve otro (sin esperar en fila), los días sin venir cuentan desde el inicio del más viejo, así que puede salir en «Sin venir» aunque acabe de recibir el nuevo. ¿Debe contar desde el más nuevo? (mientras: desde el más viejo; es un caso raro. Salió de la misma revisión).
- **Felicitar por WhatsApp a quien cumple y no viene:** ¿desde el teléfono del estudio o desde el de cada quien? (dibujado: un botón de llamar y uno de WhatsApp, que abren el aparato de quien los toca).
- **«Ya se enteró»:** ¿debe pedir cómo se le avisó a la alumna (llamada o WhatsApp)? (decidido: no lo pide; queda en la bitácora quién y cuándo).
- **Cumpleaños a la vista del equipo:** el Inicio enseña quién cumple hoy, sin edad ni año. ¿Les parece bien, o hay que decirlo en el aviso de privacidad? (mientras: se enseña así).

Salieron de la spec 3, el dinero (`2026-12-08-pagos-dinero-design.md`, sección 20; pasadas aquí al unirla, 2026-12-09). Entre paréntesis, qué frenan; las que ya estaban arriba (Apple Pay, clase muestra, regalar desde el horario y formas de pago) se completaron allí:

- **Pasarela:** Conekta o Stripe, y su alta aprobada con los datos fiscales y la cuenta bancaria del estudio. **La promoción de Conekta («Arranca 2027») pide la cuenta aprobada a más tardar el 2027-01-15** (altas aprobadas desde el 2026-11-24; una vez por RFC; tiene tope de volumen mensual). (Frena el 3b, el 3f y devolver a tarjeta en el 3d.)
- **Cobro dentro de la pantalla:** la promoción cubre Checkout, Link de pago o plugin; por API o SDK se cobra el precio normal, y los términos no nombran el Checkout embebido. Hay que preguntárselo a Conekta. Si no entra: mandarla a la página de Conekta, o precio normal. (Frena la spec 3b: la pantalla de Pago, dentro o fuera.)
- ~~**SPEI:** sí o no; cuánto tarda en confirmarse (ninguna pasarela lo publica) y si la transferencia aparta lugar y por cuánto. (Frena el plan del 3f.)~~ **Contestada por el usuario el 2026-12-22:** la transferencia va sin Conekta. La alumna se pone de acuerdo con Recepción por WhatsApp o teléfono, y Recepción cobra y da el paquete desde el panel. No aparta lugar, y la app se lo avisa.
- **Meses sin intereses:** en Conekta se activan con un ejecutivo, no entran en la promoción y la sobretasa la paga el estudio. (Frena la spec 3b.)
- **IVA en el recibo:** incluido, desglosado o sin mostrar, y la tasa; con su contador (régimen, retenciones de plataformas, factura de paquetes prepagados). (No frena: arranca como ajuste en «incluido, 16 %».)
- **Reembolsos:** si los hay (la web dice hoy que las clases no son reembolsables), en qué casos, qué pasa con las clases que quedan y si un regalo ya activado se devuelve. Quién autoriza ya está en los permisos (solo Gerencia). (Frena el plan del 3d.) **Contestada el 2026-12-21:** abajo, «Devoluciones y los Términos de la web»; falta solo si un regalo ya activado se devuelve (3e).
- **Corte:** a qué hora, quién lo hace y si dejan fondo en el cajón. (No frena: el dibujo de Fable del 3d.)
- ~~**Regalo:** plazo para activarlo; si choca con «no transferibles»; qué pasa con el dinero si no se activa a tiempo; si quien lo compra lo puede activar para sí. (Frena el plan del 3e.)~~ **Contestada por el usuario el 2026-12-22:** seis meses para activarlo, y se cambia en Ajustes. Si se pasa, Gerencia puede extenderlo. Quien lo compra lo puede usar para sí. Ya activado no se devuelve el dinero. Los Términos no se cambian.
- **Descuentos:** cuáles darían (porcentaje o monto, a quién); si se combinan con otros; si valen para la clase muestra; si Recepción puede poner un descuento a mano en caja (hoy no: solo códigos y cortesía). (Frena el plan del 3e y el 4e.)
- **Datos del recibo:** razón social, RFC y dirección que debe llevar. (No frena: ajuste.)
- **Si va el café** (y su RFC): hueco marcado en la sección 19 de la spec 3. (Solo el 5.)

Salieron al aprobar el dibujo del 3d, el corte y devolver dinero (2026-12-20). Mientras no respondan, el código hace lo que dice cada punto:

- ~~**Devoluciones y los Términos de la web:** hoy dicen «Las clases no utilizadas no son reembolsables ni transferibles». El sistema va a poder devolver dinero, como excepción y solo para quien tenga ese permiso (las dueñas; contestado por el usuario el 2026-12-20, completa «Reembolsos», arriba). ¿El texto se queda igual, o dice que hay excepciones y quién las autoriza? Mientras, el texto se queda como está. (No frena el 3d.)~~ **Resuelta el 2026-12-21** (el usuario, a la coordinación): **solo se devuelve dinero por un cobro doble.** Las clases no usadas siguen sin reembolso ni transferencia, así que ese texto se queda; sin excepción por lesión, embarazo o mudanza (para eso se congela el paquete). Si el estudio cancela una clase, regresa la clase, no el dinero. Devuelve Gerencia, que también atiende «Por revisar».
- **A qué hora se hace el corte de caja:** con esa hora se puede poner un recordatorio en el Inicio, que todavía no tiene dibujo. Mientras, el corte lo hace una persona cuando quiera y nada se lo recuerda. (No frena el 3d; completa «Corte», arriba.)

Salió al hacer obligatoria la salud en Conócete (2026-12-11). Mientras no respondan, el código hace lo que dice el punto:

- **Aviso de privacidad y el permiso de salud:** sin la casilla del permiso no se termina la primera vez, así que el permiso de salud es necesario para tomar clases. Que su Aviso de privacidad lo diga (los textos legales se editan en Ajustes › Textos), y que cubra el contacto de emergencia, que es opcional. Mientras, el texto del permiso y el Aviso se quedan como están.

Salió de la revisión final del 2 (5a, 2026-12-14). Mientras no respondan, el código hace lo que dice el punto:

- ~~**Entrar con contraseña:** hoy la alumna entra con un código por correo (o con Google) y la sesión dura 90 días y se renueva con el uso. ¿Quieren que también pueda entrar con contraseña? Para crearla y recuperarla también hace falta que llegue un correo. Mientras, sin contraseña. Entrar con Face ID o huella (passkeys) va como mejora después del primer despliegue.~~ **Resuelta el 2026-12-15:** las dueñas autorizaron la contraseña (y las passkeys, que el usuario quitó ese mismo día: la sesión de 90 días basta). El código y Google se quedan. Cómo queda: `2026-12-15-alumna-contrasena-design.md`.

Salieron de la spec de los reportes (4b, `2026-12-22-reportes-4b-design.md`, 2026-12-22). No frenan nada; entre paréntesis, lo recomendado, que es lo que hará el sistema mientras no respondan:

- **Qué números quieren ver primero en Reportes:** (ocupación, alumnas sin venir y que no han vuelto, y renovación).
- **Retención:** ¿quieren saber cuántas de las que vinieron un mes vuelven al siguiente? (no por ahora: la renovación responde casi lo mismo; se agrega si lo piden, con al menos tres meses de datos).
- **Renovar:** ¿cuántos días tiene una alumna, después de que se le acaba el paquete, para que cuente como que renovó? (30; se cambia en Políticas › Para seguimiento).
- **Bajar los datos a Excel:** ¿quién puede bajar la lista de alumnas con su celular y su correo? (solo Gerencia; queda anotado quién y cuándo. Lo de salud no se baja nunca).
- **Recepción y Reportes:** ¿Recepción debe verlos? (no: ya ve a quién llamar en Inicio y Alumnas; Gerencia se lo puede prender).
- **Aviso de privacidad y Excel:** ¿cubre que el estudio baje los datos de las alumnas a un archivo? (que lo revise quien les lleve lo legal).

Salieron de la spec del pago a coaches (4c, `2026-12-22-nomina-4c-design.md`, 2026-12-22). No frenan nada; entre paréntesis, lo recomendado, que es lo que hará el sistema mientras no respondan:

- **Cómo les pagan hoy a las coaches:** ¿por clase, sueldo fijo o los dos, y cuánto a cada una? (se captura al empezar; sin eso no hay cálculo).
- **Cada cuándo:** ¿semana o quincena? ¿La semana va de lunes a domingo, y la quincena del 1 al 15 y del 16 a fin de mes? (quincena, con esos cortes; una coach puede ir distinto).
- **La alumna que falta:** ¿cuenta para el bono de la coach? (no; es un ajuste).
- **Clase a la que no vino nadie:** ¿se le paga a la coach? (sí, completa y sin bonos de alumnas; es un ajuste).
- **Clase que cancela el estudio:** ¿le pagan algo a la coach? ¿Depende de con cuánto tiempo le avisaron? (no; Gerencia puede pagarla caso por caso).
- **La suplente:** ¿cobra su tarifa o la de quien faltó? ¿Lleva algo extra? (su tarifa; el extra se pone con una regla).
- **Días festivos:** ¿pagan distinto? (no; se puede dar un bono a mano).
- **Adelantos o préstamos:** ¿dan, y luego los descuentan? (el sistema no los lleva).
- **Si a una coach se le pagó de más:** ¿qué hacen? (Gerencia decide si lo resta después o lo deja así; si se puede descontar, que lo diga su contador).
- **Lo que ve la coach:** ¿quieren que vea sus montos y el motivo de sus bonos? (sí, solo los suyos).
- **El Excel para su contador:** ¿qué datos necesita? (coach, clases, sueldo, bonos, ajustes y total, con el detalle de cada clase).
- **Dueñas que dan clase:** ¿alguna da clases y no cobra? (se le escribe tarifa de $0).

## 12. Lecturas de esta spec

Lo que no venía dicho en los acuerdos y se resolvió al escribir. Se cambia aquí si el usuario lo ve distinto.

1. Las piezas del 3 y del 4 dibujadas dentro de pantallas de la 2A no se pintan hasta su sub-proyecto (sección 1).
2. La fecha de nacimiento se pide en Tus datos (día, mes y año). Se guarda completa y en Mis datos se ve como «Cumpleaños», día y mes.
3. «Cerrar en todos mis dispositivos» va al final de Mis datos.
4. En «Elegir qué me avisan» hay dos canales y tres tipos; WhatsApp y «Novedades del estudio» llegan con el 4.
5. Apagar el correo apaga todos los correos de avisos, también «El estudio canceló tu clase» (decisión del usuario al revisar la spec). El código para entrar sale siempre porque no es un aviso.
6. ~~Congelar: los 15 días son por paquete y se pueden usar en varias pausas, como sugiere `cong-no` («Ya usaste tus 15 días de pausa»).~~ Reemplazada el 2026-12-04: una sola pausa por paquete (regla 8).
7. Una clase cancelada tarde libera su lugar, y ese lugar se ofrece a la lista de espera.
8. El reformer sugerido sale del que más ha usado; «Mi lugar de siempre» (4) lo reemplazará.
9. (Cambiada el 2026-12-01.) La semana existe en los dos anchos: en celular es el cuadro, sin «Mañana / Tarde».
10. El reloj marca como tomada la reserva al terminar la clase; el pase de lista de la 2B podrá cambiarla a falta.
11. Si cierra la app a la mitad del paso a paso, al volver sigue en el paso donde se quedó (2026-12-01).
12. Conócete dice «Guardar y elegir mi lugar» si llegó tocando una clase, y «Guardar» si no; el diseño solo dibuja la primera (2026-12-01).
13. Tus datos trae «Usar otro correo» abajo, aunque el paso dibujado no lo trae: lo pide la decisión del 2026-11-26 (2026-12-01).
14. Los estados que el diseño no dibuja (enviando, demasiados códigos, dentro de Instagram, cuenta en pausa, sin internet) se arman con las piezas de la línea y los revisa Fable (2026-12-01).

## Fuentes

- Acuerdos: `research\diseno-ui-ux\reservas-spec-2a-acuerdos-2026-11-25.md`.
- Respuestas del usuario por vuelta: `research\diseno-ui-ux\reservas-compu-cuenta\respuestas\` y `research\diseno-ui-ux\reservas-celular-desde-compu\respuestas\`.
- Investigación: `research\diseno-ui-ux\06` a `18`.
- La línea de la web (2026-11-28 a 2026-12-01): `research\diseno-ui-ux\alumna-linea-web-2026-11-28\` (`LEEME.md`, `CAMBIOS-SPEC-2A.md`, `ELECCIONES-V7.md` y `PENDIENTES-FABLE.md`); investigación en `DESIGN_DECISIONS.md` (D-19 y D-20).
- Precios y vigencias: `mockups\ALCANCE.md` y `web\src\config\content.ts`.
- Textos legales: `web\src\pages\terminos.astro` y `privacidad.astro`.
- Código del 1 que se reutiliza: `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/settings/`, `src/lib/email/`, `src/lib/maintenance/run.ts`, `src/lib/rate-limit.ts` y `src/lib/dates.ts`.

# Reservas 2A: la app de la alumna y las reglas

Fecha: 2026-11-25. Estado: diseño aprobado por el usuario en cinco partes. Es la primera de las dos specs del sub-proyecto 2 (`HOJA-DE-RUTA.md`); la 2B (el panel del equipo) se escribe cuando se cierre su diseño.

## De dónde sale

- El diseño de la alumna está cerrado en dos prototipos, que son la fuente de verdad visual y de textos:
  - **Computadora:** artifact JhGWtRj7PAvb3YTYDv1aWu, versión 19. Fuente en `research\diseno-ui-ux\reservas-compu-cuenta\app\` (`index.html`, `cuenta.js`, `afinada.js`, `flujos.js`).
  - **Celular:** artifact JCGEyViJmBNDFbNRTPL73B, versión 6. Fuente en `research\diseno-ui-ux\reservas-celular-desde-compu\cel2\`; la capa vigente es `c11.js`.
- Cada pantalla de esta spec lleva el nombre con el que se abre en su prototipo. Los nombres están en `research\diseno-ui-ux\reservas-celular-desde-compu\herramientas\pantallas.cjs`, grupos `cel2` (celular) y `app` (computadora). `node herramientas\fotos.cjs cel2|app [filtro]` las captura.
- Lo acordado antes de escribirla: `research\diseno-ui-ux\reservas-spec-2a-acuerdos-2026-11-25.md`.
- Si el código y el prototipo no coinciden, se ajusta el código, salvo por accesibilidad o por lo que esta spec dice distinto; esas diferencias se anotan en el commit.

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

## 1. Alcance

### Entra funcionando

- **Entrar y crear cuenta.** Bienvenida en celular y ventana sobre el calendario en computadora. Con Google o con un código por correo; sin contraseña. La primera vez pide los datos básicos. Antes de la primera clase pide lo de salud, con permiso fechado.
- **Horario.** Vitrina sin cuenta, con coaches y precios. Con cuenta: por día (lista o mosaico) y por semana, filtro de coach, 7 días.
- **Reservar.** Reformer sugerido, reserva hecha, Ilimitado con una clase por día. Sin clases, el botón sale apagado con «Ver paquetes».
- **Mis clases.** Próximas e historial, cambiar de lugar o de clase, cancelar.
- **Tu camino.** Tablero, metas y celebración.
- **Congelar.** Solicitud con calendario, retirarla mientras está en revisión y sus tres estados.
- **Lista de espera completa.** Anotarse, oferta de 30 minutos, tomar el lugar o pasarlo.
- **Avisos.** Campana y Tus avisos; por correo y en la app; se apagan por tipo.
- **Cuenta.** Menú, Mis datos, Escríbenos, Políticas e instalar.
- **App instalable**, con avisos en el celular.
- **Paquetes.** Solo enseña paquetes y precios.
- **Datos reales por script:** coaches (ya están en el sistema), horario de clases, reformers, tipos de paquete y reglas.

### No entra

- Todo lo que hace el equipo desde su panel (2B): pasar lista, aceptar pausas, cancelar o mover una clase, vender o ajustar paquetes, editar horario, paquetes, reformers y reglas. Las reglas del servidor ya quedan hechas en la 2A; la 2B les pone pantalla.
- Cobrar (3) y lo del 4. Ver «Lo que el prototipo enseña y llega después».
- Traer alumnas, saldos e historial de Acuity. Se decide en la entrega.
- Borrar la cuenta desde la app. Se pide por Escríbenos.

### Lo que el prototipo enseña y llega después

Estas piezas están dibujadas dentro de pantallas que sí entran. En la 2A no se pintan; su sub-proyecto las agrega en el lugar que ya tienen en el prototipo. No se pone ningún texto de «próximamente».

| Pieza | Dónde sale en el prototipo | Llega en |
|---|---|---|
| Botones «Comprar» y la hoja de pago | `paquetes`, `pagar`, `pago-*` | 3 |
| «Para alguien más · Tarjeta de regalo» | `paquetes`, `cuenta`, `regalo9*`, `regalo*` | 3 |
| «Pagos y recibos» | `cuenta`, `pagos9`, `recibo9`, `factura9`, `pagos`, `factura` | 3 |
| «Tus recibos» en «Quizá ya está aquí» | `escribe-tema`, `ayuda` | 3 |
| «Mi lugar de siempre» | `cuenta`, `lugarB`, `clase7-siempre`, `lugar` | 4 |
| «Invita a una amiga» | `cuenta`, `listo`, `hecha`, `meta9`, `meta`, `amiga9`, `inv10`, `amiga` | 4 |
| Reservar sin cuenta y llevar invitada | `invitada`, `clase7-dos` | 4 |
| Canal «WhatsApp» y «Novedades del estudio» | `avisos9`, `avisos` | 4 |

El menú de la cuenta se arma desde una sola lista; cada sub-proyecto agrega su renglón a esa lista.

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
- **Primera vez:** nombre, apellido, celular y fecha de nacimiento, y aceptar términos y privacidad (se guarda cuándo y qué versión). Sin eso no puede reservar. Esa pantalla no se puede cerrar ni saltar; trae «Usar otro correo» por si entró con uno que no era.
- **Salud:** se pide una vez, antes de confirmar la primera reserva, y se puede saltar («Si prefieres, díselo a tu coach al llegar»). Si la salta no se le vuelve a pedir; la puede llenar después en su cuenta. Para guardarla tiene que marcar el permiso.
- **Sesión:** dura 90 días y se renueva al usarla. «Cerrar sesión» cierra la de ese aparato; «Cerrar en todos mis dispositivos» cierra todas.
- **Cambiar el correo:** se manda un código al correo nuevo; hasta confirmarlo sigue entrando con el anterior.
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
  1. Crea las clases de los próximos 14 días desde el horario semanal.
  2. Vence las ofertas de la lista de espera y ofrece el lugar a la siguiente.
  3. Al empezar una clase, cierra su lista de espera.
  4. Al terminar una clase, marca como tomadas las reservas que siguen en pie y revisa las metas.
  5. Manda los recordatorios y los avisos de vencimiento.
- Cada tarea se puede repetir sin duplicar nada.
- Además, toda regla de tiempo se comprueba al abrir o tocar: una oferta vencida no se puede tomar aunque el reloj aún no la haya marcado.

### Correo y avisos en el celular

- Los correos salen por el sistema del 1 (`src/lib/email`), con el pie del estudio y plantillas en el estilo de las de hoy. Se revisan con `pnpm correos:vista`.
- Los avisos de la app son push web con claves propias (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). En iPhone solo funcionan con la app instalada. El permiso se pide con un toque, después de la primera reserva (`avisos`), nunca al abrir.
- Si un correo o un push falla, el aviso igual queda en la campana y el error se anota en el registro del servidor. Un aparato que ya no acepta push se da de baja.

### Dependencias nuevas

`web-push`, `@number-flow/react`, `canvas-confetti` y `qrcode`. Motion ya está. Las versiones se fijan en el plan de cada paquete.

## 3. Datos

Tablas nuevas, con nombres en inglés como las del 1. Cada paquete trae su migración.

| Tabla | Qué guarda |
|---|---|
| `student`, `student_session`, `student_account`, `student_verification` | Las cuentas de alumna. `student` lleva nombre, apellido, correo, celular, fecha de nacimiento, términos aceptados (fecha y versión), `active` y desde cuándo es alumna. |
| `student_health` | Lesión o molestia, embarazo, contacto de emergencia, y el permiso: fecha, versión del texto y fecha en que lo retiró. |
| `reformer` | Los 5: número, texto de dónde está («al centro del salón») y si está en uso. El cupo de una clase es el número de reformers en uso. |
| `schedule_slot` | El horario semanal: día, hora, coach (`team_member`) y duración (50 min). |
| `class_session` | Cada clase con su fecha y hora, su coach y su estado (programada o cancelada). Sale del horario semanal, pero cada una se puede mover o cancelar sola. |
| `package_type` | Nombre, precio, número de clases o ilimitado, vigencia en días, si es la clase muestra, si es el recomendado, orden y si se enseña. |
| `student_package` | El paquete de una alumna: tipo, clases, cuándo empieza, cuándo vence y de dónde salió (script o recepción; pago y regalo llegan en el 3). |
| `credit_movement` | Cada movimiento de clases de un paquete: cuánto (+1, −1, o 0 en Ilimitado), por qué, qué reserva, quién y cuándo. No se edita ni se borra. El saldo es la suma. |
| `booking` | Alumna, clase, reformer, paquete y estado: reservada, cancelada, cancelada tarde, tomada o falta. |
| `waitlist_entry` | Alumna, clase, orden de llegada y estado: esperando, ofrecida (con reformer y hora de vencimiento), aceptada, vencida o retirada. |
| `freeze_request` | Paquete, fechas, motivo (viaje, enfermedad u otro), estado (en revisión, aceptada, no aceptada o retirada), nota del equipo y quién la resolvió. |
| `student_notification` | La bandeja de la campana: tipo, texto, a dónde lleva, leída o no, y una clave para no repetir el mismo aviso. |
| `student_notification_pref` | Los interruptores: por dónde (correo, app) y de qué. |
| `push_subscription` | Cada aparato con avisos de la app. |

Índices que cuidan los choques:

- Un reformer por clase: único en `booking (class_session, reformer)` mientras la reserva esté reservada, tomada o falta.
- Una oferta por reformer: único en `waitlist_entry (class_session, reformer)` mientras la oferta esté en pie. Que una oferta y una reserva no ocupen el mismo reformer lo cuida la operación, con la clase bloqueada.
- Una reserva por alumna y clase: único en `booking (class_session, student)` en esos mismos estados.
- Una vez en cada lista: único en `waitlist_entry (class_session, student)` mientras espera o tiene oferta.

Las reglas son un ajuste nuevo, `reglasReservas`, en la tabla `setting` del 1 (un campo por regla, con su valor de arranque). Tiene su propio esquema en `src/lib/booking/rules.ts` y no entra en `SETTING_SCHEMAS`: esa lista es la de Datos del estudio y de «Publicar en mi página», y las reglas no se publican en la web. El contacto, la dirección y el WhatsApp salen de los ajustes que ya existen. Los textos de Términos y Privacidad se guardan como ajuste `textosLegales`, cargados desde `web\src\pages\terminos.astro` y `privacidad.astro`.

Los datos de salud no se escriben en la bitácora ni en el registro del servidor.

### Script de carga

`pnpm reservas:cargar` deja el estudio real y se puede correr varias veces sin duplicar:

- 5 reformers en uso.
- Horario de lunes a sábado: 7, 8, 9 y 10 AM, y 6, 7 y 8 PM. La coach de cada hora se toma de un archivo del script; mientras el estudio no lo confirme, es un reparto de ejemplo.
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
- Los textos legales los agrega el 2f a este mismo script, junto con la página que los enseña.

`pnpm reservas:paquete` le da un paquete a una alumna (para probar y, si hiciera falta, antes de la 2B).

## 4. Reglas

Cada valor es un campo de `reglasReservas`. Entre paréntesis, el valor de arranque.

1. **Qué paquete se usa.** El que vence primero entre los que tienen clases y cubren la fecha de la clase: la clase cae entre su inicio y su vencimiento, y fuera de una pausa aceptada.
2. **Ilimitado.** Una clase por día (1).

   «Tener una clase disponible para una fecha» quiere decir, en toda la spec: hay un paquete que cumple la regla 1 con saldo, o un Ilimitado que cubre esa fecha sin otra reserva ese día.
3. **Cuándo se puede reservar.** Desde 7 días antes (7) y hasta que empieza la clase (0 minutos).
4. **Cancelar.** Siempre pregunta. Hasta 6 horas antes (6) la clase regresa a su paquete. Después queda como cancelada tarde: la clase se pierde y el lugar se libera.
5. **Cambiar.**
   - De reformer: hasta que empiece la clase.
   - De clase: solo mientras cancelar todavía sea a tiempo (hasta 6 horas antes de la clase que deja, igual que la regla 4), y en un solo paso. O se hacen las dos cosas (soltar una y tomar la otra) o ninguna. La clase nueva tiene que caber en el mismo paquete, así que no usa otra clase.
6. **Choques.** La base impide dos personas en el mismo reformer y dos reservas de la misma alumna en una clase. La segunda en llegar ve el aviso de lugar tomado (`conflicto`) y elige otro.
7. **Lista de espera.**
   - Para anotarse hay que tener una clase disponible para esa fecha. Anotarse no cuesta.
   - Cuando se libera un lugar y faltan más de 60 minutos para la clase (60), se le ofrece a la primera que tenga clase disponible; las que no tienen se saltan y siguen esperando.
   - La oferta dura 30 minutos (30) y aparta ese reformer.
   - Al tomarlo se revisa otra vez que tenga clase; ahí se descuenta. Si ya no tiene, pasa a la siguiente.
   - Si se acaba el tiempo o dice «Ya no puedo», pasa a la siguiente. A quien se le acabó el tiempo le llega «Se acabó el tiempo» y puede anotarse otra vez.
   - Dentro de los últimos 60 minutos ya no se ofrece: el lugar queda libre en el horario para quien llegue.
   - Al empezar la clase, la lista se cierra sin aviso.
   - Nunca se enseña el lugar en la fila. Enseñarlo es un ajuste (apagado).
8. **Congelar.**
   - Hasta 15 días por paquete (15), sumando sus pausas aceptadas; una solicitud en revisión a la vez; no con el paquete vencido.
   - Motivos: viaje, enfermedad u otro.
   - En revisión, nada cambia y la alumna la puede retirar.
   - Al aceptarse: el vencimiento se recorre esos días, las reservas de esas fechas se cancelan y regresan al paquete, sale de las listas de espera de esos días y no puede reservar en ellos.
   - Si no se acepta, el paquete sigue igual y la alumna ve la nota del equipo.
9. **Clases tomadas.** Mientras no haya pase de lista (2B), una reserva que sigue en pie al terminar la clase cuenta como tomada. Tu camino cuenta las tomadas.
10. **Si el estudio cancela una clase.** Todas sus reservas regresan a su paquete, su lista de espera se cierra y se avisa a cada alumna.
11. **Reformer sugerido.** El que más ha usado, si está libre; si no, el libre más cercano a ese. La primera vez, el libre más cercano al centro.
12. **Metas de Tu camino.** 1, 10, 25, 50, 75 y 100 clases.
13. **Avisos con tiempo.** Recordatorio 3 horas antes (3); «tu paquete vence» 5 días antes (5); «te quedan pocas clases» al llegar a 2 (2).

Textos que también salen de las reglas: «Llega 10 minutos antes» y «Cancela sin costo hasta 6 horas antes».

## 5. Pantallas

Una sola app. Con menos de 1024 px de ancho se ve el diseño de celular (barra de abajo: Reservar, Mis clases, Paquetes, Cuenta). Desde 1024 px, el de computadora: menú lateral claro, el contenido en una hoja, la campana en la esquina y, a la derecha, tu próxima clase y la foto con tu camino. Decide el ancho de la ventana, no el aparato.

Los textos se copian del prototipo tal cual. Donde el prototipo usa datos de ejemplo (Sofía, sus clases, la coach de cada hora), van los reales.

### Entrar y cuenta nueva

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Bienvenida | `/entrar` | `bienvenida` | No hay: se ve la vitrina con la ventana encima |
| Elegir Google o correo | `/entrar` | `bienvenida` | La ventana de `index.html` sin `ses` |
| Escribe tu código | `/entrar` | `nueva` | La misma ventana, paso del código |
| ¿Cómo te llamas? | `/entrar` | `datos` | La misma ventana, paso de datos |
| Cuéntanos de tu salud | Hoja antes de la primera reserva | `salud` | Ventana con los mismos campos |

- `bienvenida` es una pantalla del motor del celular; no está en la lista de `pantallas.cjs` y se abre con `ver.html#bienvenida`.
- `datos` trae nombre, apellido y celular. Se le agrega la fecha de nacimiento, con el mismo estilo de campo.
- Con sesión, `/entrar` lleva al Horario. Si tocó una clase sin tener cuenta, al terminar de entrar regresa a esa clase.

### Horario y reservar

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Vitrina sin cuenta | `/` | El horario detrás de `nueva`, con «Entrar» | `index.html` con `entrada=no` |
| Horario por día, lista | `/` | `horario-sesion` | `horario` |
| Horario por día, mosaico | `/` | `mosaico` | `mosaico` |
| Horario por semana | `/` | No hay | `semana` |
| Filtro de coach | `/` | `coach-hoja`, `coach-semana` | «Elige coach» en `horario` |
| Elegir lugar | `/clase/[id]` | `clase7` (hoja) | Panel a la derecha, como en `sin-clases-pc` |
| Sin clases | `/clase/[id]` | `sin-clases` | `sin-clases-pc` |
| Lugar tomado | `/clase/[id]` | `conflicto` | El mismo aviso en el panel |
| Reserva hecha | Tras reservar | `listo` | `hecha` (el boleto) |
| ¿Te recordamos tu clase? | Tras la primera reserva | `avisos` | No hay |
| Pon LÜMA en tu inicio | Tras la primera reserva | `instalar` | No hay |

- La vitrina enseña la semana con sus coaches y lugares, y abajo los precios. «Entrar» y «Crear mi cuenta» abren lo mismo.
- Lista o mosaico lo elige la alumna, solo en «por día», y se recuerda en su cuenta, igual que Día o Semana.
- El filtro de coach enseña sus clases de los próximos 7 días.
- Estados de una clase en el horario: con lugares, último lugar, llena, «Tu lugar · N» y ya pasó.
- En computadora, la reserva hecha trae «A mi calendario» (baja un archivo `.ics`), «Seguir en el horario», «Cambiar lugar» y «Cancelar reserva».

### Mis clases, Tu camino y congelar

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Mis clases | `/mis-clases` | `misclases` | `mis` |
| Sin clases reservadas | `/mis-clases` | `vacio` | `mis`, vacía |
| Tu clase | `/mis-clases` | `gestionar` (hoja) | «Cambiar» y «Cancelar» en el renglón |
| Cambiar a otra clase | `/` con el aviso «Elige tu nueva clase» | `mover` | Igual, sobre `horario` |
| Cancelar | Ventana | `cancelar` | La misma ventana |
| Tu camino | `/mis-clases/camino` | `camino9` | `camino` |
| Todas mis clases en lista | `/mis-clases/camino` | `camino9-lista` | «Ver todas mis clases en lista» en `camino` |
| Meta lograda | Ventana | `meta9` | `meta` |
| Congela tu paquete | `/congelar` | `congelar`, `cong-cal` | `congelar` (panel al lado) |
| En revisión | `/mis-clases` | `cong-rev` | `cong-rev` |
| En pausa | `/mis-clases` | `cong-ok` | `cong-ok` |
| No se pudo | `/mis-clases` | `cong-no` | `cong-no` |

- «Renovar» y «Comprar otro paquete» llevan a `/paquetes`.
- La celebración de una meta sale una vez, la siguiente vez que abre la app después de lograrla.
- El tablero de Tu camino trae: el número de clases y desde cuándo, tus metas, tu coach, tu horario, tu reformer, mes a mes y la última. Sin «Tu ritmo».
- El copo va en azul apagado, chico, en la esquina de «En revisión» y «En pausa».

### Lista de espera

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Esta clase está llena | `/clase/[id]` | `espera-llena` | `espera-llena` |
| Estás en la lista | `/clase/[id]` | `espera-fila` | `espera-fila` |
| En Mis clases | `/mis-clases` | `espera-mis` | `mis` («En lista de espera») |
| Se liberó tu lugar | `/clase/[id]` | `espera-liberado` | `espera-libre` |
| Se liberó, al abrir la app | Hoja sobre lo que esté viendo | `al-abrir` | `espera-libre` |
| Se liberó, en Mis clases | `/mis-clases` | `espera-mis-libre` | `espera-mis-libre` |
| Se acabó el tiempo | `/clase/[id]` | `espera-tiempo` | `espera-tiempo` |

- El reloj de la oferta cuenta con la hora del servidor. En Mis clases va en un renglón («Reformer 3 · te quedan 29:39»).
- «Esta clase está llena» y «Se acabó el tiempo» enseñan las clases de ese día que sí tienen lugar.

### Paquetes

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Paquetes | `/paquetes` | `paquetes` | `paquetes` |

Las tarjetas, con el recomendado resaltado, el precio por clase y los recuadros de abajo («Antes de venir», «Si no puedes ir», «Si viajas»). Sin botones de comprar.

### Avisos y cuenta

| Pantalla | Dirección | Celular (`cel2`) | Computadora (`app`) |
|---|---|---|---|
| Tu cuenta | `/cuenta` | `cuenta`, `cuenta-fin` | El menú lateral |
| Tus avisos | `/avisos` | `avisos11`, `avisos11-vistos` | `campana` |
| Mis datos | `/cuenta/datos` | `datos9` | `datos` |
| Cambiar tu correo | `/cuenta/datos` | `cod10` (hoja) | `datos-cod` |
| Tu salud | `/cuenta/salud` | `salud` | El recuadro «Tu salud» de `datos`, con «Actualizar» |
| Borrar lo de salud | `/cuenta/salud` | `datos9-borra` | `datos-borra` |
| Elegir qué me avisan | `/cuenta/avisos` | `avisos9`, `avisos9-fin`, `avisos9-cero` | `avisos`, `avisos-cero` |
| Escríbenos | `/cuenta/escribenos` | `escribe`, `escribe-tema` | `ayuda` |
| Términos y privacidad | `/cuenta/politicas` | `pol11`, `pol11-priv` | `pol` |
| Pon LÜMA en tu inicio | `/cuenta/instalar` | `instalar9`, `noap9` | `cel`, `celNo` |

- **Tu cuenta (celular):** el pase «Tu paquete», Mis datos, Avisos, Pon LÜMA en tu inicio, Términos y privacidad, la tarjeta «Escríbenos» y «Cerrar sesión». La campana va arriba a la derecha, solo aquí; al tocarla, Tus avisos crece desde ella y trae una ✕ en su lugar.
- **Mis datos:** cada dato con «Cambiar», y el recuadro «Tu salud» con la fecha del permiso a la vista. Al final, «Cerrar en todos mis dispositivos» como botón gris (no está dibujado; lleva el estilo del botón secundario).
- **Tu salud:** los mismos campos de la primera vez. «Borrar mis datos de salud» borra la lesión y lo de embarazo y retira el permiso; el contacto de emergencia se queda.
- **Elegir qué me avisan:** «Por dónde» trae En la app y Correo. «De qué» trae Recordatorio de tu clase, Se liberó un lugar y Tu paquete está por vencer. Con los dos canales apagados sale la nota suave de `avisos9-cero`, con el texto ajustado a dos. «Pon LÜMA en tu inicio» sale ahí si no la tiene instalada.
- **Escríbenos:** la lista de temas; cada tema se abre en su lugar con «Quizá ya está aquí» (ligas a Mis clases, Paquetes o Mis datos, según el tema) y el botón «WhatsApp», que abre el chat del estudio con el mensaje ya escrito. Al lado, el teléfono del estudio.
- **Términos y privacidad:** los mismos textos de la web, en página propia, con pestañas cortas y cada título en un renglón.
- **Instalar:** los pasos según el aparato (iPhone con Safari, Android), el caso «¿No te aparece Agregar a inicio?» y, en computadora, el QR que lleva a la app.

## 6. Lo visual y la accesibilidad

- Young Serif en títulos, horas y números; Outfit en el texto.
- Tierra en lo que se toca, beige (`#efe7d6`) en los recuadros, botón secundario en gris, copo en azul apagado (`#557a96`). El carbón (`#2c2c2c`) va donde lo traen los prototipos.
- Efectos aprobados:
  - el boleto de la reserva hecha, con movimiento;
  - la luz ámbar que sigue al cursor sobre una clase y el halo al elegirla (solo con ratón);
  - la campana que crece hasta ser Tus avisos;
  - confeti al lograr una meta;
  - números que cuentan (saldo, clases de Tu camino, el reloj de la oferta);
  - transiciones de vista entre pantallas.
- Con «reducir movimiento» activado, todo queda quieto.
- En computadora nada crece con el monitor: el contenido tiene un ancho máximo y va centrado en su hoja. El menú lateral se recoge solo en ventanas angostas.
- Botones de al menos 44 px, letra de lectura de 16 px o más, contraste AA. Ninguna acción depende de un enlace chico subrayado.
- El contacto, la dirección y los textos legales salen de los ajustes; las fotos de las coaches, de su ficha.
- Manifiesto con el ícono provisional (`scripts/hacer-iconos.ts`) hasta que elijan las dueñas. El service worker es mínimo: recibe los avisos y enseña una pantalla de «sin conexión». No guarda el horario.

## 7. Avisos

Todos llegan a la campana. Si la alumna apaga el correo, deja de recibir correos de avisos: ninguno se salta su interruptor.

El código para entrar no es un aviso: lo pide ella en ese momento y sin él no puede entrar, así que sale siempre y no aparece en «Elegir qué me avisan».

| Aviso | Correo | App | Interruptor |
|---|---|---|---|
| Código para entrar | siempre (no es un aviso) | no | ninguno |
| Reserva hecha o cambiada | sí | no | solo el de Correo |
| Recordatorio 3 h antes | sí | sí | Recordatorio de tu clase |
| Se liberó tu lugar | sí | sí | Se liberó un lugar |
| Se acabó el tiempo | no | sí | Se liberó un lugar |
| El estudio canceló tu clase | sí | sí | solo los de canal |
| Pausa aceptada o no | sí | sí | solo los de canal |
| Vence en 5 días · te quedan 2 clases | sí | sí | Tu paquete está por vencer |
| Lograste una meta | no | no (solo campana) | ninguno |

- Un aviso sale por un canal si la tabla lo marca, el canal está encendido y su tipo está encendido.
- El recordatorio no sale si reservó con menos de 3 horas.
- «Vence en 5 días» solo sale si le quedan clases. «Te quedan 2 clases» sale una vez por paquete.
- Cada aviso de la campana lleva a su pantalla: la clase, Mis clases, Paquetes o Tu camino.
- Con los dos canales apagados, «El estudio canceló tu clase» solo queda en la campana. Para la 2B: al cancelar una clase, el panel le enseña al equipo a quién no le llegó por ningún canal, para que le avise de otra forma.
- Sin WhatsApp: es del 4.

## 8. Permisos y seguridad

- La 2A no agrega permisos al panel.
- El servidor revisa en cada operación que la reserva, la pausa, el paquete o el dato sea de la alumna que lo pide. Nunca se confía en un identificador que llega del navegador.
- Los datos de salud solo los lee su dueña. Quién más los ve (su coach y Gerencia) se define en la 2B.
- Quedan anotados para la 2B, sin crearse todavía: aceptar o rechazar pausas, devolver una clase perdida, reservar por una alumna, ajustar saldos, editar el horario, los paquetes, los reformers y las políticas, cancelar una clase, y ver alumnas y su salud.

## 9. Pruebas

- **Reglas** (`pnpm test`): las funciones puras con sus casos borde. Justo en las 6 horas, a un minuto del inicio, un paquete que vence ese día, Ilimitado con clase ese día, una pausa que toca el vencimiento, y dos paquetes vigentes.
- **Contra la base real** (`pnpm test:pg`):
  - dos alumnas por el mismo reformer a la vez;
  - una oferta que vence mientras se acepta;
  - una pausa aceptada que devuelve clases y saca de listas;
  - una clase cancelada por el estudio;
  - el reloj corrido dos veces sin duplicar nada.
- **Navegador** (`pnpm test:e2e`), a 390 y a 1440 px: entrar con código, reservar, cambiar de lugar y de clase, cancelar a tiempo y tarde, anotarse en la lista de espera y tomar el lugar, pedir y retirar una pausa. Cada pantalla pasa la revisión de accesibilidad (axe).
- **Fidelidad:** cada pantalla lado a lado contra su captura del prototipo, a los dos anchos.
- Las dos direcciones se prueban: lo de un lado da 404 en el otro.

## 10. Paquetes de trabajo

Un plan y una rama cada uno, en este orden. Cada uno termina con sus pruebas en verde.

| Paquete | Qué trae | Queda hecho cuando |
|---|---|---|
| **2a · Datos y reglas** | Las tablas de reformers, horario, clases, paquetes, movimientos, reservas, lista de espera, pausas y la bandeja de avisos (`student_notification`); `student` en su forma mínima; el módulo `src/lib/booking/`; el ajuste `reglasReservas`; el paso del reloj; `reservas:cargar` y `reservas:paquete`. | Todas las reglas de la sección 4 pasan sus pruebas, sin ninguna pantalla. |
| **2b · Entrar y armazón** | La segunda dirección en el proxy; las cuentas de alumna con código y Google; datos básicos y salud; el armazón de celular y de computadora con su menú; manifiesto y service worker. | Una alumna entra por `reservas.` en celular y computadora, y lo de cada lado da 404 en el otro. |
| **2c · Horario y reservar** | Vitrina, Horario (día, semana, lista, mosaico, coach), elegir lugar, lugar tomado, sin clases, reserva hecha y Paquetes. | Reserva de punta a punta en los dos anchos. |
| **2d · Mis clases** | Mis clases, cambiar de lugar y de clase, cancelar, Tu camino con metas y congelar con sus estados. | Cambiar, cancelar y pedir una pausa de punta a punta. |
| **2e · Lista de espera y avisos** | La lista de espera con su oferta; la campana y Tus avisos; los correos; el push y su permiso; los recordatorios del reloj. | La oferta corre completa y cada aviso de la sección 7 sale por donde debe. |
| **2f · La cuenta y pulido** | Mis datos y salud, elegir qué me avisan, Escríbenos, Términos y privacidad, instalar, y el repaso de fidelidad de todas las pantallas. | Todas las pantallas de la sección 5 pasan fidelidad y accesibilidad. |

- El 2a deja `student` con lo mínimo (identificador, nombre y correo) para que las demás tablas apunten a ella; el 2b la completa con las tablas de Better Auth y `student_health`.
- Las reglas del 2a ya escriben cada aviso en la bandeja, en la misma transacción que lo causa. El 2e agrega los interruptores, los aparatos con push, los envíos por correo y app, y las pantallas.

## 11. Dudas para las dueñas

No frenan nada: cada una arranca con su valor y se cambia desde los ajustes.

- **Congelar:** si piden comprobante, si se puede partir en varias pausas, si aplica al Ilimitado, si tiene costo y qué otros motivos aceptan.
- **Lista de espera:** cuántos minutos para tomar el lugar, y cuánto antes de la clase se deja de ofrecer.
- **Vigencia** de la clase muestra y de la clase suelta.
- **Reformers:** si los 5 son iguales.
- **Ícono** de la app.
- **Entrar con Google:** hay que registrar la app con la cuenta de Google del estudio (da dos claves). Mientras no estén, se entra con el código por correo y el botón de Google no aparece.
- **Metas:** si llevan premio.
- **Escríbenos:** en qué horario contestan.
- **Textos legales de la web:** hablan de un paquete «Ilimitado» y de reservar «por WhatsApp».
- **Permiso de salud:** que un abogado revise el texto.
- **Coach de cada hora:** el reparto real del horario.
- **Dónde está cada reformer:** el mapa del salón (hoy van con un acomodo provisional).

Salieron al programar el 2a (2026-11-25). Mientras no respondan, el código hace lo que dice cada punto:

- **El estudio cancela una clase:** quien ya había cancelado tarde no recupera su clase, y a quien estaba en lista de espera no se le avisa.
- **Horas de los avisos:** el recordatorio sale 3 horas antes (el de la clase de 7:00 llegaría a las 4:00) y «Tu paquete vence» a la medianoche. Se ajusta antes de que salgan los correos y el push (2e).
- **Vigencia contada con los dos días:** un paquete de 30 días que empieza el 23 de noviembre sirve hasta el 23 de diciembre, ambos incluidos (31 días de uso).
- **Pausa aceptada tarde:** cuenta desde el día en que se acepta, no desde la fecha pedida, y no toca las clases que ya tomó.
- **Solicitudes de pausa:** una en revisión por paquete (una alumna con dos paquetes puede tener dos).
- **Pausa y lista de espera:** la pausa la saca de todas las listas de espera de esos días, aunque otro paquete suyo cubra esas fechas.

## 12. Lecturas de esta spec

Lo que no venía dicho en los acuerdos y se resolvió al escribir. Se cambia aquí si el usuario lo ve distinto.

1. Las piezas del 3 y del 4 dibujadas dentro de pantallas de la 2A no se pintan hasta su sub-proyecto (sección 1).
2. La fecha de nacimiento se pide en `datos`, que en el prototipo no la trae. Se guarda completa y en Mis datos se ve como «Cumpleaños», día y mes.
3. «Cerrar en todos mis dispositivos» va al final de Mis datos.
4. En «Elegir qué me avisan» hay dos canales y tres tipos; WhatsApp y «Novedades del estudio» llegan con el 4.
5. Apagar el correo apaga todos los correos de avisos, también «El estudio canceló tu clase» (decisión del usuario al revisar la spec). El código para entrar sale siempre porque no es un aviso.
6. Congelar: los 15 días son por paquete y se pueden usar en varias pausas, como sugiere `cong-no` («Ya usaste tus 15 días de pausa»).
7. Una clase cancelada tarde libera su lugar, y ese lugar se ofrece a la lista de espera.
8. El reformer sugerido sale del que más ha usado; «Mi lugar de siempre» (4) lo reemplazará.
9. La semana solo existe en computadora; el celular tiene la tira de días.
10. El reloj marca como tomada la reserva al terminar la clase; el pase de lista de la 2B podrá cambiarla a falta.

## Fuentes

- Acuerdos: `research\diseno-ui-ux\reservas-spec-2a-acuerdos-2026-11-25.md`.
- Respuestas del usuario por vuelta: `research\diseno-ui-ux\reservas-compu-cuenta\respuestas\` y `research\diseno-ui-ux\reservas-celular-desde-compu\respuestas\`.
- Investigación: `research\diseno-ui-ux\06` a `18`.
- Precios y vigencias: `mockups\ALCANCE.md` y `web\src\config\content.ts`.
- Textos legales: `web\src\pages\terminos.astro` y `privacidad.astro`.
- Código del 1 que se reutiliza: `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/settings/`, `src/lib/email/`, `src/lib/maintenance/run.ts`, `src/lib/rate-limit.ts` y `src/lib/dates.ts`.

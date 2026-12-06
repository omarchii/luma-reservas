# Reservas 2e-avisos (la parte del servidor): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada aviso que ya cae en la bandeja de la alumna (lo dejan las reglas del 2a) salga además por correo y al celular, según la tabla de la sección 7 de la spec y sus interruptores, sin repetirse y sin mandar lo que ya no sirve.

**Architecture:** La bandeja (`student_notification`) es la fuente de verdad: cada aviso entra ahí en la misma transacción que lo causa, como ya hace el 2a. El 2e le agrega columnas de envío y un ciclo propio (`src/lib/avisos/`) que cada minuto, y unos segundos después de cada aviso nuevo, toma lo pendiente con `FOR UPDATE SKIP LOCKED`, decide por qué canal sale (la tabla de la spec y los interruptores), revisa que todavía sirva y lo manda por correo (el sistema de correos del 1) y por push web (`web-push`, llaves VAPID) a los aparatos de la alumna. Cada aparato va ligado a su sesión: al cerrarla, se borra. El service worker del 2b aprende a enseñar el aviso y a abrir su pantalla. Las pantallas (la campana, Tus avisos, Elegir qué me avisan y el ícono del aviso) son las tareas 17 a 20, con su dibujo cerrado (puestas al día el 2026-12-05).

**Tech Stack:** Next.js 16, Drizzle (PGlite en pruebas, Postgres real en `test:pg`), Better Auth 1.7.25 (la sesión de la alumna), Vitest. Dependencias nuevas: `web-push` 3.6.7 y `@types/web-push` 3.6.4.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`: secciones 2 («Correo y avisos en el celular», «El reloj»), 3 (`student_notification`, `student_notification_pref`, `push_subscription`), 4 (regla 13), 5 («Avisos y cuenta», que espera a Fable), 7 (la tabla de avisos), 10 (paquete 2e) y 11 («Horas de los avisos»).

**Investigación:** `..\..\research\tecnica\push-web-2026-12.md` (2026-12-01), sobre todo «Qué cambia para LÜMA». De ahí salen las lecturas 4 a 9.

**Escrito el 2026-12-01 desde `reservas-2b` (2adab5a)**, porque el 2b aún no está unido a `reservas-2`. **Puesto al día el mismo día contra `reservas-2b` en `d275f23`** (con las tareas 12, 13 y 14 del 2b; unido a esta rama en `1a15b3f`): ver «Puesta al día contra el 2b», abajo. **Y otra vez contra `reservas-2` en `741374a`** (el 2b terminado, unido a esta rama en `49d4f7e`): lo único que tocó a este plan fue `a6fea72` (la caché de «Sin conexión» lleva el resumen de su página y el service worker solo atiende navegaciones `GET`); quedó en la lectura 16 y en la tarea 13. Se ejecuta con **C4** cumplido: usa el armazón, la sesión y el service worker del 2b (tareas 7, 12 y 14).

**Tareas 17 a 20 puestas al día el 2026-12-05** con el dibujo cerrado (spec 2A en `7ee3b1e`): ver «Las pantallas: tareas 17 a 20», al final.

**Revisado en agente aparte el 2026-12-01** (`luma\research\revisiones\plan-2e-avisos-2026-12-01.md`) **y corregido con las respuestas del usuario:** ver «Cambios tras la revisión», abajo. Qué avisos van por correo lo decidió el usuario el mismo día (lectura 18). El plan está listo para ejecutar las tareas 1 a 16.

## Cambios tras la revisión (2026-12-01)

El usuario contestó el informe: lecturas 4 a 9 aprobadas, todo lo de «conviene» y los menores, y dos cambios propios.

- **Sin horas de silencio** (lectura 3): cada aviso sale en cuanto se produce. Se quitan las reglas `avisosSilencioDesde` y `avisosSilencioHasta`, `SILENCE_EXEMPT` e `inSilence` (tareas 2 y 9). Con eso desaparece el problema de «El estudio canceló tu clase» retenido de noche.
- **Menos correos** (lectura 18, decidido el mismo día): la reserva hecha o cambiada ya no va por correo; el recordatorio, «Se liberó tu lugar» y los del paquete van por correo solo si no le llegaron al celular; «El estudio canceló tu clase» y la pausa, siempre. Cambian la tabla de la sección 7 de la spec (en esta rama), `CHANNELS` (tarea 2), un resultado nuevo, `no_hizo_falta` (tareas 1 y 2), y `deliverOne`, que ahora manda primero al celular (tarea 9).
- Hasta cuándo sirve: «Reserva confirmada» y «Cambiaste tu reserva» ya no salen si la reserva no sigue en pie (lectura 4, tarea 8).
- El asunto de las llaves es `mailto:hola@lumapilates.mx` cuando la dirección de la app no es `https` (lectura 9, tarea 6): `web-push` rechaza `http://reservas.localhost:3000`.
- Mandar: cada canal anota su resultado en cuanto sale y, al retomar un aviso, no se repite lo que ya salió; cada vuelta trabaja máximo 4 minutos y suelta lo que no alcanzó; el resultado solo se escribe si la toma sigue siendo de esa vuelta (lectura 15, tarea 9). Pruebas nuevas de vencidos, de sesión cerrada y de otra alumna (tarea 9).
- Un correo por segundo (lectura 12, tarea 10).
- El service worker: `navigationPreload` y solo borra versiones viejas de su caché (lectura 16, tarea 13).
- Menores: `saveDeviceAction` con `sensitive` y la llave foránea como «Tu sesión se cerró» (tarea 12); el ciclo de avisos en su propio `try` (tarea 10); la ruta `/cuenta/avisos` (tarea 19); las llaves en «Variables» y en la lista de despliegue del README (tarea 16); sin la nota de tipos de `web-push` (tarea 6).

## Avance de la ejecución (2026-12-02)

Las tareas 1 a 16 están hechas en `reservas-2e-avisos`. El Step 1 de la 15 se hizo el 2026-12-02, con el 2c ya unido (`f044df1`, `b9afa7f`). Las 17 a 19 esperan a Fable.

**Commits por tarea:**

| Tarea | Commits |
|---|---|
| 1 | `d2a1fe0` |
| 2 | `1c5b0c1` |
| 3 | `4beeb26` |
| 4 | `0521920` |
| 5 | `9a46152`, `31f5a98` |
| 6 | `953f118` |
| 7 | `538e115`, `2a3b4e9` |
| 8 | `00b92d3`, `d62858b` |
| 9 | `3920ff1`, `dbf8e14` |
| 10 | `af1b9fd` |
| 11 | `eeeb2d8`, `5f1bfc8` |
| 12 | `6ee90a4`, `d2fdf9c` |
| 13 | `fdb646b`, `033962c` |
| 14 | `542375e` |
| 15 | código de apoyo: `b2ee1af`, `78512cd`, `d9843c8`; Step 1 con el 2c unido: `f044df1`, `b9afa7f` |
| 16 | `0f61d77` |

**Lo que cambió respecto al plan:**

- T5: `isPushEndpoint` exige la dirección ya normalizada (`new URL(v).href === v`), porque `web-push` 3.6.7 la lee con `url.parse` y `https://fcm%2egoogleapis%2ecom/x` iría a otro host.
- T5: las llaves se revisan por bytes (p256dh de 65 que empieza con 0x04, auth de 16), no solo por su forma.
- T5: el recorte a 10 aparatos nunca borra el que se acaba de guardar.
- T5: `devicesFor` exige que la sesión sea de la misma alumna, para no mandar a un aparato ajeno.
- T6 y siguientes: en Vitest 5, `beforeEach(() => { x.mockReset(); })` va con llaves; sin ellas, el mock que devuelve se toma como función de limpieza.
- T9: cada aparato tiene su propio `catch` y se les manda a todos a la vez, para que uno que falla no frene a los demás.
- T9: `appLink` deja que el botón del correo lleve solo a rutas de la app.
- T9: la vuelta que perdió la toma no manda el correo, para no repetirlo.
- T9: el pie del correo se carga antes de tomar el aviso, para no alargar la toma.
- T10: una vuelta a la vez por proceso (el ciclo del minuto y el empujón no se pisan) y un correo por segundo.
- T11: una prueba más que fuerza el choque de dos vueltas con `lock table`, para no depender de quién gane la carrera.
- T12: `removeDeviceAction` también va con `sensitive`, para no dejar la dirección del aparato en el registro.
- T13: `inApp` en el service worker; si `navigationPreload` falla, igual toma el control; al tocar el aviso, la ventana pasa al frente.
- T15: `saveAfterPermission` y `rememberRegistration`, para que el toque de «Sí, avísame» no espere al service worker (tope de 3 s); al cambiar de llave se borra la dirección vieja.
- T15, Step 1: además del service worker, `pedirPermisoDeAvisos` exige `PushManager` (igual que `browserEnv().hasPush`), para no intentar guardar donde no hay push (Safari viejo de computadora). Sus pruebas (`tests/alumna-permiso-avisos.test.ts`) cuidan que entre el permiso y el guardado no haya otra espera (el toque de Safari) y que el botón no espere al servidor.

**Riesgos aceptados:**

- Si la base falla justo después de mandar un push, al retomar el aviso ese push sale otra vez (llega al menos una vez).
- El correo de un aviso podía repetirse si otra vuelta retomaba el aviso mientras se mandaba, o si la base fallaba justo después de mandarlo (su resultado se anota junto con el cierre del aviso). Desde `15a1377` una vuelta ya no puede quedarse trabada hasta los 10 minutos en que otra la retoma (Resend corta a los 15 s), y desde `7b7ce96` cada correo de aviso lleva la llave `aviso-<id>-correo` (`Idempotency-Key`): si se vuelve a mandar dentro de 24 h **con el mismo cuerpo**, Resend no lo repite. Si el cuerpo cambió bajo la misma llave (un despliegue entre el envío y el reintento cambió el texto o el pie), Resend responde 409 `invalid_idempotent_request` y no lo manda; desde `4e6b351` eso cuenta como `enviado` (`AlreadySentError`), porque ya salió una vez. Pasadas las 24 h la llave caduca, pero ningún aviso vive tanto (`MAX_AGE_MS`). Un correo que Resend aceptó pero tardó más de 15 s en contestar queda `fallo` y no se reintenta: no se repite, pero el registro dice que no salió.
- **El tiempo límite de 15 s vale para todos los correos, no solo los avisos** (`RESEND_TIMEOUT_MS`, `src/lib/email/drivers.ts`). Si Resend acepta el correo pero contesta después de los 15 s, quien lo mandó lo cuenta como error aunque sí salió. Poco probable, pero pasa en dos lugares con efecto visible: en el cambio de correo del panel (`src/lib/accounts/email-change.ts:125-130`) se borra el token y la persona recibe un enlace que ya no sirve (lo vuelve a pedir); en la invitación (`src/lib/invite.ts:48`) el admin ve un error aunque la invitación salió (si la reenvía, llega otra que sí sirve).
- **Una ventana de milisegundos para el push de «Se acabó el tiempo» de una clase que sí reservó.** `book` vence la oferta en su propia transacción (`settleDueOffers`, que deja el aviso y empuja la vuelta) y reserva en otra; el aviso se borra al final de la segunda (`forgetTimeUp`). Si la vuelta de envíos toma el aviso entre las dos y la reserva todavía no se guarda, la vigencia no la ve y el push sale. La vuelta espera unos segundos tras el empujón, así que es casi imposible; si pasa, en la campana ya no queda.
- **Un push puede llegar hasta un minuto después de que venció la oferta** (nota, no se arregla): el tiempo de vida del push tiene un mínimo de 60 s (`pushMessage`, `src/lib/avisos/canales.ts:82`), así que si sale con menos de un minuto de oferta, el servicio de push puede entregarlo pasada la hora. El aviso dice «Tienes hasta las…» y la pantalla de la clase ya enseña la oferta vencida.

**Decidido por el usuario (2026-12-02):** si el estudio cancela una clase ya empezada (se permite), «El estudio canceló tu clase» sale igual, por correo y al celular, hasta que termina la clase (antes vencía al inicio). Está en `src/lib/avisos/vigencia.ts` y en la lectura 4.

**Pendientes para otros:**

- ~~**2c, al unirse:** `pedirPermisoDeAvisos` llama a `saveAfterPermission` (Step 1 de la tarea 15).~~ Hecho el 2026-12-02 (`f044df1`, `b9afa7f`).
- **Prueba a mano después de desplegar:** en iPhone con LÜMA en el inicio, que «Sí, avísame» deje el aparato guardado (entre el permiso y `subscribe()` queda una sola espera, `getSubscription()`, que la revisión de la tarea 5 ya aceptó).
- ~~**Fable:** las tareas 17 a 19 y el ícono del `badge`.~~ Dibujados (2026-12-02 y 2026-12-04); son las tareas 17 a 20, puestas al día el 2026-12-05.
- **2f:** tras «Cerrar en todos» o una sesión vencida, el número del ícono se queda viejo en el otro aparato. ~~Además, iPad con Safari se presenta como Mac: `pushState` da `no-disponible` en lugar de `instalar`; hay que detectar `maxTouchPoints > 1`.~~ Lo del iPad, hecho en la tarea 19 (`touchMac`).
- **2B (el panel):** «a quién no le llegó» con `email_result` y `push_result`. Los avisos de antes de la migración quedan entregados con los dos resultados en NULL: son «de antes de los envíos», no «no le llegó».
- ~~**Correo:** `resendDriver` (`src/lib/email/drivers.ts`) no tiene tiempo límite. Si se toca, conviene `AbortSignal.timeout(15_000)` o algo parecido.~~ Hecho el 2026-12-05 (`15a1377`): corta a los 15 s (`RESEND_TIMEOUT_MS`) y el aviso queda `fallo`, no `enviado`.
- **Ya venía de antes del 2e:** el código de navegador de `/panel/cuenta` arrastra drizzle y el esquema por `src/lib/accounts/text-size.ts`.

**Antes de subir a `main`:** ver la sección «Antes de subir a `main` (lo hace el usuario)», al final de este plan.

## Avance de las pantallas (2026-12-05)

Las tareas 17, 18 y 20 están hechas en `reservas-2e-avisos`, después de traer `reservas-2` (`490221f`, con Mis clases ya construida; ahí está la campana y en la prueba de las cuatro pestañas). La 19 sigue pendiente: la hace el 2f-cierre (hecha el 2026-12-06, ver «La tarea 19» abajo). Cada tarea la construyó Opus high con comprobación visual (390 y 1280 px junto al dibujo) y se revisó contra la spec en un agente aparte (Opus high); la 17 tuvo además revisión de calidad. Al final hubo una revisión de toda la rama y se trajo `reservas-2` otra vez (`3cfacde`, la unión del 2d `1bccee9`, sin migración). Vitest 2318, `tsc` y lint limpios; las 229 pruebas de navegador de la alumna en verde con `E2E_PORT=3104`. **Sin unir a `reservas-2` y sin subir.** Mientras no exista la 19, la liga «Elegir qué me avisan» da 404 y la columna derecha de `/avisos` en computadora solo dice «Qué te avisamos»: esta rama no llega a `main` sin la 19.

| Tarea | Commits |
|---|---|
| 17 | `a46041a`, `8381279`; revisión: `03298d9`, `9274218`, `42aa3d5` |
| 18 | `2954df2`; revisión: `770e206` |
| 20 | `eabb433` |
| Revisión de la rama | `0bd1bf6` (la animación de la campana con su propio nombre; «Entrar» regresa), `3cfacde` (unión con `reservas-2`) |

**Lo que cambió respecto al plan** (manda el CSS del dibujo):

- T17: el esqueleto late de .45 a 1 (`f2-late`), con filas de 64 px y línea entre ellas (`.f2-fl`); en la página, tarjeta sin sombra (`.f2-avk`). La bandeja crece desde `scale(.25)` (`l-crece`). La ✕ del panel es `.circ.s` (carbón de 36 px, tierra al pasar el cursor) y la de Tus avisos `circ camp-x` (carbón de 40 px, que se toca en 44). «Elegir qué me avisan» es `.lnk` (`aTextLink`). «Tomar mi lugar» es `btn pri xs`. El ícono sin red es `CloudOff` (nube tachada, `IC.sinred`). La cabecera de celular lleva `-mt-1` para quedar como `.cab` (todo baja 8 px en Mis clases y Tu cuenta).
- T17: con el panel abierto, el punto y el nombre de la campana siguen con «N nuevos» (`campB`). El panel se cierra al tocar cualquier liga suya. Al abrirse, el foco va a su título. Sin sesión, la bandeja dice «Tu sesión se cerró. Entra de nuevo.» con «Entrar», que regresa a la página (`SESSION_CLOSED` pasó a `src/lib/messages.ts`; `action.ts` lo vuelve a exportar). `marcarVistos` corta por la fila del lugar 50 y su id, no por la fecha. Las ofertas de más de 24 h no se consultan. El número de la campana no se pierde al navegar rápido y no pide una lectura encima de otra (las de «al volver» como mucho una cada 30 s).
- T18: el título mide 30 px en celular (`--l-s-h1`) y «avisos» va sin itálica (`.ln em{font-style:normal}`; ningún título de la app la usa). «Cuenta» es `.lnk` de 44 px. Las partes van a 24 px en computadora (22 en celular). La columna derecha va a 24 px (`.pc-rail`). La página crece desde la ✕ (`calc(100% - 20px) -44px`), solo en celular y con relleno `backwards`. «N nuevos» no sale si la bandeja falla. `/avisos` sin cuenta va a `/entrar?volver=%2Favisos`.
- T20: el script envuelve el `await` en `main()` (tsx lo corre como CommonJS).
- Revisión de la rama: `.a-crece` ya existía (los precios de la vitrina); la campana usa `a-campana-crece` y Tus avisos `a-avisos-crece`.

**Deuda que queda (a propósito):**

- La cuenta regresiva de la oferta usa el reloj del aparato, no el del servidor.
- El botón carbón con ✕ se repite en `campana.tsx` (dos veces), `modal.tsx` y `quitar-pausa.tsx`: conviene una sola pieza.
- `listInbox`, `markNoticeReadAction` y `markAllNoticesReadAction` ya no los usa ninguna pantalla.
- Con el reintento de Playwright en CI (`retries: 1`), una prueba que ya gastó los avisos de su alumna falla en el reintento.
- ~~Tus avisos crece en cada entrada en celular, no solo al llegar desde la campana (el dibujo lo liga a la campana).~~ Arreglado en `fb69aa7`.
- ~~«Cuenta · Avisos» se hizo aparte de `CuentaCabeza` del 2f: unirlas cuando el 2f esté unido.~~ Unidas en la tarea 19 (`1a081de`, `CuentaMigas`).
- `/avisos` en celular también lee `getPrefs` y monta `ElegirAvisos` escondido (la columna derecha solo se ve en computadora; la página no sabe el ancho en el servidor). Es una consulta chica y el componente no pide nada al servidor hasta que se toca; si se quiere, se puede montar solo con `useDesktop()`.
- Las regiones `role="status"` de Elegir («No pudimos guardar…», «Con los dos apagados…») aparecen ya con su texto, como en toda la app: algunos lectores de pantalla no anuncian una región viva que nace llena. Arreglo, si se quiere, para toda la app: dejar la región montada y vacía, y poner el texto después.
- En computadora la columna de «Qué te avisamos» es `section` en `/cuenta/avisos` (por `soloRailEnCelular`) y `aside` en `/avisos`: la misma página con dos marcas distintas. Aceptado en la segunda revisión de la tarea 19.
- En `/avisos` de computadora conviven la bandeja de la página y la de la campana del título: si se abre la campana, su panel dice «Ya los viste» mientras la página sigue con «Nuevos».
- La ✕ de Tus avisos lleva a Reservar si la alumna abrió un aviso y regresó con «atrás» (la marca de la campana se lee una vez).
- Si el layout se vuelve a pintar con el mismo número que tenía antes de abrir la bandeja, el punto no se prende hasta cambiar de página o volver a la app.
- Con dos pestañas de LÜMA en la computadora, si abre la campana en una y regresa a la otra antes de 30 s, la otra sigue con el número viejo («3 nuevos»); al abrir ahí la campana dice «3 nuevos» un instante y luego «Ya los viste». Es consecuencia del límite de una lectura «al volver» cada 30 s (`avisos-contexto.tsx`) y se corrige al cambiar de página o al volver más tarde. Arreglo, si se quiere: avisar entre pestañas (`BroadcastChannel` o el evento `storage`). Caso de Fable del 2e-avisos (sigue como `it.fails`).
- Con el reloj del aparato unos segundos atrasado, un aviso que entró a la medianoche («Tu paquete vence» entra a esa hora) dice «Mar 24» en vez de «Ahora» (`bandeja-vista.ts`: los días salen en −1). Irreal en la práctica: hay que mirarlo justo en esos segundos. Caso de Fable del 2e-avisos (sigue como `it.fails`); el arreglo es una línea («del futuro» = «Ahora»).

**~~Por decidir (el usuario)~~** Decidido por Fable el 2026-12-05 (ver abajo): ~~la campana sale también en cambiar de clase en computadora (`HorarioView` la pone con cuenta); en celular, las páginas hijas del 2d (Tu camino, Todas mis clases, Congelar) no la llevan.~~

**Lo hecho después de las tareas (2026-12-05):**

- La campana en las hijas de Mis clases (Tu camino, Todas mis clases y Congelar): `e0f4c9a`, con sus pruebas en `ba44157`.
  - **Cambió el 2026-12-06 (D-31, decisión del usuario):** Tu camino y Todas mis clases ya no llevan la campana: en su lugar, la ✕ que regresa a su madre (Mis clases; Todas mis clases, a Tu camino), y lo mismo las páginas hijas de Tu cuenta (Mis datos, Tu salud en celular, Términos, Escríbenos y Qué te avisamos en celular). Congelar se queda con la campana. En computadora, `/avisos` y `/cuenta/avisos` (la página de Tus avisos) también se quedan con ella. Commits `561a09a` y `bd7ae3f` en `reservas-2f`; el detalle, en el plan del 2f (`2026-12-01-reservas-2f-cuenta.md`, avance del 2f-cierre).
- Los arreglos de la comparación de Fable: Congelar en computadora con la campana sola arriba en `.pc-top` (`d97cb1a`), el calendario liso en «El estudio canceló tu clase» (`822b65d`) y Tus avisos en celular crece desde la ✕ solo si se llegó tocando la campana (`fb69aa7`).
- Los casos de Fable (`d1ab211`, `tests/casos-fable-2e-avisos.test.ts`; informe y medición en `research/revisiones/fable-casos-2e-avisos-2026-12-05.md` de luma-docs).
- Dos arreglos de esos casos: «Tienes hasta **la** 1:15 PM» (`laOLas` pasa a `src/lib/booking/time.ts` y la usan los avisos; `8bfcb5f`) y, con más de 50 sin ver, la bandeja dice el mismo número que la campana (`35bc50f`). ~~Los otros tres errores del servidor (`EMAIL_PROVIDER` mal escrito, «Se acabó el tiempo» después de reservar, la vuelta lenta) esperan al usuario y siguen como `it.fails`.~~ Arreglados el 2026-12-05 con el OK del usuario (abajo).
- Los otros tres errores del servidor de esos casos, aprobados por el usuario el 2026-12-05 (sus casos pasan de `it.fails` a `it`; quedan dos `it.fails`, las dos pestañas y «Mar 24», en «Deuda que queda»):
  - **`EMAIL_PROVIDER` mal escrito** (`d7b44f1`): `driverFromEnv` (`src/lib/email/drivers.ts`) lanza con un valor que no sea `resend` ni `console` («EMAIL_PROVIDER no válido…»), en cualquier ambiente, como `PUBLISH_PROVIDER`; `checkEnv` ya la llama, así que el servidor no arranca. `console` sigue valiendo en producción. Pruebas nuevas en `email.test.ts` y `env-check.test.ts`.
  - **«Se acabó el tiempo» de una clase que ya reservó** (`60d97b1`): en `src/lib/avisos/vigencia.ts`, `entryClass` trae la alumna y la clase, y el aviso ya no sirve (queda `vencido`) si ella tiene una reserva `reservada` en esa clase. Para quien de verdad perdió el lugar no cambia nada. Prueba nueva en `avisos-vigencia.test.ts`.
  - **La vuelta lenta** (`15a1377`): en `src/lib/avisos/entrega.ts`, la vigencia de cada aviso y el tiempo de vida de su push se deciden con `nowOf(run)`, la hora de arranque más lo que lleva la vuelta en el reloj inyectado (`deps.clock`); cada correo (de respaldo o no, y también después de la pausa entre uno y otro) se vuelve a mirar justo antes de salir: desde `0e9437d`, con `deliverableUntil` contra la base y esa hora, así que si mientras salía el push venció, ella reservó o el estudio canceló la clase, queda `vencido`. `claimed_at` y `delivered_at` siguen con la hora de la vuelta. Además, `resendDriver` corta a los 15 s (`AbortSignal.timeout`, `RESEND_TIMEOUT_MS`): el aviso queda `fallo`. Pruebas nuevas en `avisos-entrega.test.ts` (el push sale con el tiempo de vida que le queda; el correo de respaldo no sale si venció mientras salía el push; un correo colgado queda `fallo`) y en `email.test.ts` (el tiempo límite). Las pruebas de `avisos-entrega` usan un reloj quieto por omisión.
- Lo que pidió la revisión aparte de esos tres arreglos (aprobados sin fallos; el usuario pidió hacer todos los pendientes, 2026-12-05):
  - **«Se acabó el tiempo» ya no queda en la campana** junto a «Reserva confirmada» (`0501fbc`): si la misma operación (`book` o `moveBooking`) vence su oferta y le da el lugar, `closeOwnEntries` (`src/lib/booking/offers.ts`) borra el aviso que dejó `expireOffer` (la fila `vencida` con `updated_at` igual a la hora de la operación). ~~El de una oferta que venció antes (el reloj, otra operación) se queda~~ (cambiado en `86697db`, abajo: ahora se borra por identidad), y si la reserva no entra (otra de la fila se quedó con el lugar), se queda. Casos nuevos en `casos-fable-2e-avisos.test.ts`.
  - **Antes de cada correo se vuelve a preguntar a la base** (`0e9437d`): `sendByEmail` llama otra vez a `deliverableUntil` con `nowOf(run)`, fuera del `try` (si la base falla ahí, el aviso queda tomado y otra vuelta lo retoma). Prueba nueva: el estudio cancela la clase mientras sale el push y el correo del recordatorio queda `vencido`.
  - **`HOLDING` en la vigencia** (`1062748`): la reserva en pie se mira con `HOLDING` (`src/lib/booking/decide.ts`) dentro de la misma consulta de la fila (`exists`), sin la consulta aparte.
  - **`Idempotency-Key`** (`7b7ce96`): `EmailMessage` lleva `idempotencyKey` opcional y `resendDriver` lo manda como cabecera; los correos de avisos pasan `aviso-<id>-correo`, los demás van sin llave como antes. Pruebas nuevas en `email.test.ts` (la cabecera viaja solo si se pasa y no va en el cuerpo) y `avisos-entrega.test.ts` (el aviso retomado lleva su llave).
  - Documentado en «Riesgos aceptados»: el tiempo límite de 15 s en los demás correos, y el push que puede llegar hasta un minuto tarde por el mínimo de 60 s de su tiempo de vida.
- Segunda revisión aparte (aprobó `0501fbc`…`da039d4` sin fallos que bloqueen; ajustes del 2026-12-05):
  - **Borrar por identidad, no por hora** (`86697db`): el borrado de `0501fbc` usaba «misma hora» en lugar de «misma operación»; con el reloj y la reserva a la misma hora borraba un aviso que sí le pasó, y en el camino común (abrir la lista, que vence la oferta con `loadEspera`, y luego reservar) dejaba «Se acabó el tiempo» junto a «Reserva confirmada». Ahora `forgetTimeUp` (`src/lib/booking/offers.ts`) borra los «Se acabó el tiempo» de todas sus filas de esa clase, por sus ids y sin mirar la hora, en la misma transacción en que la reserva entra: lo llaman `closeOwnEntries` (`book`, `moveBooking`) y `acceptOffer` (si volvió a anotarse después de que se le acabó el tiempo). Si se queda con el lugar otra alumna o la reserva no entra, no se borra nada; los de otras clases tampoco. Casos de `casos-fable-2e-avisos.test.ts` puestos al día: «el reloj venció antes y luego reserva» ahora borra, y nuevos el de la misma hora, el de abrir la lista y reservar, el de otra clase y el de `acceptOffer`.
  - **El 409 de la llave** (`4e6b351`): `resendDriver` lanza `AlreadySentError` con 409 `invalid_idempotent_request` (solo si el correo llevaba llave) y `sendByEmail` lo cuenta como `enviado`. Otro 409 (`concurrent_idempotent_requests`) o una respuesta que no es JSON siguen siendo error. Pruebas en `email.test.ts` y `avisos-entrega.test.ts`.
  - **Aviso para quien una el 2e-espera:** esta rama y `reservas-2e-espera` cambian `src/lib/booking/offers.ts` cerca de la misma línea de importación (aquí entran `studentNotification` y `tiempoKey`, y la función nueva `forgetTimeUp` va antes de `closeOwnEntries`); también `waitlist.ts` importa `forgetTimeUp`. Al unir, conservar los dos lados y correr los casos de las dos ramas (`casos-fable-2e-avisos` y `casos-fable-2e-espera-*`): con el borrado por identidad, un caso de la otra rama que espere «Se acabó el tiempo» después de que ella reservó esa clase tiene que cambiar. `casos-fable-2e-espera-azar.test.ts` cuenta los «Se acabó el tiempo» de la bandeja y pide que haya alguno (`tiempos > 0`): con la semilla fija debería seguir habiendo, pero ahí habrá menos.
- **Decisiones de Fable:** la campana sí va en cambiar de clase en computadora; en Tu camino va en el renglón del título; en Congelar, en `.pc-top`.

**La tarea 19 (2026-12-06, en `reservas-2f`, sobre `585e504`; Opus high):** `e112e1d` (`filaApp` y el iPad que se presenta como Mac), `1ea6feb` (Elegir qué me avisan, `/cuenta/avisos`, «Qué te avisamos» en la columna de `/avisos` en computadora, el renglón «Avisos» del menú, `tu`/20, y su tarjeta en el mosaico de Tu cuenta) y `1a081de` («Cuenta · Avisos» con `CuentaMigas`, la misma pieza de `CuentaCabeza`; comparada píxel a píxel: sin cambio a la vista). Vitest 2574 (+2 `it.fails`), `tsc` y lint sin errores; navegador `avisos cuenta armazon` con `E2E_PORT=3102`: 89 sin fallos. Comprobación visual a 390 (los nueve estados de `F_APP` y los dos apagados) junto a `elegir-cel`, y a 1280 junto a `avpc-a` (también 1024 y 1440); las capturas salen con `CAPTURAS=1 … capturas-2e-avisos -g "Elegir qué me avisan"` (`2e-avisos-elegir-*.png`). Lo que cambió respecto al plan (manda el CSS):

- La cabecera de celular es `CuentaCabeza` (et «Avisos», «Qué te avisamos», regresa a Cuenta), no la escrita a mano; va en un `gap-4` para los 26 px de `.cab` a la etiqueta, como Mis datos.
- `ElegirAvisos` devuelve sus tres partes sueltas («Por dónde», «De qué» y la nota): las separa la columna (22 px en celular, 24 en computadora), como `.elg-p` y `.pc-rail`. «Por dónde» y «De qué» son `h2` con `ET`, 4 px adentro solo en celular (`.pc-rail .cu-g>.et{padding-left:0}`).
- La tarjeta es `.tj` con `.sw-l`: 16 a los lados y **4** arriba y abajo (16 − 12), con su línea transparente; no `py-0.5`.
- «Activar aquí» y «Ver cómo» son `.lnk` (`aTextLink` + `aTextLinkFija`, 44 px, la línea siempre en celular), no ligas dentro del texto. El ícono de computadora es el del dibujo (`IC.compu`, pantalla sobre la mesa), no `Monitor`.
- «Bloqueados» es `.est` (14 px gris, candado de 14). El ícono de la app de `instalar` es carbón (`.icoapp`), no tierra, con radio de 8 px exactos (`rounded-lg` del tema sale redondo).
- «No pudimos guardar…» es `.campo-m.f2-st`: 500, 14 px, interlínea 1.4, 6 px al ícono de 16, 12 arriba. Las dos notas (la de siempre y la de los dos apagados, `role="status"`) usan `ANotice`.
- Guardando y el error son por interruptor y por tarjeta (dos a la vez no se pisan). «Activar aquí» con la cuenta ya prendida solo guarda este aparato.
- Revisión aparte (aprobada contra la spec y el dibujo; arreglos de calidad en `a7ef7ae`): la respuesta de un interruptor solo pone su clave (con dos seguidos, la del primero pisaba lo que se veía del segundo; prueba de navegador nueva que cruza las dos acciones y falla con el código de antes); «Activar aquí» dice «Guardando…», se desactiva mientras guarda el aparato y, si no se pudo, sale «No pudimos guardar el cambio…» de la tarjeta; al terminar se vuelve a leer el estado del aparato (no se supone `activo`) y `onchange` quita «dijiste que no» si el permiso deja de estar negado; ids con `useId`. Segunda revisión (`7eced1f`): el renglón «todavía no · Activar aquí» se esconde mientras guarda (como el estado `guardando` del dibujo, sin `.f2-sub`) y `onchange` mira `PermissionStatus.state`. Con `soloRailEnCelular` la columna es `section` y no `aside` (el `h1` de la página ya no queda en un `complementary`). Prueba nueva de «Dijo que no» con la cuenta prendida. Navegador `avisos cuenta armazon` (`E2E_PORT=3102`): 91 sin fallos. Lo que no se cambió quedó en «Deuda que queda».

## Puesta al día contra el 2b (`d275f23`)

Se comparó el plan con el código real del armazón (tarea 12, `b65b01c`), Tu cuenta (tarea 13, `73a3c53` y `32d4662`) y la app instalable (tarea 14, `71ce85c`). La parte del servidor (tareas 1 a 12) no cambia: la sesión, `runAlumnaAction`, `notifyStudent`, el reloj y el arranque son los mismos que en `2adab5a`.

**Lo que ya hizo el 2b y aquí no se repite:**

- **El service worker y su registro.** `RegisterServiceWorker` (`src/components/alumna/register-sw.tsx`) lo registra con `scope: '/'` desde `src/app/alumna/layout.tsx`, en todas las pantallas de la alumna, también en Entrar y sin sesión. `src/proxy.ts` trae `/sw.js` a `src/app/alumna/sw.js/route.ts` solo por la dirección de la alumna, con `Cache-Control: no-cache`. No hace falta `updateViaCache: 'none'` (lo sugiere la guía de Next): el valor por omisión ya revisa `sw.js` sin la caché HTTP.
- **«Sin conexión»** (`src/app/alumna/sin-conexion/route.ts`, con la página en `src/lib/alumna/offline-page.ts`) y su caché `luma-sin-conexion-${OFFLINE_HASH}`: el nombre lleva un resumen de la página, así que si la página cambia, cambia el service worker (`a6fea72`). Su `fetch` solo atiende navegaciones `GET`.
- **El manifiesto** (`src/app/alumna/manifest.webmanifest/route.ts`) con `display: 'standalone'`, que iPhone exige para el push, y `appleWebApp` en el layout. **Los íconos** de `public/reservas/`: el aviso usa `/reservas/icono-192.png`.
- **El hueco `bell`** en `AlumnaShell` y el comentario del layout que dice que lo llena el 2e.
- **`/avisos` ya es de la sección Cuenta:** `ACCOUNT_NAV.also` lo trae y `tests/alumna-menu.test.ts` lo prueba.
- **`MENU` y cómo se agrega un renglón.** Aquí solo se agrega el de Avisos (tarea 18).
- **Cerrar sesión borra la sesión en el servidor** (`useAlumnaSignOut`; lo prueba `tests/e2e/cuenta.alumna.ts`). Con el borrado en cascada de la lectura 5, el aparato se va solo, sin código extra.
- **`RefreshAlumnaSession`**, montado en `src/app/alumna/(app)/layout.tsx`.

**Lo que cambió en el plan:**

- Lectura 16 (nueva): cómo convive el push con el service worker del 2b.
- Lectura 13 y tarea 14: se espera a que el service worker controle la página antes de suscribir; la llave queda en memoria para que «Sí, avísame» se suscriba sin ir al servidor entre el permiso y la suscripción; cerrar sesión quita el número del ícono.
- Lectura 17 y tarea 6 (investigación, punto 3): un reintento corto ante 429 o 5xx.
- Lectura 18: el correo como respaldo. «Se acabó el tiempo» sigue solo en la app; en su lugar, «Se liberó tu lugar» dice hasta qué hora dura (tarea 7, Step 5) y la pantalla «Se acabó el tiempo» queda anotada para Fable (2e-espera).
- Tarea 13: la prueba revisa también que «Sin conexión» siga igual.
- Tarea 16: las pruebas de navegador del armazón y de Tu cuenta, porque el layout y cerrar sesión cambian.
- La migración ya no lleva número (tarea 1).
- Las pantallas son tareas aparte, **pendientes de Fable**: la campana (17), Tus avisos con su renglón de `MENU` (18) y «Elegir qué me avisan» (19).

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2e-avisos`, rama `reservas-2e-avisos`. En `luma\reservas` y en los otros worktrees trabajan otras sesiones: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo («Avisos: …»);
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B reservas-2..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar un layout, una ruta o una acción de servidor, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las de este paquete: `01-app/02-guides/progressive-web-apps.md` (la parte de push), `01-app/03-api-reference/05-config/01-next-config-js/serverExternalPackages.md` y `01-app/03-api-reference/03-file-conventions/instrumentation.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`. Las tareas 1 a 15 no corren pruebas de navegador; la 16 las corrió con el puerto 3100 (ya hecha). **Las 17 a 20 usan `E2E_PORT=3104`** y se corren sin avisar al usuario (desde `535eecf` cada sesión tiene su puerto); «avisar al usuario» y «puerto 3100» ya no valen para ellas.
- **Migraciones:** el plan no les pone número. Dice qué tablas y columnas entran; el archivo lo genera `P db:generate --name=reservas-2e-avisos` al ejecutar, con el número que toque.
- **Datos de la alumna en el registro:** nada de su correo, su nombre ni el texto de un aviso va a `console.*`. Cuando falla algo, solo `errorSummary(err)` (`src/lib/alumna/safe-log.ts`).
- **Textos:** en tú y sin palabras técnicas.

## Antes de empezar

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C4** está cumplido (el 2b terminó y está unido a `reservas-2`). Si no, decirle al usuario que falta C4 y no empezar.
- [ ] Traer la integración: `git merge reservas-2`. Debe entrar sin conflictos: esta rama solo tiene el plan.
- [ ] Revisar que existan los archivos del 2b que se tocan: `src/app/alumna/sw.js/route.ts` con la constante `SERVICE_WORKER` (tarea 14 del 2b), `src/components/alumna/register-sw.tsx`, `src/app/alumna/(app)/layout.tsx` con `<RefreshAlumnaSession />` (tarea 12), `src/components/alumna/use-sign-out.ts` (tarea 13), `src/lib/alumna/session.ts` y `src/lib/alumna/action.ts` (tarea 7). Si alguno falta, detenerse y decírselo al usuario.
- [ ] Si `src/app/alumna/sw.js/route.ts`, `src/lib/alumna/offline-page.ts`, `src/app/alumna/(app)/layout.tsx` o `src/components/alumna/use-sign-out.ts` cambiaron después de `741374a` (`git log 741374a..HEAD -- <archivo>`), leer el cambio antes de las tareas 13 y 14: sus bloques se revisaron contra esa versión.
- [ ] `P install --frozen-lockfile`
- [ ] `Copy-Item .env.example .env.local` (si no está) y poner `BETTER_AUTH_SECRET`.
- [ ] `P test tests/schema-reservas-2b.test.ts tests/booking-clock.test.ts` → pasan. Es la señal de que las tablas del 2a y el 2b están.
- [ ] `ls drizzle/*.sql`: solo para saber cuál es la última. La de este paquete la genera `db:generate` en la tarea 1 con el número siguiente; el plan no lo fija.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`).

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 16 terminó con todo en verde y `reservas-2e-avisos` está unida a `reservas-2` (en local) | **C7** | Se puede escribir y ejecutar «Elegir qué me avisan» (2f-cierre, tarea 19 de aquí, con su dibujo): ya existen los interruptores, sus acciones y el estado de este aparato. La campana y Tus avisos (tareas 17 y 18) siguen esperando a Fable. |

Si al unir a `reservas-2` otra rama ya unió una migración con el mismo número que la de aquí: borrar `drizzle/<número>_reservas-2e-avisos.sql` y su `meta/<número>_snapshot.json`, quitar su entrada de `drizzle/meta/_journal.json`, traer `reservas-2`, volver a correr `P db:generate --name=reservas-2e-avisos` y **volver a pegar al final el `UPDATE` de la tarea 1, step 4** (lo generado no lo trae).

**Orden de las tareas:**

- Primero la 1.
- Después, a la vez: 2, 3, 4, 5, 6, 7 y 13.
- La 8 necesita la 1.
- La 9 necesita de la 2 a la 8.
- Después de la 9: la 10 y la 11.
- La 12 necesita la 3, la 4 y la 5.
- La 14 necesita la 12 y la 13. Siguen la 15 y la 16.
- Las 17 a 20 (pantallas, dibujo cerrado) van en fila: 17, 18, 19 y 20 (la 20 puede ir antes). La 17 espera que el 2d esté unido; la 19 la ejecuta el 2f-cierre. No cuentan para C7.

Si se hacen a la vez, cada una en su worktree (`r-2e-<algo>`), como enseñó el 2b: en el mismo worktree, `tsc` de un agente ve los archivos a medias del otro.

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| `student_notification_pref`, `push_subscription` y el estado de envío de cada aviso | 1 |
| La tabla de la sección 7 (por dónde sale cada aviso y qué interruptor lo apaga) | 2 |
| Los interruptores: leer y guardar | 3 |
| La bandeja: lista, sin leer, marcar como leído | 4 |
| Los aparatos con push: guardar, quitar, los de una alumna; dar de baja al que ya no acepta | 5 |
| Las llaves VAPID y el envío push | 6 |
| El correo de cada aviso | 7 |
| No mandar lo que ya no sirve | 8 |
| Mandar lo pendiente, una sola vez, por donde toca | 9 |
| Cada minuto y unos segundos después de cada aviso; revisar las llaves al arrancar | 10 |
| Dos envíos a la vez no repiten nada (Postgres real) | 11 |
| Acciones de servidor para las pantallas (aparato, interruptores, leído) | 12 |
| El service worker enseña el aviso y abre su pantalla; el número del ícono | 13 |
| En el navegador: el estado de este aparato, guardarlo y ponerse al día al abrir la app | 14 |
| «Sí, avísame» (2c) guarda el aparato | 15 |
| Generar las llaves, README, `.env.example`, dudas para las dueñas y revisión completa | 16 |
| Abrir la bandeja (con la oferta en pie) y la campana en las cuatro pestañas; la bandeja de computadora | 17 |
| Tus avisos (celular) y la página de avisos de computadora | 18 |
| «Elegir qué me avisan» con «En la app» por aparato y el renglón «Avisos» de `MENU` (la ejecuta el 2f-cierre) | 19 |
| El ícono del aviso (`badge`) | 20 |

**No entra en este plan:**

- Las pantallas de la lista de espera (2e-espera).
- WhatsApp y «Novedades del estudio» (4).
- En el panel, a quién no le llegó un aviso (2B): las columnas `email_result` y `push_result` quedan listas para eso.
- Declarative Web Push (investigación, punto 8 de «Qué cambia»): mejora para después.
- Borrar avisos viejos de la bandeja: con unas 150 alumnas son unos miles de renglones al año.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Los envíos van aparte del reloj.** El reloj del 2a sigue igual (sus pruebas comparan el resultado de cada paso). Los envíos tienen su propio ciclo: cada minuto, y 2 segundos después de que un aviso entra a la bandeja (el «empujón»), para que «Se liberó tu lugar» no espere hasta un minuto. Corre donde corre el reloj: en producción o con `RELOJ=1`.
2. **La bandeja es la fuente de verdad.** Un aviso entra primero a la campana; después se manda. Si el correo o el push fallan, el aviso sigue en la campana (spec, sección 2). Cada aviso guarda cómo salió por cada canal (`email_result`, `push_result`), para que la 2B enseñe a quién no le llegó por ningún canal.
3. **Sin horas de silencio** (decidido por el usuario el 2026-12-01, tras la revisión). Cada aviso sale por correo y al celular en cuanto se produce, a cualquier hora; para la noche, cada teléfono tiene su «No molestar». El recordatorio de la clase de 8:00 sale a las 5:00 (3 horas antes, `recordatorioHoras`) y «Tu paquete vence» a la medianoche: sigue como duda para las dueñas en la sección 11 (tarea 16). No hay reglas nuevas.
4. **No se manda lo que ya no sirve.** Si al mandarlo ya no aplica, queda como `vencido` y no sale (sigue en la campana):
   - el recordatorio, «Reserva confirmada» y «Cambiaste tu reserva», si la reserva ya no está en pie o la clase se canceló o ya empezó;
   - «Se liberó tu lugar», si la oferta ya se tomó o venció;
   - «Se acabó el tiempo», pasada la hora de la clase; «El estudio canceló tu clase», pasado el final de la clase (el estudio puede cancelarla ya empezada; decidido por el usuario el 2026-12-02);
   - todos, salvo el recordatorio y la oferta (que tienen su propio límite), a las 24 horas de entrar a la bandeja.

   Así, si el servidor estuvo caído, al volver no llega una lluvia de avisos viejos.
5. **El aparato va ligado a su sesión** (`push_subscription.session_id`, con borrado en cascada). «Cerrar sesión» y «Cerrar en todos mis dispositivos» dejan sin avisos a esos aparatos, sin código extra. Si otra alumna entra en el mismo teléfono, al abrir la app el aparato pasa a ella.
6. **Solo servicios de push conocidos.** El servidor solo manda a direcciones `https` de Google (`fcm.googleapis.com`), Apple (`web.push.apple.com`), Mozilla y Microsoft. Sin esto, cualquiera con cuenta podría guardar una dirección cualquiera y hacer que el servidor le mande peticiones.
7. **Hasta 10 aparatos por alumna;** al pasar, se va el que lleva más tiempo sin abrir la app.
8. **`web-push` 3.6.7, no la 4.0.0.** La 4.0.0 salió el 2026-11-10, es solo ESM y no trae tipos. La 3.6.7 es la de siempre y tiene `@types/web-push` 3.6.4. Va en `serverExternalPackages` para que Next no la empaquete.
9. **Las llaves VAPID** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`):
   - las dos o ninguna;
   - en producción, obligatorias: el servidor no arranca sin ellas, como con `ALUMNA_HOST`;
   - en local, opcionales: sin ellas no hay avisos al celular y la app sigue igual;
   - el «asunto» que piden Apple y Google es la dirección de la app si es `https` (`https://reservas.lumapilates.mx`); si no (en local, `http://reservas.localhost:3000`), `mailto:hola@lumapilates.mx`, porque `web-push` 3.6.7 solo acepta `https:` o `mailto:`;
   - se generan una vez con `P avisos:llaves`.
10. **Qué lleva cada push:**
    - título, texto, a dónde lleva, una etiqueta y los avisos sin leer (para el número del ícono), muy por debajo de los 4 KB;
    - tiempo de vida (`TTL`) hasta que deja de servir;
    - urgencia alta solo «Se liberó tu lugar»;
    - la oferta lleva `Topic` y etiqueta propios: «Se acabó el tiempo» reemplaza al «Se liberó» pendiente.
11. **El correo de cada aviso** usa la base de los correos del 1 (`renderEmail`, «La diéresis»), sin piezas nuevas:
    - asunto y titular: el título del aviso;
    - párrafo: su texto;
    - botón: según a dónde lleva (`Ver mis clases`, `Ver la clase`, `Ver paquetes`, `Ver tu camino`);
    - abajo: por qué lo recibe y dónde se apaga.

    Se revisan con `P correos:vista`. Fable puede afinar los textos después.
12. **Un correo por segundo** dentro de una vuelta. Resend acepta 2 por segundo y lo comparte con los códigos para entrar: así les queda lugar. Su cupo diario (100 en el plan gratis) se decide antes de subir a `main`.
13. **El permiso:** lo pide «Sí, avísame» (2c) con un toque. Con el permiso dado, este paquete guarda el aparato (tarea 15). En Safari, `subscribe()` va en seguida del permiso, dentro del mismo toque (investigación, «El permiso»): por eso la llave pública ya está en el navegador desde que se abrió la app (`PushSync` la deja en memoria) y no se pide al servidor entre el permiso y la suscripción. Además, **cada vez que se abre la app** (`PushSync`, investigación, punto 2):
    - espera a que el service worker esté activo **y controle la página**: justo después de instalarse, suscribir falla sin aviso;
    - si hay permiso y no hay suscripción, se vuelve a suscribir, porque iPhone las pierde sin avisar (WebKit no dispara `pushsubscriptionchange`);
    - si las llaves cambiaron, la rehace;
    - con permiso, siempre la vuelve a guardar: pone al día `last_seen_at` y, si otra alumna entró en ese teléfono, el aparato pasa a ella;
    - si ya no hay permiso, quita el aparato del servidor;
    - pone el número de avisos sin leer en el ícono. Al cerrar sesión, lo quita.
14. **Cuenta desactivada:** no se le manda nada (queda `apagado`).
15. **El correo de un aviso que falló no se reintenta** (queda `fallo`). Si algo truena a la mitad de un aviso (la base, por ejemplo), a los 10 minutos otra vuelta lo vuelve a tomar, **sin repetir lo que ya salió**: cada canal anota su resultado en cuanto termina (`email_result`, `push_result`) y al retomar solo se manda el canal que no lo tiene. Además:
    - una vuelta trabaja máximo 4 minutos (`RUN_BUDGET_MS`): pasado eso no empieza avisos nuevos y suelta los que tomó sin tocar, para no acercarse a los 10 minutos en que otra vuelta los retomaría;
    - lo que escribe una vuelta lleva la condición `claimed_at = <su toma>`: si otra vuelta ya lo retomó, no pisa su resultado.
16. **El push convive con el service worker del 2b.** Hay un solo service worker por dirección y alcance (`/`), y ya lo registra el 2b; no se registra otro ni se crea `public/sw.js`:
    - el código sale de la constante de `src/app/alumna/sw.js/route.ts` a `src/lib/alumna/service-worker.ts` (tarea 13), para probarlo; la ruta solo lo sirve;
    - `install`, `activate` y `fetch` («Sin conexión») quedan como en `741374a`: la caché se sigue llamando `luma-sin-conexion-${OFFLINE_HASH}`, con `OFFLINE_HASH` importado de `@/lib/alumna/offline-page` (no se copia el valor), y `fetch` sigue atendiendo solo navegaciones `GET`. Con la deuda que dejó el 2b (aprobada el 2026-12-01): `activate` enciende `navigationPreload` (la página se pide mientras despierta el service worker; si la red falla, la precarga también y sale «Sin conexión») y solo borra las versiones viejas de su caché (las que empiezan con `luma-sin-conexion-`), no las que agregue otro paquete;
    - el manejador de `push` y el de `notificationclick` entran **después de `fetch`**, en el mismo archivo;
    - al cambiar el texto del service worker, el navegador instala la versión nueva en la siguiente visita (la ruta va con `no-cache`), y `skipWaiting` y `clients.claim` la ponen a trabajar de inmediato. Como el 2b y el 2e llegan juntos a producción, nadie tendrá el service worker viejo, sin `push`;
    - suscribirse y ponerse al día al abrir (`PushSync`) va en `src/app/alumna/(app)/layout.tsx`, solo con sesión. Entrar y el horario sin cuenta tienen el service worker, pero no suscriben.
17. **Un reintento corto ante 429 o 5xx** (investigación, punto 3). Si el servicio de push responde 429 (demasiados envíos a ese aparato) o un error 5xx, se espera 2 segundos y se intenta una vez más; si vuelve a fallar, queda `fallo`. El correo y la campana ya lo cubren. 404 y 410 dan de baja el aparato y no se reintentan; 400, 403 y 413 tampoco.
18. **Qué avisos van por correo** (decidido por el usuario el 2026-12-01, tras la revisión: C6, el cupo de Resend lo comparten los avisos con los códigos para entrar). El correo ya no es siempre el respaldo: va cuando hace falta.

    | Aviso | Correo | Al celular |
    |---|---|---|
    | Código para entrar | siempre (no es un aviso) | no |
    | Reserva hecha o cambiada | **no**: lo ve en la pantalla al hacerlo, en Mis clases y en la campana | no |
    | Recordatorio, «Se liberó tu lugar», «Vence en 5 días» y «Te quedan 2 clases» | **solo si no le llegó al celular** | sí |
    | «El estudio canceló tu clase», pausa aceptada o no | **siempre**, además del celular | sí |
    | «Se acabó el tiempo» | no | sí |
    | Lograste una meta | no (solo la campana) | no |

    - «Le llegó al celular» quiere decir que el servicio de push de Apple o de Google lo aceptó (`push_result = 'enviado'`), no que lo vio: con el teléfono apagado, le llega al prenderlo y no sale correo.
    - Por eso se manda **primero al celular** y después, si toca, el correo (tarea 9). Cuando el correo no hizo falta, queda `email_result = 'no_hizo_falta'`.
    - Con «En la app» apagado, o sin aparato, o si el push falla, el correo de respaldo sí sale. Con «Correo» apagado no sale ningún correo de avisos.
    - Cuántos salen con el estudio lleno: unos 27 recordatorios al día como mucho (si ninguna tuviera la app), más las clases canceladas, las pausas y los códigos para entrar. Muy por debajo de los 100 diarios del plan gratis de Resend.
    - Para el panel (2B): cuando el equipo reserve por una alumna, ella no lo vio en la pantalla; ahí conviene mandarle correo. Se decide al diseñar el panel.

    «Se acabó el tiempo» sigue solo en la app y la campana; si no tiene aparato, queda en la campana (`sin_aparato`). Lo decidió el usuario el 2026-12-01: por correo sería una mala noticia sin nada que hacer. La confusión de quien lee tarde «Se liberó tu lugar» se resuelve de otra forma:
    - **el aviso dice hasta cuándo** («… Tienes hasta las 9:30 AM para tomarlo.»), por correo, en la app y en la campana (tarea 7, Step 5). Si lo lee tarde, ya sabe que se le pasó;
    - **la pantalla de la clase lo explica:** si llega desde ese aviso con la oferta ya vencida, `/clase/[id]` enseña «Se acabó el tiempo» (`espera-tiempo` en la spec), con las clases de ese día que sí tienen lugar y anotarse otra vez. Es del 2e-espera y está pendiente de Fable («Pendientes que deja este paquete»).

    No es push silencioso: cada push enseña su aviso.

## Nombres que usan los paquetes siguientes

No se renombran sin avisar.

| Nombre | Dónde | Qué es | Lo usa |
|---|---|---|---|
| `NoticePrefs`, `DEFAULT_PREFS`, `CHANNELS`, `channelsFor()` | `src/lib/avisos/canales.ts` | Los interruptores y la tabla de la sección 7 | 2f-cierre, 4 |
| `getPrefs()`, `savePrefs()` | `src/lib/avisos/preferencias.ts` | Leer y guardar los interruptores | 2f-cierre |
| `listInbox()`, `unreadCount()`, `markRead()`, `markAllRead()` | `src/lib/avisos/bandeja.ts` | La bandeja | La campana y Tus avisos (Fable) |
| `saveDeviceAction`, `removeDeviceAction`, `savePrefsAction`, `markNoticeReadAction`, `markAllNoticesReadAction`, `pushKeyAction` | `src/app/alumna/_acciones/avisos.ts` | Acciones de servidor | Pantallas del 2c, 2f y Fable |
| `pushState()`, `browserEnv()`, `saveThisDevice()`, `saveAfterPermission()`, `syncOnOpen()`, `readyRegistration()`, `rememberPushKey()`, `knownPushKey()`, `rememberRegistration()`, `setBadge()` | `src/components/alumna/avisos/push-cliente.ts` | Los avisos en este aparato | 2c («Sí, avísame»), 2f-cierre (interruptor «En la app»), 2f-cuenta (instalar), Tus avisos (Fable) |
| `PushSync` | `src/components/alumna/avisos/push-sync.tsx` | Pone al día el aparato y el número del ícono al abrir | El layout de `(app)` |
| `abrirBandeja()`, `marcarVistos()`, `BandejaItem`, `BandejaVista` | `src/lib/avisos/bandeja.ts` | La bandeja como la ve la pantalla, con la oferta en pie; dejar vistos solo los que enseñó | Tarea 17 |
| `abrirAvisosAction`, `avisosNuevosAction` | `src/app/alumna/_acciones/avisos.ts` | Abrir la bandeja desde el navegador; el número de la campana al cambiar de página | La campana, Tus avisos |
| `filaApp()`, `FilaApp` | `src/lib/avisos/fila-app.ts` | «En la app»: la cuenta y este aparato | Elegir qué me avisan (2f-cierre) |
| `AvisosProvider`, `useAvisos()` | `src/components/alumna/avisos/avisos-contexto.tsx` | El número de la campana | La campana, la bandeja |
| `CabeceraCel` | `src/components/alumna/cabecera-cel.tsx` | LÜMA y la campana arriba en celular | Reservar, Mis clases, Paquetes, Cuenta |
| `kickDelivery()` | `src/lib/avisos/empujon.ts` | Pide un envío en unos segundos | `notifyStudent` |
| `studentNotification.emailResult`, `.pushResult` | `src/db/schema/booking.ts` | Cómo salió cada aviso | La 2B («a quién no le llegó») |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/db/schema/avisos.ts` | `student_notification_pref` y `push_subscription` (aparte para no cruzar `booking.ts` con `student-auth.ts`). |
| `src/db/schema/booking.ts` | `student_notification` gana sus columnas de envío. |
| `drizzle/<número>_reservas-2e-avisos.sql` | La migración (la genera `db:generate`). |
| `src/lib/booking/core.ts` | `notifyStudent` da el empujón. |
| `src/lib/avisos/canales.ts` | La tabla de la sección 7, el botón del correo y el mensaje push. Funciones puras. |
| `src/lib/avisos/preferencias.ts` | Los interruptores. |
| `src/lib/avisos/bandeja.ts` | La bandeja. |
| `src/lib/avisos/aparatos.ts` | Los aparatos. |
| `src/lib/avisos/vapid.ts` | Las llaves (sin `web-push`: lo usa la revisión del arranque). |
| `src/lib/avisos/push.ts` | El envío push con `web-push`. |
| `src/lib/avisos/vigencia.ts` | Hasta cuándo sirve un aviso. |
| `src/lib/avisos/entrega.ts` | Mandar lo pendiente. |
| `src/lib/avisos/empujon.ts`, `ciclo.ts` | El empujón y el ciclo. |
| `src/lib/email/templates.ts` | `noticeEmail`. |
| `src/lib/env-check.ts`, `src/instrumentation.ts` | Revisar las llaves y arrancar el ciclo. |
| `src/lib/alumna/session.ts` | `alumnaSessionId()`. |
| `src/app/alumna/_acciones/avisos.ts` | Las acciones de servidor. |
| `src/lib/alumna/service-worker.ts`, `src/app/alumna/sw.js/route.ts` | El service worker, ahora con los avisos. |
| `src/components/alumna/avisos/push-cliente.ts`, `push-sync.tsx` | Lo del navegador. |
| `src/app/alumna/(app)/layout.tsx` | Monta `PushSync` (y, con Fable, pasa la campana a `bell`). |
| `src/components/alumna/use-sign-out.ts` | Al cerrar sesión, quita el número del ícono. |
| `scripts/avisos-llaves.ts`, `scripts/vista-correos.ts` | Generar las llaves; ver los correos. |
| `tests/schema-reservas-2e.test.ts`, `tests/avisos-*.test.ts`, `tests/alumna-sw.test.ts`, `tests/alumna-push-cliente.test.ts`, `tests/pg/avisos.pg.test.ts` | Pruebas. |

---

### Task 1: Las tablas y la migración

**Files:**
- Create: `src/db/schema/avisos.ts`
- Modify: `src/db/schema/booking.ts` (`studentNotification`), `src/db/schema/index.ts`
- Create: `drizzle/<número>_reservas-2e-avisos.sql` (la genera `db:generate` al ejecutar; el plan no fija el número)
- Test: `tests/schema-reservas-2e.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/schema-reservas-2e.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, student, studentNotification, studentNotificationPref, studentSession } from '@/db/schema';
import { isPgCode, isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

const isCheckViolation = (err: unknown) => isPgCode(err, '23514');
const DAY = 86_400_000;

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

async function session(token = randomUUID()) {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token, userId: id, expiresAt: new Date(Date.now() + DAY) });
  return sid;
}

const device = (sessionId: string, endpoint = 'https://fcm.googleapis.com/fcm/send/abc') => ({
  studentId: id,
  sessionId,
  endpoint,
  p256dh: 'p'.repeat(87),
  auth: 'a'.repeat(22),
});

describe('las tablas de los avisos', () => {
  it('los interruptores nacen todos encendidos', async () => {
    await db.insert(studentNotificationPref).values({ studentId: id });
    const [p] = await db.select().from(studentNotificationPref).where(eq(studentNotificationPref.studentId, id));
    expect(p).toMatchObject({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });
  });

  it('un aparato por dirección de push', async () => {
    const sid = await session();
    await db.insert(pushSubscription).values(device(sid));
    await expect(db.insert(pushSubscription).values(device(sid))).rejects.toSatisfy(isUniqueViolation);
  });

  it('al borrar la sesión se borra su aparato', async () => {
    const sid = await session();
    await db.insert(pushSubscription).values(device(sid));
    await db.delete(studentSession).where(eq(studentSession.id, sid));
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('un aviso nuevo está pendiente de mandar; su resultado solo admite los valores conocidos', async () => {
    const [n] = await db.insert(studentNotification).values({ studentId: id, kind: 'meta', title: 'Tomaste tu primera clase', href: '/mis-clases/camino', dedupeKey: 'meta:1' }).returning();
    expect(n).toMatchObject({ claimedAt: null, deliveredAt: null, emailResult: null, pushResult: null });
    await db.update(studentNotification).set({ emailResult: 'enviado', pushResult: 'sin_aparato' }).where(eq(studentNotification.id, n.id));
    await expect(db.update(studentNotification).set({ emailResult: 'sin_aparato' }).where(eq(studentNotification.id, n.id))).rejects.toSatisfy(isCheckViolation);
    await expect(db.update(studentNotification).set({ pushResult: 'otro' }).where(eq(studentNotification.id, n.id))).rejects.toSatisfy(isCheckViolation);
  });
});
```

Run: `P test tests/schema-reservas-2e.test.ts`
Expected: FAIL: `studentNotificationPref` y `pushSubscription` no existen en `@/db/schema`.

- [ ] **Step 2: Las tablas nuevas.** Crear `src/db/schema/avisos.ts`:

```ts
import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { student } from './booking';
import { studentSession } from './student-auth';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Los interruptores de avisos de la alumna (spec, sección 7). Sin fila, todo encendido. */
export const studentNotificationPref = pgTable('student_notification_pref', {
  studentId: text('student_id')
    .primaryKey()
    .references(() => student.id, { onDelete: 'cascade' }),
  /** Por dónde. */
  email: boolean('email').notNull().default(true),
  app: boolean('app').notNull().default(true),
  /** De qué: Recordatorio de tu clase, Se liberó un lugar, Tu paquete está por vencer. */
  recordatorio: boolean('recordatorio').notNull().default(true),
  lugar: boolean('lugar').notNull().default(true),
  paquete: boolean('paquete').notNull().default(true),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/**
 * Cada aparato que recibe avisos de la app (push web). Va ligado a la sesión con que se guardó:
 * al cerrar esa sesión (o «Cerrar en todos mis dispositivos») se borra solo.
 */
export const pushSubscription = pgTable(
  'push_subscription',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => studentSession.id, { onDelete: 'cascade' }),
    /** La dirección del servicio de push (Google, Apple, Mozilla o Microsoft). */
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    /** Para reconocerlo, sin guardar el navegador entero: "iPhone", "iPad", "Android" o "Computadora". */
    device: text('device').notNull().default(''),
    createdAt: ts('created_at').notNull().defaultNow(),
    /** La última vez que la app se abrió en ese aparato. */
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    lastSentAt: ts('last_sent_at'),
  },
  (t) => [index('push_subscription_student_idx').on(t.studentId)],
);
```

En `src/db/schema/index.ts`, agregar al final:

```ts
export * from './avisos';
```

- [ ] **Step 3: El estado de envío de cada aviso.** En `src/db/schema/booking.ts`, reemplazar la tabla `studentNotification` completa (y su comentario) por:

```ts
/**
 * La bandeja de la campana de la alumna. Cada aviso entra aquí en la misma transacción que lo causa (2a);
 * después el ciclo de envíos (src/lib/avisos/entrega.ts) lo manda por correo y por la app.
 */
export const studentNotification = pgTable(
  'student_notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    /** Tipo de aviso (NoticeKind en src/lib/booking/notices.ts). */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    /** A dónde lleva al tocarlo, dentro de la app de la alumna. */
    href: text('href').notNull(),
    /** Para no repetir el mismo aviso: "recordatorio:<reserva>", "meta:10". */
    dedupeKey: text('dedupe_key').notNull(),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    /** Cuándo lo tomó una vuelta de envíos (para que dos vueltas a la vez no lo manden dos veces). */
    claimedAt: ts('claimed_at'),
    /** Cuándo terminó su envío: salió, estaba apagado o ya no servía. Vacío: falta mandarlo. */
    deliveredAt: ts('delivered_at'),
    /** Cómo salió por correo y por la app (EmailResult y PushResult en src/lib/avisos/canales.ts). */
    emailResult: text('email_result'),
    pushResult: text('push_result'),
  },
  (t) => [
    uniqueIndex('student_notification_dedupe_idx').on(t.studentId, t.dedupeKey),
    index('student_notification_inbox_idx').on(t.studentId, t.createdAt),
    // Lo que falta mandar: el ciclo lo busca cada minuto.
    index('student_notification_pending_idx').on(t.createdAt).where(sql`${t.deliveredAt} is null`),
    check('student_notification_email_result_check', sql`${t.emailResult} in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'no_hizo_falta')`),
    check('student_notification_push_result_check', sql`${t.pushResult} in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'sin_aparato')`),
  ],
);
```

- [ ] **Step 4: La migración.**

Run: `P db:generate --name=reservas-2e-avisos`
Expected: aparece `drizzle/<número>_reservas-2e-avisos.sql`, con el número siguiente a la última migración. Trae:

- las tablas `student_notification_pref` (`student_id`, `email`, `app`, `recordatorio`, `lugar`, `paquete`, `updated_at`) y `push_subscription` (`id`, `student_id`, `session_id`, `endpoint` único, `p256dh`, `auth`, `device`, `created_at`, `last_seen_at`, `last_sent_at`), con el índice `push_subscription_student_idx`;
- en `student_notification`, las columnas `claimed_at`, `delivered_at`, `email_result` y `push_result`, el índice `student_notification_pending_idx` y los dos checks.

Agregar al final de ese archivo (los avisos que ya estaban no se mandan: entraron antes de que existieran los envíos):

```sql
--> statement-breakpoint
UPDATE "student_notification" SET "delivered_at" = "created_at" WHERE "delivered_at" IS NULL;
```

- [ ] **Step 5: Correr las pruebas.**

Run: `P test tests/schema-reservas-2e.test.ts tests/schema-reservas-2a.test.ts tests/schema-reservas-2b.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 6: Commit.**

```bash
git add src/db/schema/avisos.ts src/db/schema/booking.ts src/db/schema/index.ts drizzle tests/schema-reservas-2e.test.ts
git commit -m "Avisos: interruptores, aparatos con push y el estado de envío de cada aviso"
```

---

### Task 2: Por dónde sale cada aviso

La tabla de la sección 7 de la spec (con lo decidido en la lectura 18), el botón del correo y el mensaje push. Funciones puras. Sin horas de silencio (lectura 3).

**Files:**
- Create: `src/lib/avisos/canales.ts`
- Test: `tests/avisos-canales.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-canales.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { CHANNELS, DEFAULT_PREFS, channelsFor, noticeButton, pushMessage } from '@/lib/avisos/canales';
import type { NoticeKind } from '@/lib/booking/notices';
import { studioInstant as at } from '@/lib/booking/time';

const todo = DEFAULT_PREFS;

describe('por dónde sale cada aviso (spec, sección 7, y lectura 18)', () => {
  it.each<[NoticeKind, string, string, boolean]>([
    ['reserva_hecha', 'no_aplica', 'no_aplica', false],
    ['reserva_cambiada', 'no_aplica', 'no_aplica', false],
    ['recordatorio', 'enviar', 'enviar', true],
    ['lugar_liberado', 'enviar', 'enviar', true],
    ['tiempo_acabado', 'no_aplica', 'enviar', false],
    ['clase_cancelada', 'enviar', 'enviar', false],
    ['pausa_aceptada', 'enviar', 'enviar', false],
    ['pausa_no_aceptada', 'enviar', 'enviar', false],
    ['paquete_vence', 'enviar', 'enviar', true],
    ['pocas_clases', 'enviar', 'enviar', true],
    ['meta', 'no_aplica', 'no_aplica', false],
  ])('%s: correo %s, app %s, correo solo de respaldo %s', (kind, email, push, backup) => {
    expect(channelsFor(kind, todo)).toEqual({ email, push, backup });
  });

  it('la tabla trae todos los tipos de aviso', () => {
    expect(Object.keys(CHANNELS).sort()).toEqual(
      ['clase_cancelada', 'lugar_liberado', 'meta', 'paquete_vence', 'pausa_aceptada', 'pausa_no_aceptada', 'pocas_clases', 'recordatorio', 'reserva_cambiada', 'reserva_hecha', 'tiempo_acabado'].sort(),
    );
  });

  it('el canal apagado apaga todos sus avisos, también «El estudio canceló tu clase»', () => {
    expect(channelsFor('clase_cancelada', { ...todo, email: false })).toMatchObject({ email: 'apagado', push: 'enviar' });
    expect(channelsFor('clase_cancelada', { ...todo, app: false })).toMatchObject({ email: 'enviar', push: 'apagado' });
    // Con «En la app» apagado, el de respaldo sigue en pie: sale por correo (lo decide deliverOne, tarea 9).
    expect(channelsFor('recordatorio', { ...todo, app: false })).toEqual({ email: 'enviar', push: 'apagado', backup: true });
    expect(channelsFor('recordatorio', { ...todo, email: false })).toEqual({ email: 'apagado', push: 'enviar', backup: true });
  });

  it('cada tipo apaga los suyos en los dos canales', () => {
    expect(channelsFor('recordatorio', { ...todo, recordatorio: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    expect(channelsFor('lugar_liberado', { ...todo, lugar: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    expect(channelsFor('tiempo_acabado', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('paquete_vence', { ...todo, paquete: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    expect(channelsFor('pocas_clases', { ...todo, paquete: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    // Sin interruptor de tipo: solo los de canal.
    expect(channelsFor('pausa_aceptada', { ...todo, recordatorio: false, lugar: false, paquete: false })).toMatchObject({ email: 'enviar', push: 'enviar' });
  });

  it('un tipo que no conoce no sale por ningún lado', () => {
    expect(channelsFor('otro', todo)).toEqual({ email: 'no_aplica', push: 'no_aplica', backup: false });
  });
});

describe('el botón del correo', () => {
  it.each([
    ['/mis-clases', 'Ver mis clases'],
    ['/mis-clases/camino', 'Ver tu camino'],
    ['/clase/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', 'Ver la clase'],
    ['/paquetes', 'Ver paquetes'],
    ['/', 'Abrir LÜMA'],
  ])('%s → %s', (href, label) => {
    expect(noticeButton(href)).toBe(label);
  });
});

describe('el mensaje push (lectura 10)', () => {
  const NOW = at('2026-11-23', '15:00');
  const base = { id: '5f0c8a52-6a3e-4a52-9a35-3a7d2a1c0b11', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3', href: '/mis-clases' };

  it('el recordatorio vive hasta la clase, con urgencia normal y sin Topic', () => {
    const m = pushMessage({ ...base, kind: 'recordatorio', dedupeKey: 'recordatorio:abc' }, at('2026-11-23', '18:00'), NOW, 2);
    expect(m).toMatchObject({ ttl: 3 * 3600, urgency: 'normal', topic: undefined });
    expect(JSON.parse(m.payload)).toEqual({ title: base.title, body: base.body, href: '/mis-clases', tag: base.id, unread: 2 });
  });

  it('la oferta: urgencia alta, y «Se acabó el tiempo» con el mismo Topic y la misma etiqueta', () => {
    const entry = '0b3f5c0e-2a1d-4c7b-8e9f-1a2b3c4d5e6f';
    const libre = pushMessage({ ...base, kind: 'lugar_liberado', href: '/clase/x', dedupeKey: `liberado:${entry}` }, at('2026-11-23', '15:30'), NOW, 1);
    const fin = pushMessage({ ...base, kind: 'tiempo_acabado', href: '/clase/x', dedupeKey: `tiempo:${entry}` }, at('2026-11-23', '18:00'), NOW, 1);
    expect(libre).toMatchObject({ urgency: 'high', ttl: 1800, topic: '0b3f5c0e2a1d4c7b8e9f1a2b3c4d5e6f' });
    expect(fin).toMatchObject({ urgency: 'normal', topic: libre.topic });
    expect(JSON.parse(fin.payload).tag).toBe(JSON.parse(libre.payload).tag);
    expect(libre.topic).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
  });

  it('el TTL va de 1 minuto a 1 día', () => {
    expect(pushMessage({ ...base, kind: 'pausa_aceptada', dedupeKey: 'pausa:x' }, new Date(NOW.getTime() + 5_000), NOW, 0).ttl).toBe(60);
    expect(pushMessage({ ...base, kind: 'pausa_aceptada', dedupeKey: 'pausa:x' }, new Date(NOW.getTime() + 9 * 86_400_000), NOW, 0).ttl).toBe(86_400);
  });

  it('cabe de sobra en los 4 KB', () => {
    const m = pushMessage({ ...base, kind: 'recordatorio', title: 'T'.repeat(200), body: 'B'.repeat(500), dedupeKey: 'recordatorio:abc' }, at('2026-11-23', '18:00'), NOW, 99);
    expect(Buffer.byteLength(m.payload)).toBeLessThan(2048);
  });
});
```

Run: `P test tests/avisos-canales.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/canales'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/canales.ts`:

```ts
import type { NoticeKind } from '@/lib/booking/notices';

/** Los interruptores de la alumna: por dónde (correo, app) y de qué (spec, sección 7). */
export type NoticePrefs = { email: boolean; app: boolean; recordatorio: boolean; lugar: boolean; paquete: boolean };

/** Sin fila, todo encendido. */
export const DEFAULT_PREFS: Readonly<NoticePrefs> = Object.freeze({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });

/** El interruptor de «De qué» que apaga un aviso. null: solo lo apagan los de canal. */
export type NoticeType = 'recordatorio' | 'lugar' | 'paquete';

/** Por correo: siempre, solo si no le llegó al celular (respaldo), o nunca (lectura 18). */
export type EmailMode = 'siempre' | 'respaldo' | 'no';

type ChannelRow = { email: EmailMode; app: boolean; type: NoticeType | null };

/**
 * La tabla de la sección 7 de la spec, con lo decidido el 2026-12-01 (lectura 18 del plan del 2e): la reserva no va
 * por correo, y el correo es de respaldo salvo en lo importante y raro. El código para entrar no está: no es un aviso.
 */
export const CHANNELS: Readonly<Record<NoticeKind, ChannelRow>> = Object.freeze({
  reserva_hecha: { email: 'no', app: false, type: null },
  reserva_cambiada: { email: 'no', app: false, type: null },
  recordatorio: { email: 'respaldo', app: true, type: 'recordatorio' },
  lugar_liberado: { email: 'respaldo', app: true, type: 'lugar' },
  tiempo_acabado: { email: 'no', app: true, type: 'lugar' },
  clase_cancelada: { email: 'siempre', app: true, type: null },
  pausa_aceptada: { email: 'siempre', app: true, type: null },
  pausa_no_aceptada: { email: 'siempre', app: true, type: null },
  paquete_vence: { email: 'respaldo', app: true, type: 'paquete' },
  pocas_clases: { email: 'respaldo', app: true, type: 'paquete' },
  meta: { email: 'no', app: false, type: null },
});

/** Qué toca en un canal: mandarlo, está apagado (canal o tipo) o ese aviso no va por ahí. */
export type Decision = 'enviar' | 'apagado' | 'no_aplica';
/** Cómo terminó un aviso por un canal. `vencido`: ya no servía cuando tocaba mandarlo. */
export type NoticeResult = 'enviado' | 'fallo' | 'apagado' | 'no_aplica' | 'vencido';
/** Por correo, además: `no_hizo_falta` (era de respaldo y le llegó al celular). */
export type EmailResult = NoticeResult | 'no_hizo_falta';
/** Por la app, además: `sin_aparato` (no hay aparato con permiso, o el servidor no tiene llaves VAPID). */
export type PushResult = NoticeResult | 'sin_aparato';

const isKind = (k: string): k is NoticeKind => Object.hasOwn(CHANNELS, k);

/**
 * Un aviso sale por un canal si la tabla lo marca, el canal está encendido y su tipo también (spec, sección 7).
 * `backup`: el correo solo sale si no le llegó al celular; eso lo decide deliverOne al mandar (tarea 9).
 */
export function channelsFor(kind: string, prefs: NoticePrefs): { email: Decision; push: Decision; backup: boolean } {
  if (!isKind(kind)) return { email: 'no_aplica', push: 'no_aplica', backup: false };
  const row = CHANNELS[kind];
  const typeOn = row.type === null || prefs[row.type];
  const decide = (inTable: boolean, channelOn: boolean): Decision => (!inTable ? 'no_aplica' : channelOn && typeOn ? 'enviar' : 'apagado');
  return { email: decide(row.email !== 'no', prefs.email), push: decide(row.app, prefs.app), backup: row.email === 'respaldo' };
}

/** El botón del correo, según a dónde lleva el aviso. */
export function noticeButton(href: string): string {
  if (href.startsWith('/clase/')) return 'Ver la clase';
  if (href === '/mis-clases/camino') return 'Ver tu camino';
  if (href.startsWith('/mis-clases')) return 'Ver mis clases';
  if (href.startsWith('/paquetes')) return 'Ver paquetes';
  return 'Abrir LÜMA';
}

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';
/** Lo que se le entrega al servicio de push. `payload` es lo que lee el service worker (src/lib/alumna/service-worker.ts). */
export type PushMessage = { payload: string; ttl: number; urgency: PushUrgency; topic?: string };

type PushNotice = { id: string; kind: string; title: string; body: string; href: string; dedupeKey: string };

const DAY_S = 86_400;

/**
 * El mensaje push de un aviso (lectura 10). Vive hasta `until` (de 1 minuto a 1 día). La oferta de la lista de espera
 * lleva un Topic y una etiqueta propios: «Se acabó el tiempo» reemplaza a «Se liberó tu lugar» si este no ha llegado.
 */
export function pushMessage(n: PushNotice, until: Date, now: Date, unread: number): PushMessage {
  const ttl = Math.max(60, Math.min(DAY_S, Math.floor((until.getTime() - now.getTime()) / 1000)));
  const offer = n.kind === 'lugar_liberado' || n.kind === 'tiempo_acabado';
  // La clave es "liberado:<fila>" o "tiempo:<fila>": la misma fila de espera. Su uuid sin guiones son 32 caracteres.
  const topic = offer ? (n.dedupeKey.split(':')[1] ?? '').replace(/-/g, '').slice(0, 32) || undefined : undefined;
  return {
    payload: JSON.stringify({ title: n.title, body: n.body, href: n.href, tag: topic ? `oferta-${topic}` : n.id, unread }),
    ttl,
    urgency: n.kind === 'lugar_liberado' ? 'high' : 'normal',
    topic,
  };
}
```

Run: `P test tests/avisos-canales.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/canales.ts tests/avisos-canales.test.ts
git commit -m "Avisos: por dónde sale cada aviso, botón del correo y mensaje push"
```

---

### Task 3: Los interruptores

**Files:**
- Create: `src/lib/avisos/preferencias.ts`
- Test: `tests/avisos-preferencias.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-preferencias.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { getPrefs, savePrefs } from '@/lib/avisos/preferencias';
import { UserFacingError } from '@/lib/errors';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let sofia: string;
const NOW = new Date('2026-11-23T16:00:00Z');

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
});

describe('los interruptores', () => {
  it('sin guardar nada, todo encendido', async () => {
    expect(await getPrefs(db, sofia)).toEqual({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });
  });

  it('cambiar uno deja los demás como estaban', async () => {
    expect(await savePrefs(db, sofia, { email: false }, NOW)).toMatchObject({ email: false, app: true });
    await savePrefs(db, sofia, { recordatorio: false }, NOW);
    expect(await getPrefs(db, sofia)).toEqual({ email: false, app: true, recordatorio: false, lugar: true, paquete: true });
  });

  it('los de una alumna no tocan los de otra', async () => {
    const ana = await makeStudent(db, 'Ana');
    await savePrefs(db, sofia, { app: false }, NOW);
    expect((await getPrefs(db, ana)).app).toBe(true);
  });

  it.each([[{ email: 'no' }], [{ whatsapp: true }], [null], ['email']])('rechaza %j', async (raw) => {
    await expect(savePrefs(db, sofia, raw, NOW)).rejects.toThrow(new UserFacingError('No pudimos guardar tus avisos. Intenta de nuevo.'));
  });
});
```

Run: `P test tests/avisos-preferencias.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/preferencias'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/preferencias.ts`:

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { studentNotificationPref } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { DEFAULT_PREFS, type NoticePrefs } from './canales';

/** Los interruptores de la alumna. Sin fila, todo encendido. */
export async function getPrefs(db: DbOrTx, studentId: string): Promise<NoticePrefs> {
  const [row] = await db.select().from(studentNotificationPref).where(eq(studentNotificationPref.studentId, studentId));
  if (!row) return { ...DEFAULT_PREFS };
  return { email: row.email, app: row.app, recordatorio: row.recordatorio, lugar: row.lugar, paquete: row.paquete };
}

// strict: un interruptor que no existe (WhatsApp llega en el 4) se rechaza en vez de ignorarse.
const prefsPatch = z.object({ email: z.boolean(), app: z.boolean(), recordatorio: z.boolean(), lugar: z.boolean(), paquete: z.boolean() }).partial().strict();

/**
 * Cambia uno o varios interruptores; lo que no viene se queda como estaba. En el conflicto solo se escribe lo que
 * cambió: dos interruptores tocados a la vez no se pisan.
 */
export async function savePrefs(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<NoticePrefs> {
  const parsed = prefsPatch.safeParse(raw);
  if (!parsed.success) throw new UserFacingError('No pudimos guardar tus avisos. Intenta de nuevo.');
  const patch = parsed.data;
  await db
    .insert(studentNotificationPref)
    .values({ studentId, ...DEFAULT_PREFS, ...patch, updatedAt: now })
    .onConflictDoUpdate({ target: studentNotificationPref.studentId, set: { ...patch, updatedAt: now } });
  return getPrefs(db, studentId);
}
```

Run: `P test tests/avisos-preferencias.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/preferencias.ts tests/avisos-preferencias.test.ts
git commit -m "Avisos: leer y guardar los interruptores"
```

---

### Task 4: La bandeja

Lo que usan la campana y Tus avisos (pantallas de Fable): «2 nuevos» o «Al día», con las secciones Nuevos y Antes (`avisos11`).

**Files:**
- Create: `src/lib/avisos/bandeja.ts`
- Test: `tests/avisos-bandeja.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-bandeja.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { studentNotification } from '@/db/schema';
import { listInbox, markAllRead, markRead, unreadCount } from '@/lib/avisos/bandeja';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let sofia: string;
let ana: string;
const NOW = new Date('2026-11-23T16:00:00Z');

async function aviso(studentId: string, key: string, minutesAgo: number) {
  const [n] = await db
    .insert(studentNotification)
    .values({ studentId, kind: 'pausa_aceptada', title: `Aviso ${key}`, href: '/mis-clases', dedupeKey: key, createdAt: new Date(NOW.getTime() - minutesAgo * 60_000) })
    .returning();
  return n.id;
}

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
  ana = await makeStudent(db, 'Ana');
});

describe('la bandeja', () => {
  it('lo más nuevo primero, con leído o no; solo los suyos', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    await aviso(ana, 'c', 5);
    const items = await listInbox(db, sofia);
    expect(items.map((i) => i.title)).toEqual(['Aviso b', 'Aviso a']);
    expect(items[0]).toMatchObject({ kind: 'pausa_aceptada', href: '/mis-clases', body: '', read: false });
  });

  it('cuenta los que no ha visto', async () => {
    const a = await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    expect(await unreadCount(db, sofia)).toBe(2);
    await markRead(db, sofia, a, NOW);
    expect(await unreadCount(db, sofia)).toBe(1);
    expect((await listInbox(db, sofia)).find((i) => i.id === a)?.read).toBe(true);
  });

  it('marcar uno ajeno o un id raro no hace nada', async () => {
    const deAna = await aviso(ana, 'c', 5);
    await markRead(db, sofia, deAna, NOW);
    await markRead(db, sofia, 'no-es-un-id', NOW);
    expect(await unreadCount(db, ana)).toBe(1);
  });

  it('«todo leído» marca solo los suyos y dice cuántos', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    await aviso(ana, 'c', 5);
    expect(await markAllRead(db, sofia, NOW)).toBe(2);
    expect(await markAllRead(db, sofia, NOW)).toBe(0);
    expect(await unreadCount(db, sofia)).toBe(0);
    expect(await unreadCount(db, ana)).toBe(1);
  });

  it('trae hasta el límite', async () => {
    for (let i = 0; i < 5; i++) await aviso(sofia, `k${i}`, i);
    expect(await listInbox(db, sofia, 3)).toHaveLength(3);
  });
});
```

Run: `P test tests/avisos-bandeja.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/bandeja'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/bandeja.ts`:

```ts
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentNotification } from '@/db/schema';
import { isUuid } from '@/lib/validation';

export type InboxItem = { id: string; kind: string; title: string; body: string; href: string; read: boolean; createdAt: Date };

/** Los avisos de la alumna, lo más nuevo primero (la campana y Tus avisos). */
export async function listInbox(db: DbOrTx, studentId: string, limit = 50): Promise<InboxItem[]> {
  const rows = await db
    .select()
    .from(studentNotification)
    .where(eq(studentNotification.studentId, studentId))
    .orderBy(desc(studentNotification.createdAt), desc(studentNotification.id))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, href: r.href, read: r.readAt !== null, createdAt: r.createdAt }));
}

/** Cuántos no ha visto: el número de la campana y del ícono de la app. */
export async function unreadCount(db: DbOrTx, studentId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)));
  return row.n;
}

/** Marca uno como visto. Uno ajeno o un id raro no hace nada: para ella no existe. */
export async function markRead(db: DbOrTx, studentId: string, id: string, now: Date): Promise<void> {
  if (!isUuid(id)) return;
  await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.id, id), eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)));
}

/** Marca todos como vistos (al abrir Tus avisos). Devuelve cuántos cambió. */
export async function markAllRead(db: DbOrTx, studentId: string, now: Date): Promise<number> {
  const rows = await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)))
    .returning({ id: studentNotification.id });
  return rows.length;
}
```

Run: `P test tests/avisos-bandeja.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/bandeja.ts tests/avisos-bandeja.test.ts
git commit -m "Avisos: la bandeja (lista, sin leer y marcar como leído)"
```

---

### Task 5: Los aparatos con push

Lecturas 5, 6 y 7.

**Files:**
- Create: `src/lib/avisos/aparatos.ts`
- Test: `tests/avisos-aparatos.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-aparatos.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, studentSession } from '@/db/schema';
import { MAX_DEVICES, deviceLabel, devicesFor, forgetEndpoint, isPushEndpoint, markSent, removePushDevice, savePushDevice } from '@/lib/avisos/aparatos';
import { UserFacingError } from '@/lib/errors';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const DAY = 86_400_000;
const NOW = new Date('2026-11-23T16:00:00Z');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

let db: Db;
let sofia: string;
let sid: string;

async function session(studentId: string, expiresAt = new Date(NOW.getTime() + DAY)) {
  const id = randomUUID();
  await db.insert(studentSession).values({ id, token: randomUUID(), userId: studentId, expiresAt });
  return id;
}

const sub = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') => ({
  endpoint,
  expirationTime: null,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
});

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
  sid = await session(sofia);
});

describe('qué dirección de push se acepta (lectura 6)', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://web.push.apple.com/QGx1bWEuZXhhbXBsZQ',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('sí: %s', (url) => expect(isPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/fcm/send/abc',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com.malo.mx/x',
    'https://localhost/x',
    'https://10.0.0.5/x',
    'no es una dirección',
  ])('no: %s', (url) => expect(isPushEndpoint(url)).toBe(false));
});

describe('guardar el aparato', () => {
  it('lo guarda con su sesión y cómo se llama', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: IPHONE, now: NOW });
    const [d] = await db.select().from(pushSubscription);
    expect(d).toMatchObject({ studentId: sofia, sessionId: sid, endpoint: sub().endpoint, device: 'iPhone' });
  });

  it('guardarlo otra vez lo pone al día; si entró otra alumna en ese teléfono, pasa a ella', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: IPHONE, now: NOW });
    const ana = await makeStudent(db, 'Ana');
    const sidAna = await session(ana);
    const later = new Date(NOW.getTime() + 60_000);
    await savePushDevice(db, { studentId: ana, sessionId: sidAna, raw: sub(), userAgent: IPHONE, now: later });
    const rows = await db.select().from(pushSubscription);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ studentId: ana, sessionId: sidAna, lastSeenAt: later });
  });

  it('rechaza una dirección que no es de un servicio de push y llaves mal formadas', async () => {
    const msg = new UserFacingError('No pudimos activar los avisos en este aparato.');
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub('https://malo.mx/x'), userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { ...sub(), keys: { p256dh: 'corta', auth: 'a'.repeat(22) } }, userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: 'x', userAgent: '', now: NOW })).rejects.toThrow(msg);
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it(`hasta ${MAX_DEVICES} por alumna: se va el que lleva más tiempo sin abrir la app`, async () => {
    for (let i = 0; i <= MAX_DEVICES; i++) {
      await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(`https://fcm.googleapis.com/fcm/send/n${i}`), userAgent: '', now: new Date(NOW.getTime() + i * 60_000) });
    }
    const rows = await db.select().from(pushSubscription);
    expect(rows).toHaveLength(MAX_DEVICES);
    expect(rows.map((r) => r.endpoint)).not.toContain('https://fcm.googleapis.com/fcm/send/n0');
  });
});

describe('quitar y usar los aparatos', () => {
  it('quitar solo quita el suyo', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const ana = await makeStudent(db, 'Ana');
    await removePushDevice(db, ana, sub().endpoint);
    expect(await db.select().from(pushSubscription)).toHaveLength(1);
    await removePushDevice(db, sofia, sub().endpoint);
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('solo se usan los de una sesión vigente', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const old = await session(sofia, new Date(NOW.getTime() - 1));
    await savePushDevice(db, { studentId: sofia, sessionId: old, raw: sub('https://fcm.googleapis.com/fcm/send/vieja'), userAgent: '', now: NOW });
    expect((await devicesFor(db, sofia, NOW)).map((d) => d.endpoint)).toEqual([sub().endpoint]);
  });

  it('el que ya no acepta se olvida; el que recibió anota cuándo', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const [d] = await devicesFor(db, sofia, NOW);
    await markSent(db, d.id, NOW);
    expect((await db.select().from(pushSubscription).where(eq(pushSubscription.id, d.id)))[0].lastSentAt).toEqual(NOW);
    await forgetEndpoint(db, d.endpoint);
    expect(await devicesFor(db, sofia, NOW)).toHaveLength(0);
  });
});

describe('cómo se llama el aparato', () => {
  it.each([
    [IPHONE, 'iPhone'],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130.0 Mobile', 'Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0', 'Computadora'],
  ])('%s', (ua, label) => expect(deviceLabel(ua)).toBe(label));
});
```

Run: `P test tests/avisos-aparatos.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/aparatos'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/aparatos.ts`:

```ts
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { pushSubscription, studentSession } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';

/** Hasta cuántos aparatos guarda una alumna (lectura 7). */
export const MAX_DEVICES = 10;

/**
 * Solo los servicios de push de los navegadores (lectura 6): Google (Chrome, Edge en Android), Apple (Safari),
 * Mozilla (Firefox) y Microsoft (Edge en Windows). Cualquier otra dirección se rechaza: el servidor le mandaría
 * peticiones a donde diga quien la guardó.
 */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export function isPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
/** Lo que da PushSubscription.toJSON() en el navegador. p256dh son 65 bytes y auth 16, en base64url. */
const subscriptionSchema = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({
    p256dh: z.string().min(86).max(88).regex(B64URL),
    auth: z.string().min(22).max(24).regex(B64URL),
  }),
});

const BAD_DEVICE = 'No pudimos activar los avisos en este aparato.';

/** Cómo se llama el aparato, sin guardar el navegador entero. */
export function deviceLabel(userAgent: string): string {
  if (/iPhone|iPod/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Android/.test(userAgent)) return 'Android';
  return 'Computadora';
}

/**
 * Guarda (o pone al día) este aparato para los avisos de la app, ligado a la sesión con que se guarda (lectura 5).
 * Si la dirección ya estaba (otra alumna entró en ese teléfono), pasa a esta. Deja a lo más MAX_DEVICES por alumna.
 */
export async function savePushDevice(
  db: DbOrTx,
  input: { studentId: string; sessionId: string; raw: unknown; userAgent: string; now: Date },
): Promise<void> {
  const parsed = subscriptionSchema.safeParse(input.raw);
  if (!parsed.success) throw new UserFacingError(BAD_DEVICE);
  const { endpoint, keys } = parsed.data;
  const values = { studentId: input.studentId, sessionId: input.sessionId, p256dh: keys.p256dh, auth: keys.auth, device: deviceLabel(input.userAgent), lastSeenAt: input.now };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...values, createdAt: input.now })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: values });
  const extra = await db
    .select({ id: pushSubscription.id })
    .from(pushSubscription)
    .where(eq(pushSubscription.studentId, input.studentId))
    .orderBy(desc(pushSubscription.lastSeenAt), desc(pushSubscription.createdAt))
    .offset(MAX_DEVICES);
  if (extra.length) await db.delete(pushSubscription).where(inArray(pushSubscription.id, extra.map((e) => e.id)));
}

/** Quita este aparato (ya no hay permiso, o ella apagó los avisos en él). Solo el suyo. */
export async function removePushDevice(db: DbOrTx, studentId: string, endpoint: string): Promise<void> {
  await db.delete(pushSubscription).where(and(eq(pushSubscription.studentId, studentId), eq(pushSubscription.endpoint, endpoint)));
}

export type PushDevice = { id: string; endpoint: string; p256dh: string; auth: string };

/** Los aparatos de la alumna con una sesión vigente: a esos se les manda. */
export async function devicesFor(db: DbOrTx, studentId: string, now: Date): Promise<PushDevice[]> {
  return db
    .select({ id: pushSubscription.id, endpoint: pushSubscription.endpoint, p256dh: pushSubscription.p256dh, auth: pushSubscription.auth })
    .from(pushSubscription)
    .innerJoin(studentSession, eq(studentSession.id, pushSubscription.sessionId))
    .where(and(eq(pushSubscription.studentId, studentId), gt(studentSession.expiresAt, now)));
}

/** El servicio de push dijo que ese aparato ya no existe (404 o 410): se da de baja (spec, sección 2). */
export async function forgetEndpoint(db: DbOrTx, endpoint: string): Promise<void> {
  await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint));
}

export async function markSent(db: DbOrTx, id: string, now: Date): Promise<void> {
  await db.update(pushSubscription).set({ lastSentAt: now }).where(eq(pushSubscription.id, id));
}
```

Run: `P test tests/avisos-aparatos.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/aparatos.ts tests/avisos-aparatos.test.ts
git commit -m "Avisos: los aparatos con push, ligados a su sesión y solo con servicios de push conocidos"
```

---

### Task 6: Las llaves VAPID y el envío push

Lecturas 8, 9 y 17.

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `next.config.ts`
- Create: `src/lib/avisos/vapid.ts`, `src/lib/avisos/push.ts`
- Test: `tests/avisos-push.test.ts`

- [ ] **Step 1: La dependencia.**

Run: `P add --save-exact web-push@3.6.7` y `P add -D --save-exact @types/web-push@3.6.4`
Expected: `package.json` las trae con esas versiones exactas, sin `^` (el repo fija las dependencias nuevas).

En `next.config.ts`, cambiar `serverExternalPackages` por:

```ts
  serverExternalPackages: ["@electric-sql/pglite", "web-push"],
```

- [ ] **Step 2: La prueba, que falla.** Crear `tests/avisos-push.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('web-push', () => ({ default: { sendNotification: send } }));

const { vapidFromEnv } = await import('@/lib/avisos/vapid');
const { webPushSender } = await import('@/lib/avisos/push');

// Un par de prueba (no es el de producción).
const PUB = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
const PRIV = 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0';
const ENV = { ALUMNA_HOST: 'reservas.lumapilates.mx', VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV };

describe('las llaves VAPID (lectura 9)', () => {
  it('sin ninguna, no hay avisos de la app', () => {
    expect(vapidFromEnv({ ALUMNA_HOST: 'reservas.lumapilates.mx' })).toBeNull();
  });

  it('con las dos, el asunto es la dirección de la app', () => {
    expect(vapidFromEnv(ENV)).toEqual({ publicKey: PUB, privateKey: PRIV, subject: 'https://reservas.lumapilates.mx' });
  });

  it('en local la dirección es http, que web-push rechaza: el asunto es el buzón del estudio', () => {
    expect(vapidFromEnv({ ...ENV, ALUMNA_HOST: 'reservas.localhost:3000' })?.subject).toBe('mailto:hola@lumapilates.mx');
  });

  it('las dos o ninguna, y con su formato', () => {
    expect(() => vapidFromEnv({ ...ENV, VAPID_PRIVATE_KEY: '' })).toThrow('pon las dos o ninguna');
    expect(() => vapidFromEnv({ ...ENV, VAPID_PUBLIC_KEY: 'abc' })).toThrow('pnpm avisos:llaves');
    expect(() => vapidFromEnv({ ...ENV, VAPID_PRIVATE_KEY: PUB })).toThrow('pnpm avisos:llaves');
  });
});

describe('mandar un push', () => {
  const vapid = { publicKey: PUB, privateKey: PRIV, subject: 'https://reservas.lumapilates.mx' };
  const to = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'p', auth: 'a' };
  const msg = { payload: '{"title":"Hola"}', ttl: 600, urgency: 'high' as const, topic: 'abc' };

  beforeEach(() => send.mockReset());

  it('le pasa a web-push la suscripción, el mensaje y las llaves', async () => {
    send.mockResolvedValue({ statusCode: 201 });
    expect(await webPushSender(vapid)(to, msg)).toBe('ok');
    expect(send).toHaveBeenCalledWith({ endpoint: to.endpoint, keys: { p256dh: 'p', auth: 'a' } }, msg.payload, {
      TTL: 600,
      urgency: 'high',
      topic: 'abc',
      timeout: 10_000,
      vapidDetails: vapid,
    });
  });

  it.each([404, 410])('%i: el aparato ya no existe, sin reintento', async (statusCode) => {
    send.mockRejectedValue(Object.assign(new Error('x'), { statusCode }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('gone');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 503])('%i: lo intenta una vez más y, si pasa, salió (lectura 17)', async (statusCode) => {
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { statusCode })).mockResolvedValueOnce({ statusCode: 201 });
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('ok');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('si falla otra vez: falló, y al registro solo va el estado', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    send.mockRejectedValue(Object.assign(new Error('https://fcm.googleapis.com/fcm/send/abc dijo que no'), { statusCode: 429 }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('error');
    expect(send).toHaveBeenCalledTimes(2);
    expect(log.mock.calls.flat().join(' ')).not.toContain('fcm.googleapis.com');
    log.mockRestore();
  });

  it.each([400, 403, 413])('%i: falló, sin reintento', async (statusCode) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    send.mockRejectedValue(Object.assign(new Error('x'), { statusCode }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('error');
    expect(send).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
```

Run: `P test tests/avisos-push.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/vapid'».

- [ ] **Step 3: Las llaves.** Crear `src/lib/avisos/vapid.ts` (sin `web-push`: lo usa la revisión del arranque):

```ts
import { alumnaOrigin } from '@/lib/alumna/host';

type Env = Record<string, string | undefined>;

export type Vapid = { publicKey: string; privateKey: string; subject: string };

const B64URL = /^[A-Za-z0-9_-]+$/;
const byteLength = (s: string) => Buffer.from(s, 'base64url').length;

/** El asunto cuando la dirección de la app no es https (en local). */
const FALLBACK_SUBJECT = 'mailto:hola@lumapilates.mx';

/**
 * Las llaves de los avisos de la app (lectura 9). null si no están: sin ellas no se manda push y la app sigue igual.
 * Las dos o ninguna. El asunto que piden Apple y Google es la dirección de la app; web-push 3.6.7 solo acepta https: o
 * mailto: (lanza con http://reservas.localhost:3000), así que en local va el buzón del estudio.
 */
export function vapidFromEnv(env: Env = process.env): Vapid | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey && !privateKey) return null;
  if (!publicKey || !privateKey) throw new Error('Los avisos de la app necesitan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY: pon las dos o ninguna');
  // La pública es un punto P-256 sin comprimir (65 bytes) y la privada, 32 bytes; las dos en base64url.
  if (!B64URL.test(publicKey) || byteLength(publicKey) !== 65 || !B64URL.test(privateKey) || byteLength(privateKey) !== 32) {
    throw new Error('VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY no tienen el formato correcto: genéralas con pnpm avisos:llaves');
  }
  const origin = alumnaOrigin(env);
  return { publicKey, privateKey, subject: origin.startsWith('https://') ? origin : FALLBACK_SUBJECT };
}

/** La llave pública, para el navegador. null si el servidor no tiene llaves. */
export function pushPublicKey(env: Env = process.env): string | null {
  return vapidFromEnv(env)?.publicKey ?? null;
}
```

- [ ] **Step 4: El envío.** Crear `src/lib/avisos/push.ts` (sin `import 'server-only'`: lo carga también el arranque del servidor, `src/instrumentation.ts`, por el ciclo; ningún archivo `'use client'` debe importarlo, lo revisa `P build` en la tarea 16):

```ts
import webpush from 'web-push';
import { errorKind } from '@/lib/alumna/safe-log';
import type { PushMessage } from './canales';
import type { Vapid } from './vapid';

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
/** 'gone': el servicio dice que ese aparato ya no existe (404 o 410) y se da de baja. */
export type PushOutcome = 'ok' | 'gone' | 'error';
export type PushSender = (to: PushTarget, msg: PushMessage) => Promise<PushOutcome>;

/** 429 (demasiados envíos a ese aparato) o una falla del servicio: vale la pena un segundo intento (lectura 17). */
const retryable = (status: unknown) => status === 429 || (typeof status === 'number' && status >= 500);

/**
 * Manda con web-push. Nunca lanza: el resultado dice qué pasó. Ante 429 o 5xx espera `retryDelayMs` y lo intenta
 * una vez más. Al registro solo va el estado HTTP.
 */
export function webPushSender(vapid: Vapid, opts: { retryDelayMs?: number } = {}): PushSender {
  const retryDelayMs = opts.retryDelayMs ?? 2_000;
  return async (to, msg) => {
    for (let attempt = 1; ; attempt++) {
      try {
        await webpush.sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, msg.payload, {
          TTL: msg.ttl,
          urgency: msg.urgency,
          topic: msg.topic,
          timeout: 10_000,
          vapidDetails: vapid,
        });
        return 'ok';
      } catch (err) {
        const status = (err as { statusCode?: unknown }).statusCode;
        if (status === 404 || status === 410) return 'gone';
        if (attempt === 1 && retryable(status)) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue;
        }
        // El error de web-push trae la dirección del aparato en su mensaje: no va al registro.
        console.error('[avisos] el servicio de push no aceptó un aviso:', typeof status === 'number' ? status : errorKind(err));
        return 'error';
      }
    }
  };
}
```

Run: `P test tests/avisos-push.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add package.json pnpm-lock.yaml next.config.ts src/lib/avisos/vapid.ts src/lib/avisos/push.ts tests/avisos-push.test.ts
git commit -m "Avisos: las llaves VAPID y el envío push con web-push 3.6.7"
```

---

### Task 7: El correo de cada aviso

Lecturas 11 y 18.

**Files:**
- Modify: `src/lib/email/templates.ts`, `scripts/vista-correos.ts`
- Modify (Step 5): `src/lib/booking/notices.ts` (`lugarLiberado`), `src/lib/booking/offers.ts` (`offerFreePlaces`), `tests/booking-waitlist.test.ts`
- Test: `tests/email-aviso.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/email-aviso.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import { noticeEmail } from '@/lib/email/templates';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });

describe('el correo de un aviso', () => {
  const m = noticeEmail({
    title: 'Tu clase es hoy',
    body: '6:00 PM con Gaby · Reformer 3',
    url: 'https://reservas.lumapilates.mx/mis-clases',
    button: 'Ver mis clases',
    footer,
    assetsBase: 'https://app.lumapilates.mx/correo',
  });

  it('el asunto es el título y el texto va en el cuerpo', () => {
    expect(m.subject).toBe('Tu clase es hoy');
    expect(m.text).toContain('6:00 PM con Gaby · Reformer 3');
    expect(m.html).toContain('6:00 PM con Gaby · Reformer 3');
  });

  it('el botón lleva a la pantalla del aviso en la app', () => {
    expect(m.html).toContain('href="https://reservas.lumapilates.mx/mis-clases"');
    expect(m.text).toContain('Ver mis clases: https://reservas.lumapilates.mx/mis-clases');
  });

  it('dice por qué lo recibe y dónde se apaga', () => {
    expect(m.text).toContain('Tu cuenta › Avisos');
  });

  it('sin texto, la vista previa es el título', () => {
    const sin = noticeEmail({ title: 'Llegaste a 10 clases', body: '', url: 'https://reservas.lumapilates.mx/', button: 'Abrir LÜMA', footer, assetsBase: 'x' });
    expect(sin.subject).toBe('Llegaste a 10 clases');
    expect(sin.html).toContain('Llegaste a 10 clases');
    expect(sin.text).toContain('Abrir LÜMA: https://reservas.lumapilates.mx/');
  });
});
```

Run: `P test tests/email-aviso.test.ts`
Expected: FAIL: `noticeEmail` no existe.

- [ ] **Step 2: Implementar.** En `src/lib/email/templates.ts`, agregar al final:

```ts
/**
 * A la alumna: un aviso de su bandeja, por correo (spec, sección 7). Sale solo con el correo y ese tipo encendidos.
 * Asunto y titular son el título del aviso; el párrafo, su texto; el botón lleva a su pantalla en la app.
 */
export function noticeEmail(opts: { title: string; body: string; url: string; button: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = opts.title;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: opts.body || opts.title,
      eyebrow: 'Tus avisos',
      heading: opts.title,
      intro: opts.body ? [opts.body] : [],
      button: { label: opts.button, url: opts.url },
      fallbackLink: true,
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque tienes encendidos los avisos por correo en tu cuenta de LÜMA Pilates. Puedes apagarlos en Tu cuenta › Avisos.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}
```

Run: `P test tests/email-aviso.test.ts tests/email-layout.test.ts`
Expected: PASS.

- [ ] **Step 3: Verlos.** En `scripts/vista-correos.ts`, cambiar el import de plantillas por:

```ts
import { accountEmail, codeEmail, noticeEmail, requestEmail, tokenEmail } from '@/lib/email/templates';
```

y agregar dentro de `correos`, después de `'codigo-alumna'`:

```ts
  'aviso-recordatorio': noticeEmail({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3', url: 'https://reservas.lumapilates.mx/mis-clases', button: 'Ver mis clases', footer, assetsBase }),
  'aviso-lugar': noticeEmail({ title: 'Se liberó tu lugar', body: 'Jue 26 nov · 9:00 AM con Gaby. Tienes hasta las 7:42 AM para tomarlo.', url: 'https://reservas.lumapilates.mx/clase/abc', button: 'Ver la clase', footer, assetsBase }),
  'aviso-vence': noticeEmail({ title: 'Tu paquete vence el 28 nov', body: 'Te quedan 3 de 12 clases', url: 'https://reservas.lumapilates.mx/paquetes', button: 'Ver paquetes', footer, assetsBase }),
```

Run: `P correos:vista`
Expected: escribe los tres `aviso-*.html` en `.correos-vista/`. Abrirlos y revisar que se lean bien con la base de los demás.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/email/templates.ts scripts/vista-correos.ts tests/email-aviso.test.ts
git commit -m "Avisos: el correo de cada aviso, con la base de los correos del estudio"
```

- [ ] **Step 5: «Se liberó tu lugar» dice hasta cuándo (lectura 18).** Toca código del 2a: `offerFreePlaces` (`src/lib/booking/offers.ts`) ya calcula `expiresAt`, lo que dura la oferta (`esperaMinutosOferta`, nunca más allá del inicio de la clase), pero el aviso no lo dice. «Se acabó el tiempo» no cambia.

La prueba, que falla. En `tests/booking-waitlist.test.ts`, en «se le ofrece a la primera, con 30 minutos y ese reformer apartado» (`T` es el 24 nov a las 9:00 de Cancún), cambiar el `body` esperado por:

```ts
    expect(n).toMatchObject({ title: 'Se liberó tu lugar', body: 'Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 9:30 AM para tomarlo.', href: `/clase/${cls}` });
```

Run: `P test tests/booking-waitlist.test.ts`
Expected: FAIL: el texto no trae la hora límite.

En `src/lib/booking/notices.ts`, cambiar el import de `./time` por:

```ts
import { addDays, dayMonth, studioTime, timeLabel } from './time';
```

y `lugarLiberado` por:

```ts
  /**
   * La oferta de la lista de espera. Dice hasta qué hora puede tomarla: si lee el aviso tarde, ya sabe que se le pasó
   * (lectura 18 del plan del 2e). «Se acabó el tiempo» sigue solo en la app.
   */
  lugarLiberado: (entryId: string, classId: string, c: ClassLabel, expiresAt: Date): Notice => ({
    kind: 'lugar_liberado',
    title: 'Se liberó tu lugar',
    body: `${c.when} con ${c.coach}. Tienes hasta las ${timeLabel(studioTime(expiresAt))} para tomarlo.`,
    href: `/clase/${classId}`,
    dedupeKey: `liberado:${entryId}`,
  }),
```

En `src/lib/booking/offers.ts`, dentro de `offerFreePlaces`, pasarle la hora:

```ts
    await notifyStudent(tx, next.studentId, notices.lugarLiberado(next.id, cls.id, await classLabel(tx, cls), expiresAt));
```

La hora sola basta, sin el día: el aviso sale en cuanto se ofrece el lugar y la oferta dura de 5 a 240 minutos, así que la hora límite siempre cae en las horas que siguen.

Run: `P test tests/booking-waitlist.test.ts tests/booking-clock.test.ts tests/avisos-canales.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores (`lugarLiberado` solo se llama en `offers.ts`).

- [ ] **Step 6: Commit.**

```bash
git add src/lib/booking/notices.ts src/lib/booking/offers.ts tests/booking-waitlist.test.ts
git commit -m "Avisos: «Se liberó tu lugar» dice hasta qué hora puede tomarlo"
```

---

### Task 8: Hasta cuándo sirve un aviso

Lectura 4. Lee la reserva o la fila de espera del aviso por su clave (las arma `src/lib/booking/notices.ts`: `recordatorio:<reserva>`, `reserva:<reserva>`, `cambio:<reserva>:<hora>`, `cancelada:<reserva>`, `liberado:<fila>`, `tiempo:<fila>`).

**Files:**
- Create: `src/lib/avisos/vigencia.ts`
- Test: `tests/avisos-vigencia.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-vigencia.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { MAX_AGE_MS, deliverableUntil } from '@/lib/avisos/vigencia';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let studio: Studio;
let sofia: string;
const NOW = at('2026-11-23', '10:00');
const aviso = (kind: string, dedupeKey: string, createdAt = NOW) => ({ kind, dedupeKey, createdAt });

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('el recordatorio', () => {
  it('sirve hasta que empieza la clase, si la reserva sigue en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), at('2026-11-23', '15:00'))).toEqual(at('2026-11-23', '18:00'));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), at('2026-11-23', '18:00'))).toBeNull();
  });

  it('ya no sirve si canceló o si el estudio canceló la clase', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), NOW)).toBeNull();
    await db.update(classSession).set({ status: 'programada' }).where(eq(classSession.id, cls));
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), NOW)).toBeNull();
  });
});

describe('la reserva hecha, cambiada o cancelada por el estudio', () => {
  it('la hecha o cambiada ya no sirve si la reserva no sigue en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('reserva_cambiada', `cambio:${bookingId}:123`), NOW)).toBeNull();
    // «El estudio canceló tu clase» sí sale con la clase cancelada: es justo lo que avisa.
    await db.update(booking).set({ status: 'reservada' }).where(eq(booking.id, bookingId));
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('clase_cancelada', `cancelada:${bookingId}`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
  });

  it('sirve hasta la clase o 24 horas, lo que pase antes', async () => {
    const lejos = await makeClass(db, studio, '2026-11-27', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW);
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
    expect(await deliverableUntil(db, aviso('reserva_cambiada', `cambio:${bookingId}:123`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    expect(await deliverableUntil(db, aviso('clase_cancelada', `cancelada:${r.bookingId}`), NOW)).toEqual(at('2026-11-23', '18:50'));
  });
});

describe('la lista de espera', () => {
  it('«Se liberó tu lugar» sirve mientras la oferta siga en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const vence = at('2026-11-23', '10:30');
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toEqual(vence);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toBeNull();
  });

  it('«Se acabó el tiempo» sirve hasta la clase', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, aviso('tiempo_acabado', `tiempo:${entryId}`), NOW)).toEqual(at('2026-11-23', '18:00'));
  });
});

describe('los demás', () => {
  it('sirven 24 horas desde que entraron a la bandeja', async () => {
    const created = at('2026-11-22', '12:00');
    expect(await deliverableUntil(db, aviso('paquete_vence', 'vence:x:2026-11-28', created), NOW)).toEqual(new Date(created.getTime() + MAX_AGE_MS));
    expect(await deliverableUntil(db, aviso('pausa_aceptada', 'pausa:x', created), at('2026-11-23', '12:00'))).toBeNull();
  });

  it('una clave sin la reserva o la fila que nombra ya no sirve', async () => {
    expect(await deliverableUntil(db, aviso('recordatorio', 'recordatorio:no-es-un-id'), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_liberado', 'liberado:00000000-0000-4000-8000-000000000000'), NOW)).toBeNull();
  });
});
```

Run: `P test tests/avisos-vigencia.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/vigencia'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/vigencia.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { isUuid } from '@/lib/validation';

/** Lo más que espera un aviso para salir: si el servidor estuvo caído, al volver no llegan avisos viejos (lectura 4). */
export const MAX_AGE_MS = 24 * 60 * 60_000;

type Notice = { kind: string; dedupeKey: string; createdAt: Date };

const earliest = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

async function bookingClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ status: booking.status, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, classStatus: classSession.status })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(booking.id, id));
  return row ?? null;
}

async function entryClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ status: waitlistEntry.status, offerExpiresAt: waitlistEntry.offerExpiresAt, startsAt: classSession.startsAt, classStatus: classSession.status })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(eq(waitlistEntry.id, id));
  return row ?? null;
}

/**
 * Hasta cuándo sirve mandar el aviso por correo o al celular. null: ya no sirve y no sale (queda «vencido»).
 * La clave la arma src/lib/booking/notices.ts: el id de la reserva o de la fila de espera va después de los dos puntos.
 */
export async function deliverableUntil(db: DbOrTx, n: Notice, now: Date): Promise<Date | null> {
  const ref = n.dedupeKey.split(':')[1];
  const maxAge = new Date(n.createdAt.getTime() + MAX_AGE_MS);
  let until: Date | null = maxAge;
  switch (n.kind) {
    case 'recordatorio': {
      const b = await bookingClass(db, ref);
      until = b && b.status === 'reservada' && b.classStatus === 'programada' ? b.startsAt : null;
      break;
    }
    case 'reserva_hecha':
    case 'reserva_cambiada': {
      // «Reserva confirmada» de una reserva que ya canceló confunde: solo si sigue en pie.
      const b = await bookingClass(db, ref);
      until = b && b.status === 'reservada' && b.classStatus === 'programada' ? earliest(b.startsAt, maxAge) : null;
      break;
    }
    case 'clase_cancelada': {
      // Hasta el final de la clase: el estudio puede cancelarla ya empezada (decisión del usuario, 2026-12-02).
      const b = await bookingClass(db, ref);
      until = b ? earliest(new Date(b.startsAt.getTime() + b.durationMinutes * 60_000), maxAge) : null;
      break;
    }
    case 'lugar_liberado': {
      const e = await entryClass(db, ref);
      until = e && e.status === 'ofrecida' && e.offerExpiresAt ? e.offerExpiresAt : null;
      break;
    }
    case 'tiempo_acabado': {
      const e = await entryClass(db, ref);
      until = e && e.classStatus === 'programada' ? earliest(e.startsAt, maxAge) : null;
      break;
    }
  }
  return until && until.getTime() > now.getTime() ? until : null;
}
```

Nota sobre «la reserva hecha» del test: la clase del 23 a las 18:00 cae antes de las 24 horas, por eso «cancelada» da la hora de la clase; la del 27 cae después, por eso da las 24 horas.

Run: `P test tests/avisos-vigencia.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/vigencia.ts tests/avisos-vigencia.test.ts
git commit -m "Avisos: no se manda lo que ya no sirve (reserva que ya no está en pie, oferta tomada, más de 24 horas)"
```

---

### Task 9: Mandar lo pendiente

El corazón del paquete: toma lo pendiente sin chocar con otra vuelta, decide, revisa que sirva, manda (primero al celular, después el correo si toca) y anota cómo salió. Lecturas 2, 3, 4, 12, 14, 15 y 18.

**Files:**
- Create: `src/lib/avisos/entrega.ts`
- Test: `tests/avisos-entrega.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-entrega.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, pushSubscription, student, studentNotification, studentSession, waitlistEntry } from '@/db/schema';
import { savePushDevice } from '@/lib/avisos/aparatos';
import { CLAIM_STALE_MS, RUN_BUDGET_MS, deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import { savePrefs } from '@/lib/avisos/preferencias';
import type { PushSender } from '@/lib/avisos/push';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { classLabel, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import type { EmailMessage } from '@/lib/email/drivers';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

vi.mock('server-only', () => ({}));

let db: Db;
let studio: Studio;
let sofia: string;
let emails: EmailMessage[];
let pushes: { endpoint: string; payload: Record<string, unknown>; ttl: number; urgency: string }[];
let pushResult: Awaited<ReturnType<PushSender>>;
const BOOKED = at('2026-11-23', '09:00');
const NOON = at('2026-11-23', '12:00');
/** Pasados los 10 minutos: otra vuelta ya puede retomar lo que quedó tomado. */
const LATER = new Date(NOON.getTime() + CLAIM_STALE_MS + 1000);

const deps = (over: Partial<DeliveryDeps> = {}): DeliveryDeps => ({
  sendEmail: async (m) => {
    emails.push(m);
  },
  push: async (to, msg) => {
    pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
    return pushResult;
  },
  origin: 'https://reservas.lumapilates.mx',
  assetsBase: 'https://app.lumapilates.mx/correo',
  ...over,
});

const row = async (id: string) => (await db.select().from(studentNotification).where(eq(studentNotification.id, id)))[0];
const byKind = async (kind: string) => (await db.select().from(studentNotification).where(eq(studentNotification.kind, kind)))[0];
const classRow = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];

async function withDevice(studentId: string, endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: studentId, expiresAt: at('2026-12-31', '00:00') });
  await savePushDevice(db, { studentId, sessionId: sid, raw: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: BOOKED });
}

/** Reserva la clase de hoy a las 6 PM (deja «Reserva confirmada» en la bandeja) y le pone su recordatorio. */
async function reservaConRecordatorio() {
  const cls = await makeClass(db, studio, '2026-11-23', '18:00');
  const { bookingId, reformerNumber } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
  await notifyStudent(db, sofia, notices.recordatorio(bookingId, await classLabel(db, await classRow(cls)), reformerNumber, '2026-11-23', '2026-11-23'));
  return { cls, bookingId };
}

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, BOOKED);
  emails = [];
  pushes = [];
  pushResult = 'ok';
});

describe('por correo y por la app, según la tabla (lectura 18)', () => {
  it('la reserva hecha solo queda en la campana', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    const n = await byKind('reserva_hecha');
    expect(n).toMatchObject({ emailResult: 'no_aplica', pushResult: 'no_aplica', deliveredAt: NOON });
    expect(emails.map((e) => e.subject)).not.toContain('Reserva confirmada');
  });

  it('sin aparato, el recordatorio sale por correo, a su correo y con su botón a Mis clases', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'enviado', pushResult: 'sin_aparato' });
    const correo = emails.find((e) => e.subject === 'Tu clase es hoy')!;
    expect(correo.to).toBe((await db.select().from(student).where(eq(student.id, sofia)))[0].email);
    expect(correo.html).toContain('href="https://reservas.lumapilates.mx/mis-clases"');
  });

  it('si le llegó al celular, el recordatorio no sale por correo; el push vive hasta la clase', async () => {
    await withDevice(sofia);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_hizo_falta', pushResult: 'enviado' });
    expect(emails).toHaveLength(0);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ ttl: 6 * 3600, urgency: 'normal', payload: { title: 'Tu clase es hoy', href: '/mis-clases' } });
    // Lleva cuántos no ha visto: el de la reserva y el recordatorio.
    expect(pushes[0].payload.unread).toBe(2);
    expect((await db.select().from(pushSubscription))[0].lastSentAt).toEqual(NOON);
  });

  it('la pausa (como la clase cancelada) sale por correo aunque le llegue al celular', async () => {
    await withDevice(sofia);
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    await deliverPending(db, NOON, deps());
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado' });
    expect(emails).toHaveLength(1);
    expect(pushes).toHaveLength(1);
  });

  it('la meta solo queda en la campana', async () => {
    await notifyStudent(db, sofia, notices.meta(1, 10));
    await deliverPending(db, NOON, deps());
    expect(await byKind('meta')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'no_aplica' });
    expect(emails).toHaveLength(0);
  });
});

describe('sin horas de silencio (lectura 3)', () => {
  it('el recordatorio de la clase de 8:00 sale cuando toca, aunque sea de madrugada', async () => {
    const cls = await makeClass(db, studio, '2026-11-24', '08:00');
    const { bookingId, reformerNumber } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-23', '22:50'));
    await notifyStudent(db, sofia, notices.recordatorio(bookingId, await classLabel(db, await classRow(cls)), reformerNumber, '2026-11-24', '2026-11-23'));
    await deliverPending(db, at('2026-11-24', '05:00'), deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'enviado', deliveredAt: at('2026-11-24', '05:00') });
  });
});

describe('los interruptores', () => {
  it('con el correo apagado no sale ningún correo de avisos', async () => {
    await savePrefs(db, sofia, { email: false }, BOOKED);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(0);
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'apagado', pushResult: 'sin_aparato' });
  });

  it('con «En la app» apagado, el recordatorio sale por correo', async () => {
    await withDevice(sofia);
    await savePrefs(db, sofia, { app: false }, BOOKED);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'enviado', pushResult: 'apagado' });
    expect(pushes).toHaveLength(0);
  });

  it('con el recordatorio apagado no sale por ningún lado, pero sí queda en la campana', async () => {
    await withDevice(sofia);
    await savePrefs(db, sofia, { recordatorio: false }, BOOKED);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'apagado', pushResult: 'apagado', readAt: null });
    expect(pushes).toHaveLength(0);
  });
});

describe('los aparatos', () => {
  it('sin aparato: sin_aparato; sin llaves en el servidor, igual', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    await withDevice(sofia);
    await deliverPending(db, NOON, deps({ push: null }));
    expect((await byKind('pausa_no_aceptada')).pushResult).toBe('sin_aparato');
  });

  it('el que ya no existe se da de baja', async () => {
    await withDevice(sofia);
    pushResult = 'gone';
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('si el push falla, sale el correo de respaldo', async () => {
    await withDevice(sofia);
    pushResult = 'error';
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'enviado', pushResult: 'fallo' });
  });

  it('se manda a cada aparato con sesión vigente', async () => {
    await withDevice(sofia, 'https://fcm.googleapis.com/fcm/send/uno');
    await withDevice(sofia, 'https://web.push.apple.com/dos');
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(pushes.map((p) => p.endpoint).sort()).toEqual(['https://fcm.googleapis.com/fcm/send/uno', 'https://web.push.apple.com/dos']);
  });

  it('al cerrar sesión, ese aparato ya no recibe nada (lectura 5)', async () => {
    await withDevice(sofia);
    // Cerrar sesión borra la sesión; el aparato se va con ella (borrado en cascada).
    await db.delete(studentSession).where(eq(studentSession.userId, sofia));
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    expect(pushes).toHaveLength(0);
  });

  it('un aviso de Ana nunca llega al aparato de Sofía', async () => {
    await withDevice(sofia);
    const ana = await makeStudent(db, 'Ana');
    await notifyStudent(db, ana, notices.pausaNoAceptada(randomUUID()));
    await deliverPending(db, NOON, deps());
    expect((await byKind('pausa_no_aceptada')).pushResult).toBe('sin_aparato');
    expect(pushes).toHaveLength(0);
  });
});

describe('lo que ya no sirve (lectura 4)', () => {
  it('si canceló, el recordatorio no sale', async () => {
    const { bookingId } = await reservaConRecordatorio();
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId }, at('2026-11-23', '10:00'));
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'vencido', pushResult: 'vencido' });
    expect(emails).toHaveLength(0);
  });

  it('un aviso de más de 24 horas queda vencido y no sale', async () => {
    await withDevice(sofia);
    // Directo a la base: notifyStudent toma la hora de la base, y aquí hace falta una vieja.
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'pausa_no_aceptada', title: 'No se pudo pausar tu paquete', href: '/mis-clases', dedupeKey: 'pausa:viejo', createdAt: at('2026-11-22', '11:00') });
    await deliverPending(db, NOON, deps());
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: 'vencido', pushResult: 'vencido' });
    expect(emails).toHaveLength(0);
    expect(pushes).toHaveLength(0);
  });

  it('«Se liberó tu lugar» que ya tomó queda vencido', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}` });
    await withDevice(sofia);
    await deliverPending(db, NOON, deps());
    expect(await byKind('lugar_liberado')).toMatchObject({ emailResult: 'vencido', pushResult: 'vencido' });
    expect(pushes).toHaveLength(0);
  });
});

describe('lo que no se repite (lectura 15)', () => {
  it('una segunda vuelta no repite nada', async () => {
    await reservaConRecordatorio();
    expect(await deliverPending(db, NOON, deps())).toBe(2);
    expect(await deliverPending(db, NOON, deps())).toBe(0);
    // Solo el recordatorio va por correo (no tiene aparato); la reserva queda en la campana.
    expect(emails).toHaveLength(1);
  });

  it('un aviso tomado por otra vuelta no se toca hasta 10 minutos después', async () => {
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    const n = await byKind('pausa_no_aceptada');
    await db.update(studentNotification).set({ claimedAt: NOON }).where(eq(studentNotification.id, n.id));
    expect(await deliverPending(db, new Date(NOON.getTime() + CLAIM_STALE_MS - 1000), deps())).toBe(0);
    expect(await deliverPending(db, new Date(NOON.getTime() + CLAIM_STALE_MS + 1000), deps())).toBe(1);
  });

  it('si algo truena a la mitad, la vuelta de 10 minutos después lo manda completo, una sola vez', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia);
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    // El push truena (por ejemplo, la base al leer los aparatos): no salió nada.
    await deliverPending(db, NOON, deps({ push: async () => { throw new Error('se cayó la base'); } }));
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: null, pushResult: null, deliveredAt: null });
    await deliverPending(db, LATER, deps());
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado', deliveredAt: LATER });
    expect(emails).toHaveLength(1);
    expect(pushes).toHaveLength(1);
    log.mockRestore();
  });

  it('al retomar un aviso que quedó a medias, lo que ya salió no sale otra vez', async () => {
    await withDevice(sofia);
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    await reservaConRecordatorio();
    // Así los dejó una vuelta que se cayó: el push ya había salido.
    await db.update(studentNotification).set({ claimedAt: NOON, pushResult: 'enviado' });
    await deliverPending(db, LATER, deps());
    expect(pushes).toHaveLength(0);
    // La pausa va siempre por correo; el recordatorio era de respaldo y ya le había llegado.
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado' });
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_hizo_falta', pushResult: 'enviado' });
    expect(emails.map((e) => e.subject)).toEqual(['No se pudo pausar tu paquete']);
  });

  it('una vuelta lenta para a los 4 minutos y suelta lo que no tocó', async () => {
    for (let i = 0; i < 3; i++) await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    // El reloj de verdad de la vuelta: cada correo «tarda» los 4 minutos completos.
    let t = 0;
    const lenta = deps({
      clock: () => t,
      sendEmail: async (m) => {
        emails.push(m);
        t += RUN_BUDGET_MS;
      },
    });
    expect(await deliverPending(db, NOON, lenta)).toBe(1);
    const rows = await db.select().from(studentNotification);
    expect(rows.filter((r) => r.deliveredAt)).toHaveLength(1);
    expect(rows.filter((r) => !r.deliveredAt).every((r) => r.claimedAt === null)).toBe(true);
    // La siguiente vuelta los toma en seguida, sin esperar los 10 minutos.
    expect(await deliverPending(db, NOON, deps())).toBe(2);
    expect(emails).toHaveLength(3);
  });

  it('si otra vuelta ya lo retomó, la vieja no pisa lo que anota la nueva', async () => {
    await notifyStudent(db, sofia, notices.pausaNoAceptada(randomUUID()));
    // Mientras esta vuelta manda el correo, otra retoma el aviso.
    const retomada = deps({
      sendEmail: async (m) => {
        emails.push(m);
        await db.update(studentNotification).set({ claimedAt: LATER });
      },
    });
    expect(await deliverPending(db, NOON, retomada)).toBe(0);
    // El push (sin aparato) se anotó antes de que la otra lo retomara; lo demás ya no.
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ claimedAt: LATER, deliveredAt: null, emailResult: null, pushResult: 'sin_aparato' });
  });
});

describe('lo demás', () => {
  it('a una cuenta desactivada no se le manda nada', async () => {
    await reservaConRecordatorio();
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(0);
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'apagado', pushResult: 'apagado' });
  });

  it('si el correo falla queda como fallo y no se reintenta; al registro no va su correo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await reservaConRecordatorio();
    const email = (await db.select().from(student).where(eq(student.id, sofia)))[0].email;
    await deliverPending(db, NOON, deps({ sendEmail: async () => { throw new Error(`Resend no aceptó ${email}`); } }));
    expect((await byKind('recordatorio')).emailResult).toBe('fallo');
    expect(log.mock.calls.flat().join(' ')).not.toContain(email);
    log.mockRestore();
  });

  it('el aviso queda leído o no como estaba: mandar no lo marca', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await row((await byKind('reserva_hecha')).id)).readAt).toBeNull();
  });
});
```

Notas de la prueba:
- Todas las horas de la prueba (`NOON`, `LATER`) son anteriores a la de la base, que es la real: los avisos que deja `notifyStudent` sirven 24 horas desde que entraron, así que salen. Por eso el de más de 24 horas se inserta directo con `createdAt` viejo.
- «Si algo truena a la mitad» usa un `push` que lanza (el de verdad, `webPushSender`, nunca lanza): es la forma de simular que la base falla. «Quedó a medias» deja el estado a mano, como lo dejaría una vuelta que se cayó después de mandar el push.

Run: `P test tests/avisos-entrega.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/entrega'».

- [ ] **Step 2: Implementar.** Crear `src/lib/avisos/entrega.ts`:

```ts
import { and, asc, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { errorSummary } from '@/lib/alumna/safe-log';
import type { EmailMessage } from '@/lib/email/drivers';
import { loadEmailFooter, type EmailFooter } from '@/lib/email/footer';
import { noticeEmail } from '@/lib/email/templates';
import { devicesFor, forgetEndpoint, markSent } from './aparatos';
import { unreadCount } from './bandeja';
import { channelsFor, noticeButton, pushMessage, type Decision, type EmailResult, type NoticeResult, type PushResult } from './canales';
import type { PushSender } from './push';
import { getPrefs } from './preferencias';
import { deliverableUntil } from './vigencia';

export type DeliveryDeps = {
  sendEmail: (m: EmailMessage) => Promise<void>;
  /** null: el servidor no tiene llaves VAPID; no se manda push. */
  push: PushSender | null;
  /** La dirección de la app de la alumna ("https://reservas.lumapilates.mx"): a dónde llevan los botones. */
  origin: string;
  /** Los logos de los correos. */
  assetsBase: string;
  /** Pausa entre un correo y el siguiente (lectura 12). */
  emailGapMs?: number;
  /** Lo más que trabaja una vuelta (lectura 15). Por omisión, RUN_BUDGET_MS. */
  budgetMs?: number;
  /** El reloj de verdad, en milisegundos, para medir la vuelta (las pruebas lo cambian). `now` es otra cosa: la hora de los avisos. */
  clock?: () => number;
};

/** Cuántos avisos toma cada vuelta. */
export const BATCH = 50;
/** Un aviso tomado por una vuelta que no terminó (se cayó el proceso) se vuelve a tomar pasado este tiempo. */
export const CLAIM_STALE_MS = 10 * 60_000;
/** Lo más que trabaja una vuelta: muy por debajo de CLAIM_STALE_MS, para que otra nunca retome lo que esta todavía manda. */
export const RUN_BUDGET_MS = 4 * 60_000;

type NoticeRow = typeof studentNotification.$inferSelect;
type Outcome = { email: EmailResult; push: PushResult };
type Run = { db: Db; now: Date; deps: DeliveryDeps; footer: EmailFooter; emailsSent: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lo que no salió porque ya no servía: lo que se iba a mandar queda «vencido»; lo apagado o lo que no aplica, igual. */
const expired = (d: Decision): NoticeResult => (d === 'enviar' ? 'vencido' : d);
/** Con la cuenta desactivada no sale nada: lo que se iba a mandar queda «apagado». */
const off = (d: Decision): NoticeResult => (d === 'enviar' ? 'apagado' : d);
/** Solo si la toma sigue siendo de esta vuelta: si otra ya lo retomó (pasaron 10 minutos), no se pisa lo suyo. */
const ours = (run: Run, n: NoticeRow) => and(eq(studentNotification.id, n.id), eq(studentNotification.claimedAt, run.now));

/**
 * Toma los avisos pendientes para esta vuelta, en una sola sentencia: `FOR UPDATE SKIP LOCKED` hace que dos vueltas
 * a la vez (dos procesos, o el ciclo y el empujón) nunca tomen el mismo. Sin horas de silencio (lectura 3).
 */
async function claim(db: Db, now: Date): Promise<NoticeRow[]> {
  const n = studentNotification;
  const pick = db
    .select({ id: n.id })
    .from(n)
    .where(and(isNull(n.deliveredAt), or(isNull(n.claimedAt), lt(n.claimedAt, new Date(now.getTime() - CLAIM_STALE_MS)))))
    .orderBy(asc(n.createdAt))
    .limit(BATCH)
    .for('update', { skipLocked: true });
  const rows = await db.update(n).set({ claimedAt: now }).where(inArray(n.id, pick)).returning();
  return rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

async function sendByEmail(run: Run, to: string, n: NoticeRow): Promise<EmailResult> {
  try {
    if (run.emailsSent > 0 && run.deps.emailGapMs) await sleep(run.deps.emailGapMs);
    run.emailsSent++;
    await run.deps.sendEmail({
      to,
      ...noticeEmail({ title: n.title, body: n.body, url: `${run.deps.origin}${n.href}`, button: noticeButton(n.href), footer: run.footer, assetsBase: run.deps.assetsBase }),
    });
    return 'enviado';
  } catch (err) {
    // El error del proveedor puede traer el correo de la alumna: solo el tipo.
    console.error('[avisos] no salió un correo de aviso:', errorSummary(err));
    return 'fallo';
  }
}

async function sendByPush(run: Run, n: NoticeRow, until: Date): Promise<PushResult> {
  if (!run.deps.push) return 'sin_aparato';
  const devices = await devicesFor(run.db, n.studentId, run.now);
  if (devices.length === 0) return 'sin_aparato';
  const msg = pushMessage(n, until, run.now, await unreadCount(run.db, n.studentId));
  let sent = false;
  let failed = false;
  for (const d of devices) {
    const r = await run.deps.push(d, msg);
    if (r === 'ok') {
      sent = true;
      await markSent(run.db, d.id, run.now);
    } else if (r === 'gone') {
      await forgetEndpoint(run.db, d.endpoint);
    } else {
      failed = true;
    }
  }
  return sent ? 'enviado' : failed ? 'fallo' : 'sin_aparato';
}

/**
 * Un aviso: por dónde toca, si todavía sirve, y mandarlo. Primero al celular; después el correo, que si es de respaldo
 * solo sale cuando no le llegó al celular (lectura 18). Si el aviso se retoma (lectura 15), el canal que ya tiene
 * resultado no se vuelve a mandar: el push anota el suyo en cuanto termina.
 */
async function deliverOne(run: Run, n: NoticeRow): Promise<Outcome> {
  const had = { email: n.emailResult as EmailResult | null, push: n.pushResult as PushResult | null };
  const [s] = await run.db.select({ email: student.email, active: student.active }).from(student).where(eq(student.id, n.studentId));
  const plan = channelsFor(n.kind, await getPrefs(run.db, n.studentId));
  if (!s?.active) return { email: had.email ?? off(plan.email), push: had.push ?? off(plan.push) };
  if (plan.email !== 'enviar' && plan.push !== 'enviar') return { email: had.email ?? plan.email, push: had.push ?? plan.push };
  const until = await deliverableUntil(run.db, n, run.now);
  if (!until) return { email: had.email ?? expired(plan.email), push: had.push ?? expired(plan.push) };
  let push = had.push;
  if (!push) {
    push = plan.push === 'enviar' ? await sendByPush(run, n, until) : plan.push;
    await run.db.update(studentNotification).set({ pushResult: push }).where(ours(run, n));
  }
  let email = had.email;
  if (!email) {
    const needed = plan.email === 'enviar' && !(plan.backup && push === 'enviado');
    email = needed ? await sendByEmail(run, s.email, n) : plan.email === 'enviar' ? 'no_hizo_falta' : plan.email;
  }
  return { email, push };
}

/**
 * Una vuelta de envíos: manda lo pendiente de la bandeja por correo y por la app (spec, sección 7) y anota cómo salió.
 * Devuelve cuántos avisos terminó. Si algo truena a la mitad de uno, ese queda tomado y otra vuelta lo retoma a los
 * 10 minutos, sin repetir lo que ya salió (lectura 15). Pasados RUN_BUDGET_MS no empieza otro: suelta lo que no tocó.
 * Nunca lanza por un aviso: solo si falla tomar los pendientes.
 */
export async function deliverPending(db: Db, now: Date, deps: DeliveryDeps): Promise<number> {
  const claimed = await claim(db, now);
  if (claimed.length === 0) return 0;
  const clock = deps.clock ?? Date.now;
  const started = clock();
  const budget = deps.budgetMs ?? RUN_BUDGET_MS;
  const run: Run = { db, now, deps, footer: await loadEmailFooter(db), emailsSent: 0 };
  let done = 0;
  for (const [i, n] of claimed.entries()) {
    if (clock() - started >= budget) {
      // Lo que no alcanzó a tocar: libre para la siguiente vuelta, sin esperar los 10 minutos.
      const left = claimed.slice(i).map((x) => x.id);
      await db
        .update(studentNotification)
        .set({ claimedAt: null })
        .where(and(inArray(studentNotification.id, left), eq(studentNotification.claimedAt, now)));
      break;
    }
    try {
      const r = await deliverOne(run, n);
      const saved = await db
        .update(studentNotification)
        .set({ deliveredAt: now, emailResult: r.email, pushResult: r.push })
        .where(ours(run, n))
        .returning({ id: studentNotification.id });
      if (saved.length > 0) done++;
    } catch (err) {
      console.error('[avisos] no se pudo terminar un aviso; otra vuelta lo retoma en 10 minutos:', errorSummary(err));
    }
  }
  return done;
}
```

`ours` compara `claimed_at` con la hora de esta vuelta: la escribió `claim` con ese mismo valor. Si dos vueltas tienen la misma hora (la prueba de la tarea 11), no importa: cada aviso lo tomó una sola.

Run: `P test tests/avisos-entrega.test.ts`
Expected: PASS.

Si PGlite rechaza la sentencia de `claim` (el `update … where id in (select … for update skip locked)`), correr esa prueba con `P test:pg` no ayuda: PGlite habla el mismo SQL que Postgres 17. Revisar el SQL con `.toSQL()` del `pick`: `for update skip locked` debe ir al final del `select`, después del `limit`.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/avisos/entrega.ts tests/avisos-entrega.test.ts
git commit -m "Avisos: mandar lo pendiente al celular y, si toca, por correo, una sola vez, sin repetir lo que ya salió y sin avisos vencidos"
```

---

### Task 10: El ciclo, el empujón y el arranque

Lectura 1.

**Files:**
- Create: `src/lib/avisos/empujon.ts`, `src/lib/avisos/ciclo.ts`
- Modify: `src/lib/booking/core.ts` (`notifyStudent`), `src/instrumentation.ts`, `src/lib/env-check.ts`, `tests/env-check.test.ts`
- Test: `tests/avisos-ciclo.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/avisos-ciclo.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { notices } from '@/lib/booking/notices';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const deliver = vi.hoisted(() => vi.fn(async () => 0));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/avisos/entrega', () => ({ deliverPending: deliver, BATCH: 50 }));

const { KICK_DELAY_MS, startDeliveryLoop, stopDeliveryLoop } = await import('@/lib/avisos/ciclo');
const { kickDelivery, setDeliveryKick } = await import('@/lib/avisos/empujon');
const { notifyStudent } = await import('@/lib/booking/core');

const deps = { sendEmail: async () => undefined, push: null, origin: 'x', assetsBase: 'y' };

beforeEach(() => {
  deliver.mockClear();
});
afterEach(() => {
  stopDeliveryLoop();
  vi.useRealTimers();
});

describe('el ciclo de envíos', () => {
  it('arranca una sola vez por proceso y da una vuelta al arrancar', async () => {
    vi.useFakeTimers();
    const db = {} as Db;
    expect(startDeliveryLoop(() => db, () => deps)).toBe(true);
    expect(startDeliveryLoop(() => db, () => deps)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('el empujón da una vuelta a los pocos segundos; varios juntos, una sola', async () => {
    vi.useFakeTimers();
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    deliver.mockClear();
    kickDelivery();
    kickDelivery();
    kickDelivery();
    await vi.advanceTimersByTimeAsync(KICK_DELAY_MS);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('si una vuelta llena su tanda, da otra en seguida', async () => {
    vi.useFakeTimers();
    deliver.mockResolvedValueOnce(50).mockResolvedValueOnce(3);
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('si una vuelta falla, solo se anota', async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    deliver.mockRejectedValueOnce(new Error('sin base'));
    expect(startDeliveryLoop(() => ({}) as Db, () => deps)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('sin ciclo, el empujón no hace nada', () => {
    expect(() => kickDelivery()).not.toThrow();
  });
});

describe('notifyStudent da el empujón', () => {
  it('solo cuando el aviso entra a la bandeja (no si ya estaba)', async () => {
    const db = await createTestDb();
    const sofia = await makeStudent(db);
    const kick = vi.fn();
    setDeliveryKick(kick);
    try {
      await notifyStudent(db, sofia, notices.meta(1, 10));
      await notifyStudent(db, sofia, notices.meta(1, 10));
      expect(kick).toHaveBeenCalledTimes(1);
    } finally {
      setDeliveryKick(undefined);
    }
  });
});
```

Run: `P test tests/avisos-ciclo.test.ts`
Expected: FAIL con «Cannot find module '@/lib/avisos/ciclo'».

- [ ] **Step 2: El empujón.** Crear `src/lib/avisos/empujon.ts`:

```ts
/*
 * El empujón (lectura 1): al dejar un aviso en la bandeja, que el ciclo de envíos corra en unos segundos en vez de
 * esperar al minuto. Sin ciclo (pruebas, scripts) no hace nada. No importa nada: así src/lib/booking/core.ts lo
 * usa sin ciclos de importación. Vive en globalThis, como el reloj.
 */
const g = globalThis as unknown as { __lumaAvisosEmpujon?: () => void };

export function setDeliveryKick(fn: (() => void) | undefined): void {
  g.__lumaAvisosEmpujon = fn;
}

export function kickDelivery(): void {
  g.__lumaAvisosEmpujon?.();
}
```

En `src/lib/booking/core.ts`, agregar el import:

```ts
import { kickDelivery } from '@/lib/avisos/empujon';
```

y en `notifyStudent`, reemplazar `return rows.length > 0;` por:

```ts
  if (rows.length === 0) return false;
  // Puede ir dentro de una transacción todavía abierta: el empujón espera unos segundos, y si no alcanzó a verla,
  // la toma la vuelta del minuto.
  kickDelivery();
  return true;
```

- [ ] **Step 3: El ciclo.** Crear `src/lib/avisos/ciclo.ts` (sin `server-only`, por la misma razón que `push.ts`):

```ts
import type { Db } from '@/db';
import { alumnaOrigin } from '@/lib/alumna/host';
import { errorSummary } from '@/lib/alumna/safe-log';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { setDeliveryKick } from './empujon';
import { BATCH, deliverPending, type DeliveryDeps } from './entrega';
import { webPushSender } from './push';
import { vapidFromEnv } from './vapid';

const MIN = 60_000;
/** Cuánto espera el empujón: lo justo para que la transacción que dejó el aviso termine. */
export const KICK_DELAY_MS = 2_000;
/** Resend acepta 2 correos por segundo y los comparte con los códigos para entrar: uno por segundo les deja lugar (lectura 12). */
const EMAIL_GAP_MS = 1_000;

/** Lo que necesita una vuelta, de las variables de entorno. */
export function deliveryDepsFromEnv(env: Record<string, string | undefined> = process.env): DeliveryDeps {
  const vapid = vapidFromEnv(env);
  return { sendEmail, push: vapid ? webPushSender(vapid) : null, origin: alumnaOrigin(env), assetsBase: emailAssetsBase(env), emailGapMs: EMAIL_GAP_MS };
}

const g = globalThis as unknown as { __lumaAvisosCiclo?: ReturnType<typeof setInterval> };

/**
 * En el servidor: una vuelta al arrancar, cada minuto y a los 2 segundos de cada empujón. Nunca lanza.
 * Si toca una vuelta mientras otra corre, se da al terminar esa. Una sola vez por proceso: false si ya estaba.
 */
export function startDeliveryLoop(getDb: () => Db, getDeps: () => DeliveryDeps): boolean {
  if (g.__lumaAvisosCiclo) return false;
  let running = false;
  let again = false;
  let kickTimer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    void Promise.resolve()
      .then(() => deliverPending(getDb(), new Date(), getDeps()))
      .then((n) => {
        // Una tanda llena: puede quedar más.
        if (n >= BATCH) again = true;
      })
      .catch((err) => console.error('[avisos] falló una vuelta de envíos:', errorSummary(err)))
      .finally(() => {
        running = false;
        if (again) {
          again = false;
          run();
        }
      });
  };
  const t = setInterval(run, MIN);
  t.unref?.();
  g.__lumaAvisosCiclo = t;
  setDeliveryKick(() => {
    if (kickTimer) return;
    kickTimer = setTimeout(() => {
      kickTimer = undefined;
      run();
    }, KICK_DELAY_MS);
    kickTimer.unref?.();
  });
  run();
  return true;
}

/** Detiene el ciclo del proceso (para las pruebas). */
export function stopDeliveryLoop(): void {
  clearInterval(g.__lumaAvisosCiclo);
  g.__lumaAvisosCiclo = undefined;
  setDeliveryKick(undefined);
}
```

Run: `P test tests/avisos-ciclo.test.ts`
Expected: PASS.

Run: `P test tests/booking-book.test.ts tests/booking-clock.test.ts tests/booking-waitlist.test.ts`
Expected: PASS (el empujón no hace nada sin ciclo).

- [ ] **Step 4: Arrancarlo.** En `src/instrumentation.ts`, dentro del bloque del reloj (`if (process.env.NODE_ENV === 'production' || process.env.RELOJ === '1')`), **después** de su `try`/`catch` y con uno propio: si el reloj no arranca, los avisos sí, y al revés:

```ts
    // Los envíos de avisos por correo y por la app (2e): su propio ciclo, junto al reloj y con su propio try.
    try {
      const { db } = await import('@/db');
      const { deliveryDepsFromEnv, startDeliveryLoop } = await import('@/lib/avisos/ciclo');
      const deps = deliveryDepsFromEnv();
      startDeliveryLoop(() => db, () => deps);
    } catch (err) {
      console.error('[avisos] no se pudieron arrancar los envíos de avisos', err);
    }
```

Va igual que el del reloj (`console.error(mensaje, err)`): lo que puede lanzar aquí son las llaves mal puestas, y su mensaje no trae las llaves.

- [ ] **Step 5: Revisar las llaves al arrancar, la prueba que falla.** En `tests/env-check.test.ts`, agregar al objeto `prod` (es un par de prueba, no el de producción):

```ts
  VAPID_PUBLIC_KEY: 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY',
  VAPID_PRIVATE_KEY: 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0',
```

y al final del `describe`:

```ts
  it('los avisos de la app: las dos llaves o ninguna; en producción, obligatorias', () => {
    expect(() => checkEnv({ ...prod, VAPID_PRIVATE_KEY: undefined })).toThrow('pon las dos o ninguna');
    expect(() => checkEnv({ ...prod, VAPID_PUBLIC_KEY: undefined, VAPID_PRIVATE_KEY: undefined })).toThrow('Faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en producción');
    expect(() => checkEnv({ ...prod, VAPID_PUBLIC_KEY: 'mal' })).toThrow('pnpm avisos:llaves');
    expect(() => checkEnv({ NODE_ENV: 'development' })).not.toThrow();
  });
```

Run: `P test tests/env-check.test.ts`
Expected: FAIL: la última prueba no lanza.

- [ ] **Step 6: Implementar.** En `src/lib/env-check.ts`, agregar el import:

```ts
import { vapidFromEnv } from '@/lib/avisos/vapid';
```

Después de la revisión de Google:

```ts
  // Los avisos de la app: las dos llaves o ninguna, y con su formato (lectura 9 del plan del 2e).
  const vapid = vapidFromEnv(env);
```

Y dentro de `if (env.NODE_ENV === 'production')`, al final:

```ts
    if (!vapid) throw new Error('Faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en producción (los avisos de la app). Genéralas una vez con pnpm avisos:llaves');
```

Run: `P test tests/env-check.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/avisos/empujon.ts src/lib/avisos/ciclo.ts src/lib/booking/core.ts src/instrumentation.ts src/lib/env-check.ts tests/avisos-ciclo.test.ts tests/env-check.test.ts
git commit -m "Avisos: el ciclo de envíos cada minuto, el empujón tras cada aviso y las llaves revisadas al arrancar"
```

---

### Task 11: Dos vueltas a la vez, con Postgres real

**Files:**
- Test: `tests/pg/avisos.pg.test.ts`

- [ ] **Step 1: La prueba.** Crear `tests/pg/avisos.pg.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { studentNotification } from '@/db/schema';
import type { DeliveryDeps } from '@/lib/avisos/entrega';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { makeStudent } from '../helpers/booking';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));
const { deliverPending } = await import('@/lib/avisos/entrega');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;

beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

describe('dos vueltas de envíos a la vez', () => {
  it('cada aviso sale una sola vez', async () => {
    for (let i = 0; i < 8; i++) {
      const s = await makeStudent(ctx.db, `Envío ${i}`);
      await notifyStudent(ctx.db, s, notices.pausaNoAceptada(randomUUID()));
    }
    const sent: string[] = [];
    const deps: DeliveryDeps = {
      // Lento a propósito: así las dos vueltas se enciman de verdad.
      sendEmail: async (m) => {
        await new Promise((r) => setTimeout(r, 25));
        sent.push(m.to);
      },
      push: null,
      origin: 'https://reservas.lumapilates.mx',
      assetsBase: 'https://app.lumapilates.mx/correo',
    };
    const now = new Date('2026-11-23T17:00:00Z');
    const [a, b] = await Promise.all([deliverPending(ctx.db, now, deps), deliverPending(ctx.newDb(), now, deps)]);
    expect(a + b).toBe(8);
    expect(sent).toHaveLength(8);
    expect(new Set(sent).size).toBe(8);
    const rows = await ctx.db.select().from(studentNotification);
    expect(rows.every((r) => r.deliveredAt && r.emailResult === 'enviado')).toBe(true);
  });
});
```

La hora `now` (2026-11-23) es anterior a la de la base (`created_at` es la hora real): «No se pudo pausar» sirve 24 horas desde que entró, así que sale.

Run: `P test:pg tests/pg/avisos.pg.test.ts`
Expected: PASS.

- [ ] **Step 2: Commit.**

```bash
git add tests/pg/avisos.pg.test.ts
git commit -m "Avisos: dos vueltas de envíos a la vez no repiten ningún aviso (Postgres real)"
```

---

### Task 12: Las acciones de servidor

Lo que llaman las pantallas: guardar o quitar el aparato, los interruptores, marcar como leído y la llave pública.

**Files:**
- Modify: `src/lib/alumna/session.ts`, `tests/write-guard.test.ts`
- Create: `src/app/alumna/_acciones/avisos.ts`
- Test: `tests/alumna-avisos-acciones.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/alumna-avisos-acciones.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, studentNotification, studentSession } from '@/db/schema';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean }, sessionId: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' }) }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna, alumnaSessionId: async () => state.sessionId }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/avisos');

let db: Db;
let sofia: string;
const SUB = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  sofia = await makeStudent(db);
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: sofia, expiresAt: new Date(Date.now() + 86_400_000) });
  state.alumna = { id: sofia, profileComplete: true };
  state.sessionId = sid;
});
afterAll(() => {
  g.__lumaDb = undefined;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
});

describe('el aparato', () => {
  it('se guarda con la sesión de la petición, nunca con lo que mande el navegador', async () => {
    expect(await acciones.saveDeviceAction({ ...SUB, studentId: 'otra' })).toEqual({ ok: true, data: undefined });
    const [d] = await db.select().from(pushSubscription);
    expect(d).toMatchObject({ studentId: sofia, sessionId: state.sessionId, device: 'iPhone' });
  });

  it('sin sesión, se lo dice', async () => {
    state.sessionId = null;
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    state.alumna = null;
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
  });

  it('si la sesión se cerró en otra pestaña mientras guardaba, se lo dice; al registro no va el aparato', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Una sesión que ya no está en la base: la llave foránea de push_subscription la rechaza.
    state.sessionId = randomUUID();
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(log.mock.calls.flat().join(' ')).not.toContain(SUB.endpoint);
    log.mockRestore();
  });

  it('una dirección que no es de push: el mensaje amable', async () => {
    expect(await acciones.saveDeviceAction({ ...SUB, endpoint: 'https://malo.mx' })).toEqual({ ok: false, message: 'No pudimos activar los avisos en este aparato.' });
  });

  it('quitarlo', async () => {
    await acciones.saveDeviceAction(SUB);
    expect(await acciones.removeDeviceAction(SUB.endpoint)).toEqual({ ok: true, data: undefined });
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
    expect(await acciones.removeDeviceAction(42)).toEqual({ ok: true, data: undefined });
  });
});

describe('los interruptores y la bandeja', () => {
  it('guardar un interruptor devuelve cómo quedaron todos', async () => {
    expect(await acciones.savePrefsAction({ email: false })).toEqual({ ok: true, data: { email: false, app: true, recordatorio: true, lugar: true, paquete: true } });
  });

  it('marcar como leído, uno y todos', async () => {
    const [a] = await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Uno', href: '/', dedupeKey: 'meta:1' }).returning();
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Dos', href: '/', dedupeKey: 'meta:10' });
    expect(await acciones.markNoticeReadAction(a.id)).toEqual({ ok: true, data: undefined });
    expect(await acciones.markAllNoticesReadAction()).toEqual({ ok: true, data: 1 });
  });
});

describe('la llave pública', () => {
  it('null sin llaves; la pública si están', async () => {
    expect(await acciones.pushKeyAction()).toBeNull();
    process.env.VAPID_PUBLIC_KEY = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
    process.env.VAPID_PRIVATE_KEY = 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0';
    expect(await acciones.pushKeyAction()).toBe(process.env.VAPID_PUBLIC_KEY);
  });
});
```

Run: `P test tests/alumna-avisos-acciones.test.ts`
Expected: FAIL con «Cannot find module '@/app/alumna/_acciones/avisos'».

- [ ] **Step 2: El id de la sesión.** En `src/lib/alumna/session.ts`, agregar al final:

```ts
/**
 * El id de la sesión de esta petición, sin renovarla. Lo usa el aparato de avisos (push_subscription): va ligado a la
 * sesión y se borra con ella al cerrar sesión (lectura 5 del plan del 2e). null si no hay sesión.
 */
export async function alumnaSessionId(): Promise<string | null> {
  const h = await headers();
  try {
    const s = await alumnaAuth.api.getSession({ headers: h, query: { disableRefresh: true } });
    return s?.session.id ?? null;
  } catch (err) {
    unstable_rethrow(err);
    if (isAPIError(err) && err.statusCode === 401) return null;
    console.error('[alumna] no se pudo leer la sesión:', errorSummary(err));
    throw new AlumnaSessionError();
  }
}
```

Y su prueba con la sesión de verdad, en `tests/alumna-session.test.ts`: agregar `alumnaSessionId` al import de `@/lib/alumna/session` (la línea `const { getAlumna, requireAlumna } = await import(…)`), y dentro de `describe('la alumna de la sesión', …)`:

```ts
  it('el id de la sesión de esta petición, el mismo que está en la base', async () => {
    expect(await alumnaSessionId()).toBeNull();
    const id = await enter();
    const [s] = await db.select().from(studentSession).where(eq(studentSession.userId, id));
    expect(await alumnaSessionId()).toBe(s.id);
  });
```

- [ ] **Step 3: Las acciones.** Crear `src/app/alumna/_acciones/avisos.ts`:

```ts
'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { SESSION_CLOSED, runAlumnaAction } from '@/lib/alumna/action';
import { alumnaSessionId } from '@/lib/alumna/session';
import { removePushDevice, savePushDevice } from '@/lib/avisos/aparatos';
import { markAllRead, markRead } from '@/lib/avisos/bandeja';
import type { NoticePrefs } from '@/lib/avisos/canales';
import { savePrefs } from '@/lib/avisos/preferencias';
import { pushPublicKey } from '@/lib/avisos/vapid';
import { UserFacingError, isPgCode } from '@/lib/errors';

/** Guarda este aparato para los avisos de la app (lo que da PushSubscription.toJSON()), con la sesión de la petición. */
export async function saveDeviceAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(SESSION_CLOSED);
      const userAgent = (await headers()).get('user-agent') ?? '';
      try {
        await savePushDevice(db, { studentId: alumna.id, sessionId, raw, userAgent, now: new Date() });
      } catch (err) {
        // La sesión se borró entre leerla y guardar (cerró sesión en otra pestaña): la llave foránea lo dice.
        if (isPgCode(err, '23503')) throw new UserFacingError(SESSION_CLOSED);
        throw err;
      }
      return undefined;
    },
    // Si la base falla, su error trae la dirección del aparato y sus llaves: al registro solo va el tipo.
    { sensitive: true },
  );
}

/** Quita este aparato: ya no hay permiso, o lo apagó. */
export async function removeDeviceAction(endpoint: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    if (typeof endpoint === 'string' && endpoint.length <= 2048) await removePushDevice(db, alumna.id, endpoint);
    return undefined;
  });
}

/** «Elegir qué me avisan» (2f): uno o varios interruptores. Devuelve cómo quedaron todos. */
export async function savePrefsAction(raw: unknown): Promise<ActionResult<NoticePrefs>> {
  return runAlumnaAction((alumna) => savePrefs(db, alumna.id, raw, new Date()));
}

/** Tocar un aviso en Tus avisos. */
export async function markNoticeReadAction(id: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    if (typeof id === 'string') await markRead(db, alumna.id, id, new Date());
    return undefined;
  });
}

/** Al abrir Tus avisos: todo visto. Devuelve cuántos cambió. */
export async function markAllNoticesReadAction(): Promise<ActionResult<number>> {
  return runAlumnaAction((alumna) => markAllRead(db, alumna.id, new Date()));
}

/** La llave pública para suscribir este aparato. null: el servidor no manda avisos de la app. No guarda nada. */
export async function pushKeyAction(): Promise<string | null> {
  return pushPublicKey();
}
```

En `tests/write-guard.test.ts`, agregar a `ALUMNA_READ`:

```ts
  'app/alumna/_acciones/avisos.ts#pushKeyAction':
    'La llave pública de los avisos de la app (es pública: la ve cualquier navegador al suscribirse); no lee la sesión ni guarda nada.',
```

Run: `P test tests/alumna-avisos-acciones.test.ts tests/alumna-session.test.ts tests/write-guard.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/alumna/session.ts src/app/alumna/_acciones/avisos.ts tests/alumna-avisos-acciones.test.ts tests/alumna-session.test.ts tests/write-guard.test.ts
git commit -m "Avisos: acciones de servidor para el aparato, los interruptores y marcar como leído"
```

---

### Task 13: El service worker recibe los avisos

Lectura 16. Hoy `src/app/alumna/sw.js/route.ts` (tarea 14 del 2b, `71ce85c`, con los menores de `a6fea72`) trae su código en una constante sin exportar, `SERVICE_WORKER`, con `install`, `activate` y `fetch`; el nombre de la caché lleva `${OFFLINE_HASH}` (de `@/lib/alumna/offline-page`) y `fetch` solo atiende navegaciones `GET`. Se revisó en `741374a`: es igual, letra por letra, a la primera parte del bloque del Step 2. Pasa a `src/lib/alumna/service-worker.ts` para probarlo, y gana el aviso (`push`), el toque (`notificationclick`) y el número del ícono, **después de `fetch`**. Además salda la deuda que dejó el 2b (aprobado el 2026-12-01): `activate` enciende `navigationPreload` y solo borra las versiones viejas de su caché, y `fetch` usa la precarga si la hay. El registro (`RegisterServiceWorker`), el alcance `/`, el nombre de la caché y «Sin conexión» no cambian. No se agrega `pushsubscriptionchange`: WebKit no lo dispara, y volver a suscribir lo hace `PushSync` al abrir (tarea 14).

**Files:**
- Create: `src/lib/alumna/service-worker.ts`
- Modify: `src/app/alumna/sw.js/route.ts`
- Test: `tests/alumna-sw.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/alumna-sw.test.ts`:

```ts
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { OFFLINE_HASH } from '@/lib/alumna/offline-page';
import { SERVICE_WORKER } from '@/lib/alumna/service-worker';

const ORIGIN = 'https://reservas.lumapilates.mx';
/** La caché de hoy: lleva el resumen de la página «Sin conexión» (a6fea72). */
const CACHE = `luma-sin-conexion-${OFFLINE_HASH}`;
type Handler = (event: Record<string, unknown>) => void;

/** Corre el service worker con un `self` de mentiras y devuelve lo que hizo. */
function boot(opts: { windows?: number; badge?: boolean } = {}) {
  const handlers: Record<string, Handler> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const navigated: string[] = [];
  const badges: (number | null)[] = [];
  const preload: string[] = [];
  const network: string[] = [];
  const clients = Array.from({ length: opts.windows ?? 0 }, () => ({
    focus: async function (this: unknown) {
      return this;
    },
    navigate: async (url: string) => {
      navigated.push(url);
    },
  }));
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => {
      handlers[type] = fn;
    },
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      },
      navigationPreload: {
        enable: async () => {
          preload.push('encendida');
        },
      },
    },
    clients: {
      claim: async () => undefined,
      matchAll: async () => clients,
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
    navigator:
      opts.badge === false
        ? {}
        : {
            setAppBadge: async (n: number) => {
              badges.push(n);
            },
            clearAppBadge: async () => {
              badges.push(null);
            },
          },
    skipWaiting: async () => undefined,
  };
  // Lo de «Sin conexión» (2b): con qué nombre abre la caché, qué guarda al instalarse y qué cachés borra al activarse.
  // `luma-sin-conexion-v1` es el nombre de antes de a6fea72.
  const cacheNames: string[] = [];
  const cached: string[] = [];
  const deleted: string[] = [];
  const caches = {
    open: async (name: string) => {
      cacheNames.push(name);
      return {
        add: async (req: { url: string }) => {
          cached.push(req.url);
        },
      };
    },
    keys: async () => [CACHE, 'luma-sin-conexion-v1', 'otra-cache'],
    delete: async (key: string) => {
      deleted.push(key);
      return true;
    },
    match: async () => 'pagina-sin-conexion',
  };
  class FakeRequest {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
  }
  // La red de mentiras: contesta siempre y anota que se usó.
  const fetch = async () => {
    network.push('red');
    return 'pagina-de-la-red';
  };
  runInNewContext(SERVICE_WORKER, { self, URL, Promise, JSON, caches, fetch, Request: FakeRequest, Response: { error: () => 'error-de-red' } });
  return { handlers, shown, opened, navigated, badges, cacheNames, cached, deleted, preload, network };
}

/** Dispara un evento y espera lo que pidió con waitUntil. */
async function fire(sw: ReturnType<typeof boot>, type: string, event: Record<string, unknown>) {
  const waits: Promise<unknown>[] = [];
  sw.handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

const pushOf = (data: unknown) => ({ data: { json: () => data } });

/** Lo que contesta el service worker al abrir una pantalla (lo que pasó a respondWith). */
async function navigate(sw: ReturnType<typeof boot>, preloadResponse?: Promise<unknown>) {
  let answer: Promise<unknown> | undefined;
  sw.handlers.fetch({ request: { mode: 'navigate', method: 'GET' }, preloadResponse, respondWith: (p: Promise<unknown>) => (answer = p) });
  return answer;
}

describe('«Sin conexión» (2b, 741374a), con la deuda que dejó', () => {
  it('al instalarse guarda «Sin conexión» en la caché con su resumen; al activarse borra solo sus versiones viejas y enciende la precarga', async () => {
    const sw = boot();
    await fire(sw, 'install', {});
    await fire(sw, 'activate', {});
    expect(sw.cacheNames).toEqual([CACHE]);
    expect(sw.cached).toEqual(['/sin-conexion']);
    // La de otro paquete se queda.
    expect(sw.deleted).toEqual(['luma-sin-conexion-v1']);
    expect(sw.preload).toEqual(['encendida']);
  });

  it('usa la página precargada si la hay, sin pedirla otra vez', async () => {
    const sw = boot();
    expect(await navigate(sw, Promise.resolve('pagina-precargada'))).toBe('pagina-precargada');
    expect(sw.network).toEqual([]);
  });

  it('sin precarga (un navegador que no la tiene), la pide a la red', async () => {
    const sw = boot();
    expect(await navigate(sw, undefined)).toBe('pagina-de-la-red');
    expect(sw.network).toEqual(['red']);
  });

  it('sin red, la precarga falla y enseña «Sin conexión»', async () => {
    const sw = boot();
    expect(await navigate(sw, Promise.reject(new Error('sin red')))).toBe('pagina-sin-conexion');
  });

  it('solo se mete al abrir una pantalla con GET; lo demás va directo a la red', () => {
    const sw = boot();
    const answered: string[] = [];
    const request = (mode: string, method: string) => ({ request: { mode, method }, respondWith: () => answered.push(`${mode} ${method}`) });
    sw.handlers.fetch(request('navigate', 'GET'));
    sw.handlers.fetch(request('navigate', 'POST'));
    sw.handlers.fetch(request('cors', 'GET'));
    sw.handlers.fetch(request('no-cors', 'GET'));
    expect(answered).toEqual(['navigate GET']);
  });

  it('escucha lo mismo que antes, más los avisos', () => {
    expect(Object.keys(boot().handlers).sort()).toEqual(['activate', 'fetch', 'install', 'notificationclick', 'push']);
  });
});

describe('el aviso que llega (push)', () => {
  it('enseña el título, el texto, el ícono y a dónde lleva; pone el número en el ícono', async () => {
    const sw = boot();
    await fire(sw, 'push', pushOf({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby', href: '/mis-clases', tag: 'abc', unread: 3 }));
    expect(sw.shown).toEqual([
      {
        title: 'Tu clase es hoy',
        options: { body: '6:00 PM con Gaby', icon: '/reservas/icono-192.png', badge: '/reservas/icono-192.png', lang: 'es-MX', data: { href: '/mis-clases' }, tag: 'abc', renotify: true },
      },
    ]);
    expect(sw.badges).toEqual([3]);
  });

  it('sin avisos sin leer, quita el número', async () => {
    const sw = boot();
    await fire(sw, 'push', pushOf({ title: 'Hola', unread: 0 }));
    expect(sw.badges).toEqual([null]);
  });

  it('siempre enseña algo, aunque llegue vacío o roto (iPhone quita el permiso si no)', async () => {
    const sw = boot({ badge: false });
    await fire(sw, 'push', {});
    await fire(sw, 'push', { data: { json: () => { throw new Error('no es JSON'); } } });
    expect(sw.shown.map((s) => s.title)).toEqual(['LÜMA', 'LÜMA']);
  });
});

describe('al tocar el aviso', () => {
  const click = (href: unknown) => ({ notification: { data: { href }, close: () => undefined } });

  it('con la app abierta, la trae al frente y va a la pantalla del aviso', async () => {
    const sw = boot({ windows: 1 });
    await fire(sw, 'notificationclick', click('/clase/abc'));
    expect(sw.navigated).toEqual([`${ORIGIN}/clase/abc`]);
    expect(sw.opened).toEqual([]);
  });

  it('sin la app abierta, la abre en esa pantalla', async () => {
    const sw = boot();
    await fire(sw, 'notificationclick', click('/paquetes'));
    expect(sw.opened).toEqual([`${ORIGIN}/paquetes`]);
  });

  it.each(['https://malo.mx/x', '//malo.mx/x', 'javascript:alert(1)'])('nunca sale de la app: %s', async (href) => {
    const sw = boot();
    await fire(sw, 'notificationclick', click(href));
    expect(sw.opened).toEqual([`${ORIGIN}/`]);
  });
});
```

Run: `P test tests/alumna-sw.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/service-worker'».

- [ ] **Step 2: El service worker.** Crear `src/lib/alumna/service-worker.ts`. `install` es lo del 2b tal cual; `activate` y `fetch` son los del 2b con la deuda saldada (si el `route.ts` cambió después de `741374a`, partir de ahí); los avisos se agregan después de `fetch`:

```ts
/*
 * El service worker de la app de las alumnas (spec, sección 6). Lo sirve src/app/alumna/sw.js/route.ts, solo por la
 * dirección de la alumna. Hace dos cosas: enseña «Sin conexión» cuando no hay red (2b) y recibe los avisos de la app (2e).
 * No guarda el horario ni ninguna otra pantalla. Es JavaScript del navegador, en texto. Lleva una sola plantilla
 * `${}`: el resumen de la página «Sin conexión» en el nombre de la caché. Si esa página cambia, cambia este texto y
 * el navegador instala el service worker nuevo con la página nueva (a6fea72). Ninguna otra.
 */
import { OFFLINE_HASH } from '@/lib/alumna/offline-page';

export const SERVICE_WORKER = `
const CACHE = 'luma-sin-conexion-${OFFLINE_HASH}';
const OFFLINE = '/sin-conexion';
const ICON = '/reservas/icono-192.png';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      // Solo las versiones viejas de la suya: las cachés que agregue otro paquete se quedan.
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith('luma-sin-conexion-') && key !== CACHE).map((key) => caches.delete(key)))),
      // La página se pide mientras el service worker despierta, no después.
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : undefined,
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  // Solo al abrir una pantalla. Todo lo demás va directo a la red.
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(
    Promise.resolve(event.preloadResponse)
      .then((pre) => pre || fetch(event.request))
      .catch(() => caches.match(OFFLINE).then((page) => page || Response.error())),
  );
});

// Un aviso de la app. Cada push enseña su aviso, aunque llegue vacío: iPhone le quita el permiso al sitio si no.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = (event.data && event.data.json()) || {};
  } catch (e) {
    data = {};
  }
  const options = { body: data.body || '', icon: ICON, badge: ICON, lang: 'es-MX', data: { href: data.href || '/' } };
  if (data.tag) {
    // La misma etiqueta reemplaza al aviso anterior («Se acabó el tiempo» al «Se liberó tu lugar») y vuelve a sonar.
    options.tag = data.tag;
    options.renotify = true;
  }
  const tasks = [self.registration.showNotification(data.title || 'LÜMA', options)];
  const nav = self.navigator;
  if (typeof data.unread === 'number' && nav && nav.setAppBadge) {
    tasks.push((data.unread > 0 ? nav.setAppBadge(data.unread) : nav.clearAppBadge()).catch(() => undefined));
  }
  event.waitUntil(Promise.all(tasks));
});

// Solo direcciones de la propia app: cualquier otra lleva al inicio.
function inApp(href) {
  try {
    const url = new URL(href || '/', self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + '/';
  } catch (e) {
    return self.location.origin + '/';
  }
}

// Al tocar el aviso: a su pantalla, en la ventana de la app si ya está abierta.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = inApp(event.notification.data && event.notification.data.href);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const win = list[0];
      if (!win) return self.clients.openWindow(target);
      return win
        .focus()
        .then((focused) => (focused || win).navigate(target))
        .catch(() => self.clients.openWindow(target));
    }),
  );
});
`;
```

Reemplazar todo `src/app/alumna/sw.js/route.ts` por:

```ts
// El service worker de la app de las alumnas: «Sin conexión» y los avisos de la app (src/lib/alumna/service-worker.ts).
// Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde /sw.js.
import { SERVICE_WORKER } from '@/lib/alumna/service-worker';

export function GET() {
  // no-cache: el navegador revisa en cada visita si cambió.
  return new Response(SERVICE_WORKER, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
```

Run: `P test tests/alumna-sw.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

Las pruebas de navegador del 2b (`instalable`) siguen siendo las que revisan que el service worker se registre y enseñe «Sin conexión»: correrlas en la tarea 16.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/alumna/service-worker.ts src/app/alumna/sw.js/route.ts tests/alumna-sw.test.ts
git commit -m "Avisos: el service worker enseña cada aviso, abre su pantalla y pone el número en el ícono; precarga y solo borra sus cachés viejas"
```

---

### Task 14: En el navegador: este aparato y ponerse al día al abrir

Lecturas 13 y 16. Sin pantallas: funciones para «Sí, avísame» (2c), «En la app» (2f) y un componente que no dibuja nada. `PushSync` va en el layout de `(app)` (tarea 12 del 2b), que solo arma el armazón con sesión: Entrar y el horario sin cuenta no suscriben.

**Files:**
- Create: `src/components/alumna/avisos/push-cliente.ts`, `src/components/alumna/avisos/push-sync.tsx`
- Modify: `src/app/alumna/(app)/layout.tsx`, `src/components/alumna/use-sign-out.ts`
- Test: `tests/alumna-push-cliente.test.ts`

- [ ] **Step 1: La prueba, que falla.** Crear `tests/alumna-push-cliente.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyBytes, knownPushKey, pushState, readyRegistration, rememberPushKey, saveThisDevice, setBadge, syncOnOpen } from '@/components/alumna/avisos/push-cliente';

const KEY = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
const OTRA = 'BKa2sNPxFxwERxcFaRMpNIxTaNPldEyJnwwDNNIvcYS3u-XoWySE08LUpZ1py42-giB457YPd7e76chsHIKw1hw';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7)';

function fakeSub(endpoint: string, key = KEY) {
  return {
    endpoint,
    options: { applicationServerKey: keyBytes(key).buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn(async () => true),
  };
}

function fakeReg(existing: ReturnType<typeof fakeSub> | null) {
  const made = fakeSub('https://fcm.googleapis.com/fcm/send/nueva');
  return {
    made,
    reg: {
      pushManager: {
        getSubscription: vi.fn(async () => existing),
        subscribe: vi.fn(async () => made),
      },
    } as unknown as ServiceWorkerRegistration,
  };
}

const deps = () => ({ save: vi.fn(async () => ({ ok: true })), remove: vi.fn(async () => ({ ok: true })) });

describe('cómo están los avisos en este aparato', () => {
  it.each([
    [{ ua: IPHONE, standalone: false, hasPush: false, permission: null }, false, 'instalar'],
    [{ ua: IPHONE, standalone: true, hasPush: true, permission: 'default' }, false, 'preguntar'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'granted' }, true, 'activo'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'granted' }, false, 'preguntar'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'denied' }, false, 'bloqueado'],
    [{ ua: 'Firefox viejo', standalone: false, hasPush: false, permission: null }, false, 'no-disponible'],
  ] as const)('%j, suscrito %s → %s', (env, subscribed, state) => {
    expect(pushState(env, subscribed)).toBe(state);
  });
});

describe('la llave pública', () => {
  it('de base64url a sus 65 bytes', () => {
    const b = keyBytes(KEY);
    expect(b).toBeInstanceOf(Uint8Array);
    expect(b.length).toBe(65);
    expect(b[0]).toBe(4);
  });
});

describe('guardar este aparato', () => {
  it('se suscribe con la llave y lo guarda en el servidor', async () => {
    const { reg, made } = fakeReg(null);
    const d = deps();
    expect(await saveThisDevice(reg, KEY, d)).toBe(true);
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('si ya estaba suscrito, solo lo guarda', async () => {
    const sub = fakeSub('https://web.push.apple.com/ya');
    const { reg } = fakeReg(sub);
    const d = deps();
    await saveThisDevice(reg, KEY, d);
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(sub.toJSON());
  });
});

describe('al abrir la app', () => {
  const granted = { ua: IPHONE, standalone: true, hasPush: true, permission: 'granted' as const };

  it('con permiso y sin suscripción (iPhone la perdió), se vuelve a suscribir', async () => {
    const { reg, made } = fakeReg(null);
    const d = deps();
    expect(await syncOnOpen(granted, reg, KEY, d)).toBe('guardado');
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('con otra llave (se cambiaron), la rehace', async () => {
    const vieja = fakeSub('https://web.push.apple.com/vieja', OTRA);
    const { reg, made } = fakeReg(vieja);
    const d = deps();
    expect(await syncOnOpen(granted, reg, KEY, d)).toBe('guardado');
    expect(vieja.unsubscribe).toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('sin permiso, quita el aparato del servidor y del navegador', async () => {
    const sub = fakeSub('https://web.push.apple.com/ya');
    const { reg } = fakeReg(sub);
    const d = deps();
    expect(await syncOnOpen({ ...granted, permission: 'denied' }, reg, KEY, d)).toBe('quitado');
    expect(d.remove).toHaveBeenCalledWith('https://web.push.apple.com/ya');
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('sin permiso y sin suscripción, o sin llave en el servidor, no hace nada', async () => {
    const { reg } = fakeReg(null);
    const d = deps();
    expect(await syncOnOpen({ ...granted, permission: 'default' }, reg, KEY, d)).toBe('nada');
    expect(await syncOnOpen(granted, reg, null, d)).toBe('nada');
    expect(d.save).not.toHaveBeenCalled();
  });
});

describe('esperar al service worker (lectura 13)', () => {
  /** Un navigator.serviceWorker de mentiras: `ready` ya resuelto y, si se pide, sin controlar la página todavía. */
  function fakeContainer(controlled: boolean) {
    const listeners: (() => void)[] = [];
    const reg = {} as ServiceWorkerRegistration;
    return {
      reg,
      take: () => listeners.forEach((fn) => fn()),
      sw: {
        ready: Promise.resolve(reg),
        controller: controlled ? {} : null,
        addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      } as unknown as ServiceWorkerContainer,
    };
  }

  it('si ya controla la página, la da en seguida', async () => {
    const c = fakeContainer(true);
    expect(await readyRegistration(c.sw, 60_000)).toBe(c.reg);
  });

  it('recién instalado, espera a que tome la página (controllerchange)', async () => {
    const c = fakeContainer(false);
    let done = false;
    const p = readyRegistration(c.sw, 60_000).then((r) => {
      done = true;
      return r;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    c.take();
    expect(await p).toBe(c.reg);
  });

  it('si no llega a tomarla, sigue al cumplirse el tiempo', async () => {
    const c = fakeContainer(false);
    expect(await readyRegistration(c.sw, 0)).toBe(c.reg);
  });
});

describe('la llave en memoria y el número del ícono', () => {
  afterEach(() => {
    rememberPushKey(null);
    vi.unstubAllGlobals();
  });

  it('PushSync la deja y «Sí, avísame» la lee sin ir al servidor', () => {
    expect(knownPushKey()).toBeNull();
    rememberPushKey(KEY);
    expect(knownPushKey()).toBe(KEY);
  });

  it('pone el número, lo quita con 0 y no truena si el navegador no lo sabe hacer', async () => {
    const set = vi.fn(async () => undefined);
    const clear = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { setAppBadge: set, clearAppBadge: clear });
    setBadge(3);
    setBadge(0);
    expect(set).toHaveBeenCalledWith(3);
    expect(clear).toHaveBeenCalledTimes(1);
    vi.stubGlobal('navigator', { setAppBadge: vi.fn(async () => Promise.reject(new Error('no instalada'))) });
    expect(() => setBadge(1)).not.toThrow();
    vi.stubGlobal('navigator', {});
    expect(() => setBadge(1)).not.toThrow();
  });
});

describe('el layout de la app y cerrar sesión', () => {
  it('monta PushSync, junto a RefreshAlumnaSession', () => {
    const src = readFileSync('src/app/alumna/(app)/layout.tsx', 'utf8');
    expect(src).toMatch(/import \{ PushSync \} from '@\/components\/alumna\/avisos\/push-sync'/);
    expect(src).toMatch(/<RefreshAlumnaSession \/>/);
    expect(src).toMatch(/<PushSync\b/);
  });

  it('al cerrar sesión se quita el número del ícono', () => {
    const src = readFileSync('src/components/alumna/use-sign-out.ts', 'utf8');
    expect(src).toMatch(/setBadge\(0\)/);
  });
});
```

`KEY` y `OTRA` son dos llaves públicas de prueba (no las de producción): la prueba solo compara sus bytes.

Run: `P test tests/alumna-push-cliente.test.ts`
Expected: FAIL con «Cannot find module '@/components/alumna/avisos/push-cliente'».

- [ ] **Step 2: Implementar.** Crear `src/components/alumna/avisos/push-cliente.ts` (del navegador; no importa nada del servidor, las acciones llegan como `deps`):

```ts
/** Cómo están los avisos de la app en este aparato. 'instalar': iPhone o iPad sin LÜMA en su inicio (sin eso no hay push). */
export type PushState = 'activo' | 'preguntar' | 'bloqueado' | 'instalar' | 'no-disponible';

export type PushEnv = { ua: string; standalone: boolean; hasPush: boolean; permission: NotificationPermission | null };

type Deps = {
  save: (sub: PushSubscriptionJSON) => Promise<{ ok: boolean }>;
  remove: (endpoint: string) => Promise<unknown>;
};

/** Lo que dice el navegador. Solo en el navegador. */
export function browserEnv(): PushEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    ua: nav.userAgent,
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
    hasPush: 'serviceWorker' in nav && 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : null,
  };
}

/** El estado para la pantalla («En la app» del 2f, «¿Te recordamos tu clase?» del 2c). */
export function pushState(env: PushEnv, subscribed: boolean): PushState {
  if (!env.hasPush || env.permission === null) return /iPhone|iPad|iPod/.test(env.ua) && !env.standalone ? 'instalar' : 'no-disponible';
  if (env.permission === 'denied') return 'bloqueado';
  return env.permission === 'granted' && subscribed ? 'activo' : 'preguntar';
}

/**
 * El service worker activo **y controlando esta página**. Justo después de instalarse, `ready` ya está pero todavía no
 * controla la página, y suscribir en ese momento falla sin aviso (investigación, «Límites y fallas»). El del 2b toma la
 * página con `clients.claim()`: se espera ese `controllerchange`, hasta `waitMs`; si no llega, se sigue igual.
 */
export async function readyRegistration(sw: ServiceWorkerContainer = navigator.serviceWorker, waitMs = 5_000): Promise<ServiceWorkerRegistration> {
  const reg = await sw.ready;
  if (!sw.controller) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, waitMs);
      sw.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }
  return reg;
}

let rememberedKey: string | null = null;

/** PushSync deja aquí la llave pública al abrir la app: «Sí, avísame» se suscribe con ella sin esperar al servidor (lectura 13). */
export function rememberPushKey(key: string | null): void {
  rememberedKey = key;
}

export function knownPushKey(): string | null {
  return rememberedKey;
}

type BadgeNavigator = Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** El número del ícono de la app (los avisos sin leer). 0 lo quita. Si el navegador no puede, no pasa nada. */
export function setBadge(unread: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as BadgeNavigator;
  const p = unread > 0 ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.();
  p?.catch(() => undefined);
}

/** La llave pública, de base64url a bytes, como la pide pushManager.subscribe. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** ¿La suscripción se hizo con esta llave? Si el navegador no lo dice, se da por buena. */
function sameKey(sub: PushSubscription, key: string): boolean {
  const used = sub.options?.applicationServerKey;
  if (!used) return true;
  const a = new Uint8Array(used);
  const b = keyBytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

const subscribe = (reg: ServiceWorkerRegistration, key: string) => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });

/**
 * Guarda este aparato para los avisos de la app. Con el permiso ya dado no pregunta nada.
 * Lo usan «Sí, avísame» después de pedir el permiso (2c) y el interruptor «En la app» (2f).
 */
export async function saveThisDevice(reg: ServiceWorkerRegistration, publicKey: string, deps: Deps): Promise<boolean> {
  const sub = (await reg.pushManager.getSubscription()) ?? (await subscribe(reg, publicKey));
  return (await deps.save(sub.toJSON())).ok;
}

/**
 * Al abrir la app (lectura 13). Con permiso: se vuelve a suscribir si iPhone perdió la suscripción o si cambiaron las
 * llaves, y la guarda (eso también la pasa a quien tenga la sesión abierta). Sin permiso: quita el aparato.
 */
export async function syncOnOpen(env: PushEnv, reg: ServiceWorkerRegistration, publicKey: string | null, deps: Deps): Promise<'guardado' | 'quitado' | 'nada'> {
  const sub = await reg.pushManager.getSubscription();
  if (!publicKey || env.permission !== 'granted') {
    if (!sub || !publicKey) return 'nada';
    await deps.remove(sub.endpoint);
    await sub.unsubscribe().catch(() => false);
    return 'quitado';
  }
  let current = sub;
  if (current && !sameKey(current, publicKey)) {
    await current.unsubscribe().catch(() => false);
    current = null;
  }
  current ??= await subscribe(reg, publicKey);
  await deps.save(current.toJSON());
  return 'guardado';
}
```

Crear `src/components/alumna/avisos/push-sync.tsx`:

```tsx
'use client';

import { useEffect } from 'react';
import { removeDeviceAction, saveDeviceAction } from '@/app/alumna/_acciones/avisos';
import { browserEnv, readyRegistration, rememberPushKey, setBadge, syncOnOpen } from './push-cliente';

/**
 * Al abrir la app, sin dibujar nada (lecturas 13 y 16): pone al día este aparato para los avisos y el número del
 * ícono, y deja la llave en memoria para «Sí, avísame». Usa el service worker que registra el 2b
 * (RegisterServiceWorker); no registra otro. Si algo falla, la app sigue igual.
 */
export function PushSync({ publicKey, unread }: { publicKey: string | null; unread: number }) {
  useEffect(() => {
    setBadge(unread);
  }, [unread]);

  useEffect(() => {
    rememberPushKey(publicKey);
    if (!('serviceWorker' in navigator)) return;
    let cancelled = false;
    void readyRegistration()
      .then((reg) => (cancelled ? 'nada' : syncOnOpen(browserEnv(), reg, publicKey, { save: saveDeviceAction, remove: removeDeviceAction })))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  return null;
}
```

- [ ] **Step 3: Montarlo.** En `src/app/alumna/(app)/layout.tsx` (tarea 12 del 2b; en `d275f23` devuelve `children` sin cuenta, manda a `/entrar` si falta un paso de la primera vez, y si no arma `<RefreshAlumnaSession />` y `<AlumnaShell>`), agregar los imports:

```tsx
import { PushSync } from '@/components/alumna/avisos/push-sync';
import { db } from '@/db';
import { unreadCount } from '@/lib/avisos/bandeja';
import { pushPublicKey } from '@/lib/avisos/vapid';
```

después del `redirect('/entrar')`, leer el número una sola vez (lo usará también la campana, tarea 17):

```tsx
  const unread = await unreadCount(db, alumna.id);
```

y después de `<RefreshAlumnaSession />`:

```tsx
      {/* Pone al día este aparato para los avisos de la app y el número del ícono (2e). */}
      <PushSync publicKey={pushPublicKey()} unread={unread} />
```

El número se lee en cada carga completa. Al pasar de pantalla dentro de la app el layout no se vuelve a pedir: Tus avisos (tarea 18) lo pone al día al marcar todo como visto.

- [ ] **Step 4: Cerrar sesión quita el número.** En `src/components/alumna/use-sign-out.ts` (tarea 13 del 2b), agregar el import:

```ts
import { setBadge } from '@/components/alumna/avisos/push-cliente';
```

y antes de `window.location.replace('/')`:

```ts
    // Sin sesión no hay avisos que contar. El aparato se borra solo en el servidor, con la sesión (lectura 5).
    setBadge(0);
```

No se cancela la suscripción del navegador: si vuelve a entrar ella u otra alumna, `PushSync` la guarda con la sesión nueva.

Run: `P test tests/alumna-push-cliente.test.ts tests/write-guard.test.ts`
Expected: PASS. Si `write-guard` marca una importación de `@/lib/avisos/...` desde `app/alumna`, no es del equipo: revisar qué regla la marca y decírselo al usuario antes de cambiar la guardia.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores. Si `tsc` no acepta `Uint8Array<ArrayBuffer>` (TypeScript anterior a 5.7), quitar el parámetro de tipo.

- [ ] **Step 5: Commit.**

```bash
git add src/components/alumna/avisos src/app/alumna/\(app\)/layout.tsx src/components/alumna/use-sign-out.ts tests/alumna-push-cliente.test.ts
git commit -m "Avisos: este aparato se guarda y se pone al día al abrir la app, con el número en el ícono"
```

---

### Task 15: «Sí, avísame» guarda el aparato

**Solo si el 2c ya está unido a `reservas-2`** (existe `src/components/alumna/reservar/permiso-avisos.ts`). Si no, saltar esta tarea y dejar anotado en «Pendientes» del plan del 2c (`docs/superpowers/plans/2026-12-01-reservas-2c-horario-y-reservar.md`, en su rama) que, al unirse, `pedirPermisoDeAvisos` debe hacer lo del Step 1. Al 2026-12-01 el 2c no está unido; su plan (tarea con `permiso-avisos.ts`) trae `pedirPermisoDeAvisos` tal como lo reemplaza el Step 1, y `puedePreguntarAvisos` se queda igual.

Lectura 13: en Safari, `subscribe()` va en seguida del permiso. El service worker y la llave salen de la memoria que deja `PushSync` (`rememberRegistration()` y `rememberPushKey()`, al abrir); solo si faltan se piden al navegador o al servidor. Eso lo hace `saveAfterPermission()` (`push-cliente.ts`, con prueba); aquí no se espera `readyRegistration()`, que puede tardar hasta 5 s. Tampoco espera indefinidamente: si no hay service worker en memoria y `navigator.serviceWorker.ready` no llega en 3 s (nunca se registró), regresa `false`. Y `pedirPermisoDeAvisos` no detiene el botón por el guardado en el servidor: lo lanza sin esperarlo y regresa el permiso en seguida.

**Estado (2026-12-02):** hecha. Antes de unirse el 2c se hizo la parte de `push-cliente.ts` (`b2ee1af`: `saveAfterPermission`, `rememberRegistration` y que `PushSync` deje el service worker en memoria; después, el tope de 3 s y que `saveThisDevice` rehaga una suscripción con otra llave). Con el 2c unido, el Step 1 (`f044df1`) y lo de su revisión (`b9afa7f`: también exige `PushManager`, y pruebas del toque de Safari y de que el botón no espera).

**Files:**
- Modify: `src/components/alumna/reservar/permiso-avisos.ts`

- [x] **Step 1: Guardar el aparato cuando da el permiso.** En `src/components/alumna/reservar/permiso-avisos.ts`, agregar los imports:

```ts
import { pushKeyAction, removeDeviceAction, saveDeviceAction } from '@/app/alumna/_acciones/avisos';
import { saveAfterPermission } from '@/components/alumna/avisos/push-cliente';
```

y reemplazar `pedirPermisoDeAvisos` por:

```ts
/**
 * «Sí, avísame»: pide el permiso del navegador, con un toque y nunca al abrir (spec, sección 2). Con el permiso dado,
 * guarda este aparato para los avisos de la app (2e) sin que el botón lo espere. Si guardarlo falla, lo arregla
 * PushSync la próxima vez que abra.
 */
export async function pedirPermisoDeAvisos(): Promise<NotificationPermission | 'no-disponible'> {
  if (!('Notification' in window)) return 'no-disponible';
  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return 'default';
  }
  if (permission === 'granted' && 'serviceWorker' in navigator) {
    // Se lanza en seguida del permiso (Safari: el service worker y la llave ya están en memoria, de PushSync) y no se
    // espera: el botón no se detiene por el servidor. Sin red o sin service worker: PushSync lo guarda al abrir.
    void saveAfterPermission({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction }).catch(() => {});
  }
  return permission;
}
```

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

Run: `P test`
Expected: PASS (la suite de lógica completa).

- [x] **Step 2: Commit.**

```bash
git add src/components/alumna/reservar/permiso-avisos.ts
git commit -m "Avisos: «Sí, avísame» guarda el aparato al dar el permiso"
```

---

### Task 16: Las llaves, el README, las dudas y la revisión completa

**Files:**
- Create: `scripts/avisos-llaves.ts`
- Modify: `package.json`, `.env.example`, `README.md`, `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (sección 11)

- [ ] **Step 1: Generar las llaves.** Crear `scripts/avisos-llaves.ts`:

```ts
import webpush from 'web-push';

// Genera el par de llaves VAPID de los avisos de la app. Se genera UNA vez y se guarda en Railway: si se cambian,
// cada aparato deja de recibir avisos hasta que vuelva a abrir la app (PushSync lo suscribe con las nuevas).
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}`);
```

En `package.json`, dentro de `scripts`, después de `"reservas:paquete"`:

```json
    "avisos:llaves": "tsx scripts/avisos-llaves.ts",
```

Run: `P avisos:llaves`
Expected: dos renglones, `VAPID_PUBLIC_KEY=B…` (87 caracteres) y `VAPID_PRIVATE_KEY=…` (43). **No** pegarlos en ningún archivo del repo.

- [ ] **Step 2: `.env.example`.** Agregar al final:

```
# Avisos de la app (push web). Las dos o ninguna; en producción, obligatorias. Se generan UNA vez con: pnpm avisos:llaves
# Sin ellas, en local no hay avisos al celular y la app funciona igual. Para probarlos en local: RELOJ=1 (corre también los envíos).
# VAPID_PUBLIC_KEY=
# VAPID_PRIVATE_KEY=
```

- [ ] **Step 3: README.** En la sección «La app de las alumnas» (la escribe la tarea 15 del 2b; en `d275f23` todavía no estaba, pero con C4 cumplido ya existe), agregar:

```markdown
### Avisos por correo y en el celular

- Cada aviso entra primero a la campana (`student_notification`); un ciclo propio (`src/lib/avisos/`) lo manda por correo y por push cada minuto y unos segundos después de que entra. Corre en producción o con `RELOJ=1`.
- Por dónde sale cada uno: la tabla de la sección 7 de la spec, en `src/lib/avisos/canales.ts`. Primero al celular; el correo solo cuando hace falta (de respaldo si no le llegó al celular; siempre en clase cancelada y pausa; nunca en la reserva). Salen a cualquier hora, en cuanto se producen, y uno por segundo por correo, para dejarle lugar en Resend a los códigos para entrar.
- El push lo recibe el mismo service worker de «Sin conexión» (`src/lib/alumna/service-worker.ts`, servido en `/sw.js`). La app vuelve a suscribir el aparato cada vez que se abre (`PushSync`), porque iPhone pierde suscripciones sin avisar.
- Llaves: `pnpm avisos:llaves`, una vez, y a Railway como `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`. Sin ellas el servidor no arranca en producción.
- En iPhone solo llegan con LÜMA en la pantalla de inicio. Cómo salió cada aviso queda en `email_result` y `push_result`.
- Ver los correos: `pnpm correos:vista`.
```

En la sección «Variables» del README, agregar `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` con el mismo formato que las demás: «Avisos de la app. Las dos o ninguna; en producción, obligatorias. Se generan una vez con `pnpm avisos:llaves` y no se cambian (si cambian, cada teléfono deja de recibir avisos hasta que vuelva a abrir la app). Guardar una copia en el gestor de contraseñas.»

En «Lista de comprobación del despliegue», agregar dos renglones con el formato de los demás:
- las llaves VAPID puestas en Railway antes del primer despliegue con los avisos (sin ellas el servidor no arranca);
- el plan de Resend revisado: el gratis da 100 correos al día y 3,000 al mes, compartidos entre los avisos y los códigos para entrar.

- [ ] **Step 4: Las dudas para las dueñas.** En la spec (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`), sección 11, reemplazar el renglón que empieza con «**Horas de los avisos:**» por:

```markdown
- **Horas de los avisos** (el plan del 2e los manda a cualquier hora, en cuanto se producen; lo decidió el usuario el 2026-12-01): el recordatorio sale 3 horas antes, así que el de la clase de 8:00 llega a las 5:00, y «Tu paquete vence» a la medianoche. ¿Les parece, o prefieren otra cantidad de horas para el recordatorio (se cambia desde los ajustes) o el de las clases de la mañana la noche anterior?
- **«Se liberó tu lugar» de noche:** si alguien cancela de noche una clase de la mañana, la oferta de 30 minutos puede despertar a la siguiente de la lista o pasársele dormida. ¿Se ofrece de noche o se espera a la mañana?
```

- [ ] **Step 5: La revisión completa.**

Run: `P test`
Expected: PASS, toda la suite de lógica. Ninguna prueba ni archivo menciona ya `avisosSilencio`, `inSilence` ni `SILENCE_EXEMPT` (`git grep -n "avisosSilencio\|inSilence\|SILENCE_EXEMPT"` no da nada).

Run: `P test:pg`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

Run: `P build`
Expected: compila. Si falla por `web-push`, revisar que esté en `serverExternalPackages` (tarea 6) y que ningún archivo `'use client'` importe `src/lib/avisos/push.ts`, `ciclo.ts` o `entrega.ts`.

Avisar al usuario (puerto 3100) y correr las del 2b que tocan el service worker, el layout de `(app)` y cerrar sesión:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalable direcciones armazon cuenta`
Expected: PASS: el service worker se sigue registrando y enseña «Sin conexión»; `/sw.js` da 404 por la dirección del panel; el armazón sigue renovando la sesión con `PushSync` montado; cerrar sesión sigue matando la sesión en el servidor. Las pruebas corren sin llaves VAPID: `PushSync` no llama al servidor.

Run: `git log --format=%B reservas-2..HEAD | grep -ci claude`
Expected: `0`.

- [ ] **Step 6: Prueba a mano en local (opcional, con las llaves en `.env.local` y `RELOJ=1`).** Con Chrome en computadora (no pide instalar):

1. Entrar a `http://reservas.localhost:3000` con el código. Chrome trata `*.localhost` como seguro y deja suscribir sin https; en otro navegador, `next dev --experimental-https` (investigación, punto 13).
2. En la consola: `await Notification.requestPermission()`.
3. Recargar: `PushSync` guarda el aparato (revisar la fila en `push_subscription`).
4. Meterle un aviso a mano en `student_notification`: `kind = 'pausa_aceptada'`, un título, `href = '/mis-clases'` y una `dedupe_key` nueva.
5. En menos de un minuto debe salir el aviso de Windows o Mac, y al tocarlo abrir `/mis-clases`.

- [ ] **Step 7: Commit.**

```bash
git add scripts/avisos-llaves.ts package.json .env.example README.md docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md
git commit -m "Avisos: generar las llaves, README y las horas de los avisos en las dudas para las dueñas"
```

- [ ] **Step 8: Unir y avisar.** Unir `reservas-2e-avisos` a `reservas-2` en local, desde la carpeta que tiene `reservas-2` (`luma\reservas`) y solo si ninguna otra sesión trabaja ahí en ese momento; si hay duda, preguntarle al usuario. En este worktree no se cambia de rama. Después:
  - marcar **C7** en `..\..\RUTA-EJECUCION-2.md` con la fecha y el commit;
  - decirle al usuario qué se puede abrir (ver «Puntos de aviso al usuario»).

---

## Antes de subir a `main` (lo hace el usuario)

- Generar las llaves con `P avisos:llaves` **una sola vez** y ponerlas en Railway (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) **antes** del push: sin ellas el servidor no arranca. Guardar una copia en el gestor de contraseñas.
- **Decidir el plan de Resend** (revisión del 2026-12-01, C6). El gratis da 100 correos al día y 3,000 al mes, compartidos con los códigos para entrar: si un día se llena, desde ahí tampoco salen los códigos (nadie entra hasta el día siguiente). Con la lista de la lectura 18, un día lleno da unos 27 recordatorios por correo como mucho, más clases canceladas, pausas y códigos: cabe en el gratis. Revisar en Resend cuántos salen de verdad el primer mes; si se acerca al límite, plan de pago (precio del día en resend.com/pricing).
- Después de desplegar, la prueba a mano en aparatos de verdad (la investigación lo pide: los reportes de fallas en iPhone son de terceros):
  1. **iPhone (iOS 18 o 26) con LÜMA en la pantalla de inicio:** reservar, «Sí, avísame», permitir. Cancelar y volver a reservar una clase de más de 3 horas adelante: «Reserva confirmada» queda en la campana, sin correo. Esperar el recordatorio (o bajar `recordatorioHoras` en `reglasReservas` para probar): llega al celular y **no** por correo. Tocarlo: abre Mis clases. El número del ícono baja al abrir la app.
  2. **iPhone sin instalar:** no aparece «Sí, avísame» que no puede cumplir (eso lo decide el 2c con `pushState`); el recordatorio llega por correo (respaldo).
  3. **Android con Chrome, sin instalar:** igual que el iPhone instalado.
  4. **Cerrar sesión** en el iPhone: el siguiente aviso ya no llega a ese teléfono y el número del ícono se quita.
  5. **«Sin conexión» sigue igual** con el service worker nuevo: en modo avión, abrir LÜMA desde el inicio.

## Las pantallas: tareas 17 a 20 (dibujo cerrado; puestas al día el 2026-12-05)

**El dibujo está en tres lugares** (`luma\research\diseno-ui-ux\alumna-compartidas-2026-12-01`):

- **La campana y la bandeja (celular y computadora), Tus avisos y Elegir en celular:** `ELECCIONES-1.md` a `ELECCIONES-4.md` y las secciones C y D de `CORRECCIONES-CODIGO.md`. Se ve con `node <ruta absoluta>\herramientas\arma.cjs b4` → `_local-r4-compartidas.html`. Las piezas: `campana`, `insig`, `avisosDe`, `avFila`, `bandeja`, `temasAv`, `swLista` en `fuente\mas-comp.js`; `campB`, `panelAv` y `ponCamp` en `fuente\mas-comp2.js`; la campana en las cuatro cabeceras de celular en `fuente\mas-comp3.js` (`campCelTodas`).
- **Lo que faltaba (computadora, estados, el ícono):** `ELECCIONES-2F.md` y la sección I de `CORRECCIONES-CODIGO.md`, puntos I1 a I5 e I14 (D-28). Se ve con `node <ruta absoluta>\herramientas\arma.cjs f1` → `_local-2f-pantallas.html`, grupos F (`avpc-a`, `camp-pc`), G (`elegir-cel`, `avisos-cel`) y H (`badge`). Las piezas: `canalesF`, `elegirF`, `bandejaF`, `PINTA.avpc`, `PINTA.camp2f`, `PINTA.avcel2f`, `PINTA.elg2f` y `F_SIL` en `fuente\mas-2f.js`.
- **Los valores** (espacios, tamaños, colores, letras) se toman del CSS: `fuente\mas-comp.css` (`.camp`, `.nb`, `.av-*`, `.sw`, `.sw-l`, `.av-panel`, `.avp-*`), `fuente\mas-comp2.css` (`.camp.on`, `.av-panel.de-fila`, `.con-rail`), `fuente\mas-2f.css` (bloque «avisos»: `.f2-sub`, `.sw.ocup`, `.f2-st`, `.f2-nn`, `.f2-avk`, `.f2-ave`) y la línea (`..\alumna-linea-web-2026-11-28\linea.css`: `.tj`, `.nota`, `.et`, `.e-ico` en `fuente\mas.css`). Si un valor de este plan no coincide con el CSS, manda el CSS.

**Lo que cambió respecto a lo que decían estas tareas** (spec 2A al día en `7ee3b1e`, aprobada por el usuario el 2026-12-05):

- **I1:** «Avisos» de Tu cuenta lleva a Elegir qué me avisan (`/cuenta/avisos`), no a la bandeja. Por eso **el renglón de `MENU` va en la tarea 19**, que es la que crea esa página; la 18 ya no lo toca.
- **I2:** en computadora, una sola página (bandeja al centro, «Qué te avisamos» a la derecha). **`/avisos` y `/cuenta/avisos` enseñan esa misma página en computadora**, sin redirección. En celular siguen siendo dos páginas. Abrir la bandeja marca como vistos: en computadora siempre; en celular, solo `/avisos`.
- **La campana va en las cuatro cabeceras de celular** (tercera vuelta), no solo en Tu cuenta; el punto de nuevos va en la campana, no en la pestaña Cuenta. En computadora va al final del renglón del título («junto a Por día / Semana») y abre la bandeja ahí mismo.
- **I5:** la bandeja carga en el navegador (una acción de servidor), con «cargando» (nada el primer segundo, después el esqueleto) y «No pudimos cargar tus avisos.» con «Reintentar», en los tres lugares.
- **I4:** «En la app» es de la cuenta (`student_notification_pref.app`); el permiso es de cada aparato (`pushState()`). El servidor ya los distingue y no cambia: al mandar, el push solo sale con el interruptor prendido **y** un aparato guardado; si no, `sin_aparato` y correo de respaldo. Lo nuevo es una función pura que junta los dos para la pantalla (`filaApp`, tarea 19).
- **La bandeja trae la oferta en pie:** «Se liberó tu lugar» con la oferta vigente dice «Te quedan N min para tomarlo» y, en la página (no en la campana), «Tomar mi lugar», que abre la clase (la ventana de la oferta es del 2e-espera). El dato sale de `deliverableUntil` (tarea 8), sin consulta nueva.

**Orden y modelos.** 17 → 18 → 19 → 20, en fila (17 y 18 comparten `bandeja.tsx`; 18 y 19, `avisos-pagina.tsx`). La 20 no depende de nada y puede ir antes. Todas con **Opus, high**: servidor y pantallas (CLAUDE.md, «Modelos y esfuerzo», cambio del 2026-12-04); pruebas y README pueden ir con Sonnet, medium. Cada tarea se revisa contra la spec en agente aparte (Opus, high). **La 19 la ejecuta el 2f-cierre**, con este plan.

**Antes de la tarea 17:** mirar si ya existe `src/app/alumna/(app)/mis-clases/page.tsx` en `reservas-2`. Al 2026-12-05 **no existe**: `b7f2ddc` unió el servidor del 2d, no sus pantallas. Sin ella, la 17 se hace sin Mis clases (ni en el código ni en la prueba de las cuatro pestañas) y se anota en «Avance»: quien una la segunda de las dos ramas (pantallas del 2d o este paquete) pone `<CabeceraCel />` y `<CampanaPc />` en la cabecera de Mis clases y suma `/mis-clases` a la prueba «está en las cuatro pestañas».

**Revisión del 2026-12-05** (agente aparte, Opus high; informe en `luma\research\revisiones\plan-2e-avisos-pantallas-2026-12-05.md`): sus 23 hallazgos están aplicados en las tareas 17 a 20. Lo que cambió de fondo: la bandeja se pide una sola vez aunque React monte dos veces (modo estricto de `next dev`) y marca vistos solo los avisos que enseñó; la oferta en pie lleva su contador aunque ya se haya visto; el número de la campana se pone al día al cambiar de página y al volver a la app; cada prueba de navegador que gasta avisos nuevos tiene su alumna; «Dijo que no» deja el interruptor como estaba la cuenta (ver la tarea 19).

**Puerto.** Las pruebas de navegador de estas tareas van con **`E2E_PORT=3104`** (`535eecf`: cada sesión usa el suyo). Se corren sin avisar al usuario. Donde otra parte de este plan diga «puerto 3100» o «avisar al usuario», ya no vale.

**Comprobación visual** (cada tarea de pantalla, antes de pedir su revisión): captura a 390 y a 1280 px de la app (con `E2E_PORT=3104`) junto a la pantalla del dibujo (`_local-r4-compartidas.html` o `_local-2f-pantallas.html`, abriendo la pantalla que diga la tarea), y los valores del CSS de arriba. Las pruebas en verde no bastan.

**Cruces con otras sesiones:**

- **2f-cuenta** (`reservas-2f`): sus tareas 11, 13, 14 y 15 agregan renglones a `MENU` en `src/lib/alumna/menu.ts` (`datos` grupo `tu` orden 10; `instalar`, `escribenos` y `politicas` en `ayuda`, órdenes 10, 20 y 30). La 19 de aquí **agrega** el de Avisos (grupo `tu`, orden 20) sin quitar ninguno. Su tarea 15 cambia `src/app/alumna/(app)/cuenta/page.tsx`, igual que la 17 (una línea: la cabecera). Su spec cambia renglones pegados a los de `7ee3b1e`: al unir la segunda, conservar lo de las dos. Si para la 19 ya está unida su cabecera con «regresar» (`src/components/alumna/cuenta/cabeza.tsx`), usarla en lugar de la de la tarea 19.
- **2d** (`reservas-2d`): cuando exista `src/app/alumna/(app)/mis-clases/page.tsx` (ver «Antes de la tarea 17»), su cabecera de celular pasa a `<CabeceraCel />` y su renglón del título suma la campana al final.
- **Al unir con el 2f:** `src/app/alumna/alumna.css` y `tests/e2e/alumna-helpers.ts` cambian en las dos ramas (las dos agregan al final): choque de texto sencillo, conservar los dos lados.
- **2e-espera:** «Tomar mi lugar» de la bandeja solo lleva al `href` del aviso (`/clase/<id>`); tomar el lugar es suyo.

---

### Task 17: La bandeja en el servidor y la campana

**Files:**
- Create: `src/lib/avisos/bandeja-vista.ts`, `src/components/alumna/avisos/avisos-contexto.tsx`, `src/components/alumna/avisos/bandeja.tsx`, `src/components/alumna/avisos/campana.tsx`, `src/components/alumna/cabecera-cel.tsx`, `tests/avisos-bandeja-vista.test.ts`, `tests/e2e/avisos.alumna.ts` (no confundir con `tests/e2e/avisos.spec.ts`, que es del panel)
- Modify: `src/lib/avisos/bandeja.ts`, `src/app/alumna/_acciones/avisos.ts`, `src/app/alumna/(app)/layout.tsx`, `src/app/alumna/(app)/horario-con-cuenta.tsx`, `src/app/alumna/(app)/paquetes/page.tsx`, `src/app/alumna/(app)/cuenta/page.tsx`, `src/app/alumna/(app)/mis-clases/page.tsx` (solo si ya existe), `src/components/alumna/horario/horario-view.tsx` (el renglón del título de computadora), `src/components/alumna/shell.tsx` (quitar `bell`), `src/app/alumna/alumna.css`, `scripts/e2e-prepare.ts`, `tests/e2e/alumna-helpers.ts`, `tests/e2e/reservar.alumna.setup.ts`, `tests/avisos-bandeja.test.ts`, `tests/alumna-avisos-acciones.test.ts`

- [ ] **Step 1: La prueba de las funciones de la vista.** `tests/avisos-bandeja-vista.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { cuandoLlego, iconoDe, quedaParaTomarlo } from '@/lib/avisos/bandeja-vista';

// Cancún no cambia de horario: UTC−5.
const NOW = new Date('2026-11-30T12:12:00Z'); // lunes 30 nov, 7:12 AM en Cancún

describe('cuándo llegó', () => {
  it('ahora, minutos, horas, ayer, la semana y lo de antes', () => {
    expect(cuandoLlego(new Date('2026-11-30T12:11:40Z'), NOW)).toBe('Ahora');
    expect(cuandoLlego(new Date('2026-11-30T12:09:00Z'), NOW)).toBe('Hace 3 min');
    expect(cuandoLlego(new Date('2026-11-30T06:30:00Z'), NOW)).toBe('Hace 5 h'); // 1:30 AM del mismo día
    expect(cuandoLlego(new Date('2026-11-30T04:00:00Z'), NOW)).toBe('Ayer'); // domingo 29, 11:00 PM
    expect(cuandoLlego(new Date('2026-11-28T15:00:00Z'), NOW)).toBe('Sáb 28');
    expect(cuandoLlego(new Date('2026-11-24T15:00:00Z'), NOW)).toBe('Mar 24'); // 6 días
    expect(cuandoLlego(new Date('2026-11-23T15:00:00Z'), NOW)).toBe('23 nov'); // 7 días o más
    expect(cuandoLlego(new Date('2026-10-03T15:00:00Z'), NOW)).toBe('3 oct');
  });
});

describe('el ícono de cada aviso', () => {
  it('uno por tipo; lo desconocido, la campana', () => {
    expect(iconoDe('recordatorio')).toBe('reloj');
    expect(iconoDe('lugar_liberado')).toBe('boleto');
    expect(iconoDe('lugar_para_todas')).toBe('boleto');
    expect(iconoDe('tiempo_acabado')).toBe('reloj');
    expect(iconoDe('clase_cancelada')).toBe('cal');
    expect(iconoDe('reserva_hecha')).toBe('check');
    expect(iconoDe('reserva_cambiada')).toBe('check');
    expect(iconoDe('pausa_aceptada')).toBe('copo');
    expect(iconoDe('pausa_no_aceptada')).toBe('copo');
    expect(iconoDe('paquete_vence')).toBe('capas');
    expect(iconoDe('pocas_clases')).toBe('capas');
    expect(iconoDe('meta')).toBe('estrella');
    expect(iconoDe('otro')).toBe('campana');
  });
});

describe('cuánto le queda a la oferta', () => {
  it('en minutos hacia arriba; sin oferta o ya vencida, nada', () => {
    expect(quedaParaTomarlo(new Date('2026-11-30T12:39:00Z'), NOW)).toBe('Te quedan 27 min para tomarlo');
    expect(quedaParaTomarlo(new Date('2026-11-30T12:12:30Z'), NOW)).toBe('Te queda 1 min para tomarlo');
    expect(quedaParaTomarlo(new Date('2026-11-30T12:12:00Z'), NOW)).toBeNull();
    expect(quedaParaTomarlo(null, NOW)).toBeNull();
  });
});
```

- [ ] **Step 2:** `P test tests/avisos-bandeja-vista.test.ts` → FAIL (el archivo no existe).

- [ ] **Step 3: Las funciones.** `src/lib/avisos/bandeja-vista.ts` (sin base ni navegador: lo usan el servidor y la pantalla):

```ts
import { MONTHS, daysBetween, studioDate, weekdayOf } from '@/lib/booking/time';

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** «Ahora», «Hace 3 min», «Hace 5 h» (el mismo día), «Ayer», «Sáb 28» (menos de 7 días) o «3 oct» (`avisosDe` del diseño). */
export function cuandoLlego(at: Date, now: Date): string {
  const min = Math.floor((now.getTime() - at.getTime()) / 60_000);
  const dia = studioDate(at);
  const dias = daysBetween(dia, studioDate(now));
  if (dias === 0) return min < 1 ? 'Ahora' : min < 60 ? `Hace ${min} min` : `Hace ${Math.floor(min / 60)} h`;
  if (dias === 1) return 'Ayer';
  const [, m, d] = dia.split('-').map(Number);
  return dias < 7 ? `${DIAS_CORTOS[weekdayOf(dia)]} ${d}` : `${d} ${MONTHS[m - 1]}`;
}

export type IconoAviso = 'reloj' | 'boleto' | 'cal' | 'check' | 'copo' | 'capas' | 'estrella' | 'campana';

const ICONOS: Record<string, IconoAviso> = {
  recordatorio: 'reloj',
  lugar_liberado: 'boleto',
  lugar_para_todas: 'boleto',
  tiempo_acabado: 'reloj',
  clase_cancelada: 'cal',
  reserva_hecha: 'check',
  reserva_cambiada: 'check',
  pausa_aceptada: 'copo',
  pausa_no_aceptada: 'copo',
  paquete_vence: 'capas',
  pocas_clases: 'capas',
  meta: 'estrella',
};

/** El ícono de línea de cada aviso (`avFila` con `iconF: 'punto'`). */
export const iconoDe = (kind: string): IconoAviso => ICONOS[kind] ?? 'campana';

/** «Te quedan 27 min para tomarlo» mientras la oferta siga en pie (minutos hacia arriba). */
export function quedaParaTomarlo(hasta: Date | null, now: Date): string | null {
  if (!hasta) return null;
  const ms = hasta.getTime() - now.getTime();
  if (ms <= 0) return null;
  const min = Math.ceil(ms / 60_000);
  return min === 1 ? 'Te queda 1 min para tomarlo' : `Te quedan ${min} min para tomarlo`;
}
```

Confirmar antes que `daysBetween(from, to)` de `src/lib/booking/time.ts` da `to − from` en días (su prueba está en `tests/booking-time.test.ts`); si es al revés, cambiar el orden de los argumentos, no la prueba.

- [ ] **Step 4:** `P test tests/avisos-bandeja-vista.test.ts` → PASS.

- [ ] **Step 5: Abrir la bandeja (servidor), la prueba.** En `tests/avisos-bandeja.test.ts`, sumar a la importación `abrirBandeja` y `marcarVistos`. Del archivo `tests/avisos-vigencia.test.ts` se traen **solo** las piezas de la lista de espera: las importaciones de `makeClass`, `fillClass`, `joinWaitlist`, `waitlistEntry`, `at` y `alumna`, y de su `beforeEach` lo que arma el estudio (`makeStudio`, `grantPackage` para Sofía y `SISTEMA`), guardado en un `studio` de este archivo. **Se quedan** el `aviso(…)` y el `NOW` de `avisos-bandeja.test.ts` (16:00 UTC, 11:00 en Cancún): no copiar los de `avisos-vigencia.test.ts`, que se llaman igual. Agregar:

```ts
describe('abrir la bandeja', () => {
  it('trae la lista como está, sin cambiar nada', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items.map((i) => [i.title, i.read])).toEqual([['Aviso b', false], ['Aviso a', false]]);
    expect(vista.nuevos).toBe(2);
    expect(await unreadCount(db, sofia)).toBe(2);
  });

  it('marcar vistos deja vistos solo los que enseñó: uno que llega en medio sigue nuevo', async () => {
    await aviso(sofia, 'a', 30);
    const vista = await abrirBandeja(db, sofia, NOW);
    await aviso(sofia, 'llegó en medio', 1);
    await marcarVistos(db, sofia, vista, NOW);
    expect(await unreadCount(db, sofia)).toBe(1);
    const otra = await abrirBandeja(db, sofia, NOW);
    expect(otra.items.filter((i) => !i.read).map((i) => i.title)).toEqual(['Aviso llegó en medio']);
  });

  it('con la lista llena (50), también deja vistos los de más abajo, que no caben', async () => {
    for (let i = 0; i < 51; i++) await aviso(sofia, `n${i}`, 60 + i);
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items).toHaveLength(50);
    await marcarVistos(db, sofia, vista, NOW);
    expect(await unreadCount(db, sofia)).toBe(0);
  });

  it('«Se liberó tu lugar» trae hasta cuándo mientras la oferta siga en pie, vista o no', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const vence = at('2026-11-23', '11:30'); // NOW es 11:00 en Cancún: le quedan 30 min
    await db.update(waitlistEntry).set({ status: 'ofrecida', offeredAt: NOW, offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}:${NOW.getTime()}`, createdAt: NOW });
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items[0].ofertaHasta).toEqual(vence);
    await marcarVistos(db, sofia, vista, NOW);
    expect((await abrirBandeja(db, sofia, NOW)).items[0].ofertaHasta).toEqual(vence);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect((await abrirBandeja(db, sofia, NOW)).items[0].ofertaHasta).toBeNull();
  });
});
```

(Confirmar la firma de `aviso(…)` de `avisos-bandeja.test.ts`: aquí se usa como `aviso(alumna, nombre, minutosAntes)` con título «Aviso <nombre>». Si es otra, ajustar las llamadas, no el helper.)

En `tests/alumna-avisos-acciones.test.ts`, con el mismo armado que sus pruebas de `markAllNoticesReadAction`: `abrirAvisosAction({ marcar: true })` devuelve `{ ok: true, data: { items, nuevos } }` con los nuevos todavía como nuevos (`nuevos` 2) y deja `unreadCount` en 0; con `{ marcar: 'sí' }` (no booleano) no marca; sin sesión, el error de sesión de `runAlumnaAction`. Y `avisosNuevosAction()` devuelve `{ ok: true, data: 2 }` con dos sin ver.

- [ ] **Step 6:** `P test tests/avisos-bandeja.test.ts tests/alumna-avisos-acciones.test.ts` → FAIL.

- [ ] **Step 7: `abrirBandeja`, `marcarVistos` y sus acciones.** En `src/lib/avisos/bandeja.ts` (importar `deliverableUntil` de `./vigencia`, que no importa `bandeja.ts`: no hay ciclo; y `inArray`, `lt`, `or` de `drizzle-orm`):

```ts
export type BandejaItem = InboxItem & { ofertaHasta: Date | null };
export type BandejaVista = { items: BandejaItem[]; nuevos: number };

const BANDEJA_MAX = 50;

/**
 * Lo que enseña la bandeja (la campana, Tus avisos y la página de computadora), sin cambiar nada: los 50 más nuevos, con
 * `read` como está (así salen «Nuevos»). «Se liberó tu lugar» trae hasta cuándo sirve la oferta mientras siga en pie,
 * aunque ya se haya visto (la spec no pide que sea nuevo; `deliverableUntil` ya corta a las 24 h).
 */
export async function abrirBandeja(db: DbOrTx, studentId: string, now: Date): Promise<BandejaVista> {
  const rows = await db
    .select()
    .from(studentNotification)
    .where(eq(studentNotification.studentId, studentId))
    .orderBy(desc(studentNotification.createdAt), desc(studentNotification.id))
    .limit(BANDEJA_MAX);
  const items = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      href: r.href,
      read: r.readAt !== null,
      createdAt: r.createdAt,
      ofertaHasta: r.kind === 'lugar_liberado' ? await deliverableUntil(db, r, now) : null,
    })),
  );
  return { items, nuevos: items.filter((i) => !i.read).length };
}

/**
 * La alumna ya vio `vista`: quedan vistos **sus** nuevos, no «todos» (un aviso que el ciclo de envío escribe entre la
 * lectura y esto sigue nuevo). Si la lista venía llena, también los de más abajo, que no caben y nunca se enseñarían.
 */
export async function marcarVistos(db: DbOrTx, studentId: string, vista: BandejaVista, now: Date): Promise<void> {
  const ids = vista.items.filter((i) => !i.read).map((i) => i.id);
  const corte = vista.items.length === BANDEJA_MAX ? vista.items[vista.items.length - 1].createdAt : null;
  if (!ids.length && !corte) return;
  const cuales = corte
    ? ids.length
      ? or(inArray(studentNotification.id, ids), lt(studentNotification.createdAt, corte))
      : lt(studentNotification.createdAt, corte)
    : inArray(studentNotification.id, ids);
  await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt), cuales));
}
```

En `src/app/alumna/_acciones/avisos.ts`:

```ts
/**
 * La bandeja (campana, Tus avisos, página de computadora). `marcar`: la está viendo; quedan vistos los nuevos que se
 * enseñan, y la respuesta los trae todavía como nuevos (así salen en «Nuevos»).
 */
export async function abrirAvisosAction(opts: unknown): Promise<ActionResult<BandejaVista>> {
  const marcar = typeof opts === 'object' && opts !== null && (opts as { marcar?: unknown }).marcar === true;
  return runAlumnaAction(async (alumna) => {
    const now = new Date();
    const vista = await abrirBandeja(db, alumna.id, now);
    if (marcar) await marcarVistos(db, alumna.id, vista, now);
    return vista;
  });
}

/** El número de la campana, al cambiar de página o al volver a la app. */
export async function avisosNuevosAction(): Promise<ActionResult<number>> {
  return runAlumnaAction((alumna) => unreadCount(db, alumna.id));
}
```

(importar `abrirBandeja`, `marcarVistos`, `unreadCount` y el tipo `BandejaVista`; confirmar que `runAlumnaAction` acepta una función `async`, como las demás acciones de ese archivo). `ActionResult` (`src/lib/action-result.ts`) es `{ ok: true; data: T } | { ok: false; … }`: en el navegador se lee `r.data`. Sumar `abrirBandeja`, `marcarVistos`, `abrirAvisosAction`, `avisosNuevosAction` y `BandejaVista` a «Nombres que usan los paquetes siguientes».

- [ ] **Step 8:** `P test tests/avisos-bandeja.test.ts tests/alumna-avisos-acciones.test.ts tests/avisos-bandeja-vista.test.ts` → PASS. `P exec tsc --noEmit`. Commit: «Avisos: abrir la bandeja con la oferta en pie y lo que la pantalla escribe».

- [ ] **Step 9: El número de nuevos, compartido.** `src/components/alumna/avisos/avisos-contexto.tsx`:

```tsx
'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { avisosNuevosAction } from '@/app/alumna/_acciones/avisos';
import { setBadge } from '@/components/alumna/avisos/push-cliente';

type Ctx = { unread: number; setUnread: (n: number) => void };
const AvisosCtx = createContext<Ctx>({ unread: 0, setUnread: () => undefined });

/**
 * El número de la campana. Arranca con el que lee el layout; al abrir la bandeja baja a 0 sin recargar. El layout **no**
 * se vuelve a pedir al navegar entre páginas que lo comparten, así que el número se pide otra vez al cambiar de página y
 * al volver a la app (un aviso que llegó con la app abierta prende el punto), y el del ícono (`setBadge`) se pone igual.
 */
export function AvisosProvider({ unread, children }: { unread: number; children: React.ReactNode }) {
  const [n, setN] = useState(unread);
  const [visto, setVisto] = useState(unread);
  // Si el layout se vuelve a pintar (router.refresh, una acción que revalida), trae el número del servidor.
  if (visto !== unread) {
    setVisto(unread);
    setN(unread);
  }
  const pathname = usePathname();
  const primera = useRef(true);
  useEffect(() => {
    let vivo = true;
    const pedir = () =>
      void avisosNuevosAction()
        .then((r) => {
          if (!vivo || !r.ok) return;
          setN(r.data);
          setBadge(r.data);
        })
        .catch(() => undefined);
    // En la primera pintura el número ya viene del layout. Después, cada cambio de página lo pide. Va después de la
    // bandeja de la página nueva (los efectos de los hijos corren antes y las acciones van en fila): llega ya marcado.
    if (primera.current) primera.current = false;
    else pedir();
    const alVolver = () => {
      if (document.visibilityState === 'visible') pedir();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [pathname]);
  return <AvisosCtx.Provider value={{ unread: n, setUnread: setN }}>{children}</AvisosCtx.Provider>;
}

export const useAvisos = () => useContext(AvisosCtx);
```

En `src/app/alumna/(app)/layout.tsx`, envolver el `<AlumnaShell …>` en `<AvisosProvider unread={unread}>` (el `PushSync` se queda como está) y borrar del comentario «y `bell` (la campana, 2e)»: la campana no va por el hueco. En `src/components/alumna/shell.tsx`, quitar la prop `bell` y su `{bell}` (nadie la usa; revisar con `grep -rn "bell=" src`).

- [ ] **Step 10: La bandeja (navegador).** `src/components/alumna/avisos/bandeja.tsx`. Lo que pinta, del dibujo (`bandeja`, `avFila` con `iconF: 'punto'`, `bandejaF`):
  - **Lista:** «Nuevos» y «Antes» (si no hay nuevos, «Ya los viste»), cada una con `ET`; en la página van en tarjeta blanca (`.av-l.tj`: padding 2px 16px), en la campana sin tarjeta (`corto`). Cada aviso es un `<Link href={item.href}>` (`.av-b`: flex, gap 12, padding 14px 0, alineado arriba), con línea fina arriba salvo el primero (`.av-f`). El ícono de línea de 20 px en una caja de 24 (`.av-i.li`), con el punto tierra de 8 px arriba a la derecha (`.nb.pt`: top −3, right −4, aro de 2 px del color de la tarjeta) si es nuevo. Título (`font-medium`, `font-semibold` si es nuevo), texto (`text-sm text-(--a-txt2)`), y a la derecha cuándo (`cuandoLlego`, 12 px, sin cortar, padding-top 3). Con oferta en pie, bajo el texto, el reloj de 14 px y `quedaParaTomarlo` en tierra (`.av-u`: `text-em font-medium`, gap 5), puesto al día cada 30 s; en la página (no `corto`), abajo «Tomar mi lugar» (`AButton` chico, `href` del aviso; `.av-acc`: padding 0 0 14px 36px).
  - **Ninguno:** el círculo de 56 px con la campana (`.e-ico`), «Aquí llegan tus avisos.» y «Te avisamos de tus clases, de tu lugar en la lista de espera y de tu paquete.» (`.av-vacio`: centrado, gap 8, padding 40px 16px; en la campana 24px 8px).
  - **Cargando:** nada el primer segundo; después, `aria-busy`, «Cargando tus avisos…» solo para el lector y tres renglones de esqueleto (círculo de 36 y dos barras: 160/190/140 × 14 y 210/170/230 × 10; `.f2-sk`: `rgba(44,44,44,.09)`, redondeado, late 1.2 s y quieto con `motion-reduce`), en tarjeta blanca en la página y sin tarjeta en la campana (`.f2-avk`).
  - **Error:** `role="alert"`, el círculo con el ícono de sin red (`WifiOff`), «No pudimos cargar tus avisos.» (medio), «Revisa tu internet y vuelve a intentar.» (`text-sm`, gris) y «Reintentar» (`AButton variant="outline" size="sm"`, 12 px arriba), que vuelve a pedir.

```tsx
'use client';

import { Bell, CalendarDays, Check, Clock, Layers, Snowflake, Star, Ticket, WifiOff, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { abrirAvisosAction } from '@/app/alumna/_acciones/avisos';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { AButton, aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import type { BandejaItem, BandejaVista } from '@/lib/avisos/bandeja';
import type { ActionResult } from '@/lib/action-result';
import { cuandoLlego, iconoDe, quedaParaTomarlo, type IconoAviso } from '@/lib/avisos/bandeja-vista';
import { cn } from '@/lib/utils';

const ICONO: Record<IconoAviso, LucideIcon> = { reloj: Clock, boleto: Ticket, cal: CalendarDays, check: Check, copo: Snowflake, capas: Layers, estrella: Star, campana: Bell };

type Estado = { fase: 'cargando'; lento: boolean } | { fase: 'error' } | { fase: 'lista'; items: BandejaItem[]; nuevos: number };

/**
 * La bandeja. `marcar`: quien la ve la deja vista (el número de la campana y del ícono bajan a 0). `corto`: la de la campana.
 * La petición se guarda en un `ref`: en `next dev` React monta dos veces (modo estricto) y una segunda petición ya
 * llegaría vista, sin «Nuevos». Los `ref` sobreviven a ese doble montaje; «Reintentar» la reemplaza.
 */
export function Bandeja({ marcar, corto = false, onNuevos }: { marcar: boolean; corto?: boolean; onNuevos?: (n: number) => void }) {
  const { setUnread } = useAvisos();
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando', lento: false });
  const [now, setNow] = useState(() => new Date());
  const [intento, setIntento] = useState(0);
  const pedido = useRef<Promise<ActionResult<BandejaVista>> | null>(null);
  const avisar = useRef(onNuevos);
  avisar.current = onNuevos;

  useEffect(() => {
    let vivo = true;
    pedido.current ??= abrirAvisosAction({ marcar });
    const lento = setTimeout(() => {
      if (vivo) setEstado((e) => (e.fase === 'cargando' ? { fase: 'cargando', lento: true } : e));
    }, 1_000);
    pedido.current
      .then((r) => {
        if (!vivo) return;
        if (!r.ok) return setEstado({ fase: 'error' });
        setNow(new Date());
        setEstado({ fase: 'lista', items: r.data.items, nuevos: r.data.nuevos });
        avisar.current?.(r.data.nuevos);
        if (marcar) {
          setUnread(0);
          setBadge(0);
        }
      })
      .catch(() => {
        if (vivo) setEstado({ fase: 'error' });
      })
      .finally(() => clearTimeout(lento));
    return () => {
      vivo = false;
      clearTimeout(lento);
    };
  }, [intento, marcar, setUnread]);

  const reintentar = () => {
    pedido.current = null;
    setEstado({ fase: 'cargando', lento: false });
    setIntento((i) => i + 1);
  };

  // El contador de la oferta se pone al día solo.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (estado.fase === 'cargando') {
    if (!estado.lento) return <div aria-busy="true" className="min-h-16" />;
    return (
      <div aria-busy="true" className={cn('flex flex-col', corto ? 'px-1' : 'rounded-[24px] bg-(--a-card) px-4 py-1.5 shadow-(--a-card-shadow)')}>
        <span className="sr-only">Cargando tus avisos…</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex min-h-16 items-center gap-3">
            <i className="a-sk size-9 rounded-full" />
            <span className="flex flex-col gap-1.5">
              <i className="a-sk h-3.5 rounded-full" style={{ width: [160, 190, 140][i] }} />
              <i className="a-sk h-2.5 rounded-full" style={{ width: [210, 170, 230][i] }} />
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (estado.fase === 'error') {
    return (
      <div role="alert" className={cn('flex flex-col items-center gap-2 text-center', corto ? 'px-2 py-6' : 'px-4 py-10')}>
        <span className="grid size-14 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
          <WifiOff aria-hidden className="size-6" strokeWidth={1.6} />
        </span>
        <p className="font-medium">No pudimos cargar tus avisos.</p>
        <p className="text-sm text-(--a-txt2)">Revisa tu internet y vuelve a intentar.</p>
        <AButton variant="outline" size="sm" className="mt-3" onClick={reintentar}>
          Reintentar
        </AButton>
      </div>
    );
  }

  const { items } = estado;
  if (items.length === 0) {
    return (
      <div className={cn('flex flex-col items-center gap-2 text-center', corto ? 'px-2 py-6' : 'px-4 py-10')}>
        <span className="grid size-14 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
          <Bell aria-hidden className="size-6" strokeWidth={1.6} />
        </span>
        <p className="font-medium">Aquí llegan tus avisos.</p>
        <p className="text-sm text-(--a-txt2)">Te avisamos de tus clases, de tu lugar en la lista de espera y de tu paquete.</p>
      </div>
    );
  }

  const nuevos = items.filter((i) => !i.read);
  const antes = items.filter((i) => i.read);
  const lista = (titulo: string, grupo: BandejaItem[]) => (
    <section className="flex flex-col gap-2.5" aria-label={titulo}>
      <p className={cn(ET, 'pl-1')}>{titulo}</p>
      <ul className={cn('flex flex-col', !corto && 'rounded-[24px] bg-(--a-card) px-4 py-0.5 shadow-(--a-card-shadow)')}>
        {grupo.map((item) => (
          <Fila key={item.id} item={item} nuevo={!item.read} corto={corto} now={now} />
        ))}
      </ul>
    </section>
  );
  return (
    <div className="flex flex-col gap-2.5">
      {nuevos.length ? lista('Nuevos', nuevos) : null}
      {antes.length ? lista(nuevos.length ? 'Antes' : 'Ya los viste', antes) : null}
    </div>
  );
}

function Fila({ item, nuevo, corto, now }: { item: BandejaItem; nuevo: boolean; corto: boolean; now: Date }) {
  const Icono = ICONO[iconoDe(item.kind)];
  const queda = quedaParaTomarlo(item.ofertaHasta, now);
  return (
    <li className="border-t border-(--a-hair) first:border-t-0">
      <Link href={item.href} className="flex w-full items-start gap-3 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <span className="relative mt-px grid size-6 shrink-0 place-items-center">
          <Icono aria-hidden className="size-5" strokeWidth={1.6} />
          {nuevo ? <i aria-hidden className="absolute -top-[3px] -right-1 size-2 rounded-full bg-em shadow-[0_0_0_2px_var(--a-card)]" /> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className={cn('font-medium', nuevo && 'font-semibold')}>
            {nuevo ? <span className="sr-only">Nuevo: </span> : null}
            {item.title}
          </b>
          {item.body ? <span className="text-sm text-(--a-txt2)">{item.body}</span> : null}
          {queda ? (
            <span className="inline-flex items-center gap-[5px] text-sm font-medium text-em">
              <Clock aria-hidden className="size-3.5" strokeWidth={1.6} />
              {queda}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 pt-[3px] text-xs whitespace-nowrap text-(--a-txt2)">{cuandoLlego(item.createdAt, now)}</span>
      </Link>
      {queda && !corto ? (
        <div className="pb-3.5 pl-9">
          <Link href={item.href} className={aButton({ size: 'sm' })}>
            Tomar mi lugar
          </Link>
        </div>
      ) : null}
    </li>
  );
}
```

(`avisar.current = onNuevos` en el cuerpo: si `react-hooks` lo marca, pasarlo a un `useEffect` sin dependencias. `setUnread` es el `setN` de `useState`: no cambia entre pinturas.) Antes de escribirlo, confirmar en `src/app/alumna/alumna.css` y `src/app/globals.css` los nombres de las variables (`--a-card`, `--a-card-shadow`, `--a-hair`, `--a-txt2`) y de los colores (`ink`, `em`, `bg-background`): son los que usa `cuenta/page.tsx`. Si `aButton` no acepta `size: 'sm'` con un `Link`, usar el `className` como en `cuenta/page.tsx`. En `src/app/alumna/alumna.css`, el esqueleto:

```css
/* El esqueleto de la bandeja (`.f2-sk` del diseño 2f). */
.a-sk { display: block; flex: none; background: rgb(44 44 44 / 0.09); animation: a-late 1.2s ease-in-out infinite alternate; }
@keyframes a-late { from { opacity: 1; } to { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .a-sk { animation: none; } }
```

(confirmar contra `@keyframes f2-late` de `fuente\mas-2f.css` y copiar sus valores si son otros).

- [ ] **Step 11: La campana.** `src/components/alumna/avisos/campana.tsx`. Del dibujo: botón redondo de 44 px, blanco con la sombra de tarjeta, la campana de 20 px (trazo 1.6); el punto de 8 px en tierra arriba a la derecha (top 7, right 8, aro de 2 px blanco) si hay nuevos; su nombre «Tus avisos» y, con nuevos, «Tus avisos, 2 nuevos» (`campB`). En computadora, abierta: carbón con la campana marfil (`.camp.on`) y al pasar el cursor, arena; la bandeja en un panel de 400 px, radio 24, blanco, sombra `0 24px 80px rgba(44,44,44,.22), 0 0 0 1px rgba(44,44,44,.06)`, alineado a la derecha de la campana y 12 px abajo, hasta `100dvh − 150px` de alto (`.av-panel.de-fila`), que crece desde la campana (`l-crece`, .28 s; sin animación con `motion-reduce`). Arriba «Tus avisos» (`t3`) con «N nuevos» abajo y la ✕ (círculo chico); abajo, con línea fina, la liga «Elegir qué me avisan» con la campana de 18 px (`.avp-*`). Se cierra con la ✕, con Escape (el foco vuelve a la campana) y al tocar fuera. Al abrirse carga con `marcar: true`.

```tsx
'use client';

import { Bell, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { Bandeja } from '@/components/alumna/avisos/bandeja';
import { aInlineLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

const REDONDA = 'relative grid size-11 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink';

function Punto() {
  return <i aria-hidden className="absolute top-[7px] right-2 size-2 rounded-full bg-em shadow-[0_0_0_2px_var(--a-card)]" />;
}

const nombre = (n: number) => (n ? `Tus avisos, ${n} ${n === 1 ? 'nuevo' : 'nuevos'}` : 'Tus avisos');

/** La ✕ de Tus avisos regresa solo si se llegó desde la campana (dentro de LÜMA); si no, a Reservar. */
const DESDE_CAMPANA = 'luma-avisos-desde-campana';

/** Celular: la campana de la cabecera lleva a Tus avisos (la bandeja crece desde ella). */
export function CampanaCel() {
  const { unread } = useAvisos();
  return (
    <Link href="/avisos" aria-label={nombre(unread)} onClick={() => sessionStorage.setItem(DESDE_CAMPANA, '1')} className={REDONDA}>
      <Bell aria-hidden className="size-5" strokeWidth={1.6} />
      {unread ? <Punto /> : null}
    </Link>
  );
}

/**
 * Celular, en Tus avisos: la ✕ en el lugar de la campana, que regresa a donde estaba **dentro de LÜMA**. `history.length`
 * no sirve: cuenta lo de toda la pestaña, y si llegó desde su correo la sacaría de la app. Se lee la marca de
 * `CampanaCel` una vez y se borra (el `if` aguanta el doble efecto del modo estricto).
 */
export function CerrarAvisos() {
  const router = useRouter();
  const desdeCampana = useRef(false);
  useEffect(() => {
    if (sessionStorage.getItem(DESDE_CAMPANA) === '1') {
      desdeCampana.current = true;
      sessionStorage.removeItem(DESDE_CAMPANA);
    }
  }, []);
  return (
    <button type="button" aria-label="Cerrar tus avisos" onClick={() => (desdeCampana.current ? router.back() : router.push('/'))} className={REDONDA}>
      <X aria-hidden className="size-5" strokeWidth={1.6} />
    </button>
  );
}

/** Computadora: al final del renglón del título; abre la bandeja sin cambiar de página. */
export function CampanaPc({ className }: { className?: string }) {
  const { unread } = useAvisos();
  const [abierta, setAbierta] = useState(false);
  const [nuevos, setNuevos] = useState(0);
  const panelId = useId();
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierta(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierta]);

  return (
    <div ref={caja} className={cn('relative hidden lg:block', className)}>
      <button
        ref={boton}
        type="button"
        aria-label={nombre(unread)}
        aria-expanded={abierta}
        aria-controls={panelId}
        onClick={() => {
          // «N nuevos» sale desde el primer momento (con el número de la campana) y luego toma el de la respuesta.
          if (!abierta) setNuevos(unread);
          setAbierta((a) => !a);
        }}
        className={cn(REDONDA, abierta ? 'bg-ink text-background' : 'hover:bg-(--a-sand)')}
      >
        <Bell aria-hidden className="size-5" strokeWidth={1.6} />
        {unread && !abierta ? <Punto /> : null}
      </button>
      {abierta ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="Tus avisos"
          className="a-crece absolute top-[calc(100%+12px)] right-0 z-30 flex max-h-[calc(100dvh-150px)] w-[400px] flex-col overflow-hidden rounded-[24px] bg-(--a-card) shadow-[0_24px_80px_rgb(44_44_44/0.22),0_0_0_1px_rgb(44_44_44/0.06)]"
        >
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-1">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-heading text-xl leading-tight">Tus avisos</h2>
              {nuevos ? <span className="text-sm text-(--a-txt2)">{nuevos} {nuevos === 1 ? 'nuevo' : 'nuevos'}</span> : null}
            </div>
            <button type="button" aria-label="Cerrar" onClick={() => setAbierta(false)} className="grid size-9 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.25)] outline-none focus-visible:ring-2 focus-visible:ring-ink">
              <X aria-hidden className="size-4" strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex flex-col gap-1 overflow-y-auto px-5 pb-1">
            <Bandeja marcar corto onNuevos={setNuevos} />
          </div>
          <div className="border-t border-(--a-hair) px-5 pt-1 pb-2">
            <Link href="/cuenta/avisos" className={cn(aInlineLink, 'inline-flex min-h-11 items-center gap-2')}>
              <Bell aria-hidden className="size-[18px]" strokeWidth={1.6} />
              Elegir qué me avisan
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
```

La arena es `--a-sand` (la usa `side-menu.tsx`). Confirmar el tamaño de `t3` en `linea.css` contra el `text-xl` del título del panel. En `src/app/alumna/alumna.css`:

```css
/* La bandeja de la campana crece desde ella (`l-crece` de la línea, .28 s, origen en la campana). */
.a-crece { transform-origin: calc(100% - 22px) -20px; animation: a-crece 0.28s cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes a-crece { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .a-crece { animation: none; } }
```

(confirmar contra `@keyframes l-crece` de `linea.css` y copiar sus valores).

- [ ] **Step 12: La cabecera de celular.** `src/components/alumna/cabecera-cel.tsx`:

```tsx
import { CampanaCel, CerrarAvisos } from '@/components/alumna/avisos/campana';
import { Marca } from '@/components/alumna/marca';

/**
 * Arriba de Reservar, Mis clases, Paquetes y Cuenta en celular (`.cab` + `campCelTodas` del diseño): LÜMA, lo que traiga
 * la página (el filtro de coach en Reservar) y la campana a la derecha. En Tus avisos, la ✕ en su lugar.
 */
export function CabeceraCel({ children, cerrar = false }: { children?: React.ReactNode; cerrar?: boolean }) {
  return (
    <div className="flex min-h-11 items-center gap-3 lg:hidden">
      <Marca className="mr-auto" />
      {children}
      {cerrar ? <CerrarAvisos /> : <CampanaCel />}
    </div>
  );
}
```

Y en cada página, el `<Marca className="lg:hidden" />` (o el renglón de Reservar) pasa a `<CabeceraCel />`:
- `horario-con-cuenta.tsx`: `<div className="flex items-center justify-between gap-3 lg:hidden"><Marca />{coach}</div>` → `<CabeceraCel>{coach}</CabeceraCel>` (el filtro de coach queda entre LÜMA y la campana, como `x.cab` + `campana` en `barra3`).
- `paquetes/page.tsx` y `cuenta/page.tsx` (y `mis-clases/page.tsx` solo si ya existe): `<Marca className="lg:hidden" />` → `<CabeceraCel />` (quitar la importación de `Marca` si ya no se usa).

- [ ] **Step 13: La campana de computadora en el renglón del título** (`ponCamp` de `mas-comp2.js`: al final del renglón, después de «Por día / Semana»; si la página no tiene nada a la derecha, junto al título, al final del renglón):
- **Reservar:** en `src/components/alumna/horario/horario-view.tsx`, el renglón del título de computadora (el que trae «Por día / Semana»; buscarlo con `grep -n "Semana" src/components/alumna/horario/*.tsx`) suma `<CampanaPc />` como último hijo, con el mismo `gap` del renglón. Solo con cuenta (`cuenta` en sus props): sin cuenta no hay avisos.
- **Paquetes:** su `<header className="hidden … lg:flex">` pasa a `lg:flex-row lg:items-end lg:justify-between` con el título envuelto en un `<div className="flex flex-col gap-1.5">` y `<CampanaPc />` al final.
- **Tu cuenta:** su encabezado **no** es `hidden … lg:flex`: es `contents lg:flex lg:flex-col lg:gap-1.5` (en celular sus hijos fluyen en la columna). Para no cambiar el celular: el `header` pasa a `contents lg:flex lg:flex-row lg:items-end lg:justify-between`, lo que tenía adentro va en un `div` nuevo con `contents lg:flex lg:flex-col lg:gap-1.5`, y `<CampanaPc />` al final del `header`. Comparar la captura de 390 de Tu cuenta antes y después: debe ser la misma (más la campana de `CabeceraCel`).
- **Mis clases** (solo si ya existe): su `<header>` es `lg:flex lg:items-end lg:justify-between` en el plan del 2d; `<CampanaPc />` va al final, después de «Reservar otra clase» (envolver los dos en `<div className="flex items-center gap-3">`).
- Comprobar en la captura de 1280 que la campana queda en la misma altura y el mismo margen derecho en las cuatro (`.pc-tit>.camp{order:9}`).

- [ ] **Step 14: Lo de las pruebas: una alumna por prueba y por ancho.** Abrir la bandeja deja vistos sus avisos, y los dos proyectos corren uno tras otro (`workers: 1`) contra la misma base: si dos pruebas usan la misma alumna, la segunda ya no encuentra «2 nuevos». Por eso **Sofía no se usa aquí** y cada prueba que gasta los avisos nuevos (o cambia los interruptores) tiene la suya, una por ancho: `avisos-campana-*` (tarea 17), `avisos-pagina-*` (tarea 18) y `avisos-elegir-*` (tarea 19, sin avisos). Todas con la primera vez hecha (`datos`), como las de `CORREOS_2C`.

En `scripts/e2e-prepare.ts`, después del `for` de Nueva y Lucía:

```ts
    // El 2e-avisos (tests/e2e/avisos.alumna.ts): una alumna por prueba y por ancho, porque abrir la bandeja deja vistos sus
    // avisos. Van ya «enviados» (`deliveredAt`): el ciclo de envío del servidor de pruebas toma los que no lo tienen.
    const { studentNotification } = await import('../src/db/schema');
    for (const ancho of ['cel', 'compu']) {
      for (const uso of ['campana', 'pagina', 'elegir']) {
        const ana = otra(`avisos-${uso}-${ancho}@prueba.mx`, 'Ana');
        await db.insert(student).values(ana);
        if (uso === 'elegir') continue;
        const enviado = { deliveredAt: ahora, claimedAt: ahora };
        await db.insert(studentNotification).values([
          { studentId: ana.id, kind: 'pausa_aceptada', title: 'Aceptamos tu pausa', body: 'Tu paquete vuelve a correr el 10 dic.', href: '/paquetes', dedupeKey: `e2e:avisos:${uso}-${ancho}:1`, ...enviado },
          { studentId: ana.id, kind: 'pocas_clases', title: 'Te quedan 2 clases', body: 'Renueva cuando quieras.', href: '/paquetes', dedupeKey: `e2e:avisos:${uso}-${ancho}:2`, ...enviado },
        ]);
      }
    }
```

(si `studentNotification` ya se importa arriba, usar esa importación; confirmar en `src/lib/avisos/ciclo.ts` que el ciclo filtra por `deliveredAt` vacío.)

En `tests/e2e/alumna-helpers.ts`, después de `CORREOS_2C`:

```ts
/** El 2e-avisos: una sesión por prueba que gasta avisos nuevos (o cambia interruptores) y por ancho. */
export const AVISOS_USOS = ['campana', 'pagina', 'elegir'] as const;
export const sesionAvisos = (uso: (typeof AVISOS_USOS)[number], ancho: 'cel' | 'compu') => `tests/e2e/.auth/avisos-${uso}-${ancho}.json`;
export const CORREOS_AVISOS: Record<string, string> = Object.fromEntries(
  AVISOS_USOS.flatMap((uso) => (['cel', 'compu'] as const).map((ancho) => [sesionAvisos(uso, ancho), `avisos-${uso}-${ancho}@prueba.mx`])),
);
```

Y en `tests/e2e/reservar.alumna.setup.ts`, que guarda las sesiones de `CORREOS_2C`: importar `CORREOS_AVISOS` y recorrer `Object.entries({ ...CORREOS_2C, ...CORREOS_AVISOS })` (cambiar el comentario: «Las alumnas de las pruebas del 2c y del 2e-avisos…»).

- [ ] **Step 15: La prueba de navegador.** `tests/e2e/avisos.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ANCHOS, revisarAccesibilidad, sesionAvisos, visit } from './alumna-helpers';

// Cada ancho con su alumna (paso 14): las pruebas no dependen del orden ni del otro proyecto.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la campana (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('campana', ancho) });
    test.beforeEach(({ page }, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    // Sin Mis clases mientras no exista su página (ver «Antes de la tarea 17»); quien la una la suma aquí.
    test('está en las pestañas y dice cuántos nuevos hay', async ({ page }) => {
      for (const ruta of ['/', '/paquetes', '/cuenta']) {
        await visit(page, ruta);
        const campana = page.getByRole(ancho === 'compu' ? 'button' : 'link', { name: /^Tus avisos/ }).filter({ visible: true });
        await expect(campana).toHaveCount(1);
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
      }
    });

    if (ancho === 'compu') {
      test('abre la bandeja ahí mismo y la deja vista', async ({ page }) => {
        await visit(page, '/paquetes');
        // El nombre cambia al abrirla (ya no hay nuevos): se busca por el principio y el número se revisa aparte.
        const campana = page.getByRole('button', { name: /^Tus avisos/ });
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
        await campana.click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByText('Aceptamos tu pausa')).toBeVisible();
        await expect(panel.getByText('2 nuevos')).toBeVisible();
        await expect(panel.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
        await expect(page).toHaveURL(/\/paquetes$/);
        await revisarAccesibilidad(page);
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(campana).toBeFocused();
        await expect(campana).toHaveAccessibleName('Tus avisos');
        await campana.click();
        await expect(panel.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
        await expect(panel.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveAttribute('href', '/cuenta/avisos');
      });

      test('si no se pudo cargar, «Reintentar»', async ({ page }) => {
        await visit(page, '/');
        await page.context().setOffline(true);
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus avisos.' })).toBeVisible();
        await page.context().setOffline(false);
        await page.getByRole('button', { name: 'Reintentar' }).click();
        await expect(page.getByRole('dialog', { name: 'Tus avisos' }).getByRole('region').first()).toBeVisible();
      });
    }
  });
}
```

(Las pruebas de un mismo `describe` corren en orden: «abre la bandeja» gasta los nuevos y «Reintentar» acepta cualquier lista. La primera solo mira: no abre nada.)

- [ ] **Step 16: Correr.** `P test` (todo vitest), `P exec tsc --noEmit`, `P lint`. Después, con `E2E_PORT=3104`, preparar la base de nuevo (las alumnas del paso 14 son nuevas; el comando de preparar es el de siempre, ver `package.json`) y `P exec playwright test --project=alumna-telefono --project=alumna-computadora avisos armazon cuenta paquetes horario reservar` → PASS (`reservar` porque su archivo de sesiones cambió).

- [ ] **Step 17: Comprobación visual.** Capturas a 390 (Reservar, Paquetes y Cuenta, y Mis clases si ya existe: la campana en la cabecera) y a 1280 (las mismas con la campana en el título, y la bandeja abierta con dos nuevos, cargando y con error) junto a `_local-r4-compartidas.html` (pantallas 3, 4 y 7) y `_local-2f-pantallas.html` (`camp-pc`, con sus tres estados). Corregir lo que no coincida con el CSS.

- [ ] **Step 18: Commit.** «Avisos: la campana en las cuatro pestañas y la bandeja de computadora, con cargando y error».

### Task 18: Tus avisos (celular) y la página de avisos de computadora

**Files:**
- Create: `src/components/alumna/avisos/avisos-pagina.tsx`, `src/app/alumna/(app)/avisos/page.tsx`
- Modify: `src/components/alumna/shell.tsx` (`AppColumns`: `soloRailEnCelular`), `src/app/alumna/alumna.css`, `tests/e2e/avisos.alumna.ts`

**Lo que pinta** (`PINTA.avcel2f` y `PINTA.avpc` con `f: 'una'`):
- **Celular (`/avisos`):** la cabecera con LÜMA y la ✕ donde estaba la campana (`CabeceraCel cerrar`); «N nuevos» (`ET`) arriba del título si hay; el título «Tus *avisos*» (Young Serif, `em` en itálica como los demás títulos); la bandeja en tarjeta; abajo «Elegir qué me avisan» (botón de contorno de ancho completo, con la campana), que lleva a `/cuenta/avisos`. La barra de abajo marca Cuenta (ya lo hace `ACCOUNT_NAV.also`). Entre partes 22 px (`.avc-p{gap:22px}`). Al entrar, la página crece desde la campana (`.av-crece .avc-p`: `l-crece` .5 s, origen `calc(100% - 46px) -30px`).
- **Computadora (`/avisos` y, con la tarea 19, `/cuenta/avisos`):** con el armazón y la columna derecha. Al centro: «Cuenta · Avisos» arriba del título («Cuenta» es liga a `/cuenta`), «Tus *avisos*» con la campana al final del renglón (`CampanaPc`), «N nuevos» abajo (`.f2-nn`: −12 px arriba, −8 abajo) y la bandeja en tarjeta. A la derecha, «Qué te avisamos» (`ET`) y lo de la tarea 19 (aquí, vacío).

- [ ] **Step 1: La prueba de navegador.** En `tests/e2e/avisos.alumna.ts`, otro `for` con la alumna `avisos-pagina-*` de su ancho (paso 14 de la tarea 17; no la de la campana, que ya los dejó vistos):

```ts
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Tus avisos (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('pagina', ancho) });
    test.beforeEach(({ page }, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    test('lo nuevo arriba; al volver, ya lo viste; tocar uno abre su pantalla', async ({ page }) => {
      await visit(page, '/avisos');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
      // «2 nuevos» está dos veces (celular y computadora, una escondida por ancho): solo la que se ve.
      await expect(main.getByText('2 nuevos').filter({ visible: true })).toHaveCount(1);
      await expect(main.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
      if (ancho === 'cel') await expect(page.getByRole('button', { name: 'Cerrar tus avisos' })).toBeVisible();
      await revisarAccesibilidad(page);
      await visit(page, '/avisos');
      await expect(main.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
      await expect(page.getByRole(ancho === 'compu' ? 'button' : 'link', { name: 'Tus avisos', exact: true }).filter({ visible: true })).toHaveCount(ancho === 'compu' ? 1 : 0);
      await main.getByRole('link', { name: /Te quedan 2 clases/ }).click();
      await expect(page).toHaveURL(/\/paquetes$/);
    });

    if (ancho === 'cel') {
      test('«Elegir qué me avisan» lleva a elegir; la ✕ sin venir de la campana va a Reservar', async ({ page }) => {
        await visit(page, '/avisos');
        await expect(page.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveAttribute('href', '/cuenta/avisos');
        await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page).not.toHaveURL(/\/avisos$/);
      });
    }
  });
}
```

(En celular, en `/avisos` no hay campana: está la ✕. Entrar directo a `/avisos` es como llegar desde el correo: la ✕ no regresa, va a Reservar.)

- [ ] **Step 2:** con `E2E_PORT=3104`, `P exec playwright test avisos` → FAIL (`/avisos` da 404).

- [ ] **Step 3: La pieza de las dos direcciones.** `src/components/alumna/avisos/avisos-pagina.tsx`:

```tsx
'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { Bandeja } from '@/components/alumna/avisos/bandeja';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { aButton } from '@/components/alumna/button';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { ET } from '@/components/alumna/et';
import { aInlineLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import { AppColumns } from '@/components/alumna/shell';
import { cn } from '@/lib/utils';

/**
 * `/avisos` y `/cuenta/avisos` (spec 2A, sección 5, aprobado el 2026-12-05). En computadora las dos son la misma
 * página: la bandeja al centro y «Qué te avisamos» (`elegir`) a la derecha. En celular, `/avisos` es solo la bandeja y
 * `/cuenta/avisos` solo elegir (`cabeceraElegir` y `elegir`). La bandeja marca todo visto cuando se ve: siempre en
 * `/avisos`; en `/cuenta/avisos`, solo en computadora (en celular no se pinta).
 */
export function AvisosPagina({ vista, elegir, cabeceraElegir }: { vista: 'bandeja' | 'elegir'; elegir?: React.ReactNode; cabeceraElegir?: React.ReactNode }) {
  const desktop = useDesktop();
  const { unread } = useAvisos();
  // «N nuevos» sale desde el principio con el número de la campana; luego, el de la respuesta.
  const [nuevos, setNuevos] = useState(unread);
  const conBandeja = vista === 'bandeja' || desktop === true;

  const bandeja = (
    <div className={cn('flex-col gap-[22px]', vista === 'elegir' ? 'hidden lg:flex' : 'flex')}>
      {vista === 'bandeja' ? <CabeceraCel cerrar /> : null}
      <header className="flex flex-col gap-1.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <p className={cn(ET, 'hidden lg:block')}>
            <Link href="/cuenta" className={aInlineLink}>Cuenta</Link> · Avisos
          </p>
          {nuevos ? <p className={cn(ET, 'lg:hidden')}>{nuevos} {nuevos === 1 ? 'nuevo' : 'nuevos'}</p> : null}
          <h1 className="font-heading text-[32px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">
            Tus <em>avisos</em>
          </h1>
        </div>
        <CampanaPc />
      </header>
      {nuevos ? <p className="-mt-3 -mb-2 hidden text-sm text-(--a-txt2) lg:block">{nuevos} {nuevos === 1 ? 'nuevo' : 'nuevos'}</p> : null}
      {conBandeja ? <Bandeja marcar onNuevos={setNuevos} /> : null}
      <Link href="/cuenta/avisos" className={cn(aButton({ variant: 'outline', block: true }), 'lg:hidden')}>
        <Bell aria-hidden strokeWidth={1.6} />
        Elegir qué me avisan
      </Link>
    </div>
  );

  const derecha = (
    <div className={cn('flex-col gap-[22px] lg:gap-2.5', vista === 'bandeja' ? 'hidden lg:flex' : 'flex')}>
      {vista === 'elegir' ? <div className="lg:hidden">{cabeceraElegir}</div> : null}
      <p className={cn(ET, 'hidden lg:block')}>Qué te avisamos</p>
      {elegir}
    </div>
  );

  return (
    <AppColumns rail={derecha} railLabel="Qué te avisamos" railDesktopOnly={vista === 'bandeja'} soloRailEnCelular={vista === 'elegir'}>
      {bandeja}
    </AppColumns>
  );
}
```

En celular, `AppColumns` pinta la columna derecha (`flex`, `px-5 pb-8`) salvo con `railDesktopOnly`, y el centro siempre: sin arreglo, `/avisos` deja un `aside` vacío «Qué te avisamos» y 32 px de más abajo, y `/cuenta/avisos` deja el centro vacío con su padding (la cabecera bajaría unos 52 px). Por eso: con `vista='bandeja'`, `railDesktopOnly`; con `vista='elegir'`, una prop nueva de `AppColumns` que esconde el centro en celular y le da a la derecha el padding de arriba del centro. En `src/components/alumna/shell.tsx`:

```tsx
  /** Solo la columna derecha en celular, con el padding de arriba del centro (Elegir qué me avisan: tarea 19). */
  soloRailEnCelular?: boolean;
```

(en el tipo de las props, con `soloRailEnCelular = false` en la firma), y en lo que pinta:

```tsx
      <div className={cn('min-w-0 flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:flex lg:px-10 lg:pt-11 lg:pb-16', soloRailEnCelular ? 'hidden' : 'flex')}>{children}</div>
      {rail ? (
        <aside aria-label={railLabel} className={cn('flex-col gap-6 px-5 pb-8 lg:px-8 lg:pt-11 lg:pb-12 lg:shadow-[-1px_0_0_var(--a-hair)] lg:has-[.ap-r]:pt-7 lg:has-[.ap-r]:pb-7', railDesktopOnly ? 'hidden lg:flex' : 'flex', soloRailEnCelular && 'pt-[calc(env(safe-area-inset-top)+20px)]')}>
```

(lo demás de `AppColumns` no cambia; correr `P exec playwright test armazon horario` para ver que las otras páginas siguen igual). Los tamaños del título (32 en celular, 40 en computadora) se confirman contra `.t1` de `linea.css`. `AppColumns` es de servidor sin estado: se puede usar dentro de un componente de cliente.

- [ ] **Step 4: La ruta.** `src/app/alumna/(app)/avisos/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AvisosPagina } from '@/components/alumna/avisos/avisos-pagina';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Tus avisos' };

/** Tus avisos (celular) y la página de avisos de computadora. Sin cuenta, a Entrar. */
export default async function AvisosPage() {
  if (!(await getAlumna())) redirect('/entrar?volver=%2Favisos');
  return <AvisosPagina vista="bandeja" />;
}
```

Antes, confirmar cómo mandan a Entrar las otras páginas con cuenta (`requireAlumna()` u otra; usar la misma) y el formato del `metadata.title` (plantilla del layout).

- [ ] **Step 5: La animación de celular.** En `alumna.css`, `.a-crece-pagina` con origen `calc(100% - 46px) -30px` y .5 s (`.entra .ln.av-crece .avc-p` de `mas-comp.css`), puesta en el `div` de la bandeja solo con `vista='bandeja'` y solo en celular (`max-lg:`), quieta con `motion-reduce`.

- [ ] **Step 6:** `P exec playwright test avisos armazon cuenta horario` (con `E2E_PORT=3104`) → PASS. `tsc`, `lint`.

- [ ] **Step 7: Comprobación visual.** 390: `/avisos` con dos nuevos, todo visto, ninguno, cargando y error (sin hueco abajo de la bandeja), junto a `avisos-cel` (grupo G) y Tus avisos de `_local-r4-compartidas.html`. 1280: `/avisos` junto a `avpc-a` (grupo F; la columna derecha estará vacía hasta la 19).

- [ ] **Step 8: Commit.** «Avisos: Tus avisos en celular y la página de avisos de computadora».

### Task 19: Elegir qué me avisan y el renglón «Avisos» (la ejecuta el 2f-cierre)

**Files:**
- Create: `src/lib/avisos/fila-app.ts`, `src/components/alumna/avisos/elegir.tsx`, `src/app/alumna/(app)/cuenta/avisos/page.tsx`, `tests/avisos-fila-app.test.ts`
- Modify: `src/components/alumna/avisos/push-cliente.ts` (el iPad), `src/app/alumna/(app)/avisos/page.tsx`, `src/lib/alumna/menu.ts`, `tests/alumna-menu.test.ts`, `tests/alumna-push-cliente.test.ts`, `tests/e2e/avisos.alumna.ts`

**«Dijo que no» (aprobado por el usuario el 2026-12-05 y anotado en la spec 2A, sección 5):** el interruptor se queda como está la cuenta. Si estaba apagado (`apagado-pide`) y al prenderlo dijo que no, queda apagado, como piden la spec y `canalesF` (`dijono`: `swF(false)`). Si la cuenta estaba prendida (`falta-aqui`, «Activar aquí») y dijo que no, la cuenta **no** se apaga, porque eso quitaría los avisos de sus otros aparatos: el interruptor sigue prendido y el renglón «todavía no · Activar aquí» se cambia por el texto de que dijo que no. «Bloqueados» con el candado sale solo al abrir la página con el permiso ya negado, no en ese momento (aunque `permissions.onchange` avise del cambio).

- [x] **Step 1: Las pruebas puras.** `tests/avisos-fila-app.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { filaApp } from '@/lib/avisos/fila-app';

describe('«En la app»: la cuenta y este aparato', () => {
  it('lo que el aparato no puede manda, esté como esté la cuenta', () => {
    for (const app of [true, false]) {
      expect(filaApp(app, 'bloqueado')).toBe('bloqueado');
      expect(filaApp(app, 'instalar')).toBe('instalar');
      expect(filaApp(app, 'no-disponible')).toBe('no-disponible');
    }
  });
  it('prendido en la cuenta: con permiso aquí, prendido; sin él, falta aquí', () => {
    expect(filaApp(true, 'activo')).toBe('prendido');
    expect(filaApp(true, 'preguntar')).toBe('falta-aqui');
  });
  it('apagado en la cuenta: si aquí no hay permiso, al prenderlo se pide', () => {
    expect(filaApp(false, 'activo')).toBe('apagado');
    expect(filaApp(false, 'preguntar')).toBe('apagado-pide');
  });
});
```

En `tests/alumna-push-cliente.test.ts`, en el `describe` de `pushState`: «un iPad que se presenta como Mac, sin LÜMA en su inicio: instalar» → `pushState({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', standalone: false, hasPush: false, permission: null, touchMac: true }, false)` da `'instalar'`, y la misma Mac sin `touchMac` da `'no-disponible'`.

- [x] **Step 2:** `P test tests/avisos-fila-app.test.ts tests/alumna-push-cliente.test.ts` → FAIL.

- [x] **Step 3: `filaApp` y el iPad.** `src/lib/avisos/fila-app.ts`:

```ts
import type { PushState } from '@/components/alumna/avisos/push-cliente';

/** El renglón «En la app» de Elegir qué me avisan (spec 2A, sección 5; I4): el interruptor es de la cuenta, el permiso de este aparato. */
export type FilaApp = 'prendido' | 'apagado' | 'apagado-pide' | 'falta-aqui' | 'bloqueado' | 'instalar' | 'no-disponible';

export function filaApp(app: boolean, push: PushState): FilaApp {
  if (push === 'bloqueado' || push === 'instalar' || push === 'no-disponible') return push;
  if (app) return push === 'activo' ? 'prendido' : 'falta-aqui';
  return push === 'activo' ? 'apagado' : 'apagado-pide';
}
```

(`push-cliente.ts` solo exporta el tipo y funciones que no tocan el navegador al importarse: la importación de tipo es segura.) En `push-cliente.ts`: `PushEnv` suma `touchMac?: boolean` («Safari de iPad se presenta como Mac; se reconoce por el toque»); `browserEnv()` lo llena con `/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1`; y en `pushState`, la primera línea pasa a `… return (/iPhone|iPad|iPod/.test(env.ua) || env.touchMac) && !env.standalone ? 'instalar' : 'no-disponible';`. Quitar de «Pendientes para otros» el renglón del iPad.

- [x] **Step 4:** `P test tests/avisos-fila-app.test.ts tests/alumna-push-cliente.test.ts` → PASS. Commit: «Avisos: «En la app» junta la cuenta y este aparato; el iPad que se presenta como Mac».

- [x] **Step 5: El renglón del menú, la prueba.** En `tests/alumna-menu.test.ts`, dentro de `describe('el menú de la cuenta', …)`:

```ts
  it('trae «Avisos», que lleva a elegir qué te avisan (I1)', () => {
    expect(MENU.find((i) => i.id === 'avisos')).toMatchObject({ group: 'tu', href: '/cuenta/avisos', title: 'Avisos', detail: 'Qué te avisamos y por dónde', order: 20 });
  });
```

y donde la prueba de `menuGroups()` liste los renglones del grupo «Tú», sumar `avisos` después de `datos` (si el 2f ya está unido; si no, solo `avisos`).

- [x] **Step 6: Elegir (navegador).** `src/components/alumna/avisos/elegir.tsx`. Lo que pinta (`canalesF`, `elegirF`, `swLista`):
  - «Por dónde» (`ET`) y una tarjeta con dos renglones (`.sw-l li`: flex, gap 12, alto mínimo 60, padding 10px 0, línea fina entre ellos; la tarjeta con `margin: -12px 0` para la lista). **En la app** / **En esta computadora** (negritas; el nombre según el ancho, con `lg:hidden` / `hidden lg:inline`), con su renglón chico abajo; y **Correo**, con su correo abajo.
  - «De qué» (`ET`) y otra tarjeta: Recordatorio de tu clase («3 horas antes»), Se liberó un lugar («De tu lista de espera») y Tu paquete está por vencer («5 días antes, o cuando te quedan 2 clases»).
  - La nota (`.nota`: ícono de info, líneas finas arriba y abajo, 14 px gris): «Si el estudio cancela tu clase o contesta tu pausa, te avisamos siempre por donde tengas prendido.».
  - Con los dos canales apagados, abajo de «Por dónde»: la nota con la campana, «Con los dos apagados, tus avisos solo quedan en la campana.» (`avisoL`, `role="status"`).
  - **El interruptor** (`.sw`): 52 × 32, redondo, contorno `inset 0 0 0 1px rgba(44,44,44,.55)`; la bolita de 24 en carbón a 4 px; prendido, fondo carbón y la bolita marfil movida 20 px (.3 s, `cubic-bezier(.16,1,.3,1)`); el área de toque crece 6 px arriba y abajo (`::before`). Guardando: `disabled`, `aria-busy`, opacidad .55 y cursor de espera (`.sw.ocup`). `role="switch"`, `aria-checked` y `aria-label` con el nombre **que se ve** en el renglón: el de «En la app» es «En esta computadora» en computadora (`useDesktop`).
  - **«En la app» según `filaApp`** (los textos, letra por letra, de `canalesF`; «aquí» es «este celular» o «esta computadora» según el ancho):
    - `prendido`: interruptor prendido; abajo «En este celular» / «Avisos de tu navegador».
    - `apagado`: apagado, con el mismo renglón chico.
    - `apagado-pide`: apagado; abajo «Al prenderlo, tu navegador te pide permiso».
    - `falta-aqui`: prendido; debajo, un renglón propio (`.f2-sub`: sin línea arriba, −6 px, 14 px gris, ícono de 16 del aparato) «En este celular todavía no» con «Activar aquí» (liga) a la derecha.
    - `bloqueado`: en lugar del interruptor, «Bloqueados» con el candado; renglón chico «Tu navegador los tiene bloqueados»; debajo, en columna, «Cómo activarlos» (negritas) y «En los ajustes de tu celular: Notificaciones, LÜMA y "Permitir". Mientras, te llegan por correo.» / «Toca el candado junto a la dirección, entra a "Notificaciones" y elige "Permitir". Mientras, te llegan por correo.».
    - `instalar`: sin interruptor; «Hace falta tenerla en tu inicio»; debajo, el ícono de la app (28 px, radio 8, la Ü) con «Pon LÜMA en tu inicio para recibirlos» y «Ver cómo» → `/instalar`.
    - `no-disponible`: sin interruptor; «Este navegador no puede mostrar avisos»; debajo, el sobre y «Aquí te llegan por correo.».
    - Mientras guarda: interruptor ocupado y renglón chico «Guardando…». Si no se guardó: el interruptor regresa y, abajo de la tarjeta, «No pudimos guardar el cambio. Inténtalo de nuevo.» (`role="status"`, tierra, con ícono, 12 px arriba; `.f2-st`). Dijo que no en ese momento: el interruptor como está la cuenta (ver «Dijo que no» arriba), el renglón chico de siempre y, debajo, solo «No se prendieron porque dijiste que no. Si cambias de opinión: en los ajustes de tu celular: …» (o el de computadora, con minúscula al inicio, como `canalesF`); ni «Bloqueados» ni «todavía no · Activar aquí».
  - Los de «De qué» y «Correo» usan los mismos estados de guardando y de no se guardó (el mensaje sale abajo de su tarjeta).

```tsx
'use client';

import { Bell, Info, Lock, Mail, Monitor, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pushKeyAction, removeDeviceAction, saveDeviceAction, savePrefsAction } from '@/app/alumna/_acciones/avisos';
import { browserEnv, pushState, saveAfterPermission, type PushState } from '@/components/alumna/avisos/push-cliente';
import { ET } from '@/components/alumna/et';
import { aInlineLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { NoticePrefs } from '@/lib/avisos/canales';
import { filaApp } from '@/lib/avisos/fila-app';
import { cn } from '@/lib/utils';

type Clave = keyof NoticePrefs;
const TEMAS: [Clave, string, string][] = [
  ['recordatorio', 'Recordatorio de tu clase', '3 horas antes'],
  ['lugar', 'Se liberó un lugar', 'De tu lista de espera'],
  ['paquete', 'Tu paquete está por vencer', '5 días antes, o cuando te quedan 2 clases'],
];
const COMO_CEL = 'En los ajustes de tu celular: Notificaciones, LÜMA y «Permitir».';
const COMO_PC = 'Toca el candado junto a la dirección, entra a «Notificaciones» y elige «Permitir».';

function Interruptor({ on, label, ocupado, onChange }: { on: boolean; label: string; ocupado?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={ocupado}
      aria-busy={ocupado || undefined}
      onClick={() => onChange(!on)}
      className={cn(
        'relative h-8 w-[52px] shrink-0 rounded-full outline-none transition-[background-color,box-shadow] duration-300 before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2',
        on ? 'bg-ink' : 'shadow-[inset_0_0_0_1px_rgb(44_44_44/0.55)]',
        ocupado && 'cursor-progress opacity-55',
      )}
    >
      <i className={cn('absolute top-1 left-1 size-6 rounded-full transition-[transform,background-color] duration-300 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none', on ? 'translate-x-5 bg-background' : 'bg-ink')} />
    </button>
  );
}

const Aqui = ({ cel, pc }: { cel: string; pc: string }) => (
  <>
    <span className="lg:hidden">{cel}</span>
    <span className="hidden lg:inline">{pc}</span>
  </>
);

/** «Qué te avisamos» (spec 2A, sección 5): los dos canales y los tres temas, guardados al tocarlos. */
export function ElegirAvisos({ prefs: inicial, correo }: { prefs: NoticePrefs; correo: string }) {
  const [prefs, setPrefs] = useState(inicial);
  const [push, setPush] = useState<PushState | null>(null);
  const [ocupado, setOcupado] = useState<Clave | null>(null);
  const [fallo, setFallo] = useState<'canales' | 'temas' | null>(null);
  const [dijoNo, setDijoNo] = useState(false);
  const desktop = useDesktop();

  // El estado de este aparato, y al día si cambia el permiso en los ajustes del navegador. `getRegistration()` y no
  // `readyRegistration()`: esa espera `serviceWorker.ready` sin tope, y si el service worker no se registró, el renglón
  // se quedaría sin estado para siempre.
  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const env = browserEnv();
      let sub = false;
      if (env.hasPush) {
        const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
        sub = !!(await reg?.pushManager.getSubscription().catch(() => null));
      }
      if (vivo) setPush(pushState(env, sub));
    };
    void leer();
    let estado: PermissionStatus | null = null;
    void navigator.permissions?.query({ name: 'notifications' }).then((s) => {
      estado = s;
      s.onchange = () => void leer();
    }).catch(() => undefined);
    return () => {
      vivo = false;
      if (estado) estado.onchange = null;
    };
  }, []);

  const guardar = async (cambio: Partial<NoticePrefs>, clave: Clave, donde: 'canales' | 'temas') => {
    const antes = prefs;
    setPrefs({ ...prefs, ...cambio });
    setOcupado(clave);
    setFallo(null);
    const r = await savePrefsAction(cambio).catch(() => ({ ok: false as const }));
    setOcupado(null);
    if (r.ok) setPrefs(r.data);
    else {
      setPrefs(antes);
      setFallo(donde);
    }
  };

  /**
   * Prender «En la app» aquí: el permiso, enseguida guardar el aparato (sin esperas: Safari) y la cuenta. Si dice que no,
   * la cuenta no se toca (ver «Dijo que no»): sigue como estaba y solo sale cómo activarlo.
   */
  const activarAqui = async () => {
    setDijoNo(false);
    let permiso = Notification.permission;
    if (permiso !== 'granted') permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      setDijoNo(true);
      return;
    }
    const guardado = saveAfterPermission({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction });
    await guardar({ app: true }, 'app', 'canales');
    if (await guardado.catch(() => false)) setPush('activo');
  };

  const fila = push ? filaApp(prefs.app, push) : null;
  const cero = !prefs.app && !prefs.email;
  // Dijo que no ahora mismo: el interruptor se queda (como la cuenta) aunque `onchange` ya diga «bloqueado».
  const conInterruptor = dijoNo || (fila !== null && fila !== 'bloqueado' && fila !== 'instalar' && fila !== 'no-disponible');
  const sub =
    ocupado === 'app' ? 'Guardando…'
    : dijoNo ? null
    : fila === 'apagado-pide' ? 'Al prenderlo, tu navegador te pide permiso'
    : fila === 'bloqueado' ? 'Tu navegador los tiene bloqueados'
    : fila === 'instalar' ? 'Hace falta tenerla en tu inicio'
    : fila === 'no-disponible' ? 'Este navegador no puede mostrar avisos'
    : null;

  return (
    <div className="flex flex-col gap-[22px]">
      <section aria-labelledby="por-donde" className="flex flex-col gap-2.5">
        <p id="por-donde" className={cn(ET, 'pl-1')}>Por dónde</p>
        <div className="rounded-[24px] bg-(--a-card) px-4 py-0.5 shadow-(--a-card-shadow)">
          <ul className="flex flex-col">
            <li className="flex min-h-[60px] items-center gap-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <b className="font-medium"><Aqui cel="En la app" pc="En esta computadora" /></b>
                <span className="text-sm text-(--a-txt2)">{sub ?? <Aqui cel="En este celular" pc="Avisos de tu navegador" />}</span>
              </span>
              {fila === 'bloqueado' && !dijoNo ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-sm"><Lock aria-hidden className="size-4" strokeWidth={1.6} />Bloqueados</span>
              ) : conInterruptor ? (
                <Interruptor
                  on={prefs.app}
                  label={desktop ? 'En esta computadora' : 'En la app'}
                  ocupado={ocupado === 'app'}
                  onChange={(v) => (v && fila !== 'prendido' && fila !== 'apagado' ? void activarAqui() : void guardar({ app: v }, 'app', 'canales'))}
                />
              ) : null}
            </li>
            {fila === 'falta-aqui' && ocupado !== 'app' && !dijoNo ? (
              <li className="-mt-1.5 flex items-center gap-2.5 pt-2.5 pb-3 text-sm text-(--a-txt2)">
                <Smartphone aria-hidden className="size-4 shrink-0 lg:hidden" strokeWidth={1.6} />
                <Monitor aria-hidden className="hidden size-4 shrink-0 lg:block" strokeWidth={1.6} />
                <span className="flex-1"><Aqui cel="En este celular todavía no" pc="En esta computadora todavía no" /></span>
                <button type="button" onClick={() => void activarAqui()} className={aInlineLink}>Activar aquí</button>
              </li>
            ) : null}
            {dijoNo || fila === 'bloqueado' ? (
              <li className="-mt-1.5 flex flex-col items-start gap-1 pt-2.5 pb-3 text-sm text-(--a-txt2)">
                {fila === 'bloqueado' && !dijoNo ? <b className="font-medium text-ink">Cómo activarlos</b> : null}
                <span>
                  {dijoNo ? 'No se prendieron porque dijiste que no. Si cambias de opinión: ' : ''}
                  <Aqui cel={dijoNo ? COMO_CEL.charAt(0).toLowerCase() + COMO_CEL.slice(1) : COMO_CEL} pc={dijoNo ? COMO_PC.charAt(0).toLowerCase() + COMO_PC.slice(1) : COMO_PC} />
                  {fila === 'bloqueado' && !dijoNo ? ' Mientras, te llegan por correo.' : ''}
                </span>
              </li>
            ) : null}
            {fila === 'instalar' ? (
              <li className="-mt-1.5 flex items-center gap-2.5 pt-2.5 pb-3 text-sm text-(--a-txt2)">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-em font-heading text-[15px] text-background">Ü</span>
                <span className="flex-1">Pon LÜMA en tu inicio para recibirlos</span>
                <Link href="/instalar" className={aInlineLink}>Ver cómo</Link>
              </li>
            ) : null}
            {fila === 'no-disponible' ? (
              <li className="-mt-1.5 flex items-center gap-2.5 pt-2.5 pb-3 text-sm text-(--a-txt2)">
                <Mail aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
                <span className="flex-1">Aquí te llegan por correo.</span>
              </li>
            ) : null}
            <li className="flex min-h-[60px] items-center gap-3 border-t border-(--a-hair) py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <b className="font-medium">Correo</b>
                <span className="text-sm [overflow-wrap:anywhere] text-(--a-txt2)">{ocupado === 'email' ? 'Guardando…' : correo}</span>
              </span>
              <Interruptor on={prefs.email} label="Correo" ocupado={ocupado === 'email'} onChange={(v) => void guardar({ email: v }, 'email', 'canales')} />
            </li>
          </ul>
        </div>
        {fallo === 'canales' ? <Fallo /> : null}
        {cero ? (
          <p role="status" className="flex items-start gap-3 border-y border-(--a-hair) py-3.5 text-sm text-(--a-txt2)">
            <Bell aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.6} />
            Con los dos apagados, tus avisos solo quedan en la campana.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="de-que" className="flex flex-col gap-2.5">
        <p id="de-que" className={cn(ET, 'pl-1')}>De qué</p>
        <ul className="flex flex-col rounded-[24px] bg-(--a-card) px-4 py-0.5 shadow-(--a-card-shadow)">
          {TEMAS.map(([k, titulo, detalle]) => (
            <li key={k} className="flex min-h-[60px] items-center gap-3 border-t border-(--a-hair) py-2.5 first:border-t-0">
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <b className="font-medium">{titulo}</b>
                <span className="text-sm text-(--a-txt2)">{ocupado === k ? 'Guardando…' : detalle}</span>
              </span>
              <Interruptor on={prefs[k]} label={titulo} ocupado={ocupado === k} onChange={(v) => void guardar({ [k]: v }, k, 'temas')} />
            </li>
          ))}
        </ul>
        {fallo === 'temas' ? <Fallo /> : null}
      </section>

      <p className="flex items-start gap-3 border-y border-(--a-hair) py-3.5 text-sm text-(--a-txt2)">
        <Info aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.6} />
        Si el estudio cancela tu clase o contesta tu pausa, te avisamos siempre por donde tengas prendido.
      </p>
    </div>
  );
}

function Fallo() {
  return (
    <p role="status" className="mx-1 mt-3 flex items-start gap-2 text-sm text-em">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.6} />
      No pudimos guardar el cambio. Inténtalo de nuevo.
    </p>
  );
}
```

Revisar al escribirlo: (1) **el toque de Safari:** en `activarAqui`, entre `requestPermission()` y `saveAfterPermission(...)` no debe haber otra espera (por eso el guardado de la cuenta va después y el del aparato se lanza sin esperar); si `Notification.permission` ya es `granted`, no se pide. (2) Mientras no se sabe el estado de este aparato (`push === null`), el renglón sale sin interruptor ni texto de estado, para no enseñar uno equivocado. (2b) Con `dijoNo`, si toca otra vez el interruptor apagado, `activarAqui` vuelve a pedir: con el permiso ya negado el navegador contesta `denied` sin preguntar y el texto se queda. Al salir y volver a entrar, `dijoNo` se pierde y sale «Bloqueados». (3) Apagar «En la app» no quita los aparatos (lo dice la tarea 12). (4) Los textos con comillas: el dibujo usa «» (`canalesF`); confirmar en `mas-2f.js` y copiar. (5) Si el 2f ya trae un interruptor o una nota de línea fina como componente, usarlos.

- [x] **Step 7: La página y el renglón.** `src/app/alumna/(app)/cuenta/avisos/page.tsx`:

```tsx
import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AvisosPagina } from '@/components/alumna/avisos/avisos-pagina';
import { ElegirAvisos } from '@/components/alumna/avisos/elegir';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { db } from '@/db';
import { getAlumna } from '@/lib/alumna/session';
import { getPrefs } from '@/lib/avisos/preferencias';

export const metadata: Metadata = { title: 'Qué te avisamos' };

/** Elegir qué me avisan (celular) y, en computadora, la misma página que /avisos. */
export default async function ElegirAvisosPage() {
  const alumna = await getAlumna();
  if (!alumna) redirect('/entrar?volver=%2Fcuenta%2Favisos');
  const prefs = await getPrefs(db, alumna.id);
  const cabecera = (
    <div className="flex flex-col gap-[22px]">
      <div className="flex min-h-11 items-center gap-1">
        <Link href="/cuenta" aria-label="Regresar" className="grid size-11 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
          <ChevronLeft aria-hidden className="size-5" strokeWidth={1.6} />
        </Link>
        <Marca className="ml-1" />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className={ET}>Avisos</p>
        <h1 className="font-heading text-[32px] leading-[1.1] tracking-[-0.025em]">
          Qué te <em>avisamos</em>
        </h1>
      </div>
    </div>
  );
  const elegir = <ElegirAvisos prefs={prefs} correo={alumna.email} />;
  return <AvisosPagina vista="elegir" cabeceraElegir={cabecera} elegir={elegir} />;
}
```

(En computadora el `h1` es el de la bandeja, «Tus avisos»: el de la cabecera de celular va dentro de `lg:hidden`, así que hay uno solo a la vez. Confirmarlo con la revisión de accesibilidad.) En `src/app/alumna/(app)/avisos/page.tsx`, pasar también `elegir` (mismo `getPrefs` y `ElegirAvisos`), para que la columna derecha de computadora lo traiga.

En `src/lib/alumna/menu.ts`, **agregar** a `MENU` (y `Bell` a la importación de `lucide-react`), sin quitar los renglones del 2f:

```ts
  { id: 'avisos', group: 'tu', href: '/cuenta/avisos', title: 'Avisos', detail: 'Qué te avisamos y por dónde', icon: Bell, order: 20 },
```

`ACCOUNT_NAV.also` sigue con `/avisos` (y `/cuenta/avisos` ya cae bajo `/cuenta`). El pie del correo (`noticeEmail`, tarea 7) dice «Tu cuenta › Avisos»: sigue valiendo.

- [x] **Step 8: Prueba de navegador.** En `tests/e2e/avisos.alumna.ts`:

```ts
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Elegir qué me avisan (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('elegir', ancho) });
    test.beforeEach(async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      // El Chromium de las pruebas trae los avisos negados (`denied`: `filaApp` daría «bloqueado», sin interruptor).
      // Como en reservar.alumna.ts: como si nunca se le hubiera preguntado, y si se le pregunta, dice que no.
      await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { get: () => 'default' });
        Notification.requestPermission = async () => 'denied';
      });
    });

    test('Tu cuenta › Avisos lleva a elegir; los dos apagados avisan que quedan en la campana', async ({ page }) => {
      await visit(page, '/cuenta');
      await page.getByRole('link', { name: /^Avisos/ }).filter({ visible: true }).click();
      await expect(page).toHaveURL(/\/cuenta\/avisos$/);
      // Su cuenta trae «En la app» prendido y este navegador sin permiso: `falta-aqui`, con «Activar aquí».
      const app = page.getByRole('switch', { name: ancho === 'compu' ? 'En esta computadora' : 'En la app' });
      const correo = page.getByRole('switch', { name: 'Correo' });
      await expect(app).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('button', { name: 'Activar aquí' })).toBeVisible();
      await app.click();
      await expect(app).toHaveAttribute('aria-checked', 'false');
      await correo.click();
      await expect(correo).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByText('Con los dos apagados, tus avisos solo quedan en la campana.')).toBeVisible();
      await revisarAccesibilidad(page);
      await visit(page, '/cuenta/avisos');
      await expect(correo).toHaveAttribute('aria-checked', 'false');
      // Apagado y sin permiso aquí: al prenderlo se pide; dice que no y el interruptor se queda apagado.
      await expect(page.getByText('Al prenderlo, tu navegador te pide permiso')).toBeVisible();
      await app.click();
      await expect(page.getByText(/^No se prendieron porque dijiste que no\./)).toBeVisible();
      await expect(app).toHaveAttribute('aria-checked', 'false');
      await correo.click();
      await expect(page.getByText('Con los dos apagados')).toHaveCount(0);
    });

    if (ancho === 'compu') {
      test('/cuenta/avisos es la misma página que /avisos', async ({ page }) => {
        await visit(page, '/cuenta/avisos');
        await expect(page.getByRole('heading', { level: 1, name: 'Tus avisos' })).toBeVisible();
        // «Qué te avisamos» está también en la cabecera de celular (escondida): solo la que se ve.
        await expect(page.getByText('Qué te avisamos').filter({ visible: true })).toHaveCount(1);
        await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
        await expect(page.getByText('En esta computadora', { exact: true })).toBeVisible();
      });
    }

    test('no se guardó: el interruptor regresa y lo dice', async ({ page }) => {
      await visit(page, '/cuenta/avisos');
      const tema = page.getByRole('switch', { name: 'Recordatorio de tu clase' });
      const antes = await tema.getAttribute('aria-checked');
      await page.context().setOffline(true);
      await tema.click();
      await expect(page.getByRole('status').filter({ hasText: 'No pudimos guardar el cambio. Inténtalo de nuevo.' })).toBeVisible();
      await expect(tema).toHaveAttribute('aria-checked', antes ?? 'true');
      await page.context().setOffline(false);
    });
  });
}
```

Estas pruebas usan las alumnas `avisos-elegir-*` (paso 14 de la tarea 17), así que pueden dejar sus interruptores cambiados: nadie más las usa. La primera prueba corre antes que las otras dos en su `describe` y deja «En la app» y el correo como los dejó; las otras no dependen de eso (la de computadora solo mira; la de «no se guardó» toca un tema). Los casos `prendido`, `bloqueado`, `instalar` y `no-disponible` los cubren `tests/avisos-fila-app.test.ts`, la comprobación visual y la prueba a mano en aparatos («Antes de subir a `main`»).

- [x] **Step 9: Correr.** `P test`, `tsc`, `lint`; con `E2E_PORT=3104`, `P exec playwright test avisos cuenta armazon` → PASS.

- [x] **Step 10: Comprobación visual.** 390: `/cuenta/avisos` en sus estados (los de `F_APP`: forzarlos en la captura con `page.addInitScript` que cambie `Notification.permission` y `navigator.standalone`, o capturando cada caso con su `filaApp`), junto a `elegir-cel` (grupo G). 1280: `/avisos` y `/cuenta/avisos` junto a `avpc-a` con sus controles (bandeja, «En esta computadora», los dos canales).

- [x] **Step 11: Commit.** «Avisos: Elegir qué me avisan con «En la app» por aparato, la página de computadora completa y el renglón «Avisos» de Tu cuenta».

### Task 20: El ícono del aviso (`badge`)

**Files:**
- Create: `scripts/hacer-badge.ts`, `public/reservas/aviso-badge.png`
- Modify: `src/lib/alumna/service-worker.ts`, `tests/alumna-sw.test.ts`, `package.json`

El dibujo (I14, grupo H de `f1`): **la Ü sola**, PNG de **96 × 96**, fondo **transparente**, la figura en un solo color (Android pinta de un color todo lo que no es transparente; iPhone y computadora no lo usan). El trazo es `F_SIL.u` de `fuente\mas-2f.js` (viewBox 96 × 96).

- [ ] **Step 1: La prueba.** En `tests/alumna-sw.test.ts`, en la prueba que revisa las opciones del aviso (la que espera `icon: '/reservas/icono-192.png', badge: '/reservas/icono-192.png'`), cambiar a `badge: '/reservas/aviso-badge.png'` (el `icon` se queda). Sumar:

```ts
it('el ícono del aviso existe: PNG de 96 × 96 con transparencia', async () => {
  const sharp = (await import('sharp')).default;
  const meta = await sharp('public/reservas/aviso-badge.png').metadata();
  expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', 96, 96, true]);
});
```

- [ ] **Step 2:** `P test tests/alumna-sw.test.ts` → FAIL.

- [ ] **Step 3: El script.** `scripts/hacer-badge.ts` (con `sharp`, como `scripts/hacer-iconos.ts`):

```ts
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

// El ícono chico del aviso en la barra de Android (badge): la Ü sola, transparente, de un color (diseño 2f, I14; F_SIL.u).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
<path d="M30 40v22a18 18 0 0 0 36 0V40" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
<circle cx="34" cy="20" r="7" fill="#fff"/><circle cx="62" cy="20" r="7" fill="#fff"/></svg>`;

// Con el `URL` directo, como scripts/hacer-iconos.ts (`pathname` dejaría `%20` si la carpeta tiene espacios).
writeFileSync(new URL('../public/reservas/aviso-badge.png', import.meta.url), await sharp(Buffer.from(svg)).png().toBuffer());
console.log('public/reservas/aviso-badge.png');
```

En `package.json`, junto a los de íconos: `"avisos:badge": "tsx scripts/hacer-badge.ts"`. Correr `P avisos:badge` y abrir el PNG para verlo (la Ü blanca sobre transparente).

- [ ] **Step 4: El service worker.** En `src/lib/alumna/service-worker.ts`: `const BADGE = '/reservas/aviso-badge.png';` junto a `ICON`, y en las opciones del aviso `badge: BADGE`. Si el 2b sirve `public/reservas/` con una lista de archivos o una caché, sumarlo ahí (confirmar con `grep -rn "icono-192" src`).

- [ ] **Step 5:** `P test tests/alumna-sw.test.ts` → PASS; `tsc`, `lint`. Commit: «Avisos: el ícono del aviso en Android, la Ü sola (96 × 96, transparente)».

- [ ] **Falta validar (a mano, después de desplegar):** en un Android real, que el ícono se lea en la barra; que iPhone y la computadora lo ignoren.


## Pendientes que deja este paquete

- ~~**Construir las tareas 17, 18 y 20**~~ Hechas el 2026-12-05 (ver «Avance de las pantallas»). **Falta la 19, en el 2f-cierre**, con este plan.
- ~~**Mis clases:** su página no existe al 2026-12-05.~~ Ya existía al empezar la 17: lleva `<CabeceraCel />` y `<CampanaPc />`, y `/mis-clases` está en la prueba de las pestañas.
- **2e-espera (pantallas, pendiente de Fable):** «Se acabó el tiempo» (`espera-tiempo`, `/clase/[id]`) también cuando llega desde el aviso, el correo o la campana de «Se liberó tu lugar» con la oferta ya vencida: dice que se le pasó, enseña las clases de ese día que sí tienen lugar y deja anotarse otra vez (lectura 18). Anotarlo en `PENDIENTES-FABLE.md` cuando se escriba el plan del 2e-espera.
- **2c:** si se ejecuta después de este paquete, que «¿Te recordamos tu clase?» use `pushState` para no salir en un iPhone sin instalar, y la tarea 15 de aquí (con `saveAfterPermission()`, que usa el service worker y la llave que dejó `PushSync`).
- **2B (el panel):** «a quién no le llegó por ningún canal» al cancelar una clase: los avisos `clase_cancelada` de esa clase cuyo `email_result` y `push_result` no son `enviado`. Ojo: mientras `delivered_at` está vacío el aviso todavía no sale (unos segundos); vacío no es «no le llegó».
- **Si algún día se enseña el nombre del aparato** («iPhone», «Computadora»): un iPad con iPadOS 13 o más se presenta como Mac y `deviceLabel` lo llama «Computadora». Hoy no se enseña en ninguna parte.
- **4 (WhatsApp):** un canal más en `CHANNELS`, en `student_notification_pref` y en `deliverOne`; su resultado, `whatsapp_result`.
- **Después:** Declarative Web Push (investigación, punto 8); borrar avisos viejos de la bandeja si algún día pesa.

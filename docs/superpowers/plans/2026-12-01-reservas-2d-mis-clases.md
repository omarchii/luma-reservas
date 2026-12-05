# Reservas 2d (Mis clases, Tu camino y congelar): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la alumna vea sus próximas clases, las cambie de lugar o de clase y las cancele sin sorpresas con su saldo, vea su camino con sus metas (y se le celebre cada una una sola vez), y pida, retire y siga una pausa de su paquete, con todo lo del servidor probado contra la base.

**Architecture:** Las reglas ya existen en `src/lib/booking/` (2a): cancelar, cambiar de reformer, cambiar de clase, pedir, retirar y resolver una pausa, con sus transacciones y sus bloqueos. Este paquete casi no escribe reglas nuevas: agrega un seguro a cancelar (no se pierde una clase sin avisarle), las lecturas de las pantallas en `src/lib/alumna/` (Mis clases, Tu camino, metas, congelar), dos módulos puros que también puede usar el navegador (`pausa.ts` y `mis-clases-textos.ts`), las acciones de la alumna y, para el panel, la lista de solicitudes de pausa. Las pantallas van al final, en tareas aparte. Con los dibujos de Fable (2026-12-04) se sumaron reglas nuevas: una pausa por paquete y quitarla (H1), los paquetes en fila (H2), el ajuste del Ilimitado al cancelar tarde (H9) y el cambio de clase con el lugar ganado (H10); van en las tareas 18 a 25, antes de las pantallas.

**Tech Stack:** Next.js 16 (acciones de servidor, `refresh()` de `next/cache`), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: «Decisiones del usuario», secciones 4 (reglas 1, 2, 4, 5, 8, 9 y 12), 5 («Mis clases, Tu camino y congelar»), 7, 8, 9, 10 (paquete 2d) y 11.

**Escrito el 2026-12-01** en la rama `reservas-2d`, salida de `reservas-2b` en `d275f23`, que ya traía las tareas 1 a 14 del 2b; le faltaban la 15 y los menores de la 14 (`a6fea72`). Ya trae `reservas-2` con el 2b completo (`1a2c160`). Usa los nombres del 2a tal como están en esa rama y los del 2b de su sección «Nombres que usan los paquetes siguientes». Del 2c solo usa nombres en las tareas marcadas «después de C5» o «pendiente de Fable».

**Revisado el 2026-12-01 en agente aparte** (informe en `..\..\research\revisiones\plan-2d-2026-12-01.md`: 2 que bloquean, 7 que conviene arreglar y 11 menores) y **corregido el mismo día con todo lo del informe**, por pedido del usuario. Lo que se decidió y cómo quedó está al final del informe. Listo para ejecutar las tareas 1 a 10; la 11, con C5.

**Puesto al día el 2026-12-04 con las pantallas dibujadas** (Opus en high): la sección «Las pantallas dibujadas del 2d» trae lo que se confirmó contra el código, las decisiones del usuario, el orden y los modelos, y las tareas 18 a 28 nuevas más las 12 a 17 con sus pasos y su código. La spec 2A ya trae el cambio (`85652a2`). Cada fragmento de tareas termina con sus «Cambios al acuerdo» y sus «Dudas»: leerlos antes de empezar esas tareas.

**Corregido el 2026-12-04 con la revisión (`research\revisiones\plan-2d-pantallas-2026-12-04.md`) y las respuestas del usuario** (Opus en high): los 3 que bloqueaban, los 10 que convenía y los 10 menores. Lo que cambió, en corto: las pantallas llaman a los textos de la 24 con la forma que la 24 deja; la pausa aceptada que todavía no empieza tiene su estado («Pausa aceptada»); Congelar dice si quitó su pausa antes de que empezara; cambiar de clase puede tomar la clase nueva de cualquiera de sus paquetes (regla nueva, tarea 22); el saldo del menú, `cancelClass` y el panel saben de la fila y de la pausa única (tareas 19 y 20); las pruebas de navegador de la 12 y la 13 usan sus propias alumnas desde el principio y la 17 las extiende. Cómo quedó cada hallazgo está al final del informe.

## Avance de la ejecución (2026-12-01)

**El servidor del 2d (tareas 1 a 11) está listo y probado.** Las tareas 1 a 10 se unieron a `reservas-2` en `21dfab7` (2026-12-01). La 11 se terminó el 2026-12-02 con el 2c ya unido y se une al cerrar esta sesión: eso cumple **C6**. Faltan las reglas nuevas del dibujo (18 a 25) y las pantallas (26 a 28 y 12 a 17), que esperan al 2c unido. **Al 2026-12-05 ya están todas** (tabla de abajo); solo falta la fidelidad con Fable (paso 7 de la 17) y unir las 13 a 17.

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
| 18 Columnas y migración 0020 (`reservas-2d-fila`) | Hecha y revisada (2026-12-04) | `7754a3a` |
| 19 Una pausa por paquete y quitar la pausa (H1, H6) | Hecha y revisada | `3a09213` |
| 20 Los paquetes van en fila (H2) | Hecha y revisada (Opus en xhigh, con el OK del usuario); arreglos de la revisión | `8688638`, `1ddb0dc` |
| 21 El ajuste del Ilimitado al cancelar tarde (H9) | Hecha y revisada; arreglos de la revisión | `ec28668`, `3338013` |
| 22 Cambiar de clase con el lugar ganado y en cualquiera de sus paquetes (H10) | Hecha y revisada; arreglos de la revisión | `32b68ac`, `0ce2602` |
| 23 La clase de cada sello y de la meta (H11, H12) | Hecha y revisada; prueba cruzada de la revisión | `15d2c04`, `aa5d18b` |
| 24 Lecturas y textos de Mis clases | Hecha y revisada; arreglos de la revisión | `0c1d9c8`, `b085c79` |
| 25 Revisión del servidor (18 a 24) | Hecha (2026-12-04): la lista de control completa en verde, sin críticos; el caso que quedó abierto (quitar la pausa con una clase después) lo decidió el usuario y está hecho (abajo) | `592441b`, `b0bfd1e` |
| Unir el 2c (16 a 27) y traerlo | Hecho: el 2c se unió a reservas-2 en `b248a9e` y se trajo aquí (2026-12-04), con tres pruebas del 2c al día con la fila y la pausa única | `7d00d6f` |
| Casos de Fable (2d) y avisos de la regla 1 | Hechos (2026-12-04): «tiene otro detrás» cuenta solo uno que todavía le sirve (`haySiguiente`: «Tu paquete vence» y «Vence en…»); «Te quedan pocas clases» cuenta la suma de todos sus paquetes vigentes, con la clave de su último paquete y nunca con un Ilimitado vigente (`pocasQuedan`, decidido por el usuario el 2026-12-04, duda 4 de Fable). Revisión del 2026-12-04: la clave es la del último paquete de clases vigente aunque ya no tenga clases (antes, solo entre los que tenían, y al gastarse el de la fila regresaba a la de uno ya avisado); por eso, si recupera clases y la suma vuelve a bajar sin un paquete nuevo, no se repite. Con la misma revisión, anotarse en la lista de espera en un día de pausa da la frase de la pausa (`anotarme` y «no se puede anotar» de `loadEspera`) y el comentario de `insertBooking` dice la regla de la suma | `1529e04`, `3a31da3`, `c2e6c45`, este commit |
| Duda 2 de Fable: paquete nuevo con el suyo en pausa | Decidido por el usuario el 2026-12-04: el nuevo sigue esperando en fila al pausado (regla 1); solo cambia lo que se le dice. Si la pausa es lo que le impide ese día, se dice la pausa: Elegir lugar ya lo hacía (`creditFor`); ahora también Reservar con la página abierta de antes (la frase de la pausa en vez de «No te quedan clases para este día.», `reservar.ts`) y Cambiar de clase («Esa clase queda fuera de tu paquete: ese día está en pausa.» también con otro en fila, `fueraDelPaquete`). Sin textos nuevos. «Para anotarte necesitas tener una clase disponible para ese día.» de la lista de espera se queda igual para todo motivo | `f987889` |
| Duda 3 de Fable: el estudio cancela una clase que ella canceló tarde | Decidido por el usuario el 2026-12-04: se le regresa lo que le costó. `cancelClass` toma también las `cancelada_tarde` de esa clase (con la clase bloqueada y la reserva `for no key update`, como las en pie), las deja en `cancelada` (la hora en que ella la canceló se queda) y pone su `clase_cancelada` +1 (0 en el Ilimitado); así `usedThatDay`, el saldo, `hasTakenClass`, el cierre de «Ver movimientos» y las invariantes la dejan de ver gastada. Con clases regresa al paquete aunque ya haya vencido o esté en pausa (el saldo es siempre sus clases menos las gastadas); se acomoda su fila como a las demás. Aviso `notices.claseCanceladaTarde`: el mismo tipo (`clase_cancelada`: correo siempre y app, vigente hasta que acaba la clase), título «El estudio canceló tu clase», destino `/mis-clases` y clave `cancelada:<reserva>` que `claseCancelada`; texto decidido por el usuario, con el día con su nombre y la hora («del jueves 3 a las 8:00 AM», sin el mes: una cancelada tarde es de las próximas horas). Con Ilimitado y `ilimitadoTardeGastaDia` apagado no hay aviso (no le costó nada). En «Ver movimientos» sale «El estudio canceló una clase · … · regresó a tu paquete» (en tierra, +1) arriba de «Cancelaste tarde · … · esa clase no regresa». `returned` cuenta también estas. Después (corrección de las dos pruebas que fallaban): `cancelClass` bloquea a sus alumnas (por id) antes de tocar sus reservas, no al final; antes solo las esperaba con el candado de llave compartida del aviso, que no choca con `lockStudent`, así que reservar otra ese día podía leer el día todavía gastado mientras el estudio cancelaba. No era un error de saldos ni del tope del día (cualquiera de los dos órdenes da lo mismo que hacerlas una tras otra), pero ahora el orden es el de siempre (clases, luego alumnas, luego escribir) y las carreras con Postgres real lo piden exacto (también G4, que aceptaba dos fechas). La prueba de la fila sin empate de vencimientos (`930368f`). Revisión del 2026-12-05 (M2, decidido por el usuario): si volvió a reservar la misma clase, un solo aviso, el de siempre; lo de la cancelada tarde se regresa igual, sin otro aviso | `edca04c`, `930368f`, este commit |
| Desempate de la regla 1 (revisión del 2026-12-05) | Decidido por el usuario el 2026-12-05: si dos paquetes vencen el mismo día, el Ilimitado primero (se queda: no gasta clases y la del otro le sirve ese mismo día; nunca contradice «el más viejo» en un caso real, porque usar el Ilimitado no hace perder nada) y luego el más viejo: el que el otro espera en fila (también más atrás, siguiendo `followsId` entre todos sus paquetes), si no el que empezó antes, si no el que se dio antes (`grantedAt`, de `student_package.created_at` en `loadPackages`, opcional en `PackageView`, sin migración); el id solo al final. `ordenRegla1(pkgs)` lo usan `pickPackage` y `paquetesVigentes`; la clave de «Te quedan pocas clases» es el último en ese orden. `ultimoDeLaFila` y el orden de Paquetes (`tu-paquete.ts`, que ya desempata por inicio) no cambian. Pruebas puras y la de la muestra (casos de Fable) (`1202a48`). Revisión siguiente (2026-12-05): la clave de «Te quedan pocas clases» es el paquete de clases vigente que se le dio al último (`grantedAt`), no el que vence al último: uno nuevo de vigencia corta que vence antes que uno viejo ya gastado vuelve a avisar (I1); un solo aviso por alumna y clase aunque la haya cancelado tarde dos veces, y las dos regresan (N1); `ultimoDeLaFila` también desempata con el orden de la regla 1, al revés: el paquete nuevo sigue al más nuevo (N3) | `1202a48`, este commit |
| 29 La pausa mueve la fila (duda 1 de Fable) | Decidido por el usuario el 2026-12-04 («si se mueve una se mueve la otra»; la tarea 29 trae la regla, las orillas y cómo). `resolveFreeze` cancela las reservas de los días de la pausa con cualquier paquete (cada una regresa al suyo) y llama `pasarAlDeAdelante` (`fila.ts`): de adelante hacia atrás, acomoda la fila y pasa al de adelante cada reserva del de la fila que cae en el vencimiento nuevo de ese, si la puede tomar (`pickPackage` con `among`; el tope del Ilimitado cuenta todos): el de la fila +1 `pausa`, el de adelante −1 `reserva`, la reserva cambia de `packageId` (solo si sigue `reservada` y con el de la fila). Si ninguno puede, se queda y la fila lo jala, como antes. Bloquea también las clases de las reservas en fila (`reservasEnFila`) y las revisa con la alumna bloqueada (`LockSetChanged`). «Ver movimientos»: «Tu pausa pasó una clase a este paquete» (el `reserva` que no es el primero de su reserva) y «Tu pausa pasó una clase a tu otro paquete» (el `pausa` de una reserva que ya es de otro, en tierra); el cierre de un paquete terminado ya no cuenta una clase que pasó a otro. Congelar: lo que regresaría y lo que regresó cuentan cualquier paquete. La duda 1 es prueba; cuatro pruebas que suponían la regla vieja se reescribieron (tres de `booking-fila` y una de `booking-move`: la clase que adelanta al de la fila ahora es una que el Ilimitado de adelante no puede tomar ese día) y la carrera G5 con Postgres real (reservar primero: la pausa ahora cancela esa clase). Pruebas nuevas en `tests/booking-pausa-fila.test.ts` y, con Postgres real, `tests/pg/pausa-fila.pg.test.ts` (aceptar contra reservar, cambiar de clase y que el estudio cancele, en los dos órdenes). Al cerrar: `tsc` limpio, lint sin errores (los 30 avisos de siempre), `P test` 167 archivos y 2234 pruebas, `test:pg` 8 y 54; fallan dos que vienen de la duda 3 (`edca04c`) y no tocan esto: «con clases y uno en fila: la que canceló tarde era su última…» (`casos-fable-2d`) depende del azar, porque A y B vencen el mismo día y la regla 1 desempata por id; y la carrera «Ilimitado: el estudio cancela la clase que canceló tarde…» (`casos-fable-2d.pg`) falla también sin estos cambios: `cancelClass` espera a la alumna con un candado de llave compartida (el aviso) que no choca con el de `book`, así que `book` no espera a que el estudio termine Confirmado por el usuario el 2026-12-05 (revisión, M4): las reservas de los días de la pausa se cancelan con cualquier paquete, también con un segundo que ya corre junto al primero. | `c6e3244`, `799845d` |
| 26 «Congelar» vive en Mis clases (H3) | Hecha y revisada (Opus en high, con comprobación visual); arreglos de la revisión (el saldo del menú vuelve a sumar la fila), la spec 2A al día con el boleto de Paquetes y el aviso de «Listo» compartido | `bbd84f1`, `b2dd9c6`, `3fcfc62`, `93226aa` |
| 27 Los errores con 16 px de aire (H15) | Hecha y revisada | `e342a6d` |
| 28 El copo nuevo (H16) | Hecha y revisada | `c330ab6` |
| 12 Mis clases | Hecha y revisada (Opus en high, con comprobación visual a 390 y 1280 px); arreglos de la revisión | `c9ffd5c`, `7fff27f`, `1bf27bc` |
| Unión a `reservas-2` (26, 27, 28 y 12) | 2026-12-05, sin migración | `75eb78f` |
| 13 La ventana de cancelar (H9) | Hecha y revisada | `279235f` |
| 14 Cambiar a otra clase (H10) | Hecha y revisada; arreglos de la revisión | `c308904`, `46559a8` |
| 15 Tu camino, Todas mis clases y la meta lograda | Hecha y revisada | `8a743b5`, `3a63096` |
| 16 Congelar | Hecha y revisada; arreglos de la revisión (el calendario nunca se encoge, `cabecera.tsx`) | `d767e02`, `716153d`, `6920a06`, `b1c021e`, `874b2af` |
| 17 Cierre (pasos 1 a 6 y 8) | Hecha (2026-12-05): las metas salen del ajuste en todos lados (`giroMeta(n, metas)`, `Celebracion.metas`, `CaminoLinea` con `metas`); datos de prueba y pruebas de navegador de lo que faltaba (le ganan el lugar en «Tu clase», cambiar al siguiente paquete, Mis clases de punta a punta, los estados de Congelar, dos paquetes a la vez); README. Revisión aparte de la tarea y de la rama, con sus arreglos (`?paquete=` en cada tarjeta, `congelarHref`; un solo aviso de «listo» con `useAvisoAlVolver`; `Renglones`). Paso 8 con el OK del usuario: el error de cancelar y de quitar la pausa enseña el mensaje del servidor (`fallaDelServidor`, decidido por el usuario el 2026-12-05) y las correcciones 1 y 3 a 7 (más la línea de Tu camino) pasaron a la spec 2A; la 2 sigue en la sección 11. El paso 7 (fidelidad con Fable) y la unión los lleva el coordinador | `4bf10f4`, `c922dd2`, `939d41e`, `29c5854`, este commit |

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

**Tareas 18 a 25 (2026-12-04).** Ejecutadas con subagent-driven-development en `r-2d` (ya traía `reservas-2` en `b5cad57`): un agente por tarea (Opus en high; la 20 en xhigh con el OK del usuario) y otro aparte (Opus en high) que revisó contra el plan, la spec y la calidad; los arreglos los hizo el mismo agente que implementó. La 25 la hizo otro agente aparte sobre todo el rango. **Al cerrar:** `P test` 159 archivos y 2000 pruebas, `test:pg` 6 y 36, `tsc` limpio, lint sin errores (los mismos 30 avisos, ninguno en estos archivos). Sin pruebas de navegador.

Lo que cambió respecto al texto de las tareas (además de «Cambios al acuerdo» A y B):

- **T18:** `db:generate` puso las sentencias en otro orden (el plan lo permite); el relleno se probó aparte con datos de antes (sin pausas, varias aceptadas, retiradas, un día, vigencia 0).
- **T19:** `PaqueteCongelable.enFila` llegó con la 20, como dice su tabla.
- **T20:** `cancelClass` no usa `lockStudent` (lanza con una alumna dada de baja y el estudio no podría cancelar la clase): bloquea con `for no key update` y acomoda la fila de todas, también la dada de baja. `filaFechas` se mudó a `decide.ts` (`fila.ts` la reexporta) y `pickPackageAfterHolds` la aplica a la fila entera tras cada oferta: así se adelanta también el tercero de la fila (antes la lista de espera se saltaba a la alumna). Una prueba de `booking-decide` que daba un estado imposible (A sin clases con B aún esperando) se reescribió con uno real que prueba lo mismo. El «no existe un siguiente» de `dueExpiryNotices` va con `alias` de Drizzle. `liftFreeze` pide solo las columnas que usa (no trae `reasonNote`).
- **T21:** una línea de la prueba del plan cambió para no sumar un aviso de lint; prueba de `couldTake` con el ajuste encendido y apagado; el bloque «Para la tarea 26» ya no pide cambiar `movimientos.ts`.
- **T22:** el reformer se busca antes que el paquete, así que una clase llena **y** fuera de sus paquetes dice «se llenó» (la pantalla no ofrece esas fechas). Prueba nueva con la fila que retrocede al soltar la clase que la adelantaba y que queda como estaba si ningún paquete sirve; `paqueteDelCambio` con nombre.
- **T23:** prueba con la base de que la clase de cada meta es la misma en Tu camino y en la meta lograda, también con dos tomadas a la misma hora.
- **T24:** se conservó la prueba de `lugarToast(4)`. Arreglos de la revisión hacia el dibujo: `regresanTexto(regresan, today)` dice «de hoy» y une con «y del», y cuenta clases, no días; `cambioToast` dice «el jueves 3»; `porVencer` es null si al paquete ya no le quedan clases (como el aviso de la regla 13). Punto 12 de «Cambios al acuerdo (fragmento B)».

**Caso de la revisión de la 25 (viene de la 19), decidido por el usuario el 2026-12-04: opción 1, el tope.** Hecho en `b0bfd1e`: `liftFreeze` deja el vencimiento nuevo en el de `liftPreview`, pero nunca antes de la fecha de la última clase en pie de ese paquete (`ultimaClaseEnPie`: reservada, tomada o falta, como la fila; las canceladas no cuentan) ni después del vencimiento con la pausa puesta; va en la misma transacción, con la alumna bloqueada, y la fila se acomoda después. `venceSiQuita` lleva el mismo tope (mismo cargador y `liftPreview(…, tope)`), así que la ventana de H6 y el aviso dicen la fecha que se guarda. En el ejemplo de abajo vence el 14, no el 12. La spec 2A (regla 8, «Quitar la pausa») ya lo dice. Sin pantalla nueva. El caso como se planteó: quitar la pausa puede dejar una clase ya reservada después del vencimiento nuevo (A vence el 11, pausa del 8 al 12 → vence el 16; reserva el 14 con A; la quita el 9 → A vuelve al 12 y la clase del 14 sigue con A; si la cancela a tiempo, regresa a un paquete vencido). La spec no lo dice. Salidas: (1) tope: el vencimiento nuevo nunca antes de su última clase en pie, como la fila (costo bajo, sin pantalla nueva); (2) no dejarla quitar y decírselo (estado nuevo en la ventana de H6, dibujo de Fable); (3) pasar esas clases al paquete que toque (alto: saldo, movimientos, avisos); (4) dejarlo.

**Spec 2A al día con la semana del horario:** la semana va por páginas de 7 días desde hoy («Del 4 al 10»), no de lunes a sábado (lectura 29); quedó escrito al traer `reservas-2` en `7d00d6f`.

Menor, de la revisión del tope: una oferta de la lista de espera abierta para una clase después del vencimiento con tope no se volvía a revisar al quitar la pausa; al aceptarla le salía «sin clase» y el lugar pasaba a la siguiente. La ventana de H6 podía enseñar una fecha que cambia si reserva en otra pestaña antes de confirmar. **Las dos, decididas por el usuario el 2026-12-04 y hechas** (este commit, sobre `b0bfd1e`):

- **El tope también cuenta el lugar que le aparta la lista de espera.** `topeAlQuitar` (antes `ultimaClaseEnPie`) suma las ofertas `ofrecida` que no han vencido a la hora `now` (la misma cuenta que `couldTake` y `acceptOffer`). Una oferta no guarda paquete: se le cuenta al que le toca con el reparto de la lista de espera (`apartadosPorPaquete`, que comparte el reparto con `pickPackageAfterHolds`), con los paquetes como están, todavía en pausa. Así, después de quitarla, la puede tomar con ese paquete; si la deja pasar, se queda con esos días. Una oferta vencida no cuenta y la que se le cuenta a otro paquete no lo mueve. `venceSiQuita` usa el mismo cargador.
- **La fecha que vio se revisa antes de quitarla.** `liftFreeze` recibe `expectedExpiry` (opcional; el equipo no lo manda) y, con la alumna bloqueada, si ya no es la que quedaría no quita nada y devuelve `{ ok: false, reason: 'fecha_cambio', newExpiry }`; si sí, `{ ok: true, newExpiry }`. `quitarPausa` y `quitarPausaAction` lo pasan (la acción solo llama `refresh()` si se quitó). Texto: `quitarFechaCambio(newExpiry)`, «La fecha cambió: tu paquete vencerá el 14 de diciembre.». La ventana de la tarea 12 (paso 10) ya lo usa.

Lo menor de la revisión de `7ce8f6d` (aprobada), **decidido por el usuario el 2026-12-04 y hecho** (este commit):

- **La carrera con una oferta que llega a la vez.** `couldTake` lee los paquetes sin bloquear a la alumna: una oferta que se hacía mientras se quitaba la pausa, ya leído el tope, se decidía con el vencimiento de la pausa y después daba «sin clase». Ahora `liftFreeze` bloquea antes, como `resolveFreeze`, las clases donde espera o tiene un lugar apartado (`clasesEnEspera`, de las que todavía no empiezan); después de bloquear a la alumna vuelve a leerlas y, si apareció una en una clase sin bloquear, `LockSetChanged` y `inBookingTx` vuelve a empezar. Orden: clases → alumna. Prueba con Postgres real que falla sin los bloqueos (determinista: otra conexión detiene la quita al guardar el vencimiento mientras otra alumna cancela en esa clase) y prueba del reintento.
- **Ofertas que se le cuentan al de la fila detrás.** Con la fila recorrida al quitar la pausa, el de la fila podía dejar de cubrir su lugar apartado (el caso de la revisión: abreDias 60, el lugar del 15 de enero de B). `topeFila` (puro, en `decide.ts`) da el vencimiento más temprano de A con el que `filaFechas`, con las mismas clases reservadas que usa `acomodarFila`, sigue cubriendo cada lugar apartado a un paquete detrás de A (directo o por `followsId`); prueba día por día hacia atrás desde el vencimiento con la pausa. En el caso de la revisión A vence el 15 y B va del 16 de diciembre al 15 de enero. Las clases reservadas de la fila no hacían falta: `filaFechas` ya las cubre (empieza a más tardar en la primera y vence a lo menos en la última).
- **Pruebas que faltaban:** `fecha_cambio` porque la oferta venció entre la ventana (8:10, el 14) y el botón (8:35, el 12; con el 12, se quita), y el reparto de ofertas con un Ilimitado (puro y con la base).
- **`topeFila` ya no es todo o nada** (revisión de `738aae0`, decidido por el usuario el 2026-12-04, hecho en el commit que sigue a `738aae0`): un lugar que la fila no cubre ni con la pausa puesta se deja fuera y los demás conservan su tope.
- **`expectedExpiry` se valida** en `quitarSchema` como fecha real (`isRealDate`); si no, el mismo «No encontramos esa solicitud.», sin repetir lo que llegó.

Menores que quedan (para la fidelidad de la 17 o para el usuario):

- Una pausa que empieza hoy y se quita ese día queda `quitada` y Congelar dice «Quitaste su pausa antes de que empezara.», aunque ese día ya decía «En pausa» y canceló sus clases de hoy.
- `porVencerTexto` trae «Vence hoy» y «Vence mañana», que no están dibujados; `porVencer` sale también durante una pausa en curso.
- ~~Con una pausa del primero que alcanza al de la fila (C6), ella puede reservar con el de la fila dentro de los días de la pausa.~~ Resuelto en la tarea 29 (2026-12-04): el de la fila se recorre con la pausa.
- `insertBooking` no manda «Te quedan pocas clases» con motivo `cambio`, aunque el cambio ya puede restarle a otro paquete.
- `cambioPaqueteTexto('otro')` = «Se toma de tu otro paquete.»: con tres paquetes queda ambiguo.
- `ClaseDeMeta.coachName` es el nombre completo y `selloTexto` espera el corto: la pantalla (15) lo pasa por `coachViews`.
- `resolveFreeze` y `withdrawFreeze` todavía hacen `select()` de la solicitud entera; `follows_id` sin índice (sumarlo en la próxima migración si crece).

**Para la 26:** el 2c ya está unido a `reservas-2` (`b248a9e`). Al traerlo chocan la spec (lo esperado) y `src/lib/alumna/clase.ts` (comprobado con `git merge-tree`, sin tocar el worktree).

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
- **Modelo:** tareas 1 a 9 y 11 (saldos, clases que regresan, vigencias y concurrencia) con Opus en high y revisión en agente aparte; las de pantalla, con Opus en high cuando tengan su dibujo (antes Sonnet en medium; cambió el 2026-12-04, «Modelos y esfuerzo» de CLAUDE.md: con Sonnet las pantallas salían distintas del dibujo), cada una con su comprobación visual a 390 y 1280 px antes de la revisión.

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
12. **(Reemplazada por H1, 2026-12-04: ver «Decisiones del usuario (2026-12-04)» y la tarea 19; los estados son en revisión, pausa aceptada que no empieza, en pausa, no se pudo y ya la usó.)** **Estados de la pausa en Mis clases**, por paquete (de cada paquete vigente, lectura 6): «En revisión» mientras haya una en revisión; si no, «En pausa» desde que se acepta hasta su último día; si no, «No se pudo» si la última solicitud de ese paquete no se aceptó y no ha tocado «Entendido». «No se pudo» no se va solo (así está en el prototipo); por eso la columna `seen_at`. Como en el prototipo, «En revisión» nombra las clases de esas fechas que siguen reservadas (las que regresarían) y «En pausa» las que regresaron. «Vencería el…» de «En revisión» es lo que pasaría si se acepta hoy: si la pausa ya empezó, cuenta desde hoy, como `resolveFreeze`.
13. **(Reemplazada por H1, 2026-12-04: una sola pausa por paquete; «Congelar» se ofrece si el paquete no la ha usado, no está en fila y no tiene una en revisión.)** **Congelar con varios paquetes vigentes:** el servidor da cada uno con lo suyo (días usados, días que quedan, reservas que regresarían); cómo elige uno lo dibuja Fable. **«Congelar» se puede pedir según la regla 8**: le quedan días y ese paquete no tiene una solicitud en revisión, aunque tenga a la vista una pausa aceptada o «No se pudo» (la spec deja usar los 15 días en varias pausas). En el prototipo el estado ocupaba el lugar del botón; cómo se ven los dos juntos lo dibuja Fable.
14. **Nombres de coach:** el servidor da el nombre completo y el id de la coach. Las pantallas lo pasan por `coachViews` del 2c (nombre corto y foto), igual que el horario.
15. **Avisos:** este paquete no crea avisos nuevos. Los que ya escriben las reglas del 2a (reserva cambiada, pausa aceptada o no) se quedan como están, con sus claves, que el 2e lee.
16. **«Otro» lleva su texto** (decidido por el usuario el 2026-12-01: «así saben si es algo válido o no»). Con «Otro», el texto es obligatorio, de 1 a 140 letras, sin espacios de sobra al principio ni al final; con «Viaje» o «Enfermedad» no se guarda texto aunque llegue. Lo ve el equipo al contestar la pausa (tarea 7) y ella en «En revisión». Como puede traer algo de salud aunque no se le pida, va con la regla de los datos de salud (arriba) y debajo del campo dice «No hace falta que nos des detalles de salud.». Quién del equipo ve las pausas lo decide el carril del panel.
17. **Una pausa puede pasar del vencimiento** (decidido por el usuario el 2026-12-01). El primer día puede ser hasta el día que vence el paquete; el último puede caer después, y el vencimiento se recorre todos los días pedidos. Ejemplo: paquete al 23 de diciembre, pausa del 20 al 30 → vence el 3 de enero. Empezar el 24 no se puede. Así está en el 2a; el calendario de Fable sigue esta regla (tarea 16). Su texto pasa a «La pausa tiene que empezar a más tardar el día que vence tu paquete.» (decía «antes de que venza», que no es lo que hace; tarea 3). Si el equipo la contesta después del vencimiento, ya no se puede aceptar (`resolveFreeze` del 2a); el panel lo dice antes de que lo intenten (`noSePuede`, tarea 7) y la duda quedó para las dueñas en la sección 11.
18. **Sin «Deshacer»** (decidido por el usuario el 2026-12-01). Lo que no tiene vuelta se pregunta antes de hacerlo: cancelar abre su ventana (lectura 1) y cambiar de clase pide tocar «Cambiar a esta clase · lugar {n}» después de elegirla. Cambiar de lugar no pregunta: si se equivoca, elige otro.
19. **(Reemplazada por el dibujo, 2026-12-04: la ventana de tarde dice «Faltan menos de 6 horas: sí se usa de tu paquete.» sin contar horas; tarea 24.)** **Las horas de la ventana de tarde se cuentan hacia abajo** (revisión C4): «Faltan 5 h para tu clase» con 5 h 31 min, «Falta 1 h…» con 1 h y algo, y «Falta menos de 1 h…» con menos. El prototipo redondeaba, y con 5 h 31 min decía «Faltan 6 h» junto a «Ya faltan menos de 6 horas». Es la única diferencia con su texto; va en el commit.
20. **Toda acción que cambia lo que se ve en Mis clases o en el armazón llama `refresh()`** (revisión, menor 6): cancelar, cambiar de lugar o de clase, pedir y retirar una pausa, y «Entendido». «Seguir» en la meta no: la ventana se cierra sola y la siguiente carga ya no la trae.

## Dudas para el usuario

Salieron al comparar el prototipo con la spec. No frenan el servidor; si no se contestan antes de ejecutar, se hace lo recomendado.

1. **«Deshacer» en los avisos de abajo** (cancelaste, cambiaste de clase o de lugar). Está en el prototipo y no en la spec. **Decidido por el usuario el 2026-12-01: no;** en su lugar, se pregunta antes (lectura 18).
2. **Una pausa que pasa del vencimiento.** El calendario del prototipo no dejaba tocar días después del vencimiento. **Decidido por el usuario el 2026-12-01: la regla se queda como en el 2a** (lectura 17) y el calendario la sigue.
3. **«Otro» con su texto.** En computadora, «Otro» abría un campo «Cuéntanos en pocas palabras»; en celular no. **Decidido por el usuario el 2026-12-01: con texto** (lectura 16): columna `freeze_request.reason_note` (tarea 1) y su regla (tarea 3).
4. **«Pausar mis avisos esos días».** Una casilla del prototipo que no está en la spec. **Decidido por el usuario el 2026-12-01: no.**
5. **Fila más pausa (revisión C6).** Si el primer paquete está en pausa y el que va detrás lo alcanza (empieza por fecha), puede reservar con el segundo en días de pausa, mientras «En pausa» dice «no puedes reservar». **Decidido por el usuario el 2026-12-04: que lo vea Fable;** el texto no cambia por ahora y va en el paso de fidelidad de la tarea 17.
6. **Cambiarse a una clase después del vencimiento del primero con otro en fila (revisión, menor 8).** **Decidido por el usuario el 2026-12-04: regla nueva.** Cambiar de clase ya no exige el mismo paquete: la clase nueva se toma del paquete que toque, como al reservar (tarea 22).

## Correcciones para la spec 2A

Se pasan a la spec en la tarea 17, después de unir `reservas-2`, para no chocar con los cambios que le hagan el 2b y el 2c. **Todas aprobadas por el usuario (2026-12-01), salvo la 2, que espera a las dueñas.** **Pasadas el 2026-12-05 (tarea 17): la 1 y de la 3 a la 7,** junto con la línea de Tu camino en Mis clases (de 0 a la meta más alta del ajuste), el error de cancelar con el mensaje del servidor y el formato de las fechas («Hoy, lunes 30» y «Mañana, martes 1»; cortas «Hoy 30» y «Mar 1»), las dos confirmadas por el usuario ese día. La 2 sigue esperando; su duda está en la sección 11 («Cambiar de lugar en las últimas 6 horas»). Las dudas nuevas para las dueñas sí van a la sección 11 desde ya (regla del proyecto).

1. **Sección 1 y 5 (Mis clases):** «Próximas e historial» → «Próximas; lo pasado son las clases tomadas, en Tu camino» (lectura 5).
2. **Sección 5, «Tu clase»:** faltando menos de 6 horas, se puede cambiar de lugar y cancelar; cambiar de clase, no (lectura 4). Depende de lo que respondan las dueñas (la duda ya está en la sección 11, commit de este plan).
3. **Sección 5, Tu camino:** «desde cuándo» es el día de su primera clase tomada (lectura 7).
4. **Sección 4, regla 4:** «Siempre pregunta» y, si al confirmar ya es tarde y se le preguntó a tiempo, no cancela y vuelve a preguntar (lectura 1).
5. **Sección 5, congelar, y sección 6 (`freeze_request`):** «Otro» lleva un texto corto obligatorio que ve el equipo, y debajo «No hace falta que nos des detalles de salud.» (lectura 16). En la regla 8: el primer día de la pausa puede ser hasta el día que vence; el último puede caer después (lectura 17). (Lo de usar los 15 días en varias pausas quedó reemplazado por H1, 2026-12-04: una sola pausa por paquete; la spec ya lo dice desde `85652a2`.)
6. **Sección 5, avisos de abajo:** sin «Deshacer»; cancelar y cambiar de clase preguntan antes (lectura 18).
7. **Sección 5, Mis clases:** «tu paquete a la derecha» → «tus paquetes vigentes, cada uno con su saldo, su vencimiento y su estado de pausa; casi siempre es uno» (lectura 6). ~~Y «Congelar» se ofrece mientras le queden días y no tenga una solicitud en revisión (lectura 13).~~ Reemplazado por H1 (2026-12-04): «Congelar» se ofrece si el paquete no usó su pausa, no está en fila y no tiene una en revisión.

## Nombres que deja este paquete

Lo que el 2e, el 2f, el 3 y el panel toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `student.celebratedGoal` | `src/db/schema/booking.ts` (`celebrated_goal`) | La meta más alta que ya se le celebró. |
| `freezeRequest.seenAt` | `src/db/schema/booking.ts` (`seen_at`) | Cuándo tocó «Entendido» en «No se pudo». |
| `freezeRequest.reasonNote`, `REASON_NOTE_MAX`, `reasonNote` en `requestFreeze` | `src/db/schema/booking.ts` (`reason_note`), `src/lib/booking/decide.ts`, `src/lib/booking/freeze.ts` | El texto de «Otro» (lectura 16). |
| `CancelChangedError`, `expected` en `cancelBooking` | `src/lib/booking/cancel.ts` | El seguro de cancelar (lectura 1). |
| `spanDays`, `pausedDays`, `REASON_NOTE_MAX`, `acceptProblem`, ~~`fitsSamePackage`~~ | `src/lib/booking/decide.ts` | Días de una pausa, días ya pausados de un paquete, el tope del texto de «Otro» y por qué ya no se puede aceptar una pausa (lo usan `resolveFreeze` y el panel; con `usada`, H1, desde la tarea 19). `fitsSamePackage` (tarea 11) **se quita en la tarea 22**: con la regla nueva del 2026-12-04 la clase nueva se toma de cualquiera de sus paquetes. |
| `listFreezeRequests` (con `noSePuede`), `countPendingFreezes`, `FREEZE_STATUSES`, tipo `FreezeForTeam` | `src/lib/booking/freeze-list.ts` | **Para el panel:** las solicitudes de pausa con lo que hace falta para contestarlas, si todavía se pueden aceptar y cuántas faltan. Desde la tarea 19 (revisión C5), `FREEZE_STATUSES` trae `'quitada'` y `diasQuedan` es 0 si el paquete ya usó su pausa. |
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

**Nuevos del 2026-12-04 (tareas 18 a 28 y pantallas).** El detalle y los ajustes de último momento están en los «Cambios al acuerdo» de cada fragmento.

| Nombre | Dónde | Qué es |
|---|---|---|
| `studentPackage.validityDays`, `studentPackage.followsId`, `freezeRequest.liftedAt`, estado `'quitada'` | `src/db/schema/booking.ts`, migración `reservas-2d-fila` (tarea 18) | La vigencia de cada paquete, a quién sigue en la fila y cuándo se quitó una pausa. |
| `followsId`, `validityDays` en `PackageView` | `src/lib/booking/` (`loadPackages`) | Para acomodar la fila. |
| `filaFechas`, `acomodarFila`, `ultimoDeLaFila`, `tieneSiguiente` | `src/lib/booking/fila.ts` (tarea 20) | Los paquetes en fila (regla 1, H2). `enFila` vive en `decide.ts` y `fila.ts` lo vuelve a exportar. |
| `liftPreview`, `usesDay(rules)`, `enFila`; `freezeProblem` con `usada` y `enFila`; `HOLDING` y `USES_DAY` (se mudan aquí; `core.ts` los vuelve a exportar) | `src/lib/booking/decide.ts` | Quitar la pausa, el día que gasta el Ilimitado (H9) y la fila. |
| `liftFreeze` | `src/lib/booking/freeze.ts` | Quitar la pausa (H1, H6). |
| `usedThatDay(db, studentId, localDate, rules, exceptBookingId?)` | `src/lib/booking/` | Firma nueva: recibe las reglas (tarea 21). |
| `ilimitadoTardeGastaDia` | `bookingRulesSchema` (ajuste, arranca en `true`) | Cancelar tarde con Ilimitado gasta la clase del día (H9). |
| `pickPackageAfterHolds(…, today, bookedDates = {})` | `src/lib/booking/decide.ts` | Sexto parámetro `today` y séptimo `bookedDates` (fechas ya reservadas por paquete), para simular la fila como `filaFechas` (tarea 20; revisión, menor 3). |
| `fechasEnFila(db, studentId, pkgs, today)`, `paquetesAlSoltar(pkgs, { packageId, date }, today, bookedDates)` | `src/lib/booking/fila.ts` (tareas 20 y 22) | Las fechas reservadas de los paquetes que pueden moverse, y cómo quedan sus paquetes si suelta una clase (puro; lo usa `loadCambio`). |
| `fueraDelPaquete(packages, date, usedThatDay, rules, today)`; `Cambio.fuera`; `CambiarClaseResult` `hecho` con `bookingId`, `ganado` y `paquete` | `src/lib/booking/decide.ts`, `src/lib/alumna/cambiar-clase.ts` (tarea 22) | Por qué una clase no cabe en ninguno de sus paquetes, y el cambio con el lugar ganado y de qué paquete se tomó (H10 y la regla nueva). |
| tipo `MoveResult` (`BookResult` con `paquete: 'mismo' \| 'siguiente' \| 'otro'`) | `src/lib/booking/move.ts` (tarea 22) | Lo que devuelve `moveBooking`. |
| `Meta.clase`, `Celebracion.clase`, tipo `ClaseDeMeta` | `src/lib/alumna/camino.ts`, `metas.ts` (tarea 23) | La clase de cada sello y de la meta (H11, H12). |
| `quitarPausa`, `Pausa` con `'usada'` (y su `quitada: boolean`), `sigue` y `venceSiQuita`; `PaqueteCongelable` con `usada` y `enFila` | `src/lib/alumna/congelar.ts` (tarea 19) | Quitar la pausa y sus estados. `quitada`: la quitó antes de que empezara (revisión C10). |
| `MiPaquete.pausaUsada` (`{ from, to, quitada }`), `enFila`, `porVencer`; `MiClase.ilimitado`; `MisClases.vencio` y `reglas` con `cancelarHoras`, `ilimitadoTardeGastaDia`, `venceAvisoDias` e `ilimitadoPorDia` | `src/lib/alumna/mis-clases.ts` (tarea 24) | Lo que leen las pantallas. |
| `cancelDialog(kind, ilimitado, tardeGasta, cancelarHoras, date, today)` (con `icono`), `CANCEL_YA_TARDE`, `pausaTextos(p, today)`, `pausaAceptadaTexto`, `usadaTexto`, `quitarTextos(venceSiQuita, sinEmpezar)`, `quitarToast`, `quitarFechaCambio(newExpiry)`, `RETIRADA_TOAST`, `cambioGanadoTexto` (`{ aviso, boton }`), `cambioLlenaTexto`, `cambioErrorTexto`, `cambioPaqueteTexto`, `cambioToast(c, today, paquete)`, `filaTexto` (`{ titulo, detalle }`), `caminoFaltaTexto(faltan, siguiente, ultima)`, `porVencerTexto`, `vencioTexto`, `topePausaTexto`, `vencePausaTexto`, `diasPausaTexto`, `venceriaTexto`, `regresanTexto`, `selloTexto` | `src/lib/alumna/mis-clases-textos.ts` (tareas 23 y 24) | Los textos nuevos del dibujo y de las respuestas del usuario a la revisión. Las pantallas no los repiten. |
| `quitarPausaAction({ requestId, expectedExpiry })` → `LiftResult` (`{ ok: true; newExpiry }` o `{ ok: false; reason: 'fecha_cambio'; newExpiry }`) | `src/app/alumna/_acciones/mis-clases.ts` | Quitar la pausa. `expectedExpiry` es la fecha que le dijo la ventana; si cambió, no se quita (decidido por el usuario el 2026-12-04). |
| `Copo`, `COPO_D` | `src/components/alumna/copo.tsx` (tarea 28) | El copo nuevo (H16). |
| `diaLargo`, `diaCorto`, `claseEstado`, `tuClaseTarde`, `notaCambia`, `lugarGanado`, `lugarFalla`, `paquetesVista(mis, today)`, `enPausaHoy`, `vacio`, tipos `PausaAccion`, `PaqueteVista` (con `congelarHref`, `/congelar?paquete=<id>`; la acción «solicitud» lleva su `href`); `CANCELAR_FALLA`, `cancelarVista`, `fallaDelServidor(mensaje, porOmision)` | `src/lib/alumna/mis-clases-vista.ts` (tareas 12, 13 y 17, puro) | Lo que pinta Mis clases. `fallaDelServidor`: el mensaje del servidor al fallar cancelar o quitar la pausa, o el de la pantalla si no trae uno propio (decidido por el usuario el 2026-12-05). |
| `MisClasesVista`, `TuClase`, `TuClaseDatos`, `QuitarPausa`, `CancelarVentana`, `PaqueteCelular`, `PaqueteColumna`, `CaminoLinea` (`clases`, `metas`: las del ajuste, llega a la más alta; antes `ultima`, tarea 17), `AvisoListo`, tipo `Aviso`, `ProximaCelular`, `DespuesCelular`, `ClaseBoleto`, `SinClases`, `Renglones` (`renglones.tsx`: parte un texto en renglones por «. »; lo usan `TuClase`, `CambioEncabezado` y `CambioLugar`) | `src/components/alumna/mis-clases/` (tareas 12, 13 y 17) | Las piezas de Mis clases. |
| `deAhoraTexto`, `diaCorto`, `yaEsTexto`; `useAvisoAlVolver(avisar)`, `dejarAviso`; `CambioEncabezado`, `CambioRail`, `CambioLugarRail`, `CambioLugarSheet` | `src/lib/alumna/cambio-vista.ts`, `src/components/alumna/aviso-al-volver.tsx`, `src/components/alumna/mis-clases/` (tarea 14) | Cambiar a otra clase. `useAvisoAlVolver` (antes el componente `AvisoAlVolver`, tarea 17) lee el aviso que dejó `dejarAviso` y lo pasa al `AvisoListo` de la pantalla: nunca hay dos a la vez. |
| `camino-vista.ts` (`sellosVista`, `porMes`, `LO_TUYO_DESDE`, `giroMeta(n, metas)`…), `calendario-pausa.ts` (`tocarDia`, `alertaTexto`, `resumenPausa`, `estadoCongelar`…); `Celebracion.metas` | `src/lib/alumna/` (tareas 15, 16 y 17, puros salvo `metas.ts`) | Tu camino y Congelar. `giroMeta` y la meta lograda usan las metas del ajuste (tarea 17; fuera `metaFecha` y `totalTitulo`). |
| `CabeceraCelular`, `EtConLiga`, `H1` | `src/components/alumna/cabecera.tsx` (tarea 16, revisión) | La cabecera de celular, el renglón chico con liga y el título de Tu camino y Congelar. |
| `aireDelError`; `auth2d`, `CORREOS_2D`, `datos2d`, `datos17` (tipo `Datos17`) | `tests/e2e/alumna-helpers.ts` (tareas 27, 12 y 17) | Las pruebas de navegador del 2d: el aire del error (H15) y las alumnas del 2d (revisión C9). |
| Rutas `/mis-clases`, `/mis-clases/cambiar/[bookingId]` y `/[classId]`, `/mis-clases/camino`, `/mis-clases/camino/lista`, `/congelar` | `src/app/alumna/(app)/` | Las pantallas del 2d. `?clase=`, `?cancelar=` y `?quitar=pausa` abren sus ventanas en Mis clases. |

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

## Las pantallas dibujadas del 2d (2026-12-04)

**Puesto al día el 2026-12-04** con las pantallas dibujadas por Fable en tres vueltas: artifact https://claude.ai/artifact/PdoU52us1aAYHz8tmC9cJP, versión 5 (16 pantallas); lo que eligió el usuario, en `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2D.md`; lo que el dibujo le pide al plan y al servidor, en la sección H de `CORRECCIONES-CODIGO.md` de esa carpeta (H1 a H17; D-27 en `DESIGN_DECISIONS.md`). Para verlo: en esa carpeta, `node herramientas\arma.cjs d1` arma la página que abre como eligió (fuente en `fuente\mas-2d.js`, `mas-2d.css` y `d1.js`); `node herramientas\prueba-d1.cjs` la prueba y `node herramientas\mide-errores.cjs` mide el aire de los errores. La spec 2A ya trae el cambio (`85652a2`, aprobado por el usuario).

### Lo que se confirmó contra el código (2026-12-04, `reservas-2` en `b5cad57`)

- **Ya sale tal cual:** las próximas con lo que puede hacer (cambiar de lugar hasta que empieza, de clase solo a tiempo; H8), «se hizo tarde mientras leía» (`ya_es_tarde`, H9), las fechas y «vencería el…» de «En revisión» (H5), «Entendido» que guarda `seenAt` (H5), la línea de Tu camino con «te faltan» (H7), la meta una sola vez (`celebratedGoal`, H12) y la lista completa de clases tomadas (H13: «Ver meses anteriores» se resuelve en la pantalla, sin servidor nuevo).
- **Falta o cambia:** «Quitar la pausa» no existe en el servidor (el 2c solo dejó sus botones a `/paquetes?quitar=pausa`); una pausa por paquete (H1); los paquetes en fila (H2); el ajuste del Ilimitado (H9); el cambio de clase con el lugar ganado se hace con otro reformer (H10; hoy no se hace); la clase de cada sello y de la meta (H11, H12); si la clase va con Ilimitado, la fecha en que venció, los días para «por vencer» y la fecha nueva al quitar la pausa (H4, H6, H9); los textos nuevos.
- **H15:** la app **no** trae la regla `.btn.falla+.campo-m{margin-top:-6px}` del prototipo; ahí los errores quedan a 8 px del botón por el `gap-2` del contenedor. Se arregla en `AButtonError` y se mide con una prueba de navegador (tarea 27).

### Decisiones del usuario (2026-12-04)

1. Spec aprobada tal como quedó (`85652a2`).
2. H1 y H2 como se propusieron. **La fila se vuelve a calcular al aceptar una pausa y al descongelar**, sea porque la alumna la quita o porque se acabaron sus días (el reloj). Una clase para después del vencimiento del primero se reserva con el de la fila.
3. La pausa dice **«Sigue el…»** en toda la app (el día siguiente al último de la pausa), no «Hasta el…» como el dibujo: una sola fecha, como decidió el 2026-12-02 para el 2c.
4. Con un paquete en fila, el boleto de Paquetes enseña el que está usando y un renglón «Después: Paquete 12 clases», **sin la frase**; el saldo del menú suma todas sus clases.
5. H10 como el dibujo: con el lugar ganado, el cambio se hace con el sugerido.
6. H3 se hace aquí, en el 2d, **después de unir el 2c** (tarea 26): si se hiciera en el 2c, sus botones llevarían a `/mis-clases`, que da 404 hasta la tarea 12.

**Respuestas del usuario a la revisión (2026-12-04)**, ya aplicadas en las tareas:

7. **Pausa aceptada que todavía no empieza** (revisión C3): estado «Pausa aceptada» y «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.» (con un solo día, «El 8 de diciembre. Ese día no corre y no podrás reservar.»), en Mis clases, en Congelar y en el boleto de Paquetes (que pierde «En pausa desde el 8 dic»). Si la quita antes de que empiece: «Tu paquete vuelve a vencer el 30 de diciembre.» en lugar de «Tus días vuelven a correr desde hoy…». Tareas 24, 12, 16 y 26.
8. **Congelar después de quitar la pausa antes de que empezara** (revisión C10): «Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.». Tareas 19, 24, 16 y 17.
9. **Fila más pausa** (revisión C6): que lo vea Fable en la fidelidad (tarea 17); el texto no cambia.
10. **Cambiar de clase ya no exige el mismo paquete** (revisión, menor 8; regla nueva). La clase nueva puede caer en cualquiera de sus paquetes, el de la fila incluido: la vieja regresa a su paquete y la nueva se toma del que toque, igual que al reservar. Solo a tiempo (equivale a cancelar a tiempo y reservar). «Esa clase queda fuera de tu paquete…» solo sale si ninguno sirve; con varios, «tus paquetes». Si la clase nueva sale de otro paquete, el aviso lo dice: «…se toma de tu siguiente paquete». Tarea 22 (servidor), 24 (texto) y 14 (pantalla); la spec se cambia en la tarea 22.
11. **Lo que la revisión dejaba resolver con su recomendación** queda decidido así: el panel sabe de H1 (C5, tarea 19); `cancelClass` reacomoda la fila (C2, tarea 20); el saldo del menú sabe de la fila (C1, tarea 20); «mientras lo pensabas» con Ilimitado usa la ventana de tarde de siempre y lo mira Fable (B1 del fragmento B, tarea 13 y fidelidad de la 17); B2 a B5, C1, C3, C4 y D3 a D7 como están; D1 y D2, que lo diga Fable en la fidelidad.

### Orden y modelos

| Tarea | Qué | Modelo | Espera a |
|---|---|---|---|
| 18 | Columnas y migración (`validityDays`, `followsId`, `liftedAt`, `quitada`) | Opus high | — |
| 19 | H1 una pausa por paquete y quitar la pausa (H6) | Opus high | 18 |
| 20 | H2 los paquetes en fila | Opus high (xhigh si el usuario lo aprueba) | 19 |
| 21 | H9 el ajuste del Ilimitado al cancelar tarde | Opus high | 18 |
| 22 | H10 cambiar de clase con el lugar ganado y en cualquiera de sus paquetes (regla nueva del 2026-12-04) | Opus high | 20 y 21 |
| 23 | H11 y H12 la clase de cada sello y de la meta | Opus high | — |
| 24 | Lecturas y textos de Mis clases | Opus high | 19 a 23 |
| 25 | Revisión del servidor (agente aparte) | Opus high | 18 a 24 |
| — | **Unir las pantallas del 2c (16 a 27) a `reservas-2` y traerlas** (`git merge reservas-2`) | — | El OK del usuario en el 2c |
| 26 | H3 Paquetes y el botón apagado; el 2c con la firma nueva de `usedThatDay` | Opus high | 25 y el 2c unido |
| 27 | H15 los errores con aire en lo ya construido | Opus high | 26 |
| 28 | H16 el copo nuevo | Opus high | 26 |
| 12 | Mis clases, «Tu clase», quitar la pausa | Opus high | 26 a 28 |
| 13 | Cancelar | Opus high | 12 |
| 14 | Cambiar a otra clase | Opus high | 12 |
| 15 | Tu camino y la meta lograda | Opus high | 12 |
| 16 | Congelar | Opus high | 12 |
| 17 | Cierre: pruebas de navegador, fidelidad, README y unir | Opus high (pruebas y README pueden ir con Sonnet medium); fidelidad con Fable medium (con OK) | 12 a 16 |

Cada tarea se revisa contra la spec en agente aparte (Opus, high). Van en fila en `r-2d` (varias tocan los mismos archivos). Las de servidor (18 a 25) pueden ir antes de que se una el 2c; tocan `src/lib/booking/` y `src/lib/alumna/`, que el 2c también tocó en `clase.ts`, `tu-paquete.ts` y `movimientos.ts`: si el 2c se une primero, traer `reservas-2` antes de la 18.

**Ojo al traer el 2c:** la spec choca en la cabecera, «Decisiones», el Alcance, la regla 8 y la sección 5 (Mis clases y Paquetes). Se resuelve dejando lo del 2c y aplicando encima lo del 2d (`85652a2`): «Congelar» y «Quitar la pausa» salen del pie del boleto (viven en Mis clases); quitar la pausa **no** devuelve los días (H1); la pausa dice «Sigue el…».

### Qué tarea cubre cada punto de la sección H

| H | Tarea |
|---|---|
| H1 | 19 (servidor) y 16 (pantalla) |
| H2 | 20 (servidor), 12 y 26 (pantallas) |
| H3 | 26 |
| H4 | 24 (lecturas) y 12 |
| H5 | 19 y 24 (lecturas), 12 |
| H6 | 19 (`venceSiQuita`, `liftFreeze`) y 12 |
| H7 | 12 |
| H8 | 12 |
| H9 | 21 (ajuste), 24 (textos) y 13 |
| H10 | 22 (servidor, con la regla nueva de cambiar de clase) y 14 |
| H11, H12 | 23 (servidor) y 15 |
| H13 | 15 |
| H14 | 19 y 24 (lecturas y textos) y 16 |
| H15 | 27 |
| H16 | 28 |
| H17 | 24 (textos), 12, 13 y 14 |


### Task 18: La fila y quitar la pausa en la base (migración `reservas-2d-fila`)

Lo que necesitan H1 y H2 guardado en la base: los días de vigencia de cada paquete (para recalcular el vencimiento de uno en fila), a qué paquete espera, y el estado `quitada` de una pausa con la hora en que se quitó. Los paquetes que ya existen se rellenan; ninguno queda en fila (nadie tenía la regla).

**Files:**
- Modify: `src/db/schema/booking.ts` (`studentPackage`, `freezeRequest`)
- Create: la migración, con `P db:generate --name=reservas-2d-fila` (y el relleno a mano, abajo)
- Modify: `src/lib/booking/decide.ts` (`PackageView`), `src/lib/booking/core.ts` (`loadPackages`), `src/lib/booking/packages.ts` (`grantPackage` guarda `validityDays`)
- Modify (pruebas que arman paquetes): `tests/booking-decide.test.ts`, `tests/alumna-clase.test.ts`, `tests/alumna-espera.test.ts`, `tests/alumna-mis-clases.test.ts`, `tests/alumna-saldo.test.ts`, `tests/schema-reservas-2a.test.ts`, `tests/booking-packages.test.ts`
- Test: `tests/schema-reservas-2d-fila.test.ts`

**Modelo:** Opus, high (migración con relleno).

- [ ] **Step 1: Prueba que falla.** Crear `tests/schema-reservas-2d-fila.test.ts`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { isPgCode } from '@/lib/errors';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  sofia = await makeStudent(db);
});

/** La sentencia de la migración que rellena `validity_days` en los paquetes que ya existían. */
function relleno(): string {
  const dir = path.join(process.cwd(), 'drizzle');
  const file = readdirSync(dir).find((f) => f.endsWith('_reservas-2d-fila.sql'));
  if (!file) throw new Error('Falta la migración reservas-2d-fila');
  const stmt = readFileSync(path.join(dir, file), 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .find((s) => s.startsWith('UPDATE "student_package"'));
  if (!stmt) throw new Error('La migración no trae el relleno');
  return stmt;
}

describe('migración de la fila (2d)', () => {
  it('un paquete guarda los días de su vigencia y nace sin esperar a nadie', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p).toMatchObject({ validityDays: 30, followsId: null });
    expect(await loadPackages(db, sofia)).toEqual([
      { id, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', balance: 12, pauses: [], followsId: null, validityDays: 30 },
    ]);
  });

  it('solo espera a un paquete que existe', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await expect(
      db.update(studentPackage).set({ followsId: '00000000-0000-4000-8000-000000000000' }).where(eq(studentPackage.id, id)),
    ).rejects.toSatisfy((e: unknown) => isPgCode(e, '23503'));
  });

  it('una pausa puede quedar «quitada», con la hora en que la quitó; otro estado no', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const fila = { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' };
    const [r] = await db.insert(freezeRequest).values({ ...fila, status: 'quitada', liftedAt: NOW }).returning();
    expect(r).toMatchObject({ status: 'quitada', liftedAt: NOW });
    await expect(db.insert(freezeRequest).values({ ...fila, status: 'borrada' })).rejects.toSatisfy((e: unknown) => isPgCode(e, '23514'));
  });

  it('el relleno: los días entre inicio y vencimiento, menos los de sus pausas aceptadas', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    // Como un paquete de antes de la migración: del 23 nov al 23 dic, con una pausa aceptada de 5 días que lo llevó al 28.
    await db.update(studentPackage).set({ expiresOn: '2026-12-28', validityDays: 0 }).where(eq(studentPackage.id, id));
    await db.insert(freezeRequest).values([
      { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje', status: 'aceptada' },
      { packageId: id, studentId: sofia, fromDate: '2026-12-10', toDate: '2026-12-11', reason: 'viaje', status: 'no_aceptada' },
    ]);
    await db.execute(sql.raw(relleno()));
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.validityDays).toBe(30);
  });
});
```

Run: `P test tests/schema-reservas-2d-fila.test.ts`
Expected: FAIL (`validityDays` y `followsId` no existen; falta la migración).

- [ ] **Step 2: Las columnas.** En `src/db/schema/booking.ts`, agregar `type AnyPgColumn` a la importación de `drizzle-orm/pg-core` (queda `import { type AnyPgColumn, boolean, check, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';`). En `studentPackage`, después de `expiresOn`:

```ts
    /** Los días de su vigencia, copiados del tipo al darlo: con ellos se recalcula el vencimiento de uno en fila (regla 1, 2d). */
    validityDays: integer('validity_days').notNull(),
    /**
     * El paquete al que espera en fila (regla 1, 2d); null = no espera a nadie. Mientras no empieza, su inicio y su
     * vencimiento son provisionales y los mueve `acomodarFila`; una vez que empezó, ya no se mueven.
     */
    followsId: uuid('follows_id').references((): AnyPgColumn => studentPackage.id, { onDelete: 'restrict' }),
```

En `freezeRequest`, después de `seenAt`:

```ts
    /** Cuándo la quitó (regla 8, «Quitar la pausa», 2d). Si ya había empezado, sigue `aceptada` con `toDate` en el día anterior. */
    liftedAt: ts('lifted_at'),
```

y en sus restricciones, cambiar `freeze_status_check` por:

```ts
    check('freeze_status_check', sql`${t.status} in ('en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada')`),
```

Cambiar también el comentario de arriba de `freezeRequest` si enumera los estados: sumar `'quitada'` (se quitó entera antes de empezar; cuenta como usada).

- [ ] **Step 3: La migración, con el relleno.**

Run: `P db:generate --name=reservas-2d-fila`
Expected: crea `drizzle/0020_reservas-2d-fila.sql` (0020 si nadie unió otra; si no, el número que siga), su `drizzle/meta/0020_snapshot.json` y su entrada en `drizzle/meta/_journal.json`. El `.sql` trae solo esto (el orden puede variar):

```sql
ALTER TABLE "freeze_request" DROP CONSTRAINT "freeze_status_check";--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "validity_days" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "follows_id" uuid;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD COLUMN "lifted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_follows_id_student_package_id_fk" FOREIGN KEY ("follows_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_status_check" CHECK ("freeze_request"."status" in ('en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada'));
```

Si trae algo más, la rama no está al día con `reservas-2`: detenerse y revisarlo.

`ADD COLUMN … NOT NULL` sin valor falla con los paquetes que ya hay en producción. **Editar el `.sql` a mano** (el snapshot no cambia: describe cómo queda al final): reemplazar la línea de `validity_days` por estas tres sentencias, cada una con su `--> statement-breakpoint` al final:

```sql
ALTER TABLE "student_package" ADD COLUMN "validity_days" integer;--> statement-breakpoint
UPDATE "student_package" SET "validity_days" = (("student_package"."expires_on" - "student_package"."starts_on") - coalesce((SELECT sum("freeze_request"."to_date" - "freeze_request"."from_date" + 1) FROM "freeze_request" WHERE "freeze_request"."package_id" = "student_package"."id" AND "freeze_request"."status" = 'aceptada'), 0))::int;--> statement-breakpoint
ALTER TABLE "student_package" ALTER COLUMN "validity_days" SET NOT NULL;--> statement-breakpoint
```

El `UPDATE` tiene que empezar exactamente con `UPDATE "student_package"`: la prueba lo busca así. `follows_id` queda vacío en todos: ningún paquete de antes espera en fila.

**Ojo (revisión, menor 1):** el relleno está escrito a mano. Si alguien borra esta migración y la vuelve a generar con `drizzle-kit`, el relleno se pierde y en producción falla el `NOT NULL`. En la primera línea del `.sql` (no junto al `UPDATE`: la prueba busca la sentencia que empieza con `UPDATE`), dejar este comentario:

```sql
-- Relleno escrito a mano (plan del 2d, tarea 18): si se vuelve a generar esta migración, copiar otra vez estas tres sentencias.
```

La prueba `relleno()` de este paso lo atrapa (falla si el `UPDATE` no está), pero el comentario avisa antes de llegar a ella.

- [ ] **Step 4: `PackageView` y `loadPackages`.** En `src/lib/booking/decide.ts`, en `PackageView`, después de `pauses`:

```ts
  /** El paquete al que espera en fila (regla 1), o null. */
  followsId: string | null;
  /** Los días de su vigencia: el vencimiento de uno en fila es su inicio más estos días. */
  validityDays: number;
```

En `src/lib/booking/core.ts`, en `loadPackages`, la primera consulta queda:

```ts
  const pkgs = await db
    .select({
      id: studentPackage.id,
      classes: studentPackage.classes,
      startsOn: studentPackage.startsOn,
      expiresOn: studentPackage.expiresOn,
      followsId: studentPackage.followsId,
      validityDays: studentPackage.validityDays,
    })
    .from(studentPackage)
    .where(eq(studentPackage.studentId, studentId));
```

- [ ] **Step 5: `grantPackage` guarda la vigencia.** En `src/lib/booking/packages.ts`, dentro de `.values({ … })`, después de `expiresOn: addDays(startsOn, type.validityDays),`:

```ts
        validityDays: type.validityDays,
```

(La fila llega en la tarea 20.)

- [ ] **Step 6: Las pruebas que arman paquetes.** Cada fábrica de `PackageView` suma los dos campos nuevos antes de `...o` / `...over` (ninguno espera en fila):
  - `tests/booking-decide.test.ts:6`: `({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 29, ...over })`
  - `tests/alumna-clase.test.ts:14`: `({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], followsId: null, validityDays: 44, ...o })`
  - `tests/alumna-espera.test.ts:20`: `({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 7, pauses: [], followsId: null, validityDays: 44, ...o })`
  - `tests/alumna-mis-clases.test.ts:15`: `({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], followsId: null, validityDays: 44, ...o })`
  - `tests/alumna-saldo.test.ts:12`: `({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-30', balance: 7, pauses: [], followsId: null, validityDays: 59, ...o })`

  En `tests/schema-reservas-2a.test.ts:24`, el paquete que se inserta directo suma `validityDays: 30` (queda `const pkg = { typeId: type.id, name: type.name, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', validityDays: 30, origin: 'script' };`).

  En `tests/booking-packages.test.ts:70`, lo que espera `loadPackages` suma `followsId: null, validityDays: 30`:

```ts
    expect(await loadPackages(db, sofia)).toEqual([
      { id, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', balance: 12, pauses: [{ from: '2026-12-01', to: '2026-12-03' }], followsId: null, validityDays: 30 },
    ]);
```

  `tests/helpers/booking.ts` no arma `PackageView` (los paquetes de prueba salen de `grantPackage`, que ya guarda la vigencia): no cambia. **Para la unión con el 2c (tarea 26):** sus pruebas (`tests/alumna-tu-paquete.test.ts`, `tests/alumna-movimientos.test.ts` y las que tengan una fábrica de `PackageView`) suman los mismos dos campos; `tsc` las encuentra.

- [ ] **Step 7: Correrla y verla pasar.**

Run: `P test tests/schema-reservas-2d-fila.test.ts tests/schema-reservas-2a.test.ts tests/schema-reservas-2b.test.ts tests/schema-reservas-2d.test.ts tests/booking-packages.test.ts tests/booking-decide.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores (si `tsc` señala otra fábrica de `PackageView`, sumarle `followsId: null, validityDays: <días entre startsOn y expiresOn>`).

Run: `P test`
Expected: todo en verde (nada cambia de comportamiento todavía).

- [ ] **Step 8: Commit.**

```bash
git add src/db/schema/booking.ts drizzle src/lib/booking/decide.ts src/lib/booking/core.ts src/lib/booking/packages.ts tests
git commit -m "Paquetes: los días de vigencia, a qué paquete espera uno en fila y la pausa quitada, en la base (migración del 2d, con el relleno de los paquetes que ya existen)"
```

---

### Task 19: Una pausa por paquete y quitar la pausa (H1)

Regla 8 nueva: una sola pausa por paquete (una aceptada la gasta aunque se quite; una retirada o no aceptada, no) y «Quitar la pausa»: si ya empezó, termina ayer; si no ha empezado o empieza hoy, se quita entera (`quitada`). El vencimiento regresa los días que no usó. Las clases que canceló la pausa no vuelven solas. Sin aviso a la bandeja: lo hizo ella. La fila (tarea 20) se engancha aquí después: en esta tarea `liftFreeze` todavía no llama `acomodarFila`.

**Files:**
- Modify: `src/lib/booking/decide.ts` (`freezeProblem`, `liftPreview`)
- Modify: `src/lib/booking/freeze.ts` (`requestFreeze`, `liftFreeze`, `resolveFreeze` con H1)
- Modify: `src/lib/booking/freeze-list.ts` (el panel sabe de H1: `quitada`, `diasQuedan`, `noSePuede`; revisión C5)
- Modify: `src/lib/alumna/pausa.ts` (el tipo de `pausaPreview`)
- Modify: `src/lib/alumna/congelar.ts` (`Pausa`, `loadPausas`, `PaqueteCongelable`, `loadCongelar`, `quitarPausa`)
- Modify: `src/lib/alumna/mis-clases.ts` (`MiPaquete.pausaUsada`, `puedeCongelar`)
- Modify: `src/app/alumna/_acciones/mis-clases.ts` (`quitarPausaAction`)
- Test: `tests/booking-decide.test.ts`, `tests/booking-freeze.test.ts`, `tests/alumna-congelar.test.ts`, `tests/alumna-mis-clases.test.ts`, `tests/booking-freeze-list.test.ts`, `tests/pg/mis-clases.pg.test.ts`

**Modelo:** Opus, high (vigencias y concurrencia).

**Las pruebas de hoy que suman dos pausas en un paquete, y cómo cambian:**

| Prueba | Hoy | Queda |
|---|---|---|
| `tests/booking-freeze.test.ts` «los días se van gastando entre pausas» | acepta una de 7 días y pide otra: «Te quedan 8 días…» | se reemplaza por «una pausa por paquete…» (abajo) |
| `tests/booking-freeze.test.ts`, al final de la prueba de la pausa ya empezada (línea 283) | pide otra: «Te quedan 10 días de pausa en este paquete.» | «Ya usaste la pausa de este paquete.» |
| `tests/alumna-congelar.test.ts` «con sus 15 días usados, también» | `diasQuedan: 0`, «Ya usaste tus 15 días de pausa.» | «Ya usaste la pausa de este paquete.», con `usada: true` |
| `tests/alumna-congelar.test.ts`, última prueba (línea 272) | `diasUsados: 7, diasQuedan: 8` | `diasUsados: 7, diasQuedan: 0` |
| `tests/alumna-congelar.test.ts` «aceptada: en pausa hasta su último día…» | `toEqual` sin `sigue` ni `venceSiQuita`; al otro día, nada | con `sigue` y `venceSiQuita`; al otro día, `usada` |
| `tests/alumna-mis-clases.test.ts` «con una pausa aceptada y días que le quedan, todavía puede pedir otra» | `diasPausaQuedan: 10, puedeCongelar: true` | «con una pausa aceptada ya no puede pedir otra»: `pausaUsada` con sus fechas, `puedeCongelar: false` |
| `tests/alumna-mis-clases.test.ts:85` | `diasPausaQuedan: 15` | `pausaUsada: null` |
| `tests/booking-freeze-list.test.ts` «las ya contestadas…» | acepta `a` y después pide `b`; `diasQuedan: 12` | se pide y se rechaza `b` primero, después se acepta `a`; `diasUsados: 3`, `diasQuedan: 0` (el paquete ya usó su pausa; revisión C5) |

Las pruebas de `freezeProblem` con `usedDays: 10` y `15` («Te quedan 5 días…», «Ya usaste tus 15 días…») se quedan: el texto sigue vivo para los paquetes de antes que ya traían días usados, y `usedDays` sigue en la firma.

- [ ] **Step 1: Pruebas puras que fallan.** En `tests/booking-decide.test.ts`, agregar `liftPreview` a la importación de `@/lib/booking/decide`. En el `describe` de `freezeProblem`, el `base` de la línea 174 suma `usada: false, enFila: false`:

```ts
  const base = { pkg: pkg({ expiresOn: '2026-12-15' }), from: '2026-11-26', to: '2026-12-02', today: '2026-11-23', usedDays: 0, hasOpen: false, usada: false, enFila: false };
```

y, dentro del mismo `describe`, al final:

```ts
  it('una pausa por paquete: con la suya ya usada no se pide otra (H1)', () => {
    expect(freezeProblem({ ...base, usada: true }, R)).toBe('Ya usaste la pausa de este paquete.');
    // Con una en revisión se dice eso primero (no puede haber las dos, pero el orden queda fijo).
    expect(freezeProblem({ ...base, usada: true, hasOpen: true }, R)).toBe('Ya tienes una solicitud en revisión.');
  });
```

Al final del archivo:

```ts
describe('quitar la pausa (regla 8, H1)', () => {
  // Vencía el 23 de diciembre; la pausa del 1 al 5 lo recorrió al 28.
  const p = { expiresOn: '2026-12-28' };
  const pausa = { from: '2026-12-01', to: '2026-12-05' };

  it('si todavía no empieza, se quita entera y regresan todos sus días', () => {
    expect(liftPreview(p, pausa, '2026-11-23')).toEqual({ newExpiry: '2026-12-23', dias: 5, entera: true });
  });

  it('si empieza hoy, también entera', () => {
    expect(liftPreview(p, pausa, '2026-12-01')).toEqual({ newExpiry: '2026-12-23', dias: 5, entera: true });
  });

  it('si ya empezó, termina ayer: regresan los días de hoy al último', () => {
    expect(liftPreview(p, pausa, '2026-12-03')).toEqual({ newExpiry: '2026-12-25', dias: 3, entera: false });
    expect(liftPreview(p, pausa, '2026-12-05')).toEqual({ newExpiry: '2026-12-27', dias: 1, entera: false });
  });

  it('si ya terminó, no regresa nada', () => {
    expect(liftPreview(p, pausa, '2026-12-06')).toEqual({ newExpiry: '2026-12-28', dias: 0, entera: false });
  });
});
```

Run: `P test tests/booking-decide.test.ts`
Expected: FAIL (`liftPreview` no existe; `usada` no cambia nada).

- [ ] **Step 2: `freezeProblem` y `liftPreview`.** En `src/lib/booking/decide.ts`, la importación de `./time` queda `import { addDays, daysBetween, studioDate } from './time';`. `freezeProblem` queda:

```ts
/**
 * Regla 8: por qué no se puede pedir esta pausa, o null si sí se puede. Los días cuentan los dos extremos.
 * `usada`: ese paquete ya tuvo una pausa aceptada, aunque la haya quitado (una por paquete, H1).
 * `enFila`: el paquete espera en fila y todavía no empieza (regla 1).
 */
export function freezeProblem(
  p: { pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean; usada: boolean; enFila: boolean },
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (p.hasOpen) return 'Ya tienes una solicitud en revisión.';
  if (p.usada) return 'Ya usaste la pausa de este paquete.';
  if (p.pkg.expiresOn < p.today) return 'Tu paquete ya venció, así que no se puede pausar.';
  if (p.enFila) return 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.';
  if (p.from < p.pkg.startsOn) return 'Tu pausa tiene que empezar cuando ya empezó tu paquete.';
  if (p.to < p.from) return 'Revisa las fechas: el último día va después del primero.';
  if (p.from < p.today) return 'Elige fechas de hoy en adelante.';
  if (p.from > p.pkg.expiresOn) return 'La pausa tiene que empezar a más tardar el día que vence tu paquete.';
  if (p.pkg.pauses.some((x) => x.from <= p.to && p.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  const left = rules.pausaDiasMax - p.usedDays;
  if (left <= 0) return `Ya usaste tus ${rules.pausaDiasMax} días de pausa.`;
  if (daysBetween(p.from, p.to) + 1 > left) return left === rules.pausaDiasMax ? `Puedes pausar hasta ${rules.pausaDiasMax} días.` : `Te quedan ${left} días de pausa en este paquete.`;
  return null;
}

/**
 * «Quitar la pausa» (regla 8): lo que pasaría si la quita hoy. Si no ha empezado (o empieza hoy) se quita entera;
 * si ya empezó, termina ayer y regresan los días de hoy al último. El vencimiento se recorre de regreso esos días.
 * Si ya terminó, no regresa nada. Puro: lo usan `liftFreeze` y Mis clases (`venceSiQuita`).
 */
export function liftPreview(pkg: Pick<PackageView, 'expiresOn'>, pause: { from: string; to: string }, today: string): { newExpiry: string; dias: number; entera: boolean } {
  const entera = pause.from >= today;
  const dias = entera ? spanDays(pause.from, pause.to) : Math.max(0, spanDays(today, pause.to));
  return { newExpiry: addDays(pkg.expiresOn, -dias), dias, entera };
}
```

(`enFila` ya entra en la firma; quien lo calcula de verdad llega en la tarea 20. Hasta entonces `requestFreeze` manda `false`.)

En `src/lib/alumna/pausa.ts`, el tipo del primer parámetro de `pausaPreview` suma los dos campos:

```ts
  p: { pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean; usada: boolean; enFila: boolean; reservas: ReservaEnPausa[] },
```

y en `tests/alumna-congelar.test.ts`, el `base` de «la vista previa de la pausa» (línea 36) suma `usada: false, enFila: false,` después de `hasOpen: false,`.

Run: `P test tests/booking-decide.test.ts tests/alumna-congelar.test.ts`
Expected: las de `decide` pasan; las de congelar todavía fallan donde `tsc` no llega (siguen en el paso 4).

- [ ] **Step 3: Pruebas de las reglas que fallan.** En `tests/booking-freeze.test.ts`:
  - agregar `liftFreeze` a la importación de `@/lib/booking/freeze` (queda `import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';`);
  - reemplazar la prueba «los días se van gastando entre pausas» por:

```ts
  it('una pausa por paquete: aceptada ya no se pide otra; retirada o no aceptada, sí (H1)', async () => {
    const a = await request();
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: a.requestId }, NOW);
    const b = await request();
    await resolveFreeze(db, SISTEMA, { requestId: b.requestId, accept: false }, NOW);
    const c = await request();
    await resolveFreeze(db, SISTEMA, { requestId: c.requestId, accept: true }, NOW);
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-11' })).rejects.toThrow('Ya usaste la pausa de este paquete.');
  });
```

  - en la prueba de la pausa ya empezada, las dos últimas líneas quedan:

```ts
    // Los días que ya habían pasado no se le gastaron (vence el 28, no el 30). Y ya usó su pausa (H1).
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-20' }, HOY)).rejects.toThrow('Ya usaste la pausa de este paquete.');
```

  - al final del archivo:

```ts
describe('quitar la pausa (regla 8)', () => {
  const lift = (requestId: string, now = NOW) => liftFreeze(db, alumna(sofia), { studentId: sofia, requestId }, now);
  /** La pausa de siempre (26 nov al 2 dic, 7 días), aceptada: vence el 30 de diciembre. */
  const aceptada = async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    return r.requestId;
  };

  it('antes de que empiece se quita entera: el vencimiento regresa y ya la usó', async () => {
    const id = await aceptada();
    // Sin aviso a la bandeja: lo hizo ella. Se cuentan todos los avisos (el de «pausa aceptada» ya está), no uno por su clave.
    const avisos = async () => (await db.select({ id: studentNotification.id }).from(studentNotification).where(eq(studentNotification.studentId, sofia))).length;
    const antes = await avisos();
    expect(await lift(id)).toEqual({ newExpiry: '2026-12-23' });
    expect(await reqOf(id)).toMatchObject({ status: 'quitada', liftedAt: NOW, fromDate: '2026-11-26', toDate: '2026-12-02' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    expect(await avisos()).toBe(antes);
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-11' })).rejects.toThrow('Ya usaste la pausa de este paquete.');
  });

  it('ya empezada termina ayer: regresan los días que no usó y desde hoy puede reservar', async () => {
    const id = await aceptada();
    const el28 = at('2026-11-28', '10:00');
    // Del 28 al 2 son 5 días: del 30 de diciembre al 25.
    expect(await lift(id, el28)).toEqual({ newExpiry: '2026-12-25' });
    expect(await reqOf(id)).toMatchObject({ status: 'aceptada', fromDate: '2026-11-26', toDate: '2026-11-27', liftedAt: el28 });
    const cls = await makeClass(db, studio, '2026-11-29', '07:00');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: cls }, el28)).packageId).toBe(pkg);
  });

  it('las clases que canceló la pausa no vuelven solas', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const id = await aceptada();
    await lift(id);
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('tocar dos veces: la segunda ya no la encuentra y el vencimiento regresa una sola vez', async () => {
    const id = await aceptada();
    const el28 = at('2026-11-28', '10:00');
    await lift(id, el28);
    await expect(lift(id, el28)).rejects.toThrow('Esa pausa ya no está en curso.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-25');
  });

  it('no se quita una en revisión, una que ya terminó, la de otra alumna ni un id inventado', async () => {
    const r = await request();
    await expect(lift(r.requestId)).rejects.toThrow('Esa pausa ya no está en curso.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    await expect(lift(r.requestId, at('2026-12-03', '10:00'))).rejects.toThrow('Esa pausa ya no está en curso.');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(liftFreeze(db, alumna(mariana), { studentId: sofia, requestId: r.requestId }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
    await expect(liftFreeze(db, alumna(mariana), { studentId: mariana, requestId: r.requestId }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
    await expect(lift('no-es-un-id')).rejects.toThrow('Esa pausa ya no está en curso.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
  });

  it('el equipo también la puede quitar', async () => {
    const id = await aceptada();
    expect(await liftFreeze(db, SISTEMA, { studentId: sofia, requestId: id }, NOW)).toEqual({ newExpiry: '2026-12-23' });
  });
});
```

Run: `P test tests/booking-freeze.test.ts`
Expected: FAIL (`liftFreeze` no existe; la segunda pausa todavía se acepta).

- [ ] **Step 4: `requestFreeze` y `liftFreeze`.** En `src/lib/booking/freeze.ts`:
  - la importación de `drizzle-orm` suma `inArray` si falta (ya está) y la de `./decide` queda `import { REASON_NOTE_MAX, acceptProblem, freezeProblem, liftPreview, pausedDays, spanDays } from './decide';`;
  - en `requestFreeze`, el bloque que busca la abierta y llama `freezeProblem` queda:

```ts
    const open = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), eq(freezeRequest.status, 'en_revision')));
    // Una por paquete (H1): una aceptada la gasta aunque la haya quitado; retirada o no aceptada, no.
    const used = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), inArray(freezeRequest.status, ['aceptada', 'quitada'])))
      .limit(1);
    const today = studioDate(now);
    const problem = freezeProblem(
      { pkg, from: input.fromDate, to: input.toDate, today, usedDays: pausedDays(pkg), hasOpen: open.length > 0, usada: used.length > 0, enFila: false },
      rules,
    );
    if (problem) throw new UserFacingError(problem);
```

  - después de `withdrawFreeze`, agregar:

```ts
const NOT_LIFTABLE = 'Esa pausa ya no está en curso.';

/**
 * «Quitar la pausa» (regla 8): la alumna dueña (o el equipo) quita una pausa aceptada que todavía no termina.
 * Si no ha empezado (o empieza hoy) se quita entera y queda `quitada`; si ya empezó, sigue `aceptada` y termina ayer.
 * El vencimiento regresa los días que no usó (`liftPreview`). Cuenta como usada (H1). Las clases que canceló la pausa
 * no vuelven solas, y no deja aviso en la bandeja: lo hizo ella. Con la alumna bloqueada: tocar dos veces la mueve una vez.
 */
export async function liftFreeze(db: Db, actor: BookingActor, input: { studentId: string; requestId: string }, now: Date): Promise<{ newExpiry: string }> {
  assertActsFor(actor, input.studentId, NOT_LIFTABLE);
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await lockStudent(tx, input.studentId);
    const [req] = isUuid(input.requestId)
      ? await tx
          .select()
          .from(freezeRequest)
          .where(and(eq(freezeRequest.id, input.requestId), eq(freezeRequest.studentId, input.studentId)))
          .for('no key update')
      : [];
    // Ya quitada (entera o la segunda vez que toca), todavía en revisión o ya terminada: no hay nada que quitar.
    if (!req || req.status !== 'aceptada' || req.liftedAt || req.toDate < today) throw new UserFacingError(NOT_LIFTABLE);
    const pkg = (await loadPackages(tx, input.studentId)).find((p) => p.id === req.packageId);
    if (!pkg) throw new UserFacingError(NOT_LIFTABLE);
    const { newExpiry, entera } = liftPreview(pkg, { from: req.fromDate, to: req.toDate }, today);
    await tx.update(studentPackage).set({ expiresOn: newExpiry }).where(eq(studentPackage.id, pkg.id));
    await tx
      .update(freezeRequest)
      .set(entera ? { status: 'quitada', liftedAt: now } : { toDate: addDays(today, -1), liftedAt: now })
      .where(eq(freezeRequest.id, req.id));
    return { newExpiry };
  });
}
```

`liftFreeze` solo bloquea a la alumna (no toca clases): no cambia el orden de candados (clases primero, después la alumna) de las demás operaciones.

Run: `P test tests/booking-freeze.test.ts tests/booking-decide.test.ts`
Expected: PASS.

- [ ] **Step 5: Pruebas de congelar y de Mis clases que fallan.** En `tests/alumna-congelar.test.ts`:
  - agregar `quitarPausa` a la importación de `@/lib/alumna/congelar`;
  - «con sus 15 días usados, también» queda:

```ts
  it('con su pausa ya usada, también (una por paquete, H1)', async () => {
    const r = await pedir({ fromDate: '2026-11-24', toDate: '2026-12-08' });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const [p] = await loadCongelar(db, sofia, at('2026-12-10', '10:00'));
    expect(p).toMatchObject({ diasUsados: 15, diasQuedan: 0, usada: true, problema: 'Ya usaste la pausa de este paquete.' });
  });
```

  - en «aceptada: en pausa hasta su último día…», las dos líneas de `expect` quedan:

```ts
    // El 2 de diciembre es su último día: si la quita, regresa ese día (vence el 29). Sigue el 3.
    expect((await loadPausas(db, sofia, at('2026-12-02', '10:00'))).get(pkg)).toEqual({
      estado: 'pausa',
      requestId: r.requestId,
      from: '2026-11-26',
      to: '2026-12-02',
      vence: '2026-12-30',
      sigue: '2026-12-03',
      venceSiQuita: '2026-12-29',
      reservas: [],
    });
    expect((await loadPausas(db, sofia, at('2026-12-03', '10:00'))).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', quitada: false });
```

  - en la última prueba del archivo, `expect(p).toMatchObject({ expiresOn: '2026-12-30', diasUsados: 7, diasQuedan: 8 });` pasa a `expect(p).toMatchObject({ expiresOn: '2026-12-30', diasUsados: 7, diasQuedan: 0, usada: true });`;
  - al final del archivo:

```ts
describe('quitar la pausa desde la app', () => {
  it('antes de que empiece: se quita entera, vence como antes y el paquete queda «usada»', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa', sigue: '2026-12-03', venceSiQuita: '2026-12-23' });
    expect(await quitarPausa(db, sofia, { requestId: r.requestId }, NOW)).toEqual({ newExpiry: '2026-12-23' });
    // La quitó antes de que empezara (revisión C10): Congelar lo dice así, no «Este lo congelaste…».
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', quitada: true });
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p).toMatchObject({ expiresOn: '2026-12-23', diasQuedan: 0, usada: true, problema: 'Ya usaste la pausa de este paquete.' });
  });

  it('ya empezada: termina ayer y lo dice así', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const el28 = at('2026-11-28', '10:00');
    expect((await loadPausas(db, sofia, el28)).get(pkg)).toMatchObject({ estado: 'pausa', venceSiQuita: '2026-12-25' });
    expect(await quitarPausa(db, sofia, { requestId: r.requestId }, el28)).toEqual({ newExpiry: '2026-12-25' });
    expect((await loadPausas(db, sofia, el28)).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-11-27', quitada: false });
  });

  it('sin datos o con una que no es suya, lo dice en español', async () => {
    await expect(quitarPausa(db, sofia, {}, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await expect(quitarPausa(db, sofia, { requestId: '00000000-0000-4000-8000-000000000000' }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
  });
});
```

En `tests/alumna-mis-clases.test.ts`:
  - en la línea 85, `diasPausaQuedan: 15, puedeCongelar: true` pasa a `pausaUsada: null, puedeCongelar: true`;
  - la prueba «con una pausa aceptada y días que le quedan, todavía puede pedir otra…» queda:

```ts
  it('con una pausa aceptada ya no puede pedir otra (una por paquete, H1)', async () => {
    const r = await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0]).toMatchObject({
      pausa: { estado: 'pausa', sigue: '2026-12-06' },
      pausaUsada: { from: '2026-12-01', to: '2026-12-05', quitada: false },
      puedeCongelar: false,
    });
  });
```

En `tests/booking-freeze-list.test.ts`, en «las ya contestadas, con su nota…», las cuatro primeras líneas quedan (primero la que no se acepta: con H1, después de aceptar una ya no se pide otra):

```ts
    const b = await pedir(sofia, pSofia, '2026-12-05', '2026-12-06');
    await resolveFreeze(db, SISTEMA, { requestId: b.requestId, accept: false, note: 'Escríbenos y lo vemos.' }, NOW);
    const a = await pedir(sofia, pSofia, '2026-11-26', '2026-11-28');
    await resolveFreeze(db, SISTEMA, { requestId: a.requestId, accept: true }, NOW);
```

y en la misma prueba, la línea de `no` queda con `diasQuedan: 0` (con H1 el paquete ya usó su pausa; revisión C5):

```ts
    expect(no).toMatchObject({ id: b.requestId, teamNote: 'Escríbenos y lo vemos.', diasUsados: 3, diasQuedan: 0, alAceptar: null, noSePuede: null });
```

Run: `P test tests/alumna-congelar.test.ts tests/alumna-mis-clases.test.ts tests/booking-freeze-list.test.ts`
Expected: FAIL (`sigue`, `venceSiQuita`, `usada`, `pausaUsada` y `quitarPausa` no existen).

- [ ] **Step 6: `congelar.ts`.** En `src/lib/alumna/congelar.ts`:
  - la importación de `@/lib/booking/decide` queda `import { liftPreview, paquetesVigentes, pausedDays, spanDays } from '@/lib/booking/decide';` y la de `@/lib/booking/freeze` queda `import { FREEZE_REASONS, effectiveSpan, liftFreeze, requestFreeze, withdrawFreeze, type FreezeReason } from '@/lib/booking/freeze';`;
  - en `Pausa`, el caso `'pausa'` y uno nuevo, `'usada'`, quedan:

```ts
  | {
      estado: 'pausa';
      requestId: string;
      from: string;
      to: string;
      vence: string;
      /** El día en que sigue: el siguiente al último de la pausa («Sigue el domingo 6 de diciembre.»). */
      sigue: string;
      /** Cuándo vencería si la quita hoy (`liftPreview`): la ventana de «Quitar la pausa» la dice antes de confirmar. */
      venceSiQuita: string;
      /** Las clases de esas fechas que regresaron a su paquete. */
      reservas: ReservaEnPausa[];
    }
  /**
   * Ya usó la pausa de este paquete: terminó, la quitó a medias o la quitó entera (H1). Ya no se congela.
   * `quitada`: la quitó antes de que empezara (nunca estuvo congelado; las fechas son las que pidió). Congelar no dice
   * «Este lo congelaste del…» sino «Quitaste su pausa antes de que empezara.» (revisión C10, `usadaTexto`).
   */
  | { estado: 'usada'; requestId: string; from: string; to: string; quitada: boolean }
```

  - en `loadPausas`, el bloque `enPausa` y lo que sigue hasta el final del `for` queda:

```ts
    const enPausa = mine.filter((r) => r.status === 'aceptada' && r.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
    if (enPausa) {
      out.set(packageId, {
        estado: 'pausa',
        requestId: enPausa.id,
        from: enPausa.from,
        to: enPausa.to,
        vence: enPausa.expiresOn,
        sigue: addDays(enPausa.to, 1),
        venceSiQuita: liftPreview({ expiresOn: enPausa.expiresOn }, { from: enPausa.from, to: enPausa.to }, today).newExpiry,
        reservas: await regresaron(db, packageId, enPausa.from, enPausa.to),
      });
      continue;
    }
    // Ya la usó (H1): la aceptada más nueva que ya terminó o que quitó. Va antes de «No se pudo»: con la pausa usada ya no pide otra.
    const usada = mine.find((r) => r.status === 'aceptada' || r.status === 'quitada');
    if (usada) {
      out.set(packageId, { estado: 'usada', requestId: usada.id, from: usada.from, to: usada.to, quitada: usada.status === 'quitada' });
      continue;
    }
    // La más nueva que no retiró ella: si no se aceptó y no ha tocado «Entendido», sigue a la vista.
    const ultima = mine.find((r) => r.status !== 'retirada');
    if (ultima?.status === 'no_aceptada' && !ultima.seenAt) out.set(packageId, { estado: 'no', requestId: ultima.id, from: ultima.from, to: ultima.to, nota: ultima.note });
```

  - en `PaqueteCongelable`, después de `diasQuedan: number;`:

```ts
  /** Ya usó la pausa de este paquete (H1). `pausaPreview` lo necesita. */
  usada: boolean;
```

  - en `loadCongelar`, dentro de `pkgs.map`, las tres primeras líneas quedan:

```ts
    const diasUsados = pausedDays(p);
    const pausa = pausas.get(p.id) ?? null;
    const usada = pausa?.estado === 'pausa' || pausa?.estado === 'usada';
    // Una por paquete (H1): con la suya usada ya no le quedan días.
    const diasQuedan = usada ? 0 : rules.pausaDiasMax;
    const problema = pausa?.estado === 'revision' ? 'Ya tienes una solicitud en revisión.' : usada ? 'Ya usaste la pausa de este paquete.' : null;
```

  y el objeto que devuelve suma `usada,` después de `diasQuedan,`;
  - al final del archivo:

```ts
/** «Quitar la pausa» (regla 8): las reglas son las de `liftFreeze`. Devuelve el vencimiento nuevo para el aviso. */
export async function quitarPausa(db: Db, studentId: string, raw: unknown, now: Date): Promise<{ newExpiry: string }> {
  const { requestId } = parseInput(requestSchema, raw);
  return liftFreeze(db, { kind: 'alumna', id: studentId }, { studentId, requestId }, now);
}
```

- [ ] **Step 7: `mis-clases.ts`.** En `src/lib/alumna/mis-clases.ts`:
  - la importación de `@/lib/booking/decide` queda `import { cancelKind, paqueteActual, paquetesVigentes } from '@/lib/booking/decide';` (`pausedDays` ya no se usa);
  - en `MiPaquete`, `diasPausaQuedan: number;` y el comentario de `puedeCongelar` quedan:

```ts
  /**
   * La pausa que ya usó este paquete (en curso, terminada o quitada), o null. Una por paquete (H1): «Este lo congelaste
   * del 10 al 16 de noviembre». `quitada`: la quitó antes de que empezara («Quitaste su pausa antes de que empezara.», C10).
   */
  pausaUsada: { from: string; to: string; quitada: boolean } | null;
  /** Regla 8: todavía no usa su pausa y no tiene una solicitud en revisión. */
  puedeCongelar: boolean;
```

  - en `vigentes.map`, el cuerpo queda:

```ts
    const pausa = pausas.get(p.id) ?? null;
    const pausaUsada =
      pausa?.estado === 'pausa' ? { from: pausa.from, to: pausa.to, quitada: false } : pausa?.estado === 'usada' ? { from: pausa.from, to: pausa.to, quitada: pausa.quitada } : null;
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      quedan: p.balance,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      pausa,
      pausaUsada,
      puedeCongelar: !pausaUsada && pausa?.estado !== 'revision',
    };
```

Run: `P test tests/alumna-congelar.test.ts tests/alumna-mis-clases.test.ts tests/booking-freeze-list.test.ts`
Expected: PASS.

- [ ] **Step 8: La acción.** En `src/app/alumna/_acciones/mis-clases.ts`, la importación de `@/lib/alumna/congelar` queda `import { entendidoPausa, pedirPausa, quitarPausa, retirarPausa } from '@/lib/alumna/congelar';` y, después de `retirarPausaAction`:

```ts
/** «Quitar la pausa». Devuelve el vencimiento nuevo («Listo: quitaste la pausa. Tu paquete vence el 3 de enero.»). */
export async function quitarPausaAction(raw: unknown): Promise<ActionResult<{ newExpiry: string }>> {
  return runAlumnaAction(async (alumna) => {
    const r = await quitarPausa(db, alumna.id, raw, new Date());
    refresh();
    return r;
  });
}
```

Sin `sensitive`: no lleva el texto de «Otro».

- [ ] **Step 8b: El panel sabe de H1 (revisión C5; era la duda A1, decidida con la recomendación).** Tres cosas: la lista del equipo trae las pausas quitadas, un paquete que ya usó su pausa no tiene días que le queden, y `acceptProblem` revisa H1 como defensa (hoy solo `requestFreeze` lo hace: una solicitud que quedó en revisión de antes de H1 se podría aceptar encima de otra).

Prueba que falla. En `tests/booking-decide.test.ts`, dentro de `describe('aceptar una pausa (regla 8)…')`, al final:

```ts
  it('una pausa por paquete (H1): si el paquete ya usó la suya, no se acepta otra', () => {
    expect(acceptProblem({ ...p, usada: true }, { from: '2026-12-15', to: '2026-12-16' }, '2026-11-30', R)).toBe('Ese paquete ya usó su pausa.');
    expect(acceptProblem({ ...p, usada: false }, { from: '2026-12-15', to: '2026-12-16' }, '2026-11-30', R)).toBeNull();
  });
```

En `tests/booking-freeze-list.test.ts`, la importación de `@/lib/booking/freeze` queda `import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';` y, al final del `describe`:

```ts
  it('una pausa por paquete (H1): la quitada sale en la lista, el paquete ya no tiene días y una en revisión de más ya no se acepta', async () => {
    const a = await pedir(sofia, pSofia, '2026-11-26', '2026-11-28');
    await resolveFreeze(db, SISTEMA, { requestId: a.requestId, accept: true }, NOW);
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: a.requestId }, NOW);
    const [q] = await listFreezeRequests(db, NOW, { status: ['quitada'] });
    expect(q).toMatchObject({ id: a.requestId, status: 'quitada', diasUsados: 0, diasQuedan: 0 });
    // Una solicitud de antes de H1 que quedó en revisión (hoy `requestFreeze` ya no la deja pedir): el panel avisa y `resolveFreeze` no la acepta.
    const [vieja] = await db
      .insert(freezeRequest)
      .values({ studentId: sofia, packageId: pSofia, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje' })
      .returning({ id: freezeRequest.id });
    expect((await listFreezeRequests(db, NOW)).find((r) => r.id === vieja.id)).toMatchObject({ diasQuedan: 0, alAceptar: null, noSePuede: 'Ese paquete ya usó su pausa.' });
    await expect(resolveFreeze(db, SISTEMA, { requestId: vieja.id, accept: true }, NOW)).rejects.toThrow('Ese paquete ya usó su pausa.');
  });
```

Run: `P test tests/booking-decide.test.ts tests/booking-freeze-list.test.ts`
Expected: FAIL (`'quitada'` no está en `FREEZE_STATUSES`; `acceptProblem` no mira `usada`).

En `src/lib/booking/decide.ts`, `acceptProblem` queda:

```ts
/**
 * Regla 8, al aceptar: por qué ya no se puede aceptar esta pausa, o null. `span` es `effectiveSpan` (desde hoy si ya
 * empezó). La usan `resolveFreeze`, que la vuelve a revisar con la alumna bloqueada, y el panel, para decirlo antes.
 * `usada`: el paquete ya tuvo una pausa aceptada, aunque la haya quitado (H1). `requestFreeze` ya no deja pedir otra;
 * esto es la defensa para una solicitud que quedó en revisión de antes.
 */
export function acceptProblem(
  pkg: Pick<PackageView, 'expiresOn' | 'pauses'> & { usada?: boolean },
  span: { from: string; to: string },
  today: string,
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (pkg.usada) return 'Ese paquete ya usó su pausa.';
  if (span.to < today) return 'Esas fechas ya pasaron.';
  if (span.from > pkg.expiresOn) return 'Ese paquete ya venció.';
  if (pausedDays(pkg) + spanDays(span.from, span.to) > rules.pausaDiasMax) return `Con esta pausa pasaría de ${rules.pausaDiasMax} días.`;
  if (pkg.pauses.some((x) => x.from <= span.to && span.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  return null;
}
```

En `src/lib/booking/freeze.ts`, en `resolveFreeze`, las dos líneas de `acceptProblem` quedan:

```ts
    // Se revisa otra vez lo que pudo cambiar desde que la pidió (lo mismo que ve el panel: `acceptProblem`), con H1.
    const used = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), inArray(freezeRequest.status, ['aceptada', 'quitada'])))
      .limit(1);
    const problem = acceptProblem({ ...pkg, usada: used.length > 0 }, span, today, rules);
```

En `src/lib/booking/freeze-list.ts`:
  - `FREEZE_STATUSES` queda `['en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada'] as const`;
  - el comentario de `diasUsados`/`diasQuedan` en `FreezeForTeam` queda `/** Días de pausa ya aceptados en ese paquete, y los que le quedan: 0 si ya usó su pausa (una por paquete, H1). */`;
  - la consulta `accepted` y el principio del `for` quedan:

```ts
  // Las aceptadas dan sus días; una quitada no (sus fechas son las que pidió), pero las dos gastan la pausa del paquete (H1).
  const accepted = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate, status: freezeRequest.status })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.packageId, [...new Set(rows.map((x) => x.p.id))]), inArray(freezeRequest.status, ['aceptada', 'quitada'])));

  const out: FreezeForTeam[] = [];
  for (const { r, s, p } of rows) {
    const mine = accepted.filter((a) => a.packageId === p.id);
    const pauses = mine.filter((a) => a.status === 'aceptada').map(({ from, to }) => ({ from, to }));
    const usada = mine.length > 0;
    const diasUsados = pausedDays({ pauses });
```

  - `noSePuede = acceptProblem({ expiresOn: p.expiresOn, pauses }, span, today, rules);` pasa a `noSePuede = acceptProblem({ expiresOn: p.expiresOn, pauses, usada }, span, today, rules);`;
  - `diasQuedan: Math.max(0, rules.pausaDiasMax - diasUsados),` pasa a `diasQuedan: usada ? 0 : Math.max(0, rules.pausaDiasMax - diasUsados),`.

(`and` e `inArray` ya están importados en los dos archivos.)

Run: `P test tests/booking-decide.test.ts tests/booking-freeze-list.test.ts tests/booking-freeze.test.ts`
Expected: PASS.

- [ ] **Step 9: Con Postgres real.** En `tests/pg/mis-clases.pg.test.ts`, la importación de `@/lib/booking/freeze` queda `import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';` y, al final del `describe`:

```ts
  it('quitar la pausa mientras reserva una clase de esos días: lo que pase primero manda', async () => {
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    const enPausa = async (who: { id: string; pkg: string }, classId: string) => {
      const [c] = await ctx.db.select({ d: classSession.localDate }).from(classSession).where(eq(classSession.id, classId));
      const r = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: c.d, toDate: c.d, reason: 'viaje' }, NOW);
      await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
      return r.requestId;
    };

    // Quita primero: la clase ya no está en pausa y la reserva entra.
    const a = await withPackage('A8');
    const ca = await nextClass();
    const ra = await enPausa(a, ca);
    const r1 = await overlap<unknown>(
      holdStudent(a.id),
      [
        () => liftFreeze(ctx.db, alumna(a.id), { studentId: a.id, requestId: ra }, NOW),
        () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: ca }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await vencimiento(a.pkg)).toBe('2026-12-23');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);

    // Reserva primero: ese día sigue en pausa y no hay clase; después la pausa se quita.
    const b = await withPackage('B8');
    const cb = await nextClass();
    const rb = await enPausa(b, cb);
    const r2 = await overlap<unknown>(
      holdStudent(b.id),
      [
        () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cb }, NOW),
        () => liftFreeze(ctx.db, alumna(b.id), { studentId: b.id, requestId: rb }, NOW),
      ],
      { inOrder: true },
    );
    expect(message(r2[0])).toBe('No te quedan clases para este día.');
    expect(r2[1].status).toBe('fulfilled');
    expect(await vencimiento(b.pkg)).toBe('2026-12-23');
    expect(await balanceOf(ctx.db, b.pkg)).toBe(12);
  });

  it('«Quitar la pausa» tocado dos veces a la vez, ya empezada: el vencimiento regresa una sola vez', async () => {
    const a = await withPackage('A9');
    const r = await requestFreeze(ctx.db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate: '2026-11-24', toDate: '2026-11-28', reason: 'viaje' }, NOW);
    await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    // Vence el 28 de diciembre. El 26 de noviembre la pausa ya empezó: regresan 3 días (26, 27 y 28).
    const el26 = at('2026-11-26', '10:00');
    const lift = (db: typeof ctx.db) => () => liftFreeze(db, alumna(a.id), { studentId: a.id, requestId: r.requestId }, el26);
    const res = await overlap<unknown>(holdStudent(a.id), [lift(ctx.db), lift(ctx.newDb())]);
    expect(res.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(res.map(message).filter(Boolean)).toEqual(['Esa pausa ya no está en curso.']);
    const [p] = await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, a.pkg));
    expect(p.e).toBe('2026-12-25');
    const [q] = await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, r.requestId));
    expect(q).toMatchObject({ status: 'aceptada', toDate: '2026-11-25', liftedAt: el26 });
  });
```

(`classSession`, `freezeRequest`, `studentPackage`, `book`, `balanceOf`, `holdStudent`, `message` y `nextClass` ya están en el archivo. El número de clase y la fecha de `nextClass` dan igual: la pausa es de ese mismo día, que siempre cae del 24 al 29 de noviembre, antes del vencimiento.)

Run: `P test:pg`
Expected: PASS (las de antes y estas dos).

- [ ] **Step 10: Todo junto.**

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: todo en verde. Si alguna otra prueba aceptaba dos pausas en el mismo paquete, cambiarla como en la tabla de arriba (con H1 la segunda ya no se pide) y decirlo en el commit.

- [ ] **Step 11: Commit.**

```bash
git add src/lib/booking/decide.ts src/lib/booking/freeze.ts src/lib/booking/freeze-list.ts src/lib/alumna/pausa.ts src/lib/alumna/congelar.ts src/lib/alumna/mis-clases.ts src/app/alumna/_acciones/mis-clases.ts tests
git commit -m "Congelar: una sola pausa por paquete y «Quitar la pausa» (si ya empezó termina ayer, si no se quita entera; el vencimiento regresa los días que no usó), con la fecha nueva antes de confirmar; el panel ve las quitadas y ya no acepta una segunda"
```

---

### Task 20: Los paquetes van en fila (H2)

Regla 1 nueva. Un paquete que recibe mientras tiene otro con clases (o un Ilimitado) que no ha vencido espera en fila (`followsId`). Sus fechas son provisionales y se guardan: empieza el día siguiente al vencimiento del de adelante, o **hoy** si al de adelante se le acaban las clases; vence a su inicio más su vigencia. Nunca vence antes de sus clases ya reservadas, y si una pausa del de adelante lo alcanza, empieza el día de su primera clase reservada. Una vez que empezó (`startsOn <= hoy`) ya no se mueve. `pickPackage` no cambia: con las fechas guardadas, reserva con el de la fila una clase que ya cae en sus días.

Dónde se acomoda (`acomodarFila`, siempre con la alumna bloqueada, idempotente): al dar un paquete, al reservar y al tomar un lugar de la lista de espera (las dos pasan por `insertBooking`, igual que cambiar de clase), al cancelar, al aceptar una pausa, al quitarla y en un paso nuevo del reloj cuando una pausa termina.

**Casos borde y cómo quedan:**

| Caso | Qué pasa |
|---|---|
| Concurrencia | Toda escritura de fechas de paquetes pasa por `acomodarFila` con la alumna bloqueada (`lockStudent`), dentro de `inBookingTx`, después de bloquear las clases. Dos reservas a la vez de la última clase del de adelante: la segunda espera el candado, ve el saldo en 0 y la fila ya acomodada, y reserva con el de la fila. Un conflicto de serialización vuelve a correr la transacción entera, que vuelve a acomodar desde cero. |
| Pausa ya empezada del de adelante | Al aceptarla, su vencimiento ya trae los días; el de la fila empieza el día siguiente. Al quitarla a medias, el vencimiento regresa y el de la fila se adelanta, pero nunca a antes de mañana (el nuevo vencimiento del de adelante es hoy o después). |
| Fila de tres | Cada uno espera al de adelante; se calculan en orden de la fila (primero el de adelante). |
| Clases ya reservadas en el de la fila | Vence a lo más tarde entre inicio + vigencia y su última clase reservada; si una pausa del de adelante lo empuja después de su primera clase reservada, empieza ese día. |
| Al de adelante le regresa una clase después de que el de la fila empezó | Ya empezó: no se mueve. |
| El de adelante es un Ilimitado | No se le acaban las clases: el de la fila empieza al día siguiente de su vencimiento. |
| El de la fila llega a 0 antes de empezar (reservó todas por adelantado) | El que lo sigue empieza el día que empieza ese (no antes). |
| El reloj corrido dos veces | El paso de las pausas vuelve a calcular lo mismo y no escribe nada (cuenta 0). |
| Paquete dado con `startsOn` explícito (script, pruebas) | No entra en fila: quien lo da ya fijó sus fechas. |
| La clase muestra (`isTrial`) | No entra en fila: es una clase para probar, empieza hoy (revisión, menor 4). Sí puede ir adelante de otro. |
| El estudio cancela una clase (`cancelClass`) | La clase regresa y la fila de cada alumna afectada se acomoda (revisión C2): si esa clase había adelantado al de la fila, regresa a su lugar. |
| Las ofertas de la lista de espera (`couldTake`) | La simulación de `pickPackageAfterHolds` calcula como `filaFechas`: desde que empieza el de adelante (o hoy) y con las clases ya reservadas del de la fila (revisión, menor 3). |
| El saldo del menú (2c) | Un Ilimitado en fila no cuenta todavía como «Ilimitado»; las clases de todos se suman (revisión C1). |

**Files:**
- Create: `src/lib/booking/fila.ts` (`filaFechas`, `acomodarFila`, `ultimoDeLaFila`, `tieneSiguiente`; vuelve a exportar `enFila`)
- Modify: `src/lib/booking/decide.ts` (`enFila`, `pickPackageAfterHolds`)
- Modify: `src/lib/booking/packages.ts` (`grantPackage`), `book.ts` (`insertBooking`), `cancel.ts` (`cancelBooking`), `class-cancel.ts` (`cancelClass`), `freeze.ts` (`requestFreeze`, `resolveFreeze`, `liftFreeze`), `offers.ts` (`couldTake`), `clock.ts` (`dueExpiryNotices`, `acomodarTrasPausas`, `runBookingTick`)
- Modify: `src/lib/alumna/congelar.ts` (`PaqueteCongelable.enFila`, `problema`), `src/lib/alumna/mis-clases.ts` (`MiPaquete.enFila`, `puedeCongelar`), `src/lib/alumna/saldo.ts` (`saldoResumen`)
- Test: `tests/booking-fila.test.ts` (nuevo: puras y con PGlite), `tests/booking-decide.test.ts`, `tests/booking-clock.test.ts`, `tests/alumna-saldo.test.ts`, `tests/alumna-escribenos.test.ts`, `tests/pg/mis-clases.pg.test.ts`

**Modelo:** Opus, high (vigencias y concurrencia).

- [ ] **Step 1: Pruebas puras que fallan.** Crear `tests/booking-fila.test.ts` con esta primera parte (la de PGlite se agrega en el paso 4):

```ts
import { describe, expect, it } from 'vitest';
import { enFila, pickPackageAfterHolds, type PackageView } from '@/lib/booking/decide';
import { filaFechas, ultimoDeLaFila } from '@/lib/booking/fila';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';

const HOY = '2026-11-23';
/** A: el que está usando, del 1 al 30 de noviembre. B: espera a A, del 1 al 31 de diciembre. */
const A: PackageView = { id: 'A', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 29 };
const B: PackageView = { id: 'B', classes: 12, startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12, pauses: [], followsId: 'A', validityDays: 30 };
const C: PackageView = { id: 'C', classes: 12, startsOn: '2027-01-01', expiresOn: '2027-01-31', balance: 12, pauses: [], followsId: 'B', validityDays: 30 };
const fechas = (pkgs: PackageView[], booked: Record<string, string[]> = {}) => filaFechas(pkgs, HOY, booked);

describe('las fechas de la fila (regla 1)', () => {
  it('el de la fila empieza el día siguiente al vencimiento del de adelante y vence a los días de su vigencia', () => {
    expect(fechas([A, B])).toEqual([{ id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' }]);
  });

  it('si al de adelante se le acaban las clases, el de la fila empieza hoy y vence antes', () => {
    expect(fechas([{ ...A, balance: 0 }, B])).toEqual([{ id: 'B', startsOn: '2026-11-23', expiresOn: '2026-12-23' }]);
  });

  it('un Ilimitado adelante no se acaba: espera a que venza', () => {
    expect(fechas([{ ...A, classes: null, balance: 0 }, B])).toEqual([{ id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' }]);
  });

  it('una pausa del de adelante (que ya recorrió su vencimiento) lo recorre', () => {
    const conPausa = { ...A, expiresOn: '2026-12-05', pauses: [{ from: '2026-11-25', to: '2026-11-29' }] };
    expect(fechas([conPausa, B])).toEqual([{ id: 'B', startsOn: '2026-12-06', expiresOn: '2027-01-05' }]);
  });

  it('si esa pausa lo alcanza, empieza el día de su primera clase reservada', () => {
    const conPausa = { ...A, expiresOn: '2026-12-05' };
    expect(fechas([conPausa, B], { B: ['2026-12-04', '2026-12-03'] })).toEqual([{ id: 'B', startsOn: '2026-12-03', expiresOn: '2027-01-02' }]);
  });

  it('nunca vence antes de sus clases ya reservadas', () => {
    const corto = { ...B, validityDays: 5 };
    expect(fechas([{ ...A, balance: 0 }, corto], { B: ['2026-11-30'] })).toEqual([{ id: 'B', startsOn: '2026-11-23', expiresOn: '2026-11-30' }]);
  });

  it('con tres, cada uno espera al de adelante, en orden', () => {
    expect(fechas([C, B, A])).toEqual([
      { id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
      { id: 'C', startsOn: '2027-01-01', expiresOn: '2027-01-31' },
    ]);
    expect(fechas([{ ...A, balance: 0 }, B, C])).toEqual([
      { id: 'B', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
      { id: 'C', startsOn: '2026-12-24', expiresOn: '2027-01-23' },
    ]);
  });

  it('el que ya empezó no se mueve, y el que lo sigue cuenta desde su vencimiento', () => {
    const empezado = { ...B, startsOn: '2026-11-20', expiresOn: '2026-12-20' };
    expect(fechas([{ ...A, balance: 3 }, empezado, C])).toEqual([{ id: 'C', startsOn: '2026-12-21', expiresOn: '2027-01-20' }]);
  });

  it('si el de la fila ya no tiene clases antes de empezar, el que lo sigue empieza cuando empiece ese, no antes', () => {
    expect(fechas([A, { ...B, classes: 1, balance: 0 }, C])).toEqual([
      { id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
      { id: 'C', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
    ]);
  });

  it('uno que empieza después sin esperar a nadie, o que espera a uno que no está, no se toca', () => {
    expect(fechas([A, { ...B, followsId: null }])).toEqual([]);
    expect(fechas([{ ...B, followsId: 'X' }])).toEqual([]);
  });

  it('está en fila mientras espera y no ha empezado', () => {
    expect(enFila(B, HOY)).toBe(true);
    expect(enFila({ ...B, startsOn: HOY }, HOY)).toBe(false);
    expect(enFila({ ...B, followsId: null }, HOY)).toBe(false);
  });
});

describe('a quién sigue un paquete nuevo', () => {
  it('al último de la fila: el vigente con clases (o Ilimitado) que vence más tarde', () => {
    expect(ultimoDeLaFila([A], HOY)?.id).toBe('A');
    expect(ultimoDeLaFila([A, B], HOY)?.id).toBe('B');
    expect(ultimoDeLaFila([{ ...A, classes: null, balance: 0 }], HOY)?.id).toBe('A');
  });

  it('a nadie si el suyo venció o ya no tiene clases', () => {
    expect(ultimoDeLaFila([{ ...A, expiresOn: '2026-11-22' }], HOY)).toBeNull();
    expect(ultimoDeLaFila([{ ...A, balance: 0 }], HOY)).toBeNull();
    expect(ultimoDeLaFila([], HOY)).toBeNull();
  });

  it('uno en fila que ya reservó todas sus clases sigue siendo el último', () => {
    expect(ultimoDeLaFila([A, { ...B, balance: 0 }], HOY)?.id).toBe('B');
  });
});

describe('con lo que ya tiene apartado (regla 7), la fila', () => {
  it('si lo apartado le acaba las clases al de adelante, el de la fila empieza hoy y le sirve', () => {
    const uno = { ...A, balance: 1 };
    expect(pickPackageAfterHolds([uno, B], '2026-11-25', {}, ['2026-11-24'], R, HOY)?.id).toBe('B');
    // Sin la fila, no tendría clase para el 25.
    expect(pickPackageAfterHolds([uno, { ...B, followsId: null }], '2026-11-25', {}, ['2026-11-24'], R, HOY)).toBeNull();
  });

  it('como `filaFechas`: el que sigue empieza cuando empieza el de adelante (no antes) o el día de su primera clase reservada', () => {
    // A ya no tiene clases; B espera y empieza el 1 de diciembre; C espera a B. Lo apartado del 2 le acaba las clases a B.
    const pkgs = [{ ...A, balance: 0 }, { ...B, balance: 1 }, C];
    expect(pickPackageAfterHolds(pkgs, '2026-11-28', {}, ['2026-12-02'], R, HOY)).toBeNull();
    // Con una clase de C ya reservada el 27, C empieza ese día y le sirve el 28.
    expect(pickPackageAfterHolds(pkgs, '2026-11-28', {}, ['2026-12-02'], R, HOY, { C: ['2026-11-27'] })?.id).toBe('C');
  });
});
```

Y en `tests/booking-decide.test.ts`, en el `describe('lista de espera (regla 7)', …)`, agregar al principio `const HOY = '2026-11-18';` y a cada llamada de `pickPackageAfterHolds` (líneas 108 a 129) un sexto argumento `HOY` (ninguno espera en fila: no cambia lo que esperan). Por ejemplo, `pickPackageAfterHolds([pkg({ balance: 1 })], D, {}, ['2026-11-19'], R)` pasa a `pickPackageAfterHolds([pkg({ balance: 1 })], D, {}, ['2026-11-19'], R, HOY)` y `pickPackageAfterHolds([ili], D, {}, [D], { ilimitadoPorDia: 2 })` a `pickPackageAfterHolds([ili], D, {}, [D], { ilimitadoPorDia: 2 }, HOY)`.

Run: `P test tests/booking-fila.test.ts tests/booking-decide.test.ts`
Expected: FAIL (`fila.ts` y `enFila` no existen).

- [ ] **Step 2: `enFila` y `pickPackageAfterHolds`.** En `src/lib/booking/decide.ts`, antes de `pickPackage`:

```ts
/**
 * Regla 1: el paquete espera en fila (a `followsId`) y todavía no empieza. Sus fechas son provisionales.
 * Vive aquí (y no en `fila.ts`) para que lo usen las decisiones puras sin importar la base.
 */
export const enFila = (p: Pick<PackageView, 'followsId' | 'startsOn'>, today: string): boolean => p.followsId !== null && p.startsOn > today;
```

`pickPackageAfterHolds` queda:

```ts
/**
 * Regla 7, con lo que ya tiene apartado: el paquete con el que tomaría una clase de `date` si antes tomara
 * cada lugar que se le ofreció en otras clases (`holdDates`, las fechas de esas clases en el orden en que empiezan).
 * Cada oferta se cuenta como una reserva: le resta una clase al paquete que usaría, o le gasta el día al Ilimitado.
 * Si con eso se le acaban las clases a uno, el que espera en fila detrás de él se adelanta como en `filaFechas`
 * (regla 1): empieza cuando empezó el de adelante o hoy, lo que sea más tarde, o el día de su primera clase reservada
 * si cae antes; vence a su inicio más su vigencia, nunca antes de su última clase reservada (revisión, menor 3).
 * Una oferta que de todos modos no podría tomar no aparta nada. `usedByDate` es `usedThatDay` por fecha;
 * `bookedDates`, las fechas de las clases reservadas de cada paquete en fila (`fechasEnFila`).
 * No cambia lo que recibe.
 */
export function pickPackageAfterHolds(
  packages: PackageView[],
  date: string,
  usedByDate: Record<string, Record<string, number>>,
  holdDates: string[],
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
  bookedDates: Record<string, string[]> = {},
): PackageView | null {
  const pkgs = packages.map((p) => ({ ...p }));
  const used: Record<string, Record<string, number>> = Object.fromEntries(Object.entries(usedByDate).map(([d, u]) => [d, { ...u }]));
  for (const d of holdDates) {
    const p = pickPackage(pkgs, d, used[d] ?? {}, rules);
    if (!p) continue;
    if (p.classes === null) {
      used[d] = { ...used[d], [p.id]: (used[d]?.[p.id] ?? 0) + 1 };
      continue;
    }
    p.balance -= 1;
    if (p.balance > 0) continue;
    for (const f of pkgs) {
      if (f.followsId !== p.id || !enFila(f, today)) continue;
      const dates = [...(bookedDates[f.id] ?? [])].sort();
      let start = p.startsOn > today ? p.startsOn : today;
      if (dates.length > 0 && dates[0] < start) start = dates[0];
      if (start < today) start = today;
      let expires = addDays(start, f.validityDays + pausedDays(f));
      const last = dates.at(-1);
      if (last && last > expires) expires = last;
      f.startsOn = start;
      f.expiresOn = expires;
    }
  }
  return pickPackage(pkgs, date, used[date] ?? {}, rules);
}
```

(`addDays` ya se importa desde la tarea 19. Es el mismo cálculo de `filaFechas` para un solo paquete; no se llama a `filaFechas` porque vive en `fila.ts`, que importa la base, y `decide.ts` es puro.)

En `src/lib/booking/offers.ts`, agregar `import { studioDate } from './time';` y `import { fechasEnFila } from './fila';` (el paso 3 crea `fila.ts`; `fila.ts` no importa `offers.ts`, así que no hay ciclo) y, en `couldTake`, la última línea queda:

```ts
  const pkgs = await loadPackages(tx, studentId);
  const today = studioDate(now);
  return pickPackageAfterHolds(pkgs, cls.localDate, usedByDate, dates, rules, today, await fechasEnFila(tx, studentId, pkgs, today)) !== null;
```

- [ ] **Step 3: `fila.ts`.** Crear `src/lib/booking/fila.ts`:

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { HOLDING, loadPackages } from './core';
import { enFila, pausedDays, type PackageView } from './decide';
import { addDays } from './time';

export { enFila };

/*
 * Regla 1, los paquetes en fila (decidido por el usuario el 2026-12-04). Un paquete que espera guarda fechas
 * provisionales; `acomodarFila` las vuelve a calcular cada vez que algo del de adelante cambia. Una vez que empezó,
 * ya no se mueve.
 */

/**
 * Las fechas de cada paquete que espera en fila y no ha empezado, en el orden de la fila (primero el de adelante).
 * Pura. `bookedDates` son las fechas de sus clases reservadas (en pie) por paquete.
 * - Empieza el día siguiente al vencimiento del de adelante; o, si al de adelante (con clases) ya no le quedan,
 *   el día que empezó ese o hoy, lo que sea más tarde.
 * - Si su primera clase reservada cae antes, empieza ese día (una pausa del de adelante lo alcanzó). Nunca antes de hoy.
 * - Vence a su inicio más su vigencia (y los días de una pausa suya, que en fila no puede tener), pero nunca antes de
 *   su última clase reservada.
 * Uno que espera a un paquete que no está en la lista no se toca.
 */
export function filaFechas(pkgs: PackageView[], today: string, bookedDates: Record<string, string[]>): { id: string; startsOn: string; expiresOn: string }[] {
  const byId = new Map(pkgs.map((p) => [p.id, { ...p }]));
  const out: { id: string; startsOn: string; expiresOn: string }[] = [];
  const done = new Set<string>();
  const visit = (id: string, path: Set<string>): void => {
    const p = byId.get(id);
    if (!p || done.has(id) || path.has(id)) return;
    done.add(id);
    if (!p.followsId || !enFila(p, today)) return;
    const leader = byId.get(p.followsId);
    if (!leader) return;
    visit(leader.id, new Set([...path, id]));
    const agotado = leader.classes !== null && leader.balance <= 0;
    let start = agotado ? (leader.startsOn > today ? leader.startsOn : today) : addDays(leader.expiresOn, 1);
    const dates = [...(bookedDates[p.id] ?? [])].sort();
    if (dates.length > 0 && dates[0] < start) start = dates[0];
    if (start < today) start = today;
    let expires = addDays(start, p.validityDays + pausedDays(p));
    const last = dates.at(-1);
    if (last && last > expires) expires = last;
    p.startsOn = start;
    p.expiresOn = expires;
    out.push({ id: p.id, startsOn: start, expiresOn: expires });
  };
  for (const p of pkgs) visit(p.id, new Set());
  return out;
}

/**
 * Al dar un paquete: el de la fila al que va a esperar, o null si empieza ya. Es el vigente que vence más tarde
 * entre los que tienen clases (o son Ilimitado) y los que ya esperan en fila (aunque hayan reservado todas sus clases).
 */
export function ultimoDeLaFila(pkgs: PackageView[], today: string): PackageView | null {
  const candidatos = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0 || enFila(p, today)));
  candidatos.sort((a, b) => b.expiresOn.localeCompare(a.expiresOn) || b.id.localeCompare(a.id));
  return candidatos[0] ?? null;
}

/** ¿Algún paquete espera a este? Con uno en fila no salen «Tu paquete vence» ni «Te quedan pocas clases» (regla 1). */
export async function tieneSiguiente(db: DbOrTx, packageId: string): Promise<boolean> {
  const [row] = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.followsId, packageId)).limit(1);
  return !!row;
}

/**
 * Las fechas de las clases reservadas (en pie) de cada paquete de la alumna que espera en fila. Las usan
 * `acomodarFila` y las ofertas de la lista de espera (`couldTake`, para `pickPackageAfterHolds`).
 */
export async function fechasEnFila(db: DbOrTx, studentId: string, pkgs: PackageView[], today: string): Promise<Record<string, string[]>> {
  const waiting = pkgs.filter((p) => enFila(p, today));
  if (waiting.length === 0) return {};
  const rows = await db
    .select({ packageId: booking.packageId, date: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.studentId, studentId),
        inArray(
          booking.packageId,
          waiting.map((p) => p.id),
        ),
        inArray(booking.status, HOLDING),
      ),
    );
  const booked: Record<string, string[]> = {};
  for (const r of rows) (booked[r.packageId] ??= []).push(r.date);
  return booked;
}

/**
 * Vuelve a calcular y guarda las fechas de los paquetes de la alumna que esperan en fila (`filaFechas`).
 * Con la alumna ya bloqueada (`lockStudent`), dentro de la misma transacción que cambió lo del de adelante.
 * Idempotente: sin cambios, no escribe. Devuelve cuántos paquetes movió.
 */
export async function acomodarFila(tx: Tx, studentId: string, today: string): Promise<number> {
  const pkgs = await loadPackages(tx, studentId);
  const waiting = pkgs.filter((p) => enFila(p, today));
  if (waiting.length === 0) return 0;
  const booked = await fechasEnFila(tx, studentId, pkgs, today);
  let moved = 0;
  for (const f of filaFechas(pkgs, today, booked)) {
    const before = waiting.find((p) => p.id === f.id);
    if (!before || (before.startsOn === f.startsOn && before.expiresOn === f.expiresOn)) continue;
    await tx
      .update(studentPackage)
      .set({ startsOn: f.startsOn, expiresOn: f.expiresOn })
      .where(and(eq(studentPackage.id, f.id), eq(studentPackage.studentId, studentId)));
    moved++;
  }
  return moved;
}
```

`acomodarFila` solo escribe columnas que no son llave de `student_package`: no choca con los candados que toman los movimientos (llave foránea), y todo lo que escribe fechas de esa alumna ya la tiene bloqueada.

Run: `P test tests/booking-fila.test.ts tests/booking-decide.test.ts`
Expected: PASS.

- [ ] **Step 4: Pruebas con la base que fallan.** Al final de `tests/booking-fila.test.ts`, agregar lo de abajo. Las importaciones de este bloque van arriba, junto a las del paso 1 (`beforeEach` se suma a la de `vitest`; un solo `import` por módulo):

```ts
import { eq } from 'drizzle-orm';
import { beforeEach } from 'vitest';
import type { Db } from '@/db';
import { studentNotification, studentPackage } from '@/db/schema';
import { loadCongelar } from '@/lib/alumna/congelar';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { acomodarTrasPausas, dueExpiryNotices, runBookingTick } from '@/lib/booking/clock';
import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;

const fechasDe = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return p;
};
const dar = (typeKey: string, now = NOW, startsOn?: string) => grantPackage(db, SISTEMA, { studentId: sofia, typeKey, ...(startsOn ? { startsOn } : {}) }, now);
const reservar = async (date: string, time: string, now = NOW) => book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, date, time) }, now);

describe('la fila, con la base', () => {
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
  });

  it('el segundo espera al primero; el tercero, al segundo', async () => {
    const a = await dar('12'); // 23 nov al 23 dic
    const b = await dar('12');
    const c = await dar('3');
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: a });
    expect(await fechasDe(c)).toEqual({ startsOn: '2027-01-24', expiresOn: '2027-02-23', followsId: b });
  });

  it('la clase muestra no espera en fila: empieza hoy aunque tenga otro paquete (revisión, menor 4)', async () => {
    await dar('12');
    const m = await dar('muestra');
    expect(await fechasDe(m)).toMatchObject({ startsOn: '2026-11-23', followsId: null });
  });

  it('el estudio cancela la clase que había adelantado al de la fila: regresa a su lugar (revisión C2)', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    const cls = await makeClass(db, studio, '2026-12-24', '07:00');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: cls }, el20)).packageId).toBe(b);
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-25', reason: 'viaje' }, el20);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el20);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await cancelClass(db, SISTEMA, { classId: cls }, el20);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
  });

  it('con el suyo vencido o sin clases, o con fecha fija, empieza ya', async () => {
    await dar('12', NOW, '2026-10-01'); // venció el 31 de octubre
    const b = await dar('12');
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: null });
    const c = await dar('3', NOW, '2026-11-25');
    expect(await fechasDe(c)).toMatchObject({ startsOn: '2026-11-25', followsId: null });
  });

  it('al reservar la última clase del primero, el de la fila empieza hoy; si después regresa una, ya no se mueve', async () => {
    const a = await dar('3');
    const b = await dar('12');
    await reservar('2026-11-24', '07:00');
    await reservar('2026-11-25', '07:00');
    const ultima = await reservar('2026-11-26', '07:00');
    expect(ultima.packageId).toBe(a);
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: a });
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: ultima.bookingId, expected: 'a_tiempo' }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23' });
  });

  it('una clase después del vencimiento del primero se reserva con el de la fila', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    const r = await reservar('2026-12-24', '07:00', el20);
    expect(r.packageId).toBe(b);
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-23' });
  });

  it('una pausa del primero que lo alcanza: empieza el día de su primera clase reservada; al cancelarla, regresa a su lugar', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    const r = await reservar('2026-12-24', '07:00', el20);
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-25', reason: 'viaje' }, el20);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el20);
    // El primero vence el 28; el de la fila empezaría el 29, pero ya tiene una clase el 24.
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId, expected: 'a_tiempo' }, el20);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
  });

  it('al aceptar la pausa del primero se recorre, y al quitarla regresa', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p.requestId }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
  });

  it('el de la fila no se congela hasta que empieza', async () => {
    await dar('12');
    const b = await dar('12');
    await expect(
      requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: b, fromDate: '2026-12-26', toDate: '2026-12-28', reason: 'viaje' }, NOW),
    ).rejects.toThrow('Tu paquete todavía no empieza: lo puedes congelar cuando empiece.');
    const [, enLaFila] = await loadCongelar(db, sofia, NOW);
    expect(enLaFila).toMatchObject({ id: b, enFila: true, problema: 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.' });
  });

  it('Mis clases: el primero es el que está usando y el de la fila lo dice', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const { paquetes } = await loadMisClases(db, sofia, NOW);
    expect(paquetes.map((p) => [p.id, p.enFila, p.puedeCongelar])).toEqual([
      [a, false, true],
      [b, true, false],
    ]);
  });

  it('con uno en fila no salen «Te quedan pocas clases» ni «Tu paquete vence»', async () => {
    const a = await dar('3');
    await dar('12');
    await reservar('2026-11-24', '07:00'); // le quedan 2
    expect(await db.select().from(studentNotification).where(eq(studentNotification.kind, 'pocas_clases'))).toEqual([]);
    const ids = (await dueExpiryNotices(db, at('2026-12-19', '10:00'), { venceAvisoDias: 5 })).map((p) => p.id);
    expect(ids).not.toContain(a);
  });

  it('el reloj: cuando una pausa del primero termina, la fila se acomoda; correrlo otra vez no cambia nada', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-11-24', toDate: '2026-11-26', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    // Como si algo la hubiera dejado mal: el reloj la endereza el día después de la pausa.
    await db.update(studentPackage).set({ startsOn: '2027-02-01', expiresOn: '2027-03-03' }).where(eq(studentPackage.id, b));
    const el27 = at('2026-11-27', '00:05');
    expect(await acomodarTrasPausas(db, el27)).toBe(1);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    expect(await acomodarTrasPausas(db, el27)).toBe(0);
    expect(await runBookingTick(db, el27)).toMatchObject({ pausas: 0 });
  });
});
```

En `tests/booking-clock.test.ts`, las dos `toEqual` de «con todo a la vez…» (líneas 314 y 327) suman `pausas: 0` al final: `{ clases: 2, ofertas: 1, filas: 1, terminadas: 1, recordatorios: 1, vencimientos: 1, pausas: 0 }` y `{ clases: 0, ofertas: 0, filas: 0, terminadas: 0, recordatorios: 0, vencimientos: 0, pausas: 0 }`.

Run: `P test tests/booking-fila.test.ts`
Expected: FAIL (nadie llama `acomodarFila`, `grantPackage` no pone la fila, falta `acomodarTrasPausas`).

- [ ] **Step 5: Dar un paquete.** En `src/lib/booking/packages.ts`, la importación de `./core` suma `loadPackages`, se agrega `import { acomodarFila, ultimoDeLaFila } from './fila';`, y desde `const startsOn = …` hasta el `return` queda:

```ts
    // Regla 1: si ya tiene uno vigente con clases (o un Ilimitado), este espera en fila detrás del último. Con una fecha
    // fija (`startsOn`: el script y las pruebas) no entra en fila: quien lo da ya decidió sus fechas. La clase muestra
    // tampoco: es para probar y empieza hoy (revisión, menor 4).
    const today = studioDate(now);
    const leader = input.startsOn || type.isTrial ? null : ultimoDeLaFila(await loadPackages(tx, input.studentId), today);
    // En fila, la fecha provisional de arranque: el día siguiente al vencimiento del de adelante (`acomodarFila` la afina).
    const startsOn = input.startsOn ?? (leader ? addDays(leader.expiresOn, 1) : today);
    const [pkg] = await tx
      .insert(studentPackage)
      .values({
        studentId: input.studentId,
        typeId: type.id,
        name: type.name,
        classes: type.classes,
        startsOn,
        expiresOn: addDays(startsOn, type.validityDays),
        validityDays: type.validityDays,
        followsId: leader?.id ?? null,
        origin: actor.kind === 'equipo' ? 'recepcion' : 'script',
        createdBy: actor.kind === 'equipo' ? actor.id : null,
      })
      .returning({ id: studentPackage.id, classes: studentPackage.classes });
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: type.classes ?? 0, reason: 'alta' });
    if (leader) await acomodarFila(tx, input.studentId, today);
    return pkg.id;
```

Cambiar también el comentario de `grantPackage`: «Empieza hoy (o en `startsOn`) y vence a los días de su vigencia… Si ya tiene un paquete vigente con clases (o un Ilimitado), espera en fila detrás del último (regla 1), salvo la clase muestra.»

- [ ] **Step 6: Reservar, tomar un lugar y cambiar de clase (`insertBooking`).** En `src/lib/booking/book.ts`, agregar `import { acomodarFila, tieneSiguiente } from './fila';` y `import { studioDate } from './time';`; en `insertBooking`, desde `await addMovement(…)` hasta el `if` del aviso queda:

```ts
  await addMovement(tx, actor, { pkg: p.pkg, studentId: p.studentId, delta: -1, reason: p.reason, bookingId: row.id });
  // Regla 1: si con esta se le acabaron las clases, el de la fila empieza hoy; si es una clase del de la fila, puede moverlo.
  await acomodarFila(tx, p.studentId, studioDate(p.now));
  const left = p.pkg.balance - 1;
  // Con uno en fila detrás no sale «Te quedan pocas clases» (regla 1).
  if (p.reason === 'reserva' && p.pkg.classes !== null && left >= 1 && left <= p.rules.pocasClases && !(await tieneSiguiente(tx, p.pkg.id))) {
```

(Lo que sigue del `if` no cambia.) `book`, `acceptOffer` (tomar un lugar de la lista de espera) y `moveBooking` pasan todas por aquí con la clase y la alumna ya bloqueadas; en `moveBooking`, la reserva vieja ya se canceló antes de llamar `insertBooking`, así que acomoda con lo que queda al final.

- [ ] **Step 7: Cancelar.** En `src/lib/booking/cancel.ts`, agregar `import { acomodarFila } from './fila';` y `import { studioDate } from './time';`; en `cancelBooking`, después de `await addMovement(tx, actor, { … });` y antes de `offerFreePlaces`:

```ts
    // Regla 1: una clase que suelta el de la fila puede regresarlo a su lugar. Si ya empezó, no se mueve.
    await acomodarFila(tx, input.studentId, studioDate(now));
```

- [ ] **Step 7b: El estudio cancela una clase (revisión C2; era la duda A2, decidida con la recomendación).** La clase regresa a cada alumna, así que su fila puede cambiar igual que al cancelar ella. En `src/lib/booking/class-cancel.ts`, la importación de `./core` suma `lockStudent`; agregar `import { acomodarFila } from './fila';` y `import { studioDate } from './time';`; después del `for (const b of rows) { … }` y antes de cerrar la lista de espera:

```ts
    // Regla 1: a cada alumna que le regresó una clase se le acomoda la fila. Ya con la clase bloqueada (el orden de
    // siempre: clases, luego alumnas); las alumnas por id, para que dos cancelaciones a la vez las tomen en el mismo orden.
    const today = studioDate(now);
    for (const studentId of [...new Set(rows.map((b) => b.studentId))].sort()) {
      await lockStudent(tx, studentId);
      await acomodarFila(tx, studentId, today);
    }
```

La prueba es la de «el estudio cancela la clase que había adelantado al de la fila» del paso 4.

- [ ] **Step 8: La pausa.** En `src/lib/booking/freeze.ts`, agregar `import { acomodarFila, enFila } from './fila';`:
  - en `requestFreeze`, en la llamada a `freezeProblem`, `enFila: false` pasa a `enFila: enFila(pkg, today)`;
  - en `resolveFreeze`, después del `if (live.entries.length > 0) { … }` y antes de vencer ofertas:

```ts
    // Regla 1: el vencimiento se recorrió; el que espera en fila detrás se recorre con él.
    await acomodarFila(tx, req.studentId, today);
```

  - en `liftFreeze`, antes de `return { newExpiry };`:

```ts
    // Regla 1: el vencimiento regresó; el de la fila se adelanta con él (nunca antes de sus clases reservadas).
    await acomodarFila(tx, input.studentId, today);
```

- [ ] **Step 9: El reloj.** En `src/lib/booking/clock.ts`:
  - la importación de `drizzle-orm` suma `lt`; la de `@/db/schema` suma `freezeRequest` y `student` (los que no estén); la de `./core` suma `lockStudent`; agregar `import { acomodarFila } from './fila';`;
  - en `dueExpiryNotices`, dentro del `and(…)`, después de la condición `not(alreadyNotified(…))`:

```ts
        // Con un paquete en fila detrás no sale «Tu paquete vence» (regla 1).
        sql`not exists (select 1 from "student_package" "siguiente" where "siguiente"."follows_id" = ${studentPackage.id})`,
```

  - después de `sendExpiryNotices`:

```ts
/** Cuántos días atrás busca el reloj pausas que terminaron: si estuvo parado, al volver no se le pasa ninguna. */
const PAUSAS_ATRAS_DIAS = 7;

/**
 * 5c. Las pausas aceptadas que ya terminaron (regla 1, decidido por el usuario el 2026-12-04): al descongelarse,
 * el paquete que espera en fila detrás se acomoda. Idempotente: correrlo otra vez no escribe nada.
 * Cada alumna en su propia transacción y bloqueada; si una falla, se anota y siguen las demás.
 */
export async function acomodarTrasPausas(db: Db, now: Date): Promise<number> {
  const today = studioDate(now);
  // Solo alumnas activas: con una dada de baja `lockStudent` falla y el reloj anotaría un error en cada vuelta (revisión, menor 2).
  const rows = await db
    .selectDistinct({ studentId: freezeRequest.studentId })
    .from(freezeRequest)
    .innerJoin(student, eq(student.id, freezeRequest.studentId))
    .where(
      and(
        eq(freezeRequest.status, 'aceptada'),
        eq(student.active, true),
        gte(freezeRequest.toDate, addDays(today, -PAUSAS_ATRAS_DIAS)),
        lt(freezeRequest.toDate, today),
      ),
    );
  let n = 0;
  for (const { studentId } of rows) {
    try {
      n += await inBookingTx(db, async (tx) => {
        await lockStudent(tx, studentId);
        return acomodarFila(tx, studentId, today);
      });
    } catch (err) {
      console.error('[reloj] falló "pausas" con una alumna', err);
    }
  }
  return n;
}
```

  - en `runBookingTick`, después de `['vencimientos', …]`:

```ts
    ['pausas', () => acomodarTrasPausas(db, now)],
```

- [ ] **Step 10: Congelar y Mis clases saben de la fila.** En `src/lib/alumna/congelar.ts`, agregar `enFila` a la importación de `@/lib/booking/decide`; en `PaqueteCongelable`, después de `usada: boolean;`:

```ts
  /** Espera en fila y todavía no empieza (regla 1): no se congela. `pausaPreview` lo necesita. */
  enFila: boolean;
```

en `loadCongelar`, la línea de `problema` queda:

```ts
    const fila = enFila(p, today);
    const problema =
      pausa?.estado === 'revision'
        ? 'Ya tienes una solicitud en revisión.'
        : usada
          ? 'Ya usaste la pausa de este paquete.'
          : fila
            ? 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.'
            : null;
```

y el objeto que devuelve suma `enFila: fila,` después de `usada,`.

En `src/lib/alumna/mis-clases.ts`, agregar `enFila` a la importación de `@/lib/booking/decide`; en `MiPaquete`, después de `pausaUsada`:

```ts
  /** Espera en fila y todavía no empieza (regla 1): «Después: Paquete 12 clases · Empieza cuando se acabe este…». */
  enFila: boolean;
```

el comentario de `puedeCongelar` pasa a «Regla 8: todavía no usa su pausa, no tiene una solicitud en revisión y no espera en fila.», y en `vigentes.map`:

```ts
    const fila = enFila(p, today);
```

con `enFila: fila,` después de `pausaUsada,` y `puedeCongelar: !pausaUsada && pausa?.estado !== 'revision' && !fila,`.

Run: `P test tests/booking-fila.test.ts tests/booking-clock.test.ts tests/booking-decide.test.ts`
Expected: PASS.

- [ ] **Step 10b: El saldo del menú sabe de la fila (revisión C1).** Hoy `saldoResumen` dice «Ilimitado» si hay cualquier Ilimitado vigente: con un paquete de 12 en uso y un Ilimitado en fila detrás, el menú diría «Ilimitado · vence…» mientras Mis clases y Paquetes dicen «7 de 12». Prueba que falla, en `tests/alumna-saldo.test.ts`, dentro de `describe('el saldo', …)` (la fábrica `pkg` ya trae `followsId` y `validityDays` desde la tarea 18):

```ts
  it('con un Ilimitado en fila detrás de su paquete de 12, dice las clases del 12 (regla 1)', () => {
    const doce = pkg({ id: 'p1', classes: 12, balance: 7, expiresOn: '2026-12-20' });
    const ili = pkg({ id: 'p2', classes: null, balance: 0, startsOn: '2026-12-21', expiresOn: '2027-01-20', followsId: 'p1' });
    expect(saldoResumen([doce, ili], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 12, vence: '2026-12-20' });
    // Ya empezado (no en fila), el Ilimitado manda.
    expect(saldoResumen([doce, { ...ili, startsOn: HOY }], HOY)).toEqual({ kind: 'ilimitado', vence: '2027-01-20' });
  });

  it('con un 12 en fila detrás de otro, suma las clases de los dos (decisión 4 del 2026-12-04)', () => {
    const uno = pkg({ id: 'p1', classes: 8, balance: 3, expiresOn: '2026-12-20' });
    const dos = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-21', expiresOn: '2027-01-20', followsId: 'p1' });
    expect(saldoResumen([uno, dos], HOY)).toEqual({ kind: 'clases', quedan: 15, de: null, vence: '2026-12-20' });
  });
```

Run: `P test tests/alumna-saldo.test.ts`
Expected: FAIL la primera (dice `ilimitado`); la segunda ya pasa y queda como guardia.

En `src/lib/alumna/saldo.ts`, la importación de `@/lib/booking/decide` queda `import { enFila, type PackageView } from '@/lib/booking/decide';`, el comentario de arriba suma una viñeta `* - un paquete en fila (regla 1) suma sus clases, pero un Ilimitado en fila todavía no es «Ilimitado»;` y en `saldoResumen` la línea del Ilimitado queda:

```ts
  // Un Ilimitado que espera en fila todavía no corre: manda el paquete que está usando (regla 1).
  const ilimitado = pkgs.filter((p) => p.classes === null && p.expiresOn >= today && !enFila(p, today)).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
```

Run: `P test tests/alumna-saldo.test.ts`
Expected: PASS. (El 2c cambió `saldoTexto` en su rama, no `saldoResumen`: al unirlo en la tarea 26 no choca.)

- [ ] **Step 11: Todo lo demás, con la fila puesta (revisión C7: cuáles cambian y cómo).**

Las pruebas que dan dos paquetes a la misma alumna sin `startsOn` ahora dejan el segundo en fila. Se revisaron todas las de `reservas-2d` en `00c4b91`; estas son las que cambian:

| Prueba | Qué pasa con la fila | Queda |
|---|---|---|
| `tests/alumna-escribenos.test.ts` «con dos paquetes que vencen el mismo día, nombra el que elegiría reservar (el Ilimitado)» (líneas 114-115) | El Ilimitado queda en fila (empieza el 31 de diciembre) y no cubre hoy: el texto nombraría el de 12. | La prueba quiere dos paquetes que corren a la vez: el Ilimitado con `startsOn: '2026-11-30'` (el día de `NOW`), `await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado', startsOn: '2026-11-30' }, NOW);`, con el comentario `// Con fecha fija: los dos corren a la vez (sin fila).` |
| `tests/alumna-escribenos.test.ts` «si el Ilimitado ya llegó a su tope de hoy, nombra el de 12» (líneas 125-126) | Igual: el Ilimitado en fila no reserva hoy y la clase se tomaría del 12. | Igual: `const ili = await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado', startsOn: '2026-11-30' }, NOW);` con el mismo comentario. |
| `tests/alumna-reservar.test.ts` «el aviso sale una vez cada vez que se le acaban las clases» (línea 199) | El de 3 queda en fila detrás del de 12. El aviso mira `created_at`, no las fechas: no debería cambiar. | Sin cambio. Si falla, darle `startsOn: '2026-11-30'` y decirlo en el commit. |
| `tests/booking-book.test.ts` «con dos paquetes usa el que vence primero» | Ya da `startsOn` al segundo. | Sin cambio. |
| `tests/booking-move.test.ts` «con dos Ilimitados el tope del día es por alumna…» | Ya da `startsOn` al segundo. | Sin cambio. (La regla nueva de cambiar de clase la cambia en la tarea 22.) |
| `tests/booking-packages.test.ts` «la clase muestra es una sola vez» | La muestra no entra en fila (menor 4). | Sin cambio. |
| `tests/pg/mis-clases.pg.test.ts` y el resto | Una alumna, un paquete. | Sin cambio. |

Run: `P test`
Expected: en verde con los dos cambios de `alumna-escribenos`. Si otra prueba falla por la fila (por ejemplo, una que se haya sumado después de `00c4b91`), decidir con lo que quiere probar: si son **dos paquetes que corren a la vez**, darle al segundo un `startsOn` explícito con el comentario de arriba; si el segundo estaba de relleno, dejarlo en fila y ajustar lo que espera. Ninguna aserción de saldo ni de texto cambia sin decirlo en el commit.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 12: Con Postgres real.** Al final del `describe` de `tests/pg/mis-clases.pg.test.ts`:

```ts
  it('dos reservas a la vez con la última clase del primero: una la toma, la otra usa el de la fila, que empieza hoy', async () => {
    const id = await makeStudent(ctx.db, 'A10');
    const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
    const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(ctx.db, alumna(id), { studentId: id, classId: await nextClass() }, NOW);
    await book(ctx.db, alumna(id), { studentId: id, classId: await nextClass() }, NOW);
    const [c1, c2] = [await nextClass(), await nextClass()];
    const res = await overlap<{ packageId: string }>(holdStudent(id), [
      () => book(ctx.db, alumna(id), { studentId: id, classId: c1 }, NOW),
      () => book(ctx.newDb(), alumna(id), { studentId: id, classId: c2 }, NOW),
    ]);
    expect(res.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(res.map((r) => (r.status === 'fulfilled' ? r.value.packageId : null)).sort()).toEqual([a, b].sort());
    expect(await balanceOf(ctx.db, a)).toBe(0);
    expect(await balanceOf(ctx.db, b)).toBe(11);
    const [p] = await ctx.db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, b));
    expect(p).toEqual({ s: '2026-11-23', e: '2026-12-23' });
  });

  it('dar un paquete mientras reserva la última clase del que tiene: de cualquier forma, el nuevo empieza hoy', async () => {
    const id = await makeStudent(ctx.db, 'B10');
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: 'muestra' }, NOW);
    const cls = await nextClass();
    const res = await overlap<unknown>(holdStudent(id), [
      () => book(ctx.db, alumna(id), { studentId: id, classId: cls }, NOW),
      () => grantPackage(ctx.newDb(), SISTEMA, { studentId: id, typeKey: '12' }, NOW),
    ]);
    expect(res.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const nuevo = res[1].status === 'fulfilled' ? (res[1].value as string) : '';
    const [p] = await ctx.db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, nuevo));
    expect(p).toEqual({ s: '2026-11-23', e: '2026-12-23' });
  });
```

(`makeStudent` se suma a la importación de `../helpers/booking` si no está. La clase muestra es de 1 clase: si el paquete se da primero, espera en fila y al reservar la muestra empieza hoy; si la reserva va primero, la muestra queda en 0 y el nuevo no espera a nadie.)

Run: `P test:pg`
Expected: PASS.

- [ ] **Step 13: Commit.**

```bash
git add src/lib/booking src/lib/alumna/congelar.ts src/lib/alumna/mis-clases.ts src/lib/alumna/saldo.ts tests
git commit -m "Paquetes en fila: el segundo empieza cuando se acaba el primero (sus clases o su vigencia) y sus días cuentan desde entonces; se acomoda al dar, reservar, tomar un lugar, cancelar, aceptar y quitar una pausa, cuando el estudio cancela una clase y cuando una pausa termina; en fila no se congela, no salen «Tu paquete vence» ni «Te quedan pocas clases» y el saldo del menú no lo cuenta como Ilimitado; la clase muestra no espera"
```

---

#### Cambios al acuerdo (tareas 18 a 20)

1. **`enFila` vive en `decide.ts`** (puro) y `fila.ts` lo vuelve a exportar: `pickPackageAfterHolds` y `freezeProblem` lo necesitan sin importar la base, y `fila.ts` importa `decide.ts` (así no hay ciclo).
2. **`pickPackageAfterHolds` suma un sexto parámetro `today`** (para que el de la fila empiece «hoy» en la simulación). Su único llamador es `couldTake` en `offers.ts`; las pruebas de `booking-decide` le pasan un día cualquiera.
3. **`acomodarFila` devuelve `Promise<number>`** (cuántos paquetes movió): el paso del reloj lo cuenta.
4. **`grantPackage` con `startsOn` explícito no entra en fila.** El script de carga y muchas pruebas fijan las fechas; sin esto, cada prueba con dos paquetes cambiaría. Recepción (2B) y el pago (3) no mandan `startsOn` y sí entran en fila.
5. **Nombres nuevos en `fila.ts`:** `ultimoDeLaFila(pkgs, today)` (a quién sigue uno nuevo) y `tieneSiguiente(db, packageId)` (para no mandar «Te quedan pocas clases»).
6. **El paso del reloj** se llama `acomodarTrasPausas(db, now)` (paso `pausas` de `runBookingTick`) y busca pausas que terminaron **en los últimos 7 días**, no solo ayer: si el reloj estuvo parado no se pierde ninguna. Es idempotente, así que repetirlo no cambia nada.
7. **`PaqueteCongelable` suma `usada` y `enFila`**: `pausaPreview` los pide (su firma sigue a `freezeProblem`), y la pantalla de Congelar se los pasa.
8. **`freezeProblem` conserva `usedDays`** junto a `usada` y `enFila`: el texto «Te quedan N días…» solo lo ven los paquetes de antes que ya traían días usados.
9. **Quitar una pausa ya empezada** deja la solicitud `aceptada`, con `toDate` = ayer y `liftedAt`; la que se quita entera pasa a `quitada` y conserva sus fechas. `Pausa` `'usada'` da las fechas guardadas: en la quitada entera son las que había pedido, y en la quitada a medias, las que de verdad usó.
10. **Precedencia en `loadPausas`:** en revisión → en pausa → usada → no se pudo («usada» antes que «No se pudo»: con la pausa usada ya no pide otra).
11. **Mensajes de `liftFreeze`:** uno solo, «Esa pausa ya no está en curso.», para las que no existen, no son suyas, siguen en revisión, ya terminaron o ya se quitaron (tocar dos veces). `quitarPausa` sin datos dice «No encontramos esa solicitud.» (el esquema que ya usa `retirarPausa`).

12. **`pickPackageAfterHolds` suma un séptimo parámetro opcional `bookedDates`** y calcula como `filaFechas` (revisión, menor 3). `fila.ts` exporta `fechasEnFila(db, studentId, pkgs, today)`, que usan `acomodarFila` y `couldTake`.
13. **La clase muestra no entra en fila** (`grantPackage`, revisión, menor 4). `ultimoDeLaFila` no cambia: la muestra sí puede ir adelante de otro paquete (la prueba con Postgres del paso 12 lo usa).
14. **`cancelClass` acomoda la fila** de cada alumna afectada (paso 7b, revisión C2) y **`saldoResumen`** no cuenta como Ilimitado uno en fila (paso 10b, revisión C1).

#### Dudas

1. ~~El panel (`freeze-list.ts`) no cambia.~~ **Decidida el 2026-12-04 con la recomendación de la revisión (C5):** el panel sabe de H1 (tarea 19, paso 8b).
2. ~~`cancelClass` no llama `acomodarFila`.~~ **Decidida el 2026-12-04 con la recomendación de la revisión (C2):** sí lo llama (paso 7b). La razón de antes («más días para ella, nunca menos») no se sostenía: el de la fila se traslapaba con el primero y perdía días.
3. ~~¿El 2c usa `pickPackageAfterHolds`?~~ **Resuelta en la revisión:** en el 2c solo lo llama `offers.ts`. Si al unir aparece otro, `tsc` lo dice: pasarle `studioDate(now)`.

### Task 21: H9, cancelar tarde con Ilimitado y el ajuste `ilimitadoTardeGastaDia`

Hoy la cancelada tarde siempre gasta la clase del día del Ilimitado (`USES_DAY` en `usedThatDay`). Con el ajuste nuevo (encendido de inicio) sigue igual; apagado, la cancelada tarde ya no cuenta: puede reservar otra ese día, cambiarse a otra clase de ese día y anotarse a su lista de espera. Solo el campo de `reglasReservas`; la pantalla del panel es de la 2B.

**Files:**
- Modify: `src/lib/booking/rules.ts` (`bookingRulesSchema`)
- Modify: `src/lib/booking/decide.ts` (`HOLDING`, `USES_DAY` y `usesDay` pasan aquí)
- Modify: `src/lib/booking/core.ts` (vuelve a exportar `HOLDING` y `USES_DAY`; `usedThatDay` y `availablePackage` con `rules`)
- Modify (los que llaman a `usedThatDay` en `reservas-2`): `src/lib/booking/move.ts`, `src/lib/booking/offers.ts`, `src/lib/alumna/cambiar-clase.ts`, `src/lib/alumna/clase.ts`, `src/lib/alumna/espera.ts`, `src/lib/alumna/escribenos.ts` (solo el tipo de `paqueteDeHoy`)
- Test: `tests/booking-ilimitado-tarde.test.ts` (nuevo), `tests/booking-rules.test.ts` (el valor de arranque)

**Modelo:** Opus en high (saldos y tope del día).

**Por qué `usesDay` vive en `decide.ts` y no en `core.ts`:** `decide.ts` es puro y `core.ts` ya lo importa; al revés sería un ciclo. `HOLDING` y `USES_DAY` se mudan a `decide.ts` y `core.ts` los vuelve a exportar, así que nadie cambia sus importaciones.

- [ ] **Step 1: Pruebas que fallan.** En `tests/booking-rules.test.ts`, dentro de `toEqual({ … })` de «arrancan con los valores de la spec», después de `ilimitadoPorDia: 1,`, agregar la línea `ilimitadoTardeGastaDia: true,`. Crear `tests/booking-ilimitado-tarde.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { setting } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NoCreditError } from '@/lib/booking/core';
import { HOLDING, USES_DAY, usesDay } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';
import { SIN_CLASE_PARA_ANOTARSE, joinWaitlist } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
// Faltan 5 h para la clase de las 6 PM del 25: cancelar es tarde.
const TARDE = at('2026-11-25', '13:00');
let db: Db;
let studio: Studio;
let vero: string;
/** Su reserva del jueves 26 a las 7 AM: la que se cambia al 25. */
let del26: string;
const apagado = () => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ilimitadoTardeGastaDia: false } });

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  vero = await makeStudent(db, 'Vero');
  await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
  const clase18 = await makeClass(db, studio, '2026-11-25', '18:00');
  const b = await book(db, alumna(vero), { studentId: vero, classId: clase18 }, NOW);
  del26 = (await book(db, alumna(vero), { studentId: vero, classId: await makeClass(db, studio, '2026-11-26', '07:00') }, NOW)).bookingId;
  // Cancela tarde la del 25: con el Ilimitado no hay saldo que mover; queda `cancelada_tarde`.
  await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, expected: 'tarde' }, TARDE);
});

describe('qué estados gastan el día del Ilimitado (H9)', () => {
  it('encendido, también la cancelada tarde; apagado, solo las que ocupan reformer', () => {
    expect(usesDay({ ilimitadoTardeGastaDia: true })).toEqual(USES_DAY);
    expect(usesDay({ ilimitadoTardeGastaDia: false })).toEqual(HOLDING);
    expect(USES_DAY).toContain('cancelada_tarde');
    expect(HOLDING).not.toContain('cancelada_tarde');
  });

  it('las reglas guardadas antes del ajuste lo leen encendido', () => {
    const { ilimitadoTardeGastaDia: _, ...antes } = DEFAULT_BOOKING_RULES;
    expect(bookingRulesSchema.parse(antes).ilimitadoTardeGastaDia).toBe(true);
  });
});

describe('cancelar tarde con Ilimitado', () => {
  it('encendido (de inicio): ese día ya no puede reservar otra', async () => {
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(vero), { studentId: vero, classId: clase19 }, TARDE)).rejects.toBeInstanceOf(NoCreditError);
  });

  it('apagado: puede reservar otra ese día', async () => {
    await apagado();
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    expect((await book(db, alumna(vero), { studentId: vero, classId: clase19 }, TARDE)).bookingId).toBeTruthy();
  });

  it('encendido: no se puede cambiar a otra clase de ese día; apagado, sí', async () => {
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    expect((await loadCambio(db, vero, del26, TARDE))?.fechas).not.toContain('2026-11-25');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: del26, toClassId: clase19 }, TARDE)).rejects.toBeInstanceOf(UserFacingError);
    await apagado();
    expect((await loadCambio(db, vero, del26, TARDE))?.fechas).toContain('2026-11-25');
    expect((await moveBooking(db, alumna(vero), { studentId: vero, bookingId: del26, toClassId: clase19 }, TARDE)).bookingId).toBeTruthy();
  });

  it('encendido: no se puede anotar a la lista de espera de ese día; apagado, sí', async () => {
    const llena = await makeClass(db, studio, '2026-11-25', '20:00');
    await fillClass(db, llena, NOW);
    await expect(joinWaitlist(db, alumna(vero), { studentId: vero, classId: llena }, TARDE)).rejects.toThrow(SIN_CLASE_PARA_ANOTARSE);
    await apagado();
    expect((await joinWaitlist(db, alumna(vero), { studentId: vero, classId: llena }, TARDE)).entryId).toBeTruthy();
  });
});
```

Si `book` con el tope del día ya usado lanza otro error que `NoCreditError`, usar el que ya espera `tests/booking-book.test.ts` para el tope del Ilimitado (no cambiar el código para que la prueba pase).

Run: `P test tests/booking-ilimitado-tarde.test.ts tests/booking-rules.test.ts`
Expected: FAIL (`usesDay` no existe; `ilimitadoTardeGastaDia` no está en las reglas).

- [ ] **Step 2: El ajuste.** En `src/lib/booking/rules.ts`, dentro de `bookingRulesSchema`, justo después de `ilimitadoPorDia: int(1, 5, 1),`:

```ts
  /**
   * Con Ilimitado, cancelar tarde gasta la clase del día (H9): ese día ya no reserva otra. Encendido de inicio;
   * lo cambia el estudio en su panel (2B). Lo ya guardado sin este campo lo lee encendido.
   */
  ilimitadoTardeGastaDia: z.boolean().default(true),
```

- [ ] **Step 3: `usesDay` en `decide.ts`.** En `src/lib/booking/decide.ts`, después de las importaciones:

```ts
/** Estados de una reserva que ocupan su reformer. */
export const HOLDING = ['reservada', 'tomada', 'falta'];
/** Estados que gastan la clase del día en el Ilimitado con el ajuste encendido: los de arriba y la cancelada tarde. */
export const USES_DAY = [...HOLDING, 'cancelada_tarde'];

/** Los estados que gastan la clase del día del Ilimitado, según el ajuste `ilimitadoTardeGastaDia` (H9). */
export function usesDay(rules: Pick<BookingRules, 'ilimitadoTardeGastaDia'>): string[] {
  return rules.ilimitadoTardeGastaDia ? USES_DAY : HOLDING;
}
```

- [ ] **Step 4: `core.ts`.** En `src/lib/booking/core.ts`:
  - borrar las dos constantes `HOLDING` y `USES_DAY` (con sus comentarios);
  - la importación de `./decide` queda `import { HOLDING, USES_DAY, pickPackage, suggestReformer, usesDay, type PackageView } from './decide';`;
  - justo después de las importaciones: `export { HOLDING, USES_DAY };` (los que importan `HOLDING` o `USES_DAY` de `core.ts` siguen igual);
  - `usedThatDay` y `availablePackage` quedan así:

```ts
/**
 * Cuántas clases lleva ese día cada paquete de la alumna (para el Ilimitado). La cancelada tarde cuenta solo con el
 * ajuste `ilimitadoTardeGastaDia` encendido (H9). `exceptBookingId` deja fuera una reserva.
 */
export async function usedThatDay(
  db: DbOrTx,
  studentId: string,
  localDate: string,
  rules: Pick<BookingRules, 'ilimitadoTardeGastaDia'>,
  exceptBookingId?: string,
): Promise<Record<string, number>> {
  const rows = await db
    .select({ packageId: booking.packageId, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(classSession.localDate, localDate), inArray(booking.status, usesDay(rules)), exceptBookingId ? ne(booking.id, exceptBookingId) : undefined))
    .groupBy(booking.packageId);
  return Object.fromEntries(rows.map((r) => [r.packageId, r.n]));
}

/** El paquete con el que la alumna puede tomar una clase de esa fecha (reglas 1 y 2), o null si no tiene. */
export async function availablePackage(
  db: DbOrTx,
  studentId: string,
  localDate: string,
  rules: Pick<BookingRules, 'ilimitadoPorDia' | 'ilimitadoTardeGastaDia'>,
): Promise<PackageView | null> {
  return pickPackage(await loadPackages(db, studentId), localDate, await usedThatDay(db, studentId, localDate, rules), rules);
}
```

Si `HOLDING` se usa dentro de `core.ts`, ya está importado; si `USES_DAY` ya no se usa dentro, el `export { … }` lo sigue usando (lint no se queja).

- [ ] **Step 5: Los que llaman.** Correr `P exec tsc --noEmit`: marca cada llamada vieja. Hoy son estas (todas tienen `rules` a la mano, con `BookingRules` completo):

| Archivo | Queda |
|---|---|
| `src/lib/booking/move.ts` (dentro de `moveBooking`) | `const thatDay = await usedThatDay(tx, input.studentId, to.localDate, rules, old.id);` |
| `src/lib/booking/offers.ts` (`couldTake`) | `for (const d of new Set([cls.localDate, ...dates])) usedByDate[d] = await usedThatDay(tx, studentId, d, rules);` |
| `src/lib/alumna/cambiar-clase.ts` (`loadCambio`) | `await usedThatDay(db, studentId, date, rules, bookingId)` |
| `src/lib/alumna/clase.ts` (`loadClase`, el campo `credit`) | `creditFor(await loadPackages(db, studentId), cls.localDate, await usedThatDay(db, studentId, cls.localDate, rules), rules, today)` |
| `src/lib/alumna/espera.ts` (`ofertaDe`) | `usa: ofertaUsa(pkgs, p.date, await usedThatDay(db, studentId, p.date, rules), rules, today),` |
| `src/lib/alumna/escribenos.ts` (`paqueteDeHoy`) | solo el tipo: `rules: Pick<BookingRules, 'ilimitadoPorDia' \| 'ilimitadoTardeGastaDia'>` (llama `availablePackage`) |

Si en alguno `rules` es un `Pick` sin `ilimitadoTardeGastaDia`, ampliar ese `Pick` (nunca pasar `DEFAULT_BOOKING_RULES` en su lugar). Las pruebas que arman reglas a mano para funciones puras (`{ ilimitadoPorDia: 1 }`) no cambian: esas funciones no leen el ajuste. Buscar también en las pruebas: `grep -rn "usedThatDay(" tests` → si alguna lo llama directo, agregarle `DEFAULT_BOOKING_RULES` como cuarto argumento.

**Para la tarea 26 (al traer el 2c de pantallas):** en `reservas-2c` hay dos usos de `USES_DAY` directo que no ve `tsc` (no cambia su tipo): el de `clase.ts` pasa a `usesDay(rules)`; el de `movimientos.ts` se queda:
- `src/lib/alumna/clase.ts` (2c, ~línea 274): la consulta de «canceladas tarde» del Ilimitado usa `inArray(booking.status, USES_DAY)` → `inArray(booking.status, usesDay(rules))`; y su `usedThatDay(db, studentId, cls.localDate)` (~línea 264) → con `rules`. Con el ajuste apagado, la frase de «ya usaste tu clase de hoy» no debe contar la cancelada tarde.
- `src/lib/alumna/movimientos.ts` (2c, ~línea 174): `USES_DAY.includes(m.status)` **no cambia** (como en la tarea 26): decide el día en que se acabó un paquete **de clases** (`terminadaDe` exige `classes !== null`), y ahí una cancelada tarde siempre gasta una clase. Solo se deja dicho en un comentario.
- y `grep -rn "usedThatDay(\|USES_DAY" src` después de la unión: cada `usedThatDay` con `rules`, y ningún `USES_DAY` fuera de `decide.ts`, `core.ts` y `movimientos.ts`.

- [ ] **Step 6: Correrlas y verlas pasar.**

Run: `P test tests/booking-ilimitado-tarde.test.ts tests/booking-rules.test.ts tests/booking-book.test.ts tests/booking-move.test.ts tests/booking-waitlist.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-clase.test.ts tests/alumna-espera.test.ts`
Expected: PASS.

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS, sin errores (los mismos avisos de antes).

- [ ] **Step 7: Commit.**

```bash
git add src/lib/booking/rules.ts src/lib/booking/decide.ts src/lib/booking/core.ts src/lib/booking/move.ts src/lib/booking/offers.ts src/lib/alumna/cambiar-clase.ts src/lib/alumna/clase.ts src/lib/alumna/espera.ts src/lib/alumna/escribenos.ts tests/booking-ilimitado-tarde.test.ts tests/booking-rules.test.ts
git commit -m "Reservas: con Ilimitado, que cancelar tarde gaste la clase del día es un ajuste del estudio (ilimitadoTardeGastaDia, encendido de inicio, H9)"
```

---

### Task 22: H10 y la regla nueva de cambiar de clase: el lugar ganado y la clase nueva en cualquiera de sus paquetes

Tres cosas, dos del dibujo de «Cambiar a otra clase» y una regla nueva del usuario (2026-12-04, revisión menor 8):

1. **Le ganan el lugar:** antes se quedaba con la clase que tenía (`tomado`, `llena: false`). Ahora el cambio se hace con el reformer sugerido y se le dice cuál pidió (`ganado`); la pantalla dice «Alguien acaba de tomar el lugar 3. Te pasamos al 5; puedes elegir otro.» y «Me quedo con el 5». Si además se llenó, no se cambia (`tomado`, `llena: true`): «Alguien tomó el último lugar y la clase se llenó. Sigues en tu clase del miércoles 2.». Un `reformerId` que no es un reformer en uso sigue saliendo `tomado` con `llena: false` (nadie se lo ganó: la pantalla nunca lo manda).
2. **La clase nueva puede caer en cualquiera de sus paquetes (regla nueva).** Cambiar de clase ya no exige el mismo paquete: es cancelar a tiempo y reservar, en un solo paso. La vieja regresa a su paquete (y la fila se acomoda, como al cancelar); la nueva se toma del paquete que toque, como al reservar (`pickPackage`, regla 1), el de la fila incluido. Sigue siendo solo a tiempo. Si la nueva sale de otro paquete, el resultado lo dice (`paquete`: `'siguiente'` u `'otro'`) y el aviso de «listo» suma «Se toma de tu siguiente paquete.» (texto en la tarea 24, pantalla en la 14).
3. **Fuera de sus paquetes:** solo si ninguno sirve. El texto depende de por qué. Con un solo paquete vigente, el del dibujo por vencimiento y los otros en el mismo molde; con varios, «tus paquetes» (tabla abajo). `loadCambio` da, además de las fechas que sirven, el texto de cada fecha que no sirve (`fuera`), para que la pantalla lo enseñe al tocarla sin preguntarle al servidor.

| Por qué | Texto |
|---|---|
| Un paquete: vence antes de ese día | Esa clase queda fuera de tu paquete: vence antes de ese día. |
| Un paquete: todavía no empieza ese día | Esa clase queda fuera de tu paquete: todavía no empieza ese día. |
| Un paquete: ese día cae en una pausa aceptada | Esa clase queda fuera de tu paquete: ese día está en pausa. |
| Ilimitado que cubre ese día con el tope ya usado (y ningún otro sirve) | Ese día ya tienes tu clase del Ilimitado. (con tope 2 o más: «Ese día ya tienes tus 2 clases del Ilimitado.») |
| Varios paquetes: todos vencen antes de ese día | Esa clase queda fuera de tus paquetes: vencen antes de ese día. |
| Varios paquetes: cualquier otro motivo | Esa clase queda fuera de tus paquetes. Elige otra fecha. |
| Un paquete, otro motivo, o ninguno vigente (no debería pasar) | Esa clase queda fuera de tu paquete. Elige otra fecha. (el de hoy) |

**Cómo se decide, en el servidor y en la vista previa.** `moveBooking` hace las escrituras en orden dentro de su transacción: cancela la vieja, le regresa la clase a su paquete, acomoda la fila, vuelve a leer los paquetes y escoge con `pickPackage`. Si ninguno sirve, lanza el texto de `fueraDelPaquete` y la transacción se deshace entera (la vieja sigue reservada): así decide con lo que de verdad queda, sin copiar la fila a mano. `loadCambio` (solo lee) hace lo mismo sin escribir: `paquetesAlSoltar` (puro, en `fila.ts`) da los paquetes como quedarían al soltar la vieja, con la fila vuelta a calcular sin esa fecha, y `fueraDelPaquete` dice qué fechas sirven. Una prueba con la base revisa que los dos digan lo mismo.

**Files:**
- Modify: `src/lib/booking/decide.ts` (`fueraDelPaquete` con la firma nueva; se quita `fitsSamePackage`)
- Modify: `src/lib/booking/fila.ts` (`paquetesAlSoltar`)
- Modify: `src/lib/booking/move.ts` (`moveBooking` escoge el paquete como al reservar; `MoveResult` con `paquete`)
- Modify: `src/lib/alumna/cambiar-clase.ts` (`Cambio.fuera`, `loadCambio` con todos sus paquetes, `CambiarClaseResult` con `bookingId`, `ganado` y `paquete`, el segundo intento)
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (regla 5 y sección 5)
- Test: `tests/booking-decide.test.ts`, `tests/booking-fila.test.ts`, `tests/booking-move.test.ts`, `tests/alumna-cambiar-clase.test.ts`

**Modelo:** Opus en high (saldos y la fila).

- [ ] **Step 1: Pruebas puras que fallan.**

En `tests/booking-decide.test.ts`, en la importación de `@/lib/booking/decide`, `fitsSamePackage` se cambia por `fueraDelPaquete`, y el `describe('cambiar de clase: cabe en el mismo paquete (regla 5)', …)` entero se reemplaza por:

```ts
describe('cambiar de clase: por qué una clase queda fuera (regla 5, cambiada el 2026-12-04, y H10)', () => {
  // `packages` ya llegan como quedan al soltar la vieja (`paquetesAlSoltar`): aquí solo importa qué fechas cubren y su saldo.
  const HOY = '2026-11-18';
  const doce = pkg({ id: 'p', startsOn: '2026-11-01', expiresOn: '2026-11-30', pauses: [{ from: '2026-11-20', to: '2026-11-22' }] });
  const ili = pkg({ id: 'i', classes: null, balance: 0 });

  it('si algún paquete sirve, null: ya no tiene que ser el mismo', () => {
    expect(fueraDelPaquete([doce], '2026-11-25', {}, R, HOY)).toBeNull();
    const siguiente = pkg({ id: 's', startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12 });
    expect(fueraDelPaquete([doce, siguiente], '2026-12-05', {}, R, HOY)).toBeNull();
    // Con saldo en cero no sirve: la clase que suelta ya se sumó antes (`paquetesAlSoltar`).
    expect(fueraDelPaquete([pkg({ id: 'p', balance: 0 })], '2026-11-25', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete. Elige otra fecha.');
  });

  it('con un solo paquete, cada motivo con su texto', () => {
    expect(fueraDelPaquete([doce], '2026-12-01', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
    expect(fueraDelPaquete([pkg({ startsOn: '2026-11-25' })], '2026-11-24', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: todavía no empieza ese día.');
    expect(fueraDelPaquete([doce], '2026-11-21', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: ese día está en pausa.');
    expect(fueraDelPaquete([], '2026-11-25', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete. Elige otra fecha.');
  });

  it('el Ilimitado con su tope del día ya usado (sin contar la que deja), con uno o con varios', () => {
    expect(fueraDelPaquete([ili], '2026-11-24', {}, R, HOY)).toBeNull();
    expect(fueraDelPaquete([ili], '2026-11-24', { i: 1 }, R, HOY)).toBe('Ese día ya tienes tu clase del Ilimitado.');
    expect(fueraDelPaquete([ili], '2026-11-24', { i: 2 }, { ...R, ilimitadoPorDia: 2 }, HOY)).toBe('Ese día ya tienes tus 2 clases del Ilimitado.');
    expect(fueraDelPaquete([ili, pkg({ id: 'p', balance: 0 })], '2026-11-24', { i: 1 }, R, HOY)).toBe('Ese día ya tienes tu clase del Ilimitado.');
  });

  it('con varios paquetes, «tus paquetes»', () => {
    const otro = pkg({ id: 'o', startsOn: '2026-11-01', expiresOn: '2026-12-10', balance: 0 });
    expect(fueraDelPaquete([doce, otro], '2026-12-15', {}, R, HOY)).toBe('Esa clase queda fuera de tus paquetes: vencen antes de ese día.');
    expect(fueraDelPaquete([doce, otro], '2026-12-05', {}, R, HOY)).toBe('Esa clase queda fuera de tus paquetes. Elige otra fecha.');
    // Uno vencido ya no cuenta como «tus paquetes».
    expect(fueraDelPaquete([doce, pkg({ id: 'v', expiresOn: '2026-11-10' })], '2026-12-01', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
  });
});
```

En `tests/booking-fila.test.ts`, la importación de `@/lib/booking/fila` suma `paquetesAlSoltar` y, después del `describe('a quién sigue un paquete nuevo', …)`:

```ts
describe('al soltar una clase para cambiarse (regla 5)', () => {
  it('a su paquete de clases le regresa una; al Ilimitado no le cambia nada; no toca lo que recibe', () => {
    const pkgs = [A, B];
    expect(paquetesAlSoltar(pkgs, { packageId: 'A', date: '2026-11-25' }, HOY, {}).find((p) => p.id === 'A')?.balance).toBe(6);
    expect(A.balance).toBe(5);
    const ili = { ...A, classes: null, balance: 0 };
    expect(paquetesAlSoltar([ili], { packageId: 'A', date: '2026-11-25' }, HOY, {})[0].balance).toBe(0);
  });

  it('la fila se vuelve a calcular sin esa fecha: si era la que adelantaba al de la fila, regresa a su lugar', () => {
    // A vence el 5 de diciembre por una pausa; B empezaba el 3 por su clase de ese día. Si suelta esa clase, B empieza el 6.
    const conPausa = { ...A, expiresOn: '2026-12-05' };
    const b = { ...B, balance: 11, startsOn: '2026-12-03', expiresOn: '2027-01-02' };
    expect(paquetesAlSoltar([conPausa, b], { packageId: 'B', date: '2026-12-03' }, HOY, { B: ['2026-12-03'] }).find((p) => p.id === 'B')).toMatchObject({
      balance: 12,
      startsOn: '2026-12-06',
      expiresOn: '2027-01-05',
    });
  });
});
```

Run: `P test tests/booking-decide.test.ts tests/booking-fila.test.ts`
Expected: FAIL (`fueraDelPaquete` y `paquetesAlSoltar` no existen).

- [ ] **Step 2: `fueraDelPaquete` y `paquetesAlSoltar`.** En `src/lib/booking/decide.ts`, reemplazar `fitsSamePackage` y su comentario por:

```ts
/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): por qué una clase de esa fecha no se puede tomar de ninguno de sus
 * paquetes, o null si alguno sirve. `packages` son los que quedan al soltar la reserva vieja (`paquetesAlSoltar`), así
 * que es la misma pregunta que al reservar (`pickPackage`). En el Ilimitado el tope del día es por alumna: `usedThatDay`
 * ya deja fuera la reserva que suelta. El texto es el que lee la alumna (H10): con un solo paquete vigente dice por qué
 * con «tu paquete»; con varios, «tus paquetes».
 */
export function fueraDelPaquete(
  packages: PackageView[],
  date: string,
  usedThatDay: Record<string, number>,
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
): string | null {
  if (pickPackage(packages, date, usedThatDay, rules)) return null;
  const vigentes = packages.filter((p) => p.expiresOn >= today);
  // Un Ilimitado cubre ese día y ya tiene su clase (o sus clases) de ese día, y ningún otro sirve.
  if (vigentes.some((p) => p.classes === null && coversDate(p, date))) {
    return rules.ilimitadoPorDia === 1 ? 'Ese día ya tienes tu clase del Ilimitado.' : `Ese día ya tienes tus ${rules.ilimitadoPorDia} clases del Ilimitado.`;
  }
  if (vigentes.length > 1) {
    return vigentes.every((p) => date > p.expiresOn) ? 'Esa clase queda fuera de tus paquetes: vencen antes de ese día.' : 'Esa clase queda fuera de tus paquetes. Elige otra fecha.';
  }
  const pkg = vigentes[0];
  if (!pkg) return 'Esa clase queda fuera de tu paquete. Elige otra fecha.';
  if (date > pkg.expiresOn) return 'Esa clase queda fuera de tu paquete: vence antes de ese día.';
  if (date < pkg.startsOn) return 'Esa clase queda fuera de tu paquete: todavía no empieza ese día.';
  if (pkg.pauses.some((x) => x.from <= date && date <= x.to)) return 'Esa clase queda fuera de tu paquete: ese día está en pausa.';
  return 'Esa clase queda fuera de tu paquete. Elige otra fecha.';
}
```

En `src/lib/booking/fila.ts`, después de `filaFechas`:

```ts
/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): cómo quedan sus paquetes al soltar la reserva vieja, antes de
 * tomar la nueva. A su paquete de clases le regresa una (al Ilimitado no le cambia nada) y la fila se vuelve a calcular
 * sin esa fecha, como `cancelBooking` + `acomodarFila`. Pura: la usa `loadCambio` para saber qué fechas sirven;
 * `moveBooking` hace lo mismo con escrituras de verdad. `bookedDates` es `fechasEnFila` (todavía con la vieja).
 */
export function paquetesAlSoltar(pkgs: PackageView[], old: { packageId: string; date: string }, today: string, bookedDates: Record<string, string[]>): PackageView[] {
  const out = pkgs.map((p) => (p.id === old.packageId && p.classes !== null ? { ...p, balance: p.balance + 1 } : { ...p }));
  const booked: Record<string, string[]> = { ...bookedDates };
  const suyas = booked[old.packageId];
  const i = suyas ? suyas.indexOf(old.date) : -1;
  if (suyas && i >= 0) booked[old.packageId] = [...suyas.slice(0, i), ...suyas.slice(i + 1)];
  for (const f of filaFechas(out, today, booked)) {
    const p = out.find((x) => x.id === f.id);
    if (!p) continue;
    p.startsOn = f.startsOn;
    p.expiresOn = f.expiresOn;
  }
  return out;
}
```

Run: `P test tests/booking-decide.test.ts tests/booking-fila.test.ts`
Expected: PASS las de `decide` y `fila`. (`tsc` todavía falla en `move.ts` y `cambiar-clase.ts`, que usan `fitsSamePackage`: siguen en los pasos 4 y 5.)

- [ ] **Step 3: Pruebas con la base que fallan.**

En `tests/booking-move.test.ts`:
- «la clase nueva tiene que caber en el mismo paquete» pasa a llamarse `'la clase nueva tiene que caber en alguno de sus paquetes'` y su texto `'Esa clase queda fuera de tu paquete. Elige otra fecha.'` pasa a `'Esa clase queda fuera de tu paquete: vence antes de ese día.'` (Ana tiene un solo paquete);
- en «con el Ilimitado: a otra hora del mismo día sí; …» y en «con dos Ilimitados el tope del día es por alumna, …»: `'Esa clase queda fuera de tu paquete. Elige otra fecha.'` → `'Ese día ya tienes tu clase del Ilimitado.'`;
- en «suelta una y toma la otra en un paso, sin usar otra clase», después de `expect(r.packageId).toBe(pkg);`, agregar `expect(r.paquete).toBe('mismo');`;
- en «con la última clase de su paquete también se puede, y el saldo sigue en 0», después de `expect(r.packageId).toBe(muestra);`, agregar `expect(r.paquete).toBe('mismo');`;
- al final del `describe('cambiar de clase', …)`:

```ts
  it('a una fecha después del vencimiento del primero, con uno en fila: el primero recupera su clase y el de la fila la gasta (regla 5, cambiada el 2026-12-04)', async () => {
    const lu = await makeStudent(db, 'Lu');
    // El de 3 empezó el 27 de octubre y vence el 26 de noviembre; el de 12 espera en fila y empieza el 27.
    const tres = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '3', startsOn: '2026-10-27' }, NOW);
    const doce = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12' }, NOW);
    const fechas = async () => (await db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, doce)))[0];
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    const b = await book(db, alumna(lu), { studentId: lu, classId: from }, NOW);
    expect(b.packageId).toBe(tres);
    const despues = await makeClass(db, studio, '2026-11-28', '07:00');
    const r = await moveBooking(db, alumna(lu), { studentId: lu, bookingId: b.bookingId, toClassId: despues }, NOW);
    expect(r).toMatchObject({ packageId: doce, paquete: 'siguiente' });
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, tres)).toBe(3);
    expect(await balanceOf(db, doce)).toBe(11);
    // La fila quedó acomodada: al de 3 le quedan clases, así que el de 12 sigue empezando al día siguiente de su vencimiento.
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    // Y de regreso: del 28 (del de 12) al 25 (del de 3), la clase vuelve al de 3 y sale de «otro» paquete.
    const r2 = await moveBooking(db, alumna(lu), { studentId: lu, bookingId: r.bookingId, toClassId: await makeClass(db, studio, '2026-11-25', '07:00') }, NOW);
    expect(r2).toMatchObject({ packageId: tres, paquete: 'otro' });
    expect(await balanceOf(db, tres)).toBe(2);
    expect(await balanceOf(db, doce)).toBe(12);
  });

```

y en «la clase nueva tiene que caber en alguno de sus paquetes», la línea de `grantPackage` de Ana queda `const anaPkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);` y al final se agrega `expect(await balanceOf(db, anaPkg)).toBe(11);` (la clase que se le regresó al soltar la vieja se deshizo con el error: se queda como estaba). La importación de `@/db/schema` suma `studentPackage`.

En `tests/alumna-cambiar-clase.test.ts`:
- agregar `reformer` y `studentPackage` a la importación de `@/db/schema` (queda `import { booking, reformer, studentPackage } from '@/db/schema';`) y `and` a la de `drizzle-orm` (queda `import { and, eq } from 'drizzle-orm';`);
- en «todo lo que ya se puede reservar y cabe en su paquete», el objeto esperado suma `fuera: {},` después de `fechas: SEMANA,`;
- al final de «sin los días de una pausa aceptada ni los que pasan de su vencimiento», agregar:

```ts
    expect((await loadCambio(db, sofia, reserva, NOW))?.fuera).toEqual({
      '2026-11-27': 'Esa clase queda fuera de tu paquete: ese día está en pausa.',
      '2026-11-28': 'Esa clase queda fuera de tu paquete: ese día está en pausa.',
    });
    expect((await loadCambio(db, ana, b.bookingId, NOW))?.fuera['2026-11-27']).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
```

- al final de «con el Ilimitado, sin los días en que ya tiene otra clase (el de la que deja sí)»:

```ts
    expect((await loadCambio(db, vero, b.bookingId, NOW))?.fuera).toEqual({ '2026-11-26': 'Ese día ya tienes tu clase del Ilimitado.' });
```

- después de esa prueba, una nueva (la regla del 2026-12-04, y que la vista previa y el cambio digan lo mismo):

```ts
  it('con un paquete en fila, las fechas después del vencimiento del primero también sirven, y el cambio dice lo mismo (regla 5, cambiada el 2026-12-04)', async () => {
    const lu = await makeStudent(db, 'Lu');
    // El de 3 vence el 26 de noviembre; el de 12 espera en fila y empieza el 27.
    const tres = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '3', startsOn: '2026-10-27' }, NOW);
    const doce = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12' }, NOW);
    const b = await book(db, alumna(lu), { studentId: lu, classId: from }, NOW);
    expect(b.packageId).toBe(tres);
    const c = await loadCambio(db, lu, b.bookingId, NOW);
    expect(c).toMatchObject({ fechas: SEMANA, fuera: {} });
    const el28 = await makeClass(db, studio, '2026-11-28', '07:00');
    const r = await cambiarClase(db, lu, { bookingId: b.bookingId, toClassId: el28 }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', date: '2026-11-28', ganado: null, paquete: 'siguiente' });
    expect(await balanceOf(db, tres)).toBe(3);
    expect(await balanceOf(db, doce)).toBe(11);
    expect((await db.select({ s: studentPackage.startsOn }).from(studentPackage).where(eq(studentPackage.id, doce)))[0].s).toBe('2026-11-27');
  });
```

- en «suelta una y toma la otra, sin usar otra clase», el `toMatchObject` suma `ganado: null, paquete: 'mismo'` y la prueba agrega `expect(r.kind === 'hecho' && r.bookingId).toBeTruthy();`;
- **reemplazar** la prueba «si la nueva se llenó o le ganaron el lugar, se queda con la que tenía» por estas tres:

```ts
  it('si la nueva se llenó, se queda con la que tenía', async () => {
    const llena = await makeClass(db, studio, '2026-11-26', '07:00');
    const [primera] = await fillClass(db, llena, NOW);
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: llena }, NOW)).toEqual({ kind: 'tomado', llena: true });
    // Aunque pida un reformer: llena es llena, no «te pasamos a otro».
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: llena, reformerId: primera.reformerId }, NOW)).toEqual({ kind: 'tomado', llena: true });
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si le ganaron el reformer, se cambia con el sugerido y le dice cuál pidió (H10)', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: otra }, NOW);
    const r = await cambiarClase(db, sofia, { bookingId: reserva, toClassId: otra, reformerId: m.reformerId }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', classId: otra, date: '2026-11-26', time: '08:00', ganado: m.reformerNumber, paquete: 'mismo' });
    if (r.kind !== 'hecho') throw new Error('debió cambiarse');
    expect(r.reformerNumber).not.toBe(m.reformerNumber);
    const [nueva] = await db.select({ status: booking.status, number: reformer.number }).from(booking).innerJoin(reformer, eq(reformer.id, booking.reformerId)).where(and(eq(booking.id, r.bookingId), eq(booking.studentId, sofia)));
    expect(nueva).toEqual({ status: 'reservada', number: r.reformerNumber });
    expect(await statusOf(reserva)).toBe('cancelada');
    // Cambiar no usa otra clase.
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('un reformer que no existe no es «te lo ganaron»: se queda con la que tenía', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: otra, reformerId: '00000000-0000-4000-8000-000000000000' }, NOW)).toEqual({ kind: 'tomado', llena: false });
    expect(await statusOf(reserva)).toBe('reservada');
  });
```

Run: `P test tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts`
Expected: FAIL (textos viejos; sin `paquete`, `fuera` ni `ganado`; la clase del 28 queda fuera del de 3).

Si la prueba del reformer que no existe sale con otro error (por ejemplo, `chooseReformer` lanza un `UserFacingError` con un id que no es de un reformer), dejar en la prueba lo que de verdad hace hoy y anotarlo en el commit: lo que importa es que no se cambie y que no salga `ganado`.

- [ ] **Step 4: `moveBooking`.** En `src/lib/booking/move.ts`:
  - la importación de `./decide` queda `import { cancelKind, fueraDelPaquete, pickPackage } from './decide';`; agregar `import { acomodarFila } from './fila';` y, si no está, `import { studioDate } from './time';`; `BookResult` ya se importa de `./book`;
  - el comentario de arriba de `moveBooking` queda:

```ts
/**
 * Cambiar una reserva a otra clase (regla 5, cambiada el 2026-12-04), en un solo paso: o se sueltan y se toman las dos,
 * o ninguna. Solo si para la clase que deja faltan al menos las horas de cancelar. Es cancelar a tiempo y reservar:
 * la vieja regresa a su paquete y la nueva se toma del paquete que toque, como al reservar (regla 1), el de la fila
 * incluido. Si ninguno sirve, se lanza el porqué (`fueraDelPaquete`) y la transacción se deshace entera.
 * Si en la clase nueva ya se le apartó un reformer, se queda con ese (salvo que pida otro).
 */
```

  - antes de la función, el tipo del resultado:

```ts
/**
 * Lo de `book`, más de qué paquete salió la clase nueva comparado con el de la que dejó: el mismo, uno que empieza
 * después (el de la fila: «Se toma de tu siguiente paquete.») u otro (uno que empezó antes).
 */
export type MoveResult = BookResult & { paquete: 'mismo' | 'siguiente' | 'otro' };
```

  - la firma devuelve `Promise<MoveResult>`;
  - desde `// El mismo paquete tiene que servir para la clase nueva.` hasta `const result = await insertBooking(…);` (las dos incluidas) queda:

```ts
      const chosen = await reformerForStudent(tx, to.id, input.studentId, input.reformerId, now);
      // Regla 5: la vieja regresa a su paquete y la fila se acomoda, como al cancelar a tiempo.
      const antes = await loadPackages(tx, input.studentId);
      const oldPkg = antes.find((p) => p.id === old.packageId);
      if (!oldPkg) throw new UserFacingError('No encontramos esa reserva.');
      const today = studioDate(now);
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, old.id));
      await addMovement(tx, actor, { pkg: oldPkg, studentId: input.studentId, delta: 1, reason: 'cambio', bookingId: old.id });
      await acomodarFila(tx, input.studentId, today);
      // La nueva se toma del paquete que toque, como al reservar. La vieja ya está cancelada: no cuenta para el tope del
      // Ilimitado. Si ninguno sirve, el error deshace todo lo de arriba.
      const packages = await loadPackages(tx, input.studentId);
      const thatDay = await usedThatDay(tx, input.studentId, to.localDate, rules);
      const pkg = pickPackage(packages, to.localDate, thatDay, rules);
      if (!pkg) throw new UserFacingError(fueraDelPaquete(packages, to.localDate, thatDay, rules, today) ?? 'Esa clase queda fuera de tu paquete. Elige otra fecha.');
      const paquete: MoveResult['paquete'] = pkg.id === oldPkg.id ? 'mismo' : pkg.startsOn > (packages.find((p) => p.id === oldPkg.id)?.startsOn ?? oldPkg.startsOn) ? 'siguiente' : 'otro';
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls: to, reformer: chosen, pkg, reason: 'cambio', rules, now });
```

  - el `return result;` del final queda `return { ...result, paquete };`.

`reformerForStudent` se llama antes de escribir, como hoy: si el lugar ya no está, sale `PlaceTakenError` sin tocar nada. `insertBooking` ya llama `acomodarFila` (tarea 20) con la clase nueva reservada. `pkg.balance` es el saldo ya con la clase devuelta (se volvió a leer), así que `insertBooking` resta bien también cuando es el mismo paquete. No hay candados nuevos: todo pasa con las dos clases y la alumna ya bloqueadas, en el orden de siempre.

- [ ] **Step 5: `cambiar-clase.ts`.** En `src/lib/alumna/cambiar-clase.ts`:
  - importaciones: la de `@/lib/booking/decide` queda `import { cancelKind, fueraDelPaquete } from '@/lib/booking/decide';` y se agrega `import { fechasEnFila, paquetesAlSoltar } from '@/lib/booking/fila';`;
  - en `Cambio`, el comentario de `fechas` pasa a `/** Las fechas del horario (de hoy a hoy + \`abreDias\`) en que una clase se puede tomar de alguno de sus paquetes (regla 5). */` y, después de `fechas`:

```ts
  /** Las fechas del horario que no le sirven, con el texto que se le enseña al tocarlas (H10). Vacío si `cerrado`. */
  fuera: Record<string, string>;
```

  - en `loadCambio`, el `return` de `cerrado` queda `return { bookingId, desde, cerrado, fechas: [], fuera: {} };` y desde `const packages = …` hasta el `return` final queda:

```ts
  const packages = await loadPackages(db, studentId);
  const today = studioDate(now);
  // Como quedarían sus paquetes al soltar la vieja (regla 5, cambiada el 2026-12-04): lo mismo que hace `moveBooking`.
  const sueltos = paquetesAlSoltar(packages, { packageId: row.packageId, date: row.date }, today, await fechasEnFila(db, studentId, packages, today));
  const fechas: string[] = [];
  const fuera: Record<string, string> = {};
  for (let i = 0; i <= rules.abreDias; i++) {
    const date = addDays(today, i);
    const motivo = fueraDelPaquete(sueltos, date, await usedThatDay(db, studentId, date, rules, bookingId), rules, today);
    if (motivo === null) fechas.push(date);
    else fuera[date] = motivo;
  }
  return { bookingId, desde, cerrado: null, fechas, fuera };
```

  - el tipo del resultado y `cambiarClase` quedan:

```ts
/**
 * `hecho`: ya está en la nueva (`bookingId` es su reserva nueva, para cambiar de lugar ahí mismo). `ganado` es el lugar que
 * pidió y alguien tomó antes: el cambio se hizo con el sugerido (H10); null si le tocó el que pidió. `paquete`: de qué
 * paquete salió la nueva (`MoveResult`); con `'siguiente'` el aviso dice «Se toma de tu siguiente paquete.».
 * `tomado`: la nueva se llenó (`llena`) o el lugar que mandó no es un reformer en uso; se queda con la que tenía.
 */
export type CambiarClaseResult =
  | { kind: 'hecho'; bookingId: string; classId: string; date: string; time: string; reformerNumber: number; ganado: number | null; paquete: MoveResult['paquete'] }
  | { kind: 'tomado'; llena: boolean };

/** El número de un reformer en uso, o null si ese id no es uno. */
async function numeroEnUso(db: DbOrTx, reformerId: string): Promise<number | null> {
  if (!isUuid(reformerId)) return null;
  const [r] = await db.select({ number: reformer.number }).from(reformer).where(and(eq(reformer.id, reformerId), eq(reformer.inUse, true)));
  return r?.number ?? null;
}

/**
 * «Cambiar a esta clase · lugar N». Las reglas son las de `moveBooking`. Si alguien le gana ese reformer, se intenta
 * otra vez con el sugerido (H10): la clase que eligió importa más que el lugar, y lo puede cambiar después.
 */
export async function cambiarClase(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarClaseResult> {
  const input = parseInput(cambiarSchema, raw);
  const mover = (reformerId: string | undefined) =>
    moveBooking(db, { kind: 'alumna', id: studentId }, { studentId, bookingId: input.bookingId, toClassId: input.toClassId, reformerId }, now);
  try {
    let ganado: number | null = null;
    let r: MoveResult;
    try {
      r = await mover(input.reformerId);
    } catch (err) {
      if (!(err instanceof PlaceTakenError) || !input.reformerId) throw err;
      ganado = await numeroEnUso(db, input.reformerId);
      // Un id que no es un reformer en uso: nadie se lo ganó (la pantalla nunca lo manda). Como antes.
      if (ganado === null) throw err;
      r = await mover(undefined);
    }
    const [to] = await db.select({ date: classSession.localDate, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, input.toClassId));
    return { kind: 'hecho', bookingId: r.bookingId, classId: input.toClassId, date: to.date, time: studioTime(to.startsAt), reformerNumber: r.reformerNumber, ganado, paquete: r.paquete };
  } catch (err) {
    if (err instanceof ClassFullError) return { kind: 'tomado', llena: true };
    if (err instanceof PlaceTakenError) return { kind: 'tomado', llena: false };
    throw err;
  }
}
```

(La importación de `@/lib/booking/move` queda `import { moveBooking, type MoveResult } from '@/lib/booking/move';`. `isUuid`, `reformer` y `and` ya están importados. `ganado` nunca es igual a `reformerNumber`: el sugerido es un reformer libre y el pedido ya no lo está.)

Si en el segundo intento la clase ya se llenó, `moveBooking` lanza `ClassFullError` y sale `tomado` con `llena: true`: es el «Alguien tomó el último lugar y la clase se llenó» del dibujo. Si otra vez le ganan el sugerido (dos choques seguidos), sale `tomado` con `llena: false` y la pantalla dice el error general de cambiar («No pudimos cambiar tu clase. Sigues en la del miércoles 2. Inténtalo de nuevo.», tarea 24).

- [ ] **Step 6: La acción.** `cambiarClaseAction` (en `src/app/alumna/_acciones/mis-clases.ts`) devuelve el resultado tal cual: no cambia. Revisar que con `hecho` siga llamando `refresh()` (también con `ganado` y con otro `paquete`).

- [ ] **Step 7: La spec.** Ya quedó escrita al corregir este plan (2026-12-04); aquí solo se revisa que `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` diga:
  - sección 4, regla 5, la viñeta «De clase» queda: «De clase: solo mientras cancelar todavía sea a tiempo (hasta 6 horas antes de la clase que deja, igual que la regla 4), y en un solo paso. O se hacen las dos cosas (soltar una y tomar la otra) o ninguna. Es cancelar a tiempo y reservar: la vieja regresa a su paquete y la nueva se toma del paquete que toque, como al reservar (regla 1), el de la fila incluido (cambiado por el usuario el 2026-12-04; antes tenía que caber en el mismo paquete). Si ninguno sirve, no se cambia.»;
  - sección 5, en «Cambiar a otra clase» de lo dibujado el 2026-12-04, después de «Fuera del paquete: …»: «Solo si ninguno de sus paquetes sirve; con varios, «Esa clase queda fuera de tus paquetes…». Si la nueva sale de su siguiente paquete, el aviso suma «Se toma de tu siguiente paquete.».»;
  - en la cabecera, al párrafo «Cambiada el 2026-12-04…», antes de «**Ojo al unir con el 2c:**», la frase: «Con la revisión del plan (mismo día), el usuario decidió además que cambiar de clase ya no exige el mismo paquete (regla 5), el estado «Pausa aceptada» para una pausa que todavía no empieza y el texto de Congelar cuando quitó la pausa antes de que empezara (sección 5).».

(La parte de la sección 5 con los textos de «Pausa aceptada», de Congelar y de cancelar tarde con Ilimitado «de mañana» también ya está; si algo falta, se escribe como arriba y va en el commit de esta tarea.)

- [ ] **Step 8: Correrlas y verlas pasar.**

Run: `P test tests/booking-decide.test.ts tests/booking-fila.test.ts tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts tests/booking-ilimitado-tarde.test.ts`
Expected: PASS.

Run: `P test`, `P test:pg`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS, sin errores. (`tsc` encuentra cualquier otro que use `fitsSamePackage`: en `reservas-2` no hay otro.)

**Postgres real: no hace falta una prueba nueva.** La regla nueva no agrega candados ni filas compartidas: escoge el paquete con las dos clases y la alumna ya bloqueadas, como antes, y lo que escribe en otro paquete de ella también lo cubre el candado de la alumna. Las pruebas de `moveBooking` con Postgres que ya están (tarea 9: dos cambios a la vez, cambio contra reserva) corren con el código nuevo en `P test:pg`. El lugar ganado de verdad (dos a la vez) llega al mismo `catch` por los dos caminos: `chooseReformer` lanza `PlaceTakenError` si ya está ocupado, e `inBookingTx` con `placeTaken` convierte el choque con el índice del reformer en `PlaceTakenError`. Si el revisor de la tarea 25 pide una prueba con la fila, agregarla en `tests/pg/mis-clases.pg.test.ts` con `overlapTools`.

- [ ] **Step 9: Commit.**

```bash
git add src/lib/booking/decide.ts src/lib/booking/fila.ts src/lib/booking/move.ts src/lib/alumna/cambiar-clase.ts docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md tests/booking-decide.test.ts tests/booking-fila.test.ts tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts
git commit -m "Cambiar de clase: la nueva se toma de cualquiera de sus paquetes, como al reservar (regla nueva del usuario); si le ganan el lugar, se cambia con el sugerido y se le dice (H10); por qué una clase queda fuera, con su texto"
```

---

### Task 23: H11 y H12, la clase de cada sello y de la meta lograda

Cada sello logrado de Tu camino enseña el día y la coach de la clase con la que llegó (H11), y la meta lograda dice «Tu sello guarda esta clase» con lo mismo (H12). La clase de la meta `n` es la `n`-ésima tomada, en el orden de `loadTomadas` al revés (por hora y, si empatan, por reserva). Si el pase de lista cambió una tomada a falta y ya no hay `n` tomadas, la clase es null (la meta ya celebrada no se quita, lectura 11).

Los textos de la meta: el de 25 ya sale como el dibujo. **No salen bien hoy** el de la primera («Aquí empieza tu camino.» faltaba) y el de la última meta («Cien veces en el reformer desde el 20 de agosto de 2025. Gracias por hacerlo aquí.»). Los de 10, 50 y 75 salen con el molde de 25 (`enLetras` da «diez», «cincuenta» y «setenta y cinco»); se prueban.

**Files:**
- Modify: `src/lib/alumna/camino.ts` (`ClaseDeMeta`, `Meta.clase`, `metasDe` con la lista)
- Modify: `src/lib/alumna/metas.ts` (`Celebracion.clase`)
- Modify: `src/lib/alumna/mis-clases-textos.ts` (`celebracionTexto`, `selloTexto`)
- Test: `tests/alumna-camino.test.ts`, `tests/alumna-metas.test.ts`, `tests/alumna-mis-clases-textos.test.ts`

**Modelo:** Opus en high.

- [ ] **Step 1: Pruebas que fallan.**

En `tests/alumna-camino.test.ts`, dentro de «cuáles lleva, cuál sigue y cuánto le falta», cada meta del `toEqual` suma `clase: null` (`{ n: 1, lograda: false, faltan: 1, clase: null }`, igual las otras dos). Agregar `type Tomada` a la importación de `@/lib/alumna/camino` y, dentro de `describe('las metas', …)`:

```ts
  it('cada meta lograda trae la clase con la que llegó (H11)', () => {
    // Como las da `loadTomadas`: de la más nueva a la más vieja.
    const t = (date: string, coachName: string): Tomada => ({ bookingId: date, date, time: '18:00', coachId: `c-${coachName}`, coachName, reformer: 1, reformerLabel: '' });
    const lista = [t('2026-11-25', 'Ross'), t('2026-11-20', 'José'), t('2026-11-10', 'Cami')];
    const { metas } = metasDe(3, [1, 2, 10], lista);
    expect(metas.map((m) => m.clase)).toEqual([
      { date: '2026-11-10', coachId: 'c-Cami', coachName: 'Cami' },
      { date: '2026-11-20', coachId: 'c-José', coachName: 'José' },
      null,
    ]);
    // Sin la lista (como el saldo del menú), sin clase.
    expect(metasDe(3, [1, 2, 10]).metas[0].clase).toBeNull();
  });
```

En `tests/alumna-metas.test.ts`, en «al terminar su primera clase, la primera; después de verla, ya no», el `toEqual` queda:

```ts
    expect(await pendingGoal(db, sofia)).toEqual({
      n: 1,
      siguiente: 10,
      desde: '2026-11-23',
      nombre: 'Sofía',
      clase: { date: '2026-11-23', coachId: studio.coachId, coachName: expect.any(String) },
    });
```

y agregar:

```ts
  it('la clase de la meta es la n-ésima tomada; si ya no hay tantas, ninguna (H12)', async () => {
    // Dos clases que todavía se pueden reservar con `NOW` (23 de noviembre, 10:00): la del 23 a las 7 ya empezó (revisión B1).
    for (const date of ['2026-11-24', '2026-11-25']) {
      const cls = await makeClass(db, studio, date, '07:00');
      await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    }
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    // El reloj dejó «meta:1»; una meta 2 inventada a mano para probar la segunda.
    await notifyStudent(db, sofia, notices.meta(2, 10));
    expect((await pendingGoal(db, sofia))?.clase?.date).toBe('2026-11-25');
    await notifyStudent(db, sofia, notices.meta(5, 10));
    expect((await pendingGoal(db, sofia))?.clase).toBeNull();
  });
```

En `tests/alumna-mis-clases-textos.test.ts`, agregar `selloTexto` a la importación y reemplazar las dos pruebas de la meta («como en el diseño (`meta9`)» y «la primera clase») por:

```ts
  it('como en el diseño (H12), con el mismo molde para 10, 25, 50 y 75', () => {
    const base = { desde: '2026-08-20', nombre: 'Sofía', clase: null };
    expect(celebracionTexto({ ...base, n: 25, siguiente: 50 })).toEqual({
      big: '25',
      eyebrow: 'Meta lograda',
      title: 'Llegaste a 25 clases, Sofía.',
      body: 'Desde el 20 de agosto, veinticinco veces en el reformer. La que sigue: 50.',
    });
    expect(celebracionTexto({ ...base, n: 10, siguiente: 25 }).body).toBe('Desde el 20 de agosto, diez veces en el reformer. La que sigue: 25.');
    expect(celebracionTexto({ ...base, n: 50, siguiente: 75 }).body).toBe('Desde el 20 de agosto, cincuenta veces en el reformer. La que sigue: 75.');
    expect(celebracionTexto({ ...base, n: 75, siguiente: 100 })).toMatchObject({
      title: 'Llegaste a 75 clases, Sofía.',
      body: 'Desde el 20 de agosto, setenta y cinco veces en el reformer. La que sigue: 100.',
    });
  });

  it('la primera clase', () => {
    expect(celebracionTexto({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía', clase: null })).toEqual({
      big: '1',
      eyebrow: 'Meta lograda',
      title: 'Tomaste tu primera clase, Sofía.',
      body: 'Aquí empieza tu camino. La que sigue: 10.',
    });
  });

  it('la última meta da las gracias; el año, si no es el de la clase', () => {
    const clase = { date: '2026-09-01', coachId: 'c', coachName: 'Valeria' };
    expect(celebracionTexto({ n: 100, siguiente: null, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Cien veces en el reformer desde el 20 de agosto de 2025. Gracias por hacerlo aquí.',
    );
    expect(celebracionTexto({ n: 25, siguiente: 50, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Desde el 20 de agosto de 2025, veinticinco veces en el reformer. La que sigue: 50.',
    );
    expect(celebracionTexto({ n: 100, siguiente: null, desde: null, nombre: 'Sofía', clase: null }).body).toBe('Cien veces en el reformer. Gracias por hacerlo aquí.');
  });

  it('lo que guarda el sello', () => {
    expect(selloTexto('2026-11-28', 'Valeria')).toBe('Sábado 28 de noviembre · con Valeria');
  });
```

Run: `P test tests/alumna-camino.test.ts tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL (sin `clase`, sin `selloTexto`, textos de la primera y de la última).

- [ ] **Step 2: `camino.ts`.** En `src/lib/alumna/camino.ts`, `Meta` y `metasDe` quedan:

```ts
/** La clase con la que llegó a una meta: la n-ésima tomada (H11). El nombre de la coach, completo (lectura 14). */
export type ClaseDeMeta = { date: string; coachId: string; coachName: string };
export type Meta = { n: number; lograda: boolean; faltan: number; clase: ClaseDeMeta | null };
```

```ts
/**
 * Regla 12: cada meta, si ya la logró y cuánto le falta; la siguiente. Con `lista` (sus tomadas como las da
 * `loadTomadas`, de la más nueva a la más vieja), cada meta lograda trae su clase; sin ella (el menú), null.
 */
export function metasDe(tomadas: number, metas: number[], lista: Tomada[] = []): { metas: Meta[]; siguiente: number | null; faltan: number } {
  const siguiente = metas.find((n) => n > tomadas) ?? null;
  return {
    metas: metas.map((n) => {
      const t = tomadas >= n ? lista[lista.length - n] : undefined;
      return { n, lograda: tomadas >= n, faltan: Math.max(0, n - tomadas), clase: t ? { date: t.date, coachId: t.coachId, coachName: t.coachName } : null };
    }),
    siguiente,
    faltan: siguiente === null ? 0 : siguiente - tomadas,
  };
}
```

y en `loadCamino`, `...metasDe(lista.length, rules.metas),` → `...metasDe(lista.length, rules.metas, lista),`. (`rail.ts` lo llama sin lista y solo lee `siguiente` y `faltan`: no cambia.)

- [ ] **Step 3: `metas.ts`.** En `src/lib/alumna/metas.ts`:
  - importaciones: `teamMember` se suma a la de `@/db/schema` y `import type { ClaseDeMeta } from './camino';`;
  - `Celebracion` queda:

```ts
/** Lo que pinta la meta lograda. `clase`: la n-ésima tomada (H12), o null si el pase de lista ya no deja tantas. */
export type Celebracion = { n: number; siguiente: number | null; /** El día de su primera clase tomada. */ desde: string | null; nombre: string; clase: ClaseDeMeta | null };
```

  - en `pendingGoal`, la consulta de `first` y el `return` quedan:

```ts
  // Una función: los `select` de drizzle cambian al llamar `limit` y `offset`, así que cada consulta arma el suyo.
  const tomadas = () =>
    db
    .select({ date: classSession.localDate, coachId: classSession.coachId, coachName: teamMember.name })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
    // El mismo orden que `loadTomadas`, al revés: la n-ésima es la misma en Tu camino y aquí.
    .orderBy(asc(classSession.startsAt), asc(booking.id));
  const [first] = await tomadas().limit(1);
  const [nth] = await tomadas().limit(1).offset(top - 1);
  return { n: top, siguiente: rules.metas.find((m) => m > top) ?? null, desde: first?.date ?? null, nombre: s.name, clase: nth ?? null };
```

(Prettier acomoda la sangría de `tomadas` al correr `P lint`.)

- [ ] **Step 4: Los textos.** En `src/lib/alumna/mis-clases-textos.ts`, `celebracionTexto` queda (y su comentario dice «la meta lograda (H12)»):

```ts
/**
 * La meta lograda (H12): «Llegaste a 25 clases, Sofía.» y «Desde el 20 de agosto, veinticinco veces en el reformer. La
 * que sigue: 50.». La primera: «Aquí empieza tu camino.». La última (sin siguiente) da las gracias. El año de «desde» va
 * solo si no es el de la clase con la que llegó.
 */
export function celebracionTexto(c: { n: number; siguiente: number | null; desde: string | null; nombre: string; clase: { date: string } | null }): {
  big: string;
  eyebrow: string;
  title: string;
  body: string;
} {
  const sigue = c.siguiente ? `La que sigue: ${c.siguiente}.` : '';
  if (c.n === 1) return { big: '1', eyebrow: 'Meta lograda', title: `Tomaste tu primera clase, ${c.nombre}.`, body: ['Aquí empieza tu camino.', sigue].filter(Boolean).join(' ') };
  const desde = c.desde ? `el ${diaMesLargo(c.desde)}${c.clase && c.clase.date.slice(0, 4) !== c.desde.slice(0, 4) ? ` de ${c.desde.slice(0, 4)}` : ''}` : null;
  const veces = `${enLetras(c.n)} veces en el reformer`;
  const title = `Llegaste a ${c.n} clases, ${c.nombre}.`;
  if (c.siguiente === null) {
    const frase = desde ? `${veces} desde ${desde}.` : `${veces}.`;
    return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${frase.charAt(0).toUpperCase()}${frase.slice(1)} Gracias por hacerlo aquí.` };
  }
  const frase = desde ? `Desde ${desde}, ${veces}.` : `${veces.charAt(0).toUpperCase()}${veces.slice(1)}.`;
  return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${frase} ${sigue}` };
}

/** «Tu sello guarda esta clase»: «Sábado 28 de noviembre · con Valeria». La coach, con el nombre corto de `coachViews`. */
export function selloTexto(date: string, coach: string): string {
  return `${DIAS_TITULO[weekdayOf(date)]} ${diaMesLargo(date)} · con ${coach}`;
}
```

- [ ] **Step 5: Correrlas y verlas pasar.**

Run: `P test tests/alumna-camino.test.ts tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts tests/alumna-mis-clases.test.ts tests/alumna-rail.test.ts`
Expected: PASS. (Si `tests/alumna-rail.test.ts` no existe, quitarlo del comando.)

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS. Si alguna prueba compara un `Camino` o una `Celebracion` entera con `toEqual`, sumarle `clase` con lo que de verdad le toca (nunca cambiar el código para esquivarlo).

- [ ] **Step 6: Commit.**

```bash
git add src/lib/alumna/camino.ts src/lib/alumna/metas.ts src/lib/alumna/mis-clases-textos.ts tests/alumna-camino.test.ts tests/alumna-metas.test.ts tests/alumna-mis-clases-textos.test.ts
git commit -m "Tu camino: cada sello y la meta lograda traen la clase con la que llegó (H11, H12); textos de la primera y la última meta como el dibujo"
```

---

### Task 24: Lo que leen y dicen las pantallas de Mis clases

Las lecturas que faltan para dibujar Mis clases (H4, H5, H6) y todos los textos que dependen de datos (H5, H6, H9, H10, H14, H17), copiados del prototipo (`fuente\mas-2d.js`). Con el arreglo de los mensajes de `tu-clase.ts` que dejó anotado la tarea 11.

Da por hechas las tareas 18 a 22: `PackageView.followsId`, `Pausa` con `{ estado: 'usada'; quitada }` y con `sigue` y `venceSiQuita` en la de `'pausa'`, `MiPaquete` con `pausaUsada` (`{ from, to, quitada }`) y `enFila`, y `MoveResult.paquete` (para `cambioToast`).

**Files:**
- Modify: `src/lib/alumna/mis-clases.ts` (`MiClase.ilimitado`, `MiPaquete.porVencer`, `MisClases.vencio`, `reglas`)
- Modify: `src/lib/alumna/mis-clases-textos.ts`
- Modify: `src/lib/alumna/tu-clase.ts` (mensaje a nivel de objeto)
- Test: `tests/alumna-mis-clases.test.ts`, `tests/alumna-mis-clases-textos.test.ts`, `tests/alumna-tu-clase-datos.test.ts` (nuevo)

**Modelo:** Opus en high.

- [ ] **Step 1: Pruebas que fallan, las lecturas.** En `tests/alumna-mis-clases.test.ts`, dentro de `describe('Mis clases', …)`, agregar:

```ts
  it('lo que piden los textos: el ajuste del Ilimitado y el aviso de vencer', async () => {
    expect((await loadMisClases(db, sofia, NOW)).reglas).toEqual({ cancelarHoras: 6, ilimitadoTardeGastaDia: true, venceAvisoDias: 5, ilimitadoPorDia: 1 });
  });

  it('por vencer: los días que le quedan si vence dentro del aviso; si no, null (H4)', async () => {
    // El de Sofía vence el 23 de diciembre: lejos.
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0].porVencer).toBeNull();
    const ana = await makeStudent(db, 'Ana');
    // Del 27 de octubre al 26 de noviembre: le quedan 3 días.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    expect((await loadMisClases(db, ana, NOW)).paquetes[0].porVencer).toBe(3);
    expect((await loadMisClases(db, ana, at('2026-11-26', '10:00'))).paquetes[0].porVencer).toBe(0);
  });

  it('se le venció: el día que venció el último (H4)', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-09-01' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-01' }, NOW);
    expect(await loadMisClases(db, ana, NOW)).toMatchObject({ sinPaquete: 'vencido', vencio: '2026-10-31' });
    expect((await loadMisClases(db, sofia, NOW)).vencio).toBeNull();
    const nora = await makeStudent(db, 'Nora');
    expect((await loadMisClases(db, nora, NOW)).vencio).toBeNull();
  });

  it('cada clase dice si es del Ilimitado (la ventana de cancelar cambia, H9)', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).proximas[0].ilimitado).toBe(false);
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    expect((await loadMisClases(db, vero, NOW)).proximas[0].ilimitado).toBe(true);
  });
```

y, en el mismo `describe` (revisión, menor 9: sin condición):

```ts
  it('con uno en fila detrás, el de adelante no dice que vence (como los avisos `paqueteVence`)', async () => {
    const ana = await makeStudent(db, 'Ana');
    // Del 27 de octubre al 26 de noviembre: le quedan 3 días, pero el segundo espera en fila detrás de él.
    const a = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const { paquetes } = await loadMisClases(db, ana, NOW);
    expect(paquetes.find((p) => p.id === a)?.porVencer).toBeNull();
    expect(paquetes.find((p) => p.id !== a)?.enFila).toBe(true);
  });
```

Run: `P test tests/alumna-mis-clases.test.ts`
Expected: FAIL.

- [ ] **Step 2: Las lecturas.** En `src/lib/alumna/mis-clases.ts`:
  - importación de tiempo: `import { daysBetween, studioDate, studioTime } from '@/lib/booking/time';`;
  - `MiClase` suma, después de `reformerLabel`:

```ts
  /** Del Ilimitado: la ventana de cancelar y su aviso dicen otra cosa (H9). */
  ilimitado: boolean;
```

  - `MiPaquete` suma, después de `expiresOn`:

```ts
  /** Días que le quedan si vence dentro de `venceAvisoDias` («Vence en 2 días», H4), como `tu-paquete.ts`; null si no, si todavía no empieza o si tiene otro en fila detrás. */
  porVencer: number | null;
```

  - `MisClases` suma, después de `sinPaquete`, y `reglas` cambia:

```ts
  /** Con `sinPaquete === 'vencido'`, el día que venció el último («Tu paquete venció el 30 de noviembre.»); si no, null. */
  vencio: string | null;
  /** Lo que piden los textos de la pantalla: la ventana de cancelar (`cancelDialog`, `cancelToast`) y el aviso de vencer. */
  reglas: Pick<BookingRules, 'cancelarHoras' | 'ilimitadoTardeGastaDia' | 'venceAvisoDias' | 'ilimitadoPorDia'>;
```

  - en `loadMisClases`: la consulta de `rows` suma `packageId: booking.packageId,` al `select`; `const pkgs = await loadPackages(db, studentId);` sube a antes de `const proximas`; y el `map` de `proximas` queda:

```ts
  const proximas = rows.map(({ packageId, ...r }): MiClase => {
    const k = cancelKind(r.startsAt, now, rules);
    return {
      ...r,
      time: studioTime(r.startsAt),
      ilimitado: pkgs.find((p) => p.id === packageId)?.classes === null,
      cambiaHasta: new Date(r.startsAt.getTime() - rules.cancelarHoras * HOUR),
      puede: { cambiarLugar: k !== 'ya_empezo', cambiarClase: k === 'a_tiempo', cancelar: k === 'ya_empezo' ? null : k },
    };
  });
```

  - dentro del `map` de `paquetes` (que ya dejó la tarea 19 o 20 con `pausaUsada` y `enFila`), antes del `return`:

```ts
    const dias = daysBetween(today, p.expiresOn);
    // Con otro en fila detrás no se le avisa que vence: sigue el otro (como `paqueteVence`).
    const porVencer = p.startsOn <= today && dias <= rules.venceAvisoDias && (p.classes === null || p.balance > 0) && !pkgs.some((q) => q.followsId === p.id) ? dias : null;
```

  y en el objeto que devuelve, después de `expiresOn: p.expiresOn,`, la línea `porVencer,`;
  - después de `const sinPaquete = …`:

```ts
  const vencio = sinPaquete === 'vencido' ? pkgs.reduce((max, p) => (p.expiresOn > max ? p.expiresOn : max), pkgs[0].expiresOn) : null;
```

  - el `return` suma `vencio,` después de `sinPaquete,` y `reglas` queda `reglas: { cancelarHoras: rules.cancelarHoras, ilimitadoTardeGastaDia: rules.ilimitadoTardeGastaDia, venceAvisoDias: rules.venceAvisoDias, ilimitadoPorDia: rules.ilimitadoPorDia },`.

(`daysBetween(a, b)` cuenta de `a` a `b`: del 23 al 26 de noviembre, 3. Si su firma es al revés, `grep -n "export function daysBetween" -A3 src/lib/booking/time.ts` y ajustar el orden.)

Run: `P test tests/alumna-mis-clases.test.ts`
Expected: PASS.

- [ ] **Step 3: Pruebas que fallan, los textos.** En `tests/alumna-mis-clases-textos.test.ts`:
  - la importación de `@/lib/alumna/mis-clases-textos` suma `CANCEL_YA_TARDE, RETIRADA_TOAST, cambioErrorTexto, cambioGanadoTexto, cambioLlenaTexto, cambioPaqueteTexto, caminoFaltaTexto, diasPausaTexto, filaTexto, pausaAceptadaTexto, pausaTextos, porVencerTexto, quitarTextos, quitarToast, regresanTexto, topePausaTexto, usadaTexto, venceriaTexto, vencePausaTexto, vencioTexto` (`cambioToast` ya está desde la tarea 11);
  - **reemplazar** las pruebas de `cancelDialog` y de `cancelToast` (todo el `describe` que las tiene, con «Faltan 5 h…» de la lectura 19: ese texto ya no va, el dibujo nuevo no lleva línea bajo el título) por:

```ts
describe('cancelar (H9)', () => {
  const HOY = '2026-12-02';

  it('a tiempo: con paquete y con Ilimitado; primero el botón que cancela', () => {
    expect(cancelDialog('a_tiempo', false, true, 6, HOY, '2026-11-30')).toEqual({
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      renglon: 'La clase regresa a tu paquete.',
      icono: 'boleto',
      tono: 'normal',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
      primero: 'confirm',
    });
    expect(cancelDialog('a_tiempo', true, true, 6, HOY, '2026-11-30')).toMatchObject({ renglon: 'Puedes reservar otra clase ese día.', icono: 'cal' });
  });

  it('tarde: sin línea arriba, en tierra, y primero «Mejor sí voy»', () => {
    expect(cancelDialog('tarde', false, true, 6, HOY, HOY)).toEqual({
      eyebrow: null,
      title: '¿Segura que quieres cancelarla?',
      renglon: 'Faltan menos de 6 horas: sí se usa de tu paquete.',
      icono: 'reloj',
      tono: 'tierra',
      confirm: 'Sí, cancelarla',
      keep: 'Mejor sí voy',
      primero: 'keep',
    });
    expect(cancelDialog('tarde', true, true, 6, HOY, HOY)).toMatchObject({ renglon: 'Faltan menos de 6 horas: cuenta como tu clase de hoy.', tono: 'tierra' });
    expect(cancelDialog('tarde', true, false, 6, HOY, HOY)).toMatchObject({ renglon: 'Puedes reservar otra clase para hoy.', icono: 'cal', tono: 'normal', primero: 'keep' });
    // Una clase de mañana temprano también puede ser tarde.
    expect(cancelDialog('tarde', true, true, 6, '2026-12-03', HOY).renglon).toBe('Faltan menos de 6 horas: cuenta como tu clase de mañana.');
    expect(cancelDialog('tarde', false, true, 1, HOY, HOY).renglon).toBe('Faltan menos de 1 hora: sí se usa de tu paquete.');
    expect(CANCEL_YA_TARDE).toBe('Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.');
  });

  it('los cinco avisos de después (H17)', () => {
    expect(cancelToast('a_tiempo', HOY, '2026-11-30', false, true)).toBe('Cancelaste tu clase del mié 2 dic. La clase regresó a tu paquete.');
    expect(cancelToast('a_tiempo', HOY, '2026-11-30', true, true)).toBe('Cancelaste tu clase del mié 2 dic. Puedes reservar otra ese día.');
    expect(cancelToast('tarde', HOY, HOY, false, true)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Esta clase sí se usó de tu paquete.');
    expect(cancelToast('tarde', HOY, HOY, true, true)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Cuenta como tu clase de hoy.');
    expect(cancelToast('tarde', HOY, HOY, true, false)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Puedes reservar otra para hoy.');
  });
});

describe('los estados de la pausa en Mis clases (H5) y quitarla (H6)', () => {
  const HOY = '2026-11-30';

  it('cada estado con su texto', () => {
    expect(pausaTextos({ estado: 'revision', requestId: 'r', from: '2026-12-02', to: '2026-12-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-06', reservas: [] }, HOY)).toEqual({
      estado: 'En revisión',
      texto: 'Pediste congelar del 2 al 8 de diciembre. Si se acepta, tu paquete vencería el 6 de enero.',
    });
    expect(pausaTextos({ estado: 'revision', requestId: 'r', from: '2026-11-28', to: '2026-12-03', dias: 6, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-04', reservas: [] }, HOY).texto).toBe(
      'Pediste congelar del 28 de noviembre al 3 de diciembre. Si se acepta, tu paquete vencería el 4 de enero.',
    );
    // Empieza hoy: ya está en pausa.
    expect(pausaTextos({ estado: 'pausa', requestId: 'r', from: '2026-11-30', to: '2026-12-05', vence: '2027-01-05', sigue: '2026-12-06', venceSiQuita: '2027-01-03', reservas: [] }, HOY)).toEqual({
      estado: 'En pausa',
      texto: 'Sigue el domingo 6 de diciembre. Mientras, tus días no corren y no puedes reservar.',
    });
    expect(pausaTextos({ estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: 'Esas fechas ya están muy cerca. Pide otras y con gusto.' }, HOY)).toEqual({
      estado: 'No se pudo congelar tu paquete',
      texto: 'El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»',
    });
    expect(pausaTextos({ estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: null }, HOY).texto).toBe('El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.');
    expect(pausaTextos({ estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false }, HOY)).toEqual({ estado: null, texto: 'Ya usaste la pausa de este paquete.' });
  });

  it('una pausa aceptada que todavía no empieza: «Pausa aceptada» con sus fechas (decidido por el usuario el 2026-12-04, revisión C3)', () => {
    expect(pausaTextos({ estado: 'pausa', requestId: 'r', from: '2026-12-08', to: '2026-12-12', vence: '2027-01-04', sigue: '2026-12-13', venceSiQuita: '2026-12-30', reservas: [] }, HOY)).toEqual({
      estado: 'Pausa aceptada',
      texto: 'Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.',
    });
    expect(pausaAceptadaTexto('2026-11-28', '2026-12-03')).toBe('Del 28 de noviembre al 3 de diciembre. Esos días no corren y no podrás reservar.');
    expect(pausaAceptadaTexto('2026-12-08', '2026-12-08')).toBe('El 8 de diciembre. Ese día no corre y no podrás reservar.');
  });

  it('Congelar con la pausa ya usada: sus fechas, o que la quitó antes de que empezara (revisión C10)', () => {
    expect(usadaTexto({ from: '2026-11-10', to: '2026-11-16', quitada: false })).toBe('Cada paquete se congela una sola vez. Este lo congelaste del 10 al 16 de noviembre.');
    expect(usadaTexto({ from: '2026-12-03', to: '2026-12-07', quitada: true })).toBe('Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.');
  });

  it('quitar la pausa: la ventana y el aviso', () => {
    expect(quitarTextos('2027-01-03', false)).toEqual({
      eyebrow: 'Tu paquete está en pausa',
      title: '¿Quitamos la pausa?',
      texto: 'Tus días vuelven a correr desde hoy y ya puedes reservar. Tu paquete vencerá el 3 de enero.',
      nota: 'Cada paquete se congela una sola vez: este ya no lo podrás congelar de nuevo.',
      confirm: 'Quitar la pausa',
      ocupado: 'Quitando la pausa…',
      keep: 'Dejarla como está',
      error: 'No pudimos quitar la pausa. Inténtalo de nuevo.',
    });
    // Antes de que empiece: sus días todavía no se detienen, solo regresa su vencimiento (revisión C3).
    expect(quitarTextos('2026-12-30', true)).toMatchObject({ eyebrow: 'Pausa aceptada', texto: 'Tu paquete vuelve a vencer el 30 de diciembre.' });
    expect(quitarToast('2027-01-03')).toBe('Listo: quitaste la pausa. Tu paquete vence el 3 de enero.');
    expect(RETIRADA_TOAST).toBe('Retiraste tu solicitud. Tu paquete sigue igual.');
  });
});

describe('congelar: el calendario y el resumen (H14)', () => {
  it('los avisos al tocar un día que no se puede', () => {
    expect(topePausaTexto('2026-12-02', 15)).toBe('Una pausa dura 15 días como máximo. Puedes elegir hasta el miércoles 16 de diciembre.');
    expect(vencePausaTexto('2026-12-30')).toBe('Tu paquete vence el miércoles 30 de diciembre. La pausa tiene que empezar ese día o antes.');
  });

  it('el resumen vivo', () => {
    expect(diasPausaTexto(1, 15)).toBe('día');
    expect(diasPausaTexto(7, 15)).toBe('días');
    expect(diasPausaTexto(15, 15)).toBe('días · el máximo');
    expect(venceriaTexto('2027-01-06')).toBe('Tu paquete vencería el 6 de enero.');
    const HOY = '2026-11-30';
    expect(regresanTexto([], HOY)).toBeNull();
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '18:00' }], HOY)).toBe('Tu clase del miércoles 2 regresa a tu paquete.');
    expect(regresanTexto([{ bookingId: 'a', date: HOY, time: '18:00' }], HOY)).toBe('Tu clase de hoy regresa a tu paquete.');
    expect(regresanTexto([{ bookingId: 'b', date: '2026-12-02', time: '07:00' }, { bookingId: 'a', date: HOY, time: '18:00' }], HOY)).toBe('Tus clases de hoy y del miércoles 2 regresan a tu paquete.');
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '18:00' }, { bookingId: 'b', date: '2026-12-04', time: '07:00' }], HOY)).toBe('Tus clases del miércoles 2 y del viernes 4 regresan a tu paquete.');
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '07:00' }, { bookingId: 'b', date: '2026-12-02', time: '18:00' }], HOY)).toBe('Tus clases del miércoles 2 regresan a tu paquete.');
  });
});

describe('cambiar de clase (H10)', () => {
  it('le ganaron el lugar, se llenó o falló', () => {
    expect(cambioGanadoTexto(3, 5)).toEqual({ aviso: 'Alguien acaba de tomar el lugar 3. Te pasamos al 5; puedes elegir otro.', boton: 'Me quedo con el 5' });
    expect(cambioLlenaTexto('2026-12-02')).toBe('Alguien tomó el último lugar y la clase se llenó. Sigues en tu clase del miércoles 2.');
    expect(cambioErrorTexto('2026-12-02')).toBe('No pudimos cambiar tu clase. Sigues en la del miércoles 2. Inténtalo de nuevo.');
  });

  it('si la clase nueva sale de otro paquete, el aviso lo dice (regla 5, cambiada el 2026-12-04)', () => {
    expect(cambioPaqueteTexto('mismo')).toBeNull();
    expect(cambioPaqueteTexto('siguiente')).toBe('Se toma de tu siguiente paquete.');
    expect(cambioPaqueteTexto('otro')).toBe('Se toma de tu otro paquete.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23', 'siguiente')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2. Se toma de tu siguiente paquete.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.');
  });
});

describe('el paquete y el camino en Mis clases (H4, H7)', () => {
  it('el que sigue en fila', () => {
    expect(filaTexto('12 clases')).toEqual({ titulo: 'Después: Paquete 12 clases', detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' });
    expect(filaTexto('Ilimitado').titulo).toBe('Después: Ilimitado');
  });

  it('por vencer y vencido', () => {
    expect(porVencerTexto(2)).toBe('Vence en 2 días');
    expect(porVencerTexto(1)).toBe('Vence mañana');
    expect(porVencerTexto(0)).toBe('Vence hoy');
    expect(vencioTexto('2026-11-30')).toBe('Tu paquete venció el 30 de noviembre.');
  });

  it('cuánto le falta para la siguiente meta', () => {
    expect(caminoFaltaTexto(23, 50, 100)).toBe('Te faltan 23 para llegar a 50.');
    expect(caminoFaltaTexto(1, 50, 100)).toBe('Te falta 1 para llegar a 50.');
    expect(caminoFaltaTexto(1, 1, 100)).toBe('Te falta 1 para llegar a tu primera meta.');
    expect(caminoFaltaTexto(0, null, 100)).toBe('Más de 100 clases. ¡Qué constancia!');
  });
});
```

Run: `P test tests/alumna-mis-clases-textos.test.ts`
Expected: FAIL (funciones que no existen, `cancelDialog` y `cancelToast` con la firma vieja).

- [ ] **Step 4: Los textos.** En `src/lib/alumna/mis-clases-textos.ts`:
  - el comentario de arriba dice ahora «Salen del prototipo del 2d (`alumna-compartidas-2026-12-01\fuente\mas-2d.js`, H4 a H17).»;
  - importaciones: `import type { Pausa } from './congelar';` (solo tipo: el archivo sigue sin importar nada de la base; `congelar.ts` sí la usa, pero un `import type` se borra al compilar). `addDays`, `dayLabelShort`, `weekdayOf` ya están; `DIAS`, `DIAS_TITULO` y `MESES` también;
  - `cambioToast` (de la tarea 11) suma un tercer parámetro, con lo que da `moveBooking` (`MoveResult['paquete']`, tarea 22), y queda:

```ts
/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): si la nueva salió de otro paquete, lo dice. Null con el mismo.
 * `siguiente`: el de la fila; `otro`: uno que empezó antes que el de la clase que dejó.
 */
export function cambioPaqueteTexto(paquete: 'mismo' | 'siguiente' | 'otro'): string | null {
  return paquete === 'siguiente' ? 'Se toma de tu siguiente paquete.' : paquete === 'otro' ? 'Se toma de tu otro paquete.' : null;
}

/** El aviso de «listo» de cambiar de clase. `today` es el día de Cancún, del servidor. */
export function cambioToast(c: { date: string; time: string; reformer: number }, today: string, paquete: 'mismo' | 'siguiente' | 'otro' = 'mismo'): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaYNumero(c.date)}`;
  const otro = cambioPaqueteTexto(paquete);
  return `Listo: tu clase ahora es ${cuando} a las ${timeLabel(c.time)}, lugar ${c.reformer}.${otro ? ` ${otro}` : ''}`;
}
```

  (`cambioPaqueteTexto` va antes de `cambioToast`, en el lugar donde está hoy `cambioToast`.)
  - se borra `const HOUR` (ya no se usa) y `CancelDialog`, `cancelDialog` y `cancelToast` se reemplazan por:

```ts
const deDia = (date: string, today: string) => (date === today ? 'de hoy' : date === addDays(today, 1) ? 'de mañana' : `del ${lower(dayLabelShort(date))}`);
const paraDia = (date: string, today: string) => (date === today ? 'para hoy' : date === addDays(today, 1) ? 'para mañana' : `para el ${lower(dayLabelShort(date))}`);

/** La ventana de cancelar (H9): sin texto bajo el título; lo que pasa con la clase va en un solo renglón, con su ícono. */
export type CancelDialog = {
  /** Arriba del título; tarde no lleva. */
  eyebrow: string | null;
  title: string;
  renglon: string;
  icono: 'boleto' | 'cal' | 'reloj';
  /** `tierra`: el renglón va en tierra (se usa de su paquete o gasta el día). */
  tono: 'normal' | 'tierra';
  confirm: string;
  keep: string;
  /** Qué botón va primero: a tiempo, el que cancela; tarde, «Mejor sí voy». */
  primero: 'confirm' | 'keep';
};

/** `tardeGasta` es el ajuste `ilimitadoTardeGastaDia`; `date`, el día de la clase, y `today`, el de Cancún (del servidor). */
export function cancelDialog(kind: 'a_tiempo' | 'tarde', ilimitado: boolean, tardeGasta: boolean, cancelarHoras: number, date: string, today: string): CancelDialog {
  if (kind === 'a_tiempo') {
    return {
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      renglon: ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresa a tu paquete.',
      icono: ilimitado ? 'cal' : 'boleto',
      tono: 'normal',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
      primero: 'confirm',
    };
  }
  const base = { eyebrow: null, title: '¿Segura que quieres cancelarla?', confirm: 'Sí, cancelarla', keep: 'Mejor sí voy', primero: 'keep' } as const;
  if (ilimitado && !tardeGasta) return { ...base, renglon: `Puedes reservar otra clase ${paraDia(date, today)}.`, icono: 'cal', tono: 'normal' };
  const faltan = `Faltan menos de ${cancelarHoras} ${cancelarHoras === 1 ? 'hora' : 'horas'}`;
  return {
    ...base,
    renglon: ilimitado ? `${faltan}: cuenta como tu clase ${deDia(date, today)}.` : `${faltan}: sí se usa de tu paquete.`,
    icono: 'reloj',
    tono: 'tierra',
  };
}

/** El renglón cuando se le preguntó «a tiempo» y al confirmar ya era tarde (`ya_es_tarde`, lectura 1): no se canceló. */
export const CANCEL_YA_TARDE = 'Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.';

/** El aviso de después (H17); el de cancelar sale arriba de la pantalla. */
export function cancelToast(kind: 'a_tiempo' | 'tarde', date: string, today: string, ilimitado: boolean, tardeGasta: boolean): string {
  if (kind === 'a_tiempo') return `Cancelaste tu clase del ${lower(dayLabelShort(date))}. ${ilimitado ? 'Puedes reservar otra ese día.' : 'La clase regresó a tu paquete.'}`;
  const luego = !ilimitado ? 'Esta clase sí se usó de tu paquete.' : tardeGasta ? `Cuenta como tu clase ${deDia(date, today)}.` : `Puedes reservar otra ${paraDia(date, today)}.`;
  return `Cancelaste tu clase ${deDia(date, today)} y tu lugar quedó libre. ${luego}`;
}
```

  - al final del archivo:

```ts
/** "2026-12-06" → "domingo 6 de diciembre". */
const diaLargo = (date: string) => `${DIAS[weekdayOf(date)]} ${diaMesLargo(date)}`;

/** "del 2 al 8 de diciembre", "del 28 de noviembre al 3 de diciembre" o "el 2 de diciembre". */
function rangoCorto(from: string, to: string): string {
  if (from === to) return `el ${diaMesLargo(from)}`;
  return from.slice(0, 7) === to.slice(0, 7) ? `del ${Number(from.slice(8))} al ${diaMesLargo(to)}` : `del ${diaMesLargo(from)} al ${diaMesLargo(to)}`;
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Una pausa aceptada que todavía no empieza (decidido por el usuario el 2026-12-04, revisión C3): hoy sus días sí corren
 * y sí puede reservar, así que no se dice «En pausa». La misma frase va en Mis clases, en Congelar y en el boleto de Paquetes.
 */
export function pausaAceptadaTexto(from: string, to: string): string {
  return `${mayuscula(rangoCorto(from, to))}. ${from === to ? 'Ese día no corre' : 'Esos días no corren'} y no podrás reservar.`;
}

/**
 * Los estados de la pausa en Mis clases, centrados (H5). `estado` es la línea con el copo; null: solo el texto. Una sola
 * fecha: «Sigue el…». `today` es el día de Cancún (del servidor): una pausa aceptada que empieza después es «Pausa aceptada».
 */
export function pausaTextos(p: Pausa, today: string): { estado: string | null; texto: string } {
  switch (p.estado) {
    case 'revision':
      return { estado: 'En revisión', texto: `Pediste congelar ${rangoCorto(p.from, p.to)}. Si se acepta, tu paquete vencería el ${diaMesLargo(p.venceria)}.` };
    case 'pausa':
      if (p.from > today) return { estado: 'Pausa aceptada', texto: pausaAceptadaTexto(p.from, p.to) };
      return { estado: 'En pausa', texto: `Sigue el ${diaLargo(p.sigue)}. Mientras, tus días no corren y no puedes reservar.` };
    case 'no':
      return { estado: 'No se pudo congelar tu paquete', texto: p.nota ? `El equipo te escribió: «${p.nota}»` : 'El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.' };
    case 'usada':
      return { estado: null, texto: 'Ya usaste la pausa de este paquete.' };
  }
}

/**
 * Congelar con la pausa del paquete ya usada (H1, H14). Si la quitó antes de que empezara, nunca estuvo congelado:
 * no se dicen fechas (decidido por el usuario el 2026-12-04, revisión C10).
 */
export function usadaTexto(p: { from: string; to: string; quitada: boolean }): string {
  return `Cada paquete se congela una sola vez. ${p.quitada ? 'Quitaste su pausa antes de que empezara.' : `Este lo congelaste ${rangoCorto(p.from, p.to)}.`}`;
}

/**
 * La ventana de «Quitar la pausa» (H6). `venceSiQuita` lo da el servidor antes de confirmar. `sinEmpezar`: la pausa
 * todavía no empieza (`from > today`); sus días no se han detenido, solo regresa su vencimiento (revisión C3).
 */
export function quitarTextos(venceSiQuita: string, sinEmpezar: boolean) {
  return {
    eyebrow: sinEmpezar ? 'Pausa aceptada' : 'Tu paquete está en pausa',
    title: '¿Quitamos la pausa?',
    texto: sinEmpezar
      ? `Tu paquete vuelve a vencer el ${diaMesLargo(venceSiQuita)}.`
      : `Tus días vuelven a correr desde hoy y ya puedes reservar. Tu paquete vencerá el ${diaMesLargo(venceSiQuita)}.`,
    nota: 'Cada paquete se congela una sola vez: este ya no lo podrás congelar de nuevo.',
    confirm: 'Quitar la pausa',
    ocupado: 'Quitando la pausa…',
    keep: 'Dejarla como está',
    error: 'No pudimos quitar la pausa. Inténtalo de nuevo.',
  };
}

/** El aviso de después de quitar la pausa (H6, H17), con el vencimiento que devolvió `quitarPausa`. */
export function quitarToast(newExpiry: string): string {
  return `Listo: quitaste la pausa. Tu paquete vence el ${diaMesLargo(newExpiry)}.`;
}

/** El aviso de después de retirar una solicitud (H5, H17). */
export const RETIRADA_TOAST = 'Retiraste tu solicitud. Tu paquete sigue igual.';

/** Congelar (H14): al tocar un día después del tope. `desde` es el primer día elegido. */
export function topePausaTexto(desde: string, pausaDiasMax: number): string {
  return `Una pausa dura ${pausaDiasMax} días como máximo. Puedes elegir hasta el ${diaLargo(addDays(desde, pausaDiasMax - 1))}.`;
}

/** Congelar (H14): al tocar como primer día uno después del vencimiento (lectura 17). */
export function vencePausaTexto(expiresOn: string): string {
  return `Tu paquete vence el ${diaLargo(expiresOn)}. La pausa tiene que empezar ese día o antes.`;
}

/** Congelar (H14): lo que va junto al número grande de días. */
export function diasPausaTexto(dias: number, pausaDiasMax: number): string {
  return `${dias === 1 ? 'día' : 'días'}${dias === pausaDiasMax ? ' · el máximo' : ''}`;
}

/** Congelar (H14): el renglón del vencimiento en el resumen. */
export function venceriaTexto(venceria: string): string {
  return `Tu paquete vencería el ${diaMesLargo(venceria)}.`;
}

/** Congelar (H14): las clases que regresarían; null si no hay. «de hoy» y «del miércoles 2», como el dibujo; cuenta clases, no días. */
export function regresanTexto(regresan: ReservaEnPausa[], today: string): string | null {
  if (regresan.length === 0) return null;
  const dias = [...new Set(regresan.map((r) => r.date))].sort().map((d) => (d === today ? 'de hoy' : `del ${diaYNumero(d)}`));
  return regresan.length === 1 ? `Tu clase ${dias[0]} regresa a tu paquete.` : `Tus clases ${enLista(dias)} regresan a tu paquete.`;
}

/** Cambiar a otra clase (H10): le ganaron el lugar y el cambio se hizo con otro. */
export function cambioGanadoTexto(pedido: number, nuevo: number): { aviso: string; boton: string } {
  return { aviso: `Alguien acaba de tomar el lugar ${pedido}. Te pasamos al ${nuevo}; puedes elegir otro.`, boton: `Me quedo con el ${nuevo}` };
}

/** Cambiar a otra clase (H10): se llenó; sigue en la que tenía (`desde` es su día). */
export function cambioLlenaTexto(desde: string): string {
  return `Alguien tomó el último lugar y la clase se llenó. Sigues en tu clase del ${diaYNumero(desde)}.`;
}

/** Cambiar a otra clase (H10): falló. */
export function cambioErrorTexto(desde: string): string {
  return `No pudimos cambiar tu clase. Sigues en la del ${diaYNumero(desde)}. Inténtalo de nuevo.`;
}

/** Mis clases (H4): el paquete que espera en fila. «12 clases» se dice «Paquete 12 clases», como en el dibujo. */
export function filaTexto(name: string): { titulo: string; detalle: string } {
  return { titulo: `Después: ${/^\d/.test(name) ? `Paquete ${name}` : name}`, detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' };
}

/** Mis clases (H4): con `MiPaquete.porVencer`. */
export function porVencerTexto(dias: number): string {
  return dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`;
}

/** Mis clases sin paquete (H4): con `MisClases.vencio`. */
export function vencioTexto(date: string): string {
  return `Tu paquete venció el ${diaMesLargo(date)}.`;
}

/** Tu camino en Mis clases (H7). `ultima` es la meta más alta (para cuando ya las logró todas). */
export function caminoFaltaTexto(faltan: number, siguiente: number | null, ultima: number): string {
  if (siguiente === null) return `Más de ${ultima} clases. ¡Qué constancia!`;
  const te = faltan === 1 ? 'Te falta' : 'Te faltan';
  return faltan === siguiente ? `${te} ${faltan} para llegar a tu primera meta.` : `${te} ${faltan} para llegar a ${siguiente}.`;
}
```

(`diaYNumero` y `enLista` ya existen en el archivo, arriba de `pausaResumen`; `ReservaEnPausa` ya está importado. `pausaResumen` se queda: lo usa Congelar hasta que la tarea 16 lo cambie por los de H14. `timeLabel` y `lower` ya los usaba `cambioToast`. El eyebrow «Pausa aceptada» de la ventana de quitar sin empezar no está dibujado: lo mira Fable en la fidelidad de la tarea 17.)

**Una sola forma para «vence el…» de Congelar.** El prototipo dice «Tu paquete vence el 30 de diciembre…» cuando falta mucho y «…el viernes 4 de diciembre…» cuando falta poco. Aquí `vencePausaTexto` siempre lleva el día de la semana, como `topePausaTexto`; la tarea 16 usa estas dos y no escribe las suyas. Va en el commit y en la fidelidad de la 17.

- [ ] **Step 5: Los mensajes de `tu-clase.ts`.** Crear `tests/alumna-tu-clase-datos.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { cambiarLugar, cancelar } from '@/lib/alumna/tu-clase';
import { UserFacingError } from '@/lib/errors';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
});

describe('cancelar y cambiar de lugar con datos raros', () => {
  it('sin datos, el mensaje en español (deuda de la tarea 11)', async () => {
    for (const raw of [undefined, null, 'x']) {
      const a = await cancelar(db, sofia, raw, NOW).catch((e: unknown) => e);
      expect(a).toBeInstanceOf(UserFacingError);
      expect((a as Error).message).toBe('No encontramos esa reserva.');
      const b = await cambiarLugar(db, sofia, raw, NOW).catch((e: unknown) => e);
      expect(b).toBeInstanceOf(UserFacingError);
      expect((b as Error).message).toBe('Elige un lugar.');
    }
  });
});
```

Run: `P test tests/alumna-tu-clase-datos.test.ts`
Expected: FAIL (sale el mensaje de zod en inglés).

En `src/lib/alumna/tu-clase.ts`, los dos esquemas quedan (como `cambiar-clase.ts`):

```ts
// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`).
const cancelarSchema = z.object(
  {
    bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
    expected: z.enum(['a_tiempo', 'tarde'], { error: 'Vuelve a intentarlo.' }),
  },
  { error: 'No encontramos esa reserva.' },
);
const lugarSchema = z.object(
  {
    bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
    reformerId: z.string({ error: 'Elige un lugar.' }).min(1, 'Elige un lugar.'),
  },
  { error: 'Elige un lugar.' },
);
```

- [ ] **Step 6: Correrlas y verlas pasar.**

Run: `P test tests/alumna-mis-clases.test.ts tests/alumna-mis-clases-textos.test.ts tests/alumna-tu-clase-datos.test.ts tests/alumna-tu-clase.test.ts`
Expected: PASS. (Si `tests/alumna-tu-clase.test.ts` no existe, quitarlo del comando.)

Run: `grep -n "@/db" src/lib/alumna/mis-clases-textos.ts`
Expected: nada (sigue puro; `import type { Pausa } from './congelar'` no trae la base).

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS, sin errores.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/alumna/mis-clases.ts src/lib/alumna/mis-clases-textos.ts src/lib/alumna/tu-clase.ts tests/alumna-mis-clases.test.ts tests/alumna-mis-clases-textos.test.ts tests/alumna-tu-clase-datos.test.ts
git commit -m "Mis clases: lo que leen las pantallas (Ilimitado por clase, por vencer, se le venció, reglas) y sus textos como el dibujo (H4 a H17); cancelar y cambiar de lugar con datos raros dicen su mensaje en español"
```

---

### Task 25: Revisión del servidor (tareas 18 a 24)

- [ ] **Step 1: Todo en verde.**

Run: `P test`, `P test:pg`, `P exec tsc --noEmit` y `P lint`
Expected: todo PASS y sin errores (lint: los mismos avisos de antes, ninguno en archivos de estas tareas).

- [ ] **Step 2: Revisión aparte.** Un agente aparte (Opus en high), que no implementó, revisa las tareas 18 a 24 contra este plan, la spec (reglas 1, 4, 5, 8 y 12; secciones 5, 6 y 11) y `CORRECCIONES-CODIGO.md` sección H, y su calidad. Debe confirmar en particular:
  - **migración:** un solo `.sql` del 2d con solo lo de la tarea 18 (columnas, relleno de `validity_days`, `follows_id` con `on delete restrict`, `'quitada'` en `freeze_status_check`); con datos de antes, el relleno da lo mismo que `expires_on - starts_on` menos las pausas aceptadas;
  - **una pausa por paquete (H1):** una solicitud aceptada la gasta aunque la quite antes de empezar; una no aceptada o retirada, no; la alumna no puede pedir otra en el mismo paquete por ningún camino (`requestFreeze` lo revisa dentro de la transacción, no solo la pantalla);
  - **quitar la pausa:** solo la dueña o el equipo (`grep -n "assertActsFor\|kind === 'alumna'" src/lib/booking/freeze.ts`); empezada termina ayer, sin empezar se quita entera (`quitada`); el vencimiento regresa exactamente los días no usados y coincide con el `venceSiQuita` que vio antes; las clases canceladas por la pausa no vuelven; no escribe aviso a la bandeja; con dos toques a la vez solo uno la quita (`test:pg`);
  - **paquetes en fila (H2):** `acomodarFila` se llama en cada lugar del acuerdo (reservar, tomar lugar de la lista de espera, aceptar y quitar una pausa, el reloj cuando una pausa terminó, dar un paquete, cancelar) y es idempotente; uno que ya empezó (`startsOn <= hoy`) nunca se mueve; nunca vence antes de sus clases ya reservadas; `pickPackage` no cambió (`git diff reservas-2 -- src/lib/booking/decide.ts` no toca su cuerpo); `paqueteVence` y `pocasClases` no salen con uno en fila;
  - **H9:** ningún `usedThatDay` sin `rules` (`grep -rn "usedThatDay(" src`), ningún `USES_DAY` fuera de `decide.ts` y `core.ts` (`grep -rn "USES_DAY" src`); con el ajuste apagado, la cancelada tarde no gasta el día en reservar, cambiar de clase, anotarse ni en las ofertas de la lista de espera (`couldTake`);
  - **H10 y la regla nueva de cambiar de clase:** `cambiarClase` con el lugar ganado deja a la alumna en la clase nueva con un solo saldo (sin gastar otra clase) y su reserva vieja `cancelada`; un id raro no dice `ganado`; la clase nueva se toma del paquete que toque (`pickPackage` después de soltar la vieja y acomodar la fila), y si ninguno sirve la transacción se deshace entera (saldo y fila como estaban); `loadCambio` (`paquetesAlSoltar`) da las mismas fechas que `moveBooking` acepta; los textos de «fuera de tu paquete» y «tus paquetes» son los de la tabla de la tarea 22;
  - **H11 y H12:** la clase de la meta `n` es la misma en Tu camino y en la meta lograda (mismo orden que `loadTomadas`);
  - **textos:** cada texto de `mis-clases-textos.ts` es el del prototipo letra por letra (comparar con `research\diseno-ui-ux\alumna-compartidas-2026-12-01\fuente\mas-2d.js` y H4 a H17), salvo los anotados en «Cambios al acuerdo»; el archivo sigue sin importar la base (`grep -n "@/db" src/lib/alumna/mis-clases-textos.ts src/lib/alumna/pausa.ts` no da nada);
  - **seguridad:** ninguna función nueva de `src/lib/alumna/` recibe el id de la alumna del navegador; `quitarPausaAction` usa `runAlumnaAction` y llama `refresh()`; el texto de «Otro» sigue sin aparecer fuera de `booking.ts`, `freeze.ts`, `congelar.ts` y `freeze-list.ts` (`grep -rn "reasonNote" src`);
  - **el panel y el saldo:** `listFreezeRequests` trae las `quitada`, `diasQuedan` es 0 si el paquete ya usó su pausa y `acceptProblem` no acepta una segunda (C5); `cancelClass` acomoda la fila (C2); `saldoResumen` no cuenta como Ilimitado uno en fila (C1);
  - **la pausa que todavía no empieza y la quitada antes de empezar:** `pausaTextos(p, today)` da «Pausa aceptada» con `from > today`, `quitarTextos(venceSiQuita, sinEmpezar)` cambia su texto, y `usadaTexto` dice «Quitaste su pausa antes de que empezara.» con `quitada` (C3, C10);
  - **lo que queda para la 26:** anotado en el avance (los `USES_DAY` y `usedThatDay` de `clase.ts` y `movimientos.ts` del 2c, el boleto con «Después: …», el pie del boleto de H3).
  Los arreglos los hace el agente que implementó, hasta que la revisión pase.

- [ ] **Step 3: Anotar el avance.** En «Avance de la ejecución» de este plan, la tabla suma las tareas 18 a 25 con sus commits y lo que haya cambiado respecto al texto (con lo de «Cambios al acuerdo»). Commit:

```bash
git add docs/superpowers/plans/2026-12-01-reservas-2d-mis-clases.md
git commit -m "Plan del 2d: el servidor de las pantallas está listo (tareas 18 a 25)"
```

- [ ] **Step 4: Avisar al usuario.** El servidor de lo que piden los dibujos del 2d está listo y revisado (una pausa por paquete, quitar la pausa, paquetes en fila, el ajuste del Ilimitado, cambiar de clase con el lugar ganado, los sellos con su clase y los textos). Las tareas 26 en adelante esperan a que las pantallas del 2c (16 a 27) estén unidas a `reservas-2`: decirle si ya lo están y, si sí, que el siguiente paso es `git merge reservas-2` y la 26. No se une a `reservas-2` sin su OK.

---

#### Cambios al acuerdo (fragmento B)

1. **`usesDay`, `HOLDING` y `USES_DAY` viven en `decide.ts`** (como dice el acuerdo), pero `HOLDING` y `USES_DAY` estaban en `core.ts`: se mudan y `core.ts` los vuelve a exportar (`decide.ts` no puede importar de `core.ts`: sería un ciclo). Nadie cambia sus importaciones.
2. **`availablePackage`** también recibe el ajuste (`Pick<BookingRules, 'ilimitadoPorDia' | 'ilimitadoTardeGastaDia'>`); `paqueteDeHoy` de `escribenos.ts` amplía su tipo.
3. **`clase.ts` ya está en `reservas-2`** (el servidor del 2c se unió): su `usedThatDay` se arregla en la 21. Lo que queda para la 26 es lo del 2c de pantallas: el `USES_DAY` directo de `clase.ts` (~línea 274, la frase de «canceladas tarde») y el de `movimientos.ts` (~línea 174).
4. **`CambiarClaseResult` hecho** suma `bookingId` además de `ganado`: «Te pasamos al 5; puedes elegir otro» necesita la reserva nueva para cambiar de lugar ahí mismo.
5. **`Cambio` suma `fuera: Record<string, string>`** (fecha → texto) y hay una función pura nueva, `fueraDelPaquete(packages, date, usedThatDay, rules, today)`, en `decide.ts`. **Con la regla nueva del usuario (2026-12-04) `fitsSamePackage` se quita:** la clase nueva se toma de cualquiera de sus paquetes. `fila.ts` suma `paquetesAlSoltar` y `move.ts` el tipo `MoveResult` (`BookResult` con `paquete: 'mismo' | 'siguiente' | 'otro'`), que `CambiarClaseResult` `hecho` repite. Los textos de «fuera del paquete» están en la tabla de la tarea 22; el del Ilimitado con el tope usado cambia también en `moveBooking` (y en tres pruebas de `booking-move.test.ts`).
6. **`cancelDialog(kind, ilimitado, tardeGasta, cancelarHoras, date, today)`**: suma `cancelarHoras` (el «6» del dibujo es un ajuste) y `date`/`today` («tu clase de hoy» puede ser «de mañana» con una clase temprano). El resultado suma `icono: 'boleto' | 'cal' | 'reloj'` (cada renglón lleva el suyo en el dibujo). El `kind` es `'a_tiempo' | 'tarde'` (antes `Exclude<CancelKind, 'ya_empezo'>`, que es lo mismo).
7. **`pausaTextos(p: Pausa, today: string)`** devuelve `{ estado: string | null; texto: string }`; `today` hace falta para la pausa aceptada que todavía no empieza («Pausa aceptada», revisión C3). **`quitarTextos(venceSiQuita, sinEmpezar)`** devuelve también título, botones, «Quitando la pausa…» y el error de H6; con `sinEmpezar` su texto es «Tu paquete vuelve a vencer el…». **`filaTexto(name)`** devuelve `{ titulo, detalle }` (el boleto de Paquetes usa solo `titulo`, decisión 7) y antepone «Paquete» a un nombre que empieza con número («12 clases» → «Paquete 12 clases»). **`caminoFaltaTexto(faltan, siguiente, ultima)`** suma `ultima` para cuando ya logró todas.
8. **Textos de más** (H5, H10, H14, H17, en el mismo archivo): `RETIRADA_TOAST`, `cambioLlenaTexto`, `cambioErrorTexto`, `porVencerTexto`, `topePausaTexto`, `vencePausaTexto`, `diasPausaTexto`, `venceriaTexto`, `regresanTexto` y `selloTexto` (tarea 23). `celebracionTexto` recibe también `clase` (para el año de «desde»).
9. **`metasDe(tomadas, metas, lista = [])`**: la clase de cada meta sale de la lista que ya lee `loadCamino`; el tipo compartido es `ClaseDeMeta` en `camino.ts`, que usa también `Celebracion`.
10. **`MiPaquete.porVencer`** es null también si tiene otro en fila detrás (como los avisos `paqueteVence`). `pausaUsada`, `enFila` y `puedeCongelar` los deja la tarea 19 o 20; la 24 no los toca.
11. **Textos nuevos de la corrección del 2026-12-04:** `pausaAceptadaTexto(from, to)` (C3), `usadaTexto({ from, to, quitada })` (C10) y `cambioPaqueteTexto(paquete)`, que `cambioToast(c, today, paquete)` suma al aviso de «listo» (regla nueva de cambiar de clase).
12. **Arreglos de la revisión de la tarea 24 (2026-12-04):** `regresanTexto(regresan, today)` dice «de hoy» y une con «y del» («Tus clases de hoy y del miércoles 2 regresan…»), como el dibujo, y cuenta clases, no días (la tarea 16 le pasa `today`); `cambioToast` dice «el jueves 3», como el dibujo (antes «el jue 3 dic»; la prueba de la tarea 11 quedó con la forma vieja en su texto); `MiPaquete.porVencer` es null también si al paquete ya no le quedan clases (como `sendExpiryNotices`, regla 13).

#### Dudas (fragmento B)

Todas decididas el 2026-12-04 con la recomendación de la revisión.

1. **«Mientras lo pensabas…» con Ilimitado:** el dibujo solo trae el de paquete de clases. **Decidida:** con Ilimitado, la pantalla enseña la ventana de tarde de siempre (`cancelDialog('tarde', true, …)`) sin el renglón de `CANCEL_YA_TARDE` (tarea 13), y Fable lo mira en la fidelidad de la tarea 17.
2. **Exactamente en la última meta** (100 de 100), `caminoFaltaTexto` dice «Más de 100 clases. ¡Qué constancia!», como el prototipo (que no distingue 100 de 101). **Decidida: como el prototipo.**
3. **El año en la meta:** el dibujo lo pone solo en la de 100 («desde el 20 de agosto de 2025»). Aquí va en cualquiera cuando «desde» es de otro año que la clase con la que llegó; sin clase (el pase de lista la quitó), sin año. **Decidida: como está.**
4. **«Vence el…» del paquete** («Vence el 30 dic» / «Vence el miércoles 2» en el dibujo de Mis clases) no quedó como función: el dibujo cambia de forma según cuánto falta y lo resuelve la pantalla (tarea 12) con `dayMonth` y `porVencer`. **Decidida: como está.**
5. **Postgres real para H10 y la regla nueva:** no se agrega prueba nueva (razón en la tarea 22, paso 8). **Decidida: de acuerdo;** si el revisor la pide, va en `tests/pg/mis-clases.pg.test.ts`.

### Task 26: H3, «Congelar» vive en Mis clases: el boleto de Paquetes, el botón apagado de la pausa y el día que gasta el Ilimitado — **después de unir el 2c**

**Antes de empezar, confirmar que estos nombres siguen así tras la unión** (se escribió contra `.worktrees\r-2c` del 2026-12-04, `48da558`). Si alguno cambió, corregir esta tarea antes de tocar código y decírselo al usuario:

```powershell
git merge reservas-2
Select-String -Path src/lib/alumna/tu-paquete.ts -Pattern "const CONGELAR|const QUITAR|const SOLICITUD|export function tuPaquete\(|export async function loadTuPaquete|kind: 'uno'"
Select-String -Path src/components/alumna/paquetes/boleto.tsx -Pattern "const ICONO|v.copo|v.aviso"
Select-String -Path src/lib/alumna/clase.ts -Pattern "QUITAR_PAUSA|usedThatDay\(|USES_DAY"
Select-String -Path src/lib/alumna/movimientos.ts -Pattern "USES_DAY"
Select-String -Path tests/alumna-tu-paquete.test.ts,tests/alumna-clase.test.ts -Pattern "const pkg ="
Select-String -Path tests/e2e/paquetes.alumna.ts -Pattern "Congelar"
```

Se espera: `CONGELAR`, `QUITAR` (`/paquetes?quitar=pausa`) y `SOLICITUD` en `tu-paquete.ts`; `ICONO` con `congelar`, `quitar` y `solicitud` en `boleto.tsx`; `QUITAR_PAUSA` con `/paquetes?quitar=pausa` y una llamada `usedThatDay(db, studentId, cls.localDate)` y un `inArray(booking.status, USES_DAY)` en `clase.ts`; un `USES_DAY` en `movimientos.ts`.

**Files:**
- Modify: `src/lib/alumna/tu-paquete.ts`
- Modify: `src/components/alumna/paquetes/boleto.tsx`
- Modify: `src/lib/alumna/clase.ts`
- Modify (solo un comentario): `src/lib/alumna/movimientos.ts`
- Test: `tests/alumna-tu-paquete.test.ts`, `tests/alumna-clase.test.ts`, `tests/e2e/paquetes.alumna.ts`

**Modelo:** Opus en high, con comprobación visual (los textos y las reglas ya están decididos; la lógica nueva es filtrar la fila). Revisión aparte con Opus en high, junto con la 27 y la 28.

Qué cambia (decisiones 6, 7 y 8 del usuario, 2026-12-04):

- El pie del boleto se queda **solo con «Ver movimientos»**. Sin «Congelar», «Quitar la pausa» ni «Ver mi solicitud».
- El boleto dice **el estado en palabras**, en un renglón que se toca y lleva a `/mis-clases`: «En pausa · sigue el 6 dic» o «En revisión». Una pausa aceptada que todavía no empieza (decidido por el usuario el 2026-12-04, revisión C3): «Pausa aceptada» y, en un segundo renglón, la misma frase de Mis clases, «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.» (`pausaAceptadaTexto`, tarea 24); ya no «En pausa desde el 8 dic». Con el estado en su renglón, en pausa el `sub` vuelve a la fecha de siempre («de 8 · vence 30 dic»: `expiresOn` ya trae los días de la pausa) y el copo sale del `sub` para ir en ese renglón; el número sigue apagado.
- La solicitud en revisión ya no lleva el aviso de abajo («Pediste congelarlo…»): lo dice «En revisión» y Mis clases.
- **Con uno en fila** (`enFila`): el boleto enseña el que está usando (caso «uno»), y un renglón «Después: Paquete 12 clases» (`filaTexto`), **sin** la frase «Empieza cuando…». El de la fila no cuenta para «varios» ni para «empieza otro día».
- El botón apagado de Elegir lugar en pausa («Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.») lleva a `/mis-clases?quitar=pausa`, con la etiqueta «Quitar la pausa». El 2d no dibujó ese botón; la frase dice «Quítala», así que la etiqueta se queda y la dirección abre la ventana de H6 en Mis clases (tarea 12).
- `clase.ts`: `usedThatDay` con la firma nueva (tarea 21) y, para las horas de la frase del Ilimitado, los estados de `usesDay(rules)` en lugar de `USES_DAY`: con el ajuste apagado, una cancelada tarde no gasta el día y no se nombra.
- `movimientos.ts` **no cambia**: su `USES_DAY` decide el día en que se acabó un paquete **de clases** (`terminadaDe` exige `classes !== null`), y ahí una cancelada tarde siempre gasta una clase. Solo se deja dicho en un comentario.

- [ ] **Step 1: Las pruebas del boleto, con lo nuevo**

En `tests/alumna-tu-paquete.test.ts`:

1. El ayudante `pkg` suma los dos campos de `PackageView` (tarea 18):

```ts
const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-15', expiresOn: '2026-12-30', balance: 7, pauses: [], followsId: null, validityDays: 45, ...o });
```

2. `vista` recibe los nombres (para «Después:»):

```ts
const vista = (pkgs: PackageView[], pz: [string, Pausa][] = [], nombres: [string, string][] = []) => tuPaqueteVista(tuPaquete(pkgs, new Map(pz), HOY, rules, new Map(nombres)), HOY);
```

3. Reemplazar estas pruebas del bloque `describe('tu paquete en el boleto', …)` (las demás se quedan como están):

```ts
  it('le quedan 7 de 8', () => {
    const v = vista([pkg({})]);
    expect(v).toMatchObject({ big: 7, unidad: 'clases', titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, aviso: null, estado: null, despues: null, resumen: 'Te quedan 7 de 8 · vence 30 dic' });
    expect(v.aria).toBe('Tu paquete: 7 clases te quedan, de 8 · vence 30 dic');
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([['Ver movimientos', '/paquetes?ver=movimientos']]);
  });

  it('en pausa: el estado en palabras lleva a Mis clases; el número apagado y solo «Ver movimientos» (H3)', () => {
    const v = vista([enPausa('2026-11-28', '2026-12-15')]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases, en pausa', sub: 'de 8 · vence 30 dic', copo: false, apagado: true, resumen: 'En pausa · sigue el 16 dic' });
    expect(v.estado).toEqual({ texto: 'En pausa · sigue el 16 dic', detalle: null, href: '/mis-clases' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('Ilimitado en pausa: el lector de pantalla dice «en pausa»', () => {
    expect(vista([enPausa('2026-11-28', '2026-12-15', { classes: null, balance: 0 })]).aria).toBe('Tu paquete: ilimitado, en pausa, vence 30 dic');
  });

  it('la pausa que termina hoy todavía es pausa; sigue mañana', () => {
    const v = vista([enPausa('2026-11-25', HOY)]);
    expect(v.titulo).toBe('clases, en pausa');
    expect(v.estado?.texto).toBe('En pausa · sigue el 1 dic');
  });

  it('una pausa que ya pasó no cuenta; con dos, la que corre', () => {
    expect(vista([enPausa('2026-11-20', '2026-11-25')])).toMatchObject({ titulo: 'clases te quedan', estado: null, apagado: false });
    expect(vista([pkg({ pauses: [{ from: '2026-12-20', to: '2026-12-22' }, { from: '2026-11-28', to: '2026-12-02' }] })]).estado?.texto).toBe('En pausa · sigue el 3 dic');
  });

  it('una pausa aceptada que todavía no empieza: el boleto igual y «Pausa aceptada» con sus fechas, como Mis clases (revisión C3)', () => {
    const v = vista([enPausa('2026-12-08', '2026-12-15')]);
    expect(v).toMatchObject({ titulo: 'clases te quedan', apagado: false });
    expect(v.estado).toEqual({ texto: 'Pausa aceptada', detalle: 'Del 8 al 15 de diciembre. Esos días no corren y no podrás reservar.', href: '/mis-clases' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('con una solicitud en revisión: «En revisión», sin aviso abajo y solo «Ver movimientos»', () => {
    const v = vista([pkg({})], [['p1', revision('2026-12-08', '2026-12-15')]]);
    expect(v).toMatchObject({ aviso: null, estado: { texto: 'En revisión', detalle: null, href: '/mis-clases' } });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('«No se pudo» y «ya la usó» no cambian el boleto', () => {
    const no: Pausa = { estado: 'no', requestId: 'r', from: '2026-12-08', to: '2026-12-15', nota: null };
    const usada: Pausa = { estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false };
    for (const p of [no, usada]) {
      const v = vista([pkg({})], [['p1', p]]);
      expect(v).toMatchObject({ titulo: 'clases te quedan', aviso: null, estado: null, copo: false });
      expect(ids(v)).toEqual(['movimientos']);
    }
  });

  it('dos paquetes a la vez (sin fila): la suma, uno por renglón y solo «Ver movimientos»', () => {
    const v = vista([pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' }), pkg({ balance: 2, expiresOn: '2026-12-12' })]);
    expect(v).toMatchObject({ big: 14, titulo: 'clases te quedan', sub: 'en 2 paquetes', nota: 'Se usan primero las que vencen antes.', resumen: 'Te quedan 14 en 2 paquetes' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('con uno en fila: el que usa, y «Después: …» sin la frase (decisión 7)', () => {
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-31', expiresOn: '2027-02-14', followsId: 'p1' });
    const v = vista([pkg({}), fila], [], [['p2', 'Paquete 12 clases']]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', renglones: [], despues: 'Después: Paquete 12 clases', aviso: null });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('el de la fila que ya empezó (el de adelante se acabó) es el que usa', () => {
    const usado = pkg({ balance: 0 });
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-29', followsId: 'p1' });
    expect(vista([usado, fila], [], [['p2', 'Paquete 12 clases']])).toMatchObject({ big: 12, sub: 'de 12 · vence 29 ene', despues: null });
  });
```

Y quitar la prueba `'en pausa y con otra solicitud en revisión del mismo paquete: …'` (con H1 ya no puede pedir otra en ese paquete: lo cubre la tarea 19).

4. En el bloque `describe('tu paquete, desde la base', …)`, reemplazar las dos últimas pruebas por:

```ts
  it('la pausa que pide, que le aceptan y en la que entra', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    const [{ id: packageId }] = await loadPackages(db, sofia);
    const r = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: '2026-12-08', toDate: '2026-12-15', reason: 'viaje' }, at(HOY, '09:00'));
    const pedida = (await loadTuPaquete(db, sofia, at(HOY, '10:00'))).vista;
    expect(pedida).toMatchObject({ aviso: null, estado: { texto: 'En revisión', href: '/mis-clases' } });
    expect(pedida.pie.map((a) => a.id)).toEqual(['movimientos']);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at(HOY, '11:00'));
    const aceptada = (await loadTuPaquete(db, sofia, at(HOY, '12:00'))).vista;
    // Aceptada y sin empezar: el boleto igual (ya con los 8 días de la pausa en la fecha).
    expect(aceptada).toMatchObject({ titulo: 'clases te quedan', sub: 'de 12 · vence 7 ene', estado: { texto: 'Pausa aceptada', detalle: 'Del 8 al 15 de diciembre. Esos días no corren y no podrás reservar.' } });
    expect((await loadTuPaquete(db, sofia, at('2026-12-10', '09:00'))).vista).toMatchObject({ titulo: 'clases, en pausa', apagado: true, estado: { texto: 'En pausa · sigue el 16 dic' } });
    expect((await loadTuPaquete(db, sofia, at('2026-12-16', '09:00'))).vista).toMatchObject({ titulo: 'clases te quedan', estado: null });
  });

  it('un segundo paquete espera en fila: el boleto enseña el primero y «Después: …»', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:30'));
    const { t, vista: v } = await loadTuPaquete(db, sofia, at(HOY, '10:00'));
    expect(t.kind).toBe('uno');
    expect(v.big).toBe(12);
    expect(v.despues).toMatch(/^Después: \S/);
    expect(v.renglones).toEqual([]);
  });
```

5. En `tests/alumna-clase.test.ts`, el ayudante `pkg` suma `followsId: null, validityDays: 45` (igual que arriba) y el renglón `'ese día está en pausa'` espera la dirección nueva:

```ts
    ['ese día está en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], {}, [], 'pausa', 'Ese día tu paquete está en pausa.', false, 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.', { label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa' }],
```

6. Los demás ayudantes `pkg` del 2c que arman un `PackageView` (`tests/alumna-espera.test.ts`, `tests/alumna-saldo.test.ts` y los que encuentre `tsc`) suman `followsId: null, validityDays: 45` igual. Si la tarea 18 ya los ajustó en `reservas-2d`, la unión los trae: solo quedan los del 2c.

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `P test tests/alumna-tu-paquete.test.ts tests/alumna-clase.test.ts`
Expected: FAIL (`estado` y `despues` no existen; el pie trae `congelar`; `QUITAR_PAUSA` dice `/paquetes?quitar=pausa`).

- [ ] **Step 3: `tu-paquete.ts`**

Cambios exactos:

1. Imports: sumar `enFila` y el nombre de los paquetes, y `filaTexto`:

```ts
import { inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { enFila } from '@/lib/booking/fila';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, dayMonth, daysBetween, studioDate } from '@/lib/booking/time';
import { loadPausas, type Pausa } from './congelar';
import { MESES, weekdayDateLabel } from './fechas';
import { filaTexto, pausaAceptadaTexto } from './mis-clases-textos';
```

2. Al comentario de arriba se le suma un renglón: ` * - los paquetes en fila (`enFila`, H2) no se pintan: el boleto enseña el que usa y «Después: …» (decisión 7, 2026-12-04).`

3. El tipo y la función:

```ts
type Uno = { quedan: number | null; de: number | null; empieza: string; vence: string; venceEnDias: number | null };
export type TuPaquete =
  | { kind: 'sin' }
  | { kind: 'terminado' }
  | (Uno & {
      kind: 'uno';
      pausa: { from: string; to: string; ya: boolean } | null;
      revision: { from: string; to: string } | null;
      /** El nombre del primero que espera en fila, o null. */
      despues: string | null;
    })
  | { kind: 'varios'; quedan: number; ilimitado: boolean; paquetes: Pick<Uno, 'quedan' | 'de' | 'vence'>[] };

export function tuPaquete(pkgs: PackageView[], pausas: Map<string, Pausa>, today: string, rules: Pick<BookingRules, 'venceAvisoDias'>, nombres: Map<string, string> = new Map()): TuPaquete {
  if (pkgs.length === 0) return { kind: 'sin' };
  const conClases = (p: PackageView) => p.expiresOn >= today && (p.classes === null || p.balance > 0);
  const fila = pkgs.filter((p) => enFila(p, today) && conClases(p)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const vivos = pkgs.filter((p) => conClases(p) && !enFila(p, today)).sort(porVencer);
  if (vivos.length === 0) return { kind: 'terminado' };
  const quedan = (p: PackageView) => (p.classes === null ? null : p.balance);
  if (vivos.length > 1) {
    return {
      kind: 'varios',
      quedan: vivos.reduce((n, p) => n + (p.classes === null ? 0 : p.balance), 0),
      ilimitado: vivos.some((p) => p.classes === null),
      paquetes: vivos.map((p) => ({ quedan: quedan(p), de: p.classes, vence: p.expiresOn })),
    };
  }
  const p = vivos[0];
  const pz = pausas.get(p.id);
  const enPausa = p.pauses.filter((x) => x.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
  const dias = daysBetween(today, p.expiresOn);
  return {
    kind: 'uno',
    quedan: quedan(p),
    de: p.classes,
    empieza: p.startsOn,
    vence: p.expiresOn,
    venceEnDias: p.startsOn <= today && dias <= rules.venceAvisoDias ? dias : null,
    pausa: enPausa ? { from: enPausa.from, to: enPausa.to, ya: enPausa.from <= today } : null,
    revision: pz?.estado === 'revision' ? { from: pz.from, to: pz.to } : null,
    despues: fila[0] ? (nombres.get(fila[0].id) ?? null) : null,
  };
}
```

4. La vista: `PieAccion` se queda solo con «Ver movimientos» y se suman `estado` y `despues`:

```ts
export type PieAccion = { id: 'movimientos'; label: string; href: string };
export type TuPaqueteVista = {
  /** El número del talón; null = ∞. */
  big: number | null;
  /** Abajo del número: «clases», «clase» o «sin límite». */
  unidad: string;
  titulo: string;
  sub: string;
  /** Lo que va en tierra después de `sub` («vence en 5 días»). */
  acento: string | null;
  /** El copo junto a `sub`. Desde H3 el copo va en el renglón del estado: siempre false; se queda por el 2c. */
  copo: boolean;
  /** El número apagado (en pausa). */
  apagado: boolean;
  /** Con varios paquetes: uno por renglón. */
  renglones: { titulo: string; sub: string }[];
  nota: string | null;
  /** Abajo del boleto: el paquete que empieza otro día. */
  aviso: { icono: 'copo' | 'cal'; texto: string } | null;
  /**
   * H3: el estado de la pausa en palabras; al tocarlo lleva a Mis clases. `detalle`: un segundo renglón, solo en la pausa
   * aceptada que todavía no empieza («Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.», revisión C3).
   */
  estado: { texto: string; detalle: string | null; href: '/mis-clases' } | null;
  /** Decisión 7: «Después: Paquete 12 clases», sin la frase. */
  despues: string | null;
  /** Solo «Ver movimientos» (H3). Vacío sin paquete. */
  pie: PieAccion[];
  /** Abajo del título de «Ver movimientos»: «Te quedan 7 de 8 · vence 30 dic». */
  resumen: string;
  /** Lo que dice el lector de pantalla del boleto. */
  aria: string;
};

const MOV: PieAccion = { id: 'movimientos', label: 'Ver movimientos', href: '/paquetes?ver=movimientos' };
```

Borrar `CONGELAR`, `QUITAR` y `SOLICITUD`. `vacia` suma los dos campos:

```ts
const vacia: Pick<TuPaqueteVista, 'acento' | 'copo' | 'apagado' | 'renglones' | 'nota' | 'aviso' | 'estado' | 'despues'> = { acento: null, copo: false, apagado: false, renglones: [], nota: null, aviso: null, estado: null, despues: null };
```

5. En `tuPaqueteVista`: el caso `'varios'` cambia `pie: [MOV, CONGELAR]` por `pie: [MOV]`. El caso `'uno'` queda así (los otros casos no cambian):

```ts
    case 'uno': {
      const big = t.quedan;
      const unidad = big === null ? 'sin límite' : clases(big);
      // Decisión 7: solo el título, sin la frase «Empieza cuando…» (`filaTexto` da `{ titulo, detalle }`, tarea 24).
      const despues = t.despues ? filaTexto(t.despues).titulo : null;
      if (t.empieza > today) {
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: big === null ? 'Paquete ilimitado' : `${clases(big)} te ${big === 1 ? 'espera' : 'esperan'}`,
          sub: `Empieza el ${dayMonth(t.empieza)}`,
          aviso: { icono: 'cal', texto: `Empieza el ${weekdayDateLabel(t.empieza)}. Ya puedes apartar clases de ese día en adelante.` },
          despues,
          pie: [MOV],
          resumen: `Empieza el ${dayMonth(t.empieza)} · vence ${dayMonth(t.vence)}`,
        });
      }
      // Por vencer: la fecha cambia por el acento en tierra («de 8 · » + «vence en 5 días», como el diseño).
      const acento = t.venceEnDias === null || t.pausa?.ya ? null : venceEn(t.venceEnDias);
      const fecha = acento ? '' : `vence ${dayMonth(t.vence)}`;
      const sub = big === null ? fecha : `de ${t.de} · ${fecha}`;
      if (t.pausa?.ya) {
        // Una sola fecha en todos lados: el día en que vuelve a reservar, el siguiente al último de la pausa (decisión 6).
        const sigue = dayMonth(addDays(t.pausa.to, 1));
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: big === null ? 'Ilimitado, en pausa' : `${clases(big)}, en pausa`,
          sub,
          apagado: true,
          estado: { texto: `En pausa · sigue el ${sigue}`, detalle: null, href: '/mis-clases' },
          despues,
          pie: [MOV],
          resumen: `En pausa · sigue el ${sigue}`,
        });
      }
      // Una pausa aceptada que todavía no empieza: el mismo texto que Mis clases (revisión C3).
      const estado = t.pausa
        ? { texto: 'Pausa aceptada', detalle: pausaAceptadaTexto(t.pausa.from, t.pausa.to), href: '/mis-clases' as const }
        : t.revision
          ? { texto: 'En revisión', detalle: null, href: '/mis-clases' as const }
          : null;
      return armar({
        ...vacia,
        big,
        unidad,
        titulo: big === null ? 'Paquete ilimitado' : `${clases(big)} te ${big === 1 ? 'queda' : 'quedan'}`,
        sub,
        acento,
        estado,
        despues,
        pie: [MOV],
        resumen: big === null ? `Ilimitado · vence ${dayMonth(t.vence)}` : `Te quedan ${big} de ${t.de} · vence ${dayMonth(t.vence)}`,
      });
    }
```

`rangoLargo` se queda (lo usa su prueba y lo puede usar Congelar); si al final nadie lo importa fuera de la prueba, `P lint` no se queja de un export.

6. `loadTuPaquete` lee los nombres de los que esperan en fila:

```ts
/** Tu paquete de hoy, con sus textos. */
export async function loadTuPaquete(db: DbOrTx, studentId: string, now: Date): Promise<{ t: TuPaquete; vista: TuPaqueteVista; rules: BookingRules }> {
  const today = studioDate(now);
  const [pkgs, pausas, rules] = await Promise.all([loadPackages(db, studentId), loadPausas(db, studentId, now), getBookingRules(db)]);
  const enEspera = pkgs.filter((p) => enFila(p, today)).map((p) => p.id);
  const nombres = new Map(
    enEspera.length === 0 ? [] : (await db.select({ id: studentPackage.id, name: studentPackage.name }).from(studentPackage).where(inArray(studentPackage.id, enEspera))).map((r) => [r.id, r.name] as const),
  );
  const t = tuPaquete(pkgs, pausas, today, rules, nombres);
  return { t, vista: tuPaqueteVista(t, today), rules };
}
```

- [ ] **Step 4: `boleto.tsx`: solo «Ver movimientos», el estado y «Después:»**

Cambios exactos:

1. Imports y el ícono del pie:

```tsx
import { CalendarDays, ChevronRight, Layers, List, Snowflake } from 'lucide-react';
```

y borrar la constante `ICONO` (el pie ya es uno solo).

2. En el renglón del `sub`, el copo sale (queda solo el texto y el acento):

```tsx
            <span className="flex flex-wrap items-center gap-[5px] text-sm text-(--a-txt2)">
              {v.sub}
              {v.acento ? <b className="font-medium text-em">{v.acento}</b> : null}
            </span>
```

3. Entre el bloque de `renglones` y el pie, el estado y «Después:»:

```tsx
        {v.estado ? (
          <Link
            href={v.estado.href}
            className="flex min-h-12 items-center gap-2 border-t border-(--a-hair) px-5 text-sm font-medium outline-none hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
          >
            <Snowflake aria-hidden className="size-4 shrink-0 text-(--a-copo)" strokeWidth={1.7} />
            <span className="flex flex-1 flex-col py-2">
              {v.estado.texto}
              {v.estado.detalle ? <span className="text-xs font-normal text-ink/65">{v.estado.detalle}</span> : null}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
          </Link>
        ) : null}
        {v.despues ? (
          <p className="flex items-center gap-2 border-t border-(--a-hair) px-5 py-3 text-sm">
            <Layers aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
            <b className="font-medium">{v.despues}</b>
          </p>
        ) : null}
```

4. El pie, con un solo ícono:

```tsx
        {v.pie.length > 0 ? (
          <div className="flex border-t border-(--a-hair)">
            {v.pie.map((a) => (
              <Link key={a.id} href={a.href} className="flex min-h-12 flex-1 items-center justify-center gap-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink not-first:border-l not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background">
                <List aria-hidden className="size-4" strokeWidth={1.7} />
                {a.label}
              </Link>
            ))}
          </div>
        ) : null}
```

5. El aviso de abajo ya solo es el del calendario:

```tsx
      {v.aviso ? (
        <ANotice icon={v.aviso.icono === 'copo' ? Snowflake : CalendarDays} className="-mt-1">
          {v.aviso.texto}
        </ANotice>
      ) : null}
```

(se queda igual; `Snowflake` lo cambia la tarea 28).

- [ ] **Step 5: `clase.ts`: el botón apagado y el día del Ilimitado**

1. La constante:

```ts
/** H3 (2026-12-04): «Quitar la pausa» vive en Mis clases; esta dirección abre ahí su ventana (tarea 12). */
const QUITAR_PAUSA: CreditAccion = { label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa' };
```

2. Imports: `USES_DAY` sale de `@/lib/booking/core` y entra `usesDay` de `@/lib/booking/decide`:

```ts
import { HOLDING, loadPackages, reformerUse, takenReformers, usedThatDay } from '@/lib/booking/core';
```

y en el import de `@/lib/booking/decide` se suma `usesDay` (junto a lo que ya traiga: `coversDate`, `pickPackage`, …).

3. En `loadClase`:

```ts
  const used = await usedThatDay(db, studentId, cls.localDate, rules);
  let credit = creditFor(pkgs, cls.localDate, used, rules, today);
  if (credit.kind === 'sin' && credit.reason === 'ilimitado_dia') {
    // Las horas de sus clases de ese día con un Ilimitado, las mismas que cuenta el tope (`usedThatDay` con
    // `usesDay(rules)`: en pie y, si el ajuste está encendido, canceladas tarde), para la frase (lectura 27, H9).
    const ilimitados = pkgs.filter((p) => p.classes === null).map((p) => p.id);
    const rows = await db
      .select({ startsAt: classSession.startsAt, status: booking.status })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, studentId), eq(classSession.localDate, cls.localDate), inArray(booking.status, usesDay(rules)), inArray(booking.packageId, ilimitados)));
    const horas = (enPie: boolean) => rows.filter((r) => HOLDING.includes(r.status) === enPie).map((r) => studioTime(r.startsAt));
    credit = creditFor(pkgs, cls.localDate, used, rules, today, { mismoDia: horas(true), canceladasTarde: horas(false) });
  }
```

Si `rules` en `loadClase` no es el `BookingRules` completo (debería: sale de `getBookingRules`), pasar `{ ilimitadoTardeGastaDia: rules.ilimitadoTardeGastaDia }`.

4. `src/lib/alumna/movimientos.ts`, encima de la línea de `USES_DAY` en `cierreDe`:

```ts
    // `USES_DAY` y no `usesDay(rules)`: aquí solo hay paquetes de clases (`terminadaDe`), y en ellos una cancelada
    // tarde siempre gasta su clase. El ajuste del Ilimitado (H9) no aplica.
```

- [ ] **Step 6: Lo que `tsc` encuentre de la firma nueva**

Run: `P exec tsc --noEmit`
Expected: sin errores. Si queda alguna llamada `usedThatDay(db, x, fecha)` sin `rules` en archivos del 2c (la unión pudo traer otra), se le pasa las reglas que ya tenga a la mano esa función (`rules` de `getBookingRules`), como en el paso 5. Ningún archivo del 2c fuera de `movimientos.ts` debe quedar con `USES_DAY`:

Run: `Select-String -Path src/lib/alumna/*.ts -Pattern "USES_DAY"`
Expected: solo `movimientos.ts`.

- [ ] **Step 7: La prueba de navegador de Paquetes**

En `tests/e2e/paquetes.alumna.ts`, la prueba `'su paquete en el boleto, con «Ver movimientos» y «Congelar», …'` cambia su nombre y su renglón de «Congelar»:

```ts
  test('su paquete en el boleto, con «Ver movimientos» (sin «Congelar»: vive en Mis clases), y lo que vende el estudio sin comprar', async ({ page }) => {
```

```ts
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveAttribute('href', '/paquetes?ver=movimientos');
    await expect(tu.getByRole('link', { name: 'Congelar' })).toHaveCount(0);
```

(Se corre con las demás de navegador en la tarea 17; avisar al usuario antes.)

- [ ] **Step 8: Correr y commit**

Run: `P test tests/alumna-tu-paquete.test.ts tests/alumna-clase.test.ts tests/alumna-espera.test.ts tests/alumna-saldo.test.ts`
Expected: PASS.

Run: `P test`, `P exec tsc --noEmit`, `P lint`
Expected: todo en verde.

```powershell
git add src/lib/alumna/tu-paquete.ts src/components/alumna/paquetes/boleto.tsx src/lib/alumna/clase.ts src/lib/alumna/movimientos.ts tests/alumna-tu-paquete.test.ts tests/alumna-clase.test.ts tests/alumna-espera.test.ts tests/alumna-saldo.test.ts tests/e2e/paquetes.alumna.ts
git commit -m "Alumnas: «Congelar» vive en Mis clases (H3): el boleto de Paquetes se queda con «Ver movimientos» y dice el estado de la pausa en palabras, que lleva a Mis clases; con uno en fila, el que usa y «Después: …»; «Quitar la pausa» de Elegir lugar abre su ventana en Mis clases; el Ilimitado cuenta el día con el ajuste nuevo"
```

---

### Task 27: H15, los errores con aire (16 px arriba y abajo)

**Files:**
- Modify: `src/components/alumna/button-error.tsx`, `src/components/alumna/field.tsx` (`AFieldError` acepta `className`)
- Modify: `tests/e2e/alumna-helpers.ts` (el ayudante que mide)
- Create: `tests/e2e/errores.alumna.ts`

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px.

**Qué se encontró (2026-12-04):** la app **no** trae la regla vieja del prototipo (`.btn.falla+.campo-m{margin-top:-6px}`): no hay `margin-top` negativo en ningún error. El aviso de un botón que falló (`AButtonError` y `ASinInternet`, sobre `AFieldError`) queda a **8 px** porque todos sus padres son `flex flex-col gap-2`: `email-step.tsx` (dos), `code-step.tsx` (dos), `conocete-step.tsx` (dos), `in-app-step.tsx`, `profile-step.tsx`, `reservar/lugar-panel.tsx` y `sign-out-button.tsx`; el 2c unido no suma usos nuevos. Buscar otra vez después de la unión:

```powershell
Select-String -Path src/**/*.tsx -Pattern "<AButtonError|<ASinInternet" | Select-Object Path, LineNumber
```

**Por qué el arreglo vive en `AButtonError` y no en cada padre:** en un contenedor flex el margen se suma al `gap`, así que no hay forma de dar 16 px «sin importar el gap»: el arreglo suma `my-2` (8 px) a los 8 del `gap-2` que comparten todos. Un solo lugar, y la prueba de navegador mide la distancia real: si mañana alguien lo pone en un padre con otro `gap`, la prueba lo dice. `AFieldError` (el error de un campo, pegado a su casilla) solo gana un `className` opcional: los campos no lo pasan y se quedan igual.

- [ ] **Step 1: El ayudante que mide**

Al final de `tests/e2e/alumna-helpers.ts`:

```ts
/**
 * H15: el aire entre el aviso de un botón que falló y los botones de junto (como `mide-errores.cjs` del diseño).
 * `arriba`: del botón de antes al aviso; `abajo`: del aviso al botón de después. null si junto no hay botón.
 */
export async function aireDelError(error: Locator): Promise<{ arriba: number | null; abajo: number | null }> {
  return error.evaluate((e) => {
    const caja = (x: Element) => x.getBoundingClientRect();
    const esBoton = (x: Element | null): x is Element => !!x && x.matches('button, a') && caja(x).height > 0;
    const c = caja(e);
    const antes = e.previousElementSibling;
    const despues = e.nextElementSibling;
    return {
      arriba: esBoton(antes) ? Math.round(c.top - caja(antes).bottom) : null,
      abajo: esBoton(despues) ? Math.round(caja(despues).top - c.bottom) : null,
    };
  });
}
```

y en su primer import sumar `type Locator`:

```ts
import { expect, type Locator, type Page } from '@playwright/test';
```

- [ ] **Step 2: La prueba que falla**

Create `tests/e2e/errores.alumna.ts`:

```ts
import { expect, test, type Locator } from '@playwright/test';
import { ALUMNA, abrirUnaClase, aireDelError, correoDe, esComputadora, visit } from './alumna-helpers';

/*
 * H15 (nota general del usuario, dos veces): el aviso de un botón que falló va a 16 px del botón, arriba y abajo,
 * en todo lo ya construido. Se provoca sin internet, que es lo que da el mismo aviso en todas partes.
 */
const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';

async function esperaAire(error: Locator) {
  await expect(error).toBeVisible();
  const { arriba, abajo } = await aireDelError(error);
  expect(arriba, 'el aviso tiene un botón arriba').not.toBeNull();
  expect(arriba).toBe(16);
  if (abajo !== null) expect(abajo).toBe(16);
}

test.describe('Los errores con aire, sin sesión', () => {
  test('Entrar: «Enviarme un código» sin internet', async ({ page, context }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Tu correo').fill(correoDe(page, 'aire'));
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
      await esperaAire(hoja.getByRole('alert').filter({ hasText: SIN_INTERNET }));
    } finally {
      await context.setOffline(false);
    }
  });
});

test.describe('Los errores con aire, con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('Elegir lugar: «Reservar el lugar N» sin internet', async ({ page, context }) => {
    await visit(page, '/');
    await abrirUnaClase(page, 2);
    const panel = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
    await expect(panel.getByRole('button', { name: /^Reservar el lugar/ })).toBeEnabled();
    await context.setOffline(true);
    try {
      await panel.getByRole('button', { name: /^Reservar el lugar/ }).click();
      await esperaAire(panel.getByRole('alert').filter({ hasText: SIN_INTERNET }));
    } finally {
      await context.setOffline(false);
    }
  });

  test('Tu cuenta: «Cerrar sesión» sin internet', async ({ page, context }) => {
    await visit(page, '/cuenta');
    const main = page.getByRole('main');
    await context.setOffline(true);
    try {
      await main.getByRole('button', { name: 'Cerrar sesión' }).click();
      await esperaAire(main.getByRole('alert').filter({ hasText: SIN_INTERNET }));
    } finally {
      await context.setOffline(false);
    }
  });
});
```

Las de Mis clases (Tu clase, cancelar y quitar la pausa) usan el mismo `aireDelError` en sus propias pruebas (tareas 12 y 13).

- [ ] **Step 3: Correrla y ver que falla — avisar al usuario antes (puerto 3100)**

Run: `P exec playwright test tests/e2e/errores.alumna.ts`
Expected: FAIL con `expect(received).toBe(expected)`: `Expected: 16`, `Received: 8`, en las tres (el `<p role="alert">` es hermano del botón y está a los 8 px del `gap-2`).

- [ ] **Step 4: El arreglo**

`src/components/alumna/field.tsx`: `AFieldError` acepta `className` (nada más cambia; los campos no lo pasan):

```tsx
export function AFieldError({ id, icon: Icon = Info, className, children }: { id: string; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className={cn('flex items-center gap-2 text-sm leading-[1.4] font-medium text-em', className)}>
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
      {children}
    </p>
  );
}
```

(`cn` ya está importado en `field.tsx`: lo usa `AInput`.)

`src/components/alumna/button-error.tsx` completo:

```tsx
import { WifiOff, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { AFieldError } from './field';

/**
 * El aviso del botón que falló (`.falla` del diseño): un renglón junto al botón, con ícono y letra en tierra, sin
 * líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 *
 * H15 (2026-12-04): 16 px arriba y abajo. Sus padres son `flex flex-col gap-2` y en flex el margen se suma al gap:
 * 8 del gap + 8 de `my-2`. La prueba `tests/e2e/errores.alumna.ts` mide la distancia de verdad.
 */
export function AButtonError({ id, icon, children }: { id: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon} className="my-2">
      {children}
    </AFieldError>
  );
}
```

`ASinInternet` no cambia: usa `AButtonError`.

- [ ] **Step 5: Correrla y ver que pasa — avisar al usuario antes**

Run: `P exec playwright test tests/e2e/errores.alumna.ts tests/e2e/entrar.alumna.ts tests/e2e/reservar.alumna.ts tests/e2e/cuenta.alumna.ts`
Expected: PASS en `alumna-telefono` y `alumna-computadora` (las de Entrar, reservar y cuenta siguen encontrando el aviso por su texto y por `toHaveAccessibleDescription`).

- [ ] **Step 6: Las demás y commit**

Run: `P exec tsc --noEmit`, `P lint`
Expected: limpio.

```powershell
git add src/components/alumna/button-error.tsx src/components/alumna/field.tsx tests/e2e/alumna-helpers.ts tests/e2e/errores.alumna.ts
git commit -m "Alumnas: el aviso de un botón que falló va a 16 px arriba y abajo (H15), en un solo lugar, con una prueba de navegador que mide la distancia en Entrar, Elegir lugar y Tu cuenta"
```

---

### Task 28: H16, el copo nuevo

**Files:**
- Create: `src/components/alumna/copo.tsx`
- Modify: `src/components/alumna/paquetes/boleto.tsx`, `src/components/alumna/paquetes/bueno-saber.tsx`, `src/components/alumna/paquetes/movimientos.tsx`
- Test: `tests/alumna-copo.test.tsx`

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px.

El copo de lucide (`Snowflake`) «parecía una estrella» (ELECCIONES-2D, sección 2). El nuevo es el trazo de `IC.copo` de `fuente\mas-2d.js` (seis brazos con ramitas, `viewBox` 24, trazo como lucide). Se arma con `createLucideIcon` de `lucide-react` (1.73): sale un `LucideIcon` de verdad, así que entra en los mapas `Record<…, LucideIcon>` de movimientos y en `ANotice icon` sin tocar sus tipos, y lleva los mismos valores de trazo (`stroke="currentColor"`, ancho 2, puntas redondas) y `strokeWidth`/`className` igual que los demás.

- [ ] **Step 1: La prueba que falla**

Create `tests/alumna-copo.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Copo, COPO_D } from '@/components/alumna/copo';

describe('el copo (H16)', () => {
  it('es el trazo del diseño, en un svg de 24 como lucide', () => {
    const html = renderToStaticMarkup(<Copo aria-hidden className="size-4" strokeWidth={1.7} />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain(`d="${COPO_D}"`);
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.7"');
    expect(html).toContain('size-4');
  });

  it('seis brazos: tres rectas que cruzan el centro', () => {
    expect(COPO_D.startsWith('M12 2v20')).toBe(true);
    expect(COPO_D).toContain('M20.66 7 3.34 17');
    expect(COPO_D).toContain('M3.34 7l17.32 10');
  });
});
```

Si `vitest.config.ts` no incluye `*.test.tsx` en `include`, sumarlo (`tests/**/*.test.{ts,tsx}`) en este paso; revisar antes con `Select-String -Path vitest.config.ts -Pattern "include"`.

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/alumna-copo.test.tsx`
Expected: FAIL («Failed to resolve import "@/components/alumna/copo"»).

- [ ] **Step 3: El componente**

Create `src/components/alumna/copo.tsx`:

```tsx
import { createLucideIcon } from 'lucide-react';

/** El trazo de `IC.copo` de `fuente\mas-2d.js` (2d, segunda vuelta): seis brazos con ramitas. */
export const COPO_D =
  'M12 2v20M9 4.5l3 3 3-3M9 19.5l3-3 3 3M20.66 7 3.34 17M17 5.65l-1.1 4.1 4.1 1.1M4 13.15l4.1 1.1-1.1 4.1M3.34 7l17.32 10M7 5.65l1.1 4.1-4.1 1.1M20 13.15l-4.1 1.1 1.1 4.1';

/**
 * El copo de la pausa (H16): reemplaza a `Snowflake` de lucide en toda la app. Es un ícono de lucide hecho con su
 * propia función, así que se usa igual (`className`, `strokeWidth`, `aria-hidden`) y cabe donde se pide un `LucideIcon`.
 */
export const Copo = createLucideIcon('copo', [['path', { d: COPO_D, key: 'copo' }]]);
```

- [ ] **Step 4: Correrla y ver que pasa**

Run: `P test tests/alumna-copo.test.tsx`
Expected: PASS.

- [ ] **Step 5: Reemplazar `Snowflake` en toda la app**

Run: `Select-String -Path src/**/*.tsx,src/**/*.ts -Pattern "Snowflake"`
Expected (tras la tarea 26): `boleto.tsx`, `bueno-saber.tsx` y `movimientos.tsx`. Si sale otro archivo, se cambia igual.

1. `src/components/alumna/paquetes/boleto.tsx`:

```tsx
import { CalendarDays, ChevronRight, Layers, List } from 'lucide-react';
import Link from 'next/link';
import { Copo } from '@/components/alumna/copo';
```

y sus dos usos: `<Copo aria-hidden className="size-4 text-(--a-copo)" strokeWidth={1.7} />` en el renglón del estado, e `icon={v.aviso.icono === 'copo' ? Copo : CalendarDays}` en el aviso.

2. `src/components/alumna/paquetes/bueno-saber.tsx`:

```tsx
import { ArrowLeftRight, Clock } from 'lucide-react';
import { Copo } from '@/components/alumna/copo';
```

```tsx
const ICONOS = [Clock, ArrowLeftRight, Copo];
```

3. `src/components/alumna/paquetes/movimientos.tsx`:

```tsx
import { ArrowLeftRight, CalendarDays, ChevronDown, Clock, Info, Layers, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { Copo } from '@/components/alumna/copo';
```

```tsx
const ICONO: Record<IconoMov, LucideIcon> = { paquete: Layers, reserva: CalendarDays, regreso: ArrowLeftRight, tarde: Clock, pausa: Copo, ajuste: SlidersHorizontal, cambio: ArrowLeftRight };
```

(Si `movimientos.tsx` ya importa algo de `@/components/alumna/…`, el import nuevo va junto a esos, en orden alfabético como pide `P lint`.)

Run: `Select-String -Path src/**/*.tsx,src/**/*.ts -Pattern "Snowflake"`
Expected: nada.

- [ ] **Step 6: Las demás y commit**

Run: `P test`, `P exec tsc --noEmit`, `P lint`
Expected: todo en verde.

```powershell
git add src/components/alumna/copo.tsx tests/alumna-copo.test.tsx src/components/alumna/paquetes/boleto.tsx src/components/alumna/paquetes/bueno-saber.tsx src/components/alumna/paquetes/movimientos.tsx
git commit -m "Alumnas: el copo nuevo de seis brazos (H16) en lugar del de lucide, que parecía estrella: Paquetes, Bueno saber y movimientos"
```

---

### Tarea 29: la pausa mueve la fila (decidido por el usuario el 2026-12-04)

Viene de la duda 1 de los casos de Fable (`tests/casos-fable-2d.test.ts`, el único `it.todo`) y del menor «Con una pausa del primero que alcanza al de la fila…». Solo servidor (Opus en high); sin migración y sin pantalla nueva.

**El caso.** A vence el 23; B espera en fila detrás de A. Reserva el 24 con B (hoy B empieza el 24). Se acepta una pausa de A del 22 al 26. Hoy: la clase del 24 se queda, B empieza el 24, a media pausa, y con B puede seguir reservando en los días de la pausa.

**La regla («si se mueve una se mueve la otra»).** Al aceptarse la pausa de A:

1. A vence el 28 (23 + 5 días), como hoy.
2. Sus reservas en pie de los días de la pausa se cancelan y la clase regresa **al paquete con el que la reservó**, sea cual sea (la del 24 regresa a B; antes solo se cancelaban las de A). Así queda igual que la lista de espera, de la que ya salía en esos días con cualquier paquete.
3. Cada reserva de un paquete que espera en fila detrás de A (directo o más atrás, por `followsId`) que ya no cabe en su paquete porque cae dentro del vencimiento nuevo del de adelante (el 27 o el 28) **pasa al de adelante**, si ese la puede tomar: con clases, si le quedan; Ilimitado, si ese día lo tiene libre (el tope del día es por alumna). Va en el orden de las clases y elige como `pickPackage`, pero solo entre los paquetes de adelante en su fila. El de la fila +1 (`pausa`), el de adelante −1 (`reserva`) y la reserva cambia de `packageId`. Si ninguno de adelante la puede tomar, se queda en su paquete y ese empieza ese día (la fila lo jala, como hoy).
4. Al final `acomodarFila`: B queda del 29 (el día siguiente al vencimiento nuevo de A) a su vigencia; C detrás de B se recorre también, y sus reservas que caen dentro del vencimiento nuevo de B pasan a B por el mismo paso 3 (se recorre la fila de adelante hacia atrás, acomodándola antes de cada nivel).

La idea: después de aceptarla, cada reserva queda con el paquete con el que la habría tomado si la pausa hubiera llegado antes. Aceptar y reservar a la vez da lo mismo en los dos órdenes.

**Orillas.**
- **A sin clases al aceptar:** B ya empezó (la fila arranca el día que se le acaban, regla 1; la invariante 4 lo exige), así que no hay nadie en fila detrás de A: no se mueve nada. Sus clases de B en los días de la pausa sí se cancelan (paso 2) y, como B corre, puede volver a reservarlas con B, igual que la lista de espera hoy.
- **La que se pasa a A le gasta su última clase:** A se queda sin clases y, por la regla 1, B empieza ese día (el de aceptar), no el 29: es lo mismo que si la pausa hubiera llegado antes y ella reservara esa clase con A. Se le dice al usuario para que lo confirme.
- **Ilimitado:** A Ilimitado toma la clase si ese día no tiene ya la suya (su movimiento queda en 0); B Ilimitado regresa 0 y A con clases gasta una (es el paquete que tocaría al reservar ese día).
- **Ofertas de la lista de espera** que caen en el rango nuevo de A: una oferta no guarda paquete; al tomarla se elige con `pickPackage` sobre las reservas ya movidas (`tomarApartados` / `apartadosPorPaquete` cuentan primero las reservas, luego las ofertas en orden), así que se le cuenta a A si le alcanza. Si A no puede (Ilimitado con el día ya usado) y B ya no cubre ese día, al tomarla sale «sin clase» y el lugar pasa a la siguiente, como cualquier oferta que ya no puede tomar. Las de los días de la pausa se retiran, como hoy.
- **El reloj al terminar la pausa** (`acomodarTrasPausas`): no mueve nada; la fila ya quedó con el vencimiento de A.
- **Quitar la pausa después:** A regresa (`liftPreview`), pero nunca antes de su última clase en pie (`topeAlQuitar`), y las que pasaron a A ya cuentan ahí; `acomodarFila` regresa a B detrás de A. Las que pasaron a A se quedan con A. Las canceladas no vuelven.
- **«Ver movimientos»:** el `reserva` que no es el primer movimiento de su reserva es el lado que tomó una clase movida («Tu pausa pasó una clase a este paquete», −1); el `pausa` de una reserva que ya es de otro paquete es el lado que la soltó («Tu pausa pasó una clase a tu otro paquete», +1 en tierra). Los textos son nuevos: confirmarlos con el usuario.
- **Congelar:** lo que regresaría (y lo que regresó) cuenta las clases de esos días de cualquiera de sus paquetes, como el paso 2.

**Bloqueos.** En la misma transacción de `resolveFreeze`: las clases antes que la alumna. Se bloquean, además de las de esos días (de cualquier paquete) y las de sus listas, las de sus reservas en pie que todavía no empiezan de los paquetes en fila; con la alumna bloqueada se vuelven a leer y, si apareció una en una clase sin bloquear, `LockSetChanged` y se vuelve a empezar. Mover una reserva la escribe con la condición `status = 'reservada'` y `packageId` del de la fila: si `cancelClass` la tocó antes, no se mueve.

**Cómo.** `pickPackage` recibe opcional el conjunto de paquetes entre los que elige (el tope del Ilimitado sigue contando todos). `pasarAlDeAdelante(tx, actor, studentId, packageId, rules, now)` en `fila.ts` hace los pasos 3 y 4. `resolveFreeze` cancela las de cualquier paquete y lo llama. `movimientos.ts` y `congelar.ts` con lo de arriba. Pruebas primero: `tests/booking-pausa-fila.test.ts` (el caso exacto, A sin clases, A con su última clase, Ilimitado de cada lado, la cadena A→B→C, quitar la pausa, el reloj, la oferta, con `invariantesReservas` tras cada una), la duda 1 de Fable como prueba, «Ver movimientos» y Congelar; con Postgres real, aceptar la pausa contra reservar y contra cambiar de clase con B, en los dos órdenes. Spec 2A (reglas 1 y 8) y «Avance de la ejecución».

---

### Task 12: Mis clases, en celular y en computadora

**Antes de empezar:**
- Las tareas 18 a 24 (servidor), 26, 27 y 28 están hechas; el 2c está unido (`AModal`, `Salon`, `coachViews`, `Infinito` del boleto, `--a-copo` en `alumna.css`).
- Leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md`, `redirect.md` y la página de `searchParams` (`01-app/03-api-reference/03-file-conventions/page.md`): en Next 16 `searchParams` es una promesa.
- Confirmar las firmas que deja la tarea 24 en `src/lib/alumna/mis-clases-textos.ts` y que esta tarea usa tal cual:

```powershell
Select-String -Path src/lib/alumna/mis-clases-textos.ts -Pattern "export (function|const) (pausaTextos|quitarTextos|quitarToast|RETIRADA_TOAST|filaTexto|caminoFaltaTexto|vencioTexto|porVencerTexto|lugarToast)"
Select-String -Path src/lib/alumna/mis-clases.ts -Pattern "pausaUsada|enFila|porVencer|ilimitado|vencio|reglas:"
Select-String -Path src/app/alumna/_acciones/mis-clases.ts -Pattern "quitarPausaAction"
```

Esta tarea usa las formas que deja la tarea 24, tal cual (revisión B2: son las que fija su prueba; si `tsc` dice otra cosa, manda la 24 y se corrige aquí, no allá):
- `pausaTextos(p: Pausa, today: string): { estado: string | null; texto: string }` — «En revisión» / «Pediste congelar del 2 al 8 de diciembre. Si se acepta, tu paquete vencería el 6 de enero.»; «En pausa» / «Sigue el domingo 6 de diciembre. Mientras, tus días no corren y no puedes reservar.»; con `from > today`, «Pausa aceptada» / «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.»; «No se pudo congelar tu paquete» / «El equipo te escribió: «…»» o «El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.»; `usada`: `estado: null` / «Ya usaste la pausa de este paquete.».
- `quitarTextos(venceSiQuita, sinEmpezar): { eyebrow, title, texto, nota, confirm, ocupado, keep, error }` — «Tu paquete está en pausa» / «¿Quitamos la pausa?» / «Tus días vuelven a correr desde hoy y ya puedes reservar. Tu paquete vencerá el 3 de enero.»; con `sinEmpezar`, «Pausa aceptada» / … / «Tu paquete vuelve a vencer el 30 de diciembre.»; «Cada paquete se congela una sola vez: este ya no lo podrás congelar de nuevo.», «Quitar la pausa», «Quitando la pausa…», «Dejarla como está» y «No pudimos quitar la pausa. Inténtalo de nuevo.».
- `quitarToast(newExpiry)` → «Listo: quitaste la pausa. Tu paquete vence el 3 de enero.»; `RETIRADA_TOAST` → «Retiraste tu solicitud. Tu paquete sigue igual.»; `filaTexto(name): { titulo, detalle }` → «Después: Paquete 12 clases» y «Empieza cuando se acabe este. Sus días cuentan desde entonces.»; `caminoFaltaTexto(faltan, siguiente, ultima)` → «Te faltan 23 para llegar a 50.» (con la meta 1, «Te falta 1 para llegar a tu primera meta.»; sin siguiente, «Más de 100 clases. ¡Qué constancia!», con `ultima` = la meta más alta); `vencioTexto(date)` → «Tu paquete venció el 30 de noviembre.»; `porVencerTexto(dias)` → «Vence en 2 días», «Vence mañana» o «Vence hoy».
- `quitarPausaAction({ requestId }): Promise<ActionResult<{ newExpiry: string }>>`.
- `MisClases.reglas` trae también `ilimitadoPorDia` (ver «Cambios al acuerdo»: hace falta para «una clase por día»); `MisClases.camino.metas` trae las metas (para `ultima`).

**Files:**
- Create: `src/lib/alumna/mis-clases-vista.ts` (puro: lo que pinta la pantalla)
- Create: `tests/alumna-mis-clases-vista.test.ts`
- Modify: `src/components/alumna/reservar/salon.tsx` («Tuyo», «Nuevo», «El de ahora», «Ocupado»)
- Modify: `src/app/alumna/alumna.css` (la línea de Tu camino y el reformer de ahora)
- Create: `src/components/alumna/mis-clases/aviso-listo.tsx` (H17)
- Create: `src/components/alumna/mis-clases/camino-linea.tsx` (H7)
- Create: `src/components/alumna/mis-clases/paquete.tsx` (H4, H5)
- Create: `src/components/alumna/mis-clases/quitar-pausa.tsx` (H6)
- Create: `src/components/alumna/mis-clases/clases.tsx` (la próxima, «Después», los boletos, sin clases)
- Create: `src/components/alumna/mis-clases/tu-clase.tsx` (H8)
- Create: `src/components/alumna/mis-clases/mis-clases-vista.tsx`
- Create: `src/app/alumna/(app)/mis-clases/page.tsx`
- Create: `tests/e2e/mis-clases.alumna.ts`, `tests/e2e/mis-clases.alumna.setup.ts`
- Modify: `scripts/e2e-prepare.ts` (las alumnas `misclases-*` y `tests/e2e/fixtures/datos-2d.json`), `tests/e2e/alumna-helpers.ts` (`auth2d`, `CORREOS_2D`) — revisión C9

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px. Revisión aparte con Opus en high (fidelidad contra `PdoU52…` v5, grupos A y B, y la spec).

**Cómo se abre cada cosa.** Todo lo que se abre encima va en la dirección, como Elegir lugar del 2c: `?clase=<bookingId>` abre «Tu clase» (H8), `?quitar=pausa` abre «¿Quitamos la pausa?» (H6; también llega así desde Elegir lugar, tarea 26) y `?cancelar=<bookingId>` abre la ventana de cancelar (tarea 13; aquí todavía no hace nada). Cerrar es `router.replace('/mis-clases', { scroll: false })`. La página lee lo que necesita (el salón con `loadClase`) en el servidor. Los avisos de «listo» viven en el estado de `MisClasesVista`, que no se desmonta al cambiar solo la búsqueda de la dirección.

**Lo que NO entra:** el bloque «Lista de espera» (es del 2e-espera: se deja su lugar marcado con un comentario y `mis.espera` sin usar); «Cambiar a otra clase» solo es la liga (`/mis-clases/cambiar/<bookingId>`, la tarea 14 hace esa pantalla); la página de Tu camino (tarea 15) y Congelar (tarea 16).

- [ ] **Step 1: Las pruebas de lo que pinta la pantalla**

Create `tests/alumna-mis-clases-vista.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Pausa } from '@/lib/alumna/congelar';
import type { MiPaquete, MisClases } from '@/lib/alumna/mis-clases';
import { claseEstado, diaCorto, diaLargo, enPausaHoy, lugarFalla, lugarGanado, notaCambia, paquetesVista, tuClaseTarde, vacio } from '@/lib/alumna/mis-clases-vista';

const HOY = '2026-11-30'; // lunes
const paq = (o: Partial<MiPaquete> = {}): MiPaquete => ({
  id: 'p1',
  name: 'Paquete 8 clases',
  classes: 8,
  quedan: 6,
  startsOn: '2026-11-15',
  expiresOn: '2026-12-30',
  pausa: null,
  pausaUsada: null,
  enFila: false,
  porVencer: null,
  puedeCongelar: true,
  ...o,
});
const reglas = { ilimitadoPorDia: 1 };
const uno = (o: Partial<MiPaquete> = {}) => paquetesVista({ paquetes: [paq(o)], reglas }, HOY)[0];
const revision: Pausa = { estado: 'revision', requestId: 'r1', from: '2026-12-02', to: '2026-12-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-06', reservas: [] };
const enPausa: Pausa = { estado: 'pausa', requestId: 'r2', from: '2026-11-28', to: '2026-12-05', vence: '2027-01-07', reservas: [], sigue: '2026-12-06', venceSiQuita: '2027-01-03' };
const no = (nota: string | null): Pausa => ({ estado: 'no', requestId: 'r3', from: '2026-12-02', to: '2026-12-08', nota });

describe('los días de Mis clases', () => {
  it('«Hoy», «Mañana» y el día de la semana', () => {
    expect(diaLargo(HOY, HOY)).toBe('Hoy');
    expect(diaLargo('2026-12-01', HOY)).toBe('Mañana');
    expect(diaLargo('2026-12-02', HOY)).toBe('Miércoles 2');
    expect(diaCorto('2026-12-02', HOY)).toBe('Mié 2');
    expect(diaCorto('2026-12-05', HOY)).toBe('Sáb 5');
    expect(diaCorto(HOY, HOY)).toBe('Hoy');
  });
});

describe('la pastilla de cada clase', () => {
  it('a tiempo no lleva; tarde, en tierra; empezada, «Ya empezó»', () => {
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' } }, 6)).toBeNull();
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' } }, 6)).toEqual({ texto: 'Faltan menos de 6 horas', tierra: true });
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' } }, 1)).toEqual({ texto: 'Faltan menos de 1 hora', tierra: true });
    expect(claseEstado({ puede: { cambiarLugar: false, cambiarClase: false, cancelar: null } }, 6)).toEqual({ texto: 'Ya empezó', tierra: false });
  });

  it('los textos de «Tu clase» y de la columna', () => {
    expect(tuClaseTarde(6)).toBe('Faltan menos de 6 horas. Ya no se puede cambiar a otra clase, pero sí de lugar.');
    expect(notaCambia(6)).toBe('Cambia o cancela sin costo hasta 6 horas antes.');
    expect(notaCambia(0)).toBe('Cambia o cancela sin costo hasta que empiece.');
    expect(lugarGanado(5, 3)).toBe('Alguien acaba de tomar el lugar 5. Sigues en el 3; puedes elegir otro.');
    expect(lugarFalla(3)).toBe('No pudimos cambiar tu lugar. Sigues en el 3. Inténtalo de nuevo.');
  });
});

describe('el paquete en Mis clases (H4)', () => {
  it('le quedan 6 de 8: el número, sus fichas y el copo', () => {
    expect(uno()).toEqual({
      id: 'p1',
      num: 6,
      a: 'clases te quedan',
      sub: 'de 8 · Vence el 30 dic',
      subPc: 'de 8 · Paquete 8 clases',
      vence: 'Vence el 30 dic',
      urge: null,
      verPaquetes: false,
      fichas: { de: 8, llenas: 6 },
      pausa: null,
      acciones: [],
      congelar: true,
      despues: [],
    });
    expect(uno({ quedan: 1 }).a).toBe('clase te queda');
  });

  it('Ilimitado: ∞, «una clase por día» y sin fichas', () => {
    expect(uno({ classes: null, quedan: 0, name: 'Ilimitado' })).toMatchObject({ num: null, a: 'una clase por día', sub: 'Vence el 30 dic', subPc: 'Ilimitado', fichas: null, verPaquetes: false });
    expect(paquetesVista({ paquetes: [paq({ classes: null, quedan: 0 })], reglas: { ilimitadoPorDia: 2 } }, HOY)[0].a).toBe('2 clases por día');
  });

  it('por vencer o sin clases: el renglón de abajo y «Ver paquetes» (sin «Renovar»)', () => {
    expect(uno({ quedan: 2, porVencer: 2 })).toMatchObject({ urge: 'Vence en 2 días', verPaquetes: true });
    expect(uno({ porVencer: 1 }).urge).toBe('Vence mañana');
    expect(uno({ porVencer: 0 }).urge).toBe('Vence hoy');
    expect(uno({ quedan: 0, puedeCongelar: false })).toMatchObject({ num: 0, urge: null, verPaquetes: true, congelar: false });
  });

  it('en revisión: «Ver mi solicitud» y «Retirar solicitud»', () => {
    const v = uno({ pausa: revision, puedeCongelar: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: 'En revisión', texto: 'Pediste congelar del 2 al 8 de diciembre. Si se acepta, tu paquete vencería el 6 de enero.' });
    expect(v.acciones).toEqual([
      { id: 'solicitud', label: 'Ver mi solicitud', href: '/congelar' },
      { id: 'retirar', label: 'Retirar solicitud', requestId: 'r1' },
    ]);
    expect(v.congelar).toBe(false);
  });

  it('en pausa: «Sigue el…» y «Quitar la pausa», que abre su ventana aquí mismo', () => {
    const v = uno({ pausa: enPausa, puedeCongelar: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: 'En pausa', texto: 'Sigue el domingo 6 de diciembre. Mientras, tus días no corren y no puedes reservar.' });
    expect(v.acciones).toEqual([{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa' }]);
  });

  it('aceptada y todavía sin empezar: «Pausa aceptada» con sus fechas, y también se puede quitar (revisión C3)', () => {
    const v = uno({ pausa: { ...enPausa, from: '2026-12-08', to: '2026-12-12', sigue: '2026-12-13' }, puedeCongelar: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: 'Pausa aceptada', texto: 'Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.' });
    expect(v.acciones).toEqual([{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa' }]);
  });

  it('no se pudo: con la nota del equipo o sin ella; «Entendido» y «Escríbenos»', () => {
    const con = uno({ pausa: no('Esas fechas ya están muy cerca. Pide otras y con gusto.') });
    expect(con.pausa).toEqual({ icono: 'info', estado: 'No se pudo congelar tu paquete', texto: 'El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»' });
    expect(con.acciones).toEqual([
      { id: 'entendido', label: 'Entendido', requestId: 'r3' },
      { id: 'escribenos', label: 'Escríbenos', href: '/cuenta/escribenos' },
    ]);
    expect(uno({ pausa: no(null) }).pausa?.texto).toBe('El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.');
  });

  it('ya la usó: una sola frase, sin botones ni copo para congelar', () => {
    const v = uno({ pausaUsada: { from: '2026-11-10', to: '2026-11-16', quitada: false }, puedeCongelar: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: null, texto: 'Ya usaste la pausa de este paquete.' });
    expect(v.acciones).toEqual([]);
    expect(v.congelar).toBe(false);
  });

  it('con uno en fila: una sola tarjeta, con «Después: …» y su frase', () => {
    const fila = paq({ id: 'p2', name: 'Paquete 12 clases', classes: 12, quedan: 12, startsOn: '2026-12-31', expiresOn: '2027-02-14', enFila: true, puedeCongelar: false });
    const vs = paquetesVista({ paquetes: [paq(), fila], reglas }, HOY);
    expect(vs).toHaveLength(1);
    // `filaTexto` de la tarea 24 (revisión B2): el título y su frase, que solo va en Mis clases (decisión 7).
    expect(vs[0].despues).toEqual([{ titulo: 'Después: Paquete 12 clases', detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' }]);
  });
});

describe('sin clases reservadas', () => {
  const mis = (o: Partial<Pick<MisClases, 'sinPaquete' | 'vencio' | 'paquetes'>>) => ({ sinPaquete: null, vencio: null, paquetes: [paq()], ...o });
  it('con paquete, en pausa, sin paquete y vencido', () => {
    expect(vacio(mis({}), HOY)).toEqual({ texto: 'Aún no tienes clases reservadas.', icono: 'cal', accion: { label: 'Ver el horario', href: '/' } });
    expect(vacio(mis({ paquetes: [paq({ pausa: enPausa })] }), HOY)).toEqual({ texto: 'No tienes clases reservadas. Cuando termine tu pausa podrás reservar.', icono: 'cal', accion: null });
    expect(vacio(mis({ sinPaquete: 'nunca', paquetes: [] }), HOY)).toEqual({ texto: 'Todavía no tienes paquete ni clases reservadas.', icono: 'boleto', accion: { label: 'Ver paquetes', href: '/paquetes' } });
    expect(vacio(mis({ sinPaquete: 'vencido', vencio: '2026-11-30', paquetes: [] }), HOY)).toEqual({ texto: 'Tu paquete venció el 30 de noviembre.', icono: 'boleto', accion: { label: 'Ver paquetes', href: '/paquetes' } });
  });

  it('una pausa aceptada que todavía no empieza no cuenta como «en pausa»', () => {
    expect(enPausaHoy([paq({ pausa: { ...enPausa, from: '2026-12-08', to: '2026-12-15' } })], HOY)).toBe(false);
    expect(enPausaHoy([paq({ pausa: enPausa })], HOY)).toBe(true);
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `P test tests/alumna-mis-clases-vista.test.ts`
Expected: FAIL («Failed to resolve import "@/lib/alumna/mis-clases-vista"»).

- [ ] **Step 3: `mis-clases-vista.ts`**

Create `src/lib/alumna/mis-clases-vista.ts`:

```ts
import type { BookingRules } from '@/lib/booking/rules';
import { addDays, dayMonth, weekdayOf } from '@/lib/booking/time';
import type { Pausa } from './congelar';
import { DIAS_TITULO } from './fechas';
import type { MiClase, MiPaquete, MisClases } from './mis-clases';
import { filaTexto, pausaTextos, porVencerTexto, vencioTexto } from './mis-clases-textos';

/*
 * Lo que pintan Mis clases y «Tu clase» (2d: `PdoU52…` v5, grupos A y B; `fuente\mas-2d.js`, `paqD`, `vacioD`,
 * `estD`, `PINTA.tucl`), sacado de `loadMisClases`. Puro: lo usan el servidor y el navegador.
 */

/** «Hoy», «Mañana» o «Miércoles 2». */
export function diaLargo(date: string, today: string): string {
  if (date === today) return 'Hoy';
  if (date === addDays(today, 1)) return 'Mañana';
  return `${DIAS_TITULO[weekdayOf(date)]} ${Number(date.slice(8))}`;
}

/** «Hoy», «Mañana» o «Mié 2». */
export function diaCorto(date: string, today: string): string {
  if (date === today || date === addDays(today, 1)) return diaLargo(date, today);
  return `${DIAS_TITULO[weekdayOf(date)].slice(0, 3)} ${Number(date.slice(8))}`;
}

const horas = (h: number) => `${h} ${h === 1 ? 'hora' : 'horas'}`;

/** La pastilla de una clase (`estD`): «Faltan menos de 6 horas» en tierra, o «Ya empezó». null si no lleva. */
export function claseEstado(c: Pick<MiClase, 'puede'>, cancelarHoras: number): { texto: string; tierra: boolean } | null {
  if (!c.puede.cambiarLugar) return { texto: 'Ya empezó', tierra: false };
  if (c.puede.cancelar === 'tarde') return { texto: `Faltan menos de ${horas(cancelarHoras)}`, tierra: true };
  return null;
}

/** H8: la nota de «Tu clase» cuando ya es tarde. */
export const tuClaseTarde = (cancelarHoras: number) => `Faltan menos de ${horas(cancelarHoras)}. Ya no se puede cambiar a otra clase, pero sí de lugar.`;
/** La nota de abajo de la columna en computadora (`NOTAS_PC`). */
export const notaCambia = (cancelarHoras: number) =>
  cancelarHoras === 0 ? 'Cambia o cancela sin costo hasta que empiece.' : `Cambia o cancela sin costo hasta ${horas(cancelarHoras)} antes.`;
/** H8: le ganaron el lugar que pidió. */
export const lugarGanado = (pedido: number, suyo: number) => `Alguien acaba de tomar el lugar ${pedido}. Sigues en el ${suyo}; puedes elegir otro.`;
/** H8: falló el cambio. */
export const lugarFalla = (suyo: number) => `No pudimos cambiar tu lugar. Sigues en el ${suyo}. Inténtalo de nuevo.`;


export type PausaAccion =
  | { id: 'solicitud'; label: 'Ver mi solicitud'; href: '/congelar' }
  | { id: 'retirar'; label: 'Retirar solicitud'; requestId: string }
  | { id: 'quitar'; label: 'Quitar la pausa'; href: '/mis-clases?quitar=pausa' }
  | { id: 'entendido'; label: 'Entendido'; requestId: string }
  | { id: 'escribenos'; label: 'Escríbenos'; href: '/cuenta/escribenos' };

export type PaqueteVista = {
  id: string;
  /** null = ∞ (Ilimitado). */
  num: number | null;
  /** Junto al número: «clases te quedan», «clase te queda» o «una clase por día». */
  a: string;
  /** Celular, bajo `a`: «de 8 · Vence el 30 dic» (Ilimitado: «Vence el 30 dic»). */
  sub: string;
  /** Computadora, bajo `a`: «de 8 · Paquete 8 clases» (Ilimitado: su nombre). */
  subPc: string;
  vence: string;
  /** «Vence en 2 días», con el reloj en tierra, en su propio renglón. */
  urge: string | null;
  /** Sin «Renovar»: «Ver paquetes» solo si se le acabaron o está por vencer. */
  verPaquetes: boolean;
  /** Computadora: una ficha por clase, llenas las que le quedan. null en Ilimitado. */
  fichas: { de: number; llenas: number } | null;
  /** H5, centrado. */
  pausa: { icono: 'copo' | 'info'; estado: string | null; texto: string } | null;
  acciones: PausaAccion[];
  /** El botón redondo del copo (celular) o «Congelar» en el pie (computadora). */
  congelar: boolean;
  /** Los que esperan en fila detrás de este (H2): «Después: Paquete 12 clases» y su frase (`filaTexto`, tarea 24). */
  despues: { titulo: string; detalle: string }[];
};


/** Su pausa a la vista; si no hay ninguna pero ya la usó, «ya la usó». */
function pausaDe(p: MiPaquete): Pausa | null {
  if (p.pausa) return p.pausa;
  return p.pausaUsada ? { estado: 'usada', requestId: '', from: p.pausaUsada.from, to: p.pausaUsada.to, quitada: p.pausaUsada.quitada } : null;
}

function accionesDe(p: Pausa): PausaAccion[] {
  switch (p.estado) {
    case 'revision':
      return [
        { id: 'solicitud', label: 'Ver mi solicitud', href: '/congelar' },
        { id: 'retirar', label: 'Retirar solicitud', requestId: p.requestId },
      ];
    case 'pausa':
      return [{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa' }];
    case 'no':
      return [
        { id: 'entendido', label: 'Entendido', requestId: p.requestId },
        { id: 'escribenos', label: 'Escríbenos', href: '/cuenta/escribenos' },
      ];
    case 'usada':
      return [];
  }
}

function paqueteVista(p: MiPaquete, fila: Pick<MiPaquete, 'name'>[], reglas: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): PaqueteVista {
  const vence = `Vence el ${dayMonth(p.expiresOn)}`;
  const pz = pausaDe(p);
  const t = pz ? pausaTextos(pz, today) : null;
  return {
    id: p.id,
    num: p.classes === null ? null : p.quedan,
    a: p.classes === null ? (reglas.ilimitadoPorDia === 1 ? 'una clase por día' : `${reglas.ilimitadoPorDia} clases por día`) : p.quedan === 1 ? 'clase te queda' : 'clases te quedan',
    sub: p.classes === null ? vence : `de ${p.classes} · ${vence}`,
    subPc: p.classes === null ? p.name : `de ${p.classes} · ${p.name}`,
    vence,
    urge: p.porVencer === null ? null : porVencerTexto(p.porVencer),
    verPaquetes: (p.classes !== null && p.quedan === 0) || p.porVencer !== null,
    fichas: p.classes === null ? null : { de: p.classes, llenas: p.quedan },
    pausa: pz && t ? { icono: pz.estado === 'no' ? 'info' : 'copo', estado: t.estado, texto: t.texto } : null,
    acciones: pz ? accionesDe(pz) : [],
    congelar: p.puedeCongelar,
    despues: fila.map((f) => filaTexto(f.name)),
  };
}

/**
 * Una tarjeta por paquete que ya corre; los de la fila van dentro de la primera como «Después: …». `today` es el día
 * de Cancún (del servidor): una pausa aceptada que todavía no empieza dice «Pausa aceptada» (`pausaTextos`).
 */
export function paquetesVista(mis: { paquetes: MiPaquete[]; reglas: Pick<BookingRules, 'ilimitadoPorDia'> }, today: string): PaqueteVista[] {
  const fila = mis.paquetes.filter((p) => p.enFila);
  const corren = mis.paquetes.filter((p) => !p.enFila);
  if (corren.length === 0) return mis.paquetes.map((p) => paqueteVista(p, [], mis.reglas, today));
  return corren.map((p, i) => paqueteVista(p, i === 0 ? fila : [], mis.reglas, today));
}

/** ¿Hoy corre una pausa? Sin clases, entonces no se ofrece reservar. */
export function enPausaHoy(paquetes: Pick<MiPaquete, 'pausa'>[], today: string): boolean {
  return paquetes.some((p) => p.pausa?.estado === 'pausa' && p.pausa.from <= today && today <= p.pausa.to);
}

const VER_PAQUETES = { label: 'Ver paquetes', href: '/paquetes' };

/** Sin clases reservadas (`vacioD`). */
export function vacio(mis: Pick<MisClases, 'sinPaquete' | 'vencio' | 'paquetes'>, today: string): { texto: string; icono: 'boleto' | 'cal'; accion: { label: string; href: string } | null } {
  if (mis.sinPaquete === 'vencido' && mis.vencio) return { texto: vencioTexto(mis.vencio), icono: 'boleto', accion: VER_PAQUETES };
  if (mis.sinPaquete) return { texto: 'Todavía no tienes paquete ni clases reservadas.', icono: 'boleto', accion: VER_PAQUETES };
  if (enPausaHoy(mis.paquetes, today)) return { texto: 'No tienes clases reservadas. Cuando termine tu pausa podrás reservar.', icono: 'cal', accion: null };
  return { texto: 'Aún no tienes clases reservadas.', icono: 'cal', accion: { label: 'Ver el horario', href: '/' } };
}
```

- [ ] **Step 4: Correrlas y ver que pasan**

Run: `P test tests/alumna-mis-clases-vista.test.ts`
Expected: PASS. Si falla solo un texto de la pausa, mandan los de la tarea 24 (su prueba ya los fijó contra el dibujo): se corrige aquí la prueba, no `mis-clases-textos.ts`.

- [ ] **Step 5: El salón sabe cuál es el de ahora**

`src/components/alumna/reservar/salon.tsx` completo (Elegir lugar del 2c no pasa `mine` ni `recien` y se queda igual):

```tsx
'use client';

import { Check, User } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Seat } from '@/lib/alumna/clase';
import { cn } from '@/lib/utils';
import { CamaSvg } from './cama';

type Props = {
  seats: Seat[];
  chosen: string | null;
  onChoose: (id: string) => void;
  disabled?: boolean;
  /** «Tu clase» (H8): el reformer que ya tiene. Se puede volver a tocar aunque `loadClase` lo traiga ocupado. */
  mine?: string | null;
  /** El que le acaban de ganar: «Ocupado» y el salón se sacude. */
  recien?: string | null;
  /** Lo de abajo del salón; sin esto, «Elegiste el reformer N». */
  children?: ReactNode;
};

type Estado = 'libre' | 'tuyo' | 'nuevo' | 'ahora' | 'tomado' | 'recien';
const TEXTO: Record<Estado, string> = { libre: 'Libre', tuyo: 'Tuyo', nuevo: 'Nuevo', ahora: 'El de ahora', tomado: ' ', recien: 'Ocupado' };
const ARIA: Record<Estado, string> = { libre: 'libre', tuyo: 'el tuyo', nuevo: 'el nuevo', ahora: 'el que tienes', tomado: 'ocupado', recien: 'se acaba de ocupar' };
/** Cómo se pinta (alumna.css): el nuevo como el tuyo, el que le ganaron como ocupado. */
const PINTA: Record<Estado, string> = { libre: 'libre', tuyo: 'tuyo', nuevo: 'tuyo', ahora: 'ahora', tomado: 'tomado', recien: 'tomado' };

/**
 * El salón (`.salon` de linea.css): el frente, la coach y los reformers con su estado. El elegido va en tierra con
 * su palomita y dice «Tuyo»; uno ocupado va apagado y no se puede tocar. En «Tu clase» (H8, `salonD` de mas-2d.js)
 * el que tiene dice «Tuyo»; al elegir otro, ese dice «Nuevo» y el suyo «El de ahora», punteado.
 */
export function Salon({ seats, chosen, onChoose, disabled, mine = null, recien = null, children }: Props) {
  const number = seats.find((s) => s.id === chosen && s.free)?.number;
  const estadoDe = (s: Seat): Estado => {
    if (s.id === recien) return 'recien';
    if (mine && s.id === chosen) return s.id === mine ? 'tuyo' : 'nuevo';
    if (s.id === mine) return 'ahora';
    if (!s.free) return 'tomado';
    return s.id === chosen ? 'tuyo' : 'libre';
  };
  return (
    <section
      aria-label="El salón"
      className={cn(
        'flex flex-col items-center gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:gap-3.5 lg:px-3',
        recien && 'motion-safe:animate-[a-tiembla_.4s_ease-in-out]',
      )}
    >
      <div className="flex w-full justify-between text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
        <span>Frente del salón</span>
        <span>{seats.length} reformers</span>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
        <User aria-hidden className="size-4" strokeWidth={2} />
        Coach
      </span>
      <div role="group" aria-label="Elige tu reformer" className="grid w-full gap-1 [grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': seats.length } as React.CSSProperties}>
        {seats.map((s) => {
          const estado = estadoDe(s);
          const marcado = estado === 'tuyo' || estado === 'nuevo';
          const ocupado = estado === 'tomado' || estado === 'recien';
          return (
            <button
              key={s.id}
              type="button"
              data-estado={PINTA[estado]}
              aria-pressed={marcado}
              aria-label={`Reformer ${s.number}, ${ARIA[estado]}`}
              disabled={ocupado || disabled}
              onClick={() => onChoose(s.id)}
              className={cn(
                'a-ref flex min-h-11 flex-col items-center gap-1 rounded-[12px] text-sm leading-[21px] text-(--a-txt2) outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed',
                (marcado || estado === 'ahora') && 'font-medium text-ink',
              )}
            >
              <span className="relative block w-full max-w-[50px] lg:max-w-[46px]">
                <CamaSvg />
                <span aria-hidden className={cn('absolute inset-x-0 top-[56%] grid -translate-y-1/2 place-items-center font-heading text-[18px]', marcado ? 'text-background' : ocupado ? 'text-ink/45' : 'text-ink')}>
                  {marcado ? <Check className="size-4" strokeWidth={2} /> : ocupado ? <User className="size-4" strokeWidth={2} /> : s.number}
                </span>
              </span>
              <span aria-hidden>{TEXTO[estado]}</span>
            </button>
          );
        })}
      </div>
      {children ??
        (number ? (
          <p className="text-sm leading-[1.45] text-(--a-txt2)">
            Elegiste el <b className="font-medium text-ink">reformer {number}</b>
          </p>
        ) : null)}
    </section>
  );
}
```

(Antes de pegarlo, comparar con el `salon.tsx` que haya dejado la unión del 2c: si su tarea 16 cambió algo, por ejemplo el aviso de «lugar tomado» dentro del salón, se conserva y solo se suman `mine`, `recien`, `children` y `estadoDe`.)

- [ ] **Step 6: `alumna.css`: la línea de Tu camino y el reformer de ahora**

Al final de `src/app/alumna/alumna.css`:

```css
/* H8: en «Tu clase», el reformer que tiene mientras elige otro: punteado. */
.a-ref[data-estado='ahora'] [data-ca] {
  stroke-dasharray: 5 4;
}

/* H7: Tu camino en Mis clases. La línea se llena al llegar a la vista (data-visto, IntersectionObserver) y otra vez
   si sale y regresa; con «reducir movimiento», quieta y llena. */
.a-linea u {
  width: var(--w);
}
.a-linea:not([data-visto]) u {
  width: 0;
}
.a-linea[data-visto] u {
  animation: a-linea 1.3s cubic-bezier(0.16, 1, 0.3, 1) 0.15s both;
}
@keyframes a-linea {
  from {
    width: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .a-linea u,
  .a-linea:not([data-visto]) u {
    width: var(--w);
    animation: none;
  }
}
```

- [ ] **Step 7: El aviso de «listo» (H17)**

Create `src/components/alumna/mis-clases/aviso-listo.tsx`:

```tsx
'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** `n` cambia con cada aviso: si sale el mismo texto dos veces, se vuelve a animar. */
export type Aviso = { texto: string; arriba: boolean; n: number };

/**
 * H17: el aviso de «listo» (`.d2-av` de mas-2d.css): tarjeta blanca con línea fina, palomita y ✕. Abajo (sobre la
 * barra en celular; a la derecha en computadora), menos el de «ya canceló», que sale arriba. El contenedor está
 * siempre puesto para que el lector de pantalla diga el texto al aparecer.
 */
export function AvisoListo({ aviso, onClose }: { aviso: Aviso | null; onClose: () => void }) {
  return (
    <div role="status" className="contents">
      {aviso ? (
        <div
          key={aviso.n}
          data-aviso={aviso.arriba ? 'arriba' : 'abajo'}
          className={cn(
            'fixed inset-x-5 z-50 flex items-center gap-3 rounded-[20px] bg-(--a-card) py-3.5 pr-3.5 pl-[18px] text-sm leading-[1.4] font-medium shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)] motion-safe:animate-[a-sube_.5s_cubic-bezier(.16,1,.3,1)_both]',
            'lg:right-10 lg:left-auto lg:w-[440px]',
            aviso.arriba ? 'top-[calc(env(safe-area-inset-top)+16px)] lg:top-8' : 'bottom-[calc(env(safe-area-inset-bottom)+104px)] lg:bottom-8',
          )}
        >
          <Check aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          <button
            type="button"
            aria-label="Cerrar el aviso"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)] outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 8: Tu camino en línea (H7)**

Create `src/components/alumna/mis-clases/camino-linea.tsx`:

```tsx
'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ET } from '@/components/alumna/et';
import { caminoFaltaTexto } from '@/lib/alumna/mis-clases-textos';
import { cn } from '@/lib/utils';

const MARCAS = [1, 10, 25, 50, 75, 100];

/**
 * Tu camino dentro de Mis clases (H7, `caminoL` de mas-2d.js): una línea de 0 a 100 con las marcas de las metas. Se
 * llena cuando llega a la vista y otra vez si sale y regresa («si no se pierde totalmente el efecto»); con «reducir
 * movimiento», quieta (alumna.css, `.a-linea`). Toda la tarjeta lleva a Tu camino.
 */
export function CaminoLinea({ tomadas, siguiente, faltan, ultima }: { tomadas: number; siguiente: number | null; faltan: number; /** La meta más alta (`mis.camino.metas`), para «Más de 100 clases…». */ ultima: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisto(e.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const clases = `${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}`;
  return (
    <Link
      href="/mis-clases/camino"
      className="flex flex-col gap-3 rounded-[24px] bg-(--a-card) p-5 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className={ET}>Tu camino</span>
        <span className="text-sm text-(--a-txt2)">{clases}</span>
      </span>
      <span
        ref={ref}
        role="img"
        aria-label={`${clases} de 100`}
        data-visto={visto ? '' : undefined}
        className="a-linea relative block pb-[22px]"
        style={{ '--w': `${Math.min(tomadas, 100)}%` } as React.CSSProperties}
      >
        <span className="block h-1.5 overflow-hidden rounded-[3px] bg-ink/12">
          <u className="block h-full rounded-[3px] bg-ink no-underline" />
        </span>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-3.5">
          {MARCAS.map((m, i) => (
            <i
              key={m}
              style={i === 0 ? { left: 0 } : { left: `${m}%` }}
              className={cn(
                'absolute top-0 font-heading text-xs leading-[14px] not-italic',
                i === 0 ? '' : i === MARCAS.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
                m <= tomadas ? 'text-ink' : m === siguiente ? 'text-em' : 'text-(--a-txt2)',
              )}
            >
              {m}
            </i>
          ))}
        </span>
      </span>
      <span className="text-sm text-(--a-txt2)">{caminoFaltaTexto(faltan, siguiente, ultima)}</span>
      <span className="inline-flex items-center gap-1.5 self-end text-sm font-medium">
        Ver mi camino
        <ChevronRight aria-hidden className="size-4" strokeWidth={1.7} />
      </span>
    </Link>
  );
}
```

- [ ] **Step 9: El paquete (H4) y sus estados de pausa (H5)**

Create `src/components/alumna/mis-clases/paquete.tsx`:

```tsx
'use client';

import { Clock, Info, Layers } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { entendidoPausaAction, retirarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { aButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { Infinito } from '@/components/alumna/paquetes/boleto';
import { aTextLink } from '@/components/alumna/text-link';
import type { PaqueteVista, PausaAccion } from '@/lib/alumna/mis-clases-vista';
import { RETIRADA_TOAST } from '@/lib/alumna/mis-clases-textos';
import { cn } from '@/lib/utils';

type ConSolicitud = Extract<PausaAccion, { requestId: string }>;

/** «Retirar solicitud» y «Entendido»: lo que corre en la tarjeta. Al terminar, `refresh()` de la acción la repinta. */
function usePausaAcciones(onAviso: (texto: string) => void) {
  const [pendiente, setPendiente] = useState<ConSolicitud['id'] | null>(null);
  const [falla, setFalla] = useState<{ id: ConSolicitud['id']; mensaje: string | null } | null>(null);
  const [, startTransition] = useTransition();
  function correr(a: ConSolicitud) {
    setFalla(null);
    setPendiente(a.id);
    startTransition(async () => {
      const accion = a.id === 'retirar' ? retirarPausaAction : entendidoPausaAction;
      const r = await accion({ requestId: a.requestId }).catch(() => null);
      setPendiente(null);
      if (!r) return setFalla({ id: a.id, mensaje: null });
      if (!r.ok) return setFalla({ id: a.id, mensaje: r.message });
      if (a.id === 'retirar') onAviso(RETIRADA_TOAST);
    });
  }
  return { correr, pendiente, falla };
}
type Acc = ReturnType<typeof usePausaAcciones>;

const fallaId = (v: PaqueteVista) => `pausa-falla-${v.id}`;

function Falla({ v, acc }: { v: PaqueteVista; acc: Acc }) {
  if (!acc.falla) return null;
  return acc.falla.mensaje === null ? <ASinInternet id={fallaId(v)} /> : <AButtonError id={fallaId(v)}>{acc.falla.mensaje}</AButtonError>;
}

function Urge({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-em">
      <Clock aria-hidden className="size-4" strokeWidth={1.7} />
      {texto}
    </span>
  );
}

/** H5: el estado de la pausa, centrado. «Ya la usó» va en un solo renglón con el copo. */
function PausaTexto({ v }: { v: PaqueteVista }) {
  const p = v.pausa;
  if (!p) return null;
  const Icono = p.icono === 'info' ? Info : Copo;
  const icono = <Icono aria-hidden className={cn('size-4 shrink-0', p.icono === 'copo' && 'text-(--a-copo)')} strokeWidth={1.7} />;
  if (p.estado === null) {
    return (
      <p className="flex items-start justify-center gap-2 text-center text-sm text-(--a-txt2)">
        <span className="mt-0.5">{icono}</span>
        <span>{p.texto}</span>
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="inline-flex items-center gap-1.5 font-medium">
        {icono}
        {p.estado}
      </span>
      <p className="text-sm text-(--a-txt2)">{p.texto}</p>
    </div>
  );
}

/** El que espera en fila (H2): el título y su frase, los dos de `filaTexto` (tarea 24; revisión B2). */
function Despues({ d }: { d: PaqueteVista['despues'][number] }) {
  return (
    <div className="flex items-start gap-3 border-t border-(--a-hair) pt-3 text-left">
      <Layers aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.6} />
      <span className="flex flex-col gap-0.5">
        <b className="font-medium">{d.titulo}</b>
        <span className="text-sm text-(--a-txt2)">{d.detalle}</span>
      </span>
    </div>
  );
}

/** Una acción de la pausa en celular: ligas y botones chicos, centrados. */
function AccionCelular({ a, v, acc }: { a: PausaAccion; v: PaqueteVista; acc: Acc }) {
  const fallo = acc.falla && 'requestId' in a && acc.falla.id === a.id;
  switch (a.id) {
    case 'solicitud':
    case 'escribenos':
      return (
        <Link href={a.href} className={aTextLink}>
          {a.label}
        </Link>
      );
    case 'quitar':
      return (
        <Link href={a.href} scroll={false} className={aButton({ variant: 'outline', size: 'sm' })}>
          {a.label}
        </Link>
      );
    case 'retirar':
      return (
        <button type="button" className={cn(aTextLink, fallo && 'text-em')} disabled={acc.pendiente !== null} aria-describedby={fallo ? fallaId(v) : undefined} onClick={() => acc.correr(a)}>
          {acc.pendiente === 'retirar' ? 'Retirando…' : a.label}
        </button>
      );
    case 'entendido':
      return (
        <button type="button" className={aButton({ variant: 'outline', size: 'sm' })} disabled={acc.pendiente !== null} aria-describedby={fallo ? fallaId(v) : undefined} onClick={() => acc.correr(a)}>
          {a.label}
        </button>
      );
  }
}

/**
 * Celular (H4, `paqCel` con «solo el número»): el número, «clases te quedan», «de 8 · Vence el 30 dic» y el copo
 * redondo de 44 px; «Vence en 2 días» y «Ver paquetes» en su renglón; abajo, el estado de la pausa y la fila.
 */
export function PaqueteCelular({ v, onAviso }: { v: PaqueteVista; onAviso: (texto: string) => void }) {
  const acc = usePausaAcciones(onAviso);
  return (
    <section aria-label="Tu paquete" className="flex flex-col gap-3.5 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow)">
      <div className="flex items-center gap-3.5">
        <b className="shrink-0 font-heading text-[52px] leading-[.9] font-normal tracking-[-.02em]">{v.num === null ? <Infinito className="h-8 w-16" /> : v.num}</b>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="font-medium">{v.a}</b>
          <span className="text-sm text-(--a-txt2)">{v.sub}</span>
        </span>
        {v.congelar ? (
          <Link
            href="/congelar"
            aria-label="Congelar tu paquete"
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)] outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ink"
          >
            <Copo aria-hidden className="size-6 text-(--a-copo)" strokeWidth={1.3} />
          </Link>
        ) : null}
      </div>
      {v.urge || v.verPaquetes ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {v.urge ? <Urge texto={v.urge} /> : <span />}
          {v.verPaquetes ? (
            <Link href="/paquetes" className={aButton({ size: 'sm' })}>
              Ver paquetes
            </Link>
          ) : null}
        </div>
      ) : null}
      {v.pausa ? (
        <div className="flex flex-col items-center gap-2 border-t border-(--a-hair) pt-3">
          <PausaTexto v={v} />
          {v.acciones.length > 0 ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
                {v.acciones.map((a) => (
                  <AccionCelular key={a.id} a={a} v={v} acc={acc} />
                ))}
              </div>
              <Falla v={v} acc={acc} />
            </div>
          ) : null}
        </div>
      ) : null}
      {v.despues.map((d) => (
        <Despues key={d.titulo} d={d} />
      ))}
    </section>
  );
}

const CELDA =
  'flex min-h-[52px] flex-1 items-center justify-center gap-2 px-2 text-sm font-medium whitespace-nowrap outline-none not-first:border-l not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:text-(--a-txt2)';

/** Una celda del pie en computadora, como el pie del boleto de Paquetes. */
function AccionPie({ a, v, acc }: { a: PausaAccion; v: PaqueteVista; acc: Acc }) {
  const fallo = acc.falla && 'requestId' in a && acc.falla.id === a.id;
  if ('href' in a) {
    return (
      <Link href={a.href} scroll={false} className={CELDA}>
        {a.id === 'quitar' ? <Copo aria-hidden className="size-4 text-(--a-copo)" strokeWidth={1.7} /> : null}
        {a.label}
      </Link>
    );
  }
  return (
    <button type="button" className={cn(CELDA, fallo && 'text-em')} disabled={acc.pendiente !== null} aria-describedby={fallo ? fallaId(v) : undefined} onClick={() => acc.correr(a)}>
      {a.id === 'retirar' && acc.pendiente === 'retirar' ? 'Retirando…' : a.label}
    </button>
  );
}

/**
 * Computadora (H4, `railK`): en la columna, el número a 88 px, una ficha por clase, «Vence en 2 días», el estado de
 * la pausa y la fila; abajo, un pie de botones como el del boleto de Paquetes.
 */
export function PaqueteColumna({ v, onAviso }: { v: PaqueteVista; onAviso: (texto: string) => void }) {
  const acc = usePausaAcciones(onAviso);
  const hayPie = v.verPaquetes || v.acciones.length > 0 || v.congelar;
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)">
        <div className="flex flex-col gap-4 px-6 pt-6 pb-[22px]">
          <div className="flex items-center gap-4">
            <b className="font-heading text-[88px] leading-[.9] font-normal tracking-[-.03em]">{v.num === null ? <Infinito className="h-12 w-24" /> : v.num}</b>
            <span className="flex flex-col gap-0.5">
              <b className="text-[18px] font-medium">{v.a}</b>
              <span className="text-sm text-(--a-txt2)">{v.subPc}</span>
              <span className="text-sm text-(--a-txt2)">{v.vence}</span>
            </span>
          </div>
          {v.fichas ? (
            <div role="img" aria-label={`${v.fichas.llenas} de ${v.fichas.de} clases`} className="flex flex-wrap gap-2">
              {Array.from({ length: v.fichas.de }, (_, i) => (
                <i key={i} className={cn('size-6 rounded-full', i < (v.fichas?.llenas ?? 0) ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.25)]')} />
              ))}
            </div>
          ) : null}
          {v.urge ? <Urge texto={v.urge} /> : null}
          {v.pausa ? (
            <div className="border-t border-(--a-hair) pt-3">
              <PausaTexto v={v} />
            </div>
          ) : null}
          {v.despues.map((d) => (
            <Despues key={d.titulo} d={d} />
          ))}
        </div>
        {hayPie ? (
          <div className="flex border-t border-(--a-hair)">
            {v.verPaquetes ? (
              <Link href="/paquetes" className={CELDA}>
                Ver paquetes
              </Link>
            ) : null}
            {v.acciones.map((a) => (
              <AccionPie key={a.id} a={a} v={v} acc={acc} />
            ))}
            {v.congelar ? (
              <Link href="/congelar" className={CELDA}>
                <Copo aria-hidden className="size-4 text-(--a-copo)" strokeWidth={1.7} />
                Congelar
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
      <Falla v={v} acc={acc} />
    </div>
  );
}
```

- [ ] **Step 10: «¿Quitamos la pausa?» (H6)**

Create `src/components/alumna/mis-clases/quitar-pausa.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { quitarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { AModal, AModalTitle } from '@/components/alumna/modal';
import { ATextLink } from '@/components/alumna/text-link';
import { quitarFechaCambio, quitarTextos, quitarToast } from '@/lib/alumna/mis-clases-textos';

/**
 * H6 (`hojaQP` de mas-2d.js): se confirma ahí mismo, en una ventana centrada, con el texto en una tarjeta blanca. La
 * fecha nueva ya viene del servidor (`venceSiQuita`). Se abre con `/mis-clases?quitar=pausa` (también desde Elegir
 * lugar, tarea 26). Todos los textos salen de `quitarTextos` (tarea 24; revisión, menor 10). `sinEmpezar`: la pausa
 * aceptada todavía no empieza (revisión C3): «Pausa aceptada» y «Tu paquete vuelve a vencer el…».
 * Al confirmar manda la fecha que le dijo (`expectedExpiry`). Si cambió mientras tanto (reservó en otra pestaña), no se
 * quitó (`fecha_cambio`, decidido por el usuario el 2026-12-04): la ventana sigue abierta, su texto dice la fecha
 * nueva y junto al botón sale `quitarFechaCambio` con `AButtonError` (16 px, como los otros errores); confirma otra vez
 * con la nueva. Fable revisa ese texto en la fidelidad de la tarea 17 (paso 7).
 */
export function QuitarPausa({ requestId, venceSiQuita, sinEmpezar, onHecho }: { requestId: string; venceSiQuita: string; sinEmpezar: boolean; onHecho: (texto: string) => void }) {
  const router = useRouter();
  const [falla, setFalla] = useState<'red' | 'servidor' | 'fecha' | null>(null);
  // La fecha que le dice la ventana: la del servidor al abrir, o la nueva si cambió al confirmar.
  const [vence, setVence] = useState(venceSiQuita);
  const [pending, startTransition] = useTransition();
  const t = quitarTextos(vence, sinEmpezar);
  // El dibujo pone en cursiva la última palabra del título («¿Quitamos la *pausa?*»).
  const corte = t.title.lastIndexOf(' ') + 1;
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  function quitar() {
    setFalla(null);
    startTransition(async () => {
      const r = await quitarPausaAction({ requestId, expectedExpiry: vence }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) return setFalla('servidor');
      if (!r.data.ok) {
        setVence(r.data.newExpiry);
        return setFalla('fecha');
      }
      onHecho(quitarToast(r.data.newExpiry));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  return (
    <AModal open onClose={cerrar} className="gap-5 px-6 pt-7 pb-6 lg:w-[440px] lg:px-9 lg:pt-8 lg:pb-7">
      <div className="flex flex-col gap-1.5 pr-12">
        <p className={ET}>{t.eyebrow}</p>
        <AModalTitle className="font-heading text-[28px] leading-[1.1] font-normal tracking-[-0.02em]">
          {t.title.slice(0, corte)}
          <em>{t.title.slice(corte)}</em>
        </AModalTitle>
      </div>
      <div className="flex flex-col gap-3 rounded-[20px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
        <p>{t.texto}</p>
        <p className="flex items-start gap-2 text-sm text-(--a-txt2)">
          <Copo aria-hidden className="mt-0.5 size-4 shrink-0 text-(--a-copo)" strokeWidth={1.7} />
          <span>{t.nota}</span>
        </p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <AButton block loading={pending} failed={falla !== null} onClick={quitar} aria-describedby={falla ? 'quitar-falla' : undefined}>
          {pending ? t.ocupado : t.confirm}
        </AButton>
        {falla === 'red' ? (
          <ASinInternet id="quitar-falla" />
        ) : falla === 'servidor' ? (
          <AButtonError id="quitar-falla">{t.error}</AButtonError>
        ) : falla === 'fecha' ? (
          <AButtonError id="quitar-falla">{quitarFechaCambio(vence)}</AButtonError>
        ) : null}
        <ATextLink onClick={cerrar} disabled={pending}>
          {t.keep}
        </ATextLink>
      </div>
    </AModal>
  );
}
```

- [ ] **Step 11: Las clases: la próxima, «Después», los boletos y sin clases**

Create `src/components/alumna/mis-clases/clases.tsx`:

```tsx
import { CalendarDays, ChevronRight, Clock, Ticket } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { aTextLink } from '@/components/alumna/text-link';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { claseEstado, diaCorto, diaLargo, type vacio } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Coach = Pick<CoachView, 'short' | 'photo'>;
type Props = { c: MiClase; coach: Coach; today: string; cancelarHoras: number };

const abrir = (c: MiClase) => `/mis-clases?clase=${c.bookingId}`;

function Pastilla({ c, cancelarHoras }: Pick<Props, 'c' | 'cancelarHoras'>) {
  const e = claseEstado(c, cancelarHoras);
  if (!e) return null;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', e.tierra ? 'text-em' : 'text-(--a-txt2)')}>
      <Clock aria-hidden className="size-4" strokeWidth={1.7} />
      {e.texto}
    </span>
  );
}

const Circulo = () => (
  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]">
    <ChevronRight className="size-4" strokeWidth={1.7} />
  </span>
);

/** Celular: «Tu próxima clase», en grande (acomodo A). Toda la parte de abajo abre «Tu clase». */
export function ProximaCelular({ c, coach, today, cancelarHoras }: Props) {
  return (
    <section aria-labelledby="proxima-t" className="flex flex-col gap-3.5 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow)">
      <p id="proxima-t" className={ET}>
        Tu próxima clase
      </p>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={coach} size="l" />
        <span className="flex min-w-0 flex-col gap-1">
          <Hora time={c.time} className="text-[40px] leading-none" />
          <b className="font-medium">{diaLargo(c.date, today)}</b>
          <span className="text-sm text-(--a-txt2)">
            Con {coach.short} · reformer {c.reformer}
          </span>
          <Pastilla c={c} cancelarHoras={cancelarHoras} />
        </span>
      </div>
      {c.puede.cambiarLugar ? (
        <Link href={abrir(c)} scroll={false} className="flex items-center justify-between gap-3 rounded-sm border-t border-(--a-hair) pt-3.5 text-sm text-(--a-txt2) outline-none focus-visible:ring-2 focus-visible:ring-ink">
          Toca para cambiarla o cancelarla
          <Circulo />
        </Link>
      ) : null}
    </section>
  );
}

/** Celular: las demás, en «Después», con su cuenta. */
export function DespuesCelular({ clases, coachDe, today, cancelarHoras }: { clases: MiClase[]; coachDe: (c: MiClase) => Coach; today: string; cancelarHoras: number }) {
  return (
    <section aria-labelledby="despues-t" className="flex flex-col rounded-[24px] bg-(--a-card) px-5 pt-4 pb-2 shadow-(--a-card-shadow)">
      <div className="flex items-center justify-between pb-2">
        <h2 id="despues-t" className="font-heading text-[22px] leading-tight font-normal">
          Después
        </h2>
        <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-semibold text-background">{clases.length}</span>
      </div>
      {clases.map((c) => {
        const coach = coachDe(c);
        const cuerpo = (
          <>
            <CoachAvatar coach={coach} size="s" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-medium">{`${diaCorto(c.date, today)} · ${timeLabel(c.time)}`}</b>
              <span className="text-sm text-(--a-txt2)">
                Con {coach.short} · lugar {c.reformer}
              </span>
              <Pastilla c={c} cancelarHoras={cancelarHoras} />
            </span>
          </>
        );
        const fila = 'flex items-center gap-3 border-t border-(--a-hair) py-3 text-left';
        return c.puede.cambiarLugar ? (
          <Link key={c.bookingId} href={abrir(c)} scroll={false} className={cn(fila, 'rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ink')}>
            {cuerpo}
            <Circulo />
          </Link>
        ) : (
          <div key={c.bookingId} className={fila}>
            {cuerpo}
          </div>
        );
      })}
    </section>
  );
}

/** Computadora: cada clase en su boleto (`bolPc`): la clase, el reformer y «Cambiar» / «Cancelar». */
export function ClaseBoleto({ c, coach, today, cancelarHoras }: Props) {
  const cuando = `${diaLargo(c.date, today).toLowerCase()} a las ${timeLabel(c.time)}`;
  return (
    <article className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-6 rounded-[24px] bg-(--a-card) px-6 py-5 shadow-(--a-card-shadow)">
      <div className="flex items-center gap-4">
        <CoachAvatar coach={coach} size="m" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={ET}>{diaCorto(c.date, today)}</span>
          <Hora time={c.time} />
          <span className="text-sm text-(--a-txt2)">Con {coach.short}</span>
          <Pastilla c={c} cancelarHoras={cancelarHoras} />
        </span>
      </div>
      <div className="flex flex-col items-center border-l border-(--a-hair) pl-6">
        <p className={ET}>Reformer</p>
        <span className="font-heading text-[40px] leading-none">{c.reformer}</span>
      </div>
      <div className="flex min-w-[112px] flex-col items-center gap-1">
        {c.puede.cambiarLugar ? (
          <>
            <Link href={abrir(c)} scroll={false} aria-label={`Cambiar tu clase de ${cuando}`} className={aButton({ variant: 'outline', size: 'sm' })}>
              Cambiar
            </Link>
            <Link href={`/mis-clases?cancelar=${c.bookingId}`} scroll={false} aria-label={`Cancelar tu clase de ${cuando}`} className={aTextLink}>
              Cancelar
            </Link>
          </>
        ) : null}
      </div>
    </article>
  );
}

/** Sin clases reservadas (`vacioD`). */
export function SinClases({ v }: { v: ReturnType<typeof vacio> }) {
  const Icono = v.icono === 'boleto' ? Ticket : CalendarDays;
  return (
    <section className="flex flex-col items-center gap-3.5 rounded-[24px] bg-(--a-card) px-5 py-7 text-center shadow-(--a-card-shadow)">
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-background">
        <Icono className="size-5" strokeWidth={1.6} />
      </span>
      <p>{v.texto}</p>
      {v.accion ? (
        <Link href={v.accion.href} className={aButton({ size: 'sm' })}>
          {v.accion.label}
        </Link>
      ) : null}
    </section>
  );
}
```

(`import { type vacio }` importa solo el tipo de la función; si `P lint` lo marca, cambiar por `import type { vacio } from …` en un renglón aparte.)

- [ ] **Step 12: «Tu clase» y cambiar de lugar (H8)**

Create `src/components/alumna/mis-clases/tu-clase.tsx`:

```tsx
'use client';

import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cambiarLugarAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { ANotice } from '@/components/alumna/notice';
import { Salon } from '@/components/alumna/reservar/salon';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import type { Seat } from '@/lib/alumna/clase';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { lugarToast } from '@/lib/alumna/mis-clases-textos';
import { diaLargo, lugarFalla, lugarGanado, tuClaseTarde } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';

export type TuClaseDatos = { clase: MiClase; seats: Seat[]; coach: CoachView; duration: number };

/**
 * «Tu clase» (H8, `PINTA.tucl`): hoja en celular y ventana de 560 px en computadora (`ASheet size="lg"`). El salón con
 * «Tuyo», «Nuevo» y «El de ahora»; «Cambiar al lugar N» solo sale al elegir otro. Tarde se puede cambiar de lugar,
 * no de clase (lectura 4). Abajo, «Cambiar a otra clase» (tarea 14) y «Cancelar la clase» (tarea 13).
 */
export function TuClase({ datos, today, cancelarHoras, onHecho }: { datos: TuClaseDatos; today: string; cancelarHoras: number; onHecho: (texto: string) => void }) {
  const router = useRouter();
  const { clase: c, seats, coach, duration } = datos;
  const mine = seats.find((s) => s.number === c.reformer)?.id ?? null;
  const [chosen, setChosen] = useState<string | null>(mine);
  const [recien, setRecien] = useState<{ id: string; number: number } | null>(null);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  const [pending, startTransition] = useTransition();
  const nuevo = chosen && chosen !== mine ? (seats.find((s) => s.id === chosen) ?? null) : null;
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  function elegir(id: string) {
    setChosen(id);
    setRecien(null);
    setFalla(null);
  }

  function cambiar() {
    if (!nuevo) return;
    setFalla(null);
    startTransition(async () => {
      const r = await cambiarLugarAction({ bookingId: c.bookingId, reformerId: nuevo.id }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) return setFalla('servidor');
      if (r.data.kind === 'tomado') {
        // Le ganaron: sigue en el suyo, el que pidió sale «Ocupado» y el salón se vuelve a leer.
        setRecien({ id: nuevo.id, number: nuevo.number });
        setChosen(mine);
        router.refresh();
        return;
      }
      onHecho(lugarToast(r.data.reformerNumber));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  return (
    <ASheet open onClose={cerrar} size="lg">
      <ASheetHeader
        compact
        step={<p className={ET}>{`${diaLargo(c.date, today)} · ${timeLabel(c.time)}`}</p>}
        title={
          <>
            Tu <em>clase.</em>
          </>
        }
      />
      <div className="flex flex-wrap justify-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-2 text-sm font-medium">
          <CoachAvatar coach={coach} size="xs" className="size-6" />
          {coach.short}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
          <Clock aria-hidden className="size-4" strokeWidth={1.6} />
          {duration} min
        </span>
      </div>
      {recien ? <ANotice tone="error">{lugarGanado(recien.number, c.reformer)}</ANotice> : null}
      <Salon seats={seats} chosen={chosen} mine={mine} recien={recien?.id ?? null} onChoose={elegir} disabled={pending}>
        <p className="text-center text-sm leading-[1.45] text-(--a-txt2)">
          {nuevo ? (
            <>
              Cambias del reformer {c.reformer} al <b className="font-medium text-ink">reformer {nuevo.number}</b>
            </>
          ) : (
            <>
              Tienes el <b className="font-medium text-ink">reformer {c.reformer}</b>. Toca otro para cambiarlo.
            </>
          )}
        </p>
      </Salon>
      {c.puede.cambiarClase ? null : <ANotice icon={Clock}>{tuClaseTarde(cancelarHoras)}</ANotice>}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {nuevo ? (
          <>
            <AButton block loading={pending} failed={falla !== null} onClick={cambiar} aria-describedby={falla ? 'lugar-falla' : undefined}>
              {pending ? 'Cambiando…' : `Cambiar al lugar ${nuevo.number}`}
            </AButton>
            {falla === 'red' ? <ASinInternet id="lugar-falla" /> : falla === 'servidor' ? <AButtonError id="lugar-falla">{lugarFalla(c.reformer)}</AButtonError> : null}
          </>
        ) : null}
        <div className="flex w-full flex-wrap justify-center gap-x-7">
          {c.puede.cambiarClase ? (
            <Link href={`/mis-clases/cambiar/${c.bookingId}`} className={aTextLink}>
              Cambiar a otra clase
            </Link>
          ) : null}
          <Link href={`/mis-clases?cancelar=${c.bookingId}`} replace scroll={false} className={aTextLink}>
            Cancelar la clase
          </Link>
        </div>
      </div>
    </ASheet>
  );
}
```

- [ ] **Step 13: La pantalla entera**

Create `src/components/alumna/mis-clases/mis-clases-vista.tsx`:

```tsx
'use client';

import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { AppColumns } from '@/components/alumna/shell';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase, MisClases } from '@/lib/alumna/mis-clases';
import { enPausaHoy, notaCambia, paquetesVista, vacio } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';
import { AvisoListo, type Aviso } from './aviso-listo';
import { CaminoLinea } from './camino-linea';
import { ClaseBoleto, DespuesCelular, ProximaCelular, SinClases } from './clases';
import { PaqueteCelular, PaqueteColumna } from './paquete';
import { QuitarPausa } from './quitar-pausa';
import { TuClase, type TuClaseDatos } from './tu-clase';

type Props = {
  mis: MisClases;
  coaches: CoachView[];
  today: string;
  /** `?clase=<bookingId>`: «Tu clase» con su salón. */
  tuClase: TuClaseDatos | null;
  /** `?quitar=pausa` con una pausa aceptada. `sinEmpezar`: todavía no empieza (revisión C3). */
  quitar: { requestId: string; venceSiQuita: string; sinEmpezar: boolean } | null;
};

/**
 * Mis clases (2d, `misArm` de mas-2d.js). Celular: la próxima en grande, el paquete, «Después», (la lista de espera
 * del 2e) y Tu camino. Computadora: un boleto por clase y Tu camino a la izquierda; el paquete y la nota a la
 * derecha. Los avisos de «listo» viven aquí: la página se repinta (`refresh()`) sin perderlos.
 */
export function MisClasesVista({ mis, coaches, today, tuClase, quitar }: Props) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = (texto: string, arriba = false) => setAviso((a) => ({ texto, arriba, n: (a?.n ?? 0) + 1 }));
  const coachDe = (c: MiClase) => coaches.find((x) => x.id === c.coachId) ?? { short: c.coachName.split(' ')[0], photo: null };
  const paquetes = paquetesVista(mis, today);
  const sin = vacio(mis, today);
  const h = mis.reglas.cancelarHoras;
  const [primera, ...resto] = mis.proximas;
  const camino = (
    <CaminoLinea tomadas={mis.camino.tomadas} siguiente={mis.camino.siguiente} faltan={mis.camino.faltan} ultima={mis.camino.metas.at(-1)?.n ?? 100} />
  );

  return (
    <>
      <AppColumns
        railDesktopOnly
        railLabel="Tu paquete"
        rail={
          <>
            {paquetes.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className={ET}>Tu paquete</p>
                {paquetes.map((p) => (
                  <PaqueteColumna key={p.id} v={p} onAviso={avisar} />
                ))}
              </div>
            ) : null}
            <p className="flex items-start gap-2 text-sm text-(--a-txt2)">
              <ArrowLeftRight aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.6} />
              {notaCambia(h)}
            </p>
          </>
        }
      >
        <Marca className="lg:hidden" />
        <header className="contents lg:flex lg:items-end lg:justify-between lg:gap-6">
          <div className="lg:flex lg:flex-col lg:gap-1.5">
            <p className={cn(ET, 'hidden lg:block')}>Tus reservas y tu paquete</p>
            <h1 className="sr-only font-heading leading-[1.1] tracking-[-0.025em] lg:not-sr-only lg:text-[40px]">
              Mis <em>clases</em>
            </h1>
          </div>
          {mis.sinPaquete || enPausaHoy(mis.paquetes, today) ? null : (
            <Link href="/" className={cn(aButton({ size: 'sm' }), 'hidden lg:inline-flex')}>
              Reservar otra clase
            </Link>
          )}
        </header>

        {/* Celular */}
        <div className="flex flex-col gap-4 lg:hidden">
          {primera ? <ProximaCelular c={primera} coach={coachDe(primera)} today={today} cancelarHoras={h} /> : <SinClases v={sin} />}
          {paquetes.map((p) => (
            <PaqueteCelular key={p.id} v={p} onAviso={avisar} />
          ))}
          {resto.length > 0 ? <DespuesCelular clases={resto} coachDe={coachDe} today={today} cancelarHoras={h} /> : null}
          {/* 2e-espera: aquí va «Lista de espera» (`espera-mis`), con `mis.espera`. */}
          {camino}
        </div>

        {/* Computadora */}
        <div className="hidden flex-col gap-6 lg:flex">
          {mis.proximas.length > 0 ? (
            <section aria-label="Tus clases" className="flex flex-col gap-4">
              {mis.proximas.map((c) => (
                <ClaseBoleto key={c.bookingId} c={c} coach={coachDe(c)} today={today} cancelarHoras={h} />
              ))}
            </section>
          ) : (
            <SinClases v={sin} />
          )}
          {/* 2e-espera: aquí va «Lista de espera» (`espera-mis`), con `mis.espera`. */}
          {camino}
        </div>
      </AppColumns>

      {tuClase ? <TuClase key={tuClase.clase.bookingId} datos={tuClase} today={today} cancelarHoras={h} onHecho={(t) => avisar(t)} /> : null}
      {quitar ? (
        <QuitarPausa key={quitar.requestId} requestId={quitar.requestId} venceSiQuita={quitar.venceSiQuita} sinEmpezar={quitar.sinEmpezar} onHecho={(t) => avisar(t)} />
      ) : null}
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
    </>
  );
}
```

(`camino` se pinta dos veces, una por ancho; la que está oculta con `hidden` no entra al lector de pantalla ni al IntersectionObserver. Es como Tu cuenta: celular y computadora en la misma página, sin duplicar datos.)

Create `src/app/alumna/(app)/mis-clases/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { MisClasesVista } from '@/components/alumna/mis-clases/mis-clases-vista';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { coachViews } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Mis clases' };

type Busqueda = { clase?: string | string[]; cancelar?: string | string[]; quitar?: string | string[] };

/**
 * Mis clases. Lo que se abre encima va en la dirección: `?clase=<bookingId>` («Tu clase», con su salón leído aquí),
 * `?quitar=pausa` («¿Quitamos la pausa?») y `?cancelar=<bookingId>` (tarea 13). Una dirección que ya no aplica (la
 * clase ya empezó, no hay pausa que quitar) solo enseña la pantalla.
 */
export default async function MisClasesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const alumna = await requireAlumna();
  const now = new Date();
  const sp = await searchParams;
  const mis = await loadMisClases(db, alumna.id, now);
  const coaches = await coachViews(db, [...new Set(mis.proximas.map((c) => c.coachId))]);

  const abierta = typeof sp.clase === 'string' ? (mis.proximas.find((c) => c.bookingId === sp.clase && c.puede.cambiarLugar) ?? null) : null;
  const salon = abierta ? await loadClase(db, abierta.classId, alumna.id, now) : null;
  const pausa = sp.quitar === 'pausa' ? mis.paquetes.map((p) => p.pausa).find((p) => p?.estado === 'pausa') : undefined;
  const today = studioDate(now);

  return (
    <MisClasesVista
      mis={mis}
      coaches={coaches}
      today={today}
      tuClase={abierta && salon ? { clase: abierta, seats: salon.seats, coach: salon.coach, duration: salon.duration } : null}
      quitar={pausa?.estado === 'pausa' ? { requestId: pausa.requestId, venceSiQuita: pausa.venceSiQuita, sinEmpezar: pausa.from > today } : null}
    />
  );
}
```

- [ ] **Step 14: Tipos, lint y las pruebas de lógica**

Run: `P exec tsc --noEmit`
Expected: sin errores. Los que pueden salir: `Infinito` sin export (el 2c lo exporta desde `boleto.tsx`; si cambió de lugar, importarlo de ahí), `ATextLink` sin `disabled` (es un `<button>`: lo acepta), o `MisClases.reglas` sin `ilimitadoPorDia` (ver «Cambios al acuerdo»: sumarlo en `loadMisClases`, `reglas: { cancelarHoras, ilimitadoTardeGastaDia, venceAvisoDias, ilimitadoPorDia }`, y su prueba de `tests/alumna-mis-clases.test.ts` si compara `reglas` completo).

Run: `P lint`, `P test tests/alumna-mis-clases-vista.test.ts tests/alumna-mis-clases.test.ts`
Expected: limpio y PASS.

- [ ] **Step 15: Las alumnas de Mis clases y las pruebas de navegador**

Revisión C9 (2026-12-04): las pruebas de navegador de la 12 y la 13 ya no usan `ALUMNA` (Sofía, la del 2c): cancelan clases y romperían las del 2c si se corren juntas. Desde aquí usan su propia alumna por ancho (`misclases-cel` y `misclases-compu`). Los datos y la sesión que antes ponía la tarea 17 se ponen aquí; la 17 suma las demás alumnas del 2d en el mismo bloque.

1. **Los datos.** En `scripts/e2e-prepare.ts`, el import de `node:fs` pasa a `import { mkdirSync, rmSync, writeFileSync } from 'node:fs';` y, justo antes de `// Fotos para subir desde el navegador (no van a git).`, agregar:

```ts
    // El 2d (tareas 12 y 17): cada prueba de navegador que cambia algo tiene su alumna por ancho; las que solo miran se
    // comparten. `fechas` (de mañana en adelante, con clases): de la 0 a la 3 son del 2c; el 2d usa de la 4 en adelante.
    // Las pruebas leen ids, fechas y textos de tests/e2e/fixtures/datos-2d.json.
    const alumnaDe = (id: string) => ({ kind: 'alumna', id }) as const;
    const nueva2d = async (email: string, name: string) => {
      const a = otra(email, name);
      await db.insert(student).values(a);
      return a.id;
    };
    const coaches2d = await db.select({ id: teamMember.id }).from(teamMember).orderBy(asc(teamMember.name)).limit(2);
    const delDia = async (fecha: string, cual: 'primera' | 'ultima') => {
      const [c] = await db
        .select({ id: classSession.id })
        .from(classSession)
        .where(eq(classSession.localDate, fecha))
        .orderBy(cual === 'primera' ? asc(classSession.startsAt) : desc(classSession.startsAt))
        .limit(1);
      return c.id;
    };
    const datos2d: Record<string, unknown> = {};

    for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
      // Mis clases (12, 13 y 17): paquete de 12 y tres clases (le quedan 9). Dos a más de 6 horas, el mismo día (la
      // 12 cambia de lugar en la última; la 13 la cancela a tiempo) y una que empieza en unas 3 horas, su próxima (la
      // 13 abre la ventana de tarde; la 17 cancela las dos que quedan).
      const mc = await nueva2d(`misclases-${ancho}@prueba.mx`, 'Mía');
      await grantPackage(db, sistema, { studentId: mc, typeKey: '12' }, ahora);
      await book(db, alumnaDe(mc), { studentId: mc, classId: await delDia(fechas[4 + i], 'primera') }, ahora);
      await book(db, alumnaDe(mc), { studentId: mc, classId: await delDia(fechas[4 + i], 'ultima') }, ahora);
      // A una hora con minutos que ninguna clase del horario usa (empiezan en punto): no choca con `class_session_start_idx`.
      const inicio = new Date(ahora.getTime() + 3 * 3_600_000);
      inicio.setUTCMinutes(i === 0 ? 17 : 47, 0, 0);
      const [cerca] = await db.insert(classSession).values({ localDate: studioDate(inicio), startsAt: inicio, durationMinutes: 50, coachId: coaches2d[0].id }).returning({ id: classSession.id });
      await book(db, alumnaDe(mc), { studentId: mc, classId: cerca.id }, ahora);
    }

    // Las demás alumnas del 2d (tarea 17) van aquí.

    mkdirSync(FIXTURES, { recursive: true });
    writeFileSync(`${FIXTURES}/datos-2d.json`, JSON.stringify(datos2d, null, 2));
```

Notas:
- `otra`, `fechas`, `grantPackage`, `book`, `sistema`, `ahora`, `studioDate`, `asc`, `eq`, `student`, `teamMember` y `classSession` son los del 2c (más arriba en el mismo archivo); si falta `desc`, se suma al import de `drizzle-orm`. Si `fechas` tiene menos de 12 días, tomar `fechas.at(-1)` y el anterior para los índices que falten.
- Cada día del horario tiene al menos dos clases (8 AM y 6 PM): `primera` y `ultima` son clases distintas.
- Revisar que `tests/e2e/fixtures/` esté en `.gitignore` (ahí ya van las fotos de prueba).

2. **La sesión.** Al final de `tests/e2e/alumna-helpers.ts`:

```ts
/** Las alumnas del 2d (scripts/e2e-prepare.ts, tareas 12 y 17). Su sesión la guarda mis-clases.alumna.setup.ts. */
export const auth2d = (nombre: string) => `tests/e2e/.auth/2d-${nombre}.json`;
/** Una por ancho (`<nombre>-cel` y `<nombre>-compu`). La tarea 17 suma las suyas. */
const POR_ANCHO_2D = ['misclases'];
/** Una sola, para los dos anchos. La tarea 17 suma las suyas. */
const UNA_2D: string[] = [];
export const CORREOS_2D: Record<string, string> = Object.fromEntries([
  ...POR_ANCHO_2D.flatMap((n) => ['cel', 'compu'].map((a) => [auth2d(`${n}-${a}`), `${n}-${a}@prueba.mx`])),
  ...UNA_2D.map((n) => [auth2d(n), `${n}@prueba.mx`]),
]);
```

Create `tests/e2e/mis-clases.alumna.setup.ts` (lo corre el proyecto `alumna-preparar`: su `testMatch` es `alumna\.setup\.ts`):

```ts
import { expect, test as setup } from '@playwright/test';
import { CORREOS_2D, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Las alumnas del 2d entran una sola vez y se guarda su sesión. No se espera un título: a las de la meta (tarea 17) les
// sale la ventana de la meta encima (y no se toca, para que sus pruebas la vean).
for (const [archivo, correo] of Object.entries(CORREOS_2D)) {
  setup(`entra ${correo}`, async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await page.context().storageState({ path: archivo });
  });
}
```

3. **Las pruebas.** Create `tests/e2e/mis-clases.alumna.ts`. Cada ancho tiene su alumna; la del otro ancho se salta. El archivo se corre entero y en orden (`workers: 1`): la 13 y la 17 suman sus pruebas al final y cuentan con lo que dejaron las de antes (**avisar al usuario antes**: puerto 3100):

```ts
import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, aireDelError, auth2d, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';
const paquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

/** Abre «Tu clase» de la última clase a tiempo (la alumna tiene dos a más de 6 horas). */
async function abrirTuClase(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cambiar tu clase de / }).last().click();
  else await page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ }).last().click();
  await expect(page).toHaveURL(/\/mis-clases\?clase=/);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText('Tu clase.')).toBeVisible();
  return hoja;
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Mis clases (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('sus clases, su paquete y Tu camino', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
      if (!esComputadora(page)) await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(paquete(page).getByText(/^(clases? te queda|una clase por día)/).first()).toBeVisible();
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole('img', { name: /clases? de 100$/ }).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('link', { name: /Ver mi camino/ }).filter({ visible: true })).toHaveAttribute('href', '/mis-clases/camino');
      await revisarAccesibilidad(page);
    });

    test('cambiar de lugar: el botón sale al elegir otro, y el aviso de «listo» abajo', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await expect(hoja.getByRole('button', { name: /^Cambiar al lugar/ })).toHaveCount(0);
      await expect(hoja.getByRole('button', { name: /, el tuyo$/ })).toHaveCount(1);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await expect(hoja.getByRole('button', { name: /, el nuevo$/ })).toHaveCount(1);
      await expect(hoja.getByRole('button', { name: /, el que tienes$/ })).toHaveCount(1);
      await revisarAccesibilidad(page);
      await hoja.getByRole('button', { name: /^Cambiar al lugar \d+$/ }).click();
      const aviso = page.getByRole('status').filter({ hasText: /^Listo: ahora tienes el lugar \d+\.$/ });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await aviso.getByRole('button', { name: 'Cerrar el aviso' }).click();
      await expect(aviso).toHaveCount(0);
    });

    test('sin internet al cambiar de lugar: el aviso a 16 px del botón (H15)', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await context.setOffline(true);
      try {
        await hoja.getByRole('button', { name: /^Cambiar al lugar/ }).click();
        const error = hoja.getByRole('alert').filter({ hasText: SIN_INTERNET });
        await expect(error).toBeVisible();
        expect((await aireDelError(error)).arriba).toBe(16);
      } finally {
        await context.setOffline(false);
      }
    });

    test('una dirección que ya no aplica solo enseña la pantalla', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases?quitar=pausa');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await visit(page, '/mis-clases?clase=no-existe');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });
}
```

Run: `P exec playwright test tests/e2e/mis-clases.alumna.setup.ts tests/e2e/mis-clases.alumna.ts` (el servidor de pruebas, `e2e:server`, corre `scripts/e2e-prepare.ts` al arrancar: trae a las alumnas nuevas)
Expected: PASS en los dos anchos.

Los estados de la pausa (En revisión, En pausa con «Quitar la pausa», Pausa aceptada, No se pudo, ya la usó) en el navegador los prueba la tarea 17 con sus alumnas; su lógica ya la cubre el paso 1.

- [ ] **Step 16: Commit**

```powershell
git add src/lib/alumna/mis-clases-vista.ts tests/alumna-mis-clases-vista.test.ts src/components/alumna/reservar/salon.tsx src/app/alumna/alumna.css src/components/alumna/mis-clases src/app/alumna/(app)/mis-clases/page.tsx tests/e2e/mis-clases.alumna.ts tests/e2e/mis-clases.alumna.setup.ts tests/e2e/alumna-helpers.ts scripts/e2e-prepare.ts
git commit -m "Alumnas: Mis clases en celular y computadora: la próxima clase, las demás, el paquete con su número (sin Renovar), la fila y los estados de la pausa centrados, «Quitar la pausa» confirmada ahí mismo, Tu camino en una línea que se llena al verla, «Tu clase» para cambiar de lugar y los avisos de «listo»"
```

---

### Task 13: La ventana de cancelar (H9)

**Files:**
- Create: `src/components/alumna/mis-clases/cancelar.tsx`
- Modify: `src/components/alumna/mis-clases/mis-clases-vista.tsx`, `src/app/alumna/(app)/mis-clases/page.tsx`
- Modify: `tests/e2e/mis-clases.alumna.ts`

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px. Revisión aparte con Opus en high.

**Lo que da la tarea 24** (confirmar antes: `Select-String -Path src/lib/alumna/mis-clases-textos.ts -Pattern "cancelDialog|CANCEL_YA_TARDE|cancelToast"`): `cancelDialog(kind, ilimitado, tardeGasta, cancelarHoras, date, today)` → `{ eyebrow: string | null; title; renglon; icono: 'boleto' | 'cal' | 'reloj'; tono: 'normal' | 'tierra'; confirm; keep; primero: 'confirm' | 'keep' }` (revisión B2: `cancelarHoras` es el ajuste, y `date`/`today` dan «tu clase de hoy» o «de mañana»); `CANCEL_YA_TARDE` («Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.»); `cancelToast(kind, date, today, ilimitado, tardeGasta)` con los cinco textos del prototipo. Los textos y el ícono ya los fijó su prueba; aquí solo se pintan.

**Cómo es (H9, `PINTA.canc` de mas-2d.js):** centrada en los dos anchos (`AModal`), **sin texto bajo el título**. Arriba del título, «Estás a tiempo» (solo a tiempo). La clase en una tarjeta blanca y, bajo una línea fina, un solo renglón con ícono: el boleto (a tiempo), el calendario (Ilimitado a tiempo, o tarde con el ajuste apagado) o el reloj en tierra (tarde). A tiempo, primero «Sí, cancelar» y luego «Mejor me quedo» (liga); tarde, primero «Mejor sí voy» y luego «Sí, cancelarla» (contorno). Enviando: «Cancelando…» y el otro botón apagado. Falla: «No pudimos cancelar tu clase. Inténtalo de nuevo.» (o el de sin internet) a 16 px. **Se hizo tarde mientras leía:** el servidor contesta `ya_es_tarde`, la ventana pasa a la de tarde sin cancelar y el renglón dice `CANCEL_YA_TARDE` con un paquete de clases; con Ilimitado, el renglón de tarde de siempre (`d.renglon`), porque `CANCEL_YA_TARDE` habla de «tu paquete» (duda B1, decidida; Fable lo mira en la fidelidad de la tarea 17). Esto no tiene prueba de navegador: el reloj del servidor no se mueve desde el navegador; lo cubren las pruebas de `cancelBooking` (`ya_es_tarde`) y las de los textos. Hecho: se cierra y sale el aviso **arriba** (H17). Sin «Deshacer» (lectura 18).

Lo que se pregunta sale de `c.puede.cancelar`, que el servidor calculó al leer la pantalla: así no se llama a `Date.now()` al pintar, y si pasó la hora mientras tanto, el servidor contesta `ya_es_tarde` y la ventana cambia (lectura 1).

- [ ] **Step 1: La prueba de navegador que falla**

Al final de `tests/e2e/mis-clases.alumna.ts`, con la alumna de su ancho que dejó la tarea 12 (revisión C9; ya no Sofía):

```ts
/** Abre la ventana de la última clase a tiempo: en computadora con «Cancelar»; en celular desde «Tu clase». */
async function abrirCancelar(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cancelar tu clase de / }).last().click();
  else await (await abrirTuClase(page)).getByRole('link', { name: 'Cancelar la clase' }).click();
  await expect(page).toHaveURL(/\/mis-clases\?cancelar=/);
  return page.getByRole('dialog');
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Cancelar (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('a tiempo: «Estás a tiempo», un renglón y el aviso arriba al cancelar', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const antes = esComputadora(page) ? await page.getByRole('link', { name: /^Cancelar tu clase de / }).count() : 0;
      const ventana = await abrirCancelar(page);
      await expect(ventana.getByText('Estás a tiempo')).toBeVisible();
      await expect(ventana.getByRole('heading', { name: '¿Cancelar tu clase?' })).toBeVisible();
      await expect(ventana.getByText(/^(La clase regresa a tu paquete\.|Puedes reservar otra clase ese día\.)$/)).toBeVisible();
      await revisarAccesibilidad(page);
      // Sin internet: el aviso a 16 px arriba y abajo (H15).
      await context.setOffline(true);
      try {
        await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
        const error = ventana.getByRole('alert').filter({ hasText: SIN_INTERNET });
        await expect(error).toBeVisible();
        expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: 16 });
      } finally {
        await context.setOffline(false);
      }
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      const aviso = page.getByRole('status').filter({ hasText: /^Cancelaste tu clase del / });
      await expect(aviso).toBeVisible();
      // H17: el de «ya canceló» sale arriba.
      expect((await aviso.locator('[data-aviso]').boundingBox())!.y).toBeLessThan(200);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      if (esComputadora(page)) await expect(page.getByRole('link', { name: /^Cancelar tu clase de / })).toHaveCount(antes - 1);
    });

    test('tarde: «¿Segura…?», el renglón en tierra y «Mejor sí voy» primero', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      if (esComputadora(page)) {
        await page.getByRole('article').filter({ hasText: 'Faltan menos de 6 horas' }).getByRole('link', { name: /^Cancelar tu clase de / }).click();
      } else {
        await page.getByRole('link', { name: 'Toca para cambiarla o cancelarla' }).click();
        await page.getByRole('dialog').getByRole('link', { name: 'Cancelar la clase' }).click();
      }
      const ventana = page.getByRole('dialog');
      await expect(ventana.getByRole('heading', { name: '¿Segura que quieres cancelarla?' })).toBeVisible();
      await expect(ventana.getByText('Estás a tiempo')).toHaveCount(0);
      await expect(ventana.getByText(/^Faltan menos de 6 horas: (sí se usa de tu paquete|cuenta como tu clase de hoy)\.$/)).toBeVisible();
      const botones = ventana.getByRole('button', { name: /^(Mejor sí voy|Sí, cancelarla)$/ });
      await expect(botones.nth(0)).toHaveText('Mejor sí voy');
      await expect(botones.nth(1)).toHaveText('Sí, cancelarla');
      await revisarAccesibilidad(page);
      await botones.nth(0).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/mis-clases$/);
    });
  });
}
```

(La de celular en «tarde» da por hecho que su próxima clase es la de menos de 6 horas: así la deja la tarea 12. «a tiempo» cancela la última de las dos a tiempo; le queda una, que cancela la tarea 17.)

- [ ] **Step 2: Correrla y ver que falla — avisar al usuario antes**

Run: `P exec playwright test tests/e2e/mis-clases.alumna.ts -g "Cancelar"`
Expected: FAIL (con `?cancelar=` no se abre ninguna ventana). Los datos son los de la tarea 12.

- [ ] **Step 3: La ventana**

Create `src/components/alumna/mis-clases/cancelar.tsx`:

```tsx
'use client';

import { CalendarDays, Clock, Ticket } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cancelarAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { AModal, AModalTitle } from '@/components/alumna/modal';
import { ATextLink } from '@/components/alumna/text-link';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { CANCEL_YA_TARDE, cancelDialog, cancelToast } from '@/lib/alumna/mis-clases-textos';
import { diaLargo } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Props = {
  clase: MiClase;
  coach: Pick<CoachView, 'short' | 'photo'>;
  today: string;
  /** El ajuste del admin «Con Ilimitado, cancelar tarde gasta la clase del día» (H9). */
  tardeGasta: boolean;
  /** El ajuste de las horas para cancelar sin costo (`MisClases.reglas.cancelarHoras`). */
  cancelarHoras: number;
  onHecho: (texto: string) => void;
};

/** El ícono de cada renglón (lo elige `cancelDialog`). */
const ICONOS = { boleto: Ticket, cal: CalendarDays, reloj: Clock } as const;

/**
 * Cancelar (H9, `PINTA.canc` de mas-2d.js): centrada, sin texto bajo el título; la clase en una tarjeta blanca con un
 * solo renglón de lo que pasa con ella. Se abre con `/mis-clases?cancelar=<bookingId>`.
 */
export function CancelarVentana({ clase: c, coach, today, tardeGasta, cancelarHoras, onHecho }: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<'a_tiempo' | 'tarde'>(c.puede.cancelar ?? 'tarde');
  /** El servidor dijo que pasó la hora mientras leía (lectura 1): ya no se cancela solo, se le vuelve a preguntar. */
  const [yaTarde, setYaTarde] = useState(false);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  const [pending, startTransition] = useTransition();
  const d = cancelDialog(kind, c.ilimitado, tardeGasta, cancelarHoras, c.date, today);
  // `CANCEL_YA_TARDE` habla de «tu paquete»: con Ilimitado se queda el renglón de tarde de siempre (duda B1, decidida).
  const conYaTarde = yaTarde && !c.ilimitado;
  const renglon = conYaTarde ? CANCEL_YA_TARDE : d.renglon;
  const tierra = conYaTarde || d.tono === 'tierra';
  const Icono = conYaTarde ? Clock : ICONOS[d.icono];
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  function confirmar() {
    setFalla(null);
    startTransition(async () => {
      const r = await cancelarAction({ bookingId: c.bookingId, expected: kind }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) return setFalla('servidor');
      if (r.data.kind === 'ya_es_tarde') {
        setKind('tarde');
        setYaTarde(true);
        return;
      }
      onHecho(cancelToast(r.data.kind, c.date, today, c.ilimitado, tardeGasta));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  const cancela = (
    <AButton block variant={d.primero === 'confirm' ? 'primary' : 'outline'} loading={pending} failed={falla !== null} onClick={confirmar} aria-describedby={falla ? 'cancelar-falla' : undefined}>
      {pending ? 'Cancelando…' : d.confirm}
    </AButton>
  );
  const error = falla === 'red' ? <ASinInternet id="cancelar-falla" /> : falla === 'servidor' ? <AButtonError id="cancelar-falla">No pudimos cancelar tu clase. Inténtalo de nuevo.</AButtonError> : null;

  return (
    <AModal open onClose={cerrar} className="gap-5 px-6 pt-7 pb-6 lg:w-[440px] lg:px-9 lg:pt-8 lg:pb-7">
      <div className="flex flex-col gap-1.5 pr-12">
        {d.eyebrow && !yaTarde ? <p className={ET}>{d.eyebrow}</p> : null}
        <AModalTitle className="font-heading text-[28px] leading-[1.1] font-normal tracking-[-0.02em]">{d.title}</AModalTitle>
      </div>
      <div className="rounded-[20px] bg-(--a-card) px-4 shadow-(--a-card-shadow)">
        <div className="flex items-center gap-3 py-3">
          <CoachAvatar coach={coach} size="s" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="font-medium">{`${diaLargo(c.date, today)} · ${timeLabel(c.time)}`}</b>
            <span className="text-sm text-(--a-txt2)">
              Con {coach.short} · reformer {c.reformer}
            </span>
          </span>
        </div>
        <p aria-live="polite" className={cn('flex items-start gap-2 border-t border-(--a-hair) py-3 text-sm', tierra ? 'font-medium text-em' : 'text-(--a-txt2)')}>
          <Icono aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.7} />
          <span>{renglon}</span>
        </p>
      </div>
      <div className="flex flex-col items-center gap-2">
        {d.primero === 'confirm' ? (
          <>
            {cancela}
            {error}
            <ATextLink onClick={cerrar} disabled={pending}>
              {d.keep}
            </ATextLink>
          </>
        ) : (
          <>
            <AButton block onClick={cerrar} disabled={pending}>
              {d.keep}
            </AButton>
            {cancela}
            {error}
          </>
        )}
      </div>
    </AModal>
  );
}
```

- [ ] **Step 4: Conectarla**

1. `src/app/alumna/(app)/mis-clases/page.tsx`: después de `pausa`, la clase que cancela, y pasarla:

```tsx
  const cancela = typeof sp.cancelar === 'string' ? (mis.proximas.find((c) => c.bookingId === sp.cancelar && c.puede.cancelar !== null) ?? null) : null;
```

```tsx
      quitar={pausa?.estado === 'pausa' ? { requestId: pausa.requestId, venceSiQuita: pausa.venceSiQuita, sinEmpezar: pausa.from > today } : null}
      cancelar={cancela}
```

2. `src/components/alumna/mis-clases/mis-clases-vista.tsx`: el import, la prop y la ventana:

```tsx
import { CancelarVentana } from './cancelar';
```

```tsx
  /** `?quitar=pausa` con una pausa aceptada. `sinEmpezar`: todavía no empieza (revisión C3). */
  quitar: { requestId: string; venceSiQuita: string; sinEmpezar: boolean } | null;
  /** `?cancelar=<bookingId>` de una clase que todavía no empieza. */
  cancelar: MiClase | null;
};
```

```tsx
export function MisClasesVista({ mis, coaches, today, tuClase, quitar, cancelar }: Props) {
```

y entre `QuitarPausa` y `AvisoListo`:

```tsx
      {cancelar ? (
        <CancelarVentana
          key={cancelar.bookingId}
          clase={cancelar}
          coach={coachDe(cancelar)}
          today={today}
          tardeGasta={mis.reglas.ilimitadoTardeGastaDia}
          cancelarHoras={h}
          onHecho={(t) => avisar(t, true)}
        />
      ) : null}
```

- [ ] **Step 5: Correr y commit — avisar al usuario antes de las de navegador**

Run: `P exec tsc --noEmit`, `P lint`, `P test`
Expected: limpio y PASS.

Run: `P exec playwright test tests/e2e/mis-clases.alumna.setup.ts tests/e2e/mis-clases.alumna.ts`
Expected: PASS en los dos anchos (con las alumnas `misclases-*` de la tarea 12).

```powershell
git add src/components/alumna/mis-clases/cancelar.tsx src/components/alumna/mis-clases/mis-clases-vista.tsx src/app/alumna/(app)/mis-clases/page.tsx tests/e2e/mis-clases.alumna.ts
git commit -m "Alumnas: la ventana de cancelar (H9): centrada y sin texto bajo el título, la clase con un solo renglón de lo que pasa con ella, a tiempo, tarde, Ilimitado con el ajuste, «se hizo tarde mientras leías», enviando y falla; el aviso de «ya canceló» sale arriba"
```

---

#### Cambios al acuerdo (fragmento C: tareas 26, 27, 28, 12 y 13)

1. **`MisClases.reglas` suma `ilimitadoPorDia`** (queda `Pick<BookingRules, 'cancelarHoras' | 'ilimitadoTardeGastaDia' | 'venceAvisoDias' | 'ilimitadoPorDia'>`): el paquete Ilimitado en Mis clases dice «una clase por día» (`paqD` del dibujo) y el número sale del ajuste. Si la tarea 24 no lo sumó, se suma en el paso 14 de la tarea 12.
2. **`TuPaquete` y `TuPaqueteVista` (2c) cambian:** `tuPaquete(pkgs, pausas, today, rules, nombres = new Map())` suma un quinto parámetro con los nombres de los paquetes; el caso `'uno'` suma `despues: string | null`; la vista suma `estado: { texto; detalle: string | null; href: '/mis-clases' } | null` (`detalle`, solo en la pausa aceptada que todavía no empieza: revisión C3) y `despues: string | null` (solo el título de `filaTexto`), y `PieAccion['id']` queda solo `'movimientos'` (se borran `CONGELAR`, `QUITAR` y `SOLICITUD`).
3. **`AFieldError` acepta `className`** (tarea 27): es la forma de darle `my-2` a `AButtonError` sin envolverlo y sin cambiar los errores de los campos.
4. **`Salon` (2c) suma `mine`, `recien` y `children`**, opcionales: Elegir lugar no cambia.
5. **Nombres nuevos de pantalla:** `src/lib/alumna/mis-clases-vista.ts` (`diaLargo`, `diaCorto`, `claseEstado`, `tuClaseTarde`, `notaCambia`, `lugarGanado`, `lugarFalla`, `PausaAccion`, `PaqueteVista`, `paquetesVista(mis, today)`, `enPausaHoy`, `vacio`; ya sin `FILA_FRASE`, que repetía el `detalle` de `filaTexto`: revisión B2) y los componentes de `src/components/alumna/mis-clases/` (`MisClasesVista`, `TuClase`, `TuClaseDatos`, `QuitarPausa`, `CancelarVentana`, `PaqueteCelular`, `PaqueteColumna`, `CaminoLinea`, `AvisoListo`, `Aviso`, `ProximaCelular`, `DespuesCelular`, `ClaseBoleto`, `SinClases`); `Copo` y `COPO_D` en `src/components/alumna/copo.tsx`; `aireDelError` en `tests/e2e/alumna-helpers.ts`. Los textos de H8 («Alguien acaba de tomar el lugar…», «No pudimos cambiar tu lugar…») viven en `mis-clases-vista.ts`, no en `mis-clases-textos.ts`, porque el acuerdo no los nombraba.
6. **Direcciones:** `?clase=<bookingId>` abre «Tu clase», `?cancelar=<bookingId>` la ventana de cancelar y `?quitar=pausa` la de quitar la pausa. «Cambiar a otra clase» liga a `/mis-clases/cambiar/<bookingId>` (la pantalla de la tarea 14). *(Ajustado al juntar el plan: este fragmento decía `/?cambiar=`; manda la ruta de la 14.)*
7. **Formas que esta parte usa de la tarea 24** (corregido el 2026-12-04, revisión B2: son las que fija su prueba): `pausaTextos(p: Pausa, today)` → `{ estado: string | null; texto: string }` (con `estado: null` para `usada` y «Pausa aceptada» si todavía no empieza), `quitarTextos(venceSiQuita, sinEmpezar)` → `{ eyebrow, title, texto, nota, confirm, ocupado, keep, error }`, `filaTexto(name)` → `{ titulo, detalle }`, `caminoFaltaTexto(faltan, siguiente, ultima)`, `cancelDialog(kind, ilimitado, tardeGasta, cancelarHoras, date, today)` (con `icono`), `pausaAceptadaTexto(from, to)`, `porVencerTexto`, `RETIRADA_TOAST` y `quitarPausaAction({ requestId })`.
8. **`movimientos.ts` se queda con `USES_DAY`** (no `usesDay(rules)`): ahí solo hay paquetes de clases, donde una cancelada tarde siempre gasta.

#### Dudas (fragmento C)

Decididas el 2026-12-04 con la revisión y las respuestas del usuario: la 2 la contestó el usuario (C3); la 5 se resolvió con C9; la 1 y la 3 se quedan como están y Fable las mira en la fidelidad de la tarea 17; la 4, como está.

1. **El boleto de Paquetes en pausa (H3):** se decidió que, con el estado en su propio renglón («En pausa · sigue el 6 dic»), el `sub` vuelva a «de 8 · vence 30 dic» y el copo pase a ese renglón (antes el `sub` decía «Sigue el 16 dic» con el copo). Así no se dice «sigue» dos veces. Conviene que el usuario lo vea en la fidelidad de la tarea 17.
2. ~~**Una pausa aceptada que todavía no empieza** no está dibujada en el boleto: se escribió «En pausa desde el 8 dic».~~ **Decidida por el usuario (2026-12-04, revisión C3):** «Pausa aceptada» y «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.», igual en Mis clases, Congelar y el boleto.
3. **La solicitud en revisión ya no lleva su aviso abajo del boleto** («Pediste congelarlo… Te avisamos…»): lo dice «En revisión», que lleva a Mis clases. Si el usuario quiere conservarlo, basta con devolverle `aviso` en el caso `'uno'`.
4. **El aviso de «listo» no se va solo**: se cierra con su ✕ o lo reemplaza el siguiente. El dibujo no dice si se esconde a los pocos segundos.
5. ~~**Pruebas de navegador que cancelan:** las dos corridas comparten a Sofía.~~ **Resuelta (revisión C9):** desde la tarea 12 cada ancho tiene su alumna (`misclases-cel`, `misclases-compu`) con dos clases a más de 6 horas y una a menos de 6 horas como su próxima.

### Task 14: Cambiar a otra clase (H10)

Dibujo: `PINTA.otra` de `fuente\mas-2d.js` (pasos `horario`, `lugar`, `fuera`, `cargando`, `ganado`, `llena`, `error`, `listo`). Son los dos pasos de reservar del 2c: el horario con «Cambia tu clase / Elige tu nueva clase» y «No cambiar» encima, y luego Elegir lugar con «Cambiar a esta clase · lugar N», **sin** renglón chico debajo (confirmado el 2026-12-04).

**Files:**
- Create: `src/lib/alumna/cambio-vista.ts` (puro: los textos que dependen de la clase que deja)
- Create: `src/components/alumna/aviso-al-volver.tsx` (el aviso de «listo» que se lee al llegar a Mis clases)
- Create: `src/components/alumna/mis-clases/cambio-encabezado.tsx`, `src/components/alumna/mis-clases/cambio-lugar.tsx`
- Create: `src/app/alumna/(app)/mis-clases/cambiar/[bookingId]/page.tsx` (paso 1) y `src/app/alumna/(app)/mis-clases/cambiar/[bookingId]/[classId]/page.tsx` (paso 2)
- Modify: `src/components/alumna/horario/horario-view.tsx` y `src/app/alumna/(app)/horario-con-cuenta.tsx` (dos props nuevas, opcionales: lo que ya existe no cambia)
- Modify: `src/app/alumna/(app)/mis-clases/page.tsx` (de la 12: una línea, `<AvisoAlVolver />`)
- Test: `tests/alumna-cambio-vista.test.ts`

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px (revisión aparte con Opus en high).

**Lo que usa de otras tareas (darlo por hecho; si al ejecutar el nombre es otro, usar el que quedó y anotarlo en el commit):**
- Tarea 22: `CambiarClaseResult` `hecho` con `ganado: number | null`, **`bookingId: string`** (la reserva nueva; ver «Cambios al acuerdo») y **`paquete: 'mismo' | 'siguiente' | 'otro'`** (de qué paquete se tomó: regla nueva del 2026-12-04, puede caer en cualquiera de sus paquetes), y `Cambio.fuera: Record<string, string>` (fecha → texto de por qué queda fuera, de `fueraDelPaquete`; con un solo paquete el de vencimiento es «Esa clase queda fuera de tu paquete: vence antes de ese día.», con varios «Esa clase queda fuera de tus paquetes: vencen antes de ese día.»).
- Tarea 24, en `mis-clases-textos.ts`: `cambioGanadoTexto(pedido, nuevo)` → `{ aviso, boton }`, `cambioLlenaTexto(desde)`, `cambioErrorTexto(desde)` (revisión, menor 10: esta tarea ya no los repite) y `cambioToast(c, today, paquete)` (con `paquete` distinto de `'mismo'` suma «Se toma de tu siguiente paquete.» o «Se toma de tu otro paquete.»); `lugarToast` ya existe.
- Tarea 12: `AvisoListo({ aviso: { texto, arriba, n } | null, onClose })` (con `type Aviso`) en `src/components/alumna/mis-clases/aviso-listo.tsx` (H17: tarjeta blanca, línea fina, palomita y ✕; abajo salvo `arriba`), la página `src/app/alumna/(app)/mis-clases/page.tsx` y la liga «Cambiar a otra clase» de «Tu clase» hacia `/mis-clases/cambiar/<bookingId>`.

**El «hoy» del aviso** sale del servidor (Avance de la ejecución, tarea 11): la página del paso 2 pasa `today = studioDate(new Date())` y el navegador arma `cambioToast(…, today)` con ese valor. Nunca `new Date()` en el navegador.

- [ ] **Step 1: La prueba de los textos (falla)**

`tests/alumna-cambio-vista.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { deAhoraTexto, diaCorto, yaEsTexto } from '@/lib/alumna/cambio-vista';

// Lunes 30 de noviembre de 2026; el miércoles 2 de diciembre es la clase que deja.
const HOY = '2026-11-30';

describe('cambiar a otra clase: textos', () => {
  it('el día corto y la clase de ahora', () => {
    expect(diaCorto('2026-12-02')).toBe('mié 2');
    expect(deAhoraTexto({ date: '2026-12-02', time: '19:00' })).toBe('mié 2 · 7:00 PM');
  });

  it('«Tu clase ya es…» con hoy, mañana o el día', () => {
    expect(yaEsTexto({ date: '2026-12-03', time: '18:00' }, HOY)).toBe('Tu clase ya es el jueves 3 a las 6:00 PM');
    expect(yaEsTexto({ date: HOY, time: '19:00' }, HOY)).toBe('Tu clase ya es hoy a las 7:00 PM');
    expect(yaEsTexto({ date: '2026-12-01', time: '08:00' }, HOY)).toBe('Tu clase ya es mañana a las 8:00 AM');
  });
});
```

Correr: `P test tests/alumna-cambio-vista.test.ts` → falla (no existe el módulo).

- [ ] **Step 2: Los textos**

`src/lib/alumna/cambio-vista.ts`:

```ts
import { addDays, timeLabel, weekdayOf } from '@/lib/booking/time';
import { DIAS } from './fechas';

/*
 * Cambiar a otra clase (H10): los textos que nombran la clase que deja. Puro: lo usa el navegador.
 * Los días salen de `fechas.ts` (un solo lugar para los nombres de días). «Se llenó» y «falló» son
 * `cambioLlenaTexto` y `cambioErrorTexto` de `mis-clases-textos.ts` (tarea 24): no se repiten aquí.
 */

const numero = (date: string) => Number(date.slice(8));

/** "2026-12-02" → "mié 2". */
export function diaCorto(date: string): string {
  return `${DIAS[weekdayOf(date)].slice(0, 3)} ${numero(date)}`;
}

/** "2026-12-02" → "miércoles 2". */
const diaLargo = (date: string) => `${DIAS[weekdayOf(date)]} ${numero(date)}`;

/** La clase que deja: «mié 2 · 7:00 PM». */
export function deAhoraTexto(c: { date: string; time: string }): string {
  return `${diaCorto(c.date)} · ${timeLabel(c.time)}`;
}


/** Bajo «Me quedo con el 5»: «Tu clase ya es el jueves 3 a las 6:00 PM». `today` viene del servidor. */
export function yaEsTexto(c: { date: string; time: string }, today: string): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaLargo(c.date)}`;
  return `Tu clase ya es ${cuando} a las ${timeLabel(c.time)}`;
}
```

Correr: `P test tests/alumna-cambio-vista.test.ts` → pasa.

- [ ] **Step 3: El aviso que se lee al volver a Mis clases**

Cambiar de clase termina en otra página (Mis clases). El texto se arma aquí (con el `today` del servidor) y se deja en `sessionStorage`; Mis clases lo enseña una vez con el `AvisoListo` de la 12.

`src/components/alumna/aviso-al-volver.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import { AvisoListo } from '@/components/alumna/mis-clases/aviso-listo';

const KEY = 'luma:aviso';

/** Deja el aviso de «listo» para la siguiente pantalla (cambiar de clase termina en Mis clases). */
export function dejarAviso(texto: string) {
  try {
    sessionStorage.setItem(KEY, texto);
  } catch {
    // Sin almacenamiento (modo privado estricto): se pierde el aviso, no el cambio.
  }
}

/** En Mis clases: enseña una vez el aviso que dejó la pantalla anterior. */
export function AvisoAlVolver() {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(KEY);
      if (!t) return;
      sessionStorage.removeItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee una sola vez, ya en el navegador (en el servidor no hay sessionStorage)
      setTexto(t);
    } catch {
      // Igual que arriba.
    }
  }, []);
  return <AvisoListo aviso={texto ? { texto, arriba: false, n: 1 } : null} onClose={() => setTexto(null)} />;
}
```

Si `react-hooks/set-state-in-effect` no existe en la versión del repo, `P lint` avisa de un `eslint-disable` sin uso: quitar ese renglón.

En `src/app/alumna/(app)/mis-clases/page.tsx` (de la 12), agregar `import { AvisoAlVolver } from '@/components/alumna/aviso-al-volver';` y poner `<AvisoAlVolver />` como último hijo de lo que devuelve la página (dentro del mismo contenedor que los demás avisos de la 12). Nada más cambia en esa página.

- [ ] **Step 4: El horario sabe a dónde llevar al cambiar**

En `src/components/alumna/horario/horario-view.tsx`, sumar a `Props`:

```ts
  /** Cambiar de clase (tarea 14 del 2d): tocar una clase lleva a `${claseHref}<id de la clase>` en lugar de Elegir lugar. */
  claseHref?: string;
```

recibirla en la firma (`export function HorarioView({ horario, cuenta, vista: inicial, dia, selectedId, level, claseHref }: Props)`) y cambiar `href` por:

```ts
  const href = (classId: string) => {
    const q = coach ? `?coach=${encodeURIComponent(coach)}` : '';
    if (claseHref) return `${claseHref}${classId}${q}`;
    const destino = `/clase/${classId}${q}`;
    return cuenta ? destino : `/entrar?volver=${encodeURIComponent(destino)}`;
  };
```

En `src/app/alumna/(app)/horario-con-cuenta.tsx`, sumar a `Props`:

```ts
  /** Cambiar de clase: a dónde lleva tocar una clase (`/mis-clases/cambiar/<reserva>/`), seguido del id de la clase. */
  claseHref?: string;
  /** Celular: va en lugar del renglón de la marca y el filtro de coach (el encabezado de «Cambia tu clase»). */
  encabezado?: ReactNode;
```

y el cuerpo queda:

```tsx
export async function HorarioConCuenta({ alumna, rail, railLabel = 'Tu día', overlay, dia, selectedId, claseHref, encabezado }: Props) {
  const now = new Date();
  const [horario, prefs] = await Promise.all([loadHorario(db, alumna.id, now), readPreferences(db, alumna.id)]);
  return (
    <AppColumns rail={rail ?? <RailInicio alumna={alumna} now={now} />} railLabel={railLabel} railDesktopOnly>
      {encabezado ?? (
        <div className="flex items-center justify-between gap-3 lg:hidden">
          <Marca />
          {horario.days.length > 0 ? <CoachButton coaches={horario.coaches} days={horario.days} /> : null}
        </div>
      )}
      <HorarioView horario={horario} cuenta vista={prefs.scheduleView ?? 'dia'} dia={dia} selectedId={selectedId} level={1} claseHref={claseHref} />
      {overlay}
    </AppColumns>
  );
}
```

La clase que deja sale como «Tuya» (`state: 'mia'`) y no se puede tocar: ya lo hace el horario del 2c.

- [ ] **Step 5: El encabezado y la columna del paso 1**

`src/components/alumna/mis-clases/cambio-encabezado.tsx`:

```tsx
import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import type { CoachView } from '@/lib/alumna/horario';
import { DIAS_TITULO } from '@/lib/alumna/fechas';
import { weekdayOf } from '@/lib/booking/time';

export type Desde = { date: string; time: string; reformer: number; coach: CoachView };

/** Celular: «Cambia tu clase / Elige tu nueva clase», «No cambiar» y la clase de ahora (`d2-cab` y `d2-cb`). */
export function CambioEncabezado({ ahora, coach }: { ahora: string; coach: string }) {
  return (
    <div className="flex flex-col gap-3 lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={ET}>Cambia tu clase</span>
          <b className="text-[17px] font-medium">Elige tu nueva clase</b>
        </span>
        <Link href="/mis-clases" className={aButton({ variant: 'outline', size: 'sm' })}>
          No cambiar
        </Link>
      </div>
      <ANotice icon={ArrowLeftRight}>
        Tu clase de ahora: {ahora}, con {coach}. No usa otra clase de tu paquete.
      </ANotice>
    </div>
  );
}

/** Computadora: la columna derecha del paso 1 (`fondoPc2c` de `PINTA.otra`, paso `horario`). */
export function CambioRail({ desde }: { desde: Desde }) {
  const dia = `${DIAS_TITULO[weekdayOf(desde.date)]} ${Number(desde.date.slice(8))}`;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Cambia tu clase</p>
        <Link href="/mis-clases" className={aTextLink}>
          <span>No cambiar</span>
        </Link>
      </div>
      <h2 className="font-heading text-xl leading-6">
        Elige tu nueva <em>clase</em>
      </h2>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={desde.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className={ET}>Tu clase de ahora</span>
          <Hora time={desde.time} />
          <span className="text-sm text-(--a-txt2)">
            {dia} · con {desde.coach.short} · lugar {desde.reformer}
          </span>
        </span>
      </div>
      <ANotice icon={ArrowLeftRight}>Toca una clase del horario. No usa otra clase de tu paquete.</ANotice>
    </div>
  );
}
```

- [ ] **Step 6: El paso 2 (el lugar), con todos sus estados**

`src/components/alumna/mis-clases/cambio-lugar.tsx`:

```tsx
'use client';

import { ArrowLeftRight, Clock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { cambiarClaseAction, cambiarLugarAction } from '@/app/alumna/_acciones/mis-clases';
import { dejarAviso } from '@/components/alumna/aviso-al-volver';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { ANotice } from '@/components/alumna/notice';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from '@/components/alumna/reservar/no-puede';
import { Salon, SalonAviso } from '@/components/alumna/reservar/salon';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { deAhoraTexto, yaEsTexto } from '@/lib/alumna/cambio-vista';
import type { Clase } from '@/lib/alumna/clase';
import { cambioErrorTexto, cambioGanadoTexto, cambioLlenaTexto, cambioToast } from '@/lib/alumna/mis-clases-textos';
import { timeLabel } from '@/lib/booking/time';

export type CambioLugarProps = {
  clase: Clase;
  /** La reserva que se cambia. */
  bookingId: string;
  /** La clase que deja. */
  desde: { date: string; time: string };
  /** Por qué la clase queda fuera de su paquete, o null. */
  fuera: string | null;
  /** El día de Cancún, del servidor (nunca del navegador). */
  today: string;
  /** El paso 1: el horario con «Elige tu nueva clase». */
  paso1: string;
};

type Estado = 'elige' | 'ganado' | 'llena' | 'tomado';

/** Cambiar a esta clase (`moveBooking` por la acción), y lo que pasa si le ganan el lugar o se llena (H10). */
function useCambiar({ clase, bookingId, today }: CambioLugarProps) {
  const router = useRouter();
  const [seats, setSeats] = useState(clase.seats);
  const [chosen, setChosen] = useState<string | null>(clase.suggestedId);
  const [estado, setEstado] = useState<Estado>('elige');
  const [recien, setRecien] = useState<string | null>(null);
  const [sacude, setSacude] = useState(0);
  /**
   * Ya se cambió, con otro lugar (le ganaron el que pidió): la reserva nueva, su lugar y de qué paquete se tomó (regla
   * nueva del 2026-12-04: puede ser otro de sus paquetes).
   */
  const [hecho, setHecho] = useState<{ bookingId: string; seatId: string | null; texto: string; pedido: number; nuevo: number; ya: string; paquete: 'mismo' | 'siguiente' | 'otro' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [pending, startTransition] = useTransition();
  /** Va camino a Mis clases: el botón sigue ocupado para que no se toque dos veces. */
  const [saliendo, setSaliendo] = useState(false);

  const limpiar = () => {
    setError(null);
    setOffline(false);
  };

  function salir(texto: string) {
    setSaliendo(true);
    dejarAviso(texto);
    router.push('/mis-clases');
  }

  function cambiar() {
    if (!chosen) return;
    const pedido = seats.find((s) => s.id === chosen)?.number ?? 0;
    limpiar();
    startTransition(async () => {
      const r = await cambiarClaseAction({ bookingId, toClassId: clase.id, reformerId: chosen }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else setError(r.message);
        return;
      }
      if (r.data.kind === 'tomado') {
        setSacude((n) => n + 1);
        if (r.data.llena) {
          // Se llenó: no se cambia; el salón se queda con todo ocupado.
          setSeats((s) => s.map((x) => ({ ...x, free: false })));
          setChosen(null);
          setEstado('llena');
        } else {
          // Un lugar que ya no sirve (no está en uso): se marca y se vuelve a leer el salón.
          setRecien(chosen);
          setSeats((s) => s.map((x) => (x.id === chosen ? { ...x, free: false } : x)));
          setChosen(null);
          setEstado('tomado');
          router.refresh();
        }
        return;
      }
      const d = r.data;
      // Si la nueva se tomó de otro de sus paquetes, el aviso lo dice («Se toma de tu siguiente paquete.»).
      const texto = cambioToast({ date: d.date, time: d.time, reformer: d.reformerNumber }, today, d.paquete);
      if (d.ganado === null) {
        salir(texto);
        return;
      }
      // Le ganaron el que pidió: el cambio ya se hizo con el sugerido (decisión 5 del usuario).
      const nuevo = seats.find((s) => s.number === d.reformerNumber);
      setRecien(chosen);
      setSacude((n) => n + 1);
      setSeats((s) => s.map((x) => (x.id === chosen ? { ...x, free: false } : x)));
      setChosen(nuevo?.id ?? null);
      setHecho({ bookingId: d.bookingId, seatId: nuevo?.id ?? null, texto, pedido, nuevo: d.reformerNumber, ya: yaEsTexto(d, today), paquete: d.paquete });
      setEstado('ganado');
    });
  }

  /** Ya en la clase nueva (le ganaron el que pidió): otro lugar de la misma clase. */
  function otroLugar() {
    if (!hecho || !chosen) return;
    const numero = seats.find((s) => s.id === chosen)?.number ?? 0;
    limpiar();
    startTransition(async () => {
      const r = await cambiarLugarAction({ bookingId: hecho.bookingId, reformerId: chosen }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else setError(r.message);
        return;
      }
      if (r.data.kind === 'tomado') {
        setRecien(chosen);
        setSacude((n) => n + 1);
        setSeats((s) => s.map((x) => (x.id === chosen ? { ...x, free: false } : x)));
        setChosen(hecho.seatId);
        return;
      }
      salir(cambioToast({ date: clase.date, time: clase.time, reformer: r.data.reformerNumber }, today, hecho.paquete));
    });
  }

  const choose = (id: string) => {
    setChosen(id);
    limpiar();
    if (estado === 'tomado') setEstado('elige');
  };
  return { seats, chosen, choose, estado, recien, sacude, hecho, error, offline, pending: pending || saliendo, cambiar, otroLugar, quedarme: () => hecho && salir(hecho.texto) };
}

/** El salón y el botón: lo mismo en la hoja (celular) y en la columna (computadora). */
function CambioCuerpo(props: CambioLugarProps & { c: ReturnType<typeof useCambiar> }) {
  const { c, clase, fuera, desde, paso1 } = props;
  const fallaId = useId();
  const number = c.seats.find((s) => s.id === c.chosen)?.number;
  // `cambioGanadoTexto` da el aviso y el botón (revisión B2).
  const g = c.hecho ? cambioGanadoTexto(c.hecho.pedido, c.hecho.nuevo) : null;
  const aviso =
    c.estado === 'llena' ? (
      <SalonAviso lineas={[cambioLlenaTexto(desde.date)]} />
    ) : c.estado === 'ganado' && g ? (
      <SalonAviso lineas={[g.aviso]} />
    ) : c.estado === 'tomado' ? (
      <SalonAviso lineas={['Alguien acaba de tomar ese lugar.', 'Elige otro.']} />
    ) : undefined;
  const falla = c.offline ? cambioErrorTexto(desde.date) : c.error;
  return (
    <>
      <Salon seats={c.seats} chosen={c.chosen} onChoose={c.choose} disabled={c.pending || c.estado === 'llena' || !!fuera} recien={c.recien} sacude={c.sacude} aviso={aviso} />
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {c.estado === 'llena' ? (
          <>
            <Link href={paso1} className={aButton({ block: true })}>
              Elegir otra clase
            </Link>
            <Link href="/mis-clases" className={aTextLink}>
              <span>No cambiar</span>
            </Link>
          </>
        ) : fuera ? (
          <>
            <AButton block disabled>
              Cambiar a esta clase
            </AButton>
            <div className="ap-r flex w-full items-center justify-between gap-3 text-left">
              <span className="text-sm text-(--a-txt2) [text-wrap:balance]">{fuera}</span>
              <Link href="/paquetes" className={aButton({ variant: 'outline', size: 'sm' })}>
                Ver paquetes
              </Link>
            </div>
          </>
        ) : c.estado === 'ganado' && c.hecho ? (
          <>
            {c.chosen === c.hecho.seatId ? (
              <AButton block onClick={c.quedarme} loading={c.pending}>
                {g?.boton}
              </AButton>
            ) : (
              <AButton block loading={c.pending} onClick={c.otroLugar} failed={!!falla} aria-describedby={falla ? fallaId : undefined}>
                {c.pending ? 'Cambiando…' : `Cambiar al lugar ${number ?? ''}`}
              </AButton>
            )}
            {falla ? <AButtonError id={fallaId}>{falla}</AButtonError> : <small className="text-sm leading-[21px] text-(--a-txt2)">{c.hecho.ya}</small>}
          </>
        ) : (
          <>
            <AButton block loading={c.pending} disabled={!c.chosen} onClick={c.cambiar} failed={!!falla} aria-describedby={falla ? fallaId : undefined}>
              {c.pending ? 'Cambiando…' : `Cambiar a esta clase · lugar ${number ?? ''}`}
            </AButton>
            {falla ? <AButtonError id={fallaId}>{falla}</AButtonError> : null}
          </>
        )}
      </div>
    </>
  );
}

/** «En lugar de tu clase del mié 2 · 7:00 PM» (`d2-de`). */
function EnLugarDe({ desde }: { desde: { date: string; time: string } }) {
  return (
    <p className="flex w-full items-center gap-2 text-left text-sm text-(--a-txt2)">
      <ArrowLeftRight aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
      <span>En lugar de tu clase del {deAhoraTexto(desde)}</span>
    </p>
  );
}

/** La clase ya no se puede reservar (empezó, se llenó, cerró…): su razón y de regreso al paso 1. */
function NoSePuede({ clase, paso1 }: { clase: Clase; paso1: string }) {
  const t = noPuedeTexto(clase);
  return (
    <div className="flex flex-col items-center gap-2.5 py-2 text-center">
      <NoPuedeIcono t={t} />
      <h2 className="font-heading text-xl leading-6">{t.titulo}</h2>
      <p className="text-(--a-txt2) [text-wrap:balance]">
        <NoPuedeLead t={t} />
      </p>
      <div className="w-full pt-2">
        <NoPuedeBoton t={t} horario={paso1} />
      </div>
    </div>
  );
}

/** Computadora: la columna derecha es «Tu nueva clase» (`railReservaPc` con los cambios de `PINTA.otra`). */
export function CambioLugarRail(props: CambioLugarProps) {
  const c = useCambiar(props);
  const { clase, desde, paso1 } = props;
  return (
    <div className="flex flex-col gap-6 has-[.ap-r]:gap-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Tu nueva clase</p>
        <Link href={paso1} className={aTextLink}>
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
      {clase.razon ? (
        <NoSePuede clase={clase} paso1={paso1} />
      ) : (
        <>
          <EnLugarDe desde={desde} />
          <h2 className="font-heading text-xl leading-6">{c.estado === 'ganado' ? 'Ya cambiaste tu clase' : 'Elige tu lugar'}</h2>
          <CambioCuerpo {...props} c={c} />
        </>
      )}
    </div>
  );
}

/** Celular: la hoja sobre el horario, con las pastillas al centro (`.datos.cen`). */
export function CambioLugarSheet(props: CambioLugarProps) {
  const desktop = useDesktop();
  const router = useRouter();
  const c = useCambiar(props);
  const { clase, desde, paso1 } = props;
  const pastillas = (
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
  );
  // Ya cambiada (le ganaron el lugar): cerrar la hoja es quedarse con el que tiene.
  const cerrar = () => (c.estado === 'ganado' ? c.quedarme() : router.push(paso1));
  return (
    <ASheet open={desktop === false} onClose={cerrar}>
      {clase.razon ? (
        <>
          <ASheetHeader compact center step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title="Esta clase ya no se puede elegir." />
          <NoSePuede clase={clase} paso1={paso1} />
        </>
      ) : (
        <>
          <ASheetHeader compact step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title={c.estado === 'ganado' ? 'Ya cambiaste tu clase.' : 'Elige tu lugar.'} />
          {pastillas}
          <EnLugarDe desde={desde} />
          <CambioCuerpo {...props} c={c} />
        </>
      )}
    </ASheet>
  );
}
```

Notas para quien ejecute:
- Si `ASheetHeader` no acepta `center` sin `icon`, quitar `center`; no cambia nada más.
- Con `ganado`, la hoja o la columna se quedan en el paso 2: ella ya está en la clase nueva. «Me quedo con el 5» la lleva a Mis clases con el aviso; tocar otro reformer cambia el botón a «Cambiar al lugar N» (`cambiarLugarAction` sobre la reserva nueva).
- `tomado` sin `llena` solo sale con un reformer que no sirve (la pantalla solo manda los de `loadClase`); se trata como lugar tomado.

- [ ] **Step 7: Las dos páginas**

`src/app/alumna/(app)/mis-clases/cambiar/[bookingId]/page.tsx`:

```tsx
import { Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { aButton } from '@/components/alumna/button';
import { CambioEncabezado, CambioRail } from '@/components/alumna/mis-clases/cambio-encabezado';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { deAhoraTexto } from '@/lib/alumna/cambio-vista';
import { loadClase } from '@/lib/alumna/clase';
import { requireAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Cambia tu clase' };

/** Paso 1 de cambiar a otra clase: el horario con «Elige tu nueva clase» encima (H10). */
export default async function CambiarPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const alumna = await requireAlumna();
  const now = new Date();
  const cambio = await loadCambio(db, alumna.id, bookingId, now);
  // No es suya o ya no está en pie (la canceló en otra pestaña): a Mis clases.
  if (!cambio) redirect('/mis-clases');
  if (cambio.cerrado) {
    // Ya no se puede cambiar: se dice y no se abre el horario (tarea 14).
    return (
      <AppColumns>
        <div className="mx-auto flex max-w-[520px] flex-col items-center gap-4 pt-10 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
            <Clock className="size-5" strokeWidth={1.6} />
          </span>
          <h1 className="font-heading text-[27px] leading-[1.1]">Ya no se puede cambiar</h1>
          <p className="text-(--a-txt2) [text-wrap:balance]">{cambio.cerrado}</p>
          <Link href="/mis-clases" className={aButton({ block: true })}>
            Volver a Mis clases
          </Link>
        </div>
      </AppColumns>
    );
  }
  const desde = await loadClase(db, cambio.desde.classId, alumna.id, now);
  if (!desde) redirect('/mis-clases');
  return (
    <HorarioConCuenta
      alumna={alumna}
      dia={cambio.desde.date}
      claseHref={`/mis-clases/cambiar/${bookingId}/`}
      encabezado={<CambioEncabezado ahora={deAhoraTexto(cambio.desde)} coach={desde.coach.short} />}
      rail={<CambioRail desde={{ date: cambio.desde.date, time: cambio.desde.time, reformer: cambio.desde.reformer, coach: desde.coach }} />}
      railLabel="Cambia tu clase"
    />
  );
}
```

`src/app/alumna/(app)/mis-clases/cambiar/[bookingId]/[classId]/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CambioEncabezado } from '@/components/alumna/mis-clases/cambio-encabezado';
import { CambioLugarRail, CambioLugarSheet, type CambioLugarProps } from '@/components/alumna/mis-clases/cambio-lugar';
import { db } from '@/db';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { deAhoraTexto } from '@/lib/alumna/cambio-vista';
import { loadClase } from '@/lib/alumna/clase';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';
import { HorarioConCuenta } from '../../../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Cambia tu clase' };

/** Paso 2: el lugar en la clase nueva, sobre el mismo horario. */
export default async function CambiarLugarPage({ params }: { params: Promise<{ bookingId: string; classId: string }> }) {
  const { bookingId, classId } = await params;
  const alumna = await requireAlumna();
  const now = new Date();
  const cambio = await loadCambio(db, alumna.id, bookingId, now);
  if (!cambio) redirect('/mis-clases');
  const paso1 = `/mis-clases/cambiar/${bookingId}`;
  if (cambio.cerrado || classId === cambio.desde.classId) redirect(paso1);
  const [clase, desde] = await Promise.all([loadClase(db, classId, alumna.id, now), loadClase(db, cambio.desde.classId, alumna.id, now)]);
  if (!clase) {
    if (!isUuid(classId)) notFound();
    redirect(paso1);
  }
  // `cambio.fuera` trae el texto de `fueraDelPaquete` (tarea 22) para cada fecha de la semana que no cabe en ninguno de
  // sus paquetes; el de abajo es el genérico de esa misma función, por si la fecha no estaba en la semana.
  const fuera = cambio.fechas.includes(clase.date) ? null : (cambio.fuera[clase.date] ?? 'Esa clase queda fuera de tu paquete. Elige otra fecha.');
  const props: CambioLugarProps = { clase, bookingId, desde: { date: cambio.desde.date, time: cambio.desde.time }, fuera, today: studioDate(now), paso1 };
  return (
    <HorarioConCuenta
      alumna={alumna}
      dia={clase.date}
      selectedId={clase.id}
      claseHref={`${paso1}/`}
      encabezado={<CambioEncabezado ahora={deAhoraTexto(cambio.desde)} coach={desde?.coach.short ?? ''} />}
      rail={<CambioLugarRail {...props} />}
      railLabel="Tu nueva clase"
      overlay={<CambioLugarSheet {...props} />}
    />
  );
}
```

- [ ] **Step 8: Revisar y commit**

Antes, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/redirect.md`, `not-found.md` y `use-router.md` (AGENTS.md).

```
P test tests/alumna-cambio-vista.test.ts
P exec tsc --noEmit
P lint
```

Esperado: la prueba pasa; `tsc` limpio; lint sin errores nuevos. A mano (`P dev`, con una alumna con una reserva a más de 6 horas): Mis clases → «Cambiar a otra clase» → el horario con «Elige tu nueva clase» y «No cambiar»; tocar una clase → Elegir lugar con «Cambiar a esta clase · lugar N» y sin renglón debajo; tocarlo → Mis clases con «Listo: tu clase ahora es…». Con un paquete en fila (regla nueva del 2026-12-04), una clase después del vencimiento del primero sí se puede elegir y el aviso suma «Se toma de tu siguiente paquete.». Las pruebas de navegador van en la tarea 17.

```
git add src/lib/alumna/cambio-vista.ts src/components/alumna/aviso-al-volver.tsx src/components/alumna/mis-clases/cambio-encabezado.tsx src/components/alumna/mis-clases/cambio-lugar.tsx "src/app/alumna/(app)/mis-clases" src/components/alumna/horario/horario-view.tsx "src/app/alumna/(app)/horario-con-cuenta.tsx" tests/alumna-cambio-vista.test.ts
git commit -m "Pantallas del 2d: cambiar a otra clase (H10), el horario con «Elige tu nueva clase», el lugar con «Cambiar a esta clase · lugar N», lugar ganado, clase llena y fuera del paquete"
```

### Task 15: Tu camino, Todas mis clases y la meta lograda (H11, H12, H13)

Dibujo: `PINTA.camino`, `PINTA.lista` y `PINTA.meta` de `fuente\mas-2d.js`; estilos `d2-st`, `d2-se`, `d2-cnt`, `d2-mm`, `d2-lr` y `d2-meta` de `fuente\mas-2d.css`. Decidido: sello de tinta, tono cálido, **20 papelitos**, solo la lista en Todas mis clases (el calendario se descartó), «Ver meses anteriores» de a un mes. Con «reducir movimiento» todo sale quieto y sin papelitos.

**Files:**
- Create: `src/lib/alumna/camino-vista.ts` (puro) y `tests/alumna-camino-vista.test.ts`
- Create: `src/components/alumna/camino/sello.tsx`, `camino-vista.tsx`, `lista-meses.tsx`, `meta-lograda.tsx` (los cuatro en `src/components/alumna/camino/`)
- Create: `src/app/alumna/(app)/mis-clases/camino/page.tsx` y `src/app/alumna/(app)/mis-clases/camino/lista/page.tsx`
- Modify: `src/app/alumna/alumna.css` (las animaciones, al final) y `src/app/alumna/(app)/layout.tsx` (solo lo que agrega la ventana de la meta)

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px (revisión aparte con Opus en high).

**Lo que usa de otras tareas:** tarea 23: `Meta.clase` y `Celebracion.clase` (`{ date; coachId; coachName } | null`); tarea 12: «Ver mi camino» de Mis clases lleva a `/mis-clases/camino`. `metaVistaAction`, `pendingGoal`, `loadCamino`, `loadTomadas`, `celebracionTexto`, `horarioTexto` y `diaMesLargo` ya existen. `Papelitos` y `AModal` son del 2c.

- [ ] **Step 1: La prueba de la vista (falla)**

`tests/alumna-camino-vista.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Meta, Tomada } from '@/lib/alumna/camino';
import { desdeTexto, filaDia, metaFecha, porMes, selloFecha, sellosVista, totalTitulo, ultimosMeses } from '@/lib/alumna/camino-vista';

const HOY = '2026-11-30';
const t = (date: string): Tomada => ({ bookingId: date, date, time: '19:00', coachId: 'mt', coachName: 'Mary Tere López', reformer: 3, reformerLabel: '' });
const meta = (n: number, tomadas: number, clase: Meta['clase'] = null): Meta => ({ n, lograda: tomadas >= n, faltan: Math.max(0, n - tomadas), clase });

describe('Tu camino: vista', () => {
  it('la fecha del sello lleva el año solo si no es este', () => {
    expect(selloFecha('2026-08-20', HOY)).toBe('20 ago');
    expect(selloFecha('2025-08-20', HOY)).toBe('20 ago 2025');
  });

  it('la clase de la meta, con su día', () => {
    expect(metaFecha('2026-11-21')).toBe('Sábado 21 de noviembre');
  });

  it('desde cuándo', () => {
    expect(desdeTexto(0, null, HOY)).toBeNull();
    expect(desdeTexto(1, '2026-11-28', HOY)).toBe('Tu primera clase fue el sábado 28 de noviembre.');
    expect(desdeTexto(27, '2026-08-20', HOY)).toBe('Desde el 20 de agosto.');
    expect(desdeTexto(112, '2025-08-20', HOY)).toBe('Desde el 20 de agosto de 2025.');
  });

  it('los seis sellos: el más reciente en tierra, el que sigue con lo que falta, los demás punteados', () => {
    const metas = [
      meta(1, 27, { date: '2026-08-20', coachId: 'mt', coachName: 'Mary Tere López' }),
      meta(10, 27, { date: '2026-09-26', coachId: 'va', coachName: 'Valeria Ruiz' }),
      meta(25, 27, { date: '2026-11-21', coachId: 'mt', coachName: 'Mary Tere López' }),
      meta(50, 27),
      meta(75, 27),
      meta(100, 27),
    ];
    const v = sellosVista(metas, HOY, { mt: 'Mary Tere', va: 'Valeria' });
    expect(v.map((s) => s.estado)).toEqual(['on', 'on', 'rec', 'sig', 'no', 'no']);
    expect(v[2]).toMatchObject({ fuerte: '21 nov', suave: 'con Mary Tere', giro: -4 });
    expect(v[3]).toMatchObject({ fuerte: 'Faltan 23', suave: 'el que sigue', giro: 0 });
    expect(v[4]).toMatchObject({ fuerte: null, suave: '75 clases' });
    expect(sellosVista([meta(1, 0)], HOY, {})[0]).toMatchObject({ estado: 'sig', fuerte: 'Falta 1' });
  });

  it('por mes, de la más nueva a la más vieja; el año solo si no es este', () => {
    const g = porMes([t('2026-11-28'), t('2026-11-25'), t('2026-10-28'), t('2025-12-03')], HOY);
    expect(g.map((m) => [m.titulo, m.clases.length])).toEqual([
      ['Noviembre', 2],
      ['Octubre', 1],
      ['Diciembre 2025', 1],
    ]);
    expect(filaDia('2026-11-28')).toEqual({ dia: 28, semana: 'sáb' });
  });

  it('mes a mes: los últimos seis, con su nombre corto', () => {
    const m = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((month, i) => ({ month, n: i }));
    expect(ultimosMeses(m)).toEqual([
      { label: 'JUN', n: 1 },
      { label: 'JUL', n: 2 },
      { label: 'AGO', n: 3 },
      { label: 'SEP', n: 4 },
      { label: 'OCT', n: 5 },
      { label: 'NOV', n: 6 },
    ]);
  });

  it('el título de la lista', () => {
    expect(totalTitulo(0)).toBeNull();
    expect(totalTitulo(1)).toBe('1 clase tomada');
    expect(totalTitulo(27)).toBe('27 clases tomadas');
  });
});
```

Correr: `P test tests/alumna-camino-vista.test.ts` → falla (no existe el módulo).

- [ ] **Step 2: La vista**

`src/lib/alumna/camino-vista.ts`:

```ts
import { MONTHS, weekdayOf } from '@/lib/booking/time';
import type { Meta, Tomada } from './camino';
import { DIAS, DIAS_TITULO, MESES } from './fechas';
import { diaMesLargo } from './mis-clases-textos';

/*
 * Tu camino y Todas mis clases (H11 y H13): lo que se pinta, sin base. Los nombres de días y meses salen de
 * `fechas.ts` y `time.ts`.
 */

/** Con menos clases tomadas, «Lo tuyo» no sale: va la nota «Con unas clases más te decimos…» (dibujo: con una, la nota; con 27, Lo tuyo). */
export const LO_TUYO_DESDE = 3;

/** El giro de cada sello logrado, en el orden de las metas (`selloD`). */
const GIROS = [-8, 6, -4, 9, -6, 5];

const anio = (date: string) => date.slice(0, 4);

/** "2026-08-20" → "20 ago"; de otro año, "20 ago 2025". */
export function selloFecha(date: string, today: string): string {
  const base = `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  return anio(date) === anio(today) ? base : `${base} ${anio(date)}`;
}

/** "2026-11-21" → "Sábado 21 de noviembre" (la meta lograda: «Tu sello guarda esta clase»). */
export function metaFecha(date: string): string {
  return `${DIAS_TITULO[weekdayOf(date)]} ${diaMesLargo(date)}`;
}

/** Bajo el título de Tu camino. Null sin clases tomadas. */
export function desdeTexto(tomadas: number, desde: string | null, today: string): string | null {
  if (!tomadas || !desde) return null;
  const otroAnio = anio(desde) === anio(today) ? '' : ` de ${anio(desde)}`;
  if (tomadas === 1) return `Tu primera clase fue el ${DIAS[weekdayOf(desde)]} ${diaMesLargo(desde)}${otroAnio}.`;
  return `Desde el ${diaMesLargo(desde)}${otroAnio}.`;
}

export type SelloVista = {
  n: number;
  /** `rec` el logrado más reciente (en tierra), `on` los demás logrados, `sig` el que sigue, `no` los demás. */
  estado: 'rec' | 'on' | 'sig' | 'no';
  giro: number;
  /** El renglón fuerte de abajo (la fecha o «Faltan 23»), o null. */
  fuerte: string | null;
  suave: string;
};

/** Los seis sellos. `cortos`: el nombre corto de cada coach por id (`coachViews`). */
export function sellosVista(metas: Meta[], today: string, cortos: Record<string, string>): SelloVista[] {
  const ultima = metas.filter((m) => m.lograda).at(-1)?.n;
  const sigue = metas.find((m) => !m.lograda)?.n;
  return metas.map((m, i): SelloVista => {
    if (m.lograda) {
      const c = m.clase;
      return {
        n: m.n,
        estado: m.n === ultima ? 'rec' : 'on',
        giro: GIROS[i] ?? 0,
        fuerte: c ? selloFecha(c.date, today) : null,
        suave: c ? `con ${cortos[c.coachId] ?? c.coachName}` : `${m.n} ${m.n === 1 ? 'clase' : 'clases'}`,
      };
    }
    if (m.n === sigue) return { n: m.n, estado: 'sig', giro: 0, fuerte: m.faltan === 1 ? 'Falta 1' : `Faltan ${m.faltan}`, suave: 'el que sigue' };
    return { n: m.n, estado: 'no', giro: 0, fuerte: null, suave: `${m.n} clases` };
  });
}

export type MesTomadas = { month: string; titulo: string; clases: Tomada[] };

/** Las tomadas por mes, en el orden en que llegan (de la más nueva a la más vieja). */
export function porMes(lista: Tomada[], today: string): MesTomadas[] {
  const out: MesTomadas[] = [];
  for (const t of lista) {
    const month = t.date.slice(0, 7);
    let g = out.at(-1);
    if (!g || g.month !== month) {
      const nombre = MESES[Number(month.slice(5)) - 1];
      const titulo = nombre.charAt(0).toUpperCase() + nombre.slice(1) + (anio(month) === anio(today) ? '' : ` ${anio(month)}`);
      g = { month, titulo, clases: [] };
      out.push(g);
    }
    g.clases.push(t);
  }
  return out;
}

/** El día de un renglón de la lista: 28 y «sáb». */
export function filaDia(date: string): { dia: number; semana: string } {
  return { dia: Number(date.slice(8)), semana: DIAS[weekdayOf(date)].slice(0, 3) };
}

/** Mes a mes: los últimos seis meses, con su nombre corto en mayúsculas («AGO»). */
export function ultimosMeses(meses: { month: string; n: number }[], cuantos = 6): { label: string; n: number }[] {
  return meses.slice(-cuantos).map((m) => ({ label: MONTHS[Number(m.month.slice(5)) - 1].toUpperCase(), n: m.n }));
}

/** «27 clases tomadas»; null sin ninguna (la lista dice «Todas mis clases»). */
export function totalTitulo(n: number): string | null {
  if (!n) return null;
  return n === 1 ? '1 clase tomada' : `${n} clases tomadas`;
}
```

Correr: `P test tests/alumna-camino-vista.test.ts` → pasa.

- [ ] **Step 3: Las animaciones**

Al final de `src/app/alumna/alumna.css`:

```css
/*
 * El 2d (tareas 15 y 16): el número que sube contando (sin JS), el sello que se estampa, las barras de Mes a mes
 * y el texto de la meta lograda. Con «reducir movimiento» todo sale quieto en su valor final.
 */
@property --a-n {
  syntax: '<integer>';
  initial-value: 0;
  inherits: false;
}
.a-cuenta {
  --a-n: var(--a-h);
  counter-reset: a-n var(--a-n);
}
.a-cuenta::after {
  content: counter(a-n);
}
.a-estampa {
  transform: rotate(var(--a-g, 0deg));
}
@media (prefers-reduced-motion: no-preference) {
  .a-cuenta {
    animation: a-cuenta 1.2s cubic-bezier(0.2, 0.7, 0.2, 1) var(--a-dc, 0.45s) both;
  }
  .a-estampa {
    animation: a-estampa 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) var(--a-d, 0.25s) both;
  }
  .a-crece {
    transform-origin: bottom;
    animation: a-crece 0.6s cubic-bezier(0.16, 1, 0.3, 1) var(--a-d, 0.4s) both;
  }
  .a-aparece {
    animation: a-aparece 0.6s cubic-bezier(0.16, 1, 0.3, 1) var(--a-d, 1s) both;
  }
}
@keyframes a-cuenta {
  from {
    --a-n: 0;
  }
}
@keyframes a-estampa {
  0% {
    opacity: 0;
    transform: scale(1.9) rotate(calc(var(--a-g, 0deg) - 16deg));
  }
  55% {
    opacity: 1;
    transform: scale(0.92) rotate(var(--a-g, 0deg));
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(var(--a-g, 0deg));
  }
}
@keyframes a-crece {
  from {
    transform: scaleY(0);
  }
}
@keyframes a-aparece {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
```

Los nombres `a-cuenta`, `a-estampa`, `a-crece` y `a-aparece` no existen en `alumna.css` (hay `a-sello`, `a-sube` y `a-sacude` del 2c: no se tocan). Si al ejecutar alguno ya existe, renombrar el nuevo con el prefijo `a-d2-`.

- [ ] **Step 4: El sello**

`src/components/alumna/camino/sello.tsx`:

```tsx
import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Un sello de tinta (`selloD` con `f-tinta`): dos aros, el número y «clases». Logrado, se estampa al entrar con su
 * giro; el que sigue y los que faltan, punteados y quietos. `cuenta`: el número sube contando (la meta lograda).
 * Decorativo: quien lo usa pone el texto para el lector de pantalla.
 */
export function Sello({ n, estado, giro = 0, grande = false, cuenta = false, retraso }: { n: number; estado: 'rec' | 'on' | 'sig' | 'no'; giro?: number; grande?: boolean; cuenta?: boolean; /** Cuándo se estampa ("0.41s"). */ retraso?: string }) {
  const apagado = estado === 'sig' || estado === 'no';
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid aspect-square shrink-0 place-content-center place-items-center',
        grande ? 'w-[188px]' : 'w-[84px]',
        estado === 'rec' ? 'text-em' : estado === 'on' ? 'text-ink' : estado === 'sig' ? 'text-ink/60' : 'text-ink/30',
        !apagado && 'a-estampa',
      )}
      style={{ '--a-g': `${giro}deg`, ...(retraso ? { '--a-d': retraso } : {}) } as CSSProperties}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth={apagado ? 1.6 : grande ? 2.2 : 2.6} strokeDasharray={apagado ? '3 5' : undefined} />
        {apagado ? null : <circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" strokeWidth={1} />}
      </svg>
      <b className={cn('relative font-heading leading-none font-normal', grande ? 'text-[76px]' : 'text-[30px]', cuenta && 'a-cuenta')} style={cuenta ? ({ '--a-h': n, '--a-dc': '0.8s' } as CSSProperties) : undefined}>
        {cuenta ? null : n}
      </b>
      <i className={cn('relative font-semibold tracking-[.14em] uppercase not-italic', grande ? 'mt-1 text-[13px]' : 'mt-0.5 text-[9px]')}>{n === 1 ? 'clase' : 'clases'}</i>
    </span>
  );
}
```

- [ ] **Step 5: Tu camino**

`src/components/alumna/camino/camino-vista.tsx` (de servidor; las animaciones son de CSS y corren al pintarse):

```tsx
import { ChevronLeft, Clock, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { AppColumns } from '@/components/alumna/shell';
import { aInlineLink } from '@/components/alumna/text-link';
import type { Camino } from '@/lib/alumna/camino';
import { LO_TUYO_DESDE, desdeTexto, sellosVista, ultimosMeses } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import { horarioTexto } from '@/lib/alumna/mis-clases-textos';
import { dayLabelShort, timeLabel } from '@/lib/booking/time';
import { Sello } from './sello';

const TARJETA = 'flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow)';
const H2 = 'font-heading text-xl leading-6';

/** El número del título, que sube contando. */
function Cuenta({ n }: { n: number }) {
  return (
    <>
      <b aria-hidden className="a-cuenta mr-[.08em] text-[1.7em] leading-[.9] font-normal" style={{ '--a-h': n } as CSSProperties} />
      <span className="sr-only">{n}</span>
    </>
  );
}

function Sellos({ camino, today, cortos }: { camino: Camino; today: string; cortos: Record<string, string> }) {
  const v = sellosVista(camino.metas, today, cortos);
  const logradas = v.filter((s) => s.estado === 'rec' || s.estado === 'on').length;
  return (
    <section aria-labelledby="sellos-t" className={`${TARJETA} gap-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="sellos-t" className={H2}>
          Tus sellos
        </h2>
        <span className="text-sm text-(--a-txt2)">
          {logradas} de {v.length}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-5 lg:grid-cols-6">
        {v.map((s, i) => (
          <li key={s.n} className="flex flex-col items-center gap-2.5 text-center">
            <Sello n={s.n} estado={s.estado} giro={s.giro} retraso={`${(i * 0.16 + 0.25).toFixed(2)}s`} />
            <span className="flex flex-col gap-px text-sm leading-[1.35]">
              <span className="sr-only">{`Meta de ${s.n} ${s.n === 1 ? 'clase' : 'clases'}${s.estado === 'rec' || s.estado === 'on' ? ', lograda' : ''}:`}</span>
              {s.fuerte ? <b className="font-medium">{s.fuerte}</b> : null}
              <span className="text-(--a-txt2)">{s.suave}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-(--a-txt2)">
        {camino.tomadas === 0
          ? 'Cada meta deja un sello con la fecha de esa clase. El primero llega con tu primera clase.'
          : logradas === v.length
            ? 'Lograste los seis sellos. ¡Qué constancia!'
            : 'Cada sello guarda la fecha y la coach de la clase con la que llegaste.'}
      </p>
    </section>
  );
}

function MesAMes({ camino }: { camino: Camino }) {
  const meses = ultimosMeses(camino.meses);
  if (meses.length === 0) return null;
  const max = Math.max(1, ...meses.map((m) => m.n));
  return (
    <section aria-labelledby="mes-t" className={`${TARJETA} gap-3.5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="mes-t" className={H2}>
          Mes a mes
        </h2>
        <span className="text-sm text-(--a-txt2)">clases tomadas</span>
      </div>
      <div role="img" aria-label={meses.map((m) => `${m.label.toLowerCase()} ${m.n}`).join(', ')} className="flex h-[132px] items-end gap-3">
        {meses.map((m, i) => (
          <span key={m.label + i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <b className="font-heading text-[15px] font-normal">{m.n}</b>
            <span
              className="a-crece w-full max-w-11 rounded-t-[8px] rounded-b-[3px] bg-ink"
              style={{ height: `${Math.max(6, Math.round((m.n / max) * 82))}px`, '--a-d': `${(i * 0.07 + 0.4).toFixed(2)}s` } as CSSProperties}
            />
            <i className="text-[11px] font-semibold tracking-[.08em] text-(--a-txt2) not-italic">{m.label}</i>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Su coach, su reformer y su horario (lectura 8). Con pocas clases, la nota. */
function LoTuyo({ camino, coaches }: { camino: Camino; coaches: Map<string, CoachView> }) {
  if (camino.tomadas === 0) return null;
  if (camino.tomadas < LO_TUYO_DESDE || !camino.coach || !camino.reformer || !camino.horario) {
    return (
      <p className="flex items-start gap-3 border-y border-(--a-hair) py-3.5 text-sm text-(--a-txt2)">
        <Sparkles aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
        <span>Con unas clases más te decimos tu coach, tu reformer y tu horario de siempre.</span>
      </p>
    );
  }
  const coach = coaches.get(camino.coach.id);
  return (
    <section aria-labelledby="tuyo-t" className={`${TARJETA} gap-3`}>
      <h2 id="tuyo-t" className={H2}>
        Lo tuyo
      </h2>
      <div className="flex items-center gap-3">
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu coach</span>
          <b className="font-medium">{coach?.short ?? camino.coach.name}</b>
        </span>
        <span className="text-sm text-(--a-txt2)">{camino.coach.veces} clases</span>
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-(--a-sand) font-heading text-2xl">
          {camino.reformer.number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu reformer</span>
          <b className="font-medium">El {camino.reformer.number}</b>
        </span>
        <span className="text-sm text-(--a-txt2)">{camino.reformer.veces} veces</span>
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-(--a-sand)">
          <Clock className="size-[22px]" strokeWidth={1.6} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu horario</span>
          <b className="font-medium">{horarioTexto(camino.horario)}</b>
        </span>
      </div>
    </section>
  );
}

function LaUltima({ camino, coaches }: { camino: Camino; coaches: Map<string, CoachView> }) {
  const u = camino.ultima;
  if (!u) return null;
  const coach = coaches.get(u.coachId);
  return (
    <section aria-labelledby="ultima-t" className={`${TARJETA} gap-3`}>
      <h2 id="ultima-t" className={H2}>
        La última
      </h2>
      <div className="flex items-center gap-3">
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-col">
          <b className="font-medium">
            {dayLabelShort(u.date)} · {timeLabel(u.time)}
          </b>
          <span className="text-sm text-(--a-txt2)">
            Con {coach?.short ?? u.coachName} · reformer {u.reformer}
          </span>
        </span>
      </div>
    </section>
  );
}

/** Tu camino (`PINTA.camino`): celular en una columna; computadora con «Lo tuyo» y «La última» a la derecha. */
export function CaminoVista({ camino, coaches, today }: { camino: Camino; coaches: CoachView[]; today: string }) {
  const porId = new Map(coaches.map((c) => [c.id, c]));
  const cortos = Object.fromEntries(coaches.map((c) => [c.id, c.short]));
  const n = camino.tomadas;
  const desde = desdeTexto(n, camino.desde, today);
  const titulo = n ? (
    <>
      <Cuenta n={n} /> {n === 1 ? 'clase' : 'clases'}
    </>
  ) : (
    <>
      Empieza con tu primera <em>clase</em>
    </>
  );
  const ver = (bloque: boolean) =>
    n ? (
      <Link href="/mis-clases/camino/lista" className={aButton({ variant: 'outline', size: bloque ? 'md' : 'sm', block: bloque })}>
        Ver todas mis clases
      </Link>
    ) : (
      <Link href="/" className={aButton({ size: bloque ? 'md' : 'sm', block: bloque })}>
        Ver el horario
      </Link>
    );
  const sinTuyo = n < LO_TUYO_DESDE;
  const rail = (
    <div className="flex flex-col gap-6">
      {sinTuyo ? (
        <div className="flex flex-col gap-2">
          <p className={ET}>Lo tuyo</p>
          <h2 className={H2}>Aquí va a salir tu coach, tu reformer y tu horario de siempre.</h2>
        </div>
      ) : (
        <LoTuyo camino={camino} coaches={porId} />
      )}
      <LaUltima camino={camino} coaches={porId} />
    </div>
  );
  return (
    <AppColumns rail={rail} railLabel="Lo tuyo" railDesktopOnly>
      <div className="flex flex-col gap-6">
        <Link href="/mis-clases" aria-label="Regresar a Mis clases" className="grid size-11 place-items-center rounded-full bg-(--a-card) lg:hidden">
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <p className={ET}>
              <Link href="/mis-clases" className={`${aInlineLink} hidden lg:inline`}>
                Mis clases
              </Link>
              <span className="hidden lg:inline"> · </span>
              Tu camino
            </p>
            <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">{titulo}</h1>
            {desde ? <p className="text-(--a-txt2)">{desde}</p> : null}
          </div>
          <div className="hidden shrink-0 lg:block">{ver(false)}</div>
        </div>
        <Sellos camino={camino} today={today} cortos={cortos} />
        <div className="flex flex-col gap-6 lg:hidden">
          <LoTuyo camino={camino} coaches={porId} />
        </div>
        <MesAMes camino={camino} />
        <div className="flex flex-col gap-6 lg:hidden">
          <LaUltima camino={camino} coaches={porId} />
          {ver(true)}
        </div>
      </div>
    </AppColumns>
  );
}
```

Si las páginas hijas del 2c (Movimientos) ya traen su propio botón de regresar en celular con otro componente, usar ese en lugar del `Link` con `ChevronLeft` (aquí y en la lista).

- [ ] **Step 6: Todas mis clases y la página de Tu camino**

`src/components/alumna/camino/lista-meses.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { aButton } from '@/components/alumna/button';
import { filaDia, type MesTomadas } from '@/lib/alumna/camino-vista';
import { timeLabel } from '@/lib/booking/time';

/** Cuántos meses se ven al abrir (`PINTA.lista`: dos) y cuántos suma «Ver meses anteriores» (uno). */
const AL_ABRIR = 2;

/** Cada mes en su tarjeta, de la clase más nueva a la más vieja (H13). Los datos ya llegaron todos: no hay «Cargando…». */
export function ListaMeses({ meses, cortos }: { meses: MesTomadas[]; cortos: Record<string, string> }) {
  const [ver, setVer] = useState(AL_ABRIR);
  return (
    <>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        {meses.slice(0, ver).map((g) => (
          <section key={g.month} aria-labelledby={`m-${g.month}`} className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow)">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id={`m-${g.month}`} className="font-heading text-xl leading-6">
                {g.titulo}
              </h2>
              <span className="text-sm text-(--a-txt2)">{g.clases.length === 1 ? '1 clase' : `${g.clases.length} clases`}</span>
            </div>
            <ul>
              {g.clases.map((t) => {
                const d = filaDia(t.date);
                return (
                  <li key={t.bookingId} className="grid min-h-[60px] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-(--a-hair) py-2.5">
                    <span className="flex flex-col items-center leading-none">
                      <b className="font-heading text-[22px] font-normal">{d.dia}</b>
                      <i className="mt-[3px] text-[11px] font-semibold tracking-[.08em] text-(--a-txt2) uppercase not-italic">{d.semana}</i>
                    </span>
                    <span className="flex min-w-0 flex-col gap-px">
                      <b className="font-medium">{timeLabel(t.time)}</b>
                      <span className="truncate text-sm text-(--a-txt2)">Con {cortos[t.coachId] ?? t.coachName}</span>
                    </span>
                    <span className="text-sm text-(--a-txt2)">Reformer {t.reformer}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {ver < meses.length ? (
        <div className="flex justify-center">
          <button type="button" onClick={() => setVer((v) => v + 1)} className={aButton({ variant: 'outline', size: 'sm' })}>
            Ver meses anteriores
          </button>
        </div>
      ) : null}
    </>
  );
}
```

`src/app/alumna/(app)/mis-clases/camino/lista/page.tsx`:

```tsx
import { CalendarDays, ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ListaMeses } from '@/components/alumna/camino/lista-meses';
import { ET } from '@/components/alumna/et';
import { AppColumns } from '@/components/alumna/shell';
import { aInlineLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { loadTomadas } from '@/lib/alumna/camino';
import { porMes } from '@/lib/alumna/camino-vista';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Todas mis clases' };

/** Todas mis clases (`PINTA.lista`): solo en lista, por mes. */
export default async function ListaPage() {
  const alumna = await requireAlumna();
  const lista = await loadTomadas(db, alumna.id);
  const coaches = await coachViews(db, [...new Set(lista.map((t) => t.coachId))]);
  const cortos = Object.fromEntries(coaches.map((c) => [c.id, c.short]));
  const n = lista.length;
  return (
    <AppColumns>
      <div className="flex flex-col gap-6">
        <Link href="/mis-clases/camino" aria-label="Regresar a Tu camino" className="grid size-11 place-items-center rounded-full bg-(--a-card) lg:hidden">
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <div className="flex flex-col gap-2">
          <p className={ET}>
            <Link href="/mis-clases/camino" className={aInlineLink}>
              Tu camino
            </Link>{' '}
            · Todas mis clases
          </p>
          <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">
            {n === 0 ? (
              <>
                Todas mis <em>clases</em>
              </>
            ) : (
              <>
                {n} {n === 1 ? 'clase' : 'clases'} <em>{n === 1 ? 'tomada' : 'tomadas'}</em>
              </>
            )}
          </h1>
        </div>
        {n === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-[24px] bg-(--a-card) p-6 text-center shadow-(--a-card-shadow)">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-sand)">
              <CalendarDays className="size-5" strokeWidth={1.6} />
            </span>
            <p className="text-(--a-txt2) [text-wrap:balance]">Aún no has tomado clases. Aquí va a quedar cada una, con su fecha y su coach.</p>
            <Link href="/" className={aButton({ size: 'sm' })}>
              Ver el horario
            </Link>
          </section>
        ) : (
          <ListaMeses meses={porMes(lista, studioDate(new Date()))} cortos={cortos} />
        )}
      </div>
    </AppColumns>
  );
}
```

(`totalTitulo` queda para quien necesite el título en texto plano —el `<title>` o una prueba—; la página lo arma con la cursiva del dibujo.)

`src/app/alumna/(app)/mis-clases/camino/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { CaminoVista } from '@/components/alumna/camino/camino-vista';
import { db } from '@/db';
import { loadCamino } from '@/lib/alumna/camino';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Tu camino' };

/** Tu camino (H11): los seis sellos, Mes a mes, Lo tuyo y La última. */
export default async function CaminoPage() {
  const alumna = await requireAlumna();
  const now = new Date();
  const camino = await loadCamino(db, alumna.id, now);
  const ids = new Set<string>();
  for (const m of camino.metas) if (m.clase) ids.add(m.clase.coachId);
  if (camino.coach) ids.add(camino.coach.id);
  if (camino.ultima) ids.add(camino.ultima.coachId);
  const coaches = await coachViews(db, [...ids]);
  return <CaminoVista camino={camino} coaches={coaches} today={studioDate(now)} />;
}
```

- [ ] **Step 7: La meta lograda**

`src/components/alumna/camino/meta-lograda.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { metaVistaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { Papelitos } from '@/components/alumna/papelitos';
import { aTextLink } from '@/components/alumna/text-link';
import { metaFecha } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import type { Celebracion } from '@/lib/alumna/metas';
import { celebracionTexto } from '@/lib/alumna/mis-clases-textos';
import { Sello } from './sello';

/**
 * La meta lograda (H12, `PINTA.meta` con tono cálido y 20 papelitos). Sale una vez: se anota como vista al tocar
 * «Seguir», «Ver mi camino», la ✕, Escape o afuera. Si no, el `refresh()` de otra acción la volvería a traer (lectura 20).
 * En celular ocupa la pantalla; en computadora es una ventana de 560 px.
 */
export function MetaLograda({ meta, coach }: { meta: Celebracion; coach: CoachView | null }) {
  const [open, setOpen] = useState(true);
  const anotada = useRef(false);
  const anotar = () => {
    if (anotada.current) return;
    anotada.current = true;
    // Si falla, la siguiente carga la vuelve a enseñar: mejor eso que perderla.
    void metaVistaAction({ n: meta.n }).catch(() => undefined);
  };
  const cerrar = () => {
    anotar();
    setOpen(false);
  };
  const t = celebracionTexto(meta);
  // «Llegaste a 25 clases, <em>Sofía.</em>»: el nombre en cursiva, como el dibujo.
  const corte = t.title.lastIndexOf(meta.nombre);
  const titulo =
    corte > 0 ? (
      <>
        {t.title.slice(0, corte)}
        <em>{t.title.slice(corte)}</em>
      </>
    ) : (
      t.title
    );
  return (
    <AModal open={open} onClose={cerrar} className="max-lg:inset-0 max-lg:top-0 max-lg:max-h-none max-lg:translate-y-0 max-lg:rounded-none max-lg:data-starting-style:translate-y-0 lg:w-[560px]">
      {open ? <Papelitos n={20} /> : null}
      <div className="flex min-h-full flex-col items-center gap-7 px-6 pt-14 pb-7 text-center lg:px-12 lg:pt-12">
        <div className="mt-auto lg:mt-0">
          <Sello n={meta.n} estado="rec" grande cuenta retraso="0.3s" giro={-4} />
        </div>
        <div className="a-aparece flex flex-col items-center gap-3">
          <p className={ET}>{t.eyebrow}</p>
          <AModalTitle className="max-w-[11em] font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">{titulo}</AModalTitle>
          {t.body ? <AModalDescription className="text-(--a-txt2) [text-wrap:balance]">{t.body}</AModalDescription> : null}
          {meta.clase ? (
            <p className="mt-1 flex flex-col items-center gap-0.5 border-t border-ink/15 pt-3.5 text-sm text-(--a-txt2)">
              <span>Tu sello guarda esta clase</span>
              <b className="font-medium text-ink">
                {metaFecha(meta.clase.date)} · con {coach?.short ?? meta.clase.coachName}
              </b>
            </p>
          ) : null}
        </div>
        <div className="mt-auto flex w-full flex-col items-center gap-2 lg:mt-0">
          <AButton block onClick={cerrar}>
            Seguir
          </AButton>
          <Link href="/mis-clases/camino" onClick={cerrar} className={aTextLink}>
            <span>Ver mi camino</span>
          </Link>
        </div>
      </div>
    </AModal>
  );
}
```

Si `tailwind-merge` deja ganar `top-1/2` o `-translate-y-1/2` de `AModal` sobre los `max-lg:` de aquí (revisar a 390 px: la ventana debe ocupar toda la pantalla), agregar a `AModal` una prop `full?: boolean` que cambie esas dos clases solo en celular, sin tocar a quien ya la usa.

- [ ] **Step 8: El layout `(app)`: solo lo que agrega la ventana**

Antes de escribir, leer `src/app/alumna/(app)/layout.tsx` **como esté** (revisión C5: ahí ya están `RefreshAlumnaSession`, `PushSync`, el saldo en `pass` y el `volver` de Entrar, y el 2e pudo sumar más). No se quita ni se rehace nada. Son tres cambios:

1. Imports nuevos:

```ts
import { MetaLograda } from '@/components/alumna/camino/meta-lograda';
import { coachViews } from '@/lib/alumna/horario';
import { pendingGoal } from '@/lib/alumna/metas';
import { errorSummary } from '@/lib/alumna/safe-log';
```

2. Justo después de la línea que lee el saldo y los avisos (`const [saldo, unread] = await Promise.all(…)`):

```ts
  // La meta por celebrar (H12). Corre en todas las pantallas: si falla, la página sale sin la ventana.
  const meta = await pendingGoal(db, alumna.id).catch((err: unknown) => {
    console.error('[alumna] no se pudo leer la meta por celebrar:', errorSummary(err));
    return null;
  });
  const metaCoach = meta?.clase ? ((await coachViews(db, [meta.clase.coachId]).catch(() => []))[0] ?? null) : null;
```

3. Dentro de `<AlumnaShell …>`, después de `{children}`:

```tsx
        {meta ? <MetaLograda key={meta.n} meta={meta} coach={metaCoach} /> : null}
```

`key={meta.n}`: si llega una meta más alta, la ventana nace de nuevo; con la misma, el `refresh()` de otra acción no la vuelve a abrir (se queda su estado). Y en cuanto `metaVistaAction` termina, la siguiente carga ya no la trae.

- [ ] **Step 9: Revisar y commit**

```
P test tests/alumna-camino-vista.test.ts
P exec tsc --noEmit
P lint
```

Esperado: la prueba pasa; `tsc` limpio; lint sin errores nuevos. A mano (`P dev`): `/mis-clases/camino` con una alumna con tomadas: los sellos se estampan en orden y el número sube contando; con «reducir movimiento» (DevTools → Rendering → `prefers-reduced-motion: reduce`) todo sale quieto, con el número final y sin papelitos. Las pruebas de navegador que pasan por el layout (`armazon`, `entrar`, `horario`, `reservar`) se corren en la tarea 17.

```
git add src/lib/alumna/camino-vista.ts tests/alumna-camino-vista.test.ts src/components/alumna/camino "src/app/alumna/(app)/mis-clases/camino" src/app/alumna/alumna.css "src/app/alumna/(app)/layout.tsx"
git commit -m "Pantallas del 2d: Tu camino con los seis sellos (H11), Todas mis clases por mes (H13) y la meta lograda una sola vez en el layout (H12)"
```

### Task 16: Congelar (H14) y los estados de después

Dibujo: `PINTA.cong` y `estadoCong` de `fuente\mas-2d.js` con `forma: 'una'` (una sola página, el motivo primero); estilos `d2-seg`, `d2-cal`, `d2-dc`, `d2-res`, `d2-rn`, `d2-rl`, `d2-al`, `d2-eg`, `d2-dt` y `d2-cpt` de `fuente\mas-2d.css`. Decidido: sin texto del tope (los días que no se pueden van apagados y, al tocarlos, el calendario se sacude, el teléfono vibra si puede y sale el aviso); seis semanas en celular; en computadora un mes y el segundo solo si la pausa puede cruzar; sin columna en computadora y con el copo en un círculo blanco de 64 px a la derecha del título (decorativo); el botón dice qué falta.

**Files:**
- Create: `src/lib/alumna/calendario-pausa.ts` (puro) y `tests/alumna-calendario-pausa.test.ts`
- Create: `src/components/alumna/congelar/calendario.tsx`, `pausa-form.tsx`, `pausa-estado.tsx`, `congelar-vista.tsx` (en `src/components/alumna/congelar/`)
- Create: `src/app/alumna/(app)/congelar/page.tsx`

**Modelo:** Opus en high, con comprobación visual a 390 y 1280 px (revisión aparte con Opus en high).

**Lo que usa de otras tareas:** tarea 19: `Pausa` con `{ estado: 'usada'; requestId; from; to; quitada }` y la de `'pausa'` con `sigue` y `venceSiQuita`; `PaqueteCongelable.diasQuedan` (0 si ya la usó), `usada`, `enFila` y `problema` con los textos nuevos; tarea 24: `pausaAceptadaTexto`, `usadaTexto`, `topePausaTexto`, `vencePausaTexto`, `regresanTexto` y `RETIRADA_TOAST` en `mis-clases-textos.ts` (aquí no se repiten; revisión, menor 10); `pausaPreview` recibe `usada` y `enFila` (si al final no los recibe, quitar esas dos llaves en `resumenPausa`). Tarea 28: `Copo` en `src/components/alumna/copo.tsx` (props de un ícono de lucide: `className`, `strokeWidth`). Tarea 12: `AvisoListo` y la ventana de «Quitar la pausa» (H6), que Mis clases abre con `/mis-clases?quitar=pausa`; Mis clases liga «Congelar» a `/congelar` (sin `?paquete`, la página toma el que está usando). `pedirPausaAction`, `retirarPausaAction`, `loadCongelar`, `MOTIVOS`, `OTRO_TEXTO`, `diaMesLargo` y `ultimoDiaPosible` ya existen.

**Qué paquete:** `?paquete=<id>`; sin él (o con uno que no es suyo), el primero de `loadCongelar` (el que está usando). Su saldo sale de `loadPackages` (`balance`): `PaqueteCongelable` no lo trae.

**Estados** (`estadoCongelar`), en este orden: sin paquete vigente → `sinpaq`; en revisión → `revision` (o `enviada` justo después de mandarla); en pausa → `pausa` (si todavía no empieza, el mismo estado con «Pausa aceptada» y sus fechas: revisión C3); ya usó la pausa → `usada`; no se pudo → `no` («Pedir otras fechas» abre el formulario); en fila (`startsOn > hoy`) → `fila`; si no, el formulario (`pedir`, con `enviando` y `falla` dentro). «Quitaste la pausa» no es un estado de esta página: quitarla se hace en Mis clases (H6) y de ahí sale su aviso.

- [ ] **Step 1: La prueba del calendario y los textos (falla)**

`tests/alumna-calendario-pausa.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  alertaTexto,
  apagado,
  celdasMes,
  diaLargo,
  diasCelular,
  estadoCongelar,
  faltaTexto,
  mesesComputadora,
  paqueteLinea,
  rangoCalendario,
  rangoCorto,
  rangoTexto,
  resumenPausa,
  tocarDia,
} from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
// `regresanTexto`, `topePausaTexto` y `vencePausaTexto` viven en `mis-clases-textos.ts` y ya los prueba la tarea 24.

// Lunes 30 de noviembre de 2026; el paquete vence el miércoles 30 de diciembre.
const HOY = '2026-11-30';
const LIM = { today: HOY, expiresOn: '2026-12-30', diasQuedan: 15 };
const paq = (o: Partial<PaqueteCongelable> = {}): PaqueteCongelable => ({
  id: 'p1',
  name: 'Paquete 8 clases',
  classes: 8,
  startsOn: '2026-11-01',
  expiresOn: '2026-12-30',
  pauses: [],
  diasUsados: 0,
  diasQuedan: 15,
  usada: false,
  enFila: false,
  pausa: null,
  problema: null,
  reservas: [{ bookingId: 'b1', date: '2026-12-02', time: '19:00' }],
  ...o,
});

describe('congelar: fechas en palabras', () => {
  it('un día y un rango', () => {
    expect(diaLargo('2026-12-02')).toBe('miércoles 2 de diciembre');
    expect(rangoTexto('2026-12-02', '2026-12-08')).toBe('del miércoles 2 al martes 8 de diciembre');
    expect(rangoTexto('2026-11-26', '2026-12-05')).toBe('del jueves 26 de noviembre al sábado 5 de diciembre');
    expect(rangoTexto('2026-12-02', '2026-12-02')).toBe('el miércoles 2 de diciembre');
    expect(rangoCorto('2026-11-10', '2026-11-16')).toBe('del 10 al 16 de noviembre');
    expect(rangoCorto('2026-11-28', '2026-12-03')).toBe('del 28 de noviembre al 3 de diciembre');
  });
  it('el renglón del paquete', () => {
    expect(paqueteLinea(paq(), 6)).toBe('Te quedan 6 clases · vence el 30 dic');
    expect(paqueteLinea(paq(), 1)).toBe('Te queda 1 clase · vence el 30 dic');
    expect(paqueteLinea(paq({ classes: null }), 0)).toBe('Ilimitado · vence el 30 dic');
  });
});

describe('congelar: tocar los días', () => {
  it('primer día, último día y uno nuevo', () => {
    expect(tocarDia(null, '2026-12-02', LIM)).toEqual({ sel: { from: '2026-12-02', to: null }, alerta: null });
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-08', LIM)).toEqual({ sel: { from: '2026-12-02', to: '2026-12-08' }, alerta: null });
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-02', LIM).sel).toEqual({ from: '2026-12-02', to: '2026-12-02' });
    expect(tocarDia({ from: '2026-12-02', to: '2026-12-08' }, '2026-12-10', LIM).sel).toEqual({ from: '2026-12-10', to: null });
    expect(tocarDia({ from: '2026-12-08', to: null }, '2026-12-03', LIM).sel).toEqual({ from: '2026-12-03', to: null });
  });
  it('más de 15 días: sacude y no cambia', () => {
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-16', LIM).alerta).toBeNull();
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-17', LIM)).toEqual({ sel: { from: '2026-12-02', to: null }, alerta: 'tope' });
  });
  it('empezar después de que vence: sacude; terminar después sí se puede (lectura 17)', () => {
    expect(tocarDia(null, '2026-12-31', LIM)).toEqual({ sel: null, alerta: 'vence' });
    expect(tocarDia({ from: '2026-12-28', to: null }, '2027-01-05', LIM).sel).toEqual({ from: '2026-12-28', to: '2027-01-05' });
  });
  it('un día que ya pasó no hace nada', () => {
    expect(tocarDia(null, '2026-11-29', LIM)).toEqual({ sel: null, alerta: null });
  });
  it('qué días se ven apagados', () => {
    expect(apagado('2026-12-31', null, LIM)).toBe(true);
    expect(apagado('2026-12-30', null, LIM)).toBe(false);
    expect(apagado('2026-12-17', { from: '2026-12-02', to: null }, LIM)).toBe(true);
    expect(apagado('2027-01-05', { from: '2026-12-28', to: null }, LIM)).toBe(false);
  });
  it('los avisos', () => {
    expect(alertaTexto('tope', { from: '2026-12-02', to: null }, LIM)).toBe('Una pausa dura 15 días como máximo. Puedes elegir hasta el miércoles 16 de diciembre.');
    // Los dos salen de la tarea 24 (`topePausaTexto` y `vencePausaTexto`), que dice el día de la semana.
    expect(alertaTexto('vence', null, LIM)).toBe('Tu paquete vence el miércoles 30 de diciembre. La pausa tiene que empezar ese día o antes.');
    expect(alertaTexto(null, null, LIM)).toBeNull();
  });
});

describe('congelar: el calendario', () => {
  it('celular: seis semanas desde el lunes; siete si la pausa puede pasar de ahí', () => {
    const d = diasCelular(HOY, null, 15);
    expect(d).toHaveLength(42);
    expect([d[0], d.at(-1)]).toEqual(['2026-11-30', '2027-01-10']);
    expect(rangoCalendario(d)).toBe('30 nov – 10 ene');
    expect(diasCelular('2026-12-02', null, 15)[0]).toBe('2026-11-30');
    expect(diasCelular(HOY, { from: '2026-12-30', to: null }, 15)).toHaveLength(49);
  });
  it('computadora: un mes; el segundo si la pausa puede cruzar', () => {
    expect(mesesComputadora('2026-12-03', null, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12']);
    expect(mesesComputadora('2026-12-03', { from: '2026-12-20', to: null }, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12', '2027-01']);
    expect(mesesComputadora('2026-12-03', { from: '2026-12-02', to: '2026-12-08' }, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12']);
    // A menos de 15 días de acabar el mes, y con el paquete vigente en el siguiente, ya sale el segundo.
    expect(mesesComputadora(HOY, null, LIM)).toEqual(['2026-11', '2026-12']);
  });
  it('las celdas de un mes', () => {
    const c = celdasMes('2026-12');
    expect(c.blancos).toBe(1);
    expect(c.dias).toHaveLength(31);
    expect(c.dias[0]).toBe('2026-12-01');
  });
});

describe('congelar: el resumen, el botón y el estado', () => {
  it('el resumen vivo', () => {
    expect(resumenPausa(paq(), null, HOY, 15)).toEqual({ paso: 'fechas' });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: null }, HOY, 15)).toEqual({ paso: 'ultimo', desde: 'miércoles 2 de diciembre' });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-08' }, HOY, 15)).toEqual({
      paso: 'listo',
      dias: 7,
      maximo: false,
      rango: 'del miércoles 2 al martes 8 de diciembre',
      venceria: '6 de enero',
      regresan: 'Tu clase del miércoles 2 regresa a tu paquete.',
    });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-16' }, HOY, 15)).toMatchObject({ paso: 'listo', dias: 15, maximo: true });
  });
  it('el botón dice qué falta', () => {
    const listo = resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-08' }, HOY, 15);
    expect(faltaTexto(null, '', null, { paso: 'fechas' })).toBe('Elige un motivo');
    expect(faltaTexto('viaje', '', null, { paso: 'fechas' })).toBe('Elige las fechas');
    expect(faltaTexto('viaje', '', { from: '2026-12-02', to: null }, { paso: 'ultimo', desde: '' })).toBe('Elige el último día');
    expect(faltaTexto('otro', '  ', { from: '2026-12-02', to: '2026-12-08' }, listo)).toBe('Cuéntanos el motivo');
    expect(faltaTexto('otro', 'Me operan', { from: '2026-12-02', to: '2026-12-08' }, listo)).toBeNull();
    expect(faltaTexto('viaje', '', { from: '2026-12-02', to: '2026-12-08' }, { paso: 'problema', texto: 'x' })).toBe('Elige otras fechas');
  });
  it('qué enseña la página', () => {
    expect(estadoCongelar(null, HOY)).toBe('sinpaq');
    expect(estadoCongelar(paq(), HOY)).toBe('pedir');
    expect(estadoCongelar(paq({ startsOn: '2026-12-31' }), HOY)).toBe('fila');
    expect(estadoCongelar(paq({ pausa: { estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false } }), HOY)).toBe('usada');
    expect(estadoCongelar(paq({ pausa: { estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: null } }), HOY)).toBe('no');
  });
});
```

Correr: `P test tests/alumna-calendario-pausa.test.ts` → falla (no existe el módulo).

- [ ] **Step 2: El calendario y los textos**

`src/lib/alumna/calendario-pausa.ts`:

```ts
import { addDays, dayMonth, weekdayOf } from '@/lib/booking/time';
import type { FreezeReason } from '@/lib/booking/freeze';
import type { PaqueteCongelable } from './congelar';
import { DIAS } from './fechas';
import { diaMesLargo, regresanTexto, topePausaTexto, vencePausaTexto } from './mis-clases-textos';
import { pausaPreview, ultimoDiaPosible } from './pausa';

/*
 * Congela tu paquete (H14): el calendario, el resumen vivo y lo que enseña la página. Puro: corre en el navegador
 * con lo que da `loadCongelar`. Al mandar, el servidor revisa todo otra vez (`requestFreeze`).
 */

export type Seleccion = { from: string; to: string | null } | null;
export type Alerta = 'tope' | 'vence' | null;
/** Hoy (de Cancún, del servidor), el vencimiento del paquete y los días de pausa que le quedan. */
export type Limites = { today: string; expiresOn: string; diasQuedan: number };

const numero = (date: string) => Number(date.slice(8));
const diaYNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${numero(date)}`;
const mes = (date: string) => date.slice(0, 7);

/** "2026-12-02" → "miércoles 2 de diciembre". */
export function diaLargo(date: string): string {
  return `${DIAS[weekdayOf(date)]} ${diaMesLargo(date)}`;
}

/** «del miércoles 2 al martes 8 de diciembre»; «el miércoles 2 de diciembre» si es un día. */
export function rangoTexto(from: string, to: string): string {
  if (from === to) return `el ${diaLargo(from)}`;
  return mes(from) === mes(to) ? `del ${diaYNumero(from)} al ${diaLargo(to)}` : `del ${diaLargo(from)} al ${diaLargo(to)}`;
}

/** «del 10 al 16 de noviembre» (Ya usaste la pausa). */
export function rangoCorto(from: string, to: string): string {
  return mes(from) === mes(to) ? `del ${numero(from)} al ${diaMesLargo(to)}` : `del ${diaMesLargo(from)} al ${diaMesLargo(to)}`;
}

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Te quedan 6 clases · vence el 30 dic» (bajo el título). */
export function paqueteLinea(p: Pick<PaqueteCongelable, 'classes' | 'expiresOn'>, quedan: number): string {
  const saldo = p.classes === null ? 'Ilimitado' : quedan === 1 ? 'Te queda 1 clase' : `Te quedan ${quedan} clases`;
  return `${saldo} · vence el ${dayMonth(p.expiresOn)}`;
}

/** ¿Se ve apagado (y al tocarlo sacude)? Antes de elegir el primero, después del vencimiento; con el primero, más allá del tope. */
export function apagado(d: string, sel: Seleccion, lim: Limites): boolean {
  if (sel && sel.to === null && d >= sel.from) return d > ultimoDiaPosible(sel.from, lim.diasQuedan);
  return d > lim.expiresOn;
}

/** Tocar un día: el primero, el último, o un aviso (y no cambia nada). El primero puede ser hasta el vencimiento; el último, después (lectura 17). */
export function tocarDia(sel: Seleccion, d: string, lim: Limites): { sel: Seleccion; alerta: Alerta } {
  if (d < lim.today) return { sel, alerta: null };
  if (sel && sel.to === null && d >= sel.from) {
    return d > ultimoDiaPosible(sel.from, lim.diasQuedan) ? { sel, alerta: 'tope' } : { sel: { from: sel.from, to: d }, alerta: null };
  }
  if (d > lim.expiresOn) return { sel, alerta: 'vence' };
  return { sel: { from: d, to: null }, alerta: null };
}

/** El aviso al tocar un día que no se puede. Los textos son los de la tarea 24 (revisión, menor 10). */
export function alertaTexto(alerta: Alerta, sel: Seleccion, lim: Limites): string | null {
  if (alerta === 'tope' && sel) return topePausaTexto(sel.from, lim.diasQuedan);
  if (alerta === 'vence') return vencePausaTexto(lim.expiresOn);
  return null;
}

/** Celular: seis semanas desde el lunes de esta semana; siete si el último día posible cae después. */
export function diasCelular(today: string, sel: Seleccion, diasQuedan: number): string[] {
  const inicio = addDays(today, -weekdayOf(today));
  const n = sel && ultimoDiaPosible(sel.from, diasQuedan) > addDays(inicio, 41) ? 49 : 42;
  return Array.from({ length: n }, (_, i) => addDays(inicio, i));
}

/** «30 nov – 10 ene», arriba del calendario de celular. */
export function rangoCalendario(dias: string[]): string {
  return `${dayMonth(dias[0])} – ${dayMonth(dias[dias.length - 1])}`;
}

const siguienteMes = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};
const ultimoDelMes = (m: string) => addDays(`${siguienteMes(m)}-01`, -1);

/**
 * Computadora: el mes de hoy y, solo si la pausa puede cruzar, el siguiente. Con un primer día, cruza si su último día
 * posible (o el que eligió) cae en el mes siguiente. Sin primer día, si faltan menos de 15 días para que acabe el mes y
 * el paquete sigue vigente en el siguiente (si no, no podría elegir un primer día del mes que sigue).
 */
export function mesesComputadora(today: string, sel: Seleccion, lim: Limites): string[] {
  const m1 = mes(today);
  const fin = ultimoDelMes(m1);
  const cruza = sel ? (sel.to ?? ultimoDiaPosible(sel.from, lim.diasQuedan)) > fin : addDays(today, 14) > fin && lim.expiresOn > fin;
  return cruza ? [m1, siguienteMes(m1)] : [m1];
}

/** Las celdas de un mes: cuántas van vacías antes del día 1 (lunes primero) y sus días. */
export function celdasMes(m: string): { blancos: number; dias: string[] } {
  const primero = `${m}-01`;
  const n = numero(ultimoDelMes(m));
  return { blancos: weekdayOf(primero), dias: Array.from({ length: n }, (_, i) => addDays(primero, i)) };
}

export type Resumen =
  | { paso: 'fechas' }
  | { paso: 'ultimo'; desde: string }
  | { paso: 'listo'; dias: number; maximo: boolean; rango: string; venceria: string; regresan: string | null }
  | { paso: 'problema'; texto: string };

/** El resumen vivo («Tu solicitud»): cuántos días, cuándo vencería y qué clases regresan. */
export function resumenPausa(p: PaqueteCongelable, sel: Seleccion, today: string, pausaDiasMax: number): Resumen {
  if (!sel) return { paso: 'fechas' };
  if (sel.to === null) return { paso: 'ultimo', desde: diaLargo(sel.from) };
  const pv = pausaPreview({ pkg: p, from: sel.from, to: sel.to, today, usedDays: p.diasUsados, hasOpen: false, reservas: p.reservas, usada: p.usada, enFila: p.enFila }, { pausaDiasMax });
  if (!pv.ok) return { paso: 'problema', texto: pv.problema };
  return { paso: 'listo', dias: pv.dias, maximo: pv.dias === pausaDiasMax, rango: rangoTexto(sel.from, sel.to), venceria: diaMesLargo(pv.venceria), regresan: regresanTexto(pv.regresan, today) };
}

/** Lo que dice debajo del botón apagado; null si ya se puede enviar. */
export function faltaTexto(motivo: FreezeReason | null, nota: string, sel: Seleccion, res: Resumen): string | null {
  if (!motivo) return 'Elige un motivo';
  if (!sel) return 'Elige las fechas';
  if (sel.to === null) return 'Elige el último día';
  if (motivo === 'otro' && !nota.trim()) return 'Cuéntanos el motivo';
  if (res.paso === 'problema') return 'Elige otras fechas';
  return null;
}

export type EstadoCongelar = 'sinpaq' | 'revision' | 'pausa' | 'usada' | 'no' | 'fila' | 'pedir';

/** Qué enseña la página para ese paquete. */
export function estadoCongelar(p: PaqueteCongelable | null, today: string): EstadoCongelar {
  if (!p) return 'sinpaq';
  if (p.pausa?.estado === 'revision') return 'revision';
  if (p.pausa?.estado === 'pausa') return 'pausa';
  if (p.pausa?.estado === 'usada') return 'usada';
  if (p.pausa?.estado === 'no') return 'no';
  if (p.startsOn > today) return 'fila';
  return 'pedir';
}
```

Si `FreezeReason` no se puede importar en el navegador desde `@/lib/booking/freeze` (ese archivo toca la base), usar `type FreezeReason = (typeof MOTIVOS)[number]['value']` con `MOTIVOS` de `mis-clases-textos.ts`, aquí y en los componentes. `import type` no lleva código al navegador, así que lo normal es que sirva.

Correr: `P test tests/alumna-calendario-pausa.test.ts` → pasa.

- [ ] **Step 3: El calendario**

`src/components/alumna/congelar/calendario.tsx`:

```tsx
'use client';

import { forwardRef } from 'react';
import { ET } from '@/components/alumna/et';
import { apagado, celdasMes, diaLargo, diasCelular, mesesComputadora, rangoCalendario, type Limites, type Seleccion } from '@/lib/alumna/calendario-pausa';
import { MESES } from '@/lib/alumna/fechas';
import { MONTHS } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Props = { lim: Limites; sel: Seleccion; /** Los días en que tiene clase (un punto). */ conClase: Set<string>; onTocar: (d: string) => void };

const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function Semana() {
  return (
    <div aria-hidden className="grid grid-cols-7">
      {SEMANA.map((x, i) => (
        <span key={i} className="pb-1 text-center text-[11px] font-semibold tracking-[.08em] text-(--a-txt2)">
          {x}
        </span>
      ))}
    </div>
  );
}

/** Un día (`diaC` y `.d2-dc`): el primero y el último en un círculo carbón, los de en medio sobre arena, un punto si tiene clase. */
function Dia({ d, lim, sel, conClase, onTocar }: Props & { d: string }) {
  const ini = sel?.from === d;
  const fin = sel?.to === d;
  const en = !!sel?.to && d > sel.from && d < sel.to;
  const uno = ini && (fin || sel?.to === null);
  const pasado = d < lim.today;
  const lej = !pasado && apagado(d, sel, lim);
  const clase = conClase.has(d);
  const marcado = ini || fin;
  return (
    <button
      type="button"
      disabled={pasado}
      aria-pressed={ini || fin || en}
      aria-label={`${diaLargo(d)}${clase ? ', tienes clase' : ''}${lej ? ', no se puede' : ''}`}
      onClick={() => onTocar(d)}
      className={cn(
        'relative isolate grid h-11 place-items-center text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-30',
        en && 'bg-(--a-sand)',
        lej && 'opacity-[.36]',
        marcado && !uno && 'before:absolute before:inset-y-0 before:-z-20 before:bg-(--a-sand)',
        ini && !uno && 'before:right-0 before:left-1/2',
        fin && !uno && 'before:right-1/2 before:left-0',
        marcado && 'after:absolute after:top-0.5 after:left-[calc(50%-20px)] after:-z-10 after:size-10 after:rounded-full after:bg-ink',
      )}
    >
      <b className={cn('relative font-medium', marcado && 'text-background')}>{Number(d.slice(8))}</b>
      {!marcado && (d === lim.today || d.endsWith('-01')) ? (
        <i className="absolute inset-x-0 bottom-0 text-center text-[9px] font-semibold tracking-[.06em] text-(--a-txt2) uppercase not-italic">{d === lim.today ? 'hoy' : MONTHS[Number(d.slice(5, 7)) - 1]}</i>
      ) : null}
      {clase ? <u aria-hidden className={cn('absolute size-[5px] rounded-full', marcado ? 'top-2 left-[calc(50%+8px)] bg-background' : 'top-[5px] left-[calc(50%+12px)] bg-em')} /> : null}
    </button>
  );
}

/**
 * El calendario de la pausa. Celular: seis semanas (siete si la pausa puede pasar de ahí). Computadora: el mes de hoy
 * y el siguiente solo si la pausa puede cruzar. Los dos se pintan y cada ancho esconde el otro.
 * El `ref` es para sacudirlo al tocar un día que no se puede.
 */
export const Calendario = forwardRef<HTMLDivElement, Props>(function Calendario(props, ref) {
  const dias = diasCelular(props.lim.today, props.sel, props.lim.diasQuedan);
  const meses = mesesComputadora(props.lim.today, props.sel, props.lim);
  return (
    <div ref={ref}>
      <div className="flex flex-col gap-2 lg:hidden">
        <p className={ET}>{rangoCalendario(dias)}</p>
        <Semana />
        <div className="grid grid-cols-7 gap-y-1">
          {dias.map((d) => (
            <Dia key={d} d={d} {...props} />
          ))}
        </div>
      </div>
      <div className={cn('hidden gap-8 lg:grid', meses.length > 1 ? 'lg:grid-cols-2 lg:gap-6' : 'lg:grid-cols-[minmax(0,440px)]')}>
        {meses.map((m) => {
          const c = celdasMes(m);
          const nombre = MESES[Number(m.slice(5)) - 1];
          return (
            <div key={m} className="flex flex-col gap-2">
              <p className={ET}>{nombre}</p>
              <Semana />
              <div className="grid grid-cols-7 gap-y-1">
                {Array.from({ length: c.blancos }, (_, i) => (
                  <span key={`b${i}`} />
                ))}
                {c.dias.map((d) => (
                  <Dia key={d} d={d} {...props} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
```

Si el repo ya usa React 19 con `ref` como prop (sin `forwardRef`) en los componentes del 2c, escribirlo igual que ellos.

- [ ] **Step 4: El formulario (una sola página: el motivo y luego las fechas)**

`src/components/alumna/congelar/pausa-form.tsx`:

```tsx
'use client';

import { ArrowLeftRight, CalendarDays, Info } from 'lucide-react';
import { useId, useMemo, useRef, useState, useTransition } from 'react';
import { pedirPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ANotice } from '@/components/alumna/notice';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { alertaTexto, faltaTexto, resumenPausa, tocarDia, type Alerta, type Resumen, type Seleccion } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { MOTIVOS, OTRO_TEXTO } from '@/lib/alumna/mis-clases-textos';
import type { FreezeReason } from '@/lib/booking/freeze';
import { cn } from '@/lib/utils';
import { Calendario } from './calendario';

const TARJETA = 'flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow)';

/** El número en círculo de cada parte (`d2-nu`). */
function Nu({ n }: { n: number }) {
  return (
    <span aria-hidden className="mr-2.5 inline-grid size-6 place-items-center rounded-full bg-ink align-[2px] font-sans text-xs font-semibold text-background">
      {n}
    </span>
  );
}

/** «Tu solicitud»: lo que va a pasar con las fechas que lleva (`resD`). */
function ResumenVista({ res }: { res: Resumen }) {
  if (res.paso === 'fechas') return <p>Elige el primer día de tu pausa.</p>;
  if (res.paso === 'ultimo')
    return (
      <p>
        Desde el <b className="font-medium">{res.desde}</b>. Ahora toca el último día.
      </p>
    );
  if (res.paso === 'problema') return <p className="text-em">{res.texto}</p>;
  return (
    <>
      <p className="flex items-center gap-3.5">
        <b className="font-heading text-[36px] leading-none font-normal lg:text-[48px]">{res.dias}</b>
        <span className="flex flex-col gap-0.5 text-left">
          <b className="font-medium">
            {res.dias === 1 ? 'día' : 'días'}
            {res.maximo ? ' · el máximo' : ''}
          </b>
          <span className="text-sm text-(--a-txt2)">{res.rango}</span>
        </span>
      </p>
      <ul className="flex flex-col gap-1.5 text-left">
        <li className="flex items-start gap-2.5 text-sm leading-[1.45] text-(--a-txt2)">
          <CalendarDays aria-hidden className="mt-[3px] size-4 shrink-0 text-ink" strokeWidth={1.6} />
          <span>
            Tu paquete vencería el <b className="font-medium text-ink">{res.venceria}</b>.
          </span>
        </li>
        {res.regresan ? (
          <li className="flex items-start gap-2.5 text-sm leading-[1.45] text-(--a-txt2)">
            <ArrowLeftRight aria-hidden className="mt-[3px] size-4 shrink-0 text-ink" strokeWidth={1.6} />
            <span>{res.regresan}</span>
          </li>
        ) : null}
      </ul>
    </>
  );
}

/** Congela tu paquete: 1 el motivo, 2 las fechas, y «Tu solicitud» con el botón (H14). */
export function PausaForm({ p, today, pausaDiasMax, onEnviada }: { p: PaqueteCongelable; today: string; pausaDiasMax: number; onEnviada: () => void }) {
  const [motivo, setMotivo] = useState<FreezeReason | null>(null);
  const [nota, setNota] = useState('');
  const [sel, setSel] = useState<Seleccion>(null);
  const [alerta, setAlerta] = useState<Alerta>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [pending, startTransition] = useTransition();
  const cal = useRef<HTMLDivElement>(null);
  const motivoId = useId();
  const ayudaId = useId();
  const fallaId = useId();
  const lim = { today, expiresOn: p.expiresOn, diasQuedan: p.diasQuedan };
  const conClase = useMemo(() => new Set(p.reservas.map((r) => r.date)), [p.reservas]);
  const res = resumenPausa(p, sel, today, pausaDiasMax);
  const falta = faltaTexto(motivo, nota, sel, res);
  const aviso = alertaTexto(alerta, sel, lim);
  const falla = offline ? 'No pudimos enviar tu solicitud. Inténtalo de nuevo.' : error;

  /** El calendario se sacude y el teléfono vibra si puede (con «reducir movimiento», solo el aviso). */
  function sacudir() {
    navigator.vibrate?.(60);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cal.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
      { duration: 500, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' },
    );
  }

  function tocar(d: string) {
    const r = tocarDia(sel, d, lim);
    setSel(r.sel);
    setAlerta(r.alerta);
    setError(null);
    setOffline(false);
    if (r.alerta) sacudir();
  }

  function enviar() {
    if (falta || !motivo || !sel?.to) return;
    const datos = { packageId: p.id, fromDate: sel.from, toDate: sel.to, reason: motivo, reasonNote: motivo === 'otro' ? nota.trim() : null };
    setError(null);
    setOffline(false);
    startTransition(async () => {
      const r = await pedirPausaAction(datos).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else setError(r.message);
        return;
      }
      onEnviada();
    });
  }

  const borrar = sel ? (
    <ATextLink
      onClick={() => {
        setSel(null);
        setAlerta(null);
      }}
    >
      Borrar
    </ATextLink>
  ) : null;

  return (
    <div className="flex flex-col gap-6 lg:max-w-[920px]">
      <section aria-labelledby={motivoId} className={TARJETA}>
        <h2 id={motivoId} className="font-heading text-xl leading-6">
          <Nu n={1} />
          ¿Por qué la pides?
        </h2>
        <div role="radiogroup" aria-labelledby={motivoId} className="grid grid-cols-3 overflow-hidden rounded-[16px] shadow-[inset_0_0_0_1px_rgb(44_44_44/0.25)]">
          {MOTIVOS.map((m, i) => (
            <label
              key={m.value}
              className={cn(
                'grid min-h-12 cursor-pointer place-items-center px-1.5 text-center text-sm font-medium has-[:checked]:bg-ink has-[:checked]:text-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink has-[:focus-visible]:ring-inset',
                i > 0 && 'shadow-[-1px_0_0_rgb(44_44_44/0.2)]',
              )}
            >
              <input type="radio" name="motivo" value={m.value} checked={motivo === m.value} onChange={() => setMotivo(m.value)} className="sr-only" />
              {m.label}
            </label>
          ))}
        </div>
        {motivo === 'otro' ? (
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">{OTRO_TEXTO.pide}</span>
            <textarea
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              maxLength={OTRO_TEXTO.max}
              rows={3}
              aria-describedby={ayudaId}
              className="resize-none rounded-[16px] border border-ink/25 bg-(--a-card) px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ink"
            />
            <span id={ayudaId} className="flex justify-between gap-3 text-sm text-(--a-txt2)">
              <span>{OTRO_TEXTO.ayuda}</span>
              <span>
                {nota.length} / {OTRO_TEXTO.max}
              </span>
            </span>
          </label>
        ) : null}
      </section>

      {/* Celular: dos tarjetas (fechas y «Tu solicitud»). Computadora: una sola, con «Tu solicitud» a la derecha (`d2-u2`). */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-9 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:p-5 lg:shadow-(--a-card-shadow)">
        <section aria-labelledby="fechas-t" className={cn(TARJETA, 'lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none')}>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 id="fechas-t" className="font-heading text-xl leading-6">
              <Nu n={2} />
              ¿Qué días?
            </h2>
            {borrar}
          </div>
          <Calendario ref={cal} lim={lim} sel={sel} conClase={conClase} onTocar={tocar} />
          {aviso ? (
            <ANotice tone="error" className="hidden lg:flex">
              {aviso}
            </ANotice>
          ) : null}
          <p className="flex items-center gap-2 text-sm text-(--a-txt2)">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-em" />
            Tienes clase ese día
          </p>
        </section>
        <div className={cn(TARJETA, 'lg:self-stretch lg:rounded-none lg:border-0 lg:border-l lg:border-(--a-hair) lg:bg-transparent lg:p-0 lg:pl-8 lg:shadow-none')}>
          <p className="hidden text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase lg:block">Tu solicitud</p>
          <div aria-live="polite" className="flex flex-col gap-3">
            {aviso ? (
              <p role="alert" className="flex items-start gap-2.5 text-sm leading-[1.45] text-em lg:hidden">
                <Info aria-hidden className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.6} />
                <span>{aviso}</span>
              </p>
            ) : null}
            <div className={cn('flex flex-col gap-3', aviso && 'max-lg:hidden')}>
              <ResumenVista res={res} />
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 lg:mt-auto">
            {falta ? (
              <>
                <AButton block disabled>
                  Enviar solicitud
                </AButton>
                <small className="text-sm leading-[21px] text-(--a-txt2)">{falta}</small>
              </>
            ) : (
              <>
                <AButton block loading={pending} onClick={enviar} failed={!!falla} aria-describedby={falla ? fallaId : undefined}>
                  {pending ? 'Enviando…' : 'Enviar solicitud'}
                </AButton>
                {falla ? <AButtonError id={fallaId}>{falla}</AButtonError> : <small className="text-sm leading-[21px] text-(--a-txt2)">El equipo la revisa y te avisamos</small>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
```

En el dibujo de celular el resumen y el botón van fijos abajo (`pv-fijo`); aquí van al final de la página, en su tarjeta: el armazón ya tiene la barra de abajo fija y dos cosas fijas se tapan (ver «Dudas»).

- [ ] **Step 5: Los estados de después**

`src/components/alumna/congelar/pausa-estado.tsx`:

```tsx
'use client';

import { Check, Info, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, useTransition } from 'react';
import { retirarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { ATextLink, aTextLink } from '@/components/alumna/text-link';
import { diaLargo, mayuscula, rangoTexto, type EstadoCongelar } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { DIAS } from '@/lib/alumna/fechas';
import { MOTIVOS, diaMesLargo, pausaAceptadaTexto, usadaTexto } from '@/lib/alumna/mis-clases-textos';
import { weekdayOf } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

export type EstadoVista = Exclude<EstadoCongelar, 'pedir'> | 'enviada';

const claseDel = (date: string) => `Tu clase del ${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;

function Dato({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-(--a-hair) py-3 first:border-t-0">
      <span className="text-sm text-(--a-txt2)">{a}</span>
      <b className="font-medium">{b}</b>
    </div>
  );
}

function Retirar({ requestId, onRetirada }: { requestId: string; onRetirada: () => void }) {
  const [pending, startTransition] = useTransition();
  const [falla, setFalla] = useState(false);
  const id = useId();
  const retirar = () =>
    startTransition(async () => {
      setFalla(false);
      const r = await retirarPausaAction({ requestId }).catch(() => ({ ok: false as const, message: '' }));
      if (!r.ok) {
        setFalla(true);
        return;
      }
      onRetirada();
    });
  return (
    <>
      <ATextLink onClick={retirar} disabled={pending} aria-busy={pending || undefined} aria-describedby={falla ? id : undefined}>
        {pending ? 'Retirando…' : 'Retirar solicitud'}
      </ATextLink>
      {falla ? <AButtonError id={id}>No pudimos retirar tu solicitud. Inténtalo de nuevo.</AButtonError> : null}
    </>
  );
}

/**
 * Lo que enseña Congelar cuando no toca pedir (`estadoCong`): centrado, con sus datos y sus botones. `today` (de Cancún,
 * del servidor) distingue la pausa aceptada que todavía no empieza (revisión C3).
 */
export function PausaEstado({ estado, p, today, onPedirOtra, onRetirada }: { estado: EstadoVista; p: PaqueteCongelable | null; today: string; onPedirOtra: () => void; onRetirada: () => void }) {
  const pausa = p?.pausa ?? null;
  const volver = (
    <Link href="/mis-clases" className={aTextLink}>
      <span>Volver a Mis clases</span>
    </Link>
  );
  const volverBoton = (
    <Link href="/mis-clases" className={aButton({ block: true })}>
      Volver a Mis clases
    </Link>
  );
  let icono = <Copo className="size-5" strokeWidth={1.6} />;
  let si = false;
  let titulo: React.ReactNode;
  let lead: string;
  let datos: React.ReactNode = null;
  let pie: React.ReactNode = volverBoton;

  if ((estado === 'enviada' || estado === 'revision') && pausa?.estado === 'revision') {
    if (estado === 'enviada') {
      icono = <Check className="size-5" strokeWidth={1.8} />;
      si = true;
      titulo = (
        <>
          Solicitud <em>enviada.</em>
        </>
      );
    } else {
      titulo = (
        <>
          Tu solicitud está en <em>revisión.</em>
        </>
      );
    }
    lead = 'Te avisamos en cuanto el equipo la revise. Mientras, tu paquete sigue igual.';
    const motivo = MOTIVOS.find((m) => m.value === pausa.motivo)?.label ?? '';
    datos = (
      <>
        <Dato a="Motivo" b={pausa.motivoTexto ? `${motivo}: «${pausa.motivoTexto}»` : motivo} />
        <Dato a="Fechas" b={mayuscula(rangoTexto(pausa.from, pausa.to))} />
        <Dato a="Si se acepta" b={`Tu paquete vencería el ${diaMesLargo(pausa.venceria)}`} />
        {pausa.reservas.map((r) => (
          <Dato key={r.bookingId} a={claseDel(r.date)} b="Regresaría a tu paquete" />
        ))}
      </>
    );
    pie = (
      <>
        {volverBoton}
        <Retirar requestId={pausa.requestId} onRetirada={onRetirada} />
      </>
    );
  } else if (estado === 'pausa' && pausa?.estado === 'pausa') {
    // Aceptada pero todavía sin empezar (revisión C3): hoy sus días corren y puede reservar. El título lo revisa Fable en
    // la fidelidad de la tarea 17 (el dibujo no lo trae).
    const sinEmpezar = pausa.from > today;
    titulo = sinEmpezar ? (
      <>
        Tu pausa está <em>aceptada.</em>
      </>
    ) : (
      <>
        Tu paquete está en <em>pausa.</em>
      </>
    );
    lead = sinEmpezar ? pausaAceptadaTexto(pausa.from, pausa.to) : `Sigue el ${diaLargo(pausa.sigue)}. Mientras, tus días no corren y no puedes reservar.`;
    datos = (
      <>
        <Dato a="Tu paquete" b={`Vence el ${diaMesLargo(pausa.vence)}`} />
        <Dato a={sinEmpezar ? 'Si la quitas' : 'Si la quitas hoy'} b={`Vence el ${diaMesLargo(pausa.venceSiQuita)}`} />
        {pausa.reservas.map((r) => (
          <Dato key={r.bookingId} a={claseDel(r.date)} b="Regresó a tu paquete" />
        ))}
      </>
    );
    pie = (
      <>
        <Link href="/mis-clases?quitar=pausa" className={aButton({ variant: 'outline', block: true })}>
          Quitar la pausa
        </Link>
        {volver}
      </>
    );
  } else if (estado === 'no' && pausa?.estado === 'no') {
    icono = <Info className="size-5" strokeWidth={1.6} />;
    titulo = (
      <>
        No se pudo congelar tu <em>paquete.</em>
      </>
    );
    lead = pausa.nota ? `El equipo te escribió: «${pausa.nota}»` : 'El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.';
    pie = (
      <>
        <AButton block onClick={onPedirOtra}>
          Pedir otras fechas
        </AButton>
        <Link href="/cuenta/escribenos" className={aTextLink}>
          <span>Escríbenos</span>
        </Link>
      </>
    );
  } else if (estado === 'usada' && pausa?.estado === 'usada') {
    titulo = (
      <>
        Ya usaste la pausa de este <em>paquete.</em>
      </>
    );
    // Si la quitó antes de que empezara, no se dicen fechas: nunca estuvo congelado (revisión C10).
    lead = usadaTexto(pausa);
  } else if (estado === 'fila') {
    icono = <Ticket className="size-5" strokeWidth={1.6} />;
    titulo = (
      <>
        Tu paquete todavía no <em>empieza.</em>
      </>
    );
    lead = 'Lo puedes congelar cuando empiece.';
  } else {
    icono = <Ticket className="size-5" strokeWidth={1.6} />;
    titulo = (
      <>
        No tienes un paquete que <em>congelar.</em>
      </>
    );
    lead = 'Cuando tengas uno, aquí podrás pedir tu pausa.';
    pie = (
      <>
        <Link href="/paquetes" className={aButton({ block: true })}>
          Ver paquetes
        </Link>
        {volver}
      </>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col items-center gap-5 pt-8 text-center lg:pt-6">
      <span aria-hidden className={cn('grid size-11 place-items-center rounded-full', si ? 'bg-ink text-background' : 'bg-(--a-card)')}>
        {icono}
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-[23px] leading-[1.15] [&_em]:text-em">{titulo}</h1>
        <p className="text-(--a-txt2) [text-wrap:balance]">{lead}</p>
      </div>
      {datos ? <section className="w-full rounded-[24px] bg-(--a-card) px-5 py-2 text-left shadow-(--a-card-shadow)">{datos}</section> : null}
      <div className="mt-auto flex w-full flex-col items-center gap-2 lg:mt-2">{pie}</div>
    </div>
  );
}
```

Si la clase del ícono «listo» (`np-i si`) de la línea ya existe como componente o clase en el 2c (Reserva hecha), usar esa en lugar de `bg-ink text-background`.

- [ ] **Step 6: La página**

`src/components/alumna/congelar/congelar-vista.tsx`:

```tsx
'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { AvisoListo } from '@/components/alumna/mis-clases/aviso-listo';
import { aInlineLink } from '@/components/alumna/text-link';
import { estadoCongelar, paqueteLinea } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { RETIRADA_TOAST } from '@/lib/alumna/mis-clases-textos';
import { PausaEstado } from './pausa-estado';
import { PausaForm } from './pausa-form';

/** Congela tu paquete (`PINTA.cong`): el formulario o el estado de su pausa. */
export function CongelarVista({ p, quedan, today, pausaDiasMax }: { p: PaqueteCongelable | null; quedan: number; today: string; pausaDiasMax: number }) {
  /** Recién mandada: «Solicitud enviada.» en lugar de «en revisión». */
  const [enviada, setEnviada] = useState(false);
  /** Recién retirada: el aviso de «listo». */
  const [retirada, setRetirada] = useState(false);
  /** «Pedir otras fechas» desde «No se pudo». */
  const [otra, setOtra] = useState(false);
  const estado = estadoCongelar(p, today);
  const formulario = p && (estado === 'pedir' || (estado === 'no' && otra));

  const regresar = (
    <Link href="/mis-clases" aria-label="Regresar a Mis clases" className="grid size-11 place-items-center rounded-full bg-(--a-card) lg:hidden">
      <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
    </Link>
  );
  const migas = (
    <p className={`${ET} hidden lg:block`}>
      <Link href="/mis-clases" className={aInlineLink}>
        Mis clases
      </Link>{' '}
      · Congelar
    </p>
  );

  return (
    <div className="flex min-h-full flex-col gap-6">
      {regresar}
      {formulario ? (
        <>
          <div className="flex items-end justify-between gap-4 lg:max-w-[920px]">
            <div className="flex flex-col gap-2">
              {migas}
              <p className={`${ET} lg:hidden`}>{paqueteLinea(p, quedan)}</p>
              <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">
                Congela tu <em>paquete</em>
              </h1>
              <p className="hidden text-(--a-txt2) lg:block">{paqueteLinea(p, quedan)}</p>
            </div>
            <span aria-hidden className="hidden size-16 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) lg:grid">
              <Copo className="size-[30px]" strokeWidth={1.4} />
            </span>
          </div>
          <PausaForm p={p} today={today} pausaDiasMax={pausaDiasMax} onEnviada={() => setEnviada(true)} />
        </>
      ) : (
        <>
          {migas}
          <PausaEstado
            estado={estado === 'revision' && enviada ? 'enviada' : (estado as Exclude<typeof estado, 'pedir'>)}
            p={p}
            today={today}
            onPedirOtra={() => setOtra(true)}
            onRetirada={() => {
              setEnviada(false);
              setRetirada(true);
            }}
          />
        </>
      )}
      <AvisoListo aviso={retirada ? { texto: RETIRADA_TOAST, arriba: false, n: 1 } : null} onClose={() => setRetirada(false)} />
    </div>
  );
}
```

`src/app/alumna/(app)/congelar/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { CongelarVista } from '@/components/alumna/congelar/congelar-vista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadCongelar } from '@/lib/alumna/congelar';
import { requireAlumna } from '@/lib/alumna/session';
import { loadPackages } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Congela tu paquete' };

/** Congelar (H14), sin columna en computadora. `?paquete=<id>` elige cuál; sin él, el que está usando. */
export default async function CongelarPage({ searchParams }: { searchParams: Promise<{ paquete?: string | string[] }> }) {
  const alumna = await requireAlumna();
  const now = new Date();
  const [paquetes, rules, pkgs, sp] = await Promise.all([loadCongelar(db, alumna.id, now), getBookingRules(db), loadPackages(db, alumna.id), searchParams]);
  const pedido = typeof sp.paquete === 'string' ? sp.paquete : null;
  const p = paquetes.find((x) => x.id === pedido) ?? paquetes[0] ?? null;
  const quedan = p ? (pkgs.find((x) => x.id === p.id)?.balance ?? 0) : 0;
  return (
    <AppColumns>
      {/* `key`: al cambiar de paquete, el formulario nace limpio. */}
      <CongelarVista key={p?.id ?? 'sin'} p={p} quedan={quedan} today={studioDate(now)} pausaDiasMax={rules.pausaDiasMax} />
    </AppColumns>
  );
}
```

- [ ] **Step 7: Revisar y commit**

```
P test tests/alumna-calendario-pausa.test.ts
P exec tsc --noEmit
P lint
```

Esperado: la prueba pasa; `tsc` limpio; lint sin errores nuevos. A mano (`P dev`, a 390 y a 1440 px): elegir motivo y fechas; tocar un día a más de 15 del primero (se sacude, vibra en un teléfono real y sale «Una pausa dura 15 días como máximo…»); tocar uno después del vencimiento sin primer día («Tu paquete vence el…»); «Otro» con su campo; «Enviar solicitud» → «Solicitud enviada.»; «Retirar solicitud» → «Retiraste tu solicitud…» y el formulario de nuevo. Con «reducir movimiento», no se sacude (el aviso sí sale).

```
git add src/lib/alumna/calendario-pausa.ts tests/alumna-calendario-pausa.test.ts src/components/alumna/congelar "src/app/alumna/(app)/congelar"
git commit -m "Pantallas del 2d: Congela tu paquete en una sola página (H14), con el calendario que se sacude, el resumen vivo y los estados de después"
```

### Task 17: Cierre: datos de prueba, pruebas de navegador, fidelidad, README y unir

**Files:**
- Modify: `scripts/e2e-prepare.ts` (las demás alumnas del 2d en el bloque que dejó la tarea 12)
- Modify: `tests/e2e/alumna-helpers.ts` (las listas de `CORREOS_2D` y `datos2d`; `auth2d` lo dejó la tarea 12)
- Modify: `tests/e2e/mis-clases.alumna.ts` (de la 12 y la 13: se le suman pruebas al final, no se reescribe; revisión C9)
- Create: `tests/e2e/camino.alumna.ts` (15), `tests/e2e/congelar.alumna.ts` (16)
- Modify: `README.md` (sección «La app de las alumnas»)

**Modelo:** Opus en high para los pasos 1 a 4 y 6 (las pruebas y el README pueden ir con Sonnet en medium); la fidelidad (paso 7) con **Fable en medium, solo con el OK del usuario**. Unir (paso 8) solo con el OK del usuario.

Los nombres accesibles de las pruebas de Mis clases, «Tu clase» y cancelar salen del dibujo (`fuente\mas-2d.js`) y de lo que dejó la tarea 12 («Cambiar tu clase de …» en computadora, «Toca para cambiarla o cancelarla» en celular). Si la 12 o la 13 dejaron otro nombre accesible para lo mismo, se ajusta la prueba, no la pantalla, y se anota en el commit.

- [ ] **Step 1: Las demás alumnas del 2d**

La tarea 12 ya dejó en `scripts/e2e-prepare.ts` el bloque del 2d (`alumnaDe`, `nueva2d`, `coaches2d`, `delDia`, `datos2d`, las alumnas `misclases-*` y la escritura de `tests/e2e/fixtures/datos-2d.json`). Aquí se cambia su comentario `// Las demás alumnas del 2d (tarea 17) van aquí.` por:

```ts
    const { booking, reformer } = await import('../src/db/schema');
    const { notices } = await import('../src/lib/booking/notices');
    const { notifyStudent } = await import('../src/lib/booking/core');
    const { liftFreeze, requestFreeze, resolveFreeze } = await import('../src/lib/booking/freeze');
    const { diaLargo } = await import('../src/lib/alumna/calendario-pausa');
    const { regresanTexto } = await import('../src/lib/alumna/mis-clases-textos');
    const { studioInstant } = await import('../src/lib/booking/time');
    const reformers = await db.select({ id: reformer.id }).from(reformer).orderBy(asc(reformer.number));

    // 27 clases ya pasadas, una cada tres días a las 7 PM (el horario se genera de hoy en adelante: no chocan).
    const pasadas: string[] = [];
    for (let i = 0; i < 27; i++) {
      const fecha = addDays(hoy, -2 - i * 3);
      const coachId = coaches2d[i % 4 === 0 && coaches2d[1] ? 1 : 0].id;
      const [c] = await db
        .insert(classSession)
        .values({ localDate: fecha, startsAt: studioInstant(fecha, '19:00'), durationMinutes: 50, coachId, closedAt: studioInstant(fecha, '20:00') })
        .returning({ id: classSession.id });
      pasadas.push(c.id);
    }

    const rival = await nueva2d('rival@prueba.mx', 'Rocío');
    await grantPackage(db, sistema, { studentId: rival, typeKey: '12' }, ahora);
    for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
      // Cambiar de clase (14): su reserva, una clase con un solo lugar libre (la rival lo toma a media prueba) y un día con lugares.
      const cb = await nueva2d(`cambio-${ancho}@prueba.mx`, 'Camila');
      await grantPackage(db, sistema, { studentId: cb, typeKey: '12' }, ahora);
      const deja = await book(db, alumnaDe(cb), { studentId: cb, classId: await delDia(fechas[6 + i], 'primera') }, ahora);
      const casiLlena = await delDia(fechas[8 + i], 'ultima');
      for (const r of relleno) await book(db, alumnaDe(r.id), { studentId: r.id, classId: casiLlena }, ahora);

      // Tu camino (15) y la meta que se cierra con «Seguir»: 27 tomadas y la meta 25 sin celebrar.
      const cm = await nueva2d(`camino-${ancho}@prueba.mx`, 'Sofía');
      const pkgCm = await grantPackage(db, sistema, { studentId: cm, typeKey: '12' }, ahora);
      await db.insert(booking).values(pasadas.map((classId) => ({ studentId: cm, classId, reformerId: reformers[2 - i].id, packageId: pkgCm, status: 'tomada' })));
      await notifyStudent(db, cm, notices.meta(25, 50));
      // La meta que se cierra con Escape: su primera clase.
      const mt = await nueva2d(`meta-${ancho}@prueba.mx`, 'Mar');
      const pkgMt = await grantPackage(db, sistema, { studentId: mt, typeKey: '12' }, ahora);
      await db.insert(booking).values({ studentId: mt, classId: pasadas[0], reformerId: reformers[3 + i].id, packageId: pkgMt, status: 'tomada' });
      await notifyStudent(db, mt, notices.meta(1, 10));

      // Pedir y retirar una pausa (16), con una clase dentro de las fechas que va a elegir.
      const pz = await nueva2d(`pausa-${ancho}@prueba.mx`, 'Paz');
      await grantPackage(db, sistema, { studentId: pz, typeKey: '12' }, ahora);
      const claseFecha = fechas[4 + i];
      await book(db, alumnaDe(pz), { studentId: pz, classId: await delDia(claseFecha, 'primera') }, ahora);
      const desde = addDays(claseFecha, -1);
      datos2d[ancho] = {
        cambio: { bookingId: deja.bookingId, llena: casiLlena, libre: fechas[10 + i] },
        pausa: { desde: diaLargo(desde), hasta: diaLargo(addDays(claseFecha, 2)), lejos: diaLargo(addDays(desde, 15)), regresa: regresanTexto([{ bookingId: '', date: claseFecha, time: '' }], hoy) },
      };
    }

    // Los estados de la pausa (16), solo para mirar: los comparten los dos anchos. `empieza`: en cuántos días empieza.
    const conPausa = async (email: string, name: string, empieza = 3) => {
      const id = await nueva2d(email, name);
      const packageId = await grantPackage(db, sistema, { studentId: id, typeKey: '12' }, ahora);
      const r = await requestFreeze(db, alumnaDe(id), { studentId: id, packageId, fromDate: addDays(hoy, empieza), toDate: addDays(hoy, empieza + 4), reason: 'viaje' }, ahora);
      return { id, requestId: r.requestId };
    };
    await conPausa('revision@prueba.mx', 'Rebeca');
    // En pausa desde hoy: «Sigue el…».
    const enPausa = await conPausa('enpausa@prueba.mx', 'Paola', 0);
    await resolveFreeze(db, sistema, { requestId: enPausa.requestId, accept: true }, ahora);
    // Aceptada y todavía sin empezar: «Pausa aceptada» (revisión C3).
    const aceptada = await conPausa('aceptada@prueba.mx', 'Alma');
    await resolveFreeze(db, sistema, { requestId: aceptada.requestId, accept: true }, ahora);
    const noSePudo = await conPausa('nosepudo@prueba.mx', 'Nadia');
    await resolveFreeze(db, sistema, { requestId: noSePudo.requestId, accept: false, note: 'Esas fechas ya están muy cerca. Pide otras y con gusto.' }, ahora);
    // Aceptada y quitada antes de empezar: queda `quitada` y la pausa de ese paquete ya se usó (H1). Congelar no dice
    // fechas: nunca estuvo congelado (revisión C10).
    const usada = await conPausa('usada@prueba.mx', 'Úrsula');
    await resolveFreeze(db, sistema, { requestId: usada.requestId, accept: true }, ahora);
    await liftFreeze(db, alumnaDe(usada.id), { studentId: usada.id, requestId: usada.requestId }, ahora);
    // En fila (H2): el de 12 espera a que se acabe el de 8.
    const fila = await nueva2d('fila@prueba.mx', 'Fernanda');
    await grantPackage(db, sistema, { studentId: fila, typeKey: '8' }, ahora);
    await grantPackage(db, sistema, { studentId: fila, typeKey: '12' }, ahora);
```

Notas:
- `relleno` es el del 2c (más arriba en el mismo archivo), como `otra` y `fechas`.
- Si `insert(booking)` pide más columnas no nulas (las que pone `book.ts`), copiarlas de ahí con valores del sistema.
- `resolveFreeze` recibe un `StudioActor`; `sistema` (`{ kind: 'sistema' }`) ya se usa para `grantPackage`.
- `requestFreeze` deja pedir desde hoy (`freezeProblem`: «Elige fechas de hoy en adelante.» solo con un día que ya pasó) y el paquete empieza hoy: la pausa de `enpausa` ya corre.

- [ ] **Step 2: Las sesiones de las alumnas del 2d**

En `tests/e2e/alumna-helpers.ts` (el bloque que dejó la tarea 12):

1. Las dos listas quedan:

```ts
/** Una por ancho (`<nombre>-cel` y `<nombre>-compu`). */
const POR_ANCHO_2D = ['misclases', 'cambio', 'camino', 'meta', 'pausa'];
/** Una sola, para los dos anchos. */
const UNA_2D = ['rival', 'revision', 'enpausa', 'aceptada', 'nosepudo', 'usada', 'fila'];
```

2. Al final del archivo (y `import { readFileSync } from 'node:fs';` arriba):

```ts
type DatosAncho2d = { cambio: { bookingId: string; llena: string; libre: string }; pausa: { desde: string; hasta: string; lejos: string; regresa: string } };
/** Ids, fechas y textos que dejó scripts/e2e-prepare.ts para las pruebas del 2d. */
export const datos2d = (): { cel: DatosAncho2d; compu: DatosAncho2d } => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8'));
```

`tests/e2e/mis-clases.alumna.setup.ts` (de la tarea 12) no cambia: entra con todas las de `CORREOS_2D`. Son 15 entradas más. Si salen 429 (límite de códigos por minuto), subir ese límite solo para pruebas, como lo dejó el 2c (deuda del 2b), y anotarlo.

- [ ] **Step 3: Las pruebas de navegador de Mis clases de punta a punta y de cambiar de clase (12, 13 y 14)**

`tests/e2e/mis-clases.alumna.ts` ya trae las pruebas de la 12 y la 13 (revisión C9: se conservan, con el error a 16 px arriba y abajo de H15 y el aviso de cancelar **arriba** de H17). No se reescribe: en la importación de `./alumna-helpers` se suma `datos2d` y, al final del archivo, se agrega:

```ts
/** Abre «Tu clase» de su próxima (la primera): computadora, «Cambiar tu clase de …»; celular, la próxima en grande. */
const abrirLaProxima = (page: Page) =>
  page
    .getByRole('link', { name: /^Cambiar tu clase de |^Toca para cambiarla o cancelarla$/ })
    .filter({ visible: true })
    .first()
    .click();

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Mis clases de punta a punta (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: auth2d(`misclases-${ancho}`) });

    // Va después de las de la 12 y la 13 (mismo archivo, `workers: 1`): le quedan la que empieza en unas 3 horas y una a tiempo.
    test('la que empieza pronto: cambiar de lugar, no de clase; cancelar tarde y la otra a tiempo', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { level: 1, name: /Mis clases/ })).toBeAttached();
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      await revisarAccesibilidad(page);
      // El saldo del menú (solo en computadora). Con las de la 12 y la 13 antes, 10 y luego 11.
      const saldo = page.getByRole('complementary', { name: 'Menú' });
      const quedan = async () => Number((await saldo.innerText()).match(/(\d+)\s*clases? te queda/)?.[1]);
      const antes = esComputadora(page) ? await quedan() : 0;

      // «Tu clase» de la que empieza pronto: se puede cambiar de lugar, no de clase (lectura 4, H8).
      await abrirLaProxima(page);
      const tuClase = page.getByRole('dialog');
      await expect(tuClase.getByText('Faltan menos de 6 horas. Ya no se puede cambiar a otra clase, pero sí de lugar.')).toBeVisible();
      await expect(tuClase.getByRole('link', { name: 'Cambiar a otra clase' })).toHaveCount(0);
      const libre = tuClase.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { name: /, libre$/ }).first();
      const numero = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
      await libre.click();
      await tuClase.getByRole('button', { name: `Cambiar al lugar ${numero}` }).click();
      await expect(page.getByText(`Listo: ahora tienes el lugar ${numero}.`)).toBeVisible();

      // Cancelar tarde: la ventana lo dice, «Mejor sí voy» va primero y la clase no regresa.
      await abrirLaProxima(page);
      await page.getByRole('dialog').getByRole('link', { name: 'Cancelar la clase' }).click();
      const tarde = page.getByRole('dialog', { name: '¿Segura que quieres cancelarla?' });
      await expect(tarde.getByText('Faltan menos de 6 horas: sí se usa de tu paquete.')).toBeVisible();
      await expect(tarde.getByRole('button').filter({ hasText: /Mejor sí voy|Sí, cancelarla/ }).first()).toHaveText('Mejor sí voy');
      await revisarAccesibilidad(page);
      await tarde.getByRole('button', { name: 'Sí, cancelarla' }).click();
      await expect(page.getByText(/^Cancelaste tu clase/)).toBeVisible();
      if (esComputadora(page)) await expect.poll(quedan).toBe(antes);

      // Cancelar a tiempo: la clase regresa (el saldo sube).
      await abrirLaProxima(page);
      await page.getByRole('dialog').getByRole('link', { name: 'Cancelar la clase' }).click();
      const aTiempo = page.getByRole('dialog', { name: '¿Cancelar tu clase?' });
      await expect(aTiempo.getByText('Estás a tiempo')).toBeVisible();
      await expect(aTiempo.getByText('La clase regresa a tu paquete.')).toBeVisible();
      await aTiempo.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(page.getByText(/La clase regresó a tu paquete\./)).toBeVisible();
      if (esComputadora(page)) await expect.poll(quedan).toBe(antes + 1);
      await expect(page.getByText('Aún no tienes clases reservadas.').filter({ visible: true })).toBeVisible();
    });
  });

  test.describe(`Cambiar de clase (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: auth2d(`cambio-${ancho}`) });

    test('si la nueva se llena, no pierde su clase; después cambia de punta a punta', async ({ page, browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const d = datos2d()[ancho].cambio;
      const zona = () => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu nueva clase' }) : page.getByRole('dialog'));

      // Se llena mientras elige: la rival toma el último lugar.
      await visit(page, `/mis-clases/cambiar/${d.bookingId}/${d.llena}`);
      const cambiar = zona().getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ });
      await expect(cambiar).toBeEnabled();
      // Sin renglón chico debajo del botón (confirmado el 2026-12-04).
      await expect(zona().getByText(/No usa otra clase de tu paquete/)).toHaveCount(0);
      await revisarAccesibilidad(page);
      const rival = await browser.newContext({ storageState: auth2d('rival'), baseURL: info.project.use.baseURL, viewport: { width: 1440, height: 900 } });
      const rp = await rival.newPage();
      await visit(rp, `/clase/${d.llena}`);
      await rp.getByRole('complementary', { name: 'Tu reserva' }).getByRole('button', { name: /^Reservar el lugar/ }).click();
      await rp.waitForURL(/\/hecha$/);
      await rival.close();
      await cambiar.click();
      await expect(zona().getByText(/^Alguien tomó el último lugar y la clase se llenó\. Sigues en tu clase del /)).toBeVisible();
      await expect(zona().getByRole('link', { name: 'Elegir otra clase' })).toBeVisible();

      // De punta a punta: el horario con «Elige tu nueva clase», una clase, su lugar y de regreso con el aviso.
      await visit(page, `/mis-clases/cambiar/${d.bookingId}?dia=${d.libre}`);
      await expect(page.getByText('Elige tu nueva clase').filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'No cambiar' }).filter({ visible: true })).toBeVisible();
      await revisarAccesibilidad(page);
      await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
      await zona().getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.getByText(/^Listo: tu clase ahora es /)).toBeVisible();
      // La reserva de antes ya no está en pie: su dirección de cambio regresa a Mis clases.
      await visit(page, `/mis-clases/cambiar/${d.bookingId}`);
      await expect(page).toHaveURL(/\/mis-clases$/);
    });
  });
}
```

«Se hizo tarde mientras leía» (`ya_es_tarde`) no tiene prueba de navegador: el reloj del servidor no se mueve desde el navegador. Lo cubren las pruebas de `cancelBooking` y las de los textos (tarea 24); Fable lo mira en la fidelidad (paso 7).

- [ ] **Step 4: Las pruebas de navegador de Tu camino, la meta y Congelar (15 y 16)**

`tests/e2e/camino.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ANCHOS, auth2d, revisarAccesibilidad, visit } from './alumna-helpers';

const anotada = (page: import('@playwright/test').Page) => page.waitForResponse((r) => r.request().method() === 'POST');

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Tu camino y la meta (${ancho})`, () => {
    // En un reintento la meta ya no sale (ya quedó anotada).
    test.describe.configure({ retries: 0 });

    test.describe('con «Seguir»', () => {
      test.use({ storageState: auth2d(`camino-${ancho}`) });
      test('la meta sale una vez; el tablero con sus sellos; la lista por mes', async ({ page }, info) => {
        test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
        await visit(page, '/');
        const meta = page.getByRole('dialog', { name: /^Llegaste a 25 clases/ });
        await expect(meta).toBeVisible();
        await expect(meta.getByText('Tu sello guarda esta clase')).toBeVisible();
        await revisarAccesibilidad(page);
        const listo = anotada(page);
        await meta.getByRole('button', { name: 'Seguir' }).click();
        await expect(meta).toBeHidden();
        await listo;
        await visit(page, '/');
        await expect(page.getByRole('dialog', { name: /^Llegaste a/ })).toHaveCount(0);

        await visit(page, '/mis-clases/camino');
        await expect(page.getByRole('heading', { level: 1 })).toContainText('27');
        await expect(page.getByText('3 de 6')).toBeVisible();
        await expect(page.getByText('Faltan 23')).toBeVisible();
        await revisarAccesibilidad(page);
        await page.getByRole('link', { name: 'Ver todas mis clases' }).filter({ visible: true }).click();
        await expect(page.getByRole('heading', { level: 1, name: '27 clases tomadas' })).toBeVisible();
        const meses = page.locator('section[aria-labelledby^="m-"]');
        await expect(meses).toHaveCount(2);
        await page.getByRole('button', { name: 'Ver meses anteriores' }).click();
        await expect(meses).toHaveCount(3);
        await revisarAccesibilidad(page);
      });
    });

    test.describe('con Escape', () => {
      test.use({ storageState: auth2d(`meta-${ancho}`) });
      test('la meta de la primera clase se cierra con Escape y no vuelve', async ({ page }, info) => {
        test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
        await visit(page, '/');
        const meta = page.getByRole('dialog', { name: /^Tomaste tu primera clase/ });
        await expect(meta).toBeVisible();
        await expect(meta.getByText('Aquí empieza tu camino. La que sigue: 10.')).toBeVisible();
        const listo = anotada(page);
        await page.keyboard.press('Escape');
        await expect(meta).toBeHidden();
        await listo;
        await visit(page, '/');
        await expect(page.getByRole('dialog', { name: /primera clase/ })).toHaveCount(0);
      });
    });
  });
}
```

`tests/e2e/congelar.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ANCHOS, NUNCA, auth2d, datos2d, revisarAccesibilidad, visit } from './alumna-helpers';

const ACEPTADA = /^Del .+\. Esos días no corren y no podrás reservar\.$/;

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Congelar (${ancho})`, () => {
    test.describe.configure({ retries: 0 });
    test.use({ storageState: auth2d(`pausa-${ancho}`) });

    test('pedir y retirar una pausa; un día de más sacude y avisa', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const d = datos2d()[ancho].pausa;
      const dia = (nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}`) }).filter({ visible: true });
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      const enviar = page.getByRole('button', { name: 'Enviar solicitud' });
      await expect(enviar).toBeDisabled();
      await expect(page.getByText('Elige un motivo')).toBeVisible();
      await page.getByRole('radiogroup', { name: '¿Por qué la pides?' }).getByText('Viaje').click();
      await expect(page.getByText('Elige las fechas')).toBeVisible();
      await dia(d.desde).click();
      await expect(page.getByText('Elige el último día')).toBeVisible();
      await dia(d.lejos).click();
      await expect(page.getByText(/^Una pausa dura 15 días como máximo\. Puedes elegir hasta el /).filter({ visible: true })).toBeVisible();
      await dia(d.hasta).click();
      await expect(page.getByText(d.regresa).filter({ visible: true })).toBeVisible();
      await expect(page.getByText('El equipo la revisa y te avisamos')).toBeVisible();
      await revisarAccesibilidad(page);
      await enviar.click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      await revisarAccesibilidad(page);
      await page.getByRole('button', { name: 'Retirar solicitud' }).click();
      await expect(page.getByText('Retiraste tu solicitud. Tu paquete sigue igual.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
    });
  });
}

// Solo miran: las comparten los dos anchos.
const ESTADOS: [string, string, string | null][] = [
  ['revision', 'Tu solicitud está en revisión.', 'Retirar solicitud'],
  ['enpausa', 'Tu paquete está en pausa.', 'Quitar la pausa'],
  // El título de la pausa aceptada que todavía no empieza lo revisa Fable (paso 7); si lo cambia, cambia aquí.
  ['aceptada', 'Tu pausa está aceptada.', 'Quitar la pausa'],
  ['nosepudo', 'No se pudo congelar tu paquete.', 'Pedir otras fechas'],
  ['usada', 'Ya usaste la pausa de este paquete.', null],
];
for (const [cuenta, titulo, accion] of ESTADOS) {
  test.describe(`Congelar: ${titulo}`, () => {
    test.use({ storageState: auth2d(cuenta) });
    test('se ve con sus datos y su botón', async ({ page }) => {
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      if (accion) await expect(page.getByRole('button', { name: accion }).or(page.getByRole('link', { name: accion }))).toBeVisible();
      if (cuenta === 'nosepudo') {
        await expect(page.getByText('El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»')).toBeVisible();
        await page.getByRole('button', { name: 'Pedir otras fechas' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      }
      // La quitó antes de que empezara: no se dicen fechas (revisión C10).
      if (cuenta === 'usada') await expect(page.getByText('Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.')).toBeVisible();
      if (cuenta === 'enpausa') await expect(page.getByText(/^Sigue el .+\. Mientras, tus días no corren y no puedes reservar\.$/)).toBeVisible();
      if (cuenta === 'aceptada') await expect(page.getByText(ACEPTADA)).toBeVisible();
      await revisarAccesibilidad(page);
    });
  });
}

test.describe('Pausa aceptada en Mis clases y en Paquetes', () => {
  test.use({ storageState: auth2d('aceptada') });
  test('el mismo texto en los dos lugares (revisión C3)', async ({ page }) => {
    await visit(page, '/mis-clases');
    await expect(page.getByText('Pausa aceptada').filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(ACEPTADA).filter({ visible: true }).first()).toBeVisible();
    await visit(page, '/paquetes');
    await expect(page.getByRole('link', { name: /^Pausa aceptada/ }).filter({ visible: true }).first()).toHaveAttribute('href', '/mis-clases');
    await expect(page.getByText(ACEPTADA).filter({ visible: true }).first()).toBeVisible();
  });
});

test.describe('Congelar sin paquete', () => {
  test.use({ storageState: NUNCA });
  test('lo dice y lleva a Paquetes', async ({ page }) => {
    await visit(page, '/congelar');
    await expect(page.getByRole('heading', { level: 1, name: 'No tienes un paquete que congelar.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
  });
});

test.describe('Paquetes en fila', () => {
  test.use({ storageState: auth2d('fila') });
  test('Mis clases dice cuál sigue', async ({ page }) => {
    await visit(page, '/mis-clases');
    // El título y la frase van en dos piezas (`Despues` de la tarea 12; revisión B3).
    await expect(page.getByText('Después: Paquete 12 clases').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Empieza cuando se acabe este. Sus días cuentan desde entonces.').filter({ visible: true })).toBeVisible();
  });
});
```

- [ ] **Step 5: Correr todo (avisar antes al usuario: puerto 3100)**

Las pruebas de navegador usan el puerto 3100 y una sola sesión las corre a la vez (regla de `..\..\RUTA-EJECUCION-2.md`). **Decirle al usuario antes de correrlas y esperar su OK.**

```
P test
P test:pg
P exec tsc --noEmit
P lint
P test:e2e --project=alumna-telefono --project=alumna-computadora
```

Esperado: todo en verde, también las del 2b, 2c y 2e que pasan por el layout `(app)` (`armazon`, `entrar`, `horario`, `reservar`) y la de H15 (tarea 27). Si falla una del 2d por un nombre accesible distinto en Mis clases, ajustar la prueba (paso 3) y anotarlo.

```
git add scripts/e2e-prepare.ts tests/e2e/alumna-helpers.ts tests/e2e/mis-clases.alumna.ts tests/e2e/camino.alumna.ts tests/e2e/congelar.alumna.ts
git commit -m "Pruebas de navegador del 2d: Mis clases de punta a punta, cambiar de clase, Tu camino, la meta lograda y congelar, a 390 y 1440 px con axe; datos de prueba con una alumna en fila, una pausa en curso, una aceptada que todavía no empieza y una quitada antes de empezar"
```

- [ ] **Step 6: README**

En `README.md`, sección «La app de las alumnas», agregar al final:

```markdown
### Mis clases (2d)

- **Mis clases** (`/mis-clases`): sus próximas, «Tu clase» (cambiar de lugar hasta que empieza), cancelar (la ventana pregunta con lo que ve; si mientras leía se hizo tarde, no cancela y vuelve a preguntar), sus paquetes vigentes (el que espera en fila dice «Después: …») y el estado de su pausa.
- **Cambiar a otra clase** (`/mis-clases/cambiar/<reserva>` y `/<clase>`): el horario con «Elige tu nueva clase» y luego el lugar. Si le ganan el reformer, el cambio se hace con otro y se le dice; si la clase se llena, no se cambia.
- **Tu camino** (`/mis-clases/camino`) y **Todas mis clases** (`/mis-clases/camino/lista`): los seis sellos (1, 10, 25, 50, 75 y 100), cada uno con la clase con que llegó. La meta lograda sale una vez, en cualquier pantalla (layout de la app).
- **Congelar** (`/congelar?paquete=<id>`): una pausa por paquete, de hasta los días del ajuste `pausaDiasMax`; el equipo la acepta o no. La alumna la puede quitar desde Mis clases.
- El ajuste `ilimitadoTardeGastaDia` (encendido) dice si el Ilimitado que cancela tarde gasta la clase del día.
- Sin variables de entorno nuevas. Las pruebas de navegador leen `tests/e2e/fixtures/datos-2d.json`, que escribe `scripts/e2e-prepare.ts`.
```

```
git add README.md
git commit -m "README: lo que agrega el 2d a la app de las alumnas"
```

- [ ] **Step 7: Fidelidad con Fable (con el OK del usuario)**

Proponerle al usuario: «Comparar las pantallas del 2d con su prototipo (PdoU52… v5): Fable en medium, en agente aparte. ¿Lo lanzo?». Sin su OK no se lanza (regla de «Modelos y esfuerzo»). Con su OK, el agente recibe: el artifact `https://claude.ai/artifact/PdoU52us1aAYHz8tmC9cJP` (versión 5) o `research\diseno-ui-ux\alumna-compartidas-2026-12-01\2d-pantallas.html`, `ELECCIONES-2D.md`, la sección H de `CORRECCIONES-CODIGO.md` y capturas de la app a 390 y 1440 px de: Mis clases (con dos clases, con pausa en revisión, en pausa y no se pudo), «Tu clase», cancelar a tiempo y tarde, cambiar (los dos pasos, ganado, llena, fuera), Tu camino (cero, una, 27), la lista, la meta lograda, y Congelar (pidiendo con el aviso del tope, enviada, en revisión, en pausa, pausa aceptada sin empezar, no se pudo, usada, en fila, sin paquete). Además, que Fable diga sí o no a estos puntos, que el dibujo no trae o que se decidieron sin él (el usuario los dejó para esta revisión el 2026-12-04):
- **C6 (fila más pausa):** con el primer paquete en pausa y el segundo ya corriendo por fecha, «En pausa» dice «no puedes reservar» aunque sí puede con el segundo. El texto no cambia; que diga si basta.
- **B1 («Mientras lo pensabas…» con Ilimitado):** con Ilimitado, la ventana de tarde de siempre, sin ese renglón (tarea 13).
- **«Pausa aceptada»** (revisión C3) en Mis clases, en Congelar (con el título «Tu pausa está aceptada.») y en el boleto de Paquetes (dos renglones); y el encabezado «Pausa aceptada» de la ventana de quitarla antes de que empiece, con «Tu paquete vuelve a vencer el…».
- **El estudio canceló una clase que cancelaste tarde** (decidido por el usuario el 2026-12-04, duda 3): el aviso en la bandeja y por correo dice «El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos la clase a tu paquete.» o, con Ilimitado, «El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos tu día: puedes reservar otra.», con el título «El estudio canceló tu clase». En «Ver movimientos» quedan los dos renglones de esa clase: «El estudio canceló una clase» (regresó, en tierra) arriba de «Cancelaste tarde · esa clase no regresa». Que diga si se leen bien juntos.
- **«La fecha cambió» al quitar la pausa** (decidido por el usuario el 2026-12-04): si reservó en otra pestaña con la ventana de H6 abierta, la ventana sigue abierta con la fecha nueva y «La fecha cambió: tu paquete vencerá el 14 de diciembre.» junto al botón (`quitarFechaCambio`). Que diga si el texto basta.
- **Congelar «ya la usó» cuando la quitó antes de empezar:** «Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.» (revisión C10).
- **Cambiar de clase con la regla nueva** (puede caer en otro de sus paquetes): «No usa otra clase de tu paquete.» en el paso 1 y el aviso «Se toma de tu siguiente paquete.».
- **D1 y D2** (barra de abajo en «Cambia tu clase»; resumen y botón de Congelar al final en celular) y **C1 y C3 del fragmento C** (el boleto en pausa con el estado en su renglón; sin el aviso de la solicitud abajo del boleto).
- **«Vence el…» en Congelar** dice siempre el día de la semana («Tu paquete vence el miércoles 30 de diciembre…», `vencePausaTexto`); el prototipo lo quitaba cuando la fecha está lejos.

Las capturas se sacan con un script como `tests/e2e/capturas-2c.alumna.ts` (copiarlo a `tests/e2e/capturas-2d.alumna.ts` con las direcciones de arriba y las cuentas de `CORREOS_2D`; avisar antes por el puerto 3100). Lo que diga se arregla en commits aparte; las diferencias por accesibilidad o por la spec se anotan en el commit.

- [ ] **Step 8: Marcar la ruta y unir (con el OK del usuario)**

1. En `..\..\RUTA-EJECUCION-2.md`, marcar el punto de control del 2d con la fecha y el commit, y decirle al usuario qué puede abrir en paralelo y con qué prompt (al final de la ruta).
2. Pedirle al usuario el OK para unir. Con su OK: `git merge reservas-2` en `reservas-2d` (si choca la migración, ver «Puntos de aviso»), correr otra vez el paso 5 completo y, en verde, unir `reservas-2d` a `reservas-2` en local. Nada a `main` ni a GitHub.
3. `git log --format=%B reservas-2..reservas-2d | grep -ci claude` → 0.
4. Antes de unir: pasar a la spec las «Correcciones para la spec 2A» de arriba que no estén ya en ella (las del 2026-12-04 ya entraron en `85652a2`); la 2 sigue esperando a las dueñas.
5. Decirle al usuario que el 2d está completo (cambiar, cancelar, Tu camino y pedir una pausa de punta a punta) y que el 2e-espera ya puede poner su parte en Mis clases.

---

#### Cambios al acuerdo (fragmento D: tareas 14 a 17)

1. **`CambiarClaseResult` `hecho` suma `bookingId: string`** (la reserva nueva que da `moveBooking`). Con `ganado`, la alumna ya está en la clase nueva y puede elegir otro lugar: `cambiarLugarAction` necesita el id de esa reserva. Es una línea en `cambiarClase` (`bookingId: r.bookingId`). Pedírselo a la tarea 22.
2. **`Cambio.fuera: Record<string, string>`** (fecha → por qué queda fuera de sus paquetes, de `fueraDelPaquete`). La pantalla lo lee así y, sin él, dice el genérico «Esa clase queda fuera de tu paquete. Elige otra fecha.». Con la regla nueva del 2026-12-04, la clase nueva cabe si cabe en cualquiera de sus paquetes.
3. **Piezas que crea la 12** (nombres razonables, a confirmar con su fragmento): `AvisoListo({ aviso: { texto, arriba, n } | null, onClose })` en `src/components/alumna/mis-clases/aviso-listo.tsx`; la ventana de «Quitar la pausa» (H6) se abre en Mis clases con `/mis-clases?quitar=pausa` (Congelar «En pausa» liga ahí); Mis clases liga «Congelar» a `/congelar?paquete=<id>`, «Ver mi camino» a `/mis-clases/camino` y «Cambiar a otra clase» a `/mis-clases/cambiar/<bookingId>`.
4. **`AvisoAlVolver` y `dejarAviso`** (`src/components/alumna/aviso-al-volver.tsx`, tarea 14): cambiar de clase termina en Mis clases; el aviso viaja por `sessionStorage`. La 12 no lo necesita para sus avisos (pasan en la misma pantalla); la 14 agrega `<AvisoAlVolver />` a su página.
5. **`HorarioView` y `HorarioConCuenta` suman `claseHref` y `encabezado`** (opcionales; lo que ya existe no cambia).
6. **`pausaPreview` recibe `usada` y `enFila`** (lo supone `resumenPausa`): si la 19 no los agregó a su entrada, quitar esas dos llaves.
7. **El saldo en Congelar sale de `loadPackages` (`balance`)**: `PaqueteCongelable` no lo trae y no se le agrega nada.
8. **Rutas nuevas:** `/mis-clases/cambiar/[bookingId]`, `/mis-clases/cambiar/[bookingId]/[classId]`, `/mis-clases/camino`, `/mis-clases/camino/lista` y `/congelar`.
9. Archivos puros nuevos: `cambio-vista.ts`, `camino-vista.ts` y `calendario-pausa.ts` en `src/lib/alumna/` (con sus pruebas).

#### Dudas (fragmento D)

Decididas el 2026-12-04 con la revisión: la 1 y la 2, que lo diga Fable en la fidelidad de la tarea 17 (paso 7); de la 3 a la 7, como están (la 6 y la 7 suman los textos que eligió el usuario).

1. **Celular sin barra de abajo en «Cambia tu clase».** El dibujo quita la barra (`x.dock = ''`) y pone «Cambia tu clase / No cambiar» en la cabecera. Aquí la barra del armazón se queda y el encabezado va arriba de la página (no hay forma de quitarla por pantalla sin tocar el armazón). Que Fable diga en la fidelidad si basta.
2. **El resumen y el botón de Congelar en celular** van al final de la página, no fijos abajo (`pv-fijo`): con la barra fija del armazón se taparían. Igual que la 1.
3. **«Lo tuyo» desde 3 clases** (`LO_TUYO_DESDE`): el dibujo solo enseña una (la nota) y 27 (Lo tuyo).
4. **El segundo mes en computadora sin primer día elegido:** sale si faltan menos de 15 días para que acabe el mes y el paquete sigue vigente en el siguiente; si no, no se podría elegir un primer día del mes que sigue. El dibujo solo lo saca al elegir el primer día.
5. **«Otro» sin texto:** el botón dice «Cuéntanos el motivo» (el dibujo no lo tiene). **«Retirar solicitud» que falla:** «No pudimos retirar tu solicitud. Inténtalo de nuevo.» (tampoco). **En fila en Congelar:** «Tu paquete todavía no empieza.» / «Lo puedes congelar cuando empiece.» (sale del texto de `freezeProblem`; el dibujo no tiene esa pantalla).
6. **«Quitaste la pausa.»** (`quitada` del dibujo) no es un estado de `/congelar`: quitarla se confirma en Mis clases (H6) y su aviso sale ahí. Después, Congelar enseña «Ya usaste la pausa de este paquete.»; si la quitó antes de que empezara, con «Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.» (decidido por el usuario el 2026-12-04, revisión C10).
7. **En pausa, una sola fecha:** el dibujo de Congelar decía «Fechas: del jueves 26… al sábado 5…»; por la decisión 6 del usuario va «Sigue el domingo 6 de diciembre. Mientras, tus días no corren y no puedes reservar.» y los datos «Tu paquete» y «Si la quitas hoy». Aceptada y todavía sin empezar: «Tu pausa está aceptada.», «Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.» y «Si la quitas» (revisión C3; el título lo mira Fable en el paso 7).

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

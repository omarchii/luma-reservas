# Panel del equipo, servidor de ajustes (2b), rama 2: lo que vendes y las reglas. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, el resto de la sección 11 de la spec del panel (parte 1): paquetes (crear, cambiar, dejar de vender), políticas (números e interruptores con «Deshacer», y el aviso cuando una regla sale en un texto legal), textos legales («Solo corregí algo» o «Es un cambio de fondo», con aviso a las alumnas en la campana), el ícono de la app, la lectura de Recepción, «Regresar a lo de su puesto» de una vez, y la web: el endpoint da el horario de siempre, los paquetes y los Términos y la Privacidad, se reconstruye al guardar, y el repo de la web los lee.

**Architecture:** Igual que la rama 1 (`2026-12-07-panel-ajustes-semana.md`), sobre la que se construye: servicios en `src/lib/equipo/` (y `src/lib/booking/` donde toque reglas o paquetes), `puede` por permiso, bitácora en la misma transacción, la **marca** por pieza de `src/lib/ajustes/marca.ts`, y las acciones en `src/app/panel/ajustes/actions.ts` (ya creado en la rama 1). Los ajustes viven en `setting` (`reglasReservas`, `textosLegales` y uno nuevo, `iconoApp`) y en `package_type`: **sin migración**.

**Tech Stack:** Next.js 16, Drizzle (PGlite y Postgres real), zod 4, Vitest; Astro 7 en el repo de la web (tareas 8 y 8b). Sin dependencias nuevas.

**Escrito el 2026-12-07.** Rama `reservas-panel-ajustes-venta`, que sale de `reservas-panel-ajustes` **ya terminada y revisada** (rama 1), en el mismo worktree `luma\.worktrees\r-panel-ajustes` (`git switch -c reservas-panel-ajustes-venta`). Puerto de navegador: `E2E_PORT=3107`. Se une a `reservas-2` después de la rama 1. **S1 se cumple al unir las dos.**

**Fuentes de lo decidido:** las mismas de la rama 1 (spec del panel, parte 1, secciones 8 a 12 y 16; respuestas del usuario en `luma\research\revisiones\plan-panel-ajustes-2026-12-07-respuestas.md`, que mandan; `ELECCIONES-P3.md`, D-39 y D-40; memoria `luma-permisos`; nota de la 1c: un paquete de $0 no se vende, solo se da como cortesía); el dibujo `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\fuente\p3-linea.js` (Paquetes p7 y p8, Políticas p9 y p10, Textos p11 y p12, Ícono p13 y p14, Permisos p15 y p16).

---

## Qué entra y qué no

| Pieza | Qué decide el servidor | Tarea |
|---|---|---|
| Paquetes | Leer (Recepción también), crear, cambiar y dejar de vender o volver a vender, sin borrar; lo comprado no cambia; el recomendado y la clase muestra (que no puede ser la recomendada, y se da una vez por persona: por cuenta y por celular) | 1 |
| Políticas | Leer (Recepción también) por grupos; cambiar un número; un interruptor con «Deshacer»; qué regla sale en qué sección de un texto legal; y la vigencia de un paquete que dicen los Términos | 2 |
| Una regla desde una fecha | «Cancela sin perder su clase» se sube desde un día (hasta entonces vale la de antes para todas); cada cancelación usa la regla de su momento; la ventana dice a cuántas reservas y alumnas les quita tiempo; el aviso en la campana si Gerencia lo pide; a cuántas se les pedirá aceptar un cambio de fondo | 2b |
| Textos legales | Leer y guardar por documento y por secciones; «Solo corregí algo» o «Es un cambio de fondo»; el de fondo sube la versión; Términos y Privacidad los acepta la alumna al entrar (bloque 6) y el permiso de salud avisa en la campana; Términos y Privacidad salen en la web | 3 y 7 |
| Ícono | Cuatro opciones (la Ü sobre tierra, marfil, arena o carbón); el manifiesto y los avisos de la alumna usan el elegido | 4 |
| Regresar a lo de su puesto | De una vez, con «Deshacer» | 5 |
| La web | El endpoint da el horario de siempre como lo ve la app (los próximos 7 días), los paquetes a la venta y los Términos y la Privacidad, al momento; al guardar se reconstruye; el día en que la primera fecha de un cambio guardado del horario entra a esos 7 días, también | 6 |
| Acciones | Suma a `src/app/panel/ajustes/actions.ts`; guardar un paquete, el horario o un texto de la web pide reconstruirla | 7 |
| El repo de la web | Lee horario de clases y paquetes del endpoint; nada más cambia de tamaño | 8 |
| El repo de la web: Términos y Privacidad | `terminos.astro` y `privacidad.astro` pintan los textos del sistema, del mismo tamaño que hoy | 8b |
| Postgres real y cierre | Lo que se encima; spec 2A, dudas, batería, navegador | 9 |

**No entra:** las pantallas (plan de Ajustes de la ola 3c); cobrar en línea (3); corregir una venta (regla 10: hasta Caja).

## Decisiones que pide este plan (para aprobar con el plan)

1. **Sin migración.** Paquetes en `package_type` (ya tiene todo: `visible` es «a la venta»); reglas en `setting` `reglasReservas`; textos en `setting` `textosLegales`; ícono en `setting` `iconoApp` (nuevo, fuera de `SETTING_SCHEMAS`, como las reglas).
2. **Un paquete no cuesta $0** (nota de la 1c): el precio va de $1 a $99,999 **en pesos enteros** (se guarda en centavos, múltiplo de 100). Un paquete gratis se da como cortesía. Lo mismo al crearlo.
3. **Paquetes:** nombre (1 a 40, **único** sin contar mayúsculas), subtítulo (0 a 80), precio, clases (1 a 200, o Ilimitado), vigencia en días (1 a 365), recomendado, orden. **Uno solo recomendado**: marcar uno quita la marca al que la tenía, en la misma transacción (candado `luma:paquetes`). **La clase muestra es fija** (confirmado por el usuario el 2026-12-07): el panel cambia su precio, nombre, vigencia y si se vende, pero no cuál paquete es la muestra, y crear nunca crea otra. Es de una clase (`MUESTRA_UNA_CLASE`). **La muestra no puede ser la recomendada; cualquier otro paquete sí** (lo elige Gerencia; el usuario, 2026-12-07): marcarla da `MUESTRA_NO_RECOMENDADA` («La clase muestra no puede ser la recomendada.», campo `recomendado`). La carga (`seed-data.ts`) y el estudio de prueba (`makeStudio`) la dejan sin la marca, y ninguna pantalla de hoy la pone, así que no hay datos que arreglar. Por qué: «una vez por alumna» se revisa **por tipo** (`grantPackageTx`), y `hasTakenClass` y la ficha leen la marca de hoy del tipo; si la marca pasara a otro paquete, quien ya tomó la muestra podría tomar la nueva y la app le volvería a ofrecer «¿Primera vez?». El dibujo tampoco trae ese interruptor. **La muestra es una vez por persona: por cuenta y por celular** (decidido por el usuario el 2026-12-08; tarea 1, paso 7): al darla, vendida o de cortesía, si otra alumna con los mismos dígitos de celular ya la tuvo (aunque esté dada de baja), no se da: «Ya tomó la clase muestra con otra cuenta (mismo celular): Ana López.». Sin celular no se compara. La ficha la apaga con el nombre de esa cuenta (`conOtraCuenta`) y `hasTakenClass` deja de ofrecerle «¿Primera vez?». Sin migración ni índice. Vender o no va en `ponerALaVenta`; mover el orden no cambia la marca de un paquete. Cambiar clases, vigencia o precio **no toca lo ya comprado** (`student_package` copia lo suyo; la venta guarda su precio); quien estaba vendiendo con el precio de antes recibe el aviso de precio cambiado que ya existe (1c). La llave interna de uno nuevo la pone el servidor (`randomUUID()`). No se borra ninguno; «dejar de vender» lo esconde en la app y en la web, y se puede volver a vender. Al guardar se reconstruye la web (la pide la acción, decisión 9).
4. **Políticas:** todas las reglas de `bookingRulesSchema` **menos `abreDias`** (vive en el horario, rama 1). `sinVenirDias` y `nuevaDias` ya están (tarea 1 del plan del Inicio, unida a `reservas-2` en `a9d648c` y traída a esta rama en `1c70878`): entran con sus límites (7 a 180 y 1 a 90). Todo cambio a la fila de reglas pasa por `guardarReglasTx(tx, por, now, cambiar)` (nuevo en `rules.ts`, con `reglasDe`): bloquea la fila (`for update`), valida y sube `version`. `guardarAbreDias` de la rama 1 pasa a usarlo en la tarea 2 solo si no bloquea la fila; si ya la bloquea, se queda como está. Los grupos, como el dibujo (p9). Un número se guarda con su marca (el valor que se leyó). Un interruptor cambia al instante; su «Deshacer» es volverlo a cambiar con la marca nueva. `metas` se guarda como lista.
5. **El aviso de regla en un texto legal** (decisión 8 del usuario en la spec): un mapa fijo en el código, `REGLAS_EN_TEXTOS`, de qué regla aparece en qué sección de qué documento y cómo lo dice («hasta 6 horas antes»). Al guardar una de esas reglas, la respuesta trae `enTextos: { documento, seccion, dice }[]` para que la hoja avise con un botón a esa sección. El texto no cambia solo. Hoy el mapa trae `cancelarHoras` («hasta 6 horas antes», «menos de 6 horas») y `llegaMinutosAntes` («10 minutos antes»), solo en Términos, y busca en todo el documento.
   - **La vigencia de los paquetes** (decidido por el usuario el 2026-12-07, «8c: Sí»): al cambiar la vigencia de un paquete, `cambiarPaquete` devuelve también `enTextos` (el mismo `EnTexto[]`) con lo que los Términos siguen diciendo con la vigencia **de antes**: en cada párrafo o punto que habla de «vigencia», los «N días» con N igual a la de antes («de 30 días», «de 45 días»). Lo hace `vigenciaEnTextos(textos, antes, despues)` (tarea 2, paso 4d), con el mismo botón a la sección. Crear un paquete, dejar de venderlo o cambiarle otra cosa no avisa: no hay una vigencia de antes que el texto diga. No mira el nombre del paquete: si dos paquetes tienen la misma vigencia, el aviso sale aunque el renglón hable del otro (mejor de más que de menos; lo decide quien lo lee).
   - **La web** (decidido por el usuario el 2026-12-07, «8b: A»): `terminos.astro` y `privacidad.astro` dejan de ser páginas fijas y pintan los textos del sistema (`textos` del endpoint, al momento, como `clases` y `paquetes`; el permiso de salud no va). Guardar Términos o Privacidad, «Solo corregí algo» o «Es un cambio de fondo», pide reconstruirla (tareas 6, 7 y 8b).
6. **Textos legales** (**cambió con el bloque 6**: Términos y Privacidad se aceptan al entrar y ya no avisan en la campana; ver «Cambios del bloque 6» y la tarea 3. Antes: regla 9, contestada: **la alumna no tiene que aceptar nada; solo le sale un aviso en la campana**): se guardan por documento (`terminos`, `privacidad`, `permisoSalud`) con su marca. «Solo corregí algo»: cambia el texto y la fecha de actualizado, no la versión, sin aviso. «Es un cambio de fondo»: además sube la versión (`version` de Términos y Privacidad, o la del permiso de salud) y deja **un aviso nuevo, `textos_cambiaron`, solo en la campana** (sin push ni correo) a cada alumna con cuenta, con liga al texto. Una por versión (`dedupeKey`). El permiso de salud dice que es provisional (falta un abogado): el texto lo trae, no el servidor. Términos y Privacidad salen también en la web: guardarlos (de las dos formas) la reconstruye (decisión 9).
   - **Cómo** (tarea 3): la versión de fondo es el día de Cancún; Términos y Privacidad comparten la suya y el permiso de salud tiene la propia; dos cambios de fondo el mismo día dan un solo aviso. El de Términos o Privacidad va a las alumnas activas que aceptaron los términos; el de salud, a quien dio el permiso y no lo retiró. Se escribe con una sola consulta, ya marcado como entregado (correo y celular `no_aplica`). Ícono: la campana.
7. **Ícono:** `iconoApp` ∈ `tierra` (el de hoy), `marfil`, `arena`, `carbon`. Los PNG de las cuatro se generan una vez con `scripts/hacer-iconos.ts` y van al repo; el manifiesto de la alumna (`src/app/alumna/manifest.webmanifest/route.ts`) y el ícono de sus avisos (`src/lib/alumna/service-worker.ts`) leen el elegido. **Quien ya la instaló:** en iPhone el ícono de la pantalla de inicio no cambia sin volver a instalarla; en Android, Chrome lo actualiza solo con el tiempo (puede tardar días). La tarea lo comprueba en la documentación vigente y lo anota en la spec 2A (lo pide la spec: «Al construir: confirmar…»). El ícono del iPhone (`apple-icon`) también sigue al elegido, por una ruta nueva (`src/app/alumna/icono-apple/route.ts`, con su renglón en `host.ts`); los archivos de las otras tres terminan en `-marfil`, `-arena` y `-carbon`.
8. **«Regresar a lo de su puesto»** (sección 9 de la spec: si de una vez pide una acción nueva, va en la 2b): acción nueva con `cuentas.gestionar` que deja a la persona con lo de la plantilla guardada de su puesto, en una transacción, y devuelve lo que tenía para su «Deshacer» (otra acción que lo regresa, con la marca de lo que quedó). Respeta las reglas de hoy: nadie se quita a sí mismo «Decidir quién entra al panel», Soporte no se toca, lo de salud no va a Soporte. Vive en `src/lib/permissions/puesto.ts`; bitácora `permiso.puesto` y `permiso.puesto_deshacer`.
9. **La web** (decidido por el usuario el 2026-12-07: los dos lados; los textos legales, «8b: A»): `/api/public/site` suma `clases` (el horario de siempre como lo ve la app, ventana `[hoy, hoy+6]` (decidido por el usuario el 2026-12-08: como la app, la clase de cada día en los próximos 7 días): por día y turno, horas y nombre de la coach), `paquetes` (los que están a la venta, en su orden, con lo que la web enseña) y `textos` (Términos y Privacidad como los guarda Ajustes › Textos legales: fecha, intro y secciones; **sin el permiso de salud**). Estos tres **se leen al momento**, fuera de la foto de la publicación: así salen al guardar sin pasar por «Publicar», y lo demás sigue esperando a «Publicar». Al guardar un paquete o un texto de Términos o Privacidad (las dos formas) se pide la reconstrucción a GitHub con la publicación vigente (`Publisher.dispatch`), sin crear publicación nueva; si falla, se guarda igual y se anota (como hoy). **Un turno del horario** la pide al guardar solo si lo guardado empieza dentro de lo que la web enseña (`desde ≤ hoy+6`, `horarioSaleEnLaWeb`; también al borrar un cambio que venía o deshacerlo); si empieza después, la pide el reloj el día en que su primera fecha entra a los próximos 7 días (`desde − 6`, decidido por el usuario el 2026-12-08) (clave nueva de `system_state`). **Las guardadas seguidas se juntan** (`reconstruirAlGuardar`, M-4 de la revisión de la 2.6, tarea 2.7): la primera pide en seguida; las que llegan antes de que pase un minuto (`JUNTAR_MS`) desde el último pedido que salió dejan una pendiente, y el reloj la pide al cerrarse ese minuto con todo lo guardado. Una ráfaga da dos corridas (la primera y la junta), y no es un error. Estudio conserva solo el horario de atención. (Corregido en la tarea 9 con lo que hace el código, N-2 de la revisión de la 2.6 y P-2 de la de la 2.7; antes decía «el día en que empieza» un cambio y pedía siempre al guardar el horario.) **Esconder, quitar o volver a enseñar a una coach** que sale en lo publicado también pide reconstruir en seguida (a quien nunca salió, no), y la página Equipo y el horario de la web la dejan de enseñar (o la vuelven a enseñar) al momento (cambiado por el usuario el 2026-12-08; antes esperaba a «Publicar», igual que su ficha: I-1 de la 2.6 y M-3 de la 2.7). Su ficha (nombre, foto, texto) sigue esperando a «Publicar». Por eso esconderla o quitarla ya no cuenta como cambio sin publicar (no sale en «Vas a publicar» ni enciende «Publicar»); quien nunca salió en la página sí («X sale en tu página»).
   - **La piden las acciones, no los servicios:** `conLaWeb(r, toca?)` (en `src/lib/publish/con-la-web.ts` desde el 2026-12-08; antes en `src/app/panel/ajustes/actions.ts`) deja `pedirReconstruccion` para después de responder (`after` de `next/server`) cuando el guardado salió bien (y, si trae `toca`, cuando `toca(r.data)` da true). La usan las 3 acciones que guardan paquetes, el `guardarHorarioAction` de la rama 1 y `guardarTextoAction`, esta solo si cambió algo de Términos o Privacidad (`cambio` y no `permisoSalud`). La pantalla no espera a GitHub y un fallo no deshace lo guardado.
   - **Tarea 6:** `src/lib/publish/al-momento.ts` (`clasesDeLaWeb`, `paquetesDeLaWeb`, `textosDeLaWeb`) y `src/lib/publish/reconstruir.ts` (`pedirReconstruccion`, `reconstruirWebSiToca`); claves `web.horario_revisado` y `web.reconstruir_pendiente` en `StateKey`; un paso `web` en el reloj (`web: 0` en los `toEqual` de `tests/booking-clock.test.ts`); `publicSiteFor` con `now` opcional. Clases, paquetes y textos van fuera de la foto de la publicación (`SITE_FORMAT` 1). Si hay una publicación «publicando», no se reconstruye: queda pendiente y el reloj lo vuelve a intentar cada 5 minutos.
   - **Si el sistema no contesta al armar la web** (lo que ya hace `loadSistema` de la web, y vale igual para los tres): en un build de publicación (el de «Publicar» y el de una reconstrucción, los dos con `?publicacion=N`) el build falla a propósito y la página publicada se queda como estaba; en un build de código usa la copia `src/data/sistema.json`, que no trae `clases`, `paquetes` ni `textos`, y cada página pone lo suyo de respaldo (`content.ts`, el horario de atención, los textos de arranque). Si los manda mal formados, la revisión (`sistema-check.mjs`) los rechaza y pasa lo mismo.
   - **Riesgos aceptados** (revisión P3-M1 y P3-M2): sin un candado común con «Publicar», en una ventana de uno o dos segundos una reconstrucción puede reemplazar en la fila de GitHub a una publicación que esperaba turno; esa sale fallida y se vuelve a publicar, sin perder nada. Si GitHub falla siempre (token vencido), el reintento cada 5 minutos no tiene fin y solo deja un `console.error`; el panel no lo enseña. Si el usuario prefiere cerrarlos: un candado de aviso `luma:publicacion.github` en `pedirReconstruccion` y en `startPublication`, y anotar el error una vez por hora.
   - **Reintentar y revisar** (caso 7 de Fable de la 2b, decidido por el usuario el 2026-12-08; los dos riesgos de arriba no cambian): cada pedido que sale deja `web.reconstruir_revisar`; un `DispatchUncertainError` también, sin número de corrida y marcado `incierto` (I-1 de la revisión del caso 7): a los `REVISAR_INCIERTO_MS` (3 min) se busca por nombre (solo corridas creadas desde 30 s antes del pedido, `MARGEN_RELOJES_MS`, M-1) y, si no está, se vuelve a pedir dentro del mismo tope, sin enseñar fallo hasta agotarlo. Una corrida `cancelled` (GitHub la reemplazó por otra) se vuelve a pedir sin enseñar fallo ni gastar intento (M-4). A los `REVISAR_MS` (10 min) el paso nuevo `revisar_web` (antes de `web`) pregunta con `Publisher.check` cómo terminó: bien, nada pendiente; `failure`, sin corrida o sin terminar en `REVISAR_PLAZO_MS` (30 min), pendiente otra vez, hasta `TOPE_REINTENTOS` (3) por cambio (`web.reconstruir_reintentos`, `{ cambio, intentos }`: cada guardado nuevo lo empieza en 0 con otra marca, y la revisión de un cambio anterior no se lo suma, M-2); agotado, `console.error` y se deja. Lo que escribe la revisión va en una transacción (M-3). `estadoWeb` lee `web.reconstruccion_revisada` («bien», o «fallo» con cuándo y si se reintenta) para el aviso de las pantallas de Ajustes. Sin migración.
10. **El repo de la web** (tarea 8): en su propia rama (`web-horario-paquetes`), sin subir; la web toma horario de clases y paquetes del endpoint en vez de `content.ts`. Se compara antes y después a 1920, 1440, 1024 y 390: **nada cambia de tamaño** (memoria `luma-ajustes-panel`: «¿seguro que no cambiaste nada más?»); si los datos del sistema difieren de lo que hoy dice la web (nombres, precios), se le enseña al usuario antes de seguir. Lo que sí cambia a la vista, y se le enseña antes del commit: «Horarios» enseña las horas de clase en vez del horario de atención; los planes se emparejan por clave; el subtítulo de la muestra puede cambiar.
   - **Términos y Privacidad** (tarea 8b, misma rama; «8b: A»): las dos páginas pintan `textos` del endpoint con un solo componente, `TextoLegal.astro`, con el marcado y las clases de hoy. El texto del sistema es **texto llano** (párrafos, listas con título o sin él, y el bloque de contacto; sin markdown ni HTML) y Astro lo escribe escapado: nunca `set:html`. Lo que hoy tenía forma propia sale de reglas fijas: un párrafo «Algo: …» va en la caja de aviso (hoy «Cancelaciones sin cargo»), las listas con título van en cajas de dos en dos (hoy «Qué Traer a Clase»), lo de antes de los dos puntos de un punto va en negritas (la regla de la app, `etiquetaDe`) y «LÜMA Pilates» de la intro también. Si el sistema no los manda, los textos de arranque copiados en la web. Las capturas de las dos páginas a los cuatro anchos se comparan como las de Clases, con su texto; lo que cambia (unas negritas, un punto) o lo que difiera del sistema de verdad se le enseña al usuario antes del commit.
11. **Permisos:** leer paquetes y políticas, `ajustes.ver` o el de cambiarlos; cambiar, `paquetes.editar` y `politicas.editar`; textos e ícono, `textos.editar` (leer también). Recepción no ve botones (la pantalla); el servidor responde «sin permiso» a todo cambio.
12. **Una regla de Políticas que vale desde una fecha** (decidido por el usuario el 2026-12-08, I-2 de `luma\research\revisiones\2b-ejecucion\p2-t2-calidad.md`; tarea 2b). Cambiar la regla abre «¿Desde cuándo vale?» (hoy o un día). Hasta ese día vale la regla de antes para todas. Al guardar se ofrece avisar a las alumnas en la campana y abrir los Términos para corregirlos. Sin migración. Lo que decide este plan:
    - **Solo `cancelarHoras` lleva fecha, y solo al subirla.** Subirla le quita a lo ya reservado tiempo para cancelar sin perder la clase (dinero). Bajarla vale ya: nadie pierde nada. Las demás reglas valen al guardar (el porqué, regla por regla, en la tarea 2b).
    - **Dónde:** `valeDesde.cancelarHoras = { dia, antes }` dentro de `reglasReservas`; `cancelarHoras` trae lo último decidido. Se lee por la fecha de Cancún (`cancelarHorasEn`): nada corre a medianoche. Uno solo que venga; mandar lo de hoy lo quita. El día va de hoy a hoy + 90.
    - **Quién la lee:** toda cancelación y todo cambio de clase usa la regla de su momento. Mis clases (`cambiaHasta`) y la nota de cada clase dicen la de su límite. Las notas generales dicen la nueva: menos tiempo del que tiene, nunca más.
    - **El aviso:** `regla_cambia`, solo en la campana, a las alumnas que usan la app (activas y con los términos aceptados), una vez por versión de las reglas.

## Reglas para todas las tareas

Las de la rama 1 (pnpm `P`, carpeta, commits sin la palabra, nada se sube ni se une sin OK, tercera persona al equipo y la red `A_LA_ALUMNA`, orden de candados, modelos), más:

- **Rama:** `reservas-panel-ajustes-venta`. Antes de la tarea 1: la rama 1 terminada y revisada; `git switch -c reservas-panel-ajustes-venta` desde ella.
- **Repo de la web:** `C:\Users\OMARCHI\Documents\Developer\luma\web` es de otra carpeta y otro repo: la tarea 8 abre su worktree (la 8b sigue en él) `luma\.worktrees\w-horario-paquetes` (`git -C …\luma\web worktree add ..\.worktrees\w-horario-paquetes -b web-horario-paquetes main`) y no toca la carpeta `web`. Para correrla: `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm dev`.
- **Pruebas con publicación:** las que leen `/api/public/site` necesitan la publicación 1: `ensureStartupPublication(db)` después de `seedContent`.
- **La tarea 7** solo toca archivos de acciones; usa el `refrescar` de la rama 1 y el `actual` de `toActionError` (rama 1, tarea 15).

## Nombres comunes (todas las tareas los usan igual)

Los de la rama 1 (`marcaDe`, `MIENTRAS_LO_VEIAS`, `CambioMientrasError`, `ActionResult` con `actual`, `toActionError`, el orden de los candados) más:

| Nombre | Dónde | Qué es |
|---|---|---|
| `leerPaquetes(db, e, now)`, `crearPaquete`, `cambiarPaquete(…): Promise<PaqueteCambiado>`, `ponerALaVenta(db, e, { id, aLaVenta, marca }, now)`; `PaqueteAjuste`, `LecturaPaquetes`, `PaquetesGuardados`, `PaqueteCambiado` (tarea 2: `PaquetesGuardados & { enTextos: EnTexto[] }`); `NO_PAQUETE`, `SIN_PRECIO`, `NOMBRE_REPETIDO`, `MUESTRA_UNA_CLASE`, `MUESTRA_NO_RECOMENDADA` | `src/lib/equipo/paquetes.ts` (nuevo, tarea 1; `cambiarPaquete` suma `enTextos` en la tarea 2) | Paquetes; los que guardan devuelven la lista entera y el `id` |
| `muestraConMismoCelular(db, studentId): Promise<{ id; nombre } \| null>`, `muestraOtraCuenta(nombre)`; en la ficha, `paquetesParaVender[].conOtraCuenta: string \| null` | `src/lib/booking/muestra.ts` (nuevo, tarea 1, paso 7); `src/lib/equipo/ficha.ts` (cambia) | La muestra, una vez por persona: otra cuenta con los mismos dígitos de celular que ya la tuvo; la usan `grantPackageTx`, la ficha y `hasTakenClass` |
| `reglasDe(value)`, `guardarReglasTx(tx, por, now, cambiar): Promise<{ antes; despues; cambio }>` | `src/lib/booking/rules.ts` (cambia, tarea 2) | Toda escritura de la fila de reglas |
| `REGLAS_EN_TEXTOS`, `enTextos(textos, clave, valor): EnTexto[]`, `vigenciaEnTextos(textos, antes, despues): EnTexto[]` | `src/lib/legal/reglas-en-textos.ts` (nuevo, tarea 2) | Qué regla, o qué vigencia de un paquete, sale en qué sección de un texto legal |
| `leerPoliticas(db, e, now)` (tarea 2b suma `now`), `cambiarRegla(db, e, { clave, valor, marca, desde? }, now): Promise<ReglaCambiada>`, `ABRE_DIAS_EN_HORARIO` | `src/lib/equipo/politicas.ts` (nuevo, tarea 2; cambia en la 2b) | |
| `BookingRules.valeDesde` (`{ cancelarHoras?: { dia, antes } }`, con `.default`) | `src/lib/booking/rules.ts` (tarea 2b) | El cambio que viene; `guardarReglasTx` quita el que ya llegó |
| `cancelarHorasEn(rules, momento)`, `limiteSinCosto(startsAt, rules)`, `cancelarHorasDeLaClase(startsAt, rules)`; `cancelKind` pide `valeDesde` | `src/lib/booking/decide.ts` (tarea 2b) | La regla de cada momento |
| `REGLAS_CON_FECHA`, `DESDE_MAX_DIAS`, `FALTA_DESDE`, `BAJAR_VALE_HOY`, `desdeFuera(hoy)`, `Programado`, `CambioRegla`, `VistaPrevia`, `vistaPreviaRegla(db, e, { clave, valor, desde? }, now)`; la regla numérica suma `conFecha` y `programado`; `ReglaCambiada.aviso` (`AvisoDeLaHoja \| null`: `{ tipo: 'cambia' \| 'yaNoCambia'; alumnas }`; revisión de la parte B) | `src/lib/equipo/politicas.ts` (tarea 2b, parte A) | |
| `avisarCambioRegla(db, e, { clave, marca }, now): Promise<{ avisadas }>` (se niega con `NADA_QUE_AVISAR`), `AvisoDeLaHoja`; `notices.cancelarCambia(version, horas, programado)`, `notices.cancelarYaNoCambia(version, horas)`, `avisoReglaDe(clave)`, tipo `regla_cambia` | `politicas.ts`, `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts` (tarea 2b, parte B) | Solo en la campana |
| `usanLaApp`, `cuantasUsanLaApp(db)`, `cuantasAceptaran(db, e)` | `src/lib/equipo/alcance.ts` (nuevo, tarea 2b) | Activas y con los términos aceptados |
| `vistaPreviaReglaAction`, `avisarCambioReglaAction`, `cuantasAceptaranAction` | `src/app/panel/ajustes/actions.ts` (tarea 7) | |
| `textosDe(value)` | `src/lib/legal/texts.ts` (cambia, tarea 3) | |
| `leerTextos(db, e)`, `guardarTexto(db, e, GuardarTexto, now): Promise<TextoGuardado>`, `DOCUMENTOS` | `src/lib/equipo/textos.ts` (nuevo, tarea 3) | |
| `notices.textosCambiaron`, tipo `textos_cambiaron` | `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts`, `src/lib/avisos/bandeja-vista.ts` (tarea 3) | Solo en la campana; con el bloque 6, solo del permiso de salud |
| `ICONOS_APP`, `IconoApp`, `ICONO_APP_KEY`, `archivosIcono`, `leerIconoApp`, `iconoParaServir` | `src/lib/ajustes/icono.ts` (nuevo, tarea 4) | |
| `leerIcono(db, e)`, `guardarIcono(db, e, { icono, marca }, now)` | `src/lib/equipo/icono.ts` (nuevo, tarea 4) | |
| `regresarAPuesto(db, actor, { userId }): Promise<Regreso>`, `restaurarPermisos(db, actor, { userId, permisos, marca })`, `SIN_PUESTO` | `src/lib/permissions/puesto.ts` (nuevo, tarea 5) | «Regresar a lo de su puesto» y su «Deshacer» |
| `clasesDeLaWeb(db, hoy)`, `paquetesDeLaWeb(db)`, `textosDeLaWeb(db)`, `ClaseWeb`, `PaqueteWeb`, `TextosWeb` | `src/lib/publish/al-momento.ts` (nuevo, tarea 6) | Lo que la web lee al momento |
| `pedirReconstruccion(db, now, publisher?)`, `reconstruirWebSiToca(db, now, publisher?)`, `REINTENTO_MS` | `src/lib/publish/reconstruir.ts` (nuevo, tarea 6) | `pedirReconstruccion` nunca lanza |
| `conLaWeb(r, toca?)` | `src/app/panel/ajustes/actions.ts` (tarea 7) | Pide la reconstrucción después de responder (si salió bien y `toca(r.data)`, cuando la trae) |
| `BloqueLegal`, `DocumentoLegal`; `TEXTOS_DE_RESPALDO`, `documentoDeLaWeb(s, documento)`, `fechaLegal(dia)`, `etiquetaDe(texto)`, `conMarca(texto)`, `piezasDe(bloques)`, `Pieza`; `TextoLegal.astro` | en el repo de la web: `src/data/sistema.ts`, `src/data/textos-legales.ts` (nuevo), `src/components/ui/TextoLegal.astro` (nuevo) (tarea 8b) | Términos y Privacidad en la web |


## Cambios del bloque 6 (2026-12-08)

La spec del panel, parte 1, se corrigió con el bloque 6 del diseño (D-50) y el usuario la aprobó el 2026-12-08 (rama `reservas-panel-spec`: sección 11, «Lo que el bloque 6 le cambia a la 2b», y la pantalla `textos6`). **Manda sobre lo que este plan decía antes.** Lo que cambia:

- **Decisión 6 y regla 9: la alumna sí acepta otra vez.** La spec lo dice como la decisión 11: Términos y Privacidad se aceptan en una pantalla al entrar. Antes decía «la alumna no tiene que aceptar nada; solo le sale un aviso en la campana». Ahora:
  - Un cambio de fondo de **Términos o Privacidad** guarda qué partes cambiaron (los títulos de sus secciones, o «Introducción») y desde cuándo vale.
  - **Decisiones del usuario al aprobar (2026-12-08), ya programadas en la tarea 3:** (b) las secciones que se quitaron **no** cuentan entre las partes que cambiaron (un cambio que solo quita secciones igual pide aceptar, sin lista); una sección renombrada sale con su título nuevo; la tarjeta solo nombra partes que siguen en el texto vigente; con dos cambios de fondo seguidos sin aceptar, salen las partes de los dos sin repetir; «Es un cambio de fondo» no escribe nada si el texto es igual a su último cambio de fondo (`bases`). (c) Dos el mismo día: `AAAA-MM-DD.2`. (d) Sin correo a las alumnas. La pantalla `/textos` sale antes o junto con Ajustes › Textos (condición para la ruta).
  - La alumna que ya los había aceptado lo acepta en una pantalla al entrar: una tarjeta por texto, con los nombres de las partes que cambiaron, «Vale desde…» y el texto para leerlo; «Acepto», o «Acepto los dos» si cambiaron los dos. «Ahora no» cierra su sesión, y sus clases reservadas siguen en pie. Mientras no acepte, la app solo le enseña esa pantalla: las páginas la llevan ahí y sus acciones dicen «Primero acepta los textos que cambiaron.».
  - **Ya no hay aviso en la campana** para Términos ni Privacidad.
  - El **permiso de salud** sigue como estaba: «Es un cambio de fondo» sube su versión y deja `textos_cambiaron` solo en la campana, a quien lo dio y no lo retiró, sin nada que aceptar.
  - Lo demás de la decisión 6 se queda: guardar por documento con su marca, «Solo corregí algo» sin aviso ni versión, y la web reconstruida.
- **Cómo se guarda, sin migración:**
  - Términos y Privacidad siguen compartiendo su versión (`version` del ajuste `textosLegales`). La alumna guarda la que aceptó en `student.terms_version` y cuándo en `student.terms_accepted_at`; aceptar escribe los dos (el «cuál y cuándo» que pide la spec).
  - Un solo botón acepta todo lo pendiente, así que nunca queda uno aceptado y el otro no.
  - El ajuste suma, en el mismo JSON y con valor por defecto para lo ya guardado:
    - `fondos`: cada cambio de fondo con su documento, su versión, desde cuándo y sus partes;
    - `bases`: el contenido de cada documento en su último cambio de fondo, contra el que se cuentan las partes.
  - **Versión de fondo:** el día de Cancún, como antes, pero cada cambio de fondo de Términos o Privacidad tiene la suya. Si ya hubo uno ese día, `AAAA-MM-DD.2`, `.3`…; si no, quien aceptó el primero de la mañana no vería el de la tarde. El permiso de salud sigue con una por día.
- **Qué cambia en las tareas:**

| Tarea | Qué hace ahora | Depende de | Archivos que suma o cambia |
|---|---|---|---|
| 3 | **Se reescribe** («Tarea 3 (con el bloque 6)»), partiendo de lo hecho sin commit en `.worktrees\r-pa-7` (rama `t-2-3`) y diciendo qué se queda | 1, 2 y la rama 1 (la marca) | suma `src/lib/legal/fondos.ts`, `src/lib/alumna/textos-pendientes.ts`, y cambia `student.ts`, `session.ts`, `action.ts` de la alumna y `(app)/layout.tsx`; pruebas `tests/legal-fondos.test.ts`, `tests/alumna-textos-pendientes.test.ts`, un caso en `tests/alumna-session.test.ts` |
| 7 | Suma las dos acciones de la alumna (leer lo pendiente y aceptar) | 3 | `src/app/alumna/_acciones/textos.ts`, `tests/alumna-textos-acciones.test.ts` |
| 9 | Los casos de textos en Postgres cambian (sin avisos; dos versiones el mismo día; uno nuevo: aceptar mientras se guarda un cambio de fondo); la spec 2A dice que se acepta al entrar; se quita su punto 9 (la spec del panel ya está al día) | todas | los mismos |

  Las tareas 6 y 8b no cambian: la web pinta Términos y Privacidad igual, y `textosDeLaWeb` ya elige campo por campo (`terminos` y `privacidad`), así que `fondos` y `bases` no salen.
- **La pantalla `/textos`** de la alumna (dibujo `textos6`) no es de este plan: la hace el plan de las pantallas. Este plan deja su servidor, las acciones y el desvío. Tiene que llegar **antes o junto con** la pantalla de Ajustes › Textos: si no, un cambio de fondo mandaría a las alumnas a una página que no existe.

**Nombres nuevos o cambiados** (sustituyen a los de la tabla de arriba donde choquen):

| Nombre | Dónde | Qué es |
|---|---|---|
| `fondoSchema`, `Fondo`, `MAX_FONDOS`, `partesQueCambiaron(base, nuevo)`, `siguienteVersion(actual, hoy)`, `fondosTras(fondos, aceptada, vigente)` | `src/lib/legal/fondos.ts` (nuevo, tarea 3) | Puras |
| `LegalTexts.fondos`, `LegalTexts.bases` | `src/lib/legal/texts.ts` (tarea 3) | Con `.default` |
| `notices.textosCambiaron(version)` | `src/lib/booking/notices.ts` (tarea 3) | Solo el permiso de salud |
| `TEXTOS_PATH`, `MIENTRAS_LO_LEIAS`, `hayTextosPendientes(db, aceptada)`, `textosPendientes(db, studentId): Promise<Pendientes>`, `aceptarTextos(db, studentId, { version, documentos }, now)` | `src/lib/alumna/textos-pendientes.ts` (nuevo, tarea 3) | |
| `Alumna.textosPendientes`; `runAlumnaAction(…, { allowTextosPendientes })` | `src/lib/alumna/student.ts`, `src/lib/alumna/action.ts` (tarea 3) | |
| `textosPendientesAction()`, `aceptarTextosAction(input)` | `src/app/alumna/_acciones/textos.ts` (nuevo, tarea 7) | |

## Cambios de la tarea 2b (2026-12-08)

El usuario decidió que «Cancela sin perder su clase» vale desde una fecha (decisión 12). Es la tarea 2b, en dos partes; sus nombres están en «Nombres comunes». Lo que cambia en las tareas:

| Tarea | Qué hace ahora | Depende de | Archivos que suma o cambia |
|---|---|---|---|
| 2b, parte A | La regla con fecha, quién la lee, la ventana «¿Desde cuándo vale?» y a cuántas se les pedirá aceptar | 2 | `rules.ts`, `decide.ts`, `cancel.ts`, `move.ts`, `cambiar-clase.ts`, `mis-clases.ts`, `clase.ts`, `hecha.ts`, `equipo/politicas.ts`, `equipo/alcance.ts` (nuevo); pruebas nuevas `booking-regla-fecha`, `equipo-politicas-fecha`, `equipo-alcance`; cambian `booking-rules` y `equipo-politicas` |
| 2b, parte B | El aviso `regla_cambia` en la campana | 2b-A y 3 | `notices.ts`, `canales.ts`, `equipo/politicas.ts`; `avisos-canales.test.ts`, `equipo-politicas-aviso.test.ts` (nuevo) |
| 7 | `politicasAction` con `now`; `desde` en `reglaSchema`; tres acciones nuevas; el caso de choque manda otro valor | 2b | los mismos |
| 9 | Un `describe` de la regla con fecha en Postgres; la spec 2A, secciones 4, 7 y 11 | todas | los mismos |

**Tandas** (las del ESTADO, renglón 57): la 2.2 ya está hecha, así que la **parte A** toma su lugar en la tanda F: **2.3 ∥ 2b-A ∥ 2.8**. No comparte archivos con la 2.3 ni con la 2.8. La **parte B** va en fila después de la 2.3 (que va después de la 1.14) y antes de rebasar sobre el plan 1. Las dos, antes de la 2.7 y la 2.9. La sesión que siga pone este cambio en la línea de las tandas del ESTADO; este plan no la toca.

**Al juntar con otras ramas:**
- **Rama 1:** `guardarAbreDias` escribe `{ ...guardado, abreDias }` y conserva `valeDesde`. Si al rebasar pasa a `guardarReglasTx`, también. `equipo/alumna-clase.ts` llama a `cancelKind` con las reglas enteras: queda con la regla del momento sin cambio. `cancel.ts` y `decide.ts` pueden chocar en texto con la 1.9 y la 1.10 (cancelar tarde y regresar): se resuelve a mano, sin cambiar la lógica.
- **`reservas-2` (Inicio, tareas 3 a 9):** al traerla, `grep -rn "cancelarHoras\|cancelKind" src` en lo que trae. Toda decisión de a tiempo o tarde pasa por `cancelKind`, y todo «hasta N horas» de una clase por `limiteSinCosto` o `cancelarHorasDeLaClase`.


## Tareas

### Tarea 1: Paquetes (leer, crear, cambiar, dejar de vender y volver a vender)

Ajustes › Paquetes (dibujo del bloque 3, p7 y p8; decisión 3). Gerencia crea un paquete, le cambia nombre, renglón de apoyo, precio, clases, vigencia, si es el recomendado y su lugar en la lista, y lo deja de vender o lo vuelve a vender; nada se borra. Recepción lo lee sin cambiar nada. Cada paquete trae su **marca** (rama 1, `marcaDe`): si otra persona lo cambió mientras se veía, el guardado choca con `CambioMientrasError` y trae lo nuevo en `actual`.

Lo que ya compraron no cambia: `student_package` copia nombre, clases y vigencia al darlo (`grantPackageTx`) y `package_sale` guarda su precio. Si alguien estaba cobrando con el precio de antes, `venderEnTx` ya contesta `PRECIO_CAMBIO` (1c). **Pero solo mira el precio** (revisión P3-I1): con esta tarea, Gerencia puede cambiar las clases o la vigencia sin tocar el precio, y una venta abierta en recepción cobraría «12 clases · 30 días» y daría 10 clases. El paso 4b hace que la venta (y la cortesía) mande también lo que enseñó, `vio: { clases, vigenciaDias }`, opcional para no romper la pantalla de la 1c, y que `venderEnTx` lo compare antes y después de `grantPackageTx`, como el precio. **Aprobado por el usuario el 2026-12-07** (toca la venta de la 1c).

**Uno solo recomendado:** marcar uno le quita la marca al que la tenía, en la misma transacción y con un candado de aviso (`luma:paquetes`) para que dos personas no dejen dos. **La clase muestra es fija** (decisión 3, confirmada por el usuario el 2026-12-07; ver abajo): el panel cambia su precio, nombre, vigencia y si se vende, pero no cuál paquete es la muestra, y crear nunca crea otra. Así queda una sola. **Y no puede ser la recomendada** (el usuario, 2026-12-07): cualquier otro paquete sí, el que elija Gerencia; marcar la muestra da `MUESTRA_NO_RECOMENDADA` y no cambia nada. La carga (`src/lib/booking/seed-data.ts:27`, `recommended: false`) y `makeStudio` la dejan sin la marca, la carga no pisa lo que ya hay (`onConflictDoNothing`) y ninguna pantalla de hoy la pone: no hay datos que arreglar. Si alguna base la tuviera marcada a mano, guardar la muestra con la marca puesta choca con ese mismo error (quitarla sí se puede), y marcar otro se la quita, como a cualquiera. **Vender o no** va en una sola función, `ponerALaVenta(db, e, { id, aLaVenta, marca }, now)`.

Por qué la muestra no se mueve: `grantPackageTx` revisa «una vez por alumna» **por tipo** (`src/lib/booking/packages.ts:27-33`), y `hasTakenClass` (`src/lib/alumna/precios.ts:121-127`) y la ficha (`tomoMuestra`, `src/lib/equipo/ficha.ts:181-190`) leen la marca **de hoy** del tipo. Si la marca pasara a otro paquete, quien tomó la muestra de antes podría tomar la nueva, y la app le volvería a ofrecer «¿Primera vez?». El dibujo tampoco trae interruptor de muestra: solo «Es el recomendado» y «Se vende»; la hoja de la muestra dice «Es la clase muestra · …».

El precio va de $1 a $99,999, **en pesos enteros** (múltiplo de 100 centavos): la app, la web y la venta lo enseñan sin centavos (`formatMXN`) y los pagos tienen que sumar exacto. Un paquete a $0 no existe: se da como cortesía (nota de la 1c). Dos paquetes no se llaman igual (sin importar mayúsculas): en la venta y en la bitácora se nombran por su nombre.

La reconstrucción de la web al guardar no va en estos servicios: la piden sus acciones (tarea 7, `conLaWeb`, con `pedirReconstruccion` de la tarea 6).

**La muestra, una vez por persona** (decidido por el usuario el 2026-12-08): tampoco se da si otra cuenta con el mismo celular ya la tomó. Va en el paso 7, con su propio commit, después de los pasos 1 a 6.

**Files:**
- Create: `src/lib/equipo/paquetes.ts`
- Test: `tests/equipo-paquetes.test.ts` (nuevo)
- Paso 7 (la muestra por celular): Create `src/lib/booking/muestra.ts`; Modify `src/lib/booking/packages.ts`, `src/lib/equipo/ficha.ts`, `src/lib/alumna/precios.ts`; Test `tests/equipo-muestra-celular.test.ts` (nuevo)

- [ ] **Paso 1: Revisar los usos de la llave, la muestra, el recomendado y «a la venta»**

Run:

```bash
grep -rn "packageType\.key\|typeKey\|isTrial\|recommended\|packageType\.visible\|'muestra'\|'ilimitado'" src scripts --include=*.ts --include=*.tsx | grep -v "^src/db/schema"
```

Expected (lo que se encontró al escribir este plan; si sale algo más, revisarlo antes de seguir):
- **`package_type.key`:** `grantPackageTx` (`src/lib/booking/packages.ts:25`), `venderEnTx` y `ventaHecha` (`src/lib/equipo/ventas.ts:83` y `:123`), la ficha (`paquetesParaVender[].key`, `src/lib/equipo/ficha.ts:213`), `llegada.ts:90`, la carga (`src/lib/booking/seed.ts:44`, por llave) y los scripts (`scripts/e2e-prepare.ts`, `reservas-*.ts`) con las llaves de la carga. **Nada decide por el texto de la llave:** `'muestra'` e `'ilimitado'` solo salen en `seed-data.ts` y en los scripts; el Ilimitado se reconoce por `classes === null` (`saldo.ts`, `hecha.ts`, `escribenos.ts`, `alumnas.ts` hablan de `saldo.kind`) y la muestra por `isTrial`. Una llave nueva (`randomUUID()`, 36 letras) cabe en `paqueteSchema.typeKey` de la venta (hasta 40).
- **`isTrial`:** `grantPackageTx` (una vez por alumna, por tipo), `hasTakenClass`, `trialPrice` y `loadPlans` (`precios.ts`), la ficha (`tomoMuestra`, `yaLaTomo`), el historial (`historial.ts:50`) y `loQueSeLleva`. Por eso la muestra no se mueve.
- **`recommended`:** `planFrom` y las pantallas de la alumna (`elige.tsx:17` empieza en el recomendado; sin ninguno, en el primero; `precios.tsx`, `planes-lista.tsx` pintan el sello), la ficha. Ninguno supone que haya exactamente uno. La carga (`seed-data.ts`) solo marca `'12'`; la muestra va con `recommended: false`, y ningún script la cambia.
- **`visible`:** `loadPlans`, `trialPrice`, la ficha, `venderEnTx` (antes y después de bloquear a la alumna). Dejar de vender saca al paquete de todos.

- [ ] **Paso 2: Escribir la prueba que falla**

```ts
// tests/equipo-paquetes.test.ts
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, packageSale, packageType, studentPackage } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { loadPlans, trialPrice } from '@/lib/alumna/precios';
import { SEED_PACKAGE_TYPES } from '@/lib/booking/seed-data';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as paquetes from '@/lib/equipo/paquetes';
import { MUESTRA_NO_RECOMENDADA, MUESTRA_UNA_CLASE, NOMBRE_REPETIDO, NO_PAQUETE, SIN_PRECIO, type LecturaPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { PAQUETE_CAMBIO, PRECIO_CAMBIO, venderPaquete, type PaqueteAVender } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general: todo mensaje que sale de los servicios de este archivo se revisa («No tienes permiso…» queda fuera: es
// el de siempre del panel y sale antes, del permiso).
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
const leerPaquetes = red(paquetes.leerPaquetes);
const crearPaquete = red(paquetes.crearPaquete);
const cambiarPaquete = red(paquetes.cambiarPaquete);
const ponerALaVenta = red(paquetes.ponerALaVenta);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
let r: Equipo;
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  // Muestra (1), 12 clases (2, el recomendado), 3 clases (3) e Ilimitado (4).
  await makeStudio(db);
  g = await makeEquipo(db, 'duena');
  r = await makeEquipo(db, 'recepcion');
});

const de = (l: LecturaPaquetes, nombre: string) => l.paquetes.find((p) => p.nombre === nombre)!;
/** Lo que manda la hoja al guardar: todo lo que enseña, con la marca que leyó. */
const hoja = (p: PaqueteAjuste) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado,
});
const NUEVO = { nombre: 'Promo', subtitulo: '', precioCents: 100000, clases: 5, vigenciaDias: 30, recomendado: false };
const vender = (e: Equipo, studentId: string, typeKey: string, precio: number) =>
  venderPaquete(db, e, { studentId, ventaId: randomUUID(), typeKey, pago: { cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] } }, NOW);
// Cada guardado es su propia transacción: `created_at` (la hora de la base) las ordena.
const bitacora = async (action: string) => (await db.select().from(auditLog).where(eq(auditLog.action, action)).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);
/** Lo que esta tarea escribe en la bitácora (la venta escribe lo suyo, con el nombre de la alumna: no es de aquí). */
const todaLaBitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'paquete'))).map((a) => a.summary);

describe('leer los paquetes', () => {
  it('Gerencia los ve todos en su orden, con su marca y cuántas alumnas lo tienen; Recepción los ve sin cambiar; la coach no', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '12', 210000);
    const l = await leerPaquetes(db, g, NOW);
    expect(l.puedeCambiar).toBe(true);
    expect(l.paquetes.map((p) => [p.nombre, p.orden])).toEqual([['Clase muestra', 1], ['12 clases', 2], ['3 clases', 3], ['Ilimitado', 4]]);
    expect(de(l, '12 clases')).toMatchObject({ precioCents: 210000, clases: 12, vigenciaDias: 30, recomendado: true, muestra: false, aLaVenta: true, alumnas: 1 });
    expect(de(l, 'Clase muestra')).toMatchObject({ muestra: true, clases: 1, alumnas: 0 });
    expect(de(l, 'Ilimitado').clases).toBeNull();
    expect(new Set(l.paquetes.map((p) => p.marca)).size).toBe(4);
    const lr = await leerPaquetes(db, r, NOW);
    expect(lr.puedeCambiar).toBe(false);
    expect(lr.paquetes).toEqual(l.paquetes);
    await expect(leerPaquetes(db, await makeEquipo(db, 'coach'), NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('crear un paquete', () => {
  it('se vende al momento, al final de la lista, con la llave que pone el servidor', async () => {
    const l = await crearPaquete(db, g, { nombre: ' 10 clases ', subtitulo: 'Solo este mes', precioCents: 180000, clases: 10, vigenciaDias: 45, recomendado: false }, NOW);
    expect(l.paquetes.find((p) => p.id === l.id)).toMatchObject({
      nombre: '10 clases', subtitulo: 'Solo este mes', precioCents: 180000, clases: 10, vigenciaDias: 45, recomendado: false, muestra: false, aLaVenta: true, orden: 5, alumnas: 0,
    });
    expect((await loadPlans(db, { trial: true })).map((p) => p.name)).toContain('10 clases');
    const [t] = await db.select().from(packageType).where(eq(packageType.id, l.id));
    expect(t.key.length).toBeGreaterThan(0);
    expect(t.key.length).toBeLessThanOrEqual(40);
    // Se vende con su llave, como los de la carga.
    const ana = await makeStudent(db, 'Ana');
    expect(await vender(r, ana, t.key, 180000)).toMatchObject({ name: '10 clases', classes: 10, totalCents: 180000 });
    expect(await bitacora('paquete.crear')).toEqual(['Creó el paquete 10 clases · $1,800']);
  });

  it('no cuesta $0 (se da como cortesía), va en pesos enteros y dentro de sus límites; el nombre no se repite; Ilimitado va sin clases', async () => {
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 0 }, NOW)).rejects.toMatchObject({ message: SIN_PRECIO, field: 'precioCents' });
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 100050 }, NOW)).rejects.toThrow('El precio va en pesos, sin centavos.');
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 10_000_000 }, NOW)).rejects.toThrow('El precio va de $1 a $99,999.');
    await expect(crearPaquete(db, g, { ...NUEVO, clases: 0 }, NOW)).rejects.toMatchObject({ field: 'clases' });
    await expect(crearPaquete(db, g, { ...NUEVO, clases: 201 }, NOW)).rejects.toMatchObject({ field: 'clases' });
    await expect(crearPaquete(db, g, { ...NUEVO, vigenciaDias: 0 }, NOW)).rejects.toMatchObject({ field: 'vigenciaDias' });
    await expect(crearPaquete(db, g, { ...NUEVO, vigenciaDias: 366 }, NOW)).rejects.toMatchObject({ field: 'vigenciaDias' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: '   ' }, NOW)).rejects.toMatchObject({ message: 'Escribe el nombre del paquete.', field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'x'.repeat(41) }, NOW)).rejects.toMatchObject({ field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, subtitulo: 'x'.repeat(81) }, NOW)).rejects.toMatchObject({ field: 'subtitulo' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: '12 CLASES' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'Pro\u0000mo' }, NOW)).rejects.toThrow('Revisa los datos.');
    const l = await crearPaquete(db, g, { ...NUEVO, precioCents: 100, clases: null }, NOW);
    expect(l.paquetes.find((p) => p.id === l.id)).toMatchObject({ precioCents: 100, clases: null });
    expect(await db.select().from(packageType)).toHaveLength(5);
  });

  it('Recepción y la coach no crean, no cambian y no dejan de vender', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(crearPaquete(db, e, NUEVO, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cambiarPaquete(db, e, { ...hoja(p), precioCents: 100 }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(ponerALaVenta(db, e, { id: p.id, aLaVenta: false, marca: p.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(de(await leerPaquetes(db, g, NOW), '12 clases')).toEqual(p);
  });
});

describe('cambiar un paquete', () => {
  it('precio, clases y vigencia no tocan lo ya comprado; quien cobraba con el precio de antes recibe el aviso', async () => {
    const ana = await makeStudent(db, 'Ana');
    const venta = await vender(r, ana, '12', 210000);
    const [antes] = await db.select().from(studentPackage).where(eq(studentPackage.id, venta.packageId));
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    const l = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 230000, clases: 14, vigenciaDias: 45 }, NOW);
    expect(de(l, '12 clases')).toMatchObject({ precioCents: 230000, clases: 14, vigenciaDias: 45, alumnas: 1 });
    // Lo de Ana sigue igual: su paquete y su venta.
    const [despues] = await db.select().from(studentPackage).where(eq(studentPackage.id, venta.packageId));
    expect(despues).toEqual(antes);
    const [s] = await db.select().from(packageSale).where(eq(packageSale.id, venta.ventaId));
    expect(s).toMatchObject({ totalCents: 210000, listPriceCents: 210000 });
    // Recepción tenía abierta «Vender paquete» con $2,100: el aviso de precio cambiado de la 1c.
    const bea = await makeStudent(db, 'Bea');
    await expect(vender(r, bea, '12', 210000)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await vender(r, bea, '12', 230000)).toMatchObject({ classes: 14, totalCents: 230000 });
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió 12 clases: el precio de $2,100 a $2,300, las clases de 12 a 14 y la vigencia de 30 a 45 días']);
  });

  it('quien vendía o regalaba lo de antes (mismas $2,100, otras clases o vigencia) recibe PAQUETE_CAMBIO; sin «vio», como en la 1c', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    await cambiarPaquete(db, g, { ...hoja(p), clases: 10 }, NOW);
    const ana = await makeStudent(db, 'Ana');
    const conVio = (vio: { clases: number | null; vigenciaDias: number }, pago: PaqueteAVender['pago']) =>
      venderPaquete(db, r, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio, pago }, NOW);
    const efectivo = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };
    await expect(conVio({ clases: 12, vigenciaDias: 30 }, efectivo)).rejects.toThrow(PAQUETE_CAMBIO);
    await expect(venderPaquete(db, g, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: { cortesia: true } }, NOW)).rejects.toThrow(PAQUETE_CAMBIO);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toEqual([]);
    expect(await conVio({ clases: 10, vigenciaDias: 30 }, efectivo)).toMatchObject({ classes: 10, totalCents: 210000 });
    // Sin `vio` (la pantalla de la 1c todavía no lo manda) solo cuenta el precio, como hoy.
    expect(await vender(r, await makeStudent(db, 'Bea'), '12', 210000)).toMatchObject({ classes: 10 });
  });

  it('uno solo recomendado: marcar otro le quita la marca al de antes (y le cambia la marca); quitarla deja ninguno', async () => {
    const l0 = await leerPaquetes(db, g, NOW);
    const doce = de(l0, '12 clases');
    const l1 = await cambiarPaquete(db, g, { ...hoja(de(l0, '3 clases')), recomendado: true }, NOW);
    expect(l1.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['3 clases']);
    expect(de(l1, '12 clases').marca).not.toBe(doce.marca);
    // Quien tenía abierto el de 12 clases, choca: ya no es el recomendado.
    await expect(cambiarPaquete(db, g, { ...hoja(doce), precioCents: 220000 }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { id: doce.id, recomendado: false, precioCents: 210000 },
    });
    // Uno nuevo y recomendado también se la quita.
    const l2 = await crearPaquete(db, g, { ...NUEVO, recomendado: true }, NOW);
    expect(l2.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['Promo']);
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, 'Promo')), recomendado: false }, NOW);
    expect(l3.paquetes.filter((p) => p.recomendado)).toEqual([]);
    expect((await loadPlans(db, { trial: true })).filter((p) => p.recommended)).toEqual([]);
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió 3 clases: ahora es el recomendado', 'Cambió Promo: ya no es el recomendado']);
  });

  it('una sola muestra: crear no hace otra y cambiar no la quita; la muestra es de una clase; dejar de venderla la quita de la app', async () => {
    // Un campo `muestra` que llegara de más no cuenta.
    const conMuestra = { ...NUEVO, muestra: true };
    const l = await crearPaquete(db, g, conMuestra, NOW);
    expect(l.paquetes.filter((p) => p.muestra).map((p) => p.nombre)).toEqual(['Clase muestra']);
    const m = de(l, 'Clase muestra');
    await expect(cambiarPaquete(db, g, { ...hoja(m), clases: 2 }, NOW)).rejects.toMatchObject({ message: MUESTRA_UNA_CLASE, field: 'clases' });
    await expect(cambiarPaquete(db, g, { ...hoja(m), clases: null }, NOW)).rejects.toMatchObject({ message: MUESTRA_UNA_CLASE, field: 'clases' });
    const sinMuestra = { ...hoja(m), precioCents: 10000, muestra: false };
    const l2 = await cambiarPaquete(db, g, sinMuestra, NOW);
    expect(de(l2, 'Clase muestra')).toMatchObject({ muestra: true, precioCents: 10000 });
    expect(await trialPrice(db)).toBe('$100');
    await ponerALaVenta(db, g, { id: m.id, aLaVenta: false, marca: de(l2, 'Clase muestra').marca }, NOW);
    expect(await trialPrice(db)).toBeNull();
  });

  it('la clase muestra no puede ser la recomendada; cualquier otro paquete sí', async () => {
    const l = await leerPaquetes(db, g, NOW);
    const m = de(l, 'Clase muestra');
    await expect(cambiarPaquete(db, g, { ...hoja(m), recomendado: true }, NOW)).rejects.toMatchObject({ message: MUESTRA_NO_RECOMENDADA, field: 'recomendado' });
    // No cambió nada: el de 12 sigue siendo el recomendado y la muestra, igual.
    const l1 = await leerPaquetes(db, g, NOW);
    expect(l1.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['12 clases']);
    expect(de(l1, 'Clase muestra')).toEqual(m);
    // Tampoco con otro cambio en el mismo guardado.
    await expect(cambiarPaquete(db, g, { ...hoja(m), precioCents: 20000, recomendado: true }, NOW)).rejects.toThrow(MUESTRA_NO_RECOMENDADA);
    // Cualquier otro sí: el Ilimitado, y después el de 3 clases.
    const l2 = await cambiarPaquete(db, g, { ...hoja(de(l1, 'Ilimitado')), recomendado: true }, NOW);
    expect(l2.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['Ilimitado']);
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, '3 clases')), recomendado: true }, NOW);
    expect(l3.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['3 clases']);
    // La carga del estudio no deja la muestra recomendada.
    expect(SEED_PACKAGE_TYPES.filter((t) => t.isTrial && t.recommended)).toEqual([]);
    expect(MUESTRA_NO_RECOMENDADA).not.toMatch(A_LA_ALUMNA);
  });

  it('su lugar en la lista: no cuenta en la marca; la marca de lo demás sí choca y trae lo nuevo', async () => {
    const p = de(await leerPaquetes(db, g, NOW), 'Ilimitado');
    const l1 = await cambiarPaquete(db, g, { ...hoja(p), orden: 1 }, NOW);
    expect(l1.paquetes.map((x) => x.nombre)).toEqual(['Ilimitado', 'Clase muestra', '12 clases', '3 clases']);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).toEqual(['Ilimitado', 'Clase muestra', '12 clases', '3 clases']);
    expect(de(l1, 'Ilimitado').marca).toBe(p.marca);
    const l2 = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 350000 }, NOW);
    expect(de(l2, 'Ilimitado')).toMatchObject({ precioCents: 350000, orden: 1 });
    await expect(cambiarPaquete(db, g, { ...hoja(p), precioCents: 360000 }, NOW)).rejects.toMatchObject({ code: 'conflict', actual: { id: p.id, precioCents: 350000 } });
    // Un lugar más allá del último lo deja al final.
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, 'Ilimitado')), orden: 99 }, NOW);
    expect(l3.paquetes.map((x) => x.nombre)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió Ilimitado: su lugar en la lista', 'Cambió Ilimitado: el precio de $3,400 a $3,500', 'Cambió Ilimitado: su lugar en la lista']);
  });

  it('guardar sin cambiar nada no escribe nada; un paquete que no existe', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    const l = await cambiarPaquete(db, g, hoja(p), NOW);
    expect(de(l, '3 clases')).toEqual(p);
    expect(await todaLaBitacora()).toEqual([]);
    await expect(cambiarPaquete(db, g, { ...hoja(p), id: randomUUID() }, NOW)).rejects.toThrow(NO_PAQUETE);
    await expect(ponerALaVenta(db, g, { id: 'no-es-un-id', aLaVenta: false, marca: p.marca }, NOW)).rejects.toThrow(NO_PAQUETE);
  });
});

describe('dejar de vender y volver a vender', () => {
  it('lo saca de la app y de la venta, sin borrarlo; con la marca de antes choca; se vuelve a vender', async () => {
    const ana = await makeStudent(db, 'Ana');
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    const l = await ponerALaVenta(db, g, { id: p.id, aLaVenta: false, marca: p.marca }, NOW);
    expect(de(l, '3 clases').aLaVenta).toBe(false);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).not.toContain('3 clases');
    await expect(vender(r, ana, '3', 60000)).rejects.toThrow('Ese paquete ya no se vende.');
    await expect(ponerALaVenta(db, g, { id: p.id, aLaVenta: true, marca: p.marca }, NOW)).rejects.toMatchObject({ code: 'conflict', actual: { id: p.id, aLaVenta: false } });
    const l2 = await ponerALaVenta(db, g, { id: p.id, aLaVenta: true, marca: de(l, '3 clases').marca }, NOW);
    expect(de(l2, '3 clases').aLaVenta).toBe(true);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).toContain('3 clases');
    expect(await db.select().from(packageType)).toHaveLength(4);
    expect(await bitacora('paquete.fuera_de_venta')).toEqual(['Dejó de vender 3 clases']);
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
    for (const s of await todaLaBitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });
});
```

- [ ] **Paso 3: Correrla y ver que falla**

Run: `P test tests/equipo-paquetes.test.ts`
Expected: FAIL (`@/lib/equipo/paquetes` no existe).

- [ ] **Paso 4: `paquetes.ts`**

```ts
// src/lib/equipo/paquetes.ts
import { randomUUID } from 'node:crypto';
import { and, asc, eq, gte, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { packageType, studentPackage } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { formatMXN } from '@/lib/alumna/precios';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';

/*
 * Ajustes › Paquetes (dibujo del bloque 3, p7 y p8; plan de la 2b, rama 2, decisión 3). Un paquete no se borra: se deja
 * de vender (`visible`) y se vuelve a vender. Cambiarlo no toca lo ya comprado: `student_package` copia nombre, clases y
 * vigencia, y `package_sale` guarda su precio; quien estaba cobrando con el precio de antes recibe `PRECIO_CAMBIO`
 * (`venderEnTx`). Uno solo es el recomendado, y nunca la muestra. La clase muestra es fija: se cambia su precio, su
 * nombre, su vigencia y si se vende, pero no cuál es (la «una vez por alumna» de `grantPackageTx` se revisa por tipo). Dos personas a la vez:
 * cada paquete trae su marca. Recepción lee (`ajustes.ver`); cambiar pide `paquetes.editar`.
 */

export const NO_PAQUETE = 'Ese paquete ya no existe.';
export const SIN_PRECIO = 'Un paquete no cuesta $0: para darlo sin cobrar, se da como cortesía.';
export const NOMBRE_REPETIDO = 'Ya hay un paquete con ese nombre.';
export const MUESTRA_UNA_CLASE = 'La clase muestra es de una clase.';
/** La muestra no puede ser la recomendada; cualquier otro paquete sí (el usuario, 2026-12-07). */
export const MUESTRA_NO_RECOMENDADA = 'La clase muestra no puede ser la recomendada.';
const REVISA = 'Revisa los datos.';
const EN_PESOS = 'El precio va en pesos, sin centavos.';
const CLASES = 'Van de 1 a 200 clases.';
const VIGENCIA = 'La vigencia va de 1 a 365 días.';
/** $99,999, en centavos. */
const PRECIO_MAX = 9_999_900;

/** Sin caracteres de control: Postgres no acepta el nulo y saldría «Algo salió mal» en vez de «Revisa los datos.». */
const sinControl = (v: string) => !/\p{Cc}/u.test(v);
const marcaSchema = z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA);

export const datosPaqueteSchema = z.object({
  nombre: z.string({ error: 'Escribe el nombre del paquete.' }).trim().min(1, 'Escribe el nombre del paquete.').max(40, 'El nombre va hasta 40 letras.').refine(sinControl, REVISA),
  subtitulo: z.string({ error: REVISA }).trim().max(80, 'El renglón de apoyo va hasta 80 letras.').refine(sinControl, REVISA).default(''),
  precioCents: z.number({ error: 'Escribe el precio.' }).int(EN_PESOS).min(1, SIN_PRECIO).max(PRECIO_MAX, 'El precio va de $1 a $99,999.').refine((c) => c % 100 === 0, EN_PESOS),
  /** null = Ilimitado. */
  clases: z.number({ error: CLASES }).int(CLASES).min(1, CLASES).max(200, CLASES).nullable(),
  vigenciaDias: z.number({ error: VIGENCIA }).int(VIGENCIA).min(1, VIGENCIA).max(365, VIGENCIA),
  recomendado: z.boolean({ error: REVISA }).default(false),
});
export const cambioPaqueteSchema = datosPaqueteSchema.extend({
  // Al cambiar, `recomendado` es obligatorio (revisión P3-M4): sin él, el `default(false)` de crear le quitaría la marca sin
  // que nadie lo pidiera.
  recomendado: z.boolean({ error: REVISA }),
  id: z.guid({ error: NO_PAQUETE }),
  marca: marcaSchema,
  /** Su lugar en la lista (1 = el primero; más allá del último, al final). Sin él, se queda donde está. */
  orden: z.number({ error: REVISA }).int(REVISA).min(1, REVISA).max(1000, REVISA).optional(),
});
export const ventaPaqueteSchema = z.object({ id: z.guid({ error: NO_PAQUETE }), aLaVenta: z.boolean({ error: REVISA }), marca: marcaSchema });
type DatosPaquete = z.output<typeof datosPaqueteSchema>;

export type PaqueteAjuste = {
  id: string;
  nombre: string;
  /** El renglón de apoyo («Solo este mes»); vacío si no trae. */
  subtitulo: string;
  precioCents: number;
  /** null = Ilimitado. */
  clases: number | null;
  vigenciaDias: number;
  recomendado: boolean;
  /** La clase muestra: una vez por alumna. Fija: el panel no la pone ni la quita. */
  muestra: boolean;
  /** Se vende en la app, en la web y en recepción. */
  aLaVenta: boolean;
  /** Su lugar en la lista, desde 1. */
  orden: number;
  /** Alumnas con un paquete de este tipo que aún no vence (el dibujo: «14 alumnas lo tienen hoy; lo suyo no cambia»). */
  alumnas: number;
  marca: string;
};
export type LecturaPaquetes = { paquetes: PaqueteAjuste[]; puedeCambiar: boolean };
/** Lo que devuelve un guardado: la lista ya cambiada (con las marcas nuevas de todos) y el paquete que se tocó. */
export type PaquetesGuardados = LecturaPaquetes & { id: string };

type FilaPaquete = typeof packageType.$inferSelect;

/** Lo que cuenta la marca: lo que cambia la hoja. El lugar en la lista no (moverlo no le pisa el guardado a nadie). */
const pieza = (t: FilaPaquete) => ({
  nombre: t.name, subtitulo: t.subtitle, precioCents: t.priceCents, clases: t.classes, vigenciaDias: t.validityDays, recomendado: t.recommended, aLaVenta: t.visible,
});
const ORDEN = [asc(packageType.sortOrder), asc(packageType.createdAt), asc(packageType.id)] as const;

async function paquetesDe(db: DbOrTx, now: Date): Promise<PaqueteAjuste[]> {
  const filas = await db.select().from(packageType).orderBy(...ORDEN);
  const tienen = await db
    .select({ typeId: studentPackage.typeId, n: sql<number>`count(distinct ${studentPackage.studentId})::int` })
    .from(studentPackage)
    .where(gte(studentPackage.expiresOn, studioDate(now)))
    .groupBy(studentPackage.typeId);
  const cuantas = new Map(tienen.map((x) => [x.typeId, Number(x.n)]));
  return filas.map((t, i) => ({ id: t.id, ...pieza(t), muestra: t.isTrial, orden: i + 1, alumnas: cuantas.get(t.id) ?? 0, marca: marcaDe(pieza(t)) }));
}

const lectura = async (db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPaquetes> => ({
  paquetes: await paquetesDe(db, now),
  puedeCambiar: e.permissions.has('paquetes.editar'),
});

/** Gerencia y Recepción (`ajustes.ver`), o quien los cambia. */
export async function leerPaquetes(db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPaquetes> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('paquetes.editar')) throw new UserFacingError(SIN_PERMISO);
  return lectura(db, e, now);
}

/** Todo lo que cambia paquetes pasa por aquí primero: así «uno solo recomendado» y el orden no se cruzan entre dos. */
const candado = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:paquetes'))`);

async function nombreLibre(tx: Tx, nombre: string, salvo: string | null) {
  const [otro] = await tx
    .select({ id: packageType.id })
    .from(packageType)
    .where(and(sql`lower(${packageType.name}) = lower(${nombre})`, salvo ? ne(packageType.id, salvo) : undefined))
    .limit(1);
  if (otro) throw new UserFacingError(NOMBRE_REPETIDO, 'nombre');
}

/** Le quita la marca de recomendado a todos (menos a `salvo`). */
const quitarRecomendado = (tx: Tx, salvo: string | null, now: Date) =>
  tx.update(packageType).set({ recommended: false, updatedAt: now }).where(and(eq(packageType.recommended, true), salvo ? ne(packageType.id, salvo) : undefined));

/** El paquete con el candado ya tomado, y que la marca sea la que se leyó. */
async function paraCambiar(tx: Tx, id: string, marca: string, now: Date): Promise<FilaPaquete> {
  const [t] = await tx.select().from(packageType).where(eq(packageType.id, id));
  if (!t) throw new UserFacingError(NO_PAQUETE);
  if (marcaDe(pieza(t)) !== marca) throw new CambioMientrasError((await paquetesDe(tx, now)).find((p) => p.id === id));
  return t;
}

/** Lo pone en el lugar `orden` (desde 1) y renumera la lista 1, 2, 3…; false si ya estaba ahí. */
async function reordenar(tx: Tx, id: string, orden: number): Promise<boolean> {
  const filas = await tx.select({ id: packageType.id, sortOrder: packageType.sortOrder }).from(packageType).orderBy(...ORDEN);
  const desde = filas.findIndex((f) => f.id === id);
  const hasta = Math.min(orden, filas.length) - 1;
  if (desde === hasta) return false;
  const lista = filas.filter((f) => f.id !== id);
  lista.splice(hasta, 0, filas[desde]);
  for (const [i, f] of lista.entries()) {
    if (f.sortOrder !== i + 1) await tx.update(packageType).set({ sortOrder: i + 1 }).where(eq(packageType.id, f.id));
  }
  return true;
}

const clasesTexto = (c: number | null) => (c === null ? 'Ilimitado' : String(c));

/** Lo que cambió, como lo dice la bitácora: «el precio de $2,100 a $2,300». */
function queCambio(t: FilaPaquete, d: DatosPaquete): string[] {
  const out: string[] = [];
  if (d.nombre !== t.name) out.push(`el nombre (antes, ${t.name})`);
  if (d.subtitulo !== t.subtitle) out.push('el renglón de apoyo');
  if (d.precioCents !== t.priceCents) out.push(`el precio de ${formatMXN(t.priceCents)} a ${formatMXN(d.precioCents)}`);
  if (d.clases !== t.classes) out.push(`las clases de ${clasesTexto(t.classes)} a ${clasesTexto(d.clases)}`);
  if (d.vigenciaDias !== t.validityDays) out.push(`la vigencia de ${t.validityDays} a ${d.vigenciaDias} días`);
  if (d.recomendado !== t.recommended) out.push(d.recomendado ? 'ahora es el recomendado' : 'ya no es el recomendado');
  return out;
}

/** Paquete nuevo: se vende al guardarlo, va al final de la lista y nunca es la muestra. */
export async function crearPaquete(db: Db, e: Equipo, raw: z.input<typeof datosPaqueteSchema>, now: Date): Promise<PaquetesGuardados> {
  puede(e, 'paquetes.editar');
  const d = parseInput(datosPaqueteSchema, raw);
  const id = await inBookingTx(db, async (tx) => {
    await candado(tx);
    await nombreLibre(tx, d.nombre, null);
    if (d.recomendado) await quitarRecomendado(tx, null, now);
    const [{ ultimo }] = await tx.select({ ultimo: sql<number | null>`max(${packageType.sortOrder})` }).from(packageType);
    const [t] = await tx
      .insert(packageType)
      .values({
        // La llave interna la pone el servidor (decisión 3): la usan la venta y la carga, nunca la pantalla.
        key: randomUUID(),
        name: d.nombre,
        subtitle: d.subtitulo,
        priceCents: d.precioCents,
        classes: d.clases,
        validityDays: d.vigenciaDias,
        recommended: d.recomendado,
        isTrial: false,
        visible: true,
        sortOrder: Number(ultimo ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: packageType.id });
    await logAudit(tx, {
      actorId: e.id, action: 'paquete.crear', entity: 'paquete', entityId: t.id,
      summary: `Creó el paquete ${d.nombre} · ${formatMXN(d.precioCents)}${d.recomendado ? ' · el recomendado' : ''}`,
    });
    return t.id;
  });
  return { id, ...(await lectura(db, e, now)) };
}

/** Cambia lo de la hoja y, si viene `orden`, su lugar. Lo ya comprado no cambia. Sin nada distinto, no escribe nada. */
export async function cambiarPaquete(db: Db, e: Equipo, raw: z.input<typeof cambioPaqueteSchema>, now: Date): Promise<PaquetesGuardados> {
  puede(e, 'paquetes.editar');
  const d = parseInput(cambioPaqueteSchema, raw);
  await inBookingTx(db, async (tx) => {
    await candado(tx);
    const t = await paraCambiar(tx, d.id, d.marca, now);
    if (t.isTrial && d.clases !== 1) throw new UserFacingError(MUESTRA_UNA_CLASE, 'clases');
    if (t.isTrial && d.recomendado) throw new UserFacingError(MUESTRA_NO_RECOMENDADA, 'recomendado');
    if (d.nombre.toLowerCase() !== t.name.toLowerCase()) await nombreLibre(tx, d.nombre, t.id);
    const cambios = queCambio(t, d);
    if (cambios.length > 0) {
      if (d.recomendado && !t.recommended) await quitarRecomendado(tx, t.id, now);
      await tx
        .update(packageType)
        .set({ name: d.nombre, subtitle: d.subtitulo, priceCents: d.precioCents, classes: d.clases, validityDays: d.vigenciaDias, recommended: d.recomendado, updatedAt: now })
        .where(eq(packageType.id, t.id));
    }
    if (d.orden !== undefined && (await reordenar(tx, t.id, d.orden))) cambios.push('su lugar en la lista');
    if (cambios.length > 0) {
      await logAudit(tx, { actorId: e.id, action: 'paquete.cambiar', entity: 'paquete', entityId: t.id, summary: `Cambió ${d.nombre}: ${joinEs(cambios)}` });
    }
  });
  return { id: d.id, ...(await lectura(db, e, now)) };
}

/**
 * Dejar de vender (lo esconde en la app, en la web y en recepción; quien ya lo tiene lo sigue usando hasta que venza) o
 * volver a vender. Una sola función: es el interruptor «Se vende» de la hoja.
 */
export async function ponerALaVenta(db: Db, e: Equipo, raw: z.input<typeof ventaPaqueteSchema>, now: Date): Promise<PaquetesGuardados> {
  puede(e, 'paquetes.editar');
  const d = parseInput(ventaPaqueteSchema, raw);
  await inBookingTx(db, async (tx) => {
    await candado(tx);
    const t = await paraCambiar(tx, d.id, d.marca, now);
    if (t.visible === d.aLaVenta) return;
    await tx.update(packageType).set({ visible: d.aLaVenta, updatedAt: now }).where(eq(packageType.id, t.id));
    await logAudit(tx, {
      actorId: e.id, action: d.aLaVenta ? 'paquete.a_la_venta' : 'paquete.fuera_de_venta', entity: 'paquete', entityId: t.id,
      summary: d.aLaVenta ? `Volvió a vender ${t.name}` : `Dejó de vender ${t.name}`,
    });
  });
  return { id: d.id, ...(await lectura(db, e, now)) };
}
```

(`CambioMientrasError` y `marcaDe` son de la tarea 11 de la rama 1; aquí se usa `new CambioMientrasError(actual)`, con lo nuevo de ese paquete. `MIENTRAS_LO_VEIAS` es su mensaje.)

- [ ] **Paso 4b: La venta compara también las clases y la vigencia que enseñó** (revisión P3-I1; toca la venta de la 1c: **aprobado por el usuario el 2026-12-07**)

  - `src/lib/booking/packages.ts`: `grantPackageTx` devuelve también `validityDays: type.validityDays` (su tipo de regreso suma `validityDays: number`). Nada más cambia.
  - `src/lib/equipo/ventas.ts`:

```ts
// Junto a PRECIO_CAMBIO:
export const PAQUETE_CAMBIO = 'Ese paquete cambió. Revísalo antes de seguir.';
/** Lo que la hoja enseñó del paquete (`paquetesParaVender` de la ficha ya lo trae). Opcional: la pantalla de la 1c aún no lo manda. */
const vioSchema = z.object({ clases: z.number().int().min(1).max(200).nullable(), vigenciaDias: z.number().int().min(1).max(365) });
export const paqueteSchema = z.object({
  ventaId: z.guid(),
  typeKey: z.string().min(1).max(40).refine((v) => !v.includes('\u0000')),
  vio: vioSchema.optional(),
  pago: pagoSchema,
});
```

  y en `venderEnTx`, después de `if (!type || !type.visible) …` (vale para la venta y para la cortesía):

```ts
  if (input.vio && (input.vio.clases !== type.classes || input.vio.vigenciaDias !== type.validityDays)) throw new UserFacingError(PAQUETE_CAMBIO);
```

  y después de `if (pkg.priceCents !== type.priceCents) throw new UserFacingError(PRECIO_CAMBIO);`:

```ts
  // Lo mismo con las clases y la vigencia: si cambiaron entre las dos lecturas, se deshace todo (P3-I1).
  if (pkg.classes !== type.classes || pkg.validityDays !== type.validityDays) throw new UserFacingError(PAQUETE_CAMBIO);
```

  - `grep -rn "paqueteSchema\|PaqueteAVender" src` y revisar que ninguna llamada se rompa (el campo es opcional). Las pantallas que lo manden son del plan de Alumnas (ola 3c): anotarlo en el informe de la tarea.

- [ ] **Paso 5: Correr las pruebas**

Run: `P test tests/equipo-paquetes.test.ts tests/equipo-ventas.test.ts tests/equipo-ficha.test.ts tests/alumna-precios.test.ts tests/equipo-llegada.test.ts`
Expected: PASS. Las de venta, ficha, llegada y precios no cambian: `vio` es opcional y `grantPackageTx` solo suma un dato a lo que devuelve.

- [ ] **Paso 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/paquetes.ts src/lib/equipo/ventas.ts src/lib/booking/packages.ts tests/equipo-paquetes.test.ts
git commit -m "Panel, Ajustes: paquetes (leer, crear, cambiar y dejar de vender o volver a vender) con su marca; uno solo recomendado y nunca la muestra, la muestra fija, lo comprado sin tocar y la venta que compara clases y vigencia"
```

- [ ] **Paso 7: La muestra, una vez por persona: tampoco con otra cuenta del mismo celular** (decidido por el usuario el 2026-12-08)

Hoy «una vez» se revisa por cuenta (`grantPackageTx`, por tipo). Con otro correo u otra cuenta de Google la misma persona es otra alumna, y la ficha le vuelve a ofrecer la muestra. El celular es obligatorio para reservar y se guarda siempre igual («+52 998 214 5530», `normalizePhone`; el equipo también lo guarda así en `alumna-datos.ts`), pero no es único ni se verifica. La regla: **al dar la muestra (vendida o de cortesía), si otra alumna con los mismos dígitos de celular ya tuvo un paquete de la muestra, no se da**, con un error para el equipo: «Ya tomó la clase muestra con otra cuenta (mismo celular): Ana López.».

- **Dónde:** en `grantPackageTx` (`src/lib/booking/packages.ts`), junto a la revisión por cuenta. Así cubre las cuatro entradas que dan un paquete: vender, cortesía, alta con paquete (la alumna nueva se crea en la misma transacción y su celular ya se ve) y «Llegó sin reserva» (`llegada.ts`, por `venderEnTx`), y también el cobro en línea del 3.
- **Cómo compara:** solo los dígitos (`regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')`, como `buscarAlumnas`), así el formato no importa. Una alumna sin celular (vacío o null) no bloquea a nadie ni la bloquean. La muestra se reconoce por `isTrial`, como la ficha y `hasTakenClass` (es fija, así que es lo mismo que por tipo).
- **La dada de baja** (`student.active` en false: `lockStudent` ya no le da nada) **sí cuenta**: ya la tomó.
- **El nombre:** nombre y apellido, como `nombreDe` (`src/lib/equipo/reservas.ts`) y la bitácora de la venta: `` `${name} ${lastName}`.trim() || 'una alumna' ``. No se importa `nombreDe`: el archivo nuevo lo lee también `precios.ts`, que llega a un componente de cliente (`elige.tsx`), y `reservas.ts` trae los servicios de reservar. Ese nombre es solo para el equipo: a la alumna no le llega (el cobro en línea del 3 no debe enseñar este mensaje tal cual; `hasTakenClass` ya le quita la oferta antes).
- **La ficha:** `paquetesParaVender[]` suma `conOtraCuenta: string | null`: en la muestra, el nombre de la otra cuenta cuando la tomó con su mismo celular; null en lo demás y cuando la tomó ella. `yaLaTomo` queda en true en los dos casos, así el botón no la ofrece.
- **La app de la alumna:** `hasTakenClass` cuenta también la muestra de otra cuenta con su mismo celular (una consulta más, solo si las dos de antes no encontraron nada; devuelve solo sí o no): no le ofrece «¿Primera vez?». Solo cuenta la muestra de la otra cuenta, no sus reservas: lo mismo que bloquea el servidor.
- **Sin migración ni índice:** con pocas alumnas basta recorrer la tabla.
- **Dos ventas a la vez** a dos cuentas con el mismo celular: las dos pueden pasar (cada una bloquea solo a su alumna). Casi imposible (la muestra la da el equipo, una a la vez); riesgo aceptado, anotado en la tarea 9. No se toma un candado de aviso después de bloquear a la alumna: lo prohíbe el orden de los candados (plan 1).
- El plan 1 (`2026-12-07-panel-ajustes-semana.md`) no cambia `packages.ts`, `ficha.ts` ni `precios.ts` (solo importa `grantPackage` en sus pruebas). `packages.ts` sí lo cambia el paso 4b de esta misma tarea (`validityDays`): este paso va después.

**Files:**
- Create: `src/lib/booking/muestra.ts`
- Modify: `src/lib/booking/packages.ts`, `src/lib/equipo/ficha.ts`, `src/lib/alumna/precios.ts`
- Test: `tests/equipo-muestra-celular.test.ts` (nuevo)

- [ ] **Paso 7a: Escribir la prueba que falla**

```ts
// tests/equipo-muestra-celular.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageSale, student, studentPackage } from '@/db/schema';
import { hasTakenClass } from '@/lib/alumna/precios';
import { muestraOtraCuenta } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { fichaAlumna } from '@/lib/equipo/ficha';
import * as ventas from '@/lib/equipo/ventas';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general (como en `equipo-ventas.test.ts`): todo mensaje que sale de vender se revisa, salvo «No tienes permiso…».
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
const venderPaquete = red(ventas.venderPaquete);
const darDeAltaConPaquete = red(ventas.darDeAltaConPaquete);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(0));

const NOW = at('2026-12-08', '10:00');
let db: Db;
let g: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db); // muestra ($150), 12, 3 e Ilimitado
  g = await makeEquipo(db, 'duena'); // vende, da cortesías y da de alta
});

/** Una alumna con su celular escrito tal cual en la base (el formato puede variar; sin celular, null o vacío). */
const alumnaCon = async (name: string, lastName: string, phone: string | null) => {
  const id = await makeStudent(db, name);
  await db.update(student).set({ lastName, phone }).where(eq(student.id, id));
  return id;
};
const darMuestra = (studentId: string, cortesia = false) =>
  venderPaquete(
    db, g,
    { studentId, ventaId: randomUUID(), typeKey: 'muestra', pago: cortesia ? { cortesia: true } : { cortesia: false, precioVisto: 15000, pagos: [{ method: 'efectivo', amountCents: 15000 }] } },
    NOW,
  );
const OTRA_CUENTA = muestraOtraCuenta('Ana López');
const ANA_CEL = '+52 998 214 5530';

describe('la clase muestra, una vez por persona (también por celular)', () => {
  it('el mismo celular en otro formato no la vuelve a dar, ni vendida ni de cortesía, y no deja nada; otro paquete sí', async () => {
    expect(OTRA_CUENTA).toBe('Ya tomó la clase muestra con otra cuenta (mismo celular): Ana López.');
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    await expect(darMuestra(bea)).rejects.toThrow(OTRA_CUENTA);
    await expect(darMuestra(bea, true)).rejects.toThrow(OTRA_CUENTA);
    await expect(grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'muestra' }, NOW)).rejects.toThrow(OTRA_CUENTA);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, bea))).toEqual([]);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    await expect(
      venderPaquete(db, g, { studentId: bea, ventaId: randomUUID(), typeKey: '3', pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, NOW),
    ).resolves.toMatchObject({ name: '3 clases' });
  });

  it('otro celular no bloquea; sin celular no bloquea ni la bloquean; el mismo celular con otro paquete tampoco', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    await expect(darMuestra(await alumnaCon('Cata', 'Gil', '+52 998 214 5531'))).resolves.toMatchObject({ name: 'Clase muestra' });
    await darMuestra(await alumnaCon('Dani', 'Paz', null));
    await expect(darMuestra(await alumnaCon('Eli', 'Sol', null))).resolves.toMatchObject({ name: 'Clase muestra' });
    await expect(darMuestra(await alumnaCon('Fer', 'Luz', ''))).resolves.toMatchObject({ name: 'Clase muestra' });
    // Gil compró 12 clases (no la muestra) con el mismo celular que Hugo: a Hugo sí se le da.
    const gil = await alumnaCon('Gil', 'Mar', '+52 998 000 1111');
    await grantPackage(db, SISTEMA, { studentId: gil, typeKey: '12' }, NOW);
    await expect(darMuestra(await alumnaCon('Hugo', 'Mar', '+52 998 000 1111'))).resolves.toMatchObject({ name: 'Clase muestra' });
  });

  it('la dada de baja que la tomó también cuenta', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(darMuestra(await alumnaCon('Bea', 'Ruiz', ANA_CEL), true)).rejects.toThrow(OTRA_CUENTA);
  });

  it('la alta con la muestra y el celular de quien ya la tomó no deja nada (ni la alumna nueva)', async () => {
    await darMuestra(await alumnaCon('Ana', 'López', ANA_CEL));
    const datos = datosSchema.parse({ name: 'Bea', lastName: 'Ruiz', phone: '+52 (998) 214-5530', email: 'bea@prueba.mx' });
    await expect(darDeAltaConPaquete(db, g, { datos, paquete: { ventaId: randomUUID(), typeKey: 'muestra', pago: { cortesia: true } } }, NOW)).rejects.toThrow(OTRA_CUENTA);
    expect(await db.select().from(student).where(eq(student.email, 'bea@prueba.mx'))).toEqual([]);
  });

  it('la ficha lo enseña antes de vender: la muestra apagada y con el nombre de la otra cuenta', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    const cata = await alumnaCon('Cata', 'Gil', '+52 998 214 5531');
    const lista = async (id: string) => (await fichaAlumna(db, g, id, NOW)).paquetesParaVender;
    const deLaMuestra = async (id: string) => (await lista(id)).find((p) => p.isTrial)!;
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: false, conOtraCuenta: null });
    await darMuestra(ana);
    expect(await deLaMuestra(ana)).toMatchObject({ yaLaTomo: true, conOtraCuenta: null });
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: true, conOtraCuenta: 'Ana López' });
    expect(await deLaMuestra(cata)).toMatchObject({ yaLaTomo: false, conOtraCuenta: null });
    expect((await lista(bea)).filter((p) => !p.isTrial).map((p) => [p.key, p.yaLaTomo, p.conOtraCuenta])).toEqual([['12', false, null], ['3', false, null], ['ilimitado', false, null]]);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: true, conOtraCuenta: 'Ana López' });
  });

  it('la app no le ofrece «¿Primera vez?» si su celular ya la tomó con otra cuenta (sin el nombre de esa cuenta)', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    const cata = await alumnaCon('Cata', 'Gil', null);
    expect(await hasTakenClass(db, bea)).toBe(false);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    expect(await hasTakenClass(db, bea)).toBe(true);
    expect(await hasTakenClass(db, cata)).toBe(false);
  });
});
```

- [ ] **Paso 7b: Correrla y ver que falla**

Run: `P test tests/equipo-muestra-celular.test.ts`
Expected: FAIL: no existe `@/lib/booking/muestra`.

- [ ] **Paso 7c: El código**

  - `src/lib/booking/muestra.ts` (nuevo):

```ts
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { packageType, student, studentPackage } from '@/db/schema';

/*
 * La clase muestra es una vez por persona (decidido por el usuario el 2026-12-08): por cuenta (`grantPackageTx`, por tipo)
 * y por celular. Con otro correo u otra cuenta de Google la misma persona es otra alumna; el celular es obligatorio para
 * reservar y se guarda siempre igual, pero no es único ni se verifica: se comparan solo sus dígitos, para que el formato no
 * importe. Sin celular no se compara. Cuenta también la dada de baja (`active` en false): ya la tomó. Sin índice: con
 * pocas alumnas basta recorrer la tabla. Lo lee también `precios.ts`, que llega a un componente de cliente: aquí solo
 * drizzle y el esquema.
 */

/** Los dígitos de un celular, en SQL (como `buscarAlumnas`): «+52 998 214 5530» y «529982145530» dan lo mismo. */
const digitos = (c: AnyPgColumn) => sql`regexp_replace(coalesce(${c}, ''), '[^0-9]', '', 'g')`;

/** Para el equipo, al dar la muestra (vendida o de cortesía) a quien ya la tomó con otra cuenta. Nunca a la alumna: trae el nombre de otra. */
export const muestraOtraCuenta = (nombre: string) => `Ya tomó la clase muestra con otra cuenta (mismo celular): ${nombre}.`;

/**
 * Otra cuenta con los mismos dígitos de celular que ya tuvo la clase muestra, o null. Su nombre, como lo arma `nombreDe`
 * para el equipo (nombre y apellido). Si hay varias, la primera por nombre.
 */
export async function muestraConMismoCelular(db: DbOrTx, studentId: string): Promise<{ id: string; nombre: string } | null> {
  const otra = alias(student, 'otra');
  const [r] = await db
    .select({ id: otra.id, name: otra.name, lastName: otra.lastName })
    .from(student)
    .innerJoin(otra, and(ne(otra.id, student.id), sql`${digitos(otra.phone)} = ${digitos(student.phone)}`))
    .innerJoin(studentPackage, eq(studentPackage.studentId, otra.id))
    .innerJoin(packageType, and(eq(packageType.id, studentPackage.typeId), eq(packageType.isTrial, true)))
    .where(and(eq(student.id, studentId), sql`${digitos(student.phone)} <> ''`))
    .orderBy(asc(otra.name), asc(otra.lastName), asc(otra.id))
    .limit(1);
  return r ? { id: r.id, nombre: `${r.name} ${r.lastName}`.trim() || 'una alumna' } : null;
}
```

  - `src/lib/booking/packages.ts`: sumar `import { muestraConMismoCelular, muestraOtraCuenta } from './muestra';`; en `grantPackageTx`, dentro de `if (type.isTrial) { … }`, después de `if (before.length > 0) throw new UserFacingError('La clase muestra es una sola vez.');`:

```ts
    // Y una vez por persona: tampoco si otra cuenta con su mismo celular ya la tomó (el usuario, 2026-12-08). El mensaje es
    // para el equipo (trae el nombre de esa cuenta); la alumna no llega aquí: `hasTakenClass` ya no le ofrece la muestra.
    const otra = await muestraConMismoCelular(tx, input.studentId);
    if (otra) throw new UserFacingError(muestraOtraCuenta(otra.nombre));
```

  y en su comentario de arriba, después de «salvo la clase muestra.», sumar: «La muestra, una vez por persona: por cuenta y por celular (`muestra.ts`).»

  - `src/lib/equipo/ficha.ts`: sumar `import { muestraConMismoCelular } from '@/lib/booking/muestra';`. En `Ficha`, el comentario y el tipo de `paquetesParaVender` quedan:

```ts
  /**
   * Lo que se le puede vender (vacío sin «Vender» ni «Cortesía»). La muestra sale apagada (`yaLaTomo`) si ya la tomó ella
   * o otra cuenta con su mismo celular; en ese caso `conOtraCuenta` trae el nombre de esa cuenta (null en lo demás).
   */
  paquetesParaVender: { key: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; recommended: boolean; yaLaTomo: boolean; conOtraCuenta: string | null }[];
```

  después de `const tomoMuestra = …;`:

```ts
  // Por celular (2026-12-08): si otra cuenta con su mismo celular ya la tomó, también sale apagada, con el nombre de esa cuenta.
  const otraCuenta = tipos.some((t) => t.isTrial) && !tomoMuestra ? await muestraConMismoCelular(db, studentId) : null;
```

  y en `paquetesParaVender`, en vez de `yaLaTomo: t.isTrial && tomoMuestra,`:

```ts
      yaLaTomo: t.isTrial && (tomoMuestra || otraCuenta !== null),
      conOtraCuenta: t.isTrial && otraCuenta ? otraCuenta.nombre : null,
```

  - `src/lib/alumna/precios.ts`: sumar `import { muestraConMismoCelular } from '@/lib/booking/muestra';` (solo drizzle y el esquema, como lo que ya importa: no mete nada del servidor en `elige.tsx`). En `hasTakenClass`, el comentario dice «… o tuvo clase muestra (lectura 18), ella o otra cuenta con su mismo celular (2026-12-08).» y su `return !!t;` queda:

```ts
  if (t) return true;
  // Otra cuenta con su mismo celular ya tuvo la muestra: tampoco se le ofrece «¿Primera vez?» (el servidor no se la daría).
  // Solo el sí o el no: el nombre de esa cuenta no le llega.
  return (await muestraConMismoCelular(db, studentId)) !== null;
```

- [ ] **Paso 7d: Correr las pruebas**

Run: `P test tests/equipo-muestra-celular.test.ts tests/booking-packages.test.ts tests/equipo-ventas.test.ts tests/equipo-ficha.test.ts tests/alumna-precios.test.ts tests/equipo-llegada.test.ts tests/equipo-paquetes.test.ts`
Expected: PASS. Las de antes no cambian: sus alumnas (`makeStudent`) no tienen celular, y las de la ficha comparan `[key, yaLaTomo]`.

Revisar también quién le da el mismo celular a varias alumnas y después la muestra a una: `grep -rn "phone:" tests scripts | grep -v "tests/e2e/"` y `grep -n "phone" scripts/e2e-prepare.ts`. **`e2e-prepare.ts` les pone a todas `'+52 998 214 5530'`**: hoy ninguna recibe la muestra (solo `'12'` y `'8'`), así que «Aún sin paquete… sale la clase muestra» (`tests/e2e/paquetes.alumna.ts`) sigue igual. Si alguna prueba o escenario le da la muestra a una de varias alumnas con el mismo celular, se le pone a esa otro celular (no se cambia la regla).

- [ ] **Paso 7e: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/muestra.ts src/lib/booking/packages.ts src/lib/equipo/ficha.ts src/lib/alumna/precios.ts tests/equipo-muestra-celular.test.ts
git commit -m "La clase muestra, una vez por persona: tampoco con otra cuenta del mismo celular (solo dígitos; cuenta la dada de baja); la ficha la apaga con el nombre de esa cuenta y la app ya no ofrece «¿Primera vez?»"
```

---

### Tarea 2: Políticas (leer por grupos, cambiar una regla y qué texto legal la dice; y la vigencia de un paquete en los Términos)

Ajustes › Políticas (dibujo del bloque 3, p9 y p10; decisiones 4 y 5). Todas las reglas de `bookingRulesSchema` menos `abreDias`, que se cambia en el horario (rama 1, tarea 13), por grupos como el dibujo. Cada regla trae su **marca**, que es el valor que se leyó (`marcaDe(valor)`). Así dos personas chocan solo si tocan la misma regla: un número se guarda desde su hoja, y un interruptor se cambia al momento, con un «Deshacer» que lo vuelve a cambiar con la marca nueva. `metas` se guarda como lista, de menor a mayor y sin repetir; eso lo hace el `transform` del esquema.

El tipo y los límites de cada regla salen del esquema (`unwrap()` de su `default`, `minValue` y `maxValue`), no de una copia. Por eso, el día que el plan del Inicio sume `sinVenirDias` y `nuevaDias`, salen solas en «Para seguimiento» con sus límites. Si al programar todavía no están unidas, ese grupo no sale y no se espera: se avisa al usuario. Una prueba exige que **toda** regla del esquema, menos `abreDias`, salga en un grupo. Así, una regla nueva sin lugar en la pantalla rompe la batería.

**Quién guarda `reglasReservas`.** Hoy nadie la escribe; solo `seedBookingRules` la siembra. Esta tarea suma a `src/lib/booking/rules.ts` un guardado común, `guardarReglasTx(tx, por, now, cambiar)`, que funciona así:

1. pone la fila si no existe (`onConflictDoNothing`);
2. la bloquea `for update`;
3. lee lo guardado campo por campo (`reglasDe`, el mismo arreglo de `getBookingRules`, que se separa como función);
4. llama a `cambiar` con eso;
5. valida todo junto con `bookingRulesSchema`;
6. escribe con `version` + 1, `updatedBy` y `updatedAt`.

El bloqueo importa: cada guardado escribe el objeto entero, y sin él, `guardarAbreDias` (rama 1) y `cambiarRegla` a la vez se borrarían el cambio la una a la otra. Lo que estaba roto en la fila se arregla al guardar, con el valor de arranque que ya se estaba usando.

**El aviso de regla en un texto legal** (decisión 5). `REGLAS_EN_TEXTOS` en `src/lib/legal/reglas-en-textos.ts` dice qué regla aparece en qué documento, en qué sección suele estar y cómo lo dice. Hoy son dos reglas, solo en los Términos:

- `cancelarHoras`: «hasta 6 horas antes» y «menos de 6 horas», en «Política de Cancelación».
- `llegaMinutosAntes`: «llega 10 minutos antes», en «Reservaciones».

Al guardar, la respuesta trae `enTextos: { documento, seccion, dice }[]` con lo que el texto **sigue diciendo con otro número**. La hoja avisa con un botón a esa sección. El texto no cambia solo.

Se busca en todas las secciones del documento, porque el estudio puede cambiarles el nombre. Lo que no se busca a propósito:

- «Llegadas tarde de más de 10 minutos»: es la tolerancia de llegada, no una regla.
- «al menos 24 horas de anticipación»: es una recomendación.
- «vigencia de 30 días» y «de 45 días» (Términos › Paquetes): es la vigencia de los paquetes, no una regla. Va aparte, abajo.

**La vigencia de un paquete en los Términos** (decisión 5; el usuario, 2026-12-07, «8c: Sí»). Al cambiar la vigencia de un paquete, `cambiarPaquete` (tarea 1) devuelve también `enTextos`, con el mismo `EnTexto` y para el mismo botón. La regla, en `vigenciaEnTextos(textos, antes, despues)`:

- solo si la vigencia cambió (`antes !== despues`);
- se lee cada párrafo, título de lista y punto **por separado**, y solo los que dicen «vigencia» (o «vigencias»);
- en esos, cada «N días» (con «de» delante si lo trae: «de 30 días», «de 45 días») con **N igual a la vigencia de antes** se avisa, con la sección donde está hoy;
- no mira el nombre del paquete (el estudio puede escribirlo de otra forma): si otro paquete tiene la misma vigencia, el aviso sale igual, y lo decide quien lo lee;
- crear un paquete, dejar de venderlo o cambiarle otra cosa no avisa: no hay una vigencia de antes que el texto diga.

Como `vigenciaEnTextos` vive aquí, esta tarea suma `enTextos` a `cambiarPaquete` (paso 4d) con su prueba en `tests/equipo-paquetes.test.ts`.

**Files:**
- Modify: `src/lib/booking/rules.ts` (`reglasDe`, `guardarReglasTx`)
- Create: `src/lib/legal/reglas-en-textos.ts` (`REGLAS_EN_TEXTOS`, `enTextos`, `vigenciaEnTextos`)
- Create: `src/lib/equipo/politicas.ts`
- Modify: `src/lib/equipo/paquetes.ts` (de la tarea 1: `cambiarPaquete` devuelve `PaqueteCambiado`, con `enTextos`)
- Test: `tests/legal-reglas-en-textos.test.ts` (nuevo), `tests/equipo-politicas.test.ts` (nuevo), `tests/equipo-paquetes.test.ts` (de la tarea 1: un caso más); `tests/booking-rules.test.ts` no cambia y debe seguir en verde

- [ ] **Paso 1: Ver si la rama 1 ya dejó un guardado de las reglas**

Run:

```bash
grep -n "BOOKING_RULES_KEY\|guardarReglasTx\|reglasDe" src/lib/booking/rules.ts src/lib/equipo/horario.ts
```

Expected, y qué hacer según lo que salga:

- **Solo salen las líneas de hoy** (`rules.ts`, `BOOKING_RULES_KEY`): se sigue con el paso 4 tal cual.
- **La tarea 13 de la rama 1 ya dejó `guardarReglasTx` con esta firma** (`tx, por, now, cambiar`, que devuelve `{ antes, despues, cambio }`): se usa la suya, se salta el paso 4a y se dice en el informe de la tarea.
- **`guardarAbreDias` escribe `reglasReservas` por su cuenta:**
  - Si lee la fila sin `for('update')` en la misma transacción, se cambia para que use `guardarReglasTx` (su marca se revisa dentro de `cambiar`), y se corren sus pruebas (`P test tests/equipo-horario.test.ts`).
  - Si ya la bloquea, se deja como está.

- [ ] **Paso 2: Escribir las pruebas que fallan**

```ts
// tests/legal-reglas-en-textos.test.ts
import { describe, expect, it } from 'vitest';
import { REGLAS_EN_TEXTOS, enTextos, vigenciaEnTextos } from '@/lib/legal/reglas-en-textos';
import { DEFAULT_LEGAL_TEXTS, type LegalTexts } from '@/lib/legal/texts';

const conTerminos = (cambiar: (t: LegalTexts['terminos']) => void): LegalTexts => {
  const t = structuredClone(DEFAULT_LEGAL_TEXTS);
  cambiar(t.terminos);
  return t;
};

describe('qué regla dicen los textos legales', () => {
  it('cancelar: los Términos dicen «hasta 6 horas antes» y «menos de 6 horas»; con 8 se avisan las dos', () => {
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', 8)).toEqual([
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' },
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' },
    ]);
    // Con el mismo número que ya dicen, no hay nada que avisar.
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', 6)).toEqual([]);
  });

  it('llegar: «llega 10 minutos antes» en Reservaciones; «Llegadas tarde de más de 10 minutos» no es esta regla', () => {
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'llegaMinutosAntes', 15)).toEqual([{ documento: 'terminos', seccion: 'Reservaciones', dice: 'llega 10 minutos antes' }]);
  });

  it('busca en todo el documento: si el estudio cambió el nombre de la sección, la avisa con el nombre nuevo', () => {
    const t = conTerminos((d) => {
      d.secciones[1].titulo = 'Si cancelas';
    });
    expect(enTextos(t, 'cancelarHoras', 4).map((x) => x.seccion)).toEqual(['Si cancelas', 'Si cancelas']);
    // Lo que el estudio ya corrigió a 4 deja de avisarse.
    const corregido = conTerminos((d) => {
      d.secciones[1].bloques[0] = { tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 4 horas antes del inicio de la clase.' };
    });
    expect(enTextos(corregido, 'cancelarHoras', 4)).toEqual([{ documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' }]);
  });

  it('las demás reglas, la vigencia de los paquetes y los valores que no son número no avisan nada', () => {
    // La vigencia no es una regla: va aparte, en `vigenciaEnTextos`.
    expect(Object.keys(REGLAS_EN_TEXTOS).sort()).toEqual(['cancelarHoras', 'llegaMinutosAntes']);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'pausaDiasMax', 20)).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'esperaSinTurnos', true)).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', '8')).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'constructor', 8)).toEqual([]);
  });
});

describe('la vigencia de un paquete en los Términos', () => {
  it('cambiar la vigencia avisa los «N días» de antes que dice un renglón de vigencia', () => {
    // «Los paquetes de 8 clases, 12 clases e Ilimitado tienen una vigencia de 30 días; el de 16 clases, de 45 días…»
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 30, 60)).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }]);
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 45, 30)).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 45 días' }]);
  });

  it('sin cambio, o con una vigencia de antes que el texto no dice, nada', () => {
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 30, 30)).toEqual([]);
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 15, 30)).toEqual([]);
  });

  it('solo los renglones que hablan de vigencia; con la sección de hoy; sin acento en «dias» también', () => {
    const t = conTerminos((d) => {
      d.secciones[2].titulo = 'Tus paquetes';
      // Otro renglón con «30 días» que no habla de la vigencia: no cuenta.
      d.secciones[0].bloques.push({ tipo: 'parrafo', texto: 'Puedes pausar tu paquete hasta 30 días.' });
      d.secciones[6].bloques.push({ tipo: 'lista', titulo: '', items: ['La clase muestra tiene vigencia de 30 dias'] });
    });
    expect(vigenciaEnTextos(t, 30, 15)).toEqual([
      { documento: 'terminos', seccion: 'Tus paquetes', dice: 'de 30 días' },
      { documento: 'terminos', seccion: 'Fotografías y Videos', dice: 'de 30 dias' },
    ]);
  });
});
```

Al final de `tests/equipo-paquetes.test.ts` (de la tarea 1; usa sus `de`, `hoja`, `NUEVO`, `g` y `NOW`):

```ts
describe('la vigencia en los Términos', () => {
  it('cambiar la vigencia trae dónde los Términos dicen la de antes; lo demás no avisa', async () => {
    const l = await leerPaquetes(db, g, NOW);
    // El de 12 clases pasa de 30 a 60 días: los Términos dicen «de 30 días» en Paquetes (no cambian solos).
    const l1 = await cambiarPaquete(db, g, { ...hoja(de(l, '12 clases')), vigenciaDias: 60 }, NOW);
    expect(l1.enTextos).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }]);
    expect(de(l1, '12 clases').vigenciaDias).toBe(60);
    // De 60 a 90: los Términos no dicen 60.
    expect((await cambiarPaquete(db, g, { ...hoja(de(l1, '12 clases')), vigenciaDias: 90 }, NOW)).enTextos).toEqual([]);
    // Cambiar otra cosa, crear o dejar de vender no avisan.
    expect((await cambiarPaquete(db, g, { ...hoja(de(l1, '3 clases')), precioCents: 65000 }, NOW)).enTextos).toEqual([]);
    expect(await crearPaquete(db, g, NUEVO, NOW)).not.toHaveProperty('enTextos');
    const tres = de(await leerPaquetes(db, g, NOW), '3 clases');
    expect(await ponerALaVenta(db, g, { id: tres.id, aLaVenta: false, marca: tres.marca }, NOW)).not.toHaveProperty('enTextos');
  });

  it('lo que dicen los Términos guardados, no los de arranque', async () => {
    const t = structuredClone(DEFAULT_LEGAL_TEXTS);
    t.terminos.secciones[2].bloques = [{ tipo: 'parrafo', texto: 'Todos los paquetes tienen una vigencia de 45 días.' }];
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: t }).onConflictDoUpdate({ target: setting.key, set: { value: t } });
    const doce = de(await leerPaquetes(db, g, NOW), '12 clases');
    expect((await cambiarPaquete(db, g, { ...hoja(doce), vigenciaDias: 45 }, NOW)).enTextos).toEqual([]);
    const otra = de(await leerPaquetes(db, g, NOW), '12 clases');
    expect((await cambiarPaquete(db, g, { ...hoja(otra), vigenciaDias: 60 }, NOW)).enTextos).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 45 días' }]);
  });
});
```

y a sus imports, en su lugar: `setting` en el de `@/db/schema` (queda `auditLog, packageSale, packageType, setting, studentPackage`) e `import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';` después del de `@/lib/equipo/ventas`.

```ts
// tests/equipo-politicas.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { inBookingTx } from '@/lib/booking/core';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema, getBookingRules, guardarReglasTx } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as politicas from '@/lib/equipo/politicas';
import { ABRE_DIAS_EN_HORARIO, type LecturaPoliticas } from '@/lib/equipo/politicas';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';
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
const leerPoliticas = red(politicas.leerPoliticas);
const cambiarRegla = red(politicas.cambiarRegla);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

const regla = (l: LecturaPoliticas, clave: string) => l.grupos.flatMap((x) => x.reglas).find((r) => r.clave === clave)!;
const marca = async (clave: string) => regla(await leerPoliticas(db, g), clave).marca;
const fila = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0];
const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'politica')).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);

describe('leer las políticas', () => {
  it('por grupos, como el dibujo, sin abreDias; cada regla con su tipo y sus límites del esquema; Recepción lee; la coach no', async () => {
    const l = await leerPoliticas(db, g);
    expect(l.puedeCambiar).toBe(true);
    const conSeguimiento = 'sinVenirDias' in bookingRulesSchema.shape;
    expect(l.grupos.map((x) => x.id)).toEqual(['reservar', 'cancelar', 'espera', 'ilimitado', 'pausas', 'avisos', 'camino', 'equipo', ...(conSeguimiento ? ['seguimiento'] : [])]);
    // Toda regla del esquema sale en un grupo, menos la de los días que ven las alumnas (va en el horario).
    const todas = l.grupos.flatMap((x) => x.reglas);
    expect(todas.map((r) => r.clave).sort()).toEqual(Object.keys(bookingRulesSchema.shape).filter((k) => k !== 'abreDias').sort());
    expect(todas).toHaveLength(conSeguimiento ? 18 : 16);
    expect(regla(l, 'cancelarHoras')).toMatchObject({ titulo: 'Cancela sin perder su clase', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor: 6 });
    expect(regla(l, 'cierraMinutos')).toMatchObject({ tipo: 'numero', unidad: 'minutos', min: 0, max: 240, valor: 0 });
    expect(regla(l, 'ilimitadoPorDia')).toMatchObject({ tipo: 'numero', unidad: 'clases', min: 1, max: 5, valor: 1 });
    expect(regla(l, 'pausaDiasMax')).toMatchObject({ tipo: 'numero', unidad: 'días', min: 1, max: 90, valor: 15 });
    expect(regla(l, 'esperaSinTurnos')).toMatchObject({ tipo: 'interruptor', valor: false });
    expect(regla(l, 'ilimitadoTardeGastaDia')).toMatchObject({ tipo: 'interruptor', valor: true });
    expect(regla(l, 'metas')).toMatchObject({ tipo: 'metas', valor: [1, 10, 25, 50, 75, 100] });
    // Cada número dice su unidad.
    for (const r of todas) if (r.tipo === 'numero') expect(['minutos', 'horas', 'días', 'clases']).toContain(r.unidad);
    const r = await leerPoliticas(db, await makeEquipo(db, 'recepcion'));
    expect(r.puedeCambiar).toBe(false);
    expect(r.grupos).toEqual(l.grupos);
    await expect(leerPoliticas(db, await makeEquipo(db, 'coach'))).rejects.toThrow(SIN_PERMISO);
  });
});

describe('cambiar un número', () => {
  it('se guarda, sube la versión, queda en la bitácora y dice qué textos legales lo mencionan con otro número', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: await marca('cancelarHoras') }, NOW);
    expect(r).toMatchObject({ regla: { clave: 'cancelarHoras', valor: 8 }, antes: 6, cambio: true });
    expect(r.enTextos).toEqual([
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' },
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' },
    ]);
    expect((await getBookingRules(db)).cancelarHoras).toBe(8);
    const f1 = await fila();
    expect(f1.updatedBy).toBe(g.id);
    const l = await cambiarRegla(db, g, { clave: 'llegaMinutosAntes', valor: 15, marca: await marca('llegaMinutosAntes') }, NOW);
    expect(l.enTextos).toEqual([{ documento: 'terminos', seccion: 'Reservaciones', dice: 'llega 10 minutos antes' }]);
    expect((await fila()).version).toBe(f1.version + 1);
    const p = await cambiarRegla(db, g, { clave: 'pocasClases', valor: 1, marca: await marca('pocasClases') }, NOW);
    expect(p.enTextos).toEqual([]);
    expect(await bitacora()).toEqual([
      'Cambió «Cancela sin perder su clase»: de 6 a 8 horas',
      'Cambió «Le pedimos llegar»: de 10 a 15 minutos',
      'Cambió «Avisarle que le quedan pocas»: de 2 a 1 clase',
    ]);
    for (const s of await bitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });

  it('fuera de sus límites, con decimales o sin número no se guarda; abreDias se cambia en el horario; una regla que no existe', async () => {
    const m = await marca('cancelarHoras');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 73, marca: m }, NOW)).rejects.toMatchObject({ message: 'Va de 0 a 72 horas.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: -1, marca: m }, NOW)).rejects.toThrow('Va de 0 a 72 horas.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6.5, marca: m }, NOW)).rejects.toThrow('Va de 0 a 72 horas.');
    await expect(cambiarRegla(db, g, { clave: 'esperaMinutosOferta', valor: 4, marca: await marca('esperaMinutosOferta') }, NOW)).rejects.toThrow('Va de 5 a 240 minutos.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: '8', marca: m }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: undefined, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: Number.NaN, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'abreDias', valor: 10, marca: m }, NOW)).rejects.toMatchObject({ message: ABRE_DIAS_EN_HORARIO, field: 'clave' });
    await expect(cambiarRegla(db, g, { clave: 'noExiste', valor: 1, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'constructor', valor: 1, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    // Nada llegó a la base: ni la fila se creó.
    expect(await fila()).toBeUndefined();
  });

  it('Recepción y la coach no cambian nada', async () => {
    const m = await marca('cancelarHoras');
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(cambiarRegla(db, await makeEquipo(db, rol), { clave: 'cancelarHoras', valor: 8, marca: m }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await getBookingRules(db)).cancelarHoras).toBe(6);
  });

  it('la marca: quien la tenía abierta choca y recibe lo nuevo; otra regla no choca; el mismo valor no escribe', async () => {
    const l = await leerPoliticas(db, g);
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: regla(l, 'cancelarHoras').marca }, NOW);
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 10, marca: regla(l, 'cancelarHoras').marca }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: 'cancelarHoras', valor: 8 },
    });
    // Otra regla, con lo que se leyó antes: es otra pieza, no choca.
    await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: regla(l, 'pausaDiasMax').marca }, NOW);
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 8, pausaDiasMax: 20 });
    const antes = await fila();
    const igual = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: await marca('cancelarHoras') }, NOW);
    expect(igual.cambio).toBe(false);
    expect((await fila()).version).toBe(antes.version);
    expect(await bitacora()).toHaveLength(2);
  });
});

describe('interruptores y metas', () => {
  it('un interruptor cambia al momento; su «Deshacer» es volverlo a cambiar con la marca nueva', async () => {
    const m0 = await marca('esperaSinTurnos');
    const r1 = await cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: true, marca: m0 }, NOW);
    expect(r1).toMatchObject({ regla: { tipo: 'interruptor', valor: true }, antes: false, enTextos: [] });
    expect((await getBookingRules(db)).esperaSinTurnos).toBe(true);
    // «Deshacer» con la marca de antes choca: ya cambió.
    await expect(cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: false, marca: m0 }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    const r2 = await cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: false, marca: r1.regla.marca }, NOW);
    expect(r2.regla.valor).toBe(false);
    await expect(cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: 'true', marca: r2.regla.marca }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await bitacora()).toEqual(['Encendió «Sin turnos: es de quien lo tome»', 'Apagó «Sin turnos: es de quien lo tome»']);
  });

  it('las metas se guardan como lista, de menor a mayor y sin repetir; de 1 a 12, cada una desde 1', async () => {
    const m = await marca('metas');
    const r = await cambiarRegla(db, g, { clave: 'metas', valor: [100, 5, 1, 5], marca: m }, NOW);
    expect(r.regla).toMatchObject({ tipo: 'metas', valor: [1, 5, 100] });
    expect((await getBookingRules(db)).metas).toEqual([1, 5, 100]);
    const m2 = r.regla.marca;
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [], marca: m2 }, NOW)).rejects.toMatchObject({ message: 'Elige de 1 a 12 metas.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: Array.from({ length: 13 }, (_, i) => i + 1), marca: m2 }, NOW)).rejects.toThrow('Elige de 1 a 12 metas.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [0, 5], marca: m2 }, NOW)).rejects.toThrow('Cada meta es un número de clases, desde 1.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [2.5], marca: m2 }, NOW)).rejects.toThrow('Cada meta es un número de clases, desde 1.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: 'x', marca: m2 }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await bitacora()).toEqual(['Cambió «Las metas que se festejan»: 1, 5 y 100']);
  });
});

describe('el guardado de las reglas', () => {
  it('sin fila, la primera vez la crea con las de arranque y lo cambiado; sin cambio no escribe; lo que no pasa el esquema no se guarda', async () => {
    const r = await inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => ({ cancelarHoras: 9 })));
    expect(r.cambio).toBe(true);
    expect((await fila()).value).toEqual({ ...DEFAULT_BOOKING_RULES, cancelarHoras: 9 });
    const v = (await fila()).version;
    expect((await inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => null))).cambio).toBe(false);
    expect((await fila()).version).toBe(v);
    await expect(inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => ({ cancelarHoras: 999 })))).rejects.toThrow('Revisa los datos.');
    expect((await getBookingRules(db)).cancelarHoras).toBe(9);
  });

  it('una fila con un campo roto: se lee con su valor de arranque (y se anota) y se arregla al guardar otra regla', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 'x', pausaDiasMax: 30 } });
      const l = await leerPoliticas(db, g);
      expect(regla(l, 'cancelarHoras').valor).toBe(6);
      expect(regla(l, 'pausaDiasMax').valor).toBe(30);
      expect(log).toHaveBeenCalled();
      await cambiarRegla(db, g, { clave: 'pocasClases', valor: 3, marca: regla(l, 'pocasClases').marca }, NOW);
      const guardado = (await fila()).value;
      expect(bookingRulesSchema.safeParse(guardado).success).toBe(true);
      expect(guardado).toMatchObject({ cancelarHoras: 6, pausaDiasMax: 30, pocasClases: 3 });
    } finally {
      log.mockRestore();
    }
  });
});
```

- [ ] **Paso 3: Correrlas y ver que fallan**

Run: `P test tests/legal-reglas-en-textos.test.ts tests/equipo-politicas.test.ts tests/equipo-paquetes.test.ts`
Expected: FAIL (`@/lib/legal/reglas-en-textos` y `@/lib/equipo/politicas` no existen; `guardarReglasTx` no está en `rules.ts`; en `equipo-paquetes`, solo los dos casos nuevos: `enTextos` llega `undefined`).

- [ ] **Paso 4a: `reglasDe` y `guardarReglasTx` en `src/lib/booking/rules.ts`**

Los imports del principio quedan así:

```ts
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx, Tx } from '@/db';
import { setting } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
```

`getBookingRules` se parte en dos (mismo comportamiento y mismo `console.error`), y se suma el guardado:

```ts
/**
 * Lo guardado en `reglasReservas`, ya leído. Si un campo no pasa el esquema, solo ese toma su valor de arranque y los
 * demás se quedan como los dejó el estudio (casos de Fable del panel, 21: una ventana de salud en 0 no se abre a 2
 * porque otra regla venga rota). Lo guardado que ni siquiera es un objeto: todas las de arranque.
 */
export function reglasDe(value: unknown): BookingRules {
  const parsed = bookingRulesSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const guardado = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  const malos: string[] = [];
  for (const [k, campo] of Object.entries(bookingRulesSchema.shape)) {
    const r = campo.safeParse(guardado[k]);
    if (r.success) out[k] = r.data;
    else {
      malos.push(k);
      out[k] = structuredClone(DEFAULT_BOOKING_RULES[k as keyof BookingRules]);
    }
  }
  console.error('[reservas] reglas guardadas que no pasan su esquema; esas toman su valor de arranque', malos.length > 0 ? malos : 'no es un objeto');
  return out as BookingRules;
}

/** Las reglas vigentes. Sin fila, valen las de arranque (una copia). */
export async function getBookingRules(db: DbOrTx): Promise<BookingRules> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY));
  if (!row) return structuredClone(DEFAULT_BOOKING_RULES);
  return reglasDe(row.value);
}

/**
 * El único que escribe `reglasReservas` (Políticas y «cuántos días ven» del horario). Pone la fila si no hay, la
 * bloquea hasta el fin de la transacción (cada guardado escribe el objeto entero: sin el candado, dos a la vez se
 * borrarían su cambio), le pasa a `cambiar` lo guardado y escribe lo que devuelve sobre eso, validado todo junto.
 * `cambiar` revisa la marca (puede lanzar) y devuelve null si no hay nada que cambiar. Lo roto de la fila se arregla
 * con el valor de arranque que ya se estaba usando.
 */
export async function guardarReglasTx(
  tx: Tx,
  por: string | null,
  now: Date,
  cambiar: (antes: BookingRules) => Partial<BookingRules> | null | Promise<Partial<BookingRules> | null>,
): Promise<{ antes: BookingRules; despues: BookingRules; cambio: boolean }> {
  await tx.insert(setting).values({ key: BOOKING_RULES_KEY, value: DEFAULT_BOOKING_RULES }).onConflictDoNothing({ target: setting.key });
  const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
  const antes = reglasDe(row.value);
  const parte = await cambiar(structuredClone(antes));
  if (!parte) return { antes, despues: antes, cambio: false };
  const r = bookingRulesSchema.safeParse({ ...antes, ...parte });
  if (!r.success) throw new UserFacingError('Revisa los datos.');
  await tx
    .update(setting)
    .set({ value: r.data, version: sql`${setting.version} + 1`, updatedBy: por, updatedAt: now })
    .where(eq(setting.key, BOOKING_RULES_KEY));
  return { antes, despues: r.data, cambio: true };
}
```

(`DbOrTx` sigue importado: lo usan `getBookingRules` y `seedBookingRules`.)

- [ ] **Paso 4b: `src/lib/legal/reglas-en-textos.ts`**

```ts
// src/lib/legal/reglas-en-textos.ts
import type { LegalDocument, LegalTexts } from './texts';

/*
 * Qué regla de reservas dicen los textos legales (decisión 8 del usuario en la spec; plan de la 2b, rama 2, decisión
 * 5). Al guardar una de estas reglas, la hoja de Políticas avisa «Los Términos dicen "6 horas"» con un botón a esa
 * sección. El texto no cambia solo: lo corrige el estudio en Textos legales.
 *
 * Se busca el número en todas las secciones del documento (el estudio les puede cambiar el nombre); `seccion` dice
 * dónde está hoy. A propósito no se buscan: «Llegadas tarde de más de 10 minutos» (la tolerancia de llegada, no es una
 * regla) ni «al menos 24 horas de anticipación» (una recomendación). «Vigencia de 30 días» y «de 45 días» (Términos ›
 * Paquetes) son la vigencia de los paquetes, que se cambia en Paquetes: la busca `vigenciaEnTextos` (decisión 5; el
 * usuario, 2026-12-07). Los números escritos con letra («seis horas») no se reconocen.
 */

export type DocumentoConReglas = 'terminos' | 'privacidad';
export type LugarDeRegla = { documento: DocumentoConReglas; seccion: string; patron: RegExp };
/** Lo que el texto sigue diciendo con otro número. `dice` es el pedazo tal cual: «hasta 6 horas antes». */
export type EnTexto = { documento: DocumentoConReglas; seccion: string; dice: string };

export const REGLAS_EN_TEXTOS: Readonly<Record<string, readonly LugarDeRegla[]>> = {
  cancelarHoras: [
    { documento: 'terminos', seccion: 'Política de Cancelación', patron: /\bhasta\s+(\d+)\s+horas?\s+antes\b/gi },
    { documento: 'terminos', seccion: 'Política de Cancelación', patron: /\bmenos\s+de\s+(\d+)\s+horas?\b/gi },
  ],
  llegaMinutosAntes: [{ documento: 'terminos', seccion: 'Reservaciones', patron: /\bllega\s+(\d+)\s+minutos?\s+antes\b/gi }],
};

type Seccion = LegalDocument['secciones'][number];

/** Lo que se lee de una sección, renglón por renglón: cada párrafo, el título de cada lista y cada punto. */
function renglonesDe(s: Seccion): string[] {
  return s.bloques.flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? [b.titulo, ...b.items] : []));
}

/** Todo lo que se lee de una sección, junto. */
const textoDe = (s: Seccion): string => renglonesDe(s).join('\n');

/** Dónde dicen los textos esta regla con un número distinto de `valor`. Vacío si no la dicen o si ya dicen ese. */
export function enTextos(textos: LegalTexts, clave: string, valor: unknown): EnTexto[] {
  if (typeof valor !== 'number' || !Object.hasOwn(REGLAS_EN_TEXTOS, clave)) return [];
  const out: EnTexto[] = [];
  for (const lugar of REGLAS_EN_TEXTOS[clave]) {
    for (const s of textos[lugar.documento].secciones) {
      for (const m of textoDe(s).matchAll(lugar.patron)) {
        if (Number(m[1]) === valor) continue;
        if (out.some((x) => x.documento === lugar.documento && x.seccion === s.titulo && x.dice === m[0])) continue;
        out.push({ documento: lugar.documento, seccion: s.titulo, dice: m[0] });
      }
    }
  }
  return out;
}

/** Un renglón que habla de la vigencia de los paquetes. */
const DE_VIGENCIA = /\bvigencias?\b/i;
/** «de 30 días», «45 días», «de 30 dias». */
const N_DIAS = /\b(?:de\s+)?(\d+)\s+d[ií]as\b/gi;

/**
 * Dónde dicen los Términos la vigencia `antes` de un paquete que pasa a `despues` (decisión 5; el usuario, 2026-12-07,
 * «8c: Sí»): en cada párrafo, título de lista o punto que habla de «vigencia», los «N días» con N = `antes`. Vacío si
 * no cambió o si no la dicen. No mira el nombre del paquete (el estudio lo puede escribir de otra forma): si otro paquete
 * tiene la misma vigencia, avisa igual, y lo decide quien lo lee.
 */
export function vigenciaEnTextos(textos: LegalTexts, antes: number, despues: number): EnTexto[] {
  if (antes === despues) return [];
  const out: EnTexto[] = [];
  for (const s of textos.terminos.secciones) {
    for (const renglon of renglonesDe(s)) {
      if (!DE_VIGENCIA.test(renglon)) continue;
      for (const m of renglon.matchAll(N_DIAS)) {
        if (Number(m[1]) !== antes) continue;
        if (out.some((x) => x.seccion === s.titulo && x.dice === m[0])) continue;
        out.push({ documento: 'terminos', seccion: s.titulo, dice: m[0] });
      }
    }
  }
  return out;
}
```

- [ ] **Paso 4d: `cambiarPaquete` trae la vigencia que dicen los Términos** (en `src/lib/equipo/paquetes.ts`, de la tarea 1)

Sumar a los imports:

```ts
import { vigenciaEnTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
```

Después de `export type PaquetesGuardados = …`:

```ts
/**
 * Lo que devuelve `cambiarPaquete`: además, si cambió la vigencia, dónde los Términos siguen diciendo la de antes
 * (`vigenciaEnTextos`), para que la hoja avise con un botón a esa sección. El texto no cambia solo.
 */
export type PaqueteCambiado = PaquetesGuardados & { enTextos: EnTexto[] };
```

Y `cambiarPaquete` queda así (lo de dentro de la transacción no cambia; ahora devuelve la vigencia que tenía):

```ts
/**
 * Cambia lo de la hoja y, si viene `orden`, su lugar. Lo ya comprado no cambia. Sin nada distinto, no escribe nada. Si
 * cambió la vigencia, trae dónde los Términos dicen la de antes.
 */
export async function cambiarPaquete(db: Db, e: Equipo, raw: z.input<typeof cambioPaqueteSchema>, now: Date): Promise<PaqueteCambiado> {
  puede(e, 'paquetes.editar');
  const d = parseInput(cambioPaqueteSchema, raw);
  const vigenciaAntes = await inBookingTx(db, async (tx) => {
    // … todo igual que en la tarea 1, desde `await candado(tx);` hasta el `logAudit` …
    return t.validityDays;
  });
  const enTextos = vigenciaAntes !== d.vigenciaDias ? vigenciaEnTextos(await getLegalTexts(db), vigenciaAntes, d.vigenciaDias) : [];
  return { id: d.id, ...(await lectura(db, e, now)), enTextos };
}
```

Los Términos se leen después de guardar y fuera de la transacción: es un aviso, no bloquea nada ni se encima con un guardado de textos.

- [ ] **Paso 4c: `src/lib/equipo/politicas.ts`**

```ts
// src/lib/equipo/politicas.ts
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { bookingRulesSchema, getBookingRules, guardarReglasTx, type BookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { enTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';

/*
 * Ajustes › Políticas (dibujo del bloque 3, p9 y p10; plan de la 2b, rama 2, decisión 4). Las reglas de
 * `bookingRulesSchema` menos `abreDias` (va en el horario). El tipo y los límites salen del esquema; aquí solo el
 * grupo, el título y la unidad. Cada regla trae su marca (el valor que se leyó): dos personas chocan solo si tocan la
 * misma. Recepción lee (`ajustes.ver`); cambiar pide `politicas.editar`.
 */

export const ABRE_DIAS_EN_HORARIO = 'Cuántos días ven las alumnas se cambia en «El horario de siempre».';
const REVISA = 'Revisa los datos.';
const METAS = 'Elige de 1 a 12 metas.';
const UNA_META = 'Cada meta es un número de clases, desde 1.';

export type Unidad = 'minutos' | 'horas' | 'días' | 'clases';
type Definicion = { clave: string; titulo: string; unidad?: Unidad };
type Grupo = { id: string; titulo: string; reglas: readonly Definicion[] };

/**
 * Los grupos, en el orden del dibujo (p9). Una regla que el esquema aún no trae no sale, y un grupo sin reglas
 * tampoco («Para seguimiento» llega con `sinVenirDias` y `nuevaDias`, del plan del Inicio). Una regla nueva del
 * esquema va aquí, en su grupo, con su título (la prueba lo exige).
 */
export const GRUPOS_POLITICAS: readonly Grupo[] = [
  {
    id: 'reservar',
    titulo: 'Reservar',
    reglas: [
      { clave: 'cierraMinutos', titulo: 'Se puede reservar', unidad: 'minutos' },
      { clave: 'llegaMinutosAntes', titulo: 'Le pedimos llegar', unidad: 'minutos' },
    ],
  },
  { id: 'cancelar', titulo: 'Cancelar', reglas: [{ clave: 'cancelarHoras', titulo: 'Cancela sin perder su clase', unidad: 'horas' }] },
  {
    id: 'espera',
    titulo: 'Lista de espera',
    reglas: [
      { clave: 'esperaMinutosOferta', titulo: 'Tiempo para tomar un lugar', unidad: 'minutos' },
      { clave: 'esperaDejaDeOfrecerMinutos', titulo: 'El lugar va por turnos', unidad: 'minutos' },
      { clave: 'esperaSinTurnos', titulo: 'Sin turnos: es de quien lo tome' },
      { clave: 'esperaEnsenaLugar', titulo: 'Enseñarle su lugar en la fila' },
    ],
  },
  {
    id: 'ilimitado',
    titulo: 'Ilimitado',
    reglas: [
      { clave: 'ilimitadoPorDia', titulo: 'Clases por día', unidad: 'clases' },
      { clave: 'ilimitadoTardeGastaDia', titulo: 'Cancelar tarde gasta su día' },
    ],
  },
  { id: 'pausas', titulo: 'Pausas', reglas: [{ clave: 'pausaDiasMax', titulo: 'Días de pausa por paquete', unidad: 'días' }] },
  {
    id: 'avisos',
    titulo: 'Avisos a la alumna',
    reglas: [
      { clave: 'recordatorioHoras', titulo: 'Recordarle su clase', unidad: 'horas' },
      { clave: 'venceAvisoDias', titulo: 'Avisarle que su paquete vence', unidad: 'días' },
      { clave: 'pocasClases', titulo: 'Avisarle que le quedan pocas', unidad: 'clases' },
    ],
  },
  { id: 'camino', titulo: 'Tu camino', reglas: [{ clave: 'metas', titulo: 'Las metas que se festejan' }] },
  {
    id: 'equipo',
    titulo: 'El equipo',
    reglas: [
      { clave: 'listaAbreMinutos', titulo: 'Se puede pasar lista', unidad: 'minutos' },
      { clave: 'saludDiasAtras', titulo: 'Quien da la clase ve lo de salud', unidad: 'días' },
    ],
  },
  {
    id: 'seguimiento',
    titulo: 'Para seguimiento',
    reglas: [
      { clave: 'sinVenirDias', titulo: 'Sin venir', unidad: 'días' },
      { clave: 'nuevaDias', titulo: 'Nuevas', unidad: 'días' },
    ],
  },
];

export type ReglaAjuste =
  | { clave: string; titulo: string; tipo: 'numero'; unidad: Unidad; min: number; max: number; valor: number; marca: string }
  | { clave: string; titulo: string; tipo: 'interruptor'; valor: boolean; marca: string }
  | { clave: string; titulo: string; tipo: 'metas'; valor: number[]; marca: string };
export type LecturaPoliticas = { grupos: { id: string; titulo: string; reglas: ReglaAjuste[] }[]; puedeCambiar: boolean };
export type ReglaCambiada = {
  regla: ReglaAjuste;
  /** Lo que tenía antes (para el «Deshacer» de un interruptor y para la hoja). */
  antes: unknown;
  /** false si se mandó el mismo valor que ya tenía: no se escribió nada. */
  cambio: boolean;
  /** Lo que los textos legales siguen diciendo con otro número (decisión 5): la hoja avisa con un botón a esa sección. */
  enTextos: EnTexto[];
};

type Forma = { tipo: 'numero'; min: number; max: number } | { tipo: 'interruptor' } | { tipo: 'metas' };

const CAMPOS = bookingRulesSchema.shape as unknown as Record<string, z.ZodDefault<z.ZodType>>;
const DEFINICIONES = new Map(GRUPOS_POLITICAS.flatMap((g) => g.reglas.map((d) => [d.clave, d] as const)));

/** El tipo y los límites, del esquema. null: no es una regla de Políticas (o el esquema aún no la trae). */
function formaDe(clave: string): Forma | null {
  if (clave === 'abreDias' || !Object.hasOwn(CAMPOS, clave)) return null;
  if (clave === 'metas') return { tipo: 'metas' };
  const dentro = CAMPOS[clave].unwrap();
  if (dentro instanceof z.ZodNumber) return { tipo: 'numero', min: dentro.minValue ?? 0, max: dentro.maxValue ?? 0 };
  if (dentro instanceof z.ZodBoolean) return { tipo: 'interruptor' };
  return null;
}

const valorEn = (reglas: BookingRules, clave: string): unknown => (reglas as Record<string, unknown>)[clave];

function reglaDe(d: Definicion, f: Forma, reglas: BookingRules): ReglaAjuste {
  const valor = valorEn(reglas, d.clave);
  const marca = marcaDe(valor);
  if (f.tipo === 'numero') return { clave: d.clave, titulo: d.titulo, tipo: 'numero', unidad: d.unidad ?? 'minutos', min: f.min, max: f.max, valor: valor as number, marca };
  if (f.tipo === 'interruptor') return { clave: d.clave, titulo: d.titulo, tipo: 'interruptor', valor: valor as boolean, marca };
  return { clave: d.clave, titulo: d.titulo, tipo: 'metas', valor: valor as number[], marca };
}

function gruposDe(reglas: BookingRules): LecturaPoliticas['grupos'] {
  return GRUPOS_POLITICAS.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    reglas: g.reglas.flatMap((d) => {
      const f = formaDe(d.clave);
      return f ? [reglaDe(d, f, reglas)] : [];
    }),
  })).filter((g) => g.reglas.length > 0);
}

/** Gerencia y Recepción (`ajustes.ver`), o quien las cambia. */
export async function leerPoliticas(db: DbOrTx, e: Equipo): Promise<LecturaPoliticas> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('politicas.editar')) throw new UserFacingError(SIN_PERMISO);
  return { grupos: gruposDe(await getBookingRules(db)), puedeCambiar: e.permissions.has('politicas.editar') };
}

/** El valor que llegó, revisado contra su tipo y sus límites, con el mensaje de la hoja. */
function valorValido(d: Definicion, f: Forma, valor: unknown): number | boolean | number[] {
  if (f.tipo === 'interruptor') {
    if (typeof valor !== 'boolean') throw new UserFacingError(REVISA, 'valor');
    return valor;
  }
  if (f.tipo === 'numero') {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) throw new UserFacingError(REVISA, 'valor');
    if (!Number.isInteger(valor) || valor < f.min || valor > f.max) throw new UserFacingError(`Va de ${f.min} a ${f.max} ${d.unidad ?? 'minutos'}.`, 'valor');
    return valor;
  }
  if (!Array.isArray(valor)) throw new UserFacingError(REVISA, 'valor');
  // De 1 a 12: lo mismo que pide el esquema (`metas`, en rules.ts), con su mensaje.
  if (valor.length < 1 || valor.length > 12) throw new UserFacingError(METAS, 'valor');
  if (!valor.every((m) => typeof m === 'number' && Number.isInteger(m) && m >= 1)) throw new UserFacingError(UNA_META, 'valor');
  return [...new Set(valor as number[])].sort((a, b) => a - b);
}

const SINGULAR: Record<Unidad, string> = { minutos: 'minuto', horas: 'hora', días: 'día', clases: 'clase' };
const cuanto = (n: number, u: Unidad) => `${n} ${n === 1 ? SINGULAR[u] : u}`;

/** La bitácora, en tercera persona: «Cambió «Cancela sin perder su clase»: de 6 a 8 horas». */
function resumen(d: Definicion, f: Forma, antes: unknown, despues: unknown): string {
  if (f.tipo === 'interruptor') return `${despues ? 'Encendió' : 'Apagó'} «${d.titulo}»`;
  if (f.tipo === 'metas') return `Cambió «${d.titulo}»: ${joinEs((despues as number[]).map(String))}`;
  return `Cambió «${d.titulo}»: de ${antes} a ${cuanto(despues as number, d.unidad ?? 'minutos')}`;
}

const cambioReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

/** Cambia una regla. La marca es la de esa regla: otra regla cambiada mientras tanto no choca. */
export async function cambiarRegla(db: Db, e: Equipo, raw: { clave: string; valor: unknown; marca: string }, now: Date): Promise<ReglaCambiada> {
  puede(e, 'politicas.editar');
  const input = parseInput(cambioReglaSchema, raw);
  if (input.clave === 'abreDias') throw new UserFacingError(ABRE_DIAS_EN_HORARIO, 'clave');
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor);
  const r = await inBookingTx(db, async (tx) => {
    const g = await guardarReglasTx(tx, e.id, now, (actuales) => {
      const actual = valorEn(actuales, d.clave);
      if (marcaDe(actual) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales));
      if (marcaDe(actual) === marcaDe(valor)) return null;
      const parte: Record<string, unknown> = { [d.clave]: valor };
      return parte as Partial<BookingRules>;
    });
    if (g.cambio) {
      await logAudit(tx, {
        actorId: e.id, action: 'politica.cambiar', entity: 'politica', entityId: d.clave,
        summary: resumen(d, f, valorEn(g.antes, d.clave), valorEn(g.despues, d.clave)),
      });
    }
    return g;
  });
  const despues = valorEn(r.despues, d.clave);
  return { regla: reglaDe(d, f, r.despues), antes: valorEn(r.antes, d.clave), cambio: r.cambio, enTextos: enTextos(await getLegalTexts(db), d.clave, despues) };
}
```

(`marcaDe`, `CambioMientrasError` y `MIENTRAS_LO_VEIAS` son de la tarea 11 de la rama 1; aquí `new CambioMientrasError(actual)` lleva la regla con su valor y su marca de ahora.)

- [ ] **Paso 5: Correr las pruebas**

Run: `P test tests/legal-reglas-en-textos.test.ts tests/equipo-politicas.test.ts tests/equipo-paquetes.test.ts tests/booking-rules.test.ts`
Expected: PASS. `booking-rules.test.ts` no cambia: `getBookingRules` hace lo mismo y escribe el mismo `console.error`. Los casos de `equipo-paquetes` de la tarea 1 siguen en verde: `cambiarPaquete` solo suma `enTextos` a lo que devuelve.

Si «Para seguimiento» no salió (el plan del Inicio aún no está unido), la prueba pasa con 16 reglas y se avisa al usuario.

- [ ] **Paso 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/rules.ts src/lib/legal/reglas-en-textos.ts src/lib/equipo/politicas.ts src/lib/equipo/paquetes.ts tests/legal-reglas-en-textos.test.ts tests/equipo-politicas.test.ts tests/equipo-paquetes.test.ts
git commit -m "Panel, Ajustes: políticas por grupos con su marca por regla, un solo guardado de las reglas con candado, qué texto legal dice cada regla y la vigencia de un paquete que dicen los Términos"
```

---

### Tarea 2b: Una regla que vale desde una fecha

> **Decisión del usuario (2026-12-08)**, I-2 de `luma\research\revisiones\2b-ejecucion\p2-t2-calidad.md` (decisión 12): cambiar la regla abre «¿Desde cuándo vale?» (hoy o un día). Hasta ese día vale la regla de antes para todas. Al guardar se ofrece avisar a las alumnas en la campana y abrir los Términos para corregirlos. Sin migración.

**Depende de:** la tarea 2 (hecha: `guardarReglasTx`, `cambiarRegla`, `enTextos`). La **parte B** depende además de la tarea 3 (con el bloque 6), que va después de la 1.14.

**Choques con la tarea 3:** la **parte A** no toca ningún archivo de la 3 (`texts.ts`, `fondos.ts`, `textos-pendientes.ts`, `student.ts`, `session.ts`, `action.ts`, `(app)/layout.tsx`, `equipo/textos.ts`, `canales.ts`, `bandeja-vista.ts`, `notices.ts`): corre a la vez que la 3. La **parte B** toca `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts` y `tests/avisos-canales.test.ts`, que también toca la 3 (y antes la 1.14): **va después de la 3**, en fila. `bandeja-vista.ts` no cambia: un tipo que no conoce lleva la campana.

**Sin migración (revisado):** `student_notification.kind` es `text` sin lista ni `check` (`src/db/schema/booking.ts:394`). Un tipo nuevo de aviso no pide migración. El cambio programado va en el mismo JSON de `reglasReservas`.

**No es de aquí:** la ventana «¿Desde cuándo vale?» y la hoja al guardar («Avisar a las alumnas», «Corregir los Términos») las dibuja y construye el plan de las pantallas de Ajustes. Aquí va lo que leen y lo que guardan. Las acciones van en la tarea 7 y los casos con Postgres real en la 9.

**Lo que decide la tarea:**

1. **Qué reglas llevan fecha: solo `cancelarHoras`, y solo al subirla** (`REGLAS_CON_FECHA`). Subirla le quita a una reserva ya hecha tiempo para cancelar sin perder su clase: es dinero. **Bajarla vale ya:** nadie pierde nada, y con fecha la ventana se partiría (una clase podría ser «tarde» de noche y «a tiempo» al día siguiente). Las demás valen al guardar:
   - `cierraMinutos` solo pesa en reservas nuevas;
   - lista de espera, avisos, metas, equipo y seguimiento no tocan paquetes;
   - `llegaMinutosAntes` es una recomendación;
   - `ilimitadoPorDia` no quita lo ya reservado;
   - `ilimitadoTardeGastaDia` no descuenta clases y tiene «Deshacer»;
   - `pausaDiasMax`: una pausa ya aceptada no cambia (duda para el usuario).
2. **Dónde se guarda:** `valeDesde.cancelarHoras = { dia, antes }`, en el mismo `reglasReservas` (`bookingRulesSchema`, con `.default`; zod quita las llaves que no conoce, así que tiene que ir en el esquema). Arriba, `cancelarHoras` trae siempre lo último decidido; `antes` vale hasta las 00:00 de Cancún de `dia`.
   - **Se lee por la fecha, no por un reloj** (`cancelarHorasEn`): nada corre a medianoche y el cambio es exacto a las 00:00.
   - `guardarReglasTx` quita el que ya llegó (`dia <= hoy`) al leer; sin cambiar su firma.
   - **Uno solo que venga por regla:** otro cambio lo reemplaza, y `antes` es siempre lo que vale en ese momento. Mandar el valor de hoy sin día lo quita («Quitar el cambio»).
   - El día va de hoy a hoy + 90 (`DESDE_MAX_DIAS`).
3. **Quién la lee:** todo lo que decide usa la regla del momento de cancelar o cambiar:
   - `cancelKind` (con él, la ficha del panel y la reserva desde el panel);
   - el mensaje de `CancelChangedError` y el «ya no se puede cambiar» de mover y de cambiar de clase;
   - en Mis clases, `cambiaHasta` (`limiteSinCosto`) y `puede`;
   - la nota de cada clase (Elegir lugar y la reserva hecha) dice las horas de su límite (`cancelarHorasDeLaClase`).
   - **Las notas generales dicen lo nuevo desde que se guarda:** «Cambia o cancela sin costo…» de Mis clases, Paquetes, Precios y Escríbenos. Le dicen menos tiempo del que tiene, nunca más, y el aviso explica el antes y el después. Los textos de «tarde» de Mis clases («Faltan menos de N horas») usan ese número también: siguen siendo ciertos, porque si es tarde con las de antes también faltan menos de las nuevas. No cambian de forma (`MisClases.reglas` sigue igual).
4. **Qué lee la ventana** (`vistaPreviaRegla`): cuántas reservas de pie pierden tiempo y de cuántas alumnas, a cuántas les llegaría el aviso y entre qué días se elige.
   - Pierde tiempo la reserva cuyo límite con las horas de hoy cae desde que vale el cambio: la clase empieza desde `cambio + horas de hoy` (hoy: desde ya; otro día: desde sus 00:00).
   - No cuentan la clase cancelada ni la que el estudio movió después de que reservó.
   - Bajar: 0 y 0.
5. **El aviso** (parte B): `regla_cambia`, solo en la campana (sin correo ni push), ya entregado. Va a las alumnas que usan la app (activas y con Términos y Privacidad aceptados; la regla vale para toda cancelación que venga). Una vez por versión de las reglas, y solo si Gerencia lo pide al guardar. Con fecha: «Cambia cuándo puedes cancelar sin costo» y «Desde el 12 dic, cancelas sin costo hasta 24 horas antes de tu clase. Antes de esa fecha, sigue siendo hasta 6 horas antes.». Si vale ya: «Cambió cuándo puedes cancelar sin costo» y «Ahora cancelas sin costo hasta 24 horas antes de tu clase.». Liga a Mis clases.
6. **Abrir los Términos:** no hace falta nada nuevo. `ReglaCambiada.enTextos` ya trae `{ documento, seccion, dice }` contra lo último decidido; la pantalla abre Ajustes › Textos en ese documento y esa sección. Suma `aviso` para el botón «Avisar a las alumnas»: `{ tipo: 'cambia' | 'yaNoCambia'; alumnas } | null`, qué aviso sale y a cuántas; null, no se ofrece (revisión de la parte B: un «Quitar el cambio» solo se avisa si ya se les había avisado que venía).
7. **A cuántas se les pedirá aceptar** un cambio de fondo de Términos o Privacidad: `cuantasAceptaran` en su propio archivo (`alcance.ts`). No toca la tarea 3: es la misma cuenta de quien tiene `terms_accepted_at` y entra (activa).

**Files (parte A):**
- Modify: `src/lib/booking/rules.ts` (`valeDesde` en el esquema; `guardarReglasTx` quita el cambio que ya llegó)
- Modify: `src/lib/booking/decide.ts` (`cancelarHorasEn`, `limiteSinCosto`, `cancelarHorasDeLaClase`; `cancelKind` usa la del momento)
- Modify: `src/lib/booking/cancel.ts:99`, `src/lib/booking/move.ts:79`, `src/lib/alumna/cambiar-clase.ts:52` (el mensaje dice las horas del momento)
- Modify: `src/lib/alumna/mis-clases.ts:14,146` (`cambiaHasta`)
- Modify: `src/lib/alumna/clase.ts:314-315`, `src/lib/alumna/hecha.ts:65` (la nota de la clase)
- Modify: `src/lib/equipo/politicas.ts` (`leerPoliticas` con `now`; `cambiarRegla` con `desde`; `vistaPreviaRegla`)
- Create: `src/lib/equipo/alcance.ts` (`usanLaApp`, `cuantasUsanLaApp`, `cuantasAceptaran`)
- Test: `tests/booking-regla-fecha.test.ts` (nuevo), `tests/equipo-politicas-fecha.test.ts` (nuevo), `tests/equipo-alcance.test.ts` (nuevo)
- Modify: `tests/booking-rules.test.ts` (las de arranque traen `valeDesde: {}`), `tests/equipo-politicas.test.ts` (`now` al leer; `desde` al subir)

**Files (parte B, después de la tarea 3):**
- Modify: `src/lib/booking/notices.ts` (`regla_cambia`; `notices.cancelarCambia`)
- Modify: `src/lib/avisos/canales.ts` (su renglón)
- Modify: `src/lib/equipo/politicas.ts` (`avisarCambioRegla`)
- Test: `tests/equipo-politicas-aviso.test.ts` (nuevo); Modify: `tests/avisos-canales.test.ts`

#### Parte A: la regla con fecha, quién la lee y la ventana

- [ ] **Paso 1: Las pruebas que fallan**

```ts
// tests/booking-regla-fecha.test.ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, setting } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadHecha } from '@/lib/alumna/hecha';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf, inBookingTx } from '@/lib/booking/core';
import { cancelKind, cancelarHorasDeLaClase, cancelarHorasEn, limiteSinCosto } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema, getBookingRules, guardarReglasTx, type BookingRules } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Una regla que vale desde una fecha (tarea 2b de venta): «Cancela sin perder su clase» sube de 6 a 24 horas desde el
 * jueves 26 de noviembre de 2026. Antes de ese día valen 6 para todas; desde sus 00:00 de Cancún, 24.
 */
const DIA = '2026-11-26';
const CAMBIO = at(DIA, '00:00');
const R: BookingRules = { ...structuredClone(DEFAULT_BOOKING_RULES), cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } };
const NOW = at('2026-11-23', '10:00');

describe('la regla de cada momento', () => {
  it('antes del día valen las de antes; desde sus 00:00, las nuevas; sin cambio, la de siempre', () => {
    expect(cancelarHorasEn(R, at('2026-11-25', '23:59'))).toBe(6);
    expect(cancelarHorasEn(R, new Date(CAMBIO.getTime() - 1))).toBe(6);
    expect(cancelarHorasEn(R, CAMBIO)).toBe(24);
    expect(cancelarHorasEn(R, at('2026-12-01', '10:00'))).toBe(24);
    expect(cancelarHorasEn(DEFAULT_BOOKING_RULES, NOW)).toBe(6);
  });

  it('cancelKind usa la del momento de cancelar, también en el borde de la medianoche', () => {
    // Jueves 26 a las 10:00: con las de antes, a tiempo hasta las 04:00 del 26; con las nuevas, solo hasta el 25 a las 10:00.
    const clase = at(DIA, '10:00');
    expect(cancelKind(clase, at('2026-11-25', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(clase, new Date(CAMBIO.getTime() - 1), R)).toBe('a_tiempo');
    expect(cancelKind(clase, CAMBIO, R)).toBe('tarde');
    // Miércoles 25 a las 18:00: todo su tiempo cae antes del cambio.
    expect(cancelKind(at('2026-11-25', '18:00'), at('2026-11-25', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(at('2026-11-25', '18:00'), at('2026-11-25', '12:01'), R)).toBe('tarde');
    // Sábado 28 a las 18:00: con las nuevas.
    expect(cancelKind(at('2026-11-28', '18:00'), at('2026-11-27', '18:00'), R)).toBe('a_tiempo');
    expect(cancelKind(at('2026-11-28', '18:00'), at('2026-11-27', '18:01'), R)).toBe('tarde');
    // Movida después de que reservó: a tiempo hasta que empieza.
    expect(cancelKind(clase, CAMBIO, R, true)).toBe('a_tiempo');
  });

  it('el límite sin costo es el último instante a tiempo; la nota dice las horas de su límite', () => {
    expect(limiteSinCosto(at('2026-11-25', '18:00'), R)).toEqual(at('2026-11-25', '12:00'));
    expect(limiteSinCosto(at('2026-11-28', '18:00'), R)).toEqual(at('2026-11-27', '18:00'));
    expect(limiteSinCosto(at(DIA, '10:00'), R)).toEqual(new Date(CAMBIO.getTime() - 1));
    expect(limiteSinCosto(at('2026-11-25', '18:00'), DEFAULT_BOOKING_RULES)).toEqual(at('2026-11-25', '12:00'));
    // Para cualquier clase: en su límite, a tiempo; un milisegundo después, tarde.
    for (const c of [at('2026-11-25', '18:00'), at(DIA, '03:00'), at(DIA, '10:00'), at('2026-11-27', '00:00'), at('2026-11-27', '05:59'), at('2026-11-28', '18:00')]) {
      const l = limiteSinCosto(c, R);
      expect(cancelKind(c, l, R)).toBe('a_tiempo');
      expect(cancelKind(c, new Date(l.getTime() + 1), R)).toBe('tarde');
    }
    expect(cancelarHorasDeLaClase(at('2026-11-25', '18:00'), R)).toBe(6);
    // En el borde dice las nuevas: menos tiempo del que tiene, nunca más.
    expect(cancelarHorasDeLaClase(at(DIA, '10:00'), R)).toBe(24);
    expect(cancelarHorasDeLaClase(at('2026-11-28', '18:00'), R)).toBe(24);
    expect(cancelarHorasDeLaClase(at('2026-11-28', '18:00'), DEFAULT_BOOKING_RULES)).toBe(6);
  });
});

describe('dónde se guarda', () => {
  it('en el mismo ajuste, vacío de arranque; un día que no existe o unas horas fuera de rango no pasan', () => {
    expect(DEFAULT_BOOKING_RULES.valeDesde).toEqual({});
    expect(bookingRulesSchema.parse({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } }).valeDesde).toEqual({ cancelarHoras: { dia: DIA, antes: 6 } });
    expect(bookingRulesSchema.safeParse({ valeDesde: { cancelarHoras: { dia: '2026-02-30', antes: 6 } } }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ valeDesde: { cancelarHoras: { dia: DIA, antes: 73 } } }).success).toBe(false);
  });

  it('al guardar otra regla, el cambio que ya llegó se quita y el que viene se queda', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: R });
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, at('2026-11-25', '23:00'), () => ({ pocasClases: 3 })));
    expect((await getBookingRules(db)).valeDesde).toEqual({ cancelarHoras: { dia: DIA, antes: 6 } });
    const r = await inBookingTx(db, (tx) => guardarReglasTx(tx, null, CAMBIO, () => ({ pocasClases: 4 })));
    expect(r.antes.valeDesde).toEqual({});
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 24, pocasClases: 4, valeDesde: {} });
  });
});

describe('lo que cobra cancelar y lo que lee la alumna', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;
  const reservar = async (date: string, time: string) => {
    const cls = await makeClass(db, studio, date, time);
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    return { cls, bookingId };
  };
  const estado = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;
  const cancelar = (bookingId: string, expected: 'a_tiempo' | 'tarde', now: Date) => cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId, expected }, now);

  beforeEach(async () => {
    db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: R });
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('en el último instante antes del cambio, a tiempo; a las 00:00 ya es tarde y, si la pantalla decía a tiempo, avisa sin cancelar', async () => {
    const a = await reservar(DIA, '10:00');
    const b = await reservar(DIA, '11:00');
    expect(await cancelar(a.bookingId, 'a_tiempo', new Date(CAMBIO.getTime() - 1))).toEqual({ kind: 'a_tiempo' });
    expect(await estado(a.bookingId)).toBe('cancelada');
    await expect(cancelar(b.bookingId, 'a_tiempo', CAMBIO)).rejects.toThrow('Ya faltan menos de 24 horas para tu clase, así que si la cancelas sí se usa de tu paquete.');
    expect(await estado(b.bookingId)).toBe('reservada');
    expect(await cancelar(b.bookingId, 'tarde', CAMBIO)).toEqual({ kind: 'tarde' });
    expect(await estado(b.bookingId)).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('antes del cambio, los mensajes dicen las horas de ese momento (6), no las que vienen', async () => {
    const c = await reservar('2026-11-25', '18:00');
    const otra = await makeClass(db, studio, '2026-11-28', '18:00');
    const cuando = at('2026-11-25', '13:00');
    await expect(cancelar(c.bookingId, 'a_tiempo', cuando)).rejects.toThrow('Ya faltan menos de 6 horas para tu clase, así que si la cancelas sí se usa de tu paquete.');
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: c.bookingId, toClassId: otra }, cuando)).rejects.toThrow(
      'Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.',
    );
    expect((await loadCambio(db, sofia, c.bookingId, cuando))?.cerrado).toBe('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.');
  });

  it('Mis clases dice hasta cuándo con la regla de cada momento; la nota de cada clase, las horas de su límite', async () => {
    const antes = await reservar('2026-11-25', '18:00');
    const borde = await reservar(DIA, '10:00');
    const despues = await reservar('2026-11-28', '18:00');
    const mis = await loadMisClases(db, sofia, NOW);
    const hasta = (cls: string) => mis.proximas.find((p) => p.classId === cls)?.cambiaHasta;
    expect(hasta(antes.cls)).toEqual(at('2026-11-25', '12:00'));
    expect(hasta(borde.cls)).toEqual(new Date(CAMBIO.getTime() - 1));
    expect(hasta(despues.cls)).toEqual(at('2026-11-27', '18:00'));
    // La nota general dice lo nuevo: menos tiempo del que tiene hoy, nunca más.
    expect(mis.reglas.cancelarHoras).toBe(24);
    expect((await loadClase(db, antes.cls, sofia, NOW))?.nota).toContain('Cancela sin costo hasta 6 horas antes.');
    expect((await loadClase(db, despues.cls, sofia, NOW))?.nota).toContain('Cancela sin costo hasta 24 horas antes.');
    expect((await loadHecha(db, antes.cls, sofia, NOW))?.notas).toContain('Cancela sin costo hasta 6 horas antes.');
    expect((await loadHecha(db, despues.cls, sofia, NOW))?.notas).toContain('Cancela sin costo hasta 24 horas antes.');
  });
});
```

```ts
// tests/equipo-politicas-fecha.test.ts
import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, setting, student } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, getBookingRules } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as politicas from '@/lib/equipo/politicas';
import { BAJAR_VALE_HOY, FALTA_DESDE, type LecturaPoliticas, type ReglaAjuste } from '@/lib/equipo/politicas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna (la misma red de `equipo-politicas.test.ts`). */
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
const leerPoliticas = red(politicas.leerPoliticas);
const cambiarRegla = red(politicas.cambiarRegla);
const vistaPreviaRegla = red(politicas.vistaPreviaRegla);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

type Numero = Extract<ReglaAjuste, { tipo: 'numero' }>;
let db: Db;
let g: Equipo;
// Martes 8 de diciembre de 2026, 10:00 de Cancún. El cambio, desde el sábado 12.
const NOW = at('2026-12-08', '10:00');
const HOY = '2026-12-08';
const DIA = '2026-12-12';
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

const cancelar = (l: LecturaPoliticas) => l.grupos.flatMap((x) => x.reglas).find((r) => r.clave === 'cancelarHoras') as Numero;
const leer = async (now = NOW) => cancelar(await leerPoliticas(db, g, now));
const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'politica')).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);
const version = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0].version;

describe('subir «Cancela sin perder su clase» desde una fecha', () => {
  it('queda programada: hasta ese día vale lo de hoy; la lectura trae lo que viene; la bitácora dice desde cuándo', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, aviso: { tipo: 'cambia', alumnas: 0 }, regla: { valor: 6, conFecha: true, programado: { valor: 24, desde: DIA } } });
    expect(r.enTextos.map((t) => t.dice)).toEqual(['hasta 6 horas antes', 'menos de 6 horas']);
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
    expect(await leer()).toMatchObject({ valor: 6, programado: { valor: 24, desde: DIA } });
    // El día del cambio ya vale, sin que nada corra a medianoche.
    expect(await leer(at(DIA, '00:00'))).toMatchObject({ valor: 24, programado: null });
    expect(await bitacora()).toEqual(['Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 12 dic']);
  });

  it('las demás reglas no llevan fecha: valen al guardar', async () => {
    const l = await leerPoliticas(db, g, NOW);
    const numeros = l.grupos.flatMap((x) => x.reglas).filter((r): r is Numero => r.tipo === 'numero');
    expect(numeros.filter((r) => r.conFecha).map((r) => r.clave)).toEqual(['cancelarHoras']);
    expect(numeros.every((r) => r.programado === null)).toBe(true);
    const pausa = numeros.find((r) => r.clave === 'pausaDiasMax')!;
    await expect(cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca, desde: DIA }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'desde' });
    expect(await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca }, NOW)).toMatchObject({ cambio: true, aviso: null });
  });

  it('desde hoy vale ya; sin día, o con un día fuera de rango, no se guarda', async () => {
    const m = (await leer()).marca;
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m }, NOW)).rejects.toMatchObject({ message: FALTA_DESDE, field: 'desde' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2026-12-07' }, NOW)).rejects.toMatchObject({ message: 'Elige un día de hoy al 8 mar.', field: 'desde' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2027-03-09' }, NOW)).rejects.toThrow('Elige un día de hoy al 8 mar.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2026-02-30' }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'desde' });
    expect((await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2027-03-08' }, NOW)).regla).toMatchObject({ programado: { desde: '2027-03-08' } });
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: HOY }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, regla: { valor: 24, programado: null } });
    expect((await getBookingRules(db)).valeDesde).toEqual({});
  });

  it('bajarla vale ya y quita lo que venía; con un día que no es hoy, no', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const m = (await leer()).marca;
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: m, desde: DIA }, NOW)).rejects.toMatchObject({ message: BAJAR_VALE_HOY, field: 'desde' });
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: m }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, aviso: { tipo: 'cambia', alumnas: 0 }, regla: { valor: 4, programado: null } });
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 4, valeDesde: {} });
  });

  it('«Quitar el cambio» es mandar lo de hoy sin día; mandar lo mismo que ya viene no escribe', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const v = await version();
    // Lo mismo que ya viene, aunque con una marca vieja: ya está así.
    expect(await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: 'vieja', desde: DIA }, NOW)).toMatchObject({ cambio: false, aviso: null });
    expect(await version()).toBe(v);
    // Otro día lo reemplaza; luego se quita.
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: '2026-12-15' }, NOW);
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: (await leer()).marca }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, regla: { valor: 6, programado: null }, enTextos: [] });
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 6, valeDesde: {} });
    expect(await bitacora()).toEqual([
      'Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 12 dic',
      'Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 15 dic',
      'Quitó el cambio de «Cancela sin perder su clase» del 15 dic: sigue en 6 horas',
    ]);
  });

  it('la marca: quien vio la regla antes de que se programara choca y recibe lo de ahora, antes que «Elige desde cuándo vale.»', async () => {
    const vio = (await leer()).marca;
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: DIA }, NOW);
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 12, marca: vio, desde: '2026-12-10' }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: 'cancelarHoras', valor: 6, programado: { valor: 24, desde: DIA } },
    });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 12, marca: vio }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    // Quitar el cambio con la marca de antes también choca: no es lo que hay.
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: vio }, NOW)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('Recepción lee lo que viene; no ve la vista previa', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const r = await makeEquipo(db, 'recepcion');
    expect(cancelar(await leerPoliticas(db, r, NOW))).toMatchObject({ valor: 6, programado: { valor: 24, desde: DIA } });
    await expect(vistaPreviaRegla(db, r, { clave: 'cancelarHoras', valor: 24, desde: DIA }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('la vista previa de «¿Desde cuándo vale?»', () => {
  it('cuenta las reservas de pie que pierden tiempo y de cuántas alumnas; bajar no le quita a nadie', async () => {
    const studio = await makeStudio(db);
    const alumnaCon = async (nombre: string, usaLaApp: boolean) => {
      const id = await makeStudent(db, nombre);
      if (usaLaApp) await db.update(student).set({ termsAcceptedAt: NOW }).where(eq(student.id, id));
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      return id;
    };
    const ana = await alumnaCon('Ana', true);
    const bea = await alumnaCon('Bea', true);
    const cami = await alumnaCon('Cami', false);
    const seis = await makeClass(db, studio, DIA, '06:00'); // su límite con 6 horas cae justo a las 00:00 del cambio: pierde
    const cinco = await makeClass(db, studio, DIA, '05:00'); // el suyo, el 11 a las 23:00: no pierde
    const antes = await makeClass(db, studio, '2026-12-10', '18:00'); // antes del cambio
    const despues = await makeClass(db, studio, '2026-12-13', '09:00');
    const movida = await makeClass(db, studio, '2026-12-13', '08:00'); // el estudio la mueve después: sin costo hasta que empieza
    for (const [id, cls] of [[ana, seis], [bea, seis], [ana, despues], [cami, cinco], [bea, antes], [bea, movida]]) {
      await book(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    await db.update(classSession).set({ movedAt: at(HOY, '11:00') }).where(eq(classSession.id, movida));
    const vista = (valor: number, desde?: string) => vistaPreviaRegla(db, g, { clave: 'cancelarHoras', valor, ...(desde ? { desde } : {}) }, NOW);
    expect(await vista(24, DIA)).toEqual({ reservas: 3, alumnas: 2, avisarA: 2, desdeMin: HOY, desdeMax: '2027-03-08' });
    // Desde hoy vale ya: todas las que empiezan desde las 16:00 de hoy.
    expect(await vista(24)).toMatchObject({ reservas: 5, alumnas: 3 });
    expect(await vista(4, DIA)).toMatchObject({ reservas: 0, alumnas: 0, avisarA: 2 });
    await expect(vista(24, '2027-03-09')).rejects.toThrow('Elige un día de hoy al 8 mar.');
    await expect(vistaPreviaRegla(db, g, { clave: 'pausaDiasMax', valor: 20 }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'clave' });
  });
});
```

```ts
// tests/equipo-alcance.test.ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { student } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { cuantasAceptaran, cuantasUsanLaApp } from '@/lib/equipo/alcance';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

describe('a cuántas alumnas les llega lo que cambia', () => {
  it('las activas que ya aceptaron Términos y Privacidad; la hoja de textos la lee quien los guarda', async () => {
    const db = await createTestDb();
    const acepto = async (nombre: string, active = true) => {
      const id = await makeStudent(db, nombre);
      await db.update(student).set({ termsAcceptedAt: at('2026-12-01', '10:00'), active }).where(eq(student.id, id));
    };
    await acepto('Ana');
    await acepto('Bea');
    await acepto('Cami', false); // desactivada: no entra
    await makeStudent(db, 'Dani'); // aún no acepta: se los pide «¿Cómo te llamas?»
    expect(await cuantasUsanLaApp(db)).toBe(2);
    expect(await cuantasAceptaran(db, await makeEquipo(db, 'duena'))).toEqual({ alumnas: 2 });
    await expect(cuantasAceptaran(db, await makeEquipo(db, 'recepcion'))).rejects.toThrow(SIN_PERMISO);
  });
});
```

Y en las pruebas que ya están:
- `tests/booking-rules.test.ts`, en el `toEqual` de las de arranque (renglón 10), después de `nuevaDias: 30,`: `valeDesde: {},`.
- `tests/equipo-politicas.test.ts`:
  - `leerPoliticas` pide `now`: `sed -i -E "s/leerPoliticas\(db, (g|await makeEquipo\(db, '[a-z]+'\))\)/leerPoliticas(db, \1, NOW)/g" tests/equipo-politicas.test.ts` (son 6; `grep -c "leerPoliticas(db, .*NOW)" tests/equipo-politicas.test.ts` da 6);
  - renglón 55: `.filter((k) => k !== 'abreDias' && k !== 'valeDesde')` (`valeDesde` no es una regla);
  - renglones 74 y 123: suben `cancelarHoras` de 6 a 8, así que llevan `desde: '2026-12-08'` (hoy: vale ya). La bitácora sigue diciendo «de 6 a 8 horas». El caso del renglón 124 (10 con la marca vieja) sigue chocando: la marca se revisa antes que el día.

- [ ] **Paso 2: Correrlas para ver que fallan**

Run: `P test tests/booking-regla-fecha.test.ts tests/equipo-politicas-fecha.test.ts tests/equipo-alcance.test.ts tests/booking-rules.test.ts tests/equipo-politicas.test.ts`
Expected: FAIL. `cancelarHorasEn`, `limiteSinCosto`, `cancelarHorasDeLaClase`, `vistaPreviaRegla`, `FALTA_DESDE` y `@/lib/equipo/alcance` no existen; las de arranque no traen `valeDesde`.

- [ ] **Paso 3: `src/lib/booking/rules.ts`**

Import nuevo (`time.ts` no importa nada de reservas: no hay ciclo):

```ts
import { isRealDate, studioDate } from './time';
```

En `bookingRulesSchema`, después de `nuevaDias`:

```ts
  /**
   * Un cambio de regla que vale desde un día (tarea 2b de venta; decisión del usuario del 2026-12-08). Hoy solo
   * «Cancela sin perder su clase»: `cancelarHoras` ya trae las horas nuevas, y aquí quedan las de antes (`antes`) y el
   * día de Cancún desde cuyas 00:00 valen las nuevas (`dia`). Antes de ese día valen las de antes, para todas. Se lee
   * por la fecha (`cancelarHorasEn`, decide.ts): nada corre a medianoche. `guardarReglasTx` quita el que ya llegó.
   */
  valeDesde: z
    .object({ cancelarHoras: z.object({ dia: z.string().refine(isRealDate), antes: z.number().int().min(0).max(72) }).optional() })
    .default(() => ({})),
```

Antes de `guardarReglasTx`:

```ts
/**
 * Lo guardado sin el cambio programado que ya llegó (su día es hoy o ya pasó): desde ese día, la regla de arriba es la
 * que vale para todas. Solo en memoria; se escribe con el siguiente cambio (sin cambio no se escribe nada).
 */
function sinLoQueYaVale(reglas: BookingRules, hoy: string): BookingRules {
  const c = reglas.valeDesde.cancelarHoras;
  if (!c || c.dia > hoy) return reglas;
  const valeDesde = { ...reglas.valeDesde };
  delete valeDesde.cancelarHoras;
  return { ...reglas, valeDesde };
}
```

y en `guardarReglasTx`, `const antes = reglasDe(row.value);` queda:

```ts
  const antes = sinLoQueYaVale(reglasDe(row.value), studioDate(now));
```

Al final de su comentario: «Un cambio programado que ya llegó se quita (`sinLoQueYaVale`).». La firma no cambia. `reglasDe` no cambia: un `valeDesde` roto toma `{}` (vale lo nuevo: menos tiempo, nunca más).

- [ ] **Paso 4: `src/lib/booking/decide.ts`**

El import de `./time` suma `studioInstant`:

```ts
import { addDays, daysBetween, studioDate, studioInstant } from './time';
```

Justo antes de `export type CancelKind`:

```ts
type ConFecha = Pick<BookingRules, 'cancelarHoras' | 'valeDesde'>;

/**
 * Las horas de «cancela sin perder su clase» que valen en un momento (tarea 2b de venta). Con un cambio programado
 * (`valeDesde.cancelarHoras`), antes de su día valen las de antes; desde las 00:00 de Cancún de ese día, las nuevas.
 */
export function cancelarHorasEn(rules: ConFecha, momento: Date): number {
  const c = rules.valeDesde.cancelarHoras;
  return c && studioDate(momento) < c.dia ? c.antes : rules.cancelarHoras;
}

/**
 * Hasta qué instante (incluido) cancelar regresa la clase, con la regla de cada momento (lo mismo que `cancelKind`).
 * Sin cambio programado, N horas antes. Con uno: si el límite con las horas nuevas cae desde el día del cambio, ese; si
 * no, el de las horas de antes, y nunca después de las 23:59:59.999 del día anterior (a las 00:00 valen las nuevas y
 * con ellas ya es tarde).
 */
export function limiteSinCosto(startsAt: Date, rules: ConFecha): Date {
  const nueva = startsAt.getTime() - rules.cancelarHoras * HOUR;
  const c = rules.valeDesde.cancelarHoras;
  if (!c) return new Date(nueva);
  const cambio = studioInstant(c.dia, '00:00').getTime();
  if (nueva >= cambio) return new Date(nueva);
  return new Date(Math.min(startsAt.getTime() - c.antes * HOUR, cambio - 1));
}

/**
 * Las horas que dice la nota de una clase («Cancela sin costo hasta N horas antes»): las de antes si su límite con
 * ellas cae antes del cambio; si no, las nuevas. En el borde (una clase de la mañana del día del cambio) dice las
 * nuevas: menos tiempo del que tiene, nunca más.
 */
export function cancelarHorasDeLaClase(startsAt: Date, rules: ConFecha): number {
  const c = rules.valeDesde.cancelarHoras;
  if (!c) return rules.cancelarHoras;
  return startsAt.getTime() - c.antes * HOUR < studioInstant(c.dia, '00:00').getTime() ? c.antes : rules.cancelarHoras;
}
```

`cancelKind` queda:

```ts
/**
 * Regla 4: a tiempo hasta N horas antes (incluida esa hora exacta); después, tarde. N es la que vale en `now`
 * (`cancelarHorasEn`: un cambio programado vale desde las 00:00 de su día). Si el estudio movió la clase después de que
 * reservó, siempre a tiempo hasta que empieza (2026-11-25, «mover una clase»).
 */
export function cancelKind(startsAt: Date, now: Date, rules: ConFecha, movidaDespues = false): CancelKind {
  const left = startsAt.getTime() - now.getTime();
  if (left <= 0) return 'ya_empezo';
  if (movidaDespues) return 'a_tiempo';
  return left >= cancelarHorasEn(rules, now) * HOUR ? 'a_tiempo' : 'tarde';
}
```

Todas las llamadas a `cancelKind` (`cancel.ts`, `move.ts`, `cambiar-clase.ts`, `mis-clases.ts`, `ficha.ts`; en la rama 1 también `equipo/alumna-clase.ts`) le pasan las reglas enteras de `getBookingRules`: compilan sin cambio, y la ficha y la reserva desde el panel quedan con la regla del momento. `tests/booking-decide.test.ts` usa `DEFAULT_BOOKING_RULES`, que ya trae `valeDesde`.

- [ ] **Paso 5: Los que leen la regla**

- `src/lib/booking/cancel.ts`: el import de `./decide` suma `cancelarHorasEn`, y el renglón 99 queda:

```ts
  if (expected === 'a_tiempo' && kind === 'tarde') throw new CancelChangedError(cancelarHorasEn(rules, now));
```

- `src/lib/booking/move.ts`: el import de `./decide` suma `cancelarHorasEn`, y el renglón 79 queda:

```ts
        throw new UserFacingError(`${faltanMenos(cancelarHorasEn(rules, now))} para tu clase, así que ya no se puede cambiar.`);
```

- `src/lib/alumna/cambiar-clase.ts`: el import de `@/lib/booking/decide` suma `cancelarHorasEn`, y el renglón 52 queda:

```ts
    const cerrado = kind === 'ya_empezo' ? 'Esta clase ya empezó.' : `${faltanMenos(cancelarHorasEn(rules, now))} para tu clase, así que ya no se puede cambiar.`;
```

- `src/lib/alumna/mis-clases.ts`: el import de `@/lib/booking/decide` suma `limiteSinCosto`; se borra `const HOUR = 3_600_000;` (renglón 14; solo lo usaba `cambiaHasta`), y `cambiaHasta` queda:

```ts
      cambiaHasta: movida ? r.startsAt : limiteSinCosto(r.startsAt, rules),
```

  `reglas` (renglón 206) no cambia: la nota general dice lo último decidido (decisión 12).

- `src/lib/alumna/clase.ts`: el import de `@/lib/booking/decide` suma `cancelarHorasDeLaClase`. Antes del `return {` que arma la clase (renglón 300):

```ts
  // La nota de esta clase dice las horas que valen el día que se le acaba el tiempo (tarea 2b de venta).
  const reglasDeLaClase = { ...rules, cancelarHoras: cancelarHorasDeLaClase(cls.startsAt, rules) };
```

  y los renglones 314 y 315 quedan:

```ts
    nota: notaClase(reglasDeLaClase),
    notaLineas: (({ llega, cancela }) => [llega, cancela] as [string, string])(notaPartes(reglasDeLaClase)),
```

- `src/lib/alumna/hecha.ts`: import `import { cancelarHorasDeLaClase } from '@/lib/booking/decide';`, y el renglón 65 queda:

```ts
  const { llega, cancela } = notaPartes({ ...rules, cancelarHoras: cancelarHorasDeLaClase(row.startsAt, rules) });
```

- [ ] **Paso 6: `src/lib/equipo/alcance.ts`**

```ts
import { count, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { puede, type Equipo } from './acceso';

/**
 * Las alumnas que usan la app: activas y con Términos y Privacidad aceptados (ya pasaron «¿Cómo te llamas?»). Les llega
 * el aviso de una regla que cambia (tarea 2b) y son las que vuelven a aceptar un cambio de fondo de Términos o
 * Privacidad (bloque 6: `textosPendientes` pide `terms_accepted_at`, y una cuenta desactivada no entra).
 */
export const usanLaApp = sql`${student.active} and ${student.termsAcceptedAt} is not null`;

/** Cuántas usan la app. */
export async function cuantasUsanLaApp(db: DbOrTx): Promise<number> {
  const [r] = await db.select({ n: count() }).from(student).where(usanLaApp);
  return r.n;
}

/**
 * La hoja de «Es un cambio de fondo» de Términos o Privacidad (Ajustes › Textos): «Se les pedirá aceptarlo a N
 * alumnas.». La lee quien guarda los textos. Es solo una cuenta: no toca los textos (tarea 3).
 */
export async function cuantasAceptaran(db: DbOrTx, e: Equipo): Promise<{ alumnas: number }> {
  puede(e, 'textos.editar');
  return { alumnas: await cuantasUsanLaApp(db) };
}
```

- [ ] **Paso 7: `src/lib/equipo/politicas.ts`**

Lo que no se nombra aquí no cambia (`GRUPOS_POLITICAS`, `Unidad`, `Definicion`, `Grupo`, `Forma`, `CAMPOS`, `DEFINICIONES`, `formaDe`, `valorEn`, `valorValido`, `SINGULAR`, `cuanto`, `resumen`). `formaDe('valeDesde')` ya da null (no es número ni interruptor), así que no sale en ningún grupo ni se cambia por aquí.

Los imports quedan:

```ts
import { and, eq, gt, gte, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { META_MAX, bookingRulesSchema, getBookingRules, guardarReglasTx, type BookingRules } from '@/lib/booking/rules';
import { addDays, dayMonth, isRealDate, studioDate, studioInstant } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { enTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';
import { cuantasUsanLaApp } from './alcance';
```

El comentario de arriba suma al final: «Subir «Cancela sin perder su clase» pide desde cuándo vale (decisión 12, tarea 2b): hasta ese día vale la de antes para todas. `valeDesde` no es una regla: guarda ese cambio.».

Los tipos, desde `export type ReglaAjuste` hasta el final de `ReglaCambiada`, quedan:

```ts
/** Un cambio que todavía no llega: las horas nuevas y el día de Cancún desde cuyas 00:00 valen. */
export type Programado = { valor: number; desde: string };
export type ReglaAjuste =
  | {
      clave: string;
      titulo: string;
      tipo: 'numero';
      unidad: Unidad;
      min: number;
      max: number;
      /** Lo que vale hoy. */
      valor: number;
      marca: string;
      /** Subirla pide «¿Desde cuándo vale?» (`REGLAS_CON_FECHA`). */
      conFecha: boolean;
      /** El cambio que viene, si hay uno. */
      programado: Programado | null;
    }
  | { clave: string; titulo: string; tipo: 'interruptor'; valor: boolean; marca: string }
  | { clave: string; titulo: string; tipo: 'metas'; valor: number[]; marca: string };
export type LecturaPoliticas = { grupos: { id: string; titulo: string; reglas: ReglaAjuste[] }[]; puedeCambiar: boolean };
export type ReglaCambiada = {
  regla: ReglaAjuste;
  /** Lo que valía (para el «Deshacer» de un interruptor y para la hoja). En una regla con fecha, lo que valía hoy. */
  antes: unknown;
  /** false si ya estaba así: no se escribió nada. */
  cambio: boolean;
  /**
   * Lo que los textos legales siguen diciendo con otro número (decisión 5), contra lo último decidido: la hoja avisa con
   * un botón a esa sección de Ajustes › Textos.
   */
  enTextos: EnTexto[];
  /**
   * Cambió una regla de `REGLAS_CON_FECHA`: la hoja ofrece «Avisar a las alumnas» (`avisarCambioRegla`) y dice cuál sale
   * y a cuántas; null: no se ofrece. Lo decide `avisoQueToca` (parte B, revisión de calidad).
   */
  aviso: AvisoDeLaHoja | null;
};
/** Lo que enseña la ventana «¿Desde cuándo vale?» antes de guardar. */
export type VistaPrevia = {
  /** Reservas de pie a las que el cambio les quita tiempo para cancelar sin costo. */
  reservas: number;
  /** De cuántas alumnas son. */
  alumnas: number;
  /** A cuántas les llegaría el aviso en la campana (las que usan la app). */
  avisarA: number;
  /** El primer y el último día que se pueden elegir. */
  desdeMin: string;
  desdeMax: string;
};
export type CambioRegla = { clave: string; valor: unknown; marca: string; desde?: string };
```

Después de `const valorEn = …`:

```ts
/**
 * Las reglas que se suben «desde una fecha» (decisión 12): subirlas le quita a lo ya reservado tiempo para cancelar
 * sin perder la clase. Hoy solo una; si se suma otra, `valeDesde` (rules.ts) y `estadoDe` se hacen por clave.
 */
export const REGLAS_CON_FECHA: readonly string[] = ['cancelarHoras'];
/** Hasta cuántos días adelante se elige «desde». */
export const DESDE_MAX_DIAS = 90;
export const FALTA_DESDE = 'Elige desde cuándo vale.';
export const BAJAR_VALE_HOY = 'Bajar las horas vale desde hoy.';
export const desdeFuera = (hoy: string) => `Elige un día de hoy al ${dayMonth(addDays(hoy, DESDE_MAX_DIAS))}.`;
const conFecha = (clave: string) => REGLAS_CON_FECHA.includes(clave);
const HORA = 3_600_000;

type Estado = { valor: number; programado: Programado | null };

/** «Cancela sin perder su clase» como la ve la hoja: lo que vale hoy y el cambio que viene, si hay uno. */
function estadoDe(reglas: BookingRules, hoy: string): Estado {
  const c = reglas.valeDesde.cancelarHoras;
  if (c && hoy < c.dia) return { valor: c.antes, programado: { valor: reglas.cancelarHoras, desde: c.dia } };
  return { valor: reglas.cancelarHoras, programado: null };
}

/** Sin cambio que venga, la marca es la del número (como las demás reglas); con uno, la de los dos. */
const marcaEstado = (s: Estado) => marcaDe(s.programado ? s : s.valor);

/**
 * Cómo queda con lo que se mandó, o el mensaje si no se puede. Bajarla o dejarla igual vale ya (nadie pierde nada) y
 * quita el cambio que viniera («Quitar el cambio» es mandar lo de hoy). Subirla pide el día: hoy vale ya; otro día
 * queda programada y hasta entonces vale lo de hoy. Uno solo que venga: el nuevo reemplaza al otro.
 */
function destinoDe(s: Estado, valor: number, desde: string | undefined, hoy: string): Estado | string {
  if (valor <= s.valor) {
    if (valor < s.valor && desde !== undefined && desde !== hoy) return BAJAR_VALE_HOY;
    return { valor, programado: null };
  }
  if (desde === undefined) return FALTA_DESDE;
  if (desde === hoy) return { valor, programado: null };
  return { valor: s.valor, programado: { valor, desde } };
}

/** Lo que se escribe: arriba, lo último decidido; en `valeDesde`, lo de hoy y el día del cambio, o nada si ya vale. */
function conCambio(actuales: BookingRules, s: Estado): Partial<BookingRules> {
  const valeDesde: BookingRules['valeDesde'] = { ...actuales.valeDesde };
  delete valeDesde.cancelarHoras;
  if (s.programado) valeDesde.cancelarHoras = { dia: s.programado.desde, antes: s.valor };
  return { cancelarHoras: s.programado?.valor ?? s.valor, valeDesde };
}

/** El día que llegó: que exista, que la regla lleve fecha y que vaya de hoy a hoy + `DESDE_MAX_DIAS`. */
function desdeValido(clave: string, desde: string, hoy: string): void {
  if (!conFecha(clave) || !isRealDate(desde)) throw new UserFacingError(REVISA, 'desde');
  if (desde < hoy || desde > addDays(hoy, DESDE_MAX_DIAS)) throw new UserFacingError(desdeFuera(hoy), 'desde');
}
```

`reglaDe`, `gruposDe` y `leerPoliticas` quedan:

```ts
function reglaDe(d: Definicion, f: Forma, reglas: BookingRules, hoy: string): ReglaAjuste {
  if (f.tipo === 'numero') {
    const base = { clave: d.clave, titulo: d.titulo, tipo: 'numero' as const, unidad: d.unidad ?? 'minutos', min: f.min, max: f.max };
    if (!conFecha(d.clave)) {
      const valor = valorEn(reglas, d.clave) as number;
      return { ...base, valor, marca: marcaDe(valor), conFecha: false, programado: null };
    }
    const s = estadoDe(reglas, hoy);
    return { ...base, valor: s.valor, marca: marcaEstado(s), conFecha: true, programado: s.programado };
  }
  const valor = valorEn(reglas, d.clave);
  const marca = marcaDe(valor);
  if (f.tipo === 'interruptor') return { clave: d.clave, titulo: d.titulo, tipo: 'interruptor', valor: valor as boolean, marca };
  return { clave: d.clave, titulo: d.titulo, tipo: 'metas', valor: valor as number[], marca };
}

function gruposDe(reglas: BookingRules, hoy: string): LecturaPoliticas['grupos'] {
  return GRUPOS_POLITICAS.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    reglas: g.reglas.flatMap((d) => {
      const f = formaDe(d.clave);
      return f ? [reglaDe(d, f, reglas, hoy)] : [];
    }),
  })).filter((g) => g.reglas.length > 0);
}

/** Gerencia y Recepción (`ajustes.ver`), o quien las cambia. `now`: lo que vale hoy y lo que viene. */
export async function leerPoliticas(db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPoliticas> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('politicas.editar')) throw new UserFacingError(SIN_PERMISO);
  return { grupos: gruposDe(await getBookingRules(db), studioDate(now)), puedeCambiar: e.permissions.has('politicas.editar') };
}
```

Después de `resumen`:

```ts
/** La bitácora de una regla con fecha: «…: de 6 a 24 horas, desde el 12 dic» o «Quitó el cambio de «…» del 12 dic: sigue en 6 horas». */
function resumenConFecha(d: Definicion, antes: Estado, despues: Estado): string {
  const u = d.unidad ?? 'minutos';
  if (despues.programado) return `Cambió «${d.titulo}»: de ${antes.valor} a ${cuanto(despues.programado.valor, u)}, desde el ${dayMonth(despues.programado.desde)}`;
  if (antes.programado && despues.valor === antes.valor) return `Quitó el cambio de «${d.titulo}» del ${dayMonth(antes.programado.desde)}: sigue en ${cuanto(despues.valor, u)}`;
  return `Cambió «${d.titulo}»: de ${antes.valor} a ${cuanto(despues.valor, u)}`;
}
```

`cambioReglaSchema` y `cambiarRegla` quedan:

```ts
const cambioReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
  /** El día de Cancún desde el que vale: solo las de `REGLAS_CON_FECHA`, al subirlas. Sin él, vale ya. */
  desde: z.string({ error: REVISA }).max(10, REVISA).optional(),
});

/**
 * Cambia una regla. La marca es la de esa regla: otra regla cambiada mientras tanto no choca. En una regla con fecha,
 * primero si ya está así, luego la marca (un choque trae lo de ahora) y al final lo que falte del día.
 */
export async function cambiarRegla(db: Db, e: Equipo, raw: CambioRegla, now: Date): Promise<ReglaCambiada> {
  puede(e, 'politicas.editar');
  const input = parseInput(cambioReglaSchema, raw);
  if (input.clave === 'abreDias') throw new UserFacingError(ABRE_DIAS_EN_HORARIO, 'clave');
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor);
  const hoy = studioDate(now);
  if (input.desde !== undefined) desdeValido(d.clave, input.desde, hoy);
  const fecha = conFecha(d.clave);
  const r = await inBookingTx(db, async (tx) => {
    const g = await guardarReglasTx(tx, e.id, now, (actuales) => {
      if (fecha) {
        const antes = estadoDe(actuales, hoy);
        const destino = destinoDe(antes, valor as number, input.desde, hoy);
        if (typeof destino !== 'string' && marcaEstado(destino) === marcaEstado(antes)) return null;
        if (marcaEstado(antes) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales, hoy));
        if (typeof destino === 'string') throw new UserFacingError(destino, 'desde');
        return conCambio(actuales, destino);
      }
      const actual = valorEn(actuales, d.clave);
      // Primero si ya está así (como `guardarAbreDias`): quien lo dejó como lo quería no choca aunque su marca sea vieja.
      if (marcaDe(actual) === marcaDe(valor)) return null;
      if (marcaDe(actual) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales, hoy));
      const parte: Record<string, unknown> = { [d.clave]: valor };
      return parte as Partial<BookingRules>;
    });
    if (g.cambio) {
      await logAudit(tx, {
        actorId: e.id, action: 'politica.cambiar', entity: 'politica', entityId: d.clave,
        summary: fecha ? resumenConFecha(d, estadoDe(g.antes, hoy), estadoDe(g.despues, hoy)) : resumen(d, f, valorEn(g.antes, d.clave), valorEn(g.despues, d.clave)),
      });
    }
    return g;
  });
  return {
    regla: reglaDe(d, f, r.despues, hoy),
    antes: fecha ? estadoDe(r.antes, hoy).valor : valorEn(r.antes, d.clave),
    cambio: r.cambio,
    enTextos: enTextos(await getLegalTexts(db), d.clave, valorEn(r.despues, d.clave)),
    aviso: r.aviso, // `avisoQueToca`, en la transacción del cambio (parte B, revisión de calidad)
  };
}
```

(`g.antes` llega sin el cambio que ya llegó, `guardarReglasTx`; `estadoDe` sobre lo guardado y sobre lo que queda da la bitácora sin variables que se llenen dentro del callback.)

Al final del archivo:

```ts
const vistaPreviaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  desde: z.string({ error: REVISA }).max(10, REVISA).optional(),
});

/**
 * Lo que enseña la ventana «¿Desde cuándo vale?» antes de guardar (decisión 12). Pierde tiempo para cancelar sin costo
 * la reserva de pie cuyo límite con las horas de hoy cae desde que vale el cambio: la clase empieza desde el cambio
 * (hoy, desde ya; otro día, desde sus 00:00) más las horas de hoy. La clase que el estudio movió después de que reservó
 * no cuenta: se cancela sin costo hasta que empieza. Bajar la regla no le quita nada a nadie: 0 y 0.
 */
export async function vistaPreviaRegla(db: DbOrTx, e: Equipo, raw: { clave: string; valor: unknown; desde?: string }, now: Date): Promise<VistaPrevia> {
  puede(e, 'politicas.editar');
  const input = parseInput(vistaPreviaSchema, raw);
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f || !conFecha(d.clave)) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor) as number;
  const hoy = studioDate(now);
  const desde = input.desde ?? hoy;
  desdeValido(d.clave, desde, hoy);
  const vigente = estadoDe(await getBookingRules(db), hoy).valor;
  const base = { avisarA: await cuantasUsanLaApp(db), desdeMin: hoy, desdeMax: addDays(hoy, DESDE_MAX_DIAS) };
  if (valor <= vigente) return { reservas: 0, alumnas: 0, ...base };
  const empieza = desde === hoy ? now.getTime() : studioInstant(desde, '00:00').getTime();
  const corte = new Date(empieza + vigente * HORA);
  const [c] = await db
    .select({ reservas: sql<number>`count(*)::int`, alumnas: sql<number>`count(distinct ${booking.studentId})::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        gt(classSession.startsAt, now),
        gte(classSession.startsAt, corte),
        or(isNull(classSession.movedAt), gte(booking.createdAt, classSession.movedAt)),
      ),
    );
  return { reservas: c.reservas, alumnas: c.alumnas, ...base };
}
```

- [ ] **Paso 8: Correr las pruebas**

Run: `P test tests/booking-regla-fecha.test.ts tests/equipo-politicas-fecha.test.ts tests/equipo-alcance.test.ts tests/booking-rules.test.ts tests/equipo-politicas.test.ts tests/booking-decide.test.ts tests/booking-cancel.test.ts tests/alumna-mis-clases.test.ts tests/alumna-clase.test.ts tests/alumna-movimientos.test.ts tests/casos-fable-2d-pantallas.test.ts`
Expected: PASS. Sin cambio programado todo da lo mismo que antes (`cancelarHorasEn` da `cancelarHoras`, `limiteSinCosto` da N horas antes).

Run: `grep -rn "rules\.cancelarHoras" src`
Expected: solo `decide.ts` (dentro de las tres funciones nuevas), `clase.ts` (`notaPartes`, que ya recibe las horas de la clase), `mis-clases.ts` (`reglas`, la nota general) y las notas generales (`vitrina-horario.tsx`, `bueno-saber.tsx`, `escribenos.ts`). Ninguno en `cancel.ts`, `move.ts` ni `cambiar-clase.ts`.

Run: `grep -n "HOUR" src/lib/alumna/mis-clases.ts`
Expected: nada.

- [ ] **Paso 9: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/booking/rules.ts src/lib/booking/decide.ts src/lib/booking/cancel.ts src/lib/booking/move.ts src/lib/alumna/cambiar-clase.ts src/lib/alumna/mis-clases.ts src/lib/alumna/clase.ts src/lib/alumna/hecha.ts src/lib/equipo/politicas.ts src/lib/equipo/alcance.ts tests/booking-regla-fecha.test.ts tests/equipo-politicas-fecha.test.ts tests/equipo-alcance.test.ts tests/booking-rules.test.ts tests/equipo-politicas.test.ts
git commit -m "Panel, Ajustes: «Cancela sin perder su clase» se sube desde una fecha (hasta ese día vale la de antes para todas), la vista previa de a quién le quita tiempo y a cuántas alumnas se les pedirá aceptar un cambio de fondo"
```

Expected: la batería en verde. Si algo de la rama 1 o de `reservas-2` ya está en la rama y decide a tiempo o tarde por su cuenta (sin `cancelKind`), se pasa a `cancelKind` o a `cancelarHorasEn` en este mismo commit y se dice en el informe.

#### Parte B: el aviso en la campana (después de la tarea 3)

- [ ] **Paso 10: Las pruebas que fallan**

```ts
// tests/equipo-politicas-aviso.test.ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, student, studentNotification } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { notices } from '@/lib/booking/notices';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { avisarCambioRegla, cambiarRegla, leerPoliticas } from '@/lib/equipo/politicas';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-12-08', '10:00');
const DIA = '2026-12-12';

describe('el aviso de cuándo cancelar sin costo', () => {
  it('con fecha dice desde cuándo y lo de antes; si ya vale, lo de ahora; con 0, hasta que empiece', () => {
    expect(notices.cancelarCambia(5, 24, { desde: DIA, antes: 6 })).toEqual({
      kind: 'regla_cambia',
      title: 'Cambia cuándo puedes cancelar sin costo',
      body: 'Desde el 12 dic, cancelas sin costo hasta 24 horas antes de tu clase. Antes de esa fecha, sigue siendo hasta 6 horas antes.',
      href: '/mis-clases',
      dedupeKey: 'regla:cancelarHoras:5',
    });
    expect(notices.cancelarCambia(6, 1, null)).toMatchObject({ title: 'Cambió cuándo puedes cancelar sin costo', body: 'Ahora cancelas sin costo hasta 1 hora antes de tu clase.' });
    expect(notices.cancelarCambia(7, 0, null).body).toBe('Ahora cancelas sin costo hasta que empiece tu clase.');
    expect(notices.cancelarCambia(8, 2, { desde: DIA, antes: 0 }).body).toBe('Desde el 12 dic, cancelas sin costo hasta 2 horas antes de tu clase. Antes de esa fecha, sigue siendo hasta que empiece.');
  });
});

describe('avisar a las alumnas', () => {
  let db: Db;
  let g: Equipo;
  let usan: string[];
  const leer = async () => (await leerPoliticas(db, g, NOW)).grupos.flatMap((x) => x.reglas).find((r) => r.clave === 'cancelarHoras')!;
  beforeEach(async () => {
    db = await createTestDb();
    g = await makeEquipo(db, 'duena');
    const alumnaCon = async (nombre: string, termsAcceptedAt: Date | null, active = true) => {
      const id = await makeStudent(db, nombre);
      await db.update(student).set({ termsAcceptedAt, active }).where(eq(student.id, id));
      return id;
    };
    usan = [await alumnaCon('Ana', NOW), await alumnaCon('Bea', NOW)];
    await alumnaCon('Cami', NOW, false); // desactivada
    await alumnaCon('Dani', null); // aún no acepta los términos
  });

  it('a las que usan la app, solo en la campana y ya entregado; una vez por versión; queda en la bitácora', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(r.aviso).toEqual({ tipo: 'cambia', alumnas: 2 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW)).toEqual({ avisadas: 2 });
    const avisos = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'regla_cambia'));
    expect(avisos.map((a) => a.studentId).sort()).toEqual([...usan].sort());
    for (const a of avisos) {
      expect(a).toMatchObject({ title: 'Cambia cuándo puedes cancelar sin costo', href: '/mis-clases', emailResult: 'no_aplica', pushResult: 'no_aplica' });
      expect(a.deliveredAt).not.toBeNull();
    }
    // Otra vez, sin cambiar nada: ya lo tienen.
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW)).toEqual({ avisadas: 0 });
    const bitacora = (await db.select().from(auditLog).where(eq(auditLog.action, 'politica.avisar'))).map((a) => a.summary);
    expect(bitacora).toEqual(['Avisó en la campana a 2 alumnas: «Cancela sin perder su clase»']);
  });

  it('con una marca que ya no es, choca; Recepción no avisa; una regla sin fecha no se avisa', async () => {
    await expect(avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: 'vieja' }, NOW)).rejects.toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    const m = (await leer()).marca;
    await expect(avisarCambioRegla(db, await makeEquipo(db, 'recepcion'), { clave: 'cancelarHoras', marca: m }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(avisarCambioRegla(db, g, { clave: 'pausaDiasMax', marca: m }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'clave' });
    expect(await db.select().from(studentNotification)).toHaveLength(0);
  });
});
```

En `tests/avisos-canales.test.ts` (como lo deja la tarea 3): al `it.each`, `['regla_cambia', 'no_aplica', 'no_aplica', false],`, y a la lista de «la tabla trae todos los tipos de aviso», `'regla_cambia'`.

- [ ] **Paso 11: Correrlas para ver que fallan**

Run: `P test tests/equipo-politicas-aviso.test.ts tests/avisos-canales.test.ts`
Expected: FAIL: `notices.cancelarCambia` y `avisarCambioRegla` no existen; `CHANNELS` no trae `regla_cambia`.

- [ ] **Paso 12: El tipo de aviso**

- `src/lib/booking/notices.ts`: `NoticeKind` termina en `| 'meta' | 'textos_cambiaron' | 'regla_cambia';`. Antes de `export const notices`:

```ts
const horasAntes = (h: number) => `${h} ${h === 1 ? 'hora' : 'horas'} antes`;
/** «hasta 24 horas antes de tu clase», o «hasta que empiece tu clase» con 0. */
const hastaTuClase = (h: number) => (h === 0 ? 'hasta que empiece tu clase' : `hasta ${horasAntes(h)} de tu clase`);
/** «hasta 6 horas antes», o «hasta que empiece» con 0. */
const hastaAntes = (h: number) => (h === 0 ? 'hasta que empiece' : `hasta ${horasAntes(h)}`);
```

  y, después de `textosCambiaron`:

```ts
  /**
   * Cambió «Cancela sin perder su clase» (Ajustes › Políticas; tarea 2b de venta). Solo en la campana, si Gerencia lo
   * pide al guardar. Con un cambio que viene, desde cuándo y lo de antes; si ya vale, lo de ahora. Uno por versión de
   * las reglas.
   */
  cancelarCambia: (version: number, horas: number, programado: { desde: string; antes: number } | null): Notice => ({
    kind: 'regla_cambia',
    title: programado ? 'Cambia cuándo puedes cancelar sin costo' : 'Cambió cuándo puedes cancelar sin costo',
    body: programado
      ? `Desde el ${dayMonth(programado.desde)}, cancelas sin costo ${hastaTuClase(horas)}. Antes de esa fecha, sigue siendo ${hastaAntes(programado.antes)}.`
      : `Ahora cancelas sin costo ${hastaTuClase(horas)}.`,
    href: '/mis-clases',
    dedupeKey: `regla:cancelarHoras:${version}`,
  }),
```

- `src/lib/avisos/canales.ts`, después de `textos_cambiaron`:

```ts
  // Solo la campana, si Gerencia lo pide al cambiar la regla: entra ya entregado (src/lib/equipo/politicas.ts).
  regla_cambia: { email: 'no', app: false, type: null },
```

Run: `grep -rn "'textos_cambiaron'" src tests`
Expected: `notices.ts`, `canales.ts`, `avisos-canales.test.ts` y lo de la tarea 3. Si sale otra lista con todos los tipos, ahí también va `'regla_cambia'`. `bandeja-vista.ts` no cambia: el ícono de un tipo sin renglón es la campana.

- [ ] **Paso 13: `avisarCambioRegla` en `src/lib/equipo/politicas.ts`**

Los imports suman: `setting, student` a los de `@/db/schema`; `BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, reglasDe` a los de `@/lib/booking/rules`; `import { notices } from '@/lib/booking/notices';`; y `usanLaApp` a los de `./alcance`. Al final del archivo:

```ts
const avisoReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

/**
 * «Avisar a las alumnas» después de cambiar una regla con fecha (decisión 12): `regla_cambia`, solo en la campana y ya
 * entregado, a las que usan la app (`usanLaApp`), una vez por versión de las reglas. La marca es la que devolvió el
 * cambio: se avisa de lo que Gerencia vio, con la fila bloqueada como al guardar. Devuelve a cuántas les llegó (0 si ya
 * lo tenían).
 */
export async function avisarCambioRegla(db: Db, e: Equipo, raw: { clave: string; marca: string }, now: Date): Promise<{ avisadas: number }> {
  puede(e, 'politicas.editar');
  const input = parseInput(avisoReglaSchema, raw);
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f || !conFecha(d.clave)) throw new UserFacingError(REVISA, 'clave');
  const hoy = studioDate(now);
  return inBookingTx(db, async (tx) => {
    const [row] = await tx.select({ value: setting.value, version: setting.version }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
    const reglas = row ? reglasDe(row.value) : structuredClone(DEFAULT_BOOKING_RULES);
    const s = estadoDe(reglas, hoy);
    if (marcaEstado(s) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, reglas, hoy));
    const n = notices.cancelarCambia(row?.version ?? 0, s.programado?.valor ?? s.valor, s.programado ? { desde: s.programado.desde, antes: s.valor } : null);
    const hora = now.toISOString();
    const r = await tx.execute(sql`
      insert into student_notification (student_id, kind, title, body, href, dedupe_key, created_at, delivered_at, email_result, push_result)
      select ${student.id}, ${n.kind}::text, ${n.title}::text, ${n.body}::text, ${n.href}::text, ${n.dedupeKey}::text, ${hora}::timestamptz, ${hora}::timestamptz, 'no_aplica', 'no_aplica'
      from ${student}
      where ${usanLaApp}
      on conflict (student_id, dedupe_key) do nothing
      returning student_id`);
    const avisadas = r.rows.length;
    if (avisadas > 0) {
      await logAudit(tx, {
        actorId: e.id, action: 'politica.avisar', entity: 'politica', entityId: d.clave,
        summary: `Avisó en la campana a ${avisadas} ${avisadas === 1 ? 'alumna' : 'alumnas'}: «${d.titulo}»`,
      });
    }
    return { avisadas };
  });
}
```

(La misma forma de escribir en bloque que `avisarEnLaCampana` de la tarea 3.)

- [ ] **Paso 14: Correr las pruebas**

Run: `P test tests/equipo-politicas-aviso.test.ts tests/avisos-canales.test.ts tests/equipo-politicas-fecha.test.ts tests/equipo-politicas.test.ts`
Expected: PASS.

- [ ] **Paso 15: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/booking/notices.ts src/lib/avisos/canales.ts src/lib/equipo/politicas.ts tests/avisos-canales.test.ts tests/equipo-politicas-aviso.test.ts
git commit -m "Panel, Ajustes: avisar en la campana a las alumnas que cambió cuándo cancelar sin costo"
```

---

### Tarea 3 (con el bloque 6): Textos legales (leer y guardar por documento; «Solo corregí algo» o «Es un cambio de fondo»; la alumna acepta al entrar)

Bloque 6 (D-50; spec del panel, sección 11, «Lo que el bloque 6 le cambia a la 2b», y la pantalla `textos6`). Cambia la decisión 6: un cambio de fondo de Términos o Privacidad **ya no deja aviso en la campana**; la alumna **lo acepta en una pantalla al entrar** («Acepto» o «Acepto los dos»), que le dice qué partes cambiaron y desde cuándo valen. El permiso de salud sigue como estaba: su aviso en la campana y nada que aceptar.

**Se parte de lo hecho en `.worktrees\r-pa-7`** (rama `t-2-3`, desde `83933e9`, **sin commit**: la 2.3 se detuvo ahí el 2026-12-08). No borrar ese worktree hasta cerrar esta tarea; si ya no está, el código de partida es el de la tarea 3 anterior de este plan (en el historial de git del plan, el commit antes de «Plan de venta: los cambios del bloque 6»). Se ejecuta en `r-pa-7` mismo, o se copian sus archivos a un worktree nuevo desde la punta de la rama de venta. **Se queda tal cual de r-pa-7:**

- `textosDe` en `src/lib/legal/texts.ts`;
- en `src/lib/equipo/textos.ts`: `DOCUMENTOS`, `TITULO_DOCUMENTO`, `CON_ARTICULO`, los tipos `TextoAjuste` y `LecturaTextos`, `contenidoDe`, `ajusteDe`, `leerTextos`, `guardarTextoSchema`, `mensajeDe`, `tieneNulo`, `entrada`; en `guardarTexto`, la fila por defecto, el `for update`, la marca con `CambioMientrasError` y «Solo corregí algo»;
- `canales.ts` (`{ email: 'no', app: false, type: null }`) y `bandeja-vista.ts` (`'campana'`) con sus pruebas;
- de `tests/equipo-textos.test.ts`: leer, «solo corregí algo», el permiso de salud, la marca, lo que no se guarda y los permisos.

**Cambia:** el aviso `textos_cambiaron` queda solo para el permiso de salud; un cambio de fondo de Términos o Privacidad guarda qué partes cambiaron y desde cuándo; se suma lo de la alumna (qué tiene pendiente, aceptarlo y que la app solo le enseñe esa pantalla mientras tanto).

**Sin migración.** Términos y Privacidad comparten su versión (`version` del ajuste `textosLegales`; la alumna guarda la que aceptó en `student.terms_version`). Aceptar escribe `terms_version` (la versión vigente) y `terms_accepted_at` (cuándo): eso es el «cuál y cuándo». Un solo botón acepta todo lo pendiente («Acepto» o «Acepto los dos»), así que nunca queda uno aceptado y el otro no. El historial de cambios de fondo y su base van en el mismo JSON del ajuste.

**Depende de:** tareas 1 y 2 y la rama 1 (la marca, `src/lib/ajustes/marca.ts`). **La necesitan:** 6, 7, 8b y 9.

**Files:**
- Modify: `src/lib/legal/texts.ts` (`textosDe`, de r-pa-7; `fondos` y `bases` en `legalTextsSchema`)
- Create: `src/lib/legal/fondos.ts` (`partesQueCambiaron`, `siguienteVersion`, `fondosTras`, `Fondo`)
- Modify: `src/lib/booking/notices.ts` (`textos_cambiaron` en `NoticeKind`; `notices.textosCambiaron(version)`, solo del permiso de salud)
- Modify: `src/lib/avisos/canales.ts`, `src/lib/avisos/bandeja-vista.ts` (de r-pa-7)
- Create: `src/lib/equipo/textos.ts` (de r-pa-7, con los cambios del paso 3d)
- Create: `src/lib/alumna/textos-pendientes.ts` (`TEXTOS_PATH`, `hayTextosPendientes`, `textosPendientes`, `aceptarTextos`)
- Modify: `src/lib/alumna/student.ts` (`Alumna.textosPendientes`), `src/lib/alumna/session.ts` (`requireAlumna`), `src/lib/alumna/action.ts` (`allowTextosPendientes`), `src/app/alumna/(app)/layout.tsx` (a `/textos`)
- Test: `tests/legal-fondos.test.ts` (nuevo), `tests/equipo-textos.test.ts` (de r-pa-7, con los cambios del paso 1b), `tests/alumna-textos-pendientes.test.ts` (nuevo), `tests/alumna-session.test.ts` (un caso), `tests/avisos-canales.test.ts` y `tests/avisos-bandeja-vista.test.ts` (de r-pa-7); `tests/legal-texts.test.ts` no cambia y debe seguir en verde

- [ ] **Paso 1a: las pruebas puras** (`tests/legal-fondos.test.ts`, nuevo)

```ts
import { describe, expect, it } from 'vitest';
import { fondosTras, partesQueCambiaron, siguienteVersion, type Fondo } from '@/lib/legal/fondos';

const doc = (secciones: [string, string][]) => ({ intro: 'Hola.', secciones: secciones.map(([titulo, texto]) => ({ titulo, bloques: [{ tipo: 'parrafo' as const, texto }] })) });

describe('partesQueCambiaron', () => {
  it('las secciones que cambiaron o son nuevas, en el orden del texto nuevo; después, las que se quitaron', () => {
    const base = doc([['Reservas', 'a'], ['Cancelaciones', 'b'], ['Pagos', 'c']]);
    expect(partesQueCambiaron(base, doc([['Reservas', 'a'], ['Cancelaciones', 'B'], ['Pagos', 'c']]))).toEqual(['Cancelaciones']);
    expect(partesQueCambiaron(base, doc([['Paquetes', 'p'], ['Reservas', 'a'], ['Pagos', 'C']]))).toEqual(['Paquetes', 'Pagos', 'Cancelaciones']);
    expect(partesQueCambiaron(base, base)).toEqual([]);
  });
  it('la introducción cuenta como una parte: «Introducción»', () => {
    expect(partesQueCambiaron(doc([['Reservas', 'a']]), { ...doc([['Reservas', 'a']]), intro: 'Otra.' })).toEqual(['Introducción']);
  });
});

describe('siguienteVersion', () => {
  it('el día de Cancún; otro cambio de fondo el mismo día, con .2, .3…', () => {
    expect(siguienteVersion('2026-12', '2026-12-08')).toBe('2026-12-08');
    expect(siguienteVersion('2026-12-08', '2026-12-08')).toBe('2026-12-08.2');
    expect(siguienteVersion('2026-12-08.2', '2026-12-08')).toBe('2026-12-08.3');
    expect(siguienteVersion('2026-12-08.3', '2026-12-09')).toBe('2026-12-09');
  });
});

describe('fondosTras', () => {
  const f = (documento: Fondo['documento'], version: string): Fondo => ({ documento, version, desde: version.slice(0, 10), cambiaron: ['X'] });
  const lista = [f('terminos', '2026-12-08'), f('privacidad', '2026-12-08.2'), f('terminos', '2026-12-09')];
  it('los que vinieron después de la versión que aceptó; con la vigente, ninguno; con una que no está (la de arranque), todos', () => {
    expect(fondosTras(lista, '2026-12-08', '2026-12-09')).toEqual(lista.slice(1));
    expect(fondosTras(lista, '2026-12-09', '2026-12-09')).toEqual([]);
    expect(fondosTras(lista, '2026-12', '2026-12-09')).toEqual(lista);
    expect(fondosTras([], '2026-12', '2026-12-09')).toEqual([]);
  });
});
```

- [ ] **Paso 1b: `tests/equipo-textos.test.ts`.** Se copia el de r-pa-7 y cambia así:
  - imports: `TERMS_URL` y `PRIVACY_URL` ya no se usan; sumar `import { textosPendientes } from '@/lib/alumna/textos-pendientes';`.
  - el `describe('es un cambio de fondo')`: sus dos primeros casos se cambian por estos tres (el del permiso de salud se queda igual):

```ts
  it('Términos: sube la versión que comparten con la Privacidad, guarda qué partes cambiaron y desde cuándo, y no avisa en la campana', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    const secciones = t.secciones.map((s, i) => (i === 1 ? { ...s, bloques: [{ tipo: 'parrafo' as const, texto: 'Ahora se cancela hasta 8 horas antes.' }] } : s));
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones }, tipo: 'fondo', marca: t.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, avisadas: 0, texto: { version: '2026-12-08', actualizado: '2026-12-08' } });
    const guardados = await getLegalTexts(db);
    expect(guardados.version).toBe('2026-12-08');
    expect(guardados.privacidad.actualizado).toBe('2026-12-05');
    expect(guardados.permisoSalud.version).toBe(HEALTH_CONSENT_VERSION);
    expect(guardados.fondos).toEqual([{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: [t.secciones[1].titulo] }]);
    expect((await privacidad()).version).toBe('2026-12-08');
    // Nada en la campana: lo acepta al entrar.
    expect(await avisos()).toEqual([]);
    const p = await textosPendientes(db, ana);
    expect(p).toMatchObject({ version: '2026-12-08', pendientes: [{ documento: 'terminos', titulo: 'Términos y condiciones', desde: '2026-12-08', partes: [t.secciones[1].titulo] }] });
    expect(p.pendientes[0].texto.secciones[1].bloques).toEqual([{ tipo: 'parrafo', texto: 'Ahora se cancela hasta 8 horas antes.' }]);
    // Sigue con «¿Cómo te llamas?» completo: la pantalla de aceptar es aparte.
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(isProfileComplete(s)).toBe(true);
    expect(await bitacora()).toEqual([`Cambió de fondo los Términos y condiciones (versión 2026-12-08): ${t.secciones[1].titulo}. Las alumnas lo aceptan al entrar.`]);
  });

  it('dos cambios de fondo el mismo día: dos versiones, y quien aceptó la primera ve solo lo de la segunda; la Privacidad va aparte', async () => {
    const ana = await alumna('Ana');
    const t1 = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t1), intro: 'Uno.' }, tipo: 'fondo', marca: t1.marca }, NOW);
    await db.update(student).set({ termsVersion: '2026-12-08', termsAcceptedAt: NOW }).where(eq(student.id, ana));
    const p = await privacidad();
    const rp = await guardarTexto(db, g, { documento: 'privacidad', contenido: { ...contenido(p), intro: 'Privacidad nueva.' }, tipo: 'fondo', marca: p.marca }, at('2026-12-08', '18:00'));
    expect(rp.texto.version).toBe('2026-12-08.2');
    expect((await textosPendientes(db, ana)).pendientes.map((x) => [x.documento, x.partes])).toEqual([['privacidad', ['Introducción']]]);
    // Quien no ha aceptado ninguna de las dos (la de arranque): las dos, Términos primero.
    const bea = await alumna('Bea');
    expect((await textosPendientes(db, bea)).pendientes.map((x) => x.documento)).toEqual(['terminos', 'privacidad']);
    // Dos de fondo del mismo documento: una sola tarjeta, con las partes juntas y la fecha del último.
    const t2 = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t2), secciones: [{ ...t2.secciones[0], titulo: 'Reservas y llegadas' }, ...t2.secciones.slice(1)] }, tipo: 'fondo', marca: t2.marca }, at('2026-12-09', '10:00'));
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([
      { documento: 'terminos', desde: '2026-12-09', partes: ['Introducción', 'Reservas y llegadas', t2.secciones[0].titulo] },
      { documento: 'privacidad', desde: '2026-12-08' },
    ]);
    expect(await avisos()).toEqual([]);
  });

  it('las partes se cuentan desde el último cambio de fondo, con lo corregido en medio', async () => {
    const t = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Corregida.' }, tipo: 'correccion', marca: t.marca }, NOW);
    const t2 = await terminos();
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t2), tipo: 'fondo', marca: t2.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, texto: { version: '2026-12-08' } });
    expect((await getLegalTexts(db)).fondos).toMatchObject([{ cambiaron: ['Introducción'] }]);
  });
```

  - el caso de la marca: la línea del tercer «de fondo» con el mismo texto (`cambio: false, avisadas: 0`) se queda (el último cambio de fondo de ese documento ya es de hoy). Donde dice `versión ` en el `stringMatching`, igual.
  - el caso «la bitácora habla en tercera persona» espera `[\`Cambió de fondo los Términos y condiciones (versión 2026-12-08): Introducción. Las alumnas lo aceptan al entrar.\`]` (el contenido cambia solo la introducción).

- [ ] **Paso 1c: lo de la alumna** (`tests/alumna-textos-pendientes.test.ts`, nuevo)

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { aceptarTextos, hayTextosPendientes, textosPendientes, MIENTRAS_LO_LEIAS } from '@/lib/alumna/textos-pendientes';
import type { Equipo } from '@/lib/equipo/acceso';
import { guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const ANTES = at('2026-12-01', '10:00');
const NOW = at('2026-12-08', '10:00');
let db: Db;
let g: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

async function alumna(nombre: string, acepto = true) {
  const id = await makeStudent(db, nombre);
  await db
    .update(student)
    .set({ lastName: 'Prueba', phone: '+529981234567', birthDate: '1995-04-02', ...(acepto ? { termsAcceptedAt: ANTES, termsVersion: TERMS_VERSION } : {}) })
    .where(eq(student.id, id));
  return id;
}
async function fondo(documento: 'terminos' | 'privacidad', intro: string, now = NOW) {
  const d = (await leerTextos(db, g)).documentos.find((x) => x.documento === documento)! as Extract<Awaited<ReturnType<typeof leerTextos>>['documentos'][number], { documento: 'terminos' | 'privacidad' }>;
  return guardarTexto(db, g, { documento, contenido: { intro, secciones: d.secciones }, tipo: 'fondo', marca: d.marca }, now);
}

describe('lo que la alumna tiene que aceptar (bloque 6, textos6)', () => {
  it('sin cambios de fondo, nada; después de uno, la app lo sabe al cargarla', async () => {
    const ana = await alumna('Ana');
    expect(await textosPendientes(db, ana)).toEqual({ version: TERMS_VERSION, pendientes: [] });
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(false);
    await fondo('terminos', 'Nueva.');
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(true);
    expect(await hayTextosPendientes(db, TERMS_VERSION)).toBe(true);
    expect(await hayTextosPendientes(db, '2026-12-08')).toBe(false);
  });

  it('quien aún no acepta nada (le falta «¿Cómo te llamas?») no tiene pendientes: Tus datos se lo pide', async () => {
    const eli = await alumna('Eli', false);
    await fondo('terminos', 'Nueva.');
    expect((await textosPendientes(db, eli)).pendientes).toEqual([]);
    expect((await loadAlumna(db, eli))!.textosPendientes).toBe(false);
  });

  it('«Acepto los dos»: guarda la versión vigente y cuándo; ya no tiene pendientes', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    await fondo('privacidad', 'Dos.', at('2026-12-08', '11:00'));
    const p = await textosPendientes(db, ana);
    expect(p.pendientes.map((x) => x.documento)).toEqual(['terminos', 'privacidad']);
    const cuando = at('2026-12-08', '12:00');
    expect(await aceptarTextos(db, ana, { version: p.version, documentos: ['terminos', 'privacidad'] }, cuando)).toEqual({ aceptados: ['terminos', 'privacidad'] });
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s).toMatchObject({ termsVersion: '2026-12-08.2', termsAcceptedAt: cuando });
    expect((await textosPendientes(db, ana)).pendientes).toEqual([]);
    // Otra vez (doble toque): nada que aceptar, no falla.
    expect(await aceptarTextos(db, ana, { version: p.version, documentos: ['terminos', 'privacidad'] }, cuando)).toEqual({ aceptados: [] });
  });

  it('si mientras lo leía cambió algo más, no se acepta: lo vuelve a leer', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    const leyo = await textosPendientes(db, ana);
    await fondo('privacidad', 'Dos.', at('2026-12-08', '11:00'));
    await expect(aceptarTextos(db, ana, { version: leyo.version, documentos: ['terminos'] }, NOW)).rejects.toThrow(MIENTRAS_LO_LEIAS);
    // Con la versión nueva pero sin la Privacidad, tampoco: acepta todo lo que ve.
    await expect(aceptarTextos(db, ana, { version: '2026-12-08.2', documentos: ['terminos'] }, NOW)).rejects.toThrow(MIENTRAS_LO_LEIAS);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s.termsVersion).toBe(TERMS_VERSION);
  });

  it('lo que llega mal no se guarda', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    for (const raw of [{ version: '', documentos: ['terminos'] }, { version: '2026-12-08', documentos: [] }, { version: '2026-12-08', documentos: ['permisoSalud'] }]) {
      await expect(aceptarTextos(db, ana, raw as never, NOW)).rejects.toThrow('Revisa los datos.');
    }
  });
});
```

  Y en `tests/alumna-session.test.ts`, después de «mientras le falte un paso de la primera vez…», un caso igual a ese pero con la alumna completa y un cambio de fondo guardado en el ajuste (`db.update(setting).set({ value: { ...DEFAULT_LEGAL_TEXTS, version: '2026-12-08', fondos: [{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: ['Introducción'] }] } })`, o el `insert` si aún no hay fila): `requireAlumna()` redirige a `/textos` (con el mismo `expectRedirect`).

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `P test tests/legal-fondos.test.ts tests/equipo-textos.test.ts tests/alumna-textos-pendientes.test.ts tests/alumna-session.test.ts`
Expected: FAIL (`fondos.ts` y `textos-pendientes.ts` no existen; `guardarTexto` aún avisa en la campana).

- [ ] **Paso 3a: `src/lib/legal/fondos.ts`** (nuevo)

```ts
import { z } from 'zod';
import { marcaDe } from '@/lib/ajustes/marca';
import type { LegalDocument } from './texts';

/*
 * Los cambios de fondo de Términos y Privacidad (bloque 6, D-50): cuál fue, desde cuándo vale y qué partes cambiaron.
 * La alumna los acepta al entrar (`src/lib/alumna/textos-pendientes.ts`). Funciones puras.
 */

export const fondoSchema = z.object({
  documento: z.enum(['terminos', 'privacidad']),
  /** La versión compartida de Términos y Privacidad que dejó este cambio. */
  version: z.string().min(1).max(40),
  /** Desde cuándo vale (día de Cancún): «Vale desde el 8 de diciembre». */
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Los títulos de las partes que cambiaron («Introducción» si fue la introducción). */
  cambiaron: z.array(z.string().max(120)).max(31),
});
export type Fondo = z.output<typeof fondoSchema>;

/** Cuántos cambios de fondo se guardan: al pasar, se quitan los más viejos. */
export const MAX_FONDOS = 100;
export const INTRODUCCION = 'Introducción';

type Contenido = Pick<LegalDocument, 'intro' | 'secciones'>;

/**
 * Las partes que cambiaron de `base` a `nuevo`: «Introducción» si cambió; las secciones nuevas o con otro contenido, en
 * el orden de `nuevo` (por su título); y al final las de `base` que ya no están.
 */
export function partesQueCambiaron(base: Contenido, nuevo: Contenido): string[] {
  const antes = new Map(base.secciones.map((s) => [s.titulo, marcaDe(s.bloques)]));
  const ahora = new Set(nuevo.secciones.map((s) => s.titulo));
  const partes = base.intro === nuevo.intro ? [] : [INTRODUCCION];
  for (const s of nuevo.secciones) if (antes.get(s.titulo) !== marcaDe(s.bloques)) partes.push(s.titulo);
  for (const s of base.secciones) if (!ahora.has(s.titulo)) partes.push(s.titulo);
  return [...new Set(partes)];
}

/** La versión de un cambio de fondo: el día de Cancún; si ya hubo uno ese día, `hoy.2`, `hoy.3`… (cada uno se acepta). */
export function siguienteVersion(actual: string, hoy: string): string {
  if (actual === hoy) return `${hoy}.2`;
  if (actual.startsWith(`${hoy}.`)) return `${hoy}.${Number(actual.slice(hoy.length + 1)) + 1}`;
  return hoy;
}

/**
 * Los cambios de fondo que vinieron después de la versión que aceptó (`aceptada`). Con la vigente, ninguno; con una que
 * no está en la lista (la de arranque, o una ya quitada por vieja), todos los que hay.
 */
export function fondosTras(fondos: readonly Fondo[], aceptada: string, vigente: string): Fondo[] {
  if (aceptada === vigente) return [];
  const i = fondos.findIndex((f) => f.version === aceptada);
  return fondos.slice(i + 1);
}
```

- [ ] **Paso 3b: `src/lib/legal/texts.ts`.** De r-pa-7, `textosDe`. Y en `legalTextsSchema`, después de `permisoSalud` (con `.default`, para que lo guardado antes siga pasando el esquema):

```ts
  /** Los cambios de fondo de Términos y Privacidad, del más viejo al más nuevo (bloque 6). Hasta `MAX_FONDOS`. */
  fondos: z.array(fondoSchema).max(MAX_FONDOS).default([]),
  /**
   * El contenido de cada documento en su último cambio de fondo (o antes de su primer guardado): contra esto se cuentan
   * las partes que cambiaron. No sale de Ajustes ni de la web.
   */
  bases: z
    .object({ terminos: legalDocumentSchema.pick({ intro: true, secciones: true }).optional(), privacidad: legalDocumentSchema.pick({ intro: true, secciones: true }).optional() })
    .default({}),
```

con `import { MAX_FONDOS, fondoSchema } from './fondos';`. (`fondos.ts` importa de `texts.ts` solo un tipo: no hay ciclo al correr.) `tests/legal-texts.test.ts` sigue en verde: los de arranque salen con `fondos: []` y `bases: {}`, y lo compara con `DEFAULT_LEGAL_TEXTS`, que ya los trae.

- [ ] **Paso 3c: el aviso, solo del permiso de salud.** En `src/lib/booking/notices.ts`, `textos_cambiaron` en `NoticeKind` (de r-pa-7) y `textosCambiaron` queda:

```ts
  /** Cambió de fondo el permiso de salud (Ajustes › Textos legales). Solo en la campana; no tiene que aceptar nada. */
  textosCambiaron: (version: string): Notice => ({
    kind: 'textos_cambiaron',
    title: 'Actualizamos el permiso de tus datos de salud',
    body: 'Léelo en Tu salud cuando quieras. No tienes que hacer nada.',
    href: '/cuenta/salud',
    dedupeKey: `textos:permisoSalud:${version}`,
  }),
```

Términos y Privacidad ya no tienen aviso: lo suyo es la pantalla de aceptar. `canales.ts` y `bandeja-vista.ts`, como en r-pa-7.

- [ ] **Paso 3d: `src/lib/equipo/textos.ts`.** El de r-pa-7, con estos cambios:
  - el comentario de arriba: «…«Es un cambio de fondo» además sube la versión. En Términos y Privacidad guarda qué partes cambiaron y desde cuándo, y la alumna lo acepta al entrar (bloque 6, `src/lib/alumna/textos-pendientes.ts`); en el permiso de salud, deja `textos_cambiaron` en la campana de quien lo dio. Leer y guardar piden `textos.editar`.»;
  - import `import { INTRODUCCION, MAX_FONDOS, partesQueCambiaron, siguienteVersion } from '@/lib/legal/fondos';` (`INTRODUCCION` solo si se usa);
  - `TextoGuardado.avisadas`: «A cuántas alumnas les llegó el aviso en la campana (solo un cambio de fondo del permiso de salud; 0 si ya lo tenían de hoy). Términos y Privacidad: siempre 0.»;
  - `avisarEnLaCampana(tx, version, now)` queda solo para el permiso de salud: `const n = notices.textosCambiaron(version);` y `quienes` es siempre el `exists (… student_health …)`;
  - en `guardarTexto`, desde `const hoy` hasta antes de `const ok` queda:

```ts
    const hoy = studioDate(now);
    const fondo = d.tipo === 'fondo';
    // «El mismo texto de fondo» sube la versión una vez (revisión P3-M3): si el último cambio de fondo de este documento ya
    // es de hoy, no escribe nada.
    const fondoDeHoy =
      d.documento === 'permisoSalud' ? antes.permisoSalud.version === hoy : antes.fondos.findLast((f) => f.documento === d.documento)?.desde === hoy;
    if (marcaAntes === marcaDe(d.contenido) && (!fondo || fondoDeHoy)) return { texto: ajusteDe(antes, d.documento), cambio: false, avisadas: 0 };
    const despues: LegalTexts = structuredClone(antes);
    let partes: string[] = [];
    if (d.documento === 'permisoSalud') {
      despues.permisoSalud = { version: fondo ? hoy : antes.permisoSalud.version, texto: d.contenido.texto };
    } else {
      // La base de las partes: lo que tenía en su último cambio de fondo; la primera vez que se guarda, lo de antes.
      const base = antes.bases[d.documento] ?? { intro: antes[d.documento].intro, secciones: antes[d.documento].secciones };
      despues[d.documento] = { actualizado: hoy, ...d.contenido };
      despues.bases[d.documento] = base;
      if (fondo) {
        partes = partesQueCambiaron(base, d.contenido);
        despues.version = siguienteVersion(antes.version, hoy);
        despues.fondos = [...antes.fondos, { documento: d.documento, version: despues.version, desde: hoy, cambiaron: partes }].slice(-MAX_FONDOS);
        despues.bases[d.documento] = { intro: d.contenido.intro, secciones: d.contenido.secciones };
      }
    }
```

  - después del `update`, el aviso y la bitácora:

```ts
    const version = d.documento === 'permisoSalud' ? ok.data.permisoSalud.version : ok.data.version;
    const avisadas = fondo && d.documento === 'permisoSalud' ? await avisarEnLaCampana(tx, version, now) : 0;
    const resumen = !fondo
      ? `Corrigió ${CON_ARTICULO[d.documento]}`
      : d.documento === 'permisoSalud'
        ? `Cambió de fondo ${CON_ARTICULO[d.documento]} (versión ${version})${avisadas > 0 ? ` · se avisó a ${avisadas} ${avisadas === 1 ? 'alumna' : 'alumnas'}` : ''}`
        : `Cambió de fondo ${CON_ARTICULO[d.documento]} (versión ${version})${partes.length ? `: ${partes.join(', ')}` : ''}. Las alumnas lo aceptan al entrar.`;
    await logAudit(tx, { actorId: e.id, action: fondo ? 'textos.fondo' : 'textos.corregir', entity: 'textos', entityId: d.documento, summary: resumen.slice(0, 500) });
    return { texto: ajusteDe(ok.data, d.documento), cambio: true, avisadas };
```

  (`findLast` está en Node 22. Si `tsc` no lo conoce por el `lib` del `tsconfig`, `[...antes.fondos].reverse().find(…)`.)

- [ ] **Paso 3e: `src/lib/alumna/textos-pendientes.ts`** (nuevo)

```ts
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { setting, student } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { UserFacingError } from '@/lib/errors';
import { fondosTras } from '@/lib/legal/fondos';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts, textosDe, type LegalDocument, type LegalTexts } from '@/lib/legal/texts';

/*
 * Lo que la alumna tiene que aceptar cuando Términos o Privacidad cambiaron de fondo (bloque 6, pantalla `textos6`; spec
 * del panel, sección 11). Mientras tenga algo pendiente, la app solo le enseña esa pantalla (`TEXTOS_PATH`): «Acepto» o
 * «Acepto los dos»; «Ahora no» cierra su sesión y sus clases reservadas siguen en pie. Aceptar guarda la versión vigente
 * y cuándo (`student.terms_version`, `terms_accepted_at`). Quien aún no acepta nada (le falta «¿Cómo te llamas?») no
 * tiene pendientes: Tus datos se los pide.
 */

export const TEXTOS_PATH = '/textos';
export const MIENTRAS_LO_LEIAS = 'Mientras lo leías cambiamos algo más. Vuelve a leerlo.';
const TITULO = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad' } as const;

export type TextoPendiente = {
  documento: 'terminos' | 'privacidad';
  titulo: string;
  /** Desde cuándo vale (su último cambio de fondo): «Vale desde el 8 de diciembre». */
  desde: string;
  /** Los nombres de las partes que cambiaron (de todos sus cambios de fondo pendientes, sin repetir). */
  partes: string[];
  /** El texto completo de hoy, para leerlo ahí mismo. */
  texto: LegalDocument;
};
export type Pendientes = { version: string; pendientes: TextoPendiente[] };

function pendientesDe(t: LegalTexts, aceptada: string | null): TextoPendiente[] {
  if (aceptada === null) return [];
  const tras = fondosTras(t.fondos, aceptada, t.version);
  return (['terminos', 'privacidad'] as const).flatMap((documento) => {
    const suyos = tras.filter((f) => f.documento === documento);
    if (suyos.length === 0) return [];
    return [{ documento, titulo: TITULO[documento], desde: suyos.at(-1)!.desde, partes: [...new Set(suyos.flatMap((f) => f.cambiaron))], texto: t[documento] }];
  });
}

/** Para cada carga de la app: si la versión que aceptó no es la vigente, mira si hay algo que aceptar. */
export async function hayTextosPendientes(db: DbOrTx, aceptada: string | null): Promise<boolean> {
  if (aceptada === null) return false;
  const [row] = await db.select({ version: sql<string | null>`${setting.value}->>'version'` }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
  if ((row?.version ?? DEFAULT_LEGAL_TEXTS.version) === aceptada) return false;
  return pendientesDe(await getLegalTexts(db), aceptada).length > 0;
}

export async function textosPendientes(db: DbOrTx, studentId: string): Promise<Pendientes> {
  const [s] = await db.select({ aceptoEn: student.termsAcceptedAt, version: student.termsVersion }).from(student).where(eq(student.id, studentId));
  const t = await getLegalTexts(db);
  return { version: t.version, pendientes: s?.aceptoEn ? pendientesDe(t, s.version) : [] };
}

const aceptarSchema = z.object({ version: z.string().min(1).max(40), documentos: z.array(z.enum(['terminos', 'privacidad'])).min(1).max(2) });

/**
 * «Acepto» o «Acepto los dos». Llega la versión que leyó y qué documentos vio: si mientras tanto cambió algo más, no se
 * acepta (`MIENTRAS_LO_LEIAS`) y la pantalla vuelve a leer. Sin nada pendiente (doble toque), no hace nada.
 */
export async function aceptarTextos(db: Db, studentId: string, raw: unknown, now: Date): Promise<{ aceptados: ('terminos' | 'privacidad')[] }> {
  const r = aceptarSchema.safeParse(raw);
  if (!r.success) throw new UserFacingError('Revisa los datos.');
  return inBookingTx(db, async (tx) => {
    // Quien guarda un cambio de fondo bloquea la fila (`for update`): aquí se espera a que termine y se lee lo nuevo.
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY)).for('share');
    const t = row ? textosDe(row.value) : DEFAULT_LEGAL_TEXTS;
    const [s] = await tx.select({ aceptoEn: student.termsAcceptedAt, version: student.termsVersion }).from(student).where(eq(student.id, studentId)).for('update');
    const pendientes = s?.aceptoEn ? pendientesDe(t, s.version) : [];
    if (pendientes.length === 0) return { aceptados: [] };
    const vio = new Set(r.data.documentos);
    if (r.data.version !== t.version || pendientes.some((p) => !vio.has(p.documento))) throw new UserFacingError(MIENTRAS_LO_LEIAS);
    await tx.update(student).set({ termsVersion: t.version, termsAcceptedAt: now }).where(eq(student.id, studentId));
    return { aceptados: pendientes.map((p) => p.documento) };
  });
}
```

  (Si `inBookingTx` toma los candados en otro orden que `guardarTexto`, aquí va el mismo: la fila del ajuste y luego la alumna. `guardarTexto` no bloquea alumnas.)

- [ ] **Paso 3f: la app solo enseña la pantalla de aceptar.**
  - `src/lib/alumna/student.ts`: `Alumna` suma `/** Términos o Privacidad cambiaron de fondo y aún no los acepta (bloque 6): la app solo le enseña \`/textos\`. */ textosPendientes: boolean;` y `loadAlumna` lo llena con `textosPendientes: row.termsAcceptedAt !== null && (await hayTextosPendientes(db, row.termsVersion)),`.
  - `src/lib/alumna/session.ts`, `requireAlumna`: después del `redirect('/entrar')`, `if (alumna.textosPendientes) redirect(TEXTOS_PATH);`.
  - `src/app/alumna/(app)/layout.tsx`: después del bloque de `firstTime`:

```ts
  if (alumna.textosPendientes) {
    // Cambiaron los Términos o la Privacidad: primero los acepta, y de ahí de regreso a donde iba.
    const volver = safeReturn((await headers()).get(ALUMNA_PATH_HEADER));
    redirect(volver === '/' ? TEXTOS_PATH : `${TEXTOS_PATH}?volver=${encodeURIComponent(volver)}`);
  }
```

  - `src/lib/alumna/action.ts`: `Options` suma `/** La pantalla de aceptar los textos (leerlos y aceptarlos) corre aunque tenga textos pendientes. */ allowTextosPendientes?: boolean;` y, después de la línea de `profileComplete`: `if (alumna.textosPendientes && !opts.allowTextosPendientes) return { ok: false, message: 'Primero acepta los textos que cambiaron.' };`.
  - **La página `/textos`** (`src/app/alumna/textos/page.tsx`, fuera de `(app)` como `entrar`, para no dar vueltas con el layout) la hace el plan de las pantallas, con el dibujo `textos6`: lee con `getAlumna` (no `requireAlumna`), y «Ahora no» cierra la sesión con Better Auth desde el cliente. Esta tarea no la hace. Las rutas de la alumna ya pasan a `/alumna/...` solas: `host.ts` no cambia.

- [ ] **Paso 4: Correr las pruebas**

Run: `P test tests/legal-fondos.test.ts tests/equipo-textos.test.ts tests/alumna-textos-pendientes.test.ts tests/alumna-session.test.ts tests/legal-texts.test.ts tests/avisos-canales.test.ts tests/avisos-bandeja-vista.test.ts tests/alumna-profile.test.ts`
Expected: PASS. Después, `P test` entero: si alguna prueba arma un `Alumna` a mano, suma `textosPendientes: false`.

- [ ] **Paso 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/legal/texts.ts src/lib/legal/fondos.ts src/lib/booking/notices.ts src/lib/avisos/canales.ts src/lib/avisos/bandeja-vista.ts src/lib/equipo/textos.ts src/lib/alumna/textos-pendientes.ts src/lib/alumna/student.ts src/lib/alumna/session.ts src/lib/alumna/action.ts "src/app/alumna/(app)/layout.tsx" tests/legal-fondos.test.ts tests/equipo-textos.test.ts tests/alumna-textos-pendientes.test.ts tests/alumna-session.test.ts tests/avisos-canales.test.ts tests/avisos-bandeja-vista.test.ts
git commit -m "Panel: textos legales por documento; un cambio de fondo de Términos o Privacidad guarda qué partes cambiaron y la alumna lo acepta al entrar; el del permiso de salud avisa en la campana (bloque 6)"
```

---

### Tarea 4: Ícono de la app (cuatro opciones; el manifiesto, los avisos y el ícono del iPhone usan el elegido)

Ajustes › Ícono de la app (dibujo del bloque 3, p13 y p14; decisión 7). El ajuste nuevo `iconoApp` vive en `setting`, fuera de `SETTING_SCHEMAS`, como las reglas. Puede ser `tierra` (el de hoy), `marfil`, `arena` o `carbon`, y trae su **marca**. Leer y guardar piden `textos.editar`. Los colores salen del dibujo (`fuente\p3-linea.css`):

| Opción | Fondo | La Ü |
|---|---|---|
| `tierra` | `#9c5449` | `#fffdf8` |
| `marfil` | `#f9f3e8` | `#9c5449` |
| `arena` | `#d6ccb6` | `#2c2c2c` |
| `carbon` | `#2c2c2c` | `#f9f3e8` |

**Los archivos.** Los PNG de las cuatro se generan una vez con `scripts/hacer-iconos.ts` y van al repo (`public/reservas/`).

- **Tierra** conserva sus nombres de hoy (`icono-192.png`, `icono-512.png` e `icono-maskable-512.png`) y suma `icono-apple.png` (180 px).
- **Las otras tres** llevan su nombre al final: `icono-192-marfil.png`, …, `icono-apple-carbon.png`.

Cada opción tiene direcciones propias porque Chrome trata la dirección de un ícono como inmutable: un ícono nuevo necesita una dirección nueva (ver abajo).

**Qué lee el elegido:**

- **El manifiesto de la alumna** (`src/app/alumna/manifest.webmanifest/route.ts`): hoy es una constante. Pasa a leer el ajuste en cada petición (`force-dynamic`). Su `Cache-Control` sigue en una hora, porque Chrome lo revisa a lo más una vez al día.
- **El service worker** (`src/app/alumna/sw.js/route.ts`, `no-cache`): el ícono de sus avisos. Al cambiar el ícono cambian los bytes del worker; el navegador instala el nuevo y `skipWaiting` lo pone al momento.
- **El ícono del iPhone:** `src/app/apple-icon.png` es de la raíz, así que Next pone `<link rel="apple-touch-icon" href="/apple-icon.png?…">` también en las páginas de la alumna.
  - Por su dirección, `src/proxy.ts` (con `routeFor`) trae ahora `/apple-icon.png` de una ruta nueva, `src/app/alumna/icono-apple/route.ts`, que entrega el PNG elegido.
  - La carpeta no se llama `apple-icon.png` para que Next no la tome por su archivo de metadatos.
  - Por la dirección del panel, `/apple-icon.png` sigue siendo el del panel.

Sin ajuste o con un valor que no es una de las cuatro, todos dan el de tierra. Si la base no responde, el worker y el ícono del iPhone dan el de tierra y el manifiesto da 503 sin caché, para que Chrome se quede con el que tiene (revisión de calidad de la 2.4, M-3).

**Quien ya instaló la app** (revisado el 2026-12-07 en la documentación vigente):

- **Android (Chrome):** al abrir la app, si pasaron 24 horas desde la última revisión, Chrome vuelve a leer el manifiesto. Si cambió un ícono, rehace la app instalada cuando todas sus ventanas están cerradas y el teléfono está cargando y en WiFi, «en uno o dos días». Si cambió más del 10 % de los píxeles del ícono, Chrome le pregunta a la persona si acepta el cambio. Desde 2026 ya no pide que la dirección del ícono cambie para notarlo, pero sigue tratando las direcciones como inmutables: por eso cada opción tiene las suyas. Fuentes: web.dev, «How Chrome handles updates to the web app manifest» (https://web.dev/articles/manifest-updates), y Chrome for Developers, «Improvements to web app updates» (https://developer.chrome.com/blog/improvements-to-web-app-updates, 21 de enero de 2026).
- **Computadora (Chrome 144 y después):** sale «Revisar actualización de la app» en el menú de los tres puntos; la persona puede ignorarlo.
- **iPhone:** Apple no lo documenta. El reporte abierto de WebKit (https://bugs.webkit.org/show_bug.cgi?id=216197) dice que el ícono de la pantalla de inicio **no cambia**: hay que quitar la app y volverla a agregar.
- **El ícono de los avisos** sí cambia en todas: el navegador lo pide cada vez que enseña un aviso (https://notifications.spec.whatwg.org/), y el worker nuevo ya trae el elegido.
- **MDN** no dice nada de esto.

Esto se anota en la spec 2A (paso 6), y la pantalla de Ícono lo debe decir (plan de Ajustes de la ola 3c).

**Files:**
- Create: `src/lib/ajustes/icono.ts` (`ICONOS_APP`, `IconoApp`, `ICONO_APP_KEY`, `ICONO_DE_INICIO`, `NOMBRE_ICONO`, `esIconoApp`, `archivosIcono`, `iconoParaServir`)
- Create: `src/lib/equipo/icono.ts` (`leerIcono`, `guardarIcono`)
- Create: `src/lib/alumna/manifiesto.ts` (`manifiestoAlumna`)
- Modify: `src/app/alumna/manifest.webmanifest/route.ts`, `src/lib/alumna/service-worker.ts` (`serviceWorker(icono)`), `src/app/alumna/sw.js/route.ts`
- Create: `src/app/alumna/icono-apple/route.ts`
- Modify: `src/lib/alumna/host.ts` (`/apple-icon.png` por la dirección de la alumna)
- Modify: `scripts/hacer-iconos.ts`; Create (generados): `public/reservas/icono-apple.png` y los 12 de `marfil`, `arena` y `carbon`
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (el renglón del manifiesto)
- Test: `tests/ajustes-icono.test.ts` (nuevo), `tests/alumna-host.test.ts`, `tests/e2e/instalable.alumna.ts`; `tests/alumna-sw.test.ts` no cambia y debe seguir en verde

- [ ] **Paso 1: Generar los PNG**

`scripts/hacer-iconos.ts` queda así (lo del panel sigue en tierra y no cambia):

```ts
/**
 * Íconos a partir del dibujo elegido («La diéresis en tierra», ícono B). Se corre a mano cuando cambie:
 *   pnpm exec tsx scripts/hacer-iconos.ts
 * - icon.svg y favicon.ico (pestaña del panel, 16 a 48 px): la Ü gruesa, en tierra, que se lee en chico.
 * - apple-icon.png (180 px, el del panel): la Ü del logo en tierra, a sangre, porque iOS redondea las esquinas.
 * - public/reservas/: los de la app de las alumnas en las cuatro opciones de Ajustes › Ícono (src/lib/ajustes/icono.ts):
 *   icono-192, icono-512, icono-maskable-512 e icono-apple (180), con «-marfil», «-arena» o «-carbon» al final; tierra,
 *   sin nada (sus nombres de siempre: quien ya instaló la app los tiene guardados).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const TIERRA = '#9c5449';
const MARFIL = '#fffdf8';
/** Fondo y Ü de cada opción (dibujo del bloque 3, p13; fuente\p3-linea.css). */
const OPCIONES = {
  tierra: { fondo: TIERRA, u: MARFIL },
  marfil: { fondo: '#f9f3e8', u: '#9c5449' },
  arena: { fondo: '#d6ccb6', u: '#2c2c2c' },
  carbon: { fondo: '#2c2c2c', u: '#f9f3e8' },
} as const;

const svg = (radius: number, inside: string, fondo: string = TIERRA) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${fondo}"/>${inside}</svg>\n`;

const thick = `<path d="M160 226v80a96 96 0 0 0 192 0v-80" fill="none" stroke="${MARFIL}" stroke-width="54" stroke-linecap="round"/><circle cx="198" cy="118" r="35" fill="${MARFIL}"/><circle cx="314" cy="118" r="35" fill="${MARFIL}"/>`;
// El trazo de la Ü del logo, centrado con 116 de margen (ver scripts/icono-u.txt).
const trazo = readFileSync(new URL('./icono-u.txt', import.meta.url), 'utf8').trim();
const letter = (color: string = MARFIL) => `<g fill="${color}">${trazo}</g>`;

const app = (name: string) => new URL(`../src/app/${name}`, import.meta.url);
const reservas = (name: string) => new URL(`../public/reservas/${name}`, import.meta.url);

/** ICO con una imagen PNG por tamaño. */
function ico(images: { size: number; png: Buffer }[]) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size, o);
    head.writeUInt8(size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

async function main() {
  const tab = svg(112, thick);
  writeFileSync(app('icon.svg'), tab);
  const sizes = [16, 32, 48];
  writeFileSync(app('favicon.ico'), ico(await Promise.all(sizes.map(async (size) => ({ size, png: await sharp(Buffer.from(tab), { density: 300 }).resize(size, size).png().toBuffer() })))));
  writeFileSync(app('apple-icon.png'), await sharp(Buffer.from(svg(0, letter())), { density: 150 }).resize(180, 180).png().toBuffer());

  // La app de las alumnas (src/app/alumna/manifest.webmanifest y su apple-icon): la Ü del logo, a sangre.
  mkdirSync(reservas(''), { recursive: true });
  for (const [nombre, { fondo, u }] of Object.entries(OPCIONES)) {
    const fin = nombre === 'tierra' ? '' : `-${nombre}`;
    const full = Buffer.from(svg(0, letter(u), fondo));
    for (const size of [192, 512]) {
      writeFileSync(reservas(`icono-${size}${fin}.png`), await sharp(full, { density: 300 }).resize(size, size).png().toBuffer());
    }
    // «maskable»: Android la recorta en círculo o en gota, así que la Ü va más chica (al 75 %) y al centro.
    const masked = Buffer.from(svg(0, `<g transform="translate(64 64) scale(0.75)">${letter(u)}</g>`, fondo));
    writeFileSync(reservas(`icono-maskable-512${fin}.png`), await sharp(masked, { density: 300 }).resize(512, 512).png().toBuffer());
    // El del iPhone (apple-touch-icon), como el del panel: 180 px.
    writeFileSync(reservas(`icono-apple${fin}.png`), await sharp(full, { density: 150 }).resize(180, 180).png().toBuffer());
  }
}
void main();
```

Run:

```bash
P exec tsx scripts/hacer-iconos.ts
git status --short src/app public/reservas
```

Expected: 13 archivos nuevos (`??`):

- `icono-apple.png`;
- de cada una de `marfil`, `arena` y `carbon`: `icono-192-…`, `icono-512-…`, `icono-maskable-512-…` e `icono-apple-…`.

Los de tierra y los del panel (`icon.svg`, `favicon.ico`, `apple-icon.png` y los tres `icono-*.png` de hoy) no deben salir como cambiados. Si salen con `M` (otra versión de sharp da otros bytes del mismo dibujo), se regresan: `git checkout -- <esos archivos>`. Quien ya instaló la app los tiene guardados con esos bytes.

Abrir los 16 PNG de `public/reservas/` y compararlos con la p13 del dibujo (`node herramientas\arma.cjs` en la carpeta del panel). La Ü no debe quedar cortada en el maskable.

- [ ] **Paso 2: Escribir las pruebas que fallan**

```ts
// tests/ajustes-icono.test.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { ICONOS_APP, ICONO_APP_KEY, archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { manifiestoAlumna } from '@/lib/alumna/manifiesto';
import { SERVICE_WORKER, serviceWorker } from '@/lib/alumna/service-worker';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as icono from '@/lib/equipo/icono';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';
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
const leerIcono = red(icono.leerIcono);
const guardarIcono = red(icono.guardarIcono);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

/** Ancho y alto de un PNG: los lee del encabezado IHDR (bytes 16 a 23). */
const medidas = (src: string) => {
  const png = readFileSync(path.join(process.cwd(), 'public', src));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

describe('los archivos de cada opción', () => {
  it('tierra conserva sus nombres de siempre; las otras llevan el suyo; todos existen con su tamaño', () => {
    expect(ICONOS_APP).toEqual(['tierra', 'marfil', 'arena', 'carbon']);
    expect(archivosIcono('tierra')).toEqual({ i192: '/reservas/icono-192.png', i512: '/reservas/icono-512.png', maskable: '/reservas/icono-maskable-512.png', apple: '/reservas/icono-apple.png' });
    expect(archivosIcono('carbon').maskable).toBe('/reservas/icono-maskable-512-carbon.png');
    for (const i of ICONOS_APP) {
      const a = archivosIcono(i);
      expect(medidas(a.i192), a.i192).toEqual([192, 192]);
      expect(medidas(a.i512), a.i512).toEqual([512, 512]);
      expect(medidas(a.maskable), a.maskable).toEqual([512, 512]);
      expect(medidas(a.apple), a.apple).toEqual([180, 180]);
    }
  });
});

describe('leer y guardar el ícono', () => {
  it('sin guardar, el de tierra; Gerencia elige otro y el manifiesto y los avisos usan el elegido', async () => {
    const l = await leerIcono(db, g);
    expect(l.icono).toBe('tierra');
    expect(l.opciones.map((o) => [o.icono, o.nombre])).toEqual([
      ['tierra', 'la Ü sobre tierra'], ['marfil', 'la Ü sobre marfil'], ['arena', 'la Ü sobre arena'], ['carbon', 'la Ü sobre carbón'],
    ]);
    expect(manifiestoAlumna(await iconoParaServir(db)).icons.map((i) => i.src)).toEqual(['/reservas/icono-192.png', '/reservas/icono-512.png', '/reservas/icono-maskable-512.png']);
    const r = await guardarIcono(db, g, { icono: 'marfil', marca: l.marca }, NOW);
    expect(r).toMatchObject({ icono: 'marfil', cambio: true });
    expect(await iconoParaServir(db)).toBe('marfil');
    const m = manifiestoAlumna(await iconoParaServir(db));
    expect(m.icons).toEqual([
      { src: '/reservas/icono-192-marfil.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/reservas/icono-512-marfil.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/reservas/icono-maskable-512-marfil.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
    // Lo demás del manifiesto no cambia.
    expect(m).toMatchObject({ id: '/', name: 'LÜMA Pilates', short_name: 'LÜMA', start_url: '/', scope: '/', display: 'standalone', background_color: '#f9f3e8', theme_color: '#f9f3e8' });
    expect(serviceWorker('marfil')).toContain("const ICON = '/reservas/icono-192-marfil.png';");
    expect(SERVICE_WORKER).toBe(serviceWorker('tierra'));
    const bitacora = (await db.select().from(auditLog).where(eq(auditLog.entity, 'icono'))).map((a) => a.summary);
    expect(bitacora).toEqual(['Cambió el ícono de la app: la Ü sobre marfil']);
    expect(bitacora[0]).not.toMatch(A_LA_ALUMNA);
  });

  it('solo una de las cuatro; la marca de antes choca y trae lo nuevo; el mismo no escribe', async () => {
    const l = await leerIcono(db, g);
    await expect(guardarIcono(db, g, { icono: 'rojo' as never, marca: l.marca }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'icono' });
    await expect(guardarIcono(db, g, { icono: 'Marfil' as never, marca: l.marca }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY))).toEqual([]);
    await guardarIcono(db, g, { icono: 'arena', marca: l.marca }, NOW);
    await expect(guardarIcono(db, g, { icono: 'carbon', marca: l.marca }, NOW)).rejects.toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { icono: 'arena' } });
    const l2 = await leerIcono(db, g);
    const [antes] = await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY));
    expect(await guardarIcono(db, g, { icono: 'arena', marca: l2.marca }, NOW)).toMatchObject({ icono: 'arena', cambio: false });
    const [despues] = await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY));
    expect(despues.version).toBe(antes.version);
    expect(await db.select().from(auditLog).where(eq(auditLog.entity, 'icono'))).toHaveLength(1);
  });

  it('Recepción y la coach no lo leen ni lo cambian', async () => {
    const l = await leerIcono(db, g);
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(leerIcono(db, e)).rejects.toThrow(SIN_PERMISO);
      await expect(guardarIcono(db, e, { icono: 'marfil', marca: l.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
  });

  it('lo guardado que no es una de las cuatro se sirve como tierra (y se anota)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'rojo' });
      expect(await iconoParaServir(db)).toBe('tierra');
      expect((await leerIcono(db, g)).icono).toBe('tierra');
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
```

En `tests/alumna-host.test.ts`:

- en «qué se sirve por la dirección de la alumna», la lista de `%s muestra %s` suma `['/apple-icon.png', '/alumna/icono-apple'],`;
- en «qué se sirve por la dirección del panel», la lista de `%s pasa igual` suma `'/apple-icon.png'`, con este comentario arriba: «/apple-icon.png pasa: es el del panel (src/app/apple-icon.png)».

En `tests/e2e/instalable.alumna.ts`, en la prueba del manifiesto, después del `for` de los íconos:

```ts
    // El del iPhone (apple-touch-icon): por la dirección de la alumna, el ícono elegido en Ajustes.
    const apple = await pedir(page, '/apple-icon.png');
    expect(apple.status).toBe(200);
    expect(apple.type).toContain('image/png');
```

- [ ] **Paso 3: Correrlas y ver que fallan**

Run: `P test tests/ajustes-icono.test.ts tests/alumna-host.test.ts`
Expected: FAIL (`@/lib/ajustes/icono`, `@/lib/equipo/icono` y `@/lib/alumna/manifiesto` no existen; `/apple-icon.png` pasa igual por la dirección de la alumna).

- [ ] **Paso 4: Implementación**

```ts
// src/lib/ajustes/icono.ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';

/*
 * El ícono de la app de las alumnas (Ajustes › Ícono, dibujo del bloque 3, p13 y p14; plan de la 2b, rama 2,
 * decisión 7): la Ü sobre una de cuatro. Los PNG los hace scripts/hacer-iconos.ts y viven en public/reservas/. Cada
 * opción tiene direcciones propias: Chrome trata la dirección de un ícono como inmutable.
 */

export const ICONOS_APP = ['tierra', 'marfil', 'arena', 'carbon'] as const;
export type IconoApp = (typeof ICONOS_APP)[number];
export const ICONO_APP_KEY = 'iconoApp';
export const ICONO_DE_INICIO: IconoApp = 'tierra';
export const NOMBRE_ICONO: Readonly<Record<IconoApp, string>> = {
  tierra: 'la Ü sobre tierra',
  marfil: 'la Ü sobre marfil',
  arena: 'la Ü sobre arena',
  carbon: 'la Ü sobre carbón',
};

export const esIconoApp = (v: unknown): v is IconoApp => typeof v === 'string' && (ICONOS_APP as readonly string[]).includes(v);

/** Las direcciones de los PNG de una opción. Tierra, las de siempre (quien ya instaló la app las tiene guardadas). */
export function archivosIcono(icono: IconoApp) {
  const fin = icono === 'tierra' ? '' : `-${icono}`;
  return {
    i192: `/reservas/icono-192${fin}.png`,
    i512: `/reservas/icono-512${fin}.png`,
    maskable: `/reservas/icono-maskable-512${fin}.png`,
    apple: `/reservas/icono-apple${fin}.png`,
  };
}

/** El elegido. Sin fila, tierra; lo guardado que no es una de las cuatro, tierra (y se anota). */
export async function leerIconoApp(db: DbOrTx): Promise<IconoApp> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, ICONO_APP_KEY));
  if (!row) return ICONO_DE_INICIO;
  if (esIconoApp(row.value)) return row.value;
  console.error('[ícono] lo guardado no es una de las cuatro opciones; va el de tierra');
  return ICONO_DE_INICIO;
}

/** Para el service worker y el ícono del iPhone: si la base no responde, el de tierra, no un error. El manifiesto no:
 * con la base caída da 503 (respuestaManifiesto, en src/lib/alumna/manifiesto.ts). */
export async function iconoParaServir(db: DbOrTx): Promise<IconoApp> {
  try {
    return await leerIconoApp(db);
  } catch (err) {
    console.error('[ícono] no se pudo leer el elegido; va el de tierra', err);
    return ICONO_DE_INICIO;
  }
}
```

```ts
// src/lib/equipo/icono.ts
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { ICONOS_APP, ICONO_APP_KEY, ICONO_DE_INICIO, NOMBRE_ICONO, archivosIcono, esIconoApp, leerIconoApp, type IconoApp } from '@/lib/ajustes/icono';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/* Ajustes › Ícono de la app. Leer y guardar piden `textos.editar` (decisión 11). */

const REVISA = 'Revisa los datos.';
export type LecturaIcono = { icono: IconoApp; opciones: { icono: IconoApp; nombre: string; vista: string }[]; marca: string };
export type IconoGuardado = LecturaIcono & { cambio: boolean };

const lecturaDe = (icono: IconoApp): LecturaIcono => ({
  icono,
  opciones: ICONOS_APP.map((i) => ({ icono: i, nombre: NOMBRE_ICONO[i], vista: archivosIcono(i).i192 })),
  marca: marcaDe(icono),
});

export async function leerIcono(db: DbOrTx, e: Equipo): Promise<LecturaIcono> {
  puede(e, 'textos.editar');
  return lecturaDe(await leerIconoApp(db));
}

const guardarIconoSchema = z.object({
  icono: z.enum(ICONOS_APP, { error: REVISA }),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

export async function guardarIcono(db: Db, e: Equipo, raw: { icono: IconoApp; marca: string }, now: Date): Promise<IconoGuardado> {
  puede(e, 'textos.editar');
  const d = parseInput(guardarIconoSchema, raw);
  return inBookingTx(db, async (tx) => {
    await tx.insert(setting).values({ key: ICONO_APP_KEY, value: ICONO_DE_INICIO }).onConflictDoNothing({ target: setting.key });
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, ICONO_APP_KEY)).for('update');
    const antes = esIconoApp(row.value) ? row.value : ICONO_DE_INICIO;
    if (marcaDe(antes) !== d.marca) throw new CambioMientrasError(lecturaDe(antes));
    if (antes === d.icono) return { ...lecturaDe(antes), cambio: false };
    await tx.update(setting).set({ value: d.icono, version: sql`${setting.version} + 1`, updatedBy: e.id, updatedAt: now }).where(eq(setting.key, ICONO_APP_KEY));
    await logAudit(tx, { actorId: e.id, action: 'icono.cambiar', entity: 'icono', entityId: d.icono, summary: `Cambió el ícono de la app: ${NOMBRE_ICONO[d.icono]}` });
    return { ...lecturaDe(d.icono), cambio: true };
  });
}
```

```ts
// src/lib/alumna/manifiesto.ts
import { archivosIcono, type IconoApp } from '@/lib/ajustes/icono';

/** El manifiesto de la app instalable, con el ícono elegido en Ajustes. Lo sirve src/app/alumna/manifest.webmanifest. */
export function manifiestoAlumna(icono: IconoApp) {
  const a = archivosIcono(icono);
  return {
    name: 'LÜMA Pilates',
    short_name: 'LÜMA',
    description: 'Reserva tus clases de Pilates Reformer en LÜMA, Cancún.',
    lang: 'es-MX',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f9f3e8',
    theme_color: '#f9f3e8',
    icons: [
      { src: a.i192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: a.i512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: a.maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
```

`src/app/alumna/manifest.webmanifest/route.ts` queda así:

```ts
// El manifiesto de la app instalable. Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde
// /manifest.webmanifest. Por la del panel, esa dirección da el del panel (src/app/manifest.ts).
// Lleva el ícono elegido en Ajustes › Ícono: se lee en cada petición. Una hora de caché basta: Chrome revisa el
// manifiesto de una app instalada a lo más una vez al día.
import { db } from '@/db';
import { iconoParaServir } from '@/lib/ajustes/icono';
import { manifiestoAlumna } from '@/lib/alumna/manifiesto';

export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(JSON.stringify(manifiestoAlumna(await iconoParaServir(db))), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
```

En `src/lib/alumna/service-worker.ts`:

- el import de arriba suma `import { archivosIcono, ICONO_DE_INICIO, type IconoApp } from '@/lib/ajustes/icono';`;
- `export const SERVICE_WORKER = \`` pasa a ser `export const serviceWorker = (icono: IconoApp) => \``;
- el renglón `const ICON = '/reservas/icono-192.png';` pasa a ser `const ICON = '${archivosIcono(icono).i192}';`;
- después del cierre del template (`` `; ``), se suma:

```ts

/** El de tierra: el de siempre, para las pruebas y por si la base no responde. */
export const SERVICE_WORKER = serviceWorker(ICONO_DE_INICIO);
```

Y el comentario de arriba del archivo suma: «El ícono de los avisos es el elegido en Ajustes › Ícono: al cambiarlo, cambian los bytes del worker y el navegador instala el nuevo.»

`src/app/alumna/sw.js/route.ts` queda así:

```ts
// El service worker de la app de las alumnas: «Sin conexión» y los avisos de la app (src/lib/alumna/service-worker.ts).
// Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde /sw.js. Lleva el ícono elegido en Ajustes.
import { db } from '@/db';
import { iconoParaServir } from '@/lib/ajustes/icono';
import { serviceWorker } from '@/lib/alumna/service-worker';

export const dynamic = 'force-dynamic';

export async function GET() {
  // no-cache: el navegador revisa en cada visita si cambió.
  return new Response(serviceWorker(await iconoParaServir(db)), { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
```

```ts
// src/app/alumna/icono-apple/route.ts
// El ícono del iPhone (apple-touch-icon) de la app de las alumnas. Next pone /apple-icon.png (src/app/apple-icon.png,
// el del panel) en todas las páginas; por la dirección de la alumna, src/proxy.ts lo trae aquí y sale el elegido en
// Ajustes › Ícono. La carpeta no se llama «apple-icon.png» para que Next no la tome por su archivo de metadatos.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';

export const dynamic = 'force-dynamic';

export async function GET() {
  const png = await readFile(path.join(process.cwd(), 'public', archivosIcono(await iconoParaServir(db)).apple));
  // no-cache: el iPhone lo pide al agregar la app a la pantalla de inicio; que tome el elegido de ese momento.
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' } });
}
```

En `src/lib/alumna/host.ts`, después de `ALUMNA_ONLY_FILES`:

```ts
/**
 * Los archivos que por la dirección de la alumna salen de otra ruta: /apple-icon.png (el ícono del iPhone que Next
 * pone en todas las páginas) da el elegido en Ajustes › Ícono. Por la del panel, el del panel.
 */
const ALUMNA_OTRA_RUTA = new Map([['/apple-icon.png', '/alumna/icono-apple']]);
```

y en `routeFor`, antes del renglón `if (ALUMNA_FILES.has(path)) …`:

```ts
  const otra = ALUMNA_OTRA_RUTA.get(path);
  if (otra) return { kind: 'rewrite', to: otra };
```

- [ ] **Paso 5: Correr las pruebas**

Run: `P test tests/ajustes-icono.test.ts tests/alumna-host.test.ts tests/alumna-sw.test.ts tests/alumna-proxy.test.ts`
Expected: PASS. `alumna-sw` no cambia: `SERVICE_WORKER` es el de tierra, con el mismo ícono `'/reservas/icono-192.png'`.

Luego el navegador (con su `E2E_PORT` de la ruta): `P test:e2e tests/e2e/instalable.alumna.ts`
Expected: PASS, con `/apple-icon.png` en 200 e `image/png` por la dirección de la alumna.

- [ ] **Paso 6: Anotarlo en la spec 2A**

En `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, el renglón «Manifiesto con el ícono provisional (`scripts/hacer-iconos.ts`) hasta que elijan las dueñas.» pasa a ser:

```markdown
- Manifiesto con el ícono elegido en Ajustes › Ícono (la Ü sobre tierra, marfil, arena o carbón; los PNG los hace `scripts/hacer-iconos.ts`). El ícono de los avisos y el del iPhone (`/apple-icon.png` por la dirección de la alumna) también. **Quien ya la instaló** (documentación revisada el 2026-12-07): en Android, Chrome lo cambia solo, en uno o dos días, y si el dibujo cambia mucho le pregunta si lo acepta (web.dev, «How Chrome handles updates to the web app manifest»); en computadora sale «Revisar actualización de la app» en el menú; en iPhone no cambia hasta que quite la app y la vuelva a agregar (Apple no lo documenta; WebKit, reporte 216197). El de los avisos cambia en todas. El service worker es mínimo: recibe los avisos y enseña una pantalla de «sin conexión». No guarda el horario.
```

- [ ] **Paso 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add scripts/hacer-iconos.ts public/reservas src/lib/ajustes/icono.ts src/lib/equipo/icono.ts src/lib/alumna/manifiesto.ts src/app/alumna/manifest.webmanifest/route.ts src/lib/alumna/service-worker.ts src/app/alumna/sw.js/route.ts src/app/alumna/icono-apple/route.ts src/lib/alumna/host.ts docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md tests/ajustes-icono.test.ts tests/alumna-host.test.ts tests/e2e/instalable.alumna.ts
git status --short
git commit -m "Panel, Ajustes: el ícono de la app en cuatro opciones; el manifiesto, los avisos y el ícono del iPhone usan el elegido"
```

(`git status --short` antes del commit: nada de `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` ni los tres `icono-*.png` de tierra debe ir como cambiado.)

---

### Tarea 5: «Regresar a lo de su puesto» de una vez, con su «Deshacer»

Hoy «Volver a lo normal de…» (`src/app/panel/usuarios/[id]/permissions-card.tsx`, renglones 114 a 160) lo arma el navegador. Calcula lo que sobra y lo que falta contra la plantilla guardada (`extrasForRole` y `missingForRole` de `src/lib/permissions/describe.ts`, renglones 110 a 125). Después llama a `setPermissionAction` una vez por permiso, cada una en su transacción. Si una falla a la mitad, la persona queda a medias, y el «Deshacer» repite el mismo camino al revés. La sección 9 de la spec del panel pide «Regresar a lo de su puesto» de una vez, con «Deshacer» (decisión 8).

Esta tarea pone las dos piezas en el servidor, cada una en una sola transacción:

- `regresarAPuesto` deja a la persona con la plantilla **guardada** de su puesto (`getRoleTemplate`, no la de fábrica). Devuelve lo que tenía.
- `restaurarPermisos` es su «Deshacer»: la regresa a lo de antes, con la **marca** de lo que quedó (decisión 13 de la rama 1, por pieza). Si alguien le movió un permiso entre tanto, es «Alguien cambió esto mientras lo veías.» con lo de ahora en `actual`.

Las dos cuidan las mismas reglas que hoy cuida `setUserPermission` (`src/lib/permissions/service.ts`, renglones 108 a 150):

- **Su propio «Manejar las cuentas del equipo»:** nadie se lo quita a sí misma. Se queda sin avisar, como el interruptor con candado de la pantalla, que lo deja fuera de `toRemove`.
- **El último que maneja cuentas:** siempre queda alguien activo, que no sea Soporte, que maneje las cuentas.
- **Soporte:** la cuenta de Soporte no existe para el estudio: «No encontramos a esa persona.». Así lo de salud nunca le llega por aquí (`permisosDeSoporte` lo deja fuera, en `src/lib/permissions/reparto.ts`).
- **«Aprobar cambios de perfil»:** si se le quita, se cierran sus avisos de solicitudes (`closeApprovalNotifications`).

El candado es el de hoy: `lockAccountAdmin`, y luego `assertActorStillCan`.

La pantalla (el botón y el aviso «Listo. {Nombre} volvió a lo de {puesto}.») es del plan de Ajustes. Aquí solo el servidor. La acción va en la tarea 7.

**Files:**
- Create: `src/lib/permissions/puesto.ts` (`regresarAPuesto`, `restaurarPermisos`, `PermisosDe`, `Regreso`, `SIN_PUESTO`)
- Test: `tests/permisos-puesto.test.ts` (nuevo)

Sin cambios en `service.ts`: se usan sus piezas exportadas (`assertCan`, `lockAccountAdmin`, `assertActorStillCan`, `getUserPermissions`, `countActiveHolders`, `getRoleTemplate`). Tampoco cambia `permissions-card.tsx`: la cambia el plan de pantallas.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/permisos-puesto.test.ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, roleTemplate, user } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import type { PermissionKey, RoleKey } from '@/lib/permissions/catalog';
import { SIN_PUESTO, regresarAPuesto, restaurarPermisos } from '@/lib/permissions/puesto';
import { getUserPermissions, setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const NO_ESTA = 'No encontramos a esa persona.';
const ULTIMA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const permisosDe = async (id: string) => [...(await getUserPermissions(db, id))].sort();
/** Cambia la plantilla guardada de un puesto (lo que hace Gerencia en Permisos): manda sobre la de fábrica. */
async function plantilla(role: RoleKey, keys: PermissionKey[]) {
  await db.delete(roleTemplate).where(eq(roleTemplate.role, role));
  if (keys.length) await db.insert(roleTemplate).values(keys.map((permissionKey) => ({ role, permissionKey })));
}
async function mensaje(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return 'no falló';
}

describe('regresarAPuesto', () => {
  it('deja a la persona con la plantilla guardada de su puesto, de una vez, y devuelve lo que tenía', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'web.publicar', 'saldo.ajustar'] });
    await plantilla('recepcion', ['clases.ver_todas', 'alumnas.ver']);

    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });
    expect(r).toMatchObject({ nombre: 'Vero', puesto: 'Recepción', cambios: 3 });
    // En el orden del catálogo.
    expect(r.antes.permisos).toEqual(['web.publicar', 'clases.ver_todas', 'saldo.ajustar']);
    expect(r.ahora.permisos).toEqual(['clases.ver_todas', 'alumnas.ver']);
    expect(r.ahora.marca).not.toBe(r.antes.marca);
    expect(await permisosDe(vero.id)).toEqual(['alumnas.ver', 'clases.ver_todas']);

    const bitacora = await db.select().from(auditLog);
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0]).toMatchObject({ actorId: gerencia.id, action: 'permiso.puesto', entity: 'user', entityId: vero.id, summary: 'Regresó a Vero a lo de Recepción' });
  });

  it('si ya está como su puesto no cambia nada ni deja bitácora; dos veces seguidas da lo mismo', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    await regresarAPuesto(db, gerencia, { userId: vero.id });
    const otra = await regresarAPuesto(db, gerencia, { userId: vero.id });
    expect(otra.cambios).toBe(0);
    expect(otra.antes).toEqual(otra.ahora);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('a sí misma no se quita «Manejar las cuentas del equipo»: se queda sin avisar', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await plantilla('duena', ['estudio.ver']);
    const r = await regresarAPuesto(db, gerencia, { userId: gerencia.id });
    expect(r.ahora.permisos).toEqual(['estudio.ver', 'cuentas.gestionar']);
    expect(await permisosDe(gerencia.id)).toEqual(['cuentas.gestionar', 'estudio.ver']);
  });

  it('siempre queda alguien activo que maneja las cuentas (Soporte no cuenta)', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const ana = await makeMember(db, { name: 'Ana', role: 'duena' });
    const antes = await permisosDe(ana.id);
    await plantilla('duena', ['estudio.ver']);
    expect(await mensaje(regresarAPuesto(db, soporte, { userId: ana.id }))).toBe(ULTIMA);
    expect(await permisosDe(ana.id)).toEqual(antes);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('a la cuenta de Soporte no la toca (ni le llega lo de salud), ni a quien no existe', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true, permissions: ['estudio.ver'] });
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: soporte.id }))).toBe(NO_ESTA);
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: 'no-existe' }))).toBe(NO_ESTA);
    expect(await permisosDe(soporte.id)).toEqual(['estudio.ver']);
  });

  it('sin puesto no hay a dónde regresar', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const sinPuesto = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    await db.update(user).set({ role: null }).where(eq(user.id, sinPuesto.id));
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: sinPuesto.id }))).toBe(SIN_PUESTO);
    expect(await permisosDe(sinPuesto.id)).toEqual(['web.publicar']);
  });

  it('pide «Manejar las cuentas del equipo», también si se lo quitaron después de entrar', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const vero = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    expect(await mensaje(regresarAPuesto(db, recepcion, { userId: vero.id }))).toBe(SIN_PERMISO);
    const gerencia = await makeMember(db, { role: 'duena' });
    const otra = await makeMember(db, { role: 'duena' });
    await setUserPermission(db, otra, gerencia.id, 'cuentas.gestionar', false);
    // Su sesión todavía dice que puede; la base, no.
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: vero.id }))).toBe(SIN_PERMISO);
    expect(await permisosDe(vero.id)).toEqual(['web.publicar']);
  });

  it('quitarle «Aprobar cambios de perfil» cierra sus avisos de solicitudes', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion', permissions: ['perfil.aprobar'] });
    await db.insert(notification).values({ userId: mary.id, message: 'Gaby pidió cambiar la presentación', href: '/panel/equipo/solicitudes/abc' });
    await regresarAPuesto(db, gerencia, { userId: mary.id });
    const [n] = await db.select().from(notification).where(eq(notification.userId, mary.id));
    expect(n.readAt).not.toBeNull();
  });
});

describe('restaurarPermisos («Deshacer»)', () => {
  it('la regresa a lo que tenía, con la marca de lo que quedó', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas', 'alumnas.ver']);
    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });

    const ahora = await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: r.antes.permisos, marca: r.ahora.marca });
    expect(ahora).toEqual(r.antes);
    expect(await permisosDe(vero.id)).toEqual(['clases.ver_todas', 'web.publicar']);
    const [, deshacer] = await db.select().from(auditLog).orderBy(auditLog.createdAt);
    expect(deshacer).toMatchObject({ action: 'permiso.puesto_deshacer', entityId: vero.id, summary: 'Deshizo el regreso de Vero a lo de su puesto' });
  });

  it('si alguien le movió un permiso entre tanto: «Alguien cambió esto mientras lo veías.» con lo de ahora', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });
    await setUserPermission(db, gerencia, vero.id, 'alumnas.ver', true);

    const err = await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: r.antes.permisos, marca: r.ahora.marca }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ permisos: ['clases.ver_todas', 'alumnas.ver'] });
    expect(await permisosDe(vero.id)).toEqual(['alumnas.ver', 'clases.ver_todas']);
  });

  it('cuida las mismas reglas: su propio permiso de cuentas, el último que maneja cuentas, Soporte y permisos que no existen', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const marcaDeGerencia = (await regresarAPuesto(db, gerencia, { userId: gerencia.id })).ahora.marca;
    // A sí misma: «Manejar las cuentas» se queda.
    const propia = await restaurarPermisos(db, gerencia, { userId: gerencia.id, permisos: ['estudio.ver'], marca: marcaDeGerencia });
    expect(propia.permisos).toEqual(['estudio.ver', 'cuentas.gestionar']);

    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: soporte.id, permisos: [], marca: 'x' }))).toBe(NO_ESTA);
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: gerencia.id, permisos: ['no.existe'], marca: propia.marca }))).toBe('Ese permiso no existe.');

    // Soporte quitándole las cuentas a la única persona que las maneja.
    await db.update(user).set({ active: false }).where(eq(user.id, gerencia.id));
    const ana = await makeMember(db, { name: 'Ana', role: 'duena' });
    const deAna = (await regresarAPuesto(db, soporte, { userId: ana.id })).ahora.marca;
    expect(await mensaje(restaurarPermisos(db, soporte, { userId: ana.id, permisos: ['estudio.ver'], marca: deAna }))).toBe(ULTIMA);
  });

  it('pide «Manejar las cuentas del equipo»', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    expect(await mensaje(restaurarPermisos(db, recepcion, { userId: recepcion.id, permisos: [], marca: 'x' }))).toBe(SIN_PERMISO);
  });
});

it('sus mensajes hablan de la persona, no a ella', () => {
  for (const m of [SIN_PUESTO, NO_ESTA, ULTIMA, 'Ese permiso no existe.']) expect(m).not.toMatch(A_LA_ALUMNA);
});
```

Notas de la prueba:

- **`syncCatalog` primero:** llena las plantillas de fábrica la primera vez, así que `getRoleTemplate` ya trae algo aunque no se llame a `plantilla`.
- **El orden del catálogo:** `web.publicar` va antes que `clases.ver_todas`, y `saldo.ajustar` va al final. Los seis permisos de la rama 1 no cambian ese orden entre ellos.
- **Gerencia desactivada en el caso de las reglas:** se desactiva para que Ana sea la única activa que maneja las cuentas.

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/permisos-puesto.test.ts`
Expected: FAIL con «Cannot find module '@/lib/permissions/puesto'».

- [ ] **Paso 3: Escribir `puesto.ts`**

```ts
// src/lib/permissions/puesto.ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { user, userPermission } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { closeApprovalNotifications } from '@/lib/notifications/service';
import { ROLE_LABELS, isPermissionKey, sortByCatalog, toRoleKey, type PermissionKey } from './catalog';
import { assertActorStillCan, assertCan, countActiveHolders, getRoleTemplate, getUserPermissions, lockAccountAdmin, type Actor } from './service';

/*
 * «Regresar a lo de su puesto» (sección 9 de la spec del panel; decisión 8 de la rama 2) y su «Deshacer», cada uno en
 * una sola transacción. Antes la pantalla mandaba un permiso por vez y un fallo a la mitad dejaba a la persona a medias.
 * Cuida lo mismo que `setUserPermission`: nadie se quita a sí misma «Manejar las cuentas del equipo» (se queda sin
 * avisar, como el interruptor con candado de la pantalla); siempre queda alguien activo, que no sea Soporte, que maneje
 * las cuentas; la cuenta de Soporte no existe para el estudio (así lo de salud nunca le llega por aquí); y quitar
 * «Aprobar cambios de perfil» cierra sus avisos de solicitudes.
 */

export const SIN_PUESTO = 'Todavía no tiene puesto. Elige uno.';
const NO_ESTA = 'No encontramos a esa persona.';
const ULTIMA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';

/** Lo que tiene una persona, en el orden del catálogo, con su marca (la que manda «Deshacer»). */
export type PermisosDe = { permisos: PermissionKey[]; marca: string };
/** `antes.permisos` es lo que manda «Deshacer»; `ahora.marca`, su marca. `puesto`: «Gerencia», «Recepción» o «Coach». */
export type Regreso = { nombre: string; puesto: string; antes: PermisosDe; ahora: PermisosDe; cambios: number };

function vista(permisos: Iterable<PermissionKey>): PermisosDe {
  const ordenados = sortByCatalog(permisos);
  return { permisos: ordenados, marca: marcaDe(ordenados) };
}

type Persona = { id: string; name: string; role: string | null; active: boolean };

async function persona(tx: DbOrTx, userId: string): Promise<Persona> {
  const [p] = await tx
    .select({ id: user.id, name: user.name, role: user.role, active: user.active, support: user.support })
    .from(user)
    .where(eq(user.id, userId));
  if (!p || p.support) throw new UserFacingError(NO_ESTA);
  return p;
}

/** Deja a `p` con `quiere` (más «Manejar las cuentas» si es quien actúa y ya lo tiene). Dentro de la transacción. */
async function dejarCon(tx: DbOrTx, actor: Actor, p: Persona, quiere: Set<PermissionKey>) {
  const tiene = await getUserPermissions(tx, p.id);
  if (p.id === actor.id && tiene.has('cuentas.gestionar')) quiere.add('cuentas.gestionar');
  const quitar = [...tiene].filter((k) => !quiere.has(k));
  const dar = [...quiere].filter((k) => !tiene.has(k));
  if (quitar.includes('cuentas.gestionar') && p.active && (await countActiveHolders(tx, 'cuentas.gestionar', p.id)) === 0) {
    throw new UserFacingError(ULTIMA);
  }
  if (quitar.length > 0) {
    await tx.delete(userPermission).where(and(eq(userPermission.userId, p.id), inArray(userPermission.permissionKey, quitar)));
  }
  if (dar.length > 0) {
    await tx.insert(userPermission).values(dar.map((permissionKey) => ({ userId: p.id, permissionKey }))).onConflictDoNothing();
  }
  if (quitar.includes('perfil.aprobar')) await closeApprovalNotifications(tx, p.id);
  return { antes: vista(tiene), ahora: vista(quiere), cambios: quitar.length + dar.length };
}

/** La deja con la plantilla guardada de su puesto. Sin cambios, no deja bitácora. */
export async function regresarAPuesto(db: DbOrTx, actor: Actor, input: { userId: string }): Promise<Regreso> {
  assertCan(actor, 'cuentas.gestionar');
  return db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');
    const p = await persona(tx, input.userId);
    const role = toRoleKey(p.role);
    if (!role) throw new UserFacingError(SIN_PUESTO);
    const r = await dejarCon(tx, actor, p, new Set(await getRoleTemplate(tx, role)));
    if (r.cambios > 0) {
      await logAudit(tx, { actorId: actor.id, action: 'permiso.puesto', entity: 'user', entityId: p.id, summary: `Regresó a ${p.name} a lo de ${ROLE_LABELS[role]}` });
    }
    return { nombre: p.name, puesto: ROLE_LABELS[role], ...r };
  });
}

/**
 * «Deshacer»: la deja con `permisos` (lo que tenía). `marca` es la de lo que quedó al regresarla: si no coincide con lo
 * de este momento, `CambioMientrasError` con lo de ahora (`PermisosDe`) y no se toca nada.
 */
export async function restaurarPermisos(db: DbOrTx, actor: Actor, input: { userId: string; permisos: string[]; marca: string }): Promise<PermisosDe> {
  assertCan(actor, 'cuentas.gestionar');
  const permisos = input.permisos.map((k) => {
    if (!isPermissionKey(k)) throw new UserFacingError('Ese permiso no existe.');
    return k;
  });
  return db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');
    const p = await persona(tx, input.userId);
    const actual = vista(await getUserPermissions(tx, p.id));
    if (actual.marca !== input.marca) throw new CambioMientrasError(actual);
    const r = await dejarCon(tx, actor, p, new Set(permisos));
    if (r.cambios > 0) {
      await logAudit(tx, { actorId: actor.id, action: 'permiso.puesto_deshacer', entity: 'user', entityId: p.id, summary: `Deshizo el regreso de ${p.name} a lo de su puesto` });
    }
    return r.ahora;
  });
}
```

- **Sin regla de «activa»:** hoy el servidor deja cambiar permisos a una persona desactivada. La pantalla solo enseña el botón si está activa (`active` en `permissions-card.tsx`, renglón 191), y así se queda.
- **`new CambioMientrasError(actual)`:** es la forma que deja la tarea 11 de la rama 1, la misma que usa su tarea 14.

- [ ] **Paso 4: Correr las pruebas**

Run: `P test tests/permisos-puesto.test.ts tests/permissions.test.ts`
Expected: PASS. `permissions.test.ts` no cambia: `setUserPermission` sigue igual.

- [ ] **Paso 5: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/permissions/puesto.ts tests/permisos-puesto.test.ts
git commit -m "Panel: «Regresar a lo de su puesto» de una vez y su «Deshacer», con las reglas de las cuentas de hoy"
```

---

---

### Tarea 6: La web: el horario de siempre, los paquetes y los textos legales al momento, y su reconstrucción

Decisión 9 (el usuario, 2026-12-07: «los dos lados»; los textos, «8b: A»). `/api/public/site` suma tres campos que se leen **al momento**, fuera de la foto de la publicación:

- **`clases`:** el horario de siempre vigente hoy, por día y turno, con sus horas, lo que duran y el nombre de la coach.
- **`paquetes`:** los que están a la venta, en el orden de Ajustes.
- **`textos`:** Términos y Privacidad tal como los guarda Ajustes › Textos legales (`setting` `textosLegales`, vía `getLegalTexts`: sin fila, o con una rota, los de arranque). De cada uno, `actualizado` («2026-10-31»), `intro` y `secciones` (`{ titulo, bloques }`, con bloques `parrafo`, `lista` con su `titulo` y sus `items`, o `contacto`). Es **texto llano**: sin markdown ni HTML; la web lo pinta como texto (tarea 8b). Ni la `version` ni el **permiso de salud** van: son de la app.

Así salen en la web al guardarlos, sin pasar por «Publicar». Lo demás (contacto, equipo, fotos) sigue esperando a «Publicar». Estudio conserva solo el horario de atención.

**Cómo baja la web el endpoint (revisado en `luma\web`):**

- `src/data/sistema.ts`, `loadSistema`, pide `${SISTEMA_URL}/api/public/site`. En un build de publicación (la corrida de GitHub con la entrada `publicacion`, `.github/workflows/pages-deploy.yml`) pide `?publicacion=N` y exige que le regresen esa N.
- `src/data/sistema-check.mjs` revisa solo los campos que conoce y deja pasar los demás. Así se sumó `fotos` sin subir el formato.
- Por eso `SITE_FORMAT` se queda en 1: la web de hoy ignora `clases`, `paquetes` y `textos` hasta que las tareas 8 y 8b los lean.
- **Si el sistema no contesta, o los manda mal** (ya decidido en la web, `loadSistema`, y vale igual para los tres): en un build de publicación, que es también el de una reconstrucción (`?publicacion=N`), el build falla a propósito y la página publicada se queda como estaba; en un build de código usa la copia `src/data/sistema.json`, que no los trae, y cada página pone lo suyo de respaldo.

**Reconstruir sin publicar:**

- **Cómo:** `pedirReconstruccion` toma `getPublisher()` y manda `dispatch(N)` con la **última publicación lista** (`lastDone`). La corrida de la web vuelve a pedir `?publicacion=N`. Esa N sigue siendo la vigente, así que trae la misma foto y lo nuevo al momento. No se crea publicación.
- **Sin publicación lista todavía:** no hay qué reconstruir. La primera publicación ya los lleva.
- **Con una publicación en curso:** no se pide. En GitHub, el workflow usa `concurrency` sin cancelar la que corre, y una corrida nueva **reemplaza a la que espera turno**: esa publicación se quedaría sin terminar. Queda pendiente.
- **Si GitHub falla:** no se deshace nada (lo guardado ya está guardado), se anota en el registro y queda pendiente.
- **Si no se sabe si GitHub la aceptó** (`DispatchUncertainError`): cuenta como pedida.
- **Lo pendiente:** el reloj lo vuelve a pedir cada `REINTENTO_MS` (5 minutos) hasta que sale.

**El reloj** tiene un paso nuevo, `web`. Una vez por día del estudio revisa si una versión del horario guardada antes entra hoy a los próximos 7 días (empieza dentro de 6: `desde − 6`), desde el último día que revisó (si el servidor estuvo apagado, no se pierde ninguno); si sí, pide la reconstrucción. Usa dos claves nuevas de `system_state`: `web.horario_revisado` (el último día revisado) y `web.reconstruir_pendiente` (cuándo se intentó por última vez; la fila se borra cuando sale).

**Quién la pide al guardar:** las **acciones** (tarea 7), con `after()` de Next, después de que el servicio regresa: la de cada guardado de paquete, la de `guardarHorario` de la rama 1 (solo si lo guardado empieza a más tardar en `hoy+6`: `horarioSaleEnLaWeb`) y la de guardar un texto cuando cambió Términos o Privacidad; las guardadas seguidas se juntan (`reconstruirAlGuardar`, decisión 9). El servicio no la llama, por dos razones: la respuesta no espera a GitHub, y las pruebas de los servicios no tocan GitHub. Por eso aquí solo se escribe la función. Que un fallo no deshace el guardado se prueba con la acción, en la tarea 7.

**Files:**
- Create: `src/lib/publish/al-momento.ts` (`clasesDeLaWeb`, `paquetesDeLaWeb`, `textosDeLaWeb`, `ClaseWeb`, `PaqueteWeb`, `TextosWeb`)
- Create: `src/lib/publish/reconstruir.ts` (`pedirReconstruccion`, `reconstruirWebSiToca`, `REINTENTO_MS`, `Reconstruccion`)
- Modify: `src/lib/publish/public.ts`:
  - `PublicSite` suma `clases`, `paquetes` y `textos`, y su comentario dice cuándo hay que subir `SITE_FORMAT`.
  - `publicSiteFor` recibe `now` opcional.
  - `src/app/api/public/site/route.ts` y `src/app/panel/vista-previa-prueba/page.tsx` no cambian: llaman sin `now`.
- Modify: `src/lib/system-state.ts` (`StateKey`: `web.horario_revisado`, `web.reconstruir_pendiente`)
- Modify: `src/lib/booking/clock.ts` (paso `web` al final de `runBookingTick`)
- Modify: `tests/booking-clock.test.ts`: los dos `toEqual` del resultado de `runBookingTick` («first» y «second», hoy renglones 314 y 327) suman `web: 0`. Sin eso fallan, porque el resultado trae una llave más.
- Test: `tests/publish-web-venta.test.ts` (nuevo)

No cambia `src/lib/publish/site.ts`: `clases`, `paquetes` y `textos` no van en la foto (`SiteSnapshot`). Así `pendingChanges` no los cuenta como «cambios por publicar».

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/publish-web-venta.test.ts
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, publication, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';
import { runBookingTick } from '@/lib/booking/clock';
import { studioInstant } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { seedContent } from '@/lib/content/seed';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { syncCatalog } from '@/lib/permissions/service';
import { DispatchUncertainError, type Publisher } from '@/lib/publish/providers';
import { publicSiteFor } from '@/lib/publish/public';
import { REINTENTO_MS, pedirReconstruccion, reconstruirWebSiToca } from '@/lib/publish/reconstruir';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { readState } from '@/lib/system-state';
import { makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
let studio: Studio;
let valeria: string;
const storage = { url: (k: string) => `/fotos/${k}` };
// Miércoles 9 de diciembre de 2026, al mediodía de Cancún. El lunes que sigue es el 14.
const NOW = studioInstant('2026-12-09', '12:00');

/** Una versión de un turno desde una fecha, como la deja `guardarHorario` (rama 1): sus horas, todas con la misma coach. */
async function turnoDesde(v: { weekday: number; turno: Turno; desde: string; coachId: string; horas: string[]; minutos?: number }) {
  const [ver] = await db.insert(scheduleVersion).values({ weekday: v.weekday, turno: v.turno, desde: v.desde }).returning({ id: scheduleVersion.id });
  if (v.horas.length > 0) {
    await db.insert(scheduleSlot).values(v.horas.map((startTime) => ({ versionId: ver.id, weekday: v.weekday, startTime, coachId: v.coachId, durationMinutes: v.minutos ?? 50 })));
  }
  return ver.id;
}

/** Un `Publisher` de prueba que anota lo que se le pidió. `falla`: lo que lanza `dispatch`. */
function simulado(opts: { falla?: Error } = {}) {
  const pedidas: number[] = [];
  const p: Publisher = {
    dispatch: async (numero) => {
      if (opts.falla) throw opts.falla;
      pedidas.push(numero);
      return { runId: null };
    },
    check: async () => ({ state: 'running' }),
    tokenExpiration: async () => null,
  };
  return { p, pedidas, get: () => p };
}

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
  await ensureStartupPublication(db); // la publicación 1, lista (la de arranque)
  studio = await makeStudio(db); // Gaby y los paquetes muestra, 12, 3 e Ilimitado
  [{ id: valeria }] = await db.insert(teamMember).values({ name: 'Valeria de Santiago Ruiz', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
  await turnoDesde({ weekday: 0, turno: 'manana', desde: '2000-01-01', coachId: studio.coachId, horas: ['08:00', '09:00', '10:00'] });
  await turnoDesde({ weekday: 0, turno: 'tarde', desde: '2000-01-01', coachId: studio.coachId, horas: ['19:00', '18:00'] });
  await turnoDesde({ weekday: 2, turno: 'manana', desde: '2000-01-01', coachId: valeria, horas: ['08:00'], minutos: 55 });
});
afterEach(() => {
  delete (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher;
  vi.restoreAllMocks();
});

const turno = (site: Awaited<ReturnType<typeof publicSiteFor>>, dia: number, t: Turno) => site!.clases.find((c) => c.dia === dia && c.turno === t);

describe('publicSiteFor: clases y paquetes', () => {
  it('trae el horario de siempre de hoy por día y turno, y los paquetes a la venta en su orden', async () => {
    const site = (await publicSiteFor(db, storage, 'http://x', null, NOW))!;
    expect(site.clases).toEqual([
      { dia: 0, turno: 'manana', horas: ['08:00', '09:00', '10:00'], minutos: 50, coach: 'Gaby' },
      { dia: 0, turno: 'tarde', horas: ['18:00', '19:00'], minutos: 50, coach: 'Gaby' },
      // Con tres palabras o más, su nombre de todos los días (`coachShortName`).
      { dia: 2, turno: 'manana', horas: ['08:00'], minutos: 55, coach: 'Valeria' },
    ]);
    expect(site.paquetes.map((p) => p.clave)).toEqual(['muestra', '12', '3', 'ilimitado']);
    expect(site.paquetes[0]).toEqual({ clave: 'muestra', nombre: 'Clase muestra', subtitulo: '', precioCentavos: 15000, clases: 1, vigenciaDias: 30, recomendado: false, muestra: true });
    expect(site.paquetes[1]).toMatchObject({ clave: '12', recomendado: true, clases: 12, muestra: false });
    expect(site.paquetes[3]).toMatchObject({ clave: 'ilimitado', clases: null });
    // El build de la web pide su publicación por número: salen igual.
    const delBuild = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(delBuild.clases).toEqual(site.clases);
    expect(delBuild.paquetes).toEqual(site.paquetes);
  });

  it('lo de la foto espera a «Publicar»; el horario y los paquetes salen al momento', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const rec = (await getSetting(db, 'contacto'))!;
    await saveSetting(db, gerencia, 'contacto', { ...rec.value, telefono: '+52 998 000 0000' }, { expectedVersion: rec.version });
    await db.update(packageType).set({ priceCents: 230000 }).where(eq(packageType.key, '12'));
    await turnoDesde({ weekday: 2, turno: 'tarde', desde: '2026-12-09', coachId: studio.coachId, horas: ['19:00'] });

    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.paquetes.find((p) => p.clave === '12')!.precioCentavos).toBe(230000);
    expect(turno(site, 2, 'tarde')!.horas).toEqual(['19:00']);
  });

  it('un cambio guardado para más adelante no sale hasta su día; una versión sin horas quita el turno', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-14', coachId: valeria, horas: ['09:00', '10:00'] });
    await turnoDesde({ weekday: 0, turno: 'tarde', desde: '2026-12-14', coachId: studio.coachId, horas: [] });

    for (const antes of [NOW, studioInstant('2026-12-13', '23:59')]) {
      const site = await publicSiteFor(db, storage, 'http://x', null, antes);
      expect(turno(site, 0, 'manana')).toMatchObject({ horas: ['08:00', '09:00', '10:00'], coach: 'Gaby' });
      expect(turno(site, 0, 'tarde')).toBeDefined();
    }
    const lunes = await publicSiteFor(db, storage, 'http://x', null, studioInstant('2026-12-14', '00:01'));
    expect(turno(lunes, 0, 'manana')).toMatchObject({ horas: ['09:00', '10:00'], coach: 'Valeria' });
    expect(turno(lunes, 0, 'tarde')).toBeUndefined();
    // El miércoles sigue con lo suyo.
    expect(turno(lunes, 2, 'manana')!.horas).toEqual(['08:00']);
  });

  it('un paquete que dejó de venderse no sale; una coach cuya ficha no sale en la página no se nombra', async () => {
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await db.update(teamMember).set({ visible: false }).where(eq(teamMember.id, studio.coachId));
    await db.update(teamMember).set({ removedAt: new Date() }).where(eq(teamMember.id, valeria));
    const site = (await publicSiteFor(db, storage, 'http://x', null, NOW))!;
    expect(site.paquetes.map((p) => p.clave)).toEqual(['muestra', '12', 'ilimitado']);
    expect(site.clases.map((c) => c.coach)).toEqual([null, null, null]);
    // Las horas sí salen: la clase se da aunque no se diga quién.
    expect(turno(site, 0, 'manana')!.horas).toEqual(['08:00', '09:00', '10:00']);
  });

  it('si el turno lo dan dos coaches, no se nombra a ninguna', async () => {
    const ver = await turnoDesde({ weekday: 3, turno: 'tarde', desde: '2000-01-01', coachId: studio.coachId, horas: ['18:00'] });
    await db.insert(scheduleSlot).values({ versionId: ver, weekday: 3, startTime: '19:00', coachId: valeria, durationMinutes: 50 });
    const site = await publicSiteFor(db, storage, 'http://x', null, NOW);
    expect(turno(site, 3, 'tarde')).toEqual({ dia: 3, turno: 'tarde', horas: ['18:00', '19:00'], minutos: 50, coach: null });
  });
});

describe('publicSiteFor: Términos y Privacidad', () => {
  it('trae los dos textos como están, sin su versión ni el permiso de salud; sin fila, los de arranque', async () => {
    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.textos).toEqual({ terminos: DEFAULT_LEGAL_TEXTS.terminos, privacidad: DEFAULT_LEGAL_TEXTS.privacidad });
    expect(Object.keys(site.textos.terminos).sort()).toEqual(['actualizado', 'intro', 'secciones']);
    expect(JSON.stringify(site)).not.toContain(DEFAULT_LEGAL_TEXTS.permisoSalud.texto);
  });

  it('un texto guardado sale al momento, sin «Publicar», con su fecha', async () => {
    const t = structuredClone(DEFAULT_LEGAL_TEXTS);
    t.terminos.actualizado = '2026-12-09';
    t.terminos.secciones[1].bloques[0] = { tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 8 horas antes del inicio de la clase.' };
    t.privacidad.intro = 'En LÜMA Pilates cuidamos tus datos.';
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: t }).onConflictDoUpdate({ target: setting.key, set: { value: t } });
    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.textos.terminos.actualizado).toBe('2026-12-09');
    expect(site.textos.terminos.secciones[1].bloques[0]).toEqual({ tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 8 horas antes del inicio de la clase.' });
    expect(site.textos.privacidad.intro).toBe('En LÜMA Pilates cuidamos tus datos.');
    // Sale con la misma publicación: no hizo falta otra.
    expect(site.publicacion.numero).toBe(1);
    expect(await db.select({ numero: publication.numero }).from(publication)).toEqual([{ numero: 1 }]);
  });
});

describe('pedirReconstruccion', () => {
  it('pide reconstruir con la publicación vigente, sin crear otra', async () => {
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(s.pedidas).toEqual([1]);
    expect(await db.select({ numero: publication.numero }).from(publication)).toEqual([{ numero: 1 }]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('si GitHub falla, no lanza: se anota y queda pendiente', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await pedirReconstruccion(db, NOW, simulado({ falla: new Error('GitHub 502') }).get)).toEqual({ estado: 'fallo' });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
    expect(log).toHaveBeenCalled();
  });

  it('si no se puede armar quién publica (falta configuración), tampoco lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sinConfig = () => {
      throw new Error('Falta PUBLISH_PROVIDER en producción');
    };
    expect(await pedirReconstruccion(db, NOW, sinConfig)).toEqual({ estado: 'fallo' });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
  });

  it('si no se sabe si GitHub la aceptó, cuenta como pedida', async () => {
    const s = simulado({ falla: new DispatchUncertainError('sin respuesta a tiempo') });
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('sin publicación lista todavía no pide nada', async () => {
    await db.delete(publication);
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'sin_publicacion' });
    expect(s.pedidas).toEqual([]);
  });

  it('con una publicación en curso no pide (le quitaría su turno en GitHub): queda pendiente', async () => {
    const [lista] = await db.select().from(publication);
    await db.insert(publication).values({ status: 'publicando', snapshot: lista.snapshot });
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'pendiente' });
    expect(s.pedidas).toEqual([]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
  });
});

describe('el reloj y la web', () => {
  it('el día que un cambio guardado antes entra a los próximos 7 días (empieza dentro de 6), pide reconstruir una sola vez', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-14', coachId: valeria, horas: ['09:00'] });
    const s = simulado();
    expect(await reconstruirWebSiToca(db, NOW, s.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-13', '08:00'), s.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-14', '00:01'), s.get)).toBe(1);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-14', '00:02'), s.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:01'), s.get)).toBe(0);
    expect(s.pedidas).toEqual([1]);
    expect(await readState(db, 'web.horario_revisado')).toBe('2026-12-15');
  });

  it('si el servidor estuvo apagado ese día, la pide al volver', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-14', coachId: valeria, horas: ['09:00'] });
    const s = simulado();
    await reconstruirWebSiToca(db, studioInstant('2026-12-13', '08:00'), s.get);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-16', '08:00'), s.get)).toBe(1);
  });

  it('una reconstrucción pendiente se vuelve a pedir cada cinco minutos, hasta que sale', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await pedirReconstruccion(db, NOW, simulado({ falla: new Error('GitHub 502') }).get);
    const bien = simulado();
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + REINTENTO_MS - 1000), bien.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + REINTENTO_MS), bien.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + 2 * REINTENTO_MS), bien.get)).toBe(0);
    expect(bien.pedidas).toEqual([1]);
  });

  it('runBookingTick trae el paso «web» y usa getPublisher', async () => {
    const s = simulado();
    (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = s.p;
    await turnoDesde({ weekday: 2, turno: 'tarde', desde: '2026-12-09', coachId: studio.coachId, horas: ['19:00'] });
    const out = await runBookingTick(db, NOW);
    expect(out.web).toBe(1);
    expect(s.pedidas).toEqual([1]);
  });
});
```

Notas de la prueba:

- **Por qué `makeStudio`:** se usa por sus paquetes y por Gaby. `seedContent` deja la publicación 1 lista con su foto, sin paquetes ni horario. El horario se arma aquí con versiones, como lo deja la migración `0023` de la rama 1.
- **Los textos legales:** la base de prueba no trae la fila `textosLegales` (la siembra `scripts/reservas-cargar.ts`), así que `getLegalTexts` da los de arranque; el segundo caso la escribe con `onConflictDoUpdate` por si un día la sembrara `seedContent`.
- **Los nombres del esquema de la rama 1:** `scheduleVersion` (`weekday`, `turno`, `desde`) y `scheduleSlot.versionId`. Si la rama 1 les dio otros nombres de propiedad en Drizzle, se usan los suyos (las columnas SQL son las del armazón).
- **`studioInstant('2026-12-14', '00:01')`:** es el lunes 14 en Cancún.

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/publish-web-venta.test.ts`
Expected: FAIL con «Cannot find module '@/lib/publish/reconstruir'».

- [ ] **Paso 3: Las claves nuevas.** En `src/lib/system-state.ts`, sumar a `StateKey` después de `'reservas.clases_hasta'` (moviendo el `;` al último renglón):

```ts
  | 'reservas.clases_hasta' // hasta qué día (de Cancún) ya se crearon las clases desde el horario semanal
  | 'web.horario_revisado' // último día (de Cancún) en que el reloj revisó si empezaba un cambio del horario (para reconstruir la web)
  | 'web.reconstruir_pendiente'; // fecha ISO del último intento de reconstruir la web que no salió (la fila se borra cuando sale)
```

(Si la rama 1 ya sumó otras después de `'reservas.clases_hasta'`, como `'permisos.reparto.ajustes-panel'`, estas dos van al final.)

- [ ] **Paso 4: `al-momento.ts`**

```ts
// src/lib/publish/al-momento.ts
import { asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { packageType, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { horasPara, type SlotVigente } from '@/lib/booking/horario-version';
import { addDays } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { getLegalTexts, type LegalDocument } from '@/lib/legal/texts';

/*
 * Lo que la web lee al momento, fuera de la foto de la publicación (plan de la 2b, rama 2, decisión 9): el horario de
 * siempre, los paquetes a la venta y los Términos y la Privacidad. Salen en la web al guardarlos (la acción pide
 * reconstruirla), sin pasar por «Publicar»; lo demás sigue esperando a «Publicar».
 */

/**
 * Un turno del horario de siempre vigente hoy. `dia`: 0 lunes … 6 domingo. `horas`: «08:00», en orden. `minutos`: lo que
 * dura la mayoría de sus clases. `coach`: su nombre de todos los días; null si su ficha no sale en la página (escondida o
 * quitada del equipo) o si el turno lo dan dos coaches.
 */
export type ClaseWeb = { dia: number; turno: Turno; horas: string[]; minutos: number; coach: string | null };
/** Un paquete a la venta, en el orden de Ajustes. `clases` null = Ilimitado. `muestra`: la clase muestra. */
export type PaqueteWeb = {
  clave: string;
  nombre: string;
  subtitulo: string;
  precioCentavos: number;
  clases: number | null;
  vigenciaDias: number;
  recomendado: boolean;
  muestra: boolean;
};

/** El valor que más se repite; si empatan, el menor. */
function masComun(xs: number[]): number {
  const veces = new Map<number, number>();
  for (const x of xs) veces.set(x, (veces.get(x) ?? 0) + 1);
  return [...veces].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

const ordenTurno = (t: Turno) => (t === 'manana' ? 0 : 1);

/** `hoy`: la fecha de Cancún. */
export async function clasesDeLaWeb(db: DbOrTx, hoy: string): Promise<ClaseWeb[]> {
  // La última fecha de cada día de la semana hasta hoy: la versión que le toca es la que vale hoy. Un cambio vale desde
  // una fecha de su mismo día de la semana, así que ninguno empieza entre esa fecha y hoy.
  const porFecha = await horasPara(db, addDays(hoy, -6), hoy);
  const turnos = new Map<string, { dia: number; turno: Turno; slots: SlotVigente[] }>();
  for (const slots of porFecha.values()) {
    for (const s of slots) {
      const k = `${s.weekday}-${s.turno}`;
      const t = turnos.get(k) ?? { dia: s.weekday, turno: s.turno, slots: [] };
      t.slots.push(s);
      turnos.set(k, t);
    }
  }
  const ids = [...new Set([...turnos.values()].flatMap((t) => t.slots.map((s) => s.coachId)))];
  const fichas =
    ids.length > 0
      ? await db
          .select({ id: teamMember.id, name: teamMember.name, visible: teamMember.visible, removedAt: teamMember.removedAt })
          .from(teamMember)
          .where(inArray(teamMember.id, ids))
      : [];
  // Solo se nombra a quien sale en la página (Equipo).
  const nombres = new Map(fichas.filter((f) => f.visible && !f.removedAt).map((f) => [f.id, coachShortName(f.name)]));
  return [...turnos.values()]
    .sort((a, b) => a.dia - b.dia || ordenTurno(a.turno) - ordenTurno(b.turno))
    .map(({ dia, turno, slots }) => ({
      dia,
      turno,
      horas: slots.map((s) => s.startTime).sort(),
      minutos: masComun(slots.map((s) => s.durationMinutes)),
      coach: new Set(slots.map((s) => s.coachId)).size === 1 ? (nombres.get(slots[0].coachId) ?? null) : null,
    }));
}

/** Los que se venden (`visible`), en el orden de la lista de Ajustes (el mismo de `leerPaquetes`). */
export async function paquetesDeLaWeb(db: DbOrTx): Promise<PaqueteWeb[]> {
  const filas = await db
    .select()
    .from(packageType)
    .where(eq(packageType.visible, true))
    .orderBy(asc(packageType.sortOrder), asc(packageType.createdAt), asc(packageType.id));
  return filas.map((t) => ({
    clave: t.key,
    nombre: t.name,
    subtitulo: t.subtitle,
    precioCentavos: t.priceCents,
    clases: t.classes,
    vigenciaDias: t.validityDays,
    recomendado: t.recommended,
    muestra: t.isTrial,
  }));
}

/**
 * Términos y Privacidad como los guarda el estudio (Ajustes › Textos legales): la fecha («2026-10-31»), la intro y las
 * secciones, en texto llano (párrafos, listas con su título y el lugar del contacto). Sin la versión ni el permiso de
 * salud: son de la app.
 */
export type TextosWeb = { terminos: LegalDocument; privacidad: LegalDocument };

/** Los vigentes; sin fila, o con una que no pasa su esquema, los de arranque (`getLegalTexts`). */
export async function textosDeLaWeb(db: DbOrTx): Promise<TextosWeb> {
  const t = await getLegalTexts(db);
  // Solo estos tres campos, aunque el documento sume otros algún día.
  const doc = (d: LegalDocument): LegalDocument => ({ actualizado: d.actualizado, intro: d.intro, secciones: d.secciones });
  return { terminos: doc(t.terminos), privacidad: doc(t.privacidad) };
}
```

- [ ] **Paso 5: `public.ts`.** Sumar a los imports:

```ts
import { studioDate } from '@/lib/booking/time';
import { clasesDeLaWeb, paquetesDeLaWeb, textosDeLaWeb, type ClaseWeb, type PaqueteWeb, type TextosWeb } from './al-momento';
```

Cambiar el comentario y el final del tipo `PublicSite`:

```ts
/**
 * Lo que lee la web en cada build. Sumar un campo que la web de antes ignora (como `fotos`, `clases`, `paquetes` y
 * `textos`; la revisión de la web, `sistema-check.mjs`, solo mira los que conoce) no la rompe; cambiar o quitar uno exige
 * subir SITE_FORMAT y avisar a la web.
 */
export type PublicSite = {
  formato: typeof SITE_FORMAT;
  publicacion: { numero: number; fecha: string };
  estudio: Pick<SiteSnapshot['estudio'], PublicKey>;
  equipo: { name: string; role: string; certification: string; bio: string; kind: TeamKind; photo: PublicPhoto | null }[];
  /** Siempre las 3 de la galería de Inicio. */
  galeria: { slot: number; alt: string; photo: PublicPhoto | null }[];
  /** Los demás lugares con foto. Sin foto, la web pone la suya. */
  fotos: { slot: number; alt: string; photo: PublicPhoto | null }[];
  /** Al momento, fuera de la foto: el horario de siempre vigente hoy. */
  clases: ClaseWeb[];
  /** Al momento, fuera de la foto: los paquetes a la venta. */
  paquetes: PaqueteWeb[];
  /** Al momento, fuera de la foto: Términos y Privacidad (sin el permiso de salud). */
  textos: TextosWeb;
};
```

Y `publicSiteFor` (firma y `return`; lo de en medio no cambia):

```ts
/**
 * La copia de la publicación `numero` (si está publicando o lista) o, sin número, la última lista; con `clases`,
 * `paquetes` y `textos` leídos al momento (`now`: para saber qué horario vale hoy en Cancún).
 * Las fotos salen con dirección completa: en local el almacén da "/fotos/…" y se le antepone `origin`.
 */
export async function publicSiteFor(
  db: DbOrTx,
  storage: Pick<PhotoStorage, 'url'>,
  origin: string,
  numero: number | null,
  now: Date = new Date(),
): Promise<PublicSite | null> {
  // … igual que hoy hasta `const slots = …` …
  return {
    formato: s.formato,
    publicacion: { numero: row.numero, fecha: (row.finishedAt ?? row.startedAt).toISOString() },
    estudio: Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, s.estudio[k]])) as PublicSite['estudio'],
    equipo: s.equipo.map((m) => ({ name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photo: photo(m.photo) })),
    galeria: slots(true),
    fotos: slots(false),
    clases: await clasesDeLaWeb(db, studioDate(now)),
    paquetes: await paquetesDeLaWeb(db),
    textos: await textosDeLaWeb(db),
  };
}
```

- [ ] **Paso 6: `reconstruir.ts`**

```ts
// src/lib/publish/reconstruir.ts
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '@/db';
import { scheduleVersion, systemState } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { DispatchUncertainError, getPublisher, type Publisher } from './providers';
import { lastDone, refreshPublication, running } from './service';

/*
 * Reconstruir la web sin publicar (plan de la 2b, rama 2, decisión 9): al guardar un paquete o un turno del horario, y
 * el día en que un cambio del horario guardado antes entra a los próximos 7 días. Se pide con la publicación vigente: la web vuelve a pedir
 * `?publicacion=N`, recibe la misma foto y `clases` y `paquetes` al momento. No se crea publicación.
 */

/** Cada cuánto el reloj vuelve a pedir una reconstrucción que quedó pendiente. */
export const REINTENTO_MS = 5 * 60_000;

export type Reconstruccion = { estado: 'pedida'; numero: number } | { estado: 'sin_publicacion' } | { estado: 'pendiente' } | { estado: 'fallo' };

const PENDIENTE: StateKey = 'web.reconstruir_pendiente';
const REVISADO: StateKey = 'web.horario_revisado';

const quedaPendiente = (db: Db, now: Date) => writeState(db, PENDIENTE, now.toISOString());
// `system_state.value` no acepta null: lo que ya salió se borra.
const yaNoPendiente = (db: Db) => db.delete(systemState).where(eq(systemState.key, PENDIENTE));

/**
 * Pide a GitHub reconstruir la web. **Nunca lanza**: lo que se guardó ya se guardó.
 * - Sin publicación lista todavía: no hay qué reconstruir (la primera publicación ya los lleva).
 * - Con una publicación en curso: no se pide. En GitHub, la corrida nueva reemplazaría a la que espera turno y esa
 *   publicación se quedaría sin terminar. Queda pendiente: el reloj la pide cuando termine.
 * - Si GitHub falla (o falta la configuración): se anota en el registro y queda pendiente.
 * `publisher` es una función para que un error al armarlo (`publisherFromEnv`) también caiga aquí.
 */
export async function pedirReconstruccion(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<Reconstruccion> {
  try {
    const p = publisher();
    // Una publicación que ya terminó en GitHub pero nadie ha visto el panel se pone al día primero (como al publicar).
    await refreshPublication(db, p).catch((err: unknown) => console.error('[web] no se pudo revisar la publicación en curso', err));
    if (await running(db)) {
      await quedaPendiente(db, now);
      return { estado: 'pendiente' };
    }
    const vigente = await lastDone(db);
    if (!vigente) {
      await yaNoPendiente(db);
      return { estado: 'sin_publicacion' };
    }
    try {
      await p.dispatch(vigente.numero);
    } catch (err) {
      // GitHub pudo haberla aceptado: se da por pedida.
      if (!(err instanceof DispatchUncertainError)) throw err;
    }
    await yaNoPendiente(db);
    return { estado: 'pedida', numero: vigente.numero };
  } catch (err) {
    console.error('[web] no se pudo pedir que se reconstruya la página', err);
    try {
      await quedaPendiente(db, now);
    } catch (e) {
      console.error('[web] tampoco se pudo anotar como pendiente', e);
    }
    return { estado: 'fallo' };
  }
}

/**
 * Paso del reloj. Una vez por día de Cancún revisa si empieza hoy una versión del horario (desde el último día revisado,
 * o ayer la primera vez: si el servidor estuvo apagado, no se pierde ninguno) y, si sí, pide reconstruir. Si quedó una
 * pendiente, la vuelve a pedir cada `REINTENTO_MS`. Devuelve 1 si la pidió.
 */
export async function reconstruirWebSiToca(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<number> {
  const hoy = studioDate(now);
  const revisado = await readState<string>(db, REVISADO);
  let toca = false;
  if (revisado !== hoy) {
    const [empieza] = await db
      .select({ id: scheduleVersion.id })
      .from(scheduleVersion)
      .where(and(gt(scheduleVersion.desde, revisado ?? addDays(hoy, -1)), lte(scheduleVersion.desde, hoy)))
      .limit(1);
    toca = empieza !== undefined;
    await writeState(db, REVISADO, hoy);
  }
  if (!toca) {
    const intento = await readState<string>(db, PENDIENTE);
    toca = intento !== null && now.getTime() - new Date(intento).getTime() >= REINTENTO_MS;
  }
  if (!toca) return 0;
  return (await pedirReconstruccion(db, now, publisher)).estado === 'pedida' ? 1 : 0;
}
```

- **`refreshPublication(db, p)` sin `now`:** usa la hora de la base, como `src/app/panel/layout.tsx`. No se mezcla con el `now` del reloj (`publish/service.ts` lo pide).
- **`scheduleVersion.desde`:** es `date` y Drizzle la da como texto `YYYY-MM-DD`, así que se compara con `hoy` tal cual.

- [ ] **Paso 7: El paso del reloj.** En `src/lib/booking/clock.ts`, sumar el import:

```ts
import { reconstruirWebSiToca } from '@/lib/publish/reconstruir';
```

y en `runBookingTick`, después de `['pausas', () => acomodarTrasPausas(db, now)],`:

```ts
    // El día que un cambio del horario entra a los próximos 7 días, la web lo enseña; y lo que no salió al guardar, se
    // vuelve a pedir.
    ['web', () => reconstruirWebSiToca(db, now)],
```

En `tests/booking-clock.test.ts`, los dos `toEqual` del resultado de `runBookingTick` terminan en `…, pausas: 0, web: 0 })`. En esas pruebas no hay versión que empiece ni nada pendiente, así que el paso no llega a `getPublisher` (y sin publicación tampoco pediría nada).

- [ ] **Paso 8: Correr las pruebas**

Run: `P test tests/publish-web-venta.test.ts tests/booking-clock.test.ts tests/publish-public.test.ts tests/publish-route.test.ts tests/publish-service.test.ts`
Expected: PASS. `publish-public` no cambia: sus casos miran campos sueltos, no la forma entera. `publish-route` usa una base de prueba sin horario ni paquetes: ahí `clases` y `paquetes` salen vacíos, y `textos`, los de arranque.

- [ ] **Paso 9: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/lib/publish src/lib/system-state.ts src/lib/booking/clock.ts tests/publish-web-venta.test.ts tests/booking-clock.test.ts
git commit -m "Panel: la web recibe al momento el horario de siempre, los paquetes a la venta y los Términos y la Privacidad, y se pide reconstruirla (también el día que un cambio del horario entra a los próximos 7 días)"
```

---

---

### Tarea 7: Las acciones de Ajustes de venta y de «Regresar a lo de su puesto»

> **Cambio de la tarea 2b (2026-12-08).** Depende también de la 2b (las dos partes). Sobre lo de abajo:
> - **`politicasAction`:** `leerPoliticas(db, e, new Date())`.
> - **`reglaSchema`** suma `desde: texto.max(10).optional(),`. Sin él, zod lo quita y subir «Cancela sin perder su clase» nunca llevaría día.
> - **El caso «el choque trae lo de ahora…»** manda `valor: regla.valor`, el mismo que ya tiene. Desde la tarea 2, «ya está así» se revisa antes que la marca y eso responde `ok` en vez de chocar. Queda `valor: (regla.valor as number) + 1` (la primera regla numérica es `cierraMinutos`, en 0).
> - **Tres acciones nuevas,** junto a `cambiarReglaAction`. Los imports suman `avisarCambioRegla, vistaPreviaRegla` a los de `@/lib/equipo/politicas` e `import { cuantasAceptaran } from '@/lib/equipo/alcance';`.
>
> ```ts
> const vistaPreviaSchema = z.object({ clave: texto.max(60), valor: z.number(), desde: texto.max(10).optional() });
> const avisoReglaSchema = z.object({ clave: texto.max(60), marca: marcaVista });
>
> /** La ventana «¿Desde cuándo vale?»: cuántas reservas y alumnas pierden tiempo, a cuántas se les avisaría y entre qué días. */
> export async function vistaPreviaReglaAction(input: unknown) {
>   return runEquipoRead(async (e) => vistaPreviaRegla(db, e, entrada(vistaPreviaSchema, input), new Date()));
> }
> /**
>  * «Avisar a las alumnas», después de cambiar la regla: solo en la campana. No cambia nada del panel: no refresca. Se niega
>  * con `NADA_QUE_AVISAR` («No hay nada que avisar.») si lo último que se guardó no tiene aviso (la hoja solo ofrece el
>  * botón con `aviso`), y da `{ avisadas: 0 }` si ya se avisó.
>  */
> export async function avisarCambioReglaAction(input: unknown) {
>   return runEquipoAction(async (e) => avisarCambioRegla(db, e, entrada(avisoReglaSchema, input), new Date()));
> }
> /** La hoja de «Es un cambio de fondo» de Términos o Privacidad: a cuántas alumnas se les pedirá aceptarlo. */
> export async function cuantasAceptaranAction() {
>   return runEquipoRead(async (e) => cuantasAceptaran(db, e));
> }
> ```
>
> - **Pruebas** en `tests/panel-ajustes-venta-acciones.test.ts`. Las tres acciones van al `await import` de arriba. Los imports suman `student` de `@/db/schema`, `eq` de `drizzle-orm`, `makeStudent` de `./helpers/booking` y `addDays, studioDate` de `@/lib/booking/time` (los que falten). Al `describe` de «Ver como»: `expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });`. Al de «datos que no son de fiar»: `expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: '24' } as never)).toEqual(BAD);` y `expect(await avisarCambioReglaAction({ clave: 'cancelarHoras' } as never)).toEqual(BAD);`. Y un caso nuevo:
>
> ```ts
> describe('una regla desde una fecha (tarea 2b)', () => {
>   it('la ventana, subir con día, avisar en la campana y a cuántas se les pedirá aceptar; Recepción no', async () => {
>     await entra(await makeMember(db, { role: 'duena' }));
>     const hoy = studioDate(new Date());
>     const desde = addDays(hoy, 4);
>     const ana = await makeStudent(db, 'Ana');
>     await db.update(student).set({ termsAcceptedAt: new Date() }).where(eq(student.id, ana));
>     expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: 24, desde })).toEqual({
>       ok: true, data: { reservas: 0, alumnas: 0, avisarA: 1, desdeMin: hoy, desdeMax: addDays(hoy, 90) },
>     });
>     const pol = await politicasAction();
>     if (!pol.ok) throw new Error(pol.message);
>     const regla = pol.data.grupos.flatMap((x) => x.reglas).find((x) => x.clave === 'cancelarHoras')!;
>     expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: regla.marca })).toMatchObject({ ok: false, message: 'Elige desde cuándo vale.' });
>     const r = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: regla.marca, desde });
>     if (!r.ok) throw new Error(r.message);
>     expect(r.data).toMatchObject({ cambio: true, aviso: { tipo: 'cambia', alumnas: 1 }, regla: { valor: 6, programado: { valor: 24, desde } } });
>     expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: r.data.regla.marca })).toEqual({ ok: true, data: { avisadas: 1 } });
>     // Quitar el cambio ya avisado ofrece «Ya no cambia» (sin aviso previo, `aviso: null` y la acción enseña `NADA_QUE_AVISAR`).
>     const q = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 6, marca: r.data.regla.marca });
>     if (!q.ok) throw new Error(q.message);
>     expect(q.data.aviso).toEqual({ tipo: 'yaNoCambia', alumnas: 1 });
>     expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: q.data.regla.marca })).toEqual({ ok: true, data: { avisadas: 1 } });
>     expect(await cuantasAceptaranAction()).toEqual({ ok: true, data: { alumnas: 1 } });
>     await entra(await makeMember(db, { role: 'recepcion' }));
>     expect(await cuantasAceptaranAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
>     expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: 24, desde })).toMatchObject({ ok: false, message: SIN_PERMISO });
>   });
> });
> ```
>
> - **El commit** no cambia de archivos. `conLaWeb(` sigue en 5: estas acciones no tocan la web.

> **Cambio del bloque 6 (2026-12-08).** Depende de la tarea 3 con el bloque 6. Lo de abajo no cambia, salvo dos cosas:
> - **`guardarTextoAction`:** `avisadas` sigue en la respuesta, pero en Términos y Privacidad ahora siempre es 0 (la hoja dice «Las alumnas lo aceptan al entrar», no «se avisó a N»); las pruebas de esta tarea no lo miran, así que no cambian. La web se reconstruye igual (`toca`).
> - **Las acciones de la alumna, nuevas.** Archivos: Create `src/app/alumna/_acciones/textos.ts`; Test `tests/alumna-textos-acciones.test.ts` (nuevo). Se suman al `git add` del commit.
>
> ```ts
> 'use server';
>
> import { db } from '@/db';
> import type { ActionResult } from '@/lib/action-result';
> import { runAlumnaAction } from '@/lib/alumna/action';
> import { aceptarTextos, textosPendientes, type Pendientes } from '@/lib/alumna/textos-pendientes';
>
> /** La pantalla `/textos` (bloque 6, textos6): lo que cambió de fondo y aún no acepta. Corre aunque tenga textos pendientes. */
> export async function textosPendientesAction(): Promise<ActionResult<Pendientes>> {
>   return runAlumnaAction((a) => textosPendientes(db, a.id), { allowTextosPendientes: true });
> }
>
> /** «Acepto» o «Acepto los dos»: la versión que leyó y qué documentos vio. */
> export async function aceptarTextosAction(input: { version: string; documentos: ('terminos' | 'privacidad')[] }): Promise<ActionResult<{ aceptados: ('terminos' | 'privacidad')[] }>> {
>   return runAlumnaAction((a) => aceptarTextos(db, a.id, input, new Date()), { allowTextosPendientes: true });
> }
> ```
>
> La prueba sigue el molde de `tests/alumna-avisos-acciones.test.ts`: `vi.mock('server-only', …)`, `vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }))` con `state.alumna = { id, profileComplete: true, textosPendientes: true }`, `globalThis.__lumaDb = db` y `await import('@/app/alumna/_acciones/textos')`. Casos:
> 1. Con un cambio de fondo de Términos guardado (con `guardarTexto` y una Gerencia de `makeEquipo`), `textosPendientesAction()` da `{ ok: true, data: { version, pendientes: [{ documento: 'terminos', … }] } }`.
> 2. `aceptarTextosAction({ version, documentos: ['terminos'] })` da `{ ok: true, data: { aceptados: ['terminos'] } }`, y la alumna queda con `termsVersion` = `version`.
> 3. Con una versión vieja: `{ ok: false, message: 'Mientras lo leías cambiamos algo más. Vuelve a leerlo.' }`. Con `{ version: '', documentos: [] }`: `{ ok: false, message: 'Revisa los datos.' }`.
> 4. Otra acción de la alumna con `textosPendientes: true` (por ejemplo `markAllNoticesReadAction` de `_acciones/avisos`) da `{ ok: false, message: 'Primero acepta los textos que cambiaron.' }`, y sin sesión las dos dan lo mismo que las demás acciones de la alumna.

Las acciones solo traducen: sesión → `Equipo` (o `Member`) → servicio → `ActionResult`. Siguen las mismas reglas que `src/app/panel/alumnas/actions.ts`:

- **Leer** usa a la persona que se ve («Ver como», `runEquipoRead`).
- **Guardar** usa la cuenta real (`runEquipoAction`). En «Ver como» no guarda nada.
- **La entrada** se revisa con zod (`entrada`). Paquetes y textos usan los esquemas que exportan sus servicios, que traen sus propios mensajes; políticas e ícono, uno de forma aquí. Cada servicio revisa su permiso.
- **El choque** («Alguien cambió esto mientras lo veías.») llega con `code: 'conflict'` y lo de ahora en `actual`.

**La web se reconstruye desde aquí** (decisión 9, función de la tarea 6). Cada guardado de un paquete, el `guardarHorarioAction` de la rama 1 y `guardarTextoAction` pasan su resultado por `conLaWeb`; el de textos con una condición (`toca`): solo si se escribió algo (`cambio`) y el documento sale en la web (Términos o Privacidad, «Solo corregí algo» o «Es un cambio de fondo»; el permiso de salud no). Si salió bien (y `toca` da true), `conLaWeb` deja `pedirReconstruccion` para **después de responder** (`after` de `next/server`, que en una Server Function corre al terminar la respuesta). La pantalla no espera a GitHub, y un fallo no deshace lo guardado: `pedirReconstruccion` nunca lanza y deja pendiente lo que no salió.

«Regresar a lo de su puesto» y su «Deshacer» van donde viven hoy las de Usuarios, en `src/app/panel/usuarios/actions.ts`, con `runAction` como `setPermissionAction`. Su choque trae `actual` sin tocar nada más: desde la rama 1, `toActionError` lo pasa, y `runAction` la usa.

**Files:**
- Modify: `src/app/panel/ajustes/actions.ts` (creado en la rama 1, tarea 15):
  - suma `paquetesAction`, `crearPaqueteAction`, `cambiarPaqueteAction`, `ponerALaVentaAction`, `politicasAction`, `cambiarReglaAction`, `textosAction`, `guardarTextoAction`, `iconoAction`, `guardarIconoAction` y `conLaWeb`;
  - `guardarHorarioAction` pasa por `conLaWeb`; `guardarTextoAction`, también, con su condición.
- Modify: `src/app/panel/usuarios/actions.ts` (suma `regresarAPuestoAction`, `restaurarPermisosAction`)
- Test: `tests/panel-ajustes-venta-acciones.test.ts` (nuevo)

Antes de escribir: leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`, como pide `AGENTS.md` para todo lo de Next.

- [ ] **Paso 1: Escribir la prueba que falla**

```ts
// tests/panel-ajustes-venta-acciones.test.ts
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { seedContent } from '@/lib/content/seed';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { loadMember, type Member } from '@/lib/member';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import type { Publisher } from '@/lib/publish/providers';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { readState } from '@/lib/system-state';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { makeStudio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Las acciones leen la sesión de Next y dejan trabajo para después de responder (`after`): aquí se reemplazan.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, despues: [] as (() => unknown)[] }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (fn: () => unknown) => {
    state.despues.push(fn);
  },
}));

const {
  cambiarPaqueteAction,
  cambiarReglaAction,
  crearPaqueteAction,
  guardarIconoAction,
  guardarTextoAction,
  iconoAction,
  paquetesAction,
  politicasAction,
  ponerALaVentaAction,
  textosAction,
} = await import('@/app/panel/ajustes/actions');
const { regresarAPuestoAction, restaurarPermisosAction } = await import('@/app/panel/usuarios/actions');

let db: Db;
const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const BAD = { ok: false, message: 'Revisa los datos.' };

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await seedContent(db);
  await ensureStartupPublication(db); // la publicación 1, lista: la que se pide reconstruir
  await makeStudio(db); // paquetes muestra, 12, 3 e Ilimitado
  state.session = null;
  state.despues = [];
});
afterEach(() => {
  delete (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher;
  vi.restoreAllMocks();
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
/** Quien publica, de prueba (lo toma `getPublisher`); anota los números que se le piden. */
function publicador(opts: { falla?: boolean } = {}) {
  const pedidas: number[] = [];
  (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = {
    dispatch: async (numero) => {
      if (opts.falla) throw new Error('GitHub 502');
      pedidas.push(numero);
      return { runId: null };
    },
    check: async () => ({ state: 'running' }),
    tokenExpiration: async () => null,
  };
  return pedidas;
}
/** Corre lo que las acciones dejaron para después de responder. */
async function despues() {
  for (const fn of state.despues.splice(0)) await fn();
}
async function paquete(nombre: string): Promise<PaqueteAjuste> {
  const r = await paquetesAction();
  if (!r.ok) throw new Error(r.message);
  return r.data.paquetes.find((p) => p.nombre === nombre)!;
}
/** Lo que manda la hoja: todo el paquete con su marca, y lo que cambia. */
const cambio = (p: PaqueteAjuste, over: Record<string, unknown> = {}) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado, ...over,
});

describe('paquetes desde el panel', () => {
  it('Gerencia crea, cambia y deja de vender; cada guardado pide reconstruir la web, después de responder', async () => {
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));

    expect(await crearPaqueteAction({ nombre: '20 clases', subtitulo: '', precioCents: 320000, clases: 20, vigenciaDias: 60, recomendado: false })).toMatchObject({ ok: true });
    expect(pedidas).toEqual([]); // todavía no: va después de responder
    await despues();
    expect(pedidas).toEqual([1]); // la publicación vigente, sin crear otra

    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: true });
    const tres = await paquete('3 clases');
    expect(tres.precioCents).toBe(65000);
    expect(await ponerALaVentaAction({ id: tres.id, aLaVenta: false, marca: tres.marca })).toMatchObject({ ok: true });
    await despues();
    expect(pedidas).toEqual([1, 1, 1]);
    expect((await paquete('3 clases')).aLaVenta).toBe(false);
  });

  it('si GitHub falla, lo guardado se queda y la reconstrucción queda pendiente para el reloj', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    publicador({ falla: true });
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: true });
    await despues(); // no lanza
    const [fila] = await db.select({ p: packageType.priceCents }).from(packageType).where(eq(packageType.key, '3'));
    expect(fila.p).toBe(65000);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
  });

  it('Recepción lee paquetes y políticas pero no cambia nada; la coach no lee', async () => {
    publicador();
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(recepcion);
    const r = await paquetesAction();
    expect(r.ok && r.data.paquetes.map((p) => p.nombre)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect(r.ok && r.data.puedeCambiar).toBe(false);
    expect(await politicasAction()).toMatchObject({ ok: true, data: { puedeCambiar: false } });
    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await textosAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(state.despues).toHaveLength(0);

    await entra(await makeMember(db, { role: 'coach' }));
    expect(await paquetesAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await politicasAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
  });

  it('cambiar la vigencia trae dónde los Términos dicen la de antes', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await cambiarPaqueteAction(cambio(await paquete('12 clases'), { vigenciaDias: 60 }))).toMatchObject({
      ok: true, data: { enTextos: [{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }] },
    });
  });
});

describe('textos legales desde el panel', () => {
  type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
  /** El documento como lo lee la hoja. */
  async function documento(d: TextoAjuste['documento']): Promise<TextoAjuste> {
    const r = await textosAction();
    if (!r.ok) throw new Error(r.message);
    return r.data.documentos.find((x) => x.documento === d)!;
  }
  const conSecciones = async (d: 'terminos' | 'privacidad') => (await documento(d)) as ConSecciones;

  it('guardar Términos o Privacidad pide reconstruir la web, de las dos formas; el permiso de salud y guardar lo mismo, no', async () => {
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));

    const terminos = await conSecciones('terminos');
    const corregido = await guardarTextoAction({
      documento: 'terminos', tipo: 'correccion', marca: terminos.marca, contenido: { intro: `${terminos.intro} Corregido.`, secciones: terminos.secciones },
    });
    expect(corregido).toMatchObject({ ok: true, data: { cambio: true } });
    expect(pedidas).toEqual([]); // después de responder
    await despues();
    expect(pedidas).toEqual([1]);

    const privacidad = await conSecciones('privacidad');
    expect(
      await guardarTextoAction({ documento: 'privacidad', tipo: 'fondo', marca: privacidad.marca, contenido: { intro: `${privacidad.intro} Nuevo.`, secciones: privacidad.secciones } }),
    ).toMatchObject({ ok: true, data: { cambio: true } });
    await despues();
    expect(pedidas).toEqual([1, 1]);

    // El mismo texto otra vez, como corrección: no se escribe nada y la web no se toca.
    const igual = await conSecciones('terminos');
    expect(
      await guardarTextoAction({ documento: 'terminos', tipo: 'correccion', marca: igual.marca, contenido: { intro: igual.intro, secciones: igual.secciones } }),
    ).toMatchObject({ ok: true, data: { cambio: false } });
    // El permiso de salud no sale en la web.
    const salud = await documento('permisoSalud');
    expect(
      await guardarTextoAction({ documento: 'permisoSalud', tipo: 'correccion', marca: salud.marca, contenido: { texto: 'Acepto que LÜMA guarde mis datos de salud para cuidar mi clase.' } }),
    ).toMatchObject({ ok: true, data: { cambio: true } });
    expect(state.despues).toHaveLength(0);
    expect(pedidas).toEqual([1, 1]);
  });
});

describe('choques, «Ver como» y datos que no son de fiar', () => {
  it('el choque trae lo de ahora en `actual`, en paquetes, políticas, textos e ícono; y no pide reconstruir', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    const tres = await paquete('3 clases');
    expect(await cambiarPaqueteAction(cambio(tres, { precioCents: 65000, marca: 'vieja' }))).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { id: tres.id, precioCents: 60000 },
    });
    expect(state.despues).toHaveLength(0);

    const pol = await politicasAction();
    if (!pol.ok) throw new Error(pol.message);
    const regla = pol.data.grupos.flatMap((g) => g.reglas).find((x) => x.tipo === 'numero')!;
    expect(await cambiarReglaAction({ clave: regla.clave, valor: regla.valor, marca: 'vieja' })).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: regla.clave, marca: regla.marca },
    });

    const tex = await textosAction();
    if (!tex.ok) throw new Error(tex.message);
    const terminos = tex.data.documentos.find((d) => d.documento === 'terminos')!;
    if (terminos.documento !== 'terminos') throw new Error('terminos');
    expect(
      await guardarTextoAction({ documento: 'terminos', tipo: 'correccion', marca: 'vieja', contenido: { intro: `${terminos.intro} Corregido.`, secciones: terminos.secciones } }),
    ).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { documento: 'terminos', marca: terminos.marca } });

    const ico = await iconoAction();
    if (!ico.ok) throw new Error(ico.message);
    expect(await guardarIconoAction({ icono: 'marfil', marca: 'vieja' })).toMatchObject({ ok: false, code: 'conflict', actual: { icono: ico.data.icono, marca: ico.data.marca } });
    expect(await guardarIconoAction({ icono: 'marfil', marca: ico.data.marca })).toMatchObject({ ok: true });
  });

  it('en «Ver como» no se guarda nada (y no se pide reconstruir)', async () => {
    publicador();
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'recepcion' }));
    expect(await crearPaqueteAction({ nombre: '20 clases', subtitulo: '', precioCents: 320000, clases: 20, vigenciaDias: 60, recomendado: false })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: 8, marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await guardarIconoAction({ icono: 'marfil', marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await regresarAPuestoAction(gerencia.id)).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(state.despues).toHaveLength(0);
    expect((await db.select().from(packageType)).map((p) => p.name)).not.toContain('20 clases');
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia);
    const tres = await paquete('3 clases');
    expect(await crearPaqueteAction(null as never)).toEqual(BAD);
    expect(await ponerALaVentaAction({ id: tres.id, aLaVenta: 'si', marca: tres.marca } as never)).toEqual(BAD);
    expect(await cambiarReglaAction({ clave: 5, valor: 8, marca: 'x' } as never)).toEqual(BAD);
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: { a: 1 }, marca: 'x' } as never)).toEqual(BAD);
    expect(await guardarTextoAction({ documento: 'otro', tipo: 'fondo', marca: 'x', contenido: {} } as never)).toEqual(BAD);
    expect(await guardarTextoAction({ documento: 'permisoSalud', tipo: 'fondo', marca: 'x', contenido: { texto: 'a\u0000b' } })).toEqual(BAD);
    expect(await guardarIconoAction({ icono: 'rojo', marca: 'x' } as never)).toEqual(BAD);
    expect(await regresarAPuestoAction(5 as never)).toEqual(BAD);
    expect(await restaurarPermisosAction(gerencia.id, { permisos: 'todos', marca: 'x' } as never)).toEqual(BAD);
    expect(state.despues).toHaveLength(0);
  });
});

describe('«Regresar a lo de su puesto» desde Usuarios', () => {
  it('regresa, choca con la marca vieja trayendo lo de ahora, y deshace con la buena; no toca la web', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    await entra(gerencia);
    const r = await regresarAPuestoAction(vero.id);
    expect(r).toMatchObject({ ok: true, data: { nombre: 'Vero', puesto: 'Recepción', antes: { permisos: ['web.publicar'] } } });
    if (!r.ok) return;
    expect(await restaurarPermisosAction(vero.id, { permisos: r.data.antes.permisos, marca: 'vieja' })).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { permisos: r.data.ahora.permisos },
    });
    expect(await restaurarPermisosAction(vero.id, { permisos: r.data.antes.permisos, marca: r.data.ahora.marca })).toMatchObject({ ok: true, data: { permisos: ['web.publicar'] } });
    expect([...(await getUserPermissions(db, vero.id))]).toEqual(['web.publicar']);
    expect(state.despues).toHaveLength(0);
  });

  it('sin «Manejar las cuentas del equipo», no', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(recepcion);
    expect(await regresarAPuestoAction(recepcion.id)).toMatchObject({ ok: false, message: SIN_PERMISO });
  });
});

it('el aviso del choque habla de la persona, no a ella', () => {
  expect(MIENTRAS_LO_VEIAS).not.toMatch(A_LA_ALUMNA);
});
```

Notas de la prueba:

- **`cancelarHoras`:** es una regla numérica de `bookingRulesSchema`. Si su nombre real es otro, se usa el de la primera regla de `GRUPOS_POLITICAS` de la tarea 2. En «Ver como» el servicio no llega a leerla, y en «datos que no son de fiar» la forma falla antes.
- **El texto con `\u0000`:** lo frena el esquema de forma de la acción, antes de llegar al servicio.

- [ ] **Paso 2: Correrla y ver que falla**

Run: `P test tests/panel-ajustes-venta-acciones.test.ts`
Expected: FAIL: `paquetesAction` y las demás no existen en `@/app/panel/ajustes/actions`, ni `regresarAPuestoAction` en Usuarios.

- [ ] **Paso 3: Las acciones de Ajustes.** En `src/app/panel/ajustes/actions.ts`, sumar a los imports (los que ya estén, como `revalidatePath`, `z`, `db`, `ActionResult`, `entrada`, `runEquipoAction`, `runEquipoRead` y `texto`, no se repiten):

```ts
import { after } from 'next/server';
import { ICONOS_APP } from '@/lib/ajustes/icono';
import { guardarIcono, leerIcono } from '@/lib/equipo/icono';
import { cambiarPaquete, cambioPaqueteSchema, crearPaquete, datosPaqueteSchema, leerPaquetes, ponerALaVenta, ventaPaqueteSchema } from '@/lib/equipo/paquetes';
import { cambiarRegla, leerPoliticas } from '@/lib/equipo/politicas';
import { DOCUMENTOS, guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { pedirReconstruccion } from '@/lib/publish/reconstruir';
```

y al final del archivo:

```ts
/*
 * Ajustes de venta (plan de la 2b, rama 2): paquetes, políticas, textos legales e ícono. Paquetes y textos validan con el
 * esquema de su servicio (trae sus mensajes); aquí, políticas e ícono, solo la forma. Lo que sale en la web (paquetes, el
 * horario de siempre, Términos y Privacidad) pide reconstruirla después de responder (`conLaWeb`).
 */

const marcaVista = texto.min(1).max(200);
const reglaSchema = z.object({
  clave: texto.max(60),
  valor: z.union([z.number(), z.boolean(), z.array(z.number()).max(50)]),
  marca: marcaVista,
});
/** Sin el carácter nulo en ningún texto del documento (Postgres no lo guarda) y de un tamaño razonable. */
const contenidoSchema = z.unknown().refine((v) => {
  const json = JSON.stringify(v ?? null);
  return !json.includes('\\u0000') && json.length <= 200_000;
});
const textoSchema = z.object({ documento: z.enum(DOCUMENTOS), tipo: z.enum(['correccion', 'fondo']), marca: marcaVista, contenido: contenidoSchema });
const iconoSchema = z.object({ icono: z.enum(ICONOS_APP), marca: marcaVista });

/**
 * Lo que sale en la web (paquetes, el horario de siempre, Términos y Privacidad): si se guardó, después de responder se
 * pide reconstruirla (decisión 9). `toca`, si viene, dice si lo guardado sale en la web (un texto: solo si cambió y no es
 * el permiso de salud). `pedirReconstruccion` nunca lanza; lo que no salga queda pendiente y lo vuelve a pedir el reloj.
 */
const conLaWeb = <T>(r: ActionResult<T>, toca: (data: T) => boolean = () => true) => {
  if (r.ok && toca(r.data)) after(() => pedirReconstruccion(db, new Date()));
  return r;
};

export async function paquetesAction() {
  return runEquipoRead(async (e) => leerPaquetes(db, e, new Date()));
}
export async function crearPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => crearPaquete(db, e, entrada(datosPaqueteSchema, input), new Date()))));
}
export async function cambiarPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => cambiarPaquete(db, e, entrada(cambioPaqueteSchema, input), new Date()))));
}
/** «Se vende»: dejar de vender o volver a vender. */
export async function ponerALaVentaAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => ponerALaVenta(db, e, entrada(ventaPaqueteSchema, input), new Date()))));
}

export async function politicasAction() {
  return runEquipoRead(async (e) => leerPoliticas(db, e));
}
/** Un número, un interruptor (su «Deshacer» es volver a mandarlo con la marca nueva) o las metas. */
export async function cambiarReglaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => cambiarRegla(db, e, entrada(reglaSchema, input), new Date())));
}

export async function textosAction() {
  return runEquipoRead(async (e) => leerTextos(db, e));
}
/**
 * `tipo`: «Solo corregí algo» (`correccion`) o «Es un cambio de fondo» (`fondo`, con aviso en la campana). Si cambió
 * Términos o Privacidad (de las dos formas), la web se reconstruye; el permiso de salud no sale en ella.
 */
export async function guardarTextoAction(input: unknown) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => guardarTexto(db, e, entrada(textoSchema, input) as Parameters<typeof guardarTexto>[2], new Date()))),
    (t) => t.cambio && t.texto.documento !== 'permisoSalud',
  );
}

export async function iconoAction() {
  return runEquipoRead(async (e) => leerIcono(db, e));
}
export async function guardarIconoAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => guardarIcono(db, e, entrada(iconoSchema, input), new Date())));
}
```

`refrescar` es el de la tarea 15 de la rama 1, en este mismo archivo (`revalidatePath('/panel', 'layout')` si salió bien). No se repite.

En `guardarHorarioAction` (rama 1, tarea 15), lo que hoy devuelve pasa por `conLaWeb`. Si hoy es `return refrescar(await runEquipoAction(…));`, queda `return conLaWeb(refrescar(await runEquipoAction(…)));`. Es el único cambio a esa acción.

- **El `as Parameters<…>` de `guardarTexto`:** la acción revisa solo la forma de fuera, y `guardarTexto` revisa `contenido` con sus propios mensajes por campo (tarea 3, `mensajeDe`). Por eso no se usa aquí su `guardarTextoSchema`, que los volvería «Revisa los datos.».
- **El doble `parseInput` de paquetes no cambia nada:** `entrada` ya da sus mensajes (los esquemas los traen, y `entrada` los conserva con su campo), y el servicio los vuelve a revisar sobre lo ya limpio.

- [ ] **Paso 4: Comprobar que `runAction` también lleva `actual`.**

Run: `grep -n "CambioMientrasError" src/lib/action-result.ts`
Expected: lo encuentra. La tarea 15 de la rama 1 hizo que `toActionError` pase `actual` cuando el error es un `CambioMientrasError`. `runAction` usa la misma `toActionError`, así que el choque de Usuarios lo trae sin cambiar nada.

Si no lo encuentra, la rama 1 no está unida: se para y se avisa. No se rehace aquí.

- [ ] **Paso 5: Las acciones de Usuarios.** En `src/app/panel/usuarios/actions.ts`, sumar a los imports:

```ts
import { z } from 'zod';
import { entrada, texto } from '@/lib/equipo/sesion';
import { regresarAPuesto, restaurarPermisos, type PermisosDe, type Regreso } from '@/lib/permissions/puesto';
```

y después de `setPermissionAction`:

```ts
/** El id de una persona del equipo (texto de Better Auth). */
const idPersona = texto.min(1).max(100);
const restaurarSchema = z.object({ permisos: z.array(texto.max(60)).max(100), marca: texto.min(1).max(200) });

/** «Regresar a lo de su puesto», de una vez. Devuelve lo que tenía (`antes`) y la marca de lo que quedó, para «Deshacer». */
export async function regresarAPuestoAction(id: string): Promise<ActionResult<Regreso>> {
  const r = await runAction((actor) => regresarAPuesto(db, actor, { userId: entrada(idPersona, id) }));
  if (r.ok) refresh(id);
  return r;
}

/** Su «Deshacer»: la regresa a `permisos` si nadie le movió nada (marca); si sí, `code: 'conflict'` con lo de ahora. */
export async function restaurarPermisosAction(id: string, input: { permisos: string[]; marca: string }): Promise<ActionResult<PermisosDe>> {
  const r = await runAction((actor) => restaurarPermisos(db, actor, { userId: entrada(idPersona, id), ...entrada(restaurarSchema, input) }));
  if (r.ok) refresh(id);
  return r;
}
```

`tests/write-guard.test.ts` no cambia: los dos archivos guardan solo por `runAction` y `runEquipoAction`.

- [ ] **Paso 6: Correr las pruebas**

Run: `P test tests/panel-ajustes-venta-acciones.test.ts tests/write-guard.test.ts tests/action-result-keys.test.ts tests/equipo-acciones.test.ts`
Expected: PASS. Si la rama 1 tiene su propia prueba de las acciones de Ajustes (tarea 15), también se corre: `guardarHorarioAction` responde igual que antes.

Run: `grep -c "conLaWeb(" src/app/panel/ajustes/actions.ts`
Expected: 5. Son los tres de paquetes, `guardarHorarioAction` y `guardarTextoAction`; la definición no cuenta porque no lleva `(` pegado al nombre.

- [ ] **Paso 7: La batería, tsc, lint y commit**

```bash
P test
P exec tsc --noEmit; P lint
git add src/app/panel/ajustes/actions.ts src/app/panel/usuarios/actions.ts tests/panel-ajustes-venta-acciones.test.ts
git commit -m "Panel: acciones de paquetes, políticas, textos, ícono y «Regresar a lo de su puesto»; guardar un paquete, el horario, los Términos o la Privacidad pide reconstruir la web después de responder"
```

---

---

### Tarea 8: El repo de la web lee el horario de clases y los paquetes del sistema

Decisión 10. Hoy la web arma dos cosas sin el sistema:

- **Precios** (`src/components/clases/Precios.astro`) pinta las seis tarjetas de `pricingPlans` de `src/config/content.ts`, con precios fijos, y cada tarjeta lleva su liga: carrito de Acuity (8 y 12), página de reservas (muestra, 16 e Ilimitado) o la cita de Acuity (suelta).
- **«Horarios»**, en Nuestra clase (`src/components/clases/NuestraClase.astro`), no dice las horas de clase: enseña el **horario de atención** del sistema (`estudio.horario`, «Lunes a Sábado · Mañana: 6:00 – 11:00 AM · Tarde: 5:00 – 10:00 PM»).

Cómo baja los datos: `src/data/sistema.ts` (`getSistema`, `loadSistema`) pide `/api/public/site` una vez por build. En un build de publicación pide `?publicacion=N`. Si el sistema no contesta, en un build de código usa la copia `src/data/sistema.json`. La revisión de la forma está en `src/data/sistema-check.mjs`.

Con esta tarea:

- **Precios** toma los paquetes del sistema (`paquetes`, tarea 6). La liga de cada tarjeta sale de la tarjeta de `content.ts` con la misma **clave**. Un paquete nuevo del panel lleva a la página de reservas.
- **«Horarios»** dice las horas de clase (`clases`), juntando los días seguidos que tienen las mismas horas.
- **Respaldo:** si el sistema no los manda (uno anterior, o la copia de hoy) o no hay ninguno, queda lo de hoy.
- **Lo demás no cambia:** los mismos componentes, clases de CSS y lugares. La pastilla de días («Lun – Sáb») y «Clases de 50 min.» siguen saliendo del horario de atención y de `classInfo`.
- **Términos y Privacidad** van en la tarea 8b, en esta misma rama y worktree. Aquí solo se suman a las capturas (paso 2), para que las de «antes» se tomen antes de tocar nada; esta tarea no las cambia y su comparación debe decir que no cambiaron.

**Se para y se le enseña al usuario** (decisión 10) antes del commit, porque cambian textos:

- **«Horarios»:** pasa del horario de atención a las horas de clase.
- **La clase muestra:** su renglón dice «Tu primera clase, una sola vez» en vez de «Tu primera clase».
- **Los nombres:** «Clase muestra», «8 clases»… van en minúsculas en el sistema. Se ven igual (la tarjeta los pone en mayúsculas con CSS), pero cambia el texto del lector de pantalla.

Se le dicen además tres cosas que siguen fijas:

- **Las preguntas frecuentes** traen precios, vigencias y reglas escritas a mano en `content.ts` (`faqsHome`, `faqsPricing`).
- **Acuity:** mientras se venda por Acuity, cambiar el precio, las clases o la vigencia en el panel cambia la web pero no el carrito de Acuity.
- **El nombre de la coach por turno:** el endpoint ya lo manda, pero la web no lo enseña. ¿Lo quiere?

Carpeta: `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes` (rama `web-horario-paquetes`, sale de `main`). No se toca `luma\web`. Aquí **`PW`** abrevia `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes`, y `P` es el del repo de reservas.

**Files** (en el worktree de la web):
- Modify: `src/data/sistema.ts` (tipos `Clase` y `Paquete`; `Sistema` suma `clases?` y `paquetes?`)
- Modify: `src/data/sistema-check.mjs` (revisa `clases` y `paquetes` si vienen)
- Modify: `src/config/content.ts` (`clave` en cada tarjeta de `pricingPlans`)
- Create: `src/data/precios.ts` (`PlanWeb`, `PLANES_DE_RESPALDO`, `planesDeLaWeb`)
- Create: `src/data/clases.ts` (`listaDeHoras`, `renglonesDeClases`)
- Modify: `src/components/clases/Precios.astro`, `src/components/clases/NuestraClase.astro`
- Modify: `tests/build-output.test.ts` («Clases e Inicio dicen los días y horas…»), `tests/smoke.test.ts` (precios y ligas de Acuity, contra lo usado), `tests/sistema.test.ts` (casos nuevos), `scripts/probar-otro-sistema.mjs` (manda otro horario de clases y otros paquetes)
- Create: `tests/precios.test.ts`, `tests/clases.test.ts`, `tests/capturas.e2e.ts`, `scripts/comparar-capturas.mjs`

- [ ] **Paso 1: El worktree y sus paquetes**

```powershell
git -C C:\Users\OMARCHI\Documents\Developer\luma\web worktree add ..\.worktrees\w-horario-paquetes -b web-horario-paquetes main
npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes install
PW exec playwright install chromium
```

- [ ] **Paso 2: Las capturas y su comparación** (antes de tocar las páginas)

```ts
// tests/capturas.e2e.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

// Capturas de Clases, Términos y Privacidad para comparar antes y después de un cambio. Solo con CAPTURAS=<etiqueta>:
// guarda test-results/capturas/<etiqueta>-<página>-<ancho>.png y, en el .json del mismo nombre, el alto de cada parte
// de la página, el de cada sección con título y el texto que se lee. `node scripts/comparar-capturas.mjs antes despues`
// dice qué cambió de tamaño y qué texto cambió.
const etiqueta = process.env.CAPTURAS;
const PAGINAS = ['clases', 'terminos', 'privacidad'];
const ANCHOS = [1920, 1440, 1024, 390];
const carpeta = resolve('test-results/capturas');

test.skip(!etiqueta, 'Solo con CAPTURAS=<etiqueta> (antes, despues o textos)');

for (const pagina of PAGINAS) {
  for (const ancho of ANCHOS) test(`${pagina} a ${ancho}`, async ({ page }) => {
    mkdirSync(carpeta, { recursive: true });
    // Con movimiento reducido las secciones que aparecen al bajar ya están visibles en la captura completa.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto(`/${pagina}`);
    // Bajar toda la página para que carguen las fotos diferidas, y volver arriba.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: resolve(carpeta, `${etiqueta}-${pagina}-${ancho}.png`), fullPage: true });
    const medidas = await page.evaluate(() => {
      const alto = (el: Element) => Math.round(el.getBoundingClientRect().height);
      const out: Record<string, number | number[] | string> = { pagina: document.documentElement.scrollHeight };
      document.querySelectorAll('body > header, main > *, body > footer').forEach((el, i) => {
        out[el.id || `${el.tagName.toLowerCase()}-${i}`] = alto(el);
      });
      out.tarjetas = [...document.querySelectorAll('.pricing-card')].map(alto);
      // Cada sección con título (en Términos y Privacidad, la de `PolicySection`: el título y su contenido).
      out.secciones = [...document.querySelectorAll('main h2')].map((h) => alto(h.parentElement?.parentElement ?? h));
      // Lo que se lee, para ver si cambió algún texto (no cuenta como medida).
      out.texto = (document.querySelector('main') as HTMLElement | null)?.innerText ?? '';
      return out;
    });
    writeFileSync(resolve(carpeta, `${etiqueta}-${pagina}-${ancho}.json`), `${JSON.stringify(medidas, null, 2)}\n`);
    expect(medidas.pagina).toBeGreaterThan(0);
  });
}
```

```js
// scripts/comparar-capturas.mjs
// Compara dos juegos de capturas (tests/capturas.e2e.ts): qué cambió de alto, por página y ancho, y qué renglones de
// texto cambiaron (por página, a 1440).
// Uso: node scripts/comparar-capturas.mjs antes despues
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error('Uso: node scripts/comparar-capturas.mjs <antes> <después>');
  process.exit(2);
}
const carpeta = resolve('test-results/capturas');
const leer = (etiqueta, pagina, ancho) => JSON.parse(readFileSync(resolve(carpeta, `${etiqueta}-${pagina}-${ancho}.json`), 'utf-8'));
const renglones = (texto) => String(texto ?? '').split('\n').map((r) => r.trim()).filter(Boolean);
let cambios = 0;
let textos = 0;
for (const pagina of ['clases', 'terminos', 'privacidad']) {
  for (const ancho of [1920, 1440, 1024, 390]) {
    const x = leer(a, pagina, ancho);
    const y = leer(b, pagina, ancho);
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (k === 'texto') continue;
      if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) {
        cambios++;
        console.log(`${pagina} · ${ancho} px · ${k}: ${JSON.stringify(x[k])} → ${JSON.stringify(y[k])}`);
      }
    }
    if (ancho !== 1440) continue;
    const antes = renglones(x.texto);
    const despues = renglones(y.texto);
    for (const r of antes.filter((r) => !despues.includes(r))) {
      textos++;
      console.log(`${pagina} · texto · antes: ${r}`);
    }
    for (const r of despues.filter((r) => !antes.includes(r))) {
      textos++;
      console.log(`${pagina} · texto · después: ${r}`);
    }
  }
}
console.log(cambios === 0 ? 'Nada cambió de tamaño.' : `${cambios} medidas cambiaron.`);
console.log(textos === 0 ? 'Ningún texto cambió.' : `${textos} renglones de texto cambiaron.`);
```

`test-results/` ya está en `.gitignore`: las capturas no van al repo.

- [ ] **Paso 3: Las capturas de antes, con el sistema local.** Las dos tandas usan los mismos datos del sistema: así lo único distinto es el código.

1. Revisar que el puerto 4173 esté libre (`Get-NetTCPConnection -LocalPort 4173` sin resultado). `playwright.config.ts` usa `reuseExistingServer`, y con el puerto ocupado capturaría otra web.
2. Levantar el sistema de esta rama, en segundo plano: `$env:E2E_PORT='3107'; npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-ajustes e2e:server`. Siembra los paquetes y el horario de `seed-data.ts`, que son los que lleva el sistema de verdad (`scripts/reservas-cargar.ts`).
3. Capturar:

```powershell
$env:SISTEMA_URL='http://localhost:3107'; PW build
$env:CAPTURAS='antes'; PW exec playwright test tests/capturas.e2e.ts
Remove-Item Env:CAPTURAS
```

Expected: 12 pasan (Clases, Términos y Privacidad, a cuatro anchos); en `test-results\capturas` quedan `antes-clases-1920.png` … `antes-privacidad-390.png` y sus `.json`.

- [ ] **Paso 4: Escribir las pruebas que fallan**

```ts
// tests/precios.test.ts
import { describe, expect, it } from 'vitest';
import { PLANES_DE_RESPALDO, planesDeLaWeb } from '../src/data/precios';
import type { Paquete } from '../src/data/sistema';

const paquete = (over: Partial<Paquete> = {}): Paquete => ({
  clave: '12', nombre: '12 clases', subtitulo: '', precioCentavos: 210000, clases: 12, vigenciaDias: 30, recomendado: true, muestra: false, ...over,
});

describe('las tarjetas de Precios', () => {
  it('sin paquetes del sistema (o ninguno a la venta) son las de content.ts, con sus ligas de hoy', () => {
    expect(planesDeLaWeb({})).toBe(PLANES_DE_RESPALDO);
    expect(planesDeLaWeb({ paquetes: [] })).toBe(PLANES_DE_RESPALDO);
    expect(PLANES_DE_RESPALDO.map((p) => [p.clave, p.price, p.packageId, p.useBookingLink])).toEqual([
      ['muestra', 150, null, true],
      ['suelta', 200, null, false],
      ['8', 1450, '2167286', false],
      ['12', 2100, '2167675', false],
      ['16', 2650, null, true],
      ['ilimitado', 3400, null, true],
    ]);
  });

  it('con paquetes del sistema: en su orden, precio en pesos, y la liga de la tarjeta con su misma clave', () => {
    const nuevo = '3f2a9c4e-1b7d-4e8a-9c3f-2d1e0b9a8c7d';
    const planes = planesDeLaWeb({
      paquetes: [
        paquete({ clave: 'muestra', nombre: 'Clase muestra', subtitulo: 'Tu primera clase, una sola vez', precioCentavos: 15000, clases: 1, recomendado: false, muestra: true }),
        paquete(),
        paquete({ clave: 'ilimitado', nombre: 'Ilimitado', subtitulo: 'Una clase por día', precioCentavos: 340000, clases: null, recomendado: false }),
        paquete({ clave: nuevo, nombre: '10 clases', precioCentavos: 190000, clases: 10, vigenciaDias: 60, recomendado: false }),
      ],
    });
    expect(planes).toEqual([
      { clave: 'muestra', name: 'Clase muestra', price: 150, kind: 'session', classes: 1, subtitle: 'Tu primera clase, una sola vez', validity: null, popular: false, packageId: null, useBookingLink: true },
      { clave: '12', name: '12 clases', price: 2100, kind: 'package', classes: 12, subtitle: null, validity: '30 días', popular: true, packageId: '2167675', useBookingLink: false },
      { clave: 'ilimitado', name: 'Ilimitado', price: 3400, kind: 'package', classes: null, subtitle: 'Una clase por día', validity: '30 días', popular: false, packageId: null, useBookingLink: true },
      // Uno nuevo del panel: a la página de reservas.
      { clave: nuevo, name: '10 clases', price: 1900, kind: 'package', classes: 10, subtitle: null, validity: '60 días', popular: false, packageId: null, useBookingLink: true },
    ]);
  });
});
```

```ts
// tests/clases.test.ts
import { describe, expect, it } from 'vitest';
import { listaDeHoras, renglonesDeClases } from '../src/data/clases';
import type { Clase } from '../src/data/sistema';

const t = (dia: number, turno: Clase['turno'], horas: string[]): Clase => ({ dia, turno, horas, minutos: 50, coach: null });
const MANANA = ['08:00', '09:00', '10:00'];

describe('el horario de clases en palabras', () => {
  it('las horas: una, dos o varias, con AM y PM', () => {
    expect(listaDeHoras(['08:00'])).toBe('8:00 AM');
    expect(listaDeHoras(['19:00', '18:00'])).toBe('6:00 y 7:00 PM');
    expect(listaDeHoras(MANANA)).toBe('8:00, 9:00 y 10:00 AM');
    expect(listaDeHoras(['11:00', '12:00', '13:30'])).toBe('11:00 AM, 12:00 y 1:30 PM');
  });

  it('junta los días seguidos con las mismas horas, mañana antes que tarde; los días sin clases no salen', () => {
    const clases = [
      ...[0, 1, 2, 3].flatMap((d) => [t(d, 'tarde', ['18:00', '19:00', '20:00']), t(d, 'manana', MANANA)]),
      t(4, 'manana', MANANA),
      t(4, 'tarde', ['18:00', '19:00']),
      t(5, 'manana', MANANA),
    ];
    expect(renglonesDeClases(clases)).toEqual([
      { dias: 'Lunes a jueves', horas: 'Mañana: 8:00, 9:00 y 10:00 AM · Tarde: 6:00, 7:00 y 8:00 PM' },
      { dias: 'Viernes', horas: 'Mañana: 8:00, 9:00 y 10:00 AM · Tarde: 6:00 y 7:00 PM' },
      { dias: 'Sábado', horas: 'Mañana: 8:00, 9:00 y 10:00 AM' },
    ]);
  });

  it('dos días seguidos: «Lunes y martes»; con un hueco, aparte; sin clases, nada', () => {
    expect(renglonesDeClases([t(0, 'manana', ['08:00']), t(1, 'manana', ['08:00']), t(3, 'manana', ['08:00'])])).toEqual([
      { dias: 'Lunes y martes', horas: 'Mañana: 8:00 AM' },
      { dias: 'Jueves', horas: 'Mañana: 8:00 AM' },
    ]);
    expect(renglonesDeClases([])).toEqual([]);
  });
});
```

Al final de `tests/sistema.test.ts`:

```ts
describe('horario de clases y paquetes del sistema', () => {
  const clases = [{ dia: 0, turno: 'manana', horas: ['08:00', '09:00'], minutos: 50, coach: 'Gaby' }];
  const paquetes = [
    { clave: '12', nombre: '12 clases', subtitulo: '', precioCentavos: 210000, clases: 12, vigenciaDias: 30, recomendado: true, muestra: false },
  ];

  it('son opcionales; bien formados pasan (con coach o sin ella, con Ilimitado)', () => {
    expect(sistemaError(copia)).toBeNull();
    expect(sistemaError({ ...copia, clases, paquetes })).toBeNull();
    expect(sistemaError({ ...copia, clases: [{ ...clases[0], coach: null }], paquetes: [{ ...paquetes[0], clases: null }] })).toBeNull();
  });

  it('dice qué campo viene mal', () => {
    expect(sistemaError({ ...copia, clases: {} })).toBe('clases');
    expect(sistemaError({ ...copia, clases: [{ ...clases[0], dia: 7 }] })).toBe('clases[0].dia');
    expect(sistemaError({ ...copia, clases: [{ ...clases[0], turno: 'noche' }] })).toBe('clases[0].turno');
    expect(sistemaError({ ...copia, clases: [{ ...clases[0], horas: ['8:00'] }] })).toBe('clases[0].horas');
    expect(sistemaError({ ...copia, clases: [{ ...clases[0], minutos: 0 }] })).toBe('clases[0].minutos');
    expect(sistemaError({ ...copia, paquetes: {} })).toBe('paquetes');
    expect(sistemaError({ ...copia, paquetes: [{ ...paquetes[0], nombre: ' ' }] })).toBe('paquetes[0].nombre');
    expect(sistemaError({ ...copia, paquetes: [{ ...paquetes[0], precioCentavos: 0 }] })).toBe('paquetes[0].precioCentavos');
    expect(sistemaError({ ...copia, paquetes: [{ ...paquetes[0], clases: 0 }] })).toBe('paquetes[0].clases');
    expect(sistemaError({ ...copia, paquetes: [{ ...paquetes[0], recomendado: 'si' }] })).toBe('paquetes[0].recomendado');
  });
});
```

- [ ] **Paso 5: Correrlas y ver que fallan**

Run: `PW exec vitest run tests/precios.test.ts tests/clases.test.ts tests/sistema.test.ts`
Expected: FAIL: no existen `src/data/precios.ts` ni `src/data/clases.ts`; en `sistema.test.ts`, «dice qué campo viene mal» falla porque hoy esos campos no se revisan.

- [ ] **Paso 6: Los tipos y la revisión.** En `src/data/sistema.ts`, antes de `export type Sistema`:

```ts
/** Un turno del horario de clases (el de siempre, como lo ve la app los 7 días desde el build). `dia`: 0 = lunes. `horas`: «08:00». */
export type Clase = { dia: number; turno: 'manana' | 'tarde'; horas: string[]; minutos: number; coach: string | null };
/** Un paquete a la venta, en el orden del sistema. `clases` null = ilimitado; `precioCentavos` en centavos de peso. */
export type Paquete = {
  clave: string;
  nombre: string;
  subtitulo: string;
  precioCentavos: number;
  clases: number | null;
  vigenciaDias: number;
  recomendado: boolean;
  muestra: boolean;
};
```

y al final de `Sistema`, después de `fotos?: Espacio[];`:

```ts
  /** El horario de clases y los paquetes, leídos al momento. Un sistema anterior no los manda: la web usa lo suyo. */
  clases?: Clase[];
  paquetes?: Paquete[];
```

En `src/data/sistema-check.mjs`, después de `isHttps`:

```js
const isHora = (/** @type {unknown} */ v) => isStr(v) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
```

y en `sistemaError`, justo antes del `return null;` final:

```js
  // El horario de clases y los paquetes: opcionales (un sistema anterior no los manda; la web usa lo suyo).
  if (v.clases !== undefined) {
    if (!Array.isArray(v.clases)) return 'clases';
    for (let i = 0; i < v.clases.length; i++) {
      const c = v.clases[i];
      const at = `clases[${i}]`;
      if (!isObj(c)) return at;
      const dia = /** @type {number} */ (c.dia);
      if (!Number.isInteger(dia) || dia < 0 || dia > 6) return `${at}.dia`;
      if (c.turno !== 'manana' && c.turno !== 'tarde') return `${at}.turno`;
      if (!Array.isArray(c.horas) || !c.horas.every(isHora)) return `${at}.horas`;
      if (!isPosInt(c.minutos)) return `${at}.minutos`;
      if (c.coach !== null && !isStr(c.coach)) return `${at}.coach`;
    }
  }
  if (v.paquetes !== undefined) {
    if (!Array.isArray(v.paquetes)) return 'paquetes';
    for (let i = 0; i < v.paquetes.length; i++) {
      const p = v.paquetes[i];
      const at = `paquetes[${i}]`;
      if (!isObj(p)) return at;
      if (!isStr(p.clave) || !p.clave) return `${at}.clave`;
      if (!isStr(p.nombre) || !p.nombre.trim()) return `${at}.nombre`;
      if (!isStr(p.subtitulo)) return `${at}.subtitulo`;
      if (!isPosInt(p.precioCentavos)) return `${at}.precioCentavos`;
      if (p.clases !== null && !isPosInt(p.clases)) return `${at}.clases`;
      if (!isPosInt(p.vigenciaDias)) return `${at}.vigenciaDias`;
      if (typeof p.recomendado !== 'boolean') return `${at}.recomendado`;
      if (typeof p.muestra !== 'boolean') return `${at}.muestra`;
    }
  }
```

- [ ] **Paso 7: La clave de cada tarjeta.** En `src/config/content.ts`, dentro de `pricingPlans`, cada tarjeta suma `clave` como primer campo (la `key` del paquete en el sistema, `seed-data.ts` de reservas). En orden: `clave: 'muestra',` (Clase Muestra), `clave: 'suelta',` (Clase Suelta), `clave: '8',`, `clave: '12',`, `clave: '16',` y `clave: 'ilimitado',`. Cambia también el comentario de arriba: `// PRICING: respaldo de Precios si el sistema no manda paquetes (src/data/precios.ts)`.

- [ ] **Paso 8: `precios.ts` y `clases.ts`**

```ts
// src/data/precios.ts
import { pricingPlans } from '../config/content';
import type { Paquete, Sistema } from './sistema';

/** Una tarjeta de Precios. */
export type PlanWeb = {
  /** La llave del paquete en el sistema ('muestra', 'suelta', '8'…): une la tarjeta con su liga de reservar. */
  clave: string;
  name: string;
  /** En pesos. */
  price: number;
  /** 'session': de una clase (muestra, suelta); 'package': de varias o ilimitado. */
  kind: 'session' | 'package';
  classes: number | null;
  subtitle: string | null;
  /** «30 días»; null en las de una clase (su tarjeta no la enseña). */
  validity: string | null;
  popular: boolean;
  /** Paquete de Acuity: la tarjeta lleva a su carrito. */
  packageId: string | null;
  /** La tarjeta lleva a la página de reservas. */
  useBookingLink: boolean;
};

/** Las de `content.ts`: lo que enseña la web si el sistema no manda paquetes. */
export const PLANES_DE_RESPALDO: PlanWeb[] = pricingPlans.map((p) => ({
  clave: p.clave,
  name: p.name,
  price: p.price,
  kind: p.kind,
  classes: p.classes,
  subtitle: p.subtitle,
  validity: p.validity,
  popular: p.popular,
  packageId: p.packageId,
  useBookingLink: 'useBookingLink' in p && p.useBookingLink === true,
}));

function deSistema(p: Paquete): PlanWeb {
  const antes = PLANES_DE_RESPALDO.find((c) => c.clave === p.clave);
  const unaClase = p.clases === 1;
  return {
    clave: p.clave,
    name: p.nombre,
    price: Math.round(p.precioCentavos / 100),
    kind: unaClase ? 'session' : 'package',
    classes: p.clases,
    subtitle: p.subtitulo.trim() || null,
    validity: unaClase ? null : `${p.vigenciaDias} días`,
    popular: p.recomendado,
    packageId: antes?.packageId ?? null,
    useBookingLink: antes ? antes.useBookingLink : true,
  };
}

/**
 * Las tarjetas de Precios: los paquetes que el sistema tiene a la venta, en su orden. Sin ellos (un sistema anterior no
 * los manda, o no hay ninguno a la venta), las de `content.ts`. La liga sale de la tarjeta de `content.ts` con la misma
 * clave; un paquete nuevo del panel lleva a la página de reservas.
 */
export function planesDeLaWeb(s: Pick<Sistema, 'paquetes'>): PlanWeb[] {
  if (!s.paquetes || s.paquetes.length === 0) return PLANES_DE_RESPALDO;
  return s.paquetes.map(deSistema);
}
```

```ts
// src/data/clases.ts
import type { Clase } from './sistema';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** «a», «a y b», «a, b y c». */
const unir = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «8:00, 9:00 y 10:00 AM»; si pasan del mediodía, cada parte lleva lo suyo: «11:00 AM, 12:00 y 1:30 PM». */
export function listaDeHoras(horas: string[]): string {
  const partes: { m: 'AM' | 'PM'; n: string[] }[] = [];
  for (const h of [...horas].sort()) {
    const hora = Number(h.slice(0, 2));
    const m = hora < 12 ? 'AM' : 'PM';
    const n = `${hora % 12 || 12}:${h.slice(3, 5)}`;
    const ultima = partes[partes.length - 1];
    if (ultima && ultima.m === m) ultima.n.push(n);
    else partes.push({ m, n: [n] });
  }
  return partes.map((p) => `${unir(p.n)} ${p.m}`).join(', ');
}

/** «Lunes», «Lunes y martes», «Lunes a jueves». */
function tramo(a: number, b: number): string {
  if (a === b) return DIAS[a];
  return `${DIAS[a]} ${b === a + 1 ? 'y' : 'a'} ${DIAS[b].toLowerCase()}`;
}

/**
 * El horario de clases como lo enseña «Horarios» en Clases: los días seguidos con las mismas horas van en un renglón
 * («Lunes a jueves» · «Mañana: 8:00, 9:00 y 10:00 AM · Tarde: 6:00, 7:00 y 8:00 PM»). Los días sin clases no salen.
 */
export function renglonesDeClases(clases: Clase[]): { dias: string; horas: string }[] {
  const porDia = DIAS.map((_, d) => {
    const turnos = clases
      .filter((c) => c.dia === d && c.horas.length > 0)
      .sort((a, b) => (a.turno === b.turno ? 0 : a.turno === 'manana' ? -1 : 1));
    if (turnos.length === 0) return null;
    return turnos.map((t) => `${t.turno === 'manana' ? 'Mañana' : 'Tarde'}: ${listaDeHoras(t.horas)}`).join(' · ');
  });
  const out: { dias: string; horas: string }[] = [];
  let d = 0;
  while (d < 7) {
    const horas = porDia[d];
    if (horas === null) {
      d++;
      continue;
    }
    let fin = d;
    while (fin + 1 < 7 && porDia[fin + 1] === horas) fin++;
    out.push({ dias: tramo(d, fin), horas });
    d = fin + 1;
  }
  return out;
}
```

- [ ] **Paso 9: Las dos secciones.** En `src/components/clases/Precios.astro`, el frontmatter queda:

```astro
---
// Precios: las tarjetas de los paquetes a la venta (del sistema; si no los manda, las de content.ts)
import { bookingTypes } from '../../config/content';
import { getEstudio } from '../../data/estudio';
import { type PlanWeb, planesDeLaWeb } from '../../data/precios';
import { getSistema } from '../../data/sistema';
import Icon from '../ui/Icon.astro';

const estudio = await getEstudio();
const planes = planesDeLaWeb(await getSistema());
```

Después, en ese mismo frontmatter, el resto queda como está con tres cambios:

- **Las tres funciones** (`getSecondaryLine`, `getDetailLabel`, `getPlanUrl`) reciben `plan: PlanWeb` en vez de `typeof pricingPlans[number]`.
- **En `getPlanUrl`:** `if ('useBookingLink' in plan && plan.useBookingLink)` pasa a `if (plan.useBookingLink)`.
- **En el cuerpo:** `{pricingPlans.map((plan, index) => (` pasa a `{planes.map((plan, index) => (`.

Nada más cambia: clases de CSS, marcado y textos fijos son los mismos.

En `src/components/clases/NuestraClase.astro`, el frontmatter:

```astro
---
import FotoLugar from '../ui/FotoLugar.astro';
// NuestraClase - Combined class info + schedule section
import { classInfo, studioFeatures } from '../../config/content';
import { renglonesDeClases } from '../../data/clases';
import { diasAbiertos, getEstudio, renglonesAbiertos, turnosConNombre } from '../../data/estudio';
import { getSistema } from '../../data/sistema';
import Icon from '../ui/Icon.astro';

const estudio = await getEstudio();
const dias = diasAbiertos(estudio.horario);
// «Horarios» dice las horas de clase del sistema; sin ellas (un sistema anterior), el horario de atención, como antes.
const deClases = renglonesDeClases((await getSistema()).clases ?? []);
const renglones =
  deClases.length > 0
    ? deClases
    : renglonesAbiertos(estudio.horario).map((r) => ({ dias: r.dias, horas: turnosConNombre(r) }));
---
```

y el bloque «Schedule» (mismas clases de CSS):

```astro
        <!-- Schedule -->
        {renglones.length > 0 && <div class="mb-8 text-center lg:text-left">
          <p class="text-sm font-medium text-luma-charcoal mb-2">Horarios</p>
          {renglones.map((r) => (
            <div class="not-first:mt-2">
              <p class="text-charcoal-70 text-base">{r.dias}</p>
              <p class="text-charcoal-70 text-sm mt-1">{r.horas}</p>
            </div>
          ))}
          <p class="text-xs text-charcoal-70 mt-1">
            Clases de 50 min. Horarios sujetos a cambios.
          </p>
        </div>}
```

(`dias`, la pastilla, sigue igual más abajo en el archivo.)

- [ ] **Paso 10: Las pruebas del build, contra lo usado.** En `tests/build-output.test.ts`, sumar `import { renglonesDeClases } from '../src/data/clases';`. El caso «Clases e Inicio dicen los días y horas del sistema, no unos fijos» empieza así (lo de `dias` que sigue no cambia):

```ts
  test('Clases e Inicio dicen los días y horas del sistema, no unos fijos', () => {
    const clases = readPage('clases/index.html');
    const seccion = clases.slice(clases.indexOf('id="nuestra-clase"'), clases.indexOf('<footer'));
    // Con el horario de clases del sistema, «Horarios» dice sus horas; sin él, el horario de atención.
    const deClases = renglonesDeClases(usado.clases ?? []);
    const renglones =
      deClases.length > 0
        ? deClases
        : renglonesAbiertos(horario).map((r) => ({ dias: r.dias, horas: turnosConNombre(r) }));
    for (const r of renglones) {
      expect(showsText(seccion, r.dias), r.dias).toBe(true);
      expect(showsText(seccion, r.horas), r.horas).toBe(true);
    }
```

En `tests/smoke.test.ts`, sumar `import { planesDeLaWeb } from '../src/data/precios';` y, después de `const usado = readUsado();`, `const planes = planesDeLaWeb(usado);`. Cambian tres casos:

```ts
  test('Clases page has current pricing', () => {
    const html = readPage('clases/index.html');
    for (const p of planes) {
      expect(html).toContain(`$${p.price.toLocaleString()}`);
      expect(showsText(html, p.name), p.name).toBe(true);
    }
    expect(html).not.toContain('20 Clases');
  });
```

En «Acuity deep links», `expectedPackageLinks` y su `test.each` se cambian por un caso que lee las tarjetas. Los otros casos de ese bloque se quedan como están, menos el de la suelta y el de las seis tarjetas:

```ts
  test('los paquetes con carrito de Acuity llevan a su carrito', () => {
    const html = readPage('clases/index.html');
    for (const p of planes.filter((x) => x.packageId)) {
      expect(html).toContain(`catalog.php?owner=${OWNER}&amp;action=addCart&amp;clear=1&amp;id=${p.packageId}`);
    }
  });

  test('Clase Suelta links to Pilates Reformer appointment type', () => {
    const html = readPage('clases/index.html');
    if (planes.some((p) => p.kind === 'session' && !p.useBookingLink && !p.packageId))
      expect(html).toContain(`appointmentType=${REFORMER_ID}`);
  });
```

y en «all 6 pricing card booking links open in a new tab», el nombre pasa a `'every pricing card booking link opens in a new tab'` y `expect(cardLinks).toHaveLength(6);` a `expect(cardLinks).toHaveLength(planes.length);`.

En `scripts/probar-otro-sistema.mjs`, dentro de `datos`, después de `fotos: […],`:

```js
  // Otro horario de clases (sin viernes ni sábado) y otros paquetes: uno nuevo del panel, nombres con & y comillas.
  clases: [
    { dia: 0, turno: 'manana', horas: ['07:00', '08:00'], minutos: 55, coach: "Ana O'Neil" },
    { dia: 2, turno: 'manana', horas: ['07:00', '08:00'], minutos: 55, coach: null },
    { dia: 2, turno: 'tarde', horas: ['19:30'], minutos: 55, coach: 'Bety' },
  ],
  paquetes: [
    { clave: 'muestra', nombre: 'Clase "muestra"', subtitulo: 'Para conocernos & ver', precioCentavos: 18000, clases: 1, vigenciaDias: 15, recomendado: false, muestra: true },
    { clave: '12', nombre: '12 clases', subtitulo: '', precioCentavos: 230000, clases: 12, vigenciaDias: 30, recomendado: false, muestra: false },
    { clave: '9b0f6d2e-4c1a-4f7e-8d3b-5a6c7e8f9a0b', nombre: 'Mes & más', subtitulo: '', precioCentavos: 399900, clases: null, vigenciaDias: 30, recomendado: true, muestra: false },
  ],
```

y en el comentario de arriba del archivo, sumar «otro horario de clases y otros paquetes» a la lista de lo distinto.

- [ ] **Paso 11: Correr las pruebas**

Run: `PW exec vitest run tests/precios.test.ts tests/clases.test.ts tests/sistema.test.ts`
Expected: PASS.

Run: `PW test` (build con la copia, que no trae paquetes ni horario de clases, así que queda lo de hoy; todas las pruebas; y `probar-otro-sistema`, que sí los trae)
Expected: PASS, y al final «Las pruebas pasan con otros datos del sistema.».

Run: `PW lint; PW exec astro check`
Expected: sin errores.

- [ ] **Paso 12: Las capturas de después y la comparación** (con el sistema local del paso 3 todavía arriba)

```powershell
$env:SISTEMA_URL='http://localhost:3107'; PW build
$env:CAPTURAS='despues'; PW exec playwright test tests/capturas.e2e.ts
Remove-Item Env:CAPTURAS; Remove-Item Env:SISTEMA_URL
PW exec node scripts/comparar-capturas.mjs antes despues
```

(`comparar-capturas.mjs` lee `test-results\capturas` de la carpeta donde corre; con `PW exec` corre en el worktree.)

Solo pueden cambiar, en `clases`, `nuestra-clase` (los renglones de «Horarios»), `precios` y `tarjetas` (el renglón de la muestra), y con eso `pagina`; y en el texto de `clases`, los renglones de «Horarios», el de la muestra y los nombres. En `terminos` y `privacidad`, **nada** (ni medida ni texto): esta tarea no las toca. Si cambia de alto cualquier otra parte (`header`, la miga, el inicio de Clases, las preguntas, `footer`), algo más se movió: se busca y se corrige antes de seguir.

**Con otro número de paquetes** (revisión P3-M5): `Precios.astro` es una cuadrícula de 3 por 2 y con el panel pueden quedar 3, 4, 5 o 7 tarjetas. Se toman también las capturas de `precios` a los cuatro anchos con 3 paquetes (los de `scripts/probar-otro-sistema.mjs`) y con 7 (sumar uno a la venta en el sistema local del paso 3 desde `crearPaquete` o con un `insert` en `package_type`, y quitarlo al terminar). Ninguna tarjeta debe quedar cortada, encimada ni sola a lo ancho de un renglón sin que se vea a propósito (CLAUDE.md: todo se adapta a su ancho). Si alguna queda mal, se le enseña al usuario en el paso 13 con dos maneras de acomodarlas y se espera su elección.

Después, con `PW build` sin `SISTEMA_URL`, se deja `dist` como lo arma la copia: así ninguna prueba siguiente usa los datos del sistema local.

- [ ] **Paso 13: Parar y enseñárselo al usuario.** Antes del commit se le enseña:

- **Las capturas:** `antes-clases-*.png` y `despues-clases-*.png` de `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes\test-results\capturas`, en los cuatro anchos, y lo que dijo `comparar-capturas.mjs`.
- **Los textos que cambian:**
  - **«Horarios»:** de «Lunes a Sábado · Mañana: 6:00 – 11:00 AM · Tarde: 5:00 – 10:00 PM» (horario de atención) a «Lunes a jueves · Mañana: 8:00, 9:00 y 10:00 AM · Tarde: 6:00, 7:00 y 8:00 PM», «Viernes · … · Tarde: 6:00 y 7:00 PM» y «Sábado · Mañana: 8:00, 9:00 y 10:00 AM». Son las horas de `seed-data.ts`, las que tiene el sistema.
  - **La clase muestra:** «Tu primera clase» pasa a «Tu primera clase, una sola vez» (el subtítulo del sistema). Se puede dejar como antes cambiándolo en el panel.
  - **Los nombres:** «Clase muestra», «Clase suelta» y «8 clases» van en minúsculas. En la tarjeta se ven igual (CSS en mayúsculas); cambia lo que dice el lector de pantalla.
- **Lo que sigue fijo y no sigue al sistema:**
  - Las preguntas frecuentes (`faqsHome`, `faqsPricing` de `content.ts`) dicen precios, vigencias y las reglas («6 horas», «10 minutos») escritos a mano.
  - Mientras se venda por Acuity, el precio, las clases o la vigencia cambiados en el panel cambian la web, pero no el carrito de Acuity de 8 y 12 clases (revisión P3-M7).
  - «Clases de 50 min.» y la pastilla de días salen de `classInfo` y del horario de atención.
  - El renglón de apoyo de un paquete (subtítulo) solo sale en las tarjetas de una clase; en las de paquetes no (revisión P3-M6: hoy el Ilimitado trae «Una clase por día» en el sistema y la web no lo enseña). Preguntarle si lo quiere en las tarjetas; si sí, va con las capturas de los cuatro anchos.
- **Las capturas con 3 y con 7 paquetes** (paso 12).
- **Una pregunta:** el endpoint ya manda el nombre de la coach de cada turno, pero la web no lo enseña. ¿Lo quiere?

Se espera su respuesta. Si pide un cambio de texto, se hace y se repite el paso 12. (Si se prefiere una sola parada, esto se le puede enseñar junto con el paso 9 de la tarea 8b; el commit de esta tarea va antes que el de la 8b.)

- [ ] **Paso 14: Commit** (en `web-horario-paquetes`, sin subir)

```powershell
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes add src tests scripts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes commit -m "Clases: los precios y el horario de clases salen del sistema (con lo de content.ts si no los manda), con capturas para comparar antes y después"
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes log --format=%B -1 | Select-String -Pattern claude
```

La última línea no debe dar nada. El sistema local del paso 3 se deja arriba: lo usa la tarea 8b (si se detuvo, se vuelve a levantar igual, con los mismos datos).

---

### Tarea 8b: La web pinta Términos y Privacidad con los textos del sistema

Decisión 5 y decisión 10 («8b: A», el usuario, 2026-12-07). Hoy `src/pages/terminos.astro` y `src/pages/privacidad.astro` son páginas fijas: el texto, la fecha («31 de octubre, 2026», «5 de diciembre, 2026») y el «6 horas» van escritos a mano. Con esta tarea pintan `textos` del endpoint (tarea 6), que el estudio cambia en Ajustes › Textos legales, como Precios y «Horarios» pintan `paquetes` y `clases`. Mismo worktree y rama que la tarea 8 (`w-horario-paquetes`, `web-horario-paquetes`); `PW` y `P` como allá.

**Cómo llega el texto** (el sistema, `src/lib/legal/texts.ts` y `seed.ts` de reservas): por documento, `actualizado` («2026-10-31»), `intro` y `secciones`, cada una con `titulo` y `bloques`. Un bloque es `{ tipo: 'parrafo', texto }`, `{ tipo: 'lista', titulo, items }` (`titulo` vacío si no lleva) o `{ tipo: 'contacto' }` (ahí va el contacto de «Datos del estudio»). Es **texto llano**: sin markdown ni HTML. La app de la alumna (`src/components/alumna/politicas/cuerpo.tsx`) lo pinta igual de llano y solo pone en negritas lo de antes de los dos puntos al inicio de un párrafo o de un punto (`etiquetaDe`, `src/lib/alumna/politicas.ts`: de 2 a 42 letras, sin punto antes).

**Cómo se pinta, del mismo tamaño que hoy.** Un solo componente, `src/components/ui/TextoLegal.astro`, con el marcado y las clases de las dos páginas de hoy (`PolicySection` numerada, `pistachio` en Términos y `arcilla` en Privacidad; los puntos con `space-y-3` en Términos y `space-y-2` en Privacidad). Las formas propias de hoy salen de reglas fijas (`piezasDe`, `src/data/textos-legales.ts`):

- **La intro**, en su caja clara, con «LÜMA Pilates» en negritas (como hoy).
- **Un párrafo que empieza «Algo: …»** va en la caja de aviso (`bg-luma-brisa/30`), con «Algo:» arriba y el resto abajo, en chico y con la primera letra en mayúscula: hoy, «Cancelaciones sin cargo». Un párrafo sin eso, como hoy.
- **Una lista sin título:** los puntos con su «•» en tierra; lo de antes de los dos puntos, en negritas (la regla de la app).
- **Listas con título seguidas:** cajas claras de dos en dos (`sm:grid-cols-2`), con el título (y sus dos puntos) arriba y «✓» en cada punto: hoy, «Qué Traer a Clase». Una sola, a todo lo ancho.
- **El contacto:** la caja de hoy («LÜMA Pilates», «Email:», «WhatsApp:», la ciudad), de `getEstudio()`.
- **El aire:** entre una pieza y la siguiente, `mb-4` en la de arriba. Sin el plugin de tipografía (`prose` no hace nada en esta web) y con los márgenes en cero de Tailwind, da los mismos 16 px que hoy.
- **La fecha:** «Última actualización: 31 de octubre, 2026» (`fechaLegal`, la forma de hoy).

**Seguro:** todo va con `{…}` de Astro, que lo escribe escapado. Nunca `set:html` ni `innerHTML`: un «<b>» que alguien escriba en el panel se lee tal cual. La revisión de la forma (`sistema-check.mjs`) rechaza un bloque de otro `tipo`. Lo prueban `probar-otro-sistema.mjs` (manda texto con `<script>`, `&` y comillas) y `build-output.test.ts`.

**Si el sistema no los manda** (uno anterior o la copia `src/data/sistema.json`): los textos de arranque, copiados del sistema en `TEXTOS_DE_RESPALDO`. **Si no contesta o los manda mal:** lo que ya hace `loadSistema` con todo lo demás (decisión 9): el build de publicación o de reconstrucción falla y la página publicada se queda como estaba; el de código usa la copia, y con ella el respaldo.

**Lo que cambia a la vista** (se le enseña al usuario en el paso 9; los textos de arranque son los de las páginas de hoy, copiados el 2026-12-01 y el 2026-12-05):

- **Términos:** salen en negritas «Cancelaciones con menos de 6 horas:», «No presentarse (no-show):», «Llegadas tarde de más de 10 minutos:» y «Sin contratos ni renovaciones automáticas:» (la regla de la app); la caja de «Cancelaciones sin cargo» dice «Hasta 6 horas antes del inicio de la clase.», con punto.
- **Privacidad:** en «Tus Derechos», «Acceder», «Rectificar», «Cancelar» y «Oponerte» ya no van en negritas (el sistema guarda texto llano, sin dos puntos ahí; la app tampoco las pone).
- Las negritas pueden mover un renglón: solo esas tres secciones (Términos 2 y 3, Privacidad 5) pueden cambiar de alto.

**Files** (en el worktree de la web):
- Modify: `src/data/sistema.ts` (tipos `BloqueLegal` y `DocumentoLegal`; `Sistema` suma `textos?`)
- Modify: `src/data/sistema-check.mjs` (revisa `textos` si viene)
- Create: `src/data/textos-legales.ts` (`TEXTOS_DE_RESPALDO`, `documentoDeLaWeb`, `fechaLegal`, `etiquetaDe`, `conMarca`, `piezasDe`, `Pieza`)
- Create: `src/components/ui/TextoLegal.astro`
- Modify: `src/pages/terminos.astro`, `src/pages/privacidad.astro`
- Modify: `tests/build-output.test.ts` (un bloque nuevo; el contacto de las dos páginas, contra lo usado), `tests/sistema.test.ts` (casos nuevos), `scripts/probar-otro-sistema.mjs` (manda otros textos)
- Create: `tests/textos-legales.test.ts`

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
// tests/textos-legales.test.ts
import { describe, expect, it } from 'vitest';
import type { DocumentoLegal } from '../src/data/sistema';
import { TEXTOS_DE_RESPALDO, conMarca, documentoDeLaWeb, etiquetaDe, fechaLegal, piezasDe } from '../src/data/textos-legales';

const doc = (intro: string): DocumentoLegal => ({ actualizado: '2026-12-09', intro, secciones: [{ titulo: 'Uno', bloques: [{ tipo: 'parrafo', texto: 'Hola.' }] }] });

describe('Términos y Privacidad en la web', () => {
  it('sin textos del sistema, los de respaldo; con ellos, los del sistema', () => {
    expect(documentoDeLaWeb({}, 'terminos')).toBe(TEXTOS_DE_RESPALDO.terminos);
    expect(documentoDeLaWeb({}, 'privacidad')).toBe(TEXTOS_DE_RESPALDO.privacidad);
    const textos = { terminos: doc('T'), privacidad: doc('P') };
    expect(documentoDeLaWeb({ textos }, 'terminos').intro).toBe('T');
    expect(documentoDeLaWeb({ textos }, 'privacidad').intro).toBe('P');
  });

  it('el respaldo es el texto de las páginas de hoy, con su fecha', () => {
    expect(fechaLegal(TEXTOS_DE_RESPALDO.terminos.actualizado)).toBe('31 de octubre, 2026');
    expect(fechaLegal(TEXTOS_DE_RESPALDO.privacidad.actualizado)).toBe('5 de diciembre, 2026');
    expect(TEXTOS_DE_RESPALDO.terminos.secciones.map((s) => s.titulo)).toEqual([
      'Reservaciones', 'Política de Cancelación', 'Paquetes', 'Salud y Seguridad', 'Código de Conducta', 'Qué Traer a Clase', 'Fotografías y Videos', 'Modificaciones', 'Contacto',
    ]);
    expect(TEXTOS_DE_RESPALDO.privacidad.secciones.map((s) => s.titulo)).toEqual([
      'Información que Recopilamos', 'Uso de la Información', 'Protección de Datos', 'Compartir Información', 'Tus Derechos', 'Cookies', 'Contacto',
    ]);
  });

  it('la fecha como la decían las páginas', () => {
    expect(fechaLegal('2027-01-02')).toBe('2 de enero, 2027');
  });

  it('lo de antes de los dos puntos, como en la app: de 2 a 42 letras, sin punto antes y con algo después', () => {
    expect(etiquetaDe('Datos de contacto: nombre, correo')).toEqual({ etiqueta: 'Datos de contacto:', resto: 'nombre, correo' });
    expect(etiquetaDe('LÜMA es un espacio seguro para todas. Esperamos que:')).toBeNull();
    expect(etiquetaDe('Podemos recopilar los siguientes tipos de información:')).toBeNull();
    expect(etiquetaDe('Acceder a tus datos personales')).toBeNull();
  });

  it('«LÜMA Pilates» de la intro, aparte para ir en negritas', () => {
    expect(conMarca('Bienvenida a LÜMA Pilates. Al utilizar…')).toEqual([
      { texto: 'Bienvenida a ', marca: false },
      { texto: 'LÜMA Pilates', marca: true },
      { texto: '. Al utilizar…', marca: false },
    ]);
    expect(conMarca('Sin la marca.')).toEqual([{ texto: 'Sin la marca.', marca: false }]);
  });

  it('las piezas de una sección: la caja de aviso, la lista con negritas, las cajas de dos en dos, el contacto; y el aire', () => {
    const [, cancelacion, , , conducta, traer, , , contacto] = TEXTOS_DE_RESPALDO.terminos.secciones;
    expect(piezasDe(cancelacion.bloques)).toEqual([
      { tipo: 'aviso', etiqueta: 'Cancelaciones sin cargo:', texto: 'Hasta 6 horas antes del inicio de la clase.', ultima: false },
      {
        tipo: 'lista',
        puntos: [
          { etiqueta: 'Cancelaciones con menos de 6 horas:', texto: 'se pierde la clase del paquete' },
          { etiqueta: 'No presentarse (no-show):', texto: 'se pierde la clase del paquete' },
          { etiqueta: 'Llegadas tarde de más de 10 minutos:', texto: 'por seguridad, no podrás tomar la clase' },
        ],
        ultima: true,
      },
    ]);
    expect(piezasDe(conducta.bloques).map((p) => [p.tipo, p.ultima])).toEqual([['parrafo', false], ['lista', true]]);
    expect(piezasDe(traer.bloques)).toEqual([
      {
        tipo: 'cajas',
        cajas: [
          { titulo: 'Trae contigo:', puntos: ['Ropa cómoda y ajustada', 'Calcetines antideslizantes', 'Botella de agua', 'Toalla pequeña'].map((texto) => ({ etiqueta: null, texto })) },
          { titulo: 'Nosotros proporcionamos:', puntos: ['Equipo Reformer', 'Props (pelotas, bandas)', 'Calcetines (en venta)', 'Agua purificada'].map((texto) => ({ etiqueta: null, texto })) },
        ],
        ultima: true,
      },
    ]);
    expect(piezasDe(contacto.bloques)).toEqual([
      { tipo: 'parrafo', texto: '¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:', ultima: false },
      { tipo: 'contacto', ultima: true },
    ]);
    // Una lista con título sola, a todo lo ancho (una caja); una con «:» en el título no lleva otros.
    expect(piezasDe([{ tipo: 'lista', titulo: 'Trae:', items: ['Agua'] }])).toEqual([
      { tipo: 'cajas', cajas: [{ titulo: 'Trae:', puntos: [{ etiqueta: null, texto: 'Agua' }] }], ultima: true },
    ]);
  });

  it('lo que llega es texto: nada se vuelve HTML aquí (Astro lo escapa al escribirlo)', () => {
    const [p] = piezasDe([{ tipo: 'parrafo', texto: '<script>alert(1)</script> & "comillas"' }]);
    expect(p).toEqual({ tipo: 'parrafo', texto: '<script>alert(1)</script> & "comillas"', ultima: true });
  });
});
```

Al final de `tests/sistema.test.ts`:

```ts
describe('Términos y Privacidad del sistema', () => {
  const doc = {
    actualizado: '2026-12-09',
    intro: 'Hola.',
    secciones: [{ titulo: 'Uno', bloques: [{ tipo: 'parrafo', texto: 'Texto.' }, { tipo: 'lista', titulo: '', items: ['a'] }, { tipo: 'contacto' }] }],
  };
  const textos = { terminos: doc, privacidad: doc };
  const conBloque = (b: unknown) => ({ ...textos, privacidad: { ...doc, secciones: [{ titulo: 'Uno', bloques: [b] }] } });

  it('son opcionales; bien formados pasan', () => {
    expect(sistemaError(copia)).toBeNull();
    expect(sistemaError({ ...copia, textos })).toBeNull();
  });

  it('dice qué campo viene mal', () => {
    expect(sistemaError({ ...copia, textos: [] })).toBe('textos');
    expect(sistemaError({ ...copia, textos: { terminos: doc } })).toBe('textos.privacidad');
    expect(sistemaError({ ...copia, textos: { ...textos, terminos: { ...doc, actualizado: '9 dic' } } })).toBe('textos.terminos.actualizado');
    expect(sistemaError({ ...copia, textos: { ...textos, terminos: { ...doc, intro: ' ' } } })).toBe('textos.terminos.intro');
    expect(sistemaError({ ...copia, textos: { ...textos, terminos: { ...doc, secciones: [] } } })).toBe('textos.terminos.secciones');
    expect(sistemaError({ ...copia, textos: { ...textos, terminos: { ...doc, secciones: [{ titulo: '', bloques: doc.secciones[0].bloques }] } } })).toBe(
      'textos.terminos.secciones[0].titulo',
    );
    expect(sistemaError({ ...copia, textos: conBloque({ tipo: 'parrafo', texto: ' ' }) })).toBe('textos.privacidad.secciones[0].bloques[0].texto');
    expect(sistemaError({ ...copia, textos: conBloque({ tipo: 'lista', titulo: 3, items: ['a'] }) })).toBe('textos.privacidad.secciones[0].bloques[0].titulo');
    expect(sistemaError({ ...copia, textos: conBloque({ tipo: 'lista', titulo: '', items: [] }) })).toBe('textos.privacidad.secciones[0].bloques[0].items');
    // Un bloque de otro tipo (como HTML) no pasa.
    expect(sistemaError({ ...copia, textos: conBloque({ tipo: 'html', texto: '<b>x</b>' }) })).toBe('textos.privacidad.secciones[0].bloques[0].tipo');
  });
});
```

- [ ] **Paso 2: Correrlas y ver que fallan**

Run: `PW exec vitest run tests/textos-legales.test.ts tests/sistema.test.ts`
Expected: FAIL: no existe `src/data/textos-legales.ts`; en `sistema.test.ts`, «dice qué campo viene mal» falla porque hoy `textos` no se revisa.

- [ ] **Paso 3: Los tipos y la revisión.** En `src/data/sistema.ts`, antes de `export type Sistema` (junto a `Clase` y `Paquete` de la tarea 8):

```ts
/** Un bloque de una sección de Términos o Privacidad, como lo guarda el sistema: texto llano, sin HTML. */
export type BloqueLegal =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; titulo: string; items: string[] }
  | { tipo: 'contacto' };
/** Términos o Privacidad. `actualizado`: «2026-10-31». */
export type DocumentoLegal = {
  actualizado: string;
  intro: string;
  secciones: { titulo: string; bloques: BloqueLegal[] }[];
};
```

y al final de `Sistema`, después de `paquetes?: Paquete[];`:

```ts
  /** Términos y Privacidad, leídos al momento. Un sistema anterior no los manda: la web usa los de respaldo. */
  textos?: { terminos: DocumentoLegal; privacidad: DocumentoLegal };
```

En `src/data/sistema-check.mjs`, antes de `export function sistemaError(v, r = {})`:

```js
/**
 * Términos o Privacidad: la fecha, la intro y las secciones con párrafos, listas y el contacto. Solo texto: un bloque de
 * otro tipo no pasa.
 * @param {unknown} d
 * @param {string} at
 * @returns {string | null}
 */
function documentoLegalError(d, at) {
  if (!isObj(d)) return at;
  if (!isStr(d.actualizado) || !/^\d{4}-\d{2}-\d{2}$/.test(d.actualizado)) return `${at}.actualizado`;
  if (!isStr(d.intro) || !d.intro.trim()) return `${at}.intro`;
  if (!Array.isArray(d.secciones) || d.secciones.length === 0) return `${at}.secciones`;
  for (let i = 0; i < d.secciones.length; i++) {
    const s = d.secciones[i];
    const sat = `${at}.secciones[${i}]`;
    if (!isObj(s)) return sat;
    if (!isStr(s.titulo) || !s.titulo.trim()) return `${sat}.titulo`;
    if (!Array.isArray(s.bloques) || s.bloques.length === 0) return `${sat}.bloques`;
    for (let j = 0; j < s.bloques.length; j++) {
      const b = s.bloques[j];
      const bat = `${sat}.bloques[${j}]`;
      if (!isObj(b)) return bat;
      if (b.tipo === 'parrafo') {
        if (!isStr(b.texto) || !b.texto.trim()) return `${bat}.texto`;
      } else if (b.tipo === 'lista') {
        if (!isStr(b.titulo)) return `${bat}.titulo`;
        if (!Array.isArray(b.items) || b.items.length === 0 || !b.items.every((x) => isStr(x) && x.trim() !== '')) return `${bat}.items`;
      } else if (b.tipo !== 'contacto') {
        return `${bat}.tipo`;
      }
    }
  }
  return null;
}
```

y en `sistemaError`, junto a lo de `clases` y `paquetes` de la tarea 8 (antes del `return null;` final):

```js
  // Términos y Privacidad: opcionales (un sistema anterior no los manda; la web usa los de respaldo).
  if (v.textos !== undefined) {
    if (!isObj(v.textos)) return 'textos';
    for (const d of ['terminos', 'privacidad']) {
      const bad = documentoLegalError(v.textos[d], `textos.${d}`);
      if (bad) return bad;
    }
  }
```

- [ ] **Paso 4: `src/data/textos-legales.ts`**

Los textos de respaldo son los de arranque del sistema (`LEGAL_TEXTS_START` de `luma\.worktrees\r-panel-ajustes\src\lib\legal\seed.ts`, sin `version` ni `permisoSalud`), que son los de las páginas de hoy. Al copiarlos, comparar renglón por renglón con las dos páginas de hoy (`git -C … show main:src/pages/terminos.astro`): la única diferencia esperada es la caja de «Cancelaciones sin cargo» (con punto) y las negritas de arriba.

```ts
// src/data/textos-legales.ts
// Términos y Privacidad: el texto sale del sistema (Ajustes › Textos legales); si no lo manda, el de respaldo. Es texto
// llano (párrafos, listas con título o sin él y el lugar del contacto): las páginas lo escriben con Astro, que lo
// escapa. Nunca set:html.
import type { BloqueLegal, DocumentoLegal, Sistema } from './sistema';

type Documento = 'terminos' | 'privacidad';

const lista = (items: string[], titulo = ''): BloqueLegal => ({ tipo: 'lista', titulo, items });
const parrafo = (texto: string): BloqueLegal => ({ tipo: 'parrafo', texto });
const contacto: BloqueLegal = { tipo: 'contacto' };

/** Los de arranque del sistema (src/lib/legal/seed.ts de reservas), que son los de las páginas de antes. */
export const TEXTOS_DE_RESPALDO: Record<Documento, DocumentoLegal> = {
  terminos: {
    actualizado: '2026-10-31',
    intro:
      'Bienvenida a LÜMA Pilates. Al utilizar nuestros servicios, aceptas estos términos y condiciones. Te invitamos a leerlos cuidadosamente antes de reservar tu primera clase.',
    secciones: [
      {
        titulo: 'Reservaciones',
        bloques: [
          lista([
            'Las reservaciones se realizan a través de nuestra plataforma en línea o por WhatsApp',
            'Te recomendamos reservar con al menos 24 horas de anticipación',
            'Los espacios son limitados y se asignan por orden de reservación',
            'Por favor llega 10 minutos antes de tu clase para prepararte',
          ]),
        ],
      },
      {
        titulo: 'Política de Cancelación',
        bloques: [
          parrafo('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.'),
          lista([
            'Cancelaciones con menos de 6 horas: se pierde la clase del paquete',
            'No presentarse (no-show): se pierde la clase del paquete',
            'Llegadas tarde de más de 10 minutos: por seguridad, no podrás tomar la clase',
          ]),
        ],
      },
      {
        titulo: 'Paquetes',
        bloques: [
          lista([
            'Los paquetes de 8 clases, 12 clases e Ilimitado tienen una vigencia de 30 días; el de 16 clases, de 45 días, a partir de la compra',
            'Las clases no utilizadas no son reembolsables ni transferibles',
            'Sin contratos ni renovaciones automáticas: compras un paquete nuevo solo cuando tú quieras',
          ]),
        ],
      },
      {
        titulo: 'Salud y Seguridad',
        bloques: [
          lista([
            'Antes de tu primera clase, completa nuestro cuestionario de salud',
            'Informa a tu instructora sobre lesiones, embarazo o condiciones médicas',
            'Consulta a tu médico antes de comenzar cualquier programa de ejercicio',
            'LÜMA Pilates no se hace responsable por lesiones derivadas de no seguir las instrucciones',
          ]),
        ],
      },
      {
        titulo: 'Código de Conducta',
        bloques: [
          parrafo('LÜMA es un espacio seguro para todas. Esperamos que:'),
          lista(['Trates con respeto a instructoras y compañeras', 'Silencies tu celular durante las clases', 'Cuides el equipo del estudio', 'Mantengas una higiene personal adecuada']),
        ],
      },
      {
        titulo: 'Qué Traer a Clase',
        bloques: [
          lista(['Ropa cómoda y ajustada', 'Calcetines antideslizantes', 'Botella de agua', 'Toalla pequeña'], 'Trae contigo'),
          lista(['Equipo Reformer', 'Props (pelotas, bandas)', 'Calcetines (en venta)', 'Agua purificada'], 'Nosotros proporcionamos'),
        ],
      },
      {
        titulo: 'Fotografías y Videos',
        bloques: [
          parrafo(
            'Ocasionalmente tomamos fotografías o videos para nuestras redes sociales y materiales promocionales. Si prefieres no aparecer, por favor avísanos antes de la clase. Nunca publicaremos tu imagen sin tu consentimiento.',
          ),
        ],
      },
      {
        titulo: 'Modificaciones',
        bloques: [
          parrafo(
            'Nos reservamos el derecho de modificar estos términos en cualquier momento. Los cambios serán publicados en esta página y, si son significativos, te notificaremos por correo electrónico.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:'), contacto] },
    ],
  },
  privacidad: {
    actualizado: '2026-12-05',
    intro:
      'En LÜMA Pilates, respetamos tu privacidad y nos comprometemos a proteger tus datos personales. Esta política describe cómo recopilamos, usamos y protegemos tu información cuando visitas nuestro sitio web o utilizas nuestros servicios.',
    secciones: [
      {
        titulo: 'Información que Recopilamos',
        bloques: [
          parrafo('Podemos recopilar los siguientes tipos de información:'),
          lista([
            'Datos de contacto: nombre, correo electrónico, número de teléfono',
            'Información de reservas: clases reservadas, historial de asistencia',
            'Datos de salud: información relevante para tu práctica de Pilates (solo con tu consentimiento)',
            'Datos técnicos: dirección IP, tipo de navegador, páginas visitadas',
          ]),
        ],
      },
      {
        titulo: 'Uso de la Información',
        bloques: [
          parrafo('Utilizamos tu información para:'),
          lista([
            'Gestionar tus reservas y membresías',
            'Enviarte confirmaciones y recordatorios de clases',
            'Personalizar tu experiencia en el estudio',
            'Enviarte información sobre promociones y eventos (solo si lo autorizas)',
            'Mejorar nuestros servicios y sitio web',
          ]),
        ],
      },
      {
        titulo: 'Protección de Datos',
        bloques: [
          parrafo(
            'Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos personales contra acceso no autorizado, pérdida o alteración. Nuestro sitio web utiliza encriptación SSL para proteger la transmisión de datos.',
          ),
          parrafo(
            'Si borras tus datos de salud, los quitamos de la app al momento y en el estudio ya nadie los ve. Pueden quedarse un tiempo en las copias de seguridad de nuestra base de datos, hasta que esas copias se renuevan solas.',
          ),
        ],
      },
      {
        titulo: 'Compartir Información',
        bloques: [
          parrafo(
            'No vendemos ni compartimos tu información personal con terceros, excepto cuando sea necesario para proporcionar nuestros servicios (por ejemplo, procesadores de pago) o cuando la ley lo requiera. Todos nuestros proveedores de servicios están obligados a mantener la confidencialidad de tus datos.',
          ),
        ],
      },
      {
        titulo: 'Tus Derechos',
        bloques: [
          parrafo('De acuerdo con la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP), tienes derecho a:'),
          lista([
            'Acceder a tus datos personales',
            'Rectificar datos inexactos o incompletos',
            'Cancelar tus datos cuando ya no sean necesarios',
            'Oponerte al tratamiento de tus datos para fines específicos',
          ]),
        ],
      },
      {
        titulo: 'Cookies',
        bloques: [
          parrafo(
            'Nuestro sitio web utiliza cookies para mejorar tu experiencia de navegación. Puedes configurar tu navegador para rechazar cookies, aunque esto puede afectar algunas funcionalidades del sitio.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('Para ejercer tus derechos ARCO o si tienes preguntas sobre esta política, contáctanos:'), contacto] },
    ],
  },
};

/** El documento que pinta la página: el del sistema o, si no lo manda, el de respaldo. */
export function documentoDeLaWeb(s: Pick<Sistema, 'textos'>, documento: Documento): DocumentoLegal {
  return s.textos?.[documento] ?? TEXTOS_DE_RESPALDO[documento];
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «2026-10-31» → «31 de octubre, 2026», como lo decían las páginas. */
export function fechaLegal(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}, ${a}`;
}

/**
 * Las palabras antes de los dos puntos, que van en negritas: la regla de la app (`etiquetaDe`,
 * src/lib/alumna/politicas.ts de reservas): al inicio, de 2 a 42 letras, sin punto antes y con algo después.
 */
const ETIQUETA = /^([^:.]{2,42}):\s(.+)$/;

export function etiquetaDe(texto: string): { etiqueta: string; resto: string } | null {
  const m = ETIQUETA.exec(texto);
  return m ? { etiqueta: `${m[1]}:`, resto: m[2] } : null;
}

/** La intro, partida para poner «LÜMA Pilates» en negritas, como estaban las páginas. */
export function conMarca(texto: string): { texto: string; marca: boolean }[] {
  return texto
    .split(/(LÜMA Pilates)/)
    .filter((t) => t !== '')
    .map((t) => ({ texto: t, marca: t === 'LÜMA Pilates' }));
}

/** Un punto de una lista; `etiqueta` (con sus dos puntos) va en negritas. */
export type Punto = { etiqueta: string | null; texto: string };
type Forma =
  | { tipo: 'aviso'; etiqueta: string; texto: string }
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; puntos: Punto[] }
  | { tipo: 'cajas'; cajas: { titulo: string; puntos: Punto[] }[] }
  | { tipo: 'contacto' };
/** Lo que pinta `TextoLegal.astro` en una sección. `ultima`: la última no lleva aire abajo. */
export type Pieza = Forma & { ultima: boolean };

const punto = (t: string): Punto => {
  const e = etiquetaDe(t);
  return e ? { etiqueta: e.etiqueta, texto: e.resto } : { etiqueta: null, texto: t };
};
const conDosPuntos = (t: string) => (t.endsWith(':') ? t : `${t}:`);
const conMayuscula = (t: string) => t.charAt(0).toLocaleUpperCase('es-MX') + t.slice(1);

/**
 * Los bloques de una sección, como se pintan (las formas que tenían las páginas fijas):
 * - un párrafo «Algo: …» va en la caja de aviso (hoy, «Cancelaciones sin cargo»); otro párrafo, como párrafo;
 * - una lista sin título, con sus puntos (lo de antes de los dos puntos, en negritas);
 * - las listas con título seguidas, en cajas de dos en dos (hoy, «Qué Traer a Clase»);
 * - el contacto, en su caja.
 */
export function piezasDe(bloques: BloqueLegal[]): Pieza[] {
  const formas: Forma[] = [];
  for (const b of bloques) {
    if (b.tipo === 'parrafo') {
      const e = etiquetaDe(b.texto);
      formas.push(e ? { tipo: 'aviso', etiqueta: e.etiqueta, texto: conMayuscula(e.resto) } : { tipo: 'parrafo', texto: b.texto });
    } else if (b.tipo === 'lista' && b.titulo.trim() !== '') {
      const caja = { titulo: conDosPuntos(b.titulo.trim()), puntos: b.items.map(punto) };
      const antes = formas[formas.length - 1];
      if (antes?.tipo === 'cajas') antes.cajas.push(caja);
      else formas.push({ tipo: 'cajas', cajas: [caja] });
    } else if (b.tipo === 'lista') {
      formas.push({ tipo: 'lista', puntos: b.items.map(punto) });
    } else {
      formas.push({ tipo: 'contacto' });
    }
  }
  return formas.map((f, i) => ({ ...f, ultima: i === formas.length - 1 }));
}
```

- [ ] **Paso 5: El componente y las dos páginas**

```astro
---
// src/components/ui/TextoLegal.astro
// El cuerpo de Términos y Privacidad: la intro y las secciones del texto del sistema (o el de respaldo), con el marcado y
// las clases que tenían las páginas fijas. Todo va con {…}: Astro lo escapa; nunca set:html.
import { getEstudio } from '../../data/estudio';
import type { DocumentoLegal } from '../../data/sistema';
import { conMarca, piezasDe } from '../../data/textos-legales';
import PolicySection from './PolicySection.astro';

interface Props {
  documento: 'terminos' | 'privacidad';
  doc: DocumentoLegal;
}

const { documento, doc } = Astro.props;
const estudio = await getEstudio();
// Como estaban: el color del número de cada sección y el aire entre los puntos.
const acento = documento === 'terminos' ? 'pistachio' : 'arcilla';
const puntos = documento === 'terminos' ? 'space-y-3 text-charcoal-70' : 'space-y-2 text-charcoal-70';
---

<!-- Intro -->
<div class="reveal delay-300 bg-luma-luz rounded-2xl p-6 md:p-8 mb-12">
  <p class="text-luma-charcoal leading-relaxed m-0">
    {conMarca(doc.intro).map((p) => (p.marca ? <strong>{p.texto}</strong> : p.texto))}
  </p>
</div>

{doc.secciones.map((s, i) => (
  <PolicySection number={i + 1} title={s.titulo} accentColor={acento}>
    {piezasDe(s.bloques).map((p) => {
      const aire = p.ultima ? '' : 'mb-4';
      if (p.tipo === 'aviso')
        return (
          <div class:list={['bg-luma-brisa/30 rounded-xl p-5', aire]}>
            <p class="text-luma-charcoal font-medium mb-2">{p.etiqueta}</p>
            <p class="text-charcoal-70 text-sm">{p.texto}</p>
          </div>
        );
      if (p.tipo === 'parrafo') return <p class:list={['text-charcoal-70 leading-relaxed', aire]}>{p.texto}</p>;
      if (p.tipo === 'lista')
        return (
          <ul class:list={[puntos, aire]}>
            {p.puntos.map((x) => (
              <li class="flex items-start gap-2">
                <span class="text-luma-tierra mt-1">•</span>
                <span>{x.etiqueta && <strong class="text-luma-charcoal">{x.etiqueta}</strong>}{x.etiqueta && ' '}{x.texto}</span>
              </li>
            ))}
          </ul>
        );
      if (p.tipo === 'cajas')
        return (
          <div class:list={[p.cajas.length > 1 && 'grid sm:grid-cols-2 gap-4', aire]}>
            {p.cajas.map((c) => (
              <div class="bg-luma-luz rounded-xl p-5">
                <p class="text-luma-charcoal font-medium mb-2">{c.titulo}</p>
                <ul class="space-y-1 text-charcoal-70 text-sm">
                  {c.puntos.map((x) => (
                    <li>✓ {x.etiqueta && <strong class="text-luma-charcoal">{x.etiqueta}</strong>}{x.etiqueta && ' '}{x.texto}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        );
      return (
        <div class:list={['bg-luma-luz rounded-xl p-5', aire]}>
          <p class="text-luma-charcoal mb-1"><strong>LÜMA Pilates</strong></p>
          {estudio.email && <p class="text-charcoal-70 text-sm mb-1">Email: {estudio.email}</p>}
          <p class="text-charcoal-70 text-sm mb-1">WhatsApp: {estudio.whatsappDisplay}</p>
          <p class="text-charcoal-70 text-sm">{estudio.cityLine}</p>
        </div>
      );
    })}
  </PolicySection>
))}
```

En `src/pages/terminos.astro`, el frontmatter queda:

```astro
---
import Footer from '../components/Footer.astro';
import Header from '../components/Header.astro';
import Layout from '../layouts/Layout.astro';
import Breadcrumb from '../components/ui/Breadcrumb.astro';
import Icon from '../components/ui/Icon.astro';
import TextoLegal from '../components/ui/TextoLegal.astro';
import { getSistema } from '../data/sistema';
import { documentoDeLaWeb, fechaLegal } from '../data/textos-legales';

// El texto sale del sistema (Ajustes › Textos legales); si no lo manda, el de respaldo (src/data/textos-legales.ts).
const doc = documentoDeLaWeb(await getSistema(), 'terminos');
const lastUpdated = fechaLegal(doc.actualizado);

const breadcrumbs = [
  { name: 'Inicio', url: '/' },
  { name: 'Términos', url: '/terminos' }
];
---
```

y dentro de `<div class="prose prose-lg">`, todo lo que va de `<!-- Intro -->` al cierre de la sección 9 (Contacto) se cambia por:

```astro
          <TextoLegal documento="terminos" doc={doc} />
```

`src/pages/privacidad.astro`, igual: el mismo frontmatter con `'privacidad'` y su miga (`{ name: 'Privacidad', url: '/privacidad' }`), y `<TextoLegal documento="privacidad" doc={doc} />` en lugar de la intro y las siete secciones. En las dos, lo demás no cambia: `Layout` con su título y descripción, `Header`, la miga, el hero (ícono, título y «Última actualización: {lastUpdated}»), `<div class="prose prose-lg">` (se queda aunque no haga nada, para no mover el marcado), «Volver al inicio» y `Footer`. Ya no se importan `PolicySection` ni `getEstudio` en las páginas: los usa el componente.

- [ ] **Paso 6: Las pruebas del build.** En `tests/build-output.test.ts`, sumar `import { documentoDeLaWeb, fechaLegal, piezasDe } from '../src/data/textos-legales';` y, después de `const horario = usado.estudio.horario.renglones;`:

```ts
// Términos y Privacidad dicen el contacto donde su texto (del sistema o el de respaldo) trae el bloque de contacto.
const LEGALES_CON_CONTACTO = (['privacidad', 'terminos'] as const)
  .filter((d) => documentoDeLaWeb(usado, d).secciones.some((s) => s.bloques.some((b) => b.tipo === 'contacto')))
  .map((d) => `${d}/index.html`);
```

En «la dirección sale por partes, la misma que se lee en Contacto» y en «Privacidad y Términos dicen el WhatsApp, no el teléfono», `for (const file of ['privacidad/index.html', 'terminos/index.html'])` pasa a `for (const file of LEGALES_CON_CONTACTO)`. Y un bloque nuevo, al final:

```ts
describe('Términos y Privacidad', () => {
  test.each(['terminos', 'privacidad'] as const)('%s dice el texto del sistema (o el de respaldo), todo como texto', (documento) => {
    const html = readPage(`${documento}/index.html`);
    const leido = sinEtiquetas(html);
    const doc = documentoDeLaWeb(usado, documento);
    expect(showsText(leido, `Última actualización: ${fechaLegal(doc.actualizado)}`)).toBe(true);
    expect(showsText(leido, doc.intro), doc.intro).toBe(true);
    for (const s of doc.secciones) {
      expect(showsText(html, s.titulo), s.titulo).toBe(true);
      for (const p of piezasDe(s.bloques)) {
        const textos =
          p.tipo === 'aviso' ? [p.etiqueta, p.texto]
          : p.tipo === 'parrafo' ? [p.texto]
          : p.tipo === 'lista' ? p.puntos.map((x) => (x.etiqueta ? `${x.etiqueta} ${x.texto}` : x.texto))
          : p.tipo === 'cajas' ? p.cajas.flatMap((c) => [c.titulo, ...c.puntos.map((x) => (x.etiqueta ? `${x.etiqueta} ${x.texto}` : x.texto))])
          : [];
        for (const t of textos) expect(showsText(leido, t), t).toBe(true);
      }
    }
    // Lo que el sistema manda con «<» sale escrito, nunca como HTML.
    const todo = [doc.intro, ...doc.secciones.flatMap((s) => [s.titulo, ...s.bloques.flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? [b.titulo, ...b.items] : []))])];
    for (const t of todo.filter((x) => x.includes('<'))) expect(html).not.toContain(t);
    // El permiso de salud no es de la web.
    expect(html).not.toContain('datos de salud para cuidar mi clase');
  });
});
```

En `scripts/probar-otro-sistema.mjs`, dentro de `datos`, después de `paquetes: […],` (tarea 8):

```js
  // Otros Términos y Privacidad: otras secciones, un aviso, cajas, negritas y texto con < > & " que debe salir escrito.
  textos: {
    terminos: {
      actualizado: '2026-12-09',
      intro: 'Bienvenida a LÜMA Pilates & compañía. Lee esto <b>antes</b> de reservar.',
      secciones: [
        {
          titulo: 'Si cancelas',
          bloques: [
            { tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 8 horas antes de la clase.' },
            { tipo: 'lista', titulo: '', items: ['Con menos de 8 horas: se pierde la clase', 'Sin "excepciones" <script>alert(1)</script>'] },
          ],
        },
        {
          titulo: 'Qué traer',
          bloques: [
            { tipo: 'lista', titulo: 'Trae', items: ['Calcetas'] },
            { tipo: 'lista', titulo: 'Te damos:', items: ['Agua & toalla'] },
          ],
        },
        { titulo: 'Contacto', bloques: [{ tipo: 'parrafo', texto: 'Escríbenos:' }, { tipo: 'contacto' }] },
      ],
    },
    privacidad: {
      actualizado: '2027-01-02',
      intro: 'En LÜMA Pilates cuidamos tus datos.',
      secciones: [{ titulo: 'Tus datos', bloques: [{ tipo: 'parrafo', texto: 'Solo los usamos para tus clases.' }] }],
    },
  },
```

(La Privacidad de prueba no trae contacto: así se prueba `LEGALES_CON_CONTACTO`.) En el comentario de arriba del archivo, sumar «otros Términos y Privacidad» a la lista de lo distinto.

- [ ] **Paso 7: Correr las pruebas**

Run: `PW exec vitest run tests/textos-legales.test.ts tests/sistema.test.ts`
Expected: PASS.

Run: `PW test` (build con la copia, que no trae textos, así que salen los de respaldo; todas las pruebas; y `probar-otro-sistema`, que sí los trae)
Expected: PASS, y al final «Las pruebas pasan con otros datos del sistema.».

Run: `PW lint; PW exec astro check`
Expected: sin errores.

Run: `Select-String -Path C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes\src\components\ui\TextoLegal.astro,C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes\src\pages\terminos.astro,C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes\src\pages\privacidad.astro -Pattern 'set:html|innerHTML'`
Expected: nada.

- [ ] **Paso 8: Las capturas y la comparación** (con el sistema local de la tarea 8, paso 3, arriba)

```powershell
$env:SISTEMA_URL='http://localhost:3107'; PW build
$env:CAPTURAS='textos'; PW exec playwright test tests/capturas.e2e.ts
Remove-Item Env:CAPTURAS; Remove-Item Env:SISTEMA_URL
PW exec node scripts/comparar-capturas.mjs despues textos
```

Se compara contra `despues` (las de la tarea 8): así solo sale lo de esta tarea. Lo que se espera:

- **`clases`:** nada (ni medida ni texto).
- **Texto:** en `terminos`, un renglón: «Hasta 6 horas antes del inicio de la clase» pasa a «Hasta 6 horas antes del inicio de la clase.». En `privacidad`, nada. Las negritas no cambian el texto.
- **Medidas:** como mucho, `secciones` en la 2 y la 3 de Términos y la 5 de Privacidad (y con ellas la parte de `main` que las tiene y `pagina`), y solo donde una negrita movió un renglón. Cualquier otra medida, o cualquier otro texto, es que algo más cambió: se busca y se corrige antes de seguir.

Si el sistema local tuviera otros textos que los de arranque (alguien los cambió desde el panel), sale en «Texto»: se le enseña al usuario tal cual.

Después, `PW build` sin `SISTEMA_URL`, como en la tarea 8. Se detiene el sistema local.

- [ ] **Paso 9: Parar y enseñárselo al usuario.** Antes del commit:

- **Las capturas:** `despues-terminos-*.png` y `textos-terminos-*.png`, y lo mismo de `privacidad`, en los cuatro anchos, y lo que dijo `comparar-capturas.mjs`.
- **Lo que cambia a la vista** (la lista de arriba): las negritas nuevas en Términos, las que se van en «Tus Derechos» de Privacidad y el punto de la caja de «Cancelaciones sin cargo». Si prefiere otra cosa (por ejemplo, sin negritas en los puntos de la web), se cambia `piezasDe` y se repite el paso 8.
- **Los textos del sistema de verdad:** las capturas usan los del sistema local, que son los de arranque. La fila de producción (`textosLegales`) se sembró con `scripts/reservas-cargar.ts` y la carga no pisa lo que ya hay (`onConflictDoNothing`): si se sembró antes del 2026-12-05, su Privacidad **no trae** el párrafo de las copias de seguridad que hoy sí dice la web, y la web lo perdería al reconstruirse. Antes de unir esta rama a `main` (fuera de este plan y con el OK del usuario), alguien abre `/cuenta/politicas?ver=privacidad` de la app de verdad (abre sin cuenta y lee la misma fila) y la compara con la página de hoy; si falta algo, se corrige en Ajustes › Textos legales («Solo corregí algo») antes de reconstruir la web. No se corre ningún script contra producción.
- **Lo que sigue fijo:** los títulos de las páginas («Términos y Condiciones», «Política de Privacidad»), su descripción para buscadores y su ícono; la app los llama «Términos y condiciones» y «Aviso de privacidad».

Se espera su respuesta.

- [ ] **Paso 10: Commit** (en `web-horario-paquetes`, sin subir)

```powershell
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes add src tests scripts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes commit -m "Términos y Privacidad salen del sistema (con los textos de arranque si no los manda), escritos como texto y del mismo tamaño que antes"
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\w-horario-paquetes log --format=%B -1 | Select-String -Pattern claude
```

La última línea no debe dar nada.

---

---

### Tarea 9: Postgres real y cierre

> **Cambio de la tarea 2b (2026-12-08).** Depende también de la 2b, y la rama 1 ya está debajo (se rebasa antes de la 7). Sobre lo de abajo:
> - **Un `describe` nuevo en `tests/pg/panel-ajustes-venta.pg.test.ts`**, con cuatro casos. Los imports suman:
>   - `booking` de `@/db/schema`;
>   - `BOOKING_RULES_KEY, getBookingRules, seedBookingRules` de `@/lib/booking/rules`;
>   - `cambiarRegla, leerPoliticas, vistaPreviaRegla` de `@/lib/equipo/politicas`;
>   - `CancelChangedError, cancelBooking` de `@/lib/booking/cancel`, `book` de `@/lib/booking/book`, `grantPackage` de `@/lib/booking/packages`;
>   - `marcaDe` de `@/lib/ajustes/marca` y `guardarAbreDias` de `@/lib/equipo/horario`;
>   - `SISTEMA, alumna, makeClass, type Studio` a los de `../helpers/booking`, y `holdClass` a los de `./overlap`.
>
>   Además: `const { overlap, lockWaiters } = overlapTools(() => ctx);`, `let studio: Studio;` y, en el `beforeAll`, `studio = await makeStudio(ctx.db);`.
>
> ```ts
> describe('una regla desde una fecha (tarea 2b)', () => {
>   // Sábado 12 de diciembre: «Cancela sin perder su clase» sube de 6 a 24 horas desde sus 00:00 de Cancún.
>   const DIA = '2026-12-12';
>   const CAMBIO = at(DIA, '00:00');
>   /** `guardarReglasTx` y `guardarAbreDias` bloquean la fila de las reglas con `for update`. */
>   const holdReglas = (tx: Tx) => tx.select({ key: setting.key }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
>   /** La base es la misma para todo el archivo: cada caso empieza con las reglas de arranque. */
>   const deArranque = async () => {
>     await ctx.db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
>     await seedBookingRules(ctx.db);
>   };
>   afterAll(deArranque);
>   const marcaDeLa = async (clave: string) => (await leerPoliticas(ctx.db, gerencia, NOW)).grupos.flatMap((x) => x.reglas).find((r) => r.clave === clave)!.marca;
>   /** Una alumna nueva con su paquete y una reserva en una clase nueva. */
>   const reservaNueva = async (date: string, time: string) => {
>     const id = await makeStudent(ctx.db, `Fecha ${randomUUID().slice(0, 8)}`);
>     await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
>     const cls = await makeClass(ctx.db, studio, date, time);
>     const { bookingId } = await book(ctx.db, alumna(id), { studentId: id, classId: cls }, NOW);
>     return { id, cls, bookingId };
>   };
>   const estado = async (bookingId: string) => (await ctx.db.select({ s: booking.status }).from(booking).where(eq(booking.id, bookingId)))[0].s;
>   const cancelar = (r: { id: string; bookingId: string }, expected: 'a_tiempo' | 'tarde', now: Date, db = ctx.db) =>
>     cancelBooking(db, alumna(r.id), { studentId: r.id, bookingId: r.bookingId, expected }, now);
>
>   it('dos cambios con la misma marca: el primero queda programado; el segundo choca y recibe lo que quedó', async () => {
>     await deArranque();
>     const vio = await marcaDeLa('cancelarHoras');
>     const r = await overlap<unknown>(
>       holdReglas,
>       [
>         () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: DIA }, NOW),
>         () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 12, marca: vio, desde: '2026-12-15' }, NOW),
>       ],
>       { inOrder: true },
>     );
>     expect(r[0].status).toBe('fulfilled');
>     expect(reason(r[1])).toMatchObject({ code: 'conflict', actual: { clave: 'cancelarHoras', valor: 6, programado: { valor: 24, desde: DIA } } });
>     expect(await getBookingRules(ctx.db)).toMatchObject({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
>   });
>
>   it.each(['fecha', 'otras'] as const)('el cambio con fecha, otra regla y los días que ven, a la vez (entra primero %s): todo queda', async (primero) => {
>     await deArranque();
>     const mc = await marcaDeLa('cancelarHoras');
>     const mp = await marcaDeLa('pausaDiasMax');
>     const fecha = () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: mc, desde: DIA }, NOW);
>     const pausa = () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'pausaDiasMax', valor: 20, marca: mp }, NOW);
>     const dias = () => guardarAbreDias(ctx.newDb(), gerencia, { abreDias: 10, marca: marcaDe(7) }, NOW);
>     const r = await overlap<unknown>(holdReglas, primero === 'fecha' ? [fecha, pausa, dias] : [dias, pausa, fecha], { inOrder: true });
>     expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
>     expect(await getBookingRules(ctx.db)).toMatchObject({ cancelarHoras: 24, pausaDiasMax: 20, abreDias: 10, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
>   });
>
>   it('justo en el cambio de día de Cancún: la ventana cuenta la clase de las 06:00 y no la de las 05:59; cancelar a las 23:59:59.999 es a tiempo y a las 00:00 ya no', async () => {
>     await deArranque();
>     const vista = () => vistaPreviaRegla(ctx.db, gerencia, { clave: 'cancelarHoras', valor: 24, desde: DIA }, NOW);
>     const antes = await vista();
>     const seis = await reservaNueva(DIA, '06:00'); // su límite con 6 horas cae justo a las 00:00 del cambio: pierde tiempo
>     await reservaNueva(DIA, '05:59'); // el suyo, a las 23:59 del día anterior: no
>     expect(await vista()).toMatchObject({ reservas: antes.reservas + 1, alumnas: antes.alumnas + 1 });
>     await cambiarRegla(ctx.db, gerencia, { clave: 'cancelarHoras', valor: 24, marca: await marcaDeLa('cancelarHoras'), desde: DIA }, NOW);
>     const diez = await reservaNueva(DIA, '10:00');
>     expect(await cancelar(seis, 'a_tiempo', new Date(CAMBIO.getTime() - 1))).toEqual({ kind: 'a_tiempo' });
>     expect(await estado(seis.bookingId)).toBe('cancelada');
>     await expect(cancelar(diez, 'a_tiempo', CAMBIO)).rejects.toBeInstanceOf(CancelChangedError);
>     expect(await estado(diez.bookingId)).toBe('reservada');
>     expect(await cancelar(diez, 'tarde', CAMBIO)).toEqual({ kind: 'tarde' });
>     expect(await estado(diez.bookingId)).toBe('cancelada_tarde');
>   });
>
>   it('una cancelación que ya leyó la regla espera la clase mientras la regla sube «desde hoy»: decide entera con la que leyó', async () => {
>     await deArranque();
>     // Mañana a las 18:00; se cancela a las 08:00 (faltan 10 horas): a tiempo con 6, tarde con 24.
>     const r = await reservaNueva('2026-12-10', '18:00');
>     const cuando = at('2026-12-10', '08:00');
>     const vio = await marcaDeLa('cancelarHoras');
>     // A mano y no con `overlap`: el cambio de regla no espera la clase, y `overlap` pide que todas esperen un candado.
>     let soltar!: () => void;
>     const puerta = new Promise<void>((ok) => (soltar = ok));
>     let tomada!: () => void;
>     const tomando = new Promise<void>((ok) => (tomada = ok));
>     const dueno = ctx.newDb().transaction(async (tx) => {
>       await holdClass(r.cls)(tx);
>       tomada();
>       await puerta;
>     });
>     await tomando;
>     const cancelacion = cancelar(r, 'a_tiempo', cuando, ctx.newDb()).then(
>       (v) => ({ ok: true as const, v }),
>       (err: unknown) => ({ ok: false as const, err }),
>     );
>     await lockWaiters(1); // ya leyó las reglas (6 horas) y espera el candado de la clase
>     await cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: HOY }, NOW);
>     soltar();
>     await dueno;
>     expect(await cancelacion).toEqual({ ok: true, v: { kind: 'a_tiempo' } });
>     expect(await estado(r.bookingId)).toBe('cancelada');
>     // Otra igual, después del cambio: ya es tarde y, con «a tiempo» en pantalla, avisa sin cancelar.
>     const otra = await reservaNueva('2026-12-10', '18:00');
>     await expect(cancelar(otra, 'a_tiempo', cuando)).rejects.toBeInstanceOf(CancelChangedError);
>     expect(await estado(otra.bookingId)).toBe('reservada');
>   });
> });
> ```
>
>   La cancelación lee las reglas al empezar su transacción y luego bloquea la clase (`cancelBooking`): por eso el último caso es fijo. Lo que se prueba es que decide con una sola regla, entera, y que la plata cuadra con lo que dice.
> - **Paso 3, la spec 2A**, suma tres puntos:
>   - **Sección 4 (Políticas)**, un párrafo: «**Una regla que vale desde una fecha** (decidido por el usuario el 2026-12-08). Subir «Cancela sin perder su clase» le quita tiempo a lo ya reservado, así que Gerencia elige desde cuándo vale: hoy u otro día, hasta 90 días adelante. Hasta ese día vale la de antes para todas; desde sus 00:00 de Cancún, la nueva. Cada cancelación y cada cambio de clase usan la regla del momento en que se hacen. Bajarla vale ya (nadie pierde nada) y quita un cambio que viniera. Antes de guardar, la ventana dice cuántas reservas de pie y de cuántas alumnas pierden tiempo. Al guardar, ofrece avisar a las alumnas en la campana y abrir los Términos en la parte que lo dice. En Mis clases, «hasta cuándo» y la nota de cada clase siguen la regla de su momento; las notas generales dicen la nueva desde que se guarda. Las demás reglas valen al guardar. Se guarda en el mismo ajuste (`valeDesde`), sin migración.».
>   - **Sección 7**, un renglón en la tabla de avisos: «| Cambió cuándo cancelar sin costo (solo si Gerencia lo pide al guardar) | no | no (solo campana) | ninguno |». Va a las alumnas activas que aceptaron los términos, una vez por cambio.
>   - **Sección 11**, dos dudas para las dueñas: «- **Avisar un cambio de reglas:** hoy, solo en la campana y solo si Gerencia lo pide al guardar. ¿También por correo?» y «- **Días de pausa:** bajar los días de pausa por paquete vale al guardar (una pausa ya aceptada no cambia). ¿Quieren elegir desde cuándo, como al cancelar?».
> - **El commit** no cambia de archivos.

> **Cambio del bloque 6 (2026-12-08).** Depende de todas (la 3 con el bloque 6). Mismos archivos (`tests/pg/panel-ajustes-venta.pg.test.ts`, la spec 2A). Sobre lo de abajo:
> - **El `describe('textos legales')` en Postgres:** Términos y Privacidad ya no dejan avisos (`avisosDe` sale de este bloque, y la nota de `termsAcceptedAt` cambia a «quién tiene algo pendiente: las que aceptaron los términos, `textosPendientes`»). Las alumnas del `beforeAll` aceptan con `termsVersion: TERMS_VERSION`. Los casos quedan:
>   1. **Dos de fondo al mismo documento con la misma marca:** uno guarda y el otro choca (como antes); la versión es `HOY`, y cada alumna tiene pendiente `terminos` con las partes de la primera: `expect((await textosPendientes(ctx.db, id)).pendientes.map((p) => p.documento)).toEqual(['terminos'])`.
>   2. **Términos y Privacidad de fondo a la vez:** las dos guardan, en fila por el `for update`. Las versiones son `${HOY}.2` y `${HOY}.3`, en el orden en que entraron; la vigente es `${HOY}.3`, `fondos` trae los tres sin repetir versión, y cada alumna tiene pendientes `['terminos', 'privacidad']`.
>   3. **Nuevo: aceptar mientras se guarda un cambio de fondo,** en los dos órdenes con `overlap(holdTextos, [aceptar, fondo], { inOrder: true })` y al revés. `aceptar` es `aceptarTextos(ctx.newDb(), alumna, { version: leida.version, documentos: leida.pendientes.map((p) => p.documento) }, NOW)` con lo leído antes de empezar.
>      - Si entra primero aceptar, guarda lo que leyó.
>      - Si entra primero el fondo, aceptar espera su `for share` y falla con `MIENTRAS_LO_LEIAS`.
>      - En los dos órdenes, al final la alumna **sigue con algo pendiente** (lo nuevo): `expect((await textosPendientes(ctx.db, alumna)).pendientes.length).toBeGreaterThan(0)`.
>      - Nunca queda con la versión nueva sin haberla visto.
>
>   Imports: suman `TERMS_VERSION` (`@/lib/alumna/legal`) y `aceptarTextos`, `textosPendientes`, `MIENTRAS_LO_LEIAS` (`@/lib/alumna/textos-pendientes`). El encabezado de la tarea cuenta un caso más.
> - **Paso 3, la spec 2A:**
>   - **Punto 3**, el renglón de la sección 3 queda: «- Cuando cambia el texto de Términos, de Privacidad o del permiso de salud, Gerencia elige en el panel (Ajustes › Textos, 2026-12-07) «Solo corregí algo» (cambia el texto y su fecha, no la versión; no se le pide nada a nadie) o «Es un cambio de fondo» (sube la versión). **Términos y Privacidad (bloque 6, 2026-12-08):** comparten su versión. Un cambio de fondo guarda qué partes cambiaron y desde cuándo vale. La alumna que ya los había aceptado lo acepta en una pantalla al entrar («Acepto», o «Acepto los dos» si cambiaron los dos), con una tarjeta por texto, los nombres de las partes que cambiaron y «Vale desde…». Mientras no acepte, la app solo le enseña esa pantalla. «Ahora no» cierra su sesión y sus clases reservadas siguen en pie. Aceptar guarda la versión y cuándo (`terms_version`, `terms_accepted_at`). Dos cambios de fondo el mismo día son dos versiones (`AAAA-MM-DD`, luego `.2`). **El permiso de salud:** no se le vuelve a pedir. Sube su versión y le llega `textos_cambiaron` solo en la campana, a quien lo dio y no lo retiró.».
>   - **Punto 7**, el renglón de la tabla de avisos queda: «| Cambió el permiso de salud (cambio de fondo) | no | no (solo campana) | ninguno |». Términos y Privacidad no tienen aviso: tienen su pantalla.
>   - **Punto 8**, la duda «Cambio de fondo en los textos» queda: «- **Cambio de fondo en Términos o Privacidad:** la alumna lo acepta al entrar; mientras no, solo ve esa pantalla (bloque 6, decidido por el usuario el 2026-12-08). ¿Les avisamos también por correo cuando cambien? (hoy: no).».
>   - **El punto 9 se quita** entero: la spec del panel, parte 1, ya se corrigió con el bloque 6 y la aprobó el usuario el 2026-12-08 (y ahí ya dice que se acepta otra vez).
> - **El commit** no cambia: `tests/pg/panel-ajustes-venta.pg.test.ts` y la spec 2A.

Lo que se encima en Ajustes de venta, con Postgres de verdad (`startRealPostgres` y `overlapTools`, como `tests/pg/panel-alumnas.pg.test.ts`). Son cinco casos:

- **Dos cambios al mismo paquete con la misma marca:** el candado `luma:paquetes` los forma. El segundo ve la marca nueva y choca (`conflict`) con lo nuevo en `actual`.
- **Recomendado en dos paquetes a la vez:** los dos guardan, porque cada uno trae su marca, y queda **uno solo** recomendado.
- **Vender mientras cambia el precio**, en carrera libre, cuatro vueltas que alternan quién sale primero y qué precio vio la pantalla. La venta guarda **el precio que vio**, igual a su total y a lo pagado, o se rechaza con `PRECIO_CAMBIO` sin dejar nada.
- **Vender mientras cambian las clases** (revisión P3-I1, paso 4b de la tarea 1, aprobado por el usuario el 2026-12-07), igual: la alumna recibe las clases que enseñó la hoja (`vio`) o se rechaza con `PAQUETE_CAMBIO` sin dejar nada.
- **Dos cambios de fondo de textos a la vez:**
  - con la misma marca: uno guarda y el otro choca;
  - Términos y Privacidad juntos: los dos guardan con la misma versión (el día de Cancún).
  
  En los dos casos cada alumna recibe un aviso por documento y versión, sin repetir.

**Riesgo aceptado, sin prueba** (la muestra por celular, tarea 1, paso 7; el usuario, 2026-12-08): dos ventas de la muestra a la vez a dos cuentas con el mismo celular pueden pasar las dos, porque cada una bloquea solo a su alumna y ninguna ve aún el paquete de la otra. Es casi imposible (la muestra la da el equipo, una a la vez, desde la ficha) y no se cierra: un candado de aviso por celular iría después de bloquear a la alumna, y el orden de los candados (plan 1) lo prohíbe. Si pasa, las dos quedan con su muestra y no se rompe nada más.

Después el cierre:

- la spec 2A (paquetes, políticas, textos sin aceptar con aviso en la campana, ícono, la web);
- las dudas para las dueñas en la sección 11;
- la batería completa y el navegador.

**Files:**
- Test: `tests/pg/panel-ajustes-venta.pg.test.ts` (nuevo)
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`:
  - sección 2: «El reloj» y una subsección nueva, «La web lee el horario, los paquetes y los textos legales»;
  - sección 3: el renglón de los textos legales que hoy es el 197;
  - sección 4: Políticas;
  - sección 5: Paquetes;
  - sección 6: el renglón del manifiesto, hoy el 537, si la tarea 4 no lo dejó escrito;
  - sección 7: la tabla de avisos;
  - sección 11: el bloque «Salieron del panel, parte 1».

- [ ] **Paso 1: Escribir las pruebas con Postgres real**

```ts
// tests/pg/panel-ajustes-venta.pg.test.ts
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { packageSale, packageSalePayment, packageType, setting, student, studentNotification, studentPackage } from '@/db/schema';
import { CambioMientrasError } from '@/lib/ajustes/marca';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarPaquete, leerPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { guardarTexto, leerTextos, type TextoAjuste } from '@/lib/equipo/textos';
import { PAQUETE_CAMBIO, PRECIO_CAMBIO, venderPaquete } from '@/lib/equipo/ventas';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts } from '@/lib/legal/texts';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/*
 * Rama 2 de la 2b con Postgres real: lo de Ajustes de venta que se encima. Cada caso dice su `hold`: otra conexión toma
 * ese candado, las operaciones se forman detrás y, con `inOrder`, pasan en el orden del arreglo. La venta contra el
 * cambio de precio va en carrera libre (no comparten candado: la venta lo descubre al volver a leer el precio).
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let recepcion: Equipo;
// Miércoles 9 de diciembre de 2026: la versión de un cambio de fondo es ese día de Cancún.
const NOW = at('2026-12-09', '10:00');
const HOY = '2026-12-09';

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db); // paquetes muestra, 12, 3 e Ilimitado
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
/** Todo cambio de paquetes toma primero este candado de aviso (`candado` de `paquetes.ts`). */
const holdPaquetes = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:paquetes'))`);
/** `guardarTexto` lee la fila de los textos con `for update`. */
const holdTextos = (tx: Tx) => tx.select({ key: setting.key }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY)).for('update');
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });

async function paquete(nombre: string): Promise<PaqueteAjuste> {
  return (await leerPaquetes(ctx.db, gerencia, NOW)).paquetes.find((p) => p.nombre === nombre)!;
}
/** Lo que manda la hoja al guardar: todo lo del paquete, con su marca, y lo que cambia. */
const cambio = (p: PaqueteAjuste, over: { precioCents?: number; recomendado?: boolean }) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado, ...over,
});

describe('paquetes', () => {
  it('dos cambios al mismo paquete con la misma marca: uno guarda y el otro choca, con lo nuevo', async () => {
    const p = await paquete('3 clases');
    const r = await overlap(
      holdPaquetes,
      [
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: 65000 }), NOW),
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: 70000 }), NOW),
      ],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toBeInstanceOf(CambioMientrasError);
    expect(reason(r[1])).toMatchObject({ code: 'conflict' });
    expect(((reason(r[1]) as CambioMientrasError).actual as PaqueteAjuste).precioCents).toBe(65000);
    expect((await paquete('3 clases')).precioCents).toBe(65000);
  });

  it('marcar recomendado en dos paquetes a la vez: los dos guardan y queda uno solo', async () => {
    const tres = await paquete('3 clases');
    const ilimitado = await paquete('Ilimitado');
    const r = await overlap(holdPaquetes, [
      () => cambiarPaquete(ctx.newDb(), gerencia, cambio(tres, { recomendado: true }), NOW),
      () => cambiarPaquete(ctx.newDb(), gerencia, cambio(ilimitado, { recomendado: true }), NOW),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const recomendados = await ctx.db.select({ key: packageType.key }).from(packageType).where(eq(packageType.recommended, true));
    expect(recomendados).toHaveLength(1);
    expect(['3', 'ilimitado']).toContain(recomendados[0].key);
  });

  it('vender mientras cambia el precio: la venta guarda el precio que vio, igual a su total y a lo pagado, o no guarda nada', async () => {
    for (let i = 0; i < 4; i++) {
      const p = await paquete('3 clases');
      const viejo = p.precioCents;
      const nuevo = viejo + 5000;
      // Dos vueltas con la pantalla en el precio de antes y dos con la que ya enseñaba el nuevo.
      const enPantalla = i < 2 ? viejo : nuevo;
      const studentId = await makeStudent(ctx.db, `Carrera ${i}`);
      const ventaId = randomUUID();
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: '3', pago: efectivo(enPantalla) }, NOW);
      const cambiar = () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: nuevo }), NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, cambiar] : [cambiar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      expect(r[ops.indexOf(cambiar)].status).toBe('fulfilled');

      const filas = await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId));
      const pagos = await ctx.db.select().from(packageSalePayment).where(eq(packageSalePayment.saleId, ventaId));
      if (venta.status === 'fulfilled') {
        expect(filas).toHaveLength(1);
        expect(filas[0]).toMatchObject({ totalCents: enPantalla, listPriceCents: enPantalla, cortesia: false });
        expect([viejo, nuevo]).toContain(filas[0].totalCents);
        expect(pagos.reduce((s, x) => s + x.amountCents, 0)).toBe(enPantalla);
      } else {
        expect(motivo(venta)).toBe(PRECIO_CAMBIO);
        expect(filas).toHaveLength(0);
        expect(pagos).toHaveLength(0);
      }
    }
  });

  // Revisión P3-I1 (paso 4b de la tarea 1, aprobado por el usuario el 2026-12-07): mismo precio, otras clases.
  it('vender mientras cambian las clases: con «vio», la alumna recibe las clases que enseñó la hoja o no se guarda nada', async () => {
    for (let i = 0; i < 4; i++) {
      const p = await paquete('3 clases');
      const nuevas = (p.clases ?? 0) + 1;
      const enPantalla = i < 2 ? p.clases : nuevas;
      const studentId = await makeStudent(ctx.db, `Clases ${i}`);
      const ventaId = randomUUID();
      const vio = { clases: enPantalla, vigenciaDias: p.vigenciaDias };
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: '3', vio, pago: efectivo(p.precioCents) }, NOW);
      const cambiar = () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { clases: nuevas }), NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, cambiar] : [cambiar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      expect(r[ops.indexOf(cambiar)].status).toBe('fulfilled');
      const dados = await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId));
      if (venta.status === 'fulfilled') {
        expect(dados.map((d) => d.classes)).toEqual([enPantalla]);
      } else {
        expect(motivo(venta)).toBe(PAQUETE_CAMBIO);
        expect(dados).toEqual([]);
        expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toEqual([]);
      }
    }
  });
});

describe('textos legales', () => {
  type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
  const documento = async (d: 'terminos' | 'privacidad') =>
    (await leerTextos(ctx.db, gerencia)).documentos.find((x): x is ConSecciones => x.documento === d)!;
  const fondo = (t: ConSecciones, intro: string) => () =>
    guardarTexto(ctx.newDb(), gerencia, { documento: t.documento, tipo: 'fondo', marca: t.marca, contenido: { intro, secciones: t.secciones } }, NOW);
  let alumnas: string[];

  beforeAll(async () => {
    await ctx.db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: DEFAULT_LEGAL_TEXTS }).onConflictDoNothing({ target: setting.key });
    alumnas = [await makeStudent(ctx.db, 'Términos uno'), await makeStudent(ctx.db, 'Términos dos')];
    for (const id of alumnas) await ctx.db.update(student).set({ termsAcceptedAt: NOW }).where(eq(student.id, id));
  });
  const avisosDe = async (id: string) =>
    (await ctx.db.select({ key: studentNotification.dedupeKey }).from(studentNotification).where(eq(studentNotification.studentId, id)))
      .map((n) => n.key)
      .filter((k) => k?.startsWith('textos:'))
      .sort();

  it('dos cambios de fondo al mismo documento con la misma marca: uno guarda (versión nueva) y el otro choca', async () => {
    const antes = (await getLegalTexts(ctx.db)).version;
    const t = await documento('terminos');
    const r = await overlap(holdTextos, [fondo(t, `${t.intro} Primera.`), fondo(t, `${t.intro} Segunda.`)], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toBeInstanceOf(CambioMientrasError);
    const despues = await getLegalTexts(ctx.db);
    expect(despues.version).toBe(HOY);
    expect(despues.version).not.toBe(antes);
    expect(despues.terminos.intro).toBe(`${t.intro} Primera.`);
    for (const id of alumnas) expect(await avisosDe(id)).toEqual([`textos:terminos:${HOY}`]);
  });

  it('Términos y Privacidad de fondo a la vez: las dos guardan con la misma versión y cada alumna tiene un aviso por documento, sin repetir', async () => {
    const terminos = await documento('terminos');
    const privacidad = await documento('privacidad');
    const r = await overlap(holdTextos, [fondo(terminos, `${terminos.intro} Otra vez.`), fondo(privacidad, `${privacidad.intro} Nueva.`)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((await getLegalTexts(ctx.db)).version).toBe(HOY);
    for (const id of alumnas) expect(await avisosDe(id)).toEqual([`textos:privacidad:${HOY}`, `textos:terminos:${HOY}`]);
  });
});
```

Notas de la prueba:

- **La venta y el cambio de precio no comparten candado.** Por eso no hay `hold` y van en carrera libre. El caso en que el cambio cae justo entre la revisión del precio y el candado de la alumna ya lo cubre `panel-alumnas.pg.test.ts` (casos 9 y 10, con `conCambioEnMedio`). Aquí el cambio pasa por `cambiarPaquete` del panel, no por un `update` suelto.
- **`termsAcceptedAt`:** el aviso de Términos y Privacidad les llega a las alumnas activas que lo tienen (`avisarEnLaCampana`, tarea 3).

- [ ] **Paso 2: Correrlas**

Run: `P test:pg tests/pg/panel-ajustes-venta.pg.test.ts`
Expected: PASS. Estas pruebas no esperan fallar: prueban lo que ya hacen las tareas 1 y 3. Si alguna falla, es un error de esas tareas, y se corrige allá (con su prueba en PGlite) antes de seguir.

- [ ] **Paso 3: La spec 2A** (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`)

1. **Sección 2, «El reloj»:** al final de su lista numerada, un paso más (con el número que siga):

```markdown
N. **La web** (servidor de ajustes, 2026-12-07): el día en que la primera fecha de un cambio del horario guardado antes entra a los próximos 7 días (`desde − 6`, decidido por el usuario el 2026-12-08), pide reconstruir la web; y cada 5 minutos vuelve a pedir una reconstrucción que no salió al guardar (GitHub falló o había una publicación en curso).
```

2. **Sección 2, al final** (antes de «## 3. Datos»), una subsección nueva:

```markdown
### La web lee el horario, los paquetes y los textos legales (2026-12-07)

`/api/public/site` trae, además de lo publicado, `clases` (el horario de siempre como lo ve la app en los próximos 7 días, por día y turno: horas, duración y la coach si su ficha sale en la página), `paquetes` (los que se venden, en el orden de Ajustes) y `textos` (Términos y Privacidad como los guarda Ajustes › Textos legales, en texto llano; sin el permiso de salud). Esos tres se leen **al momento**, fuera de la foto de la publicación: salen en la web al guardarlos, sin «Publicar»; lo demás sigue esperando a «Publicar». Esconder, quitar o volver a enseñar a una coach también sale al momento en Equipo y en el horario, y pide reconstruir (cambiado por el usuario el 2026-12-08); su ficha sigue esperando a «Publicar». Al guardar un paquete, un turno del horario o un texto de Términos o Privacidad («Solo corregí algo» o «Es un cambio de fondo») se pide a GitHub reconstruir la web con la publicación vigente (sin crear otra); si falla, lo guardado se queda y el reloj lo vuelve a pedir. Con una publicación en curso no se pide (le quitaría su turno en GitHub): queda pendiente. La web (rama `web-horario-paquetes`) pinta Precios, «Horarios», Términos y Privacidad con eso, siempre como texto (nunca como HTML); si el sistema no los manda, usa lo suyo (`content.ts`, el horario de atención y los textos de arranque). Si no contesta al armar una publicación o una reconstrucción, el build falla y la página publicada se queda como estaba. `SITE_FORMAT` sigue en 1: la web ignora los campos que no conoce.
```

3. **Sección 3, el renglón que hoy es el 197** («Cuando cambia el texto de Términos…») queda:

```markdown
- Cuando cambia el texto de Términos, de Privacidad o del permiso de salud, **no se le vuelve a pedir** a quien ya lo aceptó: conserva la versión que aceptó (decidido por el usuario el 2026-12-01). Desde el panel (Ajustes › Textos, 2026-12-07) Gerencia elige «Solo corregí algo» (cambia el texto y su fecha, no la versión, sin aviso) o «Es un cambio de fondo» (sube la versión al día de hoy: Términos y Privacidad comparten la suya, el permiso de salud tiene la propia). Con un cambio de fondo, a cada alumna que ya lo había aceptado le llega «textos_cambiaron» **solo en la campana**, sin correo ni push, con liga al texto, una vez por documento y versión. **No tiene que aceptar nada** (regla 9 de la spec del panel). Si después guarda Tu salud, el permiso queda con la versión vigente. Términos y Privacidad salen también en la web: guardarlos, de las dos formas, la reconstruye.
```

4. **Sección 4, al final** (antes de «## 5. Pantallas»):

```markdown
**Cambiar las reglas desde el panel (2026-12-07).** Todas las de `reglasReservas` menos `abreDias` (vive en «El horario de siempre») se cambian en Ajustes › Políticas, por grupos, cada una con su marca (si otra persona la cambió mientras se veía: «Alguien cambió esto mientras lo veías.»). Un número se guarda; un interruptor cambia al instante con «Deshacer». Si la regla sale en un texto legal («hasta 6 horas antes»), la respuesta dice en qué documento y sección, y la hoja avisa con un botón: el texto no cambia solo.
```

5. **Sección 5, al final de «### Paquetes»** (antes de «### Avisos y cuenta»):

```markdown
**Desde el panel (Ajustes › Paquetes, 2026-12-07).** Gerencia crea, cambia (nombre, renglón de apoyo, precio de $1 a $99,999 en pesos enteros, clases, vigencia, recomendado, lugar en la lista) y deja de vender o vuelve a vender; nada se borra. Un paquete a $0 no existe: se da como cortesía. Uno solo es el recomendado, y nunca la clase muestra (cualquier otro sí). La clase muestra es fija: se cambia su precio, nombre, vigencia y si se vende, no cuál es (la «una vez por alumna» se revisa por tipo). **La muestra es una vez por persona, por cuenta y por celular** (2026-12-08): si otra cuenta con los mismos dígitos de celular ya la tuvo, aunque esté dada de baja, no se da, ni vendida ni de cortesía («Ya tomó la clase muestra con otra cuenta (mismo celular): …», con el nombre de esa cuenta, solo para el equipo); sin celular no se compara. La ficha la enseña apagada con ese nombre y la app no le ofrece «¿Primera vez?». Dos ventas a la vez a dos cuentas del mismo celular pueden pasar las dos (riesgo aceptado). Lo ya comprado no cambia; quien estaba cobrando con el precio de antes recibe «El precio de ese paquete cambió», y si cambiaron las clases o la vigencia que enseñaba su hoja, «Ese paquete cambió». Si se cambia la vigencia y los Términos dicen la de antes («vigencia de 30 días»), la respuesta lo avisa con un botón a esa sección; el texto no cambia solo. Lo que deja de venderse sale de Paquetes, de recepción y de la web. Recepción los ve sin cambiarlos.
```

6. **Sección 6, el renglón del manifiesto** (hoy el 537). Si la tarea 4 ya lo cambió con lo que comprobó en la documentación, se deja. Si no, queda así, con lo que la tarea 4 haya comprobado sobre quien ya la instaló:

```markdown
- Manifiesto con el ícono que elige Gerencia en Ajustes › Ícono (2026-12-07): la Ü sobre tierra (el de hoy), marfil, arena o carbón. Los PNG de las cuatro los hace `scripts/hacer-iconos.ts`; el manifiesto y el ícono de los avisos leen el elegido. **Quien ya la instaló:** en iPhone el ícono de la pantalla de inicio no cambia hasta que la vuelva a agregar; en Android, Chrome lo cambia solo con el tiempo (puede tardar días). El service worker es mínimo: recibe los avisos y enseña una pantalla de «sin conexión». No guarda el horario.
```

7. **Sección 7, la tabla de avisos:** un renglón después de «| Lograste una meta | no | no (solo campana) | ninguno |»:

```markdown
| Cambiaron los textos legales (cambio de fondo) | no | no (solo campana) | ninguno |
```

8. **Sección 11, el bloque «Salieron del panel, parte 1».** Lo abre la tarea 17 de la rama 1, justo antes de «## 12. Lecturas de esta spec». Si no está, se abre ahí con ese título y la misma nota de los bloques anteriores: lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa. Se suman:

```markdown
- **Preguntas frecuentes de la web:** dicen precios, vigencias y reglas («6 horas», «10 minutos») escritos a mano; no siguen a Ajustes. ¿Se pasan al sistema? (hoy: fijas en la web).
- **Acuity y los precios:** mientras se venda por Acuity, el precio, las clases o la vigencia cambiados en el panel cambian la web y la app, pero no el carrito de Acuity de 8 y 12 clases. ¿Quién lo cambia allá? (hasta el 3, que cobra en la app).
- **Si dejan de vender todos los paquetes:** la web enseña los de antes (los de su código). ¿O prefieren que Precios no salga? (hoy: los de antes).
- **La coach de cada turno en la web:** el sistema ya la manda; ¿la web la enseña junto a las horas? (hoy: no).
- **La clase muestra:** en el panel se cambia su precio, nombre, vigencia y si se vende, pero no cuál paquete es la muestra, y nunca es la recomendada (confirmado por el usuario el 2026-12-07).
- **La clase muestra con otra cuenta:** no se da si otra cuenta con el mismo celular ya la tomó. Dos personas que comparten celular (mamá e hija) no pueden tomarla las dos, salvo que se le cambie el celular a una en su ficha. ¿Así? (hoy: sí; decidido por el usuario el 2026-12-08).
- **Términos y Privacidad en la web:** salen del panel, en texto llano; lo de antes de los dos puntos de un punto va en negritas, como en la app. ¿Así? (hoy: sí; antes algunas palabras iban en negritas a mano).
- **Cambio de fondo en los textos:** ¿avisar también por correo? (decidido por el usuario el 2026-12-07: solo en la campana; no tienen que aceptar nada).
- **El ícono para quien ya instaló la app:** en iPhone no cambia hasta que la vuelva a agregar. ¿Se le avisa de alguna forma? (hoy: no).
- **La pestaña del navegador:** con cualquier ícono elegido, la pestaña de la app abierta en el navegador sigue con la Ü en tierra (la comparten la app y el panel). ¿Así? (hoy: sí; revisión P3-M8).
```

9. **La spec del panel, parte 1** (revisión P3-M9): sus secciones 10 y 11 siguen diciendo lo de antes de las respuestas 1, 6 y 9 del usuario (`luma\research\revisiones\plan-panel-ajustes-2026-12-07-respuestas.md`): «aceptar los textos otra vez», «textos de fondo pendientes», «el equipo tampoco reserva en días que ella aún no ve» y «Abrir ya» sin la pregunta de los días de en medio. Esa spec vive en otra rama (`reservas-panel-spec`) y no se toca desde aquí: se deja la nota en `luma\RUTA-EJECUCION-2.md`, junto a la de la 2b, para quien escriba el plan de Ajustes o dibuje en la 3a, y se le dice al usuario.

- [ ] **Paso 4: La batería completa**

```bash
P test
P test:pg
P exec tsc --noEmit; P lint
P build
```

y en PowerShell: `$env:E2E_PORT='3107'; P test:e2e`

Expected: todo en verde. Si el navegador falla por la hora o el día, se revisa con `P test:e2e:hora` (memoria «Pruebas a otra hora») antes de tocar código.

- [ ] **Paso 5: Commit**

```bash
git add tests/pg/panel-ajustes-venta.pg.test.ts docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md
git commit -m "Panel: lo de Ajustes de venta que se encima, con Postgres real; la spec 2A con paquetes, políticas, textos, ícono y la web, y las dudas para las dueñas"
git log --format=%B reservas-2..HEAD | grep -ci claude
```

La última línea da 0. No se une ni se sube sin el OK del usuario. La rama de la web (`web-horario-paquetes`, tareas 8 y 8b) se queda en su worktree, también sin subir; antes de unirla, la revisión de los textos de producción del paso 9 de la tarea 8b.

---

---


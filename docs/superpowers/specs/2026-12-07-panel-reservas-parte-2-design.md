# Panel de reservas, parte 2: el Inicio

Fecha: 2026-12-07. Estado: diseño aprobado por el usuario en tres partes, en la sesión de la ola 3c («Olas para terminar el 2», `HOJA-DE-RUTA.md`), primera mitad. Es la parte 2 de la spec del panel del equipo; la parte 1 (`2026-12-07-panel-reservas-parte-1-design.md`) trae el armazón, Clases, Alumnas y Ajustes, y esta sigue su forma.

Esta spec dice, por pieza del Inicio: qué muestra, quién la ve y con qué permiso, sus estados, cómo es en celular y en computadora, de dónde sale cada dato (y, si falta servidor, cuál) y dónde está su dibujo. Además deja **una sola definición para cada filtro de Alumnas**, que cuenta igual en el Inicio y en Alumnas. No trae migración. No trae código: el plan es `docs/superpowers/plans/<fecha>-panel-inicio.md`.

**Dos «3c» distintos.** Como en la parte 1: «**ola 3c**» es la de las olas y «**Caja (paquete 3c del sub-proyecto 3)**» es la caja de recepción. Nunca se escribe «3c» a secas.

## De dónde sale

- **El bloque 4 (Inicio):** artifact Cz5F3yCqLUpG87tAgi3mB9 (slug `610c88d7-64f9-4be2-a4bf-ddbd85218b7c`), versión `1796687541-3e08`, 29 páginas; `ELECCIONES-P4.md`; D-42 a D-44 en `DESIGN_DECISIONS.md`; sección 18 de `PENDIENTES-FABLE.md`; nota de investigación 33. Todo en `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\` (repo `luma-docs`). Se arma con `node herramientas\arma.cjs p4` (sale `p4-pantallas.html`); sus páginas están en `fuente\p4-linea-conf.js` (`grupos`) y los valores (espacios, tamaños, colores, letras) se toman de `fuente\p4-linea.css` y de los CSS de la línea y los bloques 1 a 3 que usa, no de esta spec.
- **Las páginas del bloque 4**, en el orden de `grupos` (cada par, celular y luego computadora):

| Página | Qué es | Se usa aquí |
|---|---|---|
| p1, p2 | A · Inicio, con lo nuevo | Sección 5 |
| p3, p4 | B · Al tocar a una alumna de «Para celebrar hoy» | Sección 6 |
| p5, p6 | C · Alumnas, con siete filtros en un botón | Sección 4 (la pantalla la construye el plan de Alumnas) |
| p7 a p18 | D · El boleto de la clase, en blanco | Parte 1 (cada ventana de Clases y Alumnas) |
| p19 a p23 | E · La tarjeta del cambio, en blanco (p21 y p22: contestar una pausa) | Sección 6 y parte 1 |
| p24 a p27 | F · La boleta del paquete, en blanco | Parte 1 |
| p28, p29 | G · El fondo de la vista del celular, en arena | Parte 1 (Ajustes, ícono) |

- **Lo que el Inicio ya tenía de antes:** la línea (artifact DzSWGJ2ydDqpeETZwpakXp, versión 5, `ELECCION-LINEA.md`, «Inicio»): foto siempre, «Te esperan», «Hacer algo», los números juntos que se tocan, «Lo último» en computadora y el Inicio de la coach sin números. El bloque 4 lo trae completo en p1 y p2.
- **Contestar una pausa:** bloque 1 (artifact SM8i1FUjMk5kcii9cskXKk, `1796587441-0109`), p15 y p16, con la tarjeta del cambio en blanco del bloque 4 (p21 y p22). La parte 1 la dejó para aquí porque se entra desde «Te esperan».
- **El servidor que ya existe:** el del panel (`docs/superpowers/plans/2026-12-06-panel-servidor.md`, unido en `bcb7d6c`) y el de Alumnas (ola 1c, rama `reservas-panel-alumnas`, plan `docs/superpowers/plans/2026-12-07-panel-alumnas-servidor.md` en esa rama; en construcción al escribir esto, tareas 1 a 12 hechas).
- **Lo común:** sección 3 de la parte 1 (estados, hojas, palabras, responsivo, regresar deslizando, movimiento) vale aquí sin cambios. Lo que el Inicio hace distinto está en la sección 3 de esta.
- Si el código y el dibujo no coinciden, se ajusta el código, salvo por accesibilidad o por lo que esta spec dice distinto; esas diferencias se anotan en el commit.

## Decisiones del usuario (2026-12-07, al escribir esta spec)

| # | Pregunta | Decidió |
|---|---|---|
| 1 | Los números de dinero («cobrado hoy», «La caja de hoy») antes de que exista la Caja | **Sin dinero hasta la Caja.** Gerencia y Recepción ven los mismos tres números: lugares tomados hoy, paquetes por vencer y alumnas nuevas. El dinero entra como está dibujado con la Caja (paquete 3c del sub-proyecto 3). |
| 2 | «Paquetes vencen esta semana» y «alumnas nuevas en noviembre» contra los filtros (5 y 30 días) | **El número cuenta como su filtro** y lo dice así («paquetes por vencer», «alumnas nuevas»). Al tocarlo, la lista abre con ese filtro y el mismo número. |
| 3 | Los días de los filtros como ajuste | **«Vencen pronto» usa el ajuste del aviso** «Avisarle que su paquete vence» (`venceAvisoDias`). «Sin venir» y «Nuevas» son dos ajustes nuevos en un grupo de Políticas, «Para seguimiento». |
| 4 | A quién cuenta «Sin venir» | **Solo a quien tiene paquete vigente** (clases o Ilimitado). Los días se cuentan desde su última clase o, si no ha venido con ese paquete, desde que empezó. |
| 5 | Hasta cuándo cuenta «Solo su muestra» | **Los mismos días que «Nuevas»** desde su clase muestra; después sale sola. Sin ajuste propio. |
| 6 | Cómo se entera la coach de que le movieron, cancelaron o quitaron una clase | **Campana y «Te esperan».** Aviso en la campana y, si la clase es de hoy o mañana, tarjeta en su «Te esperan» con «Enterada» (en la revisión pasó a «Ya lo vi», neutro). También a la coach nueva («Te toca»). |
| 7 | Los «cambios sin publicar en tu página», que hoy salen arriba del Inicio | **Tarjeta en «Te esperan»** para quien puede publicar, con «Revisar». |
| 8 | Cómo se quita «Natalia no se ha enterado» | **Botón «Ya se enteró» y sola.** «Ya se enteró» la quita para todo el equipo y queda en la bitácora; también se quita si ella abre el aviso en su app o si ya pasó la hora de la clase. |
| 9 | (Tras la revisión del plan) La semana de la coach | **De lunes a domingo, con HOY**, como el dibujo: la semana de calendario de la 2b más el domingo (5.9). |
| 10 | (Tras la revisión del plan) Cómo se sabe qué hizo la alumna en «Lo último» | **Por quién hizo el movimiento de la reserva** (`credit_movement.actor_kind`), no por la bitácora (5.8). |
| 11 | (Tras la revisión del plan) La hora en las frases | **Completa** («a las 9:00 AM», con `laHora`), como el resto del panel; los textos de esta spec con «a las 9» se leen así. |
| 12 | (Tras la revisión del plan) Las direcciones de Clases | **Fijas como contrato** en la parte 1, sección 6.2 (sección 10). |
| 13 | (2026-12-08, al sumar «Agregar un puesto» a la parte 1; su decisión 16) El Inicio de alguien de un puesto nuevo (dibujo `iniciop`) | **Se suma el dibujo**, con la regla de «Poco texto»: en «Hacer algo», Galería, Equipo y Estudio cuando no sale ningún otro círculo; «Hay N cambios por publicar · Los publica Gerencia», sin botón; «Tu panel enseña lo que tu cuenta deja ver…»; y el Inicio en blanco, solo para una cuenta sin ningún permiso (5.3, «Un puesto sin clases ni alumnas»; corregido con la revisión aparte del 2026-12-08). |

En las tres partes del diseño el usuario aprobó además, sin objetar, lo que Claude propuso: una lectura por pieza (cada sección carga y falla por su lado); «Hacer algo» por permiso y sin «Cobrar» hasta la Caja; la seña única de «Para celebrar hoy» en el orden cumpleaños, meta, primera clase; el orden de las señas de la lista con «Solo su muestra» primero; la hoja de «Ya se enteró» armada con piezas ya dibujadas; que la primera tarea del plan (los filtros) se una antes; y que el botón de filtros (D-43) lo construya el plan de Alumnas.

## 1. Alcance

**Entra:**

- El Inicio de Gerencia, Recepción y Coach, en celular y computadora (sección 5).
- Las hojas que se abren desde el Inicio: una alumna para celebrar, «no se ha enterado», contestar una pausa y lo que lleva a publicar (sección 6).
- Avisarle a la coach cuando le mueven, cancelan o quitan una clase, o le dan una (sección 7).
- Los siete filtros de Alumnas con una sola definición, sus ajustes y su cuenta (sección 4). La pantalla del botón de filtros (D-43) es del plan de Alumnas (parte 1); el servidor de los filtros, del plan de esta spec.
- Lo que cambia en el servidor ya unido o en construcción (sección 8).

**No entra:**

- **Dinero en el Inicio:** «cobrado hoy», «La caja de hoy», «Cobrar» en «Hacer algo» y «Una transferencia por confirmar» en «Te esperan» llegan con la Caja (paquete 3c del sub-proyecto 3), como están dibujados.
- **Escribirles a todas las de un filtro de un jalón:** llega con los avisos (sección 18 de `PENDIENTES-FABLE.md`). «Marcar como contactada» no se dibujó (nota 33) y no entra.
- **Un historial completo de «Lo último»:** el Inicio enseña los cuatro más recientes; el resto es de Reportes (sub-proyecto 4).
- **La ropa nueva de la hoja de publicar:** es de producción y la dibuja la 3a (parte 1, sección 5). Aquí solo se decide que se entra desde «Te esperan».

## 2. Cómo se parte

**Un solo plan:** `docs/superpowers/plans/<fecha>-panel-inicio.md`, servidor y pantalla. Entra al paquete «Ajustes e Inicio» de la ola 4a.

| Parte del plan | Qué trae | Espera a |
|---|---|---|
| **Tarea 1: los filtros** | Los dos ajustes nuevos, los dos filtros nuevos, los días desde las reglas, el orden de las señas y la cuenta por filtro (sección 4). **Se une a `reservas-2` en cuanto pasa su revisión**, como las piezas comunes de la parte 1, para que el plan de Alumnas construya el botón de filtros encima. | La 1c unida (es su código) |
| **Lecturas y acciones** | Cada pieza del Inicio, «Ya se enteró», «Ya lo vi» y los avisos a la coach (secciones 5 a 8). | La tarea 1 |
| **Pantallas** | El Inicio en celular y en computadora, y sus hojas. | Las piezas comunes del plan de Hoy y Clases unidas (hoja D-33, boleto, «Listo», cargando con forma) y el armazón de la 3d, paso 3 |

Reglas para no pisar a los demás planes:

- **El plan de Alumnas** (parte 1) construye el botón de filtros de D-43 y lee los siete filtros de la tarea 1. Si al escribirse la tarea 1 todavía no está unida, el plan de Alumnas lo dice y la espera.
- **El plan de Ajustes** (parte 1) pone el grupo «Para seguimiento» en Políticas y la línea nueva en «Avisarle que su paquete vence» (sección 4). Los ajustes ya existen en las reglas desde la tarea 1, con su valor de arranque: mientras Políticas no tenga sus renglones, se usa ese valor.
- **Los servicios de cancelar y mover** (servidor del panel, ya unido) reciben el aviso a la coach (sección 7). Es la única tarea que toca código de Clases; va con sus pruebas y no cambia lo que ve la alumna.
- Cada tarea de pantalla trae su comprobación visual antes de su revisión: captura a 390, 1024, 1280 y 1440 junto a su página de `p4-pantallas.html` (`DESIGN_RULES.md` §11), y los valores se toman del CSS del prototipo.

**Lo que esta spec cambia en las olas:** nada de fondo. La tarea 1 se puede ejecutar en cuanto la 1c esté unida, sin esperar al resto de la 4a, si el usuario abre esa sesión. S2 se cumple igual: esta spec y todos los planes del panel aprobados.

## 3. Lo común en el Inicio

Vale la sección 3 de la parte 1. Además:

- **Una lectura por pieza.** Cada sección pide su dato por su lado. Si una falla, las demás se ven.
- **Cargando:** como en el dibujo (p1 y p2 con «Cargando»): el saludo y «Cargando tu día…» con la forma de lo que viene. Cada sección que tarda trae su propia forma.
- **Error:**
  - Si falla lo del día (el saludo y las clases), sale el error de página del dibujo: ícono, «No pudimos cargar tu día», «Revisa tu internet y vuelve a intentar.» e «Intentar de nuevo».
  - Si falla otra sección, solo esa sección cambia por un renglón con el texto del error y «Intentar de nuevo». Es propuesta (el dibujo no lo trae); la comprobación visual lo confirma.
- **Una sección sin nadie no sale.** Así «Para celebrar hoy», «Para seguimiento», cada grupo de seguimiento y «Lo último». «Te esperan» sí sale vacío: «Nada te espera» y «Cuando alguien pida algo, aparece aquí.», salvo en el Inicio de un puesto sin clases ni alumnas (5.3), donde sin tarjetas no se pinta.
- **Sin permiso:** el Inicio lo ve toda cuenta del equipo; cada pieza sale solo si la persona tiene su permiso (sección 9). Una cuenta sin clases ni alumnas ve lo de 5.3, «Un puesto sin clases ni alumnas»; una sin ningún permiso, el Inicio en blanco.
- **«Ver como»:** se ve lo que vería esa persona y nada se guarda: «Ya se enteró» y «Ya lo vi» no escriben (`runEquipoAction`).
- **El celular va más junto** (menos aire entre secciones y cuadros); es la única pantalla así. Su encabezado mide lo mismo que en las demás para que no brinque al cambiar de pantalla.
- **La fecha y la hora** son las del estudio (`America/Cancun`, `studioDate`).

## 4. Los filtros de Alumnas: una sola definición

Una sola función decide en qué filtros está cada alumna y cuántas hay en cada uno: `filtrosDe` (`src/lib/equipo/senas.ts`, del servidor de Alumnas). La usan la lista, su botón, «Para seguimiento» y los números del Inicio; nadie más cuenta por su lado. Todo se cuenta por días del estudio y **solo con alumnas activas**.

| Clave | Nombre | Frase en la hoja | Quién entra |
|---|---|---|---|
| `todas` | Todas | Todo el estudio | Todas las activas. |
| `sin_clases` | Sin clases | Se les acabó el paquete | No tiene ningún paquete que le sirva hoy (ninguno vigente con clases, ni Ilimitado vigente), como lo define hoy el servidor de Alumnas (`saldoResumen`, «nunca» o «terminado»). Entra también quien nunca compró. |
| `vencen_pronto` | Vencen pronto | Les quedan N días o menos | Su último día con clases cae entre hoy y hoy + `venceAvisoDias`. Ese día es el mayor `expiresOn` de sus paquetes con clases o Ilimitado que no han vencido, **empiecen hoy o después** (como `ultimoDia` de la 1c y la app de la alumna): quien ya tiene su siguiente paquete no sale aquí. |
| `sin_venir` | Sin venir | N días o más sin clase | No está en «Sin clases», no está en pausa hoy, no tiene ninguna reserva por venir y, desde su **fecha de referencia**, pasaron `sinVenirDias` días o más. La fecha de referencia es la más reciente de: su última clase (una reserva `reservada` o `tomada` en una clase que ya empezó y no se canceló); el inicio del paquete que usa hoy (el menor `startsOn` que ya llegó, o su inicio real si estuvo en fila); y el último día de su última pausa aceptada. Si ninguno de sus paquetes ha empezado, no entra. Estar en la lista de espera no cuenta como reserva. |
| `solo_muestra` | Solo su muestra | No han comprado paquete | Tiene una reserva `tomada` con su paquete de clase muestra (`booking.packageId` → `student_package.typeId` → `package_type.isTrial`), esa clase fue hace `nuevaDias` días o menos, y no tiene ningún otro paquete, ni vendido ni de cortesía, vigente o no. |
| `en_pausa` | En pausa | Con su paquete en pausa | Una pausa aceptada cubre hoy. |
| `nuevas` | Nuevas | Llegaron hace poco | Su alta (`student.createdAt`, en día del estudio) fue hace `nuevaDias` días o menos, la haya dado de alta ella o el equipo. |

- **Los números de las frases** salen del ajuste: «Les quedan 5 días o menos» dice el valor de `venceAvisoDias`; «30 días o más sin clase», el de `sinVenirDias`.
- **Los filtros no se excluyen:** una alumna puede estar en varios. Por eso «Todas» no es la suma de los demás.
- **Una seña por alumna en la lista**, la primera que le toque en este orden: Solo su muestra, Sin clases, Vencen pronto, Sin venir, En pausa, Nuevas. «Solo su muestra» va antes que «Sin clases» porque quien solo tiene su muestra casi siempre está también sin clases. Cada seña lleva su ícono del dibujo (p5 y p6).
- **Lo que recibe la función.** Hoy `filtrosDe` recibe `(paquetes, hoy, altaDia)`, y eso no alcanza para los filtros nuevos. Pasa a recibir, por alumna, además: su última clase (fecha), si tiene reserva por venir, el último día de su última pausa aceptada, el día de su clase muestra tomada (o ninguno), si tiene otro paquete que no sea muestra, y las reglas (`venceAvisoDias`, `sinVenirDias`, `nuevaDias`). Lo trae **una sola consulta para todas las alumnas**, no una por alumna. `filtrosDe` y la seña siguen siendo funciones puras, probadas sin base.
- **«Nuevas»** cuenta por `student.createdAt` a propósito: una cuenta que no terminó sus datos también es alguien a quien llamar. La base de alumnas es la misma que usa la lista de la 1c; lo que ella deje fuera, queda fuera en todo.
- **La cuenta por filtro** (`cuentasFiltros`) devuelve cuántas hay en cada uno sin traer la lista, para el Inicio. La lista sigue devolviendo sus `cuentas` con la búsqueda aplicada; sin búsqueda, las dos dan lo mismo, y una prueba lo comprueba.
- **Entrar ya filtrada:** `/panel/alumnas?filtro=<clave>`. Una clave que no existe abre «Todas».

**Los ajustes**, en las reglas de reservas (`reglasReservas`), que se guardan juntas: **sin migración**.

| Ajuste | Qué es | Arranca en | Límites | Dónde se cambia |
|---|---|---|---|---|
| `venceAvisoDias` (ya existe) | Cuántos días antes se le avisa que su paquete vence, y desde cuándo sale en «Vencen pronto» | 5 | 1 a 30 | Políticas › Avisos a la alumna, «Avisarle que su paquete vence». Su hoja suma: «También es cuándo sale en Vencen pronto». |
| `sinVenirDias` (nuevo) | Días sin venir para salir en «Sin venir» | 30 | 7 a 180 | Políticas › Para seguimiento, «Sin venir» |
| `nuevaDias` (nuevo) | Días que una alumna cuenta como nueva, y que una clase muestra sigue en «Solo su muestra» | 30 | 1 a 90 | Políticas › Para seguimiento, «Nuevas» |

**Políticas, grupo «Para seguimiento»:** dos renglones con la hoja de número que ya tienen las demás reglas del bloque 3 (p9 y p10), sin dibujo propio. «Sin venir»: «30 días sin clase»; su hoja pregunta «¿Cuántos días sin venir?» y explica «Son las que tienen paquete y no han venido ni reservado.». «Nuevas»: «Las de 30 días o menos»; su hoja pregunta «¿Cuántos días cuenta como nueva?» y explica «También es cuánto tiempo sale una clase muestra sin paquete.». Son propuestas de texto; la comprobación visual las confirma. Con ellos, Políticas pasa de 16 a 18 reglas. Permisos: cambiar, `politicas.editar`; ver, `ajustes.ver`.

**Cómo se ven (D-43, cerrado; p5 y p6):** un botón con el filtro puesto y cuántas tiene, y «Ver todas» al lado cuando hay filtro. En celular abre una hoja «¿A quiénes quieres ver?» con los siete (ícono, nombre, frase y cuántas); en computadora se despliega debajo del botón. Un filtro con 0 lleva el número en gris. Vacío de un filtro: «Nadie por aquí» y «Ahora no hay ninguna alumna en este grupo.» (reemplaza al «Ninguna…» de la parte 1). **Lo construye el plan de Alumnas.**

## 5. El Inicio, pieza por pieza

Dibujo: bloque 4, p1 (celular) y p2 (computadora), con sus controles «Quién la ve», «Te esperan», «A quién celebrar», «A quién dar seguimiento» y «Estado». Servidor: lecturas nuevas en `src/lib/equipo/inicio/` (sección 8).

**El orden:**

| | Celular | Computadora, columna izquierda | Computadora, columna derecha |
|---|---|---|---|
| Gerencia y Recepción | Foto y saludo, Te esperan, Hacer algo, Para celebrar hoy, Las clases que siguen, Para seguimiento, los números | Te esperan, Para celebrar hoy, Las clases de hoy | Hacer algo, Para seguimiento, los números, Lo último |
| Coach | Foto y saludo, Te esperan, Hacer algo, Para celebrar hoy, Tus clases de hoy, su semana | Te esperan, Para celebrar hoy, Tus clases de hoy | Hacer algo, su semana |

**Qué Inicio ve cada quien:** por permiso, no por puesto. Con `clases.ver_todas`, el de Gerencia y Recepción (también Soporte, y una Gerencia que da clases, que además ve su tarjeta de pasar lista). Solo con `clases.ver_propias`, el de la coach. Sin ninguno de los dos, el saludo sin frase y lo que le den sus otros permisos. Si tampoco tiene `alumnas.ver`, es **un puesto sin clases ni alumnas** (definido en 5.3); una cuenta «Sin puesto», que no tiene permisos, ve el Inicio en blanco (parte 1, sección 9, «Los puestos son datos»).

En computadora, la campana va en su renglón, arriba de la foto, como en el resto del panel (D-41, D-42). La foto y el saludo van a todo lo ancho, arriba de las columnas.

### 5.1 Foto y saludo

- **Qué muestra:** la foto del estudio (`img/estudio.webp` en el prototipo; en la app, la foto de portada que ya usa el Inicio de producción) con el saludo y una frase.
  - Saludo: «Buenos días, Ximena.» hasta las 12, «Buenas tardes» hasta las 19, «Buenas noches» después, con el nombre corto de la persona. Arriba, la fecha.
  - Frase en computadora: «Hoy hay 6 clases y van 22 de 30 lugares. Sigue Mary Tere a las 9, llena.» A la coach: «Hoy das 2 clases y van 9 de 10 lugares. Sigue la de las 9, llena.»
  - Frase en celular, más corta: «6 clases · van 22 de 30 lugares».
  - Sin clases hoy: «Hoy no hay clases.» Después de la última clase, la frase va sin «Sigue…». «, llena» solo si la que sigue no tiene lugares. Estos tres casos son propuesta.
- **Quién:** todo el equipo. La coach cuenta solo sus clases.
- **Datos:** `diaParaEquipo` (ya existe): clases del día, lugares tomados (reservas en pie) y cupo, la que sigue y su coach. Las clases canceladas no cuentan en las clases, ni en los lugares, ni en «Sigue…» (tampoco en «lugares tomados hoy», 5.7).
- **Celular:** foto baja, letras al centro. **Computadora:** foto mediana, letras a la izquierda.

### 5.2 Te esperan

- **Qué muestra:** una tarjeta por cosa que pide respuesta, con ícono, qué es, un renglón y su botón. En celular se deslizan de lado, con el ícono, el texto y el botón al centro; en computadora van en lista.
- **Las tarjetas**, cada una solo a quien tiene su permiso:

| Tarjeta | Ejemplo | Botón y a dónde lleva | Quién la ve | Cuándo sale y cuándo se quita | Datos |
|---|---|---|---|---|---|
| Pausa por contestar | «Mariana pide congelar su paquete» · «Del 14 al 21 de diciembre, por viaje» | «Revisar»: contestar una pausa (sección 6) | `pausas.contestar` | Mientras la solicitud está en revisión | `pausasAction` (ya existe) |
| Cambio de perfil de una coach | «Mary Tere propuso un cambio a su perfil» · «Foto y texto nuevos para tu página» | «Revisar»: la revisión que ya existe en producción | `perfil.aprobar` | Mientras está pendiente | `listPendingRequests` (ya existe) |
| Cambios sin publicar | «Hay 3 cambios sin publicar en tu página» · «Estudio, Equipo o Galería» | «Revisar»: la hoja de publicar que ya existe | `web.publicar` | Mientras haya cambios sin publicar; reemplaza al aviso que hoy sale arriba del Inicio | El número de la vista de publicar (`buildPublishView`, o una versión exportada que cuente igual), **no** `pendingChanges`: así no cuenta los cambios de Soporte (regla de 1.2). La nota con candado de quien edita y no publica deja de salir en el Inicio y se queda en sus pantallas (salvo en el Inicio de un puesto sin clases ni alumnas, 5.3, que dice cuántos cambios esperan, sin botón). Esa lectura del número sirve también sin `web.publicar`, y entonces solo da el número |
| No se ha enterado | «Natalia no se ha enterado de la cancelación» · «Clase de las 7 PM · llámale o escríbele» | «Llamarle»: la hoja «no se ha enterado» (sección 6) | `clases.cancelar`, `clases.mover`, `clases.coach` o `reservas.alumnas`, y ver esa clase (`acceso`) | Una por alumna y clase, con su último aviso, cuando ese aviso (`clase_cancelada`, `clase_movida`, `coach_cambiada` o `espera_movida`, este de la lista de espera) quedó en `no_le_llego`; `enviando` y `de_antes` no cuentan. Se quita con «Ya se enteró», si ella abre el aviso en su app (`readAt`) o al llegar el `startsAt` de la clase (el de ahora, ya movida) | `entregaDeAvisos` (ya existe) por cada clase con esos avisos que todavía no empieza; lectura nueva que los junta (sección 8) |
| Pasa lista | «Pasa lista de las 9» · «Vienen 5 alumnas» | «Pasar lista»: la clase abierta en Clases | `lista.pasar`, solo en las clases que da esa persona | Desde que se abre la lista (`listaAbreMinutos` antes del inicio) hasta el fin del día, mientras le falte marcar a alguna | `diaParaEquipo` y la asistencia de cada reserva |
| Su clase cambió (coach) | «Tu clase de las 9 pasó a las 10» · «Mañana, jueves 10» | «Ya lo vi» (neutro: la coach puede ser José): marca leído ahí mismo, sin abrir nada | La coach a la que se le avisó (sección 7) | Si la clase es de hoy o de mañana y el aviso no está leído. Una sola tarjeta por clase, con el último aviso; «Ya lo vi» marca leídos todos los de esa clase. Se quita también al leerlo en la campana o con «Marcar todas como leídas» | Avisos del equipo (`notification`) cuyo `refId` es una clase (`class_session`), sección 7 |

- **Orden:** primero las que tienen clase, por el `startsAt` de su clase (pasa lista, no se ha enterado, su clase cambió); luego pausas, cambios de perfil y cambios sin publicar, del más viejo al más nuevo (`createdAt`).
- **Vacío:** «Nada te espera» y «Cuando alguien pida algo, aparece aquí.».
- **Corrección del dibujo de antes:** «Falta pasar lista de las 8» con la lista ya pasada (LEEME del panel) no puede salir: la tarjeta solo existe mientras falta marcar a alguna.
- **No sale:** «Una transferencia por confirmar» (Caja). Las pausas no se repiten en «Para seguimiento».

### 5.3 Hacer algo

- **Qué muestra:** círculos grandes con el nombre abajo en celular; botones con ícono en computadora.
- **Por permiso, no por puesto** (con los repartos de cada puesto sale lo dibujado):
  - «Reservar» con `reservas.alumnas`: abre reservar por una alumna (parte 1).
  - «Nueva alumna» con `alumnas.alta`: abre el alta (parte 1).
  - El cuarto: «Cancelar clase» con `clases.cancelar` (abre Clases del día para elegir cuál); si no lo tiene, «Vender paquete» con `paquetes.vender` o `paquetes.cortesia` (2026-12-09, como en la parte 1, sección 8; abre vender, parte 1). El dibujo de Recepción dice «Dar paquete»: se cambia a propósito, porque desde la 1c es una venta (parte 1, sección 8).
  - Coach: «Pasar lista» con `lista.pasar` (su clase que sigue en Clases), «Mi semana» con `clases.ver_propias` (Mis clases en su semana) y «Mi perfil» con `perfil.proponer`.
- **«Cobrar» no sale** hasta que exista la Caja (un botón sin destino no se ve, parte 1).
- Un círculo cuyo destino todavía no está construido no sale.
- **Sin datos propios.**

**Un puesto sin clases ni alumnas** (bloque 5, `iniciop`, artifact TYTzfMrd…, versión 1796715215-9296; decisión 13). **Definición, la única** (la usan 3, 5, 5.2 y la sección 9): una cuenta con algún permiso que no tiene `clases.ver_todas`, `clases.ver_propias` ni `alumnas.ver`. No ve clases ni alumnas, así que nunca es Gerencia, Recepción ni Coach con lo de su puesto. El ejemplo es Sofi, del puesto «Redes» (ver Estudio y cambiar Equipo y Galería). En su Inicio:

- **«Hacer algo»** trae los círculos de arriba que le toquen por permiso (por ejemplo, «Mi perfil» con `perfil.proponer`) y, cada uno con su permiso, «Galería» (`galeria.editar`), «Equipo» (`equipo.editar`) y «Estudio» (`estudio.editar` o `estudio.ver`), que abren esas pantallas (parte 1, sección 5). Galería, Equipo y Estudio salen solo en este Inicio: así el de Gerencia, Recepción y Coach no cambia. Sin ningún círculo, «Hacer algo» no sale.
- **«Te esperan»** sale solo si tiene alguna tarjeta (por ejemplo, «Cambio de perfil de una coach» con `perfil.aprobar`); sin tarjetas no se pinta, ni con «Nada te espera».
- **Los renglones de abajo** (en celular, bajo «Hacer algo»; en computadora, en la columna derecha, o a todo lo ancho si no hay «Hacer algo»):
  - «Hay 3 cambios por publicar» · «Los publica Gerencia», sin botón. Sale a quien tiene `estudio.editar`, `equipo.editar` o `galeria.editar` sin `web.publicar`, mientras haya cambios; cuenta igual que la tarjeta de 5.2. **Solo con este renglón** va encima, en celular, el título «Tu página».
  - «Tu panel enseña lo que tu cuenta deja ver» · «Si te falta algo para tu trabajo, pídeselo a Gerencia.». Sale siempre en este Inicio, sin título propio (en celular, va bajo el de «Tu página» si este sale). Se queda con la regla de «Poco texto»: sin él, creería que al panel le faltan partes (el usuario lo ve al revisar). Si es lo único que le sale (por ejemplo, un puesto con solo permisos de Ajustes), su Inicio es el saludo y este renglón.
- **El saludo, sin frase** (5.1). Se quita «Aquí está lo que tu cuenta te deja hacer.», que el dibujo pone bajo el saludo en computadora: con la regla de «Poco texto», repite lo que ya se ve.
- **El Inicio en blanco:** solo para una cuenta **sin ningún permiso**: «Sin puesto», o con todo apagado a mano. En el lugar de todo lo de abajo del saludo, «Por ahora, tu panel está en blanco» y «Tu cuenta todavía no tiene nada prendido. Pídele a Gerencia lo que necesites para tu trabajo.». Su barra: Inicio y Cuenta (parte 1, sección 4).
- **Datos:** el número de «Cambios sin publicar» (5.2), con la misma lectura, que aquí corre sin `web.publicar`; lo demás, de sus permisos.

### 5.4 Para celebrar hoy

- **Qué muestra:** el título «Para celebrar hoy · N» y una tira de círculos con la inicial (o la foto) de la alumna, su seña y dos renglones: quién y cuándo («A las 9» o «No viene hoy»). En celular la tira se desliza de lado; en computadora va en la columna izquierda. Al tocar a una se abre su hoja (sección 6).
- **Quién entra y su seña** (una sola por alumna; si le tocan varias, la primera en este orden):
  1. **Cumpleaños:** su fecha de nacimiento (`student.birthDate`) cae hoy, por día y mes. Quien nació un 29 de febrero se celebra el 28 en los años que no son bisiestos. Entran todas las activas que cumplen hoy, vengan o no.
  2. **Meta:** la clase de hoy hace un número que está en `metas` (las de Tu camino, sin contar el 1). El número es cuántas clases tomadas tiene antes de esa clase, más uno.
  3. **Primera clase:** la clase de hoy es su número 1. Sale aunque las dueñas quiten el 1 de `metas`.
- «Viene hoy» es tener una reserva en pie (reservada o tomada) en una clase de hoy que no se canceló. Si tiene dos clases hoy, cuenta la primera que dé una seña.
- **El número de una clase de hoy** es: sus reservas `tomada` en clases que empiezan antes que esa, más sus reservas en pie de hoy que empiezan antes que esa, más uno. Así la segunda clase del día cuenta bien aunque la primera siga `reservada` hasta que se cierre, y la propia clase no se cuenta dos veces cuando ya está `tomada`. Se calcula con una consulta para todas las alumnas de hoy, con el mismo criterio que Tu camino (solo `tomada` en lo pasado).
- **Orden:** las que vienen, por la hora de su clase; al final, las que no vienen, por nombre.
- **Quién:**
  - Gerencia y Recepción: todas. Con `clases.ver_todas`.
  - Coach: solo las que vienen a sus clases de hoy (con `clases.ver_propias`), sin teléfonos. No ve a quien cumple y no viene.
- **Sin nadie:** la sección no sale.
- **Datos:** lectura nueva (sección 8). La cuenta de clases es la de Tu camino (`loadTomadas`, solo reservas con estado `tomada`); las metas, `metas` de las reglas (arranque `[1, 10, 25, 50, 75, 100]`, ya en Políticas › Tu camino).
- **Dibujo:** p1 y p2 (control «A quién celebrar»), y la hoja en p3 y p4.

### 5.5 Las clases que siguen, Las clases de hoy

- **Qué muestra:**
  - En celular, «Las clases que siguen»: las de hoy que todavía no terminan, en tarjetas como en Clases, con «Ver todo el día».
  - En computadora, «Las clases de hoy»: todas las de hoy, con «Ver la semana».
  - A la coach, «Tus clases de hoy», solo las suyas.
- **Quién:** `clases.ver_todas` o `clases.ver_propias`.
- **Vacío:** «Hoy no hay clases.» (propuesta). Si ya terminaron todas, en celular: «Ya terminaron las clases de hoy.» (propuesta).
- **Datos:** `diaParaEquipo` (ya existe). Al tocar una, se abre en Clases.

### 5.6 Para seguimiento

- **Qué muestra:** tres números juntos que se tocan, cada uno con la cuenta de su filtro (sección 4):

| Número | Texto | Lleva a |
|---|---|---|
| Vencen pronto | «paquete por vencer» / «paquetes por vencer» | `/panel/alumnas?filtro=vencen_pronto` |
| Sin venir | «sin venir 30 días» (el número del ajuste) | `/panel/alumnas?filtro=sin_venir` |
| Solo su muestra | «muestra sin paquete» / «muestras sin paquete» | `/panel/alumnas?filtro=solo_muestra` |

- Cuenta alumnas, no paquetes: una alumna cuenta una vez.
- **Quién:** `alumnas.ver` (Gerencia y Recepción). La coach no lo ve.
- **Sin nadie:** un grupo en 0 no sale; si los tres están en 0, la sección no sale.
- **Datos:** `cuentasFiltros` (sección 4).
- **Celular:** después de las clases. **Computadora:** a la derecha, bajo «Hacer algo».

### 5.7 Los números

- **Título:** «Cómo va el estudio», para Gerencia y Recepción. El dibujo de Recepción («La caja de hoy») espera a la Caja.
- **Qué muestra:** tres números juntos, sin líneas, que se tocan; al presionarlos, su cuadro se pone gris:

| Número | Texto | Lleva a | Permiso |
|---|---|---|---|
| «22 de 30» | «lugares tomados hoy» | Clases, el día de hoy | `clases.ver_todas` |
| «9» | «paquetes por vencer» (la misma cuenta que «Vencen pronto») | `/panel/alumnas?filtro=vencen_pronto` | `alumnas.ver` |
| «14» | «alumnas nuevas» (la misma cuenta que «Nuevas») | `/panel/alumnas?filtro=nuevas` | `alumnas.ver` |

- Un número sin su permiso no sale. Un número en 0 sí sale (lleva a la lista vacía).
- El número repetido se queda (`ELECCIONES-P4.md`): «paquetes por vencer» sale aquí y en «Para seguimiento», con la misma cuenta.
- **La coach no ve números.**
- **Datos:** `diaParaEquipo` y `cuentasFiltros`.

### 5.8 Lo último (computadora)

- **Qué muestra:** los cuatro más recientes, con quién, qué y hace cuánto («hace 5 min», «hace 1 h», o la hora si fue antes de hoy):
  - Lo que hizo el equipo: la bitácora (`audit_log`), como el «Actividad» de producción. Ejemplo: «Dani le dio 12 clases a Paula».
  - Lo que hizo la alumna desde su app: reservó o canceló («Sofía reservó la clase de las 9:00 AM», «Regina canceló a tiempo la de las 6:00 PM»). `booking` no guarda quién lo hizo; lo dicen sus movimientos de clases (`credit_movement.actor_kind`, que escriben reservar, cancelar, cambiar, cancelar una clase y las pausas): **reservó** si el primer movimiento de la reserva lo hizo ella, y **canceló** si su movimiento de cancelación (`cancelacion` o `cancelacion_tarde`) lo hizo ella; además, la clase no está cancelada. Así no salen como suyas las que hizo el equipo o Soporte por ella, las que canceló el estudio al cancelar una clase o cerrar un día, las de una pausa aceptada ni las de un cambio de clase (cambio del 2026-12-07, tras la revisión del plan: la regla de antes, «sin renglón en la bitácora», enseñaba como suyas las de un cambio hecho por el equipo y las de una pausa).
  - Las frases de la bitácora con su sujeto, como «Actividad» (`activityText`): «Dani canceló…», «Gaby pidió…», «La página quedó publicada».
  - Como hoy hace «Actividad» (`groupActivity`): fuera las entradas de «Ver como» y juntas las repetidas.
  - Las listas pasadas: un renglón por clase, a la hora de su última marca («José pasó lista de las 8»). Pasar lista no va a la bitácora (decisión del servidor del panel); este renglón sale de la asistencia.
- **Quién:** Gerencia y Recepción; cada renglón solo a quien puede ver esa parte. El plan arma la tabla de cada `entity` de la bitácora con su permiso, de esta regla:
  - Lo de clases y listas: `clases.ver_todas`.
  - Lo de alumnas y paquetes: `alumnas.ver`.
  - Lo de la página (Estudio, Equipo, Galería, perfiles, publicar) y lo de cuentas: `cuentas.gestionar`, el permiso que hoy pide «Actividad» en producción. Así Recepción no ve lo de la página, como hoy.
  - Lo que hace Soporte no sale (regla de 1.2).
- La coach no lo ve.
- **Sin nada:** no sale.
- **Celular:** no sale.
- **Datos:** lectura nueva que junta `audit_log`, las reservas (`booking.createdAt` y `cancelledAt`) y la asistencia (`attendanceAt`), por hora (sección 8).

### 5.9 La semana de la coach

- **Qué muestra:** su semana de calendario, **de lunes a domingo**, con los días que ya pasaron y HOY marcado, como el dibujo (p1 y p2 con «Quién la ve: Coach»; `fuente/libre-d.js`, `semanaCoach`): «Tu semana · N clases», siete píldoras con el número de clases de cada día y la frase «Das clase el lunes en la mañana y …» (mañana, antes de las 14:00). Sin las canceladas. Decidido por el usuario el 2026-12-07, tras la revisión del plan (antes decía «los próximos siete días», que no era el dibujo ni la semana de calendario de la 2b). La «Leer la semana» de la 2b va de lunes a sábado (spec parte 1); esta suma el domingo.
- **Quién:** `clases.ver_propias`.
- **Vacío:** «No tienes clases esta semana.» (propuesta).
- **Datos:** una sola consulta propia, solo sus clases, sin esperar a la **2b**. Si la 2b ya está unida y su lectura de la semana da lo mismo con el domingo incluido, se usa la suya.

### 5.10 Lo que se va del Inicio de producción

| Hoy en producción | Pasa a |
|---|---|
| Portada | Foto y saludo (5.1) |
| «Por revisar» (cambios de perfil) | Tarjeta de «Te esperan» (5.2) |
| Aviso de cambios sin publicar | Tarjeta de «Te esperan» (5.2) |
| Tarjetas de Estudio, Equipo y Galería | Ajustes › «Tu página» (parte 1, sección 5) |
| Atajos | «Hacer algo» (5.3) |
| Actividad | «Lo último» (5.8) |
| Mi perfil en el Inicio de la coach (con el estado de su cambio) | «Mi perfil» en «Hacer algo» y en la barra (parte 1, sección 4); el estado de su cambio se ve en la pantalla Mi perfil, sin tarjeta en el Inicio |

## 6. Lo que se abre desde el Inicio

Todas con la hoja de D-33 (hoja que sube en celular, cuadro al centro en computadora) y lo que va dentro en blanco (D-44).

**Una alumna, para celebrar** (bloque 4, p3 y p4, con el control «A quién tocaste»)

| Caso | Título | Dentro | Renglón de abajo | Botones |
|---|---|---|---|---|
| Primera clase | «Primera clase de Sofía» | El boleto de su clase: «Hoy · 9:00 · con Mary Tere» (a la coach, «Tu clase») | «Recíbela y enséñale el reformer.» | «Abrir su clase» y «Cerrar» |
| Meta | «Clase 25 de Sofía» | El boleto | «Es una meta de Tu camino: felicítala.» | «Abrir su clase» y «Cerrar» |
| Cumple y viene | «Cumpleaños de Sofía» | El boleto | «Felicítala cuando llegue.» | «Abrir su clase» y «Cerrar» |
| Cumple y no viene | «Cumpleaños de Sofía» | Su teléfono, con «Llamarle a Sofía» (`tel:`) y «Escribirle a Sofía por WhatsApp» (`https://wa.me/<número en dígitos, con lada>`) | «Hoy no tiene clase: felicítala por mensaje.» | «Abrir su ficha» y «Cerrar» |

- «Abrir su clase» abre esa clase en Clases.
- «Abrir su ficha» pide `alumnas.ver`; sin él no sale.
- **El caso «no viene» solo sale con `alumnas.ver`**: sin él no hay teléfono ni ficha que enseñar, así que quien solo ve clases no ve en «Para celebrar hoy» a quien cumple y no viene.
- El teléfono pide `alumnas.ver`. El enlace de WhatsApp se arma con `digitosDeTelefono` (el celular se guarda con lada, D-38); si no se puede armar, solo queda llamar. Si no tiene celular, el renglón dice «No tenemos su celular» y quedan «Abrir su ficha» y «Cerrar».
- La coach no ve el caso «no viene» ni teléfonos.
- **Datos:** los de 5.4.

**No se ha enterado** (sin página propia: se arma con piezas ya dibujadas)

- **Forma:** la hoja D-33, con el ícono de teléfono y el título «Natalia no se ha enterado». Dentro:
  - El boleto en blanco de su clase, con lo que pasó: «Se canceló · Hoy · 7:00 PM · con Mary Tere», o «Pasó de las 7 a las 8» si se movió.
  - Su teléfono, con llamar y WhatsApp, como en la hoja de cumpleaños (p3 y p4, caso «no viene»).
  - El renglón «No le llegó el aviso por correo ni a su app.».
- **Botones:** «Ya se enteró» (principal) y «Cerrar».
- **«Ya se enteró»:**
  - Escribe en la bitácora «Dani le avisó a Natalia de la clase cancelada de las 7» y la tarjeta se quita para todo el equipo. **Dónde queda guardado:** solo en la bitácora (`audit_log`, acción `aviso.enterada`, `entity` `student_notification`, `entityId` el aviso). La lectura de «Te esperan» deja fuera los avisos que ya tienen ese renglón. **Nunca toca `readAt` del aviso de la alumna**: así su bandeja no cambia y «si ella lo abre» sigue funcionando.
  - Antes de escribir comprueba, en la misma transacción: que el aviso es de un tipo de clase, que sigue en `no_le_llego`, que la persona ve esa clase y que no tiene ya su renglón (si dos personas lo tocan a la vez, queda uno).
  - Sale «Listo» sin «Deshacer».
  - Si alguien ya la había quitado, no pasa nada y la tarjeta se va igual.
- **Quién:** los permisos de su tarjeta (5.2).
- **Comprobación visual:** contra p3 y p4, caso «Cumpleaños y no viene», y el boleto de p9 y p10 (cancelar una clase).

**Contestar una pausa** (bloque 1, p15 y p16; tarjeta del cambio en blanco en p21 y p22)

- **Qué muestra:** de qué día a qué día, lo que escribió ella y, en números, qué cambia. Botones «Aceptar la pausa» y «No se puede», con la nota para la alumna.
- **Quién:** `pausas.contestar`.
- **Servidor:** `pausasAction` y `contestarPausaAction` (ya existen). Al contestar, «Listo» con el texto del dibujo y la tarjeta se va de «Te esperan».

**Cambios de perfil y publicar:** abren lo que ya existe en producción, sin cambios aquí. Su ropa nueva es de la 3a.

**«Ya lo vi»** (tarjeta de la coach): no abre nada. Marca el aviso leído, la tarjeta se va con el «Listo» de siempre y el número de la campana baja.

## 7. Avisarle a la coach

Caso 11 de los casos de Fable del servidor del panel, decidido aquí.

- **Cuándo:** en el mismo cambio, dentro de su transacción:
  - Gerencia cancela una clase o cierra un día: «Se canceló tu clase de las 9 del jueves 10.» En un cierre, un aviso por clase.
  - Mueve una clase: «Tu clase de las 9 del jueves 10 pasó a las 10.»
  - Cambia la coach: a la de antes, «Ya no das la clase de las 9 del jueves 10: la da Ross.»; a la nueva, «Te toca la clase de las 9 del jueves 10.».
- **A quién:** a la coach de esa clase si tiene cuenta en el panel (su ficha del equipo ligada a una cuenta). Si no tiene cuenta, no se avisa a nadie. No se le avisa a quien hizo el cambio (Gerencia que mueve su propia clase).
- **Dónde:**
  - En la campana, siempre.
  - En su «Te esperan», si la clase (su fecha de antes) es de hoy o de mañana y no lo ha leído (5.2).
- **También al abrir y volver a abrir** (servicios de la 2b): «Abrir una clase» con su coach le avisa «Te toca una clase nueva: el jueves 10 a las 9»; volver a abrir un día le avisa a la coach de cada clase que vuelve («Se volvió a abrir tu clase de las 9 del jueves 10»). La 2b llama a la misma función de aviso.
- **Dónde se pone:** en los servicios (`cancelClassInTx`, `closeDay`, `moveClass`, `changeClassCoach`), no en `src/lib/equipo/clases.ts`, para que avise cualquier camino que cancele o mueva (también el horario de siempre de la 2b).
- **Lleva a:** la clase en Clases (si se canceló, la clase cancelada). «Ya no das la clase» lleva a Mis clases en ese día, porque esa clase ya no es suya y no la puede abrir.
- **Datos:** la tabla de avisos del equipo (`notification`: quién, frase, destino, `refId` con la clase, leído). Sin migración.
- **Qué no cambia:** los avisos a las alumnas siguen como están.

## 8. El servidor

**Sin migración.** Todo sale de lo que ya hay: las reglas, `student.birthDate`, `booking` (estado, asistencia y fechas), `student_package`, `package_type.isTrial`, `freeze_request`, `notification`, `audit_log` y `student_notification` (con su leído y el resultado de cada canal).

**Lo que cambia en lo que ya existe:**

| Dónde | Cambio |
|---|---|
| `src/lib/booking/rules.ts` | Dos reglas nuevas: `sinVenirDias` (30; 7 a 180) y `nuevaDias` (30; 1 a 90), con su valor de arranque para las reglas ya guardadas. |
| `src/lib/equipo/senas.ts` (1c) | Los filtros `sin_venir` y `solo_muestra`; los días desde las reglas (`venceAvisoDias`, `sinVenirDias`, `nuevaDias`) en lugar de `VENCE_PRONTO_DIAS` y `NUEVA_DIAS`; el orden de las señas; `cuentasFiltros`. |
| `src/lib/equipo/alumnas.ts` (1c) | La lista acepta los siete filtros y devuelve las siete cuentas. |
| Los servicios de cancelar, cerrar un día, mover y cambiar la coach | El aviso a la coach (sección 7), en su transacción. |

**Lecturas nuevas**, en `src/lib/equipo/inicio/`. Cada una lee la base, recibe la persona (`Equipo`) y `now`, solo devuelve lo que esa persona puede ver y tiene sus pruebas con fechas fijas. Lo que decide (filtros, señas, el número de una clase, el orden de las tarjetas) va en funciones puras aparte, probadas sin base. No llaman acciones ni piden la sesión: usan las funciones de `lib` (por ejemplo `listarPausas` en lugar de `pausasAction`) adaptadas a `Equipo`:

| Lectura | Devuelve |
|---|---|
| Saludo | Nombre corto, fecha, momento del día, clases, lugares, la que sigue (5.1) |
| Te esperan | Las tarjetas de 5.2, ya en orden |
| Para celebrar hoy | Las alumnas, su seña, su clase de hoy (o ninguna) y, si se puede, su teléfono (5.4) |
| Seguimiento y números | `cuentasFiltros` y los lugares de hoy (5.6 y 5.7) |
| Lo último | Los cuatro renglones de 5.8 |
| Semana de la coach | Sus clases de lunes a domingo, por día y por turno, con una consulta propia (5.9) |
| No se ha enterado (una) | La alumna, su clase, lo que pasó y su teléfono, para la hoja (sección 6) |

**Acciones nuevas**, en `src/app/panel/inicio/actions.ts`, con `runEquipoAction` (en «Ver como» no escriben):

| Acción | Qué hace | Permiso |
|---|---|---|
| `yaSeEnteroAction({ avisoId })` | Escribe en la bitácora (acción `aviso.enterada`, sobre el aviso de la alumna) y quita la tarjeta para todos. Si ya estaba quitada, no hace nada. | `clases.cancelar`, `clases.mover`, `clases.coach` o `reservas.alumnas` |
| `enteradaAction({ avisoId })` | Marca leído un aviso propio del equipo. | Ninguno: cada quien solo los suyos |

Las lecturas se llaman desde la página del Inicio (componente de servidor); el «Intentar de nuevo» de cada sección vuelve a pedir la suya.

## 9. Permisos

**Ninguno nuevo.** Comprobado contra la memoria `luma-permisos` (los 12 del panel, los 9 de Alumnas de la 1c y los de producción):

| Pieza | Permiso |
|---|---|
| El Inicio | Toda cuenta del equipo |
| Saludo, clases de hoy, «lugares tomados hoy» | `clases.ver_todas` (todas) o `clases.ver_propias` (las suyas) |
| Te esperan | El de cada tarjeta (5.2) |
| Hacer algo | El de cada círculo (5.3); además, solo en un puesto sin clases ni alumnas (definido en 5.3), `galeria.editar`, `equipo.editar` y `estudio.editar` o `estudio.ver` |
| «Hay N cambios por publicar», sin botón, y «Tu panel enseña…» (5.3) | Solo en un puesto sin clases ni alumnas (definido en 5.3). El primero, con `estudio.editar`, `equipo.editar` o `galeria.editar`, sin `web.publicar`; el segundo, siempre en ese Inicio |
| Para celebrar hoy | `clases.ver_todas` (todas) o `clases.ver_propias` (las de sus clases) |
| Teléfono y «Abrir su ficha» en celebrar | `alumnas.ver` (quien ya ve teléfonos) |
| Para seguimiento, «paquetes por vencer», «alumnas nuevas» | `alumnas.ver` |
| Lo último | El de cada renglón (5.8) |
| Semana de la coach | `clases.ver_propias` |
| «Ya se enteró» | `clases.cancelar`, `clases.mover`, `clases.coach` o `reservas.alumnas` |
| Políticas › Para seguimiento | `politicas.editar`; ver, `ajustes.ver` |

## 10. Lo que cambia en la parte 1 y en la spec 2A

**Parte 1** (misma rama):

- **Sección 6.2, Clases:** las direcciones que usa el Inicio quedan fijas como contrato (decisión del usuario, 2026-12-07): `/panel/clases?dia=AAAA-MM-DD&clase=<id>` y `/panel/clases?dia=AAAA-MM-DD`. Se guardan en los avisos de la campana de la coach (sección 7), así que cambiarlas después pediría migrar datos.

- **Sección 7, la lista de Alumnas:** los filtros son los siete de la sección 4 de esta spec, en un botón (D-43), y el vacío de un filtro es «Nadie por aquí». La sección 7 remite aquí.
- **Sección 9, Políticas:** suma el grupo «Para seguimiento» (dos reglas, 18 en total) y la línea en «Avisarle que su paquete vence».
- **D-44 (las tarjetas dentro de una ventana en blanco)** ya la toman las pantallas de la parte 1 desde `ELECCIONES-P4.md`; esta spec no lo repite.

**Spec 2A:**

- **Sección 11:** suma el bloque «Salieron del panel, parte 2 (Inicio)» con las dudas de la sección 12 de esta spec.
- Nada cambia en lo que ve la alumna: su fecha de nacimiento ya la pide el alta y Mis datos, y Tu camino cuenta igual.

## 11. Dibujo

**Todo lo del Inicio está dibujado** (bloque 4, p1 a p4; bloque 1, p15 y p16; el de un puesto sin clases ni alumnas, bloque 5, `iniciop`, sumado el 2026-12-08). Lo que la spec decide sin dibujo:

- La hoja «no se ha enterado», con piezas ya dibujadas (sección 6).
- Los dos renglones de Políticas › Para seguimiento, con la hoja de número del bloque 3.
- Los textos marcados como propuesta: los de 5.1, el error por sección, el vacío de las clases y de la semana de la coach, y los dos renglones de Políticas.
- Las tarjetas de «Te esperan» que el dibujo no trae (cambios sin publicar, su clase cambió), con la forma de las tarjetas ya dibujadas.
- Los números sin dinero: el mismo cuadro de los números dibujados, con tres en lugar de cuatro.

No se suma nada a la lista de la 3a.

## 12. Dudas para las dueñas

Van a la sección 11 de la spec 2A, con lo que hace el código mientras no respondan:

- **Metas que se celebran en el Inicio:** ¿cuáles? (mientras: las de Tu camino, 10, 25, 50, 75 y 100, más la primera clase; se cambian en Políticas › Tu camino).
- **Sin venir:** ¿cuántos días sin venir cuentan? (mientras: 30, solo de las que tienen paquete, sin reserva y sin pausa; se cambia en Políticas › Para seguimiento).
- **Felicitar por WhatsApp:** ¿desde el teléfono del estudio o desde el de cada quien? (mientras: el botón abre WhatsApp en el aparato de quien lo toca).
- **«Ya se enteró»:** ¿debe pedir cómo se le avisó (llamada o WhatsApp)? (mientras: no lo pide; queda en la bitácora quién la quitó y cuándo).
- **Cumpleaños a la vista del equipo:** el Inicio enseña quién cumple hoy, sin edad ni año. ¿Les parece bien, o hay que decirlo en el aviso de privacidad? (mientras: se enseña así).

## 13. Lecturas de esta spec

1. **«3c».** Siempre «ola 3c» o «Caja (paquete 3c)».
2. **«Le sirve».** Un paquete vigente (de `startsOn` a `expiresOn`, que una pausa aceptada recorre) con clases o Ilimitado, como lo define el servidor de Alumnas.
3. **«Reserva por venir».** Una reserva en pie (`reservada`) en una clase que todavía no empieza.
4. **«Viene hoy».** Una reserva `reservada` o `tomada` en una clase de hoy no cancelada.
5. **La cuenta de clases de una meta** es la de Tu camino: solo `tomada`. Una falta no cuenta.
6. **«Hoy»** es el día del estudio (`studioDate`). Un cumpleaños, un filtro o un «Lo último» de antes de medianoche cambia a medianoche de Cancún.
7. **Las páginas** se cuentan en el orden de `grupos` de `fuente\p4-linea-conf.js`; si el artifact vivo numera distinto, manda el nombre de la página.
8. **Reglas que puso Claude** al escribir. No vienen de un dibujo ni de una respuesta del usuario; el plan las sigue y la revisión las puede cambiar con el OK del usuario:
   - El orden de las tarjetas de «Te esperan».
   - Que «no se ha enterado» se quite al llegar la hora de inicio de la clase.
   - Los límites de `sinVenirDias` (7 a 180) y `nuevaDias` (1 a 90).
   - Que la primera clase se celebre aunque se quite el 1 de `metas`.
   - Las horas de «Buenos días», «Buenas tardes» y «Buenas noches».
   - Que el aviso a la coach no le llegue a quien hizo el cambio.
   - Los cuatro renglones de «Lo último» y cómo se juntan.
   - En «Sin venir», que cuente desde el fin de su última pausa y que la lista de espera no sea reserva.
   - Que abrir una clase y volver a abrir un día también le avisen a la coach.
   - Que «Nuevas» cuente por `createdAt`, también las cuentas que no terminaron sus datos.
   - Del Inicio de un puesto sin clases ni alumnas (5.3, 2026-12-08): su definición por permisos; que «Te esperan» sin tarjetas no se pinte ahí; el Inicio en blanco solo sin ningún permiso, y con permisos que no dan nada en el Inicio, solo «Tu panel enseña…»; el título «Tu página» solo con «Hay N cambios por publicar». Las que resolvió la sesión están también en la lectura 8 de la parte 1.

## Fuentes

- `HOJA-DE-RUTA.md`, «Olas para terminar el 2»; `RUTA-EJECUCION-2.md`.
- `docs/superpowers/specs/2026-12-07-panel-reservas-parte-1-design.md` (secciones 2, 3, 4, 7, 9 y 12).
- `research\diseno-ui-ux\panel-reservas-2026-12-05\`: `ELECCIONES-P4.md`, `ELECCION-LINEA.md` («Inicio»), `LEEME.md` (bloque 4), `fuente\p4-linea*.js`, `fuente\p4-linea.css`, `fuente\p1-linea*.js` (contestar una pausa y «no se ha enterado»).
- `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, §18.
- `DESIGN_DECISIONS.md`, D-41 a D-44; `DESIGN_RULES.md` §6 y §11.
- En el código: `src/app/panel/page.tsx` (Inicio de producción), `src/lib/alumna/camino.ts` (Tu camino), `src/lib/booking/rules.ts` (`metas`, `venceAvisoDias`, `listaAbreMinutos`), `src/lib/equipo/entrega.ts` (a quién no le llegó), `src/app/panel/pausas/actions.ts`; y en la rama `reservas-panel-alumnas`, `src/lib/equipo/senas.ts` y `alumnas.ts`.

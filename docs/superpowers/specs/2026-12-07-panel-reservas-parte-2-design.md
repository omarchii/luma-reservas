# Panel de reservas, parte 2: el Inicio

Fecha: 2026-12-07. Estado: diseño aprobado por el usuario en tres partes, en la sesión de la ola 3c («Olas para terminar el 2», `HOJA-DE-RUTA.md`), primera mitad. Corregida el 2026-12-11 con lo que decidió el usuario al ver el Inicio construido y con su dibujo aprobado (bloque 9, sección 11); puesta al día el mismo día, en la noche, con la versión que se programa del bloque 9 (vuelta 5), la regla nueva de la ✕ y lo que decidió al revisar las correcciones del Inicio (`research\revisiones\inicio-j2-correcciones.md`). Es la parte 2 de la spec del panel del equipo; la parte 1 (`2026-12-07-panel-reservas-parte-1-design.md`) trae el armazón, Clases, Alumnas y Ajustes, y esta sigue su forma.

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

- **El bloque 9 (Inicio, lo que faltaba):** artifact Gfp9oARbbazZWKQ9PWuBKF; se programa la versión `1797020225-8628` (vuelta 5), que es la vuelta 4 (`1797018876-5bd2`) aprobada por el usuario el 2026-12-11 más el acomodo que pidió al aprobarla; `ELECCIONES-P9.md`, «APROBACIÓN FINAL» y «Vuelta 5». Dibuja lo que el Inicio programó sin dibujo (sección 11) y manda sobre el bloque 4 donde no coinciden.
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
| 13 | (2026-12-08, al sumar «Agregar un puesto» a la parte 1; su decisión 16) El Inicio de alguien de un puesto nuevo (dibujo `iniciop`) | **Se suma el dibujo**, con la regla de «Poco texto»: en «Hacer algo», Galería, Equipo y Estudio (este, solo con `estudio.ver`: 2026-12-13, la página lo pide) cuando no sale ningún otro círculo; «Hay N cambios por publicar · Los publica Gerencia», sin botón; «Tu panel enseña lo que tu cuenta deja ver…»; y el Inicio en blanco, solo para una cuenta sin ningún permiso (5.3, «Un puesto sin clases ni alumnas»; corregido con la revisión aparte del 2026-12-08). |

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
  - Si falla otra sección, solo esa sección cambia por un renglón: ícono de aviso, «Esta parte no cargó.» en tierra y la liga «Intentar de nuevo» en carbón. Sin más texto (bloque 9, aprobado por el usuario el 2026-12-11).
  - Un error dentro de una tarjeta (por ejemplo, «Ya lo vi» que no se guardó) va corto en celular: «No se guardó. Intenta de nuevo.», y el botón se queda (bloque 9).
- **Una sección sin nadie no sale.** Así «Para celebrar hoy», «Para seguimiento», cada grupo de seguimiento y «Lo último». «Te esperan» sí sale vacío: «Nada te espera» y «Cuando alguien pida algo, aparece aquí.», salvo en el Inicio de un puesto sin clases ni alumnas (5.3), donde sin tarjetas no se pinta.
- **Sin permiso:** el Inicio lo ve toda cuenta del equipo; cada pieza sale solo si la persona tiene su permiso (sección 9). Una cuenta sin clases ni alumnas ve lo de 5.3, «Un puesto sin clases ni alumnas»; una sin ningún permiso, el Inicio en blanco. (El Inicio en blanco ya no existe desde el 2026-12-13, decisión del usuario: ver abajo.)
- **«Ver como»:** se ve lo que vería esa persona y nada se guarda: «Ya se enteró» y «Ya lo vi» no escriben (`runEquipoAction`).
- **El celular va más junto** (menos aire entre secciones y cuadros); es la única pantalla así. Su encabezado mide lo mismo que en las demás para que no brinque al cambiar de pantalla.
- **En tableta** (de 600 a 1023 px), el Inicio sigue el orden del celular y las tarjetas de las clases van de dos en dos. Sus hojas llevan lo mismo que en computadora (bloque 9, aprobado por el usuario el 2026-12-11).
  - **Todo al centro** (bloque 9, vuelta 4, aprobada): la columna va de orilla a orilla con 24 px a cada lado y cada pieza deja lo mismo a su izquierda que a su derecha. Los títulos de sección van al centro, solos en su renglón (en celular siguen a la izquierda). Las tarjetas de «Te esperan» se reparten el ancho (caben 3 a 600, 4 a 768 y 5 a 1023); «Para celebrar hoy» va al centro (caben 5, 7 y 9). Si hay más de las que caben, la tira empieza en el margen izquierdo y se desliza de lado, como en celular.
  - Las medidas están en `ELECCIONES-P9.md`, «Lo que el dibujo cambia frente a lo construido», renglón «Tableta: el Inicio, todo al centro».
- **Ligas sin raya** en reposo, en todos los anchos; en celular y tableta, con la letra de las ligas de D-61; en computadora la raya sale solo al pasar el ratón. También en «Para seguimiento» y en los letreros de los números (confirmado por el usuario, 2026-12-11; D-61).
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

| | Celular y tableta | Computadora, columna izquierda | Computadora, columna derecha |
|---|---|---|---|
| Gerencia y Recepción | Foto y saludo, Hacer algo, Te esperan, Para celebrar hoy, Las clases que siguen, Para seguimiento, los números | Te esperan, Para celebrar hoy, Las clases de hoy | Hacer algo, Para seguimiento, los números, Lo último |
| Coach | Foto y saludo, Hacer algo, Te esperan, Para celebrar hoy, Tus clases de hoy, su semana | Te esperan, Para celebrar hoy, Tus clases de hoy | Hacer algo, su semana |

- **«Hacer algo» va arriba de «Te esperan»** en celular y tableta, con los tres puestos (decidido por el usuario al aprobar el bloque 9, 2026-12-11; dibujado en la vuelta 5). La coach también lleva «Hacer algo», con sus tres atajos.
- **El orden se pone en el documento**, no solo a la vista (sin `order` ni renglones al revés): el lector de pantalla y el tabulador van en el mismo orden que lo que se ve.
- **En computadora no cambia:** «Te esperan» abre la columna izquierda y «Hacer algo» sigue arriba de la derecha. Cuando la computadora queda en una sola columna (a 1024 con el menú abierto y «Más grande»), «Hacer algo» va antes que «Te esperan», como en celular (decidido por la sesión del Inicio; se le enseña al usuario en las fotos finales, sección 12).

**Qué Inicio ve cada quien:** por permiso, no por puesto. Con `clases.ver_todas`, el de Gerencia y Recepción (también Soporte, y una Gerencia que da clases, que además ve su tarjeta de pasar lista). Solo con `clases.ver_propias`, el de la coach. Sin ninguno de los dos, el saludo sin frase y lo que le den sus otros permisos. Si tampoco tiene `alumnas.ver`, es **un puesto sin clases ni alumnas** (definido en 5.3); una cuenta «Sin puesto», que no tiene permisos, ve el Inicio en blanco (parte 1, sección 9, «Los puestos son datos»).

En computadora, la campana va en su renglón, arriba de la foto, como en el resto del panel (D-41, D-42). La foto y el saludo van a todo lo ancho, arriba de las columnas.

### 5.1 Foto y saludo

- **Qué muestra:** la foto del estudio (`img/estudio.webp` en el prototipo; en la app, la foto de portada que ya usa el Inicio de producción) con el saludo y una frase.
  - Saludo: «Buenos días, Ximena.» hasta las 12, «Buenas tardes» hasta las 19, «Buenas noches» después, con el nombre corto de la persona. Arriba, la fecha.
  - Frase en computadora: «Hoy hay 6 clases y van 22 de 30 lugares. Sigue Mary Tere a las 9, llena.» A la coach: «Hoy das 2 clases y van 9 de 10 lugares. Sigue la de las 9, llena.»
  - Frase en celular, más corta: «6 clases · van 22 de 30 lugares».
  - Sin clases hoy: «Hoy no hay clases.» A la coach que hoy no da clase: «Hoy no das clases.» (decidido por el usuario, 2026-12-11).
  - Día cerrado: «Hoy el estudio está cerrado.», con candado (bloque 9, aprobado por el usuario, 2026-12-11).
  - Después de la última clase, la frase va sin «Sigue…»; de noche, «Buenas noches» y sin «Sigue…» (bloque 9). «, llena» solo si la que sigue no tiene lugares.
- **La sombra suave** detrás de las letras del saludo se queda, aunque el dibujo del bloque 4 no la trae (decidido por el usuario, 2026-12-11).
- **Quién:** todo el equipo. La coach cuenta solo sus clases.
- **Datos:** `diaParaEquipo` (ya existe): clases del día, lugares tomados (reservas en pie) y cupo, la que sigue y su coach. Las clases canceladas no cuentan en las clases, ni en los lugares, ni en «Sigue…» (tampoco en «lugares tomados hoy», 5.7).
- **Celular:** foto baja, letras al centro. **Computadora:** foto mediana, letras a la izquierda.

### 5.2 Te esperan

- **Qué muestra:** una tarjeta por cosa que pide respuesta, con ícono, qué es, un renglón y su botón. En celular se deslizan de lado, con el ícono, el texto y el botón al centro; en computadora van en lista.
- **Las tarjetas**, cada una solo a quien tiene su permiso:

| Tarjeta | Ejemplo | Botón y a dónde lleva | Quién la ve | Cuándo sale y cuándo se quita | Datos |
|---|---|---|---|---|---|
| Pausa por contestar | «Mariana pide congelar su paquete» · «Del 14 al 21 de diciembre, por viaje». El motivo sale solo si es viaje; si no, solo las fechas: «Del 14 al 21 de diciembre» (decidido por el usuario, 2026-12-11). En la hoja el motivo sale siempre (sección 6) | «Revisar»: contestar una pausa (sección 6) | `pausas.contestar` | Mientras la solicitud está en revisión | `pausasAction` (ya existe) |
| Cambio de perfil de una coach | «Mary Tere propuso un cambio a su perfil» · «Foto y texto nuevos para tu página» | «Revisar»: la revisión que ya existe en producción | `perfil.aprobar` | Mientras está pendiente | `listPendingRequests` (ya existe) |
| Cambios sin publicar | «Hay 3 cambios sin publicar en tu página» · «Estudio, Equipo o Galería» | «Revisar»: la hoja de publicar que ya existe | `web.publicar` | Mientras haya cambios sin publicar, o mientras la última publicación siga en fallo (abajo); reemplaza al aviso que hoy sale arriba del Inicio. Con la publicación que falló, la tarjeta lleva el ícono de aviso (triángulo), como el dibujo; mientras se está publicando otra vez, la falla anterior no se dice (decidido por la sesión del Inicio al programarlo, 3A) | El número de la vista de publicar (`buildPublishView`, o una versión exportada que cuente igual), **no** `pendingChanges`: así no cuenta los cambios de Soporte (regla de 1.2). La nota con candado de quien edita y no publica deja de salir en el Inicio y se queda en sus pantallas (salvo en el Inicio de un puesto sin clases ni alumnas, 5.3, que dice cuántos cambios esperan, sin botón). Esa lectura del número sirve también sin `web.publicar`, y entonces solo da el número. **Si la última publicación falló** (decidido por el usuario, 2026-12-11; bloque 9): con cambios pendientes, «La última vez no se pudo publicar», con ícono de aviso, toma el lugar del renglón de la tarjeta; sin cambios pendientes, sale una tarjeta propia, «La última vez no se pudo publicar» · «Puedes intentarlo otra vez» (este renglón solo en computadora), con «Revisar». Lo ve quien tiene `web.publicar`. Se quita cuando una publicación sale bien. No hay pieza nueva sobre la foto |
| No se ha enterado | «Natalia no se ha enterado de la cancelación» · «Clase de las 7 PM · llámale o escríbele» | «Llamarle»: la hoja «no se ha enterado» (sección 6) | `clases.cancelar`, `clases.mover`, `clases.coach` o `reservas.alumnas`, y ver esa clase (`acceso`) | Una por alumna y clase, con su último aviso, cuando ese aviso (`clase_cancelada`, `clase_movida`, `coach_cambiada` o `espera_movida`, este de la lista de espera) quedó en `no_le_llego`; `enviando` y `de_antes` no cuentan. Se quita con «Ya se enteró», si ella abre el aviso en su app (`readAt`) o al llegar el `startsAt` de la clase (el de ahora, ya movida) | `entregaDeAvisos` (ya existe) por cada clase con esos avisos que todavía no empieza; lectura nueva que los junta (sección 8) |
| Pasa lista | «Pasa lista de las 9» · «Vienen 5 alumnas» | «Pasar lista»: la clase abierta en Clases | `lista.pasar`, solo en las clases que da esa persona | Desde que se abre la lista (`listaAbreMinutos` antes del inicio) hasta el fin del día, mientras le falte marcar a alguna | `diaParaEquipo` y la asistencia de cada reserva |
| Su clase cambió (coach) | «Tu clase de las 9 pasó a las 10» · «Mañana, jueves 10» | «Ya lo vi» (neutro: la coach puede ser José): marca leído ahí mismo, sin abrir nada | La coach a la que se le avisó (sección 7) | Si la clase es de hoy o de mañana y el aviso no está leído. Una sola tarjeta por clase, con el último aviso; «Ya lo vi» marca leídos todos los de esa clase. Se quita también al leerlo en la campana o con «Marcar todas como leídas» | Avisos del equipo (`notification`) cuyo `refId` es una clase (`class_session`), sección 7 |

- **Orden:** primero las que tienen clase, por el `startsAt` de su clase (pasa lista, no se ha enterado, su clase cambió); luego pausas, cambios de perfil y cambios sin publicar, del más viejo al más nuevo (`createdAt`).
- **Vacío:** «Nada te espera» y «Cuando alguien pida algo, aparece aquí.».
- **Corrección del dibujo de antes:** «Falta pasar lista de las 8» con la lista ya pasada (LEEME del panel) no puede salir: la tarjeta solo existe mientras falta marcar a alguna.
- **No sale:** «Una transferencia por confirmar» (Caja). Las pausas no se repiten en «Para seguimiento».

### 5.3 Hacer algo

- **Qué muestra:** círculos grandes con el nombre abajo en celular y tableta; botones con ícono en computadora.
- **En celular** los atajos van de margen a margen, en cuatro columnas iguales (los tres de la coach, al centro); un nombre largo parte en dos renglones.
- **En tableta** los atajos van **juntos, al centro** (decidido por el usuario, 2026-12-11; bloque 9, vuelta 5): 104 px por atajo y nada entre uno y otro, así que el grupo mide 416 px con cuatro atajos (Gerencia y Recepción) y 312 con tres (Coach), igual a 600, 768 y 1023. Círculo de 70 px; el nombre, en un renglón. Con letra más ancha o «Más grande» el nombre parte en dos sin salirse de su atajo. Las demás medidas, en `ELECCIONES-P9.md`, «Vuelta 5», «Los atajos en tableta, en px».
- **Con «Más grande», el círculo de los atajos crece** (en el dibujo no): se queda así, decidido por el usuario (2026-12-11; sección 11).
- **Por permiso, no por puesto** (con los repartos de cada puesto sale lo dibujado):
  - «Reservar» con `reservas.alumnas`: abre reservar por una alumna (parte 1).
  - «Nueva alumna» con `alumnas.alta`: abre el alta (parte 1).
  - El cuarto: «Cancelar clase» con `clases.cancelar` (abre Clases del día para elegir cuál); si no lo tiene, «Vender paquete» con `paquetes.vender` o `paquetes.cortesia` (2026-12-09, como en la parte 1, sección 8; abre vender, parte 1). El dibujo de Recepción dice «Dar paquete»: se cambia a propósito, porque desde la 1c es una venta (parte 1, sección 8).
  - Coach: «Pasar lista» con `lista.pasar` (su clase que sigue en Clases), «Mi semana» (Mis clases en su semana) y «Mi perfil».
  - «Mi semana» sale solo a quien ve nada más sus clases: `clases.ver_propias` sin `clases.ver_todas`. Una Gerencia que da clases no lo ve (decidido por el usuario, 2026-12-11).
  - «Mi perfil» pide `perfil.proponer` y su ficha del equipo ligada a su cuenta (parte 1, Permisos); sin ficha ligada no sale (decidido por el usuario, 2026-12-11).
- **«Cobrar» no sale** hasta que exista la Caja (un botón sin destino no se ve, parte 1).
- Un círculo cuyo destino todavía no está construido no sale.
- **Sin datos propios.**

**Un puesto sin clases ni alumnas** (bloque 5, `iniciop`, artifact TYTzfMrd…, versión 1796715215-9296; decisión 13). **Definición, la única** (la usan 3, 5, 5.2 y la sección 9): una cuenta con algún permiso que no tiene `clases.ver_todas`, `clases.ver_propias` ni `alumnas.ver`. No ve clases ni alumnas, así que nunca es Gerencia, Recepción ni Coach con lo de su puesto. El ejemplo es Sofi, del puesto «Redes» (ver Estudio y cambiar Equipo y Galería). En su Inicio:

- **«Hacer algo»** trae los círculos de arriba que le toquen por permiso (por ejemplo, «Mi perfil» con `perfil.proponer` y su ficha ligada) y, cada uno con su permiso, «Galería» (`galeria.editar`), «Equipo» (`equipo.editar`) y «Estudio» (`estudio.ver`; 2026-12-13: solo `estudio.ver`; la página lo pide), que abren esas pantallas (parte 1, sección 5). Galería, Equipo y Estudio salen solo en este Inicio: así el de Gerencia, Recepción y Coach no cambia. Sin ningún círculo, «Hacer algo» no sale.
- **«Te esperan»** sale solo si tiene alguna tarjeta (por ejemplo, «Cambio de perfil de una coach» con `perfil.aprobar`); sin tarjetas no se pinta, ni con «Nada te espera».
- **Los renglones de abajo** (en celular, bajo «Hacer algo»; en computadora, en la columna derecha, o a todo lo ancho si no hay «Hacer algo»):
  - «Hay 3 cambios por publicar» · «Los publica Gerencia», sin botón. Sale a quien tiene `estudio.editar`, `equipo.editar` o `galeria.editar` sin `web.publicar`, mientras haya cambios; cuenta igual que la tarjeta de 5.2. **Solo con este renglón** va encima, en celular, el título «Tu página».
  - «Tu panel enseña lo que tu cuenta deja ver» · «Si te falta algo para tu trabajo, pídeselo a Gerencia.». Sale siempre en este Inicio, sin título propio (en celular, va bajo el de «Tu página» si este sale). Se queda con la regla de «Poco texto»: sin él, creería que al panel le faltan partes (el usuario lo ve al revisar). Si es lo único que le sale (por ejemplo, un puesto con solo permisos de Ajustes), su Inicio es el saludo y este renglón.
- **El saludo, sin frase** (5.1). Se quita «Aquí está lo que tu cuenta te deja hacer.», que el dibujo pone bajo el saludo en computadora: con la regla de «Poco texto», repite lo que ya se ve.
- **El Inicio en blanco:** solo para una cuenta **sin ningún permiso**: «Sin puesto», o con todo apagado a mano. En el lugar de todo lo de abajo del saludo, «Por ahora, tu panel está en blanco» y «Tu cuenta todavía no tiene nada prendido. Pídele a Gerencia lo que necesites para tu trabajo.». Su barra: Inicio y Cuenta (parte 1, sección 4). **Ya no existe (2026-12-13, decisión del usuario):** ninguna cuenta queda sin puesto ni se crea un puesto sin permisos. A una persona sí se le pueden apagar todos sus permisos a mano: en ese caso se ve solo el saludo.
- **Datos:** el número de «Cambios sin publicar» (5.2), con la misma lectura, que aquí corre sin `web.publicar`; lo demás, de sus permisos.

### 5.4 Para celebrar hoy

- **Qué muestra:** el título «Para celebrar hoy · N» y una tira de círculos con la inicial (o la foto) de la alumna y **tres renglones**: su nombre, su seña y cuándo («Regina · Primera clase · 9:00 AM», o «No viene hoy»), como el dibujo (decidido por el usuario, 2026-12-11; reemplaza los dos renglones de antes). En celular la tira se desliza de lado; en computadora va en la columna izquierda. Al tocar a una se abre su hoja (sección 6).
- **En celular y tableta**, cada alumna de la tira tiene lugar para que su seña y su hora quepan en un renglón aunque la letra salga más ancha o esté en «Más grande»; un nombre largo parte en dos renglones (bloque 9, aprobado por el usuario, 2026-12-11; la medida está en el dibujo).
- **En computadora, círculos chicos** (elegido por el usuario el 2026-12-11, bloque 9, vuelta 4; no fue la recomendada): la tira llena el ancho de su tarjeta, cada alumna ocupa una parte igual del renglón y el renglón que no se llena va al centro; no queda hueco a la derecha. Van cinco por renglón cuando cabe (a 1280 y 1440), cuatro a 1024 con el menú cerrado y dos con el menú abierto; el círculo mide de 48 a 64 px. Medidas en `ELECCIONES-P9.md`, «Lo que el dibujo cambia frente a lo construido», renglón «Para celebrar hoy, computadora».- **Quién entra y su seña** (una sola por alumna; si le tocan varias, la primera en este orden):
  1. **Cumpleaños:** su fecha de nacimiento (`student.birthDate`) cae hoy, por día y mes. Quien nació un 29 de febrero se celebra el 28 en los años que no son bisiestos. Entran todas las activas que cumplen hoy, vengan o no.
  2. **Meta:** la clase de hoy hace un número que está en `metas` (las de Tu camino, sin contar el 1). El número es cuántas clases tomadas tiene antes de esa clase, más uno.
  3. **Primera clase:** la clase de hoy es su número 1. Sale aunque las dueñas quiten el 1 de `metas`.
- **Cumpleaños y además primera clase o meta:** la tira enseña la seña de cumpleaños y su hoja suma la otra (sección 6; decidido por el usuario, 2026-12-11).
- «Viene hoy» es tener una reserva en pie (reservada o tomada) en una clase de hoy que no se canceló. Si tiene dos clases hoy, cuenta la primera que dé una seña.
- **Caso raro, sin cubrir a propósito:** si cumple años y su meta cae en su segunda clase del día, la hoja no dice la meta. Se queda así (2026-12-11).
- **El número de una clase de hoy** es: sus reservas `tomada` en clases que empiezan antes que esa, más sus reservas en pie de hoy que empiezan antes que esa, más uno. Así la segunda clase del día cuenta bien aunque la primera siga `reservada` hasta que se cierre, y la propia clase no se cuenta dos veces cuando ya está `tomada`. Se calcula con una consulta para todas las alumnas de hoy, con el mismo criterio que Tu camino (solo `tomada` en lo pasado).
- **Orden:** las que vienen, por la hora de su clase; al final, las que no vienen, por nombre.
- **Quién:**
  - Gerencia y Recepción: todas. Con `clases.ver_todas`.
  - Coach: solo las que vienen a sus clases de hoy (con `clases.ver_propias`), sin teléfonos. No ve a quien cumple y no viene.
- **Sin nadie:** la sección no sale.
- **Datos:** lectura nueva (sección 8). La cuenta de clases es la de Tu camino (`loadTomadas`, solo reservas con estado `tomada`); las metas, `metas` de las reglas (arranque `[1, 10, 25, 50, 75, 100]`, ya en Políticas › Tu camino).
- **Dibujo:** p1 y p2 (control «A quién celebrar»), y la hoja en p3 y p4. Una sola, muchas, sin celular, número incompleto, el segundo renglón y su clase ya terminada: bloque 9 (sección 11).

### 5.5 Las clases que siguen, Las clases de hoy

- **Qué muestra:**
  - En celular, «Las clases que siguen»: las de hoy que todavía no terminan, en tarjetas como en Clases, con «Ver todo el día».
  - En computadora, «Las clases de hoy»: todas las de hoy, con «Ver la semana».
  - A la coach, «Tus clases de hoy», solo las suyas.
- **Sin «1 en espera»:** las tarjetas de las clases de hoy no dicen cuántas hay en lista de espera (decidido por el usuario, 2026-12-11).
- **Cuándo:** desde una hora antes, «Sigue en 8 min»; en curso, «En clase», los dos con el punto en tierra. Terminada, «Ya terminó» **en gris y sin punto**, en todas las clases terminadas: el punto queda para lo que está pasando (decidido por el usuario, 2026-12-11).
- **Una clase de hoy ya terminada** dice «5 de 5 · Ya terminó» mientras a alguna reserva en pie le falte su marca, aunque el reloj ya la haya cerrado (la misma regla que la tarjeta «Pasa lista»). Con la lista pasada, «Llegaron 5» (o «Llegó 1»). Los días pasados no cambian. Clases sigue la misma regla, con una sola función para las dos pantallas (decidido por el usuario, 2026-12-11).
- **Mañana o tarde cerrada:** sus clases no salen (antes salían tachadas); en su lugar, un renglón gris con candado: «La tarde está cerrada.» o «La mañana está cerrada.» (bloque 9, aprobado por el usuario, 2026-12-11).
  - **Las dos cerradas:** «Hoy el estudio está cerrado.», con candado, como el día cerrado.
  - **Todas canceladas una por una** (sin cerrar el turno ni el día): «Hoy no hay clases.», sin candado.
  - Estos textos ya están decididos (2026-12-11). Se programan **al juntar el Inicio con Clases**, porque necesitan saber si una clase se canceló sola o por un cierre (`cancelada.origen`) y la lista de lo que se ve (`clasesALaVista`) de Clases.
- **Con la columna angosta** (1024 con el menú abierto), cada clase pierde la foto y la flecha, la hora se achica y el nombre nunca se encima con la cuenta (bloque 9; las medidas están en el dibujo). Si el nombre de la coach no cabe en su renglón («con Mary Tere» junto a «Llegaron 4»), parte en dos renglones, sin «…» (regla de no cortar; sección 11).
- **Una clase cancelada de hoy** sigue en la lista, con «Cancelada» en lugar de «Sigue…» o «En clase» y sin la cuenta de lugares. Su hora, **incluido «AM»**, sale apagada y tachada. En la de la coach se queda «N alumnas»: son las reservas que se cancelaron junto con la clase, y las cuenta el servidor (sección 8). Va bajo la hora en celular y tableta, y arriba de «Cancelada» en computadora, como el dibujo (bloque 9).
- **En tableta**, las tarjetas van de dos en dos, con 12 px entre ellas, y llenan el ancho; si sobra una (la coach con tres, la tarde cerrada), va al centro con el mismo ancho que las demás. En la tableta más angosta (menos de unos 650 px de pantalla) van sin la foto de la coach, porque dos con foto no caben (sección 3; bloque 9, vuelta 4).
- **«Ver todo el día»:** en celular va junto al título; en tableta baja al centro, después de las tarjetas. **La coach no lo lleva**, ni en celular ni en tableta, como el dibujo.
- **Quién:** `clases.ver_todas` o `clases.ver_propias`.
- **Vacío:** «Hoy no hay clases.». A la coach sin clase hoy: «Hoy no das clases.» (decidido por el usuario, 2026-12-11). Día cerrado: «Hoy el estudio está cerrado.», con candado, como en el saludo. Si ya terminaron todas, en celular: «Ya terminaron las clases de hoy.». Los cuatro, en el bloque 9.
- **Datos:** `diaParaEquipo` (ya existe). Al tocar una, se abre en Clases.

### 5.6 Para seguimiento

- **Qué muestra:** tres números juntos que se tocan, cada uno con la cuenta de su filtro (sección 4):

| Número | Texto | Lleva a |
|---|---|---|
| Vencen pronto | «paquete por vencer» / «paquetes por vencer» | `/panel/alumnas?filtro=vencen_pronto` |
| Sin venir | «sin venir 30 días» (el número del ajuste) | `/panel/alumnas?filtro=sin_venir` |
| Solo su muestra | «muestra sin paquete» / «muestras sin paquete» | `/panel/alumnas?filtro=solo_muestra` |

- Cuenta alumnas, no paquetes: una alumna cuenta una vez.
- **Cada cuadro mide 84 px de alto, fijo**, como el dibujo (decidido por el usuario, 2026-12-11), igual que los de «Cómo va el estudio» (5.7).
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

- **Los tres en un renglón**, como «Para seguimiento»; la primera columna es más ancha que las otras dos y «22 de 30» nunca parte (bloque 9, aprobado por el usuario, 2026-12-11; reemplaza el de uno arriba y dos abajo). En tableta son tres columnas iguales, cada letrero al centro de la suya (bloque 9, vuelta 4).
- **Siempre en un renglón, también con «Más grande»** (decidido por el usuario, 2026-12-11): el primero no baja a su propio renglón. Si un letrero no cabe, achica su letra hasta caber, sin salirse ni cortarse. En un celular de 320 con «Más grande» el número también achica un poco.
- **Cada cuadro mide 84 px de alto, fijo**, como el dibujo (decidido por el usuario, 2026-12-11). La excepción es «Más grande» en celular: a 390, «paquetes por vencer» va en tres renglones y ese renglón de cuadros mide unos 125 px.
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
  - De Ajustes: el horario y los reformers, con `clases.ver_todas`. Los cambios a los paquetes del catálogo, a Políticas, a los textos y al ícono **no salen** (los de paquetes traen el precio, y el dinero no entra en el Inicio). En producción, «Actividad» sí los enseñaba (5.10).
- La coach no lo ve.
- **Sin nada:** no sale.
- **Celular:** no sale.
- **Datos:** lectura nueva que junta `audit_log`, las reservas (`booking.createdAt` y `cancelledAt`) y la asistencia (`attendanceAt`), por hora (sección 8).

### 5.9 La semana de la coach

- **Qué muestra:** su semana de calendario, **de lunes a domingo**, con los días que ya pasaron y HOY marcado, como el dibujo (p1 y p2 con «Quién la ve: Coach»; `fuente/libre-d.js`, `semanaCoach`): «Tu semana · N clases», siete píldoras con el número de clases de cada día y la frase «Das clase el lunes en la mañana y …» (mañana, antes de las 14:00). Sin las canceladas. Decidido por el usuario el 2026-12-07, tras la revisión del plan (antes decía «los próximos siete días», que no era el dibujo ni la semana de calendario de la 2b). La «Leer la semana» de la 2b va de lunes a sábado (spec parte 1); esta suma el domingo.
- **En tableta**, las siete píldoras son ovaladas y llenan el ancho, de orilla a orilla, y la frase va al centro (decidido por el usuario, 2026-12-11, como el dibujo; reemplaza las píldoras paradas de 56 px).
- **Quién:** `clases.ver_propias`.
- **Vacío:** en lugar de las siete píldoras, un renglón gris con el ícono de calendario: «No tienes clases esta semana.» (bloque 9, aprobado por el usuario, 2026-12-11).
- **Datos:** una sola consulta propia, solo sus clases, sin esperar a la **2b**. Si la 2b ya está unida y su lectura de la semana da lo mismo con el domingo incluido, se usa la suya.

### 5.10 Lo que se va del Inicio de producción

| Hoy en producción | Pasa a |
|---|---|
| Portada | Foto y saludo (5.1) |
| «Por revisar» (cambios de perfil) | Tarjeta de «Te esperan» (5.2) |
| Aviso de cambios sin publicar | Tarjeta de «Te esperan» (5.2) |
| «La última vez no se pudo publicar» | En la tarjeta de «Te esperan», o en una tarjeta propia si ya no quedan cambios (5.2; decidido por el usuario, 2026-12-11) |
| Tarjetas de Estudio, Equipo y Galería | Ajustes › «Tu página» (parte 1, sección 5) |
| La palomita de perfil completo y el «1 cambio» de cada sección | Se van; no pasan a ningún lado del Inicio (2026-12-11) |
| Atajos | «Hacer algo» (5.3) |
| Los atajos «Cambiar el horario», «Agregar al equipo» e «Invitar a alguien al panel» | No pasan a «Hacer algo»: siguen en Estudio, Equipo y Permisos (2026-12-11) |
| Actividad | «Lo último» (5.8), sin los cambios de paquetes, Políticas, textos ni ícono |
| Mi perfil en el Inicio de la coach (con el estado de su cambio) | «Mi perfil» en «Hacer algo» (si tiene su ficha ligada, 5.3) y en la barra (parte 1, sección 4); el estado de su cambio se ve en la pantalla Mi perfil, sin tarjeta en el Inicio |

## 6. Lo que se abre desde el Inicio

Todas con la hoja de D-33 y lo que va dentro en blanco (D-44). Siguen «Hojas y ventanas» (`DESIGN_RULES.md` §6, D-64; regla firme del usuario, 2026-12-11):

- **En celular** la hoja sube de abajo y **nunca ocupa toda la pantalla**: tope de 85 % del alto (717 px en una pantalla de 390 × 844, con la que se compara). **Toda hoja baja deslizando**, lleve ✕ o no.
- **En tableta (de 600 a 1023 px)** es ventana al centro, nunca desde abajo, sin asa. **En computadora**, ventana al centro.
- **Un renglón de apoyo como máximo en celular**, y con error ninguno: el error toma su lugar (D-64; bloque 9, aprobado por el usuario, 2026-12-11). Qué lleva cada hoja en cada estado está en `ELECCIONES-P9.md`, tabla de «Vuelta 2» (y la de «Vuelta 3» para la pausa). En tableta y computadora van los renglones que se dicen abajo.
- **La ✕ solo en la hoja que no tiene otra salida** (regla nueva del usuario, 2026-12-11; reemplaza el «sin ✕» que decía esta spec). La hoja que ya trae cómo salir sin decidir («Cerrar», «Cancelar», «Ahora no», «Listo» o, aquí, «Regresar») no la lleva; la que no tiene cómo salir, sí. No se agrega «Ahora no» a ninguna hoja. Vale igual en celular, tableta y computadora. En el Inicio (bloque 9, vuelta 4, aprobada):

| Hoja | Estado | ✕ |
|---|---|---|
| Contestar una pausa | Como abre, ya empezó, guardando, no se guardó y cargando (sus botones son «Aceptar la pausa» y «No se puede») | **Sí** |
| Contestar una pausa | Ya no se puede aceptar («No se puede» y «Cerrar») y no cargó («Intentar de nuevo» y «Cerrar») | No |
| «No se puede», con la nota | Todos («Enviar la respuesta» y «Regresar»; el usuario aprobó contar «Regresar» como salida) | No |
| No se ha enterado | Todos («Ya se enteró» o «Intentar de nuevo», y «Cerrar») | No |
| Una alumna, para celebrar | Todos («Abrir su clase» o «Abrir su ficha», y «Cerrar») | No |

- **La ✕ va encima, en la esquina:** no ocupa alto ni toca el título, su ícono ni el asa, y hace lo mismo que tocar fuera. Su tamaño y lugar están en `ELECCIONES-P9.md`, «Vuelta 4», «La ✕, hoja por hoja».
- **La hoja común del panel** (`kit/sheet.tsx`: el tope de 85 % en celular, la ventana al centro en tableta, la ✕ solo donde no hay otra salida, y los botones de 48 de `ui/button.tsx`) llega con el **cambio aparte de piezas compartidas**, después de unir Clases, Inicio y Alumnas. El Inicio no toca la hoja ni el botón del kit; hasta ese cambio, la ✕, el tope y la hoja en tableta salen como los pone hoy el kit. Lo que cada hoja del Inicio hace por su cuenta (un renglón, textos cortos, la nota cortada con «Ver toda») sí va con el Inicio (decidido por el usuario, 2026-12-11).
- **Una hoja que no cargó:** el error va solo, «No pudimos conectar. Revisa tu internet e intenta de nuevo.», sin teléfono ni renglones, e «Intentar de nuevo» es el botón principal (bloque 9).

**Una alumna, para celebrar** (bloque 4, p3 y p4, con el control «A quién tocaste»; sus estados nuevos, en el bloque 9)

| Caso | Título | Dentro | Renglón de abajo | Botones |
|---|---|---|---|---|
| Primera clase | «Primera clase de Sofía» | El boleto de su clase: «Hoy · 9:00 · con Mary Tere» (a la coach, «Tu clase») | «Recíbela y enséñale el reformer.» | «Abrir su clase» y «Cerrar» |
| Meta | «Clase 25 de Sofía» | El boleto | «Es una meta de Tu camino: felicítala.» | «Abrir su clase» y «Cerrar» |
| Cumple y viene | «Cumpleaños de Sofía» | El boleto | «Felicítala cuando llegue.» | «Abrir su clase» y «Cerrar» |
| Cumple, viene y además es su primera clase o una meta | «Cumpleaños de Sofía» | El boleto | En tableta y computadora, dos: «Felicítala cuando llegue.» y «También es su primera clase: enséñale el reformer.» (o «También es su clase 100, una meta de Tu camino.»). En celular, uno solo, el segundo (decidido por el usuario, 2026-12-11) | «Abrir su clase» y «Cerrar» |
| Su clase ya terminó | El de su seña | El boleto | Ninguno: lo que dice es para cuando llegue (decidido por el usuario, 2026-12-11) | «Abrir su clase» y «Cerrar» |
| Cumple y no viene | «Cumpleaños de Sofía» | Su teléfono, con «Llamarle a Sofía» (`tel:`) y «Escribirle a Sofía por WhatsApp» (`https://wa.me/<número en dígitos, con lada>`) | «Hoy no tiene clase: felicítala por mensaje.» | «Abrir su ficha» y «Cerrar» |
| Cumple, no viene y su número está incompleto | «Cumpleaños de Sofía» | Su teléfono, solo con «Llamarle a Sofía» | «Hoy no tiene clase: llámale para felicitarla.» (decidido por el usuario, 2026-12-11) | «Abrir su ficha» y «Cerrar» |
| Cumple, no viene y no tenemos su celular | «Cumpleaños de Sofía» | Sin teléfono | En celular, uno, con el ícono de teléfono: «Hoy no tiene clase y no tenemos su celular.». En tableta y computadora, dos: «No tenemos su celular.» y «Hoy no tiene clase.» (bloque 9, aprobado por el usuario, 2026-12-11) | «Abrir su ficha» y «Cerrar» |

- «Abrir su clase» abre esa clase en Clases.
- «Abrir su ficha» pide `alumnas.ver`; sin él no sale.
- **El caso «no viene» solo sale con `alumnas.ver`**: sin él no hay teléfono ni ficha que enseñar, así que quien solo ve clases no ve en «Para celebrar hoy» a quien cumple y no viene.
- El teléfono pide `alumnas.ver`. El enlace de WhatsApp se arma con `digitosDeTelefono` (el celular se guarda con lada, D-38); si no se puede armar, solo queda llamar.
- Bajo el título va su nombre completo, para saber cuál Sofía es; cuenta como dato, no como renglón de apoyo (bloque 9, aprobado por el usuario, 2026-12-11).
- La coach no ve el caso «no viene» ni teléfonos.
- **Datos:** los de 5.4.

**No se ha enterado** (bloque 9, `entero9-*`, aprobado por el usuario el 2026-12-11; antes se armaba con piezas ya dibujadas)

- **Forma:** la hoja D-33, con el ícono de teléfono, el título «Natalia no se ha enterado» y, debajo, su nombre completo (dato). Dentro:
  - El boleto en blanco de su clase, con lo que pasó, según el aviso: «Se canceló · Hoy · 7:00 PM · con Mary Tere», «Pasó de las 7 a las 8» si se movió, «Cambió la coach», «Cambió su lugar» o «Se canceló su reserva».
  - Su teléfono, con llamar y WhatsApp, como en la hoja de cumpleaños.
  - En tableta y computadora, el renglón «No le llegó el aviso por correo ni a su app.». En celular no va (D-64).
  - **Sin celular:** en celular, un solo renglón, «No tenemos su celular.», donde iría el teléfono. En tableta y computadora, los dos renglones, juntos.
- **Estados:** cargando, no cargó (el error solo, arriba), guardando («Guardando…»), no se guardó («No se guardó. Revisa tu internet e intenta de nuevo.», en lugar del renglón de apoyo) y «Listo».
- **Botones:** «Ya se enteró» (principal) y «Cerrar».
- **«Ya se enteró»:**
  - Escribe en la bitácora «Dani le avisó a Natalia de la clase cancelada de las 7» y la tarjeta se quita para todo el equipo. **Dónde queda guardado:** solo en la bitácora (`audit_log`, acción `aviso.enterada`, `entity` `student_notification`, `entityId` el aviso). La lectura de «Te esperan» deja fuera los avisos que ya tienen ese renglón. **Nunca toca `readAt` del aviso de la alumna**: así su bandeja no cambia y «si ella lo abre» sigue funcionando.
  - Antes de escribir comprueba, en la misma transacción: que el aviso es de un tipo de clase, que sigue en `no_le_llego`, que la persona ve esa clase y que no tiene ya su renglón (si dos personas lo tocan a la vez, queda uno).
  - Sale «Listo» sin «Deshacer».
  - Si alguien ya la había quitado, no pasa nada y la tarjeta se va igual.
- **Quién:** los permisos de su tarjeta (5.2).
- **Comprobación visual:** contra el bloque 9 (`entero9-cel`, `entero9-pc` y `entero9s-cel`).

**Contestar una pausa** (bloque 1, p15 y p16; tarjeta del cambio en blanco en p21 y p22; sus estados, en el bloque 9, `pausa9-*`, aprobado por el usuario el 2026-12-11)

- **Qué muestra:** de qué día a qué día, el motivo o lo que escribió ella y, en números, qué cambia. Botones «Aceptar la pausa» y «No se puede», con la nota para la alumna.
- **El motivo sale siempre en la hoja**, también si no es viaje: «Por viaje», «Por enfermedad» o «Por otro motivo», y debajo «La pidió ayer a las 9:40 PM». Si escribió una nota, va su nota entre comillas en lugar del motivo, con «Lo escribió ella ayer a las 9:40 PM» (decidido por el usuario, 2026-12-11). En la tarjeta de «Te esperan» el motivo sale solo si es viaje (5.2).
- **El renglón bajo el título** («Quiere congelar su paquete de 16 clases.»): en tableta y computadora, siempre. En celular, solo en los estados que no traen otro renglón de apoyo; aparece y desaparece según el estado (decidido por el usuario, 2026-12-11).
- **Estados:**
  - Ya empezó: «La pidió desde el 7 de diciembre: cuenta desde hoy.».
  - Ya no se puede aceptar: «Ese paquete ya usó su pausa.».
  - Cargando, no cargó (el error solo, arriba), guardando («Aceptando…») y error («No pudimos conectar. Revisa tu internet e intenta de nuevo.», en lugar del renglón de apoyo).
- **La nota larga de ella, en celular:** si pasa de tres renglones, se corta ahí con puntos suspensivos y, junto a «Lo escribió ella…», sale la liga «Ver toda»; al tocarla se ve entera y la liga dice «Ver menos». En tableta y computadora va entera, sin liga (bloque 9).
- **«No se puede»:** el campo de la nota para la alumna es opcional.
  - En celular, sin renglón bajo el título y un solo renglón de apoyo, bajo el campo: «Si quieres, dile por qué.». «Lo lee en su app, en Mis clases.» no va (bloque 9, aprobado por el usuario, 2026-12-11).
  - En tableta y computadora, «Si quieres, dile por qué.» bajo el título y «Lo lee en su app, en Mis clases.» bajo el campo.
  - Si la nota no cabe: el error («Te pasaste por 30 letras. Acórtalo para enviarlo.») toma el lugar del renglón bajo el campo, el campo y su contador («310 de 280») se pintan en tierra y «Enviar la respuesta» se apaga. No se repite el texto de ella.
  - Enviando: «Enviando…».
- **Quién:** `pausas.contestar`.
- **Servidor:** `pausasAction` y `contestarPausaAction` (ya existen). Al contestar, «Listo» con el texto del dibujo y la tarjeta se va de «Te esperan».

**Cambios de perfil y publicar:** abren lo que ya existe en producción, sin cambios aquí. Su ropa nueva es de la 3a.

**«Ya lo vi»** (tarjeta de la coach): no abre nada. Marca el aviso leído, la tarjeta se va con el «Listo» de siempre y el número de la campana baja. Si no se guarda, el error va dentro de la tarjeta («No se guardó. Intenta de nuevo.», en celular) y el botón se queda (sección 3).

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
| `src/lib/equipo/dia.ts` (`diaParaEquipo`) | Una clase cancelada cuenta las reservas que se cancelaron junto con ella, para que la de la coach diga «N alumnas» (5.5); al cancelar una clase sus reservas pasan a `cancelada` y la cuenta de lugares queda en 0. Sigue sin contar en las clases, los lugares ni «Sigue…» (5.1). Con su prueba. |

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
| Hacer algo | El de cada círculo (5.3); además, solo en un puesto sin clases ni alumnas (definido en 5.3), `galeria.editar`, `equipo.editar` y `estudio.ver` (2026-12-13: solo `estudio.ver`; la página lo pide) |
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

**Todo lo del Inicio está dibujado** (bloque 4, p1 a p4; bloque 1, p15 y p16; el de un puesto sin clases ni alumnas, bloque 5, `iniciop`, sumado el 2026-12-08; y el bloque 9, abajo).

**El bloque 9, «Inicio, lo que faltaba»,** es el dibujo vigente de lo que el Inicio programó sin dibujo aprobado: artifact Gfp9oARbbazZWKQ9PWuBKF (slug `7ee466c2-1205-4d57-bb82-750506196dba`), aprobado por el usuario el 2026-12-11. **La versión que se programa es `1797020225-8628` (vuelta 5).** El camino: aprobó la vuelta 2 (`1797015809-cd20`) con dos cambios (la pausa en celular vuelve a decir de qué paquete es; la ✕), no aprobó la vuelta 3, y aprobó la vuelta 4 (`1797018876-5bd2`) con círculos chicos en «Para celebrar hoy» de computadora, «No se puede» sin ✕ y un acomodo que no necesitaba volver a ver («Hacer algo» arriba de «Te esperan» en celular y tableta, y en tableta sus atajos juntos); la vuelta 5 solo pasa ese acomodo al dibujo. La ✕ va con la regla nueva (sección 6), no con el «sin ✕» de la primera aprobación. Elecciones y aprobación en `research\diseno-ui-ux\panel-reservas-2026-12-05\ELECCIONES-P9.md` (repo `luma-docs`); fuente en `fuente\p9-inicio.js`, `.css` y `-conf.js`, y `p9-pantallas.html`. Trae:

- La hoja «no se ha enterado», con todos sus casos y estados (sección 6).
- Contestar una pausa: sus motivos, ya empezó, ya no se puede, cargando, error, la nota larga con «Ver toda» y «No se puede» con su nota (sección 6).
- «Te esperan»: cambios sin publicar, la publicación que falló, el error dentro de una tarjeta, siete tarjetas y la lista con la columna angosta (5.2).
- El error de una sola sección (sección 3).
- Las clases de hoy: cancelada, terminadas, sin lista pasada, tarde cerrada, día cerrado, sin clases y la coach sin clase (5.5); el saludo de esos casos (5.1).
- La semana de la coach sin clases (5.9).
- «Para celebrar hoy»: una, muchas, sin celular, número incompleto, el segundo renglón y su clase ya terminada (5.4 y sección 6); en computadora, con círculos chicos (5.4).
- «Cómo va el estudio» con tres números (5.7).
- El Inicio en tableta a 600, 768 y 1023, todo al centro, con sus hojas como ventana al centro (sección 3).
- El orden de celular y tableta, con «Hacer algo» arriba de «Te esperan», y los atajos juntos en tableta (5 y 5.3).
- La ✕, hoja por hoja (sección 6).
- Las ligas sin raya (sección 3).

Los valores (espacios, tamaños, colores, letras) de esas partes se toman de `fuente\p9-inicio.css`, y la comprobación visual se hace contra sus páginas, no contra esta spec. Su lista de lo que cambia frente a lo construido es la tabla «Lo que el dibujo cambia frente a lo construido» de `ELECCIONES-P9.md`.

**La hoja común** (`kit/sheet.tsx`: tope de 85 % en celular, ventana al centro en tableta, la ✕ solo donde no hay otra salida, botones de 48) no es del Inicio: llega con el cambio aparte de piezas compartidas del panel, después de unir Clases, Inicio y Alumnas (decidido por el usuario, 2026-12-11; sección 6). Nota de Fable para ese cambio: en las ventanas de tableta y computadora el botón principal va primero en el documento y se ve a la derecha, así que el tabulador llega primero a él (así en todo el panel).

**Diferencias con el dibujo que se quedan** (cada una ya decidida; las que dicen «en las fotos» se le enseñan al usuario en las fotos finales):

- El círculo de los atajos crece con «Más grande»; en el dibujo no (decidido por el usuario, 2026-12-11; 5.3).
- En computadora el tabulador va primero a «Hacer algo» (columna derecha) y después a «Te esperan» (columna izquierda): no hay arreglo limpio sin `order`, que rompería el orden del lector (5).
- El nombre de la coach que no cabe en su renglón de computadora parte en dos, sin «…» (regla de no cortar; 5.5). En las fotos.
- En computadora de una sola columna (1024, menú abierto, «Más grande»), «Hacer algo» va antes que «Te esperan», como en celular (5). En las fotos.
- «Cómo va el estudio» con «Más grande» a 390 mide unos 125 px, no 84 (5.7). En las fotos.

Lo que la spec decide sin dibujo:

- Los dos renglones de Políticas › Para seguimiento, con la hoja de número del bloque 3, y sus textos (propuesta).
- «La mañana está cerrada.»: el bloque 9 dibuja la tarde; la mañana usa la misma pieza.
- Las dos mitades cerradas y todas las clases canceladas una por una (5.5): textos decididos el 2026-12-11; usan las piezas del día cerrado y de «Hoy no hay clases.».

No se suma nada a la lista de la 3a.

## 12. Dudas para las dueñas

Van a la sección 11 de la spec 2A, con lo que hace el código mientras no respondan:

- **Metas que se celebran en el Inicio:** ¿cuáles? (mientras: las de Tu camino, 10, 25, 50, 75 y 100, más la primera clase; se cambian en Políticas › Tu camino).
- **Sin venir:** ¿cuántos días sin venir cuentan? (mientras: 30, solo de las que tienen paquete, sin reserva y sin pausa; se cambia en Políticas › Para seguimiento).
- **Felicitar por WhatsApp:** ¿desde el teléfono del estudio o desde el de cada quien? (mientras: el botón abre WhatsApp en el aparato de quien lo toca).
- **«Ya se enteró»:** ¿debe pedir cómo se le avisó (llamada o WhatsApp)? (mientras: no lo pide; queda en la bitácora quién la quitó y cuándo).
- **Cumpleaños a la vista del equipo:** el Inicio enseña quién cumple hoy, sin edad ni año. ¿Les parece bien, o hay que decirlo en el aviso de privacidad? (mientras: se enseña así).

**Abiertas para el usuario** (no van a la spec 2A; se resuelven al enseñarle las fotos finales del Inicio):

- **Abierta.** En computadora de una sola columna, «Hacer algo» antes que «Te esperan» (5): lo decidió la sesión; falta que el usuario lo vea.
- **Abierta.** El nombre de la coach que parte en dos en computadora, sin «…» (5.5): falta que lo vea.
- **Abierta.** «Cómo va el estudio» con «Más grande» a 390: «paquetes por vencer» en tres renglones y el renglón de cuadros de unos 125 px (5.7): falta que lo vea.
- **Abierta.** En «Tu semana» de la coach, cuando hoy no da clase, la raya de «HOY» no se ve sobre la píldora carbón (lo anotó Fable en la vuelta 4 del bloque 9, «Para mirar»; el usuario aprobó «todo como abre» sin decirlo aparte). Mientras: como el dibujo.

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
   - Al pasar el bloque 9 a esta spec (2026-12-11): que el aviso de la publicación que falló se quite cuando una publicación sale bien; que «La mañana está cerrada.» use la pieza de la tarde.
   - De la sesión que programó el Inicio (2026-12-11): que mientras se publica otra vez no se diga la falla anterior (5.2), y que en computadora de una sola columna «Hacer algo» vaya antes que «Te esperan» (5; se le enseña al usuario, sección 12).
   - Del Inicio de un puesto sin clases ni alumnas (5.3, 2026-12-08): su definición por permisos; que «Te esperan» sin tarjetas no se pinte ahí; el Inicio en blanco solo sin ningún permiso, y con permisos que no dan nada en el Inicio, solo «Tu panel enseña…»; el título «Tu página» solo con «Hay N cambios por publicar». Las que resolvió la sesión están también en la lectura 8 de la parte 1.

## Fuentes

- `HOJA-DE-RUTA.md`, «Olas para terminar el 2»; `RUTA-EJECUCION-2.md`.
- `docs/superpowers/specs/2026-12-07-panel-reservas-parte-1-design.md` (secciones 2, 3, 4, 7, 9 y 12).
- `research\diseno-ui-ux\panel-reservas-2026-12-05\`: `ELECCIONES-P4.md`, `ELECCION-LINEA.md` («Inicio»), `LEEME.md` (bloque 4), `fuente\p4-linea*.js`, `fuente\p4-linea.css`, `fuente\p1-linea*.js` (contestar una pausa y «no se ha enterado»).
- `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, §18.
- `DESIGN_DECISIONS.md`, D-41 a D-44; `DESIGN_RULES.md` §6 y §11.
- En el código: `src/app/panel/page.tsx` (Inicio de producción), `src/lib/alumna/camino.ts` (Tu camino), `src/lib/booking/rules.ts` (`metas`, `venceAvisoDias`, `listaAbreMinutos`), `src/lib/equipo/entrega.ts` (a quién no le llegó), `src/app/panel/pausas/actions.ts`; y en la rama `reservas-panel-alumnas`, `src/lib/equipo/senas.ts` y `alumnas.ts`.

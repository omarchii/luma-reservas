# Panel de reservas, parte 1: Clases, Alumnas y Ajustes

Fecha: 2026-12-07. Estado: diseño aprobado por el usuario en cinco partes; **corregida el 2026-12-08 con el bloque 5 (3a, parte 1); la corrección, aprobada por el usuario el mismo día; corregida otra vez el 2026-12-08 con el bloque 6 (3a, parte 2) y tres respuestas del usuario; esa corrección, aprobada por el usuario el mismo día; corregida el 2026-12-08 con lo que quedaba por decidir del bloque 6, cerrado por el usuario (D-55 y D-56); corregida el 2026-12-08 con el bloque 7, por dónde se entra a los puestos (D-57); corregida el 2026-12-09 con lo que decidieron los planes de Alumnas y de Ajustes**, en la sesión de la ola 2d («Olas para terminar el 2», `HOJA-DE-RUTA.md`). Es la parte 1 de la spec del panel del equipo (la «2B» que anuncia la spec 2A). La parte 2 (el Inicio, bloque 4) se escribe en la ola 3c.

Esta spec viste el panel que ya está en producción con la línea cerrada (D-29 y D-30) y le suma los bloques 1 (Clases, pasar lista y lo que se hace con una clase), 2 (Alumnas) y 3 (ajustes de reservas). Dice, por pantalla, qué muestra, quién la ve y con qué permiso, sus estados, cómo es en celular y en computadora, qué acción del servidor usa y dónde está su dibujo. Lo que no tiene servidor queda marcado para la **ola 2b**; lo que no tenía dibujo se marcó «**espera dibujo (3a)**», y desde el 2026-12-08 (bloques 5, 6 y 7) ya está todo dibujado. No trae planes ni código.

**Dos «3c» distintos.** En esta spec, «**ola 3c**» es la de las olas (la spec, parte 2, y los planes del panel) y «**Caja (paquete 3c del sub-proyecto 3)**» es la caja de recepción de `PAQUETES-3-4-5.md`. Nunca se escribe «3c» a secas.

## De dónde sale

- **La línea del panel:** artifact DzSWGJ2ydDqpeETZwpakXp, versión 5 (`1796547022-7412`), D-29 y D-30 en `DESIGN_DECISIONS.md`.
- **Los tres bloques**, todos en `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\` (repo `luma-docs`, no `reservas`). Cada uno se arma con `node herramientas\arma.cjs p1|p2|p3`; sus páginas están en `fuente\pN-linea-conf.js` (`grupos`), y los valores (espacios, tamaños, colores, letras) se toman de `fuente\pN-linea.css`, no de esta spec:

| Bloque | Artifact y versión | Elecciones | Decisiones | Pendientes de Fable |
|---|---|---|---|---|
| 1 · Clases | SM8i1FUjMk5kcii9cskXKk, `1796587441-0109`, 16 páginas | `ELECCIONES-P1.md` | D-33 a D-35 | §13 |
| 2 · Alumnas | XwEGCvcY1WZ1AVyAaYnVpo, `1796622673-7ac2`, 18 páginas | `ELECCIONES-P2.md` | D-36 a D-38 | §15 |
| 3 · Ajustes | GQPPWAzEGDTf7ZDKz6tcJk, `1796678813-14b7`, 18 páginas | `ELECCIONES-P3.md` | D-39 a D-41 | §16 |
| 5 · Lo de producción y el armazón (3a, parte 1) | TYTzfMrd… (slug `d6f24c3a-d7c9-41b6-8036-89965b7d434a`), `1796715215-9296`, 37 pantallas | `ELECCIONES-P5.md` | D-45 a D-49 | §19 |
| 6 · Lo que faltó de los bloques 1 a 3 y dos pantallas de la alumna (3a, parte 2) | 8vEHMpZp… (slug `401e9366-a180-47e7-9c49-41822a00f314`), `1796752230-ce94`, 14 pantallas | `ELECCIONES-P6.md` | D-50 a D-54; lo que quedaba por decidir, D-55 y D-56 (sin dibujo) | §20 y §22 |
| 7 · Por dónde se entra a los puestos («Agregar un puesto») | NENKoAYG… (slug `abedb8e8-3ade-4835-ae74-d3427aa8d62d`), `1796766028-6372`, 8 pantallas | `ELECCIONES-P7.md` | D-57 | §21 y §24 |

  El bloque 5 se cita por el **nombre de la pantalla** (el `id` de `grupos` en `fuente\p5-linea-conf.js`, por ejemplo `persona`), no por número de página; cada una va en celular y en computadora salvo donde se dice. Se arma con `node herramientas\arma.cjs p5`. Con él se corrigió esta spec el 2026-12-08: el encabezado, la tabla de arriba, las decisiones del usuario (el buscador), y las secciones 2, 3, 4, 5, 6.1, 9, 14, 16 y Fuentes.

  El bloque 6 se cita igual, por el **tipo de pantalla** (`pago6`, `vender6`, `regresa6`, `abrir6`, `sem6`, `dias6`, `cal6` y `textos6`, de `grupos` en `fuente\p6-linea-conf.js`); cada una va en celular y en computadora, salvo `sem6` (solo computadora) y `dias6` (solo celular). Se arma con `node herramientas\arma.cjs p6`; sus valores, en `fuente\p6-linea.css`. Con él (y las respuestas del usuario de abajo) se corrigió esta spec el 2026-12-08: el encabezado, la tabla de arriba, las decisiones del usuario y las secciones 1, 2, 3, 6, 8, 9, 10, 11, 13, 14, 16 y Fuentes.

  Lo que quedaba por decidir del bloque 6 lo cerró el usuario el mismo día, **sin dibujo** (se programa con lo ya dibujado y Fable lo revisa al comparar): D-55 y D-56, `ELECCIONES-P6.md` («Lo que quedaba por decidir, cerrado por el usuario») y `PENDIENTES-FABLE.md` §22. Con eso se corrigió otra vez el 2026-12-08: el encabezado, la tabla de arriba, las decisiones del usuario (la 9 y las 17 a 21) y las secciones 1, 2, 3, 4, 6.2, 11, 12, 13, 14, 16 y Fuentes.

  El bloque 7 se cita igual, por el **tipo de pantalla** (`perm7`, `invitar7` y `supuesto7`, de `grupos` en `fuente\p7-puesto-conf.js`); cada una va en celular y en computadora. La página del puesto es la del bloque 5 (`puesto`), sin cambios salvo a dónde regresa y a dónde llega al crear. Se arma con `node herramientas\arma.cjs p7`; sus valores, en `fuente\p7-puesto.css`. Con él (D-57 y dos respuestas del usuario) se corrigió esta spec el 2026-12-08: el encabezado, la tabla de arriba, las decisiones del usuario (la 15 y las 22 a 28) y las secciones 2, 5, 9, 14, 16 y Fuentes.

  Los planes de Alumnas (`docs/superpowers/plans/2026-12-08-panel-alumnas.md`, «Cambios a la spec que salen de este plan», y «Dudas», sesión 4, respuesta 3) y de Ajustes (`docs/superpowers/plans/2026-12-08-panel-ajustes.md`, dudas 2, 3, 4 y 6), con las respuestas del usuario del 2026-12-09, corrigieron esta spec ese día: el encabezado y las secciones 2, 3, 4, 5, 6.2, 7, 8, 9, 11, 14, 16 y Fuentes. Cada cambio de reglas lleva «(2026-12-09)».

  Los pendientes de Fable están en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`. En las tablas de abajo, «p5» es la página 5 del artifact de ese bloque, en el orden de `grupos`; las páginas van en pares celular y computadora.
- **El servidor que ya existe:** el del panel (plan `docs/superpowers/plans/2026-12-06-panel-servidor.md`, migración 0021, unido a `reservas-2` en `bcb7d6c`) y el de Alumnas (ola 1c, rama `reservas-panel-alumnas`, plan `docs/superpowers/plans/2026-12-07-panel-alumnas-servidor.md` en esa rama, migración 0022; en construcción al escribir esto).
- **La base compartida:** decisiones en `luma\research\revisiones\decisiones-base-compartida-2026-12-07.md`; plan de los pasos 1 y 2 en la rama `reservas-base` (`docs/superpowers/plans/2026-12-07-base-compartida-pasos-1-2.md`).
- **Las reglas de la alumna:** la spec 2A (`2026-11-25-reservas-2a-alumna-design.md`). Lo que esta spec le cambia está en la sección 13.
- **Responsivo:** `DESIGN_RULES.md` §6 y §11.
- Si el código y el dibujo no coinciden, se ajusta el código, salvo por accesibilidad o por lo que esta spec dice distinto; esas diferencias se anotan en el commit.

## Decisiones del usuario (2026-12-07, al escribir esta spec)

| # | Pregunta | Decidió |
|---|---|---|
| 1 | Quién construye el armazón vestido | La 3d (base, paso 3), completo. La ola 4a espera además a ese paso unido. |
| 2 | El servidor que le falta a Clases (la semana, abrir una clase, abrir días antes, volver a abrir un día) | La 2b, junto con el horario de siempre: todo es «cómo se arma la semana». |
| 3 | Cancelar tarde por una alumna: «Se le descuenta» o «Se le regresa» | Se queda la elección. «Se le regresa» pide motivo y `clases.devolver`, y el servidor cancela y devuelve en un paso (2b). Sin elección con Ilimitado. |
| 4 | Los dibujos que faltan | A la 3a, con lo de producción. La spec decide lo que ya tiene regla. La ola 4a espera además a la 3a cerrada. |
| 5 | Los 6 permisos nuevos | Aprobados con las claves de la sección 12. |
| 6 | Usuarios y Ajustes › Permisos | Un solo lugar: Ajustes › Permisos. Lo de cuentas pasa a la pantalla de cada persona; Usuarios sale del menú. |
| 7 | Las piezas comunes | Son las primeras tareas del plan de Hoy y Clases y se unen al pasar su revisión. Ajustes arranca a la vez; Alumnas, cuando las piezas estén unidas. **Corregido en la revisión de la spec:** Ajustes también usa dos piezas comunes, así que arranca cuando estén unidas, igual que Alumnas (sección 2). |
| 8 | Los textos legales con números de las políticas | Al guardar una regla que sale en un texto, la hoja lo avisa con un botón a esa sección. El texto no cambia solo. |

En las partes del diseño el usuario aprobó además, sin objetar, lo que Claude propuso: volver a abrir un día abre las clases vacías y pide `clases.abrir`; contestar una pausa va a la parte 2; Estudio, Equipo y Galería entran a Ajustes en un grupo «Tu página»; «Publicar» se queda para «Tu página»; el buscador de arriba sale del armazón (**corregido en el bloque 5:** vuelve en computadora, D-45; sección 5); dos personas que cambian lo mismo en Ajustes no se pisan.

## Decisiones del usuario (2026-12-08, al corregir con el bloque 6)

| # | Pregunta | Decidió |
|---|---|---|
| 9 | Cuántos días pasados se cargan en Clases de celular | **30** (cambiado el mismo día por D-55, decisión 19; era 7), y solo en el panel: la app de la alumna no enseña días pasados (sección 6.2, «Los días en celular»). |
| 10 | De dónde sale «Llegaron N» en un día pasado (y «llegaron X de Y · N faltaron» en la semana pasada) | De **todas las reservas de la clase menos las faltas**: las que el reloj cerró como clase tomada, marcadas «Llegó» o sin marcar. Las canceladas, a tiempo o tarde, no cuentan (una cancelada tarde también se usa del paquete, pero no llegó). |
| 11 | Aceptar los textos tras un cambio de fondo, cuando el plan de la venta de la 2b (su regla 9) dice que la alumna no acepta nada | **Se queda la pantalla del bloque 6** (D-53). Cambia la regla 9 y la tarea 3 del plan de la venta (sección 11, «Lo que el bloque 6 le cambia a la 2b»). |

Del cierre del bloque 6 (D-50) viene además la regla que cambia «hueco»: el horario de siempre es una ayuda, no un límite; una clase se abre a cualquier hora en punto (sección 6.2, «Agregar una clase», y lectura 3).

## Decisiones del usuario (2026-12-08, al sumar «Agregar un puesto»)

Antes de dibujar (2026-12-07; LEEME de `panel-reservas-2026-12-05`, «Agregar un puesto») ya había contestado: un puesto nuevo se arma **de cero**; se puede cambiar con qué empieza **cualquier** puesto, también los tres de siempre, y solo vale para quien se invite después; a los tres de siempre **no se les cambia el nombre**. Al escribir esta parte:

| # | Pregunta | Decidió |
|---|---|---|
| 12 | A qué permiso pasan los cuatro lugares que preguntaban por el puesto | Tres a permisos que ya existen y la nota de la clase con uno nuevo, `clases.nota_todas` (sección 9, «Los puestos son datos», y sección 12). |
| 13 | Qué pasa con una cuenta «Sin puesto» | **Sin puesto, sin permisos:** no hace nada hasta que se le dé uno, y entonces empieza con lo de ese puesto. Además, **ninguna cuenta del equipo se crea sin puesto**, por ningún camino. **Desde el 2026-12-13 (decisión del usuario)** ninguna cuenta queda sin puesto salvo Soporte: la base lo obliga (`user_con_puesto`, migración 0026) y «Sin puesto» salió de las pantallas. |
| 14 | Cuando cambia con qué empieza un puesto, contra qué se comparan las cuentas que ya lo tienen | **Contra lo que el puesto trae hoy:** lo distinto sale marcado y «Regresar a lo de su puesto» las deja como el puesto ahora. |
| 15 | Por dónde se entra a «Agregar un puesto» y a «con qué empieza» un puesto | **Lo dibuja Fable antes** (sección 14, punto 9). **Dibujado y cerrado en el bloque 7** (D-57; decisiones 22 a 28): una pista «Personas \| Puestos» arriba de Permisos (sección 9, «Cómo se entra»). |
| 16 | El Inicio de alguien de un puesto nuevo | **Se suma el dibujo `iniciop` a la spec parte 2**, con la regla de «Poco texto» (su sección 5). |

## Decisiones del usuario (2026-12-08, lo que quedaba por decidir del bloque 6)

Cerrado por el usuario después del cierre del bloque 6 (D-55 y D-56; `PENDIENTES-FABLE.md` §22). Sin dibujo: se programa con lo ya dibujado.

| # | Pregunta | Decidió |
|---|---|---|
| 17 | Crear una clase extra («Abrir una clase») se parece a «Abrir la clase» (ver la lista de la que sigue, bloque 1) | **Se llama «Agregar una clase»** y el botón de su hoja, «Agregar clase» (D-55). «Abrir la clase» se queda. Los nombres internos (`clases.abrir`, `abrirClase`, `abrir6`) no cambian (sección 6.2, «Agregar una clase»). |
| 18 | «Quién la da» en computadora: si lleva sol y luna, como en celular | **Como está:** con nombres, sin sol ni luna; el sol, la luna y «Libre» son solo de celular (D-55). |
| 19 | Cuántos días hacia atrás se recorren en Clases de celular (el dibujo llegaba al día 1 del mes) | **30**, cualquier día del mes; lo más viejo se ve en computadora, semana por semana (D-55). Cambia la decisión 9. |
| 20 | Dónde va «dónde estás» en computadora | **En toda pantalla que no se abre desde el menú** («Alumnas › Sofía», «Clases › Martes 8 AM»); las del menú no lo llevan (D-55; cambia D-41, que lo ponía solo en Ajustes). Sección 4. |
| 21 | Si «la ✕ regresa siempre de donde venía» (D-56, de la alumna) vale también en el panel | **Sí** (contestado al corregir esta spec): regresa a la pantalla de donde venía; si se llegó directo (liga, aviso de la campana, dirección escrita) y no hay pantalla anterior en el panel, a su pantalla madre. Sección 4: un aviso de la campana se toca con el panel abierto, así que lo que abre regresa a Avisos; directo es una notificación del teléfono o un correo. |

Cerrado por lo ya decidido, sin preguntar (D-55): sin el renglón «Se abre con 5 lugares; se reserva cuando se abra ese día.» (sección 3); el pago repartido se queda como se descubre, tocando otra forma (D-51), y se mira en la prueba a mano; «Marcar como contactada» no va en el 2; las hijas de celular van sin campana (sección 4, ya así).

## Decisiones del usuario (2026-12-08, bloque 7: por dónde se entra a los puestos)

Las cuatro primeras las contestó antes de dibujar y la quinta al cerrar el bloque (D-57; `ELECCIONES-P7.md`); las dos últimas, al corregir esta spec.

| # | Pregunta | Decidió |
|---|---|---|
| 22 | Por dónde se entra a los puestos | **Una pista «Personas \| Puestos» arriba de Permisos.** Es la única entrada a «Agregar un puesto» y a «con qué empieza» (sección 9). |
| 23 | El ícono de un puesto agregado | **Su inicial en el círculo.** Sin campo nuevo; la migración no cambia. |
| 24 | Cuántos puestos aguanta | **Sin tope.** Se dibujó con cinco y se probó con ocho, uno con un nombre de 24 letras. |
| 25 | En qué orden van | **Los tres de siempre y luego los agregados, en el orden en que se crearon.** |
| 26 | Las tarjetas del puesto en Agregar persona con cuatro o más | **Chicas:** ícono o inicial y nombre, sin frase («todo se queda como la recomendación»). |
| 27 | A qué lado de la pista regresa la página del puesto | **A «Puestos»,** de donde se llegó (decisión 21): al tocar «Permisos» en «dónde estás», con la ✕, al guardar con qué empieza y al quitarlo. Solo el «Listo» al crear y «Ver a Sofi» o «Ver a quiénes» llevan a «Personas» con ese puesto en el filtro. |
| 28 | Qué se ve después de «Sí, quitarlo» | **«Listo. Quitamos el puesto de Redes.»,** en «Puestos», ya sin su tarjeta y sin «Deshacer». |

## 1. Alcance

**Entra:**

- El armazón vestido (sección 4).
- Qué cambia en lo que ya está en producción (sección 5).
- Bloque 1, Clases: el día, la semana, una clase, pasar lista, la nota de la clase, la alumna desde la clase, reservar, cambiar y cancelar por ella, y lo de Gerencia: cancelar, mover, cambiar de coach, cerrar un día, volver a abrirlo, agregar una clase y abrir días antes; en celular, los días que ya pasaron y los que las alumnas aún no ven; en computadora, las semanas pasadas (sección 6).
- Bloque 2, Alumnas: la lista, la ficha, el alta, corregir sus datos, la nota, vender con «¿Cómo paga?», devolver una clase, ajustar, deshacer, «Llegó sin reserva» y «Cambiarla de clase» (secciones 7 y 8).
- Bloque 3, Ajustes: la lista, el horario de siempre, los reformers, los paquetes, las políticas, los textos legales, el ícono y Permisos (sección 9).
- Lo que esos ajustes le cambian a la app de la alumna, con sus dos pantallas del bloque 6: Reservar con más de 7 días y aceptar los textos (sección 10).

**No entra:**

- **El Inicio** (bloque 4): parte 2, ola 3c. Con él van «Te esperan», contestar una pausa (bloque 1, p15 y p16: se entra desde «Te esperan»), a quién no le llegó el aviso de una clase cancelada y avisarle a la coach cuando se le mueve o cancela una clase.
- **Caja y Reportes:** sub-proyectos 3 y 4. No aparecen en el menú hasta que existan; cuando lleguen, entran en el lugar dibujado.
- **Todo lo de dinero que no es registrar una venta en mostrador:** sección 8, «Lo que queda para el sub-proyecto 3».
- **El interruptor «Se puede reservar» de cada clase:** no está dibujado; sigue como duda en la sección 11 de la spec 2A.

## 2. Cómo se parte

### Los tres planes (se escriben en la ola 3c)

| Plan | Qué trae | Arranca |
|---|---|---|
| **Hoy y Clases** | Primero las **piezas comunes** (sección 6.1), que se unen a `reservas-2` en cuanto pasan su revisión. Luego todo el bloque 1 (sección 6.2). | Cuando sus condiciones de la ola 4a se cumplan. |
| **Alumnas** (plan en xhigh: trae dinero) | Todo el bloque 2 y el dinero (secciones 7 y 8), más sus entradas desde Clases: «Su ficha» y «Cambiarla» en la hoja de la alumna, «Llegó sin reserva» en la clase (sin botón propio: lo abre «Reservar por una alumna»; sección 7, 2026-12-09), y en reservar por una alumna las ramas «no tiene clases → Vender paquete» y «Es una alumna nueva». | Cuando las piezas comunes estén unidas. |
| **Ajustes** (plan en xhigh: trae «Agregar un puesto», con migración) | Todo el bloque 3 (sección 9), Permisos con lo que viene de Usuarios y «Los puestos son datos» (sección 9: la migración, la página del puesto, «Sin puesto», los cuatro lugares que preguntaban por el puesto y el permiso nuevo), y lo que le cambia a la app de la alumna (sección 10). Las entradas a la página del puesto: la pista «Personas \| Puestos» de Permisos (bloque 7, D-57; sección 9). | Cuando las piezas comunes estén unidas. Sus hojas usan la hoja D-33 (`b1hoja` en `fuente\p3-linea.js`) y sus interruptores el aviso «Listo» con «Deshacer». |

Reglas para que los tres no se pisen:

- Las piezas comunes dejan listos los lugares donde Alumnas pone sus botones dentro de Clases (en la hoja de la alumna, en la clase y en reservar por una alumna). Un botón cuyo destino aún no existe no se ve. Así el plan de Alumnas no reescribe pantallas de Clases: solo enciende sus entradas.
- El registro del menú (`src/components/shell/nav-items.ts`) y el de los renglones de Ajustes (sección 4) los toca cada plan solo para sumar su renglón.
- Cada tarea de pantalla trae su comprobación visual antes de su revisión: captura a 390 y a 1280 junto a la página del dibujo, y además a 1024 y 1440 (`DESIGN_RULES.md` §11).

### Lo que esta spec cambia en las olas

Se escribe en `HOJA-DE-RUTA.md` al aprobarse la spec:

- **La 2b crece.** Además del servidor de ajustes (horario de siempre, reformers, paquetes, políticas, textos legales, ícono), trae: leer la semana; agregar una clase; abrir días antes y que se abran solos; volver a abrir un día; guardar quién canceló una clase y cómo se cerró un día; la lectura de la alumna desde la clase; el horario de siempre con su fecha de inicio (pide migración); cancelar tarde y devolver en un paso; los 6 permisos nuevos con su reparto; el aviso de regla en un texto legal; y lo que la app de la alumna necesita por esos ajustes. Todo en la sección 11.
- **La 3a creció** con la lista de la sección 14 y **cerró el 2026-12-08** (bloques 5 y 6). Lo sumado después, por dónde se entra a «Agregar un puesto» (sección 14, punto 9), cerró el mismo día con el bloque 7 (D-57): no queda nada por dibujar.
- **«Agregar un puesto» va en el plan de Ajustes** (decidido por el usuario el 2026-12-08): los puestos pasan de fijos a datos (migración), así que ese plan se escribe y se revisa en xhigh. Ajusta encima lo que deje la 2b para los tres puestos fijos (`regresarAPuesto`, tarea 5 del plan de la venta) sin cambiar ese plan, y pide un cambio al plan del Inicio (spec parte 2, decisión 16).
- **La 2b, ya aprobada y en ejecución, cambia por el bloque 6** (2026-12-08): abrir una clase a cualquier hora en punto, las faltas de cada clase en la semana, los días de celular y aceptar los textos. Qué tareas de sus dos planes cambian: sección 11, «Lo que el bloque 6 le cambia a la 2b» (y la nota al final de `luma\research\revisiones\plan-panel-ajustes-2026-12-07-ESTADO.md`, para esa sesión).
- **D-55 le cambia a la 2b textos que ya escribió** (2026-12-08): «Agregar una clase» en el nombre del permiso, en el error de carrera y en la spec 2A. Sin servidor nuevo. Sección 11, «Lo que D-55 le cambia a la 2b» (y la misma nota del ESTADO).
- **La ola 3c** escribe los tres planes de arriba más la spec, parte 2.
- **La 4a espera además** a la 3d, paso 3, unida, y a la 3a cerrada. Dentro de la 4a, Alumnas y Ajustes esperan a las piezas comunes unidas.
- **La 3d:** su paso 3 pone lo del armazón que ya estaba dibujado. Lo que esperaba a la 3a ya está dibujado en el bloque 5 (sección 4): «Más», el menú de computadora que se cierra con un botón (ya no hay menú angosto entre 1024 y 1199), la barra «Buscar o ir a…», la campanita, la tarjeta de «Ver como» y la página «sin acceso»; lo pone en su paso 5.
- **El Inicio** (parte 2) se planea en la ola 3c y entra al paquete «Ajustes e Inicio» de la 4a, como dice la HOJA.
- **S1 no cambia:** se cumple con esta spec aprobada y los servidores de Alumnas (1c) y de ajustes (2b) unidos.

## 3. Lo común a todas las pantallas

- **Estados.** Cada pantalla tiene:
  - **Cargando:** con la forma de lo que viene, no un círculo girando.
  - **Error al cargar:** el texto y «Intentar de nuevo», como en el dibujo. Con error, el aviso toma el lugar de los renglones chicos para que la hoja no crezca (bloque 1).
  - **Vacío:** el texto de cada pantalla (abajo).
  - Los textos de vacío y de error son los del dibujo, salvo donde esta spec cita uno: ahí manda la spec (por ejemplo, los vacíos de la lista de Alumnas, sección 7; 2026-12-09). Los que esta spec cita y el dibujo no trae son una propuesta, que la comprobación visual confirma o cambia.
  - **Sin permiso:** la entrada no aparece. Si se llega por la dirección, sale la página «sin acceso», la misma en todo el panel, con el arco y el candado (bloque 5, `sinacc`).
  - **«Ver como»:** se ve lo que vería esa persona y nada se guarda. El servidor nunca escribe en ese modo (`runEquipoAction`); la pantalla sigue lo que ya hace el panel ahí. El aviso de que estás viendo como otra persona va en una tarjeta que flota abajo (bloque 5, `vercomo`).
- **Cuando algo falla, el error va solo** (D-54; `DESIGN_RULES.md` §6). Cuando una acción no se pudo hacer (no guardó, no abrió, no canceló):
  - El error sale dentro de la hoja, sin cerrarla, con el texto del servidor (`UserFacingError`) o el de la hoja, y **toma el lugar de los renglones de apoyo y de las ligas secundarias** de esa hoja (por ejemplo, «Es cortesía: no se cobra»); no se suma debajo de ellos.
  - Se quedan lo que la persona eligió o escribió, el botón para volver a intentar y el de salir.
  - Dice en una frase qué pasó y qué hacer.
  - Vale para todas las hojas y errores de esta spec, en celular y en computadora, aunque los dibujos de los bloques 1 a 5 pongan el error debajo de los renglones: **manda esta regla** (no se vuelven a dibujar; `PENDIENTES-FABLE.md` §20).
- **Poco texto en pantalla** (D-54; `DESIGN_RULES.md` §6):
  - Un renglón de apoyo va solo si sin él alguien se equivoca o pierde algo: no se puede deshacer, cuesta dinero o le llega un aviso a otra persona. Antes de sumarlo se pregunta si el título, el botón o el estado ya lo dicen.
  - No van: el renglón bajo el título que repite el título, la frase que anuncia algo que se descubre al tocar, ni la que explica un estado que ya se ve.
  - En celular va menos texto que en computadora: lo que en computadora cabe como apoyo, en celular se quita primero.
  - No quita los errores, las etiquetas para lector de pantalla ni lo que el dinero o la ley obligan a decir.
  - Los dibujos de los bloques 1 a 5 no se vuelven a dibujar por esto: **manda esta regla**, con la tabla de abajo. La comprobación visual de cada pantalla cuenta su texto de apoyo y dice por qué se queda cada renglón; uno que esta spec no cita se juzga igual.
- **Los renglones de apoyo que esta spec pide**, repasados con la regla (2026-12-08):

  | Dónde | Renglón | ¿Se queda? | Por qué |
  |---|---|---|---|
  | La nota de la clase | «No escribas datos de salud aquí» | Sí | Evita un error con datos de salud |
  | Agregar una clase | «Es solo esta vez; el horario fijo va en Ajustes.» | Sí (`abrir6`) | Evita creer que cambió el horario de siempre |
  | Agregar una clase, en un día que las alumnas aún no ven | «Se abre con 5 lugares; se reserva cuando se abra ese día.» | **No** (D-55; cambiado el 2026-12-08) | El día ya lo dice: en celular, «Sin abrir» en línea fina; en computadora, «Se abre el jueves 17». El usuario quitó sus dos iguales en el bloque 6 |
  | Agregar una clase, en un día que ya ven | «Se abre con 5 lugares y ya se puede reservar» | **No** (nota del usuario) | Se ve en la clase al agregarla |
  | Agregar una clase, bajo el título | «Una clase extra, a la hora que elijas» | Solo en computadora | En celular, sin renglón bajo el título (nota del usuario) |
  | Cancelar la reserva de una alumna | «Su lugar pasa a la lista de espera.» y «Le avisamos a … en su app y por correo.» | Sí | Les llega a otras personas |
  | Agregar una clase, con «Otra hora» abierta | «Las tachadas ya tienen clase.» (hoy, «…ya pasaron o ya tienen clase.»; «ya pasaron» incluye las que ya cerraron su reserva: si la comprobación visual lo ve confuso, «Las tachadas ya no se pueden reservar o ya tienen clase.»), y, si no quedan horas de siempre libres, en su lugar «Las horas del horario normal ya tienen clase. Elige otra.» (hoy, «Las horas del horario normal ya están ocupadas o ya pasaron. Elige otra.»; textos del usuario, 2026-12-11) | Sí (`abrir6`) | Dice por qué no se puede elegir una hora |
  | Cancelar tarde, bajo el título | «Su clase empieza en 8 minutos. Tú decides qué pasa con ella.» | Solo en computadora (D-52) | En celular se quitó |
  | Cancelar tarde, si se abrió a tiempo | «Ya es tarde: si la cancelas, la clase sí se usa de su paquete.» | Sí | Cuesta una clase |
  | Cancelar tarde sin `clases.devolver` | «Regresarle la clase lo decide Gerencia.» | Sí (`regresa6`) | Dice por qué no hay elección |
  | «Abrir ya» | «Las alumnas van a poder reservar desde ahora.» y «Ya abierto, no se puede volver a cerrar.» | Sí (`dias6`) | No se deshace |
  | «Abrir ya», bajo el título, si hay días antes sin abrir | «También se abre el miércoles 16, que va antes.» («…se abren…, que van antes.» con varios) | Sí (`dias6`) | Abre más de lo que se tocó y no se deshace |
  | Reservar a una alumna sin clases | «Véndele un paquete aquí mismo y queda reservada.» | Sí (`vender6`, lo trae el dibujo cerrado) | Dice que vender no la saca de reservar |
  | Aceptar los textos, «¿Salir por ahora?» | «Para seguir usando tu app necesitamos que los aceptes.», «Tus clases reservadas siguen en pie.» y «Al volver a entrar te los enseñamos otra vez.» | Sí (`textos6`) | Salir cierra su sesión |
  | Un día que las alumnas aún no ven | «Las alumnas lo ven desde…» | **No** (nota del usuario) | La línea fina y «Sin abrir» ya lo dicen |
  | La semana en computadora, un día que las alumnas aún no ven | «Se abre el jueves 17» (con «Abrir ya» al lado, para Gerencia) | Solo en computadora (lo trae el dibujo del bloque 1; interpretación de Claude con la regla) | Da la fecha en que se abre, que la línea fina no dice; en celular se quitó |
  | Un día que ya pasó | «Este día ya pasó.» | Sí (`dias6`) | Dice por qué no hay «Agregar una clase» ni «Cerrar este día» |
  | Un día que ya ven, que no es hoy | «Las listas se abren el día de la clase.» | Sí (`dias6`) | Evita buscar cómo pasar lista |
  | Vender un paquete, bajo el título | «Hoy no le quedan clases.», «Le quedan N clases, hasta el ….» o «Tiene Ilimitado, hasta el ….» | Sí, en celular y en computadora (2026-12-09) | Es dinero: dice si todavía tiene clases y hasta cuándo |
  | Vender un paquete, con el paquete elegido | «Empieza hoy y vence el ….» o «Empieza cuando se le acabe el que tiene.» | Sí, en celular y en computadora (2026-12-09) | Es dinero: dice desde cuándo vale y cuándo vence lo que se cobra |
  | «¿Cómo paga?» con una forma | «Recibe los $… en efectivo.», «Cóbrale los $… en la terminal.» o «Revisa que ya te llegaron los $….»; sin forma, «Tú le cobras; aquí queda anotado cómo pagó.» | Sí | Es dinero |
  | Cortesía | «Queda anotado que fue cortesía y que la diste tú.» | Sí | Es dinero |
  | Repartir el pago | Ninguno que lo anuncie | — | Se descubre al tocar otra forma (D-51) |
  | Devolver con el paquete vencido, sin permiso | «Su paquete ya venció. Pídele a Gerencia que se la devuelva.» | Sí | Dice por qué no se puede |
  | El horario de siempre | Qué días y qué clases se quedan como están, con fecha y hora, y que se cambian desde Clases (2026-12-09; era cuántas ya reservaron y que se les avisa) | Sí | Evita creer que cambió lo que las alumnas ya ven o una clase que ya tiene alumnas |
  | Políticas, «Avisarle que su paquete vence» | «También es cuándo sale en Vencen pronto» | Sí | Cambiarlo mueve otra cosa |
  | Textos legales | Que el permiso de salud es provisional | Sí | Lo pide la ley |
  | Agregar persona | «Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla» | Sí | Le llega a otra persona |
  | Agregar persona | «Después puedes afinar sus permisos uno por uno desde su cuenta» | **No** (interpretación de Claude con la regla) | Se descubre en su cuenta |
  | «Su puesto» | «Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden» | Sí | Se pierde algo |
  | La página de un puesto, al cambiar con qué empieza | «Vale para quien invites después. Quien ya tiene cuenta se queda como está.» | Sí (`puesto`) | Evita creer que les cambia a las que ya están |
  | Un puesto nuevo sin nada prendido | «Empieza con todo apagado: prende lo que va a poder hacer.» | **No** (interpretación de Claude con la regla) | Los interruptores apagados y «Todavía no puede hacer nada» ya lo dicen |
  | Quitar un puesto que tiene gente | «Pasa a Sofi a otro puesto y luego lo quitas.» | Sí (`puesto`) | Dice cómo se puede |
  | Quitar un puesto que nadie tiene | «Nadie lo tiene.» | **No** (interpretación de Claude con la regla) | Si alguien lo tuviera, saldría la otra hoja |
  | Quitar un puesto que nadie tiene | «Lo puedes volver a crear cuando quieras.» | Sí (`puesto`) | Evita creer que se pierde para siempre (lo prendido sí se pierde, pero el usuario eligió el 2026-12-08 quedarse con el texto del dibujo) |
  | Un puesto recién creado, sin nadie | «A quien invites aquí empieza con lo que elegiste para el puesto.» | **No** (interpretación de Claude con la regla) | Anuncia lo que se ve al tocar «Invitar a alguien» («Al empezar va a poder») |
  | El Inicio de un puesto sin clases ni alumnas | «Tu panel enseña lo que tu cuenta deja ver» · «Si te falta algo para tu trabajo, pídeselo a Gerencia.» | Sí (`iniciop`; spec parte 2, 5.3) | Sin él, creería que al panel le faltan partes; el usuario lo ve al revisar |
  | Desactivar su cuenta | «Deja de entrar; lo que hizo se queda» | Sí | Evita creer que se borra lo que hizo |
  | Aceptar los textos (la alumna) | «Tus clases reservadas siguen en pie.» | Sí (`textos6`) | Evita creer que pierde sus clases al salir |
  | Aceptar los textos, bajo el título | «Hola, Sofía. Antes de seguir, léelo y dinos si estás de acuerdo.» | Solo en computadora (nota del usuario) | En celular se quitó |
- **«Listo» con «Deshacer»:** tarjeta blanca arriba (pieza común; base compartida, 4.8). Su tiempo lo fija la base compartida. Lleva «Deshacer» solo donde esta spec lo dice.
- **Hojas:** en celular suben desde abajo; en computadora son un cuadro centrado. Forma de D-33: círculo con ícono, título centrado, el boleto de la clase, números grandes, renglones chicos de una línea, pastillas centradas y nada de listas de texto. Si las pastillas son para elegir entre pocas opciones (el motivo, por ejemplo), van en la pista (abajo).
- **Elegir entre pocas opciones: la pista** (D-49; dibujo en el bloque 5, `galeria`, `cuenta` y `persona` en celular). Una pista blanca con línea fina, de orillas redondas; la opción elegida va en una pastilla arena con la letra carbón; las demás, sin fondo. Cada palabra va al centro de su parte. Reemplaza a las pastillas sueltas con la elegida en carbón (`b1-seg`) **en todo el panel**:
  - Clases: la hora; «Solo esta clase / Toda la tarde»; «Todo el día / La mañana / La tarde».
  - La ficha de la alumna: el motivo y los días. Sus tres secciones no van en la pista: se abren (sección 7). El día al reservar tampoco: son más de cinco opciones y va con las flechas de la hoja de reservar (2026-12-09).
  - El horario de siempre, Permisos, Cuenta (el tamaño de la letra), Galería y la cuenta de una persona en celular.
  - **No parte en dos renglones:** si no cabe, va a todo lo ancho o con menos palabras; si aun así no cabe (más de cuatro o cinco opciones), esa elección no es de pista y se resuelve al programar esa pantalla.
  - Los dibujos de los bloques 1 a 4 siguen con pastillas sueltas y no se vuelven a dibujar: **manda esta regla**.
- **Palabras:**
  - «Cambiar de coach», «¿Quién da la clase?»: neutras, no «la coach».
  - Ligas de texto sin subrayar en celular y tableta, como la alumna (D-61, el usuario, 2026-12-11): 14 px, peso 500, con 44 de toque; dentro de una frase, en 600. En computadora tampoco hay raya fija: sale al pasar el mouse.
  - Lo irreversible va en `#a23b2d`; los estados, con ícono, letra y línea fina, nunca en cajas de color.
- **Responsivo:** cada pantalla se revisa a 390, 1024, 1280 y 1440. Si algo no cabe, se quita primero lo secundario (`DESIGN_RULES.md` §6). Container queries donde la pieza vive en columnas de ancho distinto.
- **Regresar deslizando:** en celular, de izquierda a derecha, si hay pantalla anterior. Lo pone el armazón.
- **Movimiento:** sobrio, con la curva única `--e-ui`, y apagado con movimiento reducido.
- **Efectos** (D-47; regla «Efectos donde quepan» de `DESIGN_RULES.md` §6), con Motion:
  - Cada pantalla entra al llegar a la vista.
  - Al tocar, solo se mueve lo que cambió: el interruptor corre, la opción elegida da un brinquito, la cuenta que cambió se nota, lo que se abre entra, el aviso baja y el error se mece una vez. Basta animar al cambiar el estado (`layout` y `AnimatePresence`); «marcar lo que cambió» es solo del prototipo.
  - La hoja y su velo suben al abrirse, no con cada toque de adentro.
  - Al apretar, la pieza se hunde un poco.
  - Solo `transform` y `opacity`, 250 ms o menos; con movimiento reducido no hay nada.
- **Al pasar el ratón** (D-46 y D-47): un renglón que se toca se pinta apenas y su flecha avanza (`b5v-hv-fondo`); la foto se acerca y la tarjeta sube. En todo el panel.
- **Tarjetas en dos columnas** (D-46): cada columna se apila por su lado, sin huecos aunque la tarjeta de junto sea más alta (`cols5`). Vale para Ajustes y para cualquier rejilla de tarjetas de distinto alto.

## 4. El armazón

Lo construye la **3d (base compartida, paso 3; lo del bloque 5, en su paso 5)**. Dibujo: la línea (DzSWGJ… v5); para la campana y «dónde estás», el bloque 3 (p2, p17 y p18); y para «LÜMA» en las secundarias, «Más», el menú que se cierra, la barra de buscar, la campanita, «Ver como» y «sin acceso», el bloque 5 (TYTzfMrd…, `1796715215-9296`; D-45 a D-48).

**Celular:**

- **Pantallas principales:** «LÜMA» y la campana arriba (72 de alto).
- **Pantallas secundarias** (las que se cierran con la ✕): «LÜMA» a la izquierda y la ✕ a la derecha, en el lugar de la campana, **sin campana** (D-45, que corrige el «sin LÜMA» de D-41; dibujo: bloque 5, `ficha` y `avisos` en celular).
- **La ✕ regresa siempre a la pantalla de donde venía** (D-56; que vale también en el panel lo decidió el usuario el 2026-12-08, decisión 21): la ficha de Sofía abierta desde una clase regresa a esa clase; desde Alumnas, a Alumnas; Avisos regresa a la pantalla donde se tocó la campana, y lo que se abre desde un aviso, a Avisos. Regresa como en el historial: la pantalla vuelve como estaba (el día y el lugar donde iba), sin la hoja que estuviera abierta. Si se llegó directo (una liga, una notificación del teléfono, un correo o una dirección escrita) y no hay pantalla anterior **del panel**, va a su **pantalla madre**: la del paso anterior en «dónde estás» (abajo; la ficha de una alumna, a Alumnas; una clase, a Clases en ese día; una pantalla de Ajustes, a Ajustes); la de Avisos, al Inicio. Es la misma pantalla anterior que usa regresar deslizando. Las ✕ de lo que flota encima (hojas, cuadros) solo lo cierran. En computadora las pantallas no llevan ✕: llevan «dónde estás».
- **Barra flotante** en forma de pastilla, que se esconde al bajar y vuelve al subir:
  - Gerencia y Recepción: Inicio, Clases, Alumnas, Más. Caja entra entre Alumnas y Más cuando exista.
  - Coach: Inicio, Mis clases, Mi perfil, Cuenta. «Cuenta» toma el lugar de «Más» (cambia `dockItems`).
  - La barra se arma por permisos, no por puesto, con las partes que le tocan en este orden: Inicio, Clases o Mis clases, Alumnas, Mi perfil, Ajustes y Cuenta (las de `partesDe`, `fuente\p5-cuentas.js`, renglones 19 a 26). **Si son cuatro o menos, van todas; si son más, las tres primeras y «Más»**, que guarda el resto. Caja, cuando exista, entra entre Alumnas y Más (como el dibujo).
  - Así sale lo dibujado: Gerencia y Recepción tienen más de cuatro (Inicio, Clases, Alumnas, Más); la coach, cuatro (Inicio, Mis clases, Mi perfil, Cuenta); Sofi, de un puesto agregado con permisos de Ajustes, tres (Inicio, Ajustes, Cuenta, bloque 5, `iniciop`); una cuenta «Sin puesto», que no tiene permisos, dos (Inicio y Cuenta; **ya no existe, 2026-12-13, decisión del usuario**: toda cuenta lleva puesto salvo Soporte). Una coach con un permiso de Ajustes de más tiene cinco partes: en la barra, Inicio, Mis clases, Mi perfil y «Más», con Ajustes y Cuenta dentro.
- **«Más»** (bloque 5, `mas-cel`, solo celular): una hoja que sube, como la de hoy, con tu cuenta arriba (lleva a Cuenta) y, abajo, lo que no cabe en la barra (Ajustes; Reportes entra cuando exista), «Ver mi página» y «Cerrar sesión». La coach no tiene «Más»: sus cuatro partes caben en la barra; cierra sesión desde Cuenta y ve su página desde Mi perfil (salvo la regla de arriba, si le queda algo fuera de la barra).
- **Regresar deslizando.**

**Computadora:**

- **Menú de 232** con línea fina:
  - Gerencia: Inicio, Clases, Alumnas, Ajustes, Cuenta. Caja y Reportes entran en su lugar dibujado cuando existan.
  - Recepción: Inicio, Clases, Alumnas, Ajustes, Cuenta.
  - Coach: Inicio, Mis clases, Mi perfil, Cuenta.
  - Un puesto agregado: las partes que le tocan, en el orden de la barra (`partesDe`).
- **El menú nace completo (232) en cualquier ancho, también a 1024** (D-46; bloque 5, `angosto-pc`). Junto a «LÜMA» va un botón chico (32, con zona de toque de 44), con el ícono de panel, que lo cierra a íconos con su nombre abajo (96) y lo vuelve a abrir; la pantalla se recorre, el menú no flota encima. Va en todas las pantallas de computadora. Cerrado o abierto es una preferencia de la persona: se queda como lo dejó al cambiar de pantalla.
  - **Ya no hay menú que se achique solo** entre 1024 y 1199.
  - Con el menú abierto, a 1024 el contenido pierde 136: **cada pantalla del panel se revisa a 1024 con el menú abierto** y, si algo no cabe, se quita primero lo secundario (`DESIGN_RULES.md` §6).
- **La barra «Buscar o ir a…»** (D-45 y D-46; bloque 5, `buscador-pc`): chica (mide lo que su texto, unos 220), con borde fino y sin sombra, y su atajo «Ctrl K» pegado al texto, en arena. Va arriba y al centro, en el renglón de la campana, en todo el panel; 108 de aire hasta el contenido (eran 84). Abre el buscador como está construido. En celular no hay.
- **La campana** en su propio renglón, arriba del título, en todo el panel; Alumnas la gana (D-41). En computadora, Avisos se despliega bajo la campana (sección 5).
- **La campanita** (D-48; bloque 5, `campana`), en celular y computadora: sin avisos sin leer no se mueve nunca. Con avisos sin leer se mece solo en dos momentos: al entrar al panel, una vez por sesión (no por pantalla), y cuando sube la cuenta de sin leer con el panel abierto, en la pantalla donde esté; ahí el número da un brinquito. No se mueve al pasar de una pantalla a otra, al regresar ni al abrir algo encima.
- **«Dónde estás»** arriba del título, **en toda pantalla que no se abre desde el menú** (D-55, decisión 20; cambia D-41, que lo ponía solo en Ajustes). Las del menú (Inicio, Clases con su día y su semana, Mis clases, Alumnas con su lista, Mi perfil, Ajustes y Cuenta) no lo llevan. Lo llevan, por ejemplo:
  - una clase abierta: «Clases › Martes 8 AM» (o «Mis clases › …» para la coach);
  - la ficha de una alumna: «Alumnas › Sofía»;
  - las de Ajustes: «Ajustes › Paquetes»; las más hondas, con todos sus pasos («Ajustes › Permisos › Paola»).
  - Lo que flota encima (hojas, cuadros, Avisos bajo la campana) no cuenta como pantalla y no lo cambia.
  - Cada paso, menos el último, lleva a esa pantalla; el último es donde estás. Siempre termina en la pantalla actual. Su forma es la del bloque 3 (p17 y p18).
  - **Con columna derecha** (la clase junto al día, la ficha junto a la lista): el título de la pantalla no cambia («Clases», «Alumnas»); «dónde estás» sale arriba de él solo mientras hay una clase o una ficha abierta, y tocar su primer paso la cierra y deja el día o la lista. La dirección es la que ya tiene cada una (Clases con `&clase=`, sección 6.2; la ficha, como esté construida). Lectura de Claude (lectura 9).
- **Columna derecha** cuando la pantalla la usa (la clase junto al día, la ficha junto a la lista). Si la ficha no cabe junto a la lista, va encima de ella, como en celular, con el mismo «dónde estás» (sección 7; 2026-12-09).
- Las hojas se vuelven cuadro centrado.

**En los dos:**

- **«Ver como»** (bloque 5, `vercomo`): el aviso de que se está viendo el panel de otra persona va en una tarjeta que flota abajo. Nada se guarda (sección 3).
- **«Sin acceso»** (bloque 5, `sinacc`): una sola página para todo el panel, con el arco y el candado.

**Registros:**

- **El menú:** cada destino con su permiso, en `nav-items.ts` (hoy `NAV_ITEMS`):
  - **Clases:** `/panel/clases`, con `clases.ver_todas` o `clases.ver_propias`. Dice «Mis clases» a quien solo tiene `clases.ver_propias`.
  - **Alumnas:** `/panel/alumnas`, con `alumnas.ver`.
  - **Ajustes:** `/panel/ajustes`. Lo ve quien tenga cualquiera de los permisos de sus renglones.
  - **Usuarios** sale del menú.
- **Los renglones de Ajustes:** la 3d arma la página de Ajustes como una lista que sale de un registro, igual que el menú. Cada renglón lleva su grupo, su destino y su permiso.
  - La 3d pone los grupos «Tu página» y «La app y el equipo › Permisos».
  - Cada plan suma los suyos.
  - Un renglón cuya pantalla todavía no existe no aparece.
  - Así, al vestir el armazón, Estudio, Equipo y Galería no se quedan sin lugar.

**Estados:** el armazón no carga datos propios. El número de la campana sale como hoy.

## 5. Lo que ya está en producción

Todo está dibujado en el **bloque 5** (artifact TYTzfMrd…, versión `1796715215-9296`; `ELECCIONES-P5.md` y D-45 a D-49); entre paréntesis, el nombre de su pantalla. Las construye la 3d en su paso 5 (`HOJA-DE-RUTA.md`, fila 3d: «pantallas de producción»), salvo Permisos con las cuentas, que es del plan de Ajustes (sección 2). Mientras se construye, cada pantalla funciona como hoy, con la ropa nueva que le ponga la base (pasos 4 y 5).

| Hoy | Pasa a | Servidor |
|---|---|---|
| Estudio | Ajustes, grupo «Tu página» (`estudio`). Por tarjetas, cada una con «Cambiar» (se edita en lo que se abre encima). Se queda con contacto, dirección, redes y el horario de atención; el horario de clases de la web sale del horario de siempre (bloque 3). En computadora, a la derecha, «Así se ve en tu página» trae solo lo que sale de aquí (WhatsApp, correo, horario e Instagram) y dice que el teléfono y la dirección salen en Contacto (D-47). **«Enlace para reservar» se quita** (respuesta del usuario, LEEME del panel, «Bloque 5… antes de dibujar», punto 6): «Reserva tu clase» de la web lleva a la app | El endpoint de la web lee el horario de siempre: **2b**. «Enlace para reservar» (`enlaceReservas`) hoy lo usan el encabezado y los botones de reservar de la web y lleva a Acuity; la web lo exige (`sistema-check.mjs`). Pasarlo a la app va con la salida de Acuity (**3g**): hasta entonces el campo se queda. **Ningún plan lo trae todavía** |
| Equipo | Ajustes, grupo «Tu página» (`equipo` y `ficha`). Equipo, como está construida: «Por revisar» (lo que propone una coach) arriba, en un renglón chico; el orden se cambia arrastrando de los puntitos en computadora y con «Cambiar el orden» en celular. La ficha de alguien: en celular, «LÜMA» y la ✕; en computadora, a la derecha, su tarjeta como sale en tu página, con la foto grande; abajo, si no tiene cuenta, el renglón «No entra al panel» con «Invitarla», que abre «Agregar persona» (sección 9) | Sin cambio |
| Galería | Ajustes, grupo «Tu página» (`galeria`), como está construida, con «Acomodar» y **sin texto por foto**. Las páginas (Inicio, Clases, Nosotras, Contacto) en la pista; el plano trae las fotos de verdad y la elegida va con marco tierra (D-47) | Sin cambio |
| Publicar | Se queda para «Tu página» (`publicar`): la lista de cambios, cada uno con «Regresar», y lo que se ha publicado (en computadora, el historial a la derecha). En Ajustes, su renglón lleva cuántos cambios esperan; en el Inicio, «Te esperan» lo dice (parte 2). Al guardar en Estudio, Equipo o Galería, el «Listo» dice «Sale en tu página cuando publiques» y trae «Publicar». Lo del bloque 3 que se ve en la web (horario, paquetes) sale **al guardar**, en la app y en la web a la vez, sin pasar por aquí | Sin cambio; la salida al guardar: **2b** |
| Usuarios | Ajustes › Permisos (sección 9: `perm`, `persona` e `invitar`; y bloque 7, `perm7`, `invitar7` y `supuesto7`, `fuente\p7-puesto.js`). Sale del menú. «Ver el panel como…» de cada persona se queda en su cuenta. Las cuentas sin puesto (hoy «Sin rol») y Soporte, como dice la sección 9. **Cambio contra hoy:** hoy `listMembers`, el buscador y `getMember` dejan fuera a la cuenta de Soporte, también para la propia Soporte; ahora, cuando mira Soporte, Permisos enseña su propia cuenta y la abre. El buscador sigue sin ella y el estudio nunca la ve (2026-12-09; manda la sección 9) | Las acciones de `src/app/panel/usuarios/actions.ts`. «Su puesto» y que Soporte se vea a sí misma: sección 9; lo nuevo va en el plan de Ajustes, con la migración de «Los puestos son datos» (sección 9) |
| Configuración (la de la línea de noviembre; en producción no hay pantalla con ese nombre) | Es Ajustes | — |
| Entrar, Olvidé mi contraseña, Poner contraseña, Confirmar correo | Ya dibujados en la línea (D-30). Los viste la base en su paso 4 | Sin cambio |
| Mi perfil | Barra y menú de la coach (`miperfil`). La coach propone su foto y su texto; Gerencia lo revisa en Equipo; sale cuando se publica la página. En computadora, a la derecha, su tarjeta como en tu página | Sin cambio |
| Avisos | La campana (`avisos`). En celular, una pantalla con «LÜMA» y su ✕; en computadora, se despliegan bajo la campana. Los avisos dibujados son de ejemplo | Sin cambio |
| Mi cuenta | Cuenta (`cuenta`), de todos, en dos tarjetas: «Tus datos» y «El panel» (lado a lado en computadora). El tamaño de la letra va en la pista y cambia la pantalla al tocarlo | Sin cambio |
| Buscador de arriba (cuentas y equipo) | **Vuelve** en computadora (D-45 y D-46; `buscador-pc`): la barra «Buscar o ir a…» de la sección 4 lo abre, o «Ctrl K»; el cuadro, como está construido, salvo que sus destinos siguen al menú: Permisos en vez de Usuarios. En celular no hay | Sin cambio |
| «Ver como» | Igual; el aviso, en una tarjeta que flota abajo (`vercomo`, sección 4) | Sin cambio |
| La página «sin acceso» | La misma en todo el panel, con el arco y el candado (`sinacc`) | Sin cambio |

## 6. Hoy y Clases (primer plan)

### 6.1 Las piezas comunes (primeras tareas; se unen al pasar su revisión)

| Pieza | Qué es | Dónde se usa | Dibujo |
|---|---|---|---|
| La hoja D-33 | Forma de la sección 3 sobre la hoja del kit; cuadro centrado en computadora | Todo el panel | bloque 1, p5 a p14 |
| El boleto de la clase | Hora en Young Serif, la coach con su foto (o su inicial), «Cancelada» tachada cuando toca | Hojas de Clases y de Alumnas | bloque 1, p5 y p7 |
| La figura de lugares | Círculos en computadora y reformers en celular, en la semana, en el día y en las hojas; el lugar elegido y los ocupados; en una clase que ya pasó, quién llegó y quién faltó (el que faltó, en aro tierra con cruz) | Clases, reservar, cambiar, «Llegó sin reserva» | bloque 1, p1, p3, p4 y p7; la clase pasada, bloque 6, `sem6` |
| Buscar una alumna | Una sola hoja **alta** (casi toda la pantalla, para que el teclado no tape la lista) en todos sus usos, con las últimas abiertas. Usa `buscarAlumnasAction`: busca por nombre, correo o teléfono, pero su correo y su teléfono solo le llegan a quien tiene `alumnas.ver`; a los demás, solo el nombre y el apellido (2026-12-09) | Reservar por una alumna, «Llegó sin reserva» | bloque 1, p7; bloque 2, p9 |
| La alumna desde la clase | La hoja de una alumna con su paquete, con los lugares listos para «Su ficha» y «Cambiarla» (los enciende el plan de Alumnas) | Clases | bloque 1, p5 y p6 |
| Reservar por una alumna | La hoja de reservar, con los lugares listos para «Vender paquete» y «Es una alumna nueva» | Clases y «Reservarle» de la ficha | bloque 1, p7 y p8; la rama sin clases, bloque 6, `vender6` |
| «Listo» con «Deshacer» | Tarjeta blanca arriba | Todo el panel | línea, v5 |
| La pista | Elegir entre pocas opciones (sección 3, D-49). Reemplaza a `b1-seg`. **No la hace este plan:** es pieza del kit y la hace la 3d en su paso 4 (decidido el 2026-12-08, porque Galería y Cuenta, del paso 5 de la 3d, la necesitan); este plan y los demás la usan | Clases, la ficha de la alumna, el horario de siempre, Permisos, Cuenta, Galería y la cuenta de una persona | bloque 5, `galeria`, `cuenta` y `persona` (celular); valores en `fuente\p5-v2.css`: la pista, `b5x-ps` (hacia el renglón 166), con los colores elegidos (al revés), `b5y-inv` (hacia el 300); el arena de fondo de `b5x-ps` es el que no se eligió |

### 6.2 Las pantallas

Permisos por puesto, como quedaron dibujados (ELECCIONES-P1, «Quién puede qué»):

- **Pasar lista:** solo la coach de la clase. Gerencia corrige; Recepción solo ve.
- **Salud:** la coach de la clase y Gerencia; Recepción nunca. El contacto de emergencia va con la salud.
- **Reservar o cancelar por una alumna:** Gerencia y Recepción.
- **Cancelar, mover, cambiar de coach, cerrar, volver a abrir, agregar una clase y abrir días antes:** solo Gerencia.
- **La coach** solo ve las clases que da ella.

**Las direcciones de Clases** (contrato con el Inicio, decisión del usuario del 2026-12-07; parte 2, sección 10): Clases acepta `?dia=AAAA-MM-DD` (una fecha inválida abre hoy) y `&clase=<id>` (abre esa clase si la persona la ve; si no, solo el día). Las arma una sola función del Inicio (`hrefDeClase`, `hrefDelDia`) y se guardan en los avisos de la campana de la coach, así que **no se cambian**: el plan de Hoy y Clases las respeta y las prueba (una dirección del Inicio abre esa clase; una clase que no ve abre el día; una fecha inválida, hoy).

**El día** (celular p1; computadora p3, con el día a la izquierda y la clase a la derecha)

- **Qué muestra:**
  - Los botones de los días: en computadora, los siete de la semana; en celular se recorren con el dedo (abajo, «Los días en celular»).
  - Las clases del día, cada una con su boleto y su figura.
  - La nota del equipo bajo la hora.
  - Una clase cancelada se queda tachada, con «Cancelada» y la foto en gris; al tocarla dice quién la canceló.
  - Un día cerrado completo queda vacío con «Volver a abrir el día». Si se cerró solo la mañana o la tarde, un renglón lo dice y deja volver a abrirla.
  - **Gerencia ve siempre «Agregar una clase»** (D-50 y D-55; bloque 6, `abrir6`) en cualquier día que no haya pasado, también hoy y en uno sin clases: en computadora es la **última ficha de la rejilla** del día; en celular va **al final del día, junto a «Cerrar este día»**. En un día que ya pasó no salen ninguno de los dos. Abre el cuadro «Agregar una clase» (abajo).
  - En computadora, «Día | Semana» va en su renglón bajo el título.
- **Quién:**
  - Gerencia y Recepción: `clases.ver_todas`.
  - La coach: «Mis clases», `clases.ver_propias`, solo las suyas.
- **Vacío** (`abrir6`, el domingo): «No hay clases este día» («No hubo clases este día» en uno que ya pasó; a la coach, «No das clases este día» o «No diste clases este día»), con «Elige otro día arriba.» o, en un día que el estudio no atiende (horario de atención de Estudio), «El domingo el estudio descansa.» con el nombre de ese día. Gerencia tiene ahí mismo «Agregar una clase», salvo en un día que ya pasó.
- **A 1024:** la foto de la coach se acomoda a su columna. Hoy se sale (`d-ft`, pendientes de Fable §15); se arregla con la regla §6, sin dibujo nuevo.
- **Servidor:** `diaAction(date)`. Volver a abrir: **2b**. Hoy no se guardan en la clase quién la canceló ni si un cierre fue del día, de la mañana o de la tarde (`closeDay` solo escribe en la bitácora): guardarlo va en la **2b**.

**Los días en celular** (bloque 6, `dias6`; D-50)

- **Se recorren con el dedo** hacia los dos lados, con el día elegido a la vista y medio día anterior asomado. Ya no hay pantalla aparte «Lo que viene».
  - **Hacia atrás, 30 días** (decisiones 9 y 19; D-55, cambiado el 2026-12-08: eran 7, y el dibujo llegaba al día 1 del mes), aunque caigan en el mes anterior: el mes de arriba cambia al pasar a él. Lo más viejo se ve en computadora, semana por semana («Semanas pasadas», abajo). Solo en el panel: la app de la alumna no enseña días pasados.
  - **Hacia adelante, hasta el último día ya armado** (lo que el reloj creó: hoy + `abreDias` + 7, sección 11).
- **Una clase de hoy que ya terminó, sin su lista completa** (decisión del usuario, 2026-12-11): mientras a alguna reserva le falte marca, aunque el reloj ya la haya cerrado, su tarjeta dice «5 de 5» y «Ya terminó»; «Llegaron 5», solo con todas marcadas. En su lista cuentan solo las marcadas y la semana no dice cuántas llegaron. Los días pasados siguen con la decisión 10.
- **Un día que ya pasó:** su botón va apagado. Cada clase dice «Llegaron N» («Llegó 1»): **las reservas de la clase menos las faltas** (decisión 10), en el lugar de «N de 5». Abajo, «Este día ya pasó.». No hay «Agregar una clase» ni «Cerrar este día». Una clase pasada se abre como dice «Una clase y pasar lista» (su lista y, con `lista.corregir`, corregirla); el dibujo no lo enseña.
- **Un día que las alumnas aún no ven:** su botón va en línea fina y cada clase dice «Sin abrir», sin renglón «Las alumnas lo ven desde…» (nota del usuario).
  - Gerencia tiene **«Abrir ya»** en el renglón del primer turno del día (junto a «Mañana», o a «Tarde» si no hay mañana). Pide `clases.abrir`.
  - «Abrir ya» pregunta antes, en una hoja: «¿Abrir ya el jueves 17?»; bajo el título, si hay días antes sin abrir, «También se abre el miércoles 16, que va antes.»; el boleto dice «Se abren hoy» y los días; los renglones «Las alumnas van a poder reservar desde ahora.» y «Ya abierto, no se puede volver a cerrar.»; los botones «Sí, abrir ya» y «No, todavía no». Si falla, solo el error: «No se pudo abrir. Revisa tu internet y vuelve a intentar.». Al abrir: «Listo. Las alumnas ya pueden reservar hasta el jueves 17.», sin «Deshacer».
- **Un día que ya ven y no es hoy:** «Las listas se abren el día de la clase.».
- **«Volver a hoy»** va arriba, junto al mes, cuando el día elegido no es hoy (vale para todo Clases de celular).
- **Quién:** todo el que ve Clases; la coach, solo sus clases (en un día pasado sin las suyas, «No diste clases este día»). «Abrir ya», solo con `clases.abrir`.
- **Servidor:** cada día, `diaAction(date)`, que ya trae las reservas tomadas y con falta («Llegaron» se cuenta de ahí). Qué días ven las alumnas y hasta dónde está armado: la lectura de la semana de la 2b (`vistaHasta` y cada día) o una corta; lo decide el plan de Hoy y Clases. «Abrir ya»: abrir días antes, de la **2b**.

**Agregar una clase** (bloque 6, `abrir6`; D-50 y D-55; solo Gerencia)

- **El nombre** (D-55, decisión 17): «Agregar una clase», para no confundirla con «Abrir la clase» (ver la lista de la que sigue, bloque 1), que se queda. El dibujo dice «Abrir una clase»: manda este nombre. Los nombres internos (`clases.abrir`, `abrirClase`, `abrir6`) no cambian; «Abrir ya» y «Volver a abrir el día» tampoco (abren días, no crean clases).
- **Se entra** desde «Agregar una clase» del día (celular y computadora) y desde un hueco de la semana (computadora), que llega con esa hora ya elegida.
- **El horario de siempre es una ayuda, no un límite:** se abre a **cualquier hora en punto, de 6:00 AM a 9:00 PM**.
  - **A qué hora:** primero, las **horas de siempre** de ese día (lectura 3) que están libres, cada una con «De siempre» y la primera ya elegida; «**Otra hora**» abre las demás. Si no queda ninguna de siempre libre, salen las demás de una vez.
  - **Tachadas** (no se eligen): las que ya tienen clase o se encimarían con una (hay un solo salón; una cancelada deja su hora libre) y, hoy, las que ya no se pueden reservar (antes de ahora + `cierraMinutos`; decisión del usuario del 2026-12-08 en la 2b). Las horas van al centro.
  - **Quién la da:** las coaches con su foto; viene elegida la del turno de esa hora ese día. En computadora, con su nombre y «Da la mañana», «Da la tarde» o «Libre» (de ese día), sin sol ni luna (se queda así, D-55, decisión 18). En celular, la foto sin nombre, con un sol si da la mañana ese día, una luna si da la tarde y «Libre» las demás; el título dice «Quién la da · Cami» con la elegida.
  - **El boleto** de arriba dice el día y la hora elegida («Elige la hora» sin ella).
- **Textos:** bajo el título, solo en computadora, «Una clase extra, a la hora que elijas». Los renglones, los de la tabla de la sección 3: «Es solo esta vez; el horario fijo va en Ajustes.» y, con «Otra hora» abierta, el de las tachadas. Sin «Se abre con 5 lugares; se reserva cuando se abra ese día.» (D-55; el día ya dice «Sin abrir») ni «Se abre con 5 lugares y ya se puede reservar».
- **Botones:** en computadora, «Agregar la clase con Cami» y «Mejor no». En celular, «Mejor no», chico, a la izquierda de «Agregar clase», en un renglón (D-55; el dibujo dice «Abrir la clase con Cami» y «Abrir clase»). Sin hora, el botón dice «Elige la hora» y va apagado.
- **Errores** (van solos, sección 3): «No se pudo agregar la clase. Vuelve a intentar.»; si mientras tanto alguien agregó una clase a esa hora, «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.» y esa hora queda tachada; y los del servidor (la hora ya no se puede reservar).
- **Listo:** «Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.» («hoy» si es hoy), con «Deshacer» mientras nadie la haya reservado (sección 11).
- **Permiso:** `clases.abrir`. **Servidor:** agregar una clase, de la **2b** (sección 11, con lo que le cambian el bloque 6 y D-55).

**Una clase y pasar lista** (celular p2; computadora p3, columna derecha)

- **Qué muestra:** las alumnas con su lugar, sus marcas («Llegó», «Faltó», sin marcar), la nota de la clase y, a quien tiene permiso, lo de salud. Los tres puntos de Gerencia llevan a cancelar, mover y cambiar de coach.
- **Reglas:**
  - La lista se abre 30 minutos antes (`listaAbreMinutos`) y se puede marcar hasta que acaba el día.
  - Después, solo con `lista.corregir` y con la clase terminada. Corregir a «Llegó» una falta que ya se le devolvió da «Esa clase ya se le devolvió.».
  - La nota: hasta 140 letras. La escriben y la ven Gerencia, Recepción y la coach de esa clase, por permiso: `clases.nota_todas` en todas las clases que ve y `clases.nota` en las que da (sección 9, «Los puestos son datos»). Al escribirla dice «No escribas datos de salud aquí».
  - La salud para la coach: sus clases de hoy y de los últimos 2 días (`saludDiasAtras`).
- **Permisos:** `lista.pasar`, `lista.corregir`, `clases.nota`, `clases.nota_todas`, `salud.ver_propias` y `salud.ver_todas`.
- **Vacío:** «Nadie ha reservado esta clase.»
- **Servidor:** `claseAction`, `pasarListaAction`, `guardarNotaAction`.

**La semana** (solo computadora, p4)

- **Qué muestra:**
  - Seis tarjetas, una por día, con la foto del estudio y el resumen de la semana arriba. Hoy va en arena.
  - Cada clase con su hora y cinco círculos, o los que den los reformers en uso. Las clases seguidas de una misma coach van bajo su foto.
  - Los días que las alumnas aún no ven van en línea fina, sin relleno, y dicen «Se abre el jueves 17» (tabla de la sección 3).
  - Un turno cerrado dice solo «Cerrado» en su lugar, sin sus clases canceladas ni «Agregar», y el día cerrado lo dice una sola vez; al tocarlo se abre ese día, donde está «Volver a abrir». La coach también lo ve «Cerrado». Una clase cancelada sola sigue tachada (decisión del usuario, 2026-12-11).
- **Solo Gerencia:**
  - **Huecos** (lectura 3): las horas de siempre de ese día que no tienen clase. Tocar uno abre «Agregar una clase» (arriba) con esa hora elegida; ahí «Otra hora» deja elegir cualquier hora en punto de 6:00 AM a 9:00 PM.
  - «**Abrir ya**», en un día que las alumnas aún no ven: sin «Deshacer».
  - «**Abrir ya toda la semana**»: con «Deshacer» (sección 11). Si antes de esa semana queda algún día que las alumnas no ven, el «Listo» dice de qué día a qué día («Listo. Las alumnas ya pueden reservar del lunes 21 al miércoles 23.») y no «hasta el …» (decisión del usuario, 2026-12-11).
- **Quién:** quien ve clases; la coach, solo las suyas. Recepción y la coach no ven los huecos. Abrir pide `clases.abrir`.
- **Semanas pasadas** (bloque 6, `sem6`; D-50):
  - Las flechas de la foto van hacia atrás, semana por semana, sin límite; «Volver a esta semana» regresa de un toque.
  - La foto dice qué semana es («La semana pasada», «Hace dos semanas») y «N clases · llegaron X de Y · N faltaron» (a la coach, «Diste N clases · …»): Y son las reservas y X, las reservas menos las faltas (decisión 10).
  - Los círculos de cada clase enseñan quién llegó y quién faltó (el que faltó, en aro tierra con cruz), con una leyenda arriba; cada día dice «N llegaron · N faltaron» («llegó» y «faltó» en singular; «· N faltaron» solo si alguna faltó). Sin huecos, ni «Agregar una clase», ni «Abrir ya».
  - Con menos de 860 de ancho útil (a 1024 con el menú abierto), se quita la foto de la coach y la hora va arriba de sus círculos.
- **En celular** no hay semana: los días se recorren (arriba, «Los días en celular»); Gerencia agrega una clase desde el día y «Abrir ya» desde un día que las alumnas aún no ven.
- **Servidor:** **2b** (leer la semana, con las faltas de cada clase que ya pasó; agregar una clase; abrir días).

**La alumna desde la clase y cancelar su reserva** (celular p5; computadora p6, cuadro en la columna de la clase)

- **Qué muestra:**
  - Su paquete y su lugar.
  - El teléfono, con dos botones redondos: llamar y WhatsApp. La coach no ve el teléfono.
  - La salud, a quien tiene permiso. Recepción no la ve.
  - «Su ficha» y «Cambiarla»: los enciende el plan de Alumnas.
- **Cancelar a tiempo:** «Sí, cancelar su reserva» / «No, dejarla». Debajo: «Su lugar pasa a la lista de espera.» y «Le avisamos a … en su app y por correo.».
- **A una alumna ya marcada «Llegó» no se le ofrece cancelar** (ni a tiempo ni tarde): decisión del usuario del 2026-12-08, en la 2b (el servidor también lo rechaza).
- **Cancelar tarde** (bloque 6, `regresa6`; D-52):
  - Se elige entre «Se le descuenta (Como dice la política)» y «Se le regresa (Por decisión tuya)». Si la hoja se abrió a tiempo y ya es tarde, sale la elección con «Ya es tarde: si la cancelas, la clase sí se usa de su paquete.».
  - Al elegir «Se le regresa» entra **«¿Por qué?» en la pista** con los cuatro motivos de D-37 (Se enfermó, Error nuestro, Cortesía, Otro), en el lugar del renglón «Su lugar pasa a …», para que la hoja no crezca. El botón dice «Elige por qué» y va apagado hasta elegir; luego, «Sí, cancelar y regresársela». No hay caso de paquete vencido: una reserva que se cancela antes de su clase está dentro de la vigencia de su paquete.
  - Sin `clases.devolver`, una sola opción, «Se le descuenta», con «Regresarle la clase lo decide Gerencia.».
  - Con Ilimitado, una sola opción: «No se le descuenta nada · Cuenta como su clase de ese día».
  - Bajo el título, solo en computadora: «Su clase empieza en 8 minutos. Tú decides qué pasa con ella.» (sin la segunda frase cuando no hay elección). En celular, nada.
  - Si falla, solo el error: «No se pudo cancelar. Revisa tu internet y vuelve a intentar.», en el lugar de los renglones de apoyo; lo elegido (y el motivo) se queda.
- **El aviso:**
  - «Listo. Se canceló la reserva de … y se le regresó su clase.» o «… y la clase se le descontó.».
  - Sin «Deshacer»: el lugar ya pasó a la lista de espera.
  - La devolución tampoco se deshace: se eligió con su motivo dentro de la misma hoja, y en la ficha no hay «Deshacer» (sale solo en el aviso). Si fue un error, Gerencia ajusta el paquete (sección 7).
- **Permiso:** `reservas.alumnas`. Para regresar la clase, además `clases.devolver`.
- **Servidor:** `cancelarPorAlumnaAction` (a tiempo, o tarde y se descuenta). Cancelar tarde y regresar: **2b**. Lo que muestra la hoja (su paquete y su teléfono) no viene en `claseAction`, y la coach no tiene `alumnas.ver` para usar la ficha: una lectura de la alumna desde la clase, con lo que cada puesto puede ver, va en la **2b**.

**Reservar por una alumna** (celular p7; computadora p8, cuadro sobre el día)

- **Qué muestra:** buscar a la alumna (pieza común), elegir la clase y luego el lugar.
- **Casos dibujados:** lugar ganado (alguien lo tomó primero), la alumna sin clases y la clase llena.
- **Sin clases: vender sin salir de reservar** (bloque 6, `vender6`; D-51). Lo pone el plan de Alumnas:
  - La hoja dice «A Regina no le quedan clases para este día» (2026-12-09, con el usuario: cierto también con el paquete vencido, en pausa o el Ilimitado ya usado; sin poder vender, sin más frase), con «Véndele un paquete aquí mismo y queda reservada.», «Venderle un paquete» y «Elegir a otra alumna».
  - Sigue en la misma hoja, en **tres pasos con tres puntitos**: qué paquete («¿Con qué entra Regina?»), en qué lugar («¿En qué lugar?») y cómo paga («¿Cómo paga Regina?», el de la sección 8, con el pago repartido). Cada paso tiene «Regresar». Es el orden de «Llegó sin reserva» (D-38).
  - El botón final nombra las dos cosas: «Ya pagó $…: vender y reservar» (con cortesía, «Es cortesía: vender y reservar»). Nada se guarda hasta ese botón, y se guardan las dos cosas o ninguna.
  - Si falla, solo el error: «No se pudo vender ni reservar. Revisa tu internet y vuelve a intentar.». Al terminar: «Listo. Regina tiene un paquete de 8 clases y quedó en el lugar 4 de las 10:00 AM.», sin «Deshacer» (vender no lo tiene).
  - Servidor: `recibirAlumnaAction` con `llegada: false` (la 1c: vende y reserva en un solo paso, en la ventana de siempre y sin exigir que la clase sea de hoy; si algo falla, no queda nada). Permisos: `reservas.alumnas` y `paquetes.vender` (o `paquetes.cortesia` si es cortesía).
- **«Es una alumna nueva»:** lleva al alta (sección 7).
- **En una clase de hoy que no ha terminado ni está cancelada,** este botón abre el camino de «Llegó sin reserva» (sección 7; 2026-12-09).
- **Desde «Reservarle» de la ficha:** abre esta misma hoja con ella ya elegida.
- **Permiso:** `reservas.alumnas`.
- **Servidor:** `reservarPorAlumnaAction`; al cambiarla, `cambiarPorAlumnaAction`.

**Cancelar una clase** (p9 y p10)

- **Qué muestra:** cuántas alumnas tenía, a quiénes se les avisa y el mensaje opcional («Escribirles un mensaje»).
- **Lo que no va aquí:** a quién no le llegó el aviso se ve en Inicio (parte 2).
- **Permiso:** `clases.cancelar`.
- **Servidor:** `cancelarClaseAction`.

**Mover una clase o cambiar de coach** (p11 y p12)

- **Mover:** otra hora del mismo día, hasta que empieza. Las horas que ya tienen clase salen tachadas.
- **Cambiar de coach:** hasta que termina la clase.
- **Permisos:** `clases.mover`, `clases.coach`.
- **Servidor:** `moverClaseAction`, `cambiarCoachAction`.

**Cerrar un día y volver a abrirlo** (p13 y p14)

- **Cerrar:** una sola pregunta: todo el día, la mañana o la tarde; qué va a pasar; y el mensaje para las alumnas. Las clases que se cancelan salen tachadas. Solo se cancelan las que no han empezado.
- **Volver a abrir:**
  - Las clases cerradas que aún no empiezan vuelven a estar abiertas, **vacías**.
  - A quienes tenían reserva no se les vuelve a reservar: ya se les avisó y se les regresó su clase.
  - No se avisa a nadie.
  - La bitácora guarda el cierre y la reapertura.
- **Permisos:** cerrar, `clases.cancelar` (y `clases.ver_todas`, como pide el servidor); volver a abrir, `clases.abrir`.
- **Servidor:** `cerrarDiaAction` (con `classIds` para la mañana o la tarde). Volver a abrir: **2b**.

## 7. Alumnas (segundo plan)

Dibujo: bloque 2, XwEGCv…. Servidor: el de la ola 1c (`src/app/panel/alumnas/actions.ts`). Ninguna de estas pantallas la ve la coach.

**La lista** (celular p1; computadora p2)

- **Qué muestra:** buscador, filtros y las alumnas, cada una con una sola seña (en el orden que fija el servidor).
- **Filtros (cambiado por la parte 2, 2026-12-07):** son siete (Todas, Sin clases, Vencen pronto, Sin venir, Solo su muestra, En pausa y Nuevas) y van en **un solo botón** (D-43; bloque 4, p5 y p6): en celular abre una hoja con los siete, en computadora se despliega debajo. Su definición, sus ajustes, el orden de las señas y la entrada ya filtrada (`?filtro=`) están en la **sección 4 de la parte 2** (`2026-12-07-panel-reservas-parte-2-design.md`); esta lista los lee de ahí y no cuenta por su lado. Este plan construye el botón y su hoja; el servidor de los dos filtros nuevos es la tarea 1 del plan del Inicio.
- **Permiso:** `alumnas.ver` (Gerencia y Recepción).
- **Vacío:** «Aún no hay alumnas»; por filtro, «Nadie por aquí» y «Ahora no hay ninguna alumna en este grupo.» (bloque 4); sin resultados de búsqueda, «No encontramos a nadie con «…»».
- **Servidor:** `listaAlumnasAction({ filtro, q })`, con los siete filtros.

**La ficha** (celular p3; computadora p4, junto a la lista si caben las dos)

- **Qué muestra:**
  - Su paquete en círculos; el Ilimitado, con su vencimiento.
  - Las acciones: Reservarle, Vender paquete y Ajustar (este, solo Gerencia).
  - Tres secciones que se abren: Sus clases, Lo que ha pasado (las últimas 60) y Sus datos. Van cerradas al abrir, en celular y en computadora (D-36; 2026-12-09).
  - La nota del equipo, de hasta 280 letras. La ven en la lista de su clase todos los que ven esa clase, y nunca la alumna.
- **Lo que ha pasado** enseña el texto que arma el servidor, tal cual: cada venta con quién la hizo, sus formas y sus montos («Ximena le vendió 8 clases · $…: $… en efectivo y $… con tarjeta»; 2026-12-09), y cada devolución y ajuste con su motivo.
- **Si no caben las dos** (el contenido mide menos de 56rem; a 1024 no caben, con el menú abierto, unos 45rem, ni cerrado), la ficha va encima de la lista y toma su lugar, como en celular (2026-12-09).
- **En computadora** cabe en 1280 × 800. Con poca altura (menos de 790), el nombre va junto a la foto (pendientes de Fable §15, «Al construir»).
- **Permisos:** `alumnas.ver`; la nota, `alumnas.nota`; la salud, `salud.ver_todas`. Cada acción sale solo con su permiso: Reservarle, `reservas.alumnas`; Vender paquete, `paquetes.vender` o `paquetes.cortesia` (2026-12-09; qué deja cada uno, sección 8); Ajustar, `saldo.ajustar`.
- **Servidor:** `fichaAlumnaAction`, `historialAlumnaAction`, `guardarNotaAlumnaAction`.

**Corregir sus datos** (dentro de Sus datos, p3 y p4)

- **Qué hace:** corrige nombre, correo y celular.
- **Al cambiar el correo:** se le avisa al correo de antes. Un correo de otra alumna da «Ese correo ya es de otra alumna.».
- **Permiso:** `alumnas.datos`.
- **Servidor:** `corregirDatosAction`.

**Alumna nueva** (p7 y p8)

- **Tres pasos:**
  1. Sus datos, todos obligatorios. El celular va con su lada, en formato internacional (`usePhoneInput`); la lista de ladas es la de la app de la alumna.
  2. El paquete, o «Sin paquete por ahora».
  3. «¿Cómo paga?».
- **Nada se guarda hasta el último botón.**
- Si el correo ya es de una alumna, lo dice antes de seguir (`alumnaPorCorreoAction`).
- **Permiso:** `alumnas.alta`; con paquete, además `paquetes.vender` o, si es cortesía, `paquetes.cortesia`. Sin ninguno de los dos, el alta va sin paquete y en un solo paso, «Darla de alta» (2026-12-09).
- **Servidor:** `darDeAltaAction`. Sin paquete, lleva su `altaId` para no crearla dos veces; con paquete, la venta lleva su `ventaId`, que hace lo mismo.

**Llegó sin reserva** (p9 y p10, encima de Clases)

- **Desde la clase, sin botón propio** (2026-12-09): en una clase de hoy que no ha terminado ni está cancelada, «Reservar por una alumna» abre este camino, y su primer paso se titula «Reservar por una alumna».
- **Cuándo es una llegada** (2026-12-09): solo con la clase ya empezada o su reserva cerrada (`llegada: true`), y va sin aviso a la alumna. Se decide al guardar, no al abrir la hoja. Si la clase aún no empieza y su reserva sigue abierta, es la reserva normal (`llegada: false`): con aviso a la alumna, «Reservó a» en la bitácora y la ventana de siempre.
- **Una sola manera:**
  - Si es nueva: los tres pasos del alta.
  - Si ya es alumna y no tiene clases: salta los datos y va a «Vender paquete».
  - Si tiene clases: se le aparta el lugar. No se marca «Llegó»: pasar lista sigue siendo de la coach.
- **Permisos:** `reservas.alumnas`; si es nueva, `alumnas.alta`; si compra, `paquetes.vender` o, si es cortesía, `paquetes.cortesia`. Sin ninguno de los dos no sale «Es una alumna nueva», y a quien no tiene clases no se le puede reservar («A … no le quedan clases») (2026-12-09).
- **Servidor:** `recibirAlumnaAction`.

**Devolverle una clase** (p11 y p12; con el paquete vencido, p13 y p14)

- **Qué devuelve:** una clase concreta, de las que faltó o canceló tarde, de un paquete de clases (no Ilimitado). El motivo va en un renglón: Se enfermó, Error nuestro, Cortesía u Otro.
- **Con el paquete vencido:** solo Gerencia, que elige 7, 15 o 30 días desde hoy. El paquete queda con exactamente la clase devuelta. Sin ese permiso dice «Su paquete ya venció. Pídele a Gerencia que se la devuelva.».
- **El aviso:** «Listo» con «Deshacer» (sección 8).
- **Permisos:** `clases.devolver`; vencido, `clases.devolver_vencido`.
- **Servidor:** `devolverClaseAction`.

**Ajustar** (p15 y p16)

- **Qué ajusta:** cuántas clases le quedan (de 0 a 200) y cuándo vence. El Ilimitado, solo la fecha. Un paquete en fila no se ajusta.
- **Con el paquete vencido** (2026-12-09): las clases que no usó no regresan. Las clases empiezan en 0, Gerencia las puede subir, y los días que se le suman cuentan desde hoy.
- **Motivo:** Salud o viaje, Corrección, Cortesía u Otro.
- **Errores:** «Tiene una clase el … con ese paquete: no puede vencer antes.», y los de cantidad y fecha que da el servidor.
- **Permiso:** `saldo.ajustar` (solo Gerencia).
- **Servidor:** `ajustarPaqueteAction`.

**Cambiarla de clase** (p17 y p18)

- **Qué hace:** primero la clase y luego el lugar. Con menos de 6 horas, igual que la alumna: no se puede (duda para las dueñas).
- **El aviso:** «Listo» con «Deshacer» (D-37). «Deshacer» la regresa a su clase y su lugar de antes si siguen libres: es volver a cambiarla.
- **Permiso:** `reservas.alumnas`.
- **Servidor:** `cambiarPorAlumnaAction`.

## 8. El dinero

En el 2 el panel **registra** lo que se cobra en mostrador; **no cobra**. Lo que falta del dinero es del sub-proyecto 3.

### Vender un paquete (p5 y p6; en el alta y en «Llegó sin reserva», su último paso)

1. **El paquete:**
   - Solo los que están a la venta.
   - Cada uno con su precio y para qué alcanza.
2. **«¿Cómo paga?»:**
   - Efectivo, Tarjeta en terminal o Transferencia.
   - Se puede pagar con **una, dos o las tres**, cada forma una sola vez y con un monto mayor que cero.
   - La suma debe dar el precio.
   - El botón dice «Ya pagó $…» y se enciende solo cuando la suma cuadra.
   - **Cómo se reparte en pantalla** (bloque 6, `pago6`; D-51): un toque en una forma paga todo con ella. **Se reparte tocando otra forma**: no hay liga ni renglón que lo anuncie. Con dos o tres elegidas:
     - Cada forma va numerada en el orden en que se tocó y lleva su monto.
     - Se escriben las primeras; **la última se llena sola** con lo que falta («Se pone solo») mientras nadie la escriba.
     - Un renglón de estado dice cómo va: «Escribe el primer monto; el otro se pone solo.» («Escribe los dos primeros…» con tres), «Falta escribir un monto.», «Faltan $… para completar los $….», «Sobran $…: revisa los montos.», «Una forma quedó en $0: baja la otra o quítala.» o «Cuadra: los montos suman $….». Es el estado de lo escrito, no un renglón de apoyo: se queda.
     - Mientras no cuadra, el botón dice lo que falta («Falta escribir un monto», «Faltan $…», «Sobran $…», «Revisa los montos») y va apagado; al cuadrar, «Ya pagó $…».
     - Tocar una forma elegida la quita. Con una sola, su renglón de la tabla de la sección 3 («Recibe los $… en efectivo.», etc.).
3. **Cortesía:**
   - Solo Gerencia (`paquetes.cortesia`), con «Es cortesía: no se cobra» en lugar de las formas. **Con el pago ya repartido no se ofrece** (D-51); con una forma elegida, sí.
   - El botón dice «Es cortesía: dárselo» (o lo que nombre la hoja: «… vender y reservar»).
   - Va en $0, sin pagos, y guarda el precio de lista.
4. **Nada se guarda hasta el último botón.**
   - Cada venta lleva su `ventaId`: un doble toque o una red que se cae no cobran dos veces. La misma venta repetida devuelve la primera, sin error.
   - **Tampoco cerrando y volviendo a abrir la hoja** (2026-12-09): si la red se cayó al guardar y no hubo respuesta, la venta queda pendiente, y la misma hoja, al abrirse otra vez para la misma persona (y, desde Clases, en la misma clase) sin recargar la página, usa el mismo `ventaId`; el alta, también su `altaId`. Si la primera sí había quedado, no se cobra otra vez. Desde otra hoja o en otra clase es una venta nueva.
   - Si el mismo `ventaId` llega con otros datos, el servidor no guarda otra venta y contesta «No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».» (`VENTA_REPETIDA`), porque la primera sí quedó. La hoja no enseña ese texto: vuelve a leer la ficha o la clase, avisa «Esta venta ya había quedado guardada.» y se cierra. Igual en las cuatro hojas que venden; el alta sin paquete que ya había quedado (`altaId`), con «Esta alta ya había quedado guardada.» (2026-12-09).
5. **Errores**, dentro de la hoja y sin perder lo elegido ni los montos escritos; cada uno toma el lugar de los renglones de apoyo y de «Es cortesía: no se cobra» (sección 3). Si no se pudo guardar: «No se pudo guardar. Revisa tu internet y vuelve a intentar.». Los del servidor:
   - «El precio de ese paquete cambió. Revísalo antes de cobrar.»: enseña el nuevo.
   - «Ese paquete ya no se vende.»
   - «La clase muestra es una sola vez.», «Ya tomó la clase muestra con otra cuenta…» (trae el nombre de esa cuenta: solo a quien tiene `alumnas.ver`) y «La clase muestra ya se usó con este celular.» (a quien vende sin él; 2026-12-09): además, la hoja vuelve a leer los paquetes y regresa al paso del paquete, con la muestra apagada (2026-12-09).
   - «Elige cómo paga.»
   - «Los pagos no suman el precio del paquete.»
   - «Cada forma de pago va una sola vez.»
   - Sin permiso, el de siempre.
6. **Sin «Deshacer».** Anular o corregir una venta es de Caja (decidido por el usuario el 2026-12-07). Mientras tanto, en el 2:
   - Si quedaron mal las clases y el paquete está vigente y no es Ilimitado, Gerencia lo ajusta con «Corrección».
   - Un paquete en fila no se ajusta hasta que empieza. Un Ilimitado solo cambia su fecha.
   - **La forma de pago, el monto y el paquete vendido no se corrigen:** la venta queda como se guardó. Es un hueco conocido hasta Caja, que debe traer cómo corregir también las ventas del 2. La duda «Deshacer una venta» ya va a la sección 11 de la spec 2A (plan de la 1c).
7. **Qué se guarda:**
   - La venta (`package_sale`): total, precio de lista, si fue cortesía, quién y cuándo.
   - Una línea por forma de pago (`package_sale_payment`).
   - Nada se borra ni se edita.
8. **Qué ve cada quien:**
   - La alumna ve su paquete en la app, sin aviso y sin recibo.
   - El equipo lo ve en «Lo que ha pasado».
- **Permiso:** para cobrar, `paquetes.vender` (Gerencia y Recepción); para dar cortesía, `paquetes.cortesia` (Gerencia). «Vender paquete» sale con cualquiera de los dos. Con solo `paquetes.cortesia` (hoy ningún puesto), el pago empieza en cortesía y sin formas. Vale igual en el alta, en «Llegó sin reserva» y al vender dentro de reservar (2026-12-09).
- **Servidor:** `venderPaqueteAction({ studentId, ventaId, typeKey, pago })`, donde `pago` es `{ cortesia: false, precioVisto, pagos: [{ method, amountCents }] }` o la cortesía.

### Devolver una clase y ajustar el saldo

- No mueven dinero: mueven clases y días.
- Las reglas están en la sección 7 y en el plan del servidor de Alumnas.
- **«Deshacer»** (`deshacerCambioAction`):
  - Dentro de 15 minutos.
  - Con el mismo permiso con que se hizo.
  - Solo si nada cambió después en ese paquete. Si cambió, el servidor lo dice («cambió algo después», «el paquete en fila ya se movió», «la clase se canceló»).
- **Sin aviso a la alumna:** lo ve en Tus movimientos («El estudio te regresó una clase», «El estudio ajustó tus clases»).

### Lo que queda para el sub-proyecto 3

| Qué | Dónde |
|---|---|
| El recibo con folio y el historial de ventas | Caja (paquete 3c) |
| Anular o corregir una venta (también las del 2: forma de pago, monto, paquete) y devolver dinero; créditos | Caja (3c) y corte y reembolsos (3d) |
| «Vender paquete» pasa a «cobrar y dar» | Caja (3c) |
| El corte del día por forma de pago | Corte y reembolsos (3d) |
| Los permisos de cobrar, reembolsar, corte, ver ingresos y códigos; la bitácora del dinero | Base del dinero (3a) |
| Regalos y códigos | 3e |
| Cobrar en línea (pasarela, SPEI, link de pago) | 3b y 3f |
| Los ingresos en Reportes | Sub-proyecto 4 |

**Las ventas del 2 no se pierden.** Quedan con quién, cuándo, cada forma de pago con su monto y su `ventaId`. La base del dinero (3a) decide si las pasa a sus tablas de venta y pago o solo las lee, y el corte las cuenta. El 2 ya trae también las devoluciones y los ajustes (`package_adjustment`): el 3a los toma en cuenta en vez de estrenarlos.

**La clase suelta** es un paquete más (`seed-data`): en el 2 se vende con «Vender paquete», como los demás.

## 9. Ajustes (tercer plan)

Dibujo: bloque 3, GQPPWA…; la lista de Ajustes con «Tu página», Permisos y las cuentas, bloque 5 (TYTzfMrd…, `1796715215-9296`). Servidor: **2b**, salvo Permisos (las acciones de Usuarios). Sus pantallas llevan «dónde estás» en computadora (Ajustes › …). Solo Gerencia cambia. Recepción ve Paquetes y Políticas, sin botones para cambiar nada. La coach no entra.

**Estados de todas:**

- Error al guardar: se queda lo escrito, con «No se pudo guardar. Revisa tu internet y vuelve a intentar.» (el texto del dibujo), en el lugar de los renglones de apoyo de esa hoja (sección 3).
- **Dos personas cambian lo mismo:** la segunda recibe «Alguien cambió esto mientras lo veías.» con lo nuevo a la vista, en vez de borrar el cambio de la otra sin saberlo. El servidor (2b) compara contra lo que se leyó.

**La lista de Ajustes** (bloque 3, celular p1, se entra por «Más»; computadora p2, por el menú; con «Tu página», bloque 5, `ajustes`)

- **Forma** (bloque 5): un grupo por tarjeta, una debajo de otra en celular; en computadora, en dos columnas que se apilan cada una por su lado (sección 3). Al pasar el ratón, el renglón se pinta y la flecha avanza.
- **Grupos:**
  - Las clases: El horario de siempre, Los reformers.
  - Lo que vendes: Paquetes.
  - Las reglas: Políticas, Textos legales.
  - La app y el equipo: Ícono de la app, Permisos.
  - **Tu página:** Estudio, Equipo, Galería, Publicar (bloque 5, `ajustes`; sus pantallas, en la sección 5). «Publicar» lleva cuántos cambios esperan. Recepción, con lo de su puesto, no ve «Tu página».
- Cada renglón sale según su permiso.
- **Vacío:** no hay; quien no tiene ningún renglón no ve Ajustes.

**El horario de siempre** (p3 y p4)

- **Qué muestra:** el horario por turnos (mañana y tarde), con la coach de cada turno y las horas de clase de cada día.
- **Cambiarlo vale desde la fecha que Gerencia elige** al guardar, entre las tres primeras que las alumnas aún no ven (2026-12-09). Un calendario para fechas más lejanas no está dibujado.
- **Lo que las alumnas ya ven no cambia** (2026-12-09): el horario nuevo solo llega a fechas que aún no ven. La hoja dice qué días (los que ya ven) y qué clases (las que ya tienen alumnas) se quedan como están, con fecha y hora, y que se cambian desde Clases; sin número de alumnas ni aviso.
- **Cuántos días ven las alumnas** (`abreDias`, 7 al empezar) se cambia aquí, no en Políticas.
- **El horario de la web sale de aquí** y sale al guardar.
- **Permiso:** `horario.editar`.

**Los reformers** (p5 y p6)

- **Qué muestra:** cada reformer, dónde está y si está en uso.
- **Agregar uno:** cada clase pasa de 5 a 6 lugares. El cupo sale de los reformers en uso.
- **Sacar uno de uso:** primero pregunta. A cada alumna que tenía reserva en él se le avisa para que elija otro lugar. Los casos (clase llena, lista de espera) están en la sección 11.
- **Permiso:** `horario.editar`.

**Paquetes** (p7, en tarjetas como los ve la alumna; p8, en lista con el costo por clase)

- **Qué se hace:**
  - Crear un paquete y dejar de venderlo. No se borran.
  - Cambiar el precio no toca lo ya comprado; si alguien estaba cobrando, le sale el aviso de precio cambiado (sección 8).
  - El recomendado y la clase muestra, como están dibujados.
- **Sale al guardar,** en la app y en la web.
- **Permisos:** cambiar, `paquetes.editar`; ver, `ajustes.ver`.

**Políticas** (p9 y p10)

- **Qué muestra:** 16 reglas por grupos, y desde la parte 2 (sección 4) 18: un grupo nuevo, «Para seguimiento», con «Sin venir» (`sinVenirDias`) y «Nuevas» (`nuevaDias`), con la misma hoja de número que las demás; y en la hoja de «Avisarle que su paquete vence», la línea «También es cuándo sale en Vencen pronto».
- **Los interruptores** cambian al instante, con «Deshacer».
- **Los números** se cambian en una hoja.
- **Si la regla aparece en un texto legal** («hasta 6 horas antes», «10 minutos», «30 días»), la hoja lo avisa al guardar («Los Términos dicen "6 horas"») con un botón a esa sección de Textos legales. El texto no cambia solo.
- **Permisos:** cambiar, `politicas.editar`; ver, `ajustes.ver`.

**Textos legales** (p11 y p12)

- **Qué muestra:** Términos, Aviso de privacidad y el permiso de salud, por secciones.
- **Al guardar** se elige «Solo corregí algo» o «Es un cambio de fondo». Con un cambio de fondo, a las alumnas se les pide aceptarlo al entrar (sección 10).
- El permiso de salud dice que es provisional: falta que lo revise un abogado.
- **Permiso:** `textos.editar`.

**Ícono de la app** (p13 y p14)

- **Qué muestra:** la Ü sobre tierra (la de hoy) y la misma Ü sobre marfil, arena o carbón, con vista previa.
- **Al construir:** confirmar si quien ya instaló la app ve el ícono nuevo sin volver a instalarla.
- **Permiso:** `textos.editar`.

**Permisos** (bloque 3, p15 y p16; con las cuentas, bloque 5, `perm`; absorbe Usuarios)

- **Qué muestra** (bloque 5: «como está construida», con las notas del usuario; `fuente\p5-v2.js`, `permH`; y bloque 7, `perm7`, `invitar7` y `supuesto7`, `fuente\p7-puesto.js`):
  - «Quién entra al panel», **sin buscador**. Arriba, la pista «Personas | Puestos» (D-49; bloque 7, `perm7`; D-57, decisión 22). Permisos abre en «Personas»; al regresar de otra pantalla vuelve como estaba (decisión 21).
  - **«Personas»** es lo cerrado en el bloque 5: en un renglón, el botón de filtro por puesto (el de Alumnas, D-43: Todas, Gerencia, Recepción, Coaches y los puestos agregados, cada uno con cuántas personas) y «Agregar persona». En computadora, la frase va pegada al título y el filtro abre ahí mismo; en celular abre una hoja, que con muchos puestos se recorre.
  - **«Puestos»** trae una tarjeta por puesto: su ícono (los tres de siempre) o su inicial (uno agregado, decisión 23), su nombre, «Empieza con N permisos» («1 permiso»; «todo» si trae todos), que cuenta lo que el puesto trae hoy y no lo que tiene su gente, y quién lo tiene: hasta tres fotos y «+N» con las demás, con «1 persona», «N personas» o «Nadie todavía». Cuentan las mismas cuentas que el filtro. La cuenta de Soporte nunca cuenta en una tarjeta ni sale en sus fotos, mire quien mire, aunque su puesto guardado sea `duena` (abajo, «Soporte queda fuera de esta regla»). Soporte ve «Puestos» como Gerencia, porque tiene `cuentas.gestionar`. Tocar una tarjeta abre «con qué empieza» ese puesto (la página del puesto, abajo). El botón del renglón pasa a «Agregar un puesto». «Sin puesto» y Soporte no son tarjeta. En celular, junto al botón va «N puestos», cuántas tarjetas hay.
  - **Cómo se acomoda arriba:** en computadora, la pista, el filtro y el botón van en un renglón (en «Puestos», la pista y el botón); en celular, la pista a todo lo ancho y debajo el filtro (o «N puestos») y el botón. Las tarjetas de «Puestos», en computadora, de tres en tres cuando el área de contenido mide 900 o más y si no de dos en dos (a 1024, dos con el menú abierto y tres con el menú cerrado); en celular, una por renglón; entran al llegar y al cambiar de lado de la pista. Los valores, de `fuente\p7-puesto.css`.
  - **Un puesto sin nadie:** al filtrar un puesto sin gente, en el lugar de la tabla o la lista va su ícono o su inicial, «Todavía no hay nadie en Redes» e «Invitar a alguien», que abre Agregar persona con ese puesto elegido. Es lo que se ve al crear uno (abajo, «Listo»).
  - **Computadora:** una tabla con Persona, Puesto, Qué puede cambiar, Entró por última vez y Estado. A 1024, con el menú abierto, ya no enseña «Qué puede cambiar» (D-46). Con puestos agregados, la columna «Puesto» mide 132, y 124 en anchos chicos (con los tres de siempre, 92; los valores, de `fuente\p7-puesto.css`), y en «Qué puede cambiar» uno agregado dice lo mismo que en el filtro (abajo, «En el resto de Permisos»).
  - **Celular:** una lista con su foto, su nombre, su correo y su estado.
  - El estado va con ícono y palabra: activa, «Invitación enviada» o «Desactivada».
  - Al tocar a alguien se abre su cuenta (abajo). Los permisos de cada persona ya no se cambian en la lista: se cambian en su cuenta.
  - Cada persona nace con lo de su puesto. 6 grupos y 36 permisos (sección 12).
  - **«Sin puesto» y Soporte** no están en el dibujo final: son respuestas del usuario antes de dibujar (LEEME, «Bloque 5… antes de dibujar», puntos 4 y 5) y se leen sobre la tabla con filtro (lectura 8 de la sección 16):
    - Una cuenta sin puesto sale con el puesto «Sin puesto», y el filtro trae esa opción solo si existe alguna. Su cuenta enseña solo la tarjeta «Paola no tiene puesto» y «No puede hacer nada en el panel hasta que le des uno.», con «Su puesto»: sin los grupos de permisos ni «Regresar a lo de su puesto» (como el dibujo, `persona` sin puesto). Y es así: sin puesto no tiene permisos (decisión 13; «Los puestos son datos», abajo). Si aun así llega un cambio de permiso suyo, `setPermissionAction` lo rechaza con «Dale un puesto primero.». **Ya no existe (2026-12-13, decisión del usuario):** toda cuenta lleva puesto salvo Soporte y la base lo obliga; «Sin puesto» salió del filtro y de la cuenta de una persona (un `?puesto=sin-puesto` viejo cae en «Todas»), y la regla del servidor se queda solo de respaldo.
    - **Soporte:** el estudio nunca lo ve. Solo cuando quien mira es Soporte sale su propia cuenta, con el puesto «Soporte» (y esa opción en el filtro). **Es un cambio contra hoy** (sección 5, renglón de Usuarios).
- **La cuenta de una persona** (bloque 5, `persona`; D-48), al tocarla:
  - **En computadora**, una página completa, con migas Ajustes › Permisos › su nombre. Arriba, «Su cuenta», en una tarjeta con sus acciones en un renglón y, en la orilla, cuándo entró por última vez (o cuándo se mandó la invitación). Debajo, «Lo que puede hacer · N permisos», con los seis grupos a la vista en tres columnas (dos a 1024).
  - **En celular**, una hoja con dos pestañas en la pista, «Su cuenta» y «Permisos · N»; los grupos, en desplegables.
  - **Sus permisos:** se prende o apaga cada uno y cambia la cuenta de su grupo. Lo distinto de su puesto queda marcado («Distinto de Recepción»). Arriba, «Lo de Recepción · N cambios» y, si hay cambios, «Regresar a lo de su puesto», con «Deshacer». Se compara con lo que el puesto trae hoy (decisión 14): si Gerencia cambia con qué empieza Recepción, quien ya estaba no cambia, pero lo distinto sale marcado y «Regresar» la deja como el puesto ahora. El dibujo dice «Empezó con lo de Recepción»; «empezó» ya no sería exacto. Gerencia no se puede quitar a sí misma «Decidir quién entra al panel» (en su propia cuenta va con el interruptor en gris, deshabilitado, y «No te lo puedes quitar a ti» debajo; el dibujo trae solo el candado; 2026-12-09). Con la cuenta desactivada: «No puede entrar. Sus permisos se quedan guardados por si vuelve».
  - **Sus acciones, según su estado:**
    - Activa: «Su nombre y su correo» (una hoja con los dos; si cambia el correo, le llega uno para confirmarlo), «Su puesto», «Ver el panel como…» (solo mira, nada se guarda), «Su ficha del equipo» (ligarla) y «Desactivar su cuenta» («Deja de entrar; lo que hizo se queda»; primero pregunta y dice que se puede activar de nuevo).
    - **Invitación enviada:** volver a mandar la invitación, «Su nombre y su correo», «Su puesto» y cancelar la invitación (primero pregunta: «El enlace que le mandamos deja de servir», «Sí, cancelarla»).
    - **Cuenta desactivada:** volver a activarla («Entra con su misma contraseña»). Si nunca puso contraseña, en su lugar va «Volver a invitarla», que la activa y le manda otra vez la invitación en un paso (2026-12-09; sin dibujo, Fable lo mira al comparar).
    - **Tu propia cuenta:** «Es tu cuenta. Tu nombre, tu correo y tu contraseña se cambian en Cuenta», con «Ir a Cuenta».
    - Y los de toda hoja: guardando y «No se pudo guardar».
  - **«Su puesto»** (nuevo contra hoy): una hoja con todos los puestos, cada uno con lo que hace, y el de hoy marcado. Los tres de siempre llevan su frase dibujada («Su perfil, sus clases, pasar lista y la nota de la clase.», «Todas las clases, reservar por una alumna y contestar pausas.», «Todo en el panel.») **mientras empiecen con lo mismo que su plantilla de fábrica**. Uno agregado, o uno de los tres al que se le cambió con qué empieza, lleva qué partes del panel ve, sin Inicio ni Cuenta (que tienen todos), y cuántos permisos tiene («Ajustes · 3 permisos»); sin ninguna parte más, solo los permisos. Las partes salen de `partesDe` (`fuente\p5-cuentas.js`, renglones 19 a 26), la misma fuente de la barra, del menú y de «Va a ver N partes». «Sin puesto» no se ofrece. Dice «Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden» y el botón «Pasarla a Recepción». Hoy cambiar el puesto (`updateMember`) solo cambia la etiqueta y no toca los permisos. Con cualquier número de puestos, si no guarda, «No se pudo guardar» toma el lugar del renglón «Sus permisos pasan a ser…». **Con cuatro puestos o más** (bloque 7, `supuesto7`): la misma lista, más larga, en el orden de la decisión 25. En computadora, con cinco o más, va en dos columnas y el cuadro mide 720; en celular solo se recorre la lista, y el aviso y los botones se quedan a la vista.
  - **Servidor:**
    - «Su puesto» pide cambiar el puesto y dejarle los permisos de ese puesto en un paso: `updateMemberAction` más «Regresar a lo de su puesto» (`regresarAPuesto`, tarea 5 del plan de la 2b, ajustes de venta), o una acción que haga las dos. Lo decide el plan de Ajustes. Con cualquier puesto que exista, también los agregados («Los puestos son datos», abajo).
    - **Siempre queda quien maneje las cuentas.** «Su puesto», por cualquier camino, cuida lo mismo que `regresarAPuesto` y `setPermission` (`src/lib/permissions/service.ts`), dentro de la misma transacción y con el mismo candado (`lockAccountAdmin`): a quien actúa no se le quita `cuentas.gestionar` («No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.»), y siempre queda al menos una cuenta activa, que no sea Soporte, con `cuentas.gestionar` («Tiene que quedar al menos una persona que pueda manejar las cuentas.»). Si no, la hoja no guarda nada y el error va solo (sección 3). En «con qué empieza» Gerencia, `cuentas.gestionar` no lleva candado (lo decidió el usuario el 2026-12-08): lo cuidan estas dos reglas.
    - Cancelar la invitación es desactivar la cuenta: `setActiveAction`, que ya borra los enlaces mandados (`deleteResetTokens`). Después esa persona sale como «Desactivada», su correo sigue ocupado y volver a activarla no le manda nada. Se le invita otra vez con «Volver a invitarla» (`volverAInvitarAction`, acción nueva del plan de Ajustes; 2026-12-09).
- **Agregar persona** (bloque 5, `invitar`; D-47): su propia página (migas Ajustes › Permisos › Agregar persona), a la que se llega desde «Agregar persona» de Permisos, desde «Invitar a alguien» de un puesto sin nadie (con ese puesto elegido) y desde «Invitarla» en la ficha de Equipo. Arriba dice «Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla». El formulario, con un ícono en cada campo: nombre, correo, «¿Qué va a hacer en el panel?» (el puesto en tarjetas con ícono: Coach, Recepción, Gerencia y una por cada puesto agregado, con su inicial; con tres, como en el bloque 5) y «¿Cuál es su ficha en el equipo?», para cualquier puesto (decisión 12). «Al empezar va a poder»: los seis grupos de permisos con cuántos trae ese puesto, que cambia al tocar otro; en computadora, a la derecha y fijo; en celular, debajo de las tarjetas. Abajo, «Mandar invitación». Servidor: `createMemberAction`.
  - **Con cuatro puestos o más** (bloque 7, `invitar7`; decisión 26): tarjetas chicas, ícono o inicial y nombre, sin frase; de dos en dos en computadora y una por renglón en celular. Lo que hace el puesto se lee en «Al empezar va a poder». Sin «Después puedes afinar sus permisos…», que el dibujo todavía trae (sección 3).
- **Los puestos son datos: «Agregar un puesto»** (bloque 5, `puesto` e `iniciop`; artifact TYTzfMrd…, versión 1796715215-9296; sumado el 2026-12-08 con las decisiones 12 a 16 y las respuestas de antes de dibujar). Va en el **plan de Ajustes**, escrito y revisado en **xhigh** (migración).
  - **Qué es:** un puesto es un nombre y los permisos con los que empieza quien se invite a él. Los tres de siempre (Gerencia, Recepción, Coach) siguen y no se renombran ni se quitan. Gerencia puede agregar otros de cero (el ejemplo es «Redes»), cambiar con qué empieza cualquiera (también los tres), y renombrar y quitar uno agregado.
  - **Quién:** con `cuentas.gestionar` (en el dibujo, solo Gerencia). Sin él, la página es «sin acceso».
  - **Cómo se entra** (bloque 7, `perm7`; D-57): por «Puestos», en la pista de Permisos (arriba). «Agregar un puesto», el botón de «Puestos», abre un puesto nuevo; tocar la tarjeta de un puesto abre «con qué empieza» (en los tres de siempre, con el nombre con candado; en uno agregado, con «Quitar este puesto»). Es la única entrada: no hay liga desde Agregar persona ni desde la cuenta de una persona.
  - **A dónde regresa** (decisión 27): a «Puestos», de donde se llegó, al tocar «Permisos» en «dónde estás», con la ✕, al guardar con qué empieza y al quitarlo. Solo el «Listo» al crear y «Ver a Sofi» o «Ver a quiénes» llevan a «Personas» con ese puesto en el filtro. Si se llegó directo (un enlace, sin pantalla anterior), su pantalla madre es Permisos en «Puestos».
  - **La página del puesto** (`puesto`; migas Ajustes › Permisos › el nombre del puesto):
    - **Puesto nuevo:** «¿Cómo se llama el puesto?» (hasta 24 letras; «Por ejemplo: Redes») y los seis grupos con sus permisos, todos apagados. En computadora, los grupos a la izquierda, cada uno con «N de M», y los permisos del grupo elegido a la derecha; en celular, los grupos en desplegables. Abajo, «Va a ver N partes del panel» y cuáles (las del menú, que se arma por permisos: Inicio, Clases o Mis clases, Alumnas, Mi perfil, Ajustes y Cuenta; aquí sí cuentan Inicio y Cuenta, como en `partesDe`); sin nada prendido, «Todavía no puede hacer nada».
    - **El botón:** «Crear el puesto»; apagado, «Ponle nombre primero» o «Prende algo primero» (un puesto empieza con al menos un permiso). Guardando, «Guardando…».
    - **Errores** (van solos, sección 3): «Ya hay un puesto que se llama así. Ponle otro nombre.», en el campo, y «No se pudo guardar». Como es una página y no una hoja, «No se pudo guardar» sale arriba del botón, en el lugar de «Vale para quien invites después…» (en un puesto nuevo, que no lo trae, en ese mismo lugar); se quedan lo escrito y lo prendido.
    - **Listo:** «Listo. «Redes» ya está entre tus puestos.» y Permisos en «Personas», con ese puesto en el filtro (bloque 7, `puesto` en «Creado»): «Todavía no hay nadie en Redes» e «Invitar a alguien», que abre Agregar persona con ese puesto elegido. Se quita «A quien invites aquí empieza con lo que elegiste para el puesto.» del dibujo (tabla de la sección 3).
    - **Cambiar con qué empieza** (cualquier puesto): la misma página, con sus permisos de hoy. En los tres de siempre, el nombre va con candado: «El nombre de este puesto no se cambia». Abajo, «Vale para quien invites después. Quien ya tiene cuenta se queda como está.». El botón «Guardar» (apagado, «Cambia algo primero»); al guardar, regresa a «Puestos» (decisión 27) con «Listo. Guardamos con qué empieza Recepción.», sin «Deshacer».
    - **Un puesto agregado:** además, el nombre se cambia ahí mismo (mismas reglas) y abajo va «Quitar este puesto», en `#a23b2d`. Cambiar el nombre también cuenta como cambio: prende «Guardar» aunque no se toque un interruptor. Si cambió el nombre, el «Listo» es «Listo. Guardamos «Contenido».», con el nombre nuevo, haya cambiado algo más o no.
    - **Quitar, si alguien lo tiene** (cuentan las activas, las de invitación enviada y las desactivadas; Soporte nunca tiene un puesto agregado, abajo): una hoja «Redes todavía tiene a 1 persona» («…a 2 personas»), «Pasa a Sofi a otro puesto y luego lo quitas.» («Pásalas a otro puesto y luego lo quitas.» con varias), «Ver a Sofi» («Ver a quiénes» con varias) y «Cerrar». Los dos botones llevan a «Personas», en Permisos, con ese puesto en el filtro (el dibujo lleva «Ver a Sofi» a Permisos). Los plurales y «Ver a quiénes» no están en el dibujo: son de Claude (lectura 8).
    - **Quitar, si nadie lo tiene:** una hoja «¿Quitar el puesto de Redes?», con «Lo puedes volver a crear cuando quieras.», «Sí, quitarlo» y «No, dejarlo». Sin «Deshacer»: lo que tenía prendido se pierde. Al quitarlo, regresa a «Puestos», ya sin su tarjeta, con «Listo. Quitamos el puesto de Redes.» (decisión 28).
    - **El nombre:** hasta 24 letras; no repite el de otro puesto (sin distinguir mayúsculas, acentos ni espacios de más) y no puede ser «Soporte», «Sin puesto», «Todas» ni «Coaches» (ya son opciones del filtro).
    - **Dos personas a la vez** (cada error va solo, sección 3, y no se pierde lo escrito ni lo prendido):
      - Invitar a alguien, o darle «Su puesto», en un puesto que otra persona quitó mientras tanto: «Ese puesto ya no existe. Elige otro.», en el lugar de «Le llega un correo…» o de «Sus permisos pasan a ser…»; las tarjetas o la lista de puestos se vuelven a leer.
      - Abrir la página de un puesto que ya no existe (un enlace viejo, o una tarjeta que otra persona acaba de quitar) lleva a «Puestos», en Permisos, con las tarjetas leídas de nuevo, sin error. Guardarla da «Ese puesto ya no existe.», en el lugar de «Vale para quien invites después…», con «Guardar» apagado.
      - Dos Gerencias que guardan con qué empieza el mismo puesto, o lo renombran: la segunda recibe «Alguien cambió esto mientras lo veías.» con lo nuevo a la vista, como todo Ajustes (arriba, «Dos personas cambian lo mismo»).
      - Dos personas que crean o renombran con el mismo nombre a la vez: la base frena a la segunda y le sale «Ya hay un puesto que se llama así. Ponle otro nombre.», en el campo.
      - «Sí, quitarlo» cuando alguien entró al puesto después de abrir la hoja: no se quita (lo frena la llave foránea, abajo) y la hoja cambia a la de «Redes todavía tiene a 1 persona», con lo de hoy.
      - En «¿Quitar el puesto de Redes?», cualquier otro error («No se pudo quitar. Revisa tu internet y vuelve a intentar.») toma el lugar de «Lo puedes volver a crear cuando quieras.».
  - **En el resto de Permisos:**
    - El filtro trae los tres de siempre, los agregados (en el orden en que se crearon), «Sin puesto» si existe alguna y «Soporte» solo para Soporte. Los tres conservan sus textos dibujados («Coaches» en el filtro). Sus frases («Hace todo en el panel», «Clases, alumnas y reservas», «Sus clases y su perfil») siguen la regla de «Su puesto»: valen mientras el puesto empiece con lo mismo que su plantilla de fábrica; si no, y en los agregados, van las partes que ve, sin Inicio ni Cuenta, o, si no ve ninguna más, cuántos permisos tiene («3 permisos»). Uno agregado lleva su inicial en el círculo (decisión 23). «Sin puesto» ya no sale (2026-12-13, decisión del usuario).
    - «Su puesto» y Agregar persona traen todos los puestos (arriba); «Sin puesto» nunca se ofrece.
    - **Orden y tope** (decisiones 24 y 25): primero los tres de siempre y luego los agregados, en el orden en que se crearon. Los tres van Coach, Recepción y Gerencia en las tarjetas de «Puestos», en Agregar persona y en «Su puesto»; en el filtro, como ya estaba (Gerencia, Recepción, Coaches). No hay tope de puestos. Los agregados se ordenan por cuándo se crearon; los tres de siempre tienen su orden fijo en el código, uno en tarjetas y hojas y otro en el filtro. La columna `orden` de la migración (abajo) es la de tarjetas y hojas.
    - **Al programar** (nota de Claude aceptada por el usuario, D-57): el filtro del bloque 5 usa para Recepción y Coach otros íconos (casa y persona) que las tarjetas de «Puestos» y de Agregar persona (teléfono y chispa). Se unifican con los de las tarjetas en todo Permisos. Además, sin revisar en el dibujo (`PENDIENTES-FABLE.md` §24): el teclado y el lector de pantalla de la pista y de las tarjetas, y la hoja del filtro de celular con más de ocho puestos, que se prueban al programar.
    - Cuando cambia con qué empieza un puesto, las cuentas que ya lo tienen no cambian; su cuenta las compara con lo que el puesto trae hoy (decisión 14, arriba en «Sus permisos»).
  - **Sin puesto** (decisión 13):
    - Una cuenta sin puesto **no tiene permisos**, aunque tenga guardados: el servidor la trata como si no tuviera ninguno. La regla vive en un solo lugar, `getUserPermissions` (`src/lib/permissions/service.ts`), y de ahí la toman la sesión, «Ver el panel como…», `assertActorStillCan` e `isManager` (`src/lib/accounts/email-change.ts`); no se repite en cada pantalla. Su barra es Inicio y Cuenta, y su Inicio, «Por ahora, tu panel está en blanco» (spec parte 2, 5.3). Con «Su puesto» empieza con lo de ese puesto. **Desde el 2026-12-13 (decisión del usuario)** ninguna cuenta queda sin puesto salvo Soporte (la base lo obliga, `user_con_puesto`, migración 0026): esta regla se queda solo como respaldo del servidor, y el Inicio en blanco ya no existe.
    - Solo pasa con cuentas que ya existían: **ninguna cuenta del equipo se crea sin puesto**, por ningún camino (Agregar persona, scripts como `crear-duena`, los datos de prueba), y «Su puesto» no deja quitarlo.
    - **Soporte queda fuera de esta regla.** No es un puesto (es la cuenta marcada `support`): conserva sus permisos y su `role` es siempre `duena` (hoy ya lo es: sale con `crear-soporte` de una cuenta hecha con `crear-duena`). Si alguna trae otro o ninguno, la migración y `crear-soporte` le ponen `duena`, nunca la dejan sin puesto. Así nunca tiene un puesto agregado, no estorba al quitarlo y la hoja de quitar nunca la nombra.
  - **Los cuatro lugares que preguntaban por el puesto** (decisión 12) pasan a permisos:
    - **El correo** (quién cambia el de quién, y en Cuenta «Para cambiarlo, contacta a Soporte / Gerencia»): el de quien tiene `cuentas.gestionar` lo cambia Soporte; el de los demás, quien tiene `cuentas.gestionar`. Hoy es «si es Gerencia o tiene `cuentas.gestionar`» (`src/lib/accounts/email-change.ts`, `src/app/panel/cuenta/page.tsx`). Para los tres de siempre casi nada cambia: solo el correo de una Gerencia a la que se le quitó `cuentas.gestionar`, que hoy solo cambia Soporte y después lo cambia cualquiera con ese permiso.
    - **La nota de la clase:** `clases.nota` deja escribirla en las clases que da y `clases.nota_todas` (nuevo, sección 12), en todas las que ve. La lee quien ve la clase y tiene cualquiera de los dos. Hoy una cuenta de Coach la escribe solo en las que da aunque vea todas (decisión del usuario del 2026-12-06); como Coach empieza solo con `clases.nota`, eso sigue igual. «Esta clase no es tuya.» sale a quien tiene `clases.nota` sin `clases.nota_todas`, en una clase que no da (`src/lib/equipo/acceso.ts` y `nota.ts`).
    - **La ficha del equipo:** se le ofrece ligarla a cualquiera, con «Sin ficha» primero, como ya trae Agregar persona; «…y podrá proponer cambios a su bio y su foto» solo si tiene `perfil.proponer`. Sale `ROLES_WITH_CARD` (hoy, solo Coach y Gerencia).
  - **Permisos de versiones futuras** (por ejemplo, los de la Caja): los repartos de `scripts/release.ts` los siguen dando a los tres de siempre; a un puesto agregado y a sus cuentas no les llegan solos: Gerencia los prende. Los lotes, ya con la tabla, miran solo a los tres por su clave (`duena`, `recepcion`, `coach`) **a propósito**; hoy pasa solo porque `toRoleKey` da `null` con cualquier otro. Y `syncCatalog`, en cada versión, sigue sumando a las plantillas de los tres los permisos nuevos de su plantilla de fábrica, sin pisar lo que Gerencia cambió.
  - **El Inicio de un puesto nuevo** (`iniciop`): lo arma la spec parte 2 por permiso, con lo que sumó la decisión 16.
  - **Servidor** (plan de Ajustes):
    - **Migración:** una tabla de puestos con clave, nombre, nombre para comparar, si es de los tres de siempre, orden, y quién y cuándo lo creó.
      - Los tres conservan sus claves (`duena`, `recepcion`, `coach`). Uno agregado recibe una clave que se genera al crearlo: no sale del nombre, no cambia al renombrarlo y nunca es `duena`, `recepcion`, `coach` ni nada de Soporte.
      - El nombre sin repetir lo cuida también la base: el nombre para comparar (sin mayúsculas, acentos ni espacios de más) lo escribe el servidor, como ya hace el buscador sin la extensión `unaccent` (`src/lib/equipo/reservas.ts`), y lleva un índice único. Su choque sale como «Ya hay un puesto que se llama así…».
      - El puesto de cada cuenta (`user.role`, hoy texto libre) apunta a la tabla con llave foránea **`ON DELETE RESTRICT`**: un puesto con gente no se puede borrar, aunque dos personas actúen a la vez. El de las plantillas (`role_template.role`) va con **`ON DELETE CASCADE`**: al quitar un puesto, lo que tenía prendido se pierde. El choque de la llave (código 23503) se convierte en la hoja «Redes todavía tiene a N personas».
      - La migración crea los tres con sus nombres, deja sin puesto a las cuentas (no Soporte) cuyo puesto no sea uno de los tres, borra las plantillas de puestos que no existan y escribe en el registro del despliegue **los nombres** de las cuentas que quedaron sin puesto, no solo cuántas. **El aviso del despliegue con esos nombres se quitó el 2026-12-13 (decisión del usuario):** la 0026 (`user_con_puesto`) ya no deja una cuenta sin puesto salvo Soporte; si quedara alguna, la migración falla, el despliegue se frena y dice que se corra la lectura `scripts/diag-puestos-prod-sin-puesto.ts`.
      - **Antes de la migración**, el plan de Ajustes pide al usuario que corra o apruebe una lectura de producción, solo de lectura, que cuente las cuentas activas, sin contar Soporte, cuyo puesto no es uno de los tres (con su nombre y cuántos permisos tienen; hoy trabajan normal, `src/app/panel/usuarios/page.tsx` ya las enseña «Sin rol»). Esta spec no la corre, y los diagnósticos de producción no los corre un agente. **Si hay alguna, no se despliega sin el OK del usuario**, que decide qué puesto darles.
    - **Sale lo fijo:** `ROLE_KEYS` como lista, `ROLE_LABELS`, `ROLES_WITH_CARD` y `toRoleKey`. El alta, el cambio de puesto, los repartos, la lista de Permisos, el buscador y la bitácora leen la tabla. Además, sin contar las pruebas:
      - el armazón, que enseña el nombre del puesto (`src/app/panel/layout.tsx`, con `ROLE_LABELS`): lo lee de la tabla, si la base compartida (3d) lo sigue enseñando;
      - `ROLE_ORDER` y `cardHint` (que pregunta `role === 'coach'`) en `catalog.ts`;
      - `extrasForRole` y `missingForRole` (`describe.ts`) y `getAllRoleTemplates` (`service.ts`, que hoy solo lee los tres), con el tipo `RoleKey`;
      - `RoleKey` dentro de `Equipo` (`src/lib/equipo/acceso.ts` y `sesion.ts`) y `toRoleKey` en `member.ts`;
      - el puesto que viene elegido en el alta (`'coach'`, `new-member-form.tsx`);
      - la etiqueta de la bitácora («Agregó a X (Coach)», `src/lib/accounts/service.ts`), que sale del nombre de la tabla;
      - los filtros escritos a mano de Usuarios (`users-view.tsx`) y `ROLE_NORMAL` (`permissions-card.tsx`), que se van con Usuarios.
      - La plantilla de fábrica (`DEFAULT_ROLE_TEMPLATES`) queda solo para los tres: la escribe `syncCatalog` la primera vez y, en cada versión, le suma los permisos nuevos (arriba, «Permisos de versiones futuras»).
    - **Acciones nuevas**, con `cuentas.gestionar` y bitácora: crear un puesto, cambiar con qué empieza, renombrar uno agregado y quitarlo. Quitar cuenta a su gente antes, para enseñar la hoja; lo que de verdad impide quitar un puesto con gente es la llave foránea (arriba), no ese conteo. Invitar o dar «Su puesto» valida contra la tabla, no contra una lista fija (hoy `createMember` usa `z.enum(ROLE_KEYS)`), y un puesto que ya no existe da «Ese puesto ya no existe. Elige otro.».
    - **«Su puesto» y `regresarAPuesto`** aceptan cualquier puesto que exista y cuidan que siempre quede quien maneje las cuentas (arriba, en «Su puesto»). La tarea 5 del plan de la venta de la 2b escribe `regresarAPuesto` con `toRoleKey`, así que con un puesto agregado daría «Sin puesto»: el plan de Ajustes lo ajusta encima; el plan de la 2b no cambia.
    - Además: el permiso nuevo con su plantilla y su reparto (sección 12), los cuatro lugares de arriba, «sin puesto, sin permisos» en `getUserPermissions` (con Soporte fuera) y el rechazo de `setPermissionAction` a una cuenta sin puesto.
- **Permiso:** `cuentas.gestionar` (también para los puestos).
- **Servidor:** las acciones de Usuarios que ya existen (`createMemberAction`, `resendInviteAction`, `changeEmailAction`, `linkTeamMemberAction`, `setActiveAction`, `setPermissionAction`, `updateMemberAction`), con las plantillas de puesto que ya existen («Volver a lo normal» es «Regresar a lo de su puesto»). Lo de los puestos como datos, arriba («Los puestos son datos», su servidor). Si «Regresar a lo de su puesto» de una vez pide una acción nueva, va en la 2b.

## 10. En la app de la alumna (dentro del plan de Ajustes)

- **Reservar con más de 7 días abiertos** (bloque 6, `cal6`; D-53), con la ropa de la alumna. Hoy son 7 fijos (2c).
  - Sigue siendo la lista de los días que se pueden reservar, no un calendario de mes. Con 7 días se ve igual que hoy.
  - Con más, la tira se desliza con el dedo y **el último día se asoma cortado** en la orilla; el mes de arriba cambia al deslizar (al llegar a enero, «Enero 2027»); **«Hoy»** sale junto al mes cuando el día elegido no es hoy y regresa de un toque. En computadora, flechas a los lados de la tira (la de atrás, apagada al principio).
  - Aguanta todos los días que abra `abreDias` (hasta 60; el dibujo se probó con 30). No enseña días pasados.
- **Aceptar los textos tras un cambio de fondo** (bloque 6, `textos6`; D-53; decisión 11 del usuario), con la ropa de la alumna:
  - Sale **al entrar**, a pantalla completa, cuando Gerencia guardó Términos o Aviso de privacidad como «Es un cambio de fondo» y ella aún no acepta la versión nueva. Mientras no acepte, es lo único que ve de su app (sección 11).
  - El título: «Cambiamos nuestros términos» (o el texto que cambió) o, con dos a la vez, «Cambiamos dos de nuestros textos». En computadora, bajo el título, «Hola, Sofía. Antes de seguir, léelo y dinos si estás de acuerdo.»; en celular, sin saludo.
  - Una tarjeta por texto que cambió, con **los nombres de las partes que cambiaron** (sin explicarlas ni frase de qué cambió; no hay campo nuevo en Ajustes: el bloque 3 no cambia) y desde cuándo vale.
  - «**Leer el texto completo**» abre el texto entero, con «Vale desde el 9 de diciembre de 2026» bajo el título y cada parte que cambió marcada con su ícono y «Cambió»; se cierra con «Cerrar».
  - «**Acepto**» («**Acepto los dos**» con dos), sin casilla ya marcada; debajo, «Tus clases reservadas siguen en pie.». Al aceptar: «Gracias, Sofía. Ya puedes seguir.» y entra a su app.
  - «**Escríbenos**» (el mismo de su app) y «**Ahora no**»: pregunta «¿Salir por ahora?», con «Para seguir usando tu app necesitamos que los aceptes.», «Tus clases reservadas siguen en pie.» y «Al volver a entrar te los enseñamos otra vez.»; «Regresar a leerlos» o «Salir de mi cuenta», que cierra la sesión.
  - Si no se pudo guardar, solo el error («No se pudo guardar. Revisa tu internet y vuelve a intentar.»), en el lugar de «Tus clases reservadas siguen en pie.».
  - En computadora, a la izquierda el título y los botones; a la derecha, las tarjetas.
- **Lo que ve por los ajustes:**
  - Los días abiertos.
  - El cupo según los reformers.
  - Los paquetes a la venta.
  - Las reglas.
  - El ícono.
  - El aviso cuando un reformer sale de uso o el horario cambia en días que ya reservó.
- **Regresar deslizando** (D-41) en la alumna va con «Correcciones de diseño en lo ya construido», no aquí.

## 11. El servidor que falta (ola 2b)

Los nombres son sugeridos; el plan de la 2b los fija. Todo con `runEquipoAction` (nunca en «Ver como»), con su permiso comprobado en el servidor y en la bitácora.

| Qué | Reglas |
|---|---|
| **Leer la semana** | De lunes a sábado, las seis tarjetas del dibujo; si algún día el horario trae domingo, se decide con su dibujo. Cada clase con hora, coach, ocupados y cupo, y si está cancelada. Cada día dice si las alumnas ya lo ven y, si no, cuándo se abre. Para Gerencia, los huecos (las horas de siempre de ese día sin clase; lectura 3). En una clase que ya pasó, además cuántas faltaron (bloque 6, `sem6`; las que llegaron son las reservas menos las faltas). Cualquier semana, también las pasadas. La coach recibe solo sus clases. |
| **Cómo se arma la semana** | Lo que ven las alumnas no cambia de definición: de hoy a hoy + `abreDias` (con 7, de martes 1 a martes 8; spec 2A, decidido el 2026-12-01), más los días que Gerencia abra antes. Cada día, al empezar el día en la hora del estudio, la ventana avanza uno. El reloj crea las clases hasta hoy + `abreDias` + 7 (con 7, 15 días; la spec 2A decía 14), para que Gerencia vea la semana que sigue antes de que se abra; `abreDias` acepta hasta 60 y el reloj lo sigue. El equipo sí puede reservarle a una alumna en una clase ya creada aunque ella aún no vea ese día (decidido por el usuario el 2026-12-07, respuesta 6 a la revisión de la 2b; tarea 3 del plan de la semana). Al bajar `abreDias`, los días ya abiertos y sus reservas se quedan: solo se deja de abrir hasta alcanzar el número nuevo. |
| **Agregar una clase** (`clases.abrir`; D-55: en pantalla ya no se dice «abrir») | **A cualquier hora en punto de 6:00 AM a 9:00 PM** (D-50; cambiado el 2026-12-08: ya no se limita al horario de atención), con la hora y la coach que elige Gerencia. No se puede donde ya hay clase o se encimaría con una (un solo salón) ni, hoy, a una hora que ya no se puede reservar. Si otra persona agregó una a esa hora en medio, el error dice «Alguien acaba de agregar una clase a las …. Elige otra hora.». Para el cuadro, cada día da sus horas de siempre libres (lectura 3), las horas ocupadas y quién da la mañana y la tarde (el sol y la luna). El cupo sale de los reformers en uso. Es solo esa vez y no toca el horario de siempre. Si el día ya está abierto, se puede reservar desde ese momento. «Deshacer» mientras nadie la haya reservado. |
| **Abrir días antes** (`clases.abrir`) | «Abrir ya» abre ese día y los anteriores que falten, sin «Deshacer». «Abrir ya toda la semana» abre los días de esa semana; su «Deshacer» cierra de nuevo los que nadie ha reservado, y los que ya tienen reservas se quedan abiertos. |
| **Volver a abrir un día, la mañana o la tarde** (`clases.abrir`) | Las clases cerradas que aún no empiezan vuelven a estar abiertas, vacías. No se reserva a nadie ni se avisa a nadie. La bitácora guarda las dos cosas. |
| **Cancelar tarde y regresar la clase** (`reservas.alumnas` + `clases.devolver`) | En un solo paso: cancela como `cancelarPorAlumnaAction` con `expected: 'tarde'` y deja la devolución como `devolverClaseAction`, con su motivo. Si algo falla, no pasa nada. El lugar pasa a la lista de espera y el aviso a la alumna es el de siempre al cancelar. No aplica al Ilimitado. |
| **El horario de siempre** (`horario.editar`) | Por turnos, con la coach de cada turno. Se guarda con la fecha desde la que vale: hoy `schedule_slot` no la tiene, así que **pide migración**. **Esa fecha es una que las alumnas aún no ven** (regla del usuario del 2026-12-08, ya en el plan de la 2b; aquí, 2026-12-09): lo que ya ven se cambia clase por clase desde Clases. Desde esa fecha, las clases ya creadas se comparan con el horario nuevo: **lo ajustado a mano esa semana gana** (otra coach, clase movida, clase extra o cancelada) y **una clase con alumnas no se toca**. De las demás, una que sigue en su día y turno con otra hora se mueve, como «Mover una clase»; una que solo cambia de coach, la cambia; una que desaparece se cancela; una hora nueva crea su clase (si se encimaría con una clase con alumnas, no se guarda y dice cuál). Un día posterior que ya ven, porque se abrió antes, se queda como está. A las alumnas no se les avisa, porque ninguna clase suya cambia; a la coach, sí. Si la fecha cae más allá de lo creado, solo se guarda. `abreDias` vive aquí. Al guardar se reconstruye la web (deploy hook). |
| **Los reformers** (`horario.editar`) | Agregar y sacar de uso. El cupo de las clases sale de los que están en uso. Sacar uno vale para las clases que aún no empiezan. Cada reserva en ese reformer pasa al primer lugar libre de su clase y a la alumna se le avisa para que elija otro si quiere. Si su clase no tiene lugar libre, esa reserva se cancela y se le regresa la clase, con aviso. Una oferta de la lista de espera que apartaba ese reformer pasa a otro lugar libre o, si no hay, se retira. |
| **La alumna desde la clase** | Una lectura para la hoja de la alumna en Clases: su paquete, para quien ve la clase; su teléfono, para todos menos la coach; su salud, por permiso. |
| **Quién canceló y cómo se cerró** | Se guarda en la clase quién la canceló y si el cierre fue del día, de la mañana o de la tarde, para pintarlo y para volver a abrir. |
| **Textos de fondo pendientes** (decisión 11; cambia la regla 9 del plan de la venta) | Mientras la alumna no acepta la versión nueva de Términos o del Aviso de privacidad, al entrar a su app solo ve la pantalla para aceptarla (sección 10). Sus reservas, lo que el equipo hace por ella y lo que la coach ve de su salud siguen igual. Al guardar un cambio de fondo se guarda, con la versión, desde cuándo vale y **qué partes cambiaron** (los títulos de las secciones que no son iguales a la versión anterior), para enseñar sus nombres y marcarlas. Una acción para aceptar la versión vigente de uno o de los dos textos a la vez, que guarda cuál aceptó y cuándo. Esos dos textos no llevan aviso en la campana: la pantalla ya lo dice al entrar. El permiso de salud no entra a esta pantalla (no está dibujado): un cambio de fondo en él sigue como dice el plan de la venta. |
| **Paquetes** (`paquetes.editar`) | Crear, cambiar y dejar de vender, sin borrar. Lo ya comprado guarda su precio. Al guardar se reconstruye la web. |
| **Políticas** (`politicas.editar`) | Las 16 reglas (18 con `sinVenirDias` y `nuevaDias`, que ya crea la tarea 1 del plan del Inicio; la 2b solo los deja cambiar). Los interruptores, con «Deshacer». Un mapa fijo de qué regla aparece en qué sección de los textos legales, para el aviso. |
| **Textos legales e ícono** (`textos.editar`) | Al guardar, «Solo corregí algo» o «Es un cambio de fondo». Uno de fondo sube la versión que la alumna debe aceptar al entrar. El ícono, entre las cuatro opciones. |
| **Ver Paquetes y Políticas** (`ajustes.ver`) | Lectura para Recepción. |
| **Dos personas a la vez** | Cada guardado manda la marca de lo que leyó. Si cambió, contesta «Alguien cambió esto mientras lo veías.» con lo nuevo. |
| **Los 6 permisos** | En el catálogo, en las plantillas (sección 12) y en el reparto a las cuentas que ya existen, como los 12 del panel (`src/lib/permissions/reparto.ts`). |
| **El horario de la web** | El endpoint público lee el horario de siempre; Estudio conserva solo el horario de atención. |

### Lo que el bloque 6 le cambia a la 2b (2026-12-08)

Los dos planes de la 2b ya estaban aprobados y en ejecución (`2026-12-07-panel-ajustes-semana.md`, en `reservas-panel-ajustes`, y `2026-12-07-panel-ajustes-venta.md`, en `reservas-panel-ajustes-venta`). Esta spec no los toca: la sesión de la 2b los ajusta con el usuario. Lo que cambia, por tarea (los estados son los de cuando se escribió esta tabla; los de hoy, en la tabla de D-55, abajo, y en el ESTADO de la 2b):

| Plan y tarea | Estado al 2026-12-08 | Qué cambia |
|---|---|---|
| Semana, **tarea 6** (abrir una clase; `huecos.ts`, `clase-extra.ts`) | Hecha (`34c445f`, arreglos en `76ec0e6` y en la 1.8) | `abrirClase` ya no pide que la hora quepa en el horario de atención (`cabeEnAtencion`): acepta cualquier hora en punto de 06:00 a 21:00 (la última clase empieza a las 9:00 PM). Sigue sin encimarse, con la coach libre, hoy solo si aún se puede reservar y hasta lo armado. `huecosDelDia` pasa a dar las horas de siempre de ese día sin clase (lectura 3), no las del horario de atención. Error de carrera: «Alguien acaba de abrir una clase a las …. Elige otra hora.» (con D-55, «agregar»; abajo). Se quita el rechazo «Ese día el estudio está cerrado.» y su prueba del domingo: Gerencia abre una clase también el día que el estudio no atiende. Cambian con ello la regla 7 del encabezado del plan y la firma de `huecosDelDia` (ya no recibe el horario de atención). |
| Semana, **tarea 8** (leer la semana; `semana.ts`) | Hecha y traída (`ac2a93e`) | `huecos` con la definición nueva. Cada clase que ya pasó suma cuántas faltaron (`attendance`/`status` falta), para «llegaron X de Y · N faltaron». Lo que pide el cuadro de abrir: las horas de siempre de cada día (para «De siempre») y quién da la mañana y la tarde; si no sale de aquí, una lectura corta para el día (también la usa celular, que no tiene semana). La regla del domingo (decisión (2) de la sesión 5 de la 2b) no cambia. |
| Semana, **tarea 15** (acciones de Clases y Ajustes) | Sin hacer | La acción de abrir una clase con la regla nueva y su error amable; si hace falta, la lectura corta del día. |
| Semana, **tarea 16** (Postgres: lo que se encima) | Sin hacer | Las pruebas de abrir una clase ya no usan el horario de atención como límite: a las 6:00 AM y a las 9:00 PM se abre; a las 5:00 AM, a las 10:00 PM y a una hora no en punto, no. |
| Semana, **tarea 17** (la spec 2A) | Sin hacer | En «El reloj» y donde diga «clase extra»: Gerencia abre una clase a cualquier hora en punto de 6:00 AM a 9:00 PM. |
| Venta, **decisión 6 y tarea 3** (textos legales) | Sin hacer (tanda F) | La regla 9 cambia (decisión 11): Términos y Privacidad con un cambio de fondo **se aceptan en la pantalla al entrar**, no solo con un aviso. Lo de la sección 11, «Textos de fondo pendientes»: guardar qué partes cambiaron y desde cuándo; la lectura de lo pendiente de una alumna; aceptar (uno o los dos); y que la app de la alumna, con algo pendiente, solo enseñe esa pantalla. El aviso `textos_cambiaron` queda solo para el permiso de salud. Sus pruebas de que no hay nada que aceptar («No tienes que hacer nada.») se vuelven al revés, y su punto 3 deja de escribir en la spec 2A «No tiene que aceptar nada». |
| Venta, **tarea 7** (acciones) | Sin hacer | Las acciones de la alumna para leer lo pendiente y aceptar (o, si el plan lo prefiere, van con la tarea 3). |
| Venta, **tarea 9** (cierre y spec 2A) | Sin hacer | En la spec 2A, Textos legales: un cambio de fondo pide aceptarlos otra vez al entrar (ya lo dice la sección 13 de esta spec). Se quita su punto 9 (la nota de que esta spec estaba atrasada): ahora la que cambia es la 2b. |

Lo demás del bloque 6 no pide servidor nuevo: «Llegaron N» se cuenta con `diaAction`; los días que ya ven y lo armado salen de la tarea 3 y la 8; «Abrir ya» es la tarea 7; cancelar tarde y regresar es la tarea 9; vender dentro de reservar usa `recibirAlumnaAction` de la 1c; el pago repartido, `venderPaqueteAction`, que ya acepta de una a tres formas.

### Lo que D-55 le cambia a la 2b (2026-12-08)

Solo textos que se ven: crear una clase extra se llama «Agregar una clase» (decisión 17). No cambian las claves, los nombres internos ni las reglas. Esta spec no toca los planes; la sesión de la 2b los ajusta. Estado al 2026-12-08 según `luma\research\revisiones\plan-panel-ajustes-2026-12-07-ESTADO.md`:

| Plan y tarea | Estado | Qué cambia |
|---|---|---|
| Semana, **tarea 1** (los seis permisos) | Hecha | El nombre de `clases.abrir` en `catalog.ts` y en `groups.ts`: «Agregar una clase o abrir un día antes» (era «Abrir una clase o un día antes»); su descripción larga empieza «Agrega una clase fuera del horario de siempre…»; en `describe.ts`, «agregar una clase o abrir un día antes» y la forma corta de la lista de Usuarios, «agregar clases y abrir días» (era «abrir clases y días»). Y las pruebas que citan el nombre (`permissions-ajustes.test.ts`, también la de la forma corta, y, de la 6b, el título de una prueba en `equipo-cuadro-abrir.test.ts`). |
| Semana, **tarea 6** (agregar una clase en un hueco) | Hecha | La frase que se guarda al agregarla (`abrir.ts`, «Abrió una clase extra el …»), que sale en el Inicio en «Lo último que pasó», pasa a «Agregó una clase extra el … con …»; su prueba en `equipo-abrir-clase.test.ts`. |
| Semana, **tarea 6b** (a cualquier hora en punto) | Hecha y traída | `alguienAbrio` (`clase-extra.ts`) dice «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»; sus pruebas, igual (`equipo-abrir-clase.test.ts`). El nombre de la función puede quedarse. |
| Semana, **tarea 15** (acciones de Clases y Ajustes) | Hecha y traída | La prueba que espera el error de carrera (`equipo-acciones-ajustes.test.ts`) pasa al texto nuevo. |
| Semana, **tarea 17** (la spec 2A) | Hecha y traída (falta su batería) | En la spec 2A, «Abrir una clase aparte (extra)» y su error pasan a «Agregar una clase aparte (extra)» y «Alguien acaba de agregar una clase a las …». El resto de la spec 2A puede decir «abrir una clase» donde habla del servidor, pero lo que se cita como texto de pantalla va con «agregar». |

Las pantallas (el botón del día, la hoja y sus errores, sección 6.2) son del plan de Hoy y Clases, que aún no se escribe. Los 30 días hacia atrás de celular no piden servidor nuevo: cada día se lee con `diaAction`. «Dónde estás» y la ✕ son del armazón (la 3d, sección 4).

## 12. Permisos

Los 6 nuevos, aprobados por el usuario el 2026-12-07 (pasan a la memoria `luma-permisos`):

| Clave | Texto en Permisos | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `clases.abrir` | Agregar una clase o abrir un día antes (D-55; era «Abrir una clase o un día antes») | sí | no | no |
| `ajustes.ver` | Ver paquetes y políticas | sí | sí | no |
| `horario.editar` | Cambiar el horario y los reformers | sí | no | no |
| `paquetes.editar` | Cambiar los paquetes | sí | no | no |
| `politicas.editar` | Cambiar las políticas | sí | no | no |
| `textos.editar` | Cambiar los textos y el ícono | sí | no | no |

Y uno más, del 2026-12-08 (decisión 12, «Los puestos son datos» en la sección 9; pasa a la memoria `luma-permisos`):

| Clave | Texto en Permisos | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `clases.nota_todas` | Escribir la nota en todas las clases | sí | sí | no |

- `clases.nota` cambia su texto a «Escribir la nota de las clases que da»; los tres siguen empezando con él.
- **Reparto** (`scripts/release.ts`): a las cuentas de Gerencia y de Recepción que ya tengan `clases.nota`, y a Soporte. A quien se le quitó `clases.nota` no se le da. **No cabe en el lote de hoy**: un lote le da a cada cuenta lo suyo más la plantilla guardada de su puesto, sin mirar lo que ya tiene (`reparto.ts`), y `syncCatalog` suma `clases.nota_todas` a las plantillas de Gerencia y Recepción; así se la daría también a quien se le quitó `clases.nota`. Es una función propia, con la condición «ya tiene `clases.nota`», que corre una sola vez como los lotes: con su clave de estado y su candado.

Con ellos son 36, en los 6 grupos de la pantalla Permisos (`fuente\p3-linea.js`, `PG`):

- **Clases (12):** los 10 del panel que no son de salud, más `clases.abrir` y `clases.nota_todas` (junto a `clases.nota`).
- **Salud (2):** `salud.ver_propias` y `salud.ver_todas`.
- **Alumnas (9):** los de la ola 1c.
- **Ajustes (5):** los de la tabla, menos `clases.abrir`.
- **Tu página (6):** `estudio.ver`, `estudio.editar`, `equipo.editar`, `perfil.proponer`, `galeria.editar` y `web.publicar`.
- **Accesos (2):** `perfil.aprobar` y `cuentas.gestionar`.

## 13. Lo que cambia en la spec 2A

En la spec 2A se anota una línea en «El reloj» que remite aquí. El resto lo aplica el plan que toca cada cosa:

- **«Crea las clases de los próximos 14 días»** pasa a «hasta hoy + `abreDias` + 7». Lo que ve la alumna no cambia de definición (de hoy a hoy + `abreDias`). Lo nuevo:
  - Gerencia puede abrir días antes.
  - Gerencia puede agregar una clase extra, a cualquier hora en punto de 6:00 AM a 9:00 PM (D-50); en pantalla se llama «Agregar una clase» (D-55).
- **El calendario de Reservar** se recorre deslizando si hay más de 7 días abiertos (D-53).
- **Textos legales:** la spec decía «sin volver a pedirlos». Ahora, un cambio de fondo en Términos o en el Aviso de privacidad pide aceptarlos otra vez al entrar, con la pantalla de la sección 10 (D-53; decisión 11).
- **El horario de la web** sale del horario de siempre.
- **El cupo** sale de los reformers en uso, y se puede agregar uno.
- **Regresar deslizando** (D-41): va con «Correcciones de diseño en lo ya construido».
- **La ✕ regresa siempre a la pantalla de donde venía** (D-56; cambia D-32, que la mandaba a su página madre): desde Tus avisos, «Qué te avisamos» regresa a Tus avisos; desde Cuenta, a Cuenta. Si llega directo (liga, correo o aviso) y no hay pantalla anterior en la app, a su página madre: es lectura de Claude en D-56 y **para la alumna falta validarla** (en el panel la decidió el usuario, decisión 21). El código va con la sección J de `research\diseno-ui-ux\alumna-compartidas-2026-12-01\CORRECCIONES-CODIGO.md`, no aquí; la línea en la spec 2A la escribe quien la corrija después.

## 14. Dibujo que falta (para la 3a)

Se sumó a la lista de la 3a (lo de producción de la sección 5). Está anotado en la sección 17 de `PENDIENTES-FABLE.md` (2026-12-07). **La parte 1 de la 3a (bloque 5) cerró el 2026-12-08 con los puntos 6 y 7 y lo de producción; la parte 2 (bloque 6) cerró el mismo día con los puntos 1 a 5 y 8.** El punto 9, sumado después, cerró también el 2026-12-08 con el bloque 7 (D-57): no falta nada.

1. ~~«¿Cómo paga?» con varias formas: cómo se reparte el monto.~~ **Dibujado:** bloque 6, `pago6` (sección 8).
2. ~~Abrir una clase y abrir días antes desde el celular; el botón «Abrir una clase» de Clases del día con el cuadro nuevo.~~ **Dibujado:** bloque 6, `abrir6` y `dias6` (sección 6.2).
3. ~~Semanas pasadas en la semana.~~ **Dibujado:** bloque 6, `sem6` (sección 6.2).
4. ~~El renglón de motivos al elegir «Se le regresa» al cancelar tarde.~~ **Dibujado:** bloque 6, `regresa6` (sección 6.2).
5. ~~«Darle un paquete» en la hoja de reservar, que pasa a «Vender paquete» con su paso de pago.~~ **Dibujado:** bloque 6, `vender6` (sección 6.2).
6. ~~La lista de Ajustes con el grupo «Tu página» y lo que queda de «Publicar».~~ **Dibujado:** bloque 5, `ajustes` y `publicar` (sección 9).
7. ~~Lo de cuentas en Permisos: invitar, reenviar, cambiar el correo, ligar a su ficha y desactivar.~~ **Dibujado:** bloque 5, `perm`, `persona` e `invitar` (sección 9).
8. ~~En la app de la alumna: el calendario que se recorre deslizando y aceptar los textos tras un cambio de fondo.~~ **Dibujado:** bloque 6, `cal6` y `textos6` (sección 10).
9. ~~Por dónde se entra a «Agregar un puesto» y a «con qué empieza» un puesto, con las tarjetas del puesto en Agregar persona y la hoja «Su puesto» con cuatro puestos o más (sumado el 2026-12-08, después del cierre de la 3a; decisión 15).~~ **Dibujado:** bloque 7, `perm7`, `invitar7` y `supuesto7` (artifact NENKoAYG…, slug `abedb8e8-3ade-4835-ae74-d3427aa8d62d`, versión `1796766028-6372`; D-57; sección 9). La prueba del dibujo las midió, pero nadie miró a ojo «Personas» en computadora, las pantallas a 1440 ni la página del puesto: Fable las mira al comparar (`PENDIENTES-FABLE.md` §24).

Lo que la spec decide sin dibujo:

- **La campana arriba y la marca escondida** en las secundarias de los bloques 1 y 2: D-41. **Corregido por D-45:** en las secundarias de celular van «LÜMA» a la izquierda y la ✕ a la derecha, sin campana (sección 4); vale también para los bloques 1 a 4, aunque sus dibujos no lo traigan.
- **La pista en vez de pastillas sueltas** en los bloques 1 a 4: D-49 (sección 3); sus dibujos no se vuelven a hacer.
- **Lo que quedaba por decidir del bloque 6** (D-55 y D-56, decisiones 17 a 21): sin dibujo; se programa con lo ya dibujado y Fable lo revisa al comparar (`PENDIENTES-FABLE.md` §22). Los dibujos dicen «Abrir una clase», «Abrir la clase con Cami» y «Abrir clase» (también el permiso en Permisos, bloque 5), llegan en celular al día 1 del mes y llevan «dónde estás» solo en Ajustes: **manda esta spec** (secciones 4, 6.2 y 12). La spec parte 2 (sección 7, los avisos a la coach) dice «Abrir una clase»: se lee «Agregar una clase».
- **A dónde regresa la página del puesto y el aviso al quitarlo** (decisiones 27 y 28): sin dibujo propio. El dibujo del bloque 7 regresa a Permisos como abre, en «Personas», también después de guardar y de quitar, y sin aviso al quitar: **manda esta spec** (sección 9, «A dónde regresa» y «Quitar, si nadie lo tiene»).
- **Las dos hojas de buscar,** iguales y altas.
- **«Reservarle»** abre reservar con ella ya elegida.
- **La foto de la coach a 1024:** la regla §6.
- **Los cambios del 2026-12-07:**
  - Vender, sin «Deshacer».
  - El celular, obligatorio en el alta.
  - «Llegó sin reserva», hasta que termina la clase, sin botón propio (sección 7; 2026-12-09).
  - Deshacer, en 15 minutos.

## 15. Dudas para las dueñas

Van a la sección 11 de la spec 2A, con lo que hace el código mientras no respondan:

- Las del bloque 2 y su servidor las agrega el plan de la ola 1c (su tarea 16).
- Las de los bloques 1 y 3 y las de esta spec las agrega esta rama, en el bloque «Salieron del panel, parte 1». Ahí van también las de «Agregar un puesto» (2026-12-08).

Las dos ramas escriben al final de esa sección: al unir la segunda, se conservan los dos bloques.

## 16. Lecturas de esta spec

1. **«3c».** Siempre «ola 3c» (planes) o «Caja (paquete 3c)».
2. **Las piezas comunes y los botones de Alumnas.** El plan de Hoy y Clases deja los lugares; el de Alumnas solo los enciende. Si al planear resulta más simple que Alumnas espere a Hoy y Clases completo, se dice en el plan y se avisa al usuario.
3. **«Hueco»** (cambiado el 2026-12-08 por D-50). Una **hora de siempre** de ese día sin clase en pie (una cancelada deja su hora libre). Las **horas de siempre** de un día son las que el horario de siempre trae ese día de la semana; si ese día no trae ninguna (el domingo), las de toda la semana. Antes era «una hora del horario de atención (Estudio) sin clase»: el horario de atención ya no limita a qué hora se abre una clase (sección 6.2, «Agregar una clase»; se abre a cualquier hora en punto de 6:00 AM a 9:00 PM); solo decide si el domingo sale en la semana (decisión de la 2b) y el «descansa» del día vacío.
4. **«Se abre solo».** Al empezar el día en la hora del estudio (`America/Cancun`), con el reloj.
5. **Volver a abrir.** Abre lo que estaba cerrado por un cierre de día; una clase cancelada sola no se reabre (se abre otra en su hueco).
6. **Las páginas de los dibujos** se cuentan en el orden de `grupos` de `fuente\pN-linea-conf.js`. Si el artifact vivo numera distinto, manda el nombre de la página. El bloque 5 se cita solo por el nombre (`id`) de su pantalla.
7. **Cuando cambie lo de producción** con el dibujo de la 3a, esa sesión corrige la sección 5 de esta spec si hace falta. **Hecho el 2026-12-08** con la lista de `ELECCIONES-P5.md`, «Lo que cambia en la spec del panel, parte 1» (secciones 3, 4, 5, 6.1, 9 y 14). La parte 2 de la 3a (bloque 6) corrigió lo suyo el 2026-12-08 con la lista de `ELECCIONES-P6.md` (13 puntos) y tres respuestas del usuario (decisiones 9 a 11).
8. **Reglas que puso Claude** al escribir y al corregir con la revisión. No vienen de un dibujo ni de una respuesta del usuario; el plan de la 2b las confirma con el usuario antes de programarlas:
   - «Abrir ya» un día abre también los días anteriores que falten.
   - El «Deshacer» de abrir toda la semana deja abiertos los días que ya tienen reservas.
   - Agregar una clase se deshace mientras nadie la haya reservado.
   - El horizonte del reloj (hoy + `abreDias` + 7); bajar `abreDias` no cierra días ya abiertos.
   - Cómo un horario nuevo trata las clases ya creadas (sección 11) y que lo ajustado a mano gana. Que no cambie lo que las alumnas ya ven lo decidió el usuario el 2026-12-08.
   - Qué pasa con las reservas y las ofertas de un reformer que sale de uso.
   - Qué ve la alumna mientras no acepta un texto de fondo.
   - Cómo se corrige en el 2 una venta equivocada (sección 8).
   - Dos personas que cambian lo mismo en Ajustes.
   - Del bloque 6 (2026-12-08): el rango de «Otra hora», de 6:00 AM a 9:00 PM (lo propuso Claude al dibujar y el usuario no lo objetó; es fijo, no un ajuste: si las dueñas piden otro, va a Políticas); las horas de siempre de un día sin horario son las de toda la semana (lectura 3); los textos de las clases pasadas y de los días que aún no ven en celular aplican el «Sin abrir» y «Llegaron» del dibujo a todo Clases; el permiso de salud no entra a la pantalla de aceptar los textos y Términos y Privacidad ya no llevan aviso en la campana (sección 11); quitar «Después puedes afinar sus permisos…» de Agregar persona (sección 3); en la semana pasada, las flechas van hacia atrás sin límite (el dibujo para en «Hace dos semanas»); en celular, «Abrir ya» va junto a «Tarde» si el día no tiene mañana; «Volver a hoy» junto al mes vale para todo Clases de celular (`ELECCIONES-P6.md` la anota como interpretación); en la semana de computadora se queda «Se abre el …» de un día que las alumnas aún no ven (tabla de la sección 3).
   - Cómo se acomodan «Sin puesto» y Soporte en la tabla con filtro de Permisos, que el dibujo final no trae (sección 9): un puesto más en la tabla y en el filtro, solo cuando existe; a la cuenta sin puesto se le da uno con «Su puesto»; Soporte ve su propia cuenta como «tu propia cuenta».
   - De «Agregar un puesto» (2026-12-08; sección 9, «Los puestos son datos»): el nombre no repite el de otro puesto sin distinguir mayúsculas, acentos ni espacios de más, y no puede ser «Soporte» ni «Sin puesto»; al quitar un puesto cuentan también las cuentas desactivadas y las de invitación enviada; los permisos de versiones futuras no les llegan solos a los puestos agregados; en «Su puesto», un puesto agregado dice qué partes ve y cuántos permisos tiene; el «Listo» al guardar con qué empieza un puesto; «Invitar a alguien» desde un puesto vacío abre Agregar persona con ese puesto elegido (después lo dibujó el bloque 7); el reparto de `clases.nota_todas` solo a quien ya tiene `clases.nota`; los textos de la página del puesto juzgados con «Poco texto» (sección 3); y «Lo de Recepción · N cambios» en lugar del «Empezó con…» del dibujo (decisión 14).
   - Resueltas por la sesión con la revisión aparte de «Agregar un puesto» (2026-12-08, `research\revisiones\spec-panel-parte-1-agregar-un-puesto-2026-12-08.md`):
     - **El Inicio en blanco** sale solo a una cuenta sin ningún permiso o «Sin puesto». A quien tiene permisos pero no le sale nada en el Inicio (por ejemplo, solo de Ajustes) le sale solo el renglón «Tu panel enseña lo que tu cuenta deja ver · Si te falta algo para tu trabajo, pídeselo a Gerencia.», sin «Tu cuenta todavía no tiene nada prendido…». «Un puesto sin clases ni alumnas» se define una sola vez (spec parte 2, 5.3), y en ese Inicio «Te esperan» sin tarjetas no se pinta. **Ya no existe (2026-12-13, decisión del usuario):** ninguna cuenta queda sin puesto ni un puesto sin permisos.
     - **Las frases de los tres puestos** en «Su puesto» y en el filtro valen mientras el puesto empiece con lo mismo que su plantilla de fábrica; si se cambió, llevan las de un puesto agregado (qué partes ve y cuántos permisos).
     - **La barra de celular**: las partes que le tocan por permiso, todas si son cuatro o menos; si son más, las tres primeras y «Más» (sección 4). Deja igual lo dibujado para Gerencia, Recepción, Coach y Sofi; corrige la regla de antes («Más» siempre que algo quedara fuera), que habría dejado a Sofi con Inicio y Más.
     - **«Su puesto» no deja sin quien maneje las cuentas**: las reglas y los errores de `regresarAPuesto` y `setPermission` (sección 9, «Su puesto»).
     - **La lectura de producción** antes de la migración la corre o la aprueba el usuario, y no se despliega sin su OK si hay cuentas sin uno de los tres puestos (sección 9, su servidor).
   - Otras de la misma revisión: Soporte fuera de «sin puesto, sin permisos» y siempre con `duena`; las llaves foráneas (`RESTRICT` en las cuentas, `CASCADE` en las plantillas); los casos de dos personas a la vez y sus textos («Ese puesto ya no existe. Elige otro.», «Ese puesto ya no existe.», «No se pudo quitar…»); «Dale un puesto primero.» al cambiar un permiso de una cuenta sin puesto; dónde sale «No se pudo guardar» en la página del puesto; que cambiar el nombre prenda «Guardar» y su «Listo» («Listo. Guardamos «Contenido».»); los plurales de la hoja de quitar y «Ver a quiénes», que llevan, como «Ver a Sofi» en el dibujo, a Permisos con ese puesto en el filtro; «Todas» y «Coaches» como nombres que no se pueden usar; la clave generada y el nombre para comparar con índice único; el reparto de `clases.nota_todas` como función propia; quitar «A quien invites aquí empieza con lo que elegiste para el puesto.» (tabla de la sección 3); y `cuentas.gestionar` sin candado en «con qué empieza» Gerencia, que el usuario confirmó el 2026-12-08. El usuario aceptó estos textos el mismo día.
9. **Lecturas de Claude al aplicar D-55 y D-56** (2026-12-08). No las dijo el usuario; la comprobación visual o la sesión que las programe las confirma con él:
   - **El botón de computadora** de la hoja dice «Agregar la clase con Cami»: D-55 solo nombró el de celular («Agregar clase»), y «Abrir la clase con Cami» chocaba con «Abrir la clase». Los errores y el «Listo» siguen el nombre: «No se pudo agregar la clase.», «Alguien acaba de agregar una clase a las …».
   - **El nombre del permiso** `clases.abrir` pasa a «Agregar una clase o abrir un día antes» (sección 12), para que Permisos diga lo mismo que la pantalla.
   - **«Dónde estás» con columna derecha:** en computadora la clase se abre junto al día y la ficha junto a la lista. Con una clase o una ficha abierta, llevan «Clases › Martes 8 AM» y «Alumnas › Sofía» (los ejemplos de D-55); Clases o Alumnas solas, no. El título no cambia, tocar el primer paso cierra la columna y la dirección es la que ya tiene cada una (sección 4). Lo que flota encima (hojas, cuadros, Avisos) no lo cambia.
   - **La ✕, en lo que D-56 no dice** (que vaya a la pantalla madre si se llegó directo ya lo decidió el usuario, decisión 21): la pantalla madre es la del paso anterior en «dónde estás» y la de Avisos es el Inicio; lo que se abre desde un aviso regresa a Avisos; la pantalla vuelve como estaba, sin la hoja abierta; «pantalla anterior» es una del panel, la misma que usa regresar deslizando (sección 4).
   - **Los 30 días** se cuentan desde hoy, sin contar hoy (de hoy menos 30 a ayer). Cómo se cargan (cada día con `diaAction` al llegar a él, o de a varios) lo decide el plan de Hoy y Clases.
10. **Lecturas de Claude al aplicar D-57** (2026-12-08). No están en la lista de `ELECCIONES-P7.md`. Las tres primeras salen del dibujo del bloque 7; las demás, de la decisión 21 o de Claude. La comprobación visual o el plan de Ajustes las confirma con el usuario:
   - **Quién cuenta en las tarjetas de «Puestos»:** las mismas cuentas que el filtro, que son las que cuentan al quitar un puesto según la sección 9 (activas, de invitación enviada y desactivadas). Nunca la cuenta de Soporte.
   - **«Empieza con todo»** en la tarjeta de un puesto que trae todos los permisos (Gerencia de fábrica) y **«N puestos»** junto al botón en celular vienen del dibujo.
   - **En el filtro y en «Qué puede cambiar»,** un puesto agregado que no ve ninguna parte más dice cuántos permisos tiene, como ya decía «Su puesto».
   - **La pista vuelve como estaba** al regresar a Permisos desde la cuenta de una persona o desde Agregar persona (decisión 21; el dibujo siempre llega a «Personas»). Entrar desde Ajustes o desde el buscador abre en «Personas».
   - **Las fotos de una tarjeta** son las tres primeras en el orden de la lista de «Personas»; «+N», las demás.
   - **La inicial** es la primera letra del nombre, en mayúscula; si el nombre empieza con algo que no es letra, la primera letra que haya. El dibujo toma el primer carácter tal cual.
   - **Al crear un puesto,** la página del puesto nuevo se reemplaza en el historial: regresar desde «Personas» no vuelve al formulario. El lado de la pista y el puesto del filtro van en la dirección de Permisos, para que el «Listo», «Ver a Sofi» y el regreso abran donde dice esta spec; cómo se escriben lo decide el plan de Ajustes.

## Fuentes

- `HOJA-DE-RUTA.md`, «Olas para terminar el 2»; `RUTA-EJECUCION-2.md`.
- `research\diseno-ui-ux\panel-reservas-2026-12-05\`: `ELECCION-LINEA.md`, `ELECCIONES-P1.md`, `ELECCIONES-P2.md`, `ELECCIONES-P3.md`, `ELECCIONES-P5.md`, `ELECCIONES-P6.md`, `ELECCIONES-P7.md`, `LEEME.md`, `fuente\`.
- `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, §13, §15, §16, §17, §19, §20, §21, §22 y §24.
- `DESIGN_DECISIONS.md`, D-29 a D-41 y D-45 a D-57; `DESIGN_RULES.md` §6 («Poco texto en pantalla» y «Cuando algo falla, el error va solo») y §11.
- Planes de la 2b: `2026-12-07-panel-ajustes-semana.md` (rama `reservas-panel-ajustes`) y `2026-12-07-panel-ajustes-venta.md` (rama `reservas-panel-ajustes-venta`).
- `research\revisiones\decisiones-base-compartida-2026-12-07.md`.
- `PAQUETES-3-4-5.md` (sub-proyecto 3).
- Planes de la ola 3c que corrigieron esta spec el 2026-12-09: `2026-12-08-panel-alumnas.md` y `2026-12-08-panel-ajustes.md` (en `reservas-2`).
- Planes: `2026-12-06-panel-servidor.md` (unido), `2026-12-07-panel-alumnas-servidor.md` (rama `reservas-panel-alumnas`), `2026-12-07-base-compartida-pasos-1-2.md` (rama `reservas-base`).

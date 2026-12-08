# Panel de reservas, parte 1: Clases, Alumnas y Ajustes

Fecha: 2026-12-07. Estado: diseño aprobado por el usuario en cinco partes; **corregida el 2026-12-08 con el bloque 5 (3a, parte 1); la corrección, aprobada por el usuario el mismo día**, en la sesión de la ola 2d («Olas para terminar el 2», `HOJA-DE-RUTA.md`). Es la parte 1 de la spec del panel del equipo (la «2B» que anuncia la spec 2A). La parte 2 (el Inicio, bloque 4) se escribe en la ola 3c.

Esta spec viste el panel que ya está en producción con la línea cerrada (D-29 y D-30) y le suma los bloques 1 (Clases, pasar lista y lo que se hace con una clase), 2 (Alumnas) y 3 (ajustes de reservas). Dice, por pantalla, qué muestra, quién la ve y con qué permiso, sus estados, cómo es en celular y en computadora, qué acción del servidor usa y dónde está su dibujo. Lo que no tiene servidor queda marcado para la **ola 2b**; lo que no tiene dibujo, «**espera dibujo (3a)**». No trae planes ni código.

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

  El bloque 5 se cita por el **nombre de la pantalla** (el `id` de `grupos` en `fuente\p5-linea-conf.js`, por ejemplo `persona`), no por número de página; cada una va en celular y en computadora salvo donde se dice. Se arma con `node herramientas\arma.cjs p5`. Con él se corrigió esta spec el 2026-12-08: el encabezado, la tabla de arriba, las decisiones del usuario (el buscador), y las secciones 2, 3, 4, 5, 6.1, 9, 14, 16 y Fuentes.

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

## 1. Alcance

**Entra:**

- El armazón vestido (sección 4).
- Qué cambia en lo que ya está en producción (sección 5).
- Bloque 1, Clases: el día, la semana, una clase, pasar lista, la nota de la clase, la alumna desde la clase, reservar, cambiar y cancelar por ella, y lo de Gerencia: cancelar, mover, cambiar de coach, cerrar un día, volver a abrirlo, abrir una clase y abrir días antes (sección 6).
- Bloque 2, Alumnas: la lista, la ficha, el alta, corregir sus datos, la nota, vender con «¿Cómo paga?», devolver una clase, ajustar, deshacer, «Llegó sin reserva» y «Cambiarla de clase» (secciones 7 y 8).
- Bloque 3, Ajustes: la lista, el horario de siempre, los reformers, los paquetes, las políticas, los textos legales, el ícono y Permisos (sección 9).
- Lo que esos ajustes le cambian a la app de la alumna (sección 10).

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
| **Alumnas** (plan en xhigh: trae dinero) | Todo el bloque 2 y el dinero (secciones 7 y 8), más sus entradas desde Clases: «Su ficha» y «Cambiarla» en la hoja de la alumna, «Llegó sin reserva» en la clase, y en reservar por una alumna las ramas «no tiene clases → Vender paquete» y «Es una alumna nueva». | Cuando las piezas comunes estén unidas. |
| **Ajustes** (en xhigh si trae «Agregar un puesto», que lleva migración) | Todo el bloque 3 (sección 9), Permisos con lo que viene de Usuarios (y «Agregar un puesto», cuando se sume a la sección 9), y lo que le cambia a la app de la alumna (sección 10). | Cuando las piezas comunes estén unidas. Sus hojas usan la hoja D-33 (`b1hoja` en `fuente\p3-linea.js`) y sus interruptores el aviso «Listo» con «Deshacer». |

Reglas para que los tres no se pisen:

- Las piezas comunes dejan listos los lugares donde Alumnas pone sus botones dentro de Clases (en la hoja de la alumna, en la clase y en reservar por una alumna). Un botón cuyo destino aún no existe no se ve. Así el plan de Alumnas no reescribe pantallas de Clases: solo enciende sus entradas.
- El registro del menú (`src/components/shell/nav-items.ts`) y el de los renglones de Ajustes (sección 4) los toca cada plan solo para sumar su renglón.
- Cada tarea de pantalla trae su comprobación visual antes de su revisión: captura a 390 y a 1280 junto a la página del dibujo, y además a 1024 y 1440 (`DESIGN_RULES.md` §11).

### Lo que esta spec cambia en las olas

Se escribe en `HOJA-DE-RUTA.md` al aprobarse la spec:

- **La 2b crece.** Además del servidor de ajustes (horario de siempre, reformers, paquetes, políticas, textos legales, ícono), trae: leer la semana; abrir una clase; abrir días antes y que se abran solos; volver a abrir un día; guardar quién canceló una clase y cómo se cerró un día; la lectura de la alumna desde la clase; el horario de siempre con su fecha de inicio (pide migración); cancelar tarde y devolver en un paso; los 6 permisos nuevos con su reparto; el aviso de regla en un texto legal; y lo que la app de la alumna necesita por esos ajustes. Todo en la sección 11.
- **La 3a crece** con la lista de la sección 14.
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
  - Los textos de vacío y de error son los del dibujo. Los que esta spec cita y el dibujo no trae son una propuesta, que la comprobación visual confirma o cambia.
  - **Sin permiso:** la entrada no aparece. Si se llega por la dirección, sale la página «sin acceso», la misma en todo el panel, con el arco y el candado (bloque 5, `sinacc`).
  - **«Ver como»:** se ve lo que vería esa persona y nada se guarda. El servidor nunca escribe en ese modo (`runEquipoAction`); la pantalla sigue lo que ya hace el panel ahí. El aviso de que estás viendo como otra persona va en una tarjeta que flota abajo (bloque 5, `vercomo`).
- **Errores al hacer algo:** salen con el texto del servidor (`UserFacingError`), dentro de la hoja, sin cerrarla y sin perder lo escrito.
- **«Listo» con «Deshacer»:** tarjeta blanca abajo (pieza común). Su tiempo lo fija la base compartida. Lleva «Deshacer» solo donde esta spec lo dice.
- **Hojas:** en celular suben desde abajo; en computadora son un cuadro centrado. Forma de D-33: círculo con ícono, título centrado, el boleto de la clase, números grandes, renglones chicos de una línea, pastillas centradas y nada de listas de texto. Si las pastillas son para elegir entre pocas opciones (el motivo, por ejemplo), van en la pista (abajo).
- **Elegir entre pocas opciones: la pista** (D-49; dibujo en el bloque 5, `galeria`, `cuenta` y `persona` en celular). Una pista blanca con línea fina, de orillas redondas; la opción elegida va en una pastilla arena con la letra carbón; las demás, sin fondo. Cada palabra va al centro de su parte. Reemplaza a las pastillas sueltas con la elegida en carbón (`b1-seg`) **en todo el panel**:
  - Clases: la hora; «Solo esta clase / Toda la tarde»; «Todo el día / La mañana / La tarde».
  - La ficha de la alumna: sus tres pestañas, el motivo, los días y el día al reservar.
  - El horario de siempre, Permisos, Cuenta (el tamaño de la letra), Galería y la cuenta de una persona en celular.
  - **No parte en dos renglones:** si no cabe, va a todo lo ancho o con menos palabras; si aun así no cabe (más de cuatro o cinco opciones), esa elección no es de pista y se resuelve al programar esa pantalla.
  - Los dibujos de los bloques 1 a 4 siguen con pastillas sueltas y no se vuelven a dibujar: **manda esta regla**.
- **Palabras:**
  - «Cambiar de coach», «¿Quién da la clase?»: neutras, no «la coach».
  - Sin subrayados fijos en computadora: sale al pasar el mouse.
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
- **Barra flotante** en forma de pastilla, que se esconde al bajar y vuelve al subir:
  - Gerencia y Recepción: Inicio, Clases, Alumnas, Más. Caja entra entre Alumnas y Más cuando exista.
  - Coach: Inicio, Mis clases, Mi perfil, Cuenta. «Cuenta» toma el lugar de «Más» (cambia `dockItems`).
  - La barra se arma por permisos, no por puesto: el último lugar es «Más» cuando a la persona le queda algo fuera de la barra (por ejemplo, Ajustes); si no, «Cuenta». Así una coach con un permiso de Ajustes de más tiene por dónde entrar.
- **«Más»** (bloque 5, `mas-cel`, solo celular): una hoja que sube, como la de hoy, con tu cuenta arriba (lleva a Cuenta) y, abajo, lo que no cabe en la barra (Ajustes; Reportes entra cuando exista), «Ver mi página» y «Cerrar sesión». La coach no tiene «Más»: sus cuatro partes caben en la barra; cierra sesión desde Cuenta y ve su página desde Mi perfil (salvo la regla de arriba, si le queda algo fuera de la barra).
- **Regresar deslizando.**

**Computadora:**

- **Menú de 232** con línea fina:
  - Gerencia: Inicio, Clases, Alumnas, Ajustes, Cuenta. Caja y Reportes entran en su lugar dibujado cuando existan.
  - Recepción: Inicio, Clases, Alumnas, Ajustes, Cuenta.
  - Coach: Inicio, Mis clases, Mi perfil, Cuenta.
- **El menú nace completo (232) en cualquier ancho, también a 1024** (D-46; bloque 5, `angosto-pc`). Junto a «LÜMA» va un botón chico (32, con zona de toque de 44), con el ícono de panel, que lo cierra a íconos con su nombre abajo (96) y lo vuelve a abrir; la pantalla se recorre, el menú no flota encima. Va en todas las pantallas de computadora. Cerrado o abierto es una preferencia de la persona: se queda como lo dejó al cambiar de pantalla.
  - **Ya no hay menú que se achique solo** entre 1024 y 1199.
  - Con el menú abierto, a 1024 el contenido pierde 136: **cada pantalla del panel se revisa a 1024 con el menú abierto** y, si algo no cabe, se quita primero lo secundario (`DESIGN_RULES.md` §6).
- **La barra «Buscar o ir a…»** (D-45 y D-46; bloque 5, `buscador-pc`): chica (mide lo que su texto, unos 220), con borde fino y sin sombra, y su atajo «Ctrl K» pegado al texto, en arena. Va arriba y al centro, en el renglón de la campana, en todo el panel; 108 de aire hasta el contenido (eran 84). Abre el buscador como está construido. En celular no hay.
- **La campana** en su propio renglón, arriba del título, en todo el panel; Alumnas la gana (D-41). En computadora, Avisos se despliega bajo la campana (sección 5).
- **La campanita** (D-48; bloque 5, `campana`), en celular y computadora: sin avisos sin leer no se mueve nunca. Con avisos sin leer se mece solo en dos momentos: al entrar al panel, una vez por sesión (no por pantalla), y cuando sube la cuenta de sin leer con el panel abierto, en la pantalla donde esté; ahí el número da un brinquito. No se mueve al pasar de una pantalla a otra, al regresar ni al abrir algo encima.
- **«Dónde estás»** (Ajustes › la pantalla) arriba del título, **solo en las pantallas de Ajustes**. Clases y Alumnas son principales y no lo llevan.
- **Columna derecha** cuando la pantalla la usa (la clase junto al día, la ficha junto a la lista).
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
| Usuarios | Ajustes › Permisos (sección 9: `perm`, `persona` e `invitar`). Sale del menú. «Ver el panel como…» de cada persona se queda en su cuenta. Las cuentas sin puesto (hoy «Sin rol») y Soporte, como dice la sección 9. **Cambio contra hoy:** `listMembers`, el buscador y `getMember` dejan fuera a la cuenta de Soporte, también para la propia Soporte | Las acciones de `src/app/panel/usuarios/actions.ts`. «Su puesto» y que Soporte se vea a sí misma: sección 9; lo nuevo va en el plan de Ajustes, sin migración |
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
| La figura de lugares | Círculos en computadora y reformers en celular, en la semana, en el día y en las hojas; el lugar elegido y los ocupados | Clases, reservar, cambiar, «Llegó sin reserva» | bloque 1, p1, p3, p4 y p7 |
| Buscar una alumna | Una sola hoja **alta** (casi toda la pantalla, para que el teclado no tape la lista) en todos sus usos, con las últimas abiertas. Usa `buscarAlumnasAction` | Reservar por una alumna, «Llegó sin reserva» | bloque 1, p7; bloque 2, p9 |
| La alumna desde la clase | La hoja de una alumna con su paquete, con los lugares listos para «Su ficha» y «Cambiarla» (los enciende el plan de Alumnas) | Clases | bloque 1, p5 y p6 |
| Reservar por una alumna | La hoja de reservar, con los lugares listos para «Vender paquete» y «Es una alumna nueva» | Clases y «Reservarle» de la ficha | bloque 1, p7 y p8 |
| «Listo» con «Deshacer» | Tarjeta blanca abajo | Todo el panel | línea, v5 |
| La pista | Elegir entre pocas opciones (sección 3, D-49). Reemplaza a `b1-seg`. **No la hace este plan:** es pieza del kit y la hace la 3d en su paso 4 (decidido el 2026-12-08, porque Galería y Cuenta, del paso 5 de la 3d, la necesitan); este plan y los demás la usan | Clases, la ficha de la alumna, el horario de siempre, Permisos, Cuenta, Galería y la cuenta de una persona | bloque 5, `galeria`, `cuenta` y `persona` (celular); valores en `fuente\p5-v2.css`: la pista, `b5x-ps` (hacia el renglón 166), con los colores elegidos (al revés), `b5y-inv` (hacia el 300); el arena de fondo de `b5x-ps` es el que no se eligió |

### 6.2 Las pantallas

Permisos por puesto, como quedaron dibujados (ELECCIONES-P1, «Quién puede qué»):

- **Pasar lista:** solo la coach de la clase. Gerencia corrige; Recepción solo ve.
- **Salud:** la coach de la clase y Gerencia; Recepción nunca. El contacto de emergencia va con la salud.
- **Reservar o cancelar por una alumna:** Gerencia y Recepción.
- **Cancelar, mover, cambiar de coach, cerrar, volver a abrir, abrir una clase y abrir días antes:** solo Gerencia.
- **La coach** solo ve las clases que da ella.

**Las direcciones de Clases** (contrato con el Inicio, decisión del usuario del 2026-12-07; parte 2, sección 10): Clases acepta `?dia=AAAA-MM-DD` (una fecha inválida abre hoy) y `&clase=<id>` (abre esa clase si la persona la ve; si no, solo el día). Las arma una sola función del Inicio (`hrefDeClase`, `hrefDelDia`) y se guardan en los avisos de la campana de la coach, así que **no se cambian**: el plan de Hoy y Clases las respeta y las prueba (una dirección del Inicio abre esa clase; una clase que no ve abre el día; una fecha inválida, hoy).

**El día** (celular p1; computadora p3, con el día a la izquierda y la clase a la derecha)

- **Qué muestra:**
  - Pastillas de días.
  - Las clases del día, cada una con su boleto y su figura.
  - La nota del equipo bajo la hora.
  - Una clase cancelada se queda tachada, con «Cancelada» y la foto en gris; al tocarla dice quién la canceló.
  - Un día cerrado completo queda vacío con «Volver a abrir el día». Si se cerró solo la mañana o la tarde, un renglón lo dice y deja volver a abrirla.
  - Gerencia ve «Cerrar este día» y «Abrir una clase». Este último **espera dibujo (3a)**: hoy no abre el cuadro nuevo.
  - En computadora, «Día | Semana» va en su renglón bajo el título.
- **Quién:**
  - Gerencia y Recepción: `clases.ver_todas`.
  - La coach: «Mis clases», `clases.ver_propias`, solo las suyas.
- **Vacío:** «No hay clases este día.»
- **A 1024:** la foto de la coach se acomoda a su columna. Hoy se sale (`d-ft`, pendientes de Fable §15); se arregla con la regla §6, sin dibujo nuevo.
- **Servidor:** `diaAction(date)`. Volver a abrir: **2b**. Hoy no se guardan en la clase quién la canceló ni si un cierre fue del día, de la mañana o de la tarde (`closeDay` solo escribe en la bitácora): guardarlo va en la **2b**.

**Una clase y pasar lista** (celular p2; computadora p3, columna derecha)

- **Qué muestra:** las alumnas con su lugar, sus marcas («Llegó», «Faltó», sin marcar), la nota de la clase y, a quien tiene permiso, lo de salud. Los tres puntos de Gerencia llevan a cancelar, mover y cambiar de coach.
- **Reglas:**
  - La lista se abre 30 minutos antes (`listaAbreMinutos`) y se puede marcar hasta que acaba el día.
  - Después, solo con `lista.corregir` y con la clase terminada. Corregir a «Llegó» una falta que ya se le devolvió da «Esa clase ya se le devolvió.».
  - La nota: hasta 140 letras. La escriben y la ven Gerencia, Recepción y la coach de esa clase. Al escribirla dice «No escribas datos de salud aquí».
  - La salud para la coach: sus clases de hoy y de los últimos 2 días (`saludDiasAtras`).
- **Permisos:** `lista.pasar`, `lista.corregir`, `clases.nota`, `salud.ver_propias` y `salud.ver_todas`.
- **Vacío:** «Nadie ha reservado esta clase.»
- **Servidor:** `claseAction`, `pasarListaAction`, `guardarNotaAction`.

**La semana** (solo computadora, p4)

- **Qué muestra:**
  - Seis tarjetas, una por día, con la foto del estudio y el resumen de la semana arriba. Hoy va en arena.
  - Cada clase con su hora y cinco círculos, o los que den los reformers en uso. Las clases seguidas de una misma coach van bajo su foto.
  - Los días que las alumnas aún no ven van en línea fina, sin relleno, y dicen cuándo se abren.
- **Solo Gerencia:**
  - **Huecos:** una hora del horario de atención sin clase. Un hueco abre un cuadro con el día, la hora (se puede elegir otra hora libre, como en el dibujo), «¿Quién da la clase?» y «Abrir la clase con …»; al abrirla: «Se abre con 5 lugares…» y «Es solo esta vez; el horario fijo va en Ajustes.».
  - «**Abrir ya**», en un día que las alumnas aún no ven: sin «Deshacer».
  - «**Abrir ya toda la semana**»: con «Deshacer» (sección 11).
- **Quién:** quien ve clases; la coach, solo las suyas. Recepción y la coach no ven los huecos. Abrir pide `clases.abrir`.
- **Falta:**
  - **Semanas pasadas** (la flecha hacia atrás va apagada): **espera dibujo (3a)**.
  - **En celular** no hay semana. Cómo abre Gerencia una clase o un día desde ahí **espera dibujo (3a)**.
- **Servidor:** **2b** (leer la semana, abrir una clase, abrir días).

**La alumna desde la clase y cancelar su reserva** (celular p5; computadora p6, cuadro en la columna de la clase)

- **Qué muestra:**
  - Su paquete y su lugar.
  - El teléfono, con dos botones redondos: llamar y WhatsApp. La coach no ve el teléfono.
  - La salud, a quien tiene permiso. Recepción no la ve.
  - «Su ficha» y «Cambiarla»: los enciende el plan de Alumnas.
- **Cancelar a tiempo:** «Sí, cancelar su reserva» / «No, dejarla». Debajo: «Su lugar pasa a …, primera en espera.» y «Le avisamos a … en su app y por correo.».
- **Cancelar tarde:**
  - Se elige entre «Se le descuenta (Como dice la política)» y «Se le regresa (Por decisión tuya)». Si la hoja se abrió a tiempo y ya es tarde, sale la elección con «Ya es tarde: si la cancelas, la clase sí se usa de su paquete.».
  - «Se le regresa» abre el renglón de motivos de D-37 (Se enfermó, Error nuestro, Cortesía, Otro). **Espera dibujo (3a).** No hay caso de paquete vencido: una reserva que se cancela antes de su clase está dentro de la vigencia de su paquete.
  - Sin `clases.devolver`, solo sale «Se le descuenta».
  - Con Ilimitado no hay elección.
- **El aviso:**
  - «Listo. Se canceló la reserva de … y se le regresó su clase.» o «… y la clase se le descontó.».
  - Sin «Deshacer»: el lugar ya pasó a la lista de espera.
  - La devolución tampoco se deshace: se eligió con su motivo dentro de la misma hoja, y en la ficha no hay «Deshacer» (sale solo en el aviso). Si fue un error, Gerencia ajusta el paquete (sección 7).
- **Permiso:** `reservas.alumnas`. Para regresar la clase, además `clases.devolver`.
- **Servidor:** `cancelarPorAlumnaAction` (a tiempo, o tarde y se descuenta). Cancelar tarde y regresar: **2b**. Lo que muestra la hoja (su paquete y su teléfono) no viene en `claseAction`, y la coach no tiene `alumnas.ver` para usar la ficha: una lectura de la alumna desde la clase, con lo que cada puesto puede ver, va en la **2b**.

**Reservar por una alumna** (celular p7; computadora p8, cuadro sobre el día)

- **Qué muestra:** buscar a la alumna (pieza común), elegir la clase y luego el lugar.
- **Casos dibujados:** lugar ganado (alguien lo tomó primero), la alumna sin clases y la clase llena.
- **Sin clases:** lleva a «Vender paquete», que pone el plan de Alumnas. En el dibujo del bloque 1 todavía dice «Darle un paquete»: **espera dibujo (3a)**.
- **«Es una alumna nueva»:** lleva al alta (sección 7).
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

**La ficha** (celular p3; computadora p4, junto a la lista)

- **Qué muestra:**
  - Su paquete en círculos; el Ilimitado, con su vencimiento.
  - Las acciones: Reservarle, Vender paquete y Ajustar (este, solo Gerencia).
  - Tres secciones: Sus clases, Lo que ha pasado (las últimas 60) y Sus datos. En computadora van cerradas al abrir.
  - La nota del equipo, de hasta 280 letras. La ven en la lista de su clase todos los que ven esa clase, y nunca la alumna.
- **Lo que ha pasado** dice cada venta con sus formas («Paquete 8 · $1,200 · Efectivo y tarjeta») y quién la hizo, y cada devolución y ajuste con su motivo.
- **En computadora** cabe en 1280 × 800. Con poca altura (menos de 790), el nombre va junto a la foto (pendientes de Fable §15, «Al construir»).
- **Permisos:** `alumnas.ver`; la nota, `alumnas.nota`; la salud, `salud.ver_todas`. Cada acción sale solo con su permiso: Reservarle, `reservas.alumnas`; Vender paquete, `paquetes.vender`; Ajustar, `saldo.ajustar`.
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
- **Permiso:** `alumnas.alta`; con paquete, además `paquetes.vender`.
- **Servidor:** `darDeAltaAction`. Sin paquete, lleva su `altaId` para no crearla dos veces; con paquete, la venta lleva su `ventaId`, que hace lo mismo.

**Llegó sin reserva** (p9 y p10, encima de Clases)

- **Desde la clase:** se puede hasta que termina, solo en clases de hoy.
- **Una sola manera:**
  - Si es nueva: los tres pasos del alta.
  - Si ya es alumna y no tiene clases: salta los datos y va a «Vender paquete».
  - Si tiene clases: se le aparta el lugar. No se marca «Llegó»: pasar lista sigue siendo de la coach.
- **Sin aviso a la alumna.**
- **Permisos:** `reservas.alumnas`; si es nueva, `alumnas.alta`; si compra, `paquetes.vender`.
- **Servidor:** `recibirAlumnaAction`.

**Devolverle una clase** (p11 y p12; con el paquete vencido, p13 y p14)

- **Qué devuelve:** una clase concreta, de las que faltó o canceló tarde, de un paquete de clases (no Ilimitado). El motivo va en un renglón: Se enfermó, Error nuestro, Cortesía u Otro.
- **Con el paquete vencido:** solo Gerencia, que elige 7, 15 o 30 días desde hoy. El paquete queda con exactamente la clase devuelta. Sin ese permiso dice «Su paquete ya venció. Pídele a Gerencia que se la devuelva.».
- **El aviso:** «Listo» con «Deshacer» (sección 8).
- **Permisos:** `clases.devolver`; vencido, `clases.devolver_vencido`.
- **Servidor:** `devolverClaseAction`.

**Ajustar** (p15 y p16)

- **Qué ajusta:** cuántas clases le quedan (de 0 a 200) y cuándo vence. El Ilimitado, solo la fecha. Un paquete en fila no se ajusta.
- **Motivo:** Salud o viaje, Corrección, Cortesía u Otro.
- **Errores:** «Tiene una clase el …: no puede vencer antes.», y los de cantidad y fecha que da el servidor.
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
   - Cómo se reparte el monto en pantalla **espera dibujo (3a)**: el bloque 2 dibujó una sola forma.
3. **Cortesía:**
   - Solo Gerencia (`paquetes.cortesia`), con «Es cortesía» en lugar de las formas.
   - Va en $0, sin pagos, y guarda el precio de lista.
4. **Nada se guarda hasta el último botón.**
   - Cada venta lleva su `ventaId`: un doble toque o una red que se cae no cobran dos veces. La misma venta repetida devuelve la primera, sin error.
   - Si el mismo `ventaId` llega con otros datos, sale «No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».» (`VENTA_REPETIDA`).
5. **Errores**, dentro de la hoja y sin perder lo elegido:
   - «El precio de ese paquete cambió. Revísalo antes de cobrar.»: enseña el nuevo.
   - «Ese paquete ya no se vende.»
   - «La clase muestra es una sola vez.»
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
- **Permiso:** `paquetes.vender` (Gerencia y Recepción).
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

- Error al guardar: se queda lo escrito, con «No se pudo guardar. Revisa tu internet y vuelve a intentar.» (el texto del dibujo).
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
- **Cambiarlo vale desde la fecha que Gerencia elige** al guardar, entre las tres que siguen. Un calendario para fechas más lejanas no está dibujado.
- **Si la fecha cae en días que las alumnas ya ven:** la hoja dice cuántas ya reservaron y que se les avisa.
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

- **Qué muestra** (bloque 5: «como está construida», con las notas del usuario; `fuente\p5-v2.js`, `permH`):
  - «Quién entra al panel», **sin buscador**. En un renglón, el botón de filtro por puesto (el de Alumnas, D-43: Todas, Gerencia, Recepción, Coaches, cada uno con cuántas personas) y «Agregar persona». En computadora, la frase va pegada al título y el filtro abre ahí mismo; en celular abre una hoja.
  - **Computadora:** una tabla con Persona, Puesto, Qué puede cambiar, Entró por última vez y Estado. A 1024, con el menú abierto, ya no enseña «Qué puede cambiar» (D-46).
  - **Celular:** una lista con su foto, su nombre, su correo y su estado.
  - El estado va con ícono y palabra: activa, «Invitación enviada» o «Desactivada».
  - Al tocar a alguien se abre su cuenta (abajo). Los permisos de cada persona ya no se cambian en la lista: se cambian en su cuenta.
  - Cada persona nace con lo de su puesto. 6 grupos y 35 permisos (sección 12).
  - **«Sin puesto» y Soporte** no están en el dibujo final: son respuestas del usuario antes de dibujar (LEEME, «Bloque 5… antes de dibujar», puntos 4 y 5) y se leen sobre la tabla con filtro (lectura 8 de la sección 16):
    - Una cuenta sin puesto sale con el puesto «Sin puesto», y el filtro trae esa opción solo si existe alguna. Su cuenta dice que no puede hacer nada en el panel hasta que se le dé un puesto, con «Su puesto».
    - **Soporte:** el estudio nunca lo ve. Solo cuando quien mira es Soporte sale su propia cuenta, con el puesto «Soporte» (y esa opción en el filtro). **Es un cambio contra hoy** (sección 5, renglón de Usuarios).
- **La cuenta de una persona** (bloque 5, `persona`; D-48), al tocarla:
  - **En computadora**, una página completa, con migas Ajustes › Permisos › su nombre. Arriba, «Su cuenta», en una tarjeta con sus acciones en un renglón y, en la orilla, cuándo entró por última vez (o cuándo se mandó la invitación). Debajo, «Lo que puede hacer · N permisos», con los seis grupos a la vista en tres columnas (dos a 1024).
  - **En celular**, una hoja con dos pestañas en la pista, «Su cuenta» y «Permisos · N»; los grupos, en desplegables.
  - **Sus permisos:** se prende o apaga cada uno y cambia la cuenta de su grupo. Lo distinto de su puesto queda marcado («Distinto de Recepción»). Arriba, «Empezó con lo de su puesto · N cambios» y, si hay cambios, «Regresar a lo de su puesto», con «Deshacer». Gerencia no se puede quitar a sí misma «Decidir quién entra al panel» (va con candado: «No te lo puedes quitar a ti»). Con la cuenta desactivada: «No puede entrar. Sus permisos se quedan guardados por si vuelve».
  - **Sus acciones, según su estado:**
    - Activa: «Su nombre y su correo» (una hoja con los dos; si cambia el correo, le llega uno para confirmarlo), «Su puesto», «Ver el panel como…» (solo mira, nada se guarda), «Su ficha del equipo» (ligarla) y «Desactivar su cuenta» («Deja de entrar; lo que hizo se queda»; primero pregunta y dice que se puede activar de nuevo).
    - **Invitación enviada:** volver a mandar la invitación, «Su nombre y su correo», «Su puesto» y cancelar la invitación (primero pregunta: «El enlace que le mandamos deja de servir», «Sí, cancelarla»).
    - **Cuenta desactivada:** volver a activarla («Entra con su misma contraseña»).
    - **Tu propia cuenta:** «Es tu cuenta. Tu nombre, tu correo y tu contraseña se cambian en Cuenta», con «Ir a Cuenta».
    - Y los de toda hoja: guardando y «No se pudo guardar».
  - **«Su puesto»** (nuevo contra hoy): una hoja con los tres puestos, cada uno con lo que hace, y el de hoy marcado. Dice «Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden» y el botón «Pasarla a Recepción». Hoy cambiar el puesto (`updateMember`) solo cambia la etiqueta y no toca los permisos.
  - **Servidor:**
    - «Su puesto» pide cambiar el puesto y dejarle los permisos de ese puesto en un paso: `updateMemberAction` más «Regresar a lo de su puesto» (`regresarAPuesto`, tarea 5 del plan de la 2b, ajustes de venta), o una acción que haga las dos. Lo decide el plan de Ajustes.
    - Cancelar la invitación es desactivar la cuenta: `setActiveAction`, que ya borra los enlaces mandados (`deleteResetTokens`). Después esa persona sale como «Desactivada», su correo sigue ocupado y volver a activarla no le manda nada. Cómo se le invita otra vez lo resuelve el plan de Ajustes; si pide una acción nueva, va ahí.
- **Agregar persona** (bloque 5, `invitar`; D-47): su propia página (migas Permisos), a la que se llega desde Permisos y desde «Invitarla» en la ficha de Equipo. Arriba dice «Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla». El formulario, con un ícono en cada campo: nombre, correo, «¿Qué va a hacer en el panel?» (el puesto en tres tarjetas con ícono: Coach, Recepción, Gerencia) y «¿Cuál es su ficha en el equipo?». «Al empezar va a poder»: los seis grupos de permisos con cuántos trae ese puesto, que cambia al tocar otro, y «Después puedes afinar sus permisos uno por uno desde su cuenta»; en computadora, a la derecha y fijo; en celular, debajo de las tarjetas. Abajo, «Mandar invitación». Servidor: `createMemberAction`.
- **«Agregar un puesto» y el Inicio de un puesto nuevo** (bloque 5, `puesto` e `iniciop`): están dibujados, pero **no entran en esta spec todavía**: ni esta spec ni los planes del servidor los traen (en el código los puestos son tres y fijos, `ROLE_KEYS`, y ninguna pantalla cambia con qué nace un puesto). **Decidido por el usuario el 2026-12-08:** primero se suma a esta spec (secciones 9 y 12; lleva migración, así que esa sesión va en xhigh) y luego entra al **plan de Ajustes** de la 3c, también en xhigh. Lo que falta: los puestos pasan a ser datos (migración); agregar, renombrar y quitar un puesto sin gente; cambiar con qué nace cualquier puesto (también los tres de siempre, solo para quien se invite después); y pasar a permisos los cuatro lugares que hoy preguntan por el puesto (Cuenta y cambiar el correo si es Gerencia, la nota de la clase y quién tiene ficha del equipo, `ROLES_WITH_CARD`). Hasta que esté en esta spec, Permisos no enseña «Agregar un puesto» ni deja cambiar con qué nace un puesto.
- **Permiso:** `cuentas.gestionar`.
- **Servidor:** las acciones de Usuarios que ya existen (`createMemberAction`, `resendInviteAction`, `changeEmailAction`, `linkTeamMemberAction`, `setActiveAction`, `setPermissionAction`, `updateMemberAction`), con las plantillas de puesto que ya existen («Volver a lo normal» es «Regresar a lo de su puesto»). Si «Regresar a lo de su puesto» de una vez pide una acción nueva, va en la 2b.

## 10. En la app de la alumna (dentro del plan de Ajustes)

- **El calendario de Reservar** se recorre deslizando cuando hay más de 7 días abiertos. Hoy son 7 fijos (2c). **Espera dibujo (3a).**
- **Aceptar los textos otra vez:** tras un «cambio de fondo», al entrar se le pide aceptarlos. **Espera dibujo (3a).**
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
| **Leer la semana** | De lunes a sábado, las seis tarjetas del dibujo; si algún día el horario trae domingo, se decide con su dibujo. Cada clase con hora, coach, ocupados y cupo, y si está cancelada. Cada día dice si las alumnas ya lo ven y, si no, cuándo se abre. Para Gerencia, los huecos (horas del horario de atención sin clase). La coach recibe solo sus clases. |
| **Cómo se arma la semana** | Lo que ven las alumnas no cambia de definición: de hoy a hoy + `abreDias` (con 7, de martes 1 a martes 8; spec 2A, decidido el 2026-12-01), más los días que Gerencia abra antes. Cada día, al empezar el día en la hora del estudio, la ventana avanza uno. El reloj crea las clases hasta hoy + `abreDias` + 7 (con 7, 15 días; la spec 2A decía 14), para que Gerencia vea la semana que sigue antes de que se abra; `abreDias` acepta hasta 60 y el reloj lo sigue. El equipo tampoco reserva por una alumna en días que ella aún no ve, como hoy. Al bajar `abreDias`, los días ya abiertos y sus reservas se quedan: solo se deja de abrir hasta alcanzar el número nuevo. |
| **Abrir una clase** (`clases.abrir`) | En un hueco, con la hora y la coach que elige Gerencia. El cupo sale de los reformers en uso. Es solo esa vez y no toca el horario de siempre. Si el día ya está abierto, se puede reservar desde ese momento. «Deshacer» mientras nadie la haya reservado. |
| **Abrir días antes** (`clases.abrir`) | «Abrir ya» abre ese día y los anteriores que falten, sin «Deshacer». «Abrir ya toda la semana» abre los días de esa semana; su «Deshacer» cierra de nuevo los que nadie ha reservado, y los que ya tienen reservas se quedan abiertos. |
| **Volver a abrir un día, la mañana o la tarde** (`clases.abrir`) | Las clases cerradas que aún no empiezan vuelven a estar abiertas, vacías. No se reserva a nadie ni se avisa a nadie. La bitácora guarda las dos cosas. |
| **Cancelar tarde y regresar la clase** (`reservas.alumnas` + `clases.devolver`) | En un solo paso: cancela como `cancelarPorAlumnaAction` con `expected: 'tarde'` y deja la devolución como `devolverClaseAction`, con su motivo. Si algo falla, no pasa nada. El lugar pasa a la lista de espera y el aviso a la alumna es el de siempre al cancelar. No aplica al Ilimitado. |
| **El horario de siempre** (`horario.editar`) | Por turnos, con la coach de cada turno. Se guarda con la fecha desde la que vale: hoy `schedule_slot` no la tiene, así que **pide migración**. Desde esa fecha, las clases ya creadas se comparan con el horario nuevo: **lo ajustado a mano esa semana gana** (otra coach, clase movida, clase extra o cancelada); una clase que sigue en su día y turno con otra hora se mueve con sus reservas, como «Mover una clase»; una que solo cambia de coach conserva sus reservas; una que desaparece se cancela como «Cancelar una clase» (se regresa la clase); una hora nueva crea su clase. A cada alumna afectada se le avisa. Si la fecha cae más allá de lo creado, solo se guarda. `abreDias` vive aquí. Al guardar se reconstruye la web (deploy hook). |
| **Los reformers** (`horario.editar`) | Agregar y sacar de uso. El cupo de las clases sale de los que están en uso. Sacar uno vale para las clases que aún no empiezan. Cada reserva en ese reformer pasa al primer lugar libre de su clase y a la alumna se le avisa para que elija otro si quiere. Si su clase no tiene lugar libre, esa reserva se cancela y se le regresa la clase, con aviso. Una oferta de la lista de espera que apartaba ese reformer pasa a otro lugar libre o, si no hay, se retira. |
| **La alumna desde la clase** | Una lectura para la hoja de la alumna en Clases: su paquete, para quien ve la clase; su teléfono, para todos menos la coach; su salud, por permiso. |
| **Quién canceló y cómo se cerró** | Se guarda en la clase quién la canceló y si el cierre fue del día, de la mañana o de la tarde, para pintarlo y para volver a abrir. |
| **Textos de fondo pendientes** | Mientras la alumna no acepta la versión nueva, al entrar a su app solo ve la pantalla para aceptarla. Sus reservas, lo que el equipo hace por ella y lo que la coach ve de su salud siguen igual. |
| **Paquetes** (`paquetes.editar`) | Crear, cambiar y dejar de vender, sin borrar. Lo ya comprado guarda su precio. Al guardar se reconstruye la web. |
| **Políticas** (`politicas.editar`) | Las 16 reglas (18 con `sinVenirDias` y `nuevaDias`, que ya crea la tarea 1 del plan del Inicio; la 2b solo los deja cambiar). Los interruptores, con «Deshacer». Un mapa fijo de qué regla aparece en qué sección de los textos legales, para el aviso. |
| **Textos legales e ícono** (`textos.editar`) | Al guardar, «Solo corregí algo» o «Es un cambio de fondo». Uno de fondo sube la versión que la alumna debe aceptar al entrar. El ícono, entre las cuatro opciones. |
| **Ver Paquetes y Políticas** (`ajustes.ver`) | Lectura para Recepción. |
| **Dos personas a la vez** | Cada guardado manda la marca de lo que leyó. Si cambió, contesta «Alguien cambió esto mientras lo veías.» con lo nuevo. |
| **Los 6 permisos** | En el catálogo, en las plantillas (sección 12) y en el reparto a las cuentas que ya existen, como los 12 del panel (`src/lib/permissions/reparto.ts`). |
| **El horario de la web** | El endpoint público lee el horario de siempre; Estudio conserva solo el horario de atención. |

## 12. Permisos

Los 6 nuevos, aprobados por el usuario el 2026-12-07 (pasan a la memoria `luma-permisos`):

| Clave | Texto en Permisos | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `clases.abrir` | Abrir una clase o un día antes | sí | no | no |
| `ajustes.ver` | Ver paquetes y políticas | sí | sí | no |
| `horario.editar` | Cambiar el horario y los reformers | sí | no | no |
| `paquetes.editar` | Cambiar los paquetes | sí | no | no |
| `politicas.editar` | Cambiar las políticas | sí | no | no |
| `textos.editar` | Cambiar los textos y el ícono | sí | no | no |

Con ellos son 35, en los 6 grupos de la pantalla Permisos (`fuente\p3-linea.js`, `PG`):

- **Clases (11):** los 10 del panel que no son de salud, más `clases.abrir`.
- **Salud (2):** `salud.ver_propias` y `salud.ver_todas`.
- **Alumnas (9):** los de la ola 1c.
- **Ajustes (5):** los de la tabla, menos `clases.abrir`.
- **Tu página (6):** `estudio.ver`, `estudio.editar`, `equipo.editar`, `perfil.proponer`, `galeria.editar` y `web.publicar`.
- **Accesos (2):** `perfil.aprobar` y `cuentas.gestionar`.

## 13. Lo que cambia en la spec 2A

En la spec 2A se anota una línea en «El reloj» que remite aquí. El resto lo aplica el plan que toca cada cosa:

- **«Crea las clases de los próximos 14 días»** pasa a «hasta hoy + `abreDias` + 7». Lo que ve la alumna no cambia de definición (de hoy a hoy + `abreDias`). Lo nuevo:
  - Gerencia puede abrir días antes.
  - Gerencia puede abrir una clase extra.
- **El calendario de Reservar** se recorre deslizando si hay más de 7 días abiertos.
- **Textos legales:** la spec decía «sin volver a pedirlos». Ahora, un cambio de fondo pide aceptarlos otra vez.
- **El horario de la web** sale del horario de siempre.
- **El cupo** sale de los reformers en uso, y se puede agregar uno.
- **Regresar deslizando** (D-41): va con «Correcciones de diseño en lo ya construido».

## 14. Dibujo que falta (para la 3a)

Se sumó a la lista de la 3a (lo de producción de la sección 5). Está anotado en la sección 17 de `PENDIENTES-FABLE.md` (2026-12-07). **La parte 1 de la 3a (bloque 5) cerró el 2026-12-08 con los puntos 6 y 7 y lo de producción; quedan para su parte 2 (bloque 6) los puntos 1 a 5 y 8.**

1. «¿Cómo paga?» con varias formas: cómo se reparte el monto.
2. Abrir una clase y abrir días antes desde el celular; el botón «Abrir una clase» de Clases del día con el cuadro nuevo.
3. Semanas pasadas en la semana.
4. El renglón de motivos al elegir «Se le regresa» al cancelar tarde.
5. «Darle un paquete» en la hoja de reservar, que pasa a «Vender paquete» con su paso de pago.
6. ~~La lista de Ajustes con el grupo «Tu página» y lo que queda de «Publicar».~~ **Dibujado:** bloque 5, `ajustes` y `publicar` (sección 9).
7. ~~Lo de cuentas en Permisos: invitar, reenviar, cambiar el correo, ligar a su ficha y desactivar.~~ **Dibujado:** bloque 5, `perm`, `persona` e `invitar` (sección 9).
8. En la app de la alumna: el calendario que se recorre deslizando y aceptar los textos tras un cambio de fondo.

Lo que la spec decide sin dibujo:

- **La campana arriba y la marca escondida** en las secundarias de los bloques 1 y 2: D-41. **Corregido por D-45:** en las secundarias de celular van «LÜMA» a la izquierda y la ✕ a la derecha, sin campana (sección 4); vale también para los bloques 1 a 4, aunque sus dibujos no lo traigan.
- **La pista en vez de pastillas sueltas** en los bloques 1 a 4: D-49 (sección 3); sus dibujos no se vuelven a hacer.
- **Las dos hojas de buscar,** iguales y altas.
- **«Reservarle»** abre reservar con ella ya elegida.
- **La foto de la coach a 1024:** la regla §6.
- **Los cambios del 2026-12-07:**
  - Vender, sin «Deshacer».
  - El celular, obligatorio en el alta.
  - «Llegó sin reserva», hasta que termina la clase.
  - Deshacer, en 15 minutos.

## 15. Dudas para las dueñas

Van a la sección 11 de la spec 2A, con lo que hace el código mientras no respondan:

- Las del bloque 2 y su servidor las agrega el plan de la ola 1c (su tarea 16).
- Las de los bloques 1 y 3 y las de esta spec las agrega esta rama, en el bloque «Salieron del panel, parte 1».

Las dos ramas escriben al final de esa sección: al unir la segunda, se conservan los dos bloques.

## 16. Lecturas de esta spec

1. **«3c».** Siempre «ola 3c» (planes) o «Caja (paquete 3c)».
2. **Las piezas comunes y los botones de Alumnas.** El plan de Hoy y Clases deja los lugares; el de Alumnas solo los enciende. Si al planear resulta más simple que Alumnas espere a Hoy y Clases completo, se dice en el plan y se avisa al usuario.
3. **«Hueco».** Una hora del horario de atención (Estudio) en que ese día no hay clase.
4. **«Se abre solo».** Al empezar el día en la hora del estudio (`America/Cancun`), con el reloj.
5. **Volver a abrir.** Abre lo que estaba cerrado por un cierre de día; una clase cancelada sola no se reabre (se abre otra en su hueco).
6. **Las páginas de los dibujos** se cuentan en el orden de `grupos` de `fuente\pN-linea-conf.js`. Si el artifact vivo numera distinto, manda el nombre de la página. El bloque 5 se cita solo por el nombre (`id`) de su pantalla.
7. **Cuando cambie lo de producción** con el dibujo de la 3a, esa sesión corrige la sección 5 de esta spec si hace falta. **Hecho el 2026-12-08** con la lista de `ELECCIONES-P5.md`, «Lo que cambia en la spec del panel, parte 1» (secciones 3, 4, 5, 6.1, 9 y 14). La parte 2 de la 3a (bloque 6) corrige lo suyo al cerrar.
8. **Reglas que puso Claude** al escribir y al corregir con la revisión. No vienen de un dibujo ni de una respuesta del usuario; el plan de la 2b las confirma con el usuario antes de programarlas:
   - «Abrir ya» un día abre también los días anteriores que falten.
   - El «Deshacer» de abrir toda la semana deja abiertos los días que ya tienen reservas.
   - Abrir una clase se deshace mientras nadie la haya reservado.
   - El horizonte del reloj (hoy + `abreDias` + 7); bajar `abreDias` no cierra días ya abiertos; el equipo no reserva en días que la alumna no ve.
   - Cómo un horario nuevo trata las clases ya creadas (sección 11) y que lo ajustado a mano gana.
   - Qué pasa con las reservas y las ofertas de un reformer que sale de uso.
   - Qué ve la alumna mientras no acepta un texto de fondo.
   - Cómo se corrige en el 2 una venta equivocada (sección 8).
   - Dos personas que cambian lo mismo en Ajustes.
   - Cómo se acomodan «Sin puesto» y Soporte en la tabla con filtro de Permisos, que el dibujo final no trae (sección 9): un puesto más en la tabla y en el filtro, solo cuando existe; a la cuenta sin puesto se le da uno con «Su puesto»; Soporte ve su propia cuenta como «tu propia cuenta».

## Fuentes

- `HOJA-DE-RUTA.md`, «Olas para terminar el 2»; `RUTA-EJECUCION-2.md`.
- `research\diseno-ui-ux\panel-reservas-2026-12-05\`: `ELECCION-LINEA.md`, `ELECCIONES-P1.md`, `ELECCIONES-P2.md`, `ELECCIONES-P3.md`, `ELECCIONES-P5.md`, `LEEME.md`, `fuente\`.
- `research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, §13, §15, §16, §17 y §19.
- `DESIGN_DECISIONS.md`, D-29 a D-41 y D-45 a D-49; `DESIGN_RULES.md` §6 y §11.
- `research\revisiones\decisiones-base-compartida-2026-12-07.md`.
- `PAQUETES-3-4-5.md` (sub-proyecto 3).
- Planes: `2026-12-06-panel-servidor.md` (unido), `2026-12-07-panel-alumnas-servidor.md` (rama `reservas-panel-alumnas`), `2026-12-07-base-compartida-pasos-1-2.md` (rama `reservas-base`).

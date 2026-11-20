# Rediseño del panel: Propuesta 3, "La luz del estudio"

Fecha: 2026-11-19. Estado: diseño elegido por el usuario. Cierra el sub-proyecto 1: después de este rediseño viene el cierre técnico y el 1 queda terminado.

## De dónde sale

1. Se capturaron todas las pantallas y estados del panel (56, en computadora y celular). Una auditoría encontró 74 cosas por mejorar.
2. Se hicieron tres propuestas. El usuario eligió la **Propuesta 3**, hecha con Fable desde cero: sin mirar el panel de hoy ni las otras dos propuestas, a partir de buenas prácticas, `lumapilates.mx`, el Instagram del estudio y la opción A del login (con foto).
3. Todo está en el artifact https://claude.ai/artifact/36TEbZgvcyrn9Ve7GFSyTP: capturas de hoy, auditoría, P1, P2, P3, login y el selector "Tu mezcla".

## Referencia visual (fuente de verdad)

`docs/diseno/p3/` guarda una copia de los diseños dentro del repo:

- `00-kit.html` a `12-avisos.html`: las 13 pantallas interactivas. Cada una tiene arriba la barra "Estado:" con sus estados, y se ven a 1440 px y a 390 px.
- `login-a-foto.html`: la opción A del login, punto de partida de `01-entrar.html`.
- `notas.md`: el concepto, las decisiones de computadora y celular, el movimiento, los contrastes y las fuentes de la investigación.
- `_fuente/`: los CSS, JS y módulos con que se generaron. `base.css` tiene los tokens exactos.

Al construir, cada pantalla se compara contra su HTML. Si el código y el diseño no coinciden, se ajusta el código, salvo que la diferencia sea por accesibilidad o por algo que el sistema no puede hacer; en ese caso se anota en el commit.

## Decisiones del usuario

| Tema | Decisión |
|---|---|
| Propuesta | P3, completa, en computadora y en celular. |
| Color | La versión **LÜMA**. La versión "Libre" (verde y miel) queda descartada. |
| Tipografía | Títulos en Young Serif y texto en Outfit en todo el panel. **Excepción:** los textos sobre foto llevan **Fraunces**, con la palabra destacada en itálica y en **color LÜMA**: tierra `#b2665a` sobre el velo oscuro de la foto (texto grande, contraste de 3:1 o más; si una foto no lo alcanza, se oscurece un poco el velo, nunca se cambia el color). No se usa el miel/ámbar. Por ejemplo "Un espacio para sentir, para mover, para *nutrir.*" en las portadas del login, Inicio y el kit. En celular es igual. Fuera de las fotos, la palabra destacada va en tierra (`--em`), sin itálica. |
| Vista previa | La de la pieza que se edita: tarjeta de la coach, contacto, horario, galería. Tiene que ser **idéntica a la web**: mismo marcado, mismas clases y estilos, mismas fotos y mismos recortes. En computadora es una columna fija a la derecha; en celular, un botón "Ver cómo se ve" que abre una hoja. |
| Página completa | Ver toda `lumapilates.mx` con los cambios sin publicar **no entra**. Pasa a la hoja de ruta (sub-proyecto 6, "Por valorar"). |
| Estados nuevos | Entran todos: "Enlace vencido", "Oculta", "Desactivada" y "Ajuste pedido". Por dentro ya existen; ahora tienen su diseño y su nombre. |

## Base (una sola vez, como componentes)

- **Tokens:** los de `_fuente/base.css` en su bloque LÜMA, pasados a variables de Tailwind 4 en `globals.css`:
  - fondo, superficie, marco y hundido;
  - tinta y suave;
  - primario y su color con cursor (tierra);
  - acento, palabra destacada y luz cálida (`--glow`);
  - bien, ámbar y error con sus tintes;
  - radios, sombras, las 3 curvas y las 5 duraciones.

  Cambiar un color o un radio se hace en un solo lugar.
- **Componentes:** botones (principal, secundario, de texto y peligro, con presión, foco y cargando), campos con anillo de límite, interruptor, chips y pastillas, tarjetas, aviso emergente con Deshacer, hoja lateral y hoja inferior, diálogo de confirmación, barra flotante, menú lateral, estados vacíos con nicho de luz, esqueletos de carga y retrato en arco.
  - Los de shadcn/Base UI que ya existen se reestilizan. Solo se reemplaza uno si el diseño no se puede lograr con él.
- **Movimiento:**
  - 3 curvas: resorte, salida suave y aceleración.
  - 5 duraciones: 110, 180, 280, 520 y 800 ms.
  - Entrada escalonada.
  - View Transitions como mejora progresiva.
  - Con "reducir movimiento" todo es instantáneo, salvo el indicador de "guardando".
- **Fuentes:** Young Serif, Outfit y Fraunces (solo itálica y regular para los textos sobre foto), cargadas con `next/font`.

## Armazón

| | Computadora | Celular |
|---|---|---|
| Navegación | Menú lateral sobre un marco, con grupos ("Tu página", "Accesos", "Para ti"). El contenido va en una hoja redondeada. Migas de pan. Buscador **Ctrl K** para ir a una sección o a una persona. | Barra flotante abajo con 4 secciones y "Más". Flecha de regreso en las pantallas hijas. |
| Publicar | Pastilla "N cambios sin publicar · Publicar" arriba a la derecha, con la luz que late. | La misma pastilla, compacta. En la pantalla de Publicar, el botón grande va fijo abajo. |
| Guardar | Barra flotante centrada abajo, que aparece al cambiar algo. | La barra de navegación se convierte en la de guardar. No se puede salir sin decidir. |
| Avisos emergentes | Abajo a la derecha. | Abajo, sobre la barra. |
| Hojas | Entran por la derecha (480 px). | Suben desde abajo, se cierran arrastrando y siempre tienen botón de cerrar. |

## Pantallas

Cada una sigue su HTML de referencia:

| # | Pantalla | Qué cambia en lo esencial |
|---|---|---|
| 01 | Entrar, olvidé, elegir contraseña | Foto del estudio con la frase del Instagram. Estados: faltan datos (dice qué falta), error, entrando, bloqueado con cuenta regresiva, enviado, enlace vencido. |
| 02 | Inicio | Mosaico en computadora: portada con foto, "Por revisar", tres secciones, actividad agrupada sin renglones repetidos y atajos. En celular, una columna en ese orden. La coach tiene su propio inicio. |
| 03 | Datos del estudio | Un solo Guardar para toda la pantalla, con vista previa del contacto y del horario. Validación al salir del campo y al guardar. Choque con "alguien más cambió esto". |
| 04 | Equipo | Renglones con asa, flechas y teclado, y la tira "Así salen en tu página", que se reordena en vivo. En celular, el orden se cambia en un modo aparte. Deshacer en lugar de confirmar. |
| 05 | Ficha | Vista previa de la tarjeta. Límite de texto amable: avisa "Te pasaste por 28" y no deja guardar. Recorte con la franja donde va el nombre. Interruptor "Mostrar en tu página", con el estado "Oculta". |
| 06 | Galería | Las 3 fotos acomodadas como en la web. Descripción opcional, con sugerencia. |
| 07 | Usuarios | Tabla en computadora: rol, qué puede editar, último ingreso y estado, con filtro y búsqueda. En celular, renglones. Agregar persona en una hoja. |
| 08 | Cuenta y permisos | Permisos en palabras: una frase que se reescribe sola, "Extra para una coach" y "Volver a lo normal". Se guardan solos y se pueden deshacer. "Ver el panel como…" enmarcado. Desactivar pide confirmación. Estado "Desactivada". |
| 09 | Mi perfil (coach) | El camino del cambio en 3 pasos. Retirar la propuesta. Leer el mensaje de la dueña cuando pide un ajuste ("Ajuste pedido"). |
| 10 | Solicitud | Antes y después. "Rechazar" pasa a ser **"Pedirle un ajuste"**, con motivos de un toque y mensaje obligatorio. |
| 11 | Publicar | Cambio por cambio, con quién y cuándo, antes y después, y "Regresar". Pasos visibles mientras publica. "No se perdió nada" y Reintentar si falla. **Historial de publicaciones.** |
| 12 | Avisos, sin acceso y Mi cuenta | Estados vacíos que explican y dan el siguiente paso. "Esta parte la llevan las dueñas". En Mi cuenta, **tamaño de letra** (Normal, Grande, Más grande), guardado por persona. |

## Comportamientos que cambian (no solo el aspecto)

1. **Deshacer en lugar de preguntar:** reordenar, regresar un cambio, quitar un renglón del horario, cambiar un permiso y retirar una propuesta se hacen al momento, con 7 s para Deshacer. El tiempo se detiene mientras el aviso tiene el cursor o el foco. Solo desactivar una cuenta pide confirmación.
2. **Un Guardar por pantalla:** guarda todo lo cambiado de una vez, con la versión esperada de cada parte, así que un choque se sigue detectando. Si una parte falla, ninguna se guarda.
3. **Salir con cambios sin guardar:** dentro del panel no se puede navegar sin guardar o descartar. Para cerrar la pestaña queda el aviso del navegador.
4. **Vista previa idéntica a la web** (ver Decisiones).
5. **Pedirle un ajuste:** mensaje obligatorio. La coach ve el mensaje con la foto de la dueña.
6. **Tamaño de letra por persona:** se guarda en la base y la sigue en cualquier dispositivo.
7. **Último ingreso** en Usuarios, a partir de las sesiones.
8. **Historial de publicaciones** a partir de la tabla `publication`.
9. **Buscador Ctrl K** en computadora: secciones y personas del equipo.
10. Los textos siguen la regla del público: nada de "el sistema" ni "renglón", y se dice qué hacer.

## Errores

- Nada nuevo puede romper lo que ya funciona: si una pieza falla al cargar, la pantalla muestra su estado vacío o su error y lo demás sigue.
- Deshacer usa las mismas acciones del servidor, con su revisión de permisos y de versiones.

## Pruebas

- **Lo que ya existe:** 514 automáticas y 52 de navegador. Se ajustan a los textos y botones nuevos sin perder lo que revisan.
- **Fidelidad de la vista previa:** una prueba arma cada vista previa y la parte correspondiente de la web real, con los mismos datos, y compara las capturas. Falla si se apartan más de un umbral pequeño.
- **Accesibilidad:** revisión automática de contraste y nombres en las pantallas principales, en computadora y celular.
- **Nuevos comportamientos:**
  - Deshacer en cada acción.
  - Guardar único, que no guarda nada si una parte falla.
  - Tamaño de letra.
  - Historial.
  - Pedirle un ajuste con mensaje obligatorio.
  - Ctrl K.
- **Al final:** se repite el recorrido de capturas de hoy y se compara con los diseños de `docs/diseno/p3/`.

## Entrega

- Rama `rediseno-p3`.
- El usuario lo revisa en local antes de subir nada, como en la Fase 2.
- Unir a main y desplegar, siempre con su OK.

## Fuera de este trabajo

- La vista previa de la página completa: sub-proyecto 6.
- La paleta "Libre".
- Los correos: ya tienen su diseño, "La diéresis".
- Las pantallas de reservas, pagos y caja: se diseñan en sus sub-proyectos, sobre esta base.

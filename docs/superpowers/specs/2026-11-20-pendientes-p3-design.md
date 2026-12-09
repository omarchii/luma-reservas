# Pendientes del diseño P3 ("P3b")

Fecha: 2026-11-20. Estado: diseño aprobado por el usuario. Va antes del sub-proyecto 2 (`HOJA-DE-RUTA.md`, sección 1.1).

## De dónde sale

El rediseño P3 se unió a main y se desplegó el 2026-11-20. Quedaron fuera las partes de los diseños de `docs/diseno/p3/` que no tenían respaldo en el servidor, más algunas diferencias de armazón y de comportamiento. La lista completa está al final de `docs/superpowers/plans/2026-11-19-rediseno-p3.md`, en "Pendientes que salieron al ejecutar P3". Este paquete las cierra.

La fuente de verdad visual siguen siendo los HTML de `docs/diseno/p3/`. Si el código y el diseño no coinciden, se ajusta el código, salvo por accesibilidad o por las decisiones de abajo; esas diferencias se anotan en el commit.

## Decisiones del usuario

| Tema | Decisión |
|---|---|
| Regla de contraseña | Se queda de 8 a 128 caracteres, sin exigir letra y número. El texto del diseño ("al menos una letra y un número") se ajusta a la regla real. |
| Avisos por correo | Solo "Cuando una coach propone un cambio". El resumen al publicar no entra. |
| Lema del menú | Debajo del logo va "Panel del equipo", como en el diseño. El lema sale del menú, así que no hace falta un ajuste nuevo. |
| Entrega | Rama local `pendientes-p3`. Al terminar se avisa al usuario, que lo revisa con `pnpm dev`. No se une a main ni se sube sin su OK, porque un push a main despliega y migra en Railway en ese momento. |
| Forma de trabajo | Igual que P3: un agente por tarea en su worktree, revisión de spec y de calidad por tarea, olas en paralelo, e2e corridos por el coordinador al cerrar cada ola y revisión final de toda la rama. |

## 1. Mi cuenta (`/panel/cuenta`, diseño `12-avisos.html`, vista "Mi cuenta")

### Nombre
- El campo Nombre se edita ahí mismo, con el botón "Guardar nombre". Respeta el conteo de letras del kit (`LimitedField`).
- Cambia `user.name`, que sale en el menú, Usuarios, Avisos y el registro. No cambia el nombre de su ficha del equipo; son datos distintos.
- El correo sigue sin editarse: "Con este correo entras. Para cambiarlo, pídeselo a otra dueña."

### Contraseña
- Sustituye al botón de hoy, que mandaba un correo para restablecerla. Muestra "La cambiaste por última vez el …" y el botón "Cambiar contraseña".
- Al tocar el botón se abren dos campos, "Contraseña de ahora" y "Contraseña nueva", cada uno con "Mostrar", y los botones "Guardar contraseña" y "Cancelar".
- La regla es de 8 a 128 caracteres, la misma de Poner contraseña.
- Se usa `changePassword` de Better Auth con `revokeOtherSessions: true`: la sesión actual sigue y las demás se cierran.
- Errores, en el tono de siempre:
  - contraseña de ahora incorrecta;
  - nueva demasiado corta;
  - demasiados intentos;
  - sin conexión.
- Columna nueva `user.password_changed_at` (migración 0010). Se llena al cambiarla, al ponerla por primera vez y al restablecerla con el correo.
  - En las cuentas que ya existen queda vacía, y la página dice "Aún no la has cambiado desde que entraste por primera vez." No se inventa una fecha.

### Sesión
- Se mantiene "Entraste hoy a las …" y "Cerrar sesión".
- Nuevo: "Cerrar en todos mis dispositivos". Cierra todas las sesiones de la cuenta, incluida la actual, con `revokeSessions`, y lleva a Entrar.
- Pide confirmar con el diálogo del kit, porque saca a la persona de todos lados.

### Avisos por correo
- Un interruptor: "Cuando una coach propone un cambio. Para que no se quede esperando."
- Solo lo ven las personas con permiso de revisar solicitudes. Viene encendido.
  - Se guarda en la columna nueva `user.email_on_requests`, booleana, por defecto `true`, en la misma migración 0010.
- Al cambiarlo se guarda al momento y sale un aviso con Deshacer, como en el diseño:
  - "Te avisaremos por correo de …";
  - "Ya no te llegará correo de …".
- El correo:
  - **Cuándo se manda:** cuando una coach manda una propuesta nueva (no cuando la edita sin mandarla).
  - **A quién:** a cada persona activa con permiso de revisar solicitudes y el interruptor encendido, menos quien la mandó.
  - **Plantilla:** nueva, en el estilo "La diéresis" de los correos de hoy (`src/lib/email/templates.ts`). Dice quién propuso y qué ficha, y trae el botón "Revisar la propuesta", que lleva a la solicitud.
  - **Si falla el envío:** la propuesta igual queda guardada, y el error se anota en el registro del servidor.
- En local y en las pruebas el correo no sale: se revisa con `pnpm correos:vista`.

## 2. Equipo (`04-equipo.html`, `05-ficha.html`)

### "Qué es en LÜMA"
- En la ficha, una sola lista, Instructora o Co-Fundadora, sustituye a "Rol" (texto libre) y "Grupo".
- Elegir una llena los dos campos de `team_member`:

  | Opción | `kind` | `role` |
  |---|---|---|
  | Instructora | `instructora` | "Instructora" |
  | Co-Fundadora | `fundadora` | "Co-Fundadora" |

- La web no cambia: sigue leyendo `role` y `kind`.
- Hoy todos los roles coinciden con su grupo, así que no se pierde nada.
  - Si al abrir una ficha su `role` no es uno de los dos, la lista muestra la opción que va con su `kind` y al guardar se escribe el `role` que le toca.
  - No hay migración de datos.
- En la solicitud de una coach, el campo se compara igual que hoy.

### "Quitar del equipo"
- Botón en la ficha, solo para quien puede editar el equipo.
- Se quita al momento, sin diálogo, con el aviso "Quitaste a … del equipo." y Deshacer durante 7 s. Si salía en la página, el aviso suma "Deja de salir en tu página en unos minutos." (cambiado por el usuario el 2026-12-08, ver «Esconder y quitar cambian la web al momento»).
- No se quita a una coach mientras dé un turno del horario de siempre que vale hoy o más adelante, ni mientras tenga clases en pie por dar (decidido por el usuario el 2026-12-08, caso 8 de Fable de la 2b): el error dice qué da («Da las tardes de lunes a jueves: elige quién las da primero.», «Tiene 3 clases por dar: cámbialas de coach primero.»). Esconderla de la web sí se puede. «Volver a abrir» un día no revive una clase de quien ya no está.
- Columna nueva `team_member.removed_at` (migración 0010). Una ficha quitada:
  - no sale en la lista del equipo, ni en el buscador, ni en las vistas previas;
  - sale de la página al momento (se pide reconstruir la web) y no cuenta como cambio sin publicar. **Solo se deshace en los 7 s del aviso** (aceptado por el usuario el 2026-12-08): ya no hay «… ya no sale en tu página» en Publicar ni «Regresar» que la devuelva al equipo;
  - no se puede editar ni recibir solicitudes.
- Al quitarla:
  - sus solicitudes abiertas se cierran con un aviso a la coach;
  - su cuenta deja de estar ligada a la ficha (`user_id` vacío);
  - queda en el registro.
- Deshacer la devuelve con su orden, pero no vuelve a ligar la cuenta ni a abrir las solicitudes. Por eso Deshacer guarda lo que había y lo repone en una sola acción, para no dejar la ficha a medias.
- No se borra de la base. Una ficha quitada y ya publicada se queda así; borrarla de verdad no entra en este paquete.

### Esconder y quitar cambian la web al momento (2026-12-08)
- Decidido por el usuario el 2026-12-08: esconder («Mostrar en tu página» apagado), quitar del equipo o volver a enseñar a alguien que sale en la última publicación pide reconstruir la web en seguida, como guardar un paquete. La página Equipo y el horario de la web la dejan de enseñar (o la vuelven a enseñar, con su ficha publicada) en unos minutos, y no cuenta como cambio sin publicar. Su ficha (nombre, foto, texto) sigue esperando a «Publicar». A quien nunca salió no se le reconstruye nada: mostrarla espera a «Publicar» («… sale en tu página»).
- **Esconder es para quien ya no debe salir en la página**, no para vacaciones (decidido por el usuario el 2026-12-08). Las vacaciones se manejan en el horario (la coach no da clases) y en la web sigue saliendo. Por eso se acepta este caso: si alguien publica mientras ella está escondida, la publicación nueva ya no la trae, y al volver a enseñarla espera a «Publicar» como persona nueva (el aviso lo dice: «… saldrá en tu página cuando publiques»).

### "Acomodar" (Ficha y Galería)
- Botón en la foto: abre el recortador de hoy (`photo-picker.tsx`) con la foto ya cargada, con "Volver a como estaba", "Cancelar" y "Usar así".
- Al usarla sale el aviso "Foto acomodada." con Deshacer.
- Desde ahora, al subir una foto se guarda también la original en R2, en la columna nueva `photo.original_key` (migración 0010). Se guarda enderezada, sin los datos de la cámara (ubicación, modelo), en WebP y con 4096 px como máximo de lado. La original no se publica en la web. El recorte vale como hoy.
- El almacén de fotos gana `get(key)` para leer un archivo (disco, memoria y R2).
- **Con original:** Acomodar recorta otra vez desde la original. Se crea una foto nueva, con sus versiones chica y grande, y la ficha o el lugar de la galería pasa a usarla. Deshacer vuelve a la foto anterior.
- **Sin original** (las que ya estaban subidas): Acomodar trabaja sobre la versión grande. Solo deja mover y acercar dentro de lo que hay, y un texto lo explica: "Esta foto se subió antes de poder acomodarla: puedes acercarla, pero no alejarla."
- El resultado se publica como cualquier cambio de foto: sale en tu página cuando publiques.
- Lo que deja de usarse se limpia igual que hoy las fotos sin uso, incluida su original.

## 3. Avisos y solicitudes (`12-avisos.html`, `10-solicitud.html`)

### Filtros de Avisos
- Chips "Todos" y "Sin leer" arriba de la lista. "Sin leer" muestra cuántos hay.
- El filtro va en la dirección (`?ver=sin-leer`) para que sobreviva a recargar.
- Con "Sin leer" vacío sale el estado vacío del diseño ("Todo leído").

### Después de aprobar
- La solicitud muestra "Aprobado. Gracias." con el texto del diseño: "El perfil nuevo de … se sumó a tus cambios sin publicar. Ella ya recibió el aviso."
  - También muestra la tarjeta aprobada.
  - Abajo van "Revisar y publicar N cambios", "Volver al equipo" y "Deshacer la aprobación".
- Deshacer la aprobación:
  - devuelve la ficha a como estaba antes de aprobar y la solicitud a "por revisar";
  - borra el aviso de aprobada que recibió la coach, o lo marca como deshecho si ya lo leyó;
  - queda en el registro;
  - sale el aviso "Deshiciste la aprobación. La solicitud sigue por revisar."
- Solo se puede deshacer si nadie ha cambiado la ficha desde la aprobación (se compara la versión), si no se ha publicado desde entonces y si la coach no mandó otra propuesta después. Si no se puede, el botón no sale y en su lugar dice por qué.
- Para poder devolverla, al aprobar se guarda en la solicitud lo que tenía la ficha antes (columna nueva `profile_change_request.before`, migración 0010).
- Las pantallas "Aprobado" y "Mensaje mandado" son cómo se ve la solicitud una vez respondida, así que también salen al volver a abrirla.

### Después de pedir un ajuste
- Sale "Mensaje mandado." con "… recibió tu mensaje y puede ajustar su propuesta. Su perfil en tu página se queda como estaba."
- Debajo va el mensaje bajo "Le escribiste", y el botón "Volver al equipo".

## 4. Armazón

- **Barra de arriba (computadora):** a la izquierda, el buscador (Ctrl K / ⌘K), con el mismo comportamiento de hoy. A la derecha:
  - "N cambios sin publicar · Publicar", o "Todo publicado" cuando no hay nada;
  - la campanita.
- **Menú lateral:**
  - aparece desde 1024 px (`lg`). Por debajo de ese ancho se usa el armazón del celular con su barra de abajo;
  - el buscador sale del menú;
  - debajo del logo dice "Panel del equipo";
  - arriba de la tarjeta de la persona va el enlace "Ver mi página · lumapilates.mx", que abre la web en otra pestaña;
  - en el código no queda el lema "Pilates • Coffee • Nutrition".
- **Celular:** "Ver mi página" también va en "Más", como en el diseño.
- Los e2e que hoy usan 768 px como frontera se ajustan a 1024.

## 5. Comportamiento

### Descartar
- Funciona igual en Estudio, Ficha, Galería y Mi perfil, con `showUndo` del kit:
  - los cambios vuelven al momento;
  - sale "Descartaste tus cambios." (el texto de hoy) con Deshacer durante 7 s;
  - Deshacer devuelve lo que se había escrito, sin guardarlo.
- Así Estudio deja de ser la única pantalla con ese comportamiento.

### Tiempo del aviso con Deshacer
- Al pasar el cursor o el foco, el tiempo se pausa. Al salir, sigue con lo que le quedaba, en vez de volver a empezar desde 7 s.

### Motion
- Se instala `motion`, que está en el stack de `CLAUDE.md`.
- El reordenar del equipo pasa a hacerse con su animación de diseño (`layout`), sustituyendo el FLIP escrito a mano, y respeta `prefers-reduced-motion`.
- No se cambian otras animaciones en este paquete.

## 6. Datos (migración 0010)

| Tabla | Columna | Tipo | Notas |
|---|---|---|---|
| `user` | `password_changed_at` | timestamp con zona, nulo | Ver sección 1. |
| `user` | `email_on_requests` | booleano, `true` | Ver sección 1. |
| `team_member` | `removed_at` | timestamp con zona, nulo | Las consultas del panel y de la vista previa filtran `removed_at is null`. La publicación lo usa para sacar la ficha. |
| `photo` | `original_key` | texto, nulo | Ver sección 2. |
| `profile_change_request` | `before` | jsonb, nulo | `{ bio, certification, photoId, version }` de la ficha antes de aprobar, y la versión que quedó. Ver sección 3. |

Todas las columnas se agregan sin quitar nada, así que la versión anterior del código sigue funcionando si `release` migra y luego falla (regla del README).

## 7. Permisos

- Cambiar tu nombre, tu contraseña, tus sesiones y tus avisos: cualquier cuenta, solo la suya.
- Quitar del equipo y Acomodar: el permiso de editar el equipo o la galería que ya existe.
- Deshacer la aprobación: el permiso de revisar solicitudes.
- No hay permisos nuevos. Se actualiza el registro vivo de permisos (`luma-permisos`) si alguna pantalla cambia lo que muestra.

## 8. Pruebas

- **Unitarias:**
  - cada acción nueva: nombre, contraseña, sesiones, interruptor de correo, quitar y deshacer, acomodar, deshacer la aprobación y filtros;
  - la plantilla del correo nuevo;
  - a quién se le manda el correo;
  - la publicación con una ficha quitada.
- **e2e:** cada flujo a tamaño computadora y celular, con el armazón en su frontera nueva de 1024 px.
- **axe:** sin fallas nuevas.
- **`pnpm fidelidad`:** en verde. La ficha quitada no debe cambiar la vista previa de las demás.
- **Antes de avisar al usuario:** `lint`, `tsc`, unitarias, e2e, `build` y `git log --format=%B main..HEAD | grep -ci claude` igual a 0.

## Fuera de este paquete

- El correo de resumen al publicar.
- Borrar fichas de verdad.
- Filtros de Avisos por tipo.
- Pasar a Motion animaciones que no sean el reordenar del equipo.

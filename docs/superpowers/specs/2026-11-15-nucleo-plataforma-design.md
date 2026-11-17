# Núcleo de la plataforma de LÜMA Pilates (sub-proyecto 1)

Fecha: 2026-11-15. Actualizada: 2026-11-16 (metodología por capas, base visual Opus v2, datos reales; las coaches proponen cambios y la dueña los aprueba; límites de texto). Estado: diseño aprobado; el plan de implementación se escribe en una sesión aparte.

## Metodología y base visual (decidido 2026-11-16)

- **Tres capas:** (1) base compartida, decidida una vez aquí: dirección visual marfil (`#F9F3E8` fondo, `#2B211B` tinta, `#9C5449` tierra, `#E3DBC9` arena), Young Serif en títulos y Outfit en texto, kit de componentes, armazón y permisos visibles con candado; se programa como componentes y variables (cambiar un color o radio es un solo lugar). (2) Pantallas de cada módulo: se diseñan justo antes de construirlo. (3) Inicio: se diseña al final; aquí es uno mínimo (saludo, estado de la página, atajos).
- **Base elegida:** prototipo Opus v2 (artifact https://claude.ai/artifact/HKHqqHAFcaimLvB4n1Heqz): menú lateral fijo en escritorio, editor de dos columnas con vista previa en vivo de la web, cabecera con contador de cambios y Publicar, barra inferior de 5 destinos en teléfono (Usuarios entra por el avatar), "Ver como" para probar permisos. El flujo de publicar toma de la versión Sonnet: tarjeta oscura con frases humanas, barra que sube, hoja "Vas a publicar" con antes y ahora, publicar sin bloquear, éxito con palomita animada, error con "Reintentar". El prototipo es la referencia visual; los archivos viven en el scratchpad de diseño y no son código de producción.
- **Fidelidad alta:** los diseños no son maquetas; el piso de calidad es `luma\mockups`.
- **Reglas de UX adicionales:** letra de 18 px, áreas táctiles de 48 px, etiquetas siempre visibles, validar al salir del campo, errores humanos, máximo 5 pestañas con texto, sin jerga, "reducir movimiento" respetado.
- **Decisiones de Opus aceptadas:** los permisos se guardan al instante y no pasan por Publicar (no se ven en la web); sin botón Publicar en la cabecera del teléfono (ya está en la barra inferior); si cambias una foto y falta su descripción cuenta como un solo cambio, con el aviso aparte; quitar persona pide confirmación y ofrece "Deshacer"; avisa al salir con cambios sin guardar; la foto se acomoda arrastrando, con zoom o con teclado.

## Objetivo

Construir la base sobre la que se montan las reservas: inicio de sesión del equipo con permisos, el panel donde la dueña edita lo que hoy está fijo en el código de la web, y la conexión que hace que la web pública se actualice sola. No incluye ninguna función de reservas.

Definición de terminado: la dueña entra desde su celular, cambia un teléfono y la foto de una coach, pulsa **Publicar en mi página** y en unos minutos `lumapilates.mx` muestra el cambio, sin tocar código ni terminal.

## Público y reglas de experiencia

- Usuarios de 20 a 60 años sin perfil técnico. Nada de jerga en pantalla (no "build", "deploy", "API"). Pocos pasos, textos cortos en español, botones y letra grandes, buen contraste.
- Admin mobile-first (celular y tablet, una columna) con menú lateral y dos columnas en computadora. Todo lo del 1 debe poder hacerse completo desde el celular.
- Las decisiones de UI, UX y efectos se toman viendo artifacts; el de 3 opciones solo para decisiones nuevas y grandes, y los ajustes pequeños se proponen una sola vez. Los efectos usan Motion, respetan "reducir movimiento" y nunca estorban la tarea.
- Los mockups guían, no deciden. Para el 1 aplican `3j` (ajustes de la dueña) y la parte de coaches de `2g`.

## Alcance

Dentro:
- Auth y roles del equipo (dueña, recepción, coach) con correo y contraseña.
- Permisos sueltos por persona, con roles como plantillas.
- Tabla de ajustes y datos del estudio editables.
- Equipo (coaches y fundadoras) con foto.
- Galería de la home (3 espacios) con cambio de foto.
- Endpoint público que consume la web y publicación con un botón.

Fuera (van a otros sub-proyectos):
- Cuenta e inicio de sesión de alumnas (2).
- Horario de clases, plantilla semanal, paquetes y precios (2). Mientras tanto la web los sigue leyendo del código.
- Pagos y caja (3), WhatsApp, lista de espera y reportes (4).
- Textos, FAQs, testimonios, beneficios y valores: se quedan en código por decisión del usuario.

## Stack

Next.js 16 + TypeScript, Drizzle ORM, Better Auth, Tailwind 4, shadcn/ui (Base UI), Motion, Postgres en Railway con recuperación a un punto en el tiempo activada, fotos en Cloudflare R2. Un solo ambiente en Railway (producción); lo que se quiera ver antes se prueba en local. Se agrega un ambiente de pruebas solo si hay necesidad real.

## Datos

- **Usuarios y sesiones:** las gestiona Better Auth. Inicio de sesión con correo y contraseña, sin registro abierto. La dueña crea las cuentas.
- **Permisos:** catálogo de permisos, permisos asignados por persona y plantilla por rol, todo en datos. Cambiar una plantilla no modifica cuentas ya creadas. Registro vivo en la memoria del proyecto (`luma-permisos`).
- **Ajustes:** tabla por grupo (contacto, dirección, horario de atención, redes, enlace de reservas). Cada ajuste se valida con un esquema en código, de modo que los sub-proyectos siguientes agregan ajustes sin migrar la base.
- **Equipo:** coaches y fundadoras (nombre, rol, certificación, bio, foto, orden, activa). Una coach puede ligarse a un usuario para proponer cambios a su propio perfil. Se oculta, no se borra.
- **Solicitudes de cambio de perfil:** lo que propone una coach (bio, certificación, foto) con su estado (en revisión, aprobada, rechazada), quién la revisó, cuándo y el motivo si se rechazó. Nunca toca la ficha real hasta que se aprueba.
- **Galería:** 3 espacios de la home (1 vertical y 2 cuadrados), cada uno con foto y texto alternativo.
- **Fotos:** referencia a cada archivo en R2, con versión chica y grande, recorte y reducción automáticos.
- **Bitácora:** quién cambió qué y cuándo, y cuándo fue la última publicación.

## Permisos del 1

| Permiso | Dueña | Recepción | Coach |
| --- | --- | --- | --- |
| Editar datos del estudio | sí | no | no |
| Editar coaches y equipo | sí | no | no |
| Proponer cambios a su propio perfil de coach | no | no | sí |
| Aprobar o rechazar cambios de perfil de coaches | sí | no | no |
| Editar galería | sí | no | no |
| Gestionar cuentas y permisos del equipo | sí | no | no |
| Publicar en la web | sí | no | no |
| Ver datos del estudio (solo lectura) | sí | no | no |
| Ver sus propios avisos (campanita) | sí | sí | sí (no es un permiso: cada quien ve los suyos) |

Cada función de los siguientes sub-proyectos declara sus permisos y los agrega a esta lista, a la plantilla de cada rol y a la pantalla de usuarios.

## Pantallas

- **Entrar:** correo y contraseña, con "Olvidé mi contraseña".
- **Inicio:** estado de la página ("al día" o "tienes cambios sin publicar") y accesos a Datos del estudio, Equipo, Galería y Usuarios.
- **Datos del estudio:** formulario por secciones con botón Guardar explícito, aviso "Guardado" y advertencia al salir con cambios sin guardar.
- **Equipo:** lista con fotos, ficha editable, reordenar arrastrando, Ocultar.
- **Galería:** los 3 espacios; un toque cambia la foto con vista previa y recorte.
- **Usuarios (Configuración):** lista, Agregar persona (el rol precarga las casillas, redactadas en español simple), editar y desactivar.
- **Mi perfil:** la ficha propia de una coach. Ella edita bio, certificación y foto y pulsa **Enviar para revisión**. Ve su perfil publicado y, aparte, lo que propuso con la etiqueta "En revisión". Mientras hay una solicitud abierta puede corregirla (se reemplaza, no se acumulan) o retirarla. Si se aprueba ve "Aprobado, se verá en la página cuando se publique"; si se rechaza ve el motivo y puede volver a intentarlo. No puede cambiar su nombre, su rol ni el orden.
- **Solicitudes (dentro de Equipo):** quien tenga el permiso de aprobar ve un contador en Equipo y en Inicio ("Gaby pidió cambiar su bio") y recibe un aviso dentro del panel, no por correo (cambio del 2026-11-17). Cada solicitud nueva o corregida genera un aviso, y la coach recibe otro cuando se aprueba o se rechaza. Cada solicitud muestra antes y ahora lado a lado, con **Aprobar**, **Rechazar** (motivo opcional, en palabras simples) y la opción de ajustar el texto antes de aprobar. Al aprobar, el cambio pasa a la ficha y queda como un cambio sin publicar más; sale en la web solo cuando alguien con permiso pulsa Publicar.
- **Avisos:** campanita con número de avisos sin leer, en el menú de computadora y en la cabecera del teléfono, y pantalla con la lista. Tocar un aviso lo marca como leído y lleva a lo que avisa. Es el canal de avisos del sistema; los sub-proyectos siguientes lo reusan.
- **Publicar en mi página:** botón siempre visible. Estados: "Tu página está al día", "Tienes cambios sin publicar", "Publicando… esto toma un par de minutos, puedes seguir trabajando", "¡Listo! Tu página ya está actualizada" (con la hora y aviso de que puede tardar un minuto en verse) y el mensaje de error con reintento. Antes de publicar muestra un resumen en palabras simples ("Cambiaste la foto de Gaby y el teléfono").
- **Alta de una persona:** la dueña la agrega con su correo y el sistema le manda un enlace para que ponga su contraseña. Requiere un servicio de correo transaccional. La primera cuenta de la dueña se crea una vez con un comando.

## Límites de texto

Todo campo que aparece en la web tiene un largo máximo para no romper el diseño. Se cuenta en caracteres, no en palabras, porque lo que se desborda es el espacio (una palabra larga ocupa como tres cortas). Los límites salen del diseño actual de la web y viven en código, en un solo lugar compartido por el formulario, el servidor y el endpoint; no son un ajuste del estudio porque dependen del diseño, no del negocio.

| Campo | Máximo | De dónde sale |
| --- | --- | --- |
| Nombre de la persona del equipo | 28 | "Valeria de Santiago Ruiz" (24) en una línea del título de la tarjeta |
| Rol | 20 | "Co-Fundadora", "Instructora" |
| Certificación | 40 | "Pilates Reformer · Avalada por la SEP" (37), en mayúsculas y una línea |
| Bio | 180 | la web la corta a 5 líneas sobre la foto; la más larga hoy tiene ~170 |
| Texto alternativo de una foto | 120 | lo lee el lector de pantalla, no se ve |
| Dirección | 90 | la dirección actual tiene ~70 |
| Horario de atención (cada renglón) | 32 | "6AM - 11AM · 5PM - 10PM" |

- El campo muestra un contador ("142 de 180") que cambia de color cerca del límite y no deja escribir de más; al pegar un texto largo avisa "Se recortó a 180 letras, revisa cómo quedó".
- El servidor vuelve a revisar el límite en cada guardado y en cada solicitud, aunque alguien salte el formulario.
- La vista previa en vivo muestra la tarjeta tal como se verá en la web, para que se note si queda bien.
- Si en el futuro cambia el diseño de la web, se ajusta el número en ese único lugar.

## Publicación a la web

1. La dueña guarda: el cambio queda en la base y el sistema lo marca "sin publicar".
2. Al pulsar Publicar, el sistema dispara el workflow de GitHub Actions que ya despliega `luma-web` (`workflow_dispatch`), con un token limitado a ese workflow.
3. El workflow reconstruye la web. Durante el build lee `/api/public/site`, que devuelve ajustes, equipo y fotos.
4. Si el sistema no responde durante el build, la web usa la última copia guardada de los datos y no se rompe.

Cambio frente al plan original: el aviso va a GitHub Actions, no a un deploy hook de Cloudflare Pages, porque así se despliega hoy la web.

## Errores

- Guardar falla: el formulario conserva lo escrito y dice "No se pudo guardar. Tus cambios siguen aquí. Intenta de nuevo".
- Subir foto falla: se queda la anterior y se ofrece reintentar.
- Publicar falla: los cambios siguen guardados, mensaje simple y reintento. El detalle técnico se registra para el desarrollador y no se muestra.
- Dos personas editan lo mismo: gana el último guardado, y a quien guarda segundo se le avisa "Alguien más cambió esto hace un momento" con la opción de ver lo nuevo.

## Seguridad

- Los permisos se verifican en el servidor en cada acción, no solo ocultando botones.
- Límite de intentos al iniciar sesión.
- Validación de tipo y tamaño de las fotos antes de subirlas.
- Bitácora de cambios.

## Pruebas

- Automáticas: permisos respetados en el servidor, formato del endpoint público, rechazo de fotos inválidas, uso de la copia guardada cuando el sistema no responde, límites de texto rechazados en el servidor, y que una solicitud de coach no cambie la ficha ni la web hasta que se apruebe y se publique.
- Navegador (Playwright): entrar, editar un dato, subir una foto y publicar.
- Antes de dar algo por terminado se corre y se verifica a mano.

## Datos iniciales

Se cargan como datos semilla los valores actuales de `site.ts` y `content.ts` (contacto, coaches, equipo, galería) para que la web se vea igual el día que se conecte.

Datos reales confirmados por el usuario (2026-11-16):
- **Dueñas** (rol Dueña): las tres fundadoras que la web muestra como "Co-Fundadora": Ximena, Valeria y Angelia. Recepción no tiene persona definida aún.
- **Instructoras:** Mary Tere, Gaby, Vero, Valeria de Santiago Ruiz y Andrea Silva Tappan. La cofundadora Valeria y la instructora Valeria de Santiago Ruiz son personas distintas.
- **Bios:** solo Angelia tiene bio en la web. Ximena y Valeria quedan sin bio (campo opcional; la web no muestra el bloque si está vacío).
- **Horario de atención** (dato del estudio, capturado de la web actual): lunes a sábado 6:00 a 11:00 y 17:00 a 22:00; domingo cerrado.
- **Horario de clases** (pertenece al sub-proyecto 2; referencia): según el sistema de citas actual, lunes a viernes 8, 9, 10, 18, 19 y 20 h; sábado 8, 9 y 10 h; domingo sin clases. No es lo mismo que el horario de atención y no se edita en el 1.
- **Precios y vigencias** (sub-proyecto 2; referencia): Muestra $150, Suelta $200, 8 clases $1,450 (30 días), 12 clases $2,100 (30 días), 16 clases $2,650 (45 días), Ilimitado $3,400 (30 días). La web de Astro cambia para leer del endpoint con la copia guardada como respaldo.

## Dependencias y pendientes por verificar

- Cuenta de Railway del estudio y su costo de un solo ambiente: verificar en la documentación oficial antes de proponer plan.
- Servicio de correo transaccional: verificar opciones y límites gratuitos antes de elegir.
- El dominio en Cloudflare es necesario para `reservas.lumapilates.mx`; mientras tanto se usa la URL de Railway (depende del sub-proyecto 0).
- Las fotos y el logo del mockup son de la clienta: confirmar permiso antes de publicarlos en producción.
- Diseño de UI del 1: resuelto con el prototipo Opus v2 (ver "Metodología y base visual"). No hay más rondas de diseño para el 1; las pantallas restantes se ajustan sobre lo construido.
- Ligar cuenta y ficha: al agregar una persona con rol Coach, la dueña elige "¿Cuál es su ficha en el equipo?" de la lista (o "Todavía no tiene ficha"). Se puede cambiar después desde la persona.
- "Avisar a las dueñas" por WhatsApp no se conecta en el 1; llega con el sub-proyecto 4.
- La web publica un horario de clases (lun–sáb 6–10 y 17–21) que no coincide con el del sistema de citas; se corrige en la web cuando llegue el sub-proyecto 2.

## Riesgos

- Que la dueña publique con una edición a medias: se mitiga con el resumen antes de publicar.
- Que el token de GitHub se filtre: permiso mínimo, solo disparar el workflow de `luma-web`.
- Que una foto de celular salga mal recortada: vista previa obligatoria antes de guardar.
- Repetir el error de pms y evobike: no se codifica ninguna regla de negocio, y cada función construye su configuración junto con ella.

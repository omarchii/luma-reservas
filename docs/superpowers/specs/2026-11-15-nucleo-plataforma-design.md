# Núcleo de la plataforma de LÜMA Pilates (sub-proyecto 1)

Fecha: 2026-11-15. Estado: diseño aprobado por secciones, pendiente de revisión de la spec escrita.

## Objetivo

Construir la base sobre la que se montan las reservas: inicio de sesión del equipo con permisos, el panel donde la dueña edita lo que hoy está fijo en el código de la web, y la conexión que hace que la web pública se actualice sola. No incluye ninguna función de reservas.

Definición de terminado: la dueña entra desde su celular, cambia un teléfono y la foto de una coach, pulsa **Publicar en mi página** y en unos minutos `lumapilates.mx` muestra el cambio, sin tocar código ni terminal.

## Público y reglas de experiencia

- Usuarios de 20 a 60 años sin perfil técnico. Nada de jerga en pantalla (no "build", "deploy", "API"). Pocos pasos, textos cortos en español, botones y letra grandes, buen contraste.
- Admin mobile-first (celular y tablet, una columna) con menú lateral y dos columnas en computadora. Todo lo del 1 debe poder hacerse completo desde el celular.
- Las decisiones de UI, UX y efectos se toman viendo artifacts con 3 opciones: la del mockup (`luma\mockups`) y 2 alternativas. Los efectos usan Motion, respetan "reducir movimiento" y nunca estorban la tarea.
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
- **Equipo:** coaches y fundadoras (nombre, rol, certificación, bio, foto, orden, activa). Una coach puede ligarse a un usuario para editar su propio perfil. Se oculta, no se borra.
- **Galería:** 3 espacios de la home (1 vertical y 2 cuadrados), cada uno con foto y texto alternativo.
- **Fotos:** referencia a cada archivo en R2, con versión chica y grande, recorte y reducción automáticos.
- **Bitácora:** quién cambió qué y cuándo, y cuándo fue la última publicación.

## Permisos del 1

| Permiso | Dueña | Recepción | Coach |
| --- | --- | --- | --- |
| Editar datos del estudio | sí | no | no |
| Editar coaches y equipo | sí | no | no |
| Editar su propio perfil de coach | sí | no | sí |
| Editar galería | sí | no | no |
| Gestionar cuentas y permisos del equipo | sí | no | no |
| Publicar en la web | sí | no | no |
| Ver datos del estudio (solo lectura) | sí | sí | sí |

Cada función de los siguientes sub-proyectos declara sus permisos y los agrega a esta lista, a la plantilla de cada rol y a la pantalla de usuarios.

## Pantallas

- **Entrar:** correo y contraseña, con "Olvidé mi contraseña".
- **Inicio:** estado de la página ("al día" o "tienes cambios sin publicar") y accesos a Datos del estudio, Equipo, Galería y Usuarios.
- **Datos del estudio:** formulario por secciones con botón Guardar explícito, aviso "Guardado" y advertencia al salir con cambios sin guardar.
- **Equipo:** lista con fotos, ficha editable, reordenar arrastrando, Ocultar.
- **Galería:** los 3 espacios; un toque cambia la foto con vista previa y recorte.
- **Usuarios (Configuración):** lista, Agregar persona (el rol precarga las casillas, redactadas en español simple), editar y desactivar.
- **Mi perfil:** la ficha propia de una coach.
- **Publicar en mi página:** botón siempre visible. Estados: "Tu página está al día", "Tienes cambios sin publicar", "Publicando… esto toma un par de minutos, puedes seguir trabajando", "¡Listo! Tu página ya está actualizada" (con la hora y aviso de que puede tardar un minuto en verse) y el mensaje de error con reintento. Antes de publicar muestra un resumen en palabras simples ("Cambiaste la foto de Gaby y el teléfono").
- **Alta de una persona:** la dueña la agrega con su correo y el sistema le manda un enlace para que ponga su contraseña. Requiere un servicio de correo transaccional. La primera cuenta de la dueña se crea una vez con un comando.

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

- Automáticas: permisos respetados en el servidor, formato del endpoint público, rechazo de fotos inválidas, uso de la copia guardada cuando el sistema no responde.
- Navegador (Playwright): entrar, editar un dato, subir una foto y publicar.
- Antes de dar algo por terminado se corre y se verifica a mano.

## Datos iniciales

Se cargan como datos semilla los valores actuales de `site.ts` y `content.ts` (contacto, coaches, equipo, galería) para que la web se vea igual el día que se conecte. La web de Astro cambia para leer del endpoint con la copia guardada como respaldo.

## Dependencias y pendientes por verificar

- Cuenta de Railway del estudio y su costo de un solo ambiente: verificar en la documentación oficial antes de proponer plan.
- Servicio de correo transaccional: verificar opciones y límites gratuitos antes de elegir.
- El dominio en Cloudflare es necesario para `reservas.lumapilates.mx`; mientras tanto se usa la URL de Railway (depende del sub-proyecto 0).
- Las fotos y el logo del mockup son de la clienta: confirmar permiso antes de publicarlos en producción.
- Artifacts de UI antes de programar: estructura del admin (menú, inicio y ficha de coach) y botón Publicar con sus estados.

## Riesgos

- Que la dueña publique con una edición a medias: se mitiga con el resumen antes de publicar.
- Que el token de GitHub se filtre: permiso mínimo, solo disparar el workflow de `luma-web`.
- Que una foto de celular salga mal recortada: vista previa obligatoria antes de guardar.
- Repetir el error de pms y evobike: no se codifica ninguna regla de negocio, y cada función construye su configuración junto con ella.

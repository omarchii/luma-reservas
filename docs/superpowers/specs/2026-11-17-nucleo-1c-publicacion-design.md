# Núcleo 1C: publicación (sub-proyecto 1)

Fecha: 2026-11-17. Estado: diseño aprobado por el usuario; el plan de implementación se escribe a partir de aquí.

Spec madre: `2026-11-15-nucleo-plataforma-design.md` (secciones "Publicación a la web", "Errores" y "Pruebas"). Planes anteriores: 1A (`2026-11-16-nucleo-1a-cimientos.md`) y 1B (`2026-11-17-nucleo-1b-contenido.md`).

## Reparto de lo que queda del sub-proyecto 1

Lo que antes era "1C" se divide en dos (decisión del usuario, 2026-11-17):

- **1C Publicación (esta spec).** Todo se construye y se prueba en local, sin cuentas nuevas. Al terminar, en la computadora se hace el recorrido completo: cambiar una foto, publicar y ver la web local con el cambio. La página real no cambia.
- **1D Producción (spec aparte, al terminar 1C).** Railway con Postgres y recuperación a un punto en el tiempo, R2 real, correo real, token de GitHub de producción y los pendientes de endurecimiento de 1A y 1B (IP real detrás del proxy, límite de intentos en la base, tokens con hash, cabeceras de seguridad, scripts en producción, migraciones en cada despliegue, pruebas con Postgres real, fechas con zona horaria, índices y `CHECK`, limpieza de fotos huérfanas y de avisos viejos). Cierra con la definición de terminado de la spec madre: la dueña publica desde su celular y `lumapilates.mx` muestra el cambio.

## Objetivo

Que la dueña vea qué cambió desde la última vez, lo revise con el antes y el ahora, regrese lo que no quiera y pulse **Publicar** para que la web se reconstruya con esos datos. Si algo falla, sus cambios siguen guardados y puede reintentar.

## Diseño visual

Propuesta aprobada: https://claude.ai/artifact/LWF6DG8SqP9c7jXWveKZKx (8 pantallas, computadora y teléfono). Investigación: `luma\research\diseno-ui-ux\04-publicar-regresar-cambios.md`, que se suma a la sección 1 de `03-inspiracion-patrones.md`. Sigue la base Opus v2 y el flujo de publicar de Sonnet.

- **Computadora:** una cabecera en el área de contenido con "lumapilates.mx · publicada el <día> a las <hora>, por <persona>", el número de cambios sin publicar y el botón **Publicar**. En Inicio, la tarjeta oscura "Tienes N cambios sin publicar" con las frases y "Revisar y publicar". La hoja "Vas a publicar" se abre como panel lateral.
- **Teléfono:** Publicar ocupa un lugar de la barra inferior, solo para quien puede publicar; mientras se publica, ese lugar dice "Publicando". La hoja sube desde abajo. Los renglones largos (bios) van plegados con "Toca para ver el antes y el ahora".
- **Estados:** "Tu página está al día" · "Tienes N cambios sin publicar" · hoja "Vas a publicar N cambios" · barra "Publicando tu página… Toma un par de minutos. Sigue trabajando." con avance · "¡Listo! Tu página ya está actualizada" con palomita verde animada, hora, lista de lo publicado, "Ver mi página" y "Volver al inicio" · "No se pudo publicar. Tus cambios siguen guardados" con **Reintentar**.
- **Regresar:** cada renglón de la hoja trae "Regresar a como está en la página". Se hace al momento, sin cuadro de confirmación, y aparece "<Lo que regresó> quedó como está en tu página · Deshacer" unos segundos (mismo patrón que "Quitar persona" de 1B). Esto cambia lo que decía la pregunta original ("con confirmación"), con el respaldo de la investigación.
- **Mi perfil (coach):** "Hoy en tu página" y "Al publicarse" lado a lado, con la tarjeta tal como sale en la web, y el aviso "Aprobaron tu … Se verá en tu página cuando una dueña publique".
- **Sin permiso de publicar:** en computadora el botón se ve con candado ("Una dueña publica los cambios"). En teléfono no aparece en la barra. Lo guardado lleva la marca "Sin publicar" y el aviso "Guardado. Una dueña lo publicará."
- La palomita verde es el único color fuera de la paleta. Las animaciones respetan "reducir movimiento".

## Cómo funciona

### La copia publicada

- Tabla `publication`: número consecutivo, estado (`publicando`, `lista`, `fallo`), copia del contenido público (`snapshot`, JSON), quién la pidió, cuándo empezó y cuándo terminó, identificador de la corrida en GitHub y detalle técnico del error (solo para el desarrollador, nunca en pantalla).
- Al pulsar Publicar se congela la copia de todo lo que sale en la página: los ajustes del estudio (todos los grupos), el equipo visible en su orden y los 3 espacios de la galería. Las fotos van por su clave de almacén y sus medidas, más las direcciones de la versión chica y la grande.
- Una sola función arma el contenido público a partir de la base (`buildPublicSite`). La usan la copia, la comparación y "Mi perfil".

### Sin publicar y el resumen

- "Sin publicar" es la diferencia entre lo que arma `buildPublicSite` hoy y la copia de la última publicación `lista`. No se cuenta desde la bitácora: un cambio que se deshizo a mano no cuenta.
- La comparación devuelve una lista de cambios. Cada uno trae su frase ("Cambió el teléfono del estudio", "Cambió la foto de Gaby", "Ya no saldrá Vero", "Agregaste a <nombre>", "Cambió el orden del equipo", "Cambió la foto 2 de la galería"), el antes y el ahora, el permiso que hace falta para regresarlo y la referencia de qué regresar. Quién lo cambió y cuándo sale de la bitácora, si existe.
- Granularidad: un renglón por campo visible en la web (un dato del estudio, el nombre, rol, certificación, bio o foto de una persona, la foto o descripción de un espacio de galería), uno por persona que aparece o desaparece y uno por cambio de orden del equipo.
- **Publicación de arranque:** al sembrar los datos (`db:seed`), si no existe ninguna publicación, se crea la número 1, `lista`, con la copia de lo sembrado. Así el contador empieza en cero y la carga inicial no cuenta como cambio. Esto cierra el pendiente de 1B. `fotos:importar` también actualiza esa copia mientras siga siendo la única publicación, para que las fotos importadas no cuenten como cambios.
- **Fotos sin descripción:** si un espacio de la galería tiene foto y le falta su descripción, Publicar se apaga con el motivo "Primero describe la foto que falta en la galería" y un enlace a Galería (como en el prototipo).

### Regresar un cambio

- Regresa ese renglón a lo que tiene la última copia `lista`, con las mismas reglas de guardado de 1B: versión esperada, aviso de choque con "Ver lo nuevo" y "Guardar lo mío", y anotación en la bitácora ("Regresó el teléfono a como está en la página").
- Persona recién agregada (no está en la copia): su renglón dice "Quitar de la página" y la oculta. Persona oculta que sí está en la copia: vuelve a mostrarla (ya no: desde el 2026-12-08 esconderla cambia la web al momento y no es un cambio sin publicar; ver la spec de pendientes-p3, «Esconder y quitar cambian la web al momento»). El orden: regresa al orden de la copia para las personas que estaban en ella.
- Foto: vuelve a apuntar a la foto de la copia. Por eso, ninguna foto que aparezca en una copia publicada cuenta como huérfana (anotado para la limpieza de 1D).
- Permiso: el de editar esa parte (`estudio.editar`, `equipo.editar` o `galeria.editar`). La hoja solo la abre quien tiene `web.publicar`. "Deshacer" vuelve a poner lo que había antes de regresar, con las mismas reglas.
- Si al regresar ya no queda ningún cambio, la hoja dice "Tu página está al día" y Publicar se apaga.

### Publicar

1. Revisa el permiso `web.publicar` en el servidor (bloqueado en "Ver como"), que haya cambios, que no falten descripciones y que no haya otra publicación `publicando`. Una restricción en la base garantiza que solo haya una a la vez.
2. Crea la publicación `publicando` con la copia congelada y la anota en la bitácora.
3. Dispara el workflow `Deploy Pages` de `luma-web` (`workflow_dispatch`) con la entrada `publicacion=<número>`. Si GitHub no acepta, la publicación pasa a `fallo` al momento y la dueña ve el error.
4. El workflow lleva `run-name: Publicación <número>`. Mientras alguien tenga abierto el panel, este pregunta cada pocos segundos por el estado. El servidor busca la corrida por ese nombre y consulta su resultado a GitHub, sin hacerlo más de una vez cada pocos segundos aunque haya varias pantallas abiertas.
5. Desenlaces: la corrida termina bien → `lista` (ahora es "lo publicado"). Termina mal o se cancela → `fallo`. Pasan 15 minutos sin terminar → `fallo`. Si nadie tiene el panel abierto, se resuelve en la siguiente consulta de cualquier pantalla.
6. Lo que se guarde mientras se publica queda para la siguiente publicación. Reintentar crea una publicación nueva con lo que esté guardado en ese momento.

El disparador de GitHub es intercambiable, como el correo: `github` (real, con `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO` y `GITHUB_WORKFLOW`) y `simulado` (local y pruebas: termina bien o mal tras unos segundos, según una variable, sin tocar GitHub). La variable `PUBLISH_PROVIDER` elige. En producción es obligatoria y la revisa `checkEnv` (1D conecta el token real).

### La puerta pública `/api/public/site`

- `GET`, sin sesión. Entrega la copia de la última publicación que la web debe construir: la que está `publicando` si la pide ese build (`?publicacion=<número>`), y si no, la última `lista`.
- Solo trae contenido público: nada de correos de cuentas, permisos, solicitudes ni fichas ocultas. Lleva número de publicación, fecha y versión del formato (`formato: 1`).
- Cabeceras de caché cortas y un límite de consultas por IP.
- Las fotos van con direcciones completas (en local, `http://localhost:3000/fotos/…`; en producción, `R2_PUBLIC_URL`).

### La web (`luma-web`)

- Un módulo de datos del sistema (`src/data/sistema.ts`) que, durante el build, pide la puerta (`SISTEMA_URL`) y revisa el formato con un esquema.
  - Si el build viene de una publicación (variable `PUBLICACION` presente) y el sistema no contesta o el formato no sirve: el build falla a propósito. La página publicada se queda como estaba y la corrida sale en `fallo`.
  - Si no viene de una publicación (push de código): también pide la puerta, que le da la última publicación `lista`. Solo si el sistema no contesta o el formato no sirve usa la copia guardada `src/data/sistema.json`, y lo avisa en el registro del build.
- Pasan a leerse del sistema: contacto, dirección y mapa, horario de atención, redes y enlace de reservas (`site.ts`), equipo y fundadoras (`content.ts` `team`/`instructors`) y las 3 fotos de la galería. Lo demás de `content.ts` (FAQs, testimonios, beneficios, valores, horario de clases y paquetes) se queda en código.
- El color de fondo de cada tarjeta del equipo se alterna por posición (pendiente de 1B). La bio vacía no muestra el bloque.
- Fotos: se usan directo desde las direcciones de la puerta, con `srcset` de la versión chica y la grande. Revisar que los dos espacios "cuadrados" de la galería se vean cuadrados (pendiente de 1B).
- Workflow `Deploy Pages`:
  - acepta la entrada `publicacion` y la pasa como `PUBLICACION`;
  - lleva el `run-name`;
  - la concurrencia ya no cancela una publicación en curso cuando llega un push;
  - pide `contents: write`;
  - después de un despliegue bueno de una publicación, guarda la copia en `src/data/sistema.json` y la sube con el token propio de GitHub, que no vuelve a disparar el despliegue.
- La copia inicial de `src/data/sistema.json` se genera de los datos actuales de la web para que nada cambie el día que se conecte.

### Mi perfil

Muestra "Hoy en tu página" con lo que tiene la última copia `lista` para su ficha y, si lo guardado es distinto, "Al publicarse" con lo guardado. Cuando son iguales, solo una tarjeta. Esto cierra el pendiente de 1B.

### Inicio y bitácora

- Inicio muestra el estado de la página, la tarjeta de cambios sin publicar (para quien puede publicar) y "Última publicación: <día y hora>, por <persona>".
- Publicar, publicación lista, publicación fallida y regresar un cambio se anotan en la bitácora.

## Permisos

No hay permisos nuevos. `web.publicar` ya existe (solo las dueñas). Regresar usa los permisos de edición de cada parte. Ver la cabecera con el estado de la página no requiere permiso. Actualizar el registro vivo `luma-permisos` con estas reglas.

## Errores

| Qué pasa | Qué ve la dueña |
| --- | --- |
| GitHub no acepta el aviso (sin internet, token vencido) | "No se pudo publicar. Tus cambios siguen guardados", con Reintentar. No queda ninguna publicación en curso. |
| La web falla al construirse o pasan 15 minutos | El mismo mensaje con Reintentar. La página sigue como estaba. |
| Ya hay una publicación en curso | "Ya se está publicando. Cuando termine podrás publicar lo que falte." |
| Choque al regresar un cambio | El aviso de choque de 1B. |
| Cierra el panel mientras publica | Nada. Al volver ve el resultado. |
| No hay cambios | "Tu página está al día" y Publicar apagado. |
| Falta la descripción de una foto | Publicar apagado con el motivo y el enlace a Galería. |

El detalle técnico de cada falla se guarda en la publicación y en el registro del servidor, nunca en pantalla.

## Pruebas

**Sistema (Vitest):**
- `buildPublicSite` solo trae lo visible y el formato acordado.
- La comparación detecta cada tipo de cambio (dato del estudio, cada campo de una ficha, foto, orden, ocultar y mostrar, persona nueva, foto y descripción de galería) y no cuenta lo deshecho a mano.
- Regresar deja ese renglón igual que la copia, respeta permisos y versiones, y Deshacer lo devuelve.
- La publicación de arranque deja el contador en cero, también después de `fotos:importar`.
- La puerta entrega la copia congelada aunque haya ediciones después, y no trae nada privado.
- Estados de la publicación con el simulador: buena, falla al disparar, falla en la corrida, 15 minutos sin respuesta y una sola a la vez (también con dos intentos simultáneos).
- Una solicitud aprobada no sale en la puerta hasta que se publica.
- Permisos en el servidor y bloqueo en "Ver como".

**Web (pruebas de `luma-web`):**
- Con el sistema contestando, se construye con esos datos.
- Sin sistema: el build de publicación falla y el de código usa la copia.
- Un formato inválido cuenta como "no contestó".

**Navegador (Playwright, computadora y teléfono):** entrar como dueña, cambiar el teléfono y una foto, ver el resumen, regresar un cambio y deshacerlo, publicar con el simulador y ver "¡Listo!". Error simulado y Reintentar. La coach ve "Hoy en tu página" y "Al publicarse".

**Prueba a mano (cierre de 1C):** sistema y web corriendo en local; cambiar una foto, publicar con el simulador y construir la web local contra la puerta, que muestra el cambio.

## Fuera de 1C (van a 1D)

Railway, R2 real, correo real, token real de GitHub y su prueba contra `luma-web`, dominio `reservas.lumapilates.mx`, y todos los pendientes de endurecimiento listados arriba. La limpieza de fotos debe contar como usadas las fotos de cualquier copia publicada.

## Riesgos

- **La corrida de GitHub no se encuentra por su nombre** (retraso de la lista de corridas): se reintenta la búsqueda hasta el límite de 15 minutos.
- **Un push y una publicación casi al mismo tiempo:** la concurrencia del workflow ya no cancela publicaciones. Un push que despliega después usa la última copia `lista` de la puerta, así que no regresa la página a datos viejos.
- **La copia del repo se queda vieja si el commit del workflow falla:** solo afecta los builds de código con el sistema caído; queda en el registro del build.

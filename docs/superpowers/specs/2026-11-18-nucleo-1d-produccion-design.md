# Núcleo 1D: producción (sub-proyecto 1)

Fecha: 2026-11-18. Estado: diseño aprobado por el usuario por secciones; falta su revisión del documento escrito.

Spec madre: `2026-11-15-nucleo-plataforma-design.md` (su definición de terminado es la meta de 1D). Antecedentes: spec de 1C (`2026-11-17-nucleo-1c-publicacion-design.md`, sección "Fuera de 1C") y las secciones de pendientes de los planes 1A, 1B y 1C.

## Objetivo

Poner el sistema en producción y cerrar el proyecto 1. Al terminar, la dueña entra desde su celular a `app.lumapilates.mx`, cambia un teléfono y la foto de una coach, pulsa **Publicar en mi página** y en unos minutos `lumapilates.mx` muestra el cambio, sin tocar código ni terminal.

1D incluye, además, todos los pendientes de endurecimiento, pantalla, accesibilidad y código que dejaron 1A, 1B y 1C, salvo los que esta spec manda a otro sub-proyecto o descarta con su razón.

## Estado de partida (2026-11-18)

- **Dominio.** Registrador Squarespace. Propietario en Squarespace: la cuenta "NewStella" del dev anterior, que paga la renovación (13 de febrero de 2027, MXN 900). Titular (registratario): el dev, a título personal. El usuario es **administrador del dominio** en Squarespace: puede cambiar DNS y servidores de nombres e invitar administradores, pero no paga, no controla la renovación ni puede borrar.
- **DNS.** El 2026-11-18 el usuario cambió los servidores de nombres a su Cloudflare (`eve`, `micah`). La zona está activa y `lumapilates.mx` y `www` ya sirven `luma-web` desde Cloudflare Pages. La zona trae TXT de "este dominio no manda correo" (SPF `-all`, DKIM vacío, DMARC `reject`).
- **Cuentas.** Todo queda a nombre del usuario por ahora (decisión del 2026-11-18): Cloudflare (con su correo de la universidad), GitHub (`omarchii/luma-web`) y las cuentas nuevas de 1D. El traspaso al estudio es un paso del usuario sin fecha de código.
- **Repos.** `reservas` no tiene repo remoto todavía. Quedan ramas viejas `nucleo-1c` (reservas) y `publicacion-1c` (web) ya unidas a `main`.

## Decisiones

| Tema | Decisión |
| --- | --- |
| Organización | Un plan en tres bloques: **B1** endurecer en local (sin cuentas), **B2** dejar listo el despliegue en código, **B3** puesta en marcha (pasos del usuario, pruebas en vivo y cierre). Más **W**: la rama de la web. |
| Railway | Plan Hobby (US$5/mes con US$5 de uso incluidos; estimado US$5 a 10 en total). Respaldos programados (diario 6 días, semanal 27, mensual 89). PITR se activa solo si el botón aparece en Hobby. |
| Condición para el sub-proyecto 2 | Antes de abrir reservas: pasar a Pro (US$20/mes) o confirmar PITR activo. Con reservas y pagos, perder horas de datos ya no es aceptable. |
| Correo | Resend, plan gratis (3,000 correos al mes, 100 al día). Remitente `LÜMA Pilates <no-responder@lumapilates.mx>`. |
| Fotos | Cloudflare R2, bucket `luma-fotos`, dominio `fotos.lumapilates.mx`. Capa gratis: 10 GB y 1 millón de escrituras al mes. |
| Publicar | Token de grano fino del usuario, solo el repo `luma-web`, permiso **Actions: lectura y escritura**, vigencia de 1 año. |
| Dirección del sistema | `app.lumapilates.mx`, CNAME a Railway **solo DNS** (nube gris), para que Railway vea la IP real. |
| Configuración de Railway | En su panel, a mano, documentada en el README. Railway retiró `railway.json`: un servicio nuevo no lo puede usar y deja de leerse el 2026-12-01 (docs.railway.com/infrastructure-as-code). |
| Pruebas con Postgres real | `embedded-postgres` en local (Postgres de verdad, sin Docker), en un comando aparte `pnpm test:pg`. |

Cambio del 2026-11-18, durante B3: el sistema y su admin quedan en `app.lumapilates.mx`, porque van a ser más que reservas. `reservas.lumapilates.mx` se guarda para la parte de las clientas (reservar y comprar paquetes), que se diseña en el sub-proyecto 2. El dominio no se conecta hasta que todo esté probado.

Fuentes de precios y límites, leídas el 2026-11-18: railway.com/pricing, docs.railway.com (plans, backups, point-in-time-recovery, pre-deploy-command, public-networking/specs-and-limits), resend.com/pricing, resend.com/docs/add-a-domain, developers.cloudflare.com/r2/pricing y r2/buckets/public-buckets, docs.github.com (workflows REST 2026-03-10, permisos de tokens de grano fino), support.squarespace.com (permisos y propiedad de dominios).

## Cómo queda armado

```
lumapilates.mx ──────────── Cloudflare Pages (luma-web)
app.lumapilates.mx ─── Railway: app Next.js ── Postgres (Railway, red interna)
fotos.lumapilates.mx ────── Cloudflare R2 (bucket luma-fotos)
correo ─────────────────── Resend
Publicar ───────────────── token de GitHub → workflow Deploy Pages de luma-web → lee app.lumapilates.mx/api/public/site
```

- **Railway.** Un proyecto con dos servicios, Postgres y la app. La app se despliega con cada push a `main` del repo privado `omarchii/luma-reservas`.
  - Comando previo al despliegue: `pnpm release` (migrar y luego `db:seed`). Si falla, Railway no cambia de versión y sigue la anterior.
  - Ruta de salud: `/api/salud`. Railway espera a que conteste antes de cambiar de versión. Contesta 200 si la app arrancó y la base responde; no expone nada privado.
  - Comandos de construcción y arranque: `pnpm build` y `pnpm start`. Node 22.23.4 fijo (`engines` y `.node-version`) y pnpm 11.1.1 (`packageManager`).
  - `DATABASE_URL` usa la URL interna de Postgres (`${{Postgres.DATABASE_URL}}`). El pool de conexiones tiene tamaño fijo.
- **Variables de producción.** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://app.lumapilates.mx`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM`, `RESEND_API_KEY`, `PHOTO_STORAGE=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=luma-fotos`, `R2_PUBLIC_URL=https://fotos.lumapilates.mx`, `PUBLISH_PROVIDER=github`, `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO=omarchii/luma-web`, `NEXT_PUBLIC_WEB_URL=https://lumapilates.mx` (se lee al construir), `CORREO_DESARROLLADOR` (avisos técnicos, ver abajo).
- **Correo con DMARC `reject`.** Los TXT de la raíz se quedan. Resend pone su SPF en su subdominio de envío y firma con DKIM propio (`resend._domainkey`), así que DMARC pasa por DKIM alineado.
- **Web.** Variable del repo `luma-web`: `SISTEMA_URL=https://app.lumapilates.mx`.

## Bloque B1: endurecer en local

Todo se construye y se prueba en la computadora, sin cuentas.

### Base de datos

- Las fechas de las tablas de Better Auth (`user`, `session`, `account`, `verification`) pasan a `timestamp with time zone`, como las demás.
- `CHECK` para `team_member.kind`, el estado de `profile_change_request`, `gallery_slot.slot` y `photo.purpose`, con los mismos valores que hoy revisa el código.
- Índices `notification (user_id, created_at)` y `profile_change_request (team_member_id)`.
- Al agregar a alguien al equipo, el `sortOrder` se calcula dentro de una transacción con candado, para que dos altas simultáneas no queden con el mismo orden.
- El arranque de la publicación (ensure y refresh) corre bajo un candado de Postgres (`pg_advisory_xact_lock`), así que dos `db:seed` a la vez no chocan. El refresh deja de exigir "única publicación" y exige "ninguna publicación hecha por una persona": si la primera publicación de la dueña falla, las fotos importadas después no cuentan como cambios.
- **Reglas de migración, desde ahora:**
  1. Toda migración es compatible con la versión anterior del código: primero se agrega lo nuevo y lo viejo se quita en un despliegue posterior. Así, si `release` migra y luego falla la siembra, la versión anterior sigue funcionando sobre la base nueva.
  2. `db:seed` no puede fallar por datos existentes: se puede correr muchas veces seguidas, y hay una prueba de eso.

### Seguridad

- **IP real.** En producción, Better Auth toma la IP de `X-Real-IP` (`advanced.ipAddress.ipAddressHeaders`), la cabecera que documenta el proxy de Railway. La puerta pública y el límite de subidas usan la misma función. Ya no se usa el primer valor de `X-Forwarded-For`. En local, sin esa cabecera, se usa una IP fija.
- **Límite de intentos en la base** (`rateLimit.storage: 'database'` y su tabla), para que sobreviva a los despliegues.
- **Tokens con hash** (`verification.storeIdentifier: 'hashed'`). `invite.ts` y `reset-tokens.ts` dejan de buscar `reset-password:%` en texto plano y siguen funcionando.
- **Cabeceras de seguridad** en todas las rutas: `Content-Security-Policy` básica, con `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` y `Referrer-Policy: strict-origin-when-cross-origin`. La CSP permite las fotos de `R2_PUBLIC_URL`.
- **Límite de subidas** en `/api/fotos`: 30 por persona por hora. Al pasarlo: "Subiste muchas fotos seguidas. Espera un rato y vuelve a intentar."
- Los errores de envío de "Olvidé mi contraseña" y "Cambiar mi contraseña" se anotan en el registro del servidor con un prefijo claro. A la persona no se le dice si el correo existe.
- El límite de la puerta pública sigue en memoria (una sola instancia). Al pasar el tope, las entradas viejas se quitan en bloque, sin ordenar.

### Publicar y la puerta pública

- **Corrida por número.** Al disparar el workflow, si la respuesta de GitHub trae `workflow_run_id`, se guarda en la publicación y se consulta directo. Si no viene, se busca por el nombre "Publicación N", como hoy. Esto evita choques con otra base que dispare al mismo repo o tras restaurar la base.
- **Aviso cortado por tiempo.** Si el aviso a GitHub se corta por tiempo (no por una respuesta de error), la publicación no se marca como falla al momento: se busca la corrida por nombre y esa búsqueda decide.
- **Plazo.** Los 15 minutos cuentan desde que la corrida empieza a trabajar (`run_started_at` o estado `in_progress`), no mientras espera en la fila. Tope total de 30 minutos desde el aviso. El reloj es siempre el de Postgres.
- **La puerta entrega una lista explícita** de datos del estudio (contacto, dirección y mapa, horario de atención, redes, enlace de reservas), nunca todos los ajustes. Una prueba falla si crece la lista de ajustes y la puerta no la revisa.
- **Caché.** La puerta responde con `Cache-Control: no-cache`.
- `/api/publicacion` lleva try/catch y `no-store`, y no arma la copia y la comparación completas en cada consulta si nada cambió.
- Se valida la forma de `GITHUB_REPO` (`dueño/repo`).
- "Quién y cuándo" de cada cambio se calcula por campo y dentro de una transacción. `getPublishView` lee dentro de una transacción.
- Regresar un cambio es atómico y deja una sola entrada en la bitácora. Deshacer deja su propia entrada.
- `revert.ts` reconoce el choque de lista con un error con tipo, no comparando texto.
- Visible y orden llevan versión esperada en los servicios.
- Un ajuste guardado inválido no entra a la copia: mientras exista, Publicar se detiene con "Antes de publicar, revisa Datos del estudio: <grupo> tiene un dato que no sirve" y se anota en el registro. (Ajuste del plan: omitirlo dejaría la web sin ese dato, porque la web necesita todos los grupos.)
- Las huellas de orden usan ids, no nombres. La huella de "Ahora saldrá X" cubre todos los campos de la ficha, no solo la foto.
- Pruebas que faltan: `approvedUnpublished`, galería con foto en la copia, las acciones de publicar y la ruta de estado.
- **Aviso del token.** Cada respuesta de GitHub trae la fecha de vencimiento del token (`github-authentication-token-expiration`). El sistema la guarda y, 30 días antes, manda un correo a `CORREO_DESARROLLADOR`, una vez por semana hasta que cambie el token. La dueña no ve nada de esto. Si el token ya venció, el detalle de la publicación fallida dice "token vencido".

### Fotos y avisos

- **Limpieza diaria** dentro del propio servidor (una sola instancia). Al arrancar y cada hora revisa si ya pasaron 24 horas desde la última limpieza, cuya fecha se guarda en la base.
  - **Fotos.** Se borran las que nada usa y tienen más de 24 horas. Cuentan como usadas las de fichas del equipo, espacios de la galería, solicitudes de las coaches (abiertas e historial) y **cualquier copia publicada**. Se borra el archivo del almacén (R2 o disco) y luego la fila. Si falla el borrado del archivo, la fila se queda para el siguiente intento.
  - **Avisos.** Se borran los de más de 180 días, leídos o no.
- El almacén de fotos gana `delete(key)` en R2, disco y memoria.
- Se arregla el choque falso al regresar una ficha cuya foto anterior ya se borró.

### Permisos y código

- `syncCatalog` ya no vuelve a llenar la plantilla de un rol que la dueña vació a propósito. Solo llena plantillas nuevas y permisos nuevos.
- Quien pierde `perfil.aprobar` deja de ver los avisos de aprobación pendientes. Al aprobar, se revisa que la coach todavía tenga `perfil.proponer`.
- La guardia de escritura exige que toda acción exportada de un archivo `'use server'` pase por `runAction` o `runReadAction`.
- Hook compartido `useVersionedForm` para Estudio, Equipo, Galería y Mi perfil.
- Código repetido: el `z.enum` de `revert.ts` usa `MEMBER_FIELDS`; la frase "publicada <cuándo>, por <quién>" sale de una sola función; un solo `NO_STORE`; `SLOT_SHAPES` sale de `GALLERY_SLOTS`.

### Pantalla y accesibilidad

- El Toaster tiene `containerAriaLabel` en español ("Avisos") y sale abajo a la derecha en computadora, para no tapar el estado de la cabecera.
- Deshacer dura 20 segundos y se pausa mientras tiene el foco o el puntero encima (WCAG 2.2.1).
- El lector ya no lee "Publicar , 1 sin publicar" (espacio de más), ni en Publicar ni en Equipo.
- El layout usa `viewportFit: 'cover'`, para que funcione el área segura del teléfono.
- En "Ver como", Publicar se ve apagado con su motivo.
- Al cerrar el panel de revisión por un enlace a la misma pantalla, el foco regresa al botón que lo abrió. El panel se cierra al angostar la ventana.
- Tras una falla y "regresar todo", la línea y la cabecera ya no dicen "tus cambios siguen guardados" si no queda ningún cambio. "Revisa que tengas internet" solo sale cuando falló el aviso, no cuando falló la construcción de la página.
- Los textos alternativos de las fotos nuevas son específicos ("Foto nueva de Gaby"). "Tu foto nueva" solo sale si cambió la foto.
- La lista de ¡Listo! va en presente ("Ya no sale"), como el diseño.
- `diff.ts` no usa `JSON.stringify` para mostrar ajustes: cada tipo de ajuste tiene su forma de decirse en palabras.
- El aviso de cada pantalla cuenta solo los cambios de esa pantalla.
- La tarjeta de cambios lleva el ícono, las miniaturas y la línea "Antes de publicar verás…" del diseño.
- El panel de publicar ya no consulta dos veces al abrirse.
- Una aprobación que no cambia nada le dice a la coach "Revisaron tu propuesta; tu perfil ya estaba así".
- **Mi perfil:** si la ficha aún no está en lo publicado pero ya es visible, sale "Al publicarse saldrás así". "Hoy en tu página" muestra el nombre y el puesto publicados. En computadora, las dos tarjetas van lado a lado, como el diseño.

### Pruebas

- `vitest.config` usa 3 workers y tiempos de 60 segundos, para que `pnpm test` pase sin banderas aunque la máquina esté cargada.
- `pnpm test:pg` corre contra Postgres real (`embedded-postgres`): `lockAccountAdmin` con dos transacciones de verdad, dos Publicar a la vez (que salga 23505 y no 40001; si sale 40001, el código lo trata igual) y dos `db:seed` a la vez.
- El `toHaveURL` de `preparar.setup.ts` espera lo suficiente para la primera compilación de `next dev`.
- `publicar.spec` ya no depende de que `contenido.spec` deje la foto de galería descrita: prepara lo suyo.
- El simulador gana el modo "espera" (la corrida no termina mientras el archivo lo diga), y con él se prueba que la coach no ve la tarjeta flotante mientras hay una publicación en curso.

## Bloque W: la web (`luma-web`, rama `produccion-1d`)

- **La copia guardada es la que usó el build.** El job `deploy` sube como artefacto `sistema-usado.json`, y `guardar-copia` lo descarga y lo sube al repo en vez de volver a pedir la puerta. Antes revisa formato, número y que no traiga `sistemaError`.
- **Reintento del build de publicación.** Hasta 3 intentos, con unos segundos entre uno y otro, antes de dar por caído el sistema.
- `guardar-copia` tiene tiempo límite a nivel de job.
- Un espacio de galería sin foto no deja una caja vacía.
- El JSON-LD de `Layout.astro` toma el horario de atención y la dirección del sistema.
- Con el correo vacío, Footer, Contacto, Privacidad y Términos ocultan el "mailto:" y el "Email:".
- Una foto de galería con descripción vacía sale con `alt=""` (decorativa), no con texto inventado.
- Se revisa con fotos del sistema que los dos cuadros "cuadrados" de la galería se vean cuadrados en computadora.
- Pruebas: un espacio con `photo: null` queda sin imagen; la prueba del enlace de reservas busca el `href`; `vitest run` sin build previo no lee un `sistema-usado.json` viejo.
- README: si algún día se protege `main`, el push de la copia necesita que `github-actions` pueda saltarse la protección.

## Bloque B2: dejar listo el despliegue (en código)

- `checkEnv` **rechaza `PUBLISH_PROVIDER=simulado` en producción** (`NODE_ENV=production`) y no deja arrancar el servidor. `.env.example` lo explica. Las e2e no corren en modo producción, así que no les afecta.
- `checkEnv` exige también `CORREO_DESARROLLADOR` en producción.
- Los scripts funcionan sin devDependencies: `tsx` y `@next/env` pasan a `dependencies`. Las migraciones usan el migrador de `drizzle-orm`, no `drizzle-kit`.
- Script `pnpm release`: migra y luego corre `db:seed`. Si cualquiera de los dos falla, termina con error.
- Ruta `/api/salud`.
- Node fijo: `engines.node` `22.23.4` y `.node-version`.
- Pool de Postgres con tamaño fijo. SSL solo si se usa la URL pública (el script de carga inicial).
- Script `pnpm fotos:probar-r2`: sube un archivo de prueba, lo lee desde `R2_PUBLIC_URL` y lo borra. Si el bucket se queja de las sumas de verificación, el `S3Client` usa `requestChecksumCalculation` y `responseChecksumValidation` en `'WHEN_REQUIRED'`.
- `fotos:importar` y `crear-duena` corren contra producción desde la computadora con `railway run` y la URL pública de la base, sin copiar secretos al chat ni al repo.
- CI de `reservas` en GitHub Actions: lint, tsc, test y build en cada push y PR.
- README: sección "Producción" con los ajustes de Railway, las variables, la carga inicial, la fecha de vencimiento del token, las reglas de migración y cómo restaurar un respaldo.

## Bloque B3: puesta en marcha

### Pasos del usuario (a mano)

Lo que crea o cambia algo en GitHub, Railway, Cloudflare o Resend se hace solo después de preguntarle al usuario. Los secretos se copian directo de una página a otra, nunca por el chat ni al repo.

1. **GitHub.** Dar permiso para crear el repo privado `omarchii/luma-reservas` y subir `main` y la rama `nucleo-1d`.
2. **Railway.**
   1. Crear la cuenta y pagar el plan Hobby.
   2. Crear un proyecto y agregar Postgres.
   3. En Postgres › Backups, activar los respaldos programados y, si aparece, "Enable PITR".
   4. Agregar la app desde el repo `luma-reservas`, rama `main`.
   5. En los ajustes de la app, copiar del README los comandos (construir, arrancar, previo al despliegue) y la ruta de salud.
   6. Agregar el dominio `app.lumapilates.mx`. Railway da un CNAME y un TXT de verificación.
3. **Cloudflare DNS.** En la zona `lumapilates.mx`, agregar el CNAME y el TXT de Railway con la nube **gris** (solo DNS).
4. **Cloudflare R2.**
   1. Activar R2 (puede pedir una tarjeta aunque no cobre).
   2. Crear el bucket `luma-fotos`.
   3. En su configuración, conectar el dominio `fotos.lumapilates.mx`.
   4. Crear una llave de API solo para ese bucket, con lectura y escritura de objetos.
5. **Resend.**
   1. Crear la cuenta.
   2. Agregar el dominio `lumapilates.mx`.
   3. Copiar sus registros a Cloudflare con la nube **gris**.
   4. Esperar "Verified".
   5. Crear una llave solo para enviar, limitada a ese dominio.
6. **Token de GitHub.**
   1. En GitHub › Settings › Developer settings › Fine-grained tokens, crear uno con dueño `omarchii`, solo el repo `luma-web`, el permiso Actions en lectura y escritura, y 1 año de vigencia.
   2. Anotar la fecha de vencimiento en el README.
   3. En `luma-web` › Settings › Variables › Actions, agregar `SISTEMA_URL=https://app.lumapilates.mx`.
7. **Secretos en Railway.** Pegar en las variables de la app los valores de los pasos 4 a 6, el secreto de sesiones (se genera con `npx -y auth@1.7.25 secret`) y el correo para avisos técnicos.
8. **Carga inicial, una vez, desde la computadora.**
   1. Instalar la herramienta de Railway e iniciar sesión.
   2. Con `railway run`, correr `fotos:importar ../web` (sube las fotos de la web a R2).
   3. Correr `crear-duena` para Ximena, Valeria y Angelia con sus correos reales. A cada una le llega su invitación.
9. **Después, sin fecha de código.**
   - Antes del 13 de febrero de 2027: pedir al dev que pase la propiedad del dominio en Squarespace a una cuenta del usuario o del estudio (primero se invita como administrador) y que cambie el titular a una de las dueñas (lo aprueban el correo viejo y el nuevo).
   - Opcional: pasar el registro del dominio a Cloudflare (un .mx tarda hasta 10 días y el código llega al correo del titular).
   - Pasar las cuentas al estudio cuando el usuario lo decida.
   - Pasar Railway a Pro o confirmar PITR antes de empezar el sub-proyecto 2.

### Pruebas en vivo (antes de que entre la dueña)

Las corre el desarrollador con permiso del usuario:

1. `/api/salud` contesta, y el registro de Railway muestra que corrió `release`.
2. Subir una foto desde el panel: llega a R2 y se ve en `fotos.lumapilates.mx`. Con esto se confirma que `Content-Length` llega hasta `/api/fotos`; si no llegara, se ajusta la revisión del 411.
3. Una invitación de prueba llega por Resend, no cae en spam y su enlace abre `app.lumapilates.mx`.
4. Una primera publicación real: la corrida sale en GitHub como "Publicación N", termina bien y el commit de la copia no dispara otro despliegue. `lumapilates.mx` no cambia, porque los datos son iguales.
5. Cinco intentos fallidos de entrar desde una IP bloquean solo esa IP.

## Cierre del proyecto 1 (pruebas a mano)

1. **Tarea 19 de 1C, en local**, con el simulador:
   1. Cambiar el teléfono en Estudio y la foto de una coach.
   2. En Inicio debe decir "Tienes 2 cambios sin publicar". Revisar el antes y el ahora, regresar un cambio, tocar Deshacer y publicar.
   3. Construir la web local contra la puerta: debe mostrar el teléfono y la foto nuevos.
   4. Repetir en la vista de teléfono (375 px) con otro cambio.
   5. Probar la falla del simulador y Reintentar.
2. **Prueba real de la spec madre:**
   1. La dueña entra desde su celular a `app.lumapilates.mx`.
   2. Cambia un teléfono y la foto de una coach.
   3. Pulsa **Publicar en mi página**. En unos minutos `lumapilates.mx` muestra el cambio.
   4. Si era una prueba, lo regresa y publica otra vez.

Todo sin texto técnico en pantalla.

## Ramas y forma de trabajo

- `reservas`: rama `nucleo-1d` desde `main`. `web`: rama `produccion-1d` desde `main`.
- Ejecución con agentes: un implementador por tarea, una revisión de cumplimiento del plan y una de calidad por tarea, y al final una revisión de cada rama completa.
- En paralelo: W con todo B1. Dentro de B1, las áreas que no tocan los mismos archivos (seguridad, publicar, fotos y avisos, permisos y código, pantalla, pruebas), cada una en su worktree, después de las migraciones de base de datos, que van primero y en orden. B2 al terminar B1. B3 necesita los pasos del usuario.
- Si una librería o un servicio no coincide con el plan, el agente lo anota en el commit.
- Ningún commit lleva atribución a Claude. Nada se sube a GitHub ni se une a `main` sin preguntar.

## Verificación

- `reservas`: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm test:pg`, `pnpm test:e2e` y `pnpm build`.
- `web`: `pnpm lint` y `pnpm test`.
- En cada repo: `git log --format=%B main..HEAD | grep -ci claude` da `0`.
- Pruebas nuevas clave:
  - el servidor de producción no arranca con `PUBLISH_PROVIDER=simulado`;
  - la limpieza no borra fotos de copias publicadas;
  - la puerta solo entrega la lista permitida;
  - Publicar usa `workflow_run_id` y cuenta el plazo desde que empieza la corrida;
  - la IP sale de `X-Real-IP`;
  - `db:seed` se puede correr dos veces seguidas;
  - el aviso del token sale 30 días antes.

## Fuera de 1D

| Pendiente | Destino | Razón |
| --- | --- | --- |
| Si `enlaceReservas` deja de ser Acuity, `Precios.astro` sigue armando enlaces de Acuity | Sub-proyecto 2 | Los botones de compra dependen de los paquetes, que se mudan al sistema en el 2. |
| Pasar Railway a Pro o confirmar PITR | Antes del sub-proyecto 2 | Con reservas y pagos, perder horas de datos no es aceptable. |
| Ambiente de pruebas en Railway | Sub-proyecto 2, si hace falta | Decisión vigente: un solo ambiente hasta que haya una necesidad real. |
| Contador de intentos por correo | Descartado | Bloquear por correo permite dejar fuera a la dueña escribiendo mal su correo. Basta el límite por IP real. |
| Que la puerta sin sesión deje de consultar a GitHub | Descartado | Esa consulta (tope de 1 cada 5 s) evita que un push regrese la página a la copia anterior cuando nadie tiene el panel abierto. |
| Carrera teórica de N-1 en la puerta | Descartado | Dura menos de 5 segundos y solo afecta a un build por push en ese instante. |
| Deshacer un regreso cuando ya se publicó | Descartado | Bloquearlo es correcto: el cambio ya salió en la página. Se puede cambiar a mano. |
| Avisar a la coach cuando se regresa un campo que le aprobaron | Descartado | Lo que sale en la página lo decide la dueña, y la coach ve "Hoy en tu página". |
| Recrear las bases locales sembradas en 1B | Descartado como tarea | Paso de una sola vez. Queda como nota en el README. |
| Decidir dónde se muestra la bitácora (1A) | Descartado | Ya resuelto en 1B. |
| Traspaso de cuentas, propiedad y titular del dominio, registro a Cloudflare | Pasos del usuario | No es código. Fecha límite del dominio: 13 de febrero de 2027. |

## Riesgos

| Situación | Qué pasa | Qué se hace |
| --- | --- | --- |
| Vence el token de GitHub | Publicar falla con "No se pudo publicar. Tus cambios siguen guardados". No se pierde nada. | Correo al desarrollador 30 días antes. Crear un token nuevo toma unos minutos. |
| Un error estropea datos a media tarde, sin PITR | Al restaurar el respaldo diario se pierde lo hecho desde la madrugada. En el 1 son pocos cambios de contenido. | Respaldos diarios ahora; Pro o PITR antes del sub-proyecto 2. |
| Falla la migración en `release` | Railway no cambia de versión y sigue la anterior. Llega un correo de Railway. | Se corrige y se vuelve a subir. |
| La migración se aplica y luego falla la siembra | La versión anterior corre sobre la base nueva. | Las migraciones son compatibles con la versión anterior y la siembra es repetible (reglas de B1). |
| Railway o Postgres caídos durante un despliegue | `release` falla y sigue la versión anterior. | Se reintenta después. |
| El dominio sigue a nombre del dev | Si deja de pagar o apaga la renovación, vence el 13 de febrero de 2027. | Paso del usuario antes de esa fecha. |
| PITR no existe en Hobby | Solo respaldos diarios. | Condición antes del sub-proyecto 2. |

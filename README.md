# LÜMA · Sistema

Panel del estudio LÜMA Pilates: cuentas del equipo y permisos, datos del estudio, equipo (con foto y vista previa de la tarjeta de la web), solicitudes de cambio de las coaches, avisos dentro del panel, galería, publicar la página con su resumen de cambios y "Ver como". Las reservas llegan después.

Next.js 16 + TypeScript + Drizzle + Better Auth + Tailwind 4 + shadcn/ui (Base UI). Base local con PGlite; en producción, Postgres.

## Correr en local

El Node global (22.12) no se toca. Todos los comandos usan:

```
npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm <comando>
```

Primera vez:

```
pnpm install
cp .env.example .env.local        # y llenar BETTER_AUTH_SECRET
pnpm db:migrate
pnpm db:seed
PHOTO_STORAGE=local pnpm fotos:importar ../web   # una vez: trae las fotos que hoy usa la web
pnpm crear-duena --nombre "Ximena" --correo ximena@prueba.mx --contrasena "una-contraseña-local"
pnpm dev
```

Notas:

- **Windows.** `cp` es de bash. En PowerShell usa `Copy-Item .env.example .env.local`.
- **Secreto.** Genéralo con `npx -y auth@1.7.25 secret` o `openssl rand -base64 32` (el CLI de Better Auth 1.7 es el paquete `auth`).
- **Puerto 3000.** El servidor local debe correr en el puerto 3000, porque `BETTER_AUTH_URL=http://localhost:3000` y Better Auth revisa el Origin. En otro puerto responde 403 "Invalid origin".
- **Una sola conexión a la base.** La base local es PGlite (carpeta `.pglite/`). Solo un proceso puede abrirla a la vez: detén `pnpm dev` antes de `db:migrate`, `db:seed` o `crear-duena`. Para empezar de cero, borra `.pglite/`.
- **Correos.** Con `EMAIL_PROVIDER=console`, los correos (invitaciones, cambio de contraseña, propuesta de una coach) se escriben en la terminal de `pnpm dev`, o del script que los manda.
- **Datos iniciales.** `pnpm db:seed` sincroniza permisos y plantillas y carga los datos actuales de la web (datos del estudio y equipo, sin fotos). Se puede correr varias veces: lo que ya existe no se toca.
- **Fotos de la web.** `pnpm fotos:importar ../web` lee `../web/public/images` y solo llena lo que sigue sin foto: fichas recién cargadas (sin foto y sin cambios) y espacios vacíos de la galería. Pide `PHOTO_STORAGE` explícito (`local` o `r2`) para no subir fotos al lugar equivocado; en PowerShell: `$env:PHOTO_STORAGE='local'; pnpm fotos:importar ../web`.
- **Bases locales de antes de 1C.** Si tu `.pglite` se sembró antes de 1C, bórrala y vuelve a crearla, para que la publicación de arranque tome lo que tienes.
- **Crear a la dueña.** `pnpm crear-duena --nombre "X" --correo y@z.mx` manda una invitación por correo. `--contrasena` es solo para pruebas locales y se rechaza en producción.
- **Correo con el que entra cada quien.** Gerencia cambia el de coaches y recepción en Permisos; el de Gerencia, solo Soporte. Se confirma desde un enlace que llega al correo nuevo (`src/lib/accounts/email-change.ts`). El de Soporte no se cambia desde el panel.
- **Cuenta de Soporte (el programador).** `pnpm crear-soporte --correo y@z.mx` marca una cuenta que ya existe como Soporte: le da todos los permisos menos los de salud (lo de salud de las alumnas solo lo ven su coach y Gerencia; si los traía de su plantilla, se le quitan) y la oculta para el estudio (Permisos, buscador, Ver como, quienes aprueban, bitácora y avisos). Lo que cambia ya cuenta como aprobado: no sale en "Revisar y publicar" para Gerencia y va a la página con la siguiente publicación. Si la cuenta tenía ficha del equipo, se la quita. En producción se corre con `railway run`.
- **Dos direcciones.** El mismo servidor atiende el panel (`http://localhost:3000`) y la app de las alumnas (`http://reservas.localhost:3000`, que el navegador abre tal cual). Lo de un lado da 404 en el otro (`src/proxy.ts`). El código para entrar de una alumna se escribe en la terminal de `pnpm dev` (con `EMAIL_PROVIDER=console`).
- **Desde la terminal en Windows**, `reservas.localhost` no se resuelve. Para probar con curl se pide a `localhost` con la cabecera: `curl -H "Host: reservas.localhost:3000" http://localhost:3000/api/salud`.

## Variables de entorno

Se leen de `.env.local` (ver `.env.example`).

| Variable | Para qué | Local | Producción |
| --- | --- | --- | --- |
| `DATABASE_URL` | Base de datos: `pglite:./.pglite` (local), `pglite:memory` (pruebas), `postgres://…` (producción) | sí | obligatoria |
| `BETTER_AUTH_SECRET` | Secreto de las sesiones | sí | obligatoria |
| `BETTER_AUTH_URL` | URL pública del sistema; de ella dependen los orígenes confiables y los enlaces de los correos. Local: `http://localhost:3000` | sí | obligatoria |
| `ALUMNA_HOST` | La dirección de la app de las alumnas, con puerto si lo lleva. Cualquier otra dirección es el panel. Local: `reservas.localhost:3000` | opcional (sin ella, `reservas.localhost:3000`) | obligatoria |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | «Continuar con Google» en la app de las alumnas. Sin las dos, el botón no aparece | no | recomendadas (las dos o ninguna) |
| `ALUMNA_CODIGO_FIJO` | Solo para las pruebas de navegador: el código para entrar es siempre ese. Con ella suben dos límites: los códigos por IP (de 20 a 200 cada 15 minutos) y los de Better Auth para pedir código y para entrar con él (de 20 a 200 por minuto). El límite general de Better Auth (100 por minuto) no cambia | no | prohibida (el servidor no arranca) |
| `EMAIL_PROVIDER` | `console` (escribe el correo en la terminal) o `resend`; cualquier otro valor no arranca. En producción solo `resend` | sí | obligatoria |
| `EMAIL_FROM` | Remitente de los correos | opcional | recomendada |
| `RESEND_API_KEY` | Llave de Resend | no | solo con `resend` |
| `PHOTO_STORAGE` | Dónde se guardan las fotos: `local` (carpeta en disco) o `r2` (Cloudflare R2) | opcional (sin ella, disco) | obligatoria |
| `PHOTO_DIR` | Carpeta de las fotos con `local` | opcional (`.fotos`) | no |
| `PHOTO_ALLOW_LOCAL_IN_PRODUCTION` | `1` para aceptar `PHOTO_STORAGE=local` en producción (solo si la carpeta es un volumen que no se borra al desplegar) | no | casi nunca |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | Cuenta, llaves, bucket y dominio público de R2 | no | todas, con `r2` |
| `PUBLISH_PROVIDER` | `simulado` (termina solo a los pocos segundos) o `github` | opcional (sin ella, simulado) | obligatoria |
| `PUBLISH_SIMULATED_SECONDS`, `PUBLISH_SIMULATED_FILE` | Cuánto tarda el simulador (3 s por defecto) y el archivo que lo hace fallar (por defecto `.publicar-simulado`; si dice `falla` o `no-dispara`, falla a propósito) | opcional | no |
| `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO`, `GITHUB_WORKFLOW`, `GITHUB_BRANCH` | Token (solo Actions de `luma-web`), repo (`dueño/luma-web`), workflow (`pages-deploy.yml`) y rama (`main`) | no | token y repo con `github`; workflow y rama tienen valor por defecto |
| `DATABASE_SSL`, `DATABASE_PUBLIC_URL`, `USAR_URL_PUBLICA` | Solo para la carga inicial desde la computadora (ver Producción) | no | temporales |
| `LIMPIEZA` | `1` corre la limpieza diaria también en local | opcional | no |
| `RELOJ` | `1` corre el reloj de reservas también en local (cada minuto), y con él los envíos de avisos | opcional | no |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Avisos de la app. Las dos o ninguna; en producción, obligatorias. Se generan una vez con `pnpm avisos:llaves` y no se cambian (si cambian, cada teléfono deja de recibir avisos hasta que vuelva a abrir la app). Guardar una copia en el gestor de contraseñas | opcional (sin ellas, no hay avisos al celular y la app sigue igual) | obligatorias |
| `ALERTAS_CORREO` | A qué correo llegan los avisos de errores del servidor (uno solo, sin nombre). Sin ella no se manda ninguno; mal escrita, el servidor no arranca. Ver «Avisos de errores» | opcional | recomendada |
| `NEXT_PUBLIC_WEB_URL` | Dirección de la web para "Ver mi página" | opcional (sin ella, `https://lumapilates.mx`) | recomendada |

Al arrancar, el servidor revisa las variables (`src/instrumentation.ts`, que llama a `checkEnv` de `src/lib/env-check.ts`) y, si algo está mal, no arranca. En producción no arranca si falta `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_PROVIDER` o `PHOTO_STORAGE`; si `PHOTO_STORAGE` no es `local` ni `r2`; si con `r2` falta alguna variable `R2_*`; si con `r2` `R2_ACCOUNT_ID` no es el Account ID de Cloudflare (32 caracteres, letras a-f y números); si con `resend` faltan `RESEND_API_KEY` o `EMAIL_FROM`; si `EMAIL_PROVIDER` es `console` (no saldría ningún correo y los códigos para entrar quedarían en el registro); si `EMAIL_PROVIDER` trae un valor que no es `resend` ni `console` (por ejemplo `Resend` o `resend ` con un espacio; esto, en cualquier ambiente); si falta `PUBLISH_PROVIDER`, trae un valor que no es `simulado` ni `github`, o es `github` sin `GITHUB_TOKEN_PUBLICAR` o `GITHUB_REPO`; o si `PHOTO_STORAGE=local` sin `PHOTO_ALLOW_LOCAL_IN_PRODUCTION=1`. `pnpm build` no hace la revisión: se hace al arrancar. Por eso, para probar `pnpm start` en tu computadora con fotos en disco, pon también `PHOTO_ALLOW_LOCAL_IN_PRODUCTION=1` (y el correo con `resend`: la consola no vale en producción). Tampoco arranca en producción si falta `ALUMNA_HOST`, si es la misma dirección que `BETTER_AUTH_URL`, o si está puesta `ALUMNA_CODIGO_FIJO`. Y en ningún ambiente arranca si de las dos variables de Google hay una sola. Con las llaves de los avisos, lo mismo: en producción no arranca sin `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`, y en ningún ambiente si hay una sola o no tienen el formato de `pnpm avisos:llaves`.

## Pruebas

```
pnpm test        # lógica y permisos (Vitest, base en memoria)
pnpm test:pg     # Postgres real (la primera vez descarga sus binarios)
pnpm test:e2e    # navegador (Playwright, puerto 3100 o el de E2E_PORT, base .pglite-e2e)
```

La primera vez de las pruebas e2e hace falta `pnpm exec playwright install chromium`.

Cómo están armadas las e2e:

- El servidor e2e usa `PUBLISH_PROVIDER=simulado`, `PUBLISH_SIMULATED_SECONDS=2` y `PUBLISH_SIMULATED_FILE=.publicar-simulado-e2e` (ver `playwright.config.ts`), para no pisar el archivo del simulador de desarrollo.
- `scripts/e2e-prepare.ts` borra y vuelve a crear `.pglite-e2e/` y `.fotos-e2e/` en cada corrida: migra, siembra, crea a la dueña (`ximena@prueba.mx`) y a una coach ligada a la ficha de Gaby (`coach@prueba.mx`), y genera las fotos de prueba en `tests/e2e/fixtures/` (no van a git). Luego levanta `next dev` en el puerto 3100 (o en el de `E2E_PORT`; `scripts/e2e-next.cjs`), que no choca con el servidor de desarrollo. **Varias sesiones a la vez:** cada una en su worktree y con su puerto (`E2E_PORT=3101 pnpm test:e2e`, `3102`…): la base (`.pglite-e2e`), las fotos y la sesión guardada son de cada carpeta; si dos sesiones usan el mismo puerto, la segunda no arranca.
- Proyectos de Playwright, en orden: `preparar` (entra una vez con cada persona y guarda la sesión en `tests/e2e/.auth/`, por el límite de 5 entradas por minuto), `computadora` y `telefono` (los `*.spec.ts`), y al final `solicitudes` (`solicitudes.flujo.ts`), que deja avisos que las otras pruebas no esperan.
- La app de las alumnas tiene sus proyectos: `alumna-preparar` (entra una vez como Sofía con el código fijo `482917` y guarda su sesión), `alumna-telefono` (390 px) y `alumna-computadora` (1440 px). Corren los archivos `*.alumna.ts` por `http://reservas.localhost:3100`. Piden todo con `page.goto` o con `fetch` desde la página, porque Node no resuelve `reservas.localhost` en Windows. Solo ellos: `pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora`.
- **Capturas de una tanda (`pnpm fotos`).** Los archivos provisionales que solo toman fotos para comparar con el dibujo (`tests/e2e/zz-*.alumna.ts` y `zz-*.spec.ts`, sin commit) se corren todos juntos con `pnpm fotos <archivos o patrón>… [--puerto N]` (`scripts/fotos.cjs`, config `playwright.fotos.config.ts`): un servidor, un navegador, los proyectos y anchos de siempre, alumna y panel mezclados. De las ~64 alumnas de `alumna-preparar` solo entran Sofía y las sesiones que nombra el archivo; `--completo` las hace entrar a todas. Pide 6 GB libres y, antes, `tsc` y `lint` en verde.
- Los datos del Inicio del panel los pone `scripts/e2e-inicio.ts` (la coach `coach-inicio@prueba.mx`, `recepcion@prueba.mx`, sus alumnas y sus clases), y lo que leen las pruebas queda en `tests/e2e/fixtures/inicio.json`. Con `CAPTURAS=1` solo (`pnpm red`) no se siembran; las capturas del Inicio van con `CAPTURAS=1 CAPTURAS_INICIO=1`, los proyectos `preparar`, `telefono` y `computadora` y el archivo `capturas-inicio`, y quedan en `fidelidad/inicio/`.
- `CAPTURAS=1` con esos proyectos y el archivo `capturas` deja en `fidelidad/alumna/` una captura de cada pantalla, para compararla con el diseño (`research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\` en la carpeta `luma`).
- `publicar.spec.ts` prepara lo suyo (describe las fotos de la galería que lo necesiten) y `publicar-coach.spec.ts` revisa que la coach no vea la tarjeta de publicación mientras una dueña publica; esa prueba deja la publicación terminada. La primera compilación de `next dev` puede tardar: la preparación espera hasta 60 s.
- Las pantallas marcan `<html data-hydrated>` cuando React ya tomó la página (`src/components/shell/hydration-marker.tsx`); las pruebas lo esperan antes de tocar algo (`tests/e2e/helpers.ts`).
- Corren con un solo worker: comparten la misma base.

Las pruebas de accesibilidad (`accesibilidad.spec.ts`) corren con las demás e2e.

### Pruebas a otra hora

La base e2e se arma con la hora real y las clases nacen solo hacia adelante: lo que se ve depende del día y la hora a la que se corre (de noche hoy ya no tiene clases; el domingo no hay). Para probar esos casos sin esperar a que lleguen:

```
pnpm test:e2e:hora "2026-12-05 22:30" tests/e2e/horario.alumna.ts   # hora de Cancún; lo demás va a playwright test
```

- Corre en un contenedor de Linux (`scripts/e2e-hora/`, imagen oficial de Playwright con el Node y el pnpm del proyecto) con `libfaketime`: el servidor, PGlite y Chromium ven esa hora y el reloj sigue corriendo desde ahí. No cambia nada de la app. Necesita **Docker Desktop encendido**; en Windows no se puede sin contenedor.
- El código se copia dentro del contenedor (de solo lectura): no toca la base, las fotos, la sesión ni el puerto del worktree, así que puede correr a la vez que `pnpm test:e2e`. Los resultados quedan en `test-results-hora/`. Las dependencias de Linux se guardan en volúmenes de Docker (`luma-e2e-hora-*`) entre corridas.
- La primera vez baja la imagen (unos 2 GB). Los temporizadores siguen el reloj de verdad (`FAKETIME_DONT_FAKE_MONOTONIC=1`); sin `FAKETIME_FORCE_MONOTONIC_FIX=0` Chromium gira sin parar, y sin `NO_FAKE_STAT=1` el servidor de desarrollo recompila de más.
- Una corrida a la vez por carpeta (si ya hay una, se niega). Ctrl+C la corta. La imagen usa la versión de Playwright del proyecto y es para x86_64.
- Que la hora no se aleje mucho de hoy (semanas, no meses ni el pasado lejano): con el reloj corrido, la descarga de las fuentes de Google que hace `next dev` valida el certificado con esa fecha y, fuera de su vigencia, sale con la letra de reemplazo y las pruebas que miden texto pueden fallar solo aquí.
- **Barrido de la siembra** (`scripts/siembra-barrido.cjs`): corre solo `scripts/e2e-prepare.ts`, sin navegador, a 7 días × 4 horas (08:30, 13:00, 20:30 y 23:40) × 4 variantes (normal, `E2E_ABRE_DIAS=30`, `E2E_SIN_DOMINGO=1` y `compra`: la escena de la compra con el simulado) y dice cuáles combinaciones se rompen. En la CI es el trabajo «siembra a otras horas» (una máquina por variante, libfaketime bajado con `scripts/e2e-hora/libfaketime.sh`). Aquí se corre en el contenedor, con la imagen `luma-e2e-hora:<versión de Playwright>` y el código de solo lectura copiado a `/app` como hace `correr.sh`: `docker run --rm --init --entrypoint bash -v "<worktree>:/src:ro" -v luma-e2e-hora-pnpm:/pnpm-store -v luma-e2e-hora-nm-<carpeta>:/app/node_modules luma-e2e-hora:1.65.1 -c '…copia a /app, pnpm install … && node scripts/siembra-barrido.cjs --desde 2026-12-22 --dias 1 --horas 08:30,20:30 --variante normal'`. Opciones: `--variante` (repetible), `--desde`, `--dias`, `--horas`, `--a-la-vez` y `--zona` (por omisión UTC, como Railway; las horas siempre son de Cancún); sale con 1 si alguna falla. En `main` no frena a Railway (`continue-on-error`): si falla, su trabajo sale en rojo y la coordinación lo lee antes de cada lote; en las ramas sí pone la CI en rojo.
- Las pruebas no deben suponer la hora: si algo cambia con ella, que lo lean de lo que preparó `e2e-prepare.ts` (por ejemplo `tests/e2e/fixtures/horario.json`, los días con clase) y se corran también a la hora difícil con este comando.

**La red de capturas** (`pnpm red panel|alumna`) usa este contenedor a la hora fija `RED_HORA` (2026-12-09 11:00) y compara punto por punto con `fidelidad/base/<lado>`:

```
pnpm red alumna                    # corre y compara con la base
pnpm red alumna --base [--forzar]  # saca la base (una que ya existe solo con --forzar)
pnpm red alumna --solo "Mis clases" # solo esas pruebas (grep de Playwright) y solo sus capturas
pnpm red alumna --aceptar          # pasa a base lo de la última corrida, sin volver a correr (con OK)
pnpm red alumna --repartir         # sugiere minutos y repartos con los tiempos de la última corrida completa
```

- Cada lado se parte en **grupos fijos** de archivos (`scripts/red-filas.cjs`, por tiempo medido): la alumna en 3 (el 2d; 2c, 2e y capturas; avisos, 2f, páginas y tres puntos), el panel en 1. Cada grupo corre en su contenedor, con su servidor y su base, y todos empiezan a la misma hora. La alumna baja de ~35 a ~13 min.
- `RED_FILAS` (3) dice **cuántos van a la vez**, no cómo se parte: con menos, los demás esperan turno y las fotos salen iguales. Si ya corre la red de otra carpeta, baja solo. `RED_MEMORIA` (6g; `0` lo quita) es el tope de cada contenedor: cada uno usa de 4 a 5 GB, y Docker trae 15,5 GB salvo que se suba en `.wslconfig`.
- Las primeras filas arrancan con 45 s de diferencia (`RED_ESCALON`), y cada fila guarda lo que compila `next dev` en su volumen (`luma-e2e-hora-next-<carpeta>-f<n>`): tres servidores compilando la misma pantalla a la vez pasaban de los 5 s de un `expect`. La primera corrida en una carpeta todavía compila en frío. Si una fila sale con 137 o con un error del caché de Turbopack, la red borra ese volumen y lo avisa; a mano: `docker volume rm -f luma-e2e-hora-next-<carpeta>-f<n>`. `--base` borra los de las filas que va a correr, para que la base salga de una compilación limpia.
- Cada grupo tiene su base: un archivo ya no ve lo que dejaba otro de otro grupo (lugares, contadores). **Una base sacada en fila, o con otro reparto, no sirve para comparar**: la corrida lo avisa. Mover un archivo de grupo, o cambiar los minutos, pide base nueva. Un archivo de capturas nuevo corre en un grupo «resto» hasta darle sus minutos.
- Al final sale una tabla por grupo (minutos, estado, pruebas falladas) y, si uno falló, el final de su registro (`test-results-hora/f<n>.log`). La última corrida queda en `test-results-hora/ULTIMA-<lado>.json`, que es lo que lee `--aceptar`; este se niega si hubo pruebas falladas. Tras un `--solo` solo cambian esas capturas, y `COMMIT.txt` lo anota.
- Con `--solo` corren esas pruebas sin las de antes de su archivo: si una depende de otra (cancelar después de reservar), puede salir distinta sola. La red completa es la que manda.
- En Git Bash, si el patrón empieza con `/`, va `MSYS_NO_PATHCONV=1` delante. En PowerShell las variables van así: `$env:RED_FILAS=1; pnpm red alumna`.

- Las de lógica copian una base ya preparada (`tests/helpers/global-setup.ts` la migra una vez por corrida) y `createTestDb` la cierra al terminar cada prueba; en un `beforeAll` va `createTestDb({ compartida: true })`.
- **CI** (`.github/workflows/ci.yml`): Railway espera a que termine. Tarda unos 3 minutos y medio: cada máquina tarda casi 2 en prepararse, así que cada una lleva cerca de un minuto de pruebas. Corren a la vez estilo, tipos con Postgres real y build (tres máquinas); las de lógica en cuatro partes; y las de navegador en doce grupos, cada uno con su servidor y su base. Un archivo o un bloque (`test.describe`) e2e nuevo cae solo en el grupo "resto" de su tamaño; un *proyecto* nuevo de Playwright hay que agregarlo. Si un grupo crece de más, se parte en `ci.yml`. En la CI cada prueba de navegador se intenta una vez más: si pasa a la segunda queda como `flaky` en el registro, y conviene arreglarla.
- **El navegador de la CI, a hora fija** (desde el 2026-12-19): corre con libfaketime a la hora de la Red (`RED_HORA` de `scripts/red.cjs`, 2026-12-09 11:00 de Cancún; el reloj sigue desde ahí), así que un verde no caduca de un día a otro. La librería se baja en cada máquina (`scripts/e2e-hora/libfaketime.sh`, el mismo paquete que la imagen de `test:e2e:hora`) y el comando va dentro de `scripts/e2e-hora/a-la-hora.sh`. Antes, cada grupo revisa que el certificado de Google Fonts valga a esa hora (`scripts/e2e-hora/letras-a-la-hora.cjs`): cuando Google lo cambie, la CI se para con ese aviso y hay que mover `RED_HORA` y rehacer la base de la Red. **Para repetir una falla de la CI**, `hora.yml` o `pnpm test:e2e:hora` a la hora del resumen de la corrida (la de la Red), no a la hora en que corrió. Lo que solo falla otro día u otra hora lo buscan el barrido de la siembra (trabajo «siembra») y **la de noche**: `hora.yml` despacha cada noche (02:30 de Cancún) todo el navegador de la CI sobre `reservas-2` a una hora que rota (hoy y una de 08:30, 13:00, 20:30 o 23:40), con el servidor y el navegador en UTC, como Railway. Si falla, abre un issue con el nombre de las pruebas y el enlace a la corrida (nada del registro: el repo es público). El `schedule` solo corre cuando `hora.yml` está en `main`; a mano: `gh workflow run hora.yml -R omarchii/luma-reservas --ref <rama> -f noche=true [-f hora="2026-12-22 20:30"]`.

Revisión completa antes de subir: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, `pnpm build`.

**Probar y unir.** Cada commit se prueba una sola vez y es el mismo que entra: se trae `reservas-2` a la rama, se sube, se espera a CI y «Red», se lee la lista de fotos de la «Red» (en una rama sale en verde aunque haya cambios) y se une con `git merge --ff-only`. Al subir `reservas-2`, GitHub ve que ese commit ya pasó y no lo repite; con `--no-ff` nace otro commit y se prueba todo otra vez. Varias ramas listas se juntan en una sola y se prueba esa. Solo documentos: no esperan. Una prueba que a veces falla es una falla: se busca la causa, no se repite hasta que pase.

## Piezas del panel

El rediseño P3 dejó la base compartida en componentes; una pantalla nueva se arma con ellos y, si necesita una pieza que se repite, la pieza va al kit, no a la pantalla.

- **Kit** (`src/components/kit/`): encabezado de página (`PageHead`, con palabra destacada), retrato en arco, pastillas, avatar, estado de la cuenta, avisos en línea, mensaje de campo, sello, control segmentado, estado vacío, esqueletos de carga, anillo de límite (`LimitRing`), hoja que sube desde abajo (`Sheet`), confirmación (`ConfirmDialog`), pasos de una propuesta, botón de guardar (`BotonGuardar`) y Deshacer (`undo-toast.ts`). Los básicos (botón, campo, interruptor, casilla, etiqueta, tarjeta) siguen en `src/components/ui/`, y el campo con límite de letras en `src/components/limited-field.tsx` (no corta al escribir: tacha lo que sobra y no deja mandar el formulario).
- **Armazón** (`src/components/shell/`): desde 1024 px (`lg`), menú lateral con las partes según los permisos (nace completo y un botón lo cierra a íconos) y barra de arriba con el buscador (Ctrl K / ⌘K) y la campana, que despliega los avisos. Por debajo de 1024 px, la barra flotante del celular (cuatro partes, o tres y «Más») y, en las páginas hijas, la ✕ para regresar. Lo de configuración vive en Ajustes (`src/lib/panel/ajustes-registro.ts`). Además, migas (`<CrumbName name="…"/>` en las páginas hijas) y la tarjeta de «Ver como». Los colores, radios, tiempos y animaciones son variables de `src/app/globals.css`; solo la paleta LÜMA.
- **Guardar** (`src/components/kit/guardar.tsx`): `BotonGuardar` al final de la pantalla, apagado con «Cambia algo primero» mientras no hay cambios, y `PreguntaAlSalir`, que pregunta antes de salir sin guardar; con ella, Ctrl S / ⌘ S guarda.
- **Deshacer.** `showUndo(mensaje, deshacer)` (`src/components/kit/undo-toast.ts`) muestra el aviso con «Deshacer» durante 7 s; el tiempo se detiene con el cursor o el foco encima y, al salir, sigue con lo que le quedaba. Lo que no tiene vuelta atrás, o sale de la página al momento (quitar a alguien del equipo, regresar un cambio por publicar), pregunta con `ConfirmDialog` o una hoja.
- **Cuenta** (`/panel/cuenta`, `src/lib/accounts/self.ts`). Cada persona cambia ahí lo suyo, y solo lo suyo:
  - **Nombre** (`user.name`, el del menú, Permisos, Avisos y el registro; no cambia su ficha del equipo). El correo no se edita.
  - **Contraseña ahí mismo:** una hoja pide «La de hoy», «La nueva» y «La nueva, otra vez» (de 8 a 128 caracteres, la regla de Poner contraseña). Usa `changePassword` de Better Auth con `revokeOtherSessions`: la sesión actual sigue y las demás se cierran. `/change-password` admite 5 intentos por minuto. La fecha queda en `user.password_changed_at`, que se llena al cambiarla, al ponerla por primera vez y al restablecerla con el correo; en las cuentas de antes de 0010 está vacía y la página dice «Aún no la has cambiado».
  - **Cerrar en todos mis dispositivos:** pide confirmar, cierra todas las sesiones de la cuenta (también la actual, con `revokeSessions`) y lleva a Entrar.
  - **Avisos por correo:** un interruptor, «Avisarme por correo cuando una coach propone un cambio», solo para quien tiene `perfil.aprobar`. Viene encendido (`user.email_on_requests`), se guarda al tocarlo y sale un aviso con Deshacer.
- **Correo de solicitudes** (`src/lib/team/requests.ts`, plantilla en `src/lib/email/templates.ts`). Cuando una coach manda una propuesta nueva (no al corregirla sin mandarla), le llega un correo a cada persona activa con `perfil.aprobar` y el interruptor encendido, menos a quien la mandó. Dice quién propuso y qué ficha, y trae «Revisar la propuesta», que lleva a la solicitud. Si el envío falla, la propuesta queda igual y el error va al registro del servidor. En local no sale: se ve con `pnpm correos:vista`.
- **Equipo.** En la ficha, «Qué es en LÜMA» (Instructora o Co-Fundadora) llena `kind` y `role` a la vez. «Quitar del equipo» pregunta y la quita (`team_member.removed_at`): deja de salir en el panel, el buscador y las vistas previas, cierra sus solicitudes abiertas con aviso a la coach, desliga la cuenta y, si salía en la página, la reconstruye sin ella en unos minutos. No se borra de la base.
- **Solicitudes respondidas.** Una solicitud aprobada muestra «Aprobado. Gracias.» con la tarjeta, «Revisar y publicar N cambios» (solo con `web.publicar`), «Volver al equipo» y «Deshacer la aprobación». Al aprobar se guarda en `profile_change_request.before` lo que tenía la ficha; deshacer la devuelve y regresa la solicitud a «por revisar», siempre que nadie haya cambiado la ficha, no se haya publicado desde entonces y la coach no haya mandado otra propuesta. Si no se puede, dice por qué. Con un ajuste pedido muestra «Mensaje mandado.» y lo que se le escribió.
- **Avisos.** En celular, su pantalla; en computadora, se despliegan bajo la campana. Tocar un aviso lo abre y lo marca como leído; «Marcar todos como leídos» marca los demás.
- **Tamaño de letra por persona.** En Cuenta: normal, grande (112.5 %) o más grande (125 %). Se guarda en la cuenta (`setTextSizeAction`) y en la cookie `luma_letra`; un script del layout raíz pone `data-letra` en `<html>` antes de pintar, solo dentro de `/panel`, para que la letra no salte. Todo el panel está en `rem`, así que crece entero; las vistas previas de la web no crecen (ver Vista previa).
- **Accesibilidad.** `tests/e2e/accesibilidad.spec.ts` pasa axe (WCAG 2.2 AA) por las pantallas principales como dueña y como coach, ya quietas (sin animaciones a medias), más Cuenta con la hoja de contraseña abierta, Avisos con avisos sin leer y el recortador abierto en una ficha. La solicitud aprobada se revisa dentro de la historia de `solicitudes.flujo.ts`. La revisión vive en `revisarAccesibilidad` (`tests/e2e/helpers.ts`). Una pantalla nueva se agrega a su lista.

## La app de las alumnas

Un solo sistema en dos direcciones: el panel (`app.lumapilates.mx`) y la app de las alumnas (`reservas.lumapilates.mx`, variable `ALUMNA_HOST`).

- **Rutas.** Sus páginas viven en `src/app/alumna/` y se sirven sin ese prefijo: `/cuenta` muestra `src/app/alumna/(app)/cuenta`. Qué se sirve en cada dirección lo decide `routeFor` (`src/lib/alumna/host.ts`) y lo aplica `src/proxy.ts`. Escribir `/alumna/...` a mano da 404 en las dos.
- **Cuentas.** Una segunda instancia de Better Auth (`src/lib/alumna-auth.ts`, en `/api/alumna/auth`), con tablas propias (`student`, `student_session`, `student_account`, `student_verification`, `student_rate_limit`) y otra cookie (`luma-alumna.*`; en producción, con el prefijo `__Secure-`). No comparte nada con las cuentas del equipo: una coach que toma clases tiene dos cuentas con el mismo correo.
- **Entrar.** Con Google o con un código de 6 números por correo (10 minutos, 3 intentos); sin contraseña. Límites: 5 códigos por correo y 20 por IP cada 15 minutos (`src/lib/alumna/code-limit.ts`). La sesión dura 90 días.
- **La primera vez.** Un paso a paso armado desde una lista (`FIRST_TIME` en `src/lib/alumna/first-time.ts`): hoy Tus datos y Conócete. Cada paso tiene su pantalla en `STEP_SCREENS` (`src/app/alumna/entrar/entrar-flow.tsx`). Mientras le falte un paso, toda pantalla con cuenta la manda a `/entrar`.
- **Quién es.** `getAlumna()` y `requireAlumna()` (`src/lib/alumna/session.ts`). Toda acción de servidor va dentro de `runAlumnaAction` (`src/lib/alumna/action.ts`), que saca a la alumna de su sesión.
- **Salud (Conócete).** `src/lib/alumna/health.ts`. Nada de eso va a la bitácora ni a `console.*`.
- **La línea de la web.** Las piezas están en `src/components/alumna/` y sus valores en `src/app/alumna/alumna.css`. El diseño de referencia vive en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\` (carpeta `luma`).
- **Armazón.** `src/components/alumna/shell.tsx`: barra de abajo con menos de 1024 px y menú a un lado desde 1024 px. El menú de la cuenta sale de `MENU` (`src/lib/alumna/menu.ts`): cada función nueva agrega ahí su renglón.
- **Instalable.** El manifiesto, el service worker y «Sin conexión» son rutas de `src/app/alumna/` (`manifest.webmanifest`, `sw.js`, `sin-conexion`), para que solo existan en su dirección. La página de «Sin conexión» vive en `src/lib/alumna/offline-page.ts`: el service worker pone un resumen de ella en el nombre de su caché, así que si la página cambia, las alumnas con la app instalada reciben la nueva. El panel tiene su propio manifiesto (`src/app/manifest.ts`), en la misma dirección `/manifest.webmanifest` pero por la suya. Íconos: `pnpm exec tsx scripts/hacer-iconos.ts`. Foto fija: `pnpm exec tsx scripts/fotos-alumna.ts ../web`. Banderas de la lada: `pnpm exec tsx scripts/banderas-alumna.ts`.
- **Horario y reservar.** El horario de la semana sale de `loadHorario` (`src/lib/alumna/horario.ts`) y Elegir lugar de `loadClase` (`src/lib/alumna/clase.ts`); solo leen: las reglas son las de `src/lib/booking/`. El día, Día o Semana y la coach que se ven van en la dirección (`?dia=`, `?vista=`, `?coach=`, `useHorarioParam`); Día o Semana además se guarda en la cuenta. `/clase/<id>` es el horario con Elegir lugar encima (hoja en celular, columna derecha en computadora) y `/clase/<id>/hecha` la reserva hecha. Las piezas del navegador solo importan tipos de `src/lib/alumna/` y `src/lib/booking/` (salvo `booking/time.ts` y `alumna/instalar.ts`). El horario sin cuenta (`Vitrina`, `src/components/alumna/vitrina.tsx`) recibe del servidor la `ciudad` (de la dirección del estudio, con `cityState` de `src/lib/settings/address.ts`), los `minutos` de una clase y el `cupo` (los reformers en uso); los dos últimos salen de `loadEstudio` (`src/lib/alumna/estudio.ts`).
- **Lista de espera.** Las reglas son del módulo de reservas (`src/lib/booking/waitlist.ts` y `offers.ts`): anotarse no cuesta y se puede hasta que empieza la clase; la clase se descuenta al tomar el lugar. Por turnos (el lugar se aparta a la primera, con `esperaMinutosOferta`) hasta `esperaDejaDeOfrecerMinutos` antes de la clase; después, o siempre con `esperaSinTurnos`, el lugar es para todas: queda libre en el horario y a la fila le llega «Se liberó un lugar» (`modoEspera` en `decide.ts`). Lo que leen las pantallas y las operaciones de la alumna están en `src/lib/alumna/espera.ts` (`loadEspera` para `/clase/<id>`, que antes vence las ofertas pasadas de su hora; `loadFilas` para Mis clases y el aviso al abrir la app; `anotarme`, `salirDeLista` y `tomarLugar`), con sus acciones en `src/app/alumna/_acciones/espera.ts`. «Se acabó el tiempo» se reconoce por su aviso (`tiempoKey`), no por el estado de la fila: no borrar esos avisos de la bandeja. El lugar en la fila solo se enseña con la regla `esperaEnsenaLugar`. Las pantallas viven en `src/components/alumna/espera/`: la clase llena se toca en el horario y abre «Esta clase está llena» (o «Estás en la lista» y «Se acabó el tiempo» si ya es su caso); «Se liberó tu lugar» es una ventana con su reloj que sale al abrir la app y en la clase, y al cerrarla con la ✕ deja un renglón con «Verlo» arriba del horario de Reservar; en Mis clases la oferta va arriba de todo y la lista en su propio bloque. Sus pruebas de navegador son `tests/e2e/espera.alumna.ts`: `scripts/e2e-prepare.ts` deja a Elena (la lista) y a Olga (dos lugares liberados) por ancho, con la clase de cada caso en `tests/e2e/.auth/espera.json`, y el archivo corre en serie porque cada acción gasta datos. Con `CAPTURAS=1`, `tests/e2e/capturas-2e.alumna.ts` deja las capturas de estas pantallas en `fidelidad/alumna/` para compararlas con el diseño. Sin variables nuevas.
- **Pruebas de navegador del 2c.** Las alumnas de las pruebas de reservar entran una vez en `tests/e2e/reservar.alumna.setup.ts`; con `ALUMNA_CODIGO_FIJO` el límite de códigos por IP sube a 200 (`CODES_PER_IP_PRUEBAS`) y el de Better Auth para pedir código y entrar (`otpPerMinute`), de 20 a 200 por minuto. La preparación (`scripts/e2e-prepare.ts`) carga el horario real con sus clases de hoy a 14 días. Las capturas para comparar con el diseño (`tests/e2e/capturas-2c.alumna.ts`, solo con `CAPTURAS=1`) se corren solas, con una base recién preparada: gastan el aviso de «sin clases» y la primera reserva que las otras pruebas también usan.

### Avisos por correo y en el celular

- Cada aviso entra primero a la campana (`student_notification`); un ciclo propio (`src/lib/avisos/`) lo manda por correo y por push cada minuto y unos segundos después de que entra. Corre en producción o con `RELOJ=1`.
- Por dónde sale cada uno: la tabla de la sección 7 de la spec, en `src/lib/avisos/canales.ts`. Primero al celular (a todos sus aparatos a la vez, hasta 10 por alumna); el correo solo en lo que le pasa a su clase (cancelada, reserva cancelada, cambio de hora) y en una compra que quedó sin lugar o sin entregar; el recordatorio, nunca. Salen a cualquier hora, en cuanto se producen, y uno por segundo por correo, para dejarle lugar en Resend a los códigos para entrar.
- El push lo recibe el mismo service worker de «Sin conexión» (`src/lib/alumna/service-worker.ts`, servido en `/sw.js`). La app vuelve a suscribir el aparato cada vez que se abre (`PushSync`), porque iPhone pierde suscripciones sin avisar.
- Llaves: `pnpm avisos:llaves`, una vez, y a Railway como `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`. Sin ellas el servidor no arranca en producción; en cualquier ambiente, tampoco si hay una sola o vienen mal escritas.
- En iPhone solo llegan con LÜMA en la pantalla de inicio. Cómo salió cada aviso queda en `email_result` y `push_result`.
- Ver los correos: `pnpm correos:vista`.
- Resend: cada envío espera como mucho 15 s (`RESEND_TIMEOUT_MS`, para todos los correos, no solo los avisos); si no contesta, cuenta como error. Si Resend lo aceptó pero contestó tarde, el correo sí sale y quien lo mandó cree que no: en el cambio de correo del panel se borra el token y el enlace que le llega ya no sirve (lo vuelve a pedir), y en la invitación el admin ve un error aunque salió. Poco probable. Los correos de avisos llevan `Idempotency-Key` (`aviso-<id>-correo`): si una vuelta retoma un aviso ya mandado, Resend no lo repite (dura 24 h).

### Mis clases (2d)

- **Mis clases** (`/mis-clases`): sus próximas (en celular la próxima en grande y «Después»; en computadora un boleto por clase), «Tu clase» (`?clase=<reserva>`: cambiar de lugar hasta que empieza; a menos de `cancelarHoras` solo de lugar, no de clase), cancelar (`?cancelar=<reserva>`: la ventana pregunta con lo que ve; si mientras leía se hizo tarde, no cancela y pasa a la de tarde), su paquete (el que espera en fila dice «Después: …») y el estado de su pausa (en revisión, aceptada sin empezar, en pausa con «Quitar la pausa» en `?quitar=pausa`, y «No se pudo» con «Entendido»). Una dirección que ya no aplica solo enseña la pantalla. Lo que pinta sale de `src/lib/alumna/mis-clases.ts` (lee) y `mis-clases-vista.ts` (puro); los textos, de `mis-clases-textos.ts`; las acciones, de `src/app/alumna/_acciones/mis-clases.ts`.
- **Cambiar a otra clase** (`/mis-clases/cambiar/<reserva>` y `/<clase>`): el horario con «Elige tu nueva clase» y luego el lugar («Cambiar a esta clase · lugar N»). Si le ganan el reformer, el cambio se hace con el sugerido, se le dice y puede elegir otro sobre la reserva nueva; si la clase se llena, no se cambia y sigue en la suya; fuera de todos sus paquetes, el botón se apaga con el porqué. La nueva sale del paquete que toque, como al reservar: si es otro, el aviso lo dice («Se toma de tu siguiente paquete.»). El aviso de «listo» viaja a Mis clases por `sessionStorage` (`dejarAviso` y `useAvisoAlVolver`) y sale por el mismo aviso de la pantalla: nunca dos a la vez.
- **Tu camino** (`/mis-clases/camino`) y **Todas mis clases** (`/mis-clases/camino/lista`): un sello por meta del ajuste `metas` (hoy 1, 10, 25, 50, 75 y 100), cada uno con la clase con que llegó; Mes a mes, «Lo tuyo» y «La última» desde 3 clases (`LO_TUYO_DESDE`). La meta lograda sale una vez, en cualquier pantalla (`pendingGoal` en el layout de la app; `metaVistaAction` la anota al cerrarla de cualquier modo).
- **Congelar** (`/congelar?paquete=<id>`; sin él, o con uno que no es suyo, el que está usando; «Congelar» y «Ver mi solicitud» de cada tarjeta de Mis clases llevan su `?paquete=`): una pausa por paquete, de hasta los días del ajuste `pausaDiasMax`, que el equipo acepta o no; el calendario, el resumen y lo que le falta al botón salen de `src/lib/alumna/calendario-pausa.ts`. Después enseña su estado (enviada, en revisión con «Retirar solicitud», aceptada, en pausa, no se pudo con «Pedir otras fechas», ya usada, en fila o sin paquete). La pausa se quita desde Mis clases.
- El ajuste `ilimitadoTardeGastaDia` (encendido) dice si el Ilimitado que cancela tarde gasta la clase del día.
- Sin variables de entorno nuevas.
- **Pruebas de navegador.** Cada prueba que cambia algo tiene su alumna por ancho (`<nombre>-cel` y `<nombre>-compu`); las que solo miran se comparten. Las crea el bloque del 2d de `scripts/e2e-prepare.ts`, entran una vez en `tests/e2e/mis-clases.alumna.setup.ts` (lista `CORREOS_2D` y `auth2d` en `tests/e2e/alumna-helpers.ts`) y las pruebas leen ids, fechas y textos de `tests/e2e/fixtures/datos-2d.json`, que escribe la preparación. Archivos: `mis-clases.alumna.ts` (Mis clases, «Tu clase», cancelar, cambiar de clase y de punta a punta), `camino.alumna.ts` (Tu camino, la lista y la meta con cada forma de cerrarla) y `congelar.alumna.ts` (pedir, el tope y el vencimiento, mandar y retirar, y cada estado de después). Las capturas para comparar con el dibujo: `tests/e2e/capturas-2d.alumna.ts`, solo con `CAPTURAS=1` (crea además las alumnas `cap2d-*`) y con su propia base; la de Ilimitado con el ajuste apagado, con `CAPTURAS_SIN_GASTO=1`.

### La cuenta (2f)

- **Textos legales.** Términos, Privacidad y el permiso de salud viven en el ajuste `textosLegales` (`src/lib/legal/texts.ts`, que los valida con `legalTextsSchema`); `pnpm reservas:cargar` pone los de arranque (`src/lib/legal/seed.ts`) y no pisa los que ya estén guardados. Al cambiar un texto, cambiar su versión (`version`, o `permisoSalud.version` para el permiso). El permiso de salud es provisional hasta que lo revise un abogado. La web (`privacidad.astro` y `terminos.astro`) sigue escrita a mano: si cambia un texto aquí, cambiarlo allá.
- **Cambiar el correo** (Mis datos): por un código al correo nuevo, desde el servidor (`requestEmailChange` y `confirmEmailChange` en `src/lib/alumna/email-change.ts`, con su tope por alumna, por correo nuevo y por IP). Sus rutas de Better Auth (`/change-email` y `/email-otp/change-email`) siguen dando 404 por fuera. Al correo de antes le llega «Cambió tu correo de LÜMA», sin el correo nuevo, y le dice que ese ya no sirve para entrar.
- **Salud.** Solo `getHealth` (`src/lib/alumna/health.ts`) la lee; con el permiso retirado (`withdrawHealth`, «Borrar mis datos de salud») no da lesión ni embarazo. Nada de salud va a la bitácora ni a `console.*`.
- **El aviso de «Listo»** (`src/components/alumna/aviso-listo.tsx`, compartido con Mis clases) se va solo a los 6 segundos (`AVISO_DURA_MS`) y se pausa con el cursor encima o el foco dentro; la ✕ lo cierra antes.
- **`/instalar`** enseña los pasos según el aparato (`src/lib/alumna/instalar.ts`) y, en computadora, un QR para abrirla en el celular (`src/lib/alumna/qr.ts`).
- **Pruebas de navegador.** `datos.alumna.ts`, `salud.alumna.ts`, `politicas.alumna.ts`, `instalar.alumna.ts` y `cuenta.alumna.ts`; los casos de Fable en `casos-2f.alumna.ts` (hoy pasan todos; uno que se marque `rompe` solo corre con `CASOS_ROMPE=1`). Las capturas para comparar con el dibujo: `capturas-2f.alumna.ts`, solo con `CAPTURAS=1`. La prueba del QR lo lee con `jsqr` (dependencia solo de pruebas).
- Sin variables de entorno nuevas.

## Vista previa

Las vistas previas del panel (tarjeta del equipo, franja de Contacto, horario del pie y galería de Inicio, en `src/components/web-preview/`) son copias del markup y las clases de los `.astro` de la web, dentro de `WebScope`, que simula la ventana de la web (1280 px de computadora, 390 px de teléfono) y no crece con el tamaño de letra del panel. Se ven idénticas a lumapilates.mx; la única diferencia a propósito es que en el panel la bio del equipo queda a la vista (en la web aparece al pasar el ratón o tocar la foto). Cada componente dice en su primer comentario de qué archivo y commit de la web es copia.

Cuando cambie la web (o uno de estos componentes), compruébalo con `pnpm fidelidad`:

```
pnpm dev                                          # en otra terminal, en el puerto 3000
FIDELIDAD_CONTRASENA=<la de crear-duena> pnpm fidelidad
```

En PowerShell: `$env:FIDELIDAD_CONTRASENA='<la de crear-duena>'; pnpm fidelidad`.

- Arma la web de `../web` en cada corrida (siempre con lo último de la web y de este panel), con `SISTEMA_URL` apuntando a este panel, en `fidelidad/.web-dist` (no toca `web/dist`), y la sirve en el puerto 4321.
- Entra al panel como `ximena@prueba.mx` y abre `/panel/vista-previa-prueba?bio=oculta`: las vistas previas con lo último publicado, a 1280 y 390 px. Esa página solo existe fuera de producción.
- Captura cada pieza en la web y en el panel (sin animaciones, con las fuentes y las fotos cargadas) y las compara con pixelmatch. Si una difiere en más del 1 % de sus píxeles, o mide distinto, termina con error y deja `fidelidad/<pieza>-<ancho>-{web,panel,diff}.png`. Se corrige el componente, nunca el umbral.
- Hace falta una publicación lista (la de arranque basta) y, para comparar fotos, haberlas importado (`fotos:importar`).
- Variables: `PANEL_URL` (por defecto `http://localhost:3000`; debe ser el `BETTER_AUTH_URL` de ese servidor), `WEB_PORT` (4321), `WEB_DIR` (`../web`), `FIDELIDAD_CORREO` (`ximena@prueba.mx`), `FIDELIDAD_CONTRASENA` (obligatoria) y `FIDELIDAD_GUARDAR=1` para guardar las capturas de todas las piezas. Por ejemplo, con el panel en otro puerto: `BETTER_AUTH_URL=http://localhost:3201 pnpm exec next dev -p 3201` y `PANEL_URL=http://localhost:3201 WEB_PORT=4401 pnpm fidelidad`.
- Cómo se mide: el horario es la columna "Horarios" del pie de `/contacto/` más los 24 px de margen de `WebHours`; la tarjeta del equipo, hasta su último renglón (en el carrusel las tarjetas se estiran al alto de la más alta). La pieza del panel se corre menos de 1 px para empezar en la misma fracción de píxel que la de la web.

## Publicar

- Cada publicación congela una copia de lo que sale en la página (tabla `publication`). "Sin publicar" es la diferencia entre lo guardado y la última copia buena (`src/lib/publish/diff.ts`).
- Al sembrar se crea la publicación de arranque con lo que hoy muestra la web; `fotos:importar` la pone al día mientras sea la única.
- Publicar dispara el workflow de `luma-web` y el panel pregunta cómo va cada pocos segundos (como mucho una consulta a GitHub cada 5 s, aunque haya varias pantallas abiertas); a los 15 minutos sin terminar cuenta como falla.
- `/api/public/site` es la puerta que lee la web. Sin número, primero pone al día la publicación en curso (si ya terminó, la marca lista o fallida) y entrega la última publicación lista. Con `?publicacion=N` entrega esa copia solo si está publicando o es la última lista; una lista vieja, una fallida o una inexistente no salen.
- Para probar el simulador: escribe `falla` (o `no-dispara`) en `.publicar-simulado` y publica; borra el archivo para que vuelva a salir bien.
- Para ver la web local con lo publicado: con `pnpm dev` corriendo aquí, en `..\web` corre `SISTEMA_URL=http://localhost:3000 pnpm build` y `pnpm preview`.

## Producción (Railway)

Un proyecto en Railway con dos servicios: **Postgres** y la **app**, que se despliega sola con cada push a `main`. Los dos van en la **misma región** (US East, Virginia, la más cercana a Cancún): con la base en otra, cada consulta tardaba 75 ms de más. Postgres debe estar en zona horaria UTC (Railway lo trae así); el código anterior a la migración 0007 solo lee bien las fechas en UTC.

### Ajustes de la app (en el panel de Railway; Railway ya no lee `railway.json`)

| Ajuste | Valor |
| --- | --- |
| Rama | `main` |
| Build command | `pnpm build` |
| Start command | `node node_modules/next/dist/bin/next start` (sin pnpm: se queda vivo junto a la app y ocupa unos 80 MB) |
| Pre-deploy command | `pnpm release` |
| Healthcheck path | `/api/salud` |
| Dominio | `app.lumapilates.mx` (CNAME en Cloudflare con la nube **gris**) |

Node y pnpm salen de `.node-version` (22.23.4) y de `packageManager` (pnpm 11.1.1).

### Variables

`DATABASE_URL=${{Postgres.DATABASE_URL}}` (la URL interna), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://app.lumapilates.mx`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM=LÜMA Pilates <hola@lumapilates.mx>`, `RESEND_API_KEY`, `PHOTO_STORAGE=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=luma-fotos`, `R2_PUBLIC_URL=https://fotos.lumapilates.mx`, `PUBLISH_PROVIDER=github`, `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO=omarchii/luma-web`, `NEXT_PUBLIC_WEB_URL=https://lumapilates.mx`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `ALERTAS_CORREO`.

`R2_PUBLIC_URL` y `NEXT_PUBLIC_WEB_URL` se leen al construir: si cambian, hay que volver a desplegar.

### La dirección de las alumnas

1. En Cloudflare, un registro `CNAME` para `reservas` hacia el servicio de Railway, **sin la nube naranja** (igual que `app`): con ella, `X-Real-IP` sería la de Cloudflare y todas las alumnas compartirían el límite de intentos.
2. En Railway, agregar `reservas.lumapilates.mx` como dominio del mismo servicio.
3. Variable `ALUMNA_HOST=reservas.lumapilates.mx`.
4. Para «Continuar con Google»: en la consola de Google Cloud, con la cuenta del estudio, crear un cliente OAuth de tipo web con el origen `https://reservas.lumapilates.mx` y la dirección de regreso `https://reservas.lumapilates.mx/api/alumna/auth/callback/google`. Poner su id y su secreto en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.

### Lista de comprobación del despliegue

- El healthcheck `/api/salud` responde y el despliegue queda activo.
- Revisar en el registro de Railway que no salga el aviso [ip] (falta X-Real-IP): si sale, `app.lumapilates.mx` tiene la nube naranja de Cloudflare y hay que ponerla gris.
- Las llaves VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) puestas en Railway antes del primer despliegue con los avisos: sin ellas el servidor no arranca.
- El plan de Resend revisado: el gratis da 100 correos al día y 3,000 al mes, compartidos entre los avisos y los códigos para entrar.

### Avisos de errores

- **Por correo.** Con `ALERTAS_CORREO`, el servidor avisa cuando falla una petición (`onRequestError`) o cuando el código anota una falla con `console.error` y su prefijo (`[pagos]`, `[reloj]`, `[correo]`…). Lleva el módulo, el tipo y el código del error, el archivo y el renglón (y dónde se anotó, si es otro: el mismo error de la pasarela puede ser una consulta o un reembolso), la ruta como patrón, la hora de Cancún y cuántas veces; nunca el mensaje ni datos de nadie. El detalle está en Railway › app › Logs, a esa hora. Qué avisa y qué no: `src/lib/alertas/reglas.ts`.
- **Sin repetirse.** La primera falla sale enseguida; la misma, a lo más cada 6 horas; entre un correo y otro, 10 minutos (lo distinto que falle mientras se junta en uno), y 5 al día en total. Los últimos 2 son solo para algo importante (pagos, compra, recibos, correo, entrar, relojes, base y lo que nadie atrapó) que no se haya avisado ese día: dos fallas que se repiten no se los acaban. El día es el de Resend (UTC): empieza a las 7:00 PM de Cancún. Lo que espera su turno se guarda en la base (sin datos de nadie) y sale aunque el servidor se reinicie; un correo que no se sabe si salió se reintenta con la misma llave, y Resend no lo manda dos veces en 24 horas. La firma mala en un aviso de la pasarela avisa solo tras 5 en 10 minutos, una vez al día.
- **Probarlo en local.** Con `EMAIL_PROVIDER=console` y `ALERTAS_CORREO=yo@ejemplo.mx`, apunta `DATABASE_URL` a un Postgres que no exista (`postgres://x:x@127.0.0.1:1/x`), corre `pnpm dev` y abre `/api/salud`: el aviso sale en la terminal en unos segundos.
- **El vigilante de afuera.** El correo no sirve si el servidor está caído o si Resend falla. En [UptimeRobot](https://uptimerobot.com) (plan gratis), tres monitores «HTTP(s)», cada 5 minutos, con aviso al mismo correo. Van aparte para que uno en rojo no tape a los demás:
  1. `https://app.lumapilates.mx/api/salud`: el servidor y la base.
  2. `https://app.lumapilates.mx/api/salud/relojes`: 503 con la parte que falla: `reservas`, `pagos` o `envios` (más de 10 minutos sin una vuelta), `limpieza` (más de 48 horas) o `base`.
  3. `https://app.lumapilates.mx/api/salud/avisos`: 503 con `avisos` si hay una falla que no se ha podido avisar por correo (el correo no salió, se acabó el tope del día o lleva 15 minutos esperando; la repetición de una que ya tuvo su correo ese día no cuenta); vuelve a verde solo cuando su correo sale. En producción también da 503 con `avisos` si falta `ALERTAS_CORREO` o si los avisos no arrancaron (el motivo está en Logs, con `[alertas]`); en local, apagados está bien. No ve un `ALERTAS_CORREO` bien escrito pero de otra persona: el día que se pone, hay que provocar una falla y ver llegar el correo.
- **Lo que no cubre.** Una caída larga de Conekta que falla en varios lugares puede gastar los 5 correos del día en menos de una hora: lo nuevo espera hasta las 7:00 PM y solo se ve en el monitor 3. Las fallas de los últimos segundos antes de un reinicio (hasta un minuto, si en ese momento iba saliendo un correo y Resend o la base estaban lentos), y las que pasan con la base caída si además el servidor se reinicia, solo quedan en los Logs. Con la base caída cada proceso lleva su cuenta: dos procesos, o uno que se reinicia, pueden mandar 5 correos cada uno. Un servidor que se reinicia cada 2 minutos sí se ve si un reloj ya no corre, pero `envios` necesita 10 minutos encendido para dar rojo; los reinicios seguidos se ven en Railway y en el monitor 1.

### Correo `hola@` (Cloudflare Email Routing)

- Se activa en Cloudflare › lumapilates.mx › Email › Email Routing, y se verifica el buzón de destino.
- Regla `hola@lumapilates.mx` → buzón de pruebas del desarrollador; en la entrega, al del estudio.
- Cloudflare agrega los registros MX y cambia el SPF de la raíz.
- DMARC y los registros de Resend no se tocan.

### Token de GitHub para publicar

- De grano fino, dueño `omarchii`, solo el repo `luma-web`, permiso **Actions: lectura y escritura**, 1 año.
- **Vence el: 18 de noviembre de 2027** (creado el 18 de noviembre de 2026, nombre `luma-reservas-publicar`).
- El sistema ya no manda correo cuando está por vencer (crítica del panel, F8): hay que acordarse de esta fecha. Para cambiarlo: crear uno nuevo igual, pegarlo en `GITHUB_TOKEN_PUBLICAR` en Railway y anotar la fecha nueva aquí.

### Carga inicial (una vez, desde la computadora)

Con la herramienta de Railway (`npm i -g @railway/cli` y `railway login`, `railway link` al proyecto):

1. En Railway › Postgres › Settings › Networking, activar el acceso público (**Add Public Access**) solo para esto. En la **app**, agregar la variable `DATABASE_PUBLIC_URL=${{Postgres.DATABASE_PUBLIC_URL}}`. Nunca va en las variables de Postgres: allá debe quedar la fórmula original, `postgresql://${{PGUSER}}:${{POSTGRES_PASSWORD}}@${{RAILWAY_TCP_PROXY_DOMAIN}}:${{RAILWAY_TCP_PROXY_PORT}}/${{PGDATABASE}}`.
2. En PowerShell, desde `reservas`: `$env:USAR_URL_PUBLICA='1'; $env:PHOTO_STORAGE='r2'`.
3. Fotos de la web a R2: `railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm fotos:importar ../web`.
4. Quitar `DATABASE_PUBLIC_URL` de la app y desactivar el acceso público de Postgres.

Las cuentas de las dueñas **no** se crean en la carga inicial, porque la invitación les llega en ese momento. Se crean al entregar, con `railway ssh --service app -- pnpm crear-duena --nombre "…" --correo …` (una por cada dueña). Corre dentro de Railway y no necesita abrir la base.

### Migraciones

- Toda migración es compatible con la versión anterior del código: primero se agrega lo nuevo; lo viejo se quita en un despliegue posterior. Así, si `release` migra y luego falla, la versión anterior sigue funcionando.
- `db:seed` se puede correr muchas veces; no puede fallar por datos que ya existen.
- **0010** (`0010_pendientes-p3.sql`) solo agrega columnas: `user.password_changed_at`, `user.email_on_requests` (por defecto `true`), `team_member.removed_at`, `photo.original_key` y `profile_change_request.before`. **0011** (`0011_recorte-de-fotos.sql`) agrega `photo.crop`. No quitan nada ni mueven datos, así que el código anterior sigue funcionando sobre ellas.

### Respaldos

Railway › Postgres › Backups: diarios (6 días), semanales (27) y mensuales (89). PITR (recuperación a un punto en el tiempo), si el plan lo permite. Restaurar crea un servicio nuevo: se cambia `DATABASE_URL` de la app a ese servicio y se vuelve a desplegar. Antes de abrir reservas (sub-proyecto 2): plan Pro o PITR activo.

### Limpieza diaria

En producción el servidor borra cada día las fotos que nada usa (con más de 24 horas; cuentan como usadas las de cualquier publicación y la foto «de antes» guardada en una solicitud aprobada), con su original cuando ninguna otra foto la comparte, y los avisos de más de 180 días. A mano: `pnpm limpiar`.

## Mapa de carpetas

```
src/app/            rutas: entrar, olvide-mi-contrasena, poner-contrasena, panel, api
src/components/     piezas de pantalla: shell (armazón del panel), kit (piezas del rediseño), ui (básicos shadcn),
                    web-preview (copias fieles de la web), formularios de acceso
src/lib/accounts/   servicio de cuentas (crear, desactivar, invitar, ligar con su ficha)
src/lib/content/    límites de texto, datos iniciales de la web e importación de fotos
src/lib/settings/   ajustes del estudio (un grupo por fila, con versión)
src/lib/photos/     procesar fotos (sharp), almacén (disco, memoria, R2) y para qué es cada foto
src/lib/team/       equipo y solicitudes de cambio de las coaches
src/lib/notifications/ avisos dentro del panel (campanita)
src/lib/gallery/    los 3 espacios de la galería
src/lib/publish/    copias publicadas, cambios sin publicar, regresar y puerta pública
src/lib/view-as.ts  "Ver como": cookie firmada y guardia de escritura
src/lib/permissions/ catálogo de permisos, plantillas por rol y servicio (assertCan)
src/lib/email/      envío de correos (drivers console y resend) y plantillas
src/app/alumna/     la app de las alumnas (se sirve por su dirección, sin el prefijo /alumna)
src/components/alumna/ las piezas de la línea de la web, la primera vez y el armazón
src/components/alumna/horario/  el horario (día, semana, coach) y los precios
src/components/alumna/reservar/ elegir lugar, reserva hecha, sin clases, recordatorios e instalar
src/lib/alumna/     su dirección, su sesión, sus datos, la primera vez, lo de salud y el menú
src/lib/            auth, sesión, invitaciones, auditoría, errores y utilidades
src/db/             esquema de Drizzle y conexión
scripts/            migrate, seed, crear-duena, importar-fotos-web y preparación de e2e
tests/              pruebas de Vitest; tests/e2e para Playwright
drizzle/            migraciones generadas (se suben al repo)
docs/superpowers/   specs/ (diseño) y plans/ (planes de trabajo)
```

## Permisos

El catálogo vive en `src/lib/permissions/catalog.ts`. Para agregar un permiso:

1. Sumarlo a `PERMISSION_CATALOG` y a `DEFAULT_ROLE_TEMPLATES`.
2. Correr `pnpm db:seed` (sincroniza el catálogo y lo agrega a las plantillas que lo traen por defecto).
3. Verificarlo en el servidor con `assertCan` (y `assertActorStillCan` en cambios delicados).
4. Un permiso nuevo no llega a las cuentas que ya existen (solo a las plantillas): si deben tenerlo, sumar un lote en `src/lib/permissions/reparto.ts` y llamarlo en `scripts/release.ts` y `scripts/seed.ts`, como `LOTE_RESERVAS`.

Plantillas por defecto: la dueña trae todo menos proponer cambios a su perfil, "Ver sus clases" y "Ver lo de salud en sus clases" (ella trae las versiones de todas las clases); coach, "Proponer cambios a su propio perfil" y los de reservas de sus clases (ver sus clases, pasar lista, lo de salud en sus clases y la nota de la clase); recepción, los de reservas del mostrador (ver todas las clases, la nota de la clase, reservar por una alumna y contestar pausas), sin salud. Las plantillas solo cuentan al crear a alguien: cambiarlas no toca las cuentas que ya existen.

- **Datos del estudio** es solo de las dueñas. Recepción y coaches ya no traen "Ver los datos del estudio" (migración `0003`); el permiso sigue existiendo para dárselo a alguien en particular, que entonces ve la pantalla en solo lectura.
- **Equipo** aparece en el menú para quien puede cambiar el equipo **o** aprobar solicitudes. **Mi perfil**, solo para quien puede proponer cambios.
- **Avisos** (campanita) los tiene todo el equipo. Las solicitudes de las coaches llegan ahí a todas las personas activas que pueden aprobarlas, no por correo; al aprobar o rechazar, le llega un aviso a la coach.
- **"Ver como"** solo lo usa quien maneja cuentas, y es solo para mirar. Va en una cookie firmada (`luma_ver_como`, con una llave sacada de `BETTER_AUTH_SECRET`), atada a la sesión y que vence a las 2 horas. Falla cerrado: si vence, si la persona vista se desactiva o si a la dueña le quitan el permiso, el panel no guarda nada hasta que toque «Volver a mi cuenta».
- **Guardia de escritura.** Toda server action pasa por `runAction`, y toda ruta que guarda llama a `assertWritable`; las dos rechazan los cambios en "Ver como". `tests/write-guard.test.ts` revisa el código de `src/` y falla si un archivo nuevo lee la sesión por su cuenta sin estar en su lista de excepciones con el motivo.
- **Orden de bloqueo.** Quien bloquee una ficha del equipo y una solicitud en la misma transacción lo hace siempre en este orden: primero la ficha (`team_member`) y después la solicitud (`profile_change_request`). Así dos cambios a la vez no se traban.
- **Dos personas guardan lo mismo.** Cada ajuste, ficha y espacio de galería lleva versión. Si cambió mientras alguien editaba, no se guarda y aparece "Alguien más cambió esto hace un momento" con **Ver lo nuevo** y **Guardar lo mío**.

El registro de permisos del proyecto se mantiene al día en la spec.

## Fotos

- Se suben por `/api/fotos` y se guardan ya recortadas: versión chica (960 px) y grande (2048 px), en WebP, enderezadas y sin datos de la cámara ni de ubicación.
- **La original y su recorte también se guardan** (desde 0010 y 0011): la foto entera, enderezada, sin datos de la cámara, en WebP y con 4096 px de lado como máximo, en el mismo almacén (R2 en producción), con un nombre al azar propio (`…-or.webp`) para que no se adivine desde la url publicada. Su clave va en `photo.original_key` y el recorte, en píxeles de la original, en `photo.crop`. La original no se publica en la web.
- **Acomodar** (Ficha y Galería, solo con `equipo.editar` o `galeria.editar`): abre el recortador (`src/components/photo-picker.tsx`) con la foto ya cargada y en su recorte, con «Volver a como estaba», «Cancelar» y «Usar así». `/api/fotos/acomodar` recorta otra vez desde la original (el almacén la lee con `get`) y crea una foto nueva, con sus versiones chica y grande, que comparte la misma original; la ficha o el espacio de la galería pasa a usarla sin guardar, con «Foto acomodada.» y Deshacer. Las fotos de antes de 0010 no tienen original: se acomodan sobre la versión grande y solo se pueden acercar (la hoja lo explica). Las de antes de 0011 no tienen recorte guardado y abren centradas.
- Se aceptan JPG, PNG y WebP de hasta 15 MB. El recorte debe medir al menos 600 px de lado corto. La ruta pide un `Content-Length` con número (sin él, o si no es número, responde 411).
- El servidor procesa una sola foto a la vez (`sharp` con un hilo y sin caché): si dos personas suben al mismo tiempo, la segunda espera su turno.
- Cada foto se sube para algo (`purpose`, en `src/lib/photos/service.ts`), que fija su forma y quién la puede subir: `equipo` (3:4; quien edita el equipo, o la coach para su perfil), `galeria_vertical` (3:4, espacio 1) y `galeria_cuadrada` (cuadrada, espacios 2 y 3); las dos de galería, quien edita la galería. Una foto solo se puede usar en el lugar para el que se subió. La migración `0004` clasificó las fotos que ya había según dónde se usaban.
- En local van a la carpeta `.fotos/` (o `PHOTO_DIR`) y se ven en `/fotos/<archivo>`; esa ruta solo sirve nombres que crea el servidor. En producción van a Cloudflare R2 (`PHOTO_STORAGE=r2` y las variables `R2_*`), con caché para siempre porque el nombre de cada archivo es único.

## Límites de texto

Viven en `src/lib/content/limits.ts` (`TEXT_LIMITS`). Salen del diseño de la web: si cambia el diseño, se cambia el número ahí y nada más. Los formularios muestran el contador ("142 de 180"), al pegar solo se recorta lo pegado, y el servidor vuelve a revisar cada límite al guardar.

## Cambios al esquema

Editar `src/db/schema`, correr `pnpm db:generate`, subir la carpeta `drizzle/` y luego `pnpm db:migrate`.

## Qué falta

Lo que salió al ejecutar 1D y su destino está al final de `docs/superpowers/plans/2026-11-18-nucleo-1d-produccion.md`, en "Pendientes que salieron al ejecutar 1D". Lo del rediseño del panel, al final de `docs/superpowers/plans/2026-11-19-rediseno-p3.md`, en "Pendientes que salieron al ejecutar P3", y lo de P3b al final de `docs/superpowers/plans/2026-11-20-pendientes-p3.md`, en "Pendientes que salieron al ejecutar P3b".

## Reglas

- Ningún commit lleva a Claude como coautor.
- Textos en pantalla en español sencillo, sin jerga técnica.

## Reservas (sub-proyecto 2)

Spec: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`. Lo que hay hasta el paquete 2a son los datos y las reglas, sin pantallas.

- **Las reglas** viven en `src/lib/booking/`. `decide.ts` tiene las decisiones puras; cada operación (reservar, cancelar, cambiar, lista de espera, pausa) está en su archivo, abre una transacción, bloquea la clase y luego a la alumna (con `FOR NO KEY UPDATE`, para no chocar con las llaves foráneas), y escribe. Todas reciben la hora (`now`); ninguna usa `new Date()` por dentro. Una alumna solo actúa por sí misma (`assertActsFor`); aceptar pausas y cancelar clases es solo del equipo o el sistema (`StudioActor`).
- **Los valores de las reglas** (6 horas para cancelar, 30 minutos de la oferta, 15 días de pausa…) son el ajuste `reglasReservas` de la tabla `setting`, con su esquema en `src/lib/booking/rules.ts`. No está en `SETTING_SCHEMAS` porque no se publica en la página.
- **El saldo** de un paquete no se guarda: es la suma de `credit_movement`, que no se edita ni se borra (lo impide un disparador de la migración 0016).
- **El reloj** (`src/lib/booking/clock.ts`) corre cada minuto en producción: crea las clases de los próximos 14 días desde el horario semanal, vence las ofertas de la lista de espera, cierra las clases que terminaron y deja los recordatorios. En local, con `RELOJ=1`. Además, cada operación vence las ofertas de la clase que toca, aunque el reloj no haya pasado.
- **Los avisos** de la alumna se escriben en `student_notification`. Cómo salen por correo y a la app: ver «Avisos por correo y en el celular», arriba.

Comandos:

- `pnpm reservas:cargar` pone los 5 reformers, los 6 paquetes, el horario semanal, las reglas de arranque y las clases de los próximos 14 días. Necesita el equipo cargado (`pnpm db:seed`). Se puede correr muchas veces: solo agrega lo que falta y no pisa lo que el estudio ya cambió. Qué coach da cada hora y el texto de cada reformer son de ejemplo (`src/lib/booking/seed-data.ts`) hasta que el estudio los confirme.
- `pnpm reservas:paquete --correo x@y.mx --paquete 12 [--nombre "…"] [--desde 2026-12-01]` le da un paquete a una alumna (`muestra`, `suelta`, `8`, `12`, `16`, `ilimitado`). Con `--nombre` la crea si no existe.

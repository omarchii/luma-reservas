# LÜMA · Sistema

Panel del estudio LÜMA Pilates: cuentas del equipo, permisos y (próximamente) datos del estudio, equipo, galería y reservas.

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
pnpm crear-duena --nombre "Ximena" --correo ximena@prueba.mx --contrasena "una-contraseña-local"
pnpm dev
```

Notas:

- **Windows.** `cp` es de bash. En PowerShell usa `Copy-Item .env.example .env.local`.
- **Secreto.** Genéralo con `npx -y auth@1.7.25 secret` o `openssl rand -base64 32` (el CLI de Better Auth 1.7 es el paquete `auth`).
- **Puerto 3000.** El servidor local debe correr en el puerto 3000, porque `BETTER_AUTH_URL=http://localhost:3000` y Better Auth revisa el Origin. En otro puerto responde 403 "Invalid origin".
- **Una sola conexión a la base.** La base local es PGlite (carpeta `.pglite/`). Solo un proceso puede abrirla a la vez: detén `pnpm dev` antes de `db:migrate`, `db:seed` o `crear-duena`. Para empezar de cero, borra `.pglite/`.
- **Correos.** Con `EMAIL_PROVIDER=console`, los correos (invitaciones, cambio de contraseña) se escriben en la terminal de `pnpm dev`, o del script que los manda.
- **Crear a la dueña.** `pnpm crear-duena --nombre "X" --correo y@z.mx` manda una invitación por correo. `--contrasena` es solo para pruebas locales y se rechaza en producción.

## Variables de entorno

Se leen de `.env.local` (ver `.env.example`).

| Variable | Para qué | Local | Producción |
| --- | --- | --- | --- |
| `DATABASE_URL` | Base de datos: `pglite:./.pglite` (local), `pglite:memory` (pruebas), `postgres://…` (producción) | sí | obligatoria |
| `BETTER_AUTH_SECRET` | Secreto de las sesiones | sí | obligatoria |
| `BETTER_AUTH_URL` | URL pública del sistema; de ella dependen los orígenes confiables y los enlaces de los correos. Local: `http://localhost:3000` | sí | obligatoria |
| `EMAIL_PROVIDER` | `console` (escribe el correo en la terminal) o `resend` | sí | obligatoria |
| `EMAIL_FROM` | Remitente de los correos | opcional | recomendada |
| `RESEND_API_KEY` | Llave de Resend | no | solo con `resend` |

En producción faltar `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` o `EMAIL_PROVIDER` hace que la app falle a propósito.

## Pruebas

```
pnpm test        # lógica y permisos (Vitest, base en memoria)
pnpm test:e2e    # navegador (Playwright, puerto 3100, base .pglite-e2e)
```

La primera vez de las pruebas e2e hace falta `pnpm exec playwright install chromium`.

Revisión completa antes de subir: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, `pnpm build`.

## Mapa de carpetas

```
src/app/            rutas: entrar, olvide-mi-contrasena, poner-contrasena, panel, api
src/components/     piezas de pantalla: shell (armazón del panel), ui (kit shadcn), formularios de acceso
src/lib/accounts/   servicio de cuentas (crear, desactivar, invitar)
src/lib/permissions/ catálogo de permisos, plantillas por rol y servicio (assertCan)
src/lib/email/      envío de correos (drivers console y resend) y plantillas
src/lib/            auth, sesión, invitaciones, auditoría, errores y utilidades
src/db/             esquema de Drizzle y conexión
scripts/            migrate, seed, crear-duena y preparación de e2e
tests/              pruebas de Vitest; tests/e2e para Playwright
drizzle/            migraciones generadas (se suben al repo)
docs/superpowers/   specs/ (diseño) y plans/ (planes de trabajo)
```

## Permisos

El catálogo vive en `src/lib/permissions/catalog.ts`. Para agregar un permiso:

1. Sumarlo a `PERMISSION_CATALOG` y a `DEFAULT_ROLE_TEMPLATES`.
2. Correr `pnpm db:seed` (sincroniza el catálogo y lo agrega a las plantillas que lo traen por defecto).
3. Verificarlo en el servidor con `assertCan` (y `assertActorStillCan` en cambios delicados).

El registro de permisos del proyecto se mantiene al día en la spec.

## Cambios al esquema

Editar `src/db/schema`, correr `pnpm db:generate`, subir la carpeta `drizzle/` y luego `pnpm db:migrate`.

## Qué falta

Ver la sección "Qué queda para 1B y 1C" del plan `docs/superpowers/plans/2026-11-16-nucleo-1a-cimientos.md`. En resumen: despliegue en Railway, correo real (Resend u otro) y configurar las cabeceras de IP de Railway para el límite de intentos de entrada.

## Reglas

- Ningún commit lleva a Claude como coautor.
- Textos en pantalla en español sencillo, sin jerga técnica.

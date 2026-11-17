# Núcleo 1A: cimientos (proyecto, cuentas, permisos y armazón) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la dueña entre al sistema con correo y contraseña, vea el armazón del panel (menú lateral en computadora, barra inferior en el teléfono) y agregue, edite permisos y desactive a las personas del equipo, con cada permiso verificado en el servidor.

**Architecture:** Next.js 16 (App Router) con la lógica de negocio en servicios puros (`src/lib/**/service.ts`) que reciben la base de datos y a la persona que actúa; las server actions solo leen la sesión y llaman al servicio. Better Auth maneja contraseñas y sesiones sobre Drizzle. En local y en pruebas la base es PGlite (Postgres en WebAssembly, sin instalar nada); en producción, Postgres de Railway (eso llega en el plan 1C).

**Tech Stack:** Next.js 16, TypeScript, Drizzle ORM + drizzle-kit, PGlite, Better Auth, Tailwind 4, shadcn/ui (Base UI), sonner, lucide-react, zod 4, Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-11-15-nucleo-plataforma-design.md`.

---

## Mapa del sub-proyecto 1

| Plan | Qué entrega | Estado |
| --- | --- | --- |
| **1A Cimientos** (este) | Proyecto, base, cuentas, permisos, armazón, Usuarios | por hacer |
| 1B Contenido | Ajustes y datos del estudio con límites de texto, fotos en R2 con recorte, Equipo, solicitudes de coaches con aprobación, ligar cuenta de coach con su ficha, Galería, "Ver como" | se escribe al terminar 1A |
| 1C Publicación | Cambios sin publicar y resumen, endpoint `/api/public/site`, botón Publicar con `workflow_dispatch`, la web de Astro lee el endpoint con copia guardada, despliegue en Railway, correo real | se escribe al terminar 1B |

## Reglas para quien ejecute

- **Comando de pnpm.** El Node global (22.12) no se toca. En todo el plan, `pnpm …` significa:
  `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`
  Todos los comandos se corren desde `C:\Users\OMARCHI\Documents\Developer\luma\reservas`.
- **Commits.** Ningún commit lleva `Co-Authored-By: Claude` ni "Generated with Claude Code". Antes de cualquier push: `git log --format=%B | grep -ci claude` debe dar `0`.
- **Textos en pantalla:** español sencillo, sin jerga técnica, para personas de 20 a 60 años. Los errores dicen qué hacer.
- **PGlite y procesos:** una carpeta de PGlite solo la puede abrir un proceso a la vez. Para correr `db:migrate`, `db:seed` o `crear-duena`, detén antes `pnpm dev`.
- **Versiones de librerías:** si una función de Better Auth, Drizzle o shadcn no existe con el nombre que usa el plan, revisar los tipos instalados (`node_modules/<paquete>`) y la documentación de esa versión, ajustar y anotar el cambio en el commit. No inventar.
- **Referencia visual:** prototipo Opus v2, https://claude.ai/artifact/HKHqqHAFcaimLvB4n1Heqz (leerlo con la herramienta Artifact, acción `read`). El piso de calidad es `..\mockups`.

## Estructura de archivos

```
reservas/
  package.json, tsconfig.json, next.config.ts        (los crea create-next-app; se ajustan)
  drizzle.config.ts                                   config de drizzle-kit
  vitest.config.ts, playwright.config.ts
  .env.example                                        variables documentadas
  drizzle/                                            migraciones SQL generadas
  scripts/
    _env.ts                                           carga .env.local antes que todo
    migrate.ts                                        aplica migraciones
    seed.ts                                           catálogo de permisos y plantillas
    crear-duena.ts                                    crea la primera cuenta de dueña
    e2e-prepare.ts                                    base limpia para Playwright
  src/
    proxy.ts                                          redirige a /entrar si no hay sesión
    db/
      index.ts                                        createDb, db, closeDb, tipos Db
      migrate.ts                                      runMigrations
      schema/auth.ts                                  tablas de Better Auth (+ role, active)
      schema/permissions.ts                           permission, role_template, user_permission
      schema/audit.ts                                 audit_log
      schema/index.ts                                 reexporta todo
    lib/
      errors.ts                                       UserFacingError
      audit.ts                                        logAudit
      action-result.ts                                ActionResult y runAction
      permissions/catalog.ts                          catálogo, roles y plantillas por defecto
      permissions/service.ts                          syncCatalog, getUserPermissions, setUserPermission…
      accounts/service.ts                             insertMember, createMember, setMemberActive…
      email/drivers.ts                                consola y Resend
      email/templates.ts                              correo de invitación y de cambio de contraseña
      email/index.ts                                  sendEmail (elige driver por variables)
      auth.ts                                         configuración de Better Auth
      auth-client.ts                                  cliente de Better Auth para el navegador
      session.ts                                      getCurrentMember, requireMember
    components/
      ui/                                             componentes de shadcn
      shell/nav-items.ts                              destinos del menú y su permiso
      shell/shell.tsx                                 armazón: menú lateral + barra inferior
      shell/no-access.tsx                             aviso de "no tienes acceso"
    app/
      layout.tsx, globals.css
      api/auth/[...all]/route.ts
      entrar/page.tsx, entrar/sign-in-form.tsx
      olvide-mi-contrasena/page.tsx
      poner-contrasena/page.tsx
      panel/layout.tsx, panel/page.tsx
      panel/cuenta/page.tsx, panel/cuenta/account-actions.tsx
      panel/usuarios/page.tsx, actions.ts
      panel/usuarios/nueva/page.tsx, new-member-form.tsx
      panel/usuarios/[id]/page.tsx, member-editor.tsx
  tests/
    helpers/db.ts                                     base en memoria + personas de prueba
    db.test.ts, permissions.test.ts, accounts.test.ts, email.test.ts
    e2e/usuarios.spec.ts
```

---

### Task 1: Crear el proyecto Next.js

**Files:**
- Create: todo lo que genera `create-next-app` en `reservas/`
- Modify: `reservas/.gitignore`

- [ ] **Step 1: Generar el proyecto**

`reservas/` ya tiene `.git` y `docs/`. Correr:

```
npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm create next-app@16 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --yes
```

Si se niega porque la carpeta no está vacía, generarlo en una carpeta temporal del scratchpad con el mismo comando (cambiando `.` por la ruta) y copiar todo a `reservas/` sin tocar `.git` ni `docs/`.

- [ ] **Step 2: Agregar al `.gitignore`**

Agregar al final:

```
# base local
.pglite/
.pglite-e2e/
# pruebas
/test-results/
/playwright-report/
```

- [ ] **Step 3: Verificar que arranca**

Run: `pnpm dev`, abrir http://localhost:3000.
Expected: la página de bienvenida de Next.js. Detener con Ctrl+C.

- [ ] **Step 4: Commit**

```
git add -A
git commit -m "Crear proyecto Next.js 16"
```

---

### Task 2: Vitest, Drizzle y PGlite

**Files:**
- Modify: `package.json` (scripts)
- Create: `vitest.config.ts`, `tests/smoke.test.ts`, `.env.example`, `.env.local`

- [ ] **Step 1: Instalar dependencias**

```
pnpm add drizzle-orm @electric-sql/pglite pg better-auth zod sonner lucide-react server-only
pnpm add -D drizzle-kit @types/pg vitest tsx @playwright/test
```

- [ ] **Step 2: Crear `vitest.config.ts`**

```ts
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
  },
});
```

- [ ] **Step 3: Scripts en `package.json`**

Dentro de `"scripts"`, agregar (sin borrar `dev`, `build`, `start`, `lint`):

```json
"test": "vitest run",
"test:watch": "vitest",
"test:e2e": "playwright test",
"db:generate": "drizzle-kit generate",
"db:migrate": "tsx scripts/migrate.ts",
"db:seed": "tsx scripts/seed.ts",
"crear-duena": "tsx scripts/crear-duena.ts",
"e2e:server": "tsx scripts/e2e-prepare.ts && next dev -p 3100"
```

- [ ] **Step 4: Prueba de humo**

`tests/smoke.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

describe('entorno de pruebas', () => {
  it('corre', () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `pnpm test`
Expected: `1 passed`.

- [ ] **Step 5: Variables de entorno**

`.env.example` (se sube al repo):

```
# Base de datos. Local: pglite:./.pglite  ·  Pruebas: pglite:memory  ·  Producción: postgres://…
DATABASE_URL=pglite:./.pglite
# Better Auth. Generar con: npx -y @better-auth/cli secret
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
# Correo. console (escribe el correo en la terminal) o resend
EMAIL_PROVIDER=console
EMAIL_FROM=LÜMA Pilates <no-responder@lumapilates.mx>
RESEND_API_KEY=
```

Copiar a `.env.local` (ya ignorado por el `.gitignore` de Next) y llenar `BETTER_AUTH_SECRET` con el resultado de `npx -y @better-auth/cli secret`.

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Agregar Vitest, Drizzle, PGlite y variables de entorno"
```

---

### Task 3: Esquema de la base y migraciones

**Files:**
- Create: `src/db/schema/auth.ts`, `src/db/schema/permissions.ts`, `src/db/schema/audit.ts`, `src/db/schema/index.ts`, `src/db/index.ts`, `src/db/migrate.ts`, `drizzle.config.ts`, `scripts/_env.ts`, `scripts/migrate.ts`, `tests/helpers/db.ts`, `tests/db.test.ts`
- Modify: `next.config.ts`

- [ ] **Step 1: Tablas de Better Auth**

`src/db/schema/auth.ts`. Son las tablas estándar de Better Auth para Drizzle, más dos campos propios en `user`: `role` (la plantilla con la que se creó: `duena`, `recepcion`, `coach`) y `active`.

```ts
import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: text('role'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
```

- [ ] **Step 2: Tablas de permisos**

`src/db/schema/permissions.ts`:

```ts
import { pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { user } from './auth';

/** Catálogo: una fila por permiso. Se sincroniza desde src/lib/permissions/catalog.ts. */
export const permission = pgTable('permission', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  description: text('description').notNull(),
});

/** Plantilla por rol: qué casillas vienen marcadas al crear a alguien con ese rol. */
export const roleTemplate = pgTable(
  'role_template',
  {
    role: text('role').notNull(),
    permissionKey: text('permission_key')
      .notNull()
      .references(() => permission.key, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.role, t.permissionKey] })],
);

/** Permisos reales de cada persona. Cambiar una plantilla no toca esta tabla. */
export const userPermission = pgTable(
  'user_permission',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    permissionKey: text('permission_key')
      .notNull()
      .references(() => permission.key, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.permissionKey] })],
);
```

- [ ] **Step 3: Bitácora**

`src/db/schema/audit.ts`:

```ts
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  /** Frase en español simple, por ejemplo "Agregó a Gaby (Coach)". */
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
```

`src/db/schema/index.ts`:

```ts
export * from './auth';
export * from './permissions';
export * from './audit';
```

- [ ] **Step 4: Conexión a la base**

`src/db/index.ts`:

```ts
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleLite } from 'drizzle-orm/pglite';
import * as schema from './schema';

/**
 * Tipo único de la base. PGlite y node-postgres comparten el mismo constructor de
 * consultas de Drizzle, así que la base de PGlite se trata con el mismo tipo.
 */
export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type DbOrTx = Db | Tx;

export function isPglite(url: string) {
  return url.startsWith('pglite:');
}

/** `pglite:memory` = en memoria · `pglite:./carpeta` = archivo local · `postgres://…` = servidor. */
export function createDb(url: string): Db {
  if (isPglite(url)) {
    const dir = url.slice('pglite:'.length);
    const client = dir === 'memory' ? new PGlite() : new PGlite(dir);
    return drizzleLite({ client, schema }) as unknown as Db;
  }
  return drizzlePg({ connection: url, schema });
}

export function databaseUrl() {
  return process.env.DATABASE_URL ?? 'pglite:./.pglite';
}

const globalForDb = globalThis as unknown as { __lumaDb?: Db };
export const db: Db = (globalForDb.__lumaDb ??= createDb(databaseUrl()));

export async function closeDb(target: Db = db) {
  const client = (target as unknown as { $client: { close?: () => Promise<void>; end?: () => Promise<void> } }).$client;
  if (client.close) await client.close();
  else if (client.end) await client.end();
}
```

`src/db/migrate.ts`:

```ts
import path from 'node:path';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migrateLite } from 'drizzle-orm/pglite/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { isPglite, type Db } from './index';
import type * as schema from './schema';

export async function runMigrations(db: Db, url: string) {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  if (isPglite(url)) {
    await migrateLite(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
  } else {
    await migratePg(db, { migrationsFolder });
  }
}
```

- [ ] **Step 5: drizzle-kit, scripts y Next**

`drizzle.config.ts`:

```ts
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
});
```

`scripts/_env.ts` (se importa primero en todos los scripts):

```ts
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());
```

`scripts/migrate.ts`:

```ts
import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';

await runMigrations(db, databaseUrl());
await closeDb();
console.log('Base de datos al día.');
```

En `next.config.ts`, dentro del objeto de configuración, agregar:

```ts
serverExternalPackages: ['@electric-sql/pglite'],
```

- [ ] **Step 6: Generar la primera migración**

Run: `pnpm db:generate`
Expected: aparece `drizzle/0000_<nombre>.sql` con `CREATE TABLE "user"`, `"session"`, `"account"`, `"verification"`, `"permission"`, `"role_template"`, `"user_permission"`, `"audit_log"`.

Comprobación del esquema de Better Auth: correr `npx -y @better-auth/cli generate --output %TEMP%\ba-schema.ts` después de la Task 8. Si sus columnas difieren de `auth.ts`, ajustar `auth.ts`, regenerar la migración y anotarlo.

- [ ] **Step 7: Ayudante de pruebas y prueba de la base**

`tests/helpers/db.ts`:

```ts
import { createDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';

/** Base nueva en memoria, con todas las migraciones aplicadas. */
export async function createTestDb(): Promise<Db> {
  const db = createDb('pglite:memory');
  await runMigrations(db, 'pglite:memory');
  return db;
}
```

`tests/db.test.ts`:

```ts
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createTestDb } from './helpers/db';

describe('base de datos', () => {
  it('aplica las migraciones y crea las tablas', async () => {
    const db = await createTestDb();
    const result = await db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );
    const tables = result.rows.map((r) => r.table_name);
    expect(tables).toEqual(
      expect.arrayContaining(['user', 'session', 'account', 'verification', 'permission', 'role_template', 'user_permission', 'audit_log']),
    );
  });
});
```

Run: `pnpm test`
Expected: PASS. Si `db.execute` en PGlite devuelve las filas en otra propiedad, ajustar a lo que devuelva (`result.rows`).

- [ ] **Step 8: Migrar la base local**

Run: `pnpm db:migrate`
Expected: `Base de datos al día.` y una carpeta `.pglite/`.

- [ ] **Step 9: Commit**

```
git add -A
git commit -m "Esquema de cuentas, permisos y bitácora con migraciones"
```

---

### Task 4: Catálogo de permisos y plantillas por rol

**Files:**
- Create: `src/lib/permissions/catalog.ts`, `src/lib/permissions/service.ts` (primera parte), `tests/permissions.test.ts`

- [ ] **Step 1: El catálogo**

`src/lib/permissions/catalog.ts`. Los textos son los que verá la dueña junto a cada casilla.

```ts
export const PERMISSION_CATALOG = [
  { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Puede ver teléfono, dirección y horarios, sin cambiarlos.' },
  { key: 'estudio.editar', label: 'Cambiar los datos del estudio', description: 'Teléfono, dirección, horario de atención y redes.' },
  { key: 'equipo.editar', label: 'Cambiar el equipo', description: 'Agregar, editar, ordenar u ocultar a coaches y fundadoras.' },
  { key: 'perfil.proponer', label: 'Proponer cambios a su propio perfil', description: 'Sus cambios llegan a revisión antes de salir en la página.' },
  { key: 'perfil.aprobar', label: 'Aprobar cambios de perfil de las coaches', description: 'Revisa lo que proponen las coaches y lo acepta o lo rechaza.' },
  { key: 'galeria.editar', label: 'Cambiar las fotos de la galería', description: 'Las 3 fotos de la página de inicio.' },
  { key: 'cuentas.gestionar', label: 'Manejar las cuentas del equipo', description: 'Agregar personas, darles o quitarles permisos y desactivarlas.' },
  { key: 'web.publicar', label: 'Publicar en la página', description: 'Hace que los cambios guardados se vean en lumapilates.mx.' },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]['key'];

const KEYS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
export function isPermissionKey(value: string): value is PermissionKey {
  return KEYS.has(value);
}

export const ROLE_KEYS = ['duena', 'recepcion', 'coach'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  duena: 'Dueña',
  recepcion: 'Recepción',
  coach: 'Coach',
};

/** Solo se usan la primera vez que aparece un rol o un permiso; después manda lo guardado en la base. */
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: ['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'],
  recepcion: ['estudio.ver'],
  coach: ['estudio.ver', 'perfil.proponer'],
};

export function permissionLabel(key: PermissionKey) {
  return PERMISSION_CATALOG.find((p) => p.key === key)!.label;
}

/** Ordena según el catálogo, para mostrar siempre las casillas en el mismo orden. */
export function sortByCatalog(keys: Iterable<PermissionKey>): PermissionKey[] {
  const set = new Set(keys);
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => set.has(k));
}
```

- [ ] **Step 2: Escribir las pruebas que fallan**

`tests/permissions.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { permission, roleTemplate } from '@/db/schema';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getRoleTemplate, syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('syncCatalog', () => {
  it('carga todos los permisos del catálogo', async () => {
    await syncCatalog(db);
    const rows = await db.select().from(permission);
    expect(rows.map((r) => r.key).sort()).toEqual(PERMISSION_CATALOG.map((p) => p.key).sort());
  });

  it('carga las plantillas por defecto', async () => {
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual(['estudio.ver', 'perfil.proponer']);
    expect(await getRoleTemplate(db, 'recepcion')).toEqual(['estudio.ver']);
  });

  it('no pisa una plantilla que la dueña ya cambió', async () => {
    await syncCatalog(db);
    await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
    await db.insert(roleTemplate).values({ role: 'coach', permissionKey: 'estudio.ver' });
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual(['estudio.ver']);
  });

  it('un permiso nuevo se agrega a las plantillas que lo traen por defecto', async () => {
    await syncCatalog(db);
    // Simula que 'web.publicar' es nuevo: no está en el catálogo guardado
    await db.delete(permission).where(eq(permission.key, 'web.publicar'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'duena')).toContain('web.publicar');
    expect(await getRoleTemplate(db, 'coach')).not.toContain('web.publicar');
  });
});
```

- [ ] **Step 3: Correr y ver que fallan**

Run: `pnpm test tests/permissions.test.ts`
Expected: FAIL, `Cannot find module '@/lib/permissions/service'`.

- [ ] **Step 4: Implementar**

`src/lib/permissions/service.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { permission, roleTemplate } from '@/db/schema';
import {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_CATALOG,
  ROLE_KEYS,
  isPermissionKey,
  sortByCatalog,
  type PermissionKey,
  type RoleKey,
} from './catalog';

/**
 * Pone la base al día con el catálogo del código. Se corre en cada despliegue (db:seed).
 * - Actualiza textos de permisos existentes.
 * - Un permiso nuevo se agrega a las plantillas cuyo valor por defecto lo incluye.
 * - Un rol sin plantilla recibe la plantilla por defecto completa.
 */
export async function syncCatalog(db: DbOrTx) {
  const existing = new Set((await db.select({ key: permission.key }).from(permission)).map((r) => r.key));

  for (const p of PERMISSION_CATALOG) {
    await db
      .insert(permission)
      .values({ key: p.key, label: p.label, description: p.description })
      .onConflictDoUpdate({ target: permission.key, set: { label: p.label, description: p.description } });
  }

  for (const role of ROLE_KEYS) {
    const current = await db.select().from(roleTemplate).where(eq(roleTemplate.role, role)).limit(1);
    const defaults = DEFAULT_ROLE_TEMPLATES[role];
    const toAdd = current.length === 0 ? defaults : defaults.filter((k) => !existing.has(k));
    if (toAdd.length > 0) {
      await db
        .insert(roleTemplate)
        .values(toAdd.map((k) => ({ role, permissionKey: k })))
        .onConflictDoNothing();
    }
  }
}

export async function getRoleTemplate(db: DbOrTx, role: RoleKey): Promise<PermissionKey[]> {
  const rows = await db.select({ key: roleTemplate.permissionKey }).from(roleTemplate).where(eq(roleTemplate.role, role));
  return sortByCatalog(rows.map((r) => r.key).filter(isPermissionKey));
}

export async function getAllRoleTemplates(db: DbOrTx): Promise<Record<RoleKey, PermissionKey[]>> {
  const entries = await Promise.all(ROLE_KEYS.map(async (r) => [r, await getRoleTemplate(db, r)] as const));
  return Object.fromEntries(entries) as Record<RoleKey, PermissionKey[]>;
}
```

- [ ] **Step 5: Correr y ver que pasan**

Run: `pnpm test tests/permissions.test.ts`
Expected: 4 passed.

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Catálogo de permisos y plantillas por rol"
```

---

### Task 5: Permisos por persona con guardas

**Files:**
- Create: `src/lib/errors.ts`, `src/lib/audit.ts`
- Modify: `src/lib/permissions/service.ts`, `tests/helpers/db.ts`, `tests/permissions.test.ts`

- [ ] **Step 1: Error para la persona y bitácora**

`src/lib/errors.ts`:

```ts
/** Error cuyo mensaje se puede mostrar tal cual en pantalla (español simple). */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}
```

`src/lib/audit.ts`:

```ts
import type { DbOrTx } from '@/db';
import { auditLog } from '@/db/schema';

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entity: string;
  entityId?: string;
  summary: string;
};

export async function logAudit(db: DbOrTx, entry: AuditEntry) {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
  });
}
```

- [ ] **Step 2: Persona de prueba en el ayudante**

Agregar a `tests/helpers/db.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';

/** Inserta una persona activa con los permisos indicados (o los de la plantilla de su rol). */
export async function makeMember(
  db: Db,
  opts: { name?: string; role?: RoleKey; permissions?: PermissionKey[]; active?: boolean } = {},
): Promise<Actor> {
  const id = randomUUID();
  const role = opts.role ?? 'duena';
  const name = opts.name ?? `Persona ${id.slice(0, 4)}`;
  const permissions = opts.permissions ?? [...DEFAULT_ROLE_TEMPLATES[role]];
  await db.insert(user).values({ id, name, email: `${id}@prueba.mx`, role, active: opts.active ?? true, emailVerified: true });
  if (permissions.length) await db.insert(userPermission).values(permissions.map((k) => ({ userId: id, permissionKey: k })));
  return { id, name, permissions: new Set(permissions) };
}
```

(Las importaciones nuevas van arriba del archivo, junto a las que ya tiene.)

- [ ] **Step 3: Escribir las pruebas que fallan**

Agregar a `tests/permissions.test.ts`. Primero, en el `beforeEach`, después de crear la base, agregar `await syncCatalog(db);`. Después agregar estos imports y pruebas:

```ts
import { auditLog } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { getUserPermissions, setUserPermission } from '@/lib/permissions/service';
import { makeMember } from './helpers/db';

describe('setUserPermission', () => {
  it('da y quita un permiso, y lo anota en la bitácora', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });

    await setUserPermission(db, duena, coach.id, 'galeria.editar', true);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(true);

    await setUserPermission(db, duena, coach.id, 'galeria.editar', false);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(false);

    const log = await db.select().from(auditLog);
    expect(log.map((l) => l.summary)).toEqual([
      'Le dio a Gaby el permiso "Cambiar las fotos de la galería"',
      'Le quitó a Gaby el permiso "Cambiar las fotos de la galería"',
    ]);
  });

  it('rechaza a quien no puede manejar cuentas', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const coach = await makeMember(db, { role: 'coach' });
    await expect(setUserPermission(db, recepcion, coach.id, 'galeria.editar', true)).rejects.toThrow(UserFacingError);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(false);
  });

  it('nadie puede quitarse a sí misma el permiso de manejar cuentas', async () => {
    const duena = await makeMember(db);
    await makeMember(db); // otra dueña, para que no sea la última
    await expect(setUserPermission(db, duena, duena.id, 'cuentas.gestionar', false)).rejects.toThrow(
      'No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.',
    );
  });

  it('se puede quitar el permiso de cuentas si queda otra persona activa con él', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await setUserPermission(db, a, b.id, 'cuentas.gestionar', false);
    expect((await getUserPermissions(db, b.id)).has('cuentas.gestionar')).toBe(false);
  });

  it('no deja sin ninguna persona activa que maneje cuentas (las inactivas no cuentan)', async () => {
    const unica = await makeMember(db, { name: 'Ximena' });
    // 'inactiva' tiene el permiso pero su cuenta está desactivada, así que 'unica' es la última activa.
    // Se usa como Actor directamente: el servicio confía en el Actor que recibe; la sesión (Task 9) ya filtra inactivas.
    const inactiva = await makeMember(db, { name: 'Valeria', active: false });
    await expect(setUserPermission(db, inactiva, unica.id, 'cuentas.gestionar', false)).rejects.toThrow(
      'Tiene que quedar al menos una persona que pueda manejar las cuentas.',
    );
  });
});
```

- [ ] **Step 4: Correr y ver que fallan**

Run: `pnpm test tests/permissions.test.ts`
Expected: FAIL, `getUserPermissions` / `setUserPermission` no existen.

- [ ] **Step 5: Implementar**

Agregar a `src/lib/permissions/service.ts`:

```ts
import { and, ne } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { permissionLabel } from './catalog';

/** Quien hace una acción. La sesión lo arma (Task 9); las pruebas lo arman con makeMember. */
export type Actor = { id: string; name: string; permissions: ReadonlySet<PermissionKey> };

export function assertCan(actor: Actor, key: PermissionKey) {
  if (!actor.permissions.has(key)) {
    throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a una dueña.');
  }
}

export async function getUserPermissions(db: DbOrTx, userId: string): Promise<Set<PermissionKey>> {
  const rows = await db.select({ key: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, userId));
  return new Set(rows.map((r) => r.key).filter(isPermissionKey));
}

/** Cuántas personas ACTIVAS tienen el permiso, sin contar a `exceptUserId`. */
export async function countActiveHolders(db: DbOrTx, key: PermissionKey, exceptUserId?: string) {
  const rows = await db
    .select({ id: user.id })
    .from(userPermission)
    .innerJoin(user, eq(user.id, userPermission.userId))
    .where(and(eq(userPermission.permissionKey, key), eq(user.active, true), exceptUserId ? ne(user.id, exceptUserId) : undefined));
  return rows.length;
}

export async function setUserPermission(db: DbOrTx, actor: Actor, targetUserId: string, key: string, enabled: boolean) {
  assertCan(actor, 'cuentas.gestionar');
  if (!isPermissionKey(key)) throw new UserFacingError('Ese permiso no existe.');

  const [target] = await db.select({ id: user.id, name: user.name, active: user.active }).from(user).where(eq(user.id, targetUserId));
  if (!target) throw new UserFacingError('No encontramos a esa persona.');

  if (!enabled && key === 'cuentas.gestionar') {
    if (targetUserId === actor.id) {
      throw new UserFacingError('No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.');
    }
    if (target.active && (await countActiveHolders(db, key, targetUserId)) === 0) {
      throw new UserFacingError('Tiene que quedar al menos una persona que pueda manejar las cuentas.');
    }
  }

  if (enabled) {
    await db.insert(userPermission).values({ userId: targetUserId, permissionKey: key }).onConflictDoNothing();
  } else {
    await db.delete(userPermission).where(and(eq(userPermission.userId, targetUserId), eq(userPermission.permissionKey, key)));
  }

  await logAudit(db, {
    actorId: actor.id,
    action: enabled ? 'permiso.dar' : 'permiso.quitar',
    entity: 'user',
    entityId: targetUserId,
    summary: `${enabled ? 'Le dio' : 'Le quitó'} a ${target.name} el permiso "${permissionLabel(key)}"`,
  });
}
```

Juntar los `import` duplicados de `drizzle-orm` y de `./catalog` en uno solo al principio del archivo.

- [ ] **Step 6: Correr y ver que pasan**

Run: `pnpm test tests/permissions.test.ts`
Expected: todas pasan.

- [ ] **Step 7: Commit**

```
git add -A
git commit -m "Permisos por persona con guardas y bitácora"
```

---

### Task 6: Servicio de cuentas del equipo

**Files:**
- Create: `src/lib/accounts/service.ts`, `tests/accounts.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/accounts.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session, user } from '@/db/schema';
import {
  createMember,
  getMember,
  listMembers,
  resendInvite,
  setMemberActive,
  updateMember,
} from '@/lib/accounts/service';
import { UserFacingError } from '@/lib/errors';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const sendInvite = vi.fn(async (_email: string) => {});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  sendInvite.mockClear();
});

describe('createMember', () => {
  it('crea a la persona con sus permisos y le manda la invitación', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const { id, inviteSent } = await createMember(
      db,
      duena,
      { name: '  Gaby ', email: 'GABY@Correo.MX ', role: 'coach', permissions: ['estudio.ver', 'perfil.proponer'] },
      { sendInvite },
    );
    expect(inviteSent).toBe(true);
    expect(sendInvite).toHaveBeenCalledWith('gaby@correo.mx');
    const m = await getMember(db, id);
    expect(m).toMatchObject({ name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', active: true, invitationPending: true });
    expect([...(await getUserPermissions(db, id))].sort()).toEqual(['estudio.ver', 'perfil.proponer']);
  });

  it('no repite correos', async () => {
    const duena = await makeMember(db);
    const input = { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' as const, permissions: [] };
    await createMember(db, duena, input, { sendInvite });
    await expect(createMember(db, duena, input, { sendInvite })).rejects.toThrow('Ya hay una persona con ese correo.');
  });

  it('valida nombre y correo con mensajes simples', async () => {
    const duena = await makeMember(db);
    await expect(
      createMember(db, duena, { name: '', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, { sendInvite }),
    ).rejects.toThrow('Escribe su nombre.');
    await expect(
      createMember(db, duena, { name: 'Gaby', email: 'gaby@', role: 'coach', permissions: [] }, { sendInvite }),
    ).rejects.toThrow('Revisa el correo, parece que le falta algo.');
  });

  it('si el correo falla, la persona queda creada y se avisa', async () => {
    const duena = await makeMember(db);
    const failing = vi.fn(async () => {
      throw new Error('sin red');
    });
    const { id, inviteSent } = await createMember(
      db,
      duena,
      { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] },
      { sendInvite: failing },
    );
    expect(inviteSent).toBe(false);
    expect(await getMember(db, id)).not.toBeNull();
  });

  it('rechaza a quien no puede manejar cuentas', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(
      createMember(db, coach, { name: 'X', email: 'x@correo.mx', role: 'coach', permissions: [] }, { sendInvite }),
    ).rejects.toThrow(UserFacingError);
  });
});

describe('setMemberActive', () => {
  it('desactiva, cierra sus sesiones y se puede deshacer', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await db.insert(session).values({ id: 's1', token: 't1', userId: coach.id, expiresAt: new Date(Date.now() + 60_000) });

    await setMemberActive(db, duena, coach.id, false);
    expect((await getMember(db, coach.id))?.active).toBe(false);
    expect(await db.select().from(session).where(eq(session.userId, coach.id))).toHaveLength(0);

    await setMemberActive(db, duena, coach.id, true);
    expect((await getMember(db, coach.id))?.active).toBe(true);
  });

  it('nadie se desactiva a sí misma', async () => {
    const duena = await makeMember(db);
    await expect(setMemberActive(db, duena, duena.id, false)).rejects.toThrow('No puedes desactivar tu propia cuenta.');
  });

  it('no deja sin ninguna persona activa que maneje cuentas', async () => {
    const unica = await makeMember(db, { name: 'Ximena' });
    // Actor con el permiso pero cuenta inactiva: 'unica' es la última activa con el permiso.
    const inactiva = await makeMember(db, { name: 'Valeria', active: false });
    await expect(setMemberActive(db, inactiva, unica.id, false)).rejects.toThrow(
      'Tiene que quedar al menos una persona que pueda manejar las cuentas.',
    );
  });
});

describe('updateMember y resendInvite', () => {
  it('cambia nombre y rol sin tocar permisos', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await updateMember(db, duena, coach.id, { name: 'Gabriela', role: 'recepcion' });
    expect(await getMember(db, coach.id)).toMatchObject({ name: 'Gabriela', role: 'recepcion' });
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['estudio.ver', 'perfil.proponer']);
  });

  it('reenvía la invitación solo si no ha puesto contraseña', async () => {
    const duena = await makeMember(db);
    const { id } = await createMember(
      db,
      duena,
      { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] },
      { sendInvite },
    );
    await resendInvite(db, duena, id, { sendInvite });
    expect(sendInvite).toHaveBeenCalledTimes(2);

    await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
    await expect(resendInvite(db, duena, id, { sendInvite })).rejects.toThrow('Esta persona ya puso su contraseña.');
  });
});

describe('listMembers', () => {
  it('lista ordenado por nombre', async () => {
    await makeMember(db, { name: 'Vero' });
    await makeMember(db, { name: 'Angelia' });
    const names = (await listMembers(db)).map((m) => m.name);
    expect(names).toEqual(['Angelia', 'Vero']);
  });
});
```

- [ ] **Step 2: Correr y ver que fallan**

Run: `pnpm test tests/accounts.test.ts`
Expected: FAIL, `Cannot find module '@/lib/accounts/service'`.

- [ ] **Step 3: Implementar**

`src/lib/accounts/service.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx, Db } from '@/db';
import { session, user, userPermission } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { ROLE_KEYS, ROLE_LABELS, isPermissionKey, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { assertCan, countActiveHolders, getUserPermissions, type Actor } from '@/lib/permissions/service';

export type InviteDeps = { sendInvite: (email: string) => Promise<void> };

const nameSchema = z.string().trim().min(1, 'Escribe su nombre.').max(60, 'El nombre puede tener hasta 60 letras.');
const roleSchema = z.enum(ROLE_KEYS, { message: 'Elige un rol.' });

const memberInput = z.object({
  name: nameSchema,
  email: z.string().trim().toLowerCase().email('Revisa el correo, parece que le falta algo.'),
  role: roleSchema,
  permissions: z.array(z.string()).transform((arr) => [...new Set(arr.filter(isPermissionKey))]),
});
export type MemberInput = z.input<typeof memberInput>;

function parse<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new UserFacingError(r.error.issues[0]?.message ?? 'Revisa los datos.');
  return r.data;
}

async function findUser(db: DbOrTx, id: string) {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) throw new UserFacingError('No encontramos a esa persona.');
  return u;
}

/** Inserta sin revisar permisos. Solo para createMember y el script crear-duena. */
export async function insertMember(
  db: Db,
  input: { name: string; email: string; role: RoleKey; permissions: PermissionKey[] },
  actorId: string | null,
) {
  const dup = await db.select({ id: user.id }).from(user).where(eq(user.email, input.email)).limit(1);
  if (dup.length) throw new UserFacingError('Ya hay una persona con ese correo.');
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(user).values({ id, name: input.name, email: input.email, role: input.role, active: true, emailVerified: false });
    if (input.permissions.length) {
      await tx.insert(userPermission).values(input.permissions.map((k) => ({ userId: id, permissionKey: k })));
    }
    await logAudit(tx, {
      actorId,
      action: 'cuenta.crear',
      entity: 'user',
      entityId: id,
      summary: `Agregó a ${input.name} (${ROLE_LABELS[input.role]})`,
    });
  });
  return id;
}

export async function createMember(db: Db, actor: Actor, raw: MemberInput, deps: InviteDeps) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parse(memberInput, raw);
  const id = await insertMember(db, input, actor.id);
  let inviteSent = true;
  try {
    await deps.sendInvite(input.email);
  } catch (err) {
    console.error('No se pudo mandar la invitación', err);
    inviteSent = false;
  }
  return { id, inviteSent };
}

export async function updateMember(db: Db, actor: Actor, targetId: string, raw: { name: string; role: RoleKey }) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parse(z.object({ name: nameSchema, role: roleSchema }), raw);
  const target = await findUser(db, targetId);
  await db.update(user).set({ name: input.name, role: input.role, updatedAt: new Date() }).where(eq(user.id, targetId));
  await logAudit(db, {
    actorId: actor.id,
    action: 'cuenta.editar',
    entity: 'user',
    entityId: targetId,
    summary: `Editó los datos de ${target.name}`,
  });
}

export async function setMemberActive(db: Db, actor: Actor, targetId: string, active: boolean) {
  assertCan(actor, 'cuentas.gestionar');
  if (!active && targetId === actor.id) throw new UserFacingError('No puedes desactivar tu propia cuenta.');
  const target = await findUser(db, targetId);

  if (!active) {
    const perms = await getUserPermissions(db, targetId);
    if (perms.has('cuentas.gestionar') && (await countActiveHolders(db, 'cuentas.gestionar', targetId)) === 0) {
      throw new UserFacingError('Tiene que quedar al menos una persona que pueda manejar las cuentas.');
    }
  }

  await db.transaction(async (tx) => {
    await tx.update(user).set({ active, updatedAt: new Date() }).where(eq(user.id, targetId));
    if (!active) await tx.delete(session).where(eq(session.userId, targetId));
    await logAudit(tx, {
      actorId: actor.id,
      action: active ? 'cuenta.reactivar' : 'cuenta.desactivar',
      entity: 'user',
      entityId: targetId,
      summary: `${active ? 'Reactivó' : 'Desactivó'} a ${target.name}`,
    });
  });
}

export async function resendInvite(db: Db, actor: Actor, targetId: string, deps: InviteDeps) {
  assertCan(actor, 'cuentas.gestionar');
  const target = await findUser(db, targetId);
  if (target.emailVerified) throw new UserFacingError('Esta persona ya puso su contraseña.');
  if (!target.active) throw new UserFacingError('Primero reactiva a esta persona.');
  await deps.sendInvite(target.email);
}

export type MemberSummary = {
  id: string;
  name: string;
  email: string;
  role: RoleKey | null;
  active: boolean;
  invitationPending: boolean;
};

function toSummary(u: typeof user.$inferSelect): MemberSummary {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: (ROLE_KEYS as readonly string[]).includes(u.role ?? '') ? (u.role as RoleKey) : null,
    active: u.active,
    invitationPending: !u.emailVerified,
  };
}

export async function listMembers(db: DbOrTx): Promise<MemberSummary[]> {
  const rows = await db.select().from(user).orderBy(asc(user.name));
  return rows.map(toSummary);
}

export async function getMember(db: DbOrTx, id: string): Promise<(MemberSummary & { permissions: PermissionKey[] }) | null> {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) return null;
  return { ...toSummary(u), permissions: [...(await getUserPermissions(db, id))] };
}
```

Nota: `emailVerified` se usa como "ya puso su contraseña". Better Auth lo pone en `true` al restablecer la contraseña gracias al gancho de la Task 8.

- [ ] **Step 4: Correr y ver que pasan**

Run: `pnpm test`
Expected: todas pasan. Si `z.enum(ROLE_KEYS, { message })` no acepta ese segundo argumento en la versión instalada de zod, usar `{ error: 'Elige un rol.' }` (zod 4).

- [ ] **Step 5: Commit**

```
git add -A
git commit -m "Servicio de cuentas del equipo"
```

---

### Task 7: Correo (invitación y cambio de contraseña)

**Files:**
- Create: `src/lib/email/drivers.ts`, `src/lib/email/templates.ts`, `src/lib/email/index.ts`, `tests/email.test.ts`

El proveedor real (Resend u otro) se verifica en el plan 1C, con límites y precio en la documentación oficial. Aquí queda listo el de consola, que escribe el correo en la terminal, y el driver de Resend, que es un `fetch` sin SDK.

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/email.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { consoleDriver, driverFromEnv, resendDriver } from '@/lib/email/drivers';
import { accountEmail } from '@/lib/email/templates';

describe('accountEmail', () => {
  it('invitación con nombre y enlace', () => {
    const m = accountEmail({ kind: 'invite', name: 'Gaby', url: 'https://x.mx/r/abc' });
    expect(m.subject).toBe('Te damos la bienvenida al sistema de LÜMA');
    expect(m.text).toContain('Hola, Gaby.');
    expect(m.text).toContain('https://x.mx/r/abc');
    expect(m.text).toContain('24 horas');
  });

  it('cambio de contraseña', () => {
    const m = accountEmail({ kind: 'reset', name: 'Gaby', url: 'https://x.mx/r/abc' });
    expect(m.subject).toBe('Cambia tu contraseña de LÜMA');
  });

  it('escapa el nombre en el HTML', () => {
    const m = accountEmail({ kind: 'invite', name: '<b>Gaby</b>', url: 'https://x.mx' });
    expect(m.html).toContain('&lt;b&gt;Gaby&lt;/b&gt;');
    expect(m.html).not.toContain('<b>Gaby</b>');
  });
});

describe('drivers', () => {
  const msg = { to: 'gaby@correo.mx', subject: 'Hola', text: 'texto', html: '<p>texto</p>' };

  it('consola escribe destinatario y texto', async () => {
    const log = vi.fn();
    await consoleDriver(log).send(msg);
    expect(log.mock.calls.flat().join(' ')).toContain('gaby@correo.mx');
    expect(log.mock.calls.flat().join(' ')).toContain('texto');
  });

  it('resend manda el correo a su API', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await resendDriver('key123', 'LÜMA <no@luma.mx>', fetchImpl).send(msg);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer key123');
    expect(JSON.parse(init.body as string)).toMatchObject({ from: 'LÜMA <no@luma.mx>', to: ['gaby@correo.mx'], subject: 'Hola' });
  });

  it('resend avisa si falla', async () => {
    const fetchImpl = vi.fn(async () => new Response('bad', { status: 422 }));
    await expect(resendDriver('k', 'f', fetchImpl).send(msg)).rejects.toThrow('422');
  });

  it('elige driver por variables', () => {
    expect(() => driverFromEnv({ EMAIL_PROVIDER: 'resend' })).toThrow('RESEND_API_KEY');
    expect(driverFromEnv({})).toBeDefined();
  });
});
```

- [ ] **Step 2: Correr y ver que fallan**

Run: `pnpm test tests/email.test.ts`
Expected: FAIL, módulos inexistentes.

- [ ] **Step 3: Implementar drivers**

`src/lib/email/drivers.ts`:

```ts
export type EmailMessage = { to: string; subject: string; text: string; html: string };
export interface EmailDriver {
  send(msg: EmailMessage): Promise<void>;
}

export function consoleDriver(log: (...args: unknown[]) => void = console.log): EmailDriver {
  return {
    async send(msg) {
      log(`\n— Correo para ${msg.to} —\nAsunto: ${msg.subject}\n\n${msg.text}\n— fin del correo —\n`);
    },
  };
}

export function resendDriver(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): EmailDriver {
  return {
    async send(msg) {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      });
      if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
    },
  };
}

export function driverFromEnv(env: Record<string, string | undefined> = process.env): EmailDriver {
  if (env.EMAIL_PROVIDER === 'resend') {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('Faltan RESEND_API_KEY o EMAIL_FROM');
    return resendDriver(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  return consoleDriver();
}
```

- [ ] **Step 4: Implementar plantillas y envío**

`src/lib/email/templates.ts`:

```ts
import type { EmailMessage } from './drivers';

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function accountEmail(opts: { kind: 'invite' | 'reset'; name: string; url: string }): Omit<EmailMessage, 'to'> {
  const invite = opts.kind === 'invite';
  const subject = invite ? 'Te damos la bienvenida al sistema de LÜMA' : 'Cambia tu contraseña de LÜMA';
  const intro = invite
    ? 'Te agregaron al sistema de LÜMA Pilates. Para entrar, primero elige tu contraseña:'
    : 'Pediste cambiar tu contraseña. Elige una nueva aquí:';
  const button = invite ? 'Elegir mi contraseña' : 'Cambiar mi contraseña';
  const outro = invite
    ? 'El enlace sirve por 24 horas. Si se vence, pídele a la dueña que te lo mande de nuevo.'
    : 'El enlace sirve por 24 horas. Si no lo pediste tú, ignora este correo.';

  const text = `Hola, ${opts.name}.\n\n${intro}\n${opts.url}\n\n${outro}\n\nLÜMA Pilates`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:18px;color:#2b211b;background:#f9f3e8;padding:32px">
<p>Hola, ${escapeHtml(opts.name)}.</p>
<p>${intro}</p>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#9c5449;color:#fffdf9;padding:14px 24px;border-radius:999px;text-decoration:none">${button}</a></p>
<p style="font-size:16px">${outro}</p>
<p>LÜMA Pilates</p></div>`;
  return { subject, text, html };
}
```

`src/lib/email/index.ts`:

```ts
import { driverFromEnv, type EmailMessage } from './drivers';

export async function sendEmail(msg: EmailMessage) {
  await driverFromEnv().send(msg);
}
```

- [ ] **Step 5: Correr y ver que pasan**

Run: `pnpm test`
Expected: todas pasan.

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Correo de invitación y cambio de contraseña"
```

---

### Task 8: Better Auth, siembra y primera dueña

**Files:**
- Create: `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/app/api/auth/[...all]/route.ts`, `scripts/seed.ts`, `scripts/crear-duena.ts`

- [ ] **Step 1: Configurar Better Auth**

`src/lib/auth.ts`:

```ts
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { sendEmail } from '@/lib/email';
import { accountEmail } from '@/lib/email/templates';

export const auth = betterAuth({
  appName: 'LÜMA Pilates',
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // nadie se registra sola: las cuentas las crea la dueña
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60 * 24,
    // La invitación usa el mismo flujo: quien nunca ha puesto contraseña recibe el texto de bienvenida.
    sendResetPassword: async ({ user, url }) => {
      const kind = user.emailVerified ? 'reset' : 'invite';
      await sendEmail({ to: user.email, ...accountEmail({ kind, name: user.name, url }) });
    },
    onPasswordReset: async ({ user }) => {
      await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, user.id));
    },
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, input: false },
      active: { type: 'boolean', required: false, defaultValue: true, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Una cuenta desactivada no puede iniciar sesión.
        before: async (s) => {
          const [u] = await db.select({ active: schema.user.active }).from(schema.user).where(eq(schema.user.id, s.userId));
          if (u && !u.active) return false;
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/request-password-reset': { window: 60, max: 3 },
    },
  },
  plugins: [nextCookies()],
});
```

Verificar contra la versión instalada: `onPasswordReset`, `requestPasswordReset` (antes se llamaba `forgetPassword`) y que `databaseHooks.session.create.before` acepte `return false` para cancelar. Si algo no existe, ajustar y dejar nota en el commit. La protección real contra cuentas desactivadas está además en `getCurrentMember` (Task 9).

- [ ] **Step 2: Ruta y cliente**

`src/app/api/auth/[...all]/route.ts`:

```ts
import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';

export const { GET, POST } = toNextJsHandler(auth);
```

`src/lib/auth-client.ts`:

```ts
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient();
```

- [ ] **Step 3: Script de siembra**

`scripts/seed.ts`:

```ts
import './_env';
import { closeDb, db } from '../src/db';
import { syncCatalog } from '../src/lib/permissions/service';

await syncCatalog(db);
await closeDb();
console.log('Permisos y plantillas al día.');
```

- [ ] **Step 4: Script de la primera dueña**

`scripts/crear-duena.ts`. Uso: `pnpm crear-duena --nombre "Ximena" --correo ximena@correo.mx` (manda la invitación). `--contrasena` solo para pruebas locales.

```ts
import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { account, user } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { auth } from '../src/lib/auth';
import { getRoleTemplate, syncCatalog } from '../src/lib/permissions/service';

const { values } = parseArgs({
  options: { nombre: { type: 'string' }, correo: { type: 'string' }, contrasena: { type: 'string' } },
});
if (!values.nombre || !values.correo) {
  console.error('Uso: pnpm crear-duena --nombre "Ximena" --correo ximena@correo.mx');
  process.exit(1);
}

await syncCatalog(db);
const email = values.correo.trim().toLowerCase();
const id = await insertMember(db, { name: values.nombre.trim(), email, role: 'duena', permissions: await getRoleTemplate(db, 'duena') }, null);

if (values.contrasena) {
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(values.contrasena);
  await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
  console.log(`Listo: ${email} ya puede entrar con su contraseña.`);
} else {
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/poner-contrasena' } });
  console.log(`Listo: se mandó la invitación a ${email}.`);
}
await closeDb();
```

- [ ] **Step 5: Probar a mano**

Detener `pnpm dev` si está corriendo. Run:

```
pnpm db:migrate
pnpm db:seed
pnpm crear-duena --nombre "Ximena" --correo ximena@prueba.mx --contrasena "prueba-local-123"
```

Expected: `Base de datos al día.`, `Permisos y plantillas al día.`, `Listo: ximena@prueba.mx ya puede entrar con su contraseña.`

Después correr `npx -y @better-auth/cli generate --output %TEMP%\ba-schema.ts` y comparar con `src/db/schema/auth.ts` (pendiente de la Task 3, Step 6).

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Better Auth con invitaciones y script de la primera dueña"
```

---

### Task 9: Sesión y protección de rutas

**Files:**
- Create: `src/lib/session.ts`, `src/proxy.ts`, `src/lib/action-result.ts`

- [ ] **Step 1: Persona en sesión**

`src/lib/session.ts`:

```ts
import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { auth } from '@/lib/auth';
import type { PermissionKey, RoleKey } from '@/lib/permissions/catalog';
import { getUserPermissions, type Actor } from '@/lib/permissions/service';

export type Member = Actor & { email: string; role: RoleKey | null };

/** Persona con sesión válida y cuenta activa, con sus permisos leídos de la base. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  if ((s.user as { active?: boolean }).active === false) return null;
  const permissions = await getUserPermissions(db, s.user.id);
  return {
    id: s.user.id,
    name: s.user.name,
    email: s.user.email,
    role: ((s.user as { role?: string }).role ?? null) as RoleKey | null,
    permissions,
  };
});

export async function requireMember(): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) redirect('/entrar');
  return m;
}

export function can(member: Member, key: PermissionKey) {
  return member.permissions.has(key);
}
```

- [ ] **Step 2: Resultado de acciones**

`src/lib/action-result.ts`:

```ts
import { UserFacingError } from '@/lib/errors';
import { requireMember, type Member } from '@/lib/session';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string };

/** Envuelve una server action: lee la sesión, corre el servicio y traduce errores a palabras simples. */
export async function runAction<T>(fn: (actor: Member) => Promise<T>): Promise<ActionResult<T>> {
  const actor = await requireMember();
  try {
    return { ok: true, data: await fn(actor) };
  } catch (err) {
    if (err instanceof UserFacingError) return { ok: false, message: err.message };
    console.error(err);
    return { ok: false, message: 'Algo salió mal. Intenta de nuevo en un momento.' };
  }
}
```

- [ ] **Step 3: Proxy (antes "middleware" en Next 15)**

`src/proxy.ts`. Es una revisión rápida de la cookie; la revisión real está en el layout del panel.

```ts
import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL('/entrar', request.url);
    url.searchParams.set('volver', request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/panel/:path*'] };
```

- [ ] **Step 4: Verificar tipos**

Run: `pnpm exec tsc --noEmit`
Expected: sin errores.

- [ ] **Step 5: Commit**

```
git add -A
git commit -m "Sesión, proxy y envoltura de acciones"
```

---

### Task 10: Base visual (tokens, fuentes y componentes)

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/button.tsx` (lo crea shadcn)
- Create: componentes de `src/components/ui/`

- [ ] **Step 1: Iniciar shadcn con Base UI**

Revisar las opciones: `pnpm dlx shadcn@latest init --help`. Iniciar eligiendo **Base UI** como librería base y color base **neutral**. Si el CLI pregunta, responder así; si tiene banderas para eso, usarlas.

Después agregar componentes:

```
pnpm dlx shadcn@latest add button input label checkbox switch card badge sonner
```

- [ ] **Step 2: Colores de LÜMA**

En `src/app/globals.css`, dentro del bloque `:root` que creó shadcn, reemplazar los valores de estas variables (dejar las demás):

```css
  --radius: 0.875rem;
  --background: #f9f3e8;      /* marfil */
  --foreground: #2b211b;      /* tinta */
  --card: #fffdf9;
  --card-foreground: #2b211b;
  --popover: #fffdf9;
  --popover-foreground: #2b211b;
  --primary: #9c5449;         /* tierra */
  --primary-foreground: #fffdf9;
  --secondary: #e3dbc9;       /* arena */
  --secondary-foreground: #2b211b;
  --muted: #efe7d8;
  --muted-foreground: #5c4f45;
  --accent: #efe7d8;
  --accent-foreground: #2b211b;
  --destructive: #a3362a;
  --border: #e3dbc9;
  --input: #d6ccb8;
  --ring: #9c5449;
```

Borrar el bloque `.dark { … }`: el panel solo usa el tema marfil. Al final del archivo agregar:

```css
@theme inline {
  --font-heading: var(--font-young-serif);
  --font-sans: var(--font-outfit);
}

html {
  font-size: 112.5%; /* 18 px de letra base */
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

- [ ] **Step 3: Fuentes y avisos**

`src/app/layout.tsx` completo:

```tsx
import type { Metadata } from 'next';
import { Outfit, Young_Serif } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const youngSerif = Young_Serif({ subsets: ['latin'], weight: '400', variable: '--font-young-serif' });

export const metadata: Metadata = {
  title: 'LÜMA Pilates · Panel',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={`${outfit.variable} ${youngSerif.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
```

- [ ] **Step 4: Botones de 48 px**

En `src/components/ui/button.tsx`, en las variantes `size`, poner `default` en `h-12 px-6 text-base` y `sm` en `h-10 px-4 text-sm` (las clases exactas que reemplazan dependen del archivo generado; conservar las demás). En `src/components/ui/input.tsx`, cambiar la altura a `h-12` y el texto a `text-base`.

- [ ] **Step 5: Verificar**

Run: `pnpm build`
Expected: compila sin errores.

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Base visual de LÜMA: colores, fuentes y componentes"
```

---

### Task 11: Pantallas de entrada

**Files:**
- Create: `src/app/page.tsx` (reemplaza la de bienvenida), `src/app/entrar/page.tsx`, `src/app/entrar/sign-in-form.tsx`, `src/app/olvide-mi-contrasena/page.tsx`, `src/app/poner-contrasena/page.tsx`

- [ ] **Step 1: La raíz manda al panel**

`src/app/page.tsx`:

```tsx
import { redirect } from 'next/navigation';

export default function Home() {
  redirect('/panel');
}
```

- [ ] **Step 2: Entrar**

`src/app/entrar/page.tsx`:

```tsx
import { SignInForm } from './sign-in-form';

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ volver?: string }> }) {
  const { volver } = await searchParams;
  // Solo se aceptan rutas internas del panel (evita mandar a otra página).
  const next = volver && volver.startsWith('/panel') ? volver : '/panel';
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <p className="mb-2 text-sm uppercase tracking-[0.2em] text-muted-foreground">LÜMA Pilates</p>
      <h1 className="mb-8 font-heading text-4xl">Entrar</h1>
      <SignInForm next={next} />
    </main>
  );
}
```

`src/app/entrar/sign-in-form.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.'
          : 'El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.',
      );
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <Link href="/olvide-mi-contrasena" className="text-center text-primary underline underline-offset-4">
        Olvidé mi contraseña
      </Link>
    </form>
  );
}
```

- [ ] **Step 3: Olvidé mi contraseña**

`src/app/olvide-mi-contrasena/page.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

export default function OlvidePage() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
    setPending(false);
    setSent(true); // Siempre el mismo mensaje, exista o no el correo.
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <h1 className="mb-4 font-heading text-4xl">Olvidé mi contraseña</h1>
      {sent ? (
        <p className="text-lg">
          Si ese correo está registrado, te llegará un enlace para elegir una nueva contraseña. Revisa también la carpeta de
          spam.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <p>Escribe tu correo y te mandamos un enlace.</p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Correo</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? 'Enviando…' : 'Mandarme el enlace'}
          </Button>
        </form>
      )}
      <Link href="/entrar" className="mt-6 text-center text-primary underline underline-offset-4">
        Volver a entrar
      </Link>
    </main>
  );
}
```

- [ ] **Step 4: Poner contraseña (invitación y cambio)**

`src/app/poner-contrasena/page.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

function SetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token || params.get('error')) {
    return (
      <p className="text-lg">
        Este enlace ya no sirve. Pídele a la dueña que te lo mande de nuevo, o{' '}
        <Link href="/olvide-mi-contrasena" className="text-primary underline">
          pide uno nuevo aquí
        </Link>
        .
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password.length < 8) return setError('La contraseña necesita al menos 8 letras o números.');
    if (password !== String(form.get('confirm'))) return setError('Las dos contraseñas no son iguales.');
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
    setPending(false);
    if (error) return setError('Este enlace ya no sirve. Pide uno nuevo.');
    router.replace('/entrar?listo=1');
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña nueva</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
        <p className="text-sm text-muted-foreground">Al menos 8 letras o números.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirm">Escríbela otra vez</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}

export default function PonerContrasenaPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <h1 className="mb-6 font-heading text-4xl">Elige tu contraseña</h1>
      <Suspense>
        <SetPasswordForm />
      </Suspense>
    </main>
  );
}
```

En `entrar/page.tsx`, si `searchParams.listo === '1'`, mostrar arriba del formulario: `<p className="mb-6 rounded-xl bg-secondary px-4 py-3">Listo, tu contraseña quedó guardada. Ya puedes entrar.</p>` (agregar `listo?: string` al tipo de `searchParams`).

- [ ] **Step 5: Probar a mano**

`pnpm dev`, abrir http://localhost:3000/entrar. Entrar con `ximena@prueba.mx` / `prueba-local-123`.
Expected: redirige a `/panel` (todavía da 404; se hace en la Task 12). Con contraseña mala: "El correo o la contraseña no coinciden". En "Olvidé mi contraseña", el correo aparece en la terminal de `pnpm dev`; abrir su enlace lleva a "Elige tu contraseña".

- [ ] **Step 6: Commit**

```
git add -A
git commit -m "Pantallas de entrar, olvidé mi contraseña y poner contraseña"
```

---

### Task 12: Armazón del panel e Inicio mínimo

**Files:**
- Create: `src/components/shell/nav-items.ts`, `src/components/shell/shell.tsx`, `src/components/shell/no-access.tsx`, `src/app/panel/layout.tsx`, `src/app/panel/page.tsx`, `src/app/panel/cuenta/page.tsx`, `src/app/panel/cuenta/account-actions.tsx`

- [ ] **Step 1: Destinos del menú**

`src/components/shell/nav-items.ts`. Cada módulo nuevo (1B, 1C, 2…) agrega aquí su destino y su permiso.

```ts
import type { PermissionKey } from '@/lib/permissions/catalog';

export type NavItem = {
  href: string;
  label: string;
  icon: 'home' | 'users';
  /** null = lo ve todo el equipo. */
  permission: PermissionKey | null;
  /** En el teléfono, Usuarios entra por el avatar, no por la barra inferior. */
  mobileBar: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', icon: 'home', permission: null, mobileBar: true },
  { href: '/panel/usuarios', label: 'Usuarios', icon: 'users', permission: 'cuentas.gestionar', mobileBar: false },
];
```

- [ ] **Step 2: Armazón**

`src/components/shell/shell.tsx`:

```tsx
'use client';

import { Home, Lock, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, type NavItem } from './nav-items';

const ICONS = { home: Home, users: Users };

function isActive(pathname: string, href: string) {
  return href === '/panel' ? pathname === '/panel' : pathname.startsWith(href);
}

function NavEntry({ item, allowed, pathname, compact }: { item: NavItem; allowed: boolean; pathname: string; compact?: boolean }) {
  const Icon = ICONS[item.icon];
  const base = compact
    ? 'flex min-h-12 flex-1 flex-col items-center justify-center gap-1 text-xs'
    : 'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base';
  if (!allowed) {
    return (
      <span aria-disabled="true" title="Pídele acceso a una dueña" className={cn(base, 'cursor-not-allowed text-muted-foreground/70')}>
        <Icon className="size-5" aria-hidden />
        <span>{item.label}</span>
        <Lock className={cn('size-4', compact ? 'sr-only' : 'ml-auto')} aria-label="Sin acceso" />
      </span>
    );
  }
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(base, active ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      <Icon className="size-5" aria-hidden />
      <span>{item.label}</span>
    </Link>
  );
}

export function Shell({ member, children }: { member: { name: string; permissions: PermissionKey[] }; children: React.ReactNode }) {
  const pathname = usePathname();
  const perms = new Set(member.permissions);
  const allowed = (item: NavItem) => item.permission === null || perms.has(item.permission);
  const initial = member.name.trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      {/* Computadora: menú lateral fijo */}
      <aside className="hidden border-r border-border bg-card md:flex md:min-h-dvh md:flex-col md:gap-2 md:p-5">
        <p className="mb-6 px-4 font-heading text-2xl">LÜMA</p>
        <nav aria-label="Menú principal" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavEntry key={item.href} item={item} allowed={allowed(item)} pathname={pathname} />
          ))}
        </nav>
        <Link href="/panel/cuenta" className="mt-auto flex min-h-12 items-center gap-3 rounded-xl px-4 hover:bg-muted">
          <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
          <span className="truncate">{member.name}</span>
        </Link>
      </aside>

      <div className="flex min-h-dvh flex-col">
        {/* Teléfono: cabecera con avatar */}
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:hidden">
          <p className="font-heading text-xl">LÜMA</p>
          <Link href="/panel/cuenta" aria-label="Mi cuenta" className="flex size-12 items-center justify-center">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
          </Link>
        </header>

        <main className="flex-1 px-4 pb-28 pt-6 md:px-10 md:pb-10 md:pt-10">{children}</main>

        {/* Teléfono: barra inferior (hasta 5 destinos) */}
        <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV_ITEMS.filter((i) => i.mobileBar).map((item) => (
            <NavEntry key={item.href} item={item} allowed={allowed(item)} pathname={pathname} compact />
          ))}
        </nav>
      </div>
    </div>
  );
}
```

`src/lib/utils.ts` con `cn` lo crea shadcn en la Task 10.

`src/components/shell/no-access.tsx`:

```tsx
import { Lock } from 'lucide-react';

export function NoAccess() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
      <Lock className="mx-auto mb-4 size-8 text-muted-foreground" aria-hidden />
      <h1 className="mb-2 font-heading text-2xl">No tienes acceso a esta sección</h1>
      <p className="text-muted-foreground">Si la necesitas, pídele acceso a una dueña.</p>
    </div>
  );
}
```

- [ ] **Step 3: Layout del panel**

`src/app/panel/layout.tsx`:

```tsx
import { Shell } from '@/components/shell/shell';
import { requireMember } from '@/lib/session';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  return <Shell member={{ name: member.name, permissions: [...member.permissions] }}>{children}</Shell>;
}
```

- [ ] **Step 4: Inicio mínimo**

`src/app/panel/page.tsx`:

```tsx
import { Users } from 'lucide-react';
import Link from 'next/link';
import { can, requireMember } from '@/lib/session';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('es-MX', { hour: 'numeric', hour12: false, timeZone: 'America/Cancun' }).format(new Date()));
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export default async function InicioPage() {
  const member = await requireMember();
  const firstName = member.name.split(' ')[0];
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-2 font-heading text-4xl">
        {greeting()}, {firstName}
      </h1>
      <p className="mb-8 text-muted-foreground">Desde aquí manejas lo que se ve en tu página.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {can(member, 'cuentas.gestionar') && (
          <Link href="/panel/usuarios" className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:border-primary">
            <Users className="size-6 text-primary" aria-hidden />
            <span>
              <span className="block text-lg font-medium">Usuarios</span>
              <span className="text-sm text-muted-foreground">Quién entra al sistema y qué puede hacer</span>
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Mi cuenta**

`src/app/panel/cuenta/page.tsx`:

```tsx
import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { AccountActions } from './account-actions';

export default async function CuentaPage() {
  const member = await requireMember();
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 font-heading text-4xl">Mi cuenta</h1>
      <div className="mb-6 rounded-2xl border border-border bg-card p-6">
        <p className="text-xl font-medium">{member.name}</p>
        <p className="text-muted-foreground">{member.email}</p>
        {member.role && <p className="mt-2 text-sm">{ROLE_LABELS[member.role]}</p>}
      </div>
      {can(member, 'cuentas.gestionar') && (
        <Link href="/panel/usuarios" className="mb-4 flex min-h-12 items-center rounded-xl border border-border bg-card px-5 hover:border-primary">
          Usuarios del equipo
        </Link>
      )}
      <AccountActions email={member.email} />
    </div>
  );
}
```

`src/app/panel/cuenta/account-actions.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function AccountActions({ email }: { email: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="outline"
        onClick={async () => {
          await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
          toast.success('Te mandamos un correo para cambiar tu contraseña.');
        }}
      >
        Cambiar mi contraseña
      </Button>
      <Button
        variant="ghost"
        onClick={async () => {
          await authClient.signOut();
          router.replace('/entrar');
          router.refresh();
        }}
      >
        Salir
      </Button>
    </div>
  );
}
```

- [ ] **Step 6: Probar a mano**

`pnpm dev`, entrar como Ximena.
Expected: en computadora, menú lateral con Inicio y Usuarios, y el saludo. En el teléfono (DevTools, 390 px de ancho): barra inferior con Inicio y avatar arriba a la derecha. "Mi cuenta" muestra sus datos; "Salir" regresa a Entrar. Abrir `/panel` sin sesión manda a `/entrar?volver=%2Fpanel`.

- [ ] **Step 7: Commit**

```
git add -A
git commit -m "Armazón del panel, Inicio mínimo y Mi cuenta"
```

---

### Task 13: Usuarios: lista y acciones del servidor

**Files:**
- Create: `src/app/panel/usuarios/actions.ts`, `src/app/panel/usuarios/page.tsx`, `src/lib/invite.ts`

- [ ] **Step 1: Enviar invitación desde el servidor**

`src/lib/invite.ts`:

```ts
import 'server-only';
import { auth } from '@/lib/auth';

export async function sendInvite(email: string) {
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/poner-contrasena' } });
}
```

- [ ] **Step 2: Acciones**

`src/app/panel/usuarios/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction } from '@/lib/action-result';
import {
  createMember,
  resendInvite,
  setMemberActive,
  updateMember,
  type MemberInput,
} from '@/lib/accounts/service';
import { sendInvite } from '@/lib/invite';
import type { RoleKey } from '@/lib/permissions/catalog';
import { setUserPermission } from '@/lib/permissions/service';

function refresh(id?: string) {
  revalidatePath('/panel/usuarios');
  if (id) revalidatePath(`/panel/usuarios/${id}`);
}

export async function createMemberAction(input: MemberInput) {
  const r = await runAction((actor) => createMember(db, actor, input, { sendInvite }));
  if (r.ok) refresh();
  return r;
}

export async function updateMemberAction(id: string, input: { name: string; role: RoleKey }) {
  const r = await runAction((actor) => updateMember(db, actor, id, input));
  if (r.ok) refresh(id);
  return r;
}

export async function setPermissionAction(id: string, key: string, enabled: boolean) {
  const r = await runAction((actor) => setUserPermission(db, actor, id, key, enabled));
  if (r.ok) refresh(id);
  return r;
}

export async function setActiveAction(id: string, active: boolean) {
  const r = await runAction((actor) => setMemberActive(db, actor, id, active));
  if (r.ok) refresh(id);
  return r;
}

export async function resendInviteAction(id: string) {
  return runAction((actor) => resendInvite(db, actor, id, { sendInvite }));
}
```

- [ ] **Step 3: Lista**

`src/app/panel/usuarios/page.tsx`:

```tsx
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { Badge } from '@/components/ui/badge';
import { db } from '@/db';
import { listMembers } from '@/lib/accounts/service';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';

export default async function UsuariosPage() {
  const member = await requireMember();
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const members = await listMembers(db);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl">Usuarios</h1>
          <p className="text-muted-foreground">Las personas del equipo que entran al sistema.</p>
        </div>
        <Link
          href="/panel/usuarios/nueva"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="size-5" aria-hidden /> Agregar persona
        </Link>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {members.map((m) => (
          <li key={m.id}>
            <Link href={`/panel/usuarios/${m.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-muted">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-medium">
                {m.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{m.email}</span>
              </span>
              <span className="hidden flex-wrap justify-end gap-2 sm:flex">
                {m.role && <Badge variant="secondary">{ROLE_LABELS[m.role]}</Badge>}
                {!m.active && <Badge variant="outline">Desactivada</Badge>}
                {m.active && m.invitationPending && <Badge variant="outline">Invitación enviada</Badge>}
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 4: Probar a mano**

`pnpm dev`, entrar como Ximena, abrir Usuarios.
Expected: aparece Ximena con la etiqueta "Dueña".

- [ ] **Step 5: Commit**

```
git add -A
git commit -m "Usuarios: lista y acciones del servidor"
```

---

### Task 14: Usuarios: agregar persona

**Files:**
- Create: `src/app/panel/usuarios/nueva/page.tsx`, `src/app/panel/usuarios/nueva/new-member-form.tsx`

- [ ] **Step 1: Página**

`src/app/panel/usuarios/nueva/page.tsx`:

```tsx
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { can, requireMember } from '@/lib/session';
import { NewMemberForm } from './new-member-form';

export default async function NuevaPersonaPage() {
  const member = await requireMember();
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const templates = await getAllRoleTemplates(db);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-2 font-heading text-4xl">Agregar persona</h1>
      <p className="mb-8 text-muted-foreground">Le llegará un correo para que elija su contraseña.</p>
      <NewMemberForm templates={templates} catalog={PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }))} />
    </div>
  );
}
```

- [ ] **Step 2: Formulario**

`src/app/panel/usuarios/nueva/new-member-form.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ROLE_KEYS, ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { createMemberAction } from '../actions';

type CatalogEntry = { key: PermissionKey; label: string; description: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function NewMemberForm({ templates, catalog }: { templates: Record<RoleKey, PermissionKey[]>; catalog: CatalogEntry[] }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleKey>('coach');
  const [perms, setPerms] = useState<Set<PermissionKey>>(new Set(templates.coach));
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [pending, setPending] = useState(false);

  function chooseRole(r: RoleKey) {
    setRole(r);
    setPerms(new Set(templates[r])); // el rol solo precarga las casillas
  }

  function togglePerm(key: PermissionKey, on: boolean) {
    setPerms((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const validateName = () => setErrors((e) => ({ ...e, name: name.trim() ? undefined : 'Escribe su nombre.' }));
  const validateEmail = () =>
    setErrors((e) => ({ ...e, email: EMAIL_RE.test(email.trim()) ? undefined : 'Revisa el correo, parece que le falta algo.' }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const r = await createMemberAction({ name, email, role, permissions: [...perms] });
    setPending(false);
    if (!r.ok) return setErrors({ form: r.message });
    if (r.data.inviteSent) toast.success(`Listo. Le mandamos la invitación a ${email.trim()}.`);
    else toast.warning('La agregamos, pero no se pudo mandar el correo. Usa "Reenviar invitación".');
    router.push(`/panel/usuarios/${r.data.id}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8" noValidate>
      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Nombre</Label>
          <Input id="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={validateName} aria-invalid={!!errors.name} />
          {errors.name && <p className="text-destructive">{errors.name}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Correo</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={validateEmail} aria-invalid={!!errors.email} />
          {errors.email && <p className="text-destructive">{errors.email}</p>}
        </div>
      </section>

      <fieldset className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
        <legend className="px-1 text-lg font-medium">Rol</legend>
        <p className="text-sm text-muted-foreground">El rol marca las casillas de abajo. Después puedes cambiarlas una por una.</p>
        <div className="flex flex-wrap gap-3">
          {ROLE_KEYS.map((r) => (
            <label
              key={r}
              className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-border px-5 has-[:checked]:border-primary has-[:checked]:bg-secondary"
            >
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => chooseRole(r)} className="accent-[var(--primary)]" />
              {ROLE_LABELS[r]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6">
        <legend className="px-1 text-lg font-medium">Qué puede hacer</legend>
        {catalog.map((p) => (
          <label key={p.key} className="flex min-h-12 cursor-pointer items-start gap-4 rounded-xl px-2 py-3 hover:bg-muted">
            <Checkbox checked={perms.has(p.key)} onCheckedChange={(v) => togglePerm(p.key, v === true)} className="mt-1 size-6" />
            <span>
              <span className="block">{p.label}</span>
              <span className="block text-sm text-muted-foreground">{p.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {errors.form && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
          {errors.form}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? 'Agregando…' : 'Agregar y mandar invitación'}
      </Button>
    </form>
  );
}
```

Si el `Checkbox` de shadcn sobre Base UI dispara `onCheckedChange(checked, event)` con otra firma, ajustar el manejador para que lea el primer argumento.

- [ ] **Step 3: Probar a mano**

`pnpm dev`. Usuarios → Agregar persona. Elegir Coach: quedan marcadas "Ver los datos del estudio" y "Proponer cambios a su propio perfil". Elegir Dueña: se marcan las de dueña. Dejar el correo como `gaby@` y salir del campo: aparece el error. Corregir y agregar.
Expected: aviso "Listo. Le mandamos la invitación…", el correo aparece en la terminal y lleva a la ficha (404 hasta la Task 15). En la lista, Gaby aparece con "Coach" e "Invitación enviada".

- [ ] **Step 4: Commit**

```
git add -A
git commit -m "Usuarios: agregar persona con permisos precargados por rol"
```

---

### Task 15: Usuarios: ficha de la persona

**Files:**
- Create: `src/app/panel/usuarios/[id]/page.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`

- [ ] **Step 1: Página**

`src/app/panel/usuarios/[id]/page.tsx`:

```tsx
import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { getMember } from '@/lib/accounts/service';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { MemberEditor } from './member-editor';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember();
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  const member = await getMember(db, id);
  if (!member) notFound();
  return (
    <MemberEditor
      member={member}
      isSelf={member.id === me.id}
      catalog={PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }))}
    />
  );
}
```

- [ ] **Step 2: Editor**

`src/app/panel/usuarios/[id]/member-editor.tsx`. Los permisos se guardan al instante (no pasan por Publicar). Desactivar pide confirmación en el mismo lugar y ofrece "Deshacer".

```tsx
'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { MemberSummary } from '@/lib/accounts/service';
import { ROLE_KEYS, ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { resendInviteAction, setActiveAction, setPermissionAction, updateMemberAction } from '../actions';

type CatalogEntry = { key: PermissionKey; label: string; description: string };

export function MemberEditor({
  member,
  isSelf,
  catalog,
}: {
  member: MemberSummary & { permissions: PermissionKey[] };
  isSelf: boolean;
  catalog: CatalogEntry[];
}) {
  const [perms, setPerms] = useState(new Set(member.permissions));
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState<RoleKey>(member.role ?? 'coach');
  const [active, setActive] = useState(member.active);
  const [confirming, setConfirming] = useState(false);
  const dirty = name.trim() !== member.name || role !== (member.role ?? 'coach');

  async function togglePerm(key: PermissionKey, on: boolean) {
    const prev = new Set(perms);
    setPerms((p) => {
      const n = new Set(p);
      if (on) n.add(key);
      else n.delete(key);
      return n;
    });
    const r = await setPermissionAction(member.id, key, on);
    if (r.ok) toast.success('Guardado');
    else {
      setPerms(prev);
      toast.error(r.message);
    }
  }

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    const r = await updateMemberAction(member.id, { name, role });
    if (r.ok) toast.success('Guardado');
    else toast.error(r.message);
  }

  async function changeActive(next: boolean) {
    setConfirming(false);
    const r = await setActiveAction(member.id, next);
    if (!r.ok) return toast.error(r.message);
    setActive(next);
    if (!next) {
      toast(`Desactivaste a ${member.name}. Ya no puede entrar.`, {
        action: { label: 'Deshacer', onClick: () => void changeActive(true) },
      });
    } else {
      toast.success(`${member.name} puede volver a entrar.`);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div>
        <Link href="/panel/usuarios" className="text-primary underline underline-offset-4">
          ← Usuarios
        </Link>
        <h1 className="mt-3 font-heading text-4xl">{member.name}</h1>
        <p className="text-muted-foreground">{member.email}</p>
        {!active && <p className="mt-2 font-medium">Esta cuenta está desactivada.</p>}
      </div>

      {active && member.invitationPending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5">
          <p>Todavía no elige su contraseña.</p>
          <Button
            variant="outline"
            onClick={async () => {
              const r = await resendInviteAction(member.id);
              if (r.ok) toast.success('Le mandamos la invitación otra vez.');
              else toast.error(r.message);
            }}
          >
            Reenviar invitación
          </Button>
        </div>
      )}

      <form onSubmit={saveDetails} className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Nombre</Label>
          <Input id="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2">Rol</legend>
          <p className="text-sm text-muted-foreground">Cambiar el rol no cambia sus permisos.</p>
          <div className="flex flex-wrap gap-3">
            {ROLE_KEYS.map((r) => (
              <label key={r} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-border px-5 has-[:checked]:border-primary has-[:checked]:bg-secondary">
                <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="accent-[var(--primary)]" />
                {ROLE_LABELS[r]}
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={!dirty} className="self-start">
          Guardar
        </Button>
      </form>

      <section className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-1 text-lg font-medium">Qué puede hacer</h2>
        <p className="mb-3 text-sm text-muted-foreground">Cada cambio se guarda al momento.</p>
        {catalog.map((p) => {
          const locked = isSelf && p.key === 'cuentas.gestionar';
          return (
            <label key={p.key} className="flex min-h-12 items-start justify-between gap-4 rounded-xl px-2 py-3 hover:bg-muted">
              <span>
                <span className="block">{p.label}</span>
                <span className="block text-sm text-muted-foreground">
                  {locked ? 'No puedes quitarte este permiso a ti.' : p.description}
                </span>
              </span>
              <Switch checked={perms.has(p.key)} disabled={locked} onCheckedChange={(v) => void togglePerm(p.key, v === true)} />
            </label>
          );
        })}
      </section>

      {!isSelf && (
        <section className="rounded-2xl border border-border bg-card p-6">
          {active ? (
            confirming ? (
              <div className="flex flex-col gap-3">
                <p>¿Desactivar a {member.name}? Ya no podrá entrar. Puedes reactivarla cuando quieras.</p>
                <div className="flex flex-wrap gap-3">
                  <Button variant="destructive" onClick={() => void changeActive(false)}>
                    Sí, desactivar
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirming(true)}>
                Desactivar cuenta
              </Button>
            )
          ) : (
            <Button onClick={() => void changeActive(true)}>Reactivar cuenta</Button>
          )}
        </section>
      )}
    </div>
  );
}
```

Nota: el editor importa el tipo `MemberSummary` de `@/lib/accounts/service`, que es código de servidor. Al ser `import type`, no se incluye en el navegador; la regla de ESLint debe permitirlo.

- [ ] **Step 3: Probar a mano**

`pnpm dev`. Abrir a Gaby. Apagar "Ver los datos del estudio".
Expected: aviso "Guardado"; al recargar sigue apagado. En la propia ficha de Ximena, el interruptor "Manejar las cuentas del equipo" está bloqueado y no aparece "Desactivar cuenta". Desactivar a Gaby: pide confirmación y aparece "Deshacer"; pulsar Deshacer la reactiva. "Reenviar invitación" escribe otro correo en la terminal.

- [ ] **Step 4: Commit**

```
git add -A
git commit -m "Usuarios: ficha con permisos al instante, desactivar y reenviar invitación"
```

---

### Task 16: Prueba en navegador (Playwright)

**Files:**
- Create: `scripts/e2e-prepare.ts`, `playwright.config.ts`, `tests/e2e/usuarios.spec.ts`

- [ ] **Step 1: Base limpia para la prueba**

`scripts/e2e-prepare.ts`:

```ts
import './_env';
import { rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

process.env.DATABASE_URL = 'pglite:./.pglite-e2e';
rmSync('.pglite-e2e', { recursive: true, force: true });

const { closeDb, db } = await import('../src/db');
const { runMigrations } = await import('../src/db/migrate');
const { account, user } = await import('../src/db/schema');
const { insertMember } = await import('../src/lib/accounts/service');
const { getRoleTemplate, syncCatalog } = await import('../src/lib/permissions/service');
const { auth } = await import('../src/lib/auth');

await runMigrations(db, 'pglite:./.pglite-e2e');
await syncCatalog(db);
const id = await insertMember(db, { name: 'Ximena', email: 'ximena@prueba.mx', role: 'duena', permissions: await getRoleTemplate(db, 'duena') }, null);
const hash = await (await auth.$context).password.hash('prueba-e2e-123');
await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
await closeDb();
console.log('Base de prueba lista.');
```

(Los `import` dinámicos garantizan que `DATABASE_URL` ya apunte a la base de prueba cuando se crea la conexión.)

- [ ] **Step 2: Configuración**

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:3100', locale: 'es-MX' },
  projects: [
    { name: 'computadora', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefono', use: { ...devices['Pixel 7'] } },
  ],
  workers: 1,
  webServer: {
    command: 'pnpm e2e:server',
    url: 'http://localhost:3100/entrar',
    reuseExistingServer: false,
    timeout: 180_000,
    env: { DATABASE_URL: 'pglite:./.pglite-e2e', BETTER_AUTH_URL: 'http://localhost:3100', EMAIL_PROVIDER: 'console' },
  },
});
```

- [ ] **Step 3: La prueba**

`tests/e2e/usuarios.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

test('la dueña entra, agrega a una coach, le quita un permiso y la desactiva', async ({ page }, info) => {
  const email = `gaby-${info.project.name}@prueba.mx`;

  await page.goto('/entrar');
  await page.getByLabel('Correo').fill('ximena@prueba.mx');
  await page.getByLabel('Contraseña').fill('prueba-e2e-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Ximena/ })).toBeVisible();

  await page.goto('/panel/usuarios/nueva');
  await page.getByLabel('Nombre').fill('Gaby');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Coach').check();
  await page.getByRole('button', { name: 'Agregar y mandar invitación' }).click();

  await expect(page.getByRole('heading', { name: 'Gaby' })).toBeVisible();
  await expect(page.getByText('Todavía no elige su contraseña.')).toBeVisible();

  await page.getByRole('switch', { name: /Ver los datos del estudio/ }).click();
  await expect(page.getByText('Guardado')).toBeVisible();

  await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
  await page.getByRole('button', { name: 'Sí, desactivar' }).click();
  await expect(page.getByText('Esta cuenta está desactivada.')).toBeVisible();
});

test('sin sesión, el panel manda a Entrar', async ({ page }) => {
  await page.goto('/panel/usuarios');
  await expect(page).toHaveURL(/\/entrar\?volver=%2Fpanel%2Fusuarios/);
});
```

Si el `Switch` no queda ligado a su texto por la etiqueta (y `getByRole('switch', { name })` no lo encuentra), agregar `aria-label={p.label}` al `Switch` en `member-editor.tsx`.

- [ ] **Step 4: Correr**

```
pnpm exec playwright install chromium
pnpm test:e2e
```

Expected: 4 passed (2 pruebas × computadora y teléfono). Detener antes `pnpm dev` si usa el puerto 3100.

- [ ] **Step 5: Commit**

```
git add -A
git commit -m "Prueba en navegador del flujo de usuarios"
```

---

### Task 17: README y verificación final

**Files:**
- Create: `README.md` (reemplaza el de create-next-app)

- [ ] **Step 1: README**

`README.md`:

````markdown
# LÜMA · Sistema

Panel del estudio LÜMA Pilates: cuentas del equipo, permisos y (próximamente) datos del estudio, equipo, galería y reservas.

## Correr en local

El Node global no se toca. Todos los comandos usan:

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

La base local es PGlite (carpeta `.pglite/`). Solo un proceso puede abrirla a la vez: detén `pnpm dev` antes de `db:migrate`, `db:seed` o `crear-duena`. Para empezar de cero, borra `.pglite/`.

Con `EMAIL_PROVIDER=console`, los correos (invitaciones, cambio de contraseña) se escriben en la terminal de `pnpm dev`.

## Pruebas

```
pnpm test        # lógica y permisos (Vitest, base en memoria)
pnpm test:e2e    # navegador (Playwright, base .pglite-e2e)
```

## Permisos

El catálogo vive en `src/lib/permissions/catalog.ts`. Para agregar un permiso: sumarlo al catálogo y a `DEFAULT_ROLE_TEMPLATES`, correr `pnpm db:seed` y verificarlo en el servidor con `assertCan`. El registro de permisos del proyecto se mantiene al día en la spec.

## Reglas

- Ningún commit lleva a Claude como coautor.
- Textos en pantalla en español sencillo, sin jerga técnica.
````

- [ ] **Step 2: Verificación completa**

Run, en orden:

```
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:e2e
pnpm build
```

Expected: todo sin errores. Después, a mano en `pnpm dev`: entrar, agregar persona, abrir el enlace del correo de la terminal en una ventana privada, poner contraseña, entrar como esa persona y confirmar que no ve Usuarios (candado en el menú) y que abrir `/panel/usuarios` muestra "No tienes acceso a esta sección".

- [ ] **Step 3: Revisar coautoría y hacer commit**

```
git log --format=%B | grep -ci claude
```

Expected: `0`.

```
git add -A
git commit -m "README del sistema"
```

---

## Qué queda para 1B y 1C

- **1B:** la tabla de ajustes con esquema por grupo; Datos del estudio con los límites de texto de la spec (contador, recorte al pegar y revisión en el servidor); fotos en R2 con recorte y vista previa; Equipo; solicitudes de las coaches con antes/ahora, aprobar o rechazar y aviso por correo; ligar la cuenta de una coach con su ficha (al agregar persona con rol Coach); Galería de 3 espacios; "Ver como"; los destinos nuevos en `NAV_ITEMS` con su permiso.
- **1C:** cambios sin publicar y su resumen en palabras simples; `/api/public/site`; botón Publicar con `workflow_dispatch` y su flujo (tarjeta oscura, hoja "Vas a publicar", éxito con palomita, error con Reintentar); la web de Astro lee el endpoint con copia guardada; Motion; despliegue en Railway (verificar costo de un ambiente) y correo real (verificar Resend u otro: límites y precio en documentación oficial); `reservas.lumapilates.mx` cuando el dominio esté listo.

### Pendientes que salieron al ejecutar 1A (para 1C)

- **IP real detrás de Railway:** revisar qué cabeceras manda el proxy de Railway y configurar `advanced.ipAddress.ipAddressHeaders` (o `trustedProxies`) en Better Auth. Sin eso, el límite de intentos de entrada puede juntar a todas en una sola cubeta (bloqueo para todas) o dejarse saltar con IPs falsas.
- **Variables obligatorias en producción:** `BETTER_AUTH_SECRET` (sin ella el servidor se cae al primer uso), `DATABASE_URL` (sin ella falla a propósito), `BETTER_AUTH_URL` con la URL pública (de ella dependen los orígenes confiables y los enlaces de los correos) y `EMAIL_PROVIDER` (sin ella falla a propósito).
- **El límite de intentos vive en memoria:** se reinicia en cada despliegue. Aceptable con una sola instancia.
- **Desviaciones de API ya resueltas en 1A:** el CLI de Better Auth 1.7 es el paquete `auth` (`npx -y auth@1.7.25 …`); los scripts de `tsx` corren como CommonJS (sin `await` de nivel superior); la invitación se manda con `src/lib/invite.ts` (no con `requestPasswordReset`, que esconde los errores de envío); el código de error de una cuenta desactivada al entrar es `FAILED_TO_CREATE_SESSION`.
- **Dependencias de los scripts:** en producción se instalan solo las dependencias (sin devDependencies), así que faltarán `tsx`, `@next/env` y `drizzle-kit`, y `db:migrate`, `db:seed` y `crear-duena` fallarán en Railway. Pasarlas a `dependencies` o compilar los scripts.
- **Migrar y sincronizar en cada despliegue:** correr las migraciones y luego `syncCatalog` (`db:seed`) en cada deploy, como comando previo al despliegue o de arranque.
- **Límite de intentos en la base:** guardarlo con `rateLimit.storage: 'database'` (y su tabla) para que sobreviva a los despliegues y a varias instancias. Considerar un contador de intentos por correo.
- **Tokens con hash:** `verification.storeIdentifier: 'hashed'`. Revisar que `invite.ts` y `reset-tokens.ts` (que hoy buscan `reset-password:%` en texto plano) sigan funcionando.
- **Cabeceras de seguridad:** `X-Frame-Options: DENY` o `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` y una CSP básica.
- **Conexión a Postgres en Railway:** usar la URL interna, agregar SSL si se usa la pública y fijar el tamaño del pool.
- **Probar `lockAccountAdmin` con Postgres real:** PGlite corre las transacciones una tras otra, así que la prueba de concurrencia actual no lo ejercita.
- **Correos de "Olvidé mi contraseña" y "Cambiar mi contraseña":** usan el reset de Better Auth, que esconde los errores de envío. Con correo real, vigilar los registros del proveedor o pasarlos a `sendInvite`.
- **Fechas:** unificar `timestamp` con o sin zona horaria antes de agregar más tablas.
- **Para 1B:** decidir dónde se muestra la bitácora de cambios.

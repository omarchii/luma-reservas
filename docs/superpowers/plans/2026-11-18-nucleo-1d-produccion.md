# Núcleo 1D: producción. Plan de implementación

> **Cambio del 2026-11-18 (B3):** donde este plan dice `reservas.lumapilates.mx`, ahora es `app.lumapilates.mx`. Ver la spec de 1D.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poner el sistema en producción (Railway, R2, Resend, token de GitHub) y cerrar el proyecto 1 con todos los pendientes de endurecimiento, pantalla y código de 1A, 1B y 1C.

**Architecture:** Cuatro bloques. **B1** endurece en local (sin cuentas): una sola migración primero, luego áreas independientes en paralelo. **W** cambia la web (`luma-web`) en paralelo con B1. **B2** deja listo el despliegue en código. **B3** es la puesta en marcha con los pasos manuales del usuario, las pruebas en vivo y el cierre.

**Tech Stack:** Next.js 16.4, TypeScript, Drizzle 0.45 (PGlite en local, Postgres en producción), Better Auth 1.7.25, Vitest 5, Playwright 1.65, `embedded-postgres` (nuevo, solo pruebas), Astro 7 (web), GitHub Actions, Railway, Cloudflare R2 y Resend.

**Spec:** `docs/superpowers/specs/2026-11-18-nucleo-1d-produccion-design.md`.

---

## Reglas para todas las tareas

- **Repos y ramas.** `reservas` = `C:\Users\OMARCHI\Documents\Developer\luma\reservas`, rama `nucleo-1d` desde `main`. `web` = `C:\Users\OMARCHI\Documents\Developer\luma\web`, rama `produccion-1d` desde `main`. Las tareas en paralelo trabajan en su propio worktree (`git worktree add ../reservas-tN -b nucleo-1d-tN nucleo-1d`), y quien coordina las une a `nucleo-1d` con `git merge --no-ff` al aprobarse.
- **Comandos.** Todo pnpm corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. El Node global (22.12) no se toca. En este plan, `pnpm X` significa ese comando completo.
- **Pruebas unitarias.** A partir de la Task 1, `pnpm test` ya trae 3 workers y tiempos de 60 s. Para un archivo: `pnpm exec vitest run tests/<archivo>.test.ts`.
- **Commits.** Mensajes en español, sin `Co-Authored-By`, sin "Generated with" y sin ninguna línea que diga claude. Antes de entregar una tarea: `git log --format=%B main..HEAD | grep -ci claude` debe dar `0`.
- **Desvíos.** Si una librería o un servicio no coincide con el plan (nombre de opción, forma de respuesta, versión), el agente se adapta a lo real, lo anota en el cuerpo del commit ("Desvío: …") y lo dice en su reporte.
- **Nada externo.** Ninguna tarea sube a GitHub, une a `main` ni crea o cambia nada en Railway, Cloudflare, GitHub o Resend. Eso es B3 y lo hace quien coordina, con permiso del usuario.
- **Sin secretos.** No van en el repo ni en el chat. `.env.local` está en `.gitignore`.
- **Pantallas.** Las tareas de interfaz (13 a 16) dan el comportamiento exacto y el código de cada cambio sobre archivos que el agente debe leer completos antes de tocarlos. Se respetan las reglas de UX del proyecto: sin jerga, letra de 18 px, áreas de 48 px y "reducir movimiento".

## Mapa de archivos

**reservas, nuevos:**
- `drizzle/0007_produccion.sql` (+ `drizzle/meta/*`): migración única de 1D.
- `src/db/schema/system.ts`: tabla `system_state` (clave y valor).
- `src/lib/system-state.ts`: leer y escribir `system_state`.
- `src/lib/client-ip.ts`: IP real de una petición (`X-Real-IP`).
- `src/lib/maintenance/cleanup.ts`: limpieza de fotos y avisos.
- `src/lib/maintenance/token-notice.ts`: aviso de vencimiento del token.
- `src/lib/maintenance/run.ts`: corrida diaria y programador.
- `src/lib/hooks/use-versioned-form.ts`: hook compartido de los formularios con versión.
- `src/app/api/salud/route.ts`: ruta de salud.
- `scripts/release.ts`, `scripts/limpiar.ts`, `scripts/probar-r2.ts`.
- `tests/pg/*.pg.test.ts`, `tests/pg/helpers.ts`, `vitest.pg.config.mts`: pruebas con Postgres real.
- `.github/workflows/ci.yml`, `.node-version`.

**reservas, se modifican:** `package.json`, `vitest.config.mts`, `next.config.ts`, `src/db/schema/{auth,audit,content,publish,index}.ts`, `src/db/index.ts`, `src/lib/auth.ts`, `src/lib/reset-tokens.ts`, `src/lib/rate-limit.ts`, `src/lib/env-check.ts`, `src/instrumentation.ts`, `src/lib/photos/storage.ts`, `src/app/api/fotos/route.ts`, `src/app/api/public/site/route.ts`, `src/app/api/publicacion/route.ts`, `src/lib/publish/*`, `src/lib/team/{service,requests}.ts`, `src/lib/settings/service.ts`, `src/lib/gallery/service.ts`, `src/lib/permissions/service.ts`, `src/lib/audit.ts`, los componentes de `src/components/publish/*` y `src/components/shell/*`, `src/app/layout.tsx`, `src/components/ui/sonner.tsx`, los formularios de Estudio, Equipo, Galería y Mi perfil, `tests/write-guard.test.ts`, `tests/e2e/*`, `README.md` y `.env.example`.

**web:** `src/data/sistema.ts`, `src/data/estudio.ts`, `src/components/Gallery.astro`, `src/layouts/Layout.astro`, `src/components/Footer.astro`, `src/pages/{contacto,privacidad,terminos}.astro`, `.github/workflows/pages-deploy.yml`, `tests/*` y `README.md`.

## Orden y paralelo

| Ola | Tareas | Depende de |
| --- | --- | --- |
| 0 | 0 (ramas) | — |
| 1 | 1 → 2 (reservas, en serie) · W1, W2, W3, W4 (web, en paralelo con todo B1) | 0 |
| 2 | 3, 4, 5, 6, 12 (en paralelo, cada una en su worktree) | 2 |
| 3 | 7 → 8 → 9 → 10 (en serie: tocan `publish/service.ts` y los servicios de contenido) · 11 en paralelo con 9 y 10 (toca `requests.ts`, que cambia la 8) · 18 después de la 9 · 17 después de la 6 y la 7 | 2, y lo que diga cada una |
| 4 | 13 (después de la 5 y la 10) → 14 → 16 · 15 (después de la 12 y la 13) | ola 3 |
| 5 | 19, 20, 21, 22 (B2; 20 después de la 18 porque las dos tocan `storage.ts`) | todo B1 |
| 6 | 23 (verificación final y revisión de cada rama) | todo |
| 7 | 24, 25 (B3, con el usuario) | 23 |

Al unir un worktree a `nucleo-1d`, quien coordina resuelve los choques pequeños (imports, una línea vecina) y corre `pnpm test` antes de seguir.

--- | --- | --- |
| 0 | 0 (ramas) | — |
| 1 | 1, 2 (reservas, en serie) · W1, W2, W3, W4 (web, en paralelo con todo) | 0 |
| 2 | 3, 4, 5, 6, 11, 12, 13, 14 (en paralelo, cada una en su worktree) | 2 |
| 3 | 7 → 8 → 9 → 10 (en serie: tocan `publish/service.ts`) | 2 |
| 4 | 15 (después de 12 y 13) · 16 (después de 7 y 14) · 17 (después de 6 y 7) · 18 (después de 7 y 11) | — |
| 5 | 19, 20, 21, 22 (B2) | todo B1 |
| 6 | 23 (verificación final y revisión de ramas) | todo |
| 7 | 24, 25 (B3, con el usuario) | 23 |

---

## Task 0: Ramas

**Files:** ninguno.

- [ ] **Step 1: Crear las ramas desde `main`**

```bash
cd C:/Users/OMARCHI/Documents/Developer/luma/reservas && git switch main && git status --short && git switch -c nucleo-1d
cd C:/Users/OMARCHI/Documents/Developer/luma/web && git switch main && git status --short && git switch -c produccion-1d
```

Expected: `git status --short` sin salida en los dos repos (si hay cambios, parar y avisar).

- [ ] **Step 2: Comprobar que todo pasa antes de empezar**

En `reservas`: `pnpm exec vitest run --maxWorkers=3 --hookTimeout=60000 --testTimeout=60000`. En `web`: `pnpm test`. Expected: todo en verde. Si algo falla, anotarlo antes de empezar.

---

# Bloque B1: endurecer en local (reservas)

## Task 1: Pruebas que aguantan una máquina cargada y Postgres real para pruebas

**Files:**
- Modify: `vitest.config.mts`, `package.json`
- Create: `vitest.pg.config.mts`, `tests/pg/helpers.ts`, `tests/pg/smoke.pg.test.ts`

- [ ] **Step 1: Vitest con 3 workers y tiempos de 60 s**

`vitest.config.mts`:

```ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Las de Postgres real van aparte (pnpm test:pg): arrancan un servidor de verdad.
    exclude: ['tests/pg/**', 'node_modules/**'],
    // Con la máquina cargada, PGlite tarda en migrar: 3 workers y 60 s alcanzan sin banderas.
    maxWorkers: 3,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
```

- [ ] **Step 2: Instalar `embedded-postgres`**

```bash
pnpm add -D embedded-postgres@17
```

Expected: se agrega a `devDependencies`. Trae binarios de Postgres 17 para Windows x64 y Linux x64. Si la versión 17 no existe, usar la última estable y anotar el desvío.

- [ ] **Step 3: Configuración aparte y ayudante**

`vitest.pg.config.mts`:

```ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/pg/**/*.pg.test.ts'],
    // Un solo servidor de Postgres para todas: los archivos corren uno tras otro.
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 180_000,
  },
});
```

`tests/pg/helpers.ts`:

```ts
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { createDb, closeDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';

/** Un Postgres de verdad (no PGlite) en una carpeta temporal, con todas las migraciones. */
export async function startRealPostgres(): Promise<{ db: Db; url: string; newDb: () => Db; stop: () => Promise<void> }> {
  const dir = mkdtempSync(join(tmpdir(), 'luma-pg-'));
  const port = 54_000 + Math.floor(Math.random() * 900);
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'luma', password: 'luma', port, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('luma');
  const url = `postgres://luma:luma@127.0.0.1:${port}/luma`;
  const db = createDb(url);
  await runMigrations(db, url);
  const extra: Db[] = [];
  return {
    db,
    url,
    // Otra conexión (otro pool): para simular dos personas a la vez.
    newDb: () => {
      const d = createDb(url);
      extra.push(d);
      return d;
    },
    stop: async () => {
      for (const d of [db, ...extra]) await closeDb(d);
      await pg.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
```

- [ ] **Step 4: Prueba mínima**

`tests/pg/smoke.pg.test.ts`:

```ts
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

it('migra contra Postgres real', async () => {
  const r = await ctx.db.execute(sql`select count(*)::int as n from "permission"`);
  expect(r.rows[0]).toEqual({ n: 0 });
});
```

- [ ] **Step 5: Script**

En `package.json`, dentro de `scripts`: `"test:pg": "vitest run --config vitest.pg.config.mts"`.

- [ ] **Step 6: Correr**

`pnpm test:pg`. Expected: 1 passed. `pnpm test`. Expected: todo en verde, sin banderas extra.

- [ ] **Step 7: Commit**

```bash
git add vitest.config.mts vitest.pg.config.mts tests/pg package.json pnpm-lock.yaml
git commit -m "Pruebas: 3 workers y 60 s por defecto, y pnpm test:pg con Postgres real"
```

## Task 2: Migración única de 1D

Toda la forma nueva de la base va en una sola migración, para que las tareas en paralelo no choquen con números de migración. Es compatible con la versión anterior: solo agrega columnas, tablas, índices y restricciones, y cambia tipos de fecha conservando la hora.

**Files:**
- Create: `src/db/schema/system.ts`, `drizzle/0007_produccion.sql` (lo genera drizzle-kit y se edita)
- Modify: `src/db/schema/auth.ts`, `src/db/schema/audit.ts`, `src/db/schema/content.ts`, `src/db/schema/publish.ts`, `src/db/schema/index.ts`
- Test: `tests/schema-1d.test.ts`

- [ ] **Step 1: Prueba que falla**

`tests/schema-1d.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { gallerySlot, photo, teamMember } from '@/db/schema';
import { createTestDb } from './helpers/db';

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const colType = async (table: string, column: string) => {
  const r = await db.execute(sql`select data_type from information_schema.columns where table_name = ${table} and column_name = ${column}`);
  return (r.rows[0] as { data_type: string } | undefined)?.data_type;
};

describe('migración de 1D', () => {
  it('las fechas de Better Auth guardan zona horaria', async () => {
    for (const [t, c] of [['user', 'created_at'], ['session', 'expires_at'], ['account', 'updated_at'], ['verification', 'expires_at']]) {
      expect(await colType(t, c), `${t}.${c}`).toBe('timestamp with time zone');
    }
  });

  it('existen las tablas nuevas y sus columnas', async () => {
    expect(await colType('rate_limit', 'last_request')).toBe('bigint');
    expect(await colType('system_state', 'value')).toBe('jsonb');
    expect(await colType('audit_log', 'fields')).toBe('ARRAY');
    expect(await colType('publication', 'run_started_at')).toBe('timestamp with time zone');
  });

  it('CHECK rechaza valores que el código no usa', async () => {
    await expect(db.insert(teamMember).values({ name: 'X', role: 'Y', kind: 'otra', sortOrder: 99 })).rejects.toThrow();
    await expect(db.insert(gallerySlot).values({ slot: 4 })).rejects.toThrow();
    await expect(db.insert(photo).values({ id: randomUUID(), smallKey: 'a', largeKey: 'b', width: 1, height: 1, purpose: 'otra' })).rejects.toThrow();
  });

  it('índices nuevos', async () => {
    const r = await db.execute(sql`select indexname from pg_indexes where indexname in ('notification_user_created_idx', 'pcr_member_idx')`);
    expect(r.rows.map((x) => (x as { indexname: string }).indexname).sort()).toEqual(['notification_user_created_idx', 'pcr_member_idx']);
  });
});
```

Run: `pnpm exec vitest run tests/schema-1d.test.ts`. Expected: FAIL (las columnas y tablas no existen).

- [ ] **Step 2: Esquema**

`src/db/schema/auth.ts`: todas las columnas `timestamp(...)` pasan a `timestamp(..., { withTimezone: true })`. Agregar la tabla del límite de intentos de Better Auth (modelo `rateLimit`, campos `key` único, `count` y `lastRequest` bigint, según `@better-auth/core/dist/db/get-tables.mjs` 1.7.25):

```ts
import { bigint, boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true });

// user, session, account y verification: igual que hoy, cambiando cada timestamp('x') por ts('x').

/** Límite de intentos de Better Auth (rateLimit.storage = 'database'): sobrevive a los despliegues. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});
```

`src/db/schema/system.ts`:

```ts
import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Datos del sistema que no son de nadie: última limpieza, vencimiento del token, plantillas ya iniciadas. */
export const systemState = pgTable('system_state', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
```

`src/db/schema/index.ts`: agregar `export * from './system';`.

`src/db/schema/audit.ts`: agregar la columna `fields: text('fields').array()`, que guarda qué campos cambió esa entrada (por ejemplo `['telefono']` o `['bio', 'photo']`). `null` = no aplica o entrada vieja.

`src/db/schema/content.ts`:
- `photo`: `check('photo_purpose_check', sql\`${t.purpose} in ('equipo', 'galeria_vertical', 'galeria_cuadrada')\`)` en el tercer argumento de `pgTable`.
- `teamMember`: `check('team_member_kind_check', sql\`${t.kind} in ('fundadora', 'instructora')\`)`.
- `profileChangeRequest`: agregar `index('pcr_member_idx').on(t.teamMemberId)` y `check('pcr_status_check', sql\`${t.status} in ('en_revision', 'aprobada', 'rechazada', 'retirada')\`)`.
- `gallerySlot`: `check('gallery_slot_check', sql\`${t.slot} in (1, 2, 3)\`)`.
- `notification`: agregar `index('notification_user_created_idx').on(t.userId, t.createdAt)` y dejar los índices que ya tiene.

Antes de escribir los `CHECK`, confirmar que los valores coinciden con el código: `PHOTO_PURPOSES` (`src/lib/photos/service.ts`), `TeamKind` (`src/lib/team/schemas.ts`), los estados de `src/lib/team/requests.ts` y `GALLERY_SLOTS`. Si alguno difiere, manda el código y se anota el desvío.

`src/db/schema/publish.ts`: agregar `runStartedAt: ts('run_started_at')` (cuándo empezó a trabajar la corrida en GitHub; `null` mientras espera en la fila).

- [ ] **Step 3: Generar y revisar la migración**

```bash
pnpm db:generate --name produccion
```

Expected: `drizzle/0007_produccion.sql`. Revisarla a mano:
- Cada `ALTER COLUMN ... SET DATA TYPE timestamp with time zone` de `user`, `session`, `account` y `verification` debe terminar en `USING "<columna>" AT TIME ZONE 'UTC'` (las horas guardadas son UTC). Si drizzle-kit no lo pone, se agrega a mano en cada una.
- No debe haber ningún `DROP`.

- [ ] **Step 4: Ayudante de `system_state`**

`src/lib/system-state.ts` (lo usan las Tasks 7, 11 y 18):

```ts
import { eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { systemState } from '@/db/schema';

/** Claves conocidas. Agregar aquí cada clave nueva, con lo que guarda. */
export type StateKey =
  | 'limpieza.ultima' // fecha ISO de la última limpieza diaria
  | 'github.token_vence' // fecha ISO en que vence el token de publicar, según GitHub
  | 'github.token_aviso' // fecha ISO del último correo de "tu token vence pronto"
  | 'permisos.roles_iniciados'; // roles cuya plantilla ya se llenó una vez (string[])

export async function readState<T>(db: DbOrTx, key: StateKey): Promise<T | null> {
  const [row] = await db.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, key));
  return row ? (row.value as T) : null;
}

export async function writeState(db: DbOrTx, key: StateKey, value: unknown) {
  await db
    .insert(systemState)
    .values({ key, value })
    .onConflictDoUpdate({ target: systemState.key, set: { value, updatedAt: sql`now()` } });
}
```

Agregar a `tests/schema-1d.test.ts`:

```ts
import { readState, writeState } from '@/lib/system-state';

it('system_state guarda y reemplaza', async () => {
  expect(await readState(db, 'limpieza.ultima')).toBeNull();
  await writeState(db, 'limpieza.ultima', '2026-11-18T00:00:00.000Z');
  await writeState(db, 'limpieza.ultima', '2026-11-19T00:00:00.000Z');
  expect(await readState<string>(db, 'limpieza.ultima')).toBe('2026-11-19T00:00:00.000Z');
});
```

- [ ] **Step 5: Correr**

`pnpm exec vitest run tests/schema-1d.test.ts`. Expected: PASS. `pnpm test`. Expected: todo en verde.

- [ ] **Step 6: Commit**

```bash
git add src/db/schema src/lib/system-state.ts drizzle tests/schema-1d.test.ts
git commit -m "Migración de 1D: fechas con zona horaria, CHECK, índices, límite de intentos, estado del sistema y campos en la bitácora"
```

## Task 3: Inicio de sesión: IP real, límite de intentos en la base y tokens con hash

**Files:**
- Create: `src/lib/client-ip.ts`, `tests/client-ip.test.ts`
- Modify: `src/lib/auth.ts`, `src/lib/reset-tokens.ts`, `tests/auth.test.ts`, `tests/invite.test.ts`

- [ ] **Step 1: Prueba de la IP**

`tests/client-ip.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { clientIp, IP_HEADER } from '@/lib/client-ip';

const req = (h: Record<string, string>) => new Request('http://x/', { headers: h });

describe('clientIp', () => {
  it('usa X-Real-IP, la que pone el proxy de Railway', () => {
    expect(IP_HEADER).toBe('x-real-ip');
    expect(clientIp(req({ 'x-real-ip': '203.0.113.7' }))).toBe('203.0.113.7');
  });
  it('no confía en X-Forwarded-For (la puede escribir cualquiera)', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('local');
  });
  it('un valor que no es IP cuenta como sin IP', () => {
    expect(clientIp(req({ 'x-real-ip': 'hola' }))).toBe('local');
    expect(clientIp(req({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
  });
});
```

Run: `pnpm exec vitest run tests/client-ip.test.ts`. Expected: FAIL (no existe el módulo).

- [ ] **Step 2: Implementación**

`src/lib/client-ip.ts`:

```ts
import { isIP } from 'node:net';

/**
 * Railway pone la IP de quien se conecta en X-Real-IP (docs.railway.com, public networking › specs and limits).
 * X-Forwarded-For no se usa: su primer valor lo puede escribir cualquiera. Por eso reservas.lumapilates.mx
 * va sin la nube naranja de Cloudflare: con ella, X-Real-IP sería la de Cloudflare.
 */
export const IP_HEADER = 'x-real-ip';

/** IP real, o "local" si no hay (en la computadora no pasa por el proxy). */
export function clientIp(request: Request): string {
  const v = request.headers.get(IP_HEADER)?.trim();
  return v && isIP(v) ? v : 'local';
}
```

- [ ] **Step 3: Better Auth**

En `src/lib/auth.ts`, dentro de `betterAuth({...})`, con `import { IP_HEADER } from '@/lib/client-ip';`:

```ts
    advanced: {
      // La IP del límite de intentos y de las sesiones sale de X-Real-IP (ver src/lib/client-ip.ts).
      // En local no hay esa cabecera y Better Auth usa 127.0.0.1.
      ipAddress: { ipAddressHeaders: [IP_HEADER] },
    },
    verification: {
      // Los enlaces de invitación y de cambio de contraseña se guardan con hash: quien lea la base no los puede usar.
      storeIdentifier: 'hashed',
    },
```

En `rateLimit`, agregar `storage: 'database'` y cambiar el comentario por "En la base (tabla rate_limit): sobrevive a los despliegues." En `sendResetPassword`, envolver el envío para que el error quede en el registro (Better Auth lo atrapa y no lo muestra):

```ts
      sendResetPassword: async ({ user, url }) => {
        if ((user as { active?: boolean }).active === false) return;
        const kind = user.emailVerified ? 'reset' : 'invite';
        try {
          await sendEmail({ to: user.email, ...accountEmail({ kind, name: user.name, url }) });
        } catch (err) {
          // Better Auth esconde este error (para no revelar si el correo existe): queda en el registro del servidor.
          console.error(`[correo] no salió el correo de "${kind === 'reset' ? 'cambiar contraseña' : 'invitación'}" para la cuenta ${user.id}`, err);
          throw err;
        }
      },
```

- [ ] **Step 4: Enlaces con hash**

`src/lib/reset-tokens.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { verification } from '@/db/schema';

/**
 * Borra los enlaces de invitación o de cambio de contraseña que sigan vivos para una persona.
 * Better Auth 1.7 guarda el identificador con hash (storeIdentifier: 'hashed'), así que ya no se puede
 * buscar por "reset-password:". Se busca por el valor, que es el id de la persona. En este sistema
 * `verification` solo guarda esos enlaces: no hay verificación de correo ni códigos.
 */
export async function deleteResetTokens(db: DbOrTx, userId: string) {
  await db.delete(verification).where(eq(verification.value, userId));
}
```

`src/lib/invite.ts` no cambia: `createVerificationValue` ya aplica el hash. Actualizar su comentario ("identificador `reset-password:${token}`, guardado con hash"). Agregar a `tests/invite.test.ts` (con `import { verification } from '@/db/schema';`):

```ts
it('el enlace se guarda con hash, no en texto', async () => {
  await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
  await createInviteSender({ db, auth, send })('gaby@correo.mx');
  const token = tokenFrom(sent[0].text.split('\n').find((l) => l.startsWith(BASE))!);
  const rows = await db.select().from(verification);
  expect(rows).toHaveLength(1);
  expect(rows[0].identifier).not.toContain(token);
  expect(rows[0].identifier.startsWith('reset-password:')).toBe(false);
});

it('reenviar borra el enlace anterior (también con hash)', async () => {
  await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
  const sender = createInviteSender({ db, auth, send });
  await sender('gaby@correo.mx');
  await sender('gaby@correo.mx');
  expect(await db.select().from(verification)).toHaveLength(1);
});
```

- [ ] **Step 5: Límite de intentos en la base**

Agregar a `tests/auth.test.ts` (con `import { rateLimit } from '@/db/schema';`):

```ts
const tryLogin = (ip: string) =>
  auth.handler(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': ip },
      body: JSON.stringify({ email: 'gaby@correo.mx', password: 'mal-mal-mal' }),
    }),
  );

it('el límite de intentos se guarda en la base y es por IP', async () => {
  for (let i = 0; i < 5; i++) await tryLogin('203.0.113.9');
  const rows = await db.select().from(rateLimit);
  expect(rows.some((r) => r.key.startsWith('203.0.113.9|'))).toBe(true);
  expect((await tryLogin('203.0.113.9')).status).toBe(429);
  expect((await tryLogin('203.0.113.10')).status).not.toBe(429);
});
```

Better Auth apaga el límite fuera de producción si `rateLimit.enabled` no se pone. Hoy ya se pone `enabled: true`; si aun así no corre en `NODE_ENV=test`, agregar a `createAuth` un segundo parámetro opcional `overrides?: { rateLimit?: boolean }` y usarlo en esta prueba. Anotar el desvío.

- [ ] **Step 6: Correr todo**

`pnpm exec vitest run tests/client-ip.test.ts tests/auth.test.ts tests/invite.test.ts tests/accounts.test.ts`. Expected: PASS. `pnpm test`. Expected: verde.

- [ ] **Step 7: Commit**

```bash
git add src/lib/client-ip.ts src/lib/auth.ts src/lib/reset-tokens.ts src/lib/invite.ts tests
git commit -m "Inicio de sesión: IP de X-Real-IP, límite de intentos en la base y enlaces con hash"
```

## Task 4: Cabeceras de seguridad, límite de subidas y poda en bloque

**Files:**
- Create: `src/lib/security-headers.ts`, `src/lib/photos/upload-limit.ts`, `tests/security-headers.test.ts`, `tests/upload-limit.test.ts`
- Modify: `next.config.ts`, `src/app/api/fotos/route.ts`, `src/lib/rate-limit.ts`, `src/lib/photos/limits.ts`, `tests/rate-limit.test.ts`

- [ ] **Step 1: Pruebas que fallan**

`tests/security-headers.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { securityHeaders } from '@/lib/security-headers';

const get = (h: { key: string; value: string }[], k: string) => h.find((x) => x.key === k)?.value;

describe('cabeceras de seguridad', () => {
  it('producción: CSP sin eval, con las fotos de R2', () => {
    const h = securityHeaders({ NODE_ENV: 'production', R2_PUBLIC_URL: 'https://fotos.lumapilates.mx/' });
    const csp = get(h, 'Content-Security-Policy')!;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data: blob: https://fotos.lumapilates.mx");
    expect(csp).not.toContain('unsafe-eval');
    expect(get(h, 'X-Frame-Options')).toBe('DENY');
    expect(get(h, 'X-Content-Type-Options')).toBe('nosniff');
    expect(get(h, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });
  it('desarrollo: permite eval (lo usa next dev)', () => {
    expect(get(securityHeaders({ NODE_ENV: 'development' }), 'Content-Security-Policy')).toContain("'unsafe-eval'");
  });
});
```

En `tests/rate-limit.test.ts`, agregar:

```ts
it('al pasar el tope quita en bloque las más viejas', () => {
  const allow = createRateLimiter(2, 1_000_000);
  for (let i = 0; i < 5000; i++) allow(`k-${i}`, i);
  allow('nueva', 6000);
  expect(allow.size()).toBeLessThanOrEqual(4001);
  expect(allow('nueva', 6001)).toBe(true);
});
```

`tests/upload-limit.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { UPLOADS_PER_HOUR, uploadAllowed } from '@/lib/photos/upload-limit';

describe('límite de subidas', () => {
  it('30 por persona por hora', () => {
    expect(UPLOADS_PER_HOUR).toBe(30);
    const t0 = 1_000_000;
    for (let i = 0; i < 30; i++) expect(uploadAllowed('ana', t0 + i)).toBe(true);
    expect(uploadAllowed('ana', t0 + 31)).toBe(false);
    expect(uploadAllowed('beto', t0 + 31)).toBe(true);
    expect(uploadAllowed('ana', t0 + 60 * 60_000 + 1)).toBe(true);
  });
});
```

Run las tres. Expected: FAIL.

- [ ] **Step 2: Cabeceras**

`src/lib/security-headers.ts`:

```ts
/**
 * Cabeceras para todas las rutas. CSP básica, sin nonces, porque Next mete scripts en línea.
 * `img-src` incluye R2_PUBLIC_URL (las fotos) y blob: (la vista previa al recortar una foto).
 */
export function securityHeaders(env: Record<string, string | undefined> = process.env) {
  const fotos = env.R2_PUBLIC_URL ? ` ${env.R2_PUBLIC_URL.replace(/\/$/, '')}` : '';
  const dev = env.NODE_ENV !== 'production';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${fotos}`,
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ];
}
```

En `next.config.ts` (`import { securityHeaders } from './src/lib/security-headers';`), `headers()` devuelve primero `{ source: '/:path*', headers: securityHeaders() }` y después la regla de `/poner-contrasena`, que ya existe (su `Referrer-Policy: no-referrer` gana por ir después). `R2_PUBLIC_URL` debe existir al construir; queda en el README (Task 22).

- [ ] **Step 3: Poda en bloque**

`src/lib/rate-limit.ts`:

```ts
/**
 * Límite de consultas en memoria, por llave (la IP o la persona). Se reinicia en cada despliegue y
 * alcanza con una sola instancia. Al llegar a MAX_KEYS se quitan las vencidas y, si no basta, las más
 * viejas hasta quedar en KEEP_KEYS, de un solo golpe: así no se ordena la tabla en cada llave nueva.
 */
const MAX_KEYS = 5000;
const KEEP_KEYS = 4000;

type Hit = { n: number; reset: number };

function prune(hits: Map<string, Hit>, now: number) {
  for (const [k, h] of hits) if (h.reset <= now) hits.delete(k);
  // Map guarda el orden de entrada: las primeras son las más viejas.
  let extra = hits.size - KEEP_KEYS;
  for (const k of hits.keys()) {
    if (extra-- <= 0) break;
    hits.delete(k);
  }
}

export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, Hit>();
  const allow = (key: string, now = Date.now()) => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      if (hits.size >= MAX_KEYS) prune(hits, now);
      // Se borra y se vuelve a poner para que quede al final (la más nueva).
      hits.delete(key);
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
  return Object.assign(allow, { size: () => hits.size });
}
```

La prueba vieja "una IP real no pierde su conteo cuando llegan muchas IPs nuevas" deja de valer tal cual: con poda por antigüedad, una llave vieja sí puede salir bajo un ataque de 6000 IPs nuevas. Cambiarla para que diga lo que ahora se promete: una llave que se usó **después** de la avalancha conserva su conteo. Anotar el cambio en el commit.

- [ ] **Step 4: Límite de subidas**

`src/lib/photos/upload-limit.ts` (solo servidor):

```ts
import { createRateLimiter } from '@/lib/rate-limit';

export const UPLOADS_PER_HOUR = 30;
const uploads = createRateLimiter(UPLOADS_PER_HOUR, 60 * 60_000);
/** Por persona, no por IP: varias personas del estudio comparten el mismo internet. */
export const uploadAllowed = (memberId: string, now = Date.now()) => uploads(memberId, now);
```

En `src/lib/photos/limits.ts`: `export const TOO_MANY_UPLOADS = 'Subiste muchas fotos seguidas. Espera un rato y vuelve a intentar.';`.

En `src/app/api/fotos/route.ts`, justo después de `member = assertWritable(session)` (fuera del try):

```ts
  if (!uploadAllowed(member.id)) return reply({ ok: false, message: TOO_MANY_UPLOADS }, 429);
```

Revisar que `src/components/photo-picker.tsx` muestre el `message` de un 429 como cualquier otro error.

- [ ] **Step 5: Correr**

`pnpm exec vitest run tests/security-headers.test.ts tests/rate-limit.test.ts tests/upload-limit.test.ts tests/photos.test.ts`. Expected: PASS. `pnpm build`. Expected: compila.

- [ ] **Step 6: Commit**

```bash
git add next.config.ts src tests
git commit -m "Cabeceras de seguridad, 30 fotos por hora por persona y poda en bloque del límite en memoria"
```

## Task 5: La puerta pública y la ruta de estado

**Files:**
- Create: `src/lib/http.ts`, `tests/publicacion-route.test.ts`
- Modify: `src/app/api/public/site/route.ts`, `src/app/api/publicacion/route.ts`, `src/lib/publish/public.ts`, cada archivo con su propio `NO_STORE`
- Test: `tests/publish-public.test.ts`, `tests/publish-route.test.ts`

- [ ] **Step 1: Un solo `NO_STORE`**

`src/lib/http.ts`:

```ts
/** Respuestas que no se guardan en caché (datos de la persona o del momento). */
export const NO_STORE = { 'Cache-Control': 'no-store' } as const;
/** La puerta pública: se puede guardar, pero siempre se revisa con el servidor. */
export const NO_CACHE = { 'Cache-Control': 'no-cache' } as const;
```

Cambiar cada `const NO_STORE` de `src` (`grep -rn "const NO_STORE" src`) por el import de `@/lib/http`.

- [ ] **Step 2: Pruebas que fallan**

En `tests/publish-public.test.ts` (con `db` y `storage` como ya los arma el archivo):

```ts
import { PRIVATE_SETTING_KEYS, PUBLIC_SETTING_KEYS } from '@/lib/publish/public';
import { SETTING_KEYS } from '@/lib/settings/schemas';

it('la puerta solo entrega la lista permitida de datos del estudio', async () => {
  const site = await publicSiteFor(db, storage, 'http://x', null);
  expect(Object.keys(site!.estudio).sort()).toEqual([...PUBLIC_SETTING_KEYS].sort());
});

it('cada grupo de ajustes está en una de las dos listas', () => {
  // Al agregar un grupo nuevo, esta prueba falla hasta decidir si es público. Así nada privado sale por olvido.
  expect([...PUBLIC_SETTING_KEYS, ...PRIVATE_SETTING_KEYS].sort()).toEqual([...SETTING_KEYS].sort());
});
```

En `tests/publish-route.test.ts`, siguiendo el patrón de mocks que ya usa:

```ts
it('el límite toma la IP de X-Real-IP', async () => {
  const call = (ip: string) => GET(new Request('http://x/api/public/site', { headers: { 'x-real-ip': ip } }));
  for (let i = 0; i < 60; i++) await call('203.0.113.1');
  expect((await call('203.0.113.1')).status).toBe(429);
  expect((await call('203.0.113.2')).status).not.toBe(429);
});

it('sin número responde no-cache', async () => {
  const res = await GET(new Request('http://x/api/public/site', { headers: { 'x-real-ip': '203.0.113.3' } }));
  expect(res.headers.get('cache-control')).toBe('no-cache');
});
```

`tests/publicacion-route.test.ts`: con `vi.mock('@/lib/session', …)` que devuelve una persona, `vi.mock('@/lib/publish/service', …)` cuyo `getPublishView` lanza, y `refreshPublication` que no hace nada:

```ts
it('si algo falla, responde 500 con no-store y un mensaje simple', async () => {
  const res = await GET();
  expect(res.status).toBe(500);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(await res.json()).toEqual({ error: 'No se pudo revisar tu página. Intenta de nuevo.' });
});
```

Run. Expected: FAIL.

- [ ] **Step 3: Lista explícita**

En `src/lib/publish/public.ts`:

```ts
import type { SettingKey } from '@/lib/settings/schemas';

/** Lo que sí sale en la web. Todo grupo de ajustes va en una de las dos listas (lo exige una prueba). */
export const PUBLIC_SETTING_KEYS = ['contacto', 'direccion', 'horario', 'redes', 'reservas'] as const satisfies readonly SettingKey[];
export const PRIVATE_SETTING_KEYS = [] as const satisfies readonly SettingKey[];
type PublicKey = (typeof PUBLIC_SETTING_KEYS)[number];
```

En `PublicSite`: `estudio: Pick<SiteSnapshot['estudio'], PublicKey>;`. En `publicSiteFor`:

```ts
    estudio: Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, s.estudio[k]])) as PublicSite['estudio'],
```

- [ ] **Step 4: Rutas**

`src/app/api/public/site/route.ts`: `const ip = clientIp(request);` (`import { clientIp } from '@/lib/client-ip';`); quitar el comentario "se revisa en 1D"; envolver lo que sigue a la revisión del número:

```ts
  try {
    const origin = process.env.BETTER_AUTH_URL || url.origin;
    const site = await publicSiteFor(db, getPhotoStorage(), origin, raw === null ? null : Number(raw));
    if (!site) return Response.json({ error: 'No hay publicación' }, { status: 404, headers: NO_STORE });
    return Response.json(site, { headers: raw === null ? NO_CACHE : NO_STORE });
  } catch (err) {
    console.error('[puerta] no se pudo armar la copia pública', err);
    return Response.json({ error: 'No se pudo leer la página' }, { status: 500, headers: NO_STORE });
  }
```

`src/app/api/publicacion/route.ts`:

```ts
export async function GET() {
  const member = await getCurrentMember();
  if (!member) return Response.json({ error: 'Sin sesión' }, { status: 401, headers: NO_STORE });
  try {
    await refreshPublication(db, getPublisher());
    return Response.json(await getPublishView(db, member, getPhotoStorage()), { headers: NO_STORE });
  } catch (err) {
    console.error('[publicar] no se pudo armar el estado de la página', err);
    return Response.json({ error: 'No se pudo revisar tu página. Intenta de nuevo.' }, { status: 500, headers: NO_STORE });
  }
}
```

Revisar que `publish-provider.tsx` trate un 500 como una falla de red (se queda la vista anterior y se vuelve a intentar); si no, ajustarlo.

- [ ] **Step 5: Correr**

`pnpm exec vitest run tests/publish-public.test.ts tests/publish-route.test.ts tests/publicacion-route.test.ts tests/write-guard.test.ts`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "Puerta pública: IP real, no-cache y lista explícita; estado de publicar con try/catch"
```

## Task 6: Base de datos: orden al agregar, arranque atómico y siembra repetible

**Files:**
- Modify: `src/lib/team/service.ts` (`createTeamMember`), `src/lib/publish/startup.ts`
- Test: `tests/publish-startup.test.ts`, `tests/seed.test.ts`

- [ ] **Step 1: Pruebas que fallan**

En `tests/publish-startup.test.ts` (con `makeMember` de `./helpers/db` y `publication` de `@/db/schema`):

```ts
it('el refresh sigue funcionando si la primera publicación de la dueña falló', async () => {
  await ensureStartupPublication(db);
  const owner = await makeMember(db);
  await db.insert(publication).values({ status: 'fallo', snapshot: {}, requestedBy: owner.id, finishedAt: new Date() });
  expect(await refreshStartupPublication(db)).toBe(true);
});

it('el refresh no toca nada si ya hay una publicación lista de una persona', async () => {
  await ensureStartupPublication(db);
  const owner = await makeMember(db);
  await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: owner.id, finishedAt: new Date() });
  expect(await refreshStartupPublication(db)).toBe(false);
});
```

En `tests/seed.test.ts`:

```ts
it('db:seed se puede correr muchas veces seguidas sin fallar ni duplicar', async () => {
  for (let i = 0; i < 3; i++) {
    await syncCatalog(db);
    await seedContent(db);
  }
  expect(await db.select().from(publication)).toHaveLength(1);
  expect((await db.select().from(teamMember)).length).toBe(SEED_TEAM.length);
});
```

Run. Expected: la primera prueba de startup FALLA (hoy exige "única publicación").

- [ ] **Step 2: Arranque bajo candado**

`src/lib/publish/startup.ts`:

```ts
import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { buildPublicSite } from './site';

/** Dos `db:seed` a la vez (dos despliegues seguidos) no deben crear dos publicaciones de arranque. */
async function lockStartup(db: DbOrTx) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('luma:publicacion.arranque'))`);
}

/**
 * Si todavía no hay ninguna publicación, crea la de arranque (lista, del sistema) con lo que hay guardado.
 * Lo sembrado es lo que hoy muestra la web, así que no cuenta como cambio.
 */
export async function ensureStartupPublication(db: DbOrTx): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockStartup(tx);
    const [any] = await tx.select({ numero: publication.numero }).from(publication).limit(1);
    if (any) return false;
    await tx.insert(publication).values({ status: 'lista', snapshot: await buildPublicSite(tx), finishedAt: new Date() });
    return true;
  });
}

/**
 * Mientras ninguna persona haya publicado con éxito, pone al día la publicación de arranque con lo guardado.
 * La usan el script que trae las fotos de la web y la preparación de las pruebas en navegador. Una publicación
 * de la dueña que falló no cuenta: la página sigue mostrando la de arranque.
 */
export async function refreshStartupPublication(db: DbOrTx): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockStartup(tx);
    const [byPerson] = await tx
      .select({ numero: publication.numero })
      .from(publication)
      .where(and(eq(publication.status, 'lista'), isNotNull(publication.requestedBy)))
      .limit(1);
    if (byPerson) return false;
    const [startup] = await tx
      .select({ numero: publication.numero })
      .from(publication)
      .where(and(eq(publication.status, 'lista'), isNull(publication.requestedBy)))
      .orderBy(asc(publication.numero))
      .limit(1);
    if (!startup) return false;
    await tx.update(publication).set({ snapshot: await buildPublicSite(tx) }).where(eq(publication.numero, startup.numero));
    return true;
  });
}
```

`seed.ts` ya llama a `ensureStartupPublication(tx)` dentro de su transacción: `tx.transaction` se vuelve un savepoint y funciona igual.

- [ ] **Step 3: Orden al agregar a alguien**

En `createTeamMember` (`src/lib/team/service.ts`), al empezar la transacción y antes de leer `max(sortOrder)`:

```ts
    // Dos altas al mismo tiempo leerían el mismo máximo: el candado las pone en fila.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:equipo.orden'))`);
```

(`import { sql } from 'drizzle-orm';`). La prueba con dos conexiones de verdad va en la Task 17.

- [ ] **Step 4: Correr**

`pnpm exec vitest run tests/publish-startup.test.ts tests/seed.test.ts tests/team.test.ts tests/import-photos.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib tests
git commit -m "Arranque de la publicación bajo candado, refresh mientras ninguna persona haya publicado y orden del equipo sin choques"
```

## Task 7: Publicar con GitHub: número de corrida, plazo justo y vencimiento del token

**Files:**
- Modify: `src/lib/publish/providers.ts`, `src/lib/publish/service.ts` (`startPublication`, `refreshPublication`)
- Create: `src/lib/db-time.ts`
- Test: `tests/publish-providers.test.ts`, `tests/publish-service.test.ts`

Contexto: hoy la corrida se busca por el nombre "Publicación N" (puede chocar con otra base que dispare al mismo repo o tras restaurar), un aviso cortado por tiempo se marca como falla aunque GitHub lo haya aceptado, y los 15 minutos cuentan también el tiempo en la fila.

- [ ] **Step 1: Pruebas del proveedor que fallan**

En `tests/publish-providers.test.ts`, cambiar la primera prueba: el cuerpo ahora es `JSON.stringify({ ref: 'main', inputs: { publicacion: '12' }, return_run_details: true })`, y `dispatch` devuelve `{ runId: null }` con un 204. Agregar:

```ts
it('si GitHub devuelve el número de corrida, lo entrega', async () => {
  const f = vi.fn(async () => json({ workflow_run_id: 555, run_url: 'u', html_url: 'h' }));
  expect(await githubPublisher(cfg, f).dispatch(12)).toEqual({ runId: '555' });
});

it('si GitHub no conoce return_run_details (422), repite sin él', async () => {
  const f = vi
    .fn()
    .mockResolvedValueOnce(new Response('{"message":"Invalid request. return_run_details is not a permitted key."}', { status: 422 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect(await githubPublisher(cfg, f).dispatch(12)).toEqual({ runId: null });
  expect(JSON.parse((f.mock.calls[1] as [string, { body: string }])[1].body)).toEqual({ ref: 'main', inputs: { publicacion: '12' } });
});

it('un aviso cortado por tiempo es "incierto", no una falla', async () => {
  const f = vi.fn(async () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  });
  await expect(githubPublisher(cfg, f as unknown as typeof fetch).dispatch(12)).rejects.toBeInstanceOf(DispatchUncertainError);
});

it('dice cuándo empezó a trabajar la corrida', async () => {
  const f = async () => json({ workflow_runs: [run({ status: 'in_progress', conclusion: null, run_started_at: '2026-11-18T10:03:00Z' })] });
  expect(await githubPublisher(cfg, f).check(ref)).toEqual({ state: 'running', runId: '99', startedRunningAt: new Date('2026-11-18T10:03:00Z') });
  const queued = async () => json({ workflow_runs: [run({ status: 'queued', conclusion: null, run_started_at: '2026-11-18T10:00:01Z' })] });
  // En la fila todavía no cuenta: GitHub llena run_started_at aunque no haya empezado.
  expect(await githubPublisher(cfg, queued).check(ref)).toEqual({ state: 'running', runId: '99' });
});

it('lee de cada respuesta cuándo vence el token', async () => {
  const seen: Date[] = [];
  const f = async () => new Response(null, { status: 204, headers: { 'github-authentication-token-expiration': '2027-11-18 12:00:00 UTC' } });
  await githubPublisher({ ...cfg, onTokenExpiration: (d) => seen.push(d) }, f).dispatch(12);
  expect(seen).toEqual([new Date('2027-11-18T12:00:00Z')]);
});

it('tokenExpiration pregunta a GitHub sin disparar nada', async () => {
  const f = vi.fn(async () => json({ id: 1 }, 200));
  const p = githubPublisher(cfg, async (...a: Parameters<typeof fetch>) => {
    await f(...a);
    return new Response('{}', { status: 200, headers: { 'github-authentication-token-expiration': '2027-01-02 03:04:05 UTC' } });
  });
  expect(await p.tokenExpiration()).toEqual(new Date('2027-01-02T03:04:05Z'));
  expect(String(f.mock.calls[0][0])).toBe('https://api.github.com/repos/estudio/luma-web/actions/workflows/pages-deploy.yml');
});

it('un token vencido o sin permiso se dice claro en el detalle', async () => {
  const f = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
  await expect(githubPublisher(cfg, f).dispatch(12)).rejects.toThrow('token vencido o sin permiso');
});

it('GITHUB_REPO debe ser dueño/repo', () => {
  expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'luma-web' })).toThrow('GITHUB_REPO');
  expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'https://github.com/a/b' })).toThrow('GITHUB_REPO');
  expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'omarchii/luma-web' })).not.toThrow();
});

it('el simulador en "espera" nunca termina', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sim-'));
  const file = path.join(dir, 'modo');
  writeFileSync(file, 'espera');
  const p = simulatedPublisher({ seconds: 0, file });
  expect(await p.check({ numero: 1, startedAt: new Date(0), runId: null }, new Date(10 ** 12))).toMatchObject({ state: 'running' });
});
```

Run: `pnpm exec vitest run tests/publish-providers.test.ts`. Expected: FAIL.

- [ ] **Step 2: Proveedor**

En `src/lib/publish/providers.ts`:

```ts
export type RunCheck =
  | { state: 'running'; runId?: string; startedRunningAt?: Date }
  | { state: 'done'; ok: boolean; runId?: string; detail: string }
  | { state: 'not_found' };

/** GitHub pudo haber aceptado el aviso, pero la respuesta no llegó a tiempo: se busca la corrida por nombre. */
export class DispatchUncertainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DispatchUncertainError';
  }
}

export interface Publisher {
  /** `runId` si GitHub lo devolvió al aceptar el aviso. */
  dispatch(numero: number): Promise<{ runId: string | null }>;
  check(run: RunRef, now?: Date): Promise<RunCheck>;
  /** Cuándo vence el token (null si no aplica o GitHub no lo dice). */
  tokenExpiration(): Promise<Date | null>;
}

/** "dueño/repo": letras, números, guion, punto y guion bajo, como los acepta GitHub. */
export const REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

type GithubRun = { id: number; display_title: string; status: string; conclusion: string | null; html_url: string; run_started_at?: string | null };

function fromRun(run: GithubRun): RunCheck {
  const runId = String(run.id);
  if (run.status === 'in_progress' && run.run_started_at) return { state: 'running', runId, startedRunningAt: new Date(run.run_started_at) };
  if (run.status !== 'completed') return { state: 'running', runId };
  return { state: 'done', ok: run.conclusion === 'success', runId, detail: `La corrida ${run.html_url} terminó con "${run.conclusion}"` };
}

/** "2027-11-18 12:00:00 UTC" → Date. */
function parseExpiration(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v.replace(' UTC', 'Z').replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}

const isTimeout = (err: unknown) => err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');

export function githubPublisher(
  cfg: { token: string; repo: string; workflow: string; branch: string; onTokenExpiration?: (d: Date) => void },
  fetchImpl: typeof fetch = fetch,
): Publisher {
  const api = `https://api.github.com/repos/${cfg.repo}/actions`;
  const workflow = `${api}/workflows/${encodeURIComponent(cfg.workflow)}`;
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const call = async (url: string, init: RequestInit = {}) => {
    const res = await fetchImpl(url, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const exp = parseExpiration(res.headers.get('github-authentication-token-expiration'));
    if (exp) cfg.onTokenExpiration?.(exp);
    return res;
  };
  const fail = async (res: Response, what: string) => {
    const hint = res.status === 401 || res.status === 403 ? ' (token vencido o sin permiso)' : '';
    return new Error(`GitHub respondió ${res.status}${hint} ${what}: ${await errorBody(res)}`);
  };
  async function get<T>(url: string): Promise<T> {
    const res = await call(url);
    if (!res.ok) throw await fail(res, `en ${url}`);
    return (await res.json()) as T;
  }
  return {
    async dispatch(numero) {
      const body = { ref: cfg.branch, inputs: { publicacion: String(numero) } };
      const send = (b: object) => call(`${workflow}/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      let res: Response;
      try {
        // return_run_details hace que GitHub devuelva el número de corrida (200) en vez de 204.
        res = await send({ ...body, return_run_details: true });
        if (res.status === 422) res = await send(body);
      } catch (err) {
        if (isTimeout(err)) throw new DispatchUncertainError(`GitHub no contestó a tiempo al pedir la publicación ${numero}`);
        throw err;
      }
      if (!res.ok) throw await fail(res, `al pedir la publicación ${numero}`);
      if (res.status === 200) {
        const data = (await res.json().catch(() => ({}))) as { workflow_run_id?: number };
        return { runId: data.workflow_run_id ? String(data.workflow_run_id) : null };
      }
      return { runId: null };
    },
    async check(run) {
      if (run.runId) return fromRun(await get<GithubRun>(`${api}/runs/${run.runId}`));
      const since = new Date(run.startedAt.getTime() - 2 * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const q = new URLSearchParams({ event: 'workflow_dispatch', created: `>=${since}`, per_page: '30' });
      const data = await get<{ workflow_runs: GithubRun[] }>(`${workflow}/runs?${q}`);
      const found = data.workflow_runs.find((r) => r.display_title === runName(run.numero));
      return found ? fromRun(found) : { state: 'not_found' };
    },
    async tokenExpiration() {
      const res = await call(workflow);
      if (!res.ok) throw await fail(res, 'al revisar el token');
      return parseExpiration(res.headers.get('github-authentication-token-expiration'));
    },
  };
}
```

Simulador: `dispatch` devuelve `{ runId: null }`; `check` devuelve `{ state: 'running', runId }` mientras el archivo diga `espera`; `tokenExpiration` devuelve `null`. Actualizar su comentario con el modo `espera`.

`publisherFromEnv`: con `github`, si `!REPO_PATTERN.test(GITHUB_REPO)` lanza `GITHUB_REPO debe ser "dueño/repo" (por ejemplo omarchii/luma-web) y llegó "${GITHUB_REPO}"`. Pasar `onTokenExpiration` que guarda la fecha (ver Step 4).

- [ ] **Step 3: Reloj de Postgres**

`src/lib/db-time.ts`:

```ts
import { sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';

/** La hora de Postgres. Plazos y marcas usan solo este reloj, no el del servidor de la app. */
export async function dbNow(db: DbOrTx): Promise<Date> {
  const r = await db.execute(sql`select now() as now`);
  return new Date((r.rows[0] as { now: string | Date }).now);
}
```

- [ ] **Step 4: Servicio**

En `src/lib/publish/service.ts`:

```ts
export const RUN_TIMEOUT_MS = 15 * 60_000;
/** Tope total desde el aviso, aunque la corrida se quede en la fila (por ejemplo detrás de un push largo). */
export const TOTAL_TIMEOUT_MS = 30 * 60_000;
```

`startPublication(db, actor, publisher, now?)`: `const at = now ?? (await dbNow(db));` y usar `at` donde hoy usa `now`. El aviso:

```ts
  try {
    const { runId } = await publisher.dispatch(numero);
    if (runId) await db.update(publication).set({ runId }).where(eq(publication.numero, numero));
  } catch (err) {
    if (err instanceof DispatchUncertainError) {
      // GitHub pudo haberlo aceptado: la publicación sigue "publicando" y la búsqueda por nombre decide.
      console.warn(`[publicar] ${err.message}; se buscará la corrida por nombre`);
      return { numero };
    }
    // …lo que ya hace hoy (finishPublication con fallo y PUBLISH_FAILED).
  }
```

`refreshPublication(db, publisher, now?)`: `const at = now ?? (await dbNow(db));`. Después de preguntar:

```ts
  if (result.state === 'running' && result.startedRunningAt && !run.runStartedAt) {
    await db.update(publication).set({ runStartedAt: result.startedRunningAt }).where(eq(publication.numero, run.numero));
  }
  if (result.state === 'done') return finishPublication(db, run.numero, result.ok, result.detail);
  const runningSince = run.runStartedAt ?? (result.state === 'running' ? result.startedRunningAt : undefined);
  if (runningSince && at.getTime() - runningSince.getTime() > RUN_TIMEOUT_MS) {
    return finishPublication(db, run.numero, false, `La corrida no terminó en 15 minutos (${result.state})`);
  }
  if (at.getTime() - run.startedAt.getTime() > TOTAL_TIMEOUT_MS) {
    return finishPublication(db, run.numero, false, `Sin terminar 30 minutos después del aviso (${result.state})`);
  }
```

`finishPublication` usa `finishedAt: sql\`now()\`` en vez de `new Date()`.

Vencimiento del token: en `publisherFromEnv`, `onTokenExpiration: (d) => void recordTokenExpiration(d)`, con

```ts
/** Guarda cuándo vence el token (lo lee el aviso diario, Task 18). Si falla, solo se anota. */
async function recordTokenExpiration(d: Date) {
  try {
    const { db } = await import('@/db');
    const { writeState } = await import('@/lib/system-state');
    await writeState(db, 'github.token_vence', d.toISOString());
  } catch (err) {
    console.error('[publicar] no se pudo guardar el vencimiento del token', err);
  }
}
```

(import dinámico: `providers.ts` no debe cargar la base al importarse en pruebas).

- [ ] **Step 5: Pruebas del servicio**

En `tests/publish-service.test.ts`, el publicador falso (`f.publisher`) ahora devuelve `{ runId: null }` en `dispatch` y tiene `tokenExpiration: async () => null`. Agregar:

```ts
it('guarda el número de corrida si GitHub lo devuelve', async () => {
  const f = fakePublisher({ dispatchRunId: '777' });
  const { numero } = await startPublication(db, duena, f.publisher);
  const [row] = await db.select().from(publication).where(eq(publication.numero, numero));
  expect(row.runId).toBe('777');
});

it('un aviso incierto deja la publicación en curso', async () => {
  const f = fakePublisher({ dispatchError: new DispatchUncertainError('x') });
  const { numero } = await startPublication(db, duena, f.publisher);
  const [row] = await db.select().from(publication).where(eq(publication.numero, numero));
  expect(row.status).toBe('publicando');
});

it('los 15 minutos cuentan desde que la corrida empieza, no desde la fila', async () => {
  const f = fakePublisher();
  const { numero } = await startPublication(db, duena, f.publisher);
  const [row] = await db.select().from(publication).where(eq(publication.numero, numero));
  const t0 = row.startedAt.getTime();
  // 20 minutos en la fila: sigue en curso.
  f.next({ state: 'running', runId: '1' });
  await refreshPublication(db, f.publisher, new Date(t0 + 20 * 60_000));
  expect((await db.select().from(publication).where(eq(publication.numero, numero)))[0].status).toBe('publicando');
  // Empieza a los 20 y a los 36 pasan 16 de trabajo: falla.
  f.next({ state: 'running', runId: '1', startedRunningAt: new Date(t0 + 20 * 60_000) });
  await refreshPublication(db, f.publisher, new Date(t0 + 20 * 60_000 + CHECK_EVERY_MS + 1));
  f.next({ state: 'running', runId: '1' });
  await refreshPublication(db, f.publisher, new Date(t0 + 36 * 60_000));
  expect((await db.select().from(publication).where(eq(publication.numero, numero)))[0].status).toBe('fallo');
});

it('a los 30 minutos del aviso falla aunque siga en la fila', async () => {
  const f = fakePublisher();
  const { numero } = await startPublication(db, duena, f.publisher);
  const [row] = await db.select().from(publication).where(eq(publication.numero, numero));
  f.next({ state: 'running', runId: '1' });
  await refreshPublication(db, f.publisher, new Date(row.startedAt.getTime() + 31 * 60_000));
  expect((await db.select().from(publication).where(eq(publication.numero, numero)))[0].status).toBe('fallo');
});
```

Adaptar `fakePublisher` (o como se llame el ayudante del archivo) para aceptar `dispatchRunId`, `dispatchError` y `next(result)`. Revisar las pruebas que ya usan `RUN_TIMEOUT_MS` desde `startedAt`: ahora necesitan `startedRunningAt` o pasar `TOTAL_TIMEOUT_MS`; ajustarlas a la regla nueva.

- [ ] **Step 6: Correr**

`pnpm exec vitest run tests/publish-providers.test.ts tests/publish-service.test.ts tests/publish-follow.test.ts tests/publish-route.test.ts`. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib tests
git commit -m "Publicar: número de corrida de GitHub, aviso incierto, plazo desde que empieza la corrida, reloj de Postgres y vencimiento del token"
```

## Task 8: Qué cambió y quién: comparación, huellas y vista

**Files:**
- Modify: `src/lib/audit.ts`, `src/lib/settings/service.ts`, `src/lib/team/service.ts`, `src/lib/team/requests.ts`, `src/lib/gallery/service.ts`, `src/lib/publish/diff.ts`, `src/lib/publish/service.ts`, `src/lib/publish/messages.ts`, `src/lib/publish/revert.ts` (solo el enum), los componentes que arman "publicada <cuándo>, por <quién>"
- Test: `tests/publish-diff.test.ts`, `tests/publish-service.test.ts`, `tests/requests.test.ts`

- [ ] **Step 1: La bitácora guarda qué campos cambió**

`src/lib/audit.ts`: `AuditEntry` gana `fields?: string[]` y `logAudit` lo guarda en `fields` (o `null`). Llenarlo donde se edita algo que sale en la página:
- `saveSetting`: `fields: Object.keys(SETTING_FIELD_LABELS[key]).filter(<los que cambiaron>)`. Hacer que `changedLabels` devuelva también las claves (`{ keys, labels }`).
- `updateTeamMember`: `fields: changed.map((k) => (k === 'photoId' ? 'photo' : k))`.
- `setTeamMemberVisible`: `fields: ['visible']`. `reorderTeam`: `fields: ['order']`.
- `saveGallerySlot`: `fields` con `photo` y/o `alt`.
- `approveProfileChange` (con cambios): las claves de `changed` (`photoId` → `photo`).

- [ ] **Step 2: Pruebas que fallan**

En `tests/publish-diff.test.ts`:

```ts
it('la huella de "Ahora saldrá X" cubre toda la ficha, no solo la foto', () => {
  const nueva = { id: 'n1', name: 'Ana', role: 'Instructora', certification: '', bio: 'a', kind: 'instructora' as const, photo: null };
  const a = diffSite(base, { ...base, equipo: [...base.equipo, nueva] }).find((c) => c.target.kind === 'visible')!;
  const b = diffSite(base, { ...base, equipo: [...base.equipo, { ...nueva, bio: 'b' }] }).find((c) => c.target.kind === 'visible')!;
  expect(a.fingerprint).not.toBe(b.fingerprint);
});

it('la huella del orden usa ids: dos fichas con el mismo nombre sí detectan el cambio', () => {
  const twins = { ...base, equipo: [{ ...base.equipo[0], id: 'a', name: 'Vero' }, { ...base.equipo[0], id: 'b', name: 'Vero' }] };
  const swapped = { ...twins, equipo: [...twins.equipo].reverse() };
  const order = diffSite(twins, swapped).find((c) => c.target.kind === 'order')!;
  expect(order.fingerprint).toBe(JSON.stringify(['b', 'a']));
});

it('un ajuste que no es texto ni horario no sale como JSON en pantalla', () => {
  const side = settingSideForTest('reservas', { url: 'x' });
  expect(side).toEqual({ type: 'text', text: 'Sin dato' });
});
```

(`base` es la copia de ejemplo que ya usa el archivo; exportar `settingSide` como `settingSideForTest` solo si el archivo no tiene otra forma de probarlo.) Reglas para `settingSide`: string → ese texto; horario → lista de renglones; booleano → "Sí" o "No"; número → su texto; cualquier otra cosa → "Sin dato" y se anota en el registro (`console.warn`).

En `tests/publish-service.test.ts`:

```ts
it('quién y cuándo es por campo: cambiar el WhatsApp no se atribuye a quien cambió el teléfono', async () => {
  const otra = await makeMember(db, { name: 'Valeria' });
  await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 000 0000' }, { expectedVersion: v1 });
  await saveSetting(db, otra, 'contacto', { ...contacto, telefono: '998 000 0000', whatsapp: '529980000001' }, { expectedVersion: v1 + 1 });
  const view = await getPublishView(db, duena, storage);
  expect(view.changes.find((c) => c.id === 'estudio:contacto.telefono')!.who).toBe(duena.name);
  expect(view.changes.find((c) => c.id === 'estudio:contacto.whatsapp')!.who).toBe('Valeria');
});

it('quién y cuándo aparece aunque la edición haya empezado justo antes de la publicación anterior', async () => {
  // La entrada de la bitácora tiene fecha 1 minuto antes del inicio de la última publicación lista.
  await db.insert(auditLog).values({ actorId: duena.id, action: 'estudio.guardar', entity: 'estudio', entityId: 'contacto', fields: ['telefono'], summary: 'x', createdAt: new Date(done.startedAt.getTime() - 60_000) });
  // …y el teléfono guardado es distinto del publicado.
  const view = await getPublishView(db, duena, storage);
  expect(view.changes.find((c) => c.id === 'estudio:contacto.telefono')!.who).toBe(duena.name);
});

it('una solicitud aprobada cuenta como cambio sin publicar (approvedUnpublished)', async () => {
  // Coach propone bio, dueña aprueba: el cambio sale en la vista y no en la puerta hasta publicar.
});

it('la copia incluye las fotos de la galería', async () => {
  // Guardar una foto en el espacio 2 con descripción y comprobar que buildPublicSite la trae con sus claves.
});

it('no deja publicar si un ajuste guardado ya no pasa su esquema', async () => {
  await db.update(setting).set({ value: { telefono: '', whatsapp: 'x', correo: 'no' } }).where(eq(setting.key, 'contacto'));
  await expect(startPublication(db, duena, f.publisher)).rejects.toThrow('Antes de publicar, revisa Datos del estudio: Contacto tiene un dato que no sirve.');
});
```

Las dos pruebas con comentario se escriben completas con los ayudantes que ya tiene el archivo (`submitProfileChange` y `approveProfileChange` de `@/lib/team/requests`; `storePhoto` con `memoryStorage` y `saveGallerySlot`), comprobando lo que dice cada comentario. Para `approvedUnpublished`, buscar dónde está definida (`grep -rn approvedUnpublished src`) y probarla directo.

Run. Expected: FAIL.

- [ ] **Step 3: Comparación**

En `src/lib/publish/diff.ts`:
- `make` acepta `extra.fingerprint?: string` y lo usa si viene.
- Persona nueva: `fingerprint: stableJson(m)`. Orden: `fingerprint: JSON.stringify(keptNow.map((m) => m.id))`.
- `SLOT_SHAPES` se borra: la forma sale de `GALLERY_SLOTS.find((s) => s.slot === g.slot)?.shape ?? 'cuadrada'` (`retrato` o `cuadrada`, los mismos valores).
- `settingSide` según la regla del Step 2.
- La lista de ¡Listo! va en presente (spec): `summary` de quien deja de salir pasa de `Ya no saldrá ${name}` a `${name} ya no sale en tu página`, y la de persona nueva pasa de `Ahora saldrá ${name} en tu página` a `${name} sale en tu página`. Revisar las pruebas y las e2e que buscan esos textos (`grep -rn "Ahora saldrá\|Ya no saldrá" src tests`) y actualizarlas.

En `src/lib/publish/revert.ts`, el enum del campo: `field: z.enum(MEMBER_FIELDS as unknown as [MemberField, ...MemberField[]])`, o declarar `MEMBER_FIELDS` como tupla `as const` en `diff.ts` y usar `z.enum(MEMBER_FIELDS)`.

- [ ] **Step 4: Quién y cuándo por campo**

En `authorsFor` (`src/lib/publish/service.ts`):
- Desde: `since` menos 10 minutos (`new Date(since.getTime() - 10 * 60_000)`), porque la fecha de una entrada es la del inicio de su transacción.
- Coincidencia: si la entrada tiene `fields`, debe incluir el campo del cambio (`setting` → `t.field`; `member` → `t.field`; `visible` → `'visible'`; `order` → `'order'`; `gallery` → `t.field`). Si `fields` es `null` (entrada vieja), vale como hoy.
- Se toma la entrada más nueva que coincida.

- [ ] **Step 5: Vista en una sola lectura**

`getPublishView(db: Db, …)` arma todo dentro de `db.transaction(async (tx) => …, { isolationLevel: 'repeatable read' })` y usa `tx` para cada consulta. Las llamadas que ya le pasan un `tx` no existen (revisarlo con grep); si existiera alguna, aceptar `DbOrTx` y abrir la transacción solo cuando sea `Db`.

- [ ] **Step 6: Ajustes inválidos no se publican**

En `src/lib/settings/service.ts`, exportar:

```ts
/** Grupos guardados que ya no pasan su esquema (por ejemplo, tras cambiar una regla). Con alguno así no se publica. */
export async function invalidSettingKeys(db: DbOrTx): Promise<SettingKey[]> {
  const rows = await db.select().from(setting);
  return rows.filter((r) => isSettingKey(r.key) && !SETTING_SCHEMAS[r.key].safeParse(r.value).success).map((r) => r.key as SettingKey);
}
```

En `startPublication`, dentro de la transacción y antes de `missingAltSlots`:

```ts
        const bad = await invalidSettingKeys(tx);
        if (bad.length > 0) {
          console.error('[publicar] ajustes guardados que no pasan su esquema', bad);
          throw new UserFacingError(invalidSettingsMessage(bad.map((k) => SETTING_LABELS[k])));
        }
```

con `invalidSettingsMessage` en `messages.ts`: `(labels) => \`Antes de publicar, revisa Datos del estudio: ${joinEs(labels)} ${labels.length === 1 ? 'tiene un dato' : 'tienen datos'} que no sirve${labels.length === 1 ? '' : 'n'}.\``. Como `messages.ts` no debe depender del servidor, `joinEs` se importa de `@/lib/text`, que no tiene dependencias.

- [ ] **Step 7: Una sola frase "publicada <cuándo>, por <quién>"**

Buscar las tres copias (`grep -rn "publicada\|Publicada" src/components src/app | grep -v test`) y crear en `messages.ts`:

```ts
/** "Publicada hoy a las 10:32, por Ximena" (o sin "por" si la hizo el sistema). */
export const publishedLine = (when: string, by: string | null) => `Publicada ${when}${by ? `, por ${by}` : ''}`;
```

Cada lugar usa `publishedLine`. Si alguno usa otra forma ("Última publicación: …"), conservar su prefijo y usar `publishedLine` para el resto.

- [ ] **Step 8: Correr**

`pnpm exec vitest run tests/publish-diff.test.ts tests/publish-service.test.ts tests/publish-revert.test.ts tests/requests.test.ts tests/settings.test.ts tests/team.test.ts tests/gallery.test.ts`. Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src tests
git commit -m "Publicar: quién y cuándo por campo, huellas por id, vista en una sola lectura, ajustes inválidos no se publican y frases sin repetir"
```

## Task 9: Regresar y Deshacer, atómicos y con versión

**Files:**
- Modify: `src/lib/publish/revert.ts`, `src/lib/team/service.ts`, `src/lib/settings/service.ts`, `src/lib/gallery/service.ts`, `src/lib/errors.ts`
- Test: `tests/publish-revert.test.ts`, `tests/team.test.ts`

- [ ] **Step 1: Pruebas que fallan**

En `tests/publish-revert.test.ts`:

```ts
it('regresar deja una sola entrada en la bitácora', async () => {
  // Cambiar el teléfono, contar entradas, regresar y volver a contar.
  const before = (await db.select().from(auditLog)).length;
  await revertChange(db, duena, storage, 'estudio:contacto.telefono', fp);
  const after = await db.select().from(auditLog);
  expect(after.length).toBe(before + 1);
  expect(after.at(-1)!.action).toBe('publicar.regresar');
  expect(after.at(-1)!.fields).toEqual(['telefono']);
});

it('si falla algo después de escribir, regresar no deja nada a medias', async () => {
  // Con un logAudit que lanza (vi.spyOn sobre el módulo), el teléfono sigue como estaba.
});

it('Deshacer deja su propia entrada', async () => {
  const { undo } = await revertChange(db, duena, storage, 'estudio:contacto.telefono', fp);
  await applyUndo(db, duena, storage, undo);
  const last = (await db.select().from(auditLog)).at(-1)!;
  expect(last.action).toBe('publicar.deshacer');
});

it('ocultar con una versión vieja es un choque', async () => {
  const m = (await listTeam(db, storage))[0];
  await setTeamMemberVisible(db, duena, m.id, false, { expectedVersion: m.version });
  await expect(setTeamMemberVisible(db, duena, m.id, true, { expectedVersion: m.version })).rejects.toBeInstanceOf(ConflictError);
});

it('el orden con una lista esperada que ya no es la de ahora es un choque', async () => {
  const ids = (await listTeam(db, storage)).map((m) => m.id);
  await reorderTeam(db, duena, [...ids].reverse());
  await expect(reorderTeam(db, duena, ids, { expect: ids })).rejects.toBeInstanceOf(ListChangedError);
});
```

La segunda prueba se escribe completa: `vi.spyOn(auditModule, 'logAudit').mockRejectedValueOnce(new Error('x'))` justo antes de regresar, esperar el rechazo y comprobar que el valor guardado sigue siendo el de antes.

Run. Expected: FAIL.

- [ ] **Step 2: Error con tipo**

En `src/lib/errors.ts`:

```ts
/** La lista del equipo ya no es la que vio la pantalla. */
export class ListChangedError extends UserFacingError {
  constructor(message: string) {
    super(message);
    this.name = 'ListChangedError';
  }
}
```

`reorderTeam` lanza `new ListChangedError(LIST_CHANGED)`. En `revert.ts`: `if (e instanceof ConflictError || e instanceof ListChangedError) throw new ConflictError(CHANGE_GONE);`. Revisar que la pantalla de Equipo siga reconociendo el mensaje (compara texto o `code`): si compara `message === LIST_CHANGED`, sigue funcionando.

- [ ] **Step 3: Servicios dentro de una transacción ajena y sin su propia bitácora**

`saveSetting`, `updateTeamMember`, `setTeamMemberVisible`, `reorderTeam` y `saveGallerySlot`:
- reciben `db: DbOrTx` (con `db.transaction(...)` adentro: sobre un `tx` es un savepoint);
- aceptan `opts.audit?: false` para no escribir su entrada (la escribe quien llama).

`setTeamMemberVisible(db, actor, id, visible, opts?: { expectedVersion?: number; audit?: false })`: si viene `expectedVersion` y no coincide, `ConflictError`; ocultar o mostrar sube `version` (`version: current.version + 1`).

`reorderTeam(db, actor, orderedIds, opts?: { expect?: string[]; audit?: false })`: con `expect`, dentro de la transacción y con las filas ya bloqueadas, el orden actual (`sortOrder`, luego nombre) debe ser `expect`; si no, `ListChangedError`. Además pone `updatedAt: new Date()` en cada fila que mueve (lo necesita la Task 10).

- [ ] **Step 4: Regresar atómico**

En `revert.ts`, `revertChange` y `applyUndo` hacen todo en `db.transaction(async (tx) => { … })`: `running(tx)`, `pendingChanges(tx)`, `writeValue(tx, …, { audit: false })` y un solo `logAudit(tx, …)` con `fields` del cambio:
- regresar: `action: 'publicar.regresar'`, el `summary` de hoy;
- deshacer: `action: 'publicar.deshacer'`, `summary: \`Deshizo el regreso: ${…}\``, con la entidad y los campos del valor (`entityOf` sobre el `target` que corresponda al payload).

`writeValue` usa las opciones nuevas: `visible` pasa `{ expectedVersion: m.version, audit: false }` y `order` pasa `{ expect: p.expect, audit: false }`.

- [ ] **Step 5: Correr**

`pnpm exec vitest run tests/publish-revert.test.ts tests/team.test.ts tests/settings.test.ts tests/gallery.test.ts tests/publish-service.test.ts`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "Regresar y Deshacer atómicos, una entrada en la bitácora cada uno, y versión en visible y orden"
```

## Task 10: El panel no recalcula todo en cada consulta

**Files:**
- Modify: `src/lib/publish/service.ts`
- Test: `tests/publish-service.test.ts`

- [ ] **Step 1: Prueba que falla**

```ts
it('pendingChanges no vuelve a armar la copia si nada cambió', async () => {
  const spy = vi.spyOn(siteModule, 'buildPublicSite');
  await pendingChangesCached(db);
  await pendingChangesCached(db);
  expect(spy).toHaveBeenCalledTimes(1);
  await saveSetting(db, duena, 'redes', { instagram: 'https://instagram.com/otra' }, { expectedVersion: redesVersion });
  await pendingChangesCached(db);
  expect(spy).toHaveBeenCalledTimes(2);
});
```

Run. Expected: FAIL.

- [ ] **Step 2: Sello de cambios**

```ts
/** Cambia cada vez que se guarda algo que sale en la página o termina una publicación. */
async function changeStamp(db: DbOrTx): Promise<string> {
  const r = await db.execute(sql`select
    (select max(updated_at) from setting)::text as s,
    (select max(updated_at) from team_member)::text as t,
    (select count(*) from team_member)::text as tc,
    (select max(updated_at) from gallery_slot)::text as g,
    (select max(numero) from publication where status = 'lista')::text as p`);
  return JSON.stringify(r.rows[0]);
}

/** Un resultado por base (en pruebas hay muchas bases a la vez; en el servidor, una). */
const cache = new WeakMap<object, { stamp: string; value: Awaited<ReturnType<typeof pendingChanges>> }>();

/**
 * Como pendingChanges, pero reutiliza el resultado mientras no cambie el sello. Solo para el panel (lectura).
 * `key` es la base de la que sale `db` (la raíz, no la transacción), para que el resultado sirva entre consultas.
 */
export async function pendingChangesCached(db: DbOrTx, key: object = db) {
  const stamp = await changeStamp(db);
  const hit = cache.get(key);
  if (hit && hit.stamp === stamp) return hit.value;
  const value = await pendingChanges(db);
  cache.set(key, { stamp, value });
  return value;
}
```

`getPublishView` usa `pendingChangesCached(tx, db)` (lee dentro de la transacción y guarda bajo la base raíz). `startPublication` y `revertChange` siguen con `pendingChanges` (nunca de caché). Requisito: todo lo que cambia algo que sale en la página toca `updated_at` (ajustes, fichas incluidos orden y visible, galería). `reorderTeam` ya lo hace desde la Task 9; revisar `approveProfileChange` (ya pone `updatedAt`).

- [ ] **Step 3: Correr**

`pnpm exec vitest run tests/publish-service.test.ts tests/publish-route.test.ts`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/publish/service.ts tests
git commit -m "El estado de publicar se reutiliza mientras no cambie nada de la página"
```

## Task 11: Permisos: plantillas vaciadas, avisos de quien deja de aprobar y la guardia de escritura

**Files:**
- Modify: `src/lib/permissions/service.ts` (`syncCatalog`, `setUserPermission`), `src/lib/team/requests.ts` (`approveProfileChange`), `src/lib/notifications/service.ts`, `tests/write-guard.test.ts`
- Test: `tests/permissions.test.ts`, `tests/requests.test.ts`, `tests/notifications.test.ts`

- [ ] **Step 1: Pruebas que fallan**

En `tests/permissions.test.ts`:

```ts
it('una plantilla que la dueña vació no se vuelve a llenar al desplegar', async () => {
  await syncCatalog(db);
  await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
  await syncCatalog(db);
  expect(await getRoleTemplate(db, 'coach')).toEqual([]);
});

it('un permiso nuevo del catálogo sí se agrega a las plantillas que lo traen por defecto', async () => {
  await syncCatalog(db);
  await db.delete(roleTemplate).where(and(eq(roleTemplate.role, 'duena'), eq(roleTemplate.permissionKey, 'web.publicar')));
  await db.delete(permission).where(eq(permission.key, 'web.publicar'));
  await syncCatalog(db);
  expect(await getRoleTemplate(db, 'duena')).toContain('web.publicar');
});
```

En `tests/requests.test.ts`:

```ts
it('quien pierde "aprobar" deja de tener avisos de solicitudes por revisar', async () => {
  // Coach propone; Valeria (dueña) recibe aviso; Ximena le quita perfil.aprobar a Valeria.
  // Expected: countUnread(db, valeria.id) baja a 0.
});

it('no se aprueba si la coach ya no puede proponer cambios', async () => {
  // Coach propone; se le quita perfil.proponer; aprobar lanza:
  // "Esta persona ya no puede proponer cambios. Rechaza la solicitud."
});

it('aprobar algo que no cambia nada le dice a la coach que ya estaba así', async () => {
  // Coach propone su misma bio; se aprueba; su aviso dice "Revisaron tu propuesta; tu perfil ya estaba así."
});
```

Escribir las tres completas con los ayudantes que ya usa el archivo (`makeMember`, `submitProfileChange`, `approveProfileChange`, `setUserPermission`, `countUnread`, `listNotifications`).

En `tests/write-guard.test.ts`, agregar:

```ts
/** Las funciones exportadas de un archivo 'use server' (al principio del archivo). */
function exportedActions(code: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
  let m: RegExpExecArray | null;
  const starts: { name: string; at: number }[] = [];
  while ((m = re.exec(code))) starts.push({ name: m[1], at: m.index });
  starts.forEach((s, i) => out.push({ name: s.name, body: code.slice(s.at, starts[i + 1]?.at ?? code.length) }));
  return out;
}

it('toda acción exportada de un archivo "use server" pasa por runAction o runReadAction', () => {
  for (const { rel, code } of files) {
    if (!/^['"]use server['"]/m.test(code.trimStart().split('\n')[0] ?? '')) continue;
    if (ALLOWED[rel]) continue;
    for (const a of exportedActions(code)) {
      expect(/\b(runAction|runReadAction)\s*\(/.test(a.body), `${rel}: ${a.name} no pasa por runAction ni runReadAction`).toBe(true);
    }
  }
});
```

Run. Expected: FAIL (salvo la de la guardia si ya todas cumplen; si alguna no cumple, arreglar esa acción o agregar el archivo a `ALLOWED` con su motivo).

- [ ] **Step 2: Plantillas iniciadas una sola vez**

En `syncCatalog`, dentro de la transacción, cambiar el reparto por rol:

```ts
    const started = new Set((await readState<string[]>(tx, 'permisos.roles_iniciados')) ?? []);
    for (const role of ROLE_KEYS) {
      const current = await tx.select().from(roleTemplate).where(eq(roleTemplate.role, role)).limit(1);
      // Un rol se llena completo solo la primera vez. Después solo recibe los permisos nuevos del catálogo:
      // si la dueña vació su plantilla, se queda vacía.
      const first = !started.has(role) && current.length === 0;
      const toAdd = first ? DEFAULT_ROLE_TEMPLATES[role] : DEFAULT_ROLE_TEMPLATES[role].filter((k) => !existing.has(k));
      if (toAdd.length > 0) await tx.insert(roleTemplate).values(toAdd.map((k) => ({ role, permissionKey: k }))).onConflictDoNothing();
      started.add(role);
    }
    await writeState(tx, 'permisos.roles_iniciados', [...started].sort());
```

(`import { readState, writeState } from '@/lib/system-state';`). Actualizar el comentario de la función.

- [ ] **Step 3: Avisos de quien deja de aprobar**

En `src/lib/notifications/service.ts`:

```ts
/** Cierra los avisos de solicitudes por revisar de una persona (cuando deja de poder aprobar). */
export async function closeApprovalNotifications(db: DbOrTx, userId: string) {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.userId, userId), isNull(notification.readAt), like(notification.href, '/panel/equipo/solicitudes/%')));
}
```

En `setUserPermission`, después del cambio y dentro de la transacción: `if (!enabled && key === 'perfil.aprobar') await closeApprovalNotifications(tx, targetUserId);`.

- [ ] **Step 4: Aprobar revisa a la coach**

En `approveProfileChange`, después de `openForReview`:

```ts
    const coachPerms = r.requestedBy ? await getUserPermissions(tx, r.requestedBy) : new Set();
    if (!coachPerms.has('perfil.proponer')) throw new UserFacingError('Esta persona ya no puede proponer cambios. Rechaza la solicitud.');
```

Mensaje a la coach cuando no cambió nada: `anyChange ? \`Aprobaron tu cambio de ${what}. Se verá en la página cuando se publique.\` : 'Revisaron tu propuesta; tu perfil ya estaba así.'`.

- [ ] **Step 5: Correr**

`pnpm exec vitest run tests/permissions.test.ts tests/requests.test.ts tests/notifications.test.ts tests/write-guard.test.ts tests/seed.test.ts`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "Permisos: plantillas vaciadas se respetan, quien deja de aprobar pierde sus avisos y aprobar revisa a la coach"
```

## Task 12: Un solo hook para los formularios con versión

**Files:**
- Create: `src/lib/hooks/use-versioned-form.ts`, `tests/use-versioned-form.test.ts`
- Modify: `src/app/panel/estudio/use-setting-form.ts` (se vuelve una envoltura), `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/galeria/gallery-editor.tsx`, `src/app/panel/mi-perfil/my-profile.tsx`

Contexto: las cuatro pantallas repiten lo mismo (lo guardado, lo escrito, errores, choque con "Ver lo nuevo" o "Guardar lo mío", guardar sin doble envío, foco al campo con error). `use-setting-form.ts` es la versión más completa y es la base.

- [ ] **Step 1: Leer las cuatro**

Leer completos `use-setting-form.ts`, `team-member-form.tsx`, `gallery-editor.tsx` y `my-profile.tsx`, y anotar qué hace cada una distinto (Mi perfil no tiene versión sino "enviar para revisión"; si su flujo no encaja, Mi perfil se queda fuera y se dice en el commit).

- [ ] **Step 2: El hook**

`src/lib/hooks/use-versioned-form.ts` es la lógica de `useSettingForm` sin nada de ajustes:

```ts
'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';

export type Saved<T> = { value: T; version: number | null };

export type VersionedFormOptions<T> = {
  initial: Saved<T>;
  canEdit: boolean;
  /** Guarda `value` esperando `version` (o a la fuerza). Devuelve lo guardado ya limpio. */
  save: (value: T, version: number | null, force: boolean) => Promise<ActionResult<Saved<T>>>;
  /** Trae lo último guardado (para "Ver lo nuevo"). null = no hay nada guardado todavía. */
  load: () => Promise<ActionResult<Saved<T> | null>>;
  /** id del campo al que va el foco cuando el servidor señala un error en `field`. */
  fieldId: (field: string) => string;
  same?: (a: T, b: T) => boolean;
};

export function useVersionedForm<T>(o: VersionedFormOptions<T>) {
  // …el cuerpo de useSettingForm, cambiando:
  //   saveSettingAction(key, sent, saved.version, force) → o.save(sent, saved.version, force)
  //   getSettingAction(key)                              → o.load()
  //   `${key}-${r.field}`                                → o.fieldId(r.field)
  //   same(a, b)                                         → (o.same ?? jsonSame)(a, b)
  // y devolviendo lo mismo: { value, update, errors, formError, conflict, saving, dirty, save, loadLatest }.
}
```

El agente escribe el cuerpo completo copiando el de `useSettingForm` con esos cuatro cambios.

`use-setting-form.ts` queda así:

```ts
export function useSettingForm<K extends SettingKey>(key: K, initial: Saved<SettingValue<K>>, canEdit: boolean) {
  return useVersionedForm<SettingValue<K>>({
    initial,
    canEdit,
    save: async (v, version, force) => {
      const r = await saveSettingAction(key, v, version, force);
      return r.ok ? { ok: true, data: { value: r.data.value as SettingValue<K>, version: r.data.version } } : r;
    },
    load: async () => {
      const r = await getSettingAction(key);
      return r.ok ? { ok: true, data: r.data ? { value: r.data.value as SettingValue<K>, version: r.data.version } : null } : r;
    },
    fieldId: (f) => `${key}-${f}`,
  });
}
```

Equipo y Galería pasan a `useVersionedForm` con sus acciones. El comportamiento en pantalla no cambia.

- [ ] **Step 3: Prueba del hook**

`tests/use-versioned-form.test.ts`: probar la lógica pura que se pueda extraer sin React (por ejemplo, una función `nextAfterSave(latest, sent, server)` que decide si se acepta lo del servidor o se conserva lo que siguió escribiendo). Si el proyecto no tiene React Testing Library, no se agrega: la cobertura de comportamiento son las e2e de Estudio, Equipo y Galería, que deben seguir pasando.

- [ ] **Step 4: Correr**

`pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm test:e2e --grep "estudio|equipo|galer"` (o el archivo `tests/e2e/contenido.spec.ts`). Expected: verde.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "Un solo hook para los formularios con versión (Estudio, Equipo y Galería)"
```

## Task 13: Armazón y accesibilidad

**Files:**
- Modify: `src/app/layout.tsx`, `src/components/ui/sonner.tsx`, `src/components/shell/shell.tsx`, `src/components/publish/publish-header.tsx`, `src/app/panel/equipo/team-list.tsx`, `src/lib/publish/view-types.ts`, `src/lib/publish/service.ts` (`getPublishView`), `src/app/panel/layout.tsx`, `src/app/api/publicacion/route.ts`, `src/components/publish/unpublished-note.tsx`, las páginas que usan `UnpublishedNote`
- Test: `tests/publish-service.test.ts`, `tests/e2e/publicar.spec.ts`

- [ ] **Step 1: Toaster**

En `src/app/layout.tsx`: `<Toaster position="bottom-right" richColors containerAriaLabel="Avisos" />`. En el teléfono los avisos deben seguir saliendo arriba de la barra inferior: si `bottom-right` los tapa, usar `position` según el ancho con el `offset`/`mobileOffset` de sonner (`mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}`). Revisar en 375 px y en computadora.

- [ ] **Step 2: Área segura**

En `src/app/layout.tsx`:

```ts
import type { Metadata, Viewport } from 'next';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
```

- [ ] **Step 3: Lo que lee el lector de pantalla**

En `shell.tsx` (línea con `<span className="sr-only">, {badge} …`) y en `team-list.tsx`, ningún texto para lector debe dejar un espacio antes de la coma. Dejar el número dentro del mismo texto: por ejemplo `aria-label={\`Publicar, ${n} sin publicar\`}` en el botón, o `<span className="sr-only">{\`, ${badge} ${label}\`}</span>` pegado sin espacio al texto anterior. Prueba en `tests/e2e/publicar.spec.ts`: `await expect(page.getByRole('link', { name: /^Publicar, \d+ sin publicar$/ })).toBeVisible()` (ajustar el rol y el texto a lo que exista).

- [ ] **Step 4: "Ver como" con Publicar apagado**

`PublishView` gana `readOnly: boolean` (true en "Ver como"). `getPublishView(db, viewer, storage, opts?: { readOnly?: boolean })` lo pasa tal cual; el layout del panel pasa `readOnly: !!viewed`, y `/api/publicacion` lee la sesión con `getPanelSession()` para saberlo (agregar a `ALLOWED` en la guardia si cambia cómo lee la sesión). En `publish-header.tsx`, la tarjeta de Inicio, la pantalla de revisión y la barra del teléfono: con `readOnly`, Publicar se ve apagado (`disabled`) y abajo dice "Estás viendo como otra persona: aquí no se publica." Regresar también va apagado.

- [ ] **Step 5: Cada pantalla cuenta sus cambios**

`PublishView` gana `countByArea: { estudio: number; equipo: number; galeria: number }`, que se calcula para todas (también para quien no publica) a partir de `changes` antes de vaciarlos (`setting` → estudio; `member`, `visible`, `order` → equipo; `gallery` → galería). `UnpublishedNote` recibe `area?: 'estudio' | 'equipo' | 'galeria'` y usa `view.countByArea[area]`; sin `area` (Inicio) usa `view.count`. Las páginas de Estudio, Equipo y Galería pasan su `area`.

Prueba en `tests/publish-service.test.ts`:

```ts
it('cuenta los cambios por pantalla, también para quien no publica', async () => {
  // Cambiar el teléfono y la bio de alguien.
  const coach = await makeMember(db, { role: 'coach' });
  const view = await getPublishView(db, coach, storage);
  expect(view.changes).toEqual([]);
  expect(view.countByArea).toEqual({ estudio: 1, equipo: 1, galeria: 0 });
});
```

- [ ] **Step 6: Correr**

`pnpm exec vitest run tests/publish-service.test.ts tests/write-guard.test.ts`, `pnpm exec tsc --noEmit`, `pnpm test:e2e`. Expected: verde. Revisar en el navegador a 375 px y a 1280 px que los avisos no tapen la cabecera ni la barra inferior.

- [ ] **Step 7: Commit**

```bash
git add src tests
git commit -m "Armazón: avisos abajo y en español, área segura, lector sin comas de más, Ver como sin Publicar y aviso por pantalla"
```

## Task 14: Publicar en pantalla: Deshacer, foco, textos y tarjeta

**Files:**
- Modify: `src/components/publish/publish-provider.tsx`, `src/components/publish/publish-drawer.tsx`, `src/components/publish/publish-review.tsx`, `src/components/publish/change-list.tsx`, `src/components/publish/pending-card.tsx`, `src/components/publish/publish-float.tsx`, `src/components/publish/publish-header.tsx`, `src/lib/publish/messages.ts`, `src/lib/publish/view-types.ts`, `src/lib/publish/service.ts`

Leer primero los siete componentes completos.

- [ ] **Step 1: Deshacer de 20 segundos que se pausa con el foco**

En `revert` (`publish-provider.tsx`): `toast(r.data.message, { duration: UNDO_MS, action: … })` con `export const UNDO_MS = 20_000;` en `messages.ts`. Sonner ya pausa con el puntero encima. Para el teclado: comprobar si también pausa cuando el botón Deshacer tiene el foco; si no, guardar el id del aviso y, en `focusin` dentro del aviso, volver a llamarlo con `toast(r.data.message, { id, duration: Infinity, action })`; en `focusout`, con `duration: UNDO_MS`. Anotar qué hizo falta.

- [ ] **Step 2: La consulta del primer montaje**

El efecto `useEffect(() => { void refresh(); }, [pathname, refresh])` corre también al montar, aunque `initial` viene recién calculada por el layout. Saltar la primera:

```ts
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    void refresh();
  }, [pathname, refresh]);
```

- [ ] **Step 3: Foco y cierre del panel**

- En `PublishDrawer` (Base UI `Dialog`), el foco regresa al botón que lo abrió también cuando se cierra por un enlace a la misma pantalla: pasar ese botón como foco final (`finalFocus`) o, en `closeReview`, devolver el foco al último elemento que abrió el panel (guardarlo en `openReview`).
- Al angostar la ventana por debajo de 768 px con el panel abierto, se cierra: en el provider, `matchMedia('(min-width: 768px)')` con un `change` que llama a `closeReview()` cuando deja de coincidir.

- [ ] **Step 4: Textos tras una falla**

`PublishView` gana `lastFailedReason: 'aviso' | 'construccion' | null`: `'aviso'` si el `errorDetail` de la última fallida viene de `dispatch` (empieza con "GitHub respondió" y dice "al pedir la publicación", o con "Simulador: no se pudo pedir"), `'construccion'` en cualquier otro caso. Guardar en `finishPublication` una marca simple en vez de adivinar por texto: agregar el prefijo `[aviso] ` al detalle cuando la falla es del aviso (en `startPublication`) y decidir por ese prefijo.

- `publish-review.tsx`, el bloque de falla: "Revisa que tengas internet y vuelve a intentar." solo con `'aviso'`; con `'construccion'`: "Tu página no se pudo armar esta vez. Vuelve a intentar; si vuelve a pasar, avísale a quien te ayuda con el sistema."
- Cabecera, línea de Inicio y tarjeta flotante: "tus cambios siguen guardados" solo si `view.count > 0`. Con `count === 0` y última fallida: "la última vez no se pudo publicar" sin más.

- [ ] **Step 5: Fotos y verbos**

- `change-list.tsx`: el `alt` de la foto nueva dice de quién o de qué espacio es. Para eso `ChangeView` gana `subject: string` (el nombre de la persona o "la galería, foto N"), que arma `getPublishView` desde el `target`. Texto: `Foto nueva de ${subject}` y `Foto de ${subject} que está hoy en tu página`.
- Mi perfil ("Tu foto nueva, sin publicar todavía"): solo se usa cuando lo que cambió es la foto; si solo cambió la bio, la foto no lleva ese texto. Esto se termina en la Task 15.
- La lista de ¡Listo! usa los `summary` de la Task 8, que ya van en presente.

- [ ] **Step 6: La tarjeta de Inicio**

En `pending-card.tsx`, como el diseño de 1C (artifact `https://claude.ai/artifact/LWF6DG8SqP9c7jXWveKZKx`, pantalla de Inicio; si no se puede abrir, seguir esta descripción):
- un ícono `Send` en un círculo claro arriba a la izquierda del título;
- debajo de las frases, hasta 3 miniaturas de 48 px de las fotos nuevas (`after.type === 'photo'`, `after.photo.small`, con `alt` de la regla del Step 5);
- antes del botón, la línea: "Antes de publicar verás el antes y el ahora de cada cambio."

- [ ] **Step 7: Correr**

`pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`. Expected: verde. Revisar a mano en 375 px y 1280 px: regresar un cambio, tabular hasta Deshacer y esperar más de 20 segundos (no debe desaparecer mientras tiene el foco), y abrir y cerrar el panel.

- [ ] **Step 8: Commit**

```bash
git add src tests
git commit -m "Publicar en pantalla: Deshacer de 20 s, foco al cerrar, textos según la falla, fotos con nombre y tarjeta como el diseño"
```

## Task 15: Mi perfil como el diseño

**Files:**
- Modify: `src/app/panel/mi-perfil/my-profile.tsx`, `src/app/panel/mi-perfil/profile-data.ts`
- Test: `tests/profile-data.test.ts`, `tests/e2e/solicitudes.flujo.ts`

- [ ] **Step 1: Prueba que falla**

En `tests/profile-data.test.ts`, agregar (siguiendo cómo el archivo arma los datos):

```ts
it('si la ficha aún no está en lo publicado pero ya es visible, dice "Al publicarse saldrás así"', async () => {
  // Ficha nueva visible sin publicar: published = null, saved = la ficha.
  expect(data.publishedCard).toBeNull();
  expect(data.pendingTitle).toBe('Al publicarse saldrás así');
});

it('"Hoy en tu página" trae el nombre y el puesto publicados', async () => {
  // Cambiar el nombre en Equipo sin publicar.
  expect(data.publishedCard!.name).toBe('Gaby');
  expect(data.publishedCard!.role).toBe('Instructora');
});
```

(Ajustar los nombres de campos a lo que devuelva `profile-data.ts`; si no hay `pendingTitle`, agregarlo.)

- [ ] **Step 2: Implementación**

- `profile-data.ts` devuelve la tarjeta publicada con `name`, `role`, `certification`, `bio` y `photo` de la copia lista, y la tarjeta guardada.
- `my-profile.tsx`:
  - Sin tarjeta publicada y ficha visible: una sola tarjeta con el título "Al publicarse saldrás así".
  - Las dos tarjetas: en computadora (`md:`) lado a lado (`md:grid md:grid-cols-2`); en el teléfono, una arriba de la otra.
  - "Hoy en tu página" usa nombre y puesto publicados.
  - El texto de la foto nueva ("Tu foto nueva, sin publicar todavía") solo cuando cambió la foto.

- [ ] **Step 3: Correr**

`pnpm exec vitest run tests/profile-data.test.ts`, `pnpm test:e2e`. Expected: verde.

- [ ] **Step 4: Commit**

```bash
git add src tests
git commit -m "Mi perfil: Al publicarse saldrás así, nombre y puesto publicados y tarjetas lado a lado"
```

## Task 16: Pruebas en navegador más estables

**Files:**
- Modify: `tests/e2e/preparar.setup.ts`, `tests/e2e/publicar.spec.ts`, `tests/e2e/helpers.ts`, `README.md` (sección de pruebas)
- Create: `tests/e2e/publicar-coach.spec.ts`

- [ ] **Step 1: La primera compilación**

En `preparar.setup.ts`: `await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });` (la primera compilación de `next dev` tarda).

- [ ] **Step 2: `publicar.spec` prepara lo suyo**

Hoy depende de que `contenido.spec` deje descrita la foto de la galería. Al empezar (`test.beforeAll` o al inicio de la prueba que lo necesita), entrar a Galería y, si algún espacio tiene foto sin descripción, escribirle una y guardar. Usar los ayudantes de `helpers.ts`; si hace falta uno nuevo (`ensureGalleryDescribed(page)`), agregarlo ahí.

- [ ] **Step 3: La coach no ve la tarjeta flotante mientras se publica**

`tests/e2e/publicar-coach.spec.ts`:

```ts
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { waitHydrated } from './helpers';

const SIM = '.publicar-simulado-e2e';

test('la coach no ve la tarjeta de publicación mientras una dueña publica', async ({ browser }) => {
  writeFileSync(SIM, 'espera');
  try {
    const duena = await browser.newContext({ storageState: 'tests/e2e/.auth/duena.json' });
    const page = await duena.newPage();
    // Hacer un cambio pequeño y publicar (con los pasos y ayudantes de publicar.spec).
    // …
    const coach = await browser.newContext({ storageState: 'tests/e2e/.auth/coach.json' });
    const cp = await coach.newPage();
    await cp.goto('/panel');
    await waitHydrated(cp);
    await expect(cp.getByText(/publicando/i)).toHaveCount(0);
    await expect(cp.getByRole('button', { name: /Reintentar/ })).toHaveCount(0);
  } finally {
    rmSync(SIM, { force: true });
  }
  void readFileSync;
});
```

El agente completa el paso de publicar con lo mismo que hace `publicar.spec.ts` (cambiar el teléfono y publicar), y al final deja la publicación terminada: borra el archivo del simulador y espera "¡Listo!" con la dueña, para no dejar una publicación en curso a las pruebas siguientes. Ajustar el nombre del ayudante de hidratación al que exista en `helpers.ts`.

- [ ] **Step 4: Correr dos veces**

`pnpm test:e2e` dos veces seguidas. Expected: verde las dos.

- [ ] **Step 5: Commit**

```bash
git add tests README.md
git commit -m "Pruebas en navegador: espera la primera compilación, publicar prepara lo suyo y la coach no ve la tarjeta mientras se publica"
```

## Task 17: Concurrencia con Postgres real

**Files:**
- Create: `tests/pg/concurrency.pg.test.ts`

- [ ] **Step 1: Las tres pruebas**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publication, teamMember } from '@/db/schema';
import { setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { seedContent } from '@/lib/content/seed';
import { simulatedPublisher } from '@/lib/publish/providers';
import { startPublication } from '@/lib/publish/service';
import { createTeamMember } from '@/lib/team/service';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

describe('con Postgres real', () => {
  it('dos db:seed a la vez dejan una sola publicación de arranque', async () => {
    await syncCatalog(ctx.db);
    await Promise.all([seedContent(ctx.db), seedContent(ctx.newDb())]);
    expect(await ctx.db.select().from(publication)).toHaveLength(1);
  });

  it('lockAccountAdmin: dos dueñas no se pueden quitar a la vez el permiso de manejar cuentas', async () => {
    const a = await makeMember(ctx.db, { name: 'A' });
    const b = await makeMember(ctx.db, { name: 'B' });
    // Solo A y B manejan cuentas. A le quita a B y B le quita a A al mismo tiempo, cada una en su conexión.
    const r = await Promise.allSettled([
      setUserPermission(ctx.db, a, b.id, 'cuentas.gestionar', false),
      setUserPermission(ctx.newDb(), b, a.id, 'cuentas.gestionar', false),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });

  it('dos Publicar a la vez: una entra y la otra recibe "Ya se está publicando"', async () => {
    const duena = await makeMember(ctx.db, { name: 'Pub' });
    await ctx.db.update(teamMember).set({ bio: 'cambio para publicar' });
    const sim = simulatedPublisher({ seconds: 60, file: '/no/existe' });
    const r = await Promise.allSettled([startPublication(ctx.db, duena, sim), startPublication(ctx.newDb(), duena, sim)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const rejected = r.find((x) => x.status === 'rejected') as PromiseRejectedResult;
    expect(String(rejected.reason?.message)).toContain('Ya se está publicando');
  });

  it('dos altas en el equipo a la vez quedan con orden distinto', async () => {
    const duena = await makeMember(ctx.db, { name: 'Alta' });
    const input = (name: string) => ({ name, role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null });
    await Promise.all([createTeamMember(ctx.db, duena, input('Uno')), createTeamMember(ctx.newDb(), duena, input('Dos'))]);
    const orders = (await ctx.db.select({ s: teamMember.sortOrder }).from(teamMember)).map((x) => x.s);
    expect(new Set(orders).size).toBe(orders.length);
  });
});
```

`makeMember` vive en `tests/helpers/db.ts` y usa `DEFAULT_ROLE_TEMPLATES`: antes de usarlo, `syncCatalog` debe haber llenado el catálogo (lo hace la primera prueba). Si una prueba falla por el orden, mover `syncCatalog` a `beforeAll`.

Si la de dos Publicar da `40001` en vez de `23505`, `startPublication` debe tratar `isConcurrencyFailure` como `ALREADY_PUBLISHING`: agregar `if (isUniqueViolation(err) || isConcurrencyFailure(err))` y anotarlo en el commit.

- [ ] **Step 2: Correr**

`pnpm test:pg`. Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add tests/pg src
git commit -m "Pruebas con Postgres real: siembra, cuentas, Publicar y altas del equipo al mismo tiempo"
```

## Task 18: Limpieza diaria y aviso del token

**Files:**
- Create: `src/lib/maintenance/cleanup.ts`, `src/lib/maintenance/token-notice.ts`, `src/lib/maintenance/run.ts`, `scripts/limpiar.ts`, `tests/cleanup.test.ts`, `tests/token-notice.test.ts`
- Modify: `src/lib/photos/storage.ts` (agrega `delete`), `src/instrumentation.ts`, `src/lib/email/templates.ts`, `package.json`

- [ ] **Step 1: El almacén sabe borrar**

En `PhotoStorage`: `delete(key: string): Promise<void>`. Disco: `rm(path.join(dir, key), { force: true })`. Memoria: `files.delete(key)`. R2: `DeleteObjectCommand({ Bucket, Key })`, con el mismo `client` perezoso que `put` (sacarlo a una función `getClient()` dentro de `r2Storage`).

- [ ] **Step 2: Pruebas que fallan**

`tests/cleanup.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { notification, photo, publication, teamMember } from '@/db/schema';
import { cleanupNotifications, cleanupPhotos } from '@/lib/maintenance/cleanup';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb, makeMember } from './helpers/db';
import { tinyJpeg } from './helpers/images';

let db: Db;
let storage: ReturnType<typeof memoryStorage>;
const DAY = 24 * 60 * 60_000;

beforeEach(async () => {
  db = await createTestDb();
  storage = memoryStorage();
});

async function photoAt(daysAgo: number) {
  const p = await storePhoto(db, storage, await tinyJpeg(), 'equipo', 'center', null);
  await db.update(photo).set({ createdAt: new Date(Date.now() - daysAgo * DAY) }).where(eq(photo.id, p.id));
  return p.id;
}

describe('limpieza de fotos', () => {
  it('borra la foto que nada usa y tiene más de 24 horas, con sus archivos', async () => {
    const id = await photoAt(2);
    expect(await cleanupPhotos(db, storage)).toBe(1);
    expect(await db.select().from(photo)).toHaveLength(0);
    expect(storage.files.size).toBe(0);
    void id;
  });

  it('no borra una foto de menos de 24 horas (se puede estar guardando)', async () => {
    await photoAt(0);
    expect(await cleanupPhotos(db, storage)).toBe(0);
  });

  it('no borra la foto de una ficha, de la galería, de una solicitud ni de ninguna copia publicada', async () => {
    const enFicha = await photoAt(5);
    await db.insert(teamMember).values({ name: 'A', role: 'R', kind: 'instructora', sortOrder: 1, photoId: enFicha });
    const enCopia = await photoAt(5);
    await db.insert(publication).values({ status: 'lista', snapshot: { equipo: [{ photo: { id: enCopia } }], galeria: [] }, finishedAt: new Date() });
    // (galería y solicitud igual, con gallerySlot y profileChangeRequest)
    expect(await cleanupPhotos(db, storage)).toBe(0);
  });
});

describe('limpieza de avisos', () => {
  it('borra los de más de 180 días, leídos o no', async () => {
    const u = await makeMember(db);
    await db.insert(notification).values([
      { userId: u.id, message: 'viejo', href: '/panel', createdAt: new Date(Date.now() - 181 * DAY) },
      { userId: u.id, message: 'nuevo', href: '/panel' },
    ]);
    expect(await cleanupNotifications(db)).toBe(1);
    expect((await db.select().from(notification)).map((n) => n.message)).toEqual(['nuevo']);
  });
});
```

Completar el caso de galería (`gallerySlot`) y de solicitud (`profileChangeRequest`, con `status: 'rechazada'`, para probar que el historial también cuenta). `tinyJpeg` es el ayudante de imágenes que ya usan las pruebas de fotos (buscar en `tests/helpers` o `tests/photos.test.ts`; si no existe compartido, moverlo a `tests/helpers/images.ts`).

`tests/token-notice.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { tokenNotice } from '@/lib/maintenance/token-notice';

const DAY = 24 * 60 * 60_000;
const now = new Date('2026-11-18T12:00:00Z');

describe('aviso del token', () => {
  it('sin fecha o con más de 30 días, no avisa', () => {
    expect(tokenNotice(null, null, now)).toBeNull();
    expect(tokenNotice(new Date(now.getTime() + 40 * DAY), null, now)).toBeNull();
  });
  it('dentro de 30 días avisa, y luego una vez por semana', () => {
    const exp = new Date(now.getTime() + 20 * DAY);
    expect(tokenNotice(exp, null, now)).toEqual({ daysLeft: 20 });
    expect(tokenNotice(exp, new Date(now.getTime() - 3 * DAY), now)).toBeNull();
    expect(tokenNotice(exp, new Date(now.getTime() - 8 * DAY), now)).toEqual({ daysLeft: 20 });
  });
  it('ya vencido: avisa con días negativos', () => {
    expect(tokenNotice(new Date(now.getTime() - 2 * DAY), null, now)).toEqual({ daysLeft: -2 });
  });
});
void vi;
```

Run ambas. Expected: FAIL.

- [ ] **Step 3: Limpieza**

`src/lib/maintenance/cleanup.ts`:

```ts
import { and, inArray, isNotNull, lt, notInArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { gallerySlot, notification, photo, profileChangeRequest, publication, teamMember } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';

const DAY = 24 * 60 * 60_000;
export const PHOTO_GRACE_MS = DAY;
export const NOTIFICATION_KEEP_DAYS = 180;

/** Ids de foto dentro de una copia publicada (equipo[].photo.id y galeria[].photo.id). */
function photoIdsIn(snapshot: unknown): string[] {
  const s = snapshot as { equipo?: { photo?: { id?: string } | null }[]; galeria?: { photo?: { id?: string } | null }[] };
  return [...(s.equipo ?? []), ...(s.galeria ?? [])].map((x) => x?.photo?.id).filter((v): v is string => typeof v === 'string');
}

/** Fotos que algo usa: fichas, galería, solicitudes (abiertas e historial) y cualquier copia publicada. */
async function usedPhotoIds(db: DbOrTx): Promise<Set<string>> {
  const used = new Set<string>();
  for (const r of await db.select({ id: teamMember.photoId }).from(teamMember).where(isNotNull(teamMember.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: gallerySlot.photoId }).from(gallerySlot).where(isNotNull(gallerySlot.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: profileChangeRequest.photoId }).from(profileChangeRequest).where(isNotNull(profileChangeRequest.photoId))) used.add(r.id!);
  for (const r of await db.select({ snapshot: publication.snapshot }).from(publication)) for (const id of photoIdsIn(r.snapshot)) used.add(id);
  return used;
}

/** Borra las fotos que nada usa y tienen más de 24 horas: primero sus archivos, luego la fila. Devuelve cuántas. */
export async function cleanupPhotos(db: DbOrTx, storage: Pick<PhotoStorage, 'delete'>, now = new Date()): Promise<number> {
  const used = [...(await usedPhotoIds(db))];
  const old = await db
    .select()
    .from(photo)
    .where(and(lt(photo.createdAt, new Date(now.getTime() - PHOTO_GRACE_MS)), used.length ? notInArray(photo.id, used) : undefined));
  let n = 0;
  for (const p of old) {
    try {
      await storage.delete(p.largeKey);
      await storage.delete(p.smallKey);
    } catch (err) {
      // La fila se queda para el siguiente intento: así nunca queda un archivo sin su fila.
      console.error(`[limpieza] no se pudo borrar el archivo de la foto ${p.id}`, err);
      continue;
    }
    await db.delete(photo).where(inArray(photo.id, [p.id]));
    n++;
  }
  return n;
}

/** Borra los avisos de más de 180 días, leídos o no. Devuelve cuántos. */
export async function cleanupNotifications(db: DbOrTx, now = new Date()): Promise<number> {
  const rows = await db
    .delete(notification)
    .where(lt(notification.createdAt, new Date(now.getTime() - NOTIFICATION_KEEP_DAYS * DAY)))
    .returning({ id: notification.id });
  return rows.length;
}

void sql;
```

Quitar el `void sql` y el import de `sql` si no se usan.

- [ ] **Step 4: Aviso del token**

`src/lib/maintenance/token-notice.ts`:

```ts
const DAY = 24 * 60 * 60_000;

/** ¿Hay que avisar hoy? Dentro de 30 días antes de vencer (o ya vencido), una vez por semana. */
export function tokenNotice(expires: Date | null, lastNotice: Date | null, now: Date): { daysLeft: number } | null {
  if (!expires) return null;
  const daysLeft = Math.floor((expires.getTime() - now.getTime()) / DAY);
  if (daysLeft > 30) return null;
  if (lastNotice && now.getTime() - lastNotice.getTime() < 7 * DAY) return null;
  return { daysLeft };
}
```

En `src/lib/email/templates.ts`, agregar `tokenEmail({ daysLeft, repo })`: asunto "El botón Publicar de LÜMA deja de funcionar pronto" (o "…dejó de funcionar" si `daysLeft < 0`) y un texto corto con los pasos: crear un token nuevo de grano fino (solo `repo`, permiso Actions lectura y escritura, 1 año), ponerlo en Railway en `GITHUB_TOKEN_PUBLICAR` y anotar la fecha en el README. Este correo es para el desarrollador: puede nombrar GitHub y Railway.

- [ ] **Step 5: Corrida diaria**

`src/lib/maintenance/run.ts`:

```ts
import type { Db } from '@/db';
import { sendEmail } from '@/lib/email';
import { tokenEmail } from '@/lib/email/templates';
import type { PhotoStorage } from '@/lib/photos/storage';
import type { Publisher } from '@/lib/publish/providers';
import { readState, writeState } from '@/lib/system-state';
import { cleanupNotifications, cleanupPhotos } from './cleanup';
import { tokenNotice } from './token-notice';

const DAY = 24 * 60 * 60_000;

export type MaintenanceDeps = { db: Db; storage: PhotoStorage; publisher: Publisher; developerEmail?: string; repo?: string; now?: Date };

/** Corre la limpieza si pasaron 24 horas desde la última. Devuelve false si no tocaba. */
export async function runMaintenanceIfDue(d: MaintenanceDeps): Promise<boolean> {
  const now = d.now ?? new Date();
  const last = await readState<string>(d.db, 'limpieza.ultima');
  if (last && now.getTime() - new Date(last).getTime() < DAY) return false;
  // Se marca antes de correr: si el servidor se reinicia a media limpieza, no se repite enseguida.
  await writeState(d.db, 'limpieza.ultima', now.toISOString());
  const photos = await cleanupPhotos(d.db, d.storage, now);
  const notices = await cleanupNotifications(d.db, now);
  console.log(`[limpieza] fotos borradas: ${photos}; avisos borrados: ${notices}`);
  await checkToken(d, now);
  return true;
}

async function checkToken(d: MaintenanceDeps, now: Date) {
  try {
    const fresh = await d.publisher.tokenExpiration();
    if (fresh) await writeState(d.db, 'github.token_vence', fresh.toISOString());
  } catch (err) {
    console.error('[limpieza] no se pudo revisar el token de GitHub', err);
  }
  const exp = await readState<string>(d.db, 'github.token_vence');
  const last = await readState<string>(d.db, 'github.token_aviso');
  const notice = tokenNotice(exp ? new Date(exp) : null, last ? new Date(last) : null, now);
  if (!notice || !d.developerEmail) return;
  await sendEmail({ to: d.developerEmail, ...tokenEmail({ daysLeft: notice.daysLeft, repo: d.repo ?? '' }) });
  await writeState(d.db, 'github.token_aviso', now.toISOString());
}

/** En el servidor: al arrancar y cada hora revisa si toca. Solo en producción o con LIMPIEZA=1. */
export function startMaintenanceScheduler(getDeps: () => MaintenanceDeps) {
  const tick = () => runMaintenanceIfDue(getDeps()).catch((err) => console.error('[limpieza] falló', err));
  void tick();
  const t = setInterval(tick, 60 * 60_000);
  t.unref?.();
}
```

Agregar pruebas de `runMaintenanceIfDue` en `tests/cleanup.test.ts`: no corre dos veces el mismo día; manda el correo con un `sendEmail` simulado (`vi.mock('@/lib/email')`) cuando faltan 20 días; no lo manda sin `developerEmail`.

En `src/instrumentation.ts`, después de `checkEnvOrExit()`:

```ts
  if (process.env.NODE_ENV === 'production' || process.env.LIMPIEZA === '1') {
    const { startMaintenanceScheduler } = await import('@/lib/maintenance/run');
    const { db } = await import('@/db');
    const { getPhotoStorage } = await import('@/lib/photos/storage');
    const { getPublisher } = await import('@/lib/publish/providers');
    startMaintenanceScheduler(() => ({
      db,
      storage: getPhotoStorage(),
      publisher: getPublisher(),
      developerEmail: process.env.CORREO_DESARROLLADOR,
      repo: process.env.GITHUB_REPO,
    }));
  }
```

`scripts/limpiar.ts` (`"limpiar": "tsx scripts/limpiar.ts"` en `package.json`): corre `cleanupPhotos` y `cleanupNotifications` una vez con `getPhotoStorage()` y dice cuántas borró. Pide `PHOTO_STORAGE` explícito, como `fotos:importar`.

- [ ] **Step 6: Regresar una foto después de limpiar**

En `tests/publish-revert.test.ts`: cambiar la foto de una ficha (la vieja queda solo en la copia publicada), correr `cleanupPhotos` con la fecha de mañana y regresar el cambio. Expected: regresa sin choque y la ficha vuelve a la foto vieja.

- [ ] **Step 7: Correr**

`pnpm exec vitest run tests/cleanup.test.ts tests/token-notice.test.ts tests/publish-revert.test.ts tests/photos.test.ts`. Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src scripts tests package.json
git commit -m "Limpieza diaria de fotos y avisos, borrado en el almacén y correo antes de que venza el token"
```

---

# Bloque W: la web (`luma-web`, rama `produccion-1d`)

Repo `C:\Users\OMARCHI\Documents\Developer\luma\web`. Corre en paralelo con B1. Sus pruebas: `pnpm lint` y `pnpm test` (que construye y luego corre vitest y `scripts/probar-otro-sistema.mjs`).

## Task W1: Reintento del build de publicación

**Files:**
- Modify: `src/data/sistema.ts` (`loadSistema`)
- Test: `tests/sistema.test.ts`

- [ ] **Step 1: Pruebas que fallan**

```ts
it('build de publicación: reintenta hasta 3 veces antes de dar por caído el sistema', async () => {
  const f = vi
    .fn()
    .mockRejectedValueOnce(new Error('ECONNRESET'))
    .mockResolvedValueOnce(new Response('{}', { status: 502 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(datos), { status: 200 }));
  const s = await loadSistema({ SISTEMA_URL: 'http://sistema', PUBLICACION: '7' }, f, callado, { waitMs: 0 });
  expect(s.publicacion.numero).toBe(7);
  expect(f).toHaveBeenCalledTimes(3);
});

it('build de publicación: tras 3 fallas, falla', async () => {
  const f = vi.fn(async () => {
    throw new Error('ECONNREFUSED');
  });
  await expect(loadSistema({ SISTEMA_URL: 'http://sistema', PUBLICACION: '7' }, f, callado, { waitMs: 0 })).rejects.toBeInstanceOf(SistemaError);
  expect(f).toHaveBeenCalledTimes(3);
});

it('build de código: un solo intento (usa la copia si no contesta)', async () => {
  const f = vi.fn(async () => {
    throw new Error('ECONNREFUSED');
  });
  await loadSistema({ SISTEMA_URL: 'http://sistema' }, f, callado, { waitMs: 0 });
  expect(f).toHaveBeenCalledTimes(1);
});

it('un formato inválido no se reintenta: no se arregla solo', async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ formato: 9 }), { status: 200 }));
  await expect(loadSistema({ SISTEMA_URL: 'http://sistema', PUBLICACION: '7' }, f, callado, { waitMs: 0 })).rejects.toBeInstanceOf(SistemaError);
  expect(f).toHaveBeenCalledTimes(1);
});
```

Run: `pnpm exec vitest run tests/sistema.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implementación**

`loadSistema(env, fetchImpl, log, opts: { waitMs?: number } = {})`. Con `pub` presente, hasta 3 intentos para errores de red y respuestas 5xx (o 429), esperando `opts.waitMs ?? 5000` ms entre uno y otro, con un aviso en `log` por cada reintento ("[sistema] intento 2 de 3: …"). Un 4xx o datos que no pasan la revisión no se reintentan. Sin `pub`, un solo intento, como hoy.

- [ ] **Step 3: Correr y commit**

`pnpm lint` y `pnpm test`. Expected: verde.

```bash
git add src/data/sistema.ts tests/sistema.test.ts
git commit -m "Build de publicación: hasta 3 intentos si el sistema no contesta"
```

## Task W2: El workflow guarda la copia que usó el build

**Files:**
- Modify: `.github/workflows/pages-deploy.yml`, `README.md`
- Create: `scripts/guardar-copia.mjs`, `tests/guardar-copia.test.ts`

- [ ] **Step 1: El script de la copia, con prueba**

`scripts/guardar-copia.mjs` (lo corre el job `guardar-copia`):

```js
// Revisa la copia que usó el build (artefacto sistema-usado.json) y la escribe en src/data/sistema.json.
// Uso: node scripts/guardar-copia.mjs <archivo> <número de publicación>
// Sale con 1 si no es la publicación pedida o no pasa la misma revisión que usa la web.
import { readFileSync, writeFileSync } from 'node:fs';
import { sistemaError } from '../src/data/sistema-check.mjs';

const [file, numero] = process.argv.slice(2);
const data = JSON.parse(readFileSync(file, 'utf8'));
const bad = sistemaError(data);
if (bad) {
  console.error(`La copia no pasa la revisión: falla ${bad}`);
  process.exit(1);
}
if (data.publicacion?.numero !== Number(numero)) {
  console.error(`La copia es de la publicación ${data.publicacion?.numero} y se pidió la ${numero}`);
  process.exit(1);
}
writeFileSync('src/data/sistema.json', `${JSON.stringify(data, null, 2)}\n`);
```

Para no duplicar la revisión, mover `sistemaError` y sus ayudantes a `src/data/sistema-check.mjs` (JavaScript con JSDoc, sin dependencias) y que `sistema.ts` los importe y los vuelva a exportar con sus tipos. Si Astro o TypeScript no aceptan el `.mjs` con tipos, dejar `sistemaError` en `sistema.ts` y que el script corra con `node --experimental-strip-types scripts/guardar-copia.mts` (Node 22.23 lo soporta); anotar lo que se eligió.

`tests/guardar-copia.test.ts`: con una carpeta temporal como `cwd`, corre el script (`spawnSync(process.execPath, [...])`) con una copia buena (sale 0 y escribe el archivo), con otro número (sale 1) y con un formato malo (sale 1).

- [ ] **Step 2: El workflow**

En `.github/workflows/pages-deploy.yml`:
- Job `deploy`, después de "Build and test" y solo con `inputs.publicacion != ''`:

```yaml
      - name: Guardar lo que usó el build
        if: ${{ inputs.publicacion != '' }}
        uses: actions/upload-artifact@v4
        with:
          name: sistema-usado
          path: node_modules/.cache/luma-web/sistema-usado.json
          retention-days: 7
          if-no-files-found: error
```

- Job `guardar-copia`: `timeout-minutes: 3` a nivel de job. En vez de pedir la puerta con `curl`, descargar el artefacto y usar el script:

```yaml
      - uses: actions/download-artifact@v4
        with:
          name: sistema-usado
          path: ${{ runner.temp }}/usado

      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc

      - name: Guardar la copia de los datos publicados
        run: |
          node scripts/guardar-copia.mjs "$RUNNER_TEMP/usado/sistema-usado.json" "$PUBLICACION"
          if git diff --quiet -- src/data/sistema.json; then
            echo "La copia ya estaba al día."
            exit 0
          fi
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add src/data/sistema.json
          git commit -m "Copia de los datos de la publicación $PUBLICACION [skip ci]"
          git pull --rebase origin main
          git push origin HEAD:main
```

Quitar `SISTEMA_URL` del `env` de ese job (ya no lo usa). El resto del workflow no cambia. Fecha de la copia: es la que entregó la puerta en `publicacion.fecha` (la del build), no otra consulta.

- [ ] **Step 3: README**

En la sección de despliegue del `README.md` de la web, agregar: "Si algún día se protege `main` (reglas de rama), el job `guardar-copia` no podrá subir la copia. Hay que permitir que `github-actions[bot]` se salte la regla, o el sitio seguirá funcionando pero la copia de respaldo quedará vieja."

- [ ] **Step 4: Correr y commit**

`pnpm lint`, `pnpm test`. Validar el YAML con `npx -y @action-validator/cli@0.6.0 .github/workflows/pages-deploy.yml` si está disponible; si no, revisar con cuidado la indentación.

```bash
git add .github/workflows/pages-deploy.yml scripts src tests README.md
git commit -m "La copia guardada es la que usó el build, revisada igual que en la web, y guardar-copia tiene tiempo límite"
```

## Task W3: La galería

**Files:**
- Modify: `src/components/Gallery.astro`
- Test: `tests/smoke.test.ts`, `scripts/probar-otro-sistema.mjs`

- [ ] **Step 1: Pruebas**

En `scripts/probar-otro-sistema.mjs`, en los datos de prueba, poner la galería con el espacio 3 sin foto (`photo: null`) y el espacio 2 con `alt: ''`. En `tests/smoke.test.ts`:

```ts
test('gallery: a slot without photo leaves no empty box, an empty description is alt=""', () => {
  const html = readPage('home-deferred/index.html');
  for (const g of usado.galeria) {
    if (!g.photo) expect(html).not.toContain(`data-slot="${g.slot}"`);
    else if (g.alt === '') expect(html).toMatch(new RegExp(`data-slot="${g.slot}"[^>]*>\\s*<img[^>]*alt=""`));
  }
});
```

- [ ] **Step 2: Implementación**

En `Gallery.astro`: cada caja lleva `data-slot={n}` y solo se dibuja si su espacio tiene foto. El `alt` es el del sistema (vacío = decorativa, `alt=""`). Para que el diseño no quede cojo:
- Los 3 con foto: como hoy (vertical a la izquierda, dos cuadrados a la derecha).
- Falta la vertical (1): los cuadrados quedan uno junto al otro, en una fila.
- Falta un cuadrado: la vertical y el cuadrado que queda, lado a lado, del mismo alto.
- Ninguna foto: la sección no muestra la cuadrícula.

Los dos espacios "cuadrados" deben verse cuadrados en computadora: cambiar `auto-rows-[260px]` por filas que dependan del ancho (por ejemplo, cada cuadrado con `aspect-square` y la vertical `row-span-2` estirada al alto de los dos). Revisar a 1280 px y a 375 px con `pnpm build` y `pnpm preview` usando las fotos de la copia.

- [ ] **Step 3: Correr y commit**

`pnpm lint` y `pnpm test`. Expected: verde.

```bash
git add src/components/Gallery.astro tests scripts
git commit -m "Galería: sin cajas vacías, descripción vacía como foto decorativa y cuadros cuadrados"
```

## Task W4: Datos del estudio en el JSON-LD, correo vacío y pruebas más finas

**Files:**
- Modify: `src/layouts/Layout.astro`, `src/data/estudio.ts`, `src/components/Footer.astro`, `src/pages/contacto.astro`, `src/pages/privacidad.astro`, `src/pages/terminos.astro`, `tests/helpers.ts`, `tests/smoke.test.ts`
- Create: `tests/horario.test.ts`

- [ ] **Step 1: Horario para buscadores**

En `src/data/estudio.ts`:

```ts
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const ES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "Lunes a viernes" → Monday…Friday; "Sábado" → Saturday; null si no se entiende. */
function parseDays(text: string): (typeof DAYS)[number][] | null {
  const t = text.trim().toLowerCase();
  const range = t.match(/^(\S+) a (\S+)$/);
  const idx = (d: string) => ES.indexOf(d.replace('miercoles', 'miércoles').replace('sabado', 'sábado'));
  if (range) {
    const a = idx(range[1]);
    const b = idx(range[2]);
    return a >= 0 && b >= a ? DAYS.slice(a, b + 1) : null;
  }
  const one = idx(t);
  return one >= 0 ? [DAYS[one]] : null;
}

/** "6AM - 11AM" → ["06:00", "11:00"]. */
function parseRange(text: string): [string, string] | null {
  const m = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) return null;
  const to24 = (h: string, min: string | undefined, ap: string) => {
    let n = Number(h) % 12;
    if (ap.toUpperCase() === 'PM') n += 12;
    return `${String(n).padStart(2, '0')}:${min ?? '00'}`;
  };
  return [to24(m[1], m[2], m[3]), to24(m[4], m[5], m[6])];
}

/**
 * Horario de atención para schema.org. Los renglones son texto libre de la dueña ("Lunes a sábado",
 * "6AM - 11AM · 5PM - 10PM", "Cerrado"). Si algún renglón no se entiende, se devuelve null y el JSON-LD
 * no lleva horario: mejor nada que un horario equivocado en Google.
 */
export function openingHoursSpec(renglones: { dias: string; horas: string }[]) {
  const out: { '@type': 'OpeningHoursSpecification'; dayOfWeek: string[]; opens: string; closes: string }[] = [];
  for (const r of renglones) {
    const days = parseDays(r.dias);
    if (!days) return null;
    if (/^cerrado$/i.test(r.horas.trim())) continue;
    for (const part of r.horas.split('·')) {
      const range = parseRange(part);
      if (!range) return null;
      out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: [...days], opens: range[0], closes: range[1] });
    }
  }
  return out;
}
```

`tests/horario.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { openingHoursSpec } from '../src/data/estudio';

describe('openingHoursSpec', () => {
  it('entiende el horario actual', () => {
    expect(openingHoursSpec([{ dias: 'Lunes a sábado', horas: '6AM - 11AM · 5PM - 10PM' }, { dias: 'Domingo', horas: 'Cerrado' }])).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '06:00', closes: '11:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '17:00', closes: '22:00' },
    ]);
  });
  it('si un renglón no se entiende, no inventa', () => {
    expect(openingHoursSpec([{ dias: 'Casi todos los días', horas: 'temprano' }])).toBeNull();
  });
  it('12 del día y medianoche', () => {
    expect(openingHoursSpec([{ dias: 'Lunes', horas: '12PM - 12AM' }])![0]).toMatchObject({ opens: '12:00', closes: '00:00' });
  });
});
```

En `Layout.astro`: `openingHoursSpecification` sale de `openingHoursSpec(estudio.horario)` (y no va si es `null`); `streetAddress` sale de `estudio.address`; `addressLocality`, `addressRegion`, `postalCode`, `addressCountry` y `geo` se quedan en código (no se editan en el sistema). Quitar los valores fijos de horario y `openDays` si ya no se usan.

- [ ] **Step 2: Correo vacío**

Con `estudio.email === ''`: el Footer no muestra su renglón de correo; Contacto no muestra la tarjeta de correo; Privacidad y Términos no muestran "Email: ". Prueba en `tests/smoke.test.ts` (corre también con el otro sistema, que no tiene correo):

```ts
test('without an email in the system, no empty mailto or "Email:" anywhere', () => {
  if (contacto.correo) return;
  for (const { file } of pages) {
    const html = readPage(file);
    expect(html).not.toContain('href="mailto:"');
    expect(html).not.toMatch(/Email:\s*<\/p>/);
  }
});
```

- [ ] **Step 3: Pruebas más finas**

- `tests/smoke.test.ts`, "booking URL on clases page": `expect(hasAttr(html, 'href', reservas.enlaceReservas)).toBe(true)` (o la URL con `/` al final, como la arma `getEstudio`), en vez de buscar el texto en toda la página.
- `tests/helpers.ts`, `readUsado`: si `dist/index.html` es más nuevo que el archivo de datos usados por más de un minuto, o no existe `dist`, lanzar "Los datos usados no son de este build: corre astro build antes de las pruebas." Usar `statSync(...).mtimeMs`.

- [ ] **Step 4: Correr y commit**

`pnpm lint` y `pnpm test`. Expected: verde (incluido el otro sistema).

```bash
git add src tests
git commit -m "JSON-LD con dirección y horario del sistema, sin correo vacío en las páginas y pruebas más finas"
```

---

# Bloque B2: dejar listo el despliegue (reservas)

## Task 19: Arranque de producción

**Files:**
- Modify: `src/lib/env-check.ts`, `src/lib/publish/providers.ts`, `src/db/index.ts`, `package.json`, `.env.example`
- Create: `scripts/release.ts`, `src/app/api/salud/route.ts`, `.node-version`
- Test: `tests/env-check.test.ts`, `tests/salud.test.ts`, `tests/db.test.ts`

- [ ] **Step 1: Pruebas que fallan**

En `tests/env-check.test.ts` (con el objeto de variables de producción completo que ya usa el archivo, `prod`):

```ts
it('en producción no arranca con el simulador de publicar', () => {
  expect(() => checkEnv({ ...prod, PUBLISH_PROVIDER: 'simulado' })).toThrow('PUBLISH_PROVIDER=simulado no se permite en producción');
});

it('en producción pide el correo para avisos técnicos', () => {
  const { CORREO_DESARROLLADOR: _, ...sin } = { ...prod, CORREO_DESARROLLADOR: 'x@y.mx' };
  expect(() => checkEnv(sin)).toThrow('Falta CORREO_DESARROLLADOR');
});

it('en local el simulador sigue permitido', () => {
  expect(() => checkEnv({ NODE_ENV: 'development', PUBLISH_PROVIDER: 'simulado' })).not.toThrow();
});
```

`tests/salud.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

const execute = vi.hoisted(() => vi.fn());
vi.mock('@/db', () => ({ db: { execute } }));
import { GET } from '@/app/api/salud/route';

describe('/api/salud', () => {
  it('200 si la base contesta', async () => {
    execute.mockResolvedValueOnce({ rows: [{ ok: 1 }] });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it('503 si la base no contesta, sin detalles', async () => {
    execute.mockRejectedValueOnce(new Error('connection refused at 10.0.0.1'));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('10.0.0.1');
  });
});
```

En `tests/db.test.ts`:

```ts
it('pool de tamaño fijo y SSL solo si se pide', () => {
  expect(pgConfig('postgres://u:p@postgres.railway.internal:5432/railway', {})).toEqual({ connectionString: 'postgres://u:p@postgres.railway.internal:5432/railway', max: 10 });
  expect(pgConfig('postgres://u:p@x.proxy.rlwy.net:123/railway', { DATABASE_SSL: '1' })).toMatchObject({ ssl: { rejectUnauthorized: false } });
});
```

Run. Expected: FAIL.

- [ ] **Step 2: Implementación**

`publisherFromEnv`: antes de devolver el simulador, `if (env.NODE_ENV === 'production') throw new Error('PUBLISH_PROVIDER=simulado no se permite en producción: la dueña vería "¡Listo!" sin que su página cambie. Usa PUBLISH_PROVIDER=github.');`. Esto también cubre "falta PUBLISH_PROVIDER" (se queda el mensaje de hoy para ese caso: revisar el orden).

`checkEnv`: en producción, `if (!env.CORREO_DESARROLLADOR) throw new Error('Falta CORREO_DESARROLLADOR en producción (a dónde llegan los avisos técnicos, como el vencimiento del token)')`.

`src/db/index.ts`:

```ts
/** Conexión a Postgres: pool de 10 (una sola instancia en Railway). SSL solo con DATABASE_SSL=1 (la URL pública). */
export function pgConfig(url: string, env: Record<string, string | undefined> = process.env) {
  return { connectionString: url, max: 10, ...(env.DATABASE_SSL === '1' && { ssl: { rejectUnauthorized: false } }) };
}
```

y en `createDb`, `drizzlePg({ connection: pgConfig(url), schema })`. `rejectUnauthorized: false` porque el proxy público de Railway usa un certificado propio; solo se usa para la carga inicial desde la computadora (Task 24).

`src/app/api/salud/route.ts`:

```ts
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { NO_STORE } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Railway espera a que esto conteste 200 antes de cambiar a la versión nueva. */
export async function GET() {
  try {
    await db.execute(sql`select 1 as ok`);
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error('[salud] la base no contesta', err);
    return Response.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}
```

`scripts/release.ts`:

```ts
import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';
import { seedContent } from '../src/lib/content/seed';
import { syncCatalog } from '../src/lib/permissions/service';

/** Lo que corre Railway antes de cada despliegue: migrar y luego sembrar. Si algo falla, el despliegue no sigue. */
async function main() {
  await runMigrations(db, databaseUrl());
  console.log('[release] base de datos al día');
  await syncCatalog(db);
  await seedContent(db);
  console.log('[release] permisos, plantillas y datos al día');
  await closeDb();
}

main().catch((error) => {
  console.error('[release] falló', error);
  process.exit(1);
});
```

`package.json`:
- `"release": "tsx scripts/release.ts"`;
- mover `tsx` y `@next/env` de `devDependencies` a `dependencies` (`pnpm add tsx@<la misma versión> @next/env@16.4.6`, `pnpm remove -D …` si hace falta);
- `"engines": { "node": "22.23.4" }`.

`.node-version`: `22.23.4`.

Carga inicial desde la computadora: `railway run` trae las variables de la app, pero su `DATABASE_URL` es la interna y no se alcanza desde fuera. En `scripts/_env.ts`, después de `loadEnvConfig`:

```ts
// Carga inicial desde la computadora (README › Carga inicial): con USAR_URL_PUBLICA=1 se usa la URL pública
// de Postgres que Railway pone en DATABASE_PUBLIC_URL, con SSL.
if (process.env.USAR_URL_PUBLICA === '1') {
  if (!process.env.DATABASE_PUBLIC_URL) throw new Error('Falta DATABASE_PUBLIC_URL: agrégala a la app en Railway como ${{Postgres.DATABASE_PUBLIC_URL}}.');
  process.env.DATABASE_URL = process.env.DATABASE_PUBLIC_URL;
  process.env.DATABASE_SSL = '1';
}
```

`.env.example`: `PUBLISH_PROVIDER=simulado` con el comentario "solo local: en producción el servidor no arranca con simulado"; agregar `# CORREO_DESARROLLADOR=` ("a dónde llegan los avisos técnicos; obligatoria en producción"), `# DATABASE_SSL=1` ("solo con la URL pública de Railway, para la carga inicial") y `# LIMPIEZA=1` ("corre la limpieza diaria también en local").

- [ ] **Step 3: Comprobar el arranque en modo producción**

```bash
pnpm build
```

Expected: compila. Luego, en PowerShell, con una base local de prueba:

```powershell
$env:NODE_ENV='production'; $env:PUBLISH_PROVIDER='simulado'; $env:DATABASE_URL='pglite:./.pglite-prod-prueba'; $env:BETTER_AUTH_SECRET='x'*32; $env:BETTER_AUTH_URL='http://localhost:3000'; $env:EMAIL_PROVIDER='console'; $env:PHOTO_STORAGE='local'; $env:PHOTO_ALLOW_LOCAL_IN_PRODUCTION='1'; $env:CORREO_DESARROLLADOR='x@y.mx'
pnpm start
```

Expected: el proceso sale con `[arranque] PUBLISH_PROVIDER=simulado no se permite en producción…`. Borrar `.pglite-prod-prueba` al terminar.

- [ ] **Step 4: Correr y commit**

`pnpm exec vitest run tests/env-check.test.ts tests/salud.test.ts tests/db.test.ts tests/publish-providers.test.ts`. Expected: PASS.

```bash
git add src scripts package.json pnpm-lock.yaml .node-version .env.example tests
git commit -m "Producción: rechaza el simulador, pide el correo técnico, script release, ruta de salud, pool fijo y Node 22.23.4"
```

## Task 20: R2 de verdad

**Files:**
- Modify: `src/lib/photos/storage.ts`, `package.json`
- Create: `scripts/probar-r2.ts`
- Test: `tests/photos.test.ts`

- [ ] **Step 1: Sumas de verificación**

En `r2Storage`, al crear el `S3Client`, agregar `requestChecksumCalculation: 'WHEN_REQUIRED'` y `responseChecksumValidation: 'WHEN_REQUIRED'`. Las versiones recientes del SDK calculan sumas que R2 a veces rechaza; con estas opciones solo se mandan cuando hacen falta. Prueba: `storageFromEnv` con `PHOTO_STORAGE=r2` crea el almacén sin lanzar (no toca la red hasta `put`).

- [ ] **Step 2: El script de prueba**

`scripts/probar-r2.ts` (`"fotos:probar-r2": "tsx scripts/probar-r2.ts"`):

```ts
import './_env';
import { randomUUID } from 'node:crypto';
import { storageFromEnv } from '../src/lib/photos/storage';

/** Sube un archivo pequeño a R2, lo lee desde R2_PUBLIC_URL y lo borra. No toca la base. */
async function main() {
  if (process.env.PHOTO_STORAGE !== 'r2') throw new Error('Corre con PHOTO_STORAGE=r2 y las variables R2_* de producción.');
  const storage = storageFromEnv();
  const key = `prueba-${randomUUID()}.txt`;
  const body = Buffer.from(`prueba de LÜMA ${new Date().toISOString()}`);
  await storage.put(key, body, 'text/plain');
  console.log('Subido:', key);
  const res = await fetch(storage.url(key));
  if (!res.ok || (await res.text()) !== body.toString()) throw new Error(`No se pudo leer desde ${storage.url(key)} (${res.status})`);
  console.log('Se lee bien desde', storage.url(key));
  await storage.delete(key);
  console.log('Borrado. R2 funciona.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
```

- [ ] **Step 3: Correr y commit**

`pnpm exec vitest run tests/photos.test.ts` y `pnpm exec tsc --noEmit`. Expected: verde. (El script se corre en la Task 24 con las llaves reales.)

```bash
git add src scripts package.json tests
git commit -m "R2: sumas de verificación solo cuando hacen falta y script para probar el bucket real"
```

## Task 21: CI del sistema

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Workflow**

```yaml
name: CI
on:
  push:
    branches: [main, nucleo-1d]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  revisar:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .node-version
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm exec tsc --noEmit
      - run: pnpm test
      - run: pnpm test:pg
      - run: pnpm build
        env:
          # El build no revisa variables (lo hace el arranque), pero next.config lee R2_PUBLIC_URL para la CSP.
          R2_PUBLIC_URL: https://fotos.lumapilates.mx
```

Las e2e no corren en CI (tardan y necesitan navegador): se corren en local antes de unir.

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "CI del sistema: lint, tipos, pruebas, Postgres real y build"
```

## Task 22: README, `.env.example` y pendientes

**Files:**
- Modify: `README.md`, `docs/superpowers/plans/2026-11-18-nucleo-1d-produccion.md` (este plan)

- [ ] **Step 1: README, sección "Producción"**

Agregar al `README.md` del sistema:

```markdown
## Producción (Railway)

Un proyecto en Railway con dos servicios: **Postgres** y la **app**, que se despliega sola con cada push a `main`.

### Ajustes de la app (en el panel de Railway; Railway ya no lee `railway.json`)

| Ajuste | Valor |
| --- | --- |
| Rama | `main` |
| Build command | `pnpm build` |
| Start command | `pnpm start` |
| Pre-deploy command | `pnpm release` |
| Healthcheck path | `/api/salud` |
| Dominio | `reservas.lumapilates.mx` (CNAME en Cloudflare con la nube **gris**) |

Node y pnpm salen de `.node-version` (22.23.4) y de `packageManager` (pnpm 11.1.1).

### Variables

`DATABASE_URL=${{Postgres.DATABASE_URL}}` (la URL interna), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://reservas.lumapilates.mx`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM=LÜMA Pilates <no-responder@lumapilates.mx>`, `RESEND_API_KEY`, `PHOTO_STORAGE=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=luma-fotos`, `R2_PUBLIC_URL=https://fotos.lumapilates.mx`, `PUBLISH_PROVIDER=github`, `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO=omarchii/luma-web`, `NEXT_PUBLIC_WEB_URL=https://lumapilates.mx`, `CORREO_DESARROLLADOR`.

`R2_PUBLIC_URL` y `NEXT_PUBLIC_WEB_URL` se leen al construir: si cambian, hay que volver a desplegar.

### Token de GitHub para publicar

- De grano fino, dueño `omarchii`, solo el repo `luma-web`, permiso **Actions: lectura y escritura**, 1 año.
- **Vence el: (anotar la fecha al crearlo).**
- 30 días antes, el sistema manda un correo a `CORREO_DESARROLLADOR`. Para cambiarlo: crear uno nuevo igual, pegarlo en `GITHUB_TOKEN_PUBLICAR` en Railway y anotar la fecha nueva aquí.

### Carga inicial (una vez, desde la computadora)

Con la herramienta de Railway (`npm i -g @railway/cli` y `railway login`, `railway link` al proyecto):

1. En Railway › Postgres › Settings › Networking, activar la conexión pública (TCP proxy) solo para esto. En la app, agregar la variable `DATABASE_PUBLIC_URL=${{Postgres.DATABASE_PUBLIC_URL}}`.
2. En PowerShell, desde `reservas`: `$env:USAR_URL_PUBLICA='1'; $env:PHOTO_STORAGE='r2'`.
3. Fotos de la web a R2: `railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm fotos:importar ../web`.
4. Las dueñas: `railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm crear-duena --nombre "Ximena" --correo <su correo>` (y Valeria y Angelia). Les llega la invitación.
5. Quitar `DATABASE_PUBLIC_URL` de la app y desactivar la conexión pública de Postgres.

### Migraciones

- Toda migración es compatible con la versión anterior del código: primero se agrega lo nuevo; lo viejo se quita en un despliegue posterior. Así, si `release` migra y luego falla, la versión anterior sigue funcionando.
- `db:seed` se puede correr muchas veces; no puede fallar por datos que ya existen.

### Respaldos

Railway › Postgres › Backups: diarios (6 días), semanales (27) y mensuales (89). PITR (recuperación a un punto en el tiempo), si el plan lo permite. Restaurar crea un servicio nuevo: se cambia `DATABASE_URL` de la app a ese servicio y se vuelve a desplegar. Antes de abrir reservas (sub-proyecto 2): plan Pro o PITR activo.

### Limpieza diaria

En producción el servidor borra cada día las fotos que nada usa (con más de 24 horas; cuentan como usadas las de cualquier publicación) y los avisos de más de 180 días. A mano: `pnpm limpiar`.
```

Y en "Correr en local": la nota "Bases locales de antes de 1C: si tu `.pglite` se sembró antes de 1C, bórrala y vuelve a crearla, para que la publicación de arranque tome lo que tienes." En "Pruebas": `pnpm test:pg` (Postgres real; la primera vez descarga sus binarios).

- [ ] **Step 2: Pendientes que salieron al ejecutar 1D**

Al final de este plan, en "Pendientes que salieron al ejecutar 1D", anotar lo que haya salido, con su destino (sub-proyecto 2 en adelante).

- [ ] **Step 3: Commit**

```bash
git add README.md docs/superpowers/plans/2026-11-18-nucleo-1d-produccion.md
git commit -m "README de producción: Railway, variables, token, carga inicial, migraciones y respaldos"
```

---

## Task 23: Verificación final y revisión de las ramas

**Files:** ninguno (solo correr y revisar).

- [ ] **Step 1: reservas**

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:pg
pnpm test:e2e
pnpm build
git log --format=%B main..HEAD | grep -ci claude
```

Expected: todo en verde y el último da `0`.

- [ ] **Step 2: web**

```bash
pnpm lint
pnpm test
git log --format=%B main..HEAD | grep -ci claude
```

Expected: verde y `0`.

- [ ] **Step 3: Revisión de cada rama completa**

Un revisor por rama (`nucleo-1d` y `produccion-1d`) contra la spec de 1D: que cada punto de la spec tenga su cambio, que nada de lo descartado se haya colado, y la calidad del conjunto. Lo que salga se arregla o se anota en "Pendientes que salieron al ejecutar 1D".

- [ ] **Step 4: Prueba a mano de la tarea 19 de 1C (en local)**

Es el primer punto del cierre (Task 25, Step 1); se puede hacer aquí si el usuario está disponible.

---

# Bloque B3: puesta en marcha (con el usuario)

Nada de esto lo hace un agente por su cuenta. Quien coordina guía al usuario paso a paso, **le pregunta antes de cada acción que crea o cambia algo** en GitHub, Railway, Cloudflare o Resend, y nunca pide ni recibe secretos en el chat.

## Task 24: Cuentas, despliegue y pruebas en vivo

- [ ] **Step 1: Subir el código (con permiso)**

Con permiso del usuario: crear el repo privado `omarchii/luma-reservas` (`gh repo create omarchii/luma-reservas --private --source . --remote origin`), subir `main` y `nucleo-1d`. Antes: `git log --format=%B | grep -ci claude` = `0` en las dos ramas. Unir `nucleo-1d` a `main` solo cuando el usuario lo diga.

- [ ] **Step 2: Los pasos del usuario**

Guiar los pasos 2 a 7 de la spec ("Bloque B3 › Pasos del usuario"): Railway (cuenta, Hobby, proyecto, Postgres con respaldos y PITR si aparece, app desde el repo, ajustes del README, dominio), DNS en Cloudflare con nube gris, R2 (bucket, dominio, llave), Resend (dominio, registros con nube gris, llave), token de GitHub y `SISTEMA_URL`, y los secretos en Railway. Anotar en el README la fecha de vencimiento del token.

- [ ] **Step 3: Primer despliegue**

En el registro de Railway: corre `release` (base al día; permisos y datos al día) y `/api/salud` contesta 200. Desde aquí: `curl -s https://reservas.lumapilates.mx/api/salud`.

- [ ] **Step 4: Carga inicial**

El usuario corre (README › Carga inicial) `fotos:importar` y `crear-duena` ×3 con `railway run`. Antes, con las variables de R2 en su terminal: `pnpm fotos:probar-r2` debe decir "R2 funciona."

- [ ] **Step 5: Pruebas en vivo**

1. Entrar como dueña en `https://reservas.lumapilates.mx` (con la invitación).
2. Subir una foto en Galería o Equipo: llega a R2 y se ve desde `fotos.lumapilates.mx`. Si responde 411, `Content-Length` no llega: cambiar la revisión del 411 en `/api/fotos` para leer el cuerpo con el tope de tamaño en vez de exigir la cabecera (y anotarlo).
3. Invitación de prueba a un correo del usuario: llega por Resend, no cae en spam y su enlace abre `reservas.lumapilates.mx`.
4. Primera publicación real, sin cambios visibles (o con un cambio que se regresa después): la corrida sale como "Publicación N" en GitHub › Actions de `luma-web`, termina bien, el commit "Copia de los datos…" no dispara otro despliegue y `lumapilates.mx` se ve igual.
5. Desde la red del usuario, 5 intentos fallidos de entrar: el sexto responde "demasiados intentos"; desde los datos del celular (otra IP) se sigue pudiendo entrar.

Lo que falle se arregla con una tarea pequeña en `nucleo-1d` (implementador + revisiones) y se vuelve a desplegar.

## Task 25: Cierre del proyecto 1 (pruebas a mano)

- [ ] **Step 1: Tarea 19 de 1C, en local**

1. En `reservas`: `pnpm dev`. Entrar como la dueña local.
2. Cambiar el teléfono en Estudio y la foto de una coach en Equipo.
3. En Inicio: "Tienes 2 cambios sin publicar". Tocar "Revisar y publicar", ver el antes y el ahora, regresar un cambio, tocar Deshacer y publicar. Esperar "¡Listo!".
4. En `web`: `$env:SISTEMA_URL='http://localhost:3000'; pnpm build` y `pnpm preview`. La página local muestra el teléfono y la foto nuevos.
5. Repetir el paso 3 en la vista de teléfono (375 px) con otro cambio.
6. Escribir `falla` en `reservas\.publicar-simulado`, publicar y ver el mensaje con Reintentar. Borrar el archivo.

- [ ] **Step 2: La prueba real de la spec madre**

1. La dueña entra desde **su celular** a `reservas.lumapilates.mx`.
2. Cambia un teléfono y la foto de una coach.
3. Pulsa **Publicar en mi página**. En unos minutos, `lumapilates.mx` muestra el cambio (en el celular, recargar; puede tardar un minuto más por la caché).
4. Si era prueba, regresa los dos cambios y publica otra vez.

Todo sin texto técnico en pantalla. Con esto queda cerrado el proyecto 1.

---

## Pendientes que salieron al ejecutar 1D

- Código postal y ciudad del JSON-LD de la web siguen fijos aunque la dirección es editable → sub-proyecto 2 (separar el CP en Datos del estudio).
- Los botones de compra de la web siguen en Acuity → sub-proyecto 2.
- La tabla `rate_limit` se limpia de forma oportunista (Better Auth) → vigilar; limpiar en la tarea diaria si crece.
- Diferencia de tiempo de "Olvidé mi contraseña" entre correo existente y no existente (permite saber si un correo existe) → sub-proyecto 2 (enviar en segundo plano).
- `embedded-postgres` está fijado en una beta (17.11.0-beta.19) → cambiar a estable cuando salga.
- `readState` no tipa el valor por clave → mejora menor.
- Si se activa two-factor, `deleteResetTokens` (borra por `value`) también borraría sus filas → acotar por tipo antes de activarlo.
- Railway Pro o PITR antes de abrir reservas (condición del sub-proyecto 2).
- Traspaso del dominio (propiedad y titular) antes del 13-feb-2027 y cuentas al estudio → pasos del usuario.
- Galería en computadora queda más alta (cuadros cuadrados de verdad) → confirmar con la dueña en la prueba real.
- El sello del caché de la vista de publicar usa `max(updated_at)` con la hora de la app: dos guardados que se traslapan pueden dejar la diferencia vieja en pantalla hasta el siguiente guardado → mejora menor (sumar `version` al sello).
- La limpieza de fotos relee todas las copias publicadas por cada foto candidata (crece con el tiempo) → optimizar cuando haya muchas publicaciones.
- Mi perfil no usa `useVersionedForm`: no tiene versión ni choque (es "enviar para revisión"), así que se dejó fuera a propósito.

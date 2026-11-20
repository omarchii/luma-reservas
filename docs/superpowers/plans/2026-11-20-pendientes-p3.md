# Pendientes del diseño P3 (P3b): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar lo que los diseños de `docs/diseno/p3/` piden y no entró en el rediseño P3. Son tres grupos:
- funciones de Mi cuenta, Equipo, Avisos y Solicitudes;
- el armazón como en el diseño;
- un solo Descartar con Deshacer, y Motion.

**Architecture:** una sola migración (0010) agrega columnas, sin quitar nada. Cada función nueva sigue el patrón del panel:
- **servicio en `src/lib/…`:** revisa el permiso, valida la entrada, escribe en una transacción y anota en el registro;
- **acción en `src/app/panel/…/actions.ts`:** usa `runAction`, que en "Ver como" no escribe;
- **pantalla:** se compara contra su HTML de diseño.

**Tech Stack:** Next.js 16 (App Router, server actions), React 19, Drizzle (PGlite en pruebas y local, Postgres en Railway), Better Auth, Tailwind 4, sonner, react-easy-crop, sharp, Motion (nuevo), Vitest y Playwright.

**Spec:** `docs/superpowers/specs/2026-11-20-pendientes-p3-design.md`. Ante una duda, manda la spec, y en lo visual el HTML de `docs/diseno/p3/`.

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. En este plan se abrevia **`P`**, por ejemplo `P test tests/team.test.ts`. El Node global (22.12) no se toca.
- **Commits:**
  - ninguno lleva `Co-Authored-By`, ni la palabra "claude", ni una línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0;
  - van en español, en el estilo del repo (por ejemplo "Mi cuenta: cambiar la contraseña ahí mismo").
- **No se sube nada:** nada a GitHub ni a main, y no se toca Railway, Cloudflare ni el correo real.
- **Pruebas que corre cada agente:**
  - solo las unitarias de lo suyo (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`;
  - **no** la suite completa ni los e2e: el puerto 3100 es compartido y la máquina se satura;
  - las pruebas e2e se escriben, pero las corre el coordinador al cerrar cada ola.
- **Si algo no se puede hacer como dice el plan o el diseño:** se hace lo más cercano y se explica en el commit.
- **Textos:**
  - en tú, sin palabras técnicas;
  - no se escriben "sistema", "renglón", "Guardado" ni "guardados" como texto fijo;
  - en los e2e, `getByText` va con `exact: true` cuando el texto puede repetirse.
- **"Ver como":** toda escritura pasa por `runAction` o `assertWritable`, y en "Ver como" la pantalla explica por qué no se puede.

## Olas

| Ola | Tareas (en paralelo dentro de la ola) | Por qué ese orden |
|---|---|---|
| 1 | 1 | La migración y el esquema los usan todas. |
| 2 | 2, 3, 4, 5, 6, 7, 8 | No comparten archivos. |
| 3 | 9, 10 | 9 toca `requests.ts` (7) y `cuenta/page.tsx` (2). 10 toca la ficha (3), la galería y el recortador (4). |
| 4 | 11 | Toca la ficha, la galería, Estudio y Mi perfil, ya con 3 y 10 adentro. |
| 5 | 12 | Verificación final, documentos y entrega. |

Cada tarea se hace en su worktree, `C:/Users/OMARCHI/Documents/Developer/luma/.wt/<tNN>`, en la rama `p3b-<tNN>` con base `pendientes-p3`.

## Mapa de archivos

| Archivo | Tarea | Qué cambia |
|---|---|---|
| `src/db/schema/auth.ts`, `src/db/schema/content.ts`, `drizzle/0010_*.sql` | 1 | Columnas nuevas. |
| `src/lib/accounts/self.ts` (nuevo) | 2 | Nombre, avisos por correo y la fecha de la contraseña de la persona misma. |
| `src/lib/auth.ts` | 2 | Fecha de la contraseña y límite de intentos para `/change-password`. |
| `src/app/panel/cuenta/*` | 2, 9 | Mi cuenta. |
| `src/lib/team/service.ts`, `src/lib/team/schemas.ts`, `src/lib/team/requests.ts` (solo `WithdrawReason`) | 3 | Quitar del equipo y "Qué es en LÜMA". |
| `src/lib/publish/site.ts`, `src/lib/publish/revert.ts`, `src/lib/search.ts`, `src/lib/accounts/service.ts` | 3 | Dejar fuera las fichas quitadas. |
| `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/equipo/actions.ts` | 3, 10, 11 | Ficha. |
| `src/lib/photos/storage.ts`, `src/lib/photos/process.ts`, `src/lib/photos/service.ts`, `src/lib/maintenance/cleanup.ts`, `src/app/api/fotos/acomodar/route.ts` (nuevo) | 4 | Original y volver a recortar. |
| `src/app/panel/avisos/*` | 5 | Filtros. |
| `src/lib/team/requests.ts`, `src/app/panel/equipo/solicitudes/[id]/*` | 6, 9 | Aprobado, Mensaje mandado y deshacer la aprobación. |
| `src/components/shell/*`, `src/app/globals.css`, `src/components/kit/save-bar.tsx`, `src/components/publish/publish-float.tsx` | 7 | Armazón. |
| `src/app/panel/equipo/use-team-order.ts`, `src/app/panel/equipo/team-list.tsx`, `package.json` | 8 | Motion. |
| `src/lib/email/templates.ts`, `scripts/vista-correos.ts` | 9 | Correo de solicitudes. |
| `src/components/photo-picker.tsx`, `src/app/panel/galeria/gallery-editor.tsx` | 10, 11 | Acomodar y Descartar. |
| `src/components/kit/undo-toast.ts`, `src/app/panel/estudio/use-studio-form.ts`, `src/app/panel/mi-perfil/my-profile.tsx` | 11 | Descartar y el tiempo del aviso. |

---

### Task 1: Migración 0010 y esquema

**Files:**
- Modify: `src/db/schema/auth.ts` (tabla `user`)
- Modify: `src/db/schema/content.ts` (`photo`, `teamMember`, `profileChangeRequest`)
- Create: `drizzle/0010_pendientes-p3.sql` y `drizzle/meta/0010_snapshot.json` (generados), y la entrada en `drizzle/meta/_journal.json`
- Test: `tests/schema-1d.test.ts` (agregar un caso) o un archivo nuevo, `tests/schema-p3b.test.ts`

- [ ] **Step 1: Escribir la prueba que falla.** Va en `tests/schema-p3b.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { photo, profileChangeRequest, teamMember, user } from '@/db/schema';
import { createTestDb, makeMember } from './helpers/db';

describe('migración 0010', () => {
  it('trae las columnas nuevas con sus valores por defecto', async () => {
    const db = await createTestDb();
    const m = await makeMember(db);
    const [u] = await db.select().from(user).where(eq(user.id, m.id));
    expect(u.passwordChangedAt).toBeNull();
    expect(u.emailOnRequests).toBe(true);
    const [t] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
    expect(t.removedAt).toBeNull();
    const [p] = await db.insert(photo).values({ smallKey: 'a', largeKey: 'b', width: 3, height: 4, purpose: 'equipo' }).returning();
    expect(p.originalKey).toBeNull();
    const [r] = await db.insert(profileChangeRequest).values({ teamMemberId: t.id, status: 'en_revision', bio: 'x' }).returning();
    expect(r.before).toBeNull();
  });
});
```

- [ ] **Step 2: Correrla y confirmar que falla.** `P test tests/schema-p3b.test.ts`. Debe fallar con errores de tipo o columnas que no existen.

- [ ] **Step 3: Agregar las columnas.** `ts` es el helper que ya existe en cada archivo de esquema.

En `user` (`src/db/schema/auth.ts`, después de `lastSignInAt`):

```ts
  /** Cuándo cambió o puso su contraseña por última vez (Mi cuenta). Vacío en las cuentas de antes de 0010. */
  passwordChangedAt: ts('password_changed_at'),
  /** Mi cuenta › Avisos por correo: "Cuando una coach propone un cambio". Solo cuenta si puede aprobar. */
  emailOnRequests: boolean('email_on_requests').notNull().default(true),
```

En `photo`, después de `largeKey`:

```ts
  /** La foto como se subió (enderezada, sin datos de la cámara, WebP, hasta 4096 px), para volver a recortarla. Vacío en las de antes de 0010. */
  originalKey: text('original_key'),
```

En `teamMember`, después de `visible`:

```ts
  /** "Quitar del equipo": deja de verse en el panel y sale de la página al publicar. No se borra. */
  removedAt: ts('removed_at'),
```

En `profileChangeRequest`, después de `rejectReason`. Agregar `jsonb` al import de `drizzle-orm/pg-core` si falta.

```ts
    /** Cómo estaba la ficha antes de aprobar y la versión que quedó: para "Deshacer la aprobación". */
    before: jsonb('before').$type<{ bio: string; certification: string; photoId: string | null; version: number }>(),
```

- [ ] **Step 4: Generar la migración.** Correr `P db:generate` y renombrar el archivo generado a `drizzle/0010_pendientes-p3.sql`. El `tag` de `_journal.json` tiene que coincidir con el nombre nuevo, como en la 0009. Revisar que el SQL solo tenga `ALTER TABLE … ADD COLUMN`.

- [ ] **Step 5: Correr la prueba y confirmar que pasa.** `P test tests/schema-p3b.test.ts tests/db.test.ts`, más `P exec tsc --noEmit`.

- [ ] **Step 6: Commit.**

```bash
git add src/db/schema drizzle tests/schema-p3b.test.ts
git commit -m "P3b: migración 0010 (contraseña, avisos por correo, quitar del equipo, original de la foto, deshacer aprobación)"
```

---

### Task 2: Mi cuenta: nombre, contraseña y sesiones

**Diseño:** `docs/diseno/p3/12-avisos.html`, vista "Mi cuenta" (estados de la barra "Estado:"), a 1440 y 390 px.

**Files:**
- Create: `src/lib/accounts/self.ts`
- Create: `src/app/panel/cuenta/actions.ts`, `src/app/panel/cuenta/name-form.tsx`, `src/app/panel/cuenta/password-form.tsx`, `src/app/panel/cuenta/sessions-card.tsx`
- Modify: `src/app/panel/cuenta/page.tsx`, `src/app/panel/cuenta/account-actions.tsx` (se quita `ChangePasswordButton`), `src/lib/auth.ts`
- Test: `tests/account-self.test.ts`, `tests/auth.test.ts` (agregar casos), `tests/e2e/cuenta.spec.ts` (nuevo)

**Servicio (`src/lib/accounts/self.ts`):**

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import type { Actor } from '@/lib/permissions/service';
import { parseInput } from '@/lib/validation';

// La misma regla que el nombre en Usuarios (src/lib/accounts/service.ts, nameSchema).
const nameInput = z.object({
  name: z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe tu nombre.').max(60, 'Tu nombre puede tener hasta 60 letras.'),
});

/** Mi cuenta › Guardar nombre. Solo el nombre de la cuenta; la ficha del equipo no cambia. */
export async function setMyName(db: DbOrTx, actor: Actor, raw: unknown): Promise<string> {
  const { name } = parseInput(nameInput, raw);
  if (name === actor.name) return name;
  await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, actor.id));
  await logAudit(db, { actorId: actor.id, action: 'cuenta.nombre', entity: 'cuenta', entityId: actor.id, summary: `Cambió su nombre de ${actor.name} a ${name}` });
  return name;
}

/** Lo que Better Auth no guarda: cuándo cambió la contraseña. Lo llaman los ganchos de src/lib/auth.ts. */
export async function markPasswordChanged(db: DbOrTx, userId: string, when = new Date()) {
  await db.update(user).set({ passwordChangedAt: when }).where(eq(user.id, userId));
}

export async function getAccountExtras(db: DbOrTx, userId: string) {
  const [u] = await db.select({ passwordChangedAt: user.passwordChangedAt, emailOnRequests: user.emailOnRequests }).from(user).where(eq(user.id, userId));
  return u ?? { passwordChangedAt: null, emailOnRequests: true };
}
```

- [ ] **Step 1: Escribir las pruebas que fallan,** en `tests/account-self.test.ts`:
  - `setMyName` cambia `user.name`, quita espacios y anota "Cambió su nombre de A a B";
  - con el mismo nombre no anota nada;
  - un nombre vacío lanza `UserFacingError` con "Escribe tu nombre.";
  - `markPasswordChanged` llena la fecha;
  - `getAccountExtras` devuelve `{ passwordChangedAt: null, emailOnRequests: true }` en una cuenta nueva.

  Se usan `createTestDb` y `makeMember` de `tests/helpers/db.ts`.

- [ ] **Step 2:** `P test tests/account-self.test.ts` falla, porque el módulo no existe.

- [ ] **Step 3: Implementar `self.ts`** como está arriba.

- [ ] **Step 4: Ganchos de Better Auth en `src/lib/auth.ts`.**
  - En `emailAndPassword.onPasswordReset`, en el mismo `update`, agregar `passwordChangedAt: new Date()`. Cubre la invitación (poner contraseña) y el restablecer.
  - En `hooks.after`, agregar:

    ```ts
    if (ctx.path === '/change-password' && !(ctx.context.returned instanceof Error)) {
      const id = ctx.context.session?.user.id;
      if (id) await markPasswordChanged(database, id);
    }
    ```

    `ctx.context.returned` es un `APIError` cuando la contraseña de ahora está mal. Confirmar el nombre exacto en los tipos de `better-auth/api` y, si es otro, usar el que corresponde.
  - En `rateLimit.customRules`, agregar `'/change-password': { window: 60, max: 5 }`, la misma cubeta que entrar.
  - En `tests/auth.test.ts`, agregar casos con `auth.api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers })` siguiendo cómo esa prueba ya abre sesión:
    - con la contraseña correcta llena `passwordChangedAt`;
    - con la incorrecta, no;
    - `revokeOtherSessions` borra la otra sesión.

- [ ] **Step 5: Acciones (`src/app/panel/cuenta/actions.ts`).**

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { setMyName } from '@/lib/accounts/self';

export async function setMyNameAction(name: string): Promise<ActionResult<string>> {
  const r = await runAction((actor) => setMyName(db, actor, { name }));
  if (r.ok) revalidatePath('/panel', 'layout'); // el nombre sale en el menú y en "Más"
  return r;
}
```

La contraseña y las sesiones se mandan desde el navegador con `authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })` y `authClient.revokeSessions()`, como hoy `signOut`. En "Ver como" la página no muestra esos formularios.

- [ ] **Step 6: Pantalla.** En `page.tsx`, la tarjeta "Tus datos" pasa a tener:
  - **`NameForm`:** campo con `LimitedField` (60), botón "Guardar nombre" que solo se activa si cambió, y el aviso "Listo, tu nombre quedó como …" con `toast.success`. El correo sigue con el texto del diseño: "Con este correo entras. Para cambiarlo, pídeselo a otra dueña." Para una coach dice "a una dueña".
  - **`PasswordForm`:**
    - Cerrado, dice "La cambiaste por última vez el {fecha larga}" con `formatDate` de `src/lib/dates.ts`, o "Aún no la has cambiado desde que entraste por primera vez." cuando la fecha está vacía. Debajo va el botón "Cambiar contraseña".
    - Abierto, trae dos campos con "Mostrar", "Contraseña de ahora" y "Contraseña nueva". La regla de la nueva sale de `passwordRules` (8 o más). El texto de ayuda es "8 letras o números, o más." Sin "al menos una letra y un número".
    - Botones "Guardar contraseña" y "Cancelar".
    - Errores:

      | Error | Dónde | Texto |
      |---|---|---|
      | 400 o `INVALID_PASSWORD` | bajo "Contraseña de ahora" | "Esa no es tu contraseña de ahora." |
      | 429 | toast | `TOO_MANY_ATTEMPTS` |
      | red | toast | `NETWORK_ERROR` |
      | más de 128 caracteres | — | el mismo texto que Poner contraseña |

    - Al guardar bien, se cierra el formulario, sale "Listo. Cambiaste tu contraseña y cerramos tu sesión en los demás dispositivos." y se hace `router.refresh()` para la fecha nueva.
  - **`SessionsCard`:** mantiene "Salir" (`SignOutButton`) y agrega "Cerrar en todos mis dispositivos". Ese botón abre el `ConfirmDialog` del kit:
    - título "¿Cerrar tu sesión en todos lados?";
    - texto "Sales de este teléfono o computadora y de todos los demás. Para volver, entra con tu contraseña.";
    - botones "Cerrar en todos" y "Cancelar".

    Después hace `authClient.revokeSessions()`, `router.replace('/entrar')` y `router.refresh()`.
  - En "Ver como", las tres tarjetas muestran solo texto, como hoy.

- [ ] **Step 7: e2e (`tests/e2e/cuenta.spec.ts`)** con la cuenta de prueba que use `helpers.ts`. Cambiar la contraseña toca datos compartidos, así que esos casos van en un solo proyecto: `test.skip(testInfo.project.name !== 'computadora')`, como en las demás pruebas que cambian datos.
  - Cambiar el nombre y verlo en el menú; después devolverlo.
  - Contraseña de ahora mal: sale "Esa no es tu contraseña de ahora."
  - Cambiar la contraseña y volverla a la original en la misma prueba, para no romper las demás.
  - "Cerrar en todos mis dispositivos" lleva a Entrar. Usar una cuenta propia de la prueba (`makeMember` del setup, o una cuenta creada en `preparar.setup.ts`), nunca la cuenta compartida de las demás pruebas.

- [ ] **Step 8:** `P test tests/account-self.test.ts tests/auth.test.ts`, `P exec tsc --noEmit` y `P lint`. Commit: "Mi cuenta: nombre, contraseña ahí mismo y cerrar en todos los dispositivos".

---

### Task 3: Ficha: "Qué es en LÜMA" y "Quitar del equipo"

**Diseño:** `docs/diseno/p3/05-ficha.html` y `04-equipo.html`.

**Files:**
- Modify: `src/lib/team/schemas.ts`, `src/lib/team/service.ts`, `src/lib/team/requests.ts` (solo `WithdrawReason` y su texto)
- Modify: `src/lib/publish/site.ts`, `src/lib/publish/revert.ts`, `src/lib/search.ts`, `src/lib/accounts/service.ts` (`listLinkableTeamMembers`)
- Modify: `src/app/panel/equipo/actions.ts`, `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/equipo/[id]/page.tsx`
- Test: `tests/team.test.ts`, `tests/publish-site.test.ts`, `tests/publish-revert.test.ts`, `tests/search.test.ts`, `tests/e2e/contenido.spec.ts`

**"Qué es en LÜMA" (`schemas.ts`):**

```ts
/** "Qué es en LÜMA": una sola lista que llena `kind` y `role` (la web lee los dos). */
export const TEAM_ROLES = { instructora: 'Instructora', fundadora: 'Co-Fundadora' } as const satisfies Record<TeamKind, string>;
export const roleOfKind = (kind: TeamKind) => TEAM_ROLES[kind];
```

`teamInput` deja de pedir `role` al navegador: lo calcula de `kind`. Así un navegador viejo no puede mandar un rol distinto.

```ts
export const teamInput = z
  .object({
    name: limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' }),
    certification: certificationField,
    bio: bioField,
    kind: z.enum(TEAM_KINDS, { error: 'Elige qué es en LÜMA.' }),
    photoId: photoIdField,
  })
  .transform((v) => ({ ...v, role: roleOfKind(v.kind) }));
```

- `TEAM_FIELD_LABELS` sigue teniendo `role` y `kind`, porque el registro de antes los usa:
  - `role` pasa a decir "lo que es en LÜMA";
  - `kind` también dice "lo que es en LÜMA";
  - en `editSummary` se quita el repetido cuando cambian los dos (filtrar `role` si también cambió `kind`).
- `TeamInput` y `TeamInputOutput` se siguen exportando.
- Hay que revisar a quien construye `teamInput` sin `role` en las pruebas o en la siembra (`seed.ts`, `import-photos.ts`):
  - la siembra escribe directo en la tabla, así que no le afecta;
  - si algo pasa `role` a `teamInput`, zod lo ignora.

- [ ] **Step 1: Pruebas que fallan,** en `tests/team.test.ts`:
  - `createTeamMember` con `kind: 'fundadora'` guarda `role: 'Co-Fundadora'`;
  - `updateTeamMember` de instructora a fundadora cambia los dos campos y anota "Cambió lo que es en LÜMA de Gaby" una sola vez;
  - `{ role: 'Otra' }` enviado se ignora.

- [ ] **Step 2:** fallan. **Step 3:** implementar. **Step 4:** pasan.

**Quitar del equipo (`service.ts`):**

```ts
export type RemoveUndo = { id: string };

/** "Quitar del equipo": deja de verse en el panel; sale de la página cuando se publique. Cierra su solicitud abierta y suelta su cuenta. */
export async function removeTeamMember(db: Db, actor: Actor, id: string, opts: { expectedVersion: number }): Promise<RemoveUndo & { name: string }> {
  assertCan(actor, 'equipo.editar');
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current || current.removedAt) throw new UserFacingError(NOT_FOUND);
    if (current.version !== opts.expectedVersion) throw new ConflictError();
    await withdrawOpenRequestForMember(tx, actor.id, { id, name: current.name }, 'ficha_quitada');
    await tx.update(teamMember).set({ removedAt: new Date(), userId: null, version: current.version + 1, updatedAt: new Date() }).where(eq(teamMember.id, id));
    await logAudit(tx, { actorId: actor.id, action: 'equipo.quitar', entity: 'equipo', entityId: id, fields: ['visible'], summary: `Quitó a ${current.name} del equipo` });
    return { id, name: current.name };
  });
}

/** Deshacer de "Quitar del equipo": la devuelve como estaba, sin volver a ligar la cuenta ni abrir solicitudes. */
export async function restoreTeamMember(db: DbOrTx, actor: Actor, id: string, opts: AuditOpt = {}) {
  assertCan(actor, 'equipo.editar');
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current) throw new UserFacingError(NOT_FOUND);
    if (!current.removedAt) return { version: current.version };
    const version = current.version + 1;
    await tx.update(teamMember).set({ removedAt: null, version, updatedAt: new Date() }).where(eq(teamMember.id, id));
    if (opts.audit !== false) await logAudit(tx, { actorId: actor.id, action: 'equipo.devolver', entity: 'equipo', entityId: id, fields: ['visible'], summary: `Devolvió a ${current.name} al equipo` });
    return { version };
  });
}
```

En `requests.ts`:
- agregar `'ficha_quitada'` a `WithdrawReason`;
- en `withdrawOpenRequestForMember`, avisarle a la coach, si sigue activa, con "Tu solicitud de cambio se cerró porque tu ficha ya no está en el equipo.";
- texto del registro: `Se retiró la solicitud de cambio de ${ficha.name} porque se quitó su ficha del equipo`.

**Dejar fuera las fichas quitadas.** Agregar `isNull(teamMember.removedAt)` en:
- `listTeam`;
- `getTeamMember`: devuelve `null` si está quitada, y la página `[id]` da `notFound()` como hoy;
- `buildPublicSite` (`site.ts`), junto a `visible = true`;
- `reorderTeam`: las ids esperadas y el candado ya leen de `listTeam` o de la tabla; revisar que una quitada no cuente;
- el buscador (`src/lib/search.ts`);
- `listLinkableTeamMembers`, `getMyProfile` y `linkedMember` en `requests.ts`: una coach con su ficha quitada queda "sin ficha ligada", lo que ya pasa porque `userId` quedó vacío;
- `createTeamMember`: el máximo de `sortOrder` puede incluir las quitadas, y no pasa nada.

**Regresar desde Publicar (`revert.ts`, caso `'visible'`):** una ficha quitada, sin publicar todavía, sale en Publicar como "… ya no sale en tu página", porque falta en `current.equipo`. Regresar manda `value: true`. En la rama que aplica `visible`, si la ficha tiene `removedAt`, se llama `restoreTeamMember(tx, actor, id, { audit: false })` antes de poner `visible: true`. Deshacer de ese Regresar (`value: false`) solo oculta, no vuelve a quitar. Anotarlo en el commit.

- [ ] **Step 5: Pruebas que fallan:**
  - `tests/team.test.ts`:
    - `removeTeamMember` la saca de `listTeam` y deja `userId` vacío;
    - cierra la solicitud abierta y le avisa a la coach;
    - con versión vieja da `ConflictError`;
    - `restoreTeamMember` la devuelve en su orden.
  - `tests/publish-site.test.ts`: una quitada no sale en `buildPublicSite`.
  - `tests/publish-revert.test.ts`: quitar, `diffSite` da "… ya no sale en tu página", y `revertChange` la devuelve con `removedAt` vacío.
  - `tests/search.test.ts`: no aparece.

- [ ] **Step 6:** implementar hasta que pasen.

- [ ] **Step 7: Acciones (`equipo/actions.ts`):**

```ts
export async function removeTeamMemberAction(id: string, expectedVersion: number): Promise<ActionResult<{ id: string; name: string }>> {
  const r = await runAction((actor) => removeTeamMember(db, actor, str(id), { expectedVersion: int(expectedVersion) }));
  if (r.ok) refresh();
  return r;
}

export async function restoreTeamMemberAction(id: string): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => restoreTeamMember(db, actor, str(id)));
  if (r.ok) refresh(id);
  return r;
}
```

- [ ] **Step 8: Pantalla (`team-member-form.tsx`).**
  - Los campos "Rol" y "Grupo" pasan a ser un `<select>` del kit con la etiqueta "Qué es en LÜMA" y las opciones de `TEAM_ROLES`, en el lugar del diseño, junto al Nombre. El estado del formulario guarda `kind`; la vista previa usa `roleOfKind(kind)`.
  - Debajo del interruptor "Mostrar en la página" va el botón "Quitar del equipo" (`variant="ghost"`, con el color de peligro del kit), solo en fichas que ya existen y con permiso `equipo.editar`.
  - Al tocarlo:
    1. si hay cambios sin guardar, se descartan primero;
    2. llama a `removeTeamMemberAction(id, version)`;
    3. con éxito, `router.push('/panel/equipo')` y `showUndo('Quitaste a ${name} del equipo. Sigue en tu página hasta que publiques.', () => restoreTeamMemberAction(id), 'Listo, ${name} volvió al equipo.')`;
    4. con choque, el mensaje de choque que ya usa la ficha.

- [ ] **Step 9: e2e en `tests/e2e/contenido.spec.ts`**, solo en `computadora`:
  - quitar una ficha creada por la misma prueba, ver que sale de la lista, tocar Deshacer y verla de vuelta;
  - "Qué es en LÜMA" cambia la tarjeta de la vista previa.

- [ ] **Step 10:** pruebas, `tsc` y `lint`. Commit: "Equipo: Qué es en LÜMA y Quitar del equipo".

---

### Task 4: Fotos: guardar la original y volver a recortar (servidor)

**Files:**
- Modify: `src/lib/photos/storage.ts` (`get` en la interfaz, el disco, la memoria y R2)
- Modify: `src/lib/photos/process.ts` (`processOriginal`), `src/lib/photos/service.ts` (`storePhoto` guarda la original; nuevo `recropPhoto`; `PhotoView.original`)
- Modify: `src/lib/maintenance/cleanup.ts` (borra también la original)
- Create: `src/app/api/fotos/acomodar/route.ts`
- Test: `tests/photos.test.ts`, `tests/cleanup.test.ts`

**Almacén (`storage.ts`):**

```ts
export interface PhotoStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Lee un archivo guardado. null si no está. */
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  url(key: string): string;
}
```

- **Disco:** `readFile` de la ruta de `diskPhotoPath`. Si da `ENOENT`, devuelve `null`.
- **Memoria:** `files.get(key) ?? null`.
- **R2:**
  - `GetObjectCommand` con el cliente que ya se arma en `getClient()`;
  - `Body.transformToByteArray()` y `Buffer.from(...)`;
  - si da `NoSuchKey`, devuelve `null`.

**Original (`process.ts`):**

```ts
const ORIGINAL = 4096;

/** La original que se guarda para volver a recortar: enderezada, sin datos de la cámara, WebP, hasta 4096 px. */
export function processOriginal(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  return oneAtATime(async () => {
    const out = await sharp(input, SHARP_OPTS).rotate().resize(ORIGINAL, ORIGINAL, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer({ resolveWithObject: true });
    return { data: out.data, width: out.info.width, height: out.info.height };
  });
}
```

Va después de `processPhoto`, que ya validó el archivo.

**Servicio (`service.ts`):**
- `storePhoto(db, storage, data, purpose, crop, actorId, opts?: { keepOriginal?: boolean })`:
  - con `keepOriginal` (por defecto `true`), después de procesar guarda `${id}-or.webp` con `processOriginal(data)` y escribe `originalKey`;
  - los scripts de carga (`import-photos.ts`) pasan `keepOriginal: true` también, porque así las fotos importadas de la web se pueden acomodar.
- **El recorte que llega es sobre la foto como la ve el navegador**, que es la original subida, no la reducida. Si la original se redujo a 4096 px, las coordenadas de un recorte posterior hechas sobre la original guardada ya están en su escala. Por eso `recropPhoto` siempre recorta la original **guardada**, y el recortador del navegador siempre carga esa misma imagen (`PhotoView.original`). No hay conversión de escalas.
- `PhotoView` gana `original: string | null` (la url de `originalKey`), y `photoViews` lo llena.
- La función de volver a recortar:

```ts
/** "Acomodar": otro recorte de una foto ya subida. Crea una foto nueva (la de antes sigue igual hasta que se deje de usar). */
export async function recropPhoto(db: DbOrTx, actor: Actor, storage: PhotoStorage, input: { photoId: string; crop: unknown }) {
  if (!isUuid(input.photoId)) throw new UserFacingError(PHOTO_GONE);
  const [row] = await db.select().from(photo).where(eq(photo.id, input.photoId));
  if (!row) throw new UserFacingError(PHOTO_GONE);
  const purpose = row.purpose as PhotoPurpose;
  if (!PHOTO_PURPOSES[purpose].anyOf.some((k) => actor.permissions.has(k))) throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a una dueña.');
  const parsed = cropSchema.safeParse(input.crop);
  if (!parsed.success) throw new UserFacingError(BAD_CROP);
  // Sin original (fotos de antes de 0010): se recorta la versión grande; solo se puede acercar.
  const source = await storage.get(row.originalKey ?? row.largeKey);
  if (!source) throw new UserFacingError(PHOTO_GONE);
  const out = await processPhoto(source, PHOTO_PURPOSES[purpose].shape, parsed.data);
  const id = randomUUID();
  const smallKey = `${id}-sm.webp`;
  const largeKey = `${id}-lg.webp`;
  await storage.put(largeKey, out.large, 'image/webp');
  await storage.put(smallKey, out.small, 'image/webp');
  // La foto nueva comparte la original: así se puede volver a acomodar desde lo mismo.
  await db.insert(photo).values({ id, smallKey, largeKey, originalKey: row.originalKey, width: out.width, height: out.height, purpose, createdBy: actor.id });
  return { id, url: storage.url(smallKey), large: storage.url(largeKey), original: row.originalKey ? storage.url(row.originalKey) : storage.url(largeKey) };
}
```

`MIN_SHORT_SIDE` (600) se revisa igual: si se acerca demasiado sale el mensaje de "quedó muy chica".

**Limpieza (`cleanup.ts`):** como varias fotos comparten la original, `deletePhotoIfUnused` borra `originalKey` solo si ninguna otra fila de `photo` usa la misma `original_key`. Va en la misma transacción, después de borrar la fila.

**Ruta `src/app/api/fotos/acomodar/route.ts`:**
- copia la forma de `src/app/api/fotos/route.ts`: sesión, `assertWritable`, `uploadAllowed`;
- el cuerpo es JSON `{ photoId, recorte }`, de 4 KB como máximo;
- llama a `recropPhoto` y responde `ActionResult<{ id, url, large, original }>`.

- [ ] **Step 1: Pruebas que fallan,** en `tests/photos.test.ts`, con `memoryStorage()` y las imágenes de `tests/helpers/images.ts`:
  - `storePhoto` guarda tres archivos (`-sm`, `-lg`, `-or`) y `originalKey`;
  - la original no trae EXIF (`sharp(buf).metadata()` sin `exif`);
  - una imagen de 5000 px queda en 4096;
  - `recropPhoto` crea una foto nueva con otra forma de recorte y la misma `originalKey`;
  - sin original, usa `largeKey`;
  - sin permiso, lanza el error;
  - un recorte inválido da `BAD_CROP`;
  - `memoryStorage().get` devuelve lo guardado o `null`.

  En `tests/cleanup.test.ts`: dos fotos con la misma original; al borrar una, la original sigue; al borrar las dos, se va.

- [ ] **Step 2:** fallan. **Step 3:** implementar. **Step 4:** pasan (`P test tests/photos.test.ts tests/cleanup.test.ts tests/import-photos.test.ts`).

- [ ] **Step 5:** `tsc` y `lint`. Commit: "Fotos: guardar la original y volver a recortar (servidor)".

---

### Task 5: Avisos: filtros Todos y Sin leer

**Diseño:** `docs/diseno/p3/12-avisos.html`, vista "Avisos": chips `Todos` y `Sin leer N`, y el estado "Todo leído".

**Files:**
- Modify: `src/app/panel/avisos/page.tsx`
- Create: `src/app/panel/avisos/filter-chips.tsx`
- Test: `tests/e2e/avisos.spec.ts`

- [ ] **Step 1: Leer el filtro.** La página recibe `searchParams: Promise<{ ver?: string }>`, con `const onlyUnread = (await searchParams).ver === 'sin-leer'`. Se filtra lo que ya trae `listNotifications(db, member.id, 50)` con `items.filter((i) => !i.readAt)`.
- [ ] **Step 2: Chips (`filter-chips.tsx`, componente de servidor).**
  - Son dos `<Link>` con la apariencia del chip del kit (`00-kit.html`, `.chip`, `aria-pressed` en el diseño); en el código, `aria-current="page"` en el elegido:
    - "Todos" lleva a `/panel/avisos`;
    - "Sin leer" lleva a `/panel/avisos?ver=sin-leer` y muestra el número de sin leer.
  - Van con `scroll={false}`.
  - Solo salen si hay al menos un aviso.
- [ ] **Step 3: Vacíos.**
  - "Sin leer" vacío muestra el `EmptyState` con el texto del estado "Todo leído" del diseño, y el botón "Ver todos" lleva a `/panel/avisos`.
  - "Todos" vacío se queda como hoy ("Todo en calma.").
- [ ] **Step 4: e2e en `avisos.spec.ts`:**
  - con un aviso sin leer, tocar "Sin leer" muestra solo ese y la dirección termina en `?ver=sin-leer`;
  - al recargar sigue el filtro;
  - "Marcar todo como leído" deja "Todo leído".
- [ ] **Step 5:** `tsc` y `lint`. Commit: "Avisos: filtros Todos y Sin leer".

---

### Task 6: Solicitud: "Aprobado", "Mensaje mandado" y deshacer la aprobación

**Diseño:** `docs/diseno/p3/10-solicitud.html`, estados "Aprobado" y "Mensaje mandado".

**Files:**
- Modify: `src/lib/team/requests.ts` (`approveProfileChange` guarda `before`; respuesta a la coach con `refId`; nuevo `undoApproval`; nuevo `approvalUndoBlocker`)
- Modify: `src/app/panel/equipo/actions.ts` (`undoApprovalAction`)
- Modify: `src/app/panel/equipo/solicitudes/[id]/page.tsx`, `src/app/panel/equipo/solicitudes/[id]/request-review.tsx`
- Create: `src/app/panel/equipo/solicitudes/[id]/answered.tsx`
- Test: `tests/requests.test.ts`, `tests/e2e/solicitudes.flujo.ts`

**Servicio:**

1. **Respuesta a la coach con `refId`.** `answerCoach(tx, r, message)` pasa a avisar con `refId: \`respuesta:${r.id}\``. Así se puede borrar ese aviso al deshacer.
2. **`approveProfileChange` guarda `before`.** Cuando `anyChange`, en el mismo `update` de la solicitud, agrega:

   ```ts
   before: { bio: m.bio, certification: m.certification, photoId: m.photoId, version: m.version + 1 }
   ```

   `version` es la que queda después de aprobar.
3. **Por qué no se puede deshacer** (`null` si sí se puede):

```ts
const UNDO_CHANGED = 'Ya no se puede deshacer: el perfil cambió después de aprobarlo.';
const UNDO_PUBLISHED = 'Ya no se puede deshacer: el cambio ya se publicó.';
const UNDO_NEW_REQUEST = 'Ya no se puede deshacer: la coach mandó otra propuesta.';
const UNDO_NOTHING = 'Esta aprobación no cambió nada, así que no hay nada que deshacer.';

export async function approvalUndoBlocker(db: DbOrTx, r: Row, m: { version: number }): Promise<string | null> {
  if (r.status !== 'aprobada') return UNDO_NOTHING;
  if (!r.before) return UNDO_NOTHING;
  if (m.version !== r.before.version) return UNDO_CHANGED;
  const last = await lastDone(db); // src/lib/publish/service.ts
  const run = await running(db);
  const after = (d?: { startedAt: Date } | null) => !!d && !!r.reviewedAt && d.startedAt >= r.reviewedAt;
  if (after(last) || after(run)) return UNDO_PUBLISHED;
  if (await hasOpenRequest(db, r.teamMemberId)) return UNDO_NEW_REQUEST;
  return null;
}
```

   Revisar en `src/lib/publish/service.ts` el nombre exacto del campo de inicio en la fila que devuelven `lastDone` y `running`, y usarlo.

4. **Deshacer la aprobación:**

```ts
export async function undoApproval(db: Db, actor: Actor, id: string) {
  assertCan(actor, 'perfil.aprobar');
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  await db.transaction(async (tx) => {
    const [r0] = await tx.select({ teamMemberId: profileChangeRequest.teamMemberId }).from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
    if (!r0) throw new UserFacingError(NOT_FOUND);
    // Orden de bloqueo: ficha y después solicitud.
    const [m] = await tx.select().from(teamMember).where(eq(teamMember.id, r0.teamMemberId)).for('update');
    const [r] = await tx.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id)).for('update');
    if (!m || !r) throw new UserFacingError(NOT_FOUND);
    const blocker = await approvalUndoBlocker(tx, r, m);
    if (blocker) throw new UserFacingError(blocker);
    const b = r.before!;
    await tx.update(teamMember).set({ bio: b.bio, certification: b.certification, photoId: b.photoId, version: m.version + 1, updatedAt: new Date() }).where(eq(teamMember.id, m.id));
    await tx.update(profileChangeRequest).set({ status: 'en_revision', reviewedBy: null, reviewedAt: null, before: null, updatedAt: new Date() }).where(eq(profileChangeRequest.id, r.id));
    await tx.delete(notification).where(eq(notification.refId, `respuesta:${r.id}`));
    await notifyUsers(tx, await approverIds(tx, r.requestedBy ?? undefined), { message: `${m.name} pidió cambiar ${joinEs(requestChanges(r))}`, href: reviewHref(r.id), refId: r.id });
    await logAudit(tx, { actorId: actor.id, action: 'perfil.deshacer_aprobacion', entity: 'equipo', entityId: m.id, fields: ['bio', 'certification', 'photo'], summary: `Deshizo la aprobación del cambio de ${m.name}` });
  });
}
```

   - Importar `notification` del esquema y `lastDone` y `running` de `src/lib/publish/service.ts`.
   - Si eso crea un import circular (`publish/service` importa algo de `team`), mover la consulta de la última publicación a una función pequeña en `src/lib/publish/history.ts` y anotarlo en el commit.
   - La bio y la certificación se devuelven solo si estaban en la propuesta; `before` guarda las de la ficha, así que devolver las tres es correcto.

5. **`getRequestForReview`** devuelve además `undoBlocker: await approvalUndoBlocker(db, r, m)` cuando la solicitud está `aprobada`, y `reviewerName` (el nombre de `reviewedBy`).

- [ ] **Step 1: Pruebas que fallan,** en `tests/requests.test.ts`:
  - aprobar guarda `before`;
  - `undoApproval` devuelve la ficha y deja la solicitud `en_revision`, sin `reviewedAt`;
  - borra el aviso "Aprobaron tu cambio…" de la coach y vuelve a avisar a quienes aprueban;
  - con la ficha cambiada después da `UNDO_CHANGED`;
  - con una publicación empezada después da `UNDO_PUBLISHED`; se crea una fila de publicación como en `tests/publish-service.test.ts`;
  - una aprobación sin cambios da `UNDO_NOTHING`;
  - sin permiso da error.
- [ ] **Step 2:** fallan. **Step 3:** implementar. **Step 4:** pasan.
- [ ] **Step 5: Acción.**

```ts
export async function undoApprovalAction(id: string): Promise<ActionResult<void>> {
  const r = await runAction((actor) => undoApproval(db, actor, str(id)));
  if (r.ok) refresh();
  return r;
}
```

- [ ] **Step 6: Pantallas.**
  - En `request-review.tsx`, después de aprobar o pedir un ajuste con éxito, se hace `router.refresh()` en lugar de `router.push('/panel/equipo')`, y se quita el `toast.success`: la pantalla misma lo dice.
  - En `page.tsx`, `CLOSED` se queda solo para `retirada`. `aprobada` y `rechazada` muestran `<Answered …/>`.
  - `answered.tsx` es un componente de cliente para el botón de deshacer.
  - **Aprobada:**
    - título "Aprobado. *Gracias.*", con `em.hl`;
    - texto: "El perfil nuevo de {nombre} se sumó a tus cambios sin publicar. Ella ya recibió el aviso.";
    - la tarjeta aprobada (`TeamCard` de `web-preview`, como en la revisión);
    - botón principal "Revisar y publicar N cambios", que lleva a `/panel/publicar`; N sale de `pendingChangesCached`, y con 0 dice "Ver Publicar";
    - "Volver al equipo";
    - "Deshacer la aprobación" (`variant="ghost"`), solo si `undoBlocker` es `null`. Si no, va el texto de `undoBlocker` en gris.
    - Al deshacer: `undoApprovalAction`, `toast('Deshiciste la aprobación. La solicitud sigue por revisar.')` y `router.refresh()`. La página vuelve a la revisión.
  - **Rechazada:**
    - título "Mensaje *mandado.*";
    - texto: "{nombre} recibió tu mensaje y puede ajustar su propuesta. Su perfil en tu página se queda como estaba.";
    - "Le escribiste", con `rejectReason` en una cita;
    - "Volver al equipo".
- [ ] **Step 7: e2e en `solicitudes.flujo.ts`.** Seguir el flujo que ya hay; la coach propone y la dueña revisa:
  - aprobar muestra "Aprobado." y "Deshacer la aprobación";
  - deshacer regresa a la revisión;
  - aprobar otra vez, pedir un ajuste en otra solicitud y ver "Mensaje mandado." con el texto escrito.
- [ ] **Step 8:** pruebas, `tsc` y `lint`. Commit: "Solicitudes: Aprobado, Mensaje mandado y deshacer la aprobación".

---

### Task 7: Armazón como el diseño

**Diseño:** el `.side` y el `.top` de cualquier pantalla (por ejemplo `docs/diseno/p3/05-ficha.html`), y "Más" en celular (`12-avisos.html`).

**Files:**
- Modify: `src/components/shell/side-nav.tsx`, `src/components/shell/top-bars.tsx`, `src/components/shell/shell.tsx`, `src/components/shell/more-sheet.tsx`, `src/components/shell/command-palette.tsx` (solo si hace falta para el lugar nuevo)
- Modify: los `md:` que quieren decir "computadora con menú" en `src/components/shell/*`, `src/components/kit/save-bar.tsx`, `src/components/kit/sheet.tsx`, `src/components/publish/publish-float.tsx`, `src/app/globals.css` (`@media (width < 48rem)` de la línea 88)
- Test: `tests/nav.test.ts` (si cambia `nav-items`), `tests/e2e/inicio.spec.ts`, `tests/e2e/accesibilidad.spec.ts`

- [ ] **Step 1: Frontera de 1024 px.**
  - En los archivos de la lista, cambiar `md:` por `lg:` donde la clase decide si hay menú lateral o barra de abajo: la cuadrícula de `shell.tsx`, `SideNav`, `DesktopTopBar`, `PhoneHeader`, `PhoneBottom`, el `--bottom-h` de `globals.css` (pasa a `width < 64rem`), la barra de guardar y la tarjeta flotante de Publicar.
  - **No** se cambian los `md:` de las pantallas que solo acomodan su contenido (`src/app/panel/**`, `web-preview`, `ui/button`, `ui/card`). Esos siguen como están.
  - Revisar a 800 px y a 1100 px, con la letra normal y la "Más grande", que no se vean juntos el menú y la barra de abajo, ni ninguno de los dos falte.
- [ ] **Step 2: Menú lateral.**
  - El `<p>` del lema pasa a decir "Panel del equipo". El texto "Pilates • Coffee • Nutrition" no queda en ningún lado del código del panel; `grep -rn "Coffee" src` solo puede encontrar la vista previa de la web.
  - Se quita `<CommandPalette />` del menú.
  - Antes del enlace de la persona, agregar el enlace del diseño:

```tsx
<a
  href={SITE_URL}
  target="_blank"
  rel="noopener"
  className="flex min-h-11 items-center gap-3 rounded-[var(--r-m)] px-3 font-medium text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
>
  <ExternalLink className="size-5 shrink-0" aria-hidden />
  <span>Ver mi página</span>
  <span className="sr-only">(se abre en otra pestaña)</span>
</a>
```

  `SITE_URL` sale de donde el panel ya arma el enlace a la web (buscar `lumapilates.mx` en `src/lib`). Si no existe, crear `export const SITE_URL = 'https://lumapilates.mx'` en `src/lib/site-url.ts` y anotarlo.
- [ ] **Step 3: Barra de arriba (`DesktopTopBar`).** El orden es: migas, espacio, el botón del buscador ("Buscar o ir a…" con `kbd` Ctrl K, o ⌘K en Mac, como el `.kbtn` del diseño), `PublishPill` y campanita.
  - `CommandPalette` ya trae su botón y el atajo: se monta aquí.
  - El atajo de teclado tiene que seguir funcionando en todas las páginas de computadora, una sola vez: no montar dos `CommandPalette`.
- [ ] **Step 4: Celular.** En `more-sheet.tsx`, agregar "Ver mi página · lumapilates.mx" con el mismo enlace, como renglón de la lista, antes de "Salir" si lo hay.
- [ ] **Step 5: e2e.**
  - En `inicio.spec.ts`, ajustar lo que buscaba el buscador dentro del menú.
  - Agregar un caso: en `computadora`, la barra de arriba tiene "Buscar o ir a…" y el menú tiene "Ver mi página", con `href` a la web y `target="_blank"`.
  - Agregar otro: en `telefono`, "Más" tiene "Ver mi página".
- [ ] **Step 6:** `P test tests/nav.test.ts`, `tsc` y `lint`. Commit: "Armazón: buscador arriba, menú desde 1024 px, Ver mi página y Panel del equipo".

---

### Task 8: Motion para reordenar el equipo

**Files:**
- Modify: `package.json` y `pnpm-lock.yaml` (`P add motion`)
- Modify: `src/app/panel/equipo/use-team-order.ts` (se quita `listFlip` y `useFlip`), `src/app/panel/equipo/team-list.tsx`
- Test: `tests/e2e/contenido.spec.ts` (el reordenar de hoy tiene que seguir pasando)

- [ ] **Step 1: Instalar.** `P add motion`, con una versión de hace dos semanas o más; fijarla exacta en `package.json`. Confirmar que `P build` no se queja.
- [ ] **Step 2: Cambiar el FLIP a mano por Motion.**
  - En `team-list.tsx`, cada fila que hoy lleva `data-k` pasa a ser `motion.li` (de `motion/react`) con `layout` y `transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}`. Usar el `easing` que hoy usa `useFlip`, copiado tal cual.
  - El destello de la fila movida (una animación CSS) se queda.
  - Con `prefers-reduced-motion`, se envuelve la lista en `<MotionConfig reducedMotion="user">`.
  - Al arrastrar, la fila que se arrastra no debe animarse dos veces. Hoy `flipList` es `false` al arrastrar: mantener ese caso con `layout={dragging ? false : true}` en esa fila, o lo que logre lo mismo.
- [ ] **Step 3:** Quitar de `use-team-order.ts` `useFlip`, `capture` y lo que ya no se use. El hook devuelve lo mismo, menos el `ref` del FLIP.
- [ ] **Step 4:** Revisar a mano en `P dev` que mover con flechas y arrastrar se ve igual que antes. Commit: "Equipo: reordenar con Motion en lugar del FLIP a mano".

---

### Task 9: Correo cuando una coach propone un cambio (ola 3)

**Files:**
- Modify: `src/lib/email/templates.ts` (`requestEmail`), `scripts/vista-correos.ts`
- Modify: `src/lib/team/requests.ts` (`submitProfileChange` manda el correo después de guardar)
- Modify: `src/lib/accounts/self.ts` (`setEmailOnRequests`), `src/app/panel/cuenta/actions.ts`, `src/app/panel/cuenta/page.tsx`
- Create: `src/app/panel/cuenta/request-email-toggle.tsx`
- Test: `tests/email.test.ts` (la plantilla), `tests/requests.test.ts` (a quién y cuándo), `tests/account-self.test.ts` (el interruptor)

**Plantilla:**

```ts
export function requestEmail(opts: { name: string; coach: string; changes: string[]; url: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const what = joinEs(opts.changes);
  const subject = `${opts.coach} propone un cambio a su perfil`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Quiere cambiar ${what}. Revísalo cuando puedas para que no se quede esperando.`,
      eyebrow: 'Equipo',
      heading: subject,
      intro: [`Hola, ${opts.name}: ${opts.coach} quiere cambiar ${what} de su perfil en la página. Nada cambia hasta que lo apruebes y publiques.`],
      button: { label: 'Revisar la propuesta', url: opts.url },
      after: ['Puedes aprobarlo tal cual, ajustarlo o pedirle un cambio.'],
      fallbackLink: true,
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque en tu cuenta de LÜMA tienes encendido "Cuando una coach propone un cambio". Lo apagas en Mi cuenta.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}
```

`joinEs` sale de `@/lib/text`. Si `renderEmail` pide `help` o algún otro campo obligatorio, se llena en el mismo tono.

**Cuándo y a quién (`requests.ts`):**
- En `submitProfileChange`, la transacción devuelve además los destinatarios, **solo en una propuesta nueva** (`replaced: false`):

  ```ts
  const recipients = await tx
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(and(inArray(user.id, approvers), eq(user.emailOnRequests, true)));
  ```

  `approvers` ya excluye a quien la mandó y solo trae cuentas activas.
- Después de que la transacción termina, se manda un correo a cada destinatario con `sendEmail` y `requestEmail`:
  - la url es `${authBaseUrl() ?? 'http://localhost:3000'}/panel/equipo/solicitudes/${id}`;
  - el pie sale de `loadEmailFooter(db)` y las imágenes de `emailAssetsBase()`.
- Cada envío va en `try/catch`: si falla, `console.error('[correo] no salió el aviso de solicitud …', err)` y la propuesta sigue guardada. No se hace `await` de todos juntos en la respuesta a la coach: se usa `after()` de `next/server` desde la acción, o `void Promise.allSettled(...)`, lo que siga el patrón del repo.
- Para poder probarlo, `submitProfileChange(db, actor, raw, deps = { send: sendEmail })` recibe el envío como dependencia, igual que `InviteDeps` en `src/lib/accounts/service.ts`.

**Interruptor:**
- En `self.ts`: `setEmailOnRequests(db, actor, on: boolean)`. Revisa `assertCan(actor, 'perfil.aprobar')`, guarda y devuelve `on`.
- La acción es `setEmailOnRequestsAction(on)`.
- En la página, la tarjeta "Avisos por correo" sale solo si `can(member, 'perfil.aprobar')` y no es "Ver como". Lleva un interruptor (el `Switch` del kit) con:
  - título "Cuando una coach propone un cambio";
  - texto "Para que no se quede esperando.".
- Al cambiar se guarda al momento y sale `showUndo`:
  - al encenderlo: "Te avisaremos por correo cuando una coach proponga un cambio.";
  - al apagarlo: "Ya no te llegará correo cuando una coach proponga un cambio.";
  - Deshacer manda el valor contrario.
- Mientras guarda, el interruptor queda deshabilitado: es la lección de Usuarios en P3.

- [ ] **Step 1: Pruebas que fallan:**
  - `requestEmail` trae el asunto, el botón con la url y el texto de la razón;
  - `submitProfileChange` nuevo llama a `send` una vez por cada aprobadora con el interruptor encendido;
  - no le manda a quien lo apagó, ni a la autora, ni a una cuenta desactivada;
  - corregir una propuesta abierta no manda nada;
  - si `send` falla, la solicitud igual queda;
  - `setEmailOnRequests` sin permiso da error.
- [ ] **Step 2:** fallan. **Step 3:** implementar. **Step 4:** pasan (`P test tests/email.test.ts tests/requests.test.ts tests/account-self.test.ts`).
- [ ] **Step 5:** Agregar `'aviso-solicitud': requestEmail({ name: 'Ximena', coach: 'Gaby', changes: ['la presentación', 'la foto'], url: 'https://app.lumapilates.mx/panel/equipo/solicitudes/abc', footer, assetsBase })` a `scripts/vista-correos.ts`. Correr `P correos:vista` y abrir `.correos-vista/aviso-solicitud.html` para revisarlo. No se manda ningún correo real.
- [ ] **Step 6: e2e en `cuenta.spec.ts`:** la dueña ve el interruptor y la coach no lo ve.
- [ ] **Step 7:** `tsc` y `lint`. Commit: "Avisos por correo: cuando una coach propone un cambio".

---

### Task 10: "Acomodar" en Ficha y Galería (ola 3)

**Diseño:** `docs/diseno/p3/05-ficha.html`, estado "Acomodar la foto". `06-galeria.html` tiene el botón "Acomodar".

**Files:**
- Modify: `src/components/photo-picker.tsx` (modo "acomodar" con una foto ya subida)
- Modify: `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/galeria/gallery-editor.tsx`
- Test: `tests/e2e/contenido.spec.ts`

- [ ] **Step 1: Recortador.** `PhotoPicker` gana una forma de abrirse con una foto que ya está: `recrop?: { photoId: string; src: string; hasOriginal: boolean }`.
  - Abre el mismo diálogo del recortador con `src`, que es la `original` de `PhotoView`, sin pedir archivo.
  - Si `hasOriginal` es `false`, muestra el texto "Esta foto se subió antes de poder acomodarla: puedes acercarla, pero no alejarla." Así el zoom mínimo es 1 y la foto llena el recuadro, que ya es lo que hace hoy.
  - Botones:
    - "Usar así" manda `POST /api/fotos/acomodar` con `{ photoId, recorte }` y devuelve la foto nueva por el mismo `onChange` que una subida;
    - "Cancelar" cierra;
    - "Volver a como estaba" deja el recorte en el centro y el zoom en 1.
  - Los mensajes de error son los de la subida.
- [ ] **Step 2: Ficha.** Sobre la foto va el botón "Acomodar", que solo sale si hay foto.
  - "Usar así" cambia la foto del formulario: queda como cambio sin guardar, con la barra.
  - Sale `showUndo('Foto acomodada.', async () => { volver a la foto de antes en el formulario; return { ok: true, data: undefined }; })`.
- [ ] **Step 3: Galería.** Lo mismo en el lugar elegido del mosaico, con el botón "Acomodar" del diseño.
- [ ] **Step 4: e2e en `contenido.spec.ts`, solo en `computadora`.** Abrir "Acomodar" en una ficha, mover con las flechas del teclado, "Usar así", ver la barra de guardar y Deshacer; con Deshacer vuelve la foto de antes.
- [ ] **Step 5:** `tsc` y `lint`. Commit: "Ficha y Galería: Acomodar la foto".

---

### Task 11: Un solo Descartar y el tiempo del aviso (ola 4)

**Files:**
- Modify: `src/components/kit/undo-toast.ts`
- Modify: `src/app/panel/estudio/use-studio-form.ts` (si su `undoable` no usa `showUndo`), `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/galeria/gallery-editor.tsx`, `src/app/panel/mi-perfil/my-profile.tsx`
- Test: `tests/undo-toast.test.ts`, `tests/e2e/contenido.spec.ts`

**El tiempo sigue donde iba (`undo-toast.ts`).** Cada aviso guarda cuánto le queda:

```ts
type Active = { message: string; action: { label: string; onClick: () => void }; left: number; startedAt: number };

function issue(id: string, a: Active, duration: number) {
  a.startedAt = Date.now();
  toast(a.message, { id, duration, action: a.action, onDismiss: () => forget(id), onAutoClose: () => forget(id) });
}

export function pauseUndoToasts() {
  if (paused) return;
  paused = true;
  const now = Date.now();
  for (const [id, a] of active) {
    a.left = Math.max(1000, a.left - (now - a.startedAt));
    issue(id, a, Infinity);
  }
}

export function resumeUndoToasts() {
  if (!paused) return;
  paused = false;
  for (const [id, a] of active) issue(id, a, a.left);
}
```

- `showUndo` empieza cada aviso con `left: UNDO_MS`.
- Al pausar, se le resta lo que ya corrió, con un mínimo de 1 s para que no desaparezca de golpe al salir.
- El cursor lo sigue pausando sonner, que ya reanuda con lo que faltaba.
- El comentario de arriba se actualiza: "El foco salió del aviso: sigue con lo que le quedaba."

**Un solo Descartar.** En las cuatro pantallas, `onDiscard` hace lo mismo:

```ts
showUndo('Descartaste tus cambios.', async () => { /* devolver lo escrito */ return { ok: true, data: undefined }; }, 'Listo, volvieron tus cambios.');
```

- **Ficha y Galería:** cambiar el `toast(...)` con `action` por `showUndo`.
- **Mi perfil:** su `discard()` hoy no avisa. Guarda lo escrito antes de descartar y llama a `showUndo` igual.
- **Estudio:** si su `undoable` ya usa `showUndo`, solo se revisa que el texto final sea el mismo.
- Deshacer devuelve lo escrito como cambio sin guardar: la barra vuelve a salir. No guarda nada.

- [ ] **Step 1: Pruebas que fallan,** en `tests/undo-toast.test.ts`, con los temporizadores falsos de vitest y el doble de `sonner` que ya use esa prueba:
  - mostrar, avanzar 3 s, pausar, avanzar 10 s, reanudar: la última llamada a `toast` lleva `duration` de unos 4000 ms, no 7000;
  - pausar al segundo 6.5 deja 1000.
- [ ] **Step 2:** fallan. **Step 3:** implementar. **Step 4:** pasan.
- [ ] **Step 5:** Cambiar las cuatro pantallas.
- [ ] **Step 6: e2e en `contenido.spec.ts`.** En Ficha, Galería y Mi perfil (con la cuenta de coach que ya usa `publicar-coach.spec.ts`): escribir, Descartar, ver "Descartaste tus cambios.", tocar Deshacer y ver lo escrito otra vez con la barra de guardar.
- [ ] **Step 7:** `tsc` y `lint`. Commit: "Descartar igual en todas las pantallas; el aviso sigue su tiempo al perder el foco".

---

### Task 12: Verificación final y entrega (ola 5)

**Files:**
- Modify: `README.md` (Mi cuenta, avisos por correo, Acomodar y originales en R2)
- Modify: `docs/superpowers/plans/2026-11-19-rediseno-p3.md` (marcar lo que se cerró), `../HOJA-DE-RUTA.md` (sección 1.1: marcar hecho, dejar solo lo que falte)
- Modify: este plan (sección "Pendientes que salieron al ejecutar P3b")

- [ ] **Step 1: El coordinador corre todo:**
  - `P lint`;
  - `P exec tsc --noEmit`;
  - `P test`;
  - `P test:e2e`;
  - `P build`;
  - `P fidelidad` (con `WEB_DIR` si hace falta);
  - y además que `git log --format=%B main..HEAD | grep -ci claude` dé 0.

  Todo tiene que pasar; lo que falle se arregla antes de seguir.
- [x] **Step 2: Accesibilidad.** `tests/e2e/accesibilidad.spec.ts` recorre también Mi cuenta (con el formulario de contraseña abierto), Avisos con "Sin leer", la solicitud aprobada y el recortador abierto. Si falta alguna, agregarla.
- [x] **Step 3: Capturas.** A 1440 y 390 px, de Mi cuenta, Ficha, Solicitud aprobada, Avisos y el armazón, junto a su HTML de `docs/diseno/p3/`. Se pueden reutilizar los scripts de capturas de P3. Anotar en el plan las diferencias que queden.
- [x] **Step 4: Documentos.** Actualizar los que están en la lista de Files de arriba, y la memoria de permisos (`luma-permisos`) si una pantalla cambió lo que muestra según el permiso.
- [ ] **Step 5:** Commit: "P3b: verificación final, README y pendientes".
- [x] **Step 6: Entrega.**
  - Avisar al usuario que está listo para revisarlo en local:
    - `P db:migrate` aplica la 0010;
    - luego `P dev`, con la cuenta local;
    - el correo nuevo se revisa con `P correos:vista`.
  - **No** se une a main ni se sube sin su OK: el push a main despliega y migra en Railway en ese momento.

---

## Pendientes que salieron al ejecutar P3b

Ninguno impide usar el panel.

### Fotos
- **Dos limpiezas a la vez** (la diaria y `pnpm limpiar` al mismo tiempo) pueden dejar una original sin borrar en R2: cada una ve que la otra foto todavía la comparte. Ocupa espacio, no rompe nada; una limpieza posterior no la vuelve a encontrar porque ya no hay fila que la nombre.
- **`get` del almacén de R2 no tiene tope de tamaño:** lee el archivo entero en memoria. Hoy solo lee originales que el propio servidor guardó (hasta 4096 px en WebP), pero conviene ponerle un tope.
- **`/api/fotos/acomodar` no tiene pruebas propias** de la ruta (permisos, tamaños, errores); se prueba por el servicio y por el e2e de Acomodar.
- **La foto "de antes" de una solicitud aprobada queda protegida de la limpieza para siempre** (y su original), aunque ya no se pueda deshacer la aprobación. Conviene soltarla cuando deshacer ya no sea posible (al publicar o al cambiar la ficha).
- **Las fotos subidas antes de 0011 no tienen recorte guardado:** al acomodarlas abren centradas, no donde estaban. Las de antes de 0010 tampoco tienen original y solo se pueden acercar.
- **Galería acomoda en la hoja** del espacio, no dentro del mosaico como en el diseño (`06-galeria.html`).

### Solicitudes
- **Publicar justo mientras alguien deshace una aprobación:** la web puede llevarse lo aprobado. La siguiente publicación lo corrige, porque la ficha ya volvió a como estaba.
- **Deshacer se bloquea si la coach propone justo lo que ya está publicado**. Es el lado seguro: no se pierde nada, solo no sale el botón.

### Armazón y pantallas
- **Entre 1024 y 1279 px el buscador de la barra de arriba muestra solo la lupa y Ctrl K**, sin el texto "Buscar o ir a…".
- **En Usuarios, las listas tomaron el estilo compartido del select**: cambió su aspecto sin que se pidiera.
- **En Publicar y en Agregar al equipo, el grupo dice "Co-Fundadora"** (el texto de "Qué es en LÜMA").
- **"Ver como" en Mi cuenta:** el e2e usa una coach, que no tiene el interruptor de correo, así que no distingue si la regla de "Ver como" lo esconde o si es el permiso.
- **Aviso con Deshacer:** si sonner pausa por el cursor, el tiempo que se descuenta puede ser de más; por eso el aviso queda al menos 1 s.

### Diferencias contra los diseños (capturas del 20-nov)
Capturas a 1440 y 390 px de Mi cuenta (cerrada y con la contraseña abierta), Ficha (normal y Acomodar), Avisos (Todos, Sin leer y vacío), la solicitud aprobada y el armazón (Inicio), junto a `docs/diseno/p3/`, con la base de prueba (`scripts/e2e-prepare.ts`) más una propuesta de Gaby aprobada.
- **Menú lateral:** el título de grupo "Tu página" va encima de Inicio; en el diseño, Inicio va solo arriba y "Tu página" empieza en Estudio. El icono de Mi cuenta es un círculo con persona; en el diseño, un candado.
- **Barra de arriba:** la pastilla dice "1 cambio sin publicar · Publicar" con un punto como separador; el diseño no lleva el punto.
- **Mi cuenta:** "Guardar nombre" va debajo del nombre, con el conteo de letras, y se ve apagado hasta que hay cambios; en el diseño va debajo del correo y oscuro. No está "Cuando alguien publica" (fuera de este paquete, por decisión). Sin foto, sale la inicial en lugar del retrato.
- **Ficha:** "Qué es en LÜMA" es la lista nativa del navegador (otra flecha). La tarjeta de la derecha es la copia fiel de la web: nombre y certificación debajo de la foto, no encima.
- **Acomodar:** la hoja trae la barra "Acercar" con su nombre y cuatro flechas para mover sin arrastrar (accesibilidad), en lugar de los botones − y +. En la ficha el recuadro dice "Aquí va su bio"; el diseño, "Aquí va su nombre".
- **Avisos:** el número de "Sin leer" es texto, no la pastilla roja del diseño. Los avisos no traen la foto de quién lo hizo ni botones como "Revisar" o "Mandarla otra vez" (ya era así antes de P3b).
- **Solicitud aprobada:** la tarjeta es la de la web a tamaño completo (en el celular ocupa casi toda la pantalla); el diseño la muestra chica, con el nombre encima de la foto.
- Las capturas del diseño salen cortadas a la altura de la ventana (sus páginas se desplazan por dentro), así que la comparación es solo de la parte de arriba.

### De la revisión final de la rama
- **Cambiar la contraseña crea una sesión nueva** (Better Auth, `revokeOtherSessions`): "Entró por última vez" en Usuarios y "Entraste hoy a las…" en Mi cuenta pasan a la hora del cambio.
- **"Revisar y publicar N cambios" en la solicitud aprobada** lleva a la página `/panel/publicar` también en computadora; desde Inicio se abre el panel lateral.
- **No hay e2e entre 768 y 1023 px**, donde el panel usa el armazón del celular: los proyectos de Playwright son de 1280 px y Pixel 7.
- **Volver al código de antes de P3b** después de usarlo: las fichas quitadas volverían a salir y la limpieza vieja no conoce las originales ni la foto "de antes" (quedarían en R2 ocupando espacio).
- **Choque improbable entre `restoreTeamMember` y `reorderTeam`:** recorren `sort_order` sin bloquear en el mismo orden; si coinciden, Postgres corta una y sale un error genérico.

### Pruebas
- La solicitud aprobada se revisa con axe dentro de `solicitudes.flujo.ts` (solo en computadora), no en `accesibilidad.spec.ts`: prepararla ahí dejaría avisos que las demás pruebas de Avisos no esperan.

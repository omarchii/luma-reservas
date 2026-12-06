# Panel del equipo, servidor (bloque 1 del diseño): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, lo que el equipo hace desde el panel en el día a día y que ya está decidido: permisos por persona, ver el día y una clase, pasar lista, la nota de la clase, contestar pausas, cancelar, mover y cerrar clases, cambiar la coach de un día, reservar por una alumna y saber a quién no le llegó un aviso.

**Architecture:** Las reglas que tocan reservas y saldo viven en `src/lib/booking/` (como en la 2A) y reciben un `StudioActor`. Encima, una capa nueva `src/lib/equipo/` decide **quién puede** con una sola función pura (`acceso`), arma las lecturas para las pantallas y anota en la bitácora lo que hace el equipo. Las acciones de servidor (`src/app/panel/clases/actions.ts` y `src/app/panel/pausas/actions.ts`) solo traducen: sesión → `Equipo` → servicio → `ActionResult`. Cada acción es un permiso por persona (memoria `luma-permisos`); las plantillas por rol solo precargan.

**Tech Stack:** Next.js 16 (acciones de servidor), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas. **Una migración** (tarea 3), que el usuario tiene que aprobar antes de que se programe.

**Escrito el 2026-12-06** en la rama `reservas-panel-servidor` (worktree `luma\.worktrees\r-panel-servidor`), salida de `reservas-2` en `585e504`. Puerto de navegador: `E2E_PORT=3105`.

**Fuentes de lo decidido:** `luma\RUTA-EJECUCION-2.md` («El carril del panel»); memoria `luma-permisos` (plantillas del 2026-11-25 y el cambio del 2026-11-26); `research\diseno-ui-ux\reservas-panel-equipo\respuestas\2026-11-25-antes-de-construir.md` (mover una clase, objeción 3 de pasar lista); `research\diseno-ui-ux\panel-reservas-2026-12-05\ELECCION-LINEA.md` (D-30: quién marca la lista y cuándo corrige Gerencia, qué hace «Cerrar este día»); spec 2A (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`), reglas 9 y 10, secciones 7 y 8.

---

## Qué entra y qué no

**Entra (decidido):**

| Pieza | Qué decide el servidor |
|---|---|
| Permisos | Nueve permisos nuevos, sus textos y sus plantillas de arranque (tarea 1). |
| El día y una clase | Qué clases ve cada quien, quién viene y en qué reformer, marcas «sin clases» y «vence ese día», lo de salud solo a quien puede, la fila de espera, la nota (tarea 7). |
| Pasar lista | La coach de la clase marca «Llegó» o «Falta»; Gerencia corrige cuando terminó; Recepción solo ve. Sin marcar cuenta como tomada (tareas 4 y 5). |
| Nota de la clase | Corta (140), solo para el equipo; nunca llega a la alumna, con prueba (tarea 6). |
| Pausas | Listar y contestar con su permiso (tarea 13; el servidor de la 2A ya resuelve). |
| Cancelar una clase y cerrar un día | Con permiso y bitácora; cerrar un día cancela, en una sola transacción, las clases de ese día que aún no empiezan (tarea 8). |
| A quién no le llegó | Por clase: a quién le llegó el aviso, a quién no y a quién todavía se le está mandando, con su teléfono (tarea 9). |
| Mover una clase | Las reservas se quedan, se avisa a cada alumna y puede cancelar sin costo aunque falten menos de 6 horas (tarea 10). |
| Cambiar la coach de un día | Cambia esa clase y se avisa (tarea 11). |
| Reservar por una alumna | Buscarla y reservar, cambiar o cancelar por ella con las reglas de siempre (tarea 12). |

**No entra (espera a los bloques 2, 3 y 4 de D1, o a decisiones abiertas):** la ficha y la lista de Alumnas, darle un paquete, devolver una clase perdida, ajustar el saldo, llegada sin reserva, el horario semanal y los reformers, paquetes, políticas, textos legales e ícono (con sus permisos), «Para seguimiento», cumpleaños, metas y nuevas del día, el interruptor «Se puede reservar» de cada clase (duda abierta de la sección 11), reabrir un día cerrado y la semana o el mes del panel. Cada una llega con su plan y suma sus permisos al catálogo entonces.

**NAV_ITEMS:** este plan no agrega renglones al menú: un renglón sin página da 404 y el buscador lo ofrecería. El plan de pantallas sumará, en `src/components/shell/nav-items.ts`, `Clases` (`/panel/clases`, `anyOf: ['clases.ver_todas', 'clases.ver_propias']`; para la coach se lee «Mis clases», D-30) en un grupo nuevo del día a día, y las pausas viven en «Te esperan» del Inicio (bloque 4), sin renglón propio. `anyOf` alcanza porque **ver sus clases es un permiso** (`clases.ver_propias`), no algo implícito por ser coach.

## Decisiones de este plan que el usuario confirma al revisarlo

1. **Migración `0021_panel-servidor`** (tarea 3): `booking.attendance`, `attendance_at`, `attendance_by`; `class_session.staff_note`, `staff_note_at`, `staff_note_by`, `moved_at`, `moved_from`. Solo agrega columnas que pueden ir vacías; no toca datos.
2. **Pasar lista no cambia el estado de la reserva antes de que termine la clase.** «Llegó» y «Falta» se guardan aparte (`attendance`); al cerrar la clase el reloj pasa la falta a `falta` y todo lo demás a `tomada` (regla 9 intacta: sin marcar, tomada). Así ninguna pantalla de la alumna cambia. Después del cierre, una corrección cambia también el estado.
3. **Cuándo marca la coach:** desde `listaAbreMinutos` antes de empezar (30 de arranque, un ajuste nuevo de `reglasReservas`, editable en Políticas con el bloque 3) hasta que acaba ese día de Cancún. Después, solo quien tenga «Corregir una lista», y solo con la clase terminada.
4. **Mover una clase es dentro del mismo día.** Cambiar de día afectaría el tope del Ilimitado, las pausas y la vigencia de cada paquete; para otro día se cancela y las alumnas reservan otra vez.
5. **Avisos nuevos a la alumna** (textos propuestos, se pueden cambiar): «Tu clase cambió de hora» (por correo siempre y por la app, como «El estudio canceló tu clase») y «Cambió tu coach» (por la app; por correo solo si no le llegó).
6. **Repartir los permisos nuevos a las cuentas que ya existen** (tarea 2): una sola vez, a cada cuenta los que su plantilla de rol ya trae, y a Soporte todos. Sin esto, en producción nadie podría usar lo nuevo hasta que Gerencia marque casilla por casilla. La regla «cambiar una plantilla no toca a las cuentas creadas» sigue igual: esto no cambia una plantilla, reparte permisos que no existían.
7. **Lo de salud** lo ve quien tenga «Ver lo de salud» en las clases que puede ver (Gerencia, todas; la coach, las suyas) y solo si la alumna dio su permiso; el contacto de emergencia también. Nunca va a la bitácora ni al registro del servidor.

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** `luma\.worktrees\r-panel-servidor`, rama `reservas-panel-servidor`. En `luma\reservas` y los demás worktrees trabajan otras sesiones: ahí no se toca nada. Rutas absolutas; nada de `cd` a otra carpeta.
- **Commits:** en español y en el estilo del repo («Panel: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir la unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Migraciones:** solo la de la tarea 3 y solo con el OK del usuario a este plan. Si otra rama une una migración antes, al traer `reservas-2` se borra la `0021` de aquí y se vuelve a generar (regla de la ruta).
- **Next.js 16:** antes de escribir las acciones (tarea 14), leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), `P exec tsc --noEmit` y `P lint`. Postgres real: `P test:pg`. Navegador (solo en la tarea 16, para ver que nada se rompió): `$env:E2E_PORT='3105'; P test:e2e`.
- **Salud:** nada de `student_health` va a `console.*`, a `logAudit` ni a un mensaje de error.
- **Modelo:** todas las tareas con Opus en high (permisos, salud, reservas simultáneas); revisión de cada tarea en agente aparte con Opus en high. La revisión final (tarea 16) la complementa Fable en agente aparte (casos para romper), si el usuario lo aprueba.

## Antes de empezar

- [ ] El usuario aprobó este plan, con la migración. Si no, no empezar.
- [ ] `git merge reservas-2` (si avanzó). Debe entrar sin conflictos.
- [ ] Revisar que existe cada nombre que usa el plan:

| Lo que usa | Dónde | Búsqueda |
|---|---|---|
| `PERMISSION_CATALOG`, `DEFAULT_ROLE_TEMPLATES`, `toRoleKey` | `src/lib/permissions/catalog.ts` | `grep -n "^export" src/lib/permissions/catalog.ts` |
| `syncCatalog`, `getAllRoleTemplates`, `assertCan`, `Actor` | `src/lib/permissions/service.ts` | `grep -n "^export" src/lib/permissions/service.ts` |
| `readState`, `writeState`, `StateKey` | `src/lib/system-state.ts` | `grep -n "StateKey\|^export" src/lib/system-state.ts` |
| `cancelClass` | `src/lib/booking/class-cancel.ts` | `grep -n "^export" src/lib/booking/class-cancel.ts` |
| `inBookingTx`, `lockClass`, `lockClasses`, `classLabel`, `notifyStudent`, `loadPackages`, `StudioActor`, `assertStudio` | `src/lib/booking/core.ts` | `grep -n "^export" src/lib/booking/core.ts` |
| `cancelKind` y sus 4 llamadas | `src/lib/booking/decide.ts`, `cancel.ts`, `move.ts`, `src/lib/alumna/cambiar-clase.ts`, `src/lib/alumna/mis-clases.ts` | `grep -rn "cancelKind(" src` |
| `closeFinishedClasses` (con las metas adentro) | `src/lib/booking/clock.ts` | `grep -n "milestonesReached" src/lib/booking/clock.ts` |
| `resolveFreeze`, `listFreezeRequests`, `countPendingFreezes` | `src/lib/booking/freeze.ts`, `freeze-list.ts` | `grep -n "^export" src/lib/booking/freeze*.ts` |
| `book`, `cancelBooking`, `moveBooking`, `changeReformer` | `src/lib/booking/book.ts`, `cancel.ts`, `move.ts` | `grep -n "^export async" src/lib/booking/book.ts src/lib/booking/cancel.ts src/lib/booking/move.ts` |
| `CHANNELS`, `ICONOS`, `deliverableUntil` (casos) | `src/lib/avisos/canales.ts`, `bandeja-vista.ts`, `vigencia.ts` | `grep -n "clase_cancelada" src/lib/avisos/*.ts` |
| `coachViews` | `src/lib/alumna/horario.ts` | `grep -n "export async function coachViews" src/lib/alumna/horario.ts` |
| `clasesQuedan`, `saldoResumen` | `src/lib/alumna/saldo.ts` | `grep -n "^export function" src/lib/alumna/saldo.ts` |
| `getHealth` | `src/lib/alumna/health.ts` | `grep -n "export async function getHealth" src/lib/alumna/health.ts` |
| `runAction`, `runReadAction`; `obj`, `str`, `strOrNull` | `src/lib/action-result.ts`, `src/lib/action-input.ts` | `grep -n "^export" src/lib/action-result.ts src/lib/action-input.ts` |
| `logAudit` | `src/lib/audit.ts` | `grep -n "export async function logAudit" src/lib/audit.ts` |
| Ayudantes de prueba | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/pg/*.ts` | `grep -n "^export" tests/helpers/booking.ts tests/helpers/db.ts tests/pg/helpers.ts tests/pg/overlap.ts` |

- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] `P test tests/permissions.test.ts tests/booking-class-cancel.test.ts tests/booking-clock.test.ts tests/booking-freeze.test.ts tests/avisos-canales.test.ts` → pasan.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/permissions/catalog.ts` (cambia) | Los nueve permisos y sus plantillas. |
| `src/lib/permissions/reparto.ts` (nuevo) | Reparte una vez los permisos nuevos a las cuentas que ya existen. |
| `scripts/seed.ts` (cambia) | Llama al reparto después de `syncCatalog`. |
| `src/db/schema/booking.ts` (cambia), `drizzle/0021_panel-servidor.sql` (nuevo) | Columnas de lista, nota y clase movida. |
| `src/lib/booking/rules.ts` (cambia) | `listaAbreMinutos`. |
| `src/lib/booking/attendance.ts` (nuevo) | `markAttendance` y `revisarMetas`. |
| `src/lib/booking/clock.ts` (cambia) | El cierre respeta la falta marcada. |
| `src/lib/booking/class-cancel.ts` (cambia) | `cancelClassInTx` y `closeDay`. |
| `src/lib/booking/class-move.ts` (nuevo) | `moveClass` y `changeClassCoach`. |
| `src/lib/booking/decide.ts`, `cancel.ts`, `move.ts`, `src/lib/alumna/cambiar-clase.ts`, `mis-clases.ts` (cambian) | Cancelar sin costo una clase que el estudio movió. |
| `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts`, `bandeja-vista.ts`, `vigencia.ts` (cambian) | Los dos avisos nuevos. |
| `src/lib/equipo/acceso.ts` | `Equipo`, `comoEquipo`, `acceso` (quién puede qué en una clase). |
| `src/lib/equipo/dia.ts` | `diaParaEquipo`, `claseParaEquipo`. |
| `src/lib/equipo/lista.ts`, `nota.ts`, `clases.ts`, `entrega.ts`, `reservas.ts`, `pausas.ts` | Lo que hace el equipo, con su permiso y su bitácora. |
| `src/app/panel/clases/actions.ts`, `src/app/panel/pausas/actions.ts` | Acciones de servidor (sin páginas). |

---

### Tarea 1: Los nueve permisos

**Files:** Modify `src/lib/permissions/catalog.ts`; Modify `tests/permissions.test.ts:37-38`; Create `tests/permisos-reservas.test.ts`

- [ ] **Paso 1: prueba que falla.** `tests/permisos-reservas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, isPermissionKey, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';

export const NUEVOS = [
  'clases.ver_todas',
  'clases.ver_propias',
  'lista.pasar',
  'lista.corregir',
  'salud.ver',
  'clases.nota',
  'reservas.alumnas',
  'pausas.contestar',
  'clases.cambiar',
] as const;

describe('permisos del panel de reservas', () => {
  it('existen en el catálogo, con nombre y descripción', () => {
    for (const k of NUEVOS) {
      expect(isPermissionKey(k)).toBe(true);
      const p = PERMISSION_CATALOG.find((x) => x.key === k)!;
      expect(p.label).not.toBe('');
      expect(p.description).not.toBe('');
    }
  });

  it('las plantillas de arranque son las aprobadas (memoria luma-permisos, 2026-11-25 y 2026-11-26)', () => {
    const tiene = (rol: RoleKey) => NUEVOS.filter((k) => (DEFAULT_ROLE_TEMPLATES[rol] as readonly PermissionKey[]).includes(k));
    expect(tiene('duena')).toEqual(['clases.ver_todas', 'lista.corregir', 'salud.ver', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cambiar']);
    expect(tiene('recepcion')).toEqual(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
    expect(tiene('coach')).toEqual(['clases.ver_propias', 'lista.pasar', 'salud.ver', 'clases.nota']);
  });
});
```

- [ ] **Paso 2:** `P test tests/permisos-reservas.test.ts` → falla (`isPermissionKey('clases.ver_todas')` es false).
- [ ] **Paso 3: el catálogo.** En `PERMISSION_CATALOG`, después de `web.publicar`:

```ts
  { key: 'clases.ver_todas', label: 'Ver todas las clases', description: 'Las clases de cada día, quién viene y en qué reformer.' },
  { key: 'clases.ver_propias', label: 'Ver sus clases', description: 'Las clases que da: quién viene y en qué reformer.' },
  { key: 'lista.pasar', label: 'Pasar lista en sus clases', description: 'Marca quién llegó a las clases que da, el mismo día.' },
  { key: 'lista.corregir', label: 'Corregir una lista', description: 'Cambia quién llegó en una clase que ya terminó.' },
  { key: 'salud.ver', label: 'Ver lo de salud', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de las clases que ve, si ellas dieron su permiso.' },
  { key: 'clases.nota', label: 'Escribir la nota de la clase', description: 'Una nota corta para el equipo. Las alumnas nunca la ven.' },
  { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Reserva, cambia o cancela la clase de una alumna.' },
  { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Acepta o no las solicitudes de pausa de las alumnas.' },
  { key: 'clases.cambiar', label: 'Cambiar una clase', description: 'Cancela o mueve una clase, cambia su coach o cierra un día.' },
```

Y las plantillas:

```ts
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.corregir', 'salud.ver', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cambiar',
  ],
  recepcion: ['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar'],
  coach: ['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver', 'clases.nota'],
};
```

- [ ] **Paso 4: pruebas que cambian.** En `tests/permissions.test.ts` («carga las plantillas por defecto»):

```ts
    expect(await getRoleTemplate(db, 'coach')).toEqual(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver', 'clases.nota']);
    expect(await getRoleTemplate(db, 'recepcion')).toEqual(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
```

Buscar otras que fijen la lista vieja: `grep -rn "\['perfil.proponer'\]\|toEqual(\[\])" tests | grep -i "plantilla\|template\|permis"`; corregir cada una con la lista nueva y anotarlo en el commit. `tests/nav.test.ts` no cambia (el menú no usa estos permisos).
- [ ] **Paso 5:** `P test tests/permisos-reservas.test.ts tests/permissions.test.ts tests/nav.test.ts tests/accounts.test.ts` → pasan; `P exec tsc --noEmit`.
- [ ] **Paso 6:** commit «Panel: nueve permisos de reservas y sus plantillas de arranque».

### Tarea 2: Repartir los permisos nuevos a las cuentas que ya existen

**Files:** Create `src/lib/permissions/reparto.ts`; Modify `src/lib/system-state.ts` (`StateKey`); Modify `scripts/seed.ts`; Create `tests/permisos-reparto.test.ts`

- [ ] **Paso 1: prueba que falla.**

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { roleTemplate, userPermission } from '@/db/schema';
import { LOTE_RESERVAS, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('reparto de los permisos de reservas', () => {
  it('da a cada cuenta los nuevos de su plantilla, a Soporte todos, y una sola vez', async () => {
    const coach = await makeMember(db, { role: 'coach', permissions: ['perfil.proponer'] });
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    const gerencia = await makeMember(db, { role: 'duena', permissions: ['cuentas.gestionar'] });
    const soporte = await makeMember(db, { role: 'duena', permissions: [], support: true });
    await repartirPermisosNuevos(db, LOTE_RESERVAS);
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['clases.nota', 'clases.ver_propias', 'lista.pasar', 'perfil.proponer', 'salud.ver']);
    expect([...(await getUserPermissions(db, recepcion.id))].sort()).toEqual(['clases.nota', 'clases.ver_todas', 'pausas.contestar', 'reservas.alumnas']);
    expect(await getUserPermissions(db, gerencia.id)).toContain('clases.cambiar');
    expect((await getUserPermissions(db, gerencia.id)).has('estudio.editar')).toBe(false); // solo los nuevos
    expect([...(await getUserPermissions(db, soporte.id))]).toEqual(expect.arrayContaining([...LOTE_RESERVAS.keys]));
    // Una segunda vez no hace nada, aunque Gerencia le haya quitado uno.
    await db.delete(userPermission).where(eq(userPermission.userId, recepcion.id));
    expect(await repartirPermisosNuevos(db, LOTE_RESERVAS)).toBe(0);
    expect(await getUserPermissions(db, recepcion.id)).toEqual(new Set());
  });

  it('usa la plantilla guardada: si Gerencia quitó uno de la de Recepción antes del reparto, no se lo da', async () => {
    await db.delete(roleTemplate).where(eq(roleTemplate.permissionKey, 'clases.nota'));
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    await repartirPermisosNuevos(db, LOTE_RESERVAS);
    expect((await getUserPermissions(db, recepcion.id)).has('clases.nota')).toBe(false);
  });
});
```

- [ ] **Paso 2:** `P test tests/permisos-reparto.test.ts` → falla (no existe el módulo).
- [ ] **Paso 3:** en `src/lib/system-state.ts`, sumar a `StateKey`: `| 'permisos.reparto.reservas-panel' // cuándo se repartieron los permisos del panel de reservas a las cuentas que ya existían`. Crear `src/lib/permissions/reparto.ts`:

```ts
import { user, userPermission } from '@/db/schema';
import type { DbOrTx } from '@/db';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { toRoleKey, type PermissionKey } from './catalog';
import { getAllRoleTemplates } from './service';

export type Lote = { key: StateKey; keys: readonly PermissionKey[] };

/** Los permisos del panel de reservas (plan del 2026-12-06). */
export const LOTE_RESERVAS: Lote = {
  key: 'permisos.reparto.reservas-panel',
  keys: ['clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'salud.ver', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cambiar'],
};

/**
 * Una sola vez por lote: a cada cuenta del equipo que ya existía le da los permisos del lote que trae la plantilla
 * guardada de su rol; a Soporte, todos. No cambia ninguna plantilla ni toca permisos de antes. Las cuentas que se crean
 * después reciben su plantilla al crearse. Correr después de `syncCatalog` (que ya sumó los nuevos a las plantillas).
 */
export async function repartirPermisosNuevos(db: DbOrTx, lote: Lote): Promise<number> {
  return db.transaction(async (tx) => {
    if (await readState(tx, lote.key)) return 0;
    const plantillas = await getAllRoleTemplates(tx);
    const cuentas = await tx.select({ id: user.id, role: user.role, support: user.support }).from(user);
    let dados = 0;
    for (const c of cuentas) {
      const role = toRoleKey(c.role);
      const keys = c.support ? [...lote.keys] : role ? lote.keys.filter((k) => plantillas[role].includes(k)) : [];
      if (keys.length === 0) continue;
      const rows = await tx
        .insert(userPermission)
        .values(keys.map((k) => ({ userId: c.id, permissionKey: k })))
        .onConflictDoNothing()
        .returning({ key: userPermission.permissionKey });
      dados += rows.length;
    }
    await writeState(tx, lote.key, { at: new Date().toISOString(), dados });
    return dados;
  });
}
```

- [ ] **Paso 4:** en `scripts/seed.ts`, justo después de `await syncCatalog(db);`: `console.log('Permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));` (con su import).
- [ ] **Paso 5:** `P test tests/permisos-reparto.test.ts tests/permissions.test.ts` → pasan; `tsc`.
- [ ] **Paso 6:** commit «Panel: repartir una vez los permisos de reservas a las cuentas que ya existen».

### Tarea 3: La migración y el ajuste de la lista

**Files:** Modify `src/db/schema/booking.ts`; Create `drizzle/0021_panel-servidor.sql` (generada); Modify `src/lib/booking/rules.ts`; Modify `tests/booking-rules.test.ts`; Create `tests/panel-esquema.test.ts`

- [ ] **Paso 1: prueba que falla.** `tests/panel-esquema.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';

let db: Db;
let cls: string;
let bookingId: string;
beforeEach(async () => {
  db = await createTestDb();
  const studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, at('2026-11-23', '10:00'));
  bookingId = (await book(db, alumna(s), { studentId: s, classId: cls }, at('2026-11-23', '10:00'))).bookingId;
});

describe('columnas del panel (migración 0021)', () => {
  it('la lista solo acepta llegó o falta, y nace vacía', async () => {
    const [b] = await db.select().from(booking).where(eq(booking.id, bookingId));
    expect(b.attendance).toBeNull();
    await db.update(booking).set({ attendance: 'llego' }).where(eq(booking.id, bookingId));
    await expect(db.update(booking).set({ attendance: 'tarde' }).where(eq(booking.id, bookingId))).rejects.toThrow();
  });

  it('la nota de la clase va de 1 a 140 letras', async () => {
    await db.update(classSession).set({ staffNote: 'Trae la pelota chica' }).where(eq(classSession.id, cls));
    await expect(db.update(classSession).set({ staffNote: 'x'.repeat(141) }).where(eq(classSession.id, cls))).rejects.toThrow();
    await expect(db.update(classSession).set({ staffNote: '' }).where(eq(classSession.id, cls))).rejects.toThrow();
  });

  it('la clase nace sin mover', async () => {
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ movedAt: null, movedFrom: null, staffNote: null });
  });

  it('la coach pasa lista desde 30 minutos antes (ajuste nuevo)', () => {
    expect(DEFAULT_BOOKING_RULES.listaAbreMinutos).toBe(30);
  });
});
```

- [ ] **Paso 2:** `P test tests/panel-esquema.test.ts` → falla (`attendance` no existe).
- [ ] **Paso 3: el esquema.** En `booking` (después de `cancelledAt`):

```ts
    /** Pase de lista (panel): 'llego' | 'falta'; vacío = sin marcar. Al cerrar la clase, falta → `falta` y lo demás → `tomada` (regla 9). */
    attendance: text('attendance'),
    attendanceAt: ts('attendance_at'),
    attendanceBy: text('attendance_by').references(() => user.id, { onDelete: 'set null' }),
```

y en sus índices: `check('booking_attendance_check', sql`${t.attendance} in ('llego', 'falta')`),`. En `classSession` (después de `closedAt`):

```ts
    /** Nota de la clase, solo para el equipo (1 a 140). Nunca llega a la alumna (prueba en tests/equipo-nota.test.ts). */
    staffNote: text('staff_note'),
    staffNoteAt: ts('staff_note_at'),
    staffNoteBy: text('staff_note_by').references(() => user.id, { onDelete: 'set null' }),
    /** Cuándo la movió el equipo a otra hora del mismo día, y a qué hora empezaba la primera vez. */
    movedAt: ts('moved_at'),
    movedFrom: ts('moved_from'),
```

y `check('class_session_staff_note_check', sql`${t.staffNote} is null or char_length(${t.staffNote}) between 1 and 140`),`.
- [ ] **Paso 4: generar.** `P db:generate --name panel-servidor`. Abrir `drizzle/0021_panel-servidor.sql`: solo `ALTER TABLE … ADD COLUMN`, las dos `CHECK` y las dos llaves a `user`. Si trae otra cosa (un índice o una tabla), parar y avisar al usuario.
- [ ] **Paso 5: el ajuste.** En `bookingRulesSchema`, después de `llegaMinutosAntes`:

```ts
  /** La coach puede pasar lista desde estos minutos antes de que empiece la clase (plan del panel, 2026-12-06). */
  listaAbreMinutos: int(0, 240, 30),
```

En `tests/booking-rules.test.ts`, sumar `listaAbreMinutos: 30` al objeto completo de `DEFAULT_BOOKING_RULES`.
- [ ] **Paso 6:** `P test tests/panel-esquema.test.ts tests/booking-rules.test.ts` → pasan; `P test` completo (la base de prueba se arma con la migración nueva); `tsc`.
- [ ] **Paso 7:** commit «Panel: migración 0021 (lista, nota de la clase y clase movida) y el ajuste listaAbreMinutos».

### Tarea 4: Quién puede qué en una clase

**Files:** Create `src/lib/equipo/acceso.ts`; Create `tests/equipo-acceso.test.ts`

- [ ] **Paso 1: prueba que falla.**

```ts
import { describe, expect, it } from 'vitest';
import { at } from './helpers/booking';
import { acceso, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';

const RULES = { listaAbreMinutos: 30 };
const cls = { coachId: 'jose', localDate: '2026-12-09', startsAt: at('2026-12-09', '08:00'), durationMinutes: 50, status: 'programada', closedAt: null };
const quien = (perms: PermissionKey[], coachId: string | null = null): Equipo => ({ id: 'u', name: 'X', permissions: new Set(perms), coachId });
const GERENCIA = quien(['clases.ver_todas', 'lista.corregir', 'salud.ver', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cambiar']);
const RECEPCION = quien(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
const JOSE = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver', 'clases.nota'], 'jose');
const OTRA = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver', 'clases.nota'], 'mary');

describe('acceso a una clase', () => {
  it('la coach ve solo las suyas; Recepción y Gerencia, todas', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(JOSE, cls, now, RULES).ver).toBe(true);
    expect(acceso(OTRA, cls, now, RULES)).toMatchObject({ ver: false, pasarLista: false, salud: false, nota: false });
    expect(acceso(RECEPCION, cls, now, RULES).ver).toBe(true);
    expect(acceso(GERENCIA, cls, now, RULES).ver).toBe(true);
  });

  it('la coach pasa lista desde 30 minutos antes y hasta que acaba el día; Recepción nunca', () => {
    expect(acceso(JOSE, cls, at('2026-12-09', '07:29'), RULES).pasarLista).toBe(false);
    expect(acceso(JOSE, cls, at('2026-12-09', '07:30'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, cls, at('2026-12-09', '23:59'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, cls, at('2026-12-10', '00:00'), RULES).pasarLista).toBe(false);
    expect(acceso(RECEPCION, cls, at('2026-12-09', '08:10'), RULES)).toMatchObject({ pasarLista: false, corregirLista: false });
  });

  it('Gerencia corrige solo cuando la clase terminó', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:49'), RULES).corregirLista).toBe(false);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-20', '10:00'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:49'), RULES).pasarLista).toBe(false);
  });

  it('salud: Gerencia y la coach de la clase; Recepción no', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(GERENCIA, cls, now, RULES).salud).toBe(true);
    expect(acceso(JOSE, cls, now, RULES).salud).toBe(true);
    expect(acceso(RECEPCION, cls, now, RULES).salud).toBe(false);
  });

  it('cambiar la clase y reservar: solo antes de que termine y si sigue en pie', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cambiar: true, reservar: true });
    expect(acceso(RECEPCION, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cambiar: false, reservar: true });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES)).toMatchObject({ cambiar: false, reservar: false });
    expect(acceso(GERENCIA, { ...cls, status: 'cancelada' }, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: true, cambiar: false, reservar: false, nota: false, pasarLista: false });
  });

  it('sin ficha ligada, «Ver sus clases» no enseña nada', () => {
    expect(acceso(quien(['clases.ver_propias', 'lista.pasar']), cls, at('2026-12-09', '08:00'), RULES).ver).toBe(false);
  });
});
```

- [ ] **Paso 2:** `P test tests/equipo-acceso.test.ts` → falla.
- [ ] **Paso 3:** `src/lib/equipo/acceso.ts`:

```ts
import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import type { BookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import type { PermissionKey } from '@/lib/permissions/catalog';

/** Quien mira o actúa desde el panel: sus permisos (por persona) y la ficha de coach ligada a su cuenta, si tiene. */
export type Equipo = { id: string; name: string; permissions: ReadonlySet<PermissionKey>; coachId: string | null };

/** La ficha de coach ligada a la cuenta (Equipo → «Ligar cuenta»), si no se quitó del equipo. */
export async function coachIdDe(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ id: teamMember.id }).from(teamMember).where(and(eq(teamMember.userId, userId), isNull(teamMember.removedAt)));
  return row?.id ?? null;
}

export async function comoEquipo(db: DbOrTx, m: { id: string; name: string; permissions: ReadonlySet<PermissionKey> }): Promise<Equipo> {
  return { id: m.id, name: m.name, permissions: m.permissions, coachId: await coachIdDe(db, m.id) };
}

export type ClaseParaAcceso = { coachId: string; localDate: string; startsAt: Date; durationMinutes: number; status: string; closedAt: Date | null };

export type Acceso = {
  ver: boolean;
  /** Es la coach de esa clase. */
  esSuya: boolean;
  pasarLista: boolean;
  corregirLista: boolean;
  salud: boolean;
  nota: boolean;
  cambiar: boolean;
  reservar: boolean;
};

const MIN = 60_000;
const NADA: Acceso = { ver: false, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false, cambiar: false, reservar: false };

export const termino = (c: Pick<ClaseParaAcceso, 'startsAt' | 'durationMinutes' | 'closedAt'>, now: Date) =>
  c.closedAt !== null || now.getTime() >= c.startsAt.getTime() + c.durationMinutes * MIN;

/**
 * La única regla de quién puede qué en una clase (memoria luma-permisos; D-30). La coach ve y pasa lista solo en las
 * suyas, desde `listaAbreMinutos` antes y hasta que acaba ese día; corregir una lista es solo con la clase terminada.
 */
export function acceso(e: Equipo, c: ClaseParaAcceso, now: Date, rules: Pick<BookingRules, 'listaAbreMinutos'>): Acceso {
  const has = (k: PermissionKey) => e.permissions.has(k);
  const esSuya = e.coachId !== null && e.coachId === c.coachId;
  const ver = has('clases.ver_todas') || (esSuya && has('clases.ver_propias'));
  if (!ver) return NADA;
  const enPie = c.status === 'programada';
  const acabo = termino(c, now);
  const abre = c.startsAt.getTime() - rules.listaAbreMinutos * MIN;
  return {
    ver,
    esSuya,
    pasarLista: enPie && esSuya && has('lista.pasar') && now.getTime() >= abre && studioDate(now) === c.localDate,
    corregirLista: enPie && acabo && has('lista.corregir'),
    salud: has('salud.ver'),
    nota: enPie && has('clases.nota'),
    cambiar: enPie && !acabo && has('clases.cambiar'),
    reservar: enPie && !acabo && has('reservas.alumnas'),
  };
}

export const NO_ENCONTRADA = 'No encontramos esa clase.';
export const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
```

- [ ] **Paso 4:** `P test tests/equipo-acceso.test.ts` → pasa; `tsc`; `lint`.
- [ ] **Paso 5:** commit «Panel: quién puede qué en una clase (acceso)».

### Tarea 5: Pasar lista

**Files:** Create `src/lib/booking/attendance.ts`; Modify `src/lib/booking/clock.ts` (`closeFinishedClasses`); Create `src/lib/equipo/lista.ts`; Create `tests/booking-attendance.test.ts`, `tests/equipo-lista.test.ts`

- [ ] **Paso 1: pruebas que fallan.** Ayudante común, en `tests/helpers/equipo.ts` (nuevo):

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { comoEquipo, type Equipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { makeMember } from './db';

/** Una persona del equipo con la plantilla de su rol (o los permisos dados); con `coachId`, ligada a esa ficha. */
export async function makeEquipo(db: Db, role: RoleKey, opts: { coachId?: string; permissions?: PermissionKey[] } = {}): Promise<Equipo> {
  const m = await makeMember(db, { role, permissions: opts.permissions ?? [...DEFAULT_ROLE_TEMPLATES[role]] });
  if (opts.coachId) await db.update(teamMember).set({ userId: m.id }).where(eq(teamMember.id, opts.coachId));
  return comoEquipo(db, m);
}
```

`tests/booking-attendance.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, studentNotification } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { createTestDb, makeMember } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled } from './helpers/booking';

let db: Db;
let cls: string;
let llena: Filled[];
let equipo: { kind: 'equipo'; id: string };
beforeEach(async () => {
  db = await createTestDb();
  const studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, at('2026-11-23', '10:00'));
  equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach' })).id };
});
const estado = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];

describe('pasar lista', () => {
  it('antes del cierre solo anota; al cerrar, la falta queda falta y lo demás tomada', async () => {
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'));
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    expect(await estado(llena[0].bookingId)).toMatchObject({ status: 'reservada', attendance: 'llego', attendanceBy: equipo.id });
    expect(await estado(llena[1].bookingId)).toMatchObject({ status: 'reservada', attendance: 'falta' });
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect((await estado(llena[0].bookingId)).status).toBe('tomada');
    expect((await estado(llena[1].bookingId)).status).toBe('falta');
    expect((await estado(llena[2].bookingId)).status).toBe('tomada'); // sin marcar
    const metas = (await db.select().from(studentNotification)).filter((n) => n.kind === 'meta');
    expect(metas.map((m) => m.studentId).sort()).toEqual([llena[0], llena[2], llena[3], llena[4]].map((l) => l.studentId).sort());
  });

  it('después del cierre, corregir cambia el estado; de falta a llegó revisa las metas', async () => {
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'llego' }, at('2026-11-25', '10:00'));
    expect(await estado(llena[1].bookingId)).toMatchObject({ status: 'tomada', attendance: 'llego' });
    const meta = (await db.select().from(studentNotification)).filter((n) => n.kind === 'meta' && n.studentId === llena[1].studentId);
    expect(meta).toHaveLength(1);
    await markAttendance(db, equipo, { bookingId: llena[2].bookingId, mark: 'falta' }, at('2026-11-25', '10:00'));
    expect((await estado(llena[2].bookingId)).status).toBe('falta');
    await markAttendance(db, equipo, { bookingId: llena[2].bookingId, mark: 'sin_marcar' }, at('2026-11-25', '10:01'));
    expect(await estado(llena[2].bookingId)).toMatchObject({ status: 'tomada', attendance: null });
  });

  it('no marca una reserva cancelada', async () => {
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, llena[0].bookingId));
    await expect(markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'))).rejects.toThrow('Esta reserva ya está cancelada.');
  });
});
```

`tests/equipo-lista.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking } from '@/db/schema';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { pasarLista } from '@/lib/equipo/lista';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, at('2026-11-23', '10:00'));
});

describe('pasar lista desde el panel', () => {
  it('la coach de la clase marca; no queda en la bitácora', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:45'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].attendance).toBe('llego');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('muy temprano, le dice desde qué hora', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:00'))).rejects.toThrow('Podrás pasar lista desde las 7:30 AM.');
  });

  it('Recepción no marca; una coach que no da esa clase ni la ve', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(pasarLista(db, recepcion, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No tienes permiso');
    const otra = await makeEquipo(db, 'coach');
    await expect(pasarLista(db, otra, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No encontramos esa reserva.');
  });

  it('Gerencia corrige cuando terminó, y queda en la bitácora sin el nombre de la alumna', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await expect(pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '08:10'))).rejects.toThrow('Podrás corregirla cuando termine la clase.');
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '12:00'));
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'lista.corregir', entity: 'clase', entityId: cls, summary: 'Corrigió la lista de la clase del 25 nov a las 8:00 AM' });
  });

  it('al día siguiente la coach ya no marca', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-26', '08:00'))).rejects.toThrow('Esta lista ya solo la corrige Gerencia.');
  });
});
```

- [ ] **Paso 2:** `P test tests/booking-attendance.test.ts tests/equipo-lista.test.ts` → fallan.
- [ ] **Paso 3: el núcleo.** `src/lib/booking/attendance.ts`:

```ts
import { and, eq, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, student } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { inBookingTx, lockClass, notifyStudent } from './core';
import { milestonesReached } from './decide';
import { notices } from './notices';
import { getBookingRules, type BookingRules } from './rules';

export type Mark = 'llego' | 'falta' | 'sin_marcar';

/** Regla 12: con una reserva suya recién pasada a tomada, le avisa la meta a la que llegó (una vez: la clave es la meta). */
export async function revisarMetas(tx: Tx, studentId: string, rules: Pick<BookingRules, 'metas'>) {
  const [{ total }] = await tx
    .select({ total: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));
  const metas = [...rules.metas].sort((a, b) => a - b);
  for (const m of milestonesReached(total - 1, total, metas)) await notifyStudent(tx, studentId, notices.meta(m, metas.find((x) => x > m) ?? null));
}

/**
 * Pase de lista (panel). Antes de que el reloj cierre la clase solo anota (`attendance`): la reserva sigue `reservada` y
 * ninguna pantalla de la alumna cambia; al cerrar, la falta queda `falta` y lo demás `tomada` (regla 9). Ya cerrada,
 * también cambia el estado: «sin marcar» vuelve a contar como tomada. Quién puede lo decide `src/lib/equipo/lista.ts`.
 */
export async function markAttendance(db: Db, actor: { kind: 'equipo'; id: string }, input: { bookingId: string; mark: Mark }, now: Date) {
  const [seen] = isUuid(input.bookingId) ? await db.select({ classId: booking.classId, studentId: booking.studentId }).from(booking).where(eq(booking.id, input.bookingId)) : [];
  if (!seen) throw new UserFacingError('No encontramos esa reserva.');
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, seen.classId);
    if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
    // Como en cancelClass: se bloquea a la alumna sin pedir su cuenta activa.
    await tx.select({ id: student.id }).from(student).where(eq(student.id, seen.studentId)).for('no key update');
    const [b] = await tx.select().from(booking).where(eq(booking.id, input.bookingId)).for('no key update');
    if (!b || b.status === 'cancelada' || b.status === 'cancelada_tarde') throw new UserFacingError('Esta reserva ya está cancelada.');
    const attendance = input.mark === 'sin_marcar' ? null : input.mark;
    const status = cls.closedAt ? (attendance === 'falta' ? 'falta' : 'tomada') : b.status;
    await tx
      .update(booking)
      .set({ attendance, attendanceAt: attendance ? now : null, attendanceBy: attendance ? actor.id : null, status, updatedAt: now })
      .where(eq(booking.id, b.id));
    if (b.status !== 'tomada' && status === 'tomada') await revisarMetas(tx, b.studentId, rules);
    return { status, attendance };
  });
}
```

- [ ] **Paso 4: el cierre.** En `closeFinishedClasses`, reemplazar el `update … set status 'tomada'` y el ciclo de metas por:

```ts
        // Lo que la coach marcó como falta queda falta (panel); lo demás en pie cuenta como tomada (regla 9).
        await tx
          .update(booking)
          .set({ status: 'falta', updatedAt: now })
          .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada'), eq(booking.attendance, 'falta')));
        const taken = await tx
          .update(booking)
          .set({ status: 'tomada', updatedAt: now })
          .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
          .returning({ studentId: booking.studentId });
        for (const t of taken) await revisarMetas(tx, t.studentId, rules);
```

(importar `revisarMetas` de `./attendance`; quitar los imports que queden sin uso). `tests/booking-clock.test.ts` debe seguir pasando sin cambios.
- [ ] **Paso 5: el permiso.** `src/lib/equipo/lista.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { markAttendance, type Mark } from '@/lib/booking/attendance';
import { getBookingRules } from '@/lib/booking/rules';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { SIN_PERMISO, acceso, termino, type Equipo } from './acceso';

const MIN = 60_000;
export const claseEnTexto = (c: { localDate: string; startsAt: Date }) => `la clase del ${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

export async function pasarLista(db: Db, e: Equipo, input: { bookingId: string; mark: Mark }, now: Date) {
  const [row] = isUuid(input.bookingId)
    ? await db.select({ c: classSession }).from(booking).innerJoin(classSession, eq(classSession.id, booking.classId)).where(eq(booking.id, input.bookingId))
    : [];
  const rules = await getBookingRules(db);
  const a = row ? acceso(e, row.c, now, rules) : null;
  if (!row || !a?.ver) throw new UserFacingError('No encontramos esa reserva.');
  if (!a.pasarLista && !a.corregirLista) {
    const c = row.c;
    if (a.esSuya && e.permissions.has('lista.pasar') && c.status === 'programada') {
      const abre = new Date(c.startsAt.getTime() - rules.listaAbreMinutos * MIN);
      if (now < abre) throw new UserFacingError(`Podrás pasar lista desde ${laHora(studioTime(abre))}.`);
      throw new UserFacingError('Esta lista ya solo la corrige Gerencia.');
    }
    if (e.permissions.has('lista.corregir') && !termino(c, now)) throw new UserFacingError('Podrás corregirla cuando termine la clase.');
    throw new UserFacingError(SIN_PERMISO);
  }
  const r = await markAttendance(db, { kind: 'equipo', id: e.id }, input, now);
  // Solo las correcciones van a la bitácora («Lo último»): pasar lista es lo de todos los días.
  if (!a.pasarLista) await logAudit(db, { actorId: e.id, action: 'lista.corregir', entity: 'clase', entityId: row.c.id, summary: `Corrigió la lista de ${claseEnTexto(row.c)}` });
  return r;
}
```

- [ ] **Paso 6:** `P test tests/booking-attendance.test.ts tests/equipo-lista.test.ts tests/booking-clock.test.ts tests/alumna-metas.test.ts tests/alumna-camino.test.ts` → pasan; `tsc`; `lint`.
- [ ] **Paso 7:** commit «Panel: pasar lista (llegó y falta) y corregirla; el cierre respeta la falta».

### Tarea 6: La nota de la clase

**Files:** Create `src/lib/equipo/nota.ts`; Create `tests/equipo-nota.test.ts`

- [ ] **Paso 1: pruebas que fallan.**

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { guardarNota } from '@/lib/equipo/nota';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
});

describe('nota de la clase', () => {
  it('la escriben Recepción y la coach de la clase; vacía la borra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await guardarNota(db, recepcion, { classId: cls, text: '  Ana llega 10 min tarde  ' }, at('2026-11-24', '10:00'))).toEqual({ note: 'Ana llega 10 min tarde' });
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await guardarNota(db, coach, { classId: cls, text: '' }, at('2026-11-24', '11:00'));
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('más de 140 letras no; una coach que no la da, tampoco', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: cls, text: 'x'.repeat(141) }, at('2026-11-24', '10:00'))).rejects.toThrow('Es muy larga. Usa hasta 140 letras.');
    const otra = await makeEquipo(db, 'coach');
    await expect(guardarNota(db, otra, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
  });
});

/** Las notas del equipo nunca llegan a la cuenta de la alumna (carril del panel, 2026-12-01). */
describe('la nota no sale del panel', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  it('ningún archivo de la alumna, de los avisos ni de la web pública la lee', () => {
    const raiz = join(__dirname, '..', 'src');
    const donde = ['app/alumna', 'lib/alumna', 'lib/avisos', 'lib/publish', 'app/api'].flatMap((d) => archivos(join(raiz, d)));
    donde.push(join(raiz, 'lib/booking/notices.ts'));
    const conNota = donde.filter((p) => /staffNote|staff_note/.test(readFileSync(p, 'utf8')));
    expect(conNota).toEqual([]);
  });
});
```

(Si `src/app/api` no existe en la rama, quitarlo de la lista.)
- [ ] **Paso 2:** `P test tests/equipo-nota.test.ts` → falla.
- [ ] **Paso 3:** `src/lib/equipo/nota.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

export const NOTA_MAX = 140;

/** Guarda la nota de la clase (solo equipo); vacía, la borra. La ven quienes ven la clase. */
export async function guardarNota(db: Db, e: Equipo, input: { classId: string; text: string }, now: Date): Promise<{ note: string | null }> {
  const note = input.text.trim() || null;
  if (note && note.length > NOTA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_MAX} letras.`, 'text');
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!a.nota) throw new UserFacingError(SIN_PERMISO);
  await db
    .update(classSession)
    .set({ staffNote: note, staffNoteAt: note ? now : null, staffNoteBy: note ? e.id : null })
    .where(eq(classSession.id, c.id));
  return { note };
}
```

- [ ] **Paso 4:** `P test tests/equipo-nota.test.ts` → pasa; `tsc`; `lint`.
- [ ] **Paso 5:** commit «Panel: nota de la clase, solo para el equipo, con prueba de que no sale del panel».

### Tarea 7: El día y una clase, para el equipo

**Files:** Create `src/lib/equipo/dia.ts`; Create `tests/equipo-dia.test.ts`

Qué entrega (los nombres los usan las pantallas):

```ts
export type SaludParaEquipo = { lesion: string | null; embarazo: boolean; emergencia: { nombre: string; telefono: string } | null };
export type ReservaEquipo = {
  id: string;
  alumna: { id: string; name: string; lastName: string };
  status: 'reservada' | 'tomada' | 'falta';
  attendance: 'llego' | 'falta' | null;
  /** «sin clases»: después de esta no le queda ninguna clase vigente y no tiene Ilimitado; «vence ese día»: el paquete de esta reserva vence el día de la clase. */
  marcas: { sinClases: boolean; venceEseDia: boolean };
  /** Solo en `claseParaEquipo`, solo con `acceso.salud` y solo si la alumna dio su permiso; si no, null. */
  salud: SaludParaEquipo | null;
};
export type LugarEquipo = { reformer: { id: string; number: number; label: string }; reserva: ReservaEquipo | null; apartado: boolean };
export type ClaseEquipo = {
  id: string; localDate: string; time: string; startsAt: Date; durationMinutes: number;
  status: 'programada' | 'cancelada'; terminada: boolean; cancelReason: string | null;
  /** Hora con la que se creó, si el equipo la movió ("08:00"). */
  movidaDe: string | null;
  coach: CoachView;
  ocupados: number; lugares: LugarEquipo[];
  nota: string | null;
  /** Solo en `claseParaEquipo`: la fila de espera en su orden. */
  fila: { alumna: { id: string; name: string; lastName: string }; status: 'esperando' | 'ofrecida'; venceOferta: Date | null }[];
  acceso: Acceso;
};
```

- [ ] **Paso 1: pruebas que fallan.** `tests/equipo-dia.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ocho: string;
let nueve: string;
let llena: Filled[];
const NOW = at('2026-11-25', '07:00');
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, '2026-11-25', '08:00');
  nueve = await makeClass(db, studio, '2026-11-25', '09:00');
  llena = await fillClass(db, ocho, at('2026-11-23', '10:00'));
});

describe('el día para el equipo', () => {
  it('Recepción ve las dos clases con sus lugares; sin salud', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const dia = await diaParaEquipo(db, recepcion, '2026-11-25', NOW, { storage });
    expect(dia.map((c) => [c.time, c.ocupados, c.lugares.length])).toEqual([['08:00', 5, 5], ['09:00', 0, 5]]);
    expect(dia[0].lugares[0].reserva?.salud).toBeNull();
    expect(dia[0].acceso).toMatchObject({ ver: true, reservar: true, cambiar: false, salud: false });
  });

  it('una coach sin ficha ligada no ve nada; la de la clase ve las suyas', async () => {
    expect(await diaParaEquipo(db, await makeEquipo(db, 'coach'), '2026-11-25', NOW, { storage })).toEqual([]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await diaParaEquipo(db, jose, '2026-11-25', NOW, { storage })).toHaveLength(2);
  });

  it('marca «sin clases» a quien no le queda ninguna después de esta, y «vence ese día»', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, at('2026-10-27', '10:00')); // 30 días: vence el 25 nov
    await book(db, alumna(ana), { studentId: ana, classId: nueve }, at('2026-11-24', '10:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const [, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    const suya = n.lugares.find((l) => l.reserva?.alumna.id === ana)!.reserva!;
    expect(suya.marcas).toEqual({ sinClases: true, venceEseDia: true });
    expect(llena.length).toBe(5);
    const [o] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.lugares[0].reserva!.marcas).toEqual({ sinClases: false, venceEseDia: false });
  });
});

describe('una clase para el equipo', () => {
  it('lo de salud: la coach de la clase y Gerencia, con permiso de la alumna; sin permiso, nada', async () => {
    const [a, b] = llena;
    await db.insert(studentHealth).values([
      { studentId: a.studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' },
      { studentId: b.studentId, hasInjury: true, injury: 'Hombro', pregnant: false, consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
    ]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, jose, ocho, NOW, { storage });
    const de = (id: string) => c.lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.salud;
    expect(de(a.studentId)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } });
    expect(de(b.studentId)).toBeNull();
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await claseParaEquipo(db, recepcion, ocho, NOW, { storage })).lugares.every((l) => l.reserva?.salud === null)).toBe(true);
  });

  it('trae la fila en su orden, la nota y la hora original si se movió', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: ocho }, at('2026-11-24', '10:00'));
    await db.update(classSession).set({ staffNote: 'Ana viene lesionada', movedFrom: at('2026-11-25', '07:00'), movedAt: NOW }).where(eq(classSession.id, ocho));
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), ocho, NOW, { storage });
    expect(c.fila.map((f) => [f.alumna.name, f.status])).toEqual([['Sofía', 'esperando']]);
    expect(c).toMatchObject({ nota: 'Ana viene lesionada', movidaDe: '07:00' });
  });

  it('una clase que no puede ver no existe para ella', async () => {
    await expect(claseParaEquipo(db, await makeEquipo(db, 'coach'), ocho, NOW, { storage })).rejects.toThrow('No encontramos esa clase.');
  });
});
```

- [ ] **Paso 2:** `P test tests/equipo-dia.test.ts` → falla.
- [ ] **Paso 3:** `src/lib/equipo/dia.ts`. Pasos del armado (código completo):

```ts
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, student, studentHealth, waitlistEntry } from '@/db/schema';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { clasesQuedan, saldoResumen } from '@/lib/alumna/saldo';
import { HOLDING, loadPackages } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, termino, type Acceso, type Equipo } from './acceso';

// (los tipos de arriba: SaludParaEquipo, ReservaEquipo, LugarEquipo, ClaseEquipo)

type Opts = { storage?: Pick<PhotoStorage, 'url'> };
type ClassRow = typeof classSession.$inferSelect;

async function armar(db: DbOrTx, e: Equipo, rows: ClassRow[], now: Date, detalle: boolean, opts: Opts): Promise<ClaseEquipo[]> {
  const rules = await getBookingRules(db);
  const visibles = rows.map((c) => ({ c, a: acceso(e, c, now, rules) })).filter((x) => x.a.ver);
  if (visibles.length === 0) return [];
  const ids = visibles.map((x) => x.c.id);
  const coaches = new Map((await coachViews(db, visibles.map((x) => x.c.coachId), opts.storage)).map((c) => [c.id, c]));
  const reservas = await db
    .select({ b: booking, s: { id: student.id, name: student.name, lastName: student.lastName } })
    .from(booking)
    .innerJoin(student, eq(student.id, booking.studentId))
    .where(and(inArray(booking.classId, ids), inArray(booking.status, HOLDING)));
  const ofertas = await db
    .select({ classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
    .from(waitlistEntry)
    .where(and(inArray(waitlistEntry.classId, ids), eq(waitlistEntry.status, 'ofrecida')));
  const usados = new Set(reservas.map((r) => r.b.reformerId));
  const reformers = (await db.select().from(reformer).orderBy(asc(reformer.number))).filter((r) => r.inUse || usados.has(r.id));
  // Marcas por alumna (una lectura de sus paquetes por alumna, no por reserva).
  const marcas = new Map<string, { sinClases: boolean; pkgs: Awaited<ReturnType<typeof loadPackages>> }>();
  for (const sid of new Set(reservas.map((r) => r.s.id))) {
    const pkgs = await loadPackages(db, sid);
    const hoy = visibles[0].c.localDate;
    marcas.set(sid, { pkgs, sinClases: saldoResumen(pkgs, hoy).kind !== 'ilimitado' && clasesQuedan(pkgs, hoy) === 0 });
  }
  const salud = detalle ? await saludDe(db, reservas.map((r) => r.s.id)) : new Map<string, SaludParaEquipo>();
  const filas = detalle ? await filaDe(db, ids) : new Map<string, ClaseEquipo['fila']>();
  return visibles.map(({ c, a }) => {
    const suyas = reservas.filter((r) => r.b.classId === c.id);
    const lugares: LugarEquipo[] = reformers.map((rf) => {
      const r = suyas.find((x) => x.b.reformerId === rf.id);
      const m = r ? marcas.get(r.s.id)! : null;
      return {
        reformer: { id: rf.id, number: rf.number, label: rf.label },
        apartado: ofertas.some((o) => o.classId === c.id && o.reformerId === rf.id),
        reserva: r && m
          ? {
              id: r.b.id,
              alumna: r.s,
              status: r.b.status as ReservaEquipo['status'],
              attendance: r.b.attendance as ReservaEquipo['attendance'],
              marcas: { sinClases: m.sinClases, venceEseDia: m.pkgs.find((p) => p.id === r.b.packageId)?.expiresOn === c.localDate },
              salud: a.salud ? (salud.get(r.s.id) ?? null) : null,
            }
          : null,
      };
    });
    return {
      id: c.id, localDate: c.localDate, time: studioTime(c.startsAt), startsAt: c.startsAt, durationMinutes: c.durationMinutes,
      status: c.status as ClaseEquipo['status'], terminada: termino(c, now), cancelReason: c.cancelReason,
      movidaDe: c.movedFrom ? studioTime(c.movedFrom) : null,
      coach: coaches.get(c.coachId)!,
      ocupados: suyas.length, lugares, nota: c.staffNote, fila: filas.get(c.id) ?? [], acceso: a,
    };
  });
}

/** Lo de salud con permiso vigente. Nada de esto va al registro ni a la bitácora. */
async function saludDe(db: DbOrTx, ids: string[]): Promise<Map<string, SaludParaEquipo>> {
  if (ids.length === 0) return new Map();
  const rows = await db.select().from(studentHealth).where(inArray(studentHealth.studentId, ids));
  return new Map(
    rows
      .filter((h) => h.consentAt !== null && h.consentWithdrawnAt === null)
      .map((h) => [
        h.studentId,
        {
          lesion: h.hasInjury ? h.injury : null,
          embarazo: h.pregnant === true,
          emergencia: h.emergencyName || h.emergencyPhone ? { nombre: h.emergencyName, telefono: h.emergencyPhone } : null,
        },
      ]),
  );
}

async function filaDe(db: DbOrTx, ids: string[]): Promise<Map<string, ClaseEquipo['fila']>> {
  const rows = await db
    .select({ w: waitlistEntry, s: { id: student.id, name: student.name, lastName: student.lastName } })
    .from(waitlistEntry)
    .innerJoin(student, eq(student.id, waitlistEntry.studentId))
    .where(and(inArray(waitlistEntry.classId, ids), or(eq(waitlistEntry.status, 'esperando'), eq(waitlistEntry.status, 'ofrecida'))))
    .orderBy(asc(waitlistEntry.position));
  const out = new Map<string, ClaseEquipo['fila']>();
  for (const r of rows) {
    const list = out.get(r.w.classId) ?? [];
    list.push({ alumna: r.s, status: r.w.status as 'esperando' | 'ofrecida', venceOferta: r.w.offerExpiresAt });
    out.set(r.w.classId, list);
  }
  return out;
}

/** Las clases de un día de Cancún que esta persona puede ver, en su orden (también las canceladas). Sin salud ni fila. */
export async function diaParaEquipo(db: DbOrTx, e: Equipo, date: string, now: Date, opts: Opts = {}): Promise<ClaseEquipo[]> {
  const rows = await db.select().from(classSession).where(eq(classSession.localDate, date)).orderBy(asc(classSession.startsAt));
  return armar(db, e, rows, now, false, opts);
}

/** Una clase con todo: salud (si puede), fila y nota. Si no la puede ver, no existe. */
export async function claseParaEquipo(db: DbOrTx, e: Equipo, classId: string, now: Date, opts: Opts = {}): Promise<ClaseEquipo> {
  const rows = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const [c] = await armar(db, e, rows, now, true, opts);
  if (!c) throw new UserFacingError(NO_ENCONTRADA);
  return c;
}
```

Notas: (a) «sin clases» usa el día de la clase (`localDate`) y la misma suma que el menú de la alumna (`clasesQuedan`); (b) si `HOLDING` no se exporta de `core.ts` en la rama, importarlo de `decide.ts`; (c) `coachViews` lee el almacén de fotos de producción si no se le da `storage`: las pruebas pasan `memoryStorage()`.
- [ ] **Paso 4:** `P test tests/equipo-dia.test.ts` → pasa; `tsc`; `lint`.
- [ ] **Paso 5:** commit «Panel: el día y una clase para el equipo, con marcas, salud con permiso, fila y nota».

### Tarea 8: Cancelar una clase y cerrar un día

**Files:** Modify `src/lib/booking/class-cancel.ts`; Create `src/lib/equipo/clases.ts`; Modify `tests/booking-class-cancel.test.ts` (sumar); Create `tests/equipo-clases.test.ts`

- [ ] **Paso 1: pruebas que fallan.** En `tests/booking-class-cancel.test.ts`, un `describe('cerrar un día')`:

```ts
describe('cerrar un día', () => {
  it('cancela en un solo paso las clases de ese día que aún no empiezan', async () => {
    const ocho = await makeClass(db, studio, '2026-11-25', '08:00');
    const diez = await makeClass(db, studio, '2026-11-25', '10:00');
    await fillClass(db, diez, NOW);
    const r = await closeDay(db, SISTEMA, { date: '2026-11-25', reason: 'Día festivo' }, at('2026-11-25', '09:00'));
    expect(r.returned).toBe(5);
    const estados = await db.select({ id: classSession.id, status: classSession.status }).from(classSession);
    expect(estados.find((c) => c.id === ocho)!.status).toBe('programada'); // ya empezó: se queda
    expect(estados.find((c) => c.id === diez)!.status).toBe('cancelada');
    expect(estados.find((c) => c.id === cls)!.status).toBe('programada'); // otro día
  });

  it('con clases elegidas, solo esas; si una ya empezó, no cancela ninguna', async () => {
    const ocho = await makeClass(db, studio, '2026-11-25', '08:00');
    const diez = await makeClass(db, studio, '2026-11-25', '10:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-25', classIds: [ocho, diez] }, at('2026-11-25', '08:30'))).rejects.toThrow('Alguna de esas clases ya empezó o ya no está. Vuelve a abrir el día.');
    expect((await db.select().from(classSession).where(eq(classSession.id, diez)))[0].status).toBe('programada');
  });

  it('un día pasado o sin clases por cancelar', async () => {
    await expect(closeDay(db, SISTEMA, { date: '2026-11-22' }, NOW)).rejects.toThrow('Ese día ya pasó.');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-24' }, NOW)).rejects.toThrow('Ese día ya no tiene clases por cancelar.');
  });
});
```

(importar `closeDay`). `tests/equipo-clases.test.ts`, primera parte:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession } from '@/db/schema';
import { cancelarClase, cerrarDia } from '@/lib/equipo/clases';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  await fillClass(db, cls, NOW);
});

describe('cancelar y cerrar desde el panel', () => {
  it('Gerencia cancela y queda en la bitácora; Recepción no puede', async () => {
    await expect(cancelarClase(db, await makeEquipo(db, 'recepcion'), { classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cancelarClase(db, await makeEquipo(db, 'duena'), { classId: cls, reason: 'Se fue la luz' }, NOW);
    expect(r.returned).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.cancelar', entityId: cls, summary: 'Canceló la clase del 25 nov a las 8:00 AM' });
  });

  it('cerrar un día pide el permiso y anota cuántas clases cerró', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(cerrarDia(db, await makeEquipo(db, 'recepcion'), { date: '2026-11-25' }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cerrarDia(db, await makeEquipo(db, 'duena'), { date: '2026-11-25' }, NOW);
    expect(r.classes).toHaveLength(2);
    expect((await db.select().from(classSession)).every((c) => c.status === 'cancelada')).toBe(true);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'dia.cerrar', summary: 'Cerró el día 25 nov (2 clases)' });
  });
});
```

- [ ] **Paso 2:** `P test tests/booking-class-cancel.test.ts tests/equipo-clases.test.ts` → fallan.
- [ ] **Paso 3: el núcleo.** En `class-cancel.ts`: mover el cuerpo de `cancelClass` que va **después** de las dos revisiones (`status !== 'programada'` y «ya terminó») a `export async function cancelClassInTx(tx: Tx, actor: StudioActor, cls: ClassRow, reason: string | undefined, now: Date): Promise<{ returned: number }>`, sin cambiar una línea de su lógica. `cancelClass` queda: `assertStudio`, `inBookingTx` → `lockClass` → las dos revisiones → `return cancelClassInTx(tx, actor, cls, input.reason, now)`. Luego:

```ts
const CLASE_YA_EMPEZO = 'Alguna de esas clases ya empezó o ya no está. Vuelve a abrir el día.';

/**
 * Cerrar un día (D-30, «Cerrar este día»): cancela con la regla 10, en una sola transacción, las clases de ese día que
 * aún no empiezan (o las elegidas, que también deben no haber empezado). Las que ya empezaron se quedan («Se cancelan
 * las clases de hoy que aún no empiezan»). Solo días con clases ya creadas (el reloj las crea 14 días antes).
 */
export async function closeDay(db: Db, actor: StudioActor, input: { date: string; classIds?: string[]; reason?: string }, now: Date): Promise<{ classes: string[]; returned: number }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (input.date < studioDate(now)) throw new UserFacingError('Ese día ya pasó.');
  const porCancelar = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.localDate, input.date), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)));
  const ids = input.classIds ? [...new Set(input.classIds)] : porCancelar.map((c) => c.id);
  if (input.classIds && ids.some((id) => !porCancelar.some((c) => c.id === id))) throw new UserFacingError(CLASE_YA_EMPEZO);
  if (ids.length === 0) throw new UserFacingError('Ese día ya no tiene clases por cancelar.');
  return inBookingTx(db, async (tx) => {
    const classes = await lockClasses(tx, ids);
    for (const c of classes.values()) if (c.status !== 'programada' || now.getTime() >= c.startsAt.getTime()) throw new UserFacingError(CLASE_YA_EMPEZO);
    // Todas sus alumnas, bloqueadas antes y en orden: cancelClassInTx vuelve a bloquear a las de cada clase, y así
    // nunca toma a una después de otra con id mayor (lo que podría trabarse con otra cancelación a la vez).
    const alumnas = await tx
      .selectDistinct({ id: booking.studentId })
      .from(booking)
      .where(and(inArray(booking.classId, ids), inArray(booking.status, ['reservada', 'cancelada_tarde'])));
    for (const { id } of alumnas.sort((a, b) => (a.id < b.id ? -1 : 1))) await tx.select({ id: student.id }).from(student).where(eq(student.id, id)).for('no key update');
    let returned = 0;
    for (const c of classes.values()) returned += (await cancelClassInTx(tx, actor, c, input.reason, now)).returned;
    return { classes: [...classes.keys()], returned };
  });
}
```

(imports: `gt`, `isRealDate`, `lockClasses`, `type Tx`, `type ClassRow`).
- [ ] **Paso 4: el permiso.** `src/lib/equipo/clases.ts` (primera parte; la 10 y la 11 suman):

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { getBookingRules } from '@/lib/booking/rules';
import { dayMonth } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';
import { claseEnTexto } from './lista';

const equipo = (e: Equipo) => ({ kind: 'equipo', id: e.id }) as const;

/** La clase, si esta persona la ve y puede cambiarla. */
async function paraCambiar(db: Db, e: Equipo, classId: string, now: Date) {
  const [c] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!e.permissions.has('clases.cambiar')) throw new UserFacingError(SIN_PERMISO);
  return c;
}

export async function cancelarClase(db: Db, e: Equipo, input: { classId: string; reason?: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now);
  const r = await cancelClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.cancelar', entity: 'clase', entityId: c.id, summary: `Canceló ${claseEnTexto(c)}` });
  return r;
}

export async function cerrarDia(db: Db, e: Equipo, input: { date: string; classIds?: string[]; reason?: string }, now: Date) {
  if (!e.permissions.has('clases.cambiar')) throw new UserFacingError(SIN_PERMISO);
  const r = await closeDay(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'dia.cerrar', entity: 'dia', entityId: input.date, summary: `Cerró el día ${dayMonth(input.date)} (${r.classes.length} ${r.classes.length === 1 ? 'clase' : 'clases'})` });
  return r;
}
```

(`paraCambiar` revisa el permiso aparte de `acceso().cambiar` a propósito: así la regla de «ya empezó» o «ya terminó» la dice el núcleo con su texto. `claseEnTexto` devuelve «la clase del 25 nov a las 8:00 AM».)
- [ ] **Paso 5:** `P test tests/booking-class-cancel.test.ts tests/equipo-clases.test.ts` → pasan; `tsc`; `lint`.
- [ ] **Paso 6:** commit «Panel: cerrar un día en una sola transacción; cancelar y cerrar con permiso y bitácora».

### Tarea 9: A quién no le llegó el aviso

**Files:** Create `src/lib/equipo/entrega.ts`; Create `tests/equipo-entrega.test.ts`

- [ ] **Paso 1: prueba que falla.**

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  const studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
  await db.update(student).set({ phone: '+52 998 111 2222' }).where(eq(student.id, llena[1].studentId));
  await cancelClass(db, SISTEMA, { classId: cls }, NOW);
});

const marcar = (studentId: string, v: Partial<typeof studentNotification.$inferInsert>) =>
  db.update(studentNotification).set(v).where(eq(studentNotification.studentId, studentId));

describe('a quién le llegó el aviso de la clase cancelada', () => {
  it('le llegó por algún canal, no le llegó por ninguno, o todavía se está mandando', async () => {
    await marcar(llena[0].studentId, { deliveredAt: NOW, emailResult: 'enviado', pushResult: 'sin_aparato' });
    await marcar(llena[1].studentId, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' });
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_cancelada' }, NOW);
    const de = (id: string) => r.find((x) => x.alumna.id === id)!;
    expect(de(llena[0].studentId).estado).toBe('le_llego');
    expect(de(llena[1].studentId)).toMatchObject({ estado: 'no_le_llego', alumna: { phone: '+52 998 111 2222' } });
    expect(de(llena[2].studentId).estado).toBe('enviando');
    expect(r.map((x) => x.estado)).toEqual(['no_le_llego', 'enviando', 'enviando', 'enviando', 'le_llego']); // primero las que no
  });

  it('una coach no lo ve', async () => {
    await expect(entregaDeAvisos(db, await makeEquipo(db, 'coach'), { classId: cls, tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No encontramos esa clase.');
  });
});
```

- [ ] **Paso 2:** falla. **Paso 3:** `src/lib/equipo/entrega.ts`:

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

export type TipoAvisoClase = 'clase_cancelada' | 'clase_movida' | 'coach_cambiada';
export type Entrega = {
  alumna: { id: string; name: string; lastName: string; phone: string | null };
  estado: 'le_llego' | 'no_le_llego' | 'enviando';
  correo: string | null;
  app: string | null;
};
const ORDEN = { no_le_llego: 0, enviando: 1, le_llego: 2 } as const;

/**
 * Por cada alumna de la clase, cómo salió el último aviso de ese tipo (spec 2A, sección 7: «a quién no le llegó por
 * ningún canal, para que le avise de otra forma»). Lo ven quienes ven la clase y pueden cambiarla o reservar por alumnas.
 */
export async function entregaDeAvisos(db: DbOrTx, e: Equipo, input: { classId: string; tipo: TipoAvisoClase }, now: Date): Promise<Entrega[]> {
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!e.permissions.has('clases.cambiar') && !e.permissions.has('reservas.alumnas')) throw new UserFacingError(SIN_PERMISO);
  const reservas = await db.select({ id: booking.id }).from(booking).where(eq(booking.classId, c.id));
  if (reservas.length === 0) return [];
  const ids = new Set(reservas.map((r) => r.id));
  const avisos = await db
    .select({ n: studentNotification, s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone } })
    .from(studentNotification)
    .innerJoin(student, eq(student.id, studentNotification.studentId))
    .where(and(eq(studentNotification.kind, input.tipo), inArray(studentNotification.studentId, db.select({ id: booking.studentId }).from(booking).where(eq(booking.classId, c.id)))));
  // La clave lleva la reserva en su segundo pedazo («cancelada:<reserva>», «movida:<reserva>:<hora>»): solo los de esta clase.
  const deLaClase = avisos.filter((x) => ids.has(x.n.dedupeKey.split(':')[1]));
  const ultimo = new Map<string, (typeof deLaClase)[number]>();
  for (const x of deLaClase) if (!ultimo.has(x.s.id) || ultimo.get(x.s.id)!.n.createdAt < x.n.createdAt) ultimo.set(x.s.id, x);
  return [...ultimo.values()]
    .map(({ n, s }): Entrega => ({
      alumna: s,
      estado: n.deliveredAt === null ? 'enviando' : n.emailResult === 'enviado' || n.pushResult === 'enviado' ? 'le_llego' : 'no_le_llego',
      correo: n.emailResult,
      app: n.pushResult,
    }))
    .sort((x, y) => ORDEN[x.estado] - ORDEN[y.estado] || x.alumna.name.localeCompare(y.alumna.name, 'es'));
}
```

(El orden de la prueba con nombres «Llena 1…5» sale de `localeCompare`: ajustar la lista esperada si el nombre manda otro orden entre las «enviando».)
- [ ] **Paso 4:** pasa; `tsc`; `lint`. **Paso 5:** commit «Panel: a quién le llegó el aviso de una clase».

### Tarea 10: Mover una clase (mismo día)

**Files:** Create `src/lib/booking/class-move.ts`; Modify `src/lib/booking/decide.ts`, `cancel.ts`, `move.ts`, `src/lib/alumna/cambiar-clase.ts`, `src/lib/alumna/mis-clases.ts`; Modify `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts`, `bandeja-vista.ts`, `vigencia.ts`; Modify `src/lib/equipo/clases.ts`; Create `tests/booking-class-move.test.ts`; Modify `tests/avisos-canales.test.ts`

- [ ] **Paso 1: pruebas que fallan.** `tests/booking-class-move.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, studentNotification } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveClass } from '@/lib/booking/class-move';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
});

describe('mover una clase', () => {
  it('cambia la hora el mismo día, guarda la de antes y avisa a cada alumna', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ startsAt: at('2026-11-25', '09:00'), movedFrom: at('2026-11-25', '08:00'), localDate: '2026-11-25' });
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_movida');
    expect(avisos).toHaveLength(5);
    expect(avisos[0]).toMatchObject({ title: 'Tu clase cambió de hora', body: 'Ahora es el Mié 25 nov · 9:00 AM con Gaby; antes era a las 8:00 AM. Si no te queda, cancélala sin costo.' });
  });

  it('quien reservó antes de que se moviera cancela sin costo aunque falten menos de 6 horas; quien reservó después, no', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const ella = llena[0];
    const r = await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId }, at('2026-11-25', '07:00'));
    expect(r.kind).toBe('a_tiempo');
    const [b] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    expect(await balanceOf(db, b.packageId)).toBe(12);
    const nueva = await makeStudent(db, 'Nueva');
    await grantPackage(db, SISTEMA, { studentId: nueva, typeKey: '12' }, NOW);
    const nb = await book(db, alumna(nueva), { studentId: nueva, classId: cls }, at('2026-11-25', '06:00'));
    expect((await cancelBooking(db, alumna(nueva), { studentId: nueva, bookingId: nb.bookingId, expected: 'tarde' }, at('2026-11-25', '07:00'))).kind).toBe('tarde');
  });

  it('Mis clases le ofrece cancelar a tiempo y cambiar de clase', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const m = await loadMisClases(db, llena[0].studentId, at('2026-11-25', '07:00'));
    expect(m.proximas[0].puede).toMatchObject({ cancelar: 'a_tiempo', cambiarClase: true });
  });

  it('no a una hora con otra clase, ni ya empezada, ni a una hora pasada', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '09:30' }, NOW)).rejects.toThrow('A esa hora ya hay otra clase.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '07:00' }, at('2026-11-25', '08:10'))).rejects.toThrow('Esta clase ya empezó.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '06:00' }, at('2026-11-25', '07:00'))).rejects.toThrow('Esa hora ya pasó.');
  });
});
```

(Si `loadMisClases` pide otra firma u otro nombre en la rama, usar el de `grep -n "export async function" src/lib/alumna/mis-clases.ts`.) En `tests/avisos-canales.test.ts`, sumar `'clase_movida'` y `'coach_cambiada'` a la lista de «la tabla trae todos los tipos».
- [ ] **Paso 2:** fallan.
- [ ] **Paso 3: cancelar sin costo.** En `decide.ts`:

```ts
/** Regla 4: a tiempo hasta N horas antes (incluida esa hora exacta); después, tarde. Si el estudio movió la clase después de que reservó, siempre a tiempo (2026-11-25, «mover una clase»). */
export function cancelKind(startsAt: Date, now: Date, rules: Pick<BookingRules, 'cancelarHoras'>, movidaDespues = false): CancelKind {
  const left = startsAt.getTime() - now.getTime();
  if (left <= 0) return 'ya_empezo';
  if (movidaDespues) return 'a_tiempo';
  return left >= rules.cancelarHoras * HOUR ? 'a_tiempo' : 'tarde';
}

/** El estudio movió la clase después de que se hizo esta reserva. */
export const movidaDespues = (cls: { movedAt: Date | null }, b: { createdAt: Date }) => cls.movedAt !== null && b.createdAt.getTime() < cls.movedAt.getTime();
```

Las cuatro llamadas: `cancel.ts` → `cancelKind(cls.startsAt, now, rules, movidaDespues(cls, b))`; `move.ts` → `cancelKind(from.startsAt, now, rules, movidaDespues(from, old))`; `cambiar-clase.ts` → sumar `movedAt: classSession.movedAt, bookedAt: booking.createdAt` al `select` y llamar `cancelKind(row.startsAt, now, rules, movidaDespues(row, { createdAt: row.bookedAt }))`; `mis-clases.ts` → sumar los mismos dos campos al `select`, sacarlos en la desestructuración junto a `packageId` (`({ packageId, movedAt, bookedAt, ...r })`) y llamar `cancelKind(r.startsAt, now, rules, movidaDespues({ movedAt }, { createdAt: bookedAt }))`.
- [ ] **Paso 4: los avisos.** En `notices.ts`: sumar `| 'clase_movida' | 'coach_cambiada'` a `NoticeKind` y

```ts
  /** El estudio movió la clase a otra hora del mismo día (panel). `antes` es la hora de Cancún de antes, «08:00». */
  claseMovida: (bookingId: string, c: ClassLabel, antes: string, now: Date): Notice => ({
    kind: 'clase_movida',
    title: 'Tu clase cambió de hora',
    body: `Ahora es el ${c.when} con ${c.coach}; antes era a ${laHora(antes)}. Si no te queda, cancélala sin costo.`,
    href: '/mis-clases',
    dedupeKey: `movida:${bookingId}:${now.getTime()}`,
  }),
  coachCambiada: (bookingId: string, c: ClassLabel, now: Date): Notice => ({
    kind: 'coach_cambiada',
    title: 'Cambió tu coach',
    body: `${c.when}: ahora te da la clase ${c.coach}.`,
    href: '/mis-clases',
    dedupeKey: `coach:${bookingId}:${now.getTime()}`,
  }),
```

En `canales.ts`, `CHANNELS`: `clase_movida: { email: 'siempre', app: true, type: null },` y `coach_cambiada: { email: 'respaldo', app: true, type: null },`. En `bandeja-vista.ts`, `ICONOS`: `clase_movida: 'cal', coach_cambiada: 'cal',`. En `vigencia.ts`, agregar los dos al `case 'reserva_hecha': case 'reserva_cambiada':` (solo si la reserva sigue en pie y hasta que empieza).
- [ ] **Paso 5: el núcleo.** `src/lib/booking/class-move.ts`:

```ts
import { and, eq, ne, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, type StudioActor } from './core';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules } from './rules';
import { studioInstant, studioTime } from './time';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Mover una clase a otra hora del mismo día (2026-11-25, punto 2): las reservas se quedan, cada alumna recibe aviso y
 * puede cancelar sin costo aunque falten menos de las horas de cancelar (`movidaDespues`). Del mismo día para no tocar
 * el tope del Ilimitado, las pausas ni la vigencia. Una oferta de la fila en pie no dura más allá del nuevo cierre.
 */
export async function moveClass(db: Db, actor: StudioActor, input: { classId: string; time: string }, now: Date): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    const to = studioInstant(cls.localDate, input.time);
    if (to.getTime() === cls.startsAt.getTime()) throw new UserFacingError('Elige una hora distinta.');
    if (to.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
    const fin = new Date(to.getTime() + cls.durationMinutes * 60_000);
    const [choca] = await tx
      .select({ id: classSession.id })
      .from(classSession)
      .where(
        and(
          eq(classSession.status, 'programada'),
          ne(classSession.id, cls.id),
          sql`${classSession.startsAt} < ${fin.toISOString()}::timestamptz`,
          sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${to.toISOString()}::timestamptz`,
        ),
      );
    if (choca) throw new UserFacingError('A esa hora ya hay otra clase.');
    await tx.update(classSession).set({ startsAt: to, movedAt: now, movedFrom: cls.movedFrom ?? cls.startsAt }).where(eq(classSession.id, cls.id));
    const rules = await getBookingRules(tx);
    const cierre = new Date(to.getTime() - rules.cierraMinutos * 60_000);
    await tx
      .update(waitlistEntry)
      .set({ offerExpiresAt: sql`least(${waitlistEntry.offerExpiresAt}, ${cierre.toISOString()}::timestamptz)` })
      .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida')));
    const movida = { ...cls, startsAt: to };
    await expireDueOffers(tx, movida, rules, now);
    const label = await classLabel(tx, movida);
    const rows = await tx.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now));
    return { notified: rows.length };
  });
}
```

(Choque de índice único: si a la vez otra cosa pone una clase a esa hora, `class_session_start_idx` lo impide y la transacción falla; está bien.)
- [ ] **Paso 6: el permiso.** En `src/lib/equipo/clases.ts`:

```ts
export async function moverClase(db: Db, e: Equipo, input: { classId: string; time: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now);
  const r = await moveClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.mover', entity: 'clase', entityId: c.id, summary: `Movió ${claseEnTexto(c)} a ${laHora(input.time)}` });
  return r;
}
```

(imports `moveClass`, `laHora`). Y en `tests/equipo-clases.test.ts`: «Gerencia mueve y queda “Movió la clase del 25 nov a las 8:00 AM a las 9:00 AM”; Recepción no puede».
- [ ] **Paso 7:** `P test tests/booking-class-move.test.ts tests/equipo-clases.test.ts tests/booking-cancel.test.ts tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-mis-clases.test.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts tests/avisos-bandeja-vista.test.ts` → pasan; `tsc`; `lint`.
- [ ] **Paso 8:** commit «Panel: mover una clase el mismo día; quien ya tenía lugar cancela sin costo».

### Tarea 11: Cambiar la coach de un día

**Files:** Modify `src/lib/booking/class-move.ts` (sumar), `src/lib/equipo/clases.ts`; Modify `tests/booking-class-move.test.ts`, `tests/equipo-clases.test.ts`

- [ ] **Paso 1: pruebas que fallan** (en `booking-class-move.test.ts`):

```ts
describe('cambiar la coach de un día', () => {
  it('cambia solo esa clase y avisa a quien tiene lugar', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].coachId).toBe(mary.id);
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada');
    expect(avisos).toHaveLength(5);
    expect(avisos[0].body).toBe('Mié 25 nov · 8:00 AM: ahora te da la clase Mary.');
  });

  it('no a la misma, ni a alguien quitado del equipo', async () => {
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: studio.coachId }, NOW)).rejects.toThrow('Ya es su coach.');
    const [ida] = await db.insert(teamMember).values({ name: 'Ida', role: 'Instructora', kind: 'instructora', sortOrder: 3, removedAt: NOW }).returning();
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: ida.id }, NOW)).rejects.toThrow('No encontramos a esa coach.');
  });
});
```

(El cuerpo dice «Mary»: `classLabel` usa `coachShortName`; ajustar si su regla da otro nombre corto.)
- [ ] **Paso 2:** fallan. **Paso 3:**

```ts
/** Cambiar la coach de una sola clase (panel). Avisa a quien tiene lugar; el horario semanal no cambia. */
export async function changeClassCoach(db: Db, actor: StudioActor, input: { classId: string; coachId: string }, now: Date): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    if (cls.coachId === input.coachId) throw new UserFacingError('Ya es su coach.');
    const [coach] = isUuid(input.coachId) ? await tx.select({ id: teamMember.id }).from(teamMember).where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt))) : [];
    if (!coach) throw new UserFacingError('No encontramos a esa coach.');
    await tx.update(classSession).set({ coachId: coach.id }).where(eq(classSession.id, cls.id));
    const label = await classLabel(tx, { ...cls, coachId: coach.id });
    const rows = await tx.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.coachCambiada(b.id, label, now));
    return { notified: rows.length };
  });
}
```

(imports `isNull`, `teamMember`, `isUuid`). En `equipo/clases.ts`, `cambiarCoach` como `moverClase`, con bitácora `clase.coach` y resumen `` `Cambió la coach de ${claseEnTexto(c)}` ``.
- [ ] **Paso 4:** pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: cambiar la coach de un día, con aviso».

### Tarea 12: Reservar, cambiar y cancelar por una alumna

**Files:** Create `src/lib/equipo/reservas.ts`; Create `tests/equipo-reservas.test.ts`

- [ ] **Paso 1: pruebas que fallan.**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { creditMovement, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { buscarAlumnas, cancelarPorAlumna, cambiarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { eq } from 'drizzle-orm';

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
});

describe('reservar por una alumna', () => {
  it('Recepción la busca por nombre o apellido, sin acentos, y reserva; el movimiento dice que fue el equipo', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, 'perez')).map((a) => a.id)).toEqual([ana]);
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect(r.reformerNumber).toBeGreaterThan(0);
    const [m] = (await db.select().from(creditMovement)).filter((x) => x.reason === 'reserva');
    expect(m).toMatchObject({ actorKind: 'equipo', actorId: recepcion.id });
  });

  it('cancela tarde con la regla de siempre, y cambia de clase', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    const r2 = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect((await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r2.bookingId, expected: 'tarde' }, at('2026-11-25', '05:00'))).kind).toBe('tarde');
  });

  it('sin el permiso, ni buscar ni reservar', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(buscarAlumnas(db, coach, 'ana')).rejects.toThrow('No tienes permiso');
    await expect(reservarPorAlumna(db, coach, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
  });
});
```

- [ ] **Paso 2:** fallan. **Paso 3:** `src/lib/equipo/reservas.ts`:

```ts
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { UserFacingError } from '@/lib/errors';
import { SIN_PERMISO, type Equipo } from './acceso';

const puede = (e: Equipo) => {
  if (!e.permissions.has('reservas.alumnas')) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
};

/** Alumnas activas cuyo nombre, apellido o correo contiene el texto (sin acentos ni mayúsculas). Hasta 20. */
export async function buscarAlumnas(db: DbOrTx, e: Equipo, q: string) {
  puede(e);
  const t = q.trim();
  if (t.length < 2) return [];
  const like = `%${t.replace(/[%_\\]/g, '\\$&')}%`;
  return db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone })
    .from(student)
    .where(
      and(
        eq(student.active, true),
        sql`unaccent(${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}) ilike unaccent(${like})`,
      ),
    )
    .orderBy(asc(student.name), asc(student.lastName))
    .limit(20);
}

export const reservarPorAlumna = (db: Db, e: Equipo, input: { studentId: string; classId: string; reformerId?: string }, now: Date) => book(db, puede(e), input, now);
export const cambiarPorAlumna = (db: Db, e: Equipo, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date) => moveBooking(db, puede(e), input, now);
/** El equipo dice en `expected` lo que le enseñó la pantalla: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`). */
export const cancelarPorAlumna = (db: Db, e: Equipo, input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }, now: Date) => cancelBooking(db, puede(e), input, now);
```

**Antes de usar `unaccent`:** `grep -rn "unaccent" drizzle src` — si la extensión no está en las migraciones, **no** crearla (sería otra migración): quitar `unaccent(…)` y comparar con `lower(…) like lower(…)`, y cambiar la prueba a `'pérez'`. Decírselo al usuario en el informe de la tarea.
- [ ] **Paso 4:** pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: reservar, cambiar y cancelar por una alumna, y buscarla».

### Tarea 13: Pausas para el equipo

**Files:** Create `src/lib/equipo/pausas.ts`; Create `tests/equipo-pausas.test.ts`

- [ ] **Paso 1: pruebas que fallan.** Con el arreglo de `tests/booking-freeze-list.test.ts` (copiar su `beforeEach` para tener una solicitud en revisión): (a) Recepción lista y contesta «no» con nota, y `decidedBy` queda con su id; (b) la coach recibe «No tienes permiso» en las dos; (c) `contarPausas` da 1 y 0 después de contestar.
- [ ] **Paso 2:** fallan. **Paso 3:**

```ts
import type { Db, DbOrTx } from '@/db';
import { countPendingFreezes, listFreezeRequests, type FreezeStatus } from '@/lib/booking/freeze-list';
import { resolveFreeze } from '@/lib/booking/freeze';
import { UserFacingError } from '@/lib/errors';
import { SIN_PERMISO, type Equipo } from './acceso';

const puede = (e: Equipo) => {
  if (!e.permissions.has('pausas.contestar')) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
};

/** Las solicitudes (por omisión, las que esperan respuesta). El motivo puede traer salud: nunca a la bitácora. */
export const listarPausas = (db: DbOrTx, e: Equipo, now: Date, status?: FreezeStatus[]) => (puede(e), listFreezeRequests(db, now, status ? { status } : {}));
export const contarPausas = (db: DbOrTx, e: Equipo) => (puede(e), countPendingFreezes(db));
/** «Aceptar» revisa otra vez lo que pudo cambiar (`acceptProblem`); «No» lleva la nota para la alumna (hasta 280). */
export async function contestarPausa(db: Db, e: Equipo, input: { requestId: string; accept: boolean; note?: string }, now: Date) {
  if (input.note && input.note.trim().length > 280) throw new UserFacingError('Es muy larga. Usa hasta 280 letras.', 'note');
  return resolveFreeze(db, puede(e), input, now);
}
```

(El tope de 280 es nuevo: `teamNote` no tenía tope. Si el usuario prefiere otro, cambia aquí y en su prueba.)
- [ ] **Paso 4:** pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: pausas para el equipo, con su permiso».

### Tarea 14: Acciones de servidor

**Files:** Create `src/lib/equipo/sesion.ts`; Create `src/app/panel/clases/actions.ts`, `src/app/panel/pausas/actions.ts`; Create `tests/equipo-acciones.test.ts`

- [ ] **Paso 1: leer** `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md`.
- [ ] **Paso 2: prueba que falla.** Con el mismo arreglo de `tests/account-photo.test.ts` (sesión de prueba con `vi.mock('@/lib/session', …)`, `next/cache` con `revalidatePath` vacío, `globalThis.__lumaDb = db`):

```ts
const { pasarListaAction, guardarNotaAction, cancelarClaseAction, diaAction } = await import('@/app/panel/clases/actions');
const { contestarPausaAction } = await import('@/app/panel/pausas/actions');

it('la acción usa la cuenta real y sus permisos; con «Ver como» no guarda', async () => {
  const gerencia = await makeMember(db, { role: 'duena' });
  const real = await loadMember(db, gerencia.id);
  state.session = { real: real!, viewed: null, viewAsEnded: false, sessionId: 's' } as never;
  expect(await cancelarClaseAction({ classId: cls })).toMatchObject({ ok: true });
  state.session = { real: real!, viewed: (await loadMember(db, (await makeMember(db, { role: 'recepcion' })).id))!, viewAsEnded: false, sessionId: 's' } as never;
  expect(await guardarNotaAction({ classId: cls, text: 'hola' })).toMatchObject({ ok: false });
});

it('datos que no son de fiar: «Revisa los datos.»', async () => {
  expect(await pasarListaAction({ bookingId: 5, mark: 'llego' } as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
  expect(await pasarListaAction({ bookingId: 'x', mark: 'tarde' } as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
});

it('leer el día usa a la persona que se ve (también en «Ver como»)', async () => {
  // sesión con viewed = una coach ligada a la ficha: diaAction devuelve solo sus clases
});
```

(Completar la tercera prueba con `makeEquipo`-like: ligar la ficha a la persona vista y esperar `data` con las clases de su coach.)
- [ ] **Paso 3:** `src/lib/equipo/sesion.ts`:

```ts
import { db } from '@/db';
import type { Member } from '@/lib/member';
import { comoEquipo, type Equipo } from './acceso';

export const equipoDe = (m: Member): Promise<Equipo> => comoEquipo(db, m);
```

`src/app/panel/clases/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { obj, str, strOrNull } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import type { Mark } from '@/lib/booking/attendance';
import { cancelarClase, cambiarCoach, cerrarDia, moverClase } from '@/lib/equipo/clases';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { entregaDeAvisos, type TipoAvisoClase } from '@/lib/equipo/entrega';
import { pasarLista } from '@/lib/equipo/lista';
import { guardarNota } from '@/lib/equipo/nota';
import { buscarAlumnas, cancelarPorAlumna, cambiarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { equipoDe } from '@/lib/equipo/sesion';
import { UserFacingError } from '@/lib/errors';

const BAD = 'Revisa los datos.';
const uno = <T extends string>(v: unknown, opciones: readonly T[]): T => {
  if (typeof v !== 'string' || !(opciones as readonly string[]).includes(v)) throw new UserFacingError(BAD);
  return v as T;
};
const opcional = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : str(v));
const refrescar = () => revalidatePath('/panel', 'layout');

export async function diaAction(date: string) {
  return runReadAction(async (m) => diaParaEquipo(db, await equipoDe(m), str(date), new Date()));
}
export async function claseAction(classId: string) {
  return runReadAction(async (m) => claseParaEquipo(db, await equipoDe(m), str(classId), new Date()));
}
export async function entregaAction(input: { classId: string; tipo: TipoAvisoClase }) {
  return runReadAction(async (m) => {
    const i = obj(input);
    return entregaDeAvisos(db, await equipoDe(m), { classId: str(i.classId), tipo: uno(i.tipo, ['clase_cancelada', 'clase_movida', 'coach_cambiada'] as const) }, new Date());
  });
}
export async function buscarAlumnasAction(q: string) {
  return runReadAction(async (m) => buscarAlumnas(db, await equipoDe(m), typeof q === 'string' ? q : ''));
}

export async function pasarListaAction(input: { bookingId: string; mark: Mark }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return pasarLista(db, await equipoDe(m), { bookingId: str(i.bookingId), mark: uno(i.mark, ['llego', 'falta', 'sin_marcar'] as const) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function guardarNotaAction(input: { classId: string; text: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return guardarNota(db, await equipoDe(m), { classId: str(i.classId), text: typeof i.text === 'string' ? i.text : '' }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function cancelarClaseAction(input: { classId: string; reason?: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return cancelarClase(db, await equipoDe(m), { classId: str(i.classId), reason: opcional(i.reason) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function cerrarDiaAction(input: { date: string; classIds?: string[]; reason?: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    const classIds = i.classIds === undefined ? undefined : Array.isArray(i.classIds) ? i.classIds.map(str) : (() => { throw new UserFacingError(BAD); })();
    return cerrarDia(db, await equipoDe(m), { date: str(i.date), classIds, reason: opcional(i.reason) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function moverClaseAction(input: { classId: string; time: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return moverClase(db, await equipoDe(m), { classId: str(i.classId), time: str(i.time) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function cambiarCoachAction(input: { classId: string; coachId: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return cambiarCoach(db, await equipoDe(m), { classId: str(i.classId), coachId: str(i.coachId) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function reservarPorAlumnaAction(input: { studentId: string; classId: string; reformerId?: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return reservarPorAlumna(db, await equipoDe(m), { studentId: str(i.studentId), classId: str(i.classId), reformerId: opcional(i.reformerId) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function cambiarPorAlumnaAction(input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return cambiarPorAlumna(db, await equipoDe(m), { studentId: str(i.studentId), bookingId: str(i.bookingId), toClassId: str(i.toClassId), reformerId: opcional(i.reformerId) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}
export async function cancelarPorAlumnaAction(input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }) {
  const r = await runAction(async (m) => {
    const i = obj(input);
    return cancelarPorAlumna(db, await equipoDe(m), { studentId: str(i.studentId), bookingId: str(i.bookingId), expected: uno(i.expected, ['a_tiempo', 'tarde'] as const) }, new Date());
  });
  if (r.ok) refrescar();
  return r;
}

export type { ActionResult };
```

(`strOrNull` no se usa: quitar el import si el lint lo marca.) `src/app/panel/pausas/actions.ts`: `pausasAction()` (`runReadAction` → `listarPausas`), `contarPausasAction()` y `contestarPausaAction({ requestId, accept, note? })` (`runAction`, `bool(i.accept)`, `refrescar()`), con el mismo estilo.

**Ojo:** un `'use server'` solo puede exportar funciones async; el `export type` está permitido (se borra al compilar). Si `tsc` o el build se quejan, quitarlo.
- [ ] **Paso 4:** `P test tests/equipo-acciones.test.ts tests/action-result-keys.test.ts` → pasan; `tsc`; `lint`; `P build` (que las acciones compilan como acciones de servidor).
- [ ] **Paso 5:** commit «Panel: acciones de servidor de clases y pausas (sin páginas)».

### Tarea 15: Postgres real y lo que se encima

**Files:** Create `tests/pg/panel.pg.test.ts`

- [ ] **Paso 1:** con `startRealPostgres` y `overlapTools` (como `tests/pg/espera.pg.test.ts`), cuatro casos, cada uno en las dos órdenes (`inOrder`):
  1. `markAttendance` (falta) contra `closeFinishedClasses` de la misma clase: al final la reserva es `falta`, nunca `tomada` con `attendance = 'falta'`.
  2. `closeDay` contra `book` de una alumna en una de esas clases: o la reserva entra y se regresa con la clase, o `book` falla con «El estudio canceló esta clase.»; el saldo cuadra (`tests/helpers/invariantes-reservas.ts`).
  3. `moveClass` contra `cancelBooking` de la alumna con `expected: 'tarde'`: si el cancelar va primero, se descuenta; si va después, `a_tiempo` (y si mandó `'tarde'`, igual se regresa: `expected` solo frena el caso contrario).
  4. `closeDay` de dos días con alumnas en común contra `cancelClass` de una de esas clases: ninguna se traba más de lo que `inBookingTx` reintenta; las clases quedan canceladas una vez.
- [ ] **Paso 2:** `P test:pg` → pasan todas (las de antes y estas).
- [ ] **Paso 3:** commit «Panel: pruebas con Postgres real de lista, cerrar día y mover clase».

### Tarea 16: Cierre

- [ ] `P test` completo, `P test:pg`, `P exec tsc --noEmit`, `P lint` (0 errores), `P build`.
- [ ] Navegador, para ver que nada de la alumna se rompió: `$env:E2E_PORT='3105'; P test:e2e`. Comparar contra lo que da `reservas-2` hoy (495 sin fallos el 2026-12-06); un fallo nuevo se arregla antes de seguir.
- [ ] `git log --format=%B reservas-2..HEAD | grep -ci claude` → 0.
- [ ] Revisión final de la rama en agente aparte (Opus, high) contra este plan; si el usuario lo aprueba, casos para romper con Fable en agente aparte (permisos, salud y lo que se encima).
- [ ] Anotar en este plan «Avance de la ejecución» (commits por tarea, lo que cambió, pruebas) y en `luma\RUTA-EJECUCION-2.md` el avance del carril del panel. Actualizar la memoria `luma-permisos` con los nueve permisos y sus claves.
- [ ] **No unir a `reservas-2` ni subir:** decirle al usuario que está listo y esperar su OK. Antes de llegar a `main`, la migración 0021 y el reparto de permisos corren en el despliegue (`db:migrate` y `db:seed`).

## Revisión propia contra lo pedido

- Hoy (clases del día, quién viene, reformer, lista, salud a la vista de su coach): tareas 4, 5 y 7. Pausas: 13. Clases (cancelar, mover, a quién no le llegó): 8, 9, 10; cambiar la coach y cerrar un día: 11 y 8. Reservar por una alumna (parte del bloque 1): 12. Nota de la clase y su prueba: 6. Marcas «sin clases» y «vence ese día»: 7. Permisos por persona: 1, 2 y `acceso`.
- Alumnas (ficha, paquetes, devolver, ajustar, dar paquete), horario y reformers, paquetes, políticas, textos legales e ícono: fuera, a la espera de los bloques 2 y 3 (lo pidió el usuario).
- Cumpleaños, metas y nuevas del día, «Para seguimiento» y llegada sin reserva: fuera (bloques 2 y 4).

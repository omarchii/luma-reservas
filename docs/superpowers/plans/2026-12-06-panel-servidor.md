# Panel del equipo, servidor (bloque 1 del diseño): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, lo que el equipo hace desde el panel en el día a día y que ya está decidido: permisos por persona, ver el día y una clase, pasar lista, la nota de la clase, contestar pausas, cancelar, mover y cerrar clases, cambiar la coach de un día, reservar por una alumna y saber a quién no le llegó un aviso.

**Architecture:** Las reglas que tocan reservas y saldo viven en `src/lib/booking/` (como en la 2A) y reciben un `StudioActor`. Encima, una capa nueva `src/lib/equipo/` decide **quién puede** con una sola función pura (`acceso`), arma las lecturas para las pantallas y anota en la bitácora lo que hace el equipo. Las acciones de servidor (`src/app/panel/clases/actions.ts` y `src/app/panel/pausas/actions.ts`) solo traducen: sesión → `Equipo` → servicio → `ActionResult`. Cada acción es un permiso por persona (memoria `luma-permisos`); las plantillas por rol solo precargan.

**Tech Stack:** Next.js 16 (acciones de servidor), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas. **Una migración** (tarea 3), que el usuario tiene que aprobar antes de que se programe.

**Escrito el 2026-12-06** en la rama `reservas-panel-servidor` (worktree `luma\.worktrees\r-panel-servidor`), salida de `reservas-2` en `585e504`. Puerto de navegador: `E2E_PORT=3105`.

**Corregido el 2026-12-06** con la revisión (`luma\research\revisiones\plan-panel-servidor-2026-12-06.md`: 4 que bloquean, 8 que conviene arreglar, 5 menores) y las respuestas del usuario a las 15 preguntas («todo como recomiendas»). Cuatro hallazgos más, del código: Railway corre `scripts/release.ts` y no `db:seed` (el reparto va en los dos); `getHealth` es la única lectura de `student_health` (el panel pasa por ahí); `unaccent` no existe en la base (se busca con `translate`); y el arreglo 6 de la revisión no cerraba el hueco de salud (lo de salud se parte en dos permisos).

**Fuentes de lo decidido:** `luma\RUTA-EJECUCION-2.md` («El carril del panel»); memoria `luma-permisos` (plantillas del 2026-11-25 y el cambio del 2026-11-26); `research\diseno-ui-ux\reservas-panel-equipo\respuestas\2026-11-25-antes-de-construir.md` (mover una clase, objeción 3 de pasar lista); `research\diseno-ui-ux\panel-reservas-2026-12-05\ELECCION-LINEA.md` (D-30: quién marca la lista y cuándo corrige Gerencia, qué hace «Cerrar este día»); spec 2A (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`), reglas 9 y 10, secciones 7 y 8.

---

## Qué entra y qué no

**Entra (decidido):**

| Pieza | Qué decide el servidor |
|---|---|
| Permisos | Doce permisos nuevos, sus textos y sus plantillas de arranque (tarea 1), repartidos una vez a las cuentas que ya existen (tarea 2). |
| El día y una clase | Qué clases ve cada quien, quién viene y en qué reformer, marcas «sin clases» y «vence ese día», lo de salud solo a quien puede, la fila de espera, la nota (tarea 7). |
| Pasar lista | La coach de la clase marca «Llegó» o «Falta»; Gerencia corrige cuando terminó; Recepción solo ve. Sin marcar cuenta como tomada (tareas 4 y 5). |
| Nota de la clase | Corta (140), solo para el equipo; nunca llega a la alumna, con prueba (tarea 6). |
| Pausas | Listar y contestar con su permiso (tarea 13; el servidor de la 2A ya resuelve). |
| Cancelar una clase y cerrar un día | Con permiso y bitácora; cerrar un día cancela, en una sola transacción, las clases de ese día que aún no empiezan (tarea 8). |
| A quién no le llegó | Por clase: a quién le llegó el aviso, a quién no y a quién todavía se le está mandando, con su teléfono (tarea 9). |
| Mover una clase | Las reservas se quedan, se avisa a cada alumna y a la fila de espera, y quien ya tenía lugar puede cancelar sin costo aunque falten menos de 6 horas (tarea 10). |
| Cambiar la coach de un día | Cambia esa clase y se avisa (tarea 11). |
| Reservar por una alumna | Buscarla y reservar, cambiar o cancelar por ella con las reglas de siempre (tarea 12). |

**No entra (espera a los bloques 2, 3 y 4 de D1, o a decisiones abiertas):** la ficha y la lista de Alumnas, darle un paquete, devolver una clase perdida, ajustar el saldo, llegada sin reserva, el horario semanal y los reformers, paquetes, políticas, textos legales e ícono (con sus permisos), «Para seguimiento», cumpleaños, metas y nuevas del día, el interruptor «Se puede reservar» de cada clase (duda abierta de la sección 11), reabrir un día cerrado y la semana o el mes del panel. Cada una llega con su plan y suma sus permisos al catálogo entonces.

**NAV_ITEMS:** este plan no agrega renglones al menú: un renglón sin página da 404 y el buscador lo ofrecería. El plan de pantallas sumará, en `src/components/shell/nav-items.ts`, `Clases` (`/panel/clases`, `anyOf: ['clases.ver_todas', 'clases.ver_propias']`; para la coach se lee «Mis clases», D-30) en un grupo nuevo del día a día, y las pausas viven en «Te esperan» del Inicio (bloque 4), sin renglón propio. `anyOf` alcanza porque **ver sus clases es un permiso** (`clases.ver_propias`), no algo implícito por ser coach.

## Decisiones aprobadas por el usuario (2026-12-06, «todo como recomiendas»)

1. **Migración `0021_panel-servidor`** (tarea 3): `booking.attendance`, `attendance_at`, `attendance_by`; `class_session.staff_note`, `staff_note_at`, `staff_note_by`, `moved_at`, `moved_from`. Solo agrega columnas que pueden ir vacías; no toca datos.
2. **Pasar lista no cambia el estado de la reserva antes de que termine la clase.** «Llegó» y «Falta» se guardan aparte (`attendance`); al cerrar la clase el reloj pasa la falta a `falta` y todo lo demás a `tomada` (regla 9 intacta: sin marcar, tomada). Así ninguna pantalla de la alumna cambia. Después del cierre, una corrección cambia también el estado.
3. **Cuándo marca la coach:** desde `listaAbreMinutos` antes de empezar (30 de arranque, un ajuste nuevo de `reglasReservas`, editable en Políticas con el bloque 3) hasta que acaba ese día de Cancún (así la coach corrige su lista el mismo día: queda resuelto el supuesto de la memoria `luma-permisos`). Después, solo quien tenga «Corregir una lista», y solo con la clase terminada.
4. **Mover una clase es dentro del mismo día.** Cambiar de día afectaría el tope del Ilimitado, las pausas y la vigencia de cada paquete; para otro día se cancela y las alumnas reservan otra vez.
5. **Avisos nuevos a la alumna:** «Tu clase cambió de hora» (por correo siempre y por la app, como «El estudio canceló tu clase»), «Cambió tu coach» (por la app; por correo solo si no le llegó) y, para la fila de espera, «Cambió la hora de la clase» (por la app; correo de respaldo). Textos en la tarea 10 y la 11.
6. **Repartir los permisos nuevos a las cuentas que ya existen** (tarea 2): una sola vez, a cada cuenta los que su plantilla de rol ya trae, y a Soporte todos menos los de salud. Corre en el despliegue (`scripts/release.ts`) y en `db:seed`. La regla «cambiar una plantilla no toca a las cuentas creadas» sigue igual: esto no cambia una plantilla, reparte permisos que no existían.
7. **Lo de salud:** Gerencia en todas las clases y la coach solo en las suyas; Recepción nunca. Lesión y embarazo, solo si la alumna dio su permiso (`getHealth` los vacía si lo retiró). **El contacto de emergencia sí se enseña aunque haya retirado el permiso** (no es dato de salud y sirve en una emergencia). Para que lo que firma la alumna se cumpla aunque Gerencia marque otras casillas, son **dos permisos**: «Ver lo de salud en sus clases» (`salud.ver_propias`) y «Ver lo de salud en todas las clases» (`salud.ver_todas`); con uno solo, una coach a la que se le diera «Ver todas las clases» vería la salud de todas (el arreglo 6 de la revisión no lo cerraba). En «Ver como», lo de salud solo sale si la cuenta que entró tiene «Ver lo de salud en todas las clases». Nunca va a la bitácora, al registro del servidor ni a un error.
8. **Nota de la clase:** la escriben Gerencia, Recepción y la coach de esa clase (las mismas que la ven). Es una sola por clase: quien guarda al último la reemplaza.
9. **«Cambiar una clase» son tres permisos:** «Cancelar una clase o cerrar un día» (`clases.cancelar`), «Mover una clase» (`clases.mover`) y «Cambiar la coach de un día» (`clases.coach`). Gerencia trae los tres.
10. **«A quién no le llegó el aviso»** lo ven Gerencia y Recepción (quien tenga alguno de los tres de arriba o «Reservar por una alumna»); la coach no.
11. **Soporte** recibe todos los permisos nuevos menos los dos de salud.
12. **Gerencia trae «Pasar lista en sus clases».** Solo sirve en las clases que da ella (ficha ligada a su cuenta); a la que no da clases no le cambia nada.
13. **Nota al contestar «No» a una pausa:** hasta 280 letras.
14. **Bitácora:** pasar lista no va; sí va toda corrección: la de Gerencia y la de la coach cuando la clase ya cerró (ya le quitó o le regresó la clase a la alumna).
15. **Mover una clase avisa también a la fila de espera.** Si alguien tenía un lugar ofrecido y con la hora nueva la reserva ya quedó cerrada, vuelve a esperar con su turno, sin «Se acabó el tiempo» (misma regla que el reformer que sale de uso). Si no, su oferta no pasa del nuevo cierre.

**Los doce permisos y sus plantillas de arranque:**

| Clave | Nombre | Gerencia | Recepción | Coach | Soporte |
|---|---|---|---|---|---|
| `clases.ver_todas` | Ver todas las clases | sí | sí | no | sí |
| `clases.ver_propias` | Ver sus clases | no | no | sí | sí |
| `lista.pasar` | Pasar lista en sus clases | sí | no | sí | sí |
| `lista.corregir` | Corregir una lista | sí | no | no | sí |
| `salud.ver_propias` | Ver lo de salud en sus clases | no | no | sí | **no** |
| `salud.ver_todas` | Ver lo de salud en todas las clases | sí | no | no | **no** |
| `clases.nota` | Escribir la nota de la clase | sí | sí | sí | sí |
| `reservas.alumnas` | Reservar por una alumna | sí | sí | no | sí |
| `pausas.contestar` | Contestar pausas | sí | sí | no | sí |
| `clases.cancelar` | Cancelar una clase o cerrar un día | sí | no | no | sí |
| `clases.mover` | Mover una clase | sí | no | no | sí |
| `clases.coach` | Cambiar la coach de un día | sí | no | no | sí |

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
| `getHealth` (confirmado: `getHealth(db, studentId)`, l. 71; la única lectura de `student_health`) | `src/lib/alumna/health.ts` | `grep -n "export async function getHealth" src/lib/alumna/health.ts` |
| `loadMisClases` (confirmado: `loadMisClases(db, studentId, now)`, l. 98), `loadClase`, `loadEspera`, `loadHorario`, `listInbox` | `src/lib/alumna/mis-clases.ts`, `clase.ts`, `espera.ts`, `horario.ts`, `src/lib/avisos/bandeja.ts` | `grep -n "^export async function" src/lib/alumna/mis-clases.ts src/lib/alumna/clase.ts src/lib/alumna/espera.ts src/lib/alumna/horario.ts src/lib/avisos/bandeja.ts` |
| `EmailMode` con `'respaldo'` (confirmado: `'siempre' \| 'respaldo' \| 'no'`) | `src/lib/avisos/canales.ts` | `grep -n "EmailMode" src/lib/avisos/canales.ts` |
| `finOferta`, `bookingWindow`, `HOLDING` | `src/lib/booking/decide.ts` | `grep -n "export function finOferta\|export const HOLDING" src/lib/booking/decide.ts` |
| `toActionError`, `requirePanelSession` | `src/lib/action-result.ts`, `src/lib/session.ts` | `grep -n "export" src/lib/action-result.ts src/lib/session.ts` |
| Lo que corre Railway antes de desplegar (confirmado: `pnpm release` → `scripts/release.ts`, **no** `db:seed`) | `scripts/release.ts`, `README.md` («Pre-deploy command») | `grep -n "syncCatalog" scripts/release.ts scripts/seed.ts` |
| `runAction`, `runReadAction`; `obj`, `str`, `strOrNull` | `src/lib/action-result.ts`, `src/lib/action-input.ts` | `grep -n "^export" src/lib/action-result.ts src/lib/action-input.ts` |
| `logAudit` | `src/lib/audit.ts` | `grep -n "export async function logAudit" src/lib/audit.ts` |
| Ayudantes de prueba | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/pg/*.ts` | `grep -n "^export" tests/helpers/booking.ts tests/helpers/db.ts tests/pg/helpers.ts tests/pg/overlap.ts` |

- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] `P test tests/permissions.test.ts tests/booking-class-cancel.test.ts tests/booking-clock.test.ts tests/booking-freeze.test.ts tests/avisos-canales.test.ts` → pasan.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/permissions/catalog.ts` (cambia) | Los doce permisos y sus plantillas. |
| `src/lib/permissions/reparto.ts` (nuevo) | Reparte una vez los permisos nuevos a las cuentas que ya existen. |
| `scripts/release.ts`, `scripts/seed.ts` (cambian) | Llaman al reparto después de `syncCatalog` (Railway corre `release`; en local, `db:seed`). |
| `src/lib/alumna/health.ts` (cambia) | `getHealthMany`: la misma lectura que `getHealth`, para varias alumnas. |
| `src/lib/booking/book.ts`, `src/lib/alumna/clase.ts`, `espera.ts` (cambian) | Las lecturas de la alumna toman columnas elegidas de la clase, nunca la nota. |
| `src/db/schema/booking.ts` (cambia), `drizzle/0021_panel-servidor.sql` (nuevo) | Columnas de lista, nota y clase movida. |
| `src/lib/booking/rules.ts` (cambia) | `listaAbreMinutos`. |
| `src/lib/booking/attendance.ts` (nuevo) | `markAttendance` y `revisarMetas`. |
| `src/lib/booking/clock.ts` (cambia) | El cierre respeta la falta marcada. |
| `src/lib/booking/class-cancel.ts` (cambia) | `cancelClassInTx` y `closeDay`. |
| `src/lib/booking/class-move.ts` (nuevo) | `moveClass` y `changeClassCoach`. |
| `src/lib/booking/decide.ts`, `cancel.ts`, `move.ts`, `src/lib/alumna/cambiar-clase.ts`, `mis-clases.ts` (cambian) | Cancelar sin costo una clase que el estudio movió. |
| `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts`, `bandeja-vista.ts`, `vigencia.ts` (cambian) | Los dos avisos nuevos. |
| `src/lib/equipo/acceso.ts` | `Equipo`, `comoEquipo`, `acceso` (quién puede qué en una clase). |
| `src/lib/equipo/sesion.ts` | `permisosParaLeer` (lo de salud en «Ver como»), `runEquipoRead`, `runEquipoAction`. |
| `src/lib/equipo/dia.ts` | `diaParaEquipo`, `claseParaEquipo`. |
| `src/lib/equipo/lista.ts`, `nota.ts`, `clases.ts`, `entrega.ts`, `reservas.ts`, `pausas.ts` | Lo que hace el equipo, con su permiso y su bitácora. |
| `src/app/panel/clases/actions.ts`, `src/app/panel/pausas/actions.ts` | Acciones de servidor (sin páginas). |

---

### Tarea 1: Los doce permisos

**Files:** Modify `src/lib/permissions/catalog.ts`; Modify `tests/permissions.test.ts:37-38`; Create `tests/permisos-reservas.test.ts`

- [x] **Paso 1: prueba que falla.** `tests/permisos-reservas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, isPermissionKey, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';

const NUEVOS = [
  'clases.ver_todas',
  'clases.ver_propias',
  'lista.pasar',
  'lista.corregir',
  'salud.ver_propias',
  'salud.ver_todas',
  'clases.nota',
  'reservas.alumnas',
  'pausas.contestar',
  'clases.cancelar',
  'clases.mover',
  'clases.coach',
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

  it('las plantillas de arranque son las aprobadas (2026-12-06, decisiones 7 a 12)', () => {
    const tiene = (rol: RoleKey) => NUEVOS.filter((k) => (DEFAULT_ROLE_TEMPLATES[rol] as readonly PermissionKey[]).includes(k));
    expect(tiene('duena')).toEqual([
      'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
      'clases.cancelar', 'clases.mover', 'clases.coach',
    ]);
    expect(tiene('recepcion')).toEqual(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
    expect(tiene('coach')).toEqual(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']);
  });
});
```

(`tiene` respeta el orden de `NUEVOS`, que es el del catálogo.)
- [x] **Paso 2:** `P test tests/permisos-reservas.test.ts` → falla (`isPermissionKey('clases.ver_todas')` es false).
- [x] **Paso 3: el catálogo.** En `PERMISSION_CATALOG`, después de `web.publicar`, en este orden:

```ts
  { key: 'clases.ver_todas', label: 'Ver todas las clases', description: 'Las clases de cada día, quién viene y en qué reformer.' },
  { key: 'clases.ver_propias', label: 'Ver sus clases', description: 'Las clases que da: quién viene y en qué reformer.' },
  { key: 'lista.pasar', label: 'Pasar lista en sus clases', description: 'Marca quién llegó a las clases que da, ese mismo día.' },
  { key: 'lista.corregir', label: 'Corregir una lista', description: 'Cambia quién llegó en una clase que ya terminó.' },
  { key: 'salud.ver_propias', label: 'Ver lo de salud en sus clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de las clases que da. Lesión y embarazo, solo si ellas dieron su permiso.' },
  { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de cualquier clase que vea. Lesión y embarazo, solo si ellas dieron su permiso.' },
  { key: 'clases.nota', label: 'Escribir la nota de la clase', description: 'Una nota corta para el equipo en las clases que ve. Las alumnas nunca la ven.' },
  { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Busca a una alumna y reserva, cambia o cancela su clase.' },
  { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Acepta o no las solicitudes de pausa de las alumnas.' },
  { key: 'clases.cancelar', label: 'Cancelar una clase o cerrar un día', description: 'Cancela una clase o todas las de un día; a cada alumna se le regresa su clase y se le avisa.' },
  { key: 'clases.mover', label: 'Mover una clase', description: 'Cambia la hora de una clase dentro del mismo día; se les avisa a las alumnas.' },
  { key: 'clases.coach', label: 'Cambiar la coach de un día', description: 'Pone a otra coach en una clase; se les avisa a las alumnas.' },
```

Y las plantillas:

```ts
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach',
  ],
  recepcion: ['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar'],
  coach: ['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'],
};
```

(Antes de escribir, `grep -n "DEFAULT_ROLE_TEMPLATES" -A8 src/lib/permissions/catalog.ts`: si la plantilla de `duena` de la rama trae otros permisos de antes, se quedan y solo se suman los nuevos.)
- [x] **Paso 4: pruebas que cambian.** En `tests/permissions.test.ts` («carga las plantillas por defecto»):

```ts
    expect(await getRoleTemplate(db, 'coach')).toEqual(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']);
    expect(await getRoleTemplate(db, 'recepcion')).toEqual(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
```

(`getRoleTemplate` ordena por catálogo: `perfil.proponer` va antes de los nuevos.) Buscar otras que fijen la lista vieja: `grep -rn "\['perfil.proponer'\]\|toEqual(\[\])" tests | grep -i "plantilla\|template\|permis"`; corregir cada una con la lista nueva y anotarlo en el commit. `tests/nav.test.ts` no cambia (el menú no usa estos permisos). En `README.md`, «Permisos», cambiar la frase de las plantillas por defecto (coach y recepción ya traen los de reservas).
- [x] **Paso 5:** `P test tests/permisos-reservas.test.ts tests/permissions.test.ts tests/nav.test.ts tests/accounts.test.ts` → pasan; `P exec tsc --noEmit`.
- [x] **Paso 6:** commit «Panel: doce permisos de reservas y sus plantillas de arranque».

### Tarea 2: Repartir los permisos nuevos a las cuentas que ya existen

**Files:** Create `src/lib/permissions/reparto.ts`; Modify `src/lib/system-state.ts` (`StateKey`); Modify `scripts/release.ts`, `scripts/seed.ts`; Create `tests/permisos-reparto.test.ts`

- [x] **Paso 1: prueba que falla.**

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
  it('da a cada cuenta los nuevos de su plantilla, a Soporte todos menos salud, y una sola vez', async () => {
    const coach = await makeMember(db, { role: 'coach', permissions: ['perfil.proponer'] });
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    const gerencia = await makeMember(db, { role: 'duena', permissions: ['cuentas.gestionar'] });
    const soporte = await makeMember(db, { role: 'duena', permissions: [], support: true });
    await repartirPermisosNuevos(db, LOTE_RESERVAS);
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['clases.nota', 'clases.ver_propias', 'lista.pasar', 'perfil.proponer', 'salud.ver_propias']);
    expect([...(await getUserPermissions(db, recepcion.id))].sort()).toEqual(['clases.nota', 'clases.ver_todas', 'pausas.contestar', 'reservas.alumnas']);
    const g = await getUserPermissions(db, gerencia.id);
    expect(['clases.cancelar', 'clases.mover', 'clases.coach', 'lista.pasar', 'salud.ver_todas'].every((k) => g.has(k as never))).toBe(true);
    expect(g.has('estudio.editar')).toBe(false); // solo los nuevos
    const s = await getUserPermissions(db, soporte.id);
    expect(LOTE_RESERVAS.keys.filter((k) => !s.has(k)).sort()).toEqual(['salud.ver_propias', 'salud.ver_todas']);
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

- [x] **Paso 2:** `P test tests/permisos-reparto.test.ts` → falla (no existe el módulo).
- [x] **Paso 3:** en `src/lib/system-state.ts`, sumar a `StateKey`: `| 'permisos.reparto.reservas-panel' // cuándo se repartieron los permisos del panel de reservas a las cuentas que ya existían`. Crear `src/lib/permissions/reparto.ts`:

```ts
import { user, userPermission } from '@/db/schema';
import type { DbOrTx } from '@/db';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { toRoleKey, type PermissionKey } from './catalog';
import { getAllRoleTemplates } from './service';

export type Lote = { key: StateKey; keys: readonly PermissionKey[] };

/**
 * Lo de salud no va a Soporte (decisión del 2026-12-06): el permiso que firma la alumna dice que lo ven su coach y
 * Gerencia. Como nadie del estudio puede editar a Soporte, así se queda.
 */
export const SALUD: readonly PermissionKey[] = ['salud.ver_propias', 'salud.ver_todas'];

/** Los permisos del panel de reservas (plan del 2026-12-06). */
export const LOTE_RESERVAS: Lote = {
  key: 'permisos.reparto.reservas-panel',
  keys: [
    'clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'salud.ver_propias', 'salud.ver_todas',
    'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach',
  ],
};

/**
 * Una sola vez por lote: a cada cuenta del equipo que ya existía le da los permisos del lote que trae la plantilla
 * guardada de su rol; a Soporte, todos menos los de salud. No cambia ninguna plantilla ni toca permisos de antes. Las
 * cuentas que se crean después reciben su plantilla al crearse. Correr después de `syncCatalog` (que ya sumó los nuevos a
 * las plantillas). Lo llaman `scripts/release.ts` (Railway, antes de cada despliegue) y `scripts/seed.ts` (local).
 */
export async function repartirPermisosNuevos(db: DbOrTx, lote: Lote): Promise<number> {
  return db.transaction(async (tx) => {
    if (await readState(tx, lote.key)) return 0;
    const plantillas = await getAllRoleTemplates(tx);
    const cuentas = await tx.select({ id: user.id, role: user.role, support: user.support }).from(user);
    let dados = 0;
    for (const c of cuentas) {
      const role = toRoleKey(c.role);
      const keys = c.support ? lote.keys.filter((k) => !SALUD.includes(k)) : role ? lote.keys.filter((k) => plantillas[role].includes(k)) : [];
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

- [x] **Paso 4: donde corre.** En `scripts/release.ts` (lo que Railway corre antes de cada despliegue, «Pre-deploy command: `pnpm release`» del README), justo después de `await syncCatalog(db);`: `console.log('[release] permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));`. En `scripts/seed.ts`, igual después de su `syncCatalog`: `console.log('Permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));` (con su import en los dos). Si el reparto falla, `release` sale con error y el despliegue no sigue: es lo que se quiere.
- [x] **Paso 5:** `P test tests/permisos-reparto.test.ts tests/permissions.test.ts` → pasan; `tsc`.
- [x] **Paso 6:** commit «Panel: repartir una vez los permisos de reservas a las cuentas que ya existen».

### Tarea 3: La migración y el ajuste de la lista

**Files:** Modify `src/db/schema/booking.ts`; Create `drizzle/0021_panel-servidor.sql` (generada); Modify `src/lib/booking/rules.ts`; Modify `tests/booking-rules.test.ts`; Create `tests/panel-esquema.test.ts`

- [x] **Paso 1: prueba que falla.** `tests/panel-esquema.test.ts`:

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

- [x] **Paso 2:** `P test tests/panel-esquema.test.ts` → falla (`attendance` no existe).
- [x] **Paso 3: el esquema.** En `booking` (después de `cancelledAt`):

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
- [x] **Paso 4: generar.** `P db:generate --name panel-servidor`. Abrir `drizzle/0021_panel-servidor.sql`: solo `ALTER TABLE … ADD COLUMN`, las dos `CHECK` y las dos llaves a `user`. Si trae otra cosa (un índice o una tabla), parar y avisar al usuario.
- [x] **Paso 5: el ajuste.** En `bookingRulesSchema`, después de `llegaMinutosAntes`:

```ts
  /** La coach puede pasar lista desde estos minutos antes de que empiece la clase (plan del panel, 2026-12-06). */
  listaAbreMinutos: int(0, 240, 30),
```

En `tests/booking-rules.test.ts`, sumar `listaAbreMinutos: 30` al objeto completo de `DEFAULT_BOOKING_RULES`.
- [x] **Paso 6:** `P test tests/panel-esquema.test.ts tests/booking-rules.test.ts` → pasan; `P test` completo (la base de prueba se arma con la migración nueva); `tsc`.
- [x] **Paso 7:** commit «Panel: migración 0021 (lista, nota de la clase y clase movida) y el ajuste listaAbreMinutos».

### Tarea 4: Quién puede qué en una clase

**Files:** Create `src/lib/equipo/acceso.ts`; Create `tests/equipo-acceso.test.ts`

- [x] **Paso 1: prueba que falla.**

```ts
import { describe, expect, it } from 'vitest';
import { at } from './helpers/booking';
import { acceso, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';

const RULES = { listaAbreMinutos: 30 };
const cls = { coachId: 'jose', localDate: '2026-12-09', startsAt: at('2026-12-09', '08:00'), durationMinutes: 50, status: 'programada', closedAt: null };
const quien = (perms: PermissionKey[], coachId: string | null = null): Equipo => ({ id: 'u', name: 'X', permissions: new Set(perms), coachId });
const GERENCIA = quien(['clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach']);
const RECEPCION = quien(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
const JOSE = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'], 'jose');
const OTRA = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'], 'mary');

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

  it('Gerencia corrige solo cuando la clase terminó; en la clase de otra no pasa lista', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:49'), RULES).corregirLista).toBe(false);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-20', '10:00'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:00'), RULES).pasarLista).toBe(false);
  });

  it('una Gerencia que da la clase pasa lista en ella (decisión 12)', () => {
    const ross = { ...GERENCIA, coachId: 'jose' };
    expect(acceso(ross, cls, at('2026-12-09', '07:30'), RULES).pasarLista).toBe(true);
  });

  it('salud: Gerencia en todas, la coach solo en las suyas; Recepción no', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(GERENCIA, cls, now, RULES).salud).toBe(true);
    expect(acceso(JOSE, cls, now, RULES).salud).toBe(true);
    expect(acceso(RECEPCION, cls, now, RULES).salud).toBe(false);
  });

  it('salud: una coach a la que se le dio «Ver todas las clases» no ve la salud de las que no da', () => {
    const mary = quien(['clases.ver_todas', 'clases.ver_propias', 'salud.ver_propias'], 'mary');
    expect(acceso(mary, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: true, esSuya: false, salud: false });
  });

  it('cancelar, mover, cambiar la coach y reservar: cada uno con su permiso, antes de que termine y si sigue en pie', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: true, mover: true, cambiarCoach: true, reservar: true });
    expect(acceso(RECEPCION, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: false, reservar: true });
    expect(acceso(quien(['clases.ver_todas', 'clases.coach']), cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: true });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: false, reservar: false });
    expect(acceso(GERENCIA, { ...cls, status: 'cancelada' }, at('2026-12-09', '07:00'), RULES)).toMatchObject({
      ver: true, cancelar: false, mover: false, cambiarCoach: false, reservar: false, nota: false, pasarLista: false,
    });
  });

  it('a quién no le llegó: Gerencia y Recepción; la coach no', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(GERENCIA, cls, now, RULES).entrega).toBe(true);
    expect(acceso(RECEPCION, cls, now, RULES).entrega).toBe(true);
    expect(acceso(JOSE, cls, now, RULES).entrega).toBe(false);
  });

  it('sin ficha ligada, «Ver sus clases» no enseña nada', () => {
    expect(acceso(quien(['clases.ver_propias', 'lista.pasar']), cls, at('2026-12-09', '08:00'), RULES).ver).toBe(false);
  });
});
```

- [x] **Paso 2:** `P test tests/equipo-acceso.test.ts` → falla.
- [x] **Paso 3:** `src/lib/equipo/acceso.ts`:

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
  cancelar: boolean;
  mover: boolean;
  cambiarCoach: boolean;
  reservar: boolean;
  /** «A quién no le llegó el aviso» (decisión 10): quien cambia clases o reserva por alumnas. */
  entrega: boolean;
};

const MIN = 60_000;
const NADA: Acceso = {
  ver: false, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false,
  cancelar: false, mover: false, cambiarCoach: false, reservar: false, entrega: false,
};

export const termino = (c: Pick<ClaseParaAcceso, 'startsAt' | 'durationMinutes' | 'closedAt'>, now: Date) =>
  c.closedAt !== null || now.getTime() >= c.startsAt.getTime() + c.durationMinutes * MIN;

/**
 * La única regla de quién puede qué en una clase (memoria luma-permisos; D-30; decisiones del 2026-12-06). La coach ve
 * y pasa lista solo en las suyas, desde `listaAbreMinutos` antes y hasta que acaba ese día; corregir una lista es solo
 * con la clase terminada. Lo de salud: «en todas» o, en las suyas, «en sus clases»; nunca por ver todas las clases.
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
    salud: has('salud.ver_todas') || (esSuya && has('salud.ver_propias')),
    nota: enPie && has('clases.nota'),
    cancelar: enPie && !acabo && has('clases.cancelar'),
    mover: enPie && !acabo && has('clases.mover'),
    cambiarCoach: enPie && !acabo && has('clases.coach'),
    reservar: enPie && !acabo && has('reservas.alumnas'),
    entrega: has('clases.cancelar') || has('clases.mover') || has('clases.coach') || has('reservas.alumnas'),
  };
}

export const NO_ENCONTRADA = 'No encontramos esa clase.';
export const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
```

- [x] **Paso 4:** `P test tests/equipo-acceso.test.ts` → pasa; `tsc`; `lint`.
- [x] **Paso 5:** commit «Panel: quién puede qué en una clase (acceso)».

### Tarea 5: Pasar lista

**Files:** Create `src/lib/booking/attendance.ts`; Modify `src/lib/booking/clock.ts` (`closeFinishedClasses`); Create `src/lib/equipo/lista.ts`; Create `tests/booking-attendance.test.ts`, `tests/equipo-lista.test.ts`

- [x] **Paso 1: pruebas que fallan.** Ayudante común, en `tests/helpers/equipo.ts` (nuevo):

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { comoEquipo, type Equipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { syncCatalog } from '@/lib/permissions/service';
import { makeMember } from './db';

/** Una persona del equipo con la plantilla de su rol (o los permisos dados); con `coachId`, ligada a esa ficha. */
export async function makeEquipo(db: Db, role: RoleKey, opts: { coachId?: string; permissions?: PermissionKey[] } = {}): Promise<Equipo> {
  await syncCatalog(db); // la tabla `permission` va vacía en la base de prueba y `user_permission` la exige (2.ª revisión)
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
  equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id }; // sin permisos: no hace falta syncCatalog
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

  it('dice si la clase ya estaba cerrada (para la bitácora)', async () => {
    expect((await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'))).cerrada).toBe(false);
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect((await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '10:00'))).cerrada).toBe(true);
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

  it('la coach cambia una marca después del cierre, el mismo día: cambia el estado y queda en la bitácora (decisión 14)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect(await db.select().from(auditLog)).toHaveLength(0);
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '13:00'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].status).toBe('falta');
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'lista.corregir', actorId: coach.id, summary: 'Corrigió la lista de la clase del 25 nov a las 8:00 AM' });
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

- [x] **Paso 2:** `P test tests/booking-attendance.test.ts tests/equipo-lista.test.ts` → fallan.
- [x] **Paso 3: el núcleo.** `src/lib/booking/attendance.ts`:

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
  const NO_ESTA = 'No encontramos esa reserva.';
  const [seen] = isUuid(input.bookingId) ? await db.select({ classId: booking.classId, studentId: booking.studentId }).from(booking).where(eq(booking.id, input.bookingId)) : [];
  if (!seen) throw new UserFacingError(NO_ESTA);
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, seen.classId);
    if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
    // Como en cancelClass: se bloquea a la alumna sin pedir su cuenta activa.
    await tx.select({ id: student.id }).from(student).where(eq(student.id, seen.studentId)).for('no key update');
    const [b] = await tx.select().from(booking).where(eq(booking.id, input.bookingId)).for('no key update');
    // La reserva se leyó sin candado: si entre tanto se cambió a otra clase, el candado tomado es el de la clase equivocada.
    if (!b || b.classId !== cls.id) throw new UserFacingError(NO_ESTA);
    if (b.status === 'cancelada' || b.status === 'cancelada_tarde') throw new UserFacingError('Esta reserva ya está cancelada.');
    const attendance = input.mark === 'sin_marcar' ? null : input.mark;
    const cerrada = cls.closedAt !== null;
    const status = cerrada ? (attendance === 'falta' ? 'falta' : 'tomada') : b.status;
    await tx
      .update(booking)
      .set({ attendance, attendanceAt: attendance ? now : null, attendanceBy: attendance ? actor.id : null, status, updatedAt: now })
      .where(eq(booking.id, b.id));
    if (b.status !== 'tomada' && status === 'tomada') await revisarMetas(tx, b.studentId, rules);
    // `cerrada`: el reloj ya había cerrado la clase, así que esto cambió el estado de la reserva (va a la bitácora).
    return { status, attendance, cerrada };
  });
}
```

- [x] **Paso 4: el cierre.** En `closeFinishedClasses`, reemplazar el `update … set status 'tomada'` y el ciclo de metas por:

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
- [x] **Paso 5: el permiso.** `src/lib/equipo/lista.ts`:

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
  // A la bitácora («Lo último») va toda corrección (decisión 14): la de quien corrige con la clase terminada y la de la
  // coach cuando el reloj ya la cerró (ya le quitó o le regresó la clase a la alumna). Pasar lista no: es de todos los días.
  if (!a.pasarLista || r.cerrada) {
    await logAudit(db, { actorId: e.id, action: 'lista.corregir', entity: 'clase', entityId: row.c.id, summary: `Corrigió la lista de ${claseEnTexto(row.c)}` });
  }
  return { status: r.status, attendance: r.attendance };
}
```

- [x] **Paso 6:** `P test tests/booking-attendance.test.ts tests/equipo-lista.test.ts tests/booking-clock.test.ts tests/alumna-metas.test.ts tests/alumna-camino.test.ts` → pasan; `tsc`; `lint`.
- [x] **Paso 7:** commit «Panel: pasar lista (llegó y falta) y corregirla; el cierre respeta la falta».

### Tarea 6: La nota de la clase

**Files:** Create `src/lib/equipo/nota.ts`; Create `tests/equipo-nota.test.ts`

- [x] **Paso 1: pruebas que fallan.**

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

  it('con una nota guardada, nada de lo que lee la alumna la trae (Mis clases, la clase, la lista, el horario, la bandeja)', async () => {
    const SECRETA = 'NOTA-SECRETA-del-equipo';
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-23', '10:00'));
    const llena = await makeClass(db, studio, '2026-11-25', '09:00');
    await fillClass(db, llena, at('2026-11-23', '10:00'));
    await joinWaitlist(db, alumna(ana), { studentId: ana, classId: llena }, at('2026-11-23', '11:00'));
    await db.update(classSession).set({ staffNote: SECRETA }).where(inArray(classSession.id, [cls, llena]));
    const now = at('2026-11-24', '10:00');
    const storage = memoryStorage();
    const todo = JSON.stringify([
      await loadMisClases(db, ana, now),
      await loadClase(db, cls, ana, now, { storage }),
      await loadEspera(db, llena, ana, now, { storage }),
      await loadFilas(db, ana, now),
      await loadHorario(db, ana, now, { storage }),
      await listInbox(db, ana),
    ]);
    expect(todo).not.toContain(SECRETA);
  });
});
```

(Imports que suma: `inArray` de `drizzle-orm`; `book`, `grantPackage`, `joinWaitlist`; `loadMisClases`, `loadClase`, `loadEspera`, `loadFilas`, `loadHorario`, `listInbox`; `memoryStorage`; y de `./helpers/booking`, `SISTEMA`, `alumna`, `fillClass`, `makeStudent`. Si `src/app/api` no existe en la rama, quitarlo de la lista de la primera prueba.)
- [x] **Paso 2:** `P test tests/equipo-nota.test.ts` → falla.
- [x] **Paso 2b: las lecturas de la alumna, sin la fila entera de la clase.** Hoy `loadClase` (`src/lib/alumna/clase.ts:228`) y `loadEspera` (`src/lib/alumna/espera.ts:183`) leen `select()` de `classSession`: una devolución futura con `...cls` sacaría la nota. Cambiar las dos a columnas elegidas, las que usan:

```ts
  const [cls] = await db
    .select({ id: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, coachId: classSession.coachId, status: classSession.status })
    .from(classSession)
    .where(eq(classSession.id, classId));
```

y en `src/lib/booking/book.ts`, `assertBookable(cls: Pick<ClassRow, 'status' | 'startsAt'>, …)` (solo lee esas dos). Antes, `grep -n "cls\.\w*" -o src/lib/alumna/clase.ts src/lib/alumna/espera.ts | sort -u`: si alguna usa otra columna, sumarla al `select`; nunca `staffNote*`. `P test tests/alumna-clase.test.ts tests/alumna-espera.test.ts tests/booking-book.test.ts` siguen pasando.
- [x] **Paso 3:** `src/lib/equipo/nota.ts`:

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

- [x] **Paso 4:** `P test tests/equipo-nota.test.ts` → pasa; `tsc`; `lint`.
- [x] **Paso 5:** commit «Panel: nota de la clase, solo para el equipo, con prueba de que no sale del panel».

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

- [x] **Paso 1: pruebas que fallan.** `tests/equipo-dia.test.ts`:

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
    expect(dia[0].acceso).toMatchObject({ ver: true, reservar: true, cancelar: false, mover: false, cambiarCoach: false, salud: false });
  });

  it('una coach sin ficha ligada no ve nada; la de la clase ve las suyas', async () => {
    expect(await diaParaEquipo(db, await makeEquipo(db, 'coach'), '2026-11-25', NOW, { storage })).toEqual([]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await diaParaEquipo(db, jose, '2026-11-25', NOW, { storage })).toHaveLength(2);
  });

  it('marca «sin clases» a quien no le queda ninguna después de esta, y «vence ese día»', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, at('2026-10-26', '10:00')); // empieza el 26 oct + 30 días (`addDays`): vence el 25 nov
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
  it('lo de salud: la coach de la clase y Gerencia; lesión y embarazo con permiso; el contacto, aunque lo haya retirado', async () => {
    const [a, b, c3, d] = llena;
    await db.insert(studentHealth).values([
      { studentId: a.studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' },
      // Retiró el permiso, sin contacto: nada.
      { studentId: b.studentId, hasInjury: true, injury: 'Hombro', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Retiró el permiso, con contacto: solo el contacto (decisión 7).
      { studentId: c3.studentId, hasInjury: true, injury: 'Espalda', pregnant: true, emergencyName: 'Rosa', emergencyPhone: '998 111 0000', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Con permiso y todo en «No»: nada que enseñar.
      { studentId: d.studentId, hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1' },
    ]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, jose, ocho, NOW, { storage });
    const de = (id: string) => c.lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.salud;
    expect(de(a.studentId)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } });
    expect(de(b.studentId)).toBeNull();
    expect(de(c3.studentId)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Rosa', telefono: '998 111 0000' } });
    expect(de(d.studentId)).toBeNull();
    expect(de(llena[4].studentId)).toBeNull(); // nunca la llenó
    const gerencia = await makeEquipo(db, 'duena');
    expect((await claseParaEquipo(db, gerencia, ocho, NOW, { storage })).lugares.find((l) => l.reserva?.alumna.id === a.studentId)!.reserva!.salud).not.toBeNull();
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await claseParaEquipo(db, recepcion, ocho, NOW, { storage })).lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('el día (la vista corta) nunca trae lo de salud, ni a Gerencia', async () => {
    await db.insert(studentHealth).values({ studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' });
    const [o] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    expect(o.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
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

- [x] **Paso 2:** `P test tests/equipo-dia.test.ts` → falla.
- [x] **Paso 2b: una sola lectura de salud.** `getHealth` dice que es la única lectura de `student_health` («el panel también pasa por aquí»). En `src/lib/alumna/health.ts`, sacar el armado a una función privada y sumar la lectura de varias, sin cambiar lo que devuelve `getHealth`:

```ts
type HealthRow = typeof studentHealth.$inferSelect;

/** Con el permiso retirado nadie lee lesión ni embarazo; el contacto de emergencia se queda (2026-12-01). */
function toHealth(row: HealthRow): Health {
  const withdrawn = row.consentWithdrawnAt !== null;
  return {
    hasInjury: withdrawn ? null : row.hasInjury,
    injury: withdrawn ? '' : row.injury,
    pregnant: withdrawn ? null : row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: withdrawn ? null : row.consentAt,
    withdrawnAt: row.consentWithdrawnAt,
  };
}

export async function getHealth(db: DbOrTx, studentId: string): Promise<Health | null> {
  const [row] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, studentId));
  return row ? toHealth(row) : null;
}

/** Lo mismo que `getHealth`, de varias alumnas (la lista de una clase en el panel). Las que no tienen fila no vienen. */
export async function getHealthMany(db: DbOrTx, studentIds: string[]): Promise<Map<string, Health>> {
  if (studentIds.length === 0) return new Map();
  const rows = await db.select().from(studentHealth).where(inArray(studentHealth.studentId, [...new Set(studentIds)]));
  return new Map(rows.map((r) => [r.studentId, toHealth(r)]));
}
```

(Sumar `inArray` al import de `drizzle-orm`. `tests/alumna-health.test.ts` —o el que pruebe `getHealth`, `grep -rln "getHealth" tests`— sigue pasando sin cambios.) La prueba de la nota y la de salud buscan que **ningún otro archivo** lea `studentHealth`: sumar a `tests/equipo-dia.test.ts`:

```ts
describe('lo de salud tiene una sola lectura', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  it('solo src/lib/alumna/health.ts y el esquema nombran studentHealth', () => {
    const raiz = join(__dirname, '..', 'src');
    const con = archivos(raiz).filter((p) => /studentHealth|student_health/.test(readFileSync(p, 'utf8'))).map((p) => relative(raiz, p).replaceAll('\\', '/'));
    expect(con.filter((p) => !p.startsWith('db/schema/') && p !== 'lib/alumna/health.ts')).toEqual([]);
  });
});
```

(imports `readdirSync`, `readFileSync`, `statSync` de `node:fs` y `join`, `relative` de `node:path`. Hoy solo la lee `health.ts`.)
- [x] **Paso 3:** `src/lib/equipo/dia.ts`. Pasos del armado (código completo):

```ts
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, student, waitlistEntry } from '@/db/schema';
import { getHealthMany } from '@/lib/alumna/health';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { clasesQuedan, saldoResumen } from '@/lib/alumna/saldo';
import { loadPackages } from '@/lib/booking/core';
import { HOLDING } from '@/lib/booking/decide';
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
  // Paquetes por alumna (una lectura por alumna, no por reserva); la marca «sin clases», con el día de cada clase.
  const paquetes = new Map<string, Awaited<ReturnType<typeof loadPackages>>>();
  for (const sid of new Set(reservas.map((r) => r.s.id))) paquetes.set(sid, await loadPackages(db, sid));
  const sinClases = (sid: string, dia: string) => {
    const pkgs = paquetes.get(sid)!;
    return saldoResumen(pkgs, dia).kind !== 'ilimitado' && clasesQuedan(pkgs, dia) === 0;
  };
  const salud = detalle ? await saludDe(db, reservas.map((r) => r.s.id)) : new Map<string, SaludParaEquipo>();
  const filas = detalle ? await filaDe(db, ids) : new Map<string, ClaseEquipo['fila']>();
  return visibles.map(({ c, a }) => {
    const suyas = reservas.filter((r) => r.b.classId === c.id);
    const lugares: LugarEquipo[] = reformers.map((rf) => {
      const r = suyas.find((x) => x.b.reformerId === rf.id);
      return {
        reformer: { id: rf.id, number: rf.number, label: rf.label },
        apartado: ofertas.some((o) => o.classId === c.id && o.reformerId === rf.id),
        reserva: r
          ? {
              id: r.b.id,
              alumna: r.s,
              status: r.b.status as ReservaEquipo['status'],
              attendance: r.b.attendance as ReservaEquipo['attendance'],
              marcas: {
                sinClases: sinClases(r.s.id, c.localDate),
                venceEseDia: paquetes.get(r.s.id)!.find((p) => p.id === r.b.packageId)?.expiresOn === c.localDate,
              },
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

/**
 * Lo de salud para el equipo, por `getHealthMany` (la única lectura). Lesión y embarazo solo con el permiso en pie
 * (`getHealth` ya los vacía si lo retiró); el contacto de emergencia, aunque lo haya retirado (decisión 7). Si no queda
 * nada que enseñar, no viene. Nada de esto va al registro, a la bitácora ni a un error.
 */
async function saludDe(db: DbOrTx, ids: string[]): Promise<Map<string, SaludParaEquipo>> {
  const out = new Map<string, SaludParaEquipo>();
  for (const [id, h] of await getHealthMany(db, ids)) {
    const conPermiso = h.consentAt !== null;
    const s: SaludParaEquipo = {
      lesion: conPermiso && h.hasInjury === true && h.injury ? h.injury : null,
      embarazo: conPermiso && h.pregnant === true,
      emergencia: h.emergencyName || h.emergencyPhone ? { nombre: h.emergencyName, telefono: h.emergencyPhone } : null,
    };
    if (s.lesion || s.embarazo || s.emergencia) out.set(id, s);
  }
  return out;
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

Notas: (a) «sin clases» usa el día de cada clase (`c.localDate`) y la misma suma que el menú de la alumna (`clasesQuedan`); (b) `HOLDING` vive en `decide.ts` (confirmado); (c) `coachViews` lee el almacén de fotos de producción si no se le da `storage`: las pruebas pasan `memoryStorage()`.
- [x] **Paso 4:** `P test tests/equipo-dia.test.ts` → pasa; `tsc`; `lint`.
- [x] **Paso 5:** commit «Panel: el día y una clase para el equipo, con marcas, salud con permiso, fila y nota».

### Tarea 8: Cancelar una clase y cerrar un día

**Files:** Modify `src/lib/booking/class-cancel.ts`; Create `src/lib/equipo/clases.ts`; Modify `tests/booking-class-cancel.test.ts` (sumar); Create `tests/equipo-clases.test.ts`

- [x] **Paso 1: pruebas que fallan.** En `tests/booking-class-cancel.test.ts`, un `describe('cerrar un día')`:

```ts
describe('cerrar un día', () => {
  // El `cls` del beforeEach es del 25 a las 18:00: estas pruebas cierran el 26, así esa queda como «otro día».
  it('cancela en un solo paso las clases de ese día que aún no empiezan', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await fillClass(db, diez, NOW);
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', reason: 'Día festivo' }, at('2026-11-26', '09:00'));
    expect(r).toMatchObject({ classes: [diez], returned: 5 });
    const estados = await db.select({ id: classSession.id, status: classSession.status }).from(classSession);
    expect(estados.find((c) => c.id === ocho)!.status).toBe('programada'); // ya empezó: se queda
    expect(estados.find((c) => c.id === diez)!.status).toBe('cancelada');
    expect(estados.find((c) => c.id === cls)!.status).toBe('programada'); // otro día
  });

  it('con clases elegidas, solo esas; si una ya empezó, no cancela ninguna', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [ocho, diez] }, at('2026-11-26', '08:30'))).rejects.toThrow('Alguna de esas clases ya empezó o ya no está. Vuelve a abrir el día.');
    expect((await db.select().from(classSession).where(eq(classSession.id, diez)))[0].status).toBe('programada');
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [diez] }, at('2026-11-26', '08:30'));
    expect(r.classes).toEqual([diez]);
  });

  it('una clase de otro día en la lista no se cancela', async () => {
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [diez, cls] }, NOW)).rejects.toThrow('Alguna de esas clases ya empezó o ya no está.');
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].status).toBe('programada');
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

- [x] **Paso 2:** `P test tests/booking-class-cancel.test.ts tests/equipo-clases.test.ts` → fallan.
- [x] **Paso 3: el núcleo.** En `class-cancel.ts`: mover el cuerpo de `cancelClass` que va **después** de las dos revisiones (`status !== 'programada'` y «ya terminó») a `export async function cancelClassInTx(tx: Tx, actor: StudioActor, cls: ClassRow, reason: string | undefined, now: Date): Promise<{ returned: number }>`, sin cambiar una línea de su lógica. `cancelClass` queda: `assertStudio`, `inBookingTx` → `lockClass` → las dos revisiones → `return cancelClassInTx(tx, actor, cls, input.reason, now)`. Luego:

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
- [x] **Paso 4: el permiso.** `src/lib/equipo/clases.ts` (primera parte; la 10 y la 11 suman):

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

/** La clase, si esta persona la ve y tiene el permiso de esa acción (cada acción, su permiso: decisión 9). */
async function paraCambiar(db: Db, e: Equipo, classId: string, now: Date, permiso: 'clases.cancelar' | 'clases.mover' | 'clases.coach') {
  const [c] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!e.permissions.has(permiso)) throw new UserFacingError(SIN_PERMISO);
  return c;
}

export async function cancelarClase(db: Db, e: Equipo, input: { classId: string; reason?: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.cancelar');
  const r = await cancelClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.cancelar', entity: 'clase', entityId: c.id, summary: `Canceló ${claseEnTexto(c)}` });
  return r;
}

export async function cerrarDia(db: Db, e: Equipo, input: { date: string; classIds?: string[]; reason?: string }, now: Date) {
  if (!e.permissions.has('clases.cancelar')) throw new UserFacingError(SIN_PERMISO);
  const r = await closeDay(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'dia.cerrar', entity: 'dia', entityId: input.date, summary: `Cerró el día ${dayMonth(input.date)} (${r.classes.length} ${r.classes.length === 1 ? 'clase' : 'clases'})` });
  return r;
}
```

(`paraCambiar` revisa el permiso aparte de `acceso().cancelar`/`mover`/`cambiarCoach` a propósito: así la regla de «ya empezó» o «ya terminó» la dice el núcleo con su texto. `claseEnTexto` devuelve «la clase del 25 nov a las 8:00 AM».)
- [x] **Paso 5:** `P test tests/booking-class-cancel.test.ts tests/equipo-clases.test.ts` → pasan; `tsc`; `lint`.
- [x] **Paso 6:** commit «Panel: cerrar un día en una sola transacción; cancelar y cerrar con permiso y bitácora».

### Tarea 9: A quién no le llegó el aviso

**Files:** Create `src/lib/equipo/entrega.ts`; Create `tests/equipo-entrega.test.ts`

- [x] **Paso 1: prueba que falla.**

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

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

  it('Recepción lo ve; una coach no (ni la de la clase)', async () => {
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'recepcion'), { classId: cls, tipo: 'clase_cancelada' }, NOW)).toHaveLength(5);
    await expect(entregaDeAvisos(db, await makeEquipo(db, 'coach'), { classId: cls, tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No encontramos esa clase.');
    const suya = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(entregaDeAvisos(db, suya, { classId: cls, tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No tienes permiso');
  });
});
```

- [x] **Paso 2:** falla. **Paso 3:** `src/lib/equipo/entrega.ts`:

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
  if (!a.entrega) throw new UserFacingError(SIN_PERMISO);
  // Una sola lectura de las reservas de la clase: sus ids (para la clave del aviso) y sus alumnas.
  const reservas = await db.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(eq(booking.classId, c.id));
  if (reservas.length === 0) return [];
  const ids = new Set(reservas.map((r) => r.id));
  const avisos = await db
    .select({ n: studentNotification, s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone } })
    .from(studentNotification)
    .innerJoin(student, eq(student.id, studentNotification.studentId))
    .where(and(eq(studentNotification.kind, input.tipo), inArray(studentNotification.studentId, [...new Set(reservas.map((r) => r.studentId))])));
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
**Hecho el 2026-12-06, con un cambio:** un aviso entregado con los dos resultados vacíos es de antes de la migración 0019 y el plan del 2e-avisos (2B) dice que es «de antes de los envíos», no «no le llegó»; el código de arriba lo contaba como `no_le_llego`. Se suma el estado `de_antes` (va al final) y su prueba, más una de «solo esta clase y ese tipo» y otra de id que no existe.
- [x] **Paso 4:** pasa; `tsc`; `lint`. **Paso 5:** commit «Panel: a quién le llegó el aviso de una clase».

### Tarea 10: Mover una clase (mismo día)

**Files:** Create `src/lib/booking/class-move.ts`; Modify `src/lib/booking/decide.ts`, `cancel.ts`, `move.ts`, `src/lib/alumna/cambiar-clase.ts`, `src/lib/alumna/mis-clases.ts`; Modify `src/lib/booking/notices.ts`, `src/lib/avisos/canales.ts`, `bandeja-vista.ts`, `vigencia.ts`; Modify `src/lib/equipo/clases.ts`; Create `tests/booking-class-move.test.ts`; Modify `tests/avisos-canales.test.ts`

- [x] **Paso 1: pruebas que fallan.** `tests/booking-class-move.test.ts`:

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

  it('Mis clases le ofrece cancelar a tiempo y cambiar de clase, sin «Faltan menos de 6 horas» y con hasta cuándo = la hora de la clase', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const m = await loadMisClases(db, llena[0].studentId, at('2026-11-25', '07:00'));
    expect(m.proximas[0].puede).toEqual({ cambiarLugar: true, cancelar: 'a_tiempo', cambiarClase: true });
    expect(m.proximas[0].cambiaHasta).toEqual(at('2026-11-25', '09:00'));
    expect(claseEstado(m.proximas[0], 6)).toBeNull();
    const cambio = await loadCambio(db, llena[0].studentId, llena[0].bookingId, at('2026-11-25', '07:00'));
    expect(cambio).not.toBeNull();
    expect(cambio!.cerrado ?? null).toBeNull(); // a tiempo: no dice «Faltan menos de 6 horas para tu clase…»
  });

  it('avisa a la fila de espera con su propio texto', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const [n] = (await db.select().from(studentNotification)).filter((x) => x.kind === 'espera_movida');
    expect(n).toMatchObject({ studentId: sofia, title: 'Cambió la hora de la clase', body: 'La clase en la que esperas lugar ahora es el Mié 25 nov · 9:00 AM con Gaby. Sigues en la lista.' });
  });

  it('una oferta en pie: si la reserva ya quedó cerrada con la hora nueva, vuelve a esperar con su turno y sin «Se acabó el tiempo»', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const tarde = await makeClass(db, studio, '2026-11-26', '18:00');
    const enTarde = await fillClass(db, tarde, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: tarde }, NOW);
    await cancelBooking(db, alumna(enTarde[0].studentId), { studentId: enTarde[0].studentId, bookingId: enTarde[0].bookingId }, at('2026-11-26', '08:00'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].status).toBe('ofrecida');
    // (El 26, para no chocar con `cls`, que es el 25 a las 8:00.) A las 8:10 se mueve a las 9:00: con 60 min de cierre, la reserva ya cerró (8:00).
    await moveClass(db, SISTEMA, { classId: tarde, time: '09:00' }, at('2026-11-26', '08:10'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0]).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect((await db.select().from(studentNotification)).filter((x) => x.kind === 'tiempo_acabado')).toHaveLength(0);
  });

  it('una oferta en pie no pasa del nuevo cierre', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 15 } });
    const tarde = await makeClass(db, studio, '2026-11-26', '18:00');
    const enTarde = await fillClass(db, tarde, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: tarde }, NOW);
    await cancelBooking(db, alumna(enTarde[0].studentId), { studentId: enTarde[0].studentId, bookingId: enTarde[0].bookingId }, at('2026-11-26', '08:00'));
    // La oferta dura 30 min (hasta las 8:30); la clase pasa a las 8:40 y la reserva cierra a las 8:25.
    await moveClass(db, SISTEMA, { classId: tarde, time: '08:40' }, at('2026-11-26', '08:05'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0]).toMatchObject({ status: 'ofrecida', offerExpiresAt: at('2026-11-26', '08:25') });
  });

  it('no a una hora con otra clase, ni ya empezada, ni a una hora pasada', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '09:30' }, NOW)).rejects.toThrow('A esa hora ya hay otra clase.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '07:00' }, at('2026-11-25', '08:10'))).rejects.toThrow('Esta clase ya empezó.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '06:00' }, at('2026-11-25', '07:00'))).rejects.toThrow('Esa hora ya pasó.');
  });
});
```

(Imports que suma la prueba: `setting`, `waitlistEntry` del esquema; `BOOKING_RULES_KEY`, `DEFAULT_BOOKING_RULES`; `joinWaitlist`; `loadCambio` de `@/lib/alumna/cambiar-clase`; `claseEstado` de `@/lib/alumna/mis-clases-vista`. `loadMisClases(db, studentId, now)` está confirmado. Las dos pruebas de la oferta dependen de que `cancelBooking` ofrezca el lugar por turnos a esa hora (por defecto `esperaDejaDeOfrecerMinutos` 60 y `esperaMinutosOferta` 30): si la oferta no se hace, revisar esas reglas en el `setting` de la prueba antes de tocar el código.) En `tests/avisos-canales.test.ts`, sumar `'clase_movida'`, `'coach_cambiada'` y `'espera_movida'` a la lista de «la tabla trae todos los tipos»; y en `tests/booking-class-move.test.ts` (ya tiene la clase llena):

```ts
  it('los avisos de la clase movida salen mientras la reserva o la fila sigan en pie, hasta que empieza', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const ns = await db.select().from(studentNotification);
    const movida = ns.find((n) => n.kind === 'clase_movida' && n.studentId === llena[0].studentId)!;
    const fila = ns.find((n) => n.kind === 'espera_movida')!;
    const now = at('2026-11-24', '11:00');
    expect(await deliverableUntil(db, movida, now)).toEqual(at('2026-11-25', '09:00'));
    expect(await deliverableUntil(db, fila, now)).toEqual(at('2026-11-25', '09:00'));
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, now);
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, now);
    expect(await deliverableUntil(db, movida, now)).toBeNull();
    expect(await deliverableUntil(db, fila, now)).toBeNull();
  });
```

(imports `deliverableUntil` de `@/lib/avisos/vigencia` y `leaveWaitlist`. `coach_cambiada` va en el mismo `case` que `clase_movida`.)
- [x] **Paso 2:** fallan.
- [x] **Paso 3: cancelar sin costo.** En `decide.ts`:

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

Las cuatro llamadas: `cancel.ts` → `cancelKind(cls.startsAt, now, rules, movidaDespues(cls, b))`; `move.ts` → `cancelKind(from.startsAt, now, rules, movidaDespues(from, old))`; `cambiar-clase.ts` → sumar `movedAt: classSession.movedAt, bookedAt: booking.createdAt` al `select` y llamar `cancelKind(row.startsAt, now, rules, movidaDespues(row, { createdAt: row.bookedAt }))`; `mis-clases.ts` → sumar los mismos dos campos al `select`, sacarlos en la desestructuración junto a `packageId` (`({ packageId, movedAt, bookedAt, ...r })`), calcular `const movida = movidaDespues({ movedAt }, { createdAt: bookedAt })`, llamar `cancelKind(r.startsAt, now, rules, movida)` y poner `cambiaHasta: movida ? r.startsAt : new Date(r.startsAt.getTime() - rules.cancelarHoras * HOUR)`. La hoja de cancelar (`components/alumna/mis-clases/cancelar.tsx`) y la pastilla «Faltan menos de…» (`claseEstado`) salen de `puede.cancelar`, así que con esto ya dicen lo correcto; `notaClase` («Cancela sin costo hasta 6 horas antes») es la regla general para quien reserva, y no cambia.
- [x] **Paso 4: los avisos.** En `notices.ts`: sumar `| 'clase_movida' | 'coach_cambiada'` a `NoticeKind` y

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
  /** A quien espera en la fila de una clase que el estudio movió (decisión 15). */
  esperaMovida: (entryId: string, classId: string, c: ClassLabel, now: Date): Notice => ({
    kind: 'espera_movida',
    title: 'Cambió la hora de la clase',
    body: `La clase en la que esperas lugar ahora es el ${c.when} con ${c.coach}. Sigues en la lista.`,
    href: `/clase/${classId}`,
    dedupeKey: `espera-movida:${entryId}:${now.getTime()}`,
  }),
```

(sumar también `| 'espera_movida'` a `NoticeKind`). En `canales.ts`, `CHANNELS`: `clase_movida: { email: 'siempre', app: true, type: null },`, `coach_cambiada: { email: 'respaldo', app: true, type: null },` y `espera_movida: { email: 'respaldo', app: true, type: null },`. En `bandeja-vista.ts`, `ICONOS`: `clase_movida: 'cal', coach_cambiada: 'cal', espera_movida: 'cal',`. En `vigencia.ts`, agregar `clase_movida` y `coach_cambiada` al `case 'reserva_hecha': case 'reserva_cambiada':` (solo si la reserva sigue en pie y hasta que empieza), y:

```ts
    case 'espera_movida': {
      // Mientras siga en la fila (esperando u ofrecida) y la clase en pie, hasta que empieza.
      const e = await entryClass(db, ref);
      until = e && (e.status === 'esperando' || e.status === 'ofrecida') && e.classStatus === 'programada' ? earliest(e.startsAt, maxAge) : null;
      break;
    }
```
- [x] **Paso 5: el núcleo.** `src/lib/booking/class-move.ts`:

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
    const movida = { ...cls, startsAt: to };
    // Antes de tocar las ofertas, se vencen las que ya vencieron con la hora de antes (como lo haría el reloj).
    await expireDueOffers(tx, cls, rules, now);
    const ofrecidas = and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida'));
    const cierre = new Date(to.getTime() - rules.cierraMinutos * 60_000);
    if (cierre.getTime() <= now.getTime()) {
      // Con la hora nueva la reserva ya cerró: nadie podría tomar el lugar apartado. No fue culpa suya, así que vuelve a
      // esperar con su turno y sin «Se acabó el tiempo» (decisión 15; la misma regla que el reformer que sale de uso, G18).
      await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(ofrecidas);
    } else {
      // Una oferta nunca pasa del cierre de la reserva (`finOferta`, 2026-12-05): con la hora nueva, tampoco.
      await tx
        .update(waitlistEntry)
        .set({ offerExpiresAt: sql`least(${waitlistEntry.offerExpiresAt}, ${cierre.toISOString()}::timestamptz)`, updatedAt: now })
        .where(ofrecidas);
    }
    const label = await classLabel(tx, movida);
    const rows = await tx.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now));
    // La fila de espera también se entera (decisión 15).
    const fila = await tx
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    for (const w of fila) await notifyStudent(tx, w.studentId, notices.esperaMovida(w.id, cls.id, label, now));
    return { notified: rows.length + fila.length };
  });
}
```

(imports: `inArray`. Si la clase se movió más tarde y la reserva vuelve a estar abierta, los lugares libres los ofrece la vuelta del reloj, `ofrecerLugaresLibres`, como siempre.)

(Choque de índice único: si a la vez otra cosa pone una clase a esa hora, `class_session_start_idx` lo impide y la transacción falla; está bien.)

**Riesgo aceptado (2.ª revisión):** la revisión de choque no bloquea las demás clases del día; si a la vez se mueven dos clases a horas que se enciman sin empezar igual, las dos pasan. Con una sola Gerencia moviendo clases es muy raro; si pasa, se ve en el panel y se vuelve a mover. No se bloquean las clases del día para no cambiar el orden de candados de siempre.
- [x] **Paso 6: el permiso.** En `src/lib/equipo/clases.ts`:

```ts
export async function moverClase(db: Db, e: Equipo, input: { classId: string; time: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.mover');
  const r = await moveClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.mover', entity: 'clase', entityId: c.id, summary: `Movió ${claseEnTexto(c)} a ${laHora(input.time)}` });
  return r;
}
```

(imports `moveClass`, `laHora`). Y en `tests/equipo-clases.test.ts`:

```ts
  it('mover pide «Mover una clase»: Gerencia mueve y queda en la bitácora; Recepción y quien solo cancela, no', async () => {
    await expect(moverClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, time: '09:00' }, NOW)).rejects.toThrow('No tienes permiso');
    const soloCancela = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.cancelar'] });
    await expect(moverClase(db, soloCancela, { classId: cls, time: '09:00' }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await moverClase(db, await makeEquipo(db, 'duena'), { classId: cls, time: '09:00' }, NOW)).notified).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.mover', summary: 'Movió la clase del 25 nov a las 8:00 AM a las 9:00 AM' });
  });
```
- [x] **Paso 7:** `P test tests/booking-class-move.test.ts tests/equipo-clases.test.ts tests/booking-cancel.test.ts tests/booking-move.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-mis-clases.test.ts tests/avisos-canales.test.ts tests/avisos-vigencia.test.ts tests/avisos-bandeja-vista.test.ts` → pasan; `tsc`; `lint`.
- [x] **Paso 8:** commit «Panel: mover una clase el mismo día; quien ya tenía lugar cancela sin costo».

### Tarea 11: Cambiar la coach de un día

**Files:** Modify `src/lib/booking/class-move.ts` (sumar), `src/lib/equipo/clases.ts`; Modify `tests/booking-class-move.test.ts`, `tests/equipo-clases.test.ts`

- [x] **Paso 1: pruebas que fallan** (en `booking-class-move.test.ts`):

```ts
describe('cambiar la coach de un día', () => {
  it('cambia solo esa clase y avisa a quien tiene lugar', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].coachId).toBe(mary.id);
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada');
    expect(avisos).toHaveLength(5);
    expect(avisos[0].body).toBe('Mié 25 nov · 8:00 AM: ahora te da la clase Mary Tere.'); // `coachShortName`: con dos palabras, completo
  });

  it('no a la misma, ni a alguien quitado del equipo, ni a una fundadora que no da clases', async () => {
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: studio.coachId }, NOW)).rejects.toThrow('Ya es su coach.');
    const [ida] = await db.insert(teamMember).values({ name: 'Ida', role: 'Instructora', kind: 'instructora', sortOrder: 3, removedAt: NOW }).returning();
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: ida.id }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    const [xime] = await db.insert(teamMember).values({ name: 'Ximena', role: 'Co-Fundadora', kind: 'fundadora', sortOrder: 4 }).returning();
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: xime.id }, NOW)).rejects.toThrow('No encontramos a esa coach.');
  });
});
```

(`classLabel` usa `coachShortName`: «Mary Tere» va completo, `src/lib/booking/coach-name.ts:14`.)
- [x] **Paso 2:** fallan. **Paso 3:**

```ts
/** Cambiar la coach de una sola clase (panel). Avisa a quien tiene lugar; el horario semanal no cambia. */
export async function changeClassCoach(db: Db, actor: StudioActor, input: { classId: string; coachId: string }, now: Date): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    if (cls.coachId === input.coachId) throw new UserFacingError('Ya es su coach.');
    // Solo fichas de instructora: las fundadoras de la web (barista, nutrióloga) no dan clases. Una fundadora que dé clases
    // tendría que cambiar su ficha a instructora en Equipo.
    const [coach] = isUuid(input.coachId)
      ? await tx.select({ id: teamMember.id }).from(teamMember).where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt), eq(teamMember.kind, 'instructora')))
      : [];
    if (!coach) throw new UserFacingError('No encontramos a esa coach.');
    await tx.update(classSession).set({ coachId: coach.id }).where(eq(classSession.id, cls.id));
    const label = await classLabel(tx, { ...cls, coachId: coach.id });
    const rows = await tx.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.coachCambiada(b.id, label, now));
    return { notified: rows.length };
  });
}
```

(imports `isNull`, `teamMember`, `isUuid`). En `equipo/clases.ts`:

```ts
export async function cambiarCoach(db: Db, e: Equipo, input: { classId: string; coachId: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.coach');
  const r = await changeClassCoach(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.coach', entity: 'clase', entityId: c.id, summary: `Cambió la coach de ${claseEnTexto(c)}` });
  return r;
}
```

Y en `tests/equipo-clases.test.ts`:

```ts
  it('cambiar la coach pide «Cambiar la coach de un día»: con solo ese permiso cambia la coach y no cancela; Recepción no', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await expect(cambiarCoach(db, await makeEquipo(db, 'recepcion'), { classId: cls, coachId: mary.id }, NOW)).rejects.toThrow('No tienes permiso');
    const soloCoach = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.coach'] });
    await expect(cancelarClase(db, soloCoach, { classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await cambiarCoach(db, soloCoach, { classId: cls, coachId: mary.id }, NOW)).notified).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.coach', summary: 'Cambió la coach de la clase del 25 nov a las 8:00 AM' });
  });
```

(imports `teamMember`, `cambiarCoach`.)
- [x] **Paso 4:** pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: cambiar la coach de un día, con aviso».

  **Hecho (2026-12-06), con tres cosas que el plan no decía:** (1) la coach nueva no puede tener otra clase en pie a esa hora («Mary Tere ya da otra clase a esa hora.»; una consulta); (2) la lista ya marcada se queda (la clase es a la misma hora; la nueva coach la corrige mientras siga abierta); (3) con la revisión: «Cambió tu coach» solo sale si es del último cambio (ni tras otro cambio de coach ni tras mover la clase; `vigencia.ts` compara la hora de la clave `coach:<reserva>:<ms>`, no `created_at`, que es la hora de la base), la bitácora nombra a las dos coaches y `markAttendance` vuelve a mirar el acceso con la clase bloqueada («Esta clase ya no es tuya.»). Pruebas extra: acceso de la coach de antes y la nueva, la bitácora sin renglón si falla, y «A quién no le llegó» con `coach_cambiada`.

### Tarea 12: Reservar, cambiar y cancelar por una alumna

**Files:** Create `src/lib/equipo/reservas.ts`; Create `tests/equipo-reservas.test.ts`

- [x] **Paso 1: pruebas que fallan.**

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

- [x] **Paso 2:** fallan. **Paso 3:** `src/lib/equipo/reservas.ts`:

```ts
import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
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

// Sin acentos ni mayúsculas, sin la extensión `unaccent` (no está en la base y sumarla sería otra migración).
// Con mayúsculas: con la configuración «C» de la base, `lower()` no baja «Á» (2.ª revisión).
const CON = 'áéíóúüñàèìòùÁÉÍÓÚÜÑÀÈÌÒÙ';
const SIN = 'aeiouunaeiouaeiouunaeiou';
const plano = (v: SQL) => sql`translate(lower(${v}), ${CON}, ${SIN})`;
const planoJs = (v: string) => [...v.toLowerCase()].map((ch) => (CON.includes(ch) ? SIN[CON.indexOf(ch)] : ch)).join('');

/** Alumnas activas cuyo nombre, apellido o correo contiene el texto (sin acentos ni mayúsculas). Hasta 20. */
export async function buscarAlumnas(db: DbOrTx, e: Equipo, q: string) {
  puede(e);
  const t = planoJs(q.trim());
  if (t.length < 2) return [];
  const like = `%${t.replace(/[%_\\]/g, '\\$&')}%`;
  return db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone })
    .from(student)
    .where(
      and(
        eq(student.active, true),
        sql`${plano(sql`${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}`)} like ${like}`,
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

Confirmado: `unaccent` no está en `drizzle/` ni en `src/`, así que se usa `translate` (arriba). Sumar a la prueba: `expect((await buscarAlumnas(db, recepcion, 'PÉREZ')).map((a) => a.id)).toEqual([ana]);` y que `'%%'` no devuelva a todas (`expect(await buscarAlumnas(db, recepcion, '%%')).toEqual([])`).
- [x] **Paso 4:** pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: reservar, cambiar y cancelar por una alumna, y buscarla».

  **Hecho (2026-12-06), con dos cosas que el plan no decía:** (1) `reservarPorAlumna`, `cambiarPorAlumna` y `cancelarPorAlumna` son `async`: como venían, sin permiso lanzaban el error antes de devolver la promesa (la prueba con `rejects` no lo atrapaba); (2) la búsqueda ordena también por `id` para que el límite de 20 sea estable. Sin excepciones para el equipo: tope, saldo, Ilimitado, fila y horas para cancelar son los de la alumna. Pruebas extra: `PÉREZ`, nombre y apellido juntos, `%%` y `__` no traen a todas, menos de 2 letras no busca, solo activas, solo los cinco campos, límite de 20, «a tiempo» que ya es tarde no cancela y sin permiso tampoco cambia ni cancela.
**Con la revisión (2026-12-06):** un `studentId` que no es uuid no llega al servicio («No encontramos a esa alumna.»), y los errores de los servicios que le hablan a la alumna se le dicen al equipo en tercera persona (`paraEquipo`: una tabla pequeña de textos, más `CancelChangedError` por tipo → «Ya es tarde: si la cancelas, la clase sí se usa de su paquete.»); el error sigue siendo del mismo tipo y los textos de la alumna no cambian. Pruebas: reserva de otra alumna al cancelar y cambiar, alumna inactiva, id raro, «tarde» cuando aún es a tiempo, búsqueda por correo y «pena» → «Peña», y los mensajes traducidos.

### Tarea 13: Pausas para el equipo

**Files:** Create `src/lib/equipo/pausas.ts`; Create `tests/equipo-pausas.test.ts`

- [x] **Paso 1: pruebas que fallan.** `tests/equipo-pausas.test.ts` (el arreglo es el de `tests/booking-freeze-list.test.ts`: una solicitud en revisión):

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest } from '@/db/schema';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { contarPausas, contestarPausa, listarPausas } from '@/lib/equipo/pausas';
import { SISTEMA, alumna, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let requestId: string;

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  const sofia = await makeStudent(db);
  const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  ({ requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje' }, NOW));
});

const solicitud = async () => (await db.select().from(freezeRequest).where(eq(freezeRequest.id, requestId)))[0];

describe('pausas para el equipo', () => {
  it('Recepción lista, cuenta y contesta «No» con nota; queda quién contestó', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listarPausas(db, recepcion, NOW)).map((x) => x.id)).toEqual([requestId]);
    expect(await contarPausas(db, recepcion)).toBe(1);
    expect(await contestarPausa(db, recepcion, { requestId, accept: false, note: '  Tu paquete vence antes; escríbenos.  ' }, NOW)).toEqual({ status: 'no_aceptada' });
    expect(await solicitud()).toMatchObject({ status: 'no_aceptada', decidedBy: recepcion.id, teamNote: 'Tu paquete vence antes; escríbenos.' });
    expect(await contarPausas(db, recepcion)).toBe(0);
    expect(await listarPausas(db, recepcion, NOW, ['no_aceptada'])).toHaveLength(1);
  });

  it('la nota del «No» va hasta 280 letras (decisión 13)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(contestarPausa(db, recepcion, { requestId, accept: false, note: 'x'.repeat(281) }, NOW)).rejects.toThrow('Es muy larga. Usa hasta 280 letras.');
    expect((await solicitud()).status).toBe('en_revision');
    await contestarPausa(db, recepcion, { requestId, accept: false, note: 'x'.repeat(280) }, NOW);
    expect((await solicitud()).teamNote).toHaveLength(280);
  });

  it('la coach no ve, no cuenta ni contesta', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(listarPausas(db, coach, NOW)).rejects.toThrow('No tienes permiso');
    await expect(contarPausas(db, coach)).rejects.toThrow('No tienes permiso');
    await expect(contestarPausa(db, coach, { requestId, accept: false }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await solicitud()).status).toBe('en_revision');
  });
});
```

(Si `requestFreeze` rechaza la solicitud porque el paquete no ha empezado —«un paquete sin empezar no se congela», 2026-12-05—, hacer antes una reserva como en `booking-freeze-list.test.ts` (`book` en una clase dentro de esas fechas) y anotarlo en el commit. Aceptar ya lo prueban `tests/booking-freeze*.test.ts`; aquí solo cambia quién puede.)
- [x] **Paso 2:** `P test tests/equipo-pausas.test.ts` → falla (no existe el módulo).
- [x] **Paso 3:** `src/lib/equipo/pausas.ts`:

```ts
import type { Db, DbOrTx } from '@/db';
import { countPendingFreezes, listFreezeRequests, type FreezeStatus } from '@/lib/booking/freeze-list';
import { resolveFreeze } from '@/lib/booking/freeze';
import { UserFacingError } from '@/lib/errors';
import { SIN_PERMISO, type Equipo } from './acceso';

/** Lo más largo de la nota para la alumna al contestar «No» (decisión 13). `teamNote` no tenía tope. */
export const NOTA_PAUSA_MAX = 280;

const puede = (e: Equipo) => {
  if (!e.permissions.has('pausas.contestar')) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
};

/** Las solicitudes (por omisión, las que esperan respuesta). El motivo puede traer algo de salud: nunca a la bitácora. */
export async function listarPausas(db: DbOrTx, e: Equipo, now: Date, status?: FreezeStatus[]) {
  puede(e);
  return listFreezeRequests(db, now, status ? { status } : {});
}

export async function contarPausas(db: DbOrTx, e: Equipo) {
  puede(e);
  return countPendingFreezes(db);
}

/** «Aceptar» revisa otra vez lo que pudo cambiar (`resolveFreeze`); «No» lleva la nota para la alumna. */
export async function contestarPausa(db: Db, e: Equipo, input: { requestId: string; accept: boolean; note?: string }, now: Date) {
  const actor = puede(e);
  if (input.note && [...input.note.trim()].length > NOTA_PAUSA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_PAUSA_MAX} letras.`, 'note');
  return resolveFreeze(db, actor, input, now);
}
```

- [x] **Paso 4:** `P test tests/equipo-pausas.test.ts tests/booking-freeze-list.test.ts` → pasan; `tsc`; `lint`. **Paso 5:** commit «Panel: pausas para el equipo, con su permiso y nota de hasta 280».

  **Hecho (2026-12-06), con una cosa que el plan no decía:** `contestarPausa` pasa los errores de `resolveFreeze` por `paraEquipo` (de la tarea 12), sin cambiar su tipo: con la alumna dada de baja, `lockStudent` decía «No encontramos tu cuenta.» y al equipo le llega «No encontramos a esa alumna.». Los demás textos de `resolveFreeze` ya hablan del paquete o de la solicitud. `requestFreeze` no la rechazó (el paquete de 12 empieza al darse), así que no hizo falta la reserva previa. Pruebas extra: Gerencia (`duena`) acepta y queda quién contestó; alumna dada de baja, solicitud ya contestada e id raro, con la red contra «tu/tus/tienes/te». No toca transacciones ni candados (solo llama a `resolveFreeze`).
**Con la revisión (2026-12-06):** el tope de 280 solo se mide al contestar «No» (al aceptar, la nota no se usa y no puede impedirlo); pruebas de 280 emojis, recortada con espacios y 281 emojis. Error que venía de antes: en `listFreezeRequests`, `alAceptar.regresan` contaba solo las reservas de ese paquete; desde la tarea 29 `resolveFreeze` cancela las de esos días de cualquier paquete de la alumna, así que ahora cuenta por alumna con las mismas condiciones que `liveInSpan` (prueba: una con su paquete y otra con el de la fila → «regresan 2» y se cancelan 2). La app de la alumna no usa ese número (tiene su propio cálculo en `congelar.ts`). Y `tests/pg/equipo-pausas.pg.test.ts`: dos contestan a la vez, en los dos órdenes; la segunda recibe «Esa solicitud ya no está en revisión.».

### Tarea 14: Acciones de servidor

**Files:** Create `src/lib/equipo/sesion.ts`; Create `src/app/panel/clases/actions.ts`, `src/app/panel/pausas/actions.ts`; Create `tests/equipo-acciones.test.ts`

- [x] **Paso 1: leer** `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`).
- [x] **Paso 2: pruebas que fallan.** `tests/equipo-acciones.test.ts` (la sesión de prueba es la de `tests/account-photo.test.ts`):

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, studentHealth } from '@/db/schema';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

// Las acciones leen la sesión de Next: aquí se reemplaza por una de prueba.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { cancelarClaseAction, claseAction, diaAction, guardarNotaAction, pasarListaAction } = await import('@/app/panel/clases/actions');
const { contestarPausaAction, pausasAction } = await import('@/app/panel/pausas/actions');

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
// Las acciones usan `new Date()`: la clase va en el futuro de verdad, para que no haya empezado.
const DIA = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, DIA, '18:00');
  llena = await fillClass(db, cls, new Date());
  await db.insert(studentHealth).values({
    studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1',
  });
  state.session = null;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
const saludEn = (data: unknown) =>
  (data as { lugares: { reserva: { alumna: { id: string }; salud: unknown } | null }[] }).lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.salud;

describe('acciones del panel de clases', () => {
  it('guardar usa la cuenta real con sus permisos; en «Ver como» no guarda', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia);
    expect(await cancelarClaseAction({ classId: cls })).toMatchObject({ ok: true, data: { returned: 5 } });
    const otra = await makeClass(db, studio, DIA, '19:00');
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(gerencia, recepcion);
    expect(await guardarNotaAction({ classId: otra, text: 'hola' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect((await db.select().from(classSession).where(eq(classSession.id, otra)))[0].staffNote).toBeNull();
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await pasarListaAction({ bookingId: 5, mark: 'llego' } as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
    expect(await pasarListaAction({ bookingId: llena[0].bookingId, mark: 'tarde' } as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
    expect(await diaAction('ayer' as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
    expect(await guardarNotaAction(null as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
  });

  it('leer el día usa a la persona que se ve (también en «Ver como»)', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await entra(gerencia, coach);
    const r = await diaAction(DIA);
    expect(r.ok && r.data.map((c) => c.id)).toEqual([cls]);
    expect(r.ok && r.data[0].acceso).toMatchObject({ esSuya: true, cancelar: false });
  });

  it('«Ver como» no enseña lo de salud a quien no lo puede ver con su propia cuenta (bloquea 3)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    // Una Gerencia a la que le quitaron «Ver lo de salud en todas las clases» ve como la coach: sin salud.
    const sinSalud = await makeMember(db, { role: 'duena', permissions: ['cuentas.gestionar', 'clases.ver_todas'] });
    await entra(sinSalud, coach);
    const r = await claseAction(cls);
    expect(r.ok).toBe(true);
    expect(saludEn(r.ok && r.data)).toBeNull();
    // La coach misma sí la ve; y una Gerencia con el permiso, viendo como la coach, también.
    await entra(coach);
    expect(saludEn((await claseAction(cls) as { data: unknown }).data)).not.toBeNull();
    await entra(await makeMember(db, { role: 'duena' }), coach);
    expect(saludEn((await claseAction(cls) as { data: unknown }).data)).not.toBeNull();
  });

  it('Recepción viendo como una coach tampoco: «Ver como» pide «Gestionar cuentas», así que ve su propia cuenta', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    // `resolveViewAs` no deja «Ver como» sin `cuentas.gestionar`; la sesión de prueba lo arma igual para comprobar que,
    // aun así, lo de salud no sale con los permisos de la coach.
    await entra(await makeMember(db, { role: 'recepcion' }), coach);
    expect(saludEn((await claseAction(cls) as { data: unknown }).data)).toBeNull();
  });
});

describe('acciones de pausas', () => {
  it('Recepción lista y contesta; la coach recibe «No tienes permiso»', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await pausasAction()).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await pausasAction()).toMatchObject({ ok: true });
    expect(await contestarPausaAction({ requestId, accept: 'si' } as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
    expect(await contestarPausaAction({ requestId, accept: false, note: 'No se puede esas fechas.' })).toEqual({ ok: true, data: { status: 'no_aceptada' } });
  });
});
```

(Si la solicitud de pausa no se acepta por el paquete sin empezar, el mismo arreglo de la tarea 13. `makeEquipo` liga la ficha y devuelve un `Equipo` con `id`, que es lo único que usa `entra`.)
- [x] **Paso 3:** `P test tests/equipo-acciones.test.ts` → falla.
- [x] **Paso 4: la sesión del equipo.** `src/lib/equipo/sesion.ts`:

```ts
import { db } from '@/db';
import { toActionError, type ActionResult } from '@/lib/action-result';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { requirePanelSession } from '@/lib/session';
import { assertWritable, type PanelSession } from '@/lib/view-as';
import { comoEquipo, type Equipo } from './acceso';

const SALUD: readonly PermissionKey[] = ['salud.ver_propias', 'salud.ver_todas'];

/**
 * Con qué permisos se lee el panel. En «Ver como» son los de la persona vista (para ver lo que ella ve), salvo lo de
 * salud: solo sale si la cuenta que entró tiene «Ver lo de salud en todas las clases» (decisión 7). Así nadie ve lo de
 * salud con permisos ajenos (revisión, bloquea 3). Con `salud.ver_todas` y sin `clases.ver_todas` en la cuenta real, ve lo de
 * salud de las clases de la persona vista: cumple la decisión 7 tal como está escrita (2.ª revisión, menor 2).
 */
export function permisosParaLeer(s: PanelSession): ReadonlySet<PermissionKey> {
  if (!s.viewed) return s.real.permissions;
  if (s.real.permissions.has('salud.ver_todas')) return s.viewed.permissions;
  return new Set([...s.viewed.permissions].filter((k) => !SALUD.includes(k)));
}

/** Para las acciones del panel que solo leen: la persona que se ve, con `permisosParaLeer`. Nunca guardar desde aquí. */
export async function runEquipoRead<T>(fn: (e: Equipo) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar (como `runAction`).
  const s = await requirePanelSession();
  try {
    const quien = s.viewed ?? s.real;
    return { ok: true, data: await fn(await comoEquipo(db, { id: quien.id, name: quien.name, permissions: permisosParaLeer(s) })) };
  } catch (err) {
    return toActionError(err);
  }
}

/** Para las que guardan: la cuenta real, nunca en «Ver como» (`assertWritable`), como `runAction`. */
export async function runEquipoAction<T>(fn: (e: Equipo) => Promise<T>): Promise<ActionResult<T>> {
  const s = await requirePanelSession();
  try {
    return { ok: true, data: await fn(await comoEquipo(db, assertWritable(s))) };
  } catch (err) {
    return toActionError(err);
  }
}
```

(Con «Ver como» terminado solo —`viewAsEnded`, `viewed` en null— lee con la cuenta real, igual que `requireMember`, y no guarda: lo frena `assertWritable`.) Una prueba pura de `permisosParaLeer` va en `tests/equipo-acciones.test.ts` o aparte: sin «Ver como», los de la cuenta real; con «Ver como» y `salud.ver_todas` en la real, los de la vista tal cual; sin él, los de la vista sin `salud.*`.
- [x] **Paso 5: las acciones de clases.** `src/app/panel/clases/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { obj, str } from '@/lib/action-input';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase } from '@/lib/equipo/clases';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { pasarLista } from '@/lib/equipo/lista';
import { guardarNota } from '@/lib/equipo/nota';
import { buscarAlumnas, cambiarPorAlumna, cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';
import { UserFacingError } from '@/lib/errors';

const BAD = 'Revisa los datos.';
const uno = <T extends string>(v: unknown, opciones: readonly T[]): T => {
  if (typeof v !== 'string' || !(opciones as readonly string[]).includes(v)) throw new UserFacingError(BAD);
  return v as T;
};
const opcional = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : str(v));
const fecha = (v: unknown) => {
  const d = str(v);
  if (!isRealDate(d)) throw new UserFacingError(BAD);
  return d;
};
const lista = (v: unknown) => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 50) throw new UserFacingError(BAD);
  return v.map(str);
};
/** Después de guardar, el panel se vuelve a leer. */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function diaAction(date: string) {
  return runEquipoRead((e) => diaParaEquipo(db, e, fecha(date), new Date()));
}
export async function claseAction(classId: string) {
  return runEquipoRead((e) => claseParaEquipo(db, e, str(classId), new Date()));
}
export async function entregaAction(input: { classId: string; tipo: 'clase_cancelada' | 'clase_movida' | 'coach_cambiada' }) {
  return runEquipoRead((e) => {
    const i = obj(input);
    return entregaDeAvisos(db, e, { classId: str(i.classId), tipo: uno(i.tipo, ['clase_cancelada', 'clase_movida', 'coach_cambiada'] as const) }, new Date());
  });
}
export async function buscarAlumnasAction(q: string) {
  return runEquipoRead((e) => buscarAlumnas(db, e, typeof q === 'string' ? q.slice(0, 80) : ''));
}

export async function pasarListaAction(input: { bookingId: string; mark: 'llego' | 'falta' | 'sin_marcar' }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return pasarLista(db, e, { bookingId: str(i.bookingId), mark: uno(i.mark, ['llego', 'falta', 'sin_marcar'] as const) }, new Date());
    }),
  );
}
export async function guardarNotaAction(input: { classId: string; text: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      if (i.text !== undefined && typeof i.text !== 'string') throw new UserFacingError(BAD);
      return guardarNota(db, e, { classId: str(i.classId), text: (i.text as string | undefined) ?? '' }, new Date());
    }),
  );
}
export async function cancelarClaseAction(input: { classId: string; reason?: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return cancelarClase(db, e, { classId: str(i.classId), reason: opcional(i.reason) }, new Date());
    }),
  );
}
export async function cerrarDiaAction(input: { date: string; classIds?: string[]; reason?: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return cerrarDia(db, e, { date: fecha(i.date), classIds: lista(i.classIds), reason: opcional(i.reason) }, new Date());
    }),
  );
}
export async function moverClaseAction(input: { classId: string; time: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return moverClase(db, e, { classId: str(i.classId), time: str(i.time) }, new Date());
    }),
  );
}
export async function cambiarCoachAction(input: { classId: string; coachId: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return cambiarCoach(db, e, { classId: str(i.classId), coachId: str(i.coachId) }, new Date());
    }),
  );
}
export async function reservarPorAlumnaAction(input: { studentId: string; classId: string; reformerId?: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return reservarPorAlumna(db, e, { studentId: str(i.studentId), classId: str(i.classId), reformerId: opcional(i.reformerId) }, new Date());
    }),
  );
}
export async function cambiarPorAlumnaAction(input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return cambiarPorAlumna(db, e, { studentId: str(i.studentId), bookingId: str(i.bookingId), toClassId: str(i.toClassId), reformerId: opcional(i.reformerId) }, new Date());
    }),
  );
}
export async function cancelarPorAlumnaAction(input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }) {
  return refrescar(
    await runEquipoAction((e) => {
      const i = obj(input);
      return cancelarPorAlumna(db, e, { studentId: str(i.studentId), bookingId: str(i.bookingId), expected: uno(i.expected, ['a_tiempo', 'tarde'] as const) }, new Date());
    }),
  );
}
```

(Sin `export type` ni `strOrNull`: un archivo `'use server'` solo exporta funciones async.)
- [x] **Paso 6: las acciones de pausas.** `src/app/panel/pausas/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, obj, str } from '@/lib/action-input';
import { FREEZE_STATUSES, type FreezeStatus } from '@/lib/booking/freeze-list';
import { contarPausas, contestarPausa, listarPausas } from '@/lib/equipo/pausas';
import { runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';
import { UserFacingError } from '@/lib/errors';

const BAD = 'Revisa los datos.';
const estados = (v: unknown): FreezeStatus[] | undefined => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || !v.every((x) => (FREEZE_STATUSES as readonly unknown[]).includes(x))) throw new UserFacingError(BAD);
  return v as FreezeStatus[];
};

export async function pausasAction(status?: FreezeStatus[]) {
  return runEquipoRead((e) => listarPausas(db, e, new Date(), estados(status)));
}
export async function contarPausasAction() {
  return runEquipoRead((e) => contarPausas(db, e));
}
export async function contestarPausaAction(input: { requestId: string; accept: boolean; note?: string }) {
  const r = await runEquipoAction((e) => {
    const i = obj(input);
    if (i.note !== undefined && i.note !== null && typeof i.note !== 'string') throw new UserFacingError(BAD);
    return contestarPausa(db, e, { requestId: str(i.requestId), accept: bool(i.accept), note: (i.note as string | null | undefined) ?? undefined }, new Date());
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
```

- [x] **Paso 7:** `P test tests/equipo-acciones.test.ts tests/action-result-keys.test.ts` → pasan; `tsc`; `lint`; `P build` (que compilan como acciones de servidor).
- [x] **Paso 8:** commit «Panel: acciones de servidor de clases y pausas (sin páginas); en "Ver como" lo de salud solo con permiso propio».

  **Hecho (2026-12-06), con lo que pidió la revisión de las tareas anteriores y algunas cosas que el plan no decía:**
  - **La entrada se valida con zod** (`entrada(schema, raw)` en `sesion.ts`, no con `obj`/`str`): todo id es uuid (`z.guid()`, como `isUuid`) y no llega al servicio si no lo es; cualquier error de forma es «Revisa los datos.», salvo el motivo de cancelar. `buscarAlumnasAction` con algo que no es texto da «Revisa los datos.» (el plan lo dejaba en ''), y recorta a 80 letras, no a 80 unidades de UTF-16. La nota de la clase y la de la pausa llevan un tope de forma de 4000 (su tope real, 140 y 280, lo miden sus servicios con su texto). `reformerId` vacío o null es «sin reformer».
  - **«Ya es tarde» al cancelar por una alumna:** `CancelChangedError` lleva `code: 'ya_es_tarde'` y `toActionError` pasa el `code` de todo `UserFacingError` (nuevo tipo `ErrorCode` = `'conflict' | 'ya_es_tarde'` en `errors.ts`; `ConflictError` sigue igual). La pantalla recibe `{ ok: false, code: 'ya_es_tarde', message: 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.' }` y vuelve a preguntar con «tarde».
  - **Motivo de cancelar una clase o cerrar un día:** hasta 140 letras (`MOTIVO_MAX`, contadas con `[...s]` y sin los espacios de las orillas, que el servicio quita); más largo da «Es muy largo. Usa hasta 140 letras.» con `field: 'reason'`. Vacío o null es sin motivo.
  - **`closeDay` devuelve las clases por hora de inicio** (las bloquea y cancela por id, como siempre; solo cambia el orden de lo que devuelve). Prueba con ids al revés de la hora en `tests/booking-class-cancel.test.ts`.
  - **Salud en «Ver como»:** tal como el plan (`permisosParaLeer`); pruebas puras de los tres casos y de que, viendo como una coach, Gerencia no ve las clases que esa coach no da.
  - **Nota de la clase:** ya se recortaba (`guardarNota`); una de puros espacios borra la nota. Prueba también desde la acción.
  - **La guardia de «Ver como»** (`tests/write-guard.test.ts`) exigía `runAction` o `runReadAction` en toda acción del panel y fallaba con las nuevas: ahora acepta también `runEquipoAction` y `runEquipoRead`, y una prueba nueva revisa que `runEquipoAction` siga pasando por `assertWritable(s)` y que `runEquipoRead` no guarde (comprobado quitándolo: falla).
  - **Con la revisión de la tarea 14 (2026-12-06):** `student.id` es texto de Better Auth (`generateId`: 32 letras y números), no uuid; con `z.guid()` y el `isUuid` de `porElEquipo`, reservar, cambiar o cancelar por una alumna real daba siempre «Revisa los datos.». Ahora el id de la alumna se revisa con `STUDENT_ID` (`/^[A-Za-z0-9_-]{1,64}$/`, en `validation.ts`): `idAlumna` en las acciones e `isStudentId` en `porElEquipo` (un id de otra forma sigue siendo «No encontramos a esa alumna.»). Los demás ids que se revisan como uuid sí lo son en el esquema (clase, reserva, reformer, solicitud de pausa, ficha de coach). `makeStudent` (`tests/helpers/booking.ts`) crea ya ids con la forma de Better Auth (`idDeAlumna`), así toda prueba usa la forma real; no rompió ninguna. Además: la guardia revisa que en clases y pausas solo `runEquipoAction` refresque y que `runEquipoRead` nunca lo haga; pruebas a nivel acción de entregar avisos, mover, cambiar la coach, reservar y cambiar por una alumna y contar pausas, cada una con «Ver como»; la búsqueda no arma un arreglo con todo el texto (`[...q.slice(0, 400)].slice(0, 80)`); la prueba del motivo usa `MOTIVO_MAX`.
  - `P build` pasa, pero ninguna página importa todavía estas acciones, así que Next no las compila como acciones de servidor; eso lo comprobará el plan de pantallas. Los tipos los revisa `tsc`.

### Tarea 15: Postgres real y lo que se encima

**Files:** Create `tests/pg/panel.pg.test.ts`

- [x] **Paso 1:** con `startRealPostgres` y `overlapTools` (como `tests/pg/espera.pg.test.ts`), cuatro casos, cada uno en las dos órdenes (`inOrder`):
  1. `markAttendance` (falta) contra `closeFinishedClasses` de la misma clase: al final la reserva es `falta`, nunca `tomada` con `attendance = 'falta'`.
  2. `closeDay` contra `book` de una alumna en una de esas clases: o la reserva entra y se regresa con la clase, o `book` falla con «El estudio canceló esta clase.»; el saldo cuadra (`tests/helpers/invariantes-reservas.ts`).
  3. `moveClass` contra `cancelBooking` de la alumna con `expected: 'tarde'`: si el cancelar va primero, se descuenta; si va después, `a_tiempo` (y si mandó `'tarde'`, igual se regresa: `expected` solo frena el caso contrario).
  4. `closeDay` de dos días con alumnas en común contra `cancelClass` de una de esas clases: ninguna se traba más de lo que `inBookingTx` reintenta; las clases quedan canceladas una vez.
- [x] **Paso 2:** `P test:pg` → pasan todas (las de antes y estas).
- [x] **Paso 3:** commit «Panel: pruebas con Postgres real de lista, cerrar día y mover clase».
- **Notas al hacerla (2026-12-06):**
  - **Caso 1** va por `pasarLista` de la coach (que llama a `markAttendance`), así cubre también lo que pidieron las revisiones: si la coach marca antes, el cierre respeta la falta y no va a la bitácora; si el reloj cierra antes, la marca de la coach el mismo día cambia el estado (tomada → falta) y va a la bitácora como corrección; al día siguiente se rechaza («Esta lista ya solo la corrige Gerencia.») sin cambiar nada. Se comprobó quitando la falta del cierre: falla.
  - **Caso 2:** con la reserva primero, `closeDay` la regresa (devuelve 2 con la vecina); con cerrar primero, `book` falla y no queda reserva. Saldo 12 e invariantes limpias en las dos.
  - **Caso 3:** el «mover» va a 16:30 desde las 11:00 (5.5 horas), para que sin el movimiento siguiera siendo tarde. Después de cancelar, «Tu clase cambió de hora» ya no sale.
  - **Caso 4:** tres a la vez (cerrar el día 1, cancelar la clase x del día 1, cerrar el día 2), con el candado de x y de una alumna común. Si va primero cerrar, cancelar x da «Esta clase ya estaba cancelada.»; si va primero cancelar, cerrar el día 1 da «Alguna de esas clases ya empezó…» y no cancela ninguna de ese día (la otra clase sigue en pie). Eso solo pasa en la carrera entre leer el día y bloquear sus clases: si x ya estaba cancelada al abrir el día, `closeDay` se la salta (filtra `programada` antes de bloquear, `class-cancel.ts:118`) y cancela las demás. El mensaje «…o ya no está. Vuelve a abrir el día.» cubre esa carrera; al volver a abrir el día, x ya no entra. Ninguna da «Alguien más estaba cambiando…»; cada reserva cancelada tiene un solo regreso.
  - **De las revisiones, además:** (a) el reloj cierra la clase A de una alumna mientras Gerencia corrige su clase B de falta a «Llegó», en los dos órdenes, con las metas en 1 y 2: quedan «meta:1» y «meta:2» y ninguna se traba. **El candado de la alumna en `revisarMetas` sí hace falta, por el camino del reloj** (`closeFinishedClasses` no bloquea a la alumna antes; la corrección ya la bloquea en `markAttendance`). Con la revisión de la tarea 15, la prueba lo fuerza: el `hold` no bloquea a la alumna, sino que deja sin guardar su «meta:1» (`notifyStudent(tx, s.id, notices.meta(1, 2))`), así quien cuente 1 se detiene en el índice único `(student_id, dedupe_key)` con su cuenta ya hecha. Con el candado pasa en los dos órdenes; quitándolo (`attendance.ts:20`) falla siempre con el reloj primero (solo «meta:1»; tres corridas). Antes, con `holdStudent`, pasaba también sin el candado porque el orden dependía de quién guardaba primero. Además, el caso ya no cuenta cuántas clases cerró el reloj (cierra todas las terminadas de la base, y eso depende de los casos de antes): revisa el `closedAt` de las suyas. (b) `moveClass` con `now` en `…:00.123Z`: `moved_at` guarda los milisegundos y «Tu clase cambió de hora» y «Cambió la hora de la clase» siguen vigentes (`deliverableUntil` no null); la reserva de antes cancela sin costo. (c) va en el caso 1.

### Tarea 16: Cierre

- [x] `P test` completo, `P test:pg`, `P exec tsc --noEmit`, `P lint` (0 errores), `P build`.
- [x] Navegador, para ver que nada de la alumna se rompió: `$env:E2E_PORT='3105'; P test:e2e`. Comparar contra lo que da `reservas-2` hoy (495 sin fallos el 2026-12-06); un fallo nuevo se arregla antes de seguir.
- [x] `git log --format=%B reservas-2..HEAD | grep -ci claude` → 0.
- [x] Revisión final de la rama en agente aparte (Opus, high) contra este plan; si el usuario lo aprueba, casos para romper con Fable en agente aparte (permisos, salud y lo que se encima). *(Revisión hecha en tres vueltas; Fable espera la respuesta del usuario.)*
- [x] Anotar en este plan «Avance de la ejecución» (commits por tarea, lo que cambió, pruebas) y en `luma\RUTA-EJECUCION-2.md` el avance del carril del panel. Actualizar la memoria `luma-permisos` con los doce permisos, sus claves y plantillas (tabla de «Decisiones aprobadas»).
- [ ] **No unir a `reservas-2` ni subir:** decirle al usuario que está listo y esperar su OK. Antes de llegar a `main`: la migración 0021 y el reparto de permisos corren en el despliegue con `pnpm release` (`scripts/release.ts`).

- **Revisión final (2026-12-06)**, de la rama completa en agente aparte (Opus, high): 4 importantes y varios menores, todos arreglados. Cada arreglo trae su prueba, que falló antes de arreglarlo; quitar duplicados no cambia lo que hace (lo cubren las pruebas de siempre).
  - **Importante 1, la bitácora fuera de la transacción.** `cancelClass`, `closeDay`, `moveClass`, `changeClassCoach` y `markAttendance` reciben `alGuardar(tx, …)`, que corre al final de su transacción con la clase bloqueada; `equipo/clases.ts` y `equipo/lista.ts` escriben ahí `logAudit(tx, …)` (como `accounts/*`). Si la bitácora falla, no se guarda nada; «de X a Y» (hora y coach) sale de la clase bloqueada, no de la lectura de antes. En `clases.ts`, con la clase bloqueada se vuelve a ver que quien actúa la siga viendo. Pasar lista sigue sin ir a la bitácora; toda corrección sí.
  - **Importante 2, reservar por una alumna en una clase que no ve.** `reservarPorAlumna`, `cambiarPorAlumna` y `cancelarPorAlumna` exigen `acceso().ver` sobre la clase destino y sobre la de la reserva; si no, «No encontramos esa clase.» sin tocar nada. Se usa `.ver` y no `.reservar`: si ya empezó o la canceló el estudio, lo dice el servicio con su texto de siempre.
  - **Importante 3, «Tu clase cambió de hora» con la coach de antes.** Primero se escondió ese aviso si después se cambiaba la coach (`6c326fb`), pero la segunda vuelta de la revisión mostró que así la alumna solo recibía «ahora te da la clase …», sin saber que cambió la hora ni que puede cancelar sin costo; el correo «siempre» salía `vencido` y en la bandeja seguía la coach de antes. **Decidido:** se acepta que el aviso de la hora nombre a la coach anterior; sale por su propia regla (el del último movimiento, con la reserva en pie) y «Cambió tu coach», que llega después y ya lleva la hora vigente, lo corrige. «A quién no le llegó» lo cuenta como siempre. A la fila de espera tampoco se le esconde «Cambió la hora de la clase».
  - **Importante 4, la fila de espera en «A quién no le llegó».** `entregaDeAvisos` acepta `espera_movida`: busca por las filas de la clase que siguen en la fila (esperando u ofrecida), con los mismos estados y el mismo orden que las reservas (estado, nombre, apellido). La acción toma los tipos de `TIPOS_AVISO_CLASE`.
  - **Menores.** «Reserva confirmada», «Cambiaste tu reserva» y el recordatorio que no habían salido no salen si la clase se movió después (se compara con `created_at` de «Tu clase cambió de hora», las dos horas de la base); «Se liberó tu lugar» sí sale a propósito (es el único aviso que dice que tiene un lugar apartado y la pantalla donde lo toma ya enseña la hora nueva). La nota de una coach que entra solo por ser la coach exige `coach_id` en el `update` («Esta clase ya no es tuya.»). Pasar lista en una clase movida más tarde da «Podrás pasar lista desde …» también en la segunda revisión. Sin duplicados: `SALUD` (solo en `reparto.ts`), `lockStudentRow` (`core.ts`, mismo SQL y orden), `CLASE_PARA_ALUMNA` (`alumna/clase.ts`), `puede()` y `MIN` (`equipo/acceso.ts`). Dos casos más con Postgres real, en los dos órdenes: `moveClass` contra `pasarLista` y `changeClassCoach` contra `pasarLista`.

- **Decisiones del usuario al cierre (2026-12-06):**
  - **Salud solo en clases recientes.** Quien la ve por «Ver lo de salud en sus clases» (la coach) la ve en sus clases de hoy en adelante y en las de los últimos 2 días (`localDate >= hoy − saludDiasAtras`); en las más viejas ve la clase, pero no la salud, y no se lee. Los 2 días son un ajuste nuevo de `reglasReservas`, `saludDiasAtras` (0 a 30, 2 de arranque), editable en Políticas con el bloque 3 (todavía no hay pantalla que enumere las reglas). «Ver lo de salud en todas las clases» (Gerencia) no tiene ventana. Vale igual en «Ver como» (la regla está en `acceso`).
  - **La coach escribe la nota solo en sus clases.** Una cuenta con rol de coach (`user.role = 'coach'`, ahora en `Equipo.role`) escribe la nota solo en las clases que da, aunque tenga «Ver todas las clases»: en las demás la lee y, si intenta escribir, «Esta clase no es tuya.». Gerencia y Recepción, en cualquiera (también una Gerencia que da clases). En `guardarNota`, el `update` exige su `coach_id` siempre que sea coach («Esta clase ya no es tuya.» si se la quitaron entre tanto). Se eligió el rol de la cuenta y no los permisos porque es lo único que distingue a la coach: sus permisos pueden ser iguales a los de Recepción.
- **Casos de Fable (2026-12-06)**, para romper la rama en agente aparte (Fable, high; 22 casos). Cada arreglo trae su prueba, que falló antes de arreglarlo. Los claros, en `86547e2`; los que decidió el usuario, en el commit siguiente.
  - **Decisiones del usuario (2026-12-06):**
    - **1, una clase que no se dio.** Quien tiene «Cancelar clases» la cancela ya terminada, aunque el reloj ya la haya cerrado, hasta que acaba ese día de Cancún (`studioDate(now) === localDate`); al día siguiente, «Esta clase ya terminó.». Regresa la clase a las reservas en pie y a las que el reloj pasó a `tomada` o `falta` (+1 con `clase_cancelada`, lista sin marca), avisa con «El estudio canceló tu clase» (vale hasta que acaba ese día si se canceló ya terminada) y va a la bitácora. Las metas: el reloj las cuenta con las `tomada`; al cancelar se quitan de la bandeja las metas `meta:N` por encima de las clases que de verdad lleva (solo van a la bandeja, ni correo ni app: nada salió por otro lado); cuando la alcance de verdad vuelve a entrar y, si ya la había celebrado (`celebratedGoal`), no se le celebra otra vez. `acceso().cancelar` vale hasta que acaba el día. El orden de los candados no cambia; prueba con Postgres real contra el reloj en los dos órdenes.
    - **3, la coach que reserva y ve la salud.** Se acepta: con el caso 2, toda reserva hecha por el equipo queda en la bitácora.
    - **4, el motivo de las pausas.** `reasonNote` (lo que escribió con «Otro») solo sale en las que esperan respuesta; en el historial (aceptada, no aceptada, retirada, quitada) va en null para todas, también Gerencia. El tipo de motivo (`reason`) sí sale siempre. La app de la alumna no usa `listFreezeRequests`.
    - **5, la suplente.** «Cambiar la coach» vale hasta que termina la clase («Esta clase ya terminó.» después). Ya empezada no avisa a las alumnas (están en el salón); antes de empezar, como siempre. La suplente ve la clase y la salud (con su regla) y pasa lista; la de antes las pierde («No encontramos esa clase.» / «No encontramos esa reserva.»).
    - **7 (con el 8), una sola marca.** «sin clases» solo en su última reserva en pie (sin reservas en pie después de esta) cuando con el saldo de ese día no le queda ninguna; «vence ese día», solo sin otro paquete detrás (`haySiguiente`). En clases que ya terminaron (o reservas que ya no están en pie), ninguna, y no se leen sus paquetes.
    - **20, salud en todas sin ventana.** Se acepta, y el texto del permiso lo dice (caso 18).
    - **11 y 19, al plan de pantallas.** 11: la coach no se entera de que le movieron, cancelaron o quitaron la clase (avisos al equipo o «Te esperan» del bloque 4). 19: bajo el campo de la nota, «No escribas datos de salud aquí»; borrar la nota no deja rastro.
  - **Claros:**
    - **2.** Reservar, cambiar y cancelar por una alumna van a la bitácora en la misma transacción (`reserva.reservar|cambiar|cancelar`, con el nombre de la alumna y la clase; se vuelve a ver `acceso().ver` con la clase bloqueada). Al cancelar por ella, tipo nuevo `reserva_cancelada` (sin migración: `kind` es texto), por correo «siempre» y app, vale hasta que termina la clase: «El estudio canceló tu reserva» + «{día} · {hora} con {coach}.» y «La clase regresó a tu paquete.» / «Puedes reservar otra clase ese día.» (Ilimitado) / «Ya era tarde para cancelarla, así que la clase sí se usó de tu paquete.» / «Ya era tarde para cancelarla, así que cuenta como tu clase de ese día.» (Ilimitado con el día gastado). Al cambiar, «El estudio cambió tu reserva» (sigue como `reserva_cambiada`: solo bandeja).
    - **6.** `acceso.mover` y `reservar` valen hasta que empieza; `reservar`, además, con la ventana abierta (`bookingWindow`). `cambiarCoach`, con el 5.
    - **9.** El recordatorio se arma por reserva en su propia transacción con la clase bloqueada y se vuelve a leer; él y «Tu clase cambió de hora» se fechan con `clock_timestamp()`, así `movidaDespues` sigue el orden de los candados. «Se liberó un lugar» armado antes de mover la clase no sale. Prueba pg en los dos órdenes.
    - **10.** `moveClass` toma un candado por día (`pg_advisory_xact_lock`) antes de la clase; el choque con `class_session_start_idx` dice «A esa hora ya hay otra clase.». Pruebas pg.
    - **12.** Pasar lista: «Solo la coach de la clase pasa lista.» y «Para pasar lista te falta el permiso «Ver sus clases». Pídele acceso a gerencia.».
    - **13.** Aceptar una pausa devuelve cuántas regresaron de verdad. **14.** Regresar una clase a su hora limpia `moved_from`. **15.** La misma marca no se reescribe ni va a la bitácora. **16.** «Podrás pasar lista desde las 7:30 AM / mañana a las … / el mié 25 nov a las …». **17.** El carácter nulo es «Revisa los datos.»; el registro de errores no lleva los parámetros de la consulta. **18.** Textos de los permisos al día (salud propia con ventana, salud de todas de cualquier fecha, la coach escribe la nota en las suyas; con 1 y 5, cancelar el mismo día y cambiar la coach hasta que termina). **21.** Una regla guardada rota toma solo su valor de arranque. **22c.** Prueba añadida.
  - **Confirmado por el usuario (2026-12-06), sin cambios:** lo que el equipo reserva o cambia por ella sale solo en la bandeja, sin correo; la bitácora lleva el nombre de la alumna.
  - **Revisión de los arreglos (Opus, aparte): se puede unir; tres menores, arreglados con su prueba.**
    - El registro de errores usa `errorSummary` (`alumna/safe-log.ts`): solo el tipo y el código de Postgres, y de un error de Drizzle su SQL sin parámetros. Ya no el mensaje (Postgres pone el valor dentro: «invalid input syntax for type uuid: "…"») ni `String(e)` de algo que no es un `Error`.
    - «Se liberó un lugar» contra el movimiento de la clase, con horas de la base: él y «Cambió la hora de la clase» de la fila se escriben con la clase bloqueada y `clock_timestamp()`, y `vigencia.ts` compara sus `created_at` (como `movidaDespues`). `moved_at` sigue siendo el `now` del servicio, así las claves `movida:<reserva>:<ms>`, `espera-movida:<fila>:<ms>` y `coach:<reserva>:<ms>` siguen coincidiendo con él.
    - Prueba del caso 1 con Ilimitado (el día queda libre y reserva otra esa noche). En su clase cancelada, a la coach sin «Ver sus clases» se le dice primero «El estudio canceló esta clase.».

## Avance de la ejecución (2026-12-06)

Ejecutado con superpowers:subagent-driven-development (Opus, high); cada tarea revisada en agente aparte (Opus, high) hasta quedar sin hallazgos. Base `3553bea`; último `70bc158`. **Sin unir a `reservas-2` ni subir.**

| Tarea | Commits | Lo que cambió con la revisión |
|---|---|---|
| 1 doce permisos | 7516510, ee768d1, c70a39f | grupo «Clases y reservas» en la tarjeta de permisos (`groups.ts`); e2e de usuarios al día |
| 2 reparto | 922ad18, 0b8a847 | `volverSoporte` quita salud; candado advisory |
| 3 migración 0021 | d779392 | — |
| 4 acceso | 0c09d10, be50f91 | `<=` a medianoche |
| 5 pasar lista | 39aecba, 70b1a74 | candado de metas; `SIN_MARCA` en cancel, class-cancel, move y freeze |
| 6 nota | 9283138, 1888266 | `[...].length`; cancelada antes que permiso; `where status` |
| 7 día y clase | f2a3fed, 4f6f408 | salud solo con `acceso.salud`; reformer fuera de uso por clase; `ofertaEnPie(now)` |
| 8 cancelar y cerrar día | 0f17a02, f3193a3 | `cerrarDia` pide `clases.ver_todas`; prueba pg del orden de alumnas |
| 9 a quién no le llegó | dacc87b, 0ccf5ca | estado `de_antes`; cualquier canal enviado cuenta |
| 10 mover clase | 73c2727, 93cbf7e | `movidaDespues` en 4 caminos; 3 avisos; no pasa de medianoche |
| 11 coach del día | 9ca9565, db018e1, 94b7992 | coach ocupada a esa hora; aviso viejo no sale; «Esta clase ya no es tuya.» |
| 12 reservar por alumna | 916aa18, d98c3e5, da96594 | mensajes en tercera persona (`paraEquipo`) con red de pruebas |
| 13 pausas | aacee04, 69ec47d | tope solo al decir «No»; «regresan» cuenta por alumna (error previo) |
| 14 acciones | c0ec132, 7c81726 | id de alumna de Better Auth (no uuid), `makeStudent` ya lo crea así; `ya_es_tarde`; `MOTIVO_MAX` |
| 15 Postgres real | 317af48, ee219b1 | 6 casos en dos órdenes; candado de `revisarMetas` probado |
| 16 cierre | 6c326fb, 4336de1, 70bc158 | ver «Revisión final» arriba |

Pruebas en `70bc158`: Vitest 196 archivos, 2775 pasan (2 fallos esperados, 10 pendientes); `test:pg` 11 archivos, 82; tsc limpio; lint 0 errores (30 avisos de antes); build. Navegador completo con `E2E_PORT=3105`: 495 pasan, 0 fallos, en `ee219b1` y en `4336de1`; tras `70bc158`, avisos y Mis clases 115 pasan, 0 fallos.

## Revisión propia contra lo pedido

- Hoy (clases del día, quién viene, reformer, lista, salud a la vista de su coach): tareas 4, 5 y 7. Pausas: 13. Clases (cancelar, mover, a quién no le llegó): 8, 9, 10; cambiar la coach y cerrar un día: 11 y 8. Reservar por una alumna (parte del bloque 1): 12. Nota de la clase y su prueba: 6. Marcas «sin clases» y «vence ese día»: 7. Permisos por persona: 1, 2 y `acceso`.
- Alumnas (ficha, paquetes, devolver, ajustar, dar paquete), horario y reformers, paquetes, políticas, textos legales e ícono: fuera, a la espera de los bloques 2 y 3 (lo pidió el usuario).
- Cumpleaños, metas y nuevas del día, «Para seguimiento» y llegada sin reserva: fuera (bloques 2 y 4).

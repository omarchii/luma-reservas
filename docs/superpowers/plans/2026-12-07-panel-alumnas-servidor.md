# Panel del equipo, servidor de Alumnas (bloque 2 del diseño): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar listo en el servidor, sin pantallas, lo que el bloque 2 del panel (Alumnas) le pide: la lista con filtros y señas, la ficha con su paquete en círculos, sus clases, lo que ha pasado y sus datos; dar de alta a una alumna con celular internacional; recibir a quien llegó sin reserva; vender un paquete con «¿Cómo paga?» (lo que no es Caja); devolver una clase (también con el paquete vencido); ajustar clases y vigencia; deshacer; la nota del equipo por alumna; corregir sus datos; con nueve permisos nuevos repartidos en `scripts/release.ts`.

**Architecture:** Igual que el servidor del bloque 1 (`2026-12-06-panel-servidor.md`): las reglas que tocan saldo y reservas viven en `src/lib/booking/` y reciben un `StudioActor`; encima, `src/lib/equipo/` decide quién puede (`puede`, por permiso de la persona), arma las lecturas y escribe la bitácora en la misma transacción; `src/app/panel/alumnas/actions.ts` solo traduce sesión → `Equipo` → servicio → `ActionResult`. Los caminos de varios pasos («Alumna nueva», «Llegó sin reserva», reservar a una alumna sin clases) guardan todo en **una sola transacción** al último botón (D-38, 7): para eso `book` y `grantPackage` se parten en una versión que recibe la transacción (`bookTx`, `grantPackageTx`) sin cambiar lo que hacen.

**Tech Stack:** Next.js 16 (acciones de servidor), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest. Sin dependencias nuevas. **Una migración** (`0022_panel-alumnas`, tarea 2): tres tablas nuevas, sin tocar datos. **El usuario tiene que aprobarla antes de programar.**

**Escrito el 2026-12-07** en la rama `reservas-panel-alumnas` (worktree `luma\.worktrees\r-panel-alumnas`), salida de `reservas-2` en `1e3aa14`. Puerto de navegador: `E2E_PORT=3106`.

**Fuentes de lo decidido:** `luma\research\diseno-ui-ux\panel-reservas-2026-12-05\ELECCIONES-P2.md` (sobre todo «Quién puede qué», «Lo que decidió Claude y el usuario no objetó» y «Cambios a lo acordado para programar»); D-36, D-37 y D-38 de `luma\DESIGN_DECISIONS.md`; memoria `luma-permisos`; el plan del bloque 1 (`docs/superpowers/plans/2026-12-06-panel-servidor.md`) y su código (`src/lib/equipo/*`, `src/app/panel/clases/actions.ts`).

---

## Qué entra y qué no

**Entra:**

| Pieza | Qué decide el servidor | Tarea |
|---|---|---|
| Permisos | Nueve permisos nuevos, sus textos, su grupo «Alumnas» en Usuarios y sus plantillas; repartidos una vez a las cuentas que ya existen | 1 |
| Migración | `student_note`, `package_sale`, `package_adjustment` | 2 |
| Una sola transacción | `bookTx` y `grantPackageTx`; la ventana de «Llegó sin reserva» | 3 |
| Alta y datos | Alta por el equipo (nombre, apellido, celular con lada, correo obligatorio), «ese correo ya es de una alumna», corregir nombre, celular y correo | 4 |
| Vender | Qué paquete y cómo paga (Efectivo, Tarjeta, Transferencia; Cortesía solo con su permiso); queda quién vendió, cuánto y cómo | 5 |
| Llegó sin reserva | Quién es (o alumna nueva), con qué entra, en qué lugar y cómo paga, todo al final; sirve también para reservarle a una alumna sin clases | 6 |
| Devolver una clase | Una clase concreta perdida (faltó o canceló tarde), con motivo; con el paquete vencido, darle 7, 15 o 30 días (solo con su permiso) | 7 |
| Ajustar | Clases que le quedan y día en que vence, con motivo (solo Gerencia) | 8 |
| Deshacer | Devolver y ajustar, mientras nada cambió después y dentro de 15 minutos | 9 |
| Nota por alumna | La escriben Gerencia y Recepción; la ve quien ve la clase donde viene; la alumna nunca | 10 |
| Lista | Buscador (nombre, apellido, correo o teléfono), filtros con su cuenta, una seña por alumna, quedan, vence y su próxima clase | 11 |
| Ficha | Quién es, su paquete en círculos, los de la fila, sus clases (con «devolver» y «cambiar»), sus datos, lo de salud solo con su permiso, la nota, qué puede hacer quien la ve y qué paquetes se le pueden vender | 12 |
| Lo que ha pasado | Cada movimiento con quién lo hizo, en tercera persona | 13 |
| Acciones | `src/app/panel/alumnas/actions.ts` | 14 |
| Postgres real | Lo que se encima | 15 |
| Cierre | Spec 2A (reglas y sección 11), memoria `luma-permisos`, navegador completo | 16 |

**No entra:** las pantallas (esperan a D1 y a su plan); el recibo, el corte del día, devolver dinero y **deshacer una venta** (Caja, 3c; ver decisión 6); cobrar en línea (3); avisos nuevos a la alumna (decisión 9); «Para seguimiento», cumpleaños y nuevas del día (bloque 4); el menú (`NAV_ITEMS`): como en el bloque 1, un renglón sin página da 404, así que «Alumnas» (`/panel/alumnas`, `anyOf: ['alumnas.ver']`) lo suma el plan de pantallas.

**Ya existe y no se toca:** reservar, cambiar y cancelar por una alumna (`src/lib/equipo/reservas.ts`, permiso `reservas.alumnas`). «Cambiarla de clase» de la ficha es `cambiarPorAlumna`; su «Deshacer» es volver a cambiarla. Si con menos de 6 horas el equipo puede cambiarla sin costo es duda para las dueñas (hoy, como a la alumna: no se puede).

## Decisiones que pide este plan (para aprobar con el plan)

1. **Migración `0022_panel-alumnas`** (tarea 2), tres tablas nuevas, ninguna columna en tablas que ya existen:
   - `student_note`: la nota del equipo, una por alumna. **Tabla aparte y no columna en `student`** para que ninguna lectura de la alumna (que toma filas enteras de `student`) pueda llevársela.
   - `package_sale`: una por paquete vendido desde el panel: cuánto, cómo pagó (`efectivo`, `tarjeta`, `transferencia`, `cortesia`) y quién vendió. Es lo que el 3c usará para el corte del día; no trae recibo ni devoluciones.
   - `package_adjustment`: cada «devolver» y «ajustar» con su motivo, las clases que movió, el vencimiento de antes y el de después, quién y cuándo, y si se deshizo. Con eso «Lo que ha pasado» dice el motivo y «Deshacer» sabe qué regresar. Una sola devolución en pie por reserva (índice único).
2. **Nueve permisos nuevos** (tabla abajo). Lo de salud en la ficha **no es permiso nuevo**: es «Ver lo de salud en todas las clases» (`salud.ver_todas`), que solo trae Gerencia; cambia su descripción para decir que también es en la ficha.
3. **«Llegó sin reserva»**: solo en una clase de hoy, desde que se puede reservar hasta que **termina** la clase (aunque ya esté cerrada la reserva para la alumna o haya empezado). Pide «Reservar por una alumna»; si es nueva, también «Dar de alta»; si compra, «Vender un paquete» (o «Cortesía»). No marca «Llegó»: pasar lista sigue siendo de la coach.
4. **Alta por el equipo**: nombre, apellido, celular y correo, los cuatro obligatorios (el diseño pide el correo; el celular ella lo tendría que dar al entrar). El correo se guarda en minúsculas y sin verificar: lo verifica ella al entrar con su código (prueba en la tarea 4). Fecha de nacimiento, términos y lo de salud los contesta ella al entrar («Tus datos» y «Conócete» le salen igual). Si el correo ya es de otra alumna: «Ese correo ya es de otra alumna.» con `code: 'correo_existe'` y no se guarda nada; la pantalla pide su ficha con `alumnaPorCorreoAction`.
5. **Corregir el correo** desde el panel cambia con qué correo entra ella. **Se le avisa al correo anterior** con el correo que ya existe («Cambió tu correo de LÜMA»), igual que cuando lo cambia ella. Queda en la bitácora.
6. **Deshacer una venta no entra en el 2.** Quitar un paquete vendido es devolver dinero (Caja, 3c); además los movimientos no se borran y quitar un paquete tocaría todas las lecturas del saldo. En el 2 el aviso «Listo» de vender sale **sin** «Deshacer». Devolver y ajustar sí se deshacen (decisión 7). *(Cambia D-38 en ese punto; si el usuario lo prefiere, se deja para el plan de pantallas.)*
7. **Deshacer devolver o ajustar**: dentro de 15 minutos, solo si el paquete sigue como lo dejó el cambio (mismo vencimiento y le alcanzan las clases para regresarlas) y con el mismo permiso que pidió el cambio. Escribe el movimiento contrario; ninguno se borra.
8. **Devolver**: solo una reserva `falta` o `cancelada_tarde` de un paquete de clases (el Ilimitado no gasta clases). Con el paquete vigente no se dan días. Con el paquete vencido, los días cuentan desde hoy (vence hoy + 7, 15 o 30), y sin «Devolver con el paquete vencido» sale «Su paquete ya venció. Pídele a Gerencia que se la devuelva.».
9. **Sin avisos nuevos a la alumna**: devolver, ajustar y vender no le mandan aviso; lo ve en Tus movimientos (ya dice «El estudio te regresó una clase» y «El estudio ajustó tus clases»). Va a la sección 11 como duda.
10. **Ajustar**: el número que se escribe es **cuántas le quedan** (no cuántas se suman); entre 0 y 200. Un paquete en fila no se ajusta (sus fechas las acomoda la fila); un Ilimitado solo cambia su vencimiento. Cambiar solo el vencimiento no escribe movimiento de clases.
11. **Filtros y seña** (D-36; los números los decidió Claude): «Sin clases» = no le queda ninguna clase vigente ni Ilimitado; «Vencen pronto» = lo último que tiene vigente vence en 5 días o menos; «En pausa» = una pausa aceptada cubre hoy; «Nuevas» = se dio de alta hace 30 días o menos. Una sola seña, en este orden: Sin clases, Vence hoy / Vence en N días, En pausa, Nueva. Solo alumnas activas.
12. **Nota por alumna**: hasta 280 letras (dos renglones de la ficha); vacía la borra. La bitácora dice que la cambió, nunca el texto. La ven, en la lista de la clase, todos los que ven esa clase (Gerencia, Recepción y su coach).
13. **Vender**: solo paquetes visibles; el precio lo pone el servidor y la pantalla manda el que enseñó (`precioVisto`): si cambió, «El precio de ese paquete cambió. Revísalo antes de cobrar.» y no se guarda. Cortesía guarda $0.

**Los nueve permisos y sus plantillas de arranque** (Soporte recibe todos; ninguno es de salud):

| Clave | Nombre | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `alumnas.ver` | Ver las alumnas | sí | sí | no |
| `alumnas.alta` | Dar de alta a una alumna | sí | sí | no |
| `alumnas.datos` | Corregir los datos de una alumna | sí | sí | no |
| `alumnas.nota` | Escribir la nota de una alumna | sí | sí | no |
| `paquetes.vender` | Vender un paquete | sí | sí | no |
| `paquetes.cortesia` | Dar un paquete de cortesía | sí | no | no |
| `clases.devolver` | Devolver una clase | sí | sí | no |
| `clases.devolver_vencido` | Devolver con el paquete vencido | sí | no | no |
| `saldo.ajustar` | Ajustar clases y vigencia | sí | no | no |

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-alumnas`, rama `reservas-panel-alumnas`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se toca nada. Rutas absolutas; nada de `cd` a otra carpeta.
- **Commits:** en español y en el estilo del repo («Panel: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir la unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Migración:** solo la de la tarea 2 y solo con el OK del usuario a este plan. Si otra rama une una migración antes, al traer `reservas-2` se borra la `0022` de aquí y se vuelve a generar (regla de la ruta).
- **Next.js 16:** antes de la tarea 14, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), `P exec tsc --noEmit` y `P lint`. Postgres real: `P test:pg`. Navegador (solo en la tarea 16): `$env:E2E_PORT='3106'; P test:e2e`.
- **Al equipo se le habla de ella:** ningún texto que salga de estos servicios dice «tu», «tus», «tienes» ni «te» (la red de `tests/equipo-reservas.test.ts` se copia en las pruebas nuevas).
- **Salud y notas:** nada de `student_health` ni el texto de una nota va a `console.*`, a `logAudit` ni a un mensaje de error.
- **Modelo:** cada tarea con Opus en high; revisión de cada tarea en agente aparte (Opus, high). Casos para romper (Fable), solo si el usuario lo aprueba.

## Antes de empezar

- [ ] El usuario aprobó este plan, con la migración. Si no, no empezar.
- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] `git merge reservas-2` (si avanzó). Debe entrar sin conflictos.
- [ ] Revisar que existe cada nombre que usa el plan:

| Lo que usa | Dónde | Búsqueda |
|---|---|---|
| `PERMISSION_CATALOG`, `DEFAULT_ROLE_TEMPLATES` | `src/lib/permissions/catalog.ts` | `grep -n "^export" src/lib/permissions/catalog.ts` |
| `PERMISSION_GROUPS` | `src/lib/permissions/groups.ts` | `grep -n "id: '" src/lib/permissions/groups.ts` |
| `LOTE_RESERVAS`, `repartirPermisosNuevos`, `Lote` | `src/lib/permissions/reparto.ts`; llamadas en `scripts/release.ts:12`, `scripts/seed.ts:9` | `grep -rn "LOTE_RESERVAS" scripts src` |
| `StateKey` | `src/lib/system-state.ts:6` | `grep -n "permisos.reparto" src/lib/system-state.ts` |
| `book`, `assertBookable`, `insertBooking` | `src/lib/booking/book.ts:30,59,83` | `grep -n "^export" src/lib/booking/book.ts` |
| `grantPackage` | `src/lib/booking/packages.ts:16` | — |
| `inBookingTx`, `lockClass`, `lockStudent`, `loadPackages`, `addMovement`, `balanceOf`, `NoCreditError` | `src/lib/booking/core.ts` | `grep -n "^export" src/lib/booking/core.ts` |
| `acomodarFila`, `ultimoDeLaFila` | `src/lib/booking/fila.ts:44,82` | — |
| `settleDueOffers` | `src/lib/booking/offers.ts:210` | — |
| `saldoResumen`, `clasesQuedan`, `Saldo` | `src/lib/alumna/saldo.ts` | — |
| `haySiguiente`, `PackageView` | `src/lib/booking/decide.ts:18,120` | — |
| `studioDate`, `studioTime`, `addDays`, `daysBetween`, `dayLabelShort`, `timeLabel`, `dayMonth`, `isRealDate` | `src/lib/booking/time.ts` | `grep -n "^export" src/lib/booking/time.ts` |
| `Equipo`, `puede`, `acceso`, `SIN_PERMISO`, `NO_ENCONTRADA` | `src/lib/equipo/acceso.ts` | — |
| `paraEquipo` (exportada), `planoJs`/`plano` (privadas: la tarea 11 las exporta) | `src/lib/equipo/reservas.ts` | `grep -n "planoJs\|export function paraEquipo" src/lib/equipo/reservas.ts` |
| `saludDe` (privada: la tarea 12 la exporta), `ReservaEquipo` | `src/lib/equipo/dia.ts:22,164` | — |
| `entrada`, `id`, `idAlumna`, `texto`, `runEquipoAction`, `runEquipoRead` | `src/lib/equipo/sesion.ts` | — |
| `UserFacingError`, `ErrorCode`, `isUniqueViolation` | `src/lib/errors.ts:5,8,42` | — |
| `normalizePhone` | `src/lib/phone.ts:54` | — |
| `formatMXN` («$2,100») | `src/lib/alumna/precios.ts:40` | — |
| `emailChangedEmail`, `sendEmail`, `emailAssetsBase` y el pie del correo | `src/lib/email/templates.ts:105`; cómo los llama `tellOldEmail` en `src/lib/alumna/email-change.ts:101-105` | `sed -n 95,115p src/lib/alumna/email-change.ts` |
| `logAudit`, `shownName` | `src/lib/audit.ts:8,31` | — |
| `isStudentId` | `src/lib/validation.ts:24` | — |
| Ayudantes de prueba: `makeStudio` (tipos `muestra` $150, `12` $2,100, `3` $600, `ilimitado` $3,400), `makeStudent`, `makeClass`, `fillClass`, `idDeAlumna`, `at`, `SISTEMA`, `alumna`; `createTestDb`, `makeMember`; `makeEquipo` | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/helpers/equipo.ts` | `grep -n "^export" tests/helpers/*.ts` |
| Entrar con código en pruebas: `askCode`, `enter` | `tests/alumna-auth.test.ts:75,80` | — |
| Postgres real: `startRealPostgres`, `overlapTools`, `holdStudent`, `holdClass`, `reason` | `tests/pg/helpers.ts`, `tests/pg/overlap.ts` | — |

- [ ] `P test tests/permissions.test.ts tests/equipo-reservas.test.ts tests/booking-packages.test.ts tests/equipo-dia.test.ts` → pasan (si alguno no existe con ese nombre, `ls tests | grep -i "packages\|permissions"`).

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/permissions/catalog.ts`, `groups.ts`, `reparto.ts` (cambian) | Los nueve permisos, su grupo «Alumnas» y su lote de reparto. |
| `src/lib/system-state.ts`, `scripts/release.ts`, `scripts/seed.ts` (cambian) | La clave del lote y las dos llamadas al reparto. |
| `src/db/schema/booking.ts` (cambia), `drizzle/0022_panel-alumnas.sql` (nuevo) | Las tres tablas. |
| `src/lib/booking/book.ts`, `packages.ts` (cambian) | `bookTx`, `grantPackageTx` y la ventana de la llegada. |
| `src/lib/booking/core.ts` (cambia) | `loadPackagesMany` (la lista lee todas a la vez); `loadPackages` la usa. |
| `src/lib/errors.ts` (cambia) | `ErrorCode` suma `'correo_existe'`. |
| `src/lib/equipo/alumna-datos.ts` (nuevo) | Esquemas de los datos, `crearAlumnaEnTx`, `darDeAlta`, `corregirDatos`, `alumnaPorCorreo`. |
| `src/lib/equipo/ventas.ts` (nuevo) | Formas de pago, `venderEnTx`, `venderPaquete`. |
| `src/lib/equipo/llegada.ts` (nuevo) | `recibirAlumna`: alta, venta y reserva en una transacción. |
| `src/lib/equipo/saldo.ts` (nuevo) | Motivos, `devolverClase`, `ajustarPaquete`, `deshacerCambio`. |
| `src/lib/equipo/nota-alumna.ts` (nuevo) | `guardarNotaAlumna`. |
| `src/lib/equipo/dia.ts` (cambia) | La nota de cada alumna en la lista de la clase; exporta `saludDe`. |
| `src/lib/equipo/reservas.ts` (cambia) | `buscarAlumnas` también por teléfono; exporta `planoJs`. |
| `src/lib/equipo/senas.ts` (nuevo) | `senaDe`, `filtrosDe`: la seña y los filtros, funciones puras. |
| `src/lib/equipo/alumnas.ts` (nuevo) | `listaAlumnas`. |
| `src/lib/equipo/ficha.ts` (nuevo) | `fichaAlumna`. |
| `src/lib/equipo/historial.ts` (nuevo) | `historialAlumna`. |
| `src/app/panel/alumnas/actions.ts` (nuevo) | Acciones de servidor (sin páginas). |
| `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (cambia) | Reglas del panel de Alumnas y dudas para las dueñas (sección 11). |

---

### Tarea 1: Los nueve permisos y su reparto

**Files:**
- Modify: `src/lib/permissions/catalog.ts`, `src/lib/permissions/groups.ts`, `src/lib/permissions/reparto.ts`, `src/lib/system-state.ts`, `scripts/release.ts`, `scripts/seed.ts`
- Test: `tests/permissions-alumnas.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/permissions-alumnas.test.ts
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_ALUMNAS, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

const NUEVOS: PermissionKey[] = [
  'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
  'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
];
const RECEPCION: PermissionKey[] = ['alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver'];

describe('permisos de Alumnas', () => {
  it('están en el catálogo, en el grupo «Alumnas» y en las plantillas de Gerencia y Recepción; la coach no trae ninguno', () => {
    const keys = PERMISSION_CATALOG.map((p) => p.key as string);
    for (const k of NUEVOS) expect(keys).toContain(k);
    expect(PERMISSION_GROUPS.find((g) => g.id === 'alumnas')!.items.map((i) => i.key)).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(RECEPCION);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('la descripción de «Ver lo de salud en todas las clases» dice que también es en la ficha', () => {
    expect(PERMISSION_CATALOG.find((p) => p.key === 'salud.ver_todas')!.description).toMatch(/ficha/);
  });

  it('el reparto da a cada cuenta lo de su plantilla, a Soporte los nueve, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(9 + 6 + 9);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual([...RECEPCION].sort());
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(0);
    expect((await db.select().from(user)).length).toBe(4);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/permissions-alumnas.test.ts`
Expected: FAIL (`LOTE_ALUMNAS` no existe).

- [ ] **Step 3: El catálogo.** En `src/lib/permissions/catalog.ts`, cambiar la descripción de `salud.ver_todas` y sumar los nueve después de `clases.coach`:

```ts
  { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
```

```ts
  { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista de alumnas y la ficha de cada una, con su teléfono, su paquete y lo que ha pasado.' },
  { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registra a una alumna nueva con su nombre, celular y correo.' },
  { key: 'alumnas.datos', label: 'Corregir los datos de una alumna', description: 'Cambia su nombre, su celular o su correo. Si cambia el correo, se le avisa al de antes.' },
  { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Una nota para el equipo en su ficha; la ve su coach en sus clases. La alumna nunca la ve.' },
  { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Anota qué paquete se llevó y cómo pagó: efectivo, tarjeta o transferencia.' },
  { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Le da un paquete sin cobrar.' },
  { key: 'clases.devolver', label: 'Devolver una clase', description: 'Le regresa una clase que perdió por faltar o cancelar tarde, con su motivo.' },
  { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Le regresa una clase de un paquete que ya venció y le da días para tomarla.' },
  { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cambia cuántas clases le quedan y el día en que vence su paquete, con su motivo.' },
```

y en `DEFAULT_ROLE_TEMPLATES`:

```ts
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
  ],
  recepcion: [
    'clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
  ],
```

- [ ] **Step 4: El grupo.** En `src/lib/permissions/groups.ts`, después del grupo `clases`, y en el texto del `salud.ver_todas` del grupo `clases` sumar «y en la ficha de cada alumna»:

```ts
      { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lo mismo, en cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
```

```ts
  {
    id: 'alumnas',
    title: 'Alumnas',
    items: [
      { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista y la ficha de cada una, con su teléfono.' },
      { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registrar a una alumna nueva.' },
      { key: 'alumnas.datos', label: 'Corregir sus datos', description: 'Nombre, celular y correo.' },
      { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Su coach la ve en sus clases. La alumna nunca.' },
      { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Y anotar cómo pagó.' },
      { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Sin cobrar.' },
      { key: 'clases.devolver', label: 'Devolver una clase', description: 'La que perdió por faltar o cancelar tarde.' },
      { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Y darle días para tomarla.' },
      { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cuántas le quedan y cuándo vence.' },
    ],
  },
```

- [ ] **Step 5: El lote.** En `src/lib/system-state.ts`, sumar a `StateKey` (después de la de reservas):

```ts
  | 'permisos.reparto.alumnas-panel' // cuándo se repartieron los permisos de Alumnas del panel a las cuentas que ya existían
```

En `src/lib/permissions/reparto.ts`, después de `LOTE_RESERVAS`:

```ts
/** Los permisos de Alumnas del panel (plan del 2026-12-07). */
export const LOTE_ALUMNAS: Lote = {
  key: 'permisos.reparto.alumnas-panel',
  keys: [
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
  ],
};
```

En `scripts/release.ts` y `scripts/seed.ts`, importar `LOTE_ALUMNAS` junto a `LOTE_RESERVAS` y, justo después de la línea que reparte `LOTE_RESERVAS`, la misma con el lote nuevo:

```ts
  console.log('[release] permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
```

```ts
  console.log('Permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
```

- [ ] **Step 6: Correr las pruebas de permisos**

Run: `P test tests/permissions-alumnas.test.ts tests/permissions.test.ts tests/permissions-groups.test.ts`
Expected: PASS. Si alguna prueba de antes cuenta los permisos del catálogo o de una plantilla (`grep -rn "PERMISSION_CATALOG.length\|toHaveLength(2[0-9])" tests e2e`), se sube su número con un comentario («+9 de Alumnas, 2026-12-07»).

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/permissions src/lib/system-state.ts scripts/release.ts scripts/seed.ts tests/permissions-alumnas.test.ts
git commit -m "Panel: los nueve permisos de Alumnas, su grupo y su reparto a las cuentas que ya existen"
```

---

### Tarea 2: La migración

**Files:**
- Modify: `src/db/schema/booking.ts`
- Create: `drizzle/0022_panel-alumnas.sql` (generada), `drizzle/meta/*` (generados)
- Test: `tests/panel-alumnas-esquema.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/panel-alumnas-esquema.test.ts
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { booking, packageAdjustment, packageSale, studentNote } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';

const NOW = at('2026-11-23', '10:00');

describe('tablas de Alumnas del panel', () => {
  it('una venta por paquete, con forma de pago conocida y precio no negativo', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await db.insert(packageSale).values({ packageId: pkg, studentId: ana, priceCents: 210000, method: 'efectivo' });
    await expect(db.insert(packageSale).values({ packageId: pkg, studentId: ana, priceCents: 1, method: 'efectivo' })).rejects.toThrow();
    const otro = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(db.insert(packageSale).values({ packageId: otro, studentId: ana, priceCents: 1, method: 'cheque' as never })).rejects.toThrow();
    await expect(db.insert(packageSale).values({ packageId: otro, studentId: ana, priceCents: -1, method: 'efectivo' })).rejects.toThrow();
  });

  it('una sola devolución en pie por reserva; deshecha, se puede devolver otra vez', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, '2026-11-25', '08:00');
    const [f] = await fillClass(db, cls, NOW);
    const gerencia = await makeMember(db, { role: 'duena' });
    const [{ p: packageId }] = await db.select({ p: booking.packageId }).from(booking).where(eq(booking.id, f.bookingId));
    const fila = { studentId: f.studentId, packageId, kind: 'devolver' as const, bookingId: f.bookingId, reason: 'se_enfermo' as const, classesDelta: 1, expiresBefore: '2026-12-23', expiresAfter: '2026-12-23', createdBy: gerencia.id };
    const [a] = await db.insert(packageAdjustment).values(fila).returning();
    await expect(db.insert(packageAdjustment).values(fila)).rejects.toThrow();
    await db.update(packageAdjustment).set({ undoneAt: new Date(), undoneBy: gerencia.id }).where(eq(packageAdjustment.id, a.id));
    await db.insert(packageAdjustment).values(fila);
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'otra' as never })).rejects.toThrow();
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'porque si' as never })).rejects.toThrow();
  });

  it('una nota por alumna', async () => {
    const db = await createTestDb();
    const ana = await makeStudent(db, 'Ana');
    await db.insert(studentNote).values({ studentId: ana, text: 'Prefiere el reformer 3' });
    await expect(db.insert(studentNote).values({ studentId: ana, text: 'otra' })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/panel-alumnas-esquema.test.ts`
Expected: FAIL (las tablas no existen).

- [ ] **Step 3: El esquema.** Al final de `src/db/schema/booking.ts`:

```ts
/**
 * La nota del equipo sobre una alumna (panel, D-36): la escriben Gerencia y Recepción y la ve su coach en sus clases.
 * Tabla aparte, no columna de `student`: las lecturas de la alumna toman filas enteras de `student` y así nunca se la llevan.
 */
export const studentNote = pgTable('student_note', {
  studentId: text('student_id')
    .primaryKey()
    .references(() => student.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
});

export const PAY_METHODS = ['efectivo', 'tarjeta', 'transferencia', 'cortesia'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/**
 * Un paquete vendido en el panel (D-38): cuánto y cómo pagó, y quién lo vendió. El equipo cobra por fuera (terminal,
 * efectivo, transferencia); aquí queda anotado. Cortesía, $0. El recibo, el corte del día y devolver dinero son del 3c.
 */
export const packageSale = pgTable(
  'package_sale',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id')
      .notNull()
      .unique()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    priceCents: integer('price_cents').notNull(),
    method: text('method', { enum: PAY_METHODS }).notNull(),
    soldBy: text('sold_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('package_sale_student_idx').on(t.studentId, t.createdAt),
    index('package_sale_created_idx').on(t.createdAt),
    check('package_sale_method_check', sql`${t.method} in ('efectivo', 'tarjeta', 'transferencia', 'cortesia')`),
    check('package_sale_price_check', sql`${t.priceCents} >= 0`),
  ],
);

export const ADJUST_REASONS = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion'] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];

/**
 * Devolver una clase o ajustar un paquete desde el panel (D-37), con su motivo, lo que movió y quién. Los movimientos de
 * clases siguen en `credit_movement`; esto guarda el porqué y lo que hace falta para deshacer. No se borra: deshacer lo marca.
 */
export const packageAdjustment = pgTable(
  'package_adjustment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    /** 'devolver' | 'ajustar'. */
    kind: text('kind', { enum: ['devolver', 'ajustar'] }).notNull(),
    /** La clase que se le devolvió (solo en 'devolver'). */
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    reason: text('reason', { enum: ADJUST_REASONS }).notNull(),
    /** Cuántas clases movió (+1 al devolver; lo que haga falta al ajustar; 0 si solo cambió el vencimiento). */
    classesDelta: integer('classes_delta').notNull().default(0),
    expiresBefore: date('expires_before').notNull(),
    expiresAfter: date('expires_after').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
    undoneAt: ts('undone_at'),
    undoneBy: text('undone_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('package_adjustment_student_idx').on(t.studentId, t.createdAt),
    uniqueIndex('package_adjustment_devolver_idx').on(t.bookingId).where(sql`${t.kind} = 'devolver' and ${t.undoneAt} is null`),
    check('package_adjustment_kind_check', sql`${t.kind} in ('devolver', 'ajustar')`),
    check('package_adjustment_reason_check', sql`${t.reason} in ('se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion')`),
    check('package_adjustment_booking_check', sql`(${t.kind} = 'devolver') = (${t.bookingId} is not null)`),
  ],
);
```

- [ ] **Step 4: Generar la migración**

Run: `P db:generate --name panel-alumnas`
Expected: `drizzle/0022_panel-alumnas.sql` con tres `CREATE TABLE`, sus índices y llaves, **ningún** `ALTER` ni `DROP` sobre tablas que ya existen. Leerla entera antes de seguir; si trae otra cosa, parar y avisar.

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/panel-alumnas-esquema.test.ts tests/panel-esquema.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/db/schema/booking.ts drizzle tests/panel-alumnas-esquema.test.ts
git commit -m "Panel: migración 0022 con la nota por alumna, las ventas del panel y las devoluciones y ajustes"
```

---

### Tarea 3: Reservar y dar un paquete dentro de una transacción; la ventana de la llegada

**Files:**
- Modify: `src/lib/booking/book.ts`, `src/lib/booking/packages.ts`
- Test: `tests/booking-llegada.test.ts` (nuevo)

Nada cambia para la alumna ni para el bloque 1: `book` y `grantPackage` quedan como envolturas de las versiones nuevas.

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/booking-llegada.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { assertBookable, bookTx } from '@/lib/booking/book';
import { grantPackageTx } from '@/lib/booking/packages';
import { inBookingTx, lockClass } from '@/lib/booking/core';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudent, makeStudio, SISTEMA } from './helpers/booking';

const cls = { status: 'programada', startsAt: at('2026-11-25', '08:00'), durationMinutes: 50 };

describe('la ventana de «Llegó sin reserva»', () => {
  it('sin llegada, a las 7:58 ya está cerrada; con llegada se puede hasta que termina la clase', () => {
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES)).toThrow('Ya no se puede reservar esta clase.');
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:50'), DEFAULT_BOOKING_RULES, { llegada: true })).toThrow('Esta clase ya terminó.');
    expect(() => assertBookable({ ...cls, status: 'cancelada' }, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES, { llegada: true })).toThrow('El estudio canceló esta clase.');
  });
});

describe('grantPackageTx y bookTx en una sola transacción', () => {
  it('si la reserva falla, el paquete tampoco queda', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const ana = await makeStudent(db, 'Ana');
    const NOW = at('2026-11-25', '09:00'); // la clase ya terminó
    await expect(
      inBookingTx(db, async (tx) => {
        await lockClass(tx, c);
        await grantPackageTx(tx, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
        return bookTx(tx, SISTEMA, { studentId: ana, classId: c }, NOW, { llegada: true });
      }),
    ).rejects.toThrow('Esta clase ya terminó.');
    const { studentPackage } = await import('@/db/schema');
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/booking-llegada.test.ts`
Expected: FAIL (`bookTx` y `grantPackageTx` no existen).

- [ ] **Step 3: `assertBookable` con la llegada.** En `src/lib/booking/book.ts`, reemplazar `assertBookable`:

```ts
/**
 * La clase sigue en pie y dentro de su ventana para reservar (regla 3). Con `llegada` (el equipo recibe a quien llegó sin
 * reserva, plan de Alumnas del panel, decisión 3) se puede aunque ya se haya cerrado la reserva o haya empezado, hasta que
 * termina la clase.
 */
export function assertBookable(
  cls: Pick<ClassRow, 'status' | 'startsAt' | 'durationMinutes'>,
  now: Date,
  rules: BookingRules,
  opts: { llegada?: boolean } = {},
) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  const window = bookingWindow(cls.startsAt, now, rules);
  if (window === 'cerrada') {
    if (opts.llegada) {
      if (now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000) throw new UserFacingError('Esta clase ya terminó.');
      return;
    }
    // Con `cierraMinutos` la reserva se cierra un rato antes de que empiece la clase.
    throw new UserFacingError(now.getTime() >= cls.startsAt.getTime() ? 'Esta clase ya empezó.' : 'Ya no se puede reservar esta clase.');
  }
  if (window === 'aun_no') throw new UserFacingError(`Esta clase se abre ${rules.abreDias} ${rules.abreDias === 1 ? 'día' : 'días'} antes.`);
}
```

Revisar las demás llamadas (`grep -rn "assertBookable(" src`): todas pasan una fila entera de la clase (`ClassRow`), que ya trae `durationMinutes`. Si alguna pasa un objeto armado a mano, sumarle `durationMinutes`.

- [ ] **Step 4: `bookTx`.** En el mismo archivo, reemplazar `book` por:

```ts
/**
 * Reservar dentro de una transacción ya abierta (los caminos del panel que guardan todo al final: alta, venta y reserva).
 * Bloquea la clase y luego a la alumna, como siempre; quien llama y ya bloqueó la clase puede volver a pedirla (mismo
 * candado). Lo que hace `settleDueOffers` va antes, fuera de la transacción: lo hace quien llama.
 */
export async function bookTx(
  tx: Tx,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  opts: { llegada?: boolean } = {},
): Promise<BookResult & { cls: ClassRow }> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, input.classId);
  // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado.
  await expireDueOffers(tx, cls, rules, now);
  assertBookable(cls, now, rules, opts);
  await lockStudent(tx, input.studentId);
  await assertNotBooked(tx, input.studentId, cls.id);
  const chosen = await reformerForStudent(tx, cls.id, input.studentId, input.reformerId, now);
  const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
  if (!pkg) throw new NoCreditError();
  const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now });
  await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
  // Si estaba en la fila de esta clase, sale de ella. Si tenía apartado otro reformer, ese queda libre para la fila;
  // si reservó el mismo, no se liberó nada (para todas, no se vuelve a avisar).
  const held = await closeOwnEntries(tx, input.studentId, cls.id, now);
  if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, cls, rules, now);
  return { ...result, cls };
}

/**
 * Reservar un lugar. Sin `reformerId` aparta el sugerido. `alGuardar` corre al final, en la misma transacción y con la
 * clase bloqueada: ahí el panel escribe la bitácora cuando reserva el equipo (casos de Fable del panel, 2).
 */
export async function book(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; bookingId: string }) => Promise<void>,
): Promise<BookResult> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  await settleDueOffers(db, input.classId, now);
  return inBookingTx(
    db,
    async (tx) => {
      const { cls, ...result } = await bookTx(tx, actor, input, now);
      await alGuardar?.(tx, { cls, bookingId: result.bookingId });
      return result;
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 5: `grantPackageTx`.** En `src/lib/booking/packages.ts`, partir `grantPackage`:

```ts
/** Lo mismo que `grantPackage`, dentro de una transacción ya abierta (la alumna se bloquea aquí). Devuelve el paquete y su tipo. */
export async function grantPackageTx(
  tx: Tx,
  actor: StudioActor,
  input: { studentId: string; typeKey: string; startsOn?: string },
  now: Date,
): Promise<{ id: string; name: string; classes: number | null; priceCents: number; isTrial: boolean; visible: boolean }> {
  assertStudio(actor, 'Ese paquete no existe.');
  await lockStudent(tx, input.studentId);
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  if (!type) throw new UserFacingError('Ese paquete no existe.');
  // … el cuerpo de antes sin cambios, desde `if (type.isTrial) {` hasta `if (leader) await acomodarFila(...)` …
  return { id: pkg.id, name: type.name, classes: type.classes, priceCents: type.priceCents, isTrial: type.isTrial, visible: type.visible };
}

export async function grantPackage(db: Db, actor: StudioActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  assertStudio(actor, 'Ese paquete no existe.');
  return inBookingTx(db, async (tx) => (await grantPackageTx(tx, actor, input, now)).id);
}
```

El cuerpo de en medio se **mueve tal cual** (es el de hoy, `packages.ts:22-55`): no se reescribe. Importar `type Tx` de `@/db`. El comentario de arriba de `grantPackage` se queda sobre `grantPackageTx`.

- [ ] **Step 6: Correr las pruebas de reservas**

Run: `P test tests/booking-llegada.test.ts tests/booking*.test.ts tests/equipo-reservas.test.ts`
Expected: PASS (las de antes, sin cambios).

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/book.ts src/lib/booking/packages.ts tests/booking-llegada.test.ts
git commit -m "Panel: reservar y dar un paquete dentro de una transacción ya abierta, y la ventana de quien llegó sin reserva"
```

---

### Tarea 4: Alta por el equipo y corregir sus datos

**Files:**
- Modify: `src/lib/errors.ts`, `tests/alumna-auth.test.ts`
- Create: `src/lib/equipo/alumna-datos.ts`
- Test: `tests/equipo-alumna-datos.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-alumna-datos.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, student } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { CORREO_EXISTE, alumnaPorCorreo, corregirDatos, darDeAlta, datosSchema, datosCambioSchema } from '@/lib/equipo/alumna-datos';
import { STUDENT_ID } from '@/lib/validation';
import { createTestDb } from './helpers/db';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));
const { sendEmail } = await import('@/lib/email');

const NOW = at('2026-11-23', '10:00');
const LUCIA = { name: ' Lucía ', lastName: 'Gómez', phone: '+52 9982145530', email: ' Lucia@Correo.MX ' };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  vi.mocked(sendEmail).mockClear();
});

describe('los datos que escribe el equipo', () => {
  it('limpia nombre y correo y acomoda el celular con su lada', () => {
    expect(datosSchema.parse(LUCIA)).toEqual({ name: 'Lucía', lastName: 'Gómez', phone: '+52 998 214 5530', email: 'lucia@correo.mx' });
    expect(datosSchema.parse({ ...LUCIA, phone: '+1 415 555 2671' }).phone).toBe('+1 415 555 2671');
  });
  it('los cuatro son obligatorios y el error dice cuál, hablándole al equipo', () => {
    const r = datosSchema.safeParse({ ...LUCIA, phone: '998' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]).toMatchObject({ path: ['phone'], message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(datosSchema.safeParse({ ...LUCIA, email: '' }).error!.issues[0].message).toBe('Escribe su correo.');
    expect(datosSchema.safeParse({ ...LUCIA, name: '' }).error!.issues[0].message).toBe('Escribe su nombre.');
    expect(datosSchema.safeParse({ ...LUCIA, name: 'a\u0000' }).success).toBe(false);
  });
  it('para corregir, cada campo es opcional', () => {
    expect(datosCambioSchema.parse({ phone: '9982145530' })).toEqual({ phone: '+52 998 214 5530' });
  });
});

describe('dar de alta', () => {
  it('Recepción la da de alta: id como los de Better Auth, sin verificar, sin términos; queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const { studentId } = await darDeAlta(db, recepcion, { datos: datosSchema.parse(LUCIA) }, NOW);
    expect(studentId).toMatch(STUDENT_ID);
    const [s] = await db.select().from(student).where(eq(student.id, studentId));
    expect(s).toMatchObject({ name: 'Lucía', email: 'lucia@correo.mx', phone: '+52 998 214 5530', emailVerified: false, termsAcceptedAt: null, memberSince: null, active: true });
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ actorId: recepcion.id, action: 'alumna.alta', entity: 'alumna', entityId: studentId, summary: 'Dio de alta a Lucía Gómez' });
  });
  it('si el correo ya es de otra alumna, no guarda nada y lo dice con su código', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await darDeAlta(db, recepcion, { datos: datosSchema.parse(LUCIA) }, NOW);
    await expect(darDeAlta(db, recepcion, { datos: datosSchema.parse({ ...LUCIA, email: 'LUCIA@correo.mx' }) }, NOW)).rejects.toMatchObject({
      message: CORREO_EXISTE, field: 'email', code: 'correo_existe',
    });
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await alumnaPorCorreo(db, recepcion, 'lucia@correo.mx')).toMatchObject({ name: 'Lucía' });
  });
  it('la coach no da de alta', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(darDeAlta(db, coach, { datos: datosSchema.parse(LUCIA) }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('corregir sus datos', () => {
  it('cambia nombre y celular; el correo, en minúsculas y avisándole al de antes', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const [antes] = await db.select().from(student).where(eq(student.id, ana));
    await corregirDatos(db, recepcion, { studentId: ana, ...datosCambioSchema.parse({ lastName: 'Ruiz', email: 'ANA@nuevo.mx' }) }, NOW);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s).toMatchObject({ lastName: 'Ruiz', email: 'ana@nuevo.mx' });
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe(antes.email);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.datos', summary: 'Corrigió los datos de Ana Ruiz: apellido y correo' });
  });
  it('sin cambios no escribe; correo de otra: «Ese correo ya es de otra alumna.»; alumna que no existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    const [b] = await db.select().from(student).where(eq(student.id, bea));
    await expect(corregirDatos(db, recepcion, { studentId: ana, email: b.email }, NOW)).rejects.toMatchObject({ code: 'correo_existe' });
    await expect(corregirDatos(db, recepcion, { studentId: ana }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(corregirDatos(db, recepcion, { studentId: 'nadie', name: 'X' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-alumna-datos.test.ts`
Expected: FAIL (el módulo no existe).

- [ ] **Step 3: El código de error.** En `src/lib/errors.ts`: `export type ErrorCode = 'conflict' | 'ya_es_tarde' | 'correo_existe';`.

- [ ] **Step 4: `alumna-datos.ts`**

```ts
// src/lib/equipo/alumna-datos.ts
import { randomInt } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { student } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { sendEmail } from '@/lib/email';
import { emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { errorSummary } from '@/lib/alumna/safe-log';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';

/*
 * Alta por el equipo y corregir los datos de una alumna (D-36, 5; D-38, 4 y 5). Mismo formato que la app de la alumna:
 * nombre y apellido de 1 a 60 letras, el celular con su lada ("+52 998 214 5530", `normalizePhone`) y el correo en
 * minúsculas (Better Auth la busca así al entrar con su código). Fecha de nacimiento, términos y salud los contesta ella.
 */

const sinNulo = (v: string) => !v.includes('\u0000');
const nombre = (vacio: string) =>
  z.string({ error: 'Revisa los datos.' }).refine(sinNulo, 'Revisa los datos.').trim().min(1, vacio).max(60, 'Es muy largo. Usa hasta 60 letras.');
const celular = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .min(1, 'Escribe su celular.')
  .transform((v, ctx) => {
    const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Revisa el celular: le faltan o le sobran números.' });
      return z.NEVER;
    }
    return phone.display;
  });
const correo = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .toLowerCase()
  .min(1, 'Escribe su correo.')
  .max(254, 'Revisa el correo.')
  .pipe(z.email('Revisa el correo.'));

export const datosSchema = z.object({ name: nombre('Escribe su nombre.'), lastName: nombre('Escribe su apellido.'), phone: celular, email: correo });
export type DatosAlumna = z.output<typeof datosSchema>;
export const datosCambioSchema = datosSchema.partial();

export const CORREO_EXISTE = 'Ese correo ya es de otra alumna.';
export const NO_ALUMNA = 'No encontramos a esa alumna.';

/** «Ese correo ya es de otra alumna.»: la pantalla ofrece abrir su ficha (`alumnaPorCorreo`) y no deja seguir. */
export class CorreoExisteError extends UserFacingError {
  readonly code = 'correo_existe' as const;
  constructor() {
    super(CORREO_EXISTE, 'email');
  }
}

/** Un id como los de Better Auth: 32 letras y números (`STUDENT_ID`). */
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const nuevoIdAlumna = () => Array.from({ length: 32 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

const nombreCompleto = (d: { name: string; lastName: string }) => `${d.name} ${d.lastName}`.trim();

/**
 * Crea a la alumna dentro de una transacción ya abierta (alta, alta con paquete y «Llegó sin reserva»). Sin verificar
 * su correo: lo verifica ella al entrar con su código. Exige «Dar de alta».
 */
export async function crearAlumnaEnTx(tx: Tx, e: Equipo, datos: DatosAlumna): Promise<string> {
  puede(e, 'alumnas.alta');
  const [ya] = await tx.select({ id: student.id }).from(student).where(eq(student.email, datos.email));
  if (ya) throw new CorreoExisteError();
  const id = nuevoIdAlumna();
  try {
    await tx.insert(student).values({ id, ...datos, emailVerified: false });
  } catch (err) {
    // Dos altas con el mismo correo a la vez: la segunda choca con el índice único.
    if (isUniqueViolation(err)) throw new CorreoExisteError();
    throw err;
  }
  await logAudit(tx, { actorId: e.id, action: 'alumna.alta', entity: 'alumna', entityId: id, summary: `Dio de alta a ${nombreCompleto(datos)}` });
  return id;
}

/** «Alumna nueva» sin paquete («Sin paquete por ahora»). Con paquete, la llama `darDeAltaConPaquete` (tarea 5). */
export async function darDeAlta(db: Db, e: Equipo, input: { datos: DatosAlumna }, _now: Date): Promise<{ studentId: string }> {
  puede(e, 'alumnas.alta');
  return inBookingTx(db, async (tx) => ({ studentId: await crearAlumnaEnTx(tx, e, input.datos) }));
}

/** Para «Abrir su ficha» cuando el correo ya existe. Solo alumnas activas; solo con «Ver las alumnas». */
export async function alumnaPorCorreo(db: DbOrTx, e: Equipo, email: string) {
  puede(e, 'alumnas.ver');
  const [s] = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName })
    .from(student)
    .where(and(eq(student.email, email.trim().toLowerCase()), eq(student.active, true)));
  return s ?? null;
}

const CAMPOS = { name: 'nombre', lastName: 'apellido', phone: 'celular', email: 'correo' } as const;
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/**
 * Corrige nombre, apellido, celular o correo (`alumnas.datos`). Si cambia el correo, cambia con qué correo entra ella y se
 * le avisa al de antes, como cuando lo cambia ella (decisión 5). El correo sale después de guardar.
 */
export async function corregirDatos(db: Db, e: Equipo, input: { studentId: string } & Partial<DatosAlumna>, _now: Date): Promise<void> {
  puede(e, 'alumnas.datos');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const { studentId, ...cambios } = input;
  const avisar = await inBookingTx(db, async (tx) => {
    const [s] = await tx.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true))).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    const cambia = (Object.keys(CAMPOS) as (keyof typeof CAMPOS)[]).filter((k) => cambios[k] !== undefined && cambios[k] !== s[k]);
    if (cambia.length === 0) throw new UserFacingError('No cambiaste nada.');
    if (cambia.includes('email')) {
      const [otra] = await tx.select({ id: student.id }).from(student).where(and(eq(student.email, cambios.email!), ne(student.id, studentId)));
      if (otra) throw new CorreoExisteError();
    }
    const set = Object.fromEntries(cambia.map((k) => [k, cambios[k]]));
    try {
      await tx.update(student).set({ ...set, updatedAt: new Date() }).where(eq(student.id, studentId));
    } catch (err) {
      if (isUniqueViolation(err)) throw new CorreoExisteError();
      throw err;
    }
    const despues = { name: cambios.name ?? s.name, lastName: cambios.lastName ?? s.lastName };
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.datos', entity: 'alumna', entityId: studentId,
      summary: `Corrigió los datos de ${nombreCompleto(despues)}: ${lista(cambia.map((k) => CAMPOS[k]))}`,
    });
    return cambia.includes('email') ? { email: s.email, name: despues.name } : null;
  });
  if (avisar) await avisarCorreoAnterior(db, avisar);
}

/** Igual que `tellOldEmail` (email-change.ts): si el correo no sale, no se deshace el cambio; se anota sin el correo. */
async function avisarCorreoAnterior(db: Db, who: { email: string; name: string }) {
  try {
    const footer = await loadEmailFooter(db);
    await sendEmail({ to: who.email, ...emailChangedEmail({ name: who.name, donde: 'app', footer, assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error('[correo] no salió el aviso de correo cambiado de una alumna (panel)', errorSummary(err));
  }
}
```

Es el mismo cuerpo que `tellOldEmail` (`email-change.ts:101`). Si es más limpio, exportar de `email-change.ts` una función `avisarCambioDeCorreo(db, who)` con el cuerpo de `tellOldEmail` y llamarla desde los dos lados (sin cambiar lo que hace para la alumna).

- [ ] **Step 5: Que entre con su código.** En `tests/alumna-auth.test.ts`, dentro de `describe('entrar con un código', …)`, sumar (usa sus `askCode` y `enter`, y su `db`):

```ts
  it('una alumna que dio de alta el equipo (sin verificar) entra con su código y queda verificada', async () => {
    const { student } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { nuevoIdAlumna } = await import('@/lib/equipo/alumna-datos');
    const id = nuevoIdAlumna();
    await db.insert(student).values({ id, name: 'Lucía', lastName: 'Gómez', email: 'lucia@correo.mx', phone: '+52 998 214 5530', emailVerified: false });
    await enter('lucia@correo.mx'); // falla si no entra
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.emailVerified).toBe(true);
    expect(await db.select().from(student)).toHaveLength(/* las de antes del caso */ (await db.select().from(student)).length);
  });
```

Ajustar la última línea a lo que tenga ese `describe` (lo que importa: **no** se creó otra alumna con el mismo correo). Si Better Auth **no** deja entrar o no la marca verificada, parar y avisar: la decisión 4 cambia a guardar `emailVerified: true`.

- [ ] **Step 6: Correr las pruebas**

Run: `P test tests/equipo-alumna-datos.test.ts tests/alumna-auth.test.ts`
Expected: PASS.

- [ ] **Step 7: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/errors.ts src/lib/equipo/alumna-datos.ts tests/equipo-alumna-datos.test.ts tests/alumna-auth.test.ts
git commit -m "Panel: alta de una alumna por el equipo con celular internacional y corregir sus datos"
```

---

### Tarea 5: Vender un paquete

**Files:**
- Create: `src/lib/equipo/ventas.ts`
- Test: `tests/equipo-ventas.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-ventas.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, creditMovement, packageSale, packageType, student, studentPackage } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { PRECIO_CAMBIO, darDeAltaConPaquete, venderPaquete } from '@/lib/equipo/ventas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { grantPackage } from '@/lib/booking/packages';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
});

describe('vender un paquete', () => {
  it('Recepción vende 12 clases en efectivo: el paquete, su venta y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await venderPaquete(db, recepcion, { studentId: ana, typeKey: '12', pago: { forma: 'efectivo', precioVisto: 210000 } }, NOW);
    expect(r).toMatchObject({ priceCents: 210000, forma: 'efectivo', name: '12 clases', classes: 12 });
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    expect(p).toMatchObject({ origin: 'recepcion', createdBy: recepcion.id });
    expect(await db.select().from(packageSale)).toMatchObject([{ packageId: r.packageId, studentId: ana, priceCents: 210000, method: 'efectivo', soldBy: recepcion.id }]);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.vender', entity: 'alumna', entityId: ana, summary: 'Le vendió 12 clases a Ana Pérez · $2,100 en efectivo' });
  });
  it('si el precio cambió mientras se cobraba, no guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, typeKey: '12', pago: { forma: 'tarjeta', precioVisto: 200000 } }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
  it('cortesía: solo con su permiso, a $0', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, typeKey: '3', pago: { forma: 'cortesia' } }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    const r = await venderPaquete(db, gerencia, { studentId: ana, typeKey: '3', pago: { forma: 'cortesia' } }, NOW);
    expect(r.priceCents).toBe(0);
    expect((await db.select().from(auditLog))[0].summary).toBe('Le dio 3 clases de cortesía a Ana Pérez');
  });
  it('sin «Vender un paquete» no vende; un paquete oculto no se vende; la clase muestra, una vez', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(venderPaquete(db, coach, { studentId: ana, typeKey: '12', pago: { forma: 'efectivo', precioVisto: 210000 } }, NOW)).rejects.toThrow(SIN_PERMISO);
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await expect(venderPaquete(db, recepcion, { studentId: ana, typeKey: '3', pago: { forma: 'efectivo', precioVisto: 60000 } }, NOW)).rejects.toThrow('Ese paquete ya no se vende.');
    await venderPaquete(db, recepcion, { studentId: ana, typeKey: 'muestra', pago: { forma: 'efectivo', precioVisto: 15000 } }, NOW);
    await expect(venderPaquete(db, recepcion, { studentId: ana, typeKey: 'muestra', pago: { forma: 'efectivo', precioVisto: 15000 } }, NOW)).rejects.toThrow('La clase muestra es una sola vez.');
  });
  it('con uno vigente, el nuevo espera en fila', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await venderPaquete(db, recepcion, { studentId: ana, typeKey: '3', pago: { forma: 'transferencia', precioVisto: 60000 } }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    expect(p.followsId).not.toBeNull();
  });
});

describe('alumna nueva con paquete', () => {
  it('alta y venta juntas; si la venta falla, tampoco queda la alumna', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const datos = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' });
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { typeKey: '12', pago: { forma: 'efectivo', precioVisto: 1 } } }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    const r = await darDeAltaConPaquete(db, recepcion, { datos, paquete: { typeKey: '12', pago: { forma: 'efectivo', precioVisto: 210000 } } }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.studentId, r.studentId))).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-ventas.test.ts`
Expected: FAIL.

- [ ] **Step 3: `ventas.ts`**

```ts
// src/lib/equipo/ventas.ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from '@/db';
import { packageSale, packageType, student, type PayMethod } from '@/db/schema';
import { formatMXN } from '@/lib/alumna/precios';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackageTx } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';

/*
 * «Vender paquete» y el paso «¿Cómo paga?» (D-38). El equipo cobra por fuera, como siempre; aquí queda anotado quién
 * vendió, cuánto y cómo (`package_sale`). El precio lo pone el servidor; la pantalla manda el que enseñó (`precioVisto`)
 * para no anotar otro. Cortesía: solo con su permiso, a $0. Recibo, corte del día, devolver dinero y deshacer una venta: 3c.
 */

export const FORMAS_DE_PAGO = ['efectivo', 'tarjeta', 'transferencia'] as const;
/** Cómo lo dice un renglón: «$2,100 en efectivo». */
export const FORMA_TEXTO: Record<PayMethod, string> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia', cortesia: 'de cortesía' };

export const pagoSchema = z.discriminatedUnion('forma', [
  z.object({ forma: z.enum(FORMAS_DE_PAGO), precioVisto: z.number().int().min(0).max(10_000_000) }),
  z.object({ forma: z.literal('cortesia') }),
]);
export type Pago = z.output<typeof pagoSchema>;
export const paqueteSchema = z.object({ typeKey: z.string().min(1).max(40), pago: pagoSchema });
export type PaqueteAVender = z.output<typeof paqueteSchema>;

export const PRECIO_CAMBIO = 'El precio de ese paquete cambió. Revísalo antes de cobrar.';

/** Lo que se lleva, como lo dicen la bitácora y «Lo que ha pasado»: «12 clases»; si no cuenta clases o es la muestra, su nombre. */
export const loQueSeLleva = (p: { name: string; classes: number | null; isTrial?: boolean }) =>
  p.classes !== null && !p.isTrial ? `${p.classes} ${p.classes === 1 ? 'clase' : 'clases'}` : p.name;

/** Vende dentro de una transacción ya abierta (alta con paquete, «Llegó sin reserva»). La alumna se bloquea en `grantPackageTx`. */
export async function venderEnTx(tx: Tx, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date) {
  const actor = puede(e, input.pago.forma === 'cortesia' ? 'paquetes.cortesia' : 'paquetes.vender');
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  if (!type || !type.visible) throw new UserFacingError('Ese paquete ya no se vende.');
  if (input.pago.forma !== 'cortesia' && input.pago.precioVisto !== type.priceCents) throw new UserFacingError(PRECIO_CAMBIO);
  const pkg = await grantPackageTx(tx, actor, { studentId: input.studentId, typeKey: input.typeKey }, now);
  const priceCents = input.pago.forma === 'cortesia' ? 0 : type.priceCents;
  await tx.insert(packageSale).values({ packageId: pkg.id, studentId: input.studentId, priceCents, method: input.pago.forma, soldBy: e.id });
  const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, input.studentId));
  const quien = `${s.name} ${s.lastName}`.trim();
  const que = loQueSeLleva(pkg);
  await logAudit(tx, {
    actorId: e.id, action: 'alumna.vender', entity: 'alumna', entityId: input.studentId,
    summary: input.pago.forma === 'cortesia' ? `Le dio ${que} de cortesía a ${quien}` : `Le vendió ${que} a ${quien} · ${formatMXN(priceCents)} ${FORMA_TEXTO[input.pago.forma]}`,
  });
  return { packageId: pkg.id, name: pkg.name, classes: pkg.classes, priceCents, forma: input.pago.forma };
}

export async function venderPaquete(db: Db, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date) {
  puede(e, input.pago.forma === 'cortesia' ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  return inBookingTx(db, async (tx) => {
    try {
      return await venderEnTx(tx, e, input, now);
    } catch (err) {
      // `lockStudent` le habla a la alumna («No encontramos tu cuenta.»).
      if (err instanceof UserFacingError && err.message === 'No encontramos tu cuenta.') throw new UserFacingError(NO_ALUMNA);
      throw err;
    }
  });
}

/** «Alumna nueva» con «con qué empieza» y «cómo paga» (D-38, 4): todo al último botón, en una transacción. */
export async function darDeAltaConPaquete(db: Db, e: Equipo, input: { datos: DatosAlumna; paquete: PaqueteAVender }, now: Date) {
  puede(e, 'alumnas.alta');
  return inBookingTx(db, async (tx) => {
    const studentId = await crearAlumnaEnTx(tx, e, input.datos);
    const venta = await venderEnTx(tx, e, { studentId, ...input.paquete }, now);
    return { studentId, ...venta };
  });
}
```

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-ventas.test.ts`
Expected: PASS. Si `formatMXN(210000)` no da `$2,100` en el Node de pruebas (ICU), parar y avisar.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/ventas.ts tests/equipo-ventas.test.ts
git commit -m "Panel: vender un paquete con «¿Cómo paga?», cortesía solo con su permiso y alumna nueva con paquete"
```

---

### Tarea 6: Llegó sin reserva (y reservarle a una alumna sin clases)

**Files:**
- Create: `src/lib/equipo/llegada.ts`
- Test: `tests/equipo-llegada.test.ts` (nuevo)

Un solo servicio para los dos caminos que terminan en una reserva con venta o alta: «Llegó sin reserva» (`llegada: true`, clase de hoy hasta que termina) y «ya es alumna y no tiene clases» dentro de «Reservar por una alumna» (`llegada: false`, la ventana de siempre).

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-llegada.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, packageSale, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
const HOY = '2026-11-25';
const YA_EMPEZO = at(HOY, '08:10');
const DOCE = { typeKey: '12', pago: { forma: 'efectivo' as const, precioVisto: 210000 } };
const LUCIA = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' });
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, HOY, '08:00');
});

describe('llegó sin reserva', () => {
  it('nueva: alta, paquete y lugar en una sola vez, con la clase ya empezada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: DOCE, llegada: true }, YA_EMPEZO);
    const [b] = await db.select().from(booking).where(eq(booking.id, r.bookingId));
    expect(b).toMatchObject({ studentId: r.studentId, status: 'reservada', attendance: null });
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect((await db.select().from(auditLog)).map((a) => a.action).sort()).toEqual(['alumna.alta', 'alumna.vender', 'reserva.reservar']);
  });
  it('ya es alumna y le quedan clases: solo el lugar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO);
    expect(r.studentId).toBe(ana);
    expect(r.packageId).toBeDefined();
  });
  it('si el lugar ya no está, no se guarda nada: ni la alumna ni la venta', async () => {
    await fillClass(db, cls, at('2026-11-23', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: DOCE, llegada: true }, YA_EMPEZO)).rejects.toThrow();
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('sin paquete y sin clases: «No le quedan clases para este día.»; ya terminó: «Esta clase ya terminó.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO)).rejects.toThrow('No le quedan clases para este día.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: DOCE, llegada: true }, at(HOY, '09:00'))).rejects.toThrow('Esta clase ya terminó.');
  });
  it('llegada solo en una clase de hoy; sin llegada, la ventana de siempre', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const manana = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: DOCE, llegada: true }, YA_EMPEZO)).rejects.toThrow('Esa clase no es de hoy.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: DOCE, llegada: false }, YA_EMPEZO)).rejects.toThrow('Esta clase ya empezó.');
    const r = await recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: DOCE, llegada: false }, YA_EMPEZO);
    expect(r.bookingId).toBeDefined();
  });
  it('permisos: la coach no; sin «Dar de alta» no hay nueva; una clase que no ve no existe', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(recibirAlumna(db, coach, { classId: cls, alumna: { nueva: LUCIA }, paquete: DOCE, llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const soloReservar = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'paquetes.vender'] });
    await expect(recibirAlumna(db, soloReservar, { classId: cls, alumna: { nueva: LUCIA }, paquete: DOCE, llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const sinVer = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] });
    await expect(recibirAlumna(db, sinVer, { classId: cls, alumna: { nueva: LUCIA }, paquete: DOCE, llegada: true }, YA_EMPEZO)).rejects.toThrow(NO_ENCONTRADA);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-llegada.test.ts`
Expected: FAIL.

- [ ] **Step 3: Exportar lo que hace falta de `reservas.ts`.** En `src/lib/equipo/reservas.ts`, exportar `cuando` y `nombreDe` (hoy privadas) sin cambiarlas: `export const cuando = …`, `export async function nombreDe(…)`.

- [ ] **Step 4: `llegada.ts`**

```ts
// src/lib/equipo/llegada.ts
import type { Db } from '@/db';
import { logAudit } from '@/lib/audit';
import { bookTx } from '@/lib/booking/book';
import { CancelChangedError } from '@/lib/booking/cancel';
import { inBookingTx, lockClass } from '@/lib/booking/core';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';
import { cuando, nombreDe, paraEquipo } from './reservas';
import { venderEnTx, type PaqueteAVender } from './ventas';

export type Recibir = {
  classId: string;
  reformerId?: string;
  alumna: { studentId: string } | { nueva: DatosAlumna };
  paquete?: PaqueteAVender;
  /** «Llegó sin reserva»: clase de hoy, hasta que termina (decisión 3). Sin esto, la ventana de siempre. */
  llegada: boolean;
};

/**
 * «Llegó sin reserva» (D-38, 6) y reservarle a una alumna sin clases: quién es, con qué entra, en qué lugar y cómo paga,
 * guardado todo al final en una transacción (D-38, 7). Orden de candados: la clase primero, luego la alumna (la regla de
 * siempre). Si algo falla (el lugar se tomó, ya terminó), no queda ni la alumna nueva ni la venta.
 */
export async function recibirAlumna(db: Db, e: Equipo, input: Recibir, now: Date) {
  const actor = puede(e, 'reservas.alumnas');
  if ('nueva' in input.alumna) puede(e, 'alumnas.alta');
  else if (!isStudentId(input.alumna.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (input.paquete) puede(e, input.paquete.pago.forma === 'cortesia' ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isUuid(input.classId)) throw new UserFacingError(NO_ENCONTRADA);
  await settleDueOffers(db, input.classId, now);
  try {
    return await inBookingTx(
      db,
      async (tx) => {
        const cls = await lockClass(tx, input.classId);
        if (!acceso(e, cls, now, await getBookingRules(tx)).ver) throw new UserFacingError(NO_ENCONTRADA);
        if (input.llegada && cls.localDate !== studioDate(now)) throw new UserFacingError('Esa clase no es de hoy.');
        const studentId = 'nueva' in input.alumna ? await crearAlumnaEnTx(tx, e, input.alumna.nueva) : input.alumna.studentId;
        const venta = input.paquete ? await venderEnTx(tx, e, { studentId, ...input.paquete }, now) : null;
        const r = await bookTx(tx, actor, { studentId, classId: input.classId, reformerId: input.reformerId }, now, { llegada: input.llegada });
        const como = input.llegada ? 'Recibió sin reserva a' : 'Reservó a';
        await logAudit(tx, { actorId: e.id, action: 'reserva.reservar', entity: 'reserva', entityId: r.bookingId, summary: `${como} ${await nombreDe(tx, studentId)} en la clase del ${cuando(r.cls)}` });
        return { studentId, bookingId: r.bookingId, reformerNumber: r.reformerNumber, packageId: r.packageId, venta };
      },
      { placeTaken: true },
    );
  } catch (err) {
    if (err instanceof UserFacingError && !(err instanceof CancelChangedError)) {
      err.message = err.message === 'No encontramos tu cuenta.' ? NO_ALUMNA : paraEquipo(err.message);
    }
    throw err;
  }
}
```

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-llegada.test.ts tests/equipo-reservas.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/llegada.ts src/lib/equipo/reservas.ts tests/equipo-llegada.test.ts
git commit -m "Panel: llegó sin reserva y reservarle a una alumna sin clases, con alta, venta y lugar en una sola vez"
```

---

### Tarea 7: Devolverle una clase

**Files:**
- Create: `src/lib/equipo/saldo.ts`
- Test: `tests/equipo-saldo.test.ts` (nuevo; las tareas 8 y 9 le suman casos)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-saldo.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, creditMovement, packageAdjustment, studentPackage } from '@/db/schema';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { devolverClase } from '@/lib/equipo/saldo';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { book } from '@/lib/booking/book';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ana: string;
let pkg: string;
let perdida: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  const c = await makeClass(db, studio, '2026-11-25', '08:00');
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: c }, DIO)).bookingId;
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
});

describe('devolverle una clase', () => {
  it('Recepción le regresa la clase que faltó, con su motivo; queda el movimiento, el porqué y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg);
    const r = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(r).toMatchObject({ quedan: antes + 1, vence: '2026-12-23' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'));
    expect(m).toMatchObject({ delta: 1, bookingId: perdida, actorKind: 'equipo', actorId: recepcion.id, note: 'Se enfermó' });
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({ id: r.adjustmentId, kind: 'devolver', reason: 'se_enfermo', classesDelta: 1, expiresBefore: '2026-12-23', expiresAfter: '2026-12-23' });
    expect((await db.select().from(auditLog))[0].summary).toBe('Le regresó a Ana una clase · Se enfermó');
  });
  it('no dos veces; no una que no se perdió; no en el Ilimitado; la coach no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase ya se le devolvió.');
    const c2 = await makeClass(db, studio, '2026-11-27', '08:00');
    const viva = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, NOW)).bookingId;
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: viva, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase no se perdió: no hay nada que devolver.');
    await expect(devolverClase(db, await makeEquipo(db, 'coach'), { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('con el paquete vencido: Recepción no; Gerencia le da días desde hoy', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 7 }, LUEGO)).rejects.toThrow(
      'Su paquete ya venció. Pídele a Gerencia que se la devuelva.',
    );
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro' }, LUEGO)).rejects.toMatchObject({ field: 'dias' });
    const r = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 15 }, LUEGO);
    expect(r.vence).toBe('2027-01-20');
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-20');
  });
  it('con el paquete vigente no se dan días', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, NOW)).rejects.toThrow('Su paquete sigue vigente: no hace falta darle días.');
    expect(await db.select().from(packageAdjustment).where(and(eq(packageAdjustment.studentId, ana)))).toEqual([]);
  });
});
```

(`makeStudent(db, 'Ana')` deja `lastName` vacío: la bitácora dice solo «Ana».)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL.

- [ ] **Step 3: `saldo.ts` (devolver)**

```ts
// src/lib/equipo/saldo.ts
import { and, eq, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, packageAdjustment, studentPackage, type AdjustReason } from '@/db/schema';
import { clasesQuedan } from '@/lib/alumna/saldo';
import { logAudit } from '@/lib/audit';
import { addMovement, inBookingTx, loadPackages, lockStudent } from '@/lib/booking/core';
import { acomodarFila } from '@/lib/booking/fila';
import { addDays, studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { nombreDe } from './reservas';

/*
 * Devolver una clase, ajustar un paquete y deshacer (D-37). Los movimientos de clases van a `credit_movement` (que no se
 * edita ni se borra); el porqué y lo necesario para deshacer, a `package_adjustment`. Con la alumna bloqueada, en una
 * transacción, con su bitácora.
 */

export const MOTIVOS_DEVOLVER = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro'] as const;
export const MOTIVOS_AJUSTAR = ['salud_viaje', 'correccion', 'cortesia', 'otro'] as const;
export const MOTIVO_TEXTO: Record<AdjustReason, string> = {
  se_enfermo: 'Se enfermó', error_nuestro: 'Error nuestro', cortesia: 'Cortesía', otro: 'Otro', salud_viaje: 'Salud o viaje', correccion: 'Corrección',
};
/** Días que se le dan con el paquete vencido (D-37, 3). */
export const DIAS_VENCIDO = [7, 15, 30] as const;

const NO_CLASE = 'No encontramos esa clase.';

/** La alumna bloqueada, con el texto para el equipo. */
async function bloquear(tx: Tx, studentId: string) {
  try {
    await lockStudent(tx, studentId);
  } catch (err) {
    if (err instanceof UserFacingError) throw new UserFacingError(NO_ALUMNA);
    throw err;
  }
}

const resumen = async (tx: Tx, studentId: string, packageId: string, today: string) => {
  const pkgs = await loadPackages(tx, studentId);
  return { quedan: clasesQuedan(pkgs, today), vence: pkgs.find((p) => p.id === packageId)!.expiresOn };
};

/**
 * Le regresa una clase concreta que perdió (faltó o canceló tarde). Con el paquete vencido, pide `dias` (7, 15 o 30, desde
 * hoy) y «Devolver con el paquete vencido»; sin ese permiso, se lo pide a Gerencia. Nunca sale sola: es para un error.
 */
export async function devolverClase(
  db: Db,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: (typeof MOTIVOS_DEVOLVER)[number]; dias?: (typeof DIAS_VENCIDO)[number] },
  now: Date,
) {
  const actor = puede(e, 'clases.devolver');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [b] = await tx.select().from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId)));
    if (!b) throw new UserFacingError(NO_CLASE);
    if (b.status !== 'falta' && b.status !== 'cancelada_tarde') throw new UserFacingError('Esa clase no se perdió: no hay nada que devolver.');
    const [ya] = await tx
      .select({ id: packageAdjustment.id })
      .from(packageAdjustment)
      .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
    if (ya) throw new UserFacingError('Esa clase ya se le devolvió.');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, b.packageId));
    if (pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no hay clase que devolver.');
    const vencido = pkg.expiresOn < today;
    let expiresAfter = pkg.expiresOn;
    if (vencido) {
      if (!e.permissions.has('clases.devolver_vencido')) throw new UserFacingError('Su paquete ya venció. Pídele a Gerencia que se la devuelva.');
      if (!input.dias) throw new UserFacingError('Su paquete ya venció: elige cuántos días darle.', 'dias');
      expiresAfter = addDays(today, input.dias);
      await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
    } else if (input.dias) {
      throw new UserFacingError('Su paquete sigue vigente: no hace falta darle días.', 'dias');
    }
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'devolucion', bookingId: b.id, note: MOTIVO_TEXTO[input.motivo] });
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'devolver', bookingId: b.id, reason: input.motivo, classesDelta: 1,
        expiresBefore: pkg.expiresOn, expiresAfter, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    await acomodarFila(tx, input.studentId, today);
    const dias = vencido ? ` y ${input.dias} días` : '';
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.devolver', entity: 'alumna', entityId: input.studentId,
      summary: `Le regresó a ${await nombreDe(tx, input.studentId)} una clase${dias} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    return { adjustmentId: adj.id, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}
```

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts tests/equipo-saldo.test.ts
git commit -m "Panel: devolverle una clase perdida con su motivo, y con el paquete vencido darle días (solo Gerencia)"
```

---

### Tarea 8: Ajustar clases y vigencia

**Files:**
- Modify: `src/lib/equipo/saldo.ts`, `tests/equipo-saldo.test.ts`

- [ ] **Step 1: Sumar la prueba que falla** (en `tests/equipo-saldo.test.ts`; importar `ajustarPaquete`)

```ts
describe('ajustar lo suyo', () => {
  it('Gerencia le deja 9 clases hasta el 30 dic: un movimiento por la diferencia y el porqué', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg); // 11
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 9, vence: '2026-12-30', motivo: 'correccion' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(9);
    expect(r).toMatchObject({ quedan: 9, vence: '2026-12-30' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'));
    expect(m).toMatchObject({ delta: 9 - antes, note: 'Corrección' });
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({ kind: 'ajustar', reason: 'correccion', classesDelta: 9 - antes, expiresBefore: '2026-12-23', expiresAfter: '2026-12-30', bookingId: null });
    expect((await db.select().from(auditLog))[0].summary).toBe('Ajustó el paquete de Ana: le dejó 9 clases, hasta el 30 dic · Corrección');
  });
  it('solo la fecha: sin movimiento de clases', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-06', motivo: 'salud_viaje' }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'))).toEqual([]);
  });
  it('solo Gerencia; sin cambios; antes de empezar; Ilimitado sin clases; uno en fila no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(ajustarPaquete(db, recepcion, { studentId: ana, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: await balanceOf(db, pkg), motivo: 'otro' }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-01', motivo: 'otro' }, NOW)).rejects.toThrow('No puede vencer antes de empezar.');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: fila, quedan: 1, motivo: 'otro' }, NOW)).rejects.toThrow('Ese paquete todavía espera en fila: ajusta el que está usando.');
    const bea = await makeStudent(db, 'Bea');
    const ili = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: ili, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('Su paquete es ilimitado: no lleva cuenta de clases.');
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('No encontramos ese paquete.');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL (`ajustarPaquete` no existe).

- [ ] **Step 3: `ajustarPaquete`** (en `saldo.ts`; importar `balanceOf` de `@/lib/booking/core` y `dayMonth` de `@/lib/booking/time`)

```ts
/** Lo más que se le puede dejar al ajustar (decisión 10). */
export const QUEDAN_MAX = 200;

/**
 * Solo Gerencia (`saldo.ajustar`): cuántas clases le quedan (`quedan`, el número final, no lo que se suma) y el día en que
 * vence, con su motivo. Un paquete en fila no se ajusta; un Ilimitado solo cambia su vencimiento. Cambiar solo la fecha no
 * escribe movimiento de clases.
 */
export async function ajustarPaquete(
  db: Db,
  e: Equipo,
  input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: (typeof MOTIVOS_AJUSTAR)[number] },
  now: Date,
) {
  const actor = puede(e, 'saldo.ajustar');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.packageId)) throw new UserFacingError('No encontramos ese paquete.');
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [pkg] = await tx.select().from(studentPackage).where(and(eq(studentPackage.id, input.packageId), eq(studentPackage.studentId, input.studentId)));
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    if (pkg.followsId !== null && pkg.startsOn > today) throw new UserFacingError('Ese paquete todavía espera en fila: ajusta el que está usando.');
    if (input.quedan !== undefined && pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no lleva cuenta de clases.', 'quedan');
    const saldo = await balanceOf(tx, pkg.id);
    const delta = input.quedan === undefined ? 0 : input.quedan - saldo;
    const expiresAfter = input.vence ?? pkg.expiresOn;
    if (expiresAfter < pkg.startsOn) throw new UserFacingError('No puede vencer antes de empezar.', 'vence');
    if (delta === 0 && expiresAfter === pkg.expiresOn) throw new UserFacingError('No cambiaste nada.');
    if (delta !== 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta, reason: 'ajuste', note: MOTIVO_TEXTO[input.motivo] });
    if (expiresAfter !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'ajustar', reason: input.motivo, classesDelta: delta,
        expiresBefore: pkg.expiresOn, expiresAfter, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    await acomodarFila(tx, input.studentId, today);
    const partes = [delta !== 0 ? `le dejó ${input.quedan} ${input.quedan === 1 ? 'clase' : 'clases'}` : null, expiresAfter !== pkg.expiresOn ? `hasta el ${dayMonth(expiresAfter)}` : null].filter(Boolean);
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.ajustar', entity: 'alumna', entityId: input.studentId,
      summary: `Ajustó el paquete de ${await nombreDe(tx, input.studentId)}: ${partes.join(', ')} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    return { adjustmentId: adj.id, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}
```

Revisar en `src/lib/booking/time.ts` que `dayMonth('2026-12-30')` da «30 dic»; si da otra forma («30 de dic»), ajustar el texto esperado de la prueba a lo que dé.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts tests/equipo-saldo.test.ts
git commit -m "Panel: ajustar las clases que le quedan y el día en que vence, solo Gerencia y con motivo"
```

---

### Tarea 9: Deshacer devolver y ajustar

**Files:**
- Modify: `src/lib/equipo/saldo.ts`, `tests/equipo-saldo.test.ts`

- [ ] **Step 1: Sumar la prueba que falla** (importar `deshacerCambio`, `DESHACER_MINUTOS`)

```ts
describe('deshacer', () => {
  it('deshace una devolución: el movimiento contrario, la fecha de antes y la marca; se puede volver a devolver', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg);
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, LUEGO);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, at('2027-01-05', '10:05'));
    expect(await balanceOf(db, pkg)).toBe(antes);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2026-12-23');
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, adjustmentId));
    expect(a.undoneBy).toBe(gerencia.id);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'))).toHaveLength(2);
    await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, at('2027-01-05', '10:06'));
  });
  it('no después de 15 minutos, no dos veces, no si ya usó la clase, no sin el permiso del cambio', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const tarde = new Date(NOW.getTime() + (DESHACER_MINUTOS + 1) * 60_000);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, tarde)).rejects.toThrow('Ya pasó mucho tiempo para deshacerlo.');
    const gerencia = await makeEquipo(db, 'duena');
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW)).rejects.toThrow(SIN_PERMISO);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW)).rejects.toThrow('Eso ya se deshizo.');
    // La devolución de arriba: ya usó la clase que se le regresó.
    const c = await makeClass(db, studio, '2026-11-28', '08:00');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 1, motivo: 'correccion' }, NOW);
    await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, NOW)).rejects.toThrow('Su paquete cambió después: ya no se puede deshacer.');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-saldo.test.ts`
Expected: FAIL.

- [ ] **Step 3: `deshacerCambio`** (en `saldo.ts`; importar `desc` de drizzle si hace falta)

```ts
/** Cuánto dura «Deshacer» (decisión 7). */
export const DESHACER_MINUTOS = 15;

/**
 * Deshace una devolución o un ajuste: escribe el movimiento contrario, regresa el vencimiento de antes y lo marca. Pide el
 * mismo permiso que el cambio (devolver con días: también el de paquete vencido). Solo si el paquete sigue como lo dejó: el
 * mismo vencimiento y le alcanzan las clases para regresarlas; y solo si es el último cambio del equipo a ese paquete.
 */
export async function deshacerCambio(db: Db, e: Equipo, input: { studentId: string; adjustmentId: string }, now: Date) {
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.adjustmentId)) throw new UserFacingError('No encontramos ese cambio.');
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [a] = await tx.select().from(packageAdjustment).where(and(eq(packageAdjustment.id, input.adjustmentId), eq(packageAdjustment.studentId, input.studentId)));
    if (!a) throw new UserFacingError('No encontramos ese cambio.');
    const actor = puede(e, a.kind === 'ajustar' ? 'saldo.ajustar' : 'clases.devolver');
    if (a.kind === 'devolver' && a.expiresAfter !== a.expiresBefore) puede(e, 'clases.devolver_vencido');
    if (a.undoneAt) throw new UserFacingError('Eso ya se deshizo.');
    if (now.getTime() - a.createdAt.getTime() > DESHACER_MINUTOS * 60_000) throw new UserFacingError('Ya pasó mucho tiempo para deshacerlo.');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, a.packageId));
    const [ultimo] = await tx
      .select({ id: packageAdjustment.id })
      .from(packageAdjustment)
      .where(and(eq(packageAdjustment.packageId, a.packageId), isNull(packageAdjustment.undoneAt)))
      .orderBy(desc(packageAdjustment.createdAt))
      .limit(1);
    const saldo = await balanceOf(tx, pkg.id);
    if (pkg.expiresOn !== a.expiresAfter || ultimo?.id !== a.id || (pkg.classes !== null && saldo - a.classesDelta < 0)) {
      throw new UserFacingError('Su paquete cambió después: ya no se puede deshacer.');
    }
    if (a.classesDelta !== 0) {
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -a.classesDelta, reason: a.kind === 'devolver' ? 'devolucion' : 'ajuste', bookingId: a.bookingId ?? undefined, note: 'Se deshizo' });
    }
    if (a.expiresBefore !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: a.expiresBefore }).where(eq(studentPackage.id, pkg.id));
    await tx.update(packageAdjustment).set({ undoneAt: now, undoneBy: e.id }).where(eq(packageAdjustment.id, a.id));
    await acomodarFila(tx, input.studentId, today);
    const que = a.kind === 'devolver' ? 'la clase que le regresó' : 'el ajuste del paquete';
    await logAudit(tx, { actorId: e.id, action: 'alumna.deshacer', entity: 'alumna', entityId: input.studentId, summary: `Deshizo ${que} a ${await nombreDe(tx, input.studentId)}` });
    return resumen(tx, input.studentId, pkg.id, today);
  });
}
```

Nota: `createdAt` de `package_adjustment` se escribe con el `now` del servicio (no `defaultNow`), así la ventana de 15 minutos se mide con el mismo reloj que las pruebas. En la segunda prueba, «ya usó la clase» se detecta por «no es el último cambio» (hubo un ajuste después) o por el saldo; las dos dan el mismo texto. Si la prueba no llega a ese texto por el orden de los pasos, ajustar el caso para que la devolución sea lo último y el saldo quede en 0 con una reserva.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-saldo.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/saldo.ts tests/equipo-saldo.test.ts
git commit -m "Panel: deshacer una devolución o un ajuste dentro de 15 minutos, si nada cambió después"
```

---

### Tarea 10: La nota del equipo por alumna, y en la lista de la clase

**Files:**
- Create: `src/lib/equipo/nota-alumna.ts`
- Modify: `src/lib/equipo/dia.ts`
- Test: `tests/equipo-nota-alumna.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-nota-alumna.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, studentNote } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { NOTA_ALUMNA_MAX, guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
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
});

describe('la nota de una alumna', () => {
  it('Recepción la escribe; la coach la ve en su clase; la bitácora no lleva el texto', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '  Prefiere el reformer 3  ' }, NOW);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, coach, cls, NOW);
    const r = c.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!;
    expect(r.notaAlumna).toBe('Prefiere el reformer 3');
    const [d] = await diaParaEquipo(db, coach, '2026-11-25', NOW);
    expect(d.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.notaAlumna).toBe('Prefiere el reformer 3');
    const [a] = await db.select().from(auditLog);
    expect(a.summary).not.toContain('reformer 3');
  });
  it('vacía la borra; muy larga no; la coach no la escribe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'hola' }, NOW);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '   ' }, NOW);
    expect(await db.select().from(studentNote)).toEqual([]);
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'x'.repeat(NOTA_ALUMNA_MAX + 1) }, NOW)).rejects.toThrow(`Usa hasta ${NOTA_ALUMNA_MAX} letras.`);
    await expect(guardarNotaAlumna(db, await makeEquipo(db, 'coach'), { studentId: llena[0].studentId, text: 'x' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('lo que lee la app de la alumna no la trae', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'NOTA-SECRETA' }, NOW);
    expect(JSON.stringify(await loadAlumna(db, llena[0].studentId))).not.toContain('NOTA-SECRETA');
  });
});
```

Revisar la firma de `loadAlumna` (`grep -n "export async function loadAlumna" src/lib/alumna/student.ts`) y llamarla como pida.

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-nota-alumna.test.ts`
Expected: FAIL.

- [ ] **Step 3: `nota-alumna.ts`**

```ts
// src/lib/equipo/nota-alumna.ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNote } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';

/** Lo más largo de la nota de una alumna: dos renglones de la ficha (decisión 12). */
export const NOTA_ALUMNA_MAX = 280;

/**
 * La nota del equipo sobre una alumna (D-36, 4): la escriben quienes tienen «Escribir la nota de una alumna» (Gerencia y
 * Recepción). Una sola: quien guarda al último la reemplaza; vacía, se borra. La bitácora dice que cambió, nunca el texto.
 */
export async function guardarNotaAlumna(db: Db, e: Equipo, input: { studentId: string; text: string }, now: Date) {
  puede(e, 'alumnas.nota');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const text = input.text.trim();
  if ([...text].length > NOTA_ALUMNA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_ALUMNA_MAX} letras.`, 'text');
  return db.transaction(async (tx) => {
    const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, input.studentId)).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    if (text) {
      await tx
        .insert(studentNote)
        .values({ studentId: input.studentId, text, updatedAt: now, updatedBy: e.id })
        .onConflictDoUpdate({ target: studentNote.studentId, set: { text, updatedAt: now, updatedBy: e.id } });
    } else {
      await tx.delete(studentNote).where(eq(studentNote.studentId, input.studentId));
    }
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.nota', entity: 'alumna', entityId: input.studentId,
      summary: `${text ? 'Cambió' : 'Borró'} la nota de ${`${s.name} ${s.lastName}`.trim()}`,
    });
    return { text: text || null };
  });
}
```

- [ ] **Step 4: En la lista de la clase.** En `src/lib/equipo/dia.ts`:
  - En `ReservaEquipo`, sumar `/** La nota del equipo sobre ella (D-36, 4): la ve quien ve la clase. */ notaAlumna: string | null;`.
  - En `armar`, después de leer las reservas (`reservas`), leer las notas de esas alumnas:

```ts
  const ids = [...new Set(reservas.map((r) => r.s.id))];
  const notas = new Map(
    ids.length > 0
      ? (await db.select({ id: studentNote.studentId, text: studentNote.text }).from(studentNote).where(inArray(studentNote.studentId, ids))).map((n) => [n.id, n.text])
      : [],
  );
```

  (si ya hay una variable `ids` con otro sentido en `armar`, llamarla `alumnasIds`), y en el objeto `reserva` sumar `notaAlumna: notas.get(r.s.id) ?? null,`. Importar `studentNote`.

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-nota-alumna.test.ts tests/equipo-dia.test.ts tests/equipo-acciones.test.ts`
Expected: PASS (si alguna prueba de antes compara la reserva entera con `toEqual`, sumarle `notaAlumna: null`).

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/nota-alumna.ts src/lib/equipo/dia.ts tests/equipo-nota-alumna.test.ts tests/equipo-dia.test.ts tests/equipo-acciones.test.ts
git commit -m "Panel: la nota del equipo por alumna, a la vista en la lista de su clase y nunca en su app"
```

---

### Tarea 11: Alumnas, la lista

**Files:**
- Modify: `src/lib/booking/core.ts`, `src/lib/equipo/reservas.ts`
- Create: `src/lib/equipo/senas.ts`, `src/lib/equipo/alumnas.ts`
- Test: `tests/equipo-senas.test.ts`, `tests/equipo-alumnas.test.ts` (nuevos)

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// tests/equipo-senas.test.ts
import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { filtrosDe, senaDe } from '@/lib/equipo/senas';

const HOY = '2026-12-07';
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o });

describe('la seña de una alumna', () => {
  it('sin paquete o sin clases: «Sin clases», aunque sea nueva', () => {
    expect(senaDe([], HOY, HOY)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ balance: 0 })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ expiresOn: '2026-12-06' })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
  });
  it('vence hoy, en 5 días; con otro detrás cuenta el último', () => {
    expect(senaDe([p({ expiresOn: HOY })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 0 });
    expect(senaDe([p({ expiresOn: '2026-12-12' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 5 });
    expect(senaDe([p({ expiresOn: '2026-12-13' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ classes: null, balance: 0, expiresOn: '2026-12-08' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('en pausa; nueva (30 días); la más urgente gana', () => {
    expect(senaDe([p({ pauses: [{ from: '2026-12-01', to: '2026-12-15' }], expiresOn: '2027-01-10' })], HOY, '2026-01-01')).toEqual({ tipo: 'en_pausa' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-07')).toEqual({ tipo: 'nueva' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-06')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-08', pauses: [{ from: '2026-12-01', to: '2026-12-15' }] })], HOY, HOY)).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('filtros: una alumna puede estar en varios', () => {
    expect(filtrosDe([p({ expiresOn: '2026-12-08' })], HOY, HOY)).toEqual(['vencen_pronto', 'nuevas']);
  });
});
```

```ts
// tests/equipo-alumnas.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { buscarAlumnas } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
let ana: string;
let bea: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 214 5530', createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, ana));
  await db.update(student).set({ createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, bea));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const c = await makeClass(db, studio, '2026-11-25', '08:00');
  await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
});

describe('Alumnas, la lista', () => {
  it('cada renglón: quedan, de, vence y su próxima clase; la seña; las cuentas por filtro', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW);
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 1, vencen_pronto: 0, en_pausa: 0, nuevas: 0 });
    const a = r.alumnas.find((x) => x.id === ana)!;
    expect(a).toMatchObject({ name: 'Ana', lastName: 'Pérez', phone: '+52 998 214 5530', quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(a.proxima).toMatchObject({ localDate: '2026-11-25', time: '08:00' });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 0, sena: { tipo: 'sin_clases' }, proxima: null });
    expect((await listaAlumnas(db, recepcion, { filtro: 'sin_clases', q: '' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
  });
  it('busca por nombre sin acentos o por teléfono; una dada de baja no sale; la coach no entra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'PEREZ' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '214 55' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW)).cuentas.todas).toBe(1);
    await expect(listaAlumnas(db, await makeEquipo(db, 'coach'), { filtro: 'todas', q: '' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('«Reservar por una alumna» también la encuentra por teléfono', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, '9982145')).map((x) => x.id)).toEqual([ana]);
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `P test tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts`
Expected: FAIL.

- [ ] **Step 3: `loadPackagesMany`.** En `src/lib/booking/core.ts`, reemplazar `loadPackages` por una versión para varias alumnas y dejar `loadPackages` encima (mismo resultado):

```ts
/** Los paquetes de varias alumnas a la vez (la lista del panel), con su saldo y sus pausas aceptadas. Tres consultas. */
export async function loadPackagesMany(db: DbOrTx, studentIds: string[]): Promise<Map<string, PackageView[]>> {
  const out = new Map<string, PackageView[]>(studentIds.map((id) => [id, []]));
  if (studentIds.length === 0) return out;
  const pkgs = await db
    .select({
      studentId: studentPackage.studentId,
      id: studentPackage.id,
      classes: studentPackage.classes,
      startsOn: studentPackage.startsOn,
      expiresOn: studentPackage.expiresOn,
      followsId: studentPackage.followsId,
      validityDays: studentPackage.validityDays,
      createdAt: studentPackage.createdAt,
    })
    .from(studentPackage)
    .where(inArray(studentPackage.studentId, studentIds));
  if (pkgs.length === 0) return out;
  const sums = await db
    .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(inArray(creditMovement.studentId, studentIds))
    .groupBy(creditMovement.packageId);
  const pauses = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.studentId, studentIds), eq(freezeRequest.status, 'aceptada')));
  const balance = new Map(sums.map((s) => [s.packageId, s.total]));
  for (const { studentId, createdAt, ...p } of pkgs) {
    out.get(studentId)!.push({
      ...p,
      grantedAt: createdAt.getTime(),
      balance: balance.get(p.id) ?? 0,
      pauses: pauses.filter((x) => x.packageId === p.id).map(({ from, to }) => ({ from, to })),
    });
  }
  return out;
}

/** Los paquetes de la alumna con su saldo (la suma de sus movimientos) y sus pausas aceptadas. */
export async function loadPackages(db: DbOrTx, studentId: string): Promise<PackageView[]> {
  return (await loadPackagesMany(db, [studentId])).get(studentId)!;
}
```

Importar `inArray` si falta. Correr `P test tests/booking*.test.ts` antes de seguir: deben pasar igual (el orden de los paquetes no cambia: el mismo `select` sin `orderBy`).

- [ ] **Step 4: `senas.ts`**

```ts
// src/lib/equipo/senas.ts
import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import { addDays, daysBetween } from '@/lib/booking/time';

/*
 * La seña de una alumna en la lista y en su ficha (D-36, 1; decisión 11): una sola, la que más urge, y los filtros de
 * arriba. Funciones puras: `hoy` y `altaDia` son días de Cancún ('YYYY-MM-DD').
 */

export const FILTROS = ['todas', 'sin_clases', 'vencen_pronto', 'en_pausa', 'nuevas'] as const;
export type Filtro = (typeof FILTROS)[number];
export type Sena = { tipo: 'sin_clases' } | { tipo: 'vence'; dias: number } | { tipo: 'en_pausa' } | { tipo: 'nueva' };

/** «Vencen pronto»: lo último que tiene vigente vence en estos días o menos. */
export const VENCE_PRONTO_DIAS = 5;
/** «Nuevas»: dadas de alta en estos días o menos. */
export const NUEVA_DIAS = 30;

/** El último día en que todavía tiene algo que tomar: el vencimiento más lejano de lo que le sirve (con clases o Ilimitado). */
export function ultimoDia(pkgs: PackageView[], hoy: string): string | null {
  const sirven = pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0));
  return sirven.length === 0 ? null : sirven.map((p) => p.expiresOn).sort().at(-1)!;
}

const sinClases = (pkgs: PackageView[], hoy: string) => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'nunca' || s.kind === 'terminado';
};
const enPausa = (pkgs: PackageView[], hoy: string) => pkgs.some((p) => p.pauses.some((x) => x.from <= hoy && hoy <= x.to));
const esNueva = (altaDia: string, hoy: string) => altaDia >= addDays(hoy, -NUEVA_DIAS);

export function senaDe(pkgs: PackageView[], hoy: string, altaDia: string): Sena | null {
  if (sinClases(pkgs, hoy)) return { tipo: 'sin_clases' };
  const ultimo = ultimoDia(pkgs, hoy);
  if (ultimo) {
    const dias = daysBetween(hoy, ultimo);
    if (dias <= VENCE_PRONTO_DIAS) return { tipo: 'vence', dias };
  }
  if (enPausa(pkgs, hoy)) return { tipo: 'en_pausa' };
  if (esNueva(altaDia, hoy)) return { tipo: 'nueva' };
  return null;
}

/** En qué filtros cae (además de «todas»). */
export function filtrosDe(pkgs: PackageView[], hoy: string, altaDia: string): Exclude<Filtro, 'todas'>[] {
  const out: Exclude<Filtro, 'todas'>[] = [];
  const sin = sinClases(pkgs, hoy);
  if (sin) out.push('sin_clases');
  const ultimo = ultimoDia(pkgs, hoy);
  if (!sin && ultimo && daysBetween(hoy, ultimo) <= VENCE_PRONTO_DIAS) out.push('vencen_pronto');
  if (enPausa(pkgs, hoy)) out.push('en_pausa');
  if (esNueva(altaDia, hoy)) out.push('nuevas');
  return out;
}
```

Revisar que `daysBetween(from, to)` da `to - from` en días (`sed -n 55,60p src/lib/booking/time.ts`); si es al revés, invertir los argumentos.

- [ ] **Step 5: Búsqueda por teléfono.** En `src/lib/equipo/reservas.ts`, exportar `plano` y `planoJs` (`export const`), y en `buscarAlumnas` cambiar el `where` para que también busque por los dígitos del teléfono cuando el texto trae 3 o más:

```ts
  const digitos = q.replace(/\D/g, '');
  const porTexto = sql`${plano(sql`${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}`)} like ${like}`;
  const porTelefono = digitos.length >= 3 ? sql`regexp_replace(coalesce(${student.phone}, ''), '\\D', '', 'g') like ${`%${digitos}%`}` : null;
  // …
    .where(and(eq(student.active, true), porTelefono ? or(porTexto, porTelefono) : porTexto))
```

(importar `or`). La regla de «al menos 2 letras» se queda para el texto.

- [ ] **Step 6: `alumnas.ts`**

```ts
// src/lib/equipo/alumnas.ts
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student } from '@/db/schema';
import { saldoResumen } from '@/lib/alumna/saldo';
import { loadPackagesMany } from '@/lib/booking/core';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { planoJs } from './reservas';
import { filtrosDe, senaDe, ultimoDia, type Filtro, type Sena } from './senas';

export type RenglonAlumna = {
  id: string;
  name: string;
  lastName: string;
  phone: string | null;
  sena: Sena | null;
  /** Cuántas le quedan hoy, o 'ilimitado'. */
  quedan: number | 'ilimitado';
  /** De cuántas era su paquete (para la barra), si es uno solo de clases. */
  de: number | null;
  /** Hasta cuándo tiene algo que tomar. */
  vence: string | null;
  proxima: { classId: string; localDate: string; time: string } | null;
};

/**
 * Alumnas (D-36, 1): las activas, con buscador (nombre, apellido o correo sin acentos; o los dígitos del teléfono) y un
 * filtro; trae la cuenta de cada filtro con la búsqueda aplicada. Lee todas a la vez (cuatro consultas): el estudio tiene
 * cientos, no miles. Solo con «Ver las alumnas». Nada de salud ni la nota.
 */
export async function listaAlumnas(db: DbOrTx, e: Equipo, input: { filtro: Filtro; q: string }, now: Date) {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const todas = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone, createdAt: student.createdAt })
    .from(student)
    .where(eq(student.active, true))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id));
  const t = planoJs(input.q.trim());
  const digitos = input.q.replace(/\D/g, '');
  const halladas = t.length < 2 && digitos.length < 3
    ? todas
    : todas.filter((s) => (t.length >= 2 && planoJs(`${s.name} ${s.lastName} ${s.email}`).includes(t)) || (digitos.length >= 3 && (s.phone ?? '').replace(/\D/g, '').includes(digitos)));
  const ids = halladas.map((s) => s.id);
  const paquetes = await loadPackagesMany(db, ids);
  const proximas = ids.length === 0 ? [] : await db
    .selectDistinctOn([booking.studentId], { studentId: booking.studentId, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(inArray(booking.studentId, ids), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(booking.studentId, asc(classSession.startsAt));
  const proxima = new Map(proximas.map((p) => [p.studentId, { classId: p.classId, localDate: p.localDate, time: studioTime(p.startsAt) }]));
  const cuentas: Record<Filtro, number> = { todas: 0, sin_clases: 0, vencen_pronto: 0, en_pausa: 0, nuevas: 0 };
  const alumnas: RenglonAlumna[] = [];
  for (const s of halladas) {
    const pkgs = paquetes.get(s.id)!;
    const alta = studioDate(s.createdAt);
    const en = filtrosDe(pkgs, hoy, alta);
    cuentas.todas++;
    for (const f of en) cuentas[f]++;
    if (input.filtro !== 'todas' && !en.includes(input.filtro)) continue;
    const saldo = saldoResumen(pkgs, hoy);
    alumnas.push({
      id: s.id, name: s.name, lastName: s.lastName, phone: s.phone,
      sena: senaDe(pkgs, hoy, alta),
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(pkgs, hoy),
      proxima: proxima.get(s.id) ?? null,
    });
  }
  return { cuentas, alumnas };
}
```

Si `selectDistinctOn` no está en esta versión de Drizzle (`grep -rn "selectDistinctOn" node_modules/drizzle-orm/pg-core/db.d.ts`), traer todas las reservas en pie futuras ordenadas y quedarse con la primera de cada alumna en JS.

- [ ] **Step 7: Correr las pruebas**

Run: `P test tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts tests/equipo-reservas.test.ts tests/booking*.test.ts`
Expected: PASS.

- [ ] **Step 8: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/booking/core.ts src/lib/equipo/senas.ts src/lib/equipo/alumnas.ts src/lib/equipo/reservas.ts tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts
git commit -m "Panel: Alumnas, la lista con buscador por nombre o teléfono, filtros con su cuenta y una seña por alumna"
```

---

### Tarea 12: La ficha de una alumna

**Files:**
- Modify: `src/lib/equipo/dia.ts` (exportar `saludDe`)
- Create: `src/lib/equipo/ficha.ts`
- Test: `tests/equipo-ficha.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-ficha.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, student, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ana: string;
let tomada: string;
let perdida: string;
let reservada: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  const [c1, c2, c3] = [await makeClass(db, studio, '2026-11-24', '08:00'), await makeClass(db, studio, '2026-11-25', '08:00'), await makeClass(db, studio, '2026-11-28', '08:00')];
  tomada = (await book(db, SISTEMA, { studentId: ana, classId: c1 }, DIO)).bookingId;
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, DIO)).bookingId;
  reservada = (await book(db, SISTEMA, { studentId: ana, classId: c3 }, DIO)).bookingId;
  await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, tomada));
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
  await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1' });
});

describe('la ficha', () => {
  it('su paquete en círculos: tomada, perdida (se toca para devolver), reservada y las que le quedan', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.paquete).toMatchObject({ name: '12 clases', classes: 12, quedan: 9, vencido: false });
    expect(f.paquete!.circulos.map((c) => c.estado)).toEqual(['tomada', 'perdida', 'reservada', ...Array(9).fill('queda')]);
    expect(f.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida });
    expect(f.clases.proximas.map((c) => c.bookingId)).toEqual([reservada]);
    expect(f.clases.pasadas.map((c) => [c.bookingId, c.puedeDevolver])).toEqual([[perdida, true], [tomada, false]]);
    expect(f.clases.proximas[0].puedeCambiar).toBe(true);
  });
  it('Recepción: puede vender, devolver y la nota; no ajustar ni cortesía; sin salud', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.puede).toEqual({ reservar: true, vender: true, cortesia: false, ajustar: false, devolver: true, devolverVencido: false, nota: true, datos: true });
    expect(f.salud).toBeNull();
    expect(f.paquetesParaVender.map((p) => [p.key, p.yaLaTomo])).toEqual([['muestra', false], ['12', false], ['3', false], ['ilimitado', false]]);
  });
  it('Gerencia ve lo de salud y a quién llamar; la nota con quién la escribió', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await guardarNotaAlumna(db, gerencia, { studentId: ana, text: 'Hombro' }, NOW);
    const f = await fichaAlumna(db, gerencia, ana, NOW);
    expect(f.salud).toMatchObject({ lesion: 'Rodilla', emergencia: { nombre: 'Luis' } });
    expect(f.nota).toMatchObject({ texto: 'Hombro', por: gerencia.name });
  });
  it('la coach no entra; una dada de baja o que no existe: «No encontramos a esa alumna.»', async () => {
    await expect(fichaAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow(SIN_PERMISO);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
```

(Si `fillClass`/`book` con `DIO` no deja reservar la clase del 28 porque aún no abre, mover `DIO` o sus fechas para que las tres queden dentro de `abreDias`.)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-ficha.test.ts`
Expected: FAIL.

- [ ] **Step 3: Exportar `saludDe`** en `src/lib/equipo/dia.ts` (`export async function saludDe`), sin cambiarla.

- [ ] **Step 4: `ficha.ts`**

```ts
// src/lib/equipo/ficha.ts
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageAdjustment, packageType, student, studentNote, studentPackage, teamMember, user } from '@/db/schema';
import { saldoResumen, type Saldo } from '@/lib/alumna/saldo';
import { shownName } from '@/lib/audit';
import { loadPackages } from '@/lib/booking/core';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, termino, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { saludDe, type SaludParaEquipo } from './dia';
import { senaDe, type Sena } from './senas';

export type Circulo = { estado: 'tomada' | 'reservada' | 'perdida'; bookingId: string } | { estado: 'queda' };
export type ClaseFicha = {
  bookingId: string; classId: string; localDate: string; time: string; coach: string;
  status: 'reservada' | 'tomada' | 'falta' | 'cancelada_tarde'; devuelta: boolean; puedeDevolver: boolean; puedeCambiar: boolean;
};
export type Ficha = {
  alumna: { id: string; name: string; lastName: string; email: string; phone: string | null; birthDate: string | null; memberSince: string | null; image: string | null };
  sena: Sena | null;
  saldo: Saldo;
  /** El paquete que usa (o el último, si ya no tiene vigente: para devolver con el paquete vencido). Ilimitado: sin círculos. */
  paquete: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string; vencido: boolean; quedan: number; circulos: Circulo[] } | null;
  enFila: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string }[];
  clases: { proximas: ClaseFicha[]; pasadas: ClaseFicha[] };
  /** Solo con «Ver lo de salud en todas las clases» (`salud.ver_todas`); si no, null. */
  salud: SaludParaEquipo | null;
  nota: { texto: string; at: Date; por: string | null } | null;
  puede: { reservar: boolean; vender: boolean; cortesia: boolean; ajustar: boolean; devolver: boolean; devolverVencido: boolean; nota: boolean; datos: boolean };
  /** Lo que se le puede vender (vacío sin «Vender» ni «Cortesía»). La muestra sale apagada si ya la tomó. */
  paquetesParaVender: { key: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; recommended: boolean; yaLaTomo: boolean }[];
};

/** Cuántas clases pasadas trae «Sus clases» (las demás, en «Lo que ha pasado»). */
export const PASADAS_MAX = 20;

/** La ficha de una alumna activa (D-36, 2), con «Ver las alumnas». La salud, con `salud.ver_todas`; la nota, si hay. */
export async function fichaAlumna(db: DbOrTx, e: Equipo, studentId: string, now: Date): Promise<Ficha> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const hoy = studioDate(now);
  const has = (k: Parameters<Equipo['permissions']['has']>[0]) => e.permissions.has(k);
  const pkgs = await loadPackages(db, studentId);
  const nombres = new Map((await db.select({ id: studentPackage.id, name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).map((p) => [p.id, p.name]));
  // El que usa: el vigente con algo que tomar que vence primero y ya empezó; si no hay, el último que empezó.
  const empezados = pkgs.filter((p) => p.startsOn <= hoy);
  const enUso =
    empezados.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))[0] ??
    empezados.sort((a, b) => (b.grantedAt ?? 0) - (a.grantedAt ?? 0))[0] ??
    null;

  const reservas = await db
    .select({ b: booking, c: classSession, coach: teamMember.name })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada', 'falta', 'cancelada_tarde'])))
    .orderBy(asc(classSession.startsAt));
  const devueltas = new Set(
    (await db.select({ id: packageAdjustment.bookingId }).from(packageAdjustment).where(and(eq(packageAdjustment.studentId, studentId), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt))))
      .map((x) => x.id),
  );
  const perdida = (st: string) => st === 'falta' || st === 'cancelada_tarde';
  const aClase = (r: (typeof reservas)[number]): ClaseFicha => {
    const pkg = pkgs.find((p) => p.id === r.b.packageId);
    const devuelta = devueltas.has(r.b.id);
    return {
      bookingId: r.b.id, classId: r.c.id, localDate: r.c.localDate, time: studioTime(r.c.startsAt), coach: r.coach,
      status: r.b.status as ClaseFicha['status'], devuelta,
      puedeDevolver: has('clases.devolver') && perdida(r.b.status) && !devuelta && pkg?.classes !== null,
      puedeCambiar: has('reservas.alumnas') && r.b.status === 'reservada' && r.c.status === 'programada' && now.getTime() < r.c.startsAt.getTime(),
    };
  };
  const proximas = reservas.filter((r) => r.b.status === 'reservada' && !termino(r.c, now)).map(aClase);
  const pasadas = reservas.filter((r) => !(r.b.status === 'reservada' && !termino(r.c, now))).reverse().slice(0, PASADAS_MAX).map(aClase);

  let paquete: Ficha['paquete'] = null;
  if (enUso) {
    const suyas = reservas.filter((r) => r.b.packageId === enUso.id);
    const circulos: Circulo[] =
      enUso.classes === null
        ? []
        : [
            ...suyas.filter((r) => r.b.status === 'tomada' || (perdida(r.b.status) && !devueltas.has(r.b.id)) || r.b.status === 'reservada')
              .map((r): Circulo => ({ estado: r.b.status === 'tomada' ? 'tomada' : r.b.status === 'reservada' ? 'reservada' : 'perdida', bookingId: r.b.id })),
            ...Array.from({ length: Math.max(enUso.balance, 0) }, (): Circulo => ({ estado: 'queda' })),
          ];
    paquete = {
      id: enUso.id, name: nombres.get(enUso.id)!, classes: enUso.classes, startsOn: enUso.startsOn, expiresOn: enUso.expiresOn,
      vencido: enUso.expiresOn < hoy, quedan: Math.max(enUso.balance, 0), circulos,
    };
  }
  const enFila = pkgs.filter((p) => p.startsOn > hoy).sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((p) => ({ id: p.id, name: nombres.get(p.id)!, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn }));

  const [nota] = await db
    .select({ texto: studentNote.text, at: studentNote.updatedAt, por: shownName })
    .from(studentNote)
    .leftJoin(user, eq(user.id, studentNote.updatedBy))
    .where(eq(studentNote.studentId, studentId));
  const salud = has('salud.ver_todas') ? ((await saludDe(db, [studentId])).get(studentId) ?? null) : null;

  const vende = has('paquetes.vender') || has('paquetes.cortesia');
  const tipos = vende ? await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder)) : [];
  const tomoMuestra = tipos.some((t) => t.isTrial) && (await db.select({ id: studentPackage.id }).from(studentPackage).innerJoin(packageType, eq(packageType.id, studentPackage.typeId)).where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true))).limit(1)).length > 0;

  return {
    alumna: { id: s.id, name: s.name, lastName: s.lastName, email: s.email, phone: s.phone, birthDate: s.birthDate, memberSince: s.memberSince, image: s.image },
    sena: senaDe(pkgs, hoy, studioDate(s.createdAt)),
    saldo: saldoResumen(pkgs, hoy),
    paquete,
    enFila,
    clases: { proximas, pasadas },
    salud,
    nota: nota ? { texto: nota.texto, at: nota.at, por: nota.por } : null,
    puede: {
      reservar: has('reservas.alumnas'), vender: has('paquetes.vender'), cortesia: has('paquetes.cortesia'), ajustar: has('saldo.ajustar'),
      devolver: has('clases.devolver'), devolverVencido: has('clases.devolver_vencido'), nota: has('alumnas.nota'), datos: has('alumnas.datos'),
    },
    paquetesParaVender: tipos.map((t) => ({
      key: t.key, name: t.name, classes: t.classes, validityDays: t.validityDays, priceCents: t.priceCents, isTrial: t.isTrial, recommended: t.recommended,
      yaLaTomo: t.isTrial && tomoMuestra,
    })),
  };
}
```

`saludDe(db, ids)` es la lectura que ya respeta el permiso de la alumna (lesión y embarazo solo con su permiso; el contacto de emergencia sí). Si su firma pide otra cosa (revisarla en `dia.ts:164`), llamarla como pida. **`desc` no se usa: quitarlo si lint lo marca.**

- [ ] **Step 5: Correr las pruebas**

Run: `P test tests/equipo-ficha.test.ts tests/equipo-dia.test.ts`
Expected: PASS.

- [ ] **Step 6: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/ficha.ts src/lib/equipo/dia.ts tests/equipo-ficha.test.ts
git commit -m "Panel: la ficha de una alumna con su paquete en círculos, sus clases, sus datos, la nota y lo que puede hacer quien la ve"
```

---

### Tarea 13: Lo que ha pasado

**Files:**
- Create: `src/lib/equipo/historial.ts`
- Test: `tests/equipo-historial.test.ts` (nuevo)

- [ ] **Step 1: Escribir la prueba que falla**

```ts
// tests/equipo-historial.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { historialAlumna } from '@/lib/equipo/historial';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { comoEquipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { cuando } from '@/lib/equipo/reservas';
import { addDays, studioDate, studioInstant } from '@/lib/booking/time';

let db: Db;
let studio: Studio;
let ana: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

describe('lo que ha pasado', () => {
  it('cada cosa con quién la hizo, del más nuevo al más viejo', async () => {
    // Reloj real: los movimientos se fechan con la hora de la base y los cambios del equipo con el `now` del servicio.
    const ahora = () => new Date();
    const dia = (n: number) => addDays(studioDate(new Date()), n);
    const m = await makeMember(db, { name: 'Ximena', role: 'recepcion', permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion] });
    const ximena = await comoEquipo(db, { ...m, role: 'recepcion' });
    await venderPaquete(db, ximena, { studentId: ana, typeKey: '12', pago: { forma: 'efectivo', precioVisto: 210000 } }, ahora());
    const c1 = await makeClass(db, studio, dia(2), '08:00');
    const c2 = await makeClass(db, studio, dia(3), '08:00');
    const b1 = (await book(db, alumna(ana), { studentId: ana, classId: c1 }, ahora())).bookingId;
    await reservarPorAlumna(db, ximena, { studentId: ana, classId: c2 }, ahora());
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b1));
    const d = await devolverClase(db, ximena, { studentId: ana, bookingId: b1, motivo: 'se_enfermo' }, ahora());
    await deshacerCambio(db, ximena, { studentId: ana, adjustmentId: d.adjustmentId }, ahora());
    const h = await historialAlumna(db, ximena, ana, ahora());
    const etiqueta = (n: number) => cuando({ localDate: dia(n), startsAt: studioInstant(dia(n), '08:00') });
    expect(h.map((r) => r.texto)).toEqual([
      'Ximena deshizo: le regresó una clase',
      'Ximena le regresó una clase · Se enfermó',
      `Ximena le reservó la clase del ${etiqueta(3)}`,
      `Reservó la clase del ${etiqueta(2)}`,
      'Ximena le vendió 12 clases · $2,100 en efectivo',
    ]);
  });
  it('lo que hizo Soporte sale como «El estudio»; sin «Ver las alumnas» no se lee', async () => {
    const soporte = await comoEquipo(db, { ...(await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: [...DEFAULT_ROLE_TEMPLATES.duena] })), role: 'duena' });
    await venderPaquete(db, soporte, { studentId: ana, typeKey: '3', pago: { forma: 'tarjeta', precioVisto: 60000 } }, NOW);
    expect((await historialAlumna(db, soporte, ana, NOW))[0].texto).toBe('El estudio le vendió 3 clases · $600 con tarjeta');
    await expect(historialAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow();
  });
});
```

(`makeMember` acepta `name` y `support`: revisarlo en `tests/helpers/db.ts`. Si dos renglones caen en el mismo milisegundo y el orden sale al revés, desempatar en `historialAlumna` por el orden en que se armó `out`.)

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-historial.test.ts`
Expected: FAIL.

- [ ] **Step 3: `historial.ts`**

```ts
// src/lib/equipo/historial.ts
import { and, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, packageSale, studentPackage, user } from '@/db/schema';
import { formatMXN } from '@/lib/alumna/precios';
import { shownName } from '@/lib/audit';
import { dayMonth } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { cuando } from './reservas';
import { MOTIVO_TEXTO } from './saldo';
import { FORMA_TEXTO, loQueSeLleva } from './ventas';

export type RenglonHistorial = { id: string; at: Date; texto: string };

/** Cuántos renglones trae «Lo que ha pasado». */
export const HISTORIAL_MAX = 60;

/**
 * «Lo que ha pasado» en la ficha (D-36; «Ximena le vendió 12 clases · $2,100 en efectivo»): sus movimientos de clases,
 * cada venta con cuánto y cómo, cada devolución o ajuste con su motivo (y si se deshizo) y su alta por el equipo, con quién
 * lo hizo. Lo de Soporte sale como «El estudio» (`shownName`). Los movimientos de devolver y ajustar salen de
 * `package_adjustment` (con su motivo), no de `credit_movement`. Con «Ver las alumnas».
 */
export async function historialAlumna(db: DbOrTx, e: Equipo, studentId: string, _now: Date): Promise<RenglonHistorial[]> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const quien = (n: string | null) => n ?? 'El estudio';
  const out: RenglonHistorial[] = [];

  const movs = await db
    .select({ m: creditMovement, c: classSession, pkgName: studentPackage.name, pkgClasses: studentPackage.classes, por: shownName, venta: packageSale })
    .from(creditMovement)
    .innerJoin(studentPackage, eq(studentPackage.id, creditMovement.packageId))
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(user, eq(user.id, creditMovement.actorId))
    .leftJoin(packageSale, and(eq(packageSale.packageId, creditMovement.packageId), eq(creditMovement.reason, 'alta')))
    .where(and(eq(creditMovement.studentId, studentId), inArray(creditMovement.reason, ['alta', 'reserva', 'cambio', 'cancelacion', 'cancelacion_tarde', 'clase_cancelada', 'pausa'])));
  for (const { m, c, pkgName, pkgClasses, por, venta } of movs) {
    const equipo = m.actorKind === 'equipo';
    const clase = c ? ` la clase del ${cuando(c)}` : ' una clase';
    const que = loQueSeLleva({ name: pkgName, classes: pkgClasses });
    const texto = ((): string => {
      switch (m.reason) {
        case 'alta':
          if (venta?.method === 'cortesia') return `${quien(por)} le dio ${que} de cortesía`;
          if (venta) return `${quien(por)} le vendió ${que} · ${formatMXN(venta.priceCents)} ${FORMA_TEXTO[venta.method]}`;
          return `Se le dio ${que}`;
        case 'reserva':
          return equipo ? `${quien(por)} le reservó${clase}` : `Reservó${clase}`;
        case 'cambio':
          return equipo ? `${quien(por)} la cambió a${clase}` : `Se cambió a${clase}`;
        case 'cancelacion':
          return equipo ? `${quien(por)} canceló a tiempo${clase}` : `Canceló a tiempo${clase}`;
        case 'cancelacion_tarde':
          return equipo ? `${quien(por)} canceló tarde${clase}` : `Canceló tarde${clase}`;
        case 'clase_cancelada':
          return `El estudio canceló${clase}`;
        default:
          return 'Su pausa le regresó una clase';
      }
    })();
    out.push({ id: m.id, at: m.createdAt, texto });
  }

  const deshizo = alias(user, 'deshizo');
  const ajustes = await db
    .select({ a: packageAdjustment, por: shownName, porDeshacer: deshizo.name, soporteDeshacer: deshizo.support })
    .from(packageAdjustment)
    .leftJoin(user, eq(user.id, packageAdjustment.createdBy))
    .leftJoin(deshizo, eq(deshizo.id, packageAdjustment.undoneBy))
    .where(eq(packageAdjustment.studentId, studentId));
  for (const { a, por, porDeshacer, soporteDeshacer } of ajustes) {
    const lo =
      a.kind === 'devolver'
        ? `le regresó una clase${a.expiresAfter !== a.expiresBefore ? ` y le dio hasta el ${dayMonth(a.expiresAfter)}` : ''}`
        : [a.classesDelta !== 0 ? `ajustó sus clases (${a.classesDelta > 0 ? '+' : ''}${a.classesDelta})` : null, a.expiresAfter !== a.expiresBefore ? `movió su vencimiento al ${dayMonth(a.expiresAfter)}` : null]
            .filter(Boolean)
            .join(' y ');
    out.push({ id: a.id, at: a.createdAt, texto: `${quien(por)} ${lo} · ${MOTIVO_TEXTO[a.reason]}` });
    if (a.undoneAt) out.push({ id: `${a.id}-deshecho`, at: a.undoneAt, texto: `${quien(soporteDeshacer ? null : porDeshacer)} deshizo: ${lo}` });
  }

  const altas = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, por: shownName })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, studentId), eq(auditLog.action, 'alumna.alta')));
  for (const a of altas) out.push({ id: a.id, at: a.at, texto: `${quien(a.por)} la dio de alta` });

  return out.sort((x, y) => y.at.getTime() - x.at.getTime()).slice(0, HISTORIAL_MAX);
}
```

Notas para quien programa:
- En la misma transacción, `now()` es igual para todo: la venta y su alta llevan la misma hora, y el `sort` es estable; si la prueba de orden falla por empates, desempatar por el orden en que se armó `out`.
- `shownName` es la expresión de `audit.ts:8` sobre la tabla `user` (sin alias). Por eso «quién deshizo» se arma con el alias y su columna `support` a mano.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-historial.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint y commit**

```bash
P exec tsc --noEmit; P lint
git add src/lib/equipo/historial.ts tests/equipo-historial.test.ts
git commit -m "Panel: lo que ha pasado en la ficha, con quién hizo cada cosa, cuánto pagó y por qué se devolvió o ajustó"
```

---

### Tarea 14: Acciones de servidor

**Files:**
- Create: `src/app/panel/alumnas/actions.ts`
- Test: `tests/equipo-acciones-alumnas.test.ts` (nuevo)

Antes: leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md`.

- [ ] **Step 1: Escribir la prueba que falla** (misma base que `tests/equipo-acciones.test.ts`: sesión de prueba con `vi.mock('@/lib/session')`, `revalidatePath` vacío y `globalThis.__lumaDb`)

```ts
// tests/equipo-acciones-alumnas.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { makeStudent, makeStudio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));

const A = await import('@/app/panel/alumnas/actions');
const BAD = { ok: false, message: 'Revisa los datos.' };
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1' });
  state.session = null;
});
const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};

describe('acciones de Alumnas', () => {
  it('alta: el error del correo repetido llega con su campo y su código; la ficha se busca por correo', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const datos = { name: 'Lucía', lastName: 'Gómez', phone: '9982145530', email: 'lucia@correo.mx' };
    const r = await A.darDeAltaAction({ datos });
    expect(r.ok).toBe(true);
    expect(await A.darDeAltaAction({ datos })).toEqual({ ok: false, message: 'Ese correo ya es de otra alumna.', field: 'email', code: 'correo_existe' });
    expect(await A.alumnaPorCorreoAction('LUCIA@correo.mx')).toMatchObject({ ok: true, data: { name: 'Lucía' } });
    expect(await A.darDeAltaAction({ datos: { ...datos, phone: '12' } })).toMatchObject({ ok: false, field: 'datos.phone', message: 'Revisa el celular: le faltan o le sobran números.' });
  });
  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await A.fichaAlumnaAction(5 as never)).toEqual(BAD);
    expect(await A.listaAlumnasAction({ filtro: 'raras', q: '' } as never)).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: 'x', motivo: 'se_enfermo' })).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: crypto.randomUUID(), motivo: 'porque' } as never)).toEqual(BAD);
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), quedan: 201, motivo: 'otro' })).toEqual(BAD);
    expect(await A.venderPaqueteAction({ studentId: ana, typeKey: '12', pago: { forma: 'cheque', precioVisto: 1 } } as never)).toEqual(BAD);
  });
  it('en «Ver como» no guarda; lo de salud en la ficha solo si la cuenta real lo puede ver', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(gerencia, recepcion);
    expect(await A.guardarNotaAlumnaAction({ studentId: ana, text: 'hola' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    const f = await A.fichaAlumnaAction(ana);
    expect(f.ok && f.data.salud).toBeNull(); // la persona vista (Recepción) no ve salud
    await entra(gerencia);
    const g = await A.fichaAlumnaAction(ana);
    expect(g.ok && g.data.salud).toMatchObject({ lesion: 'Rodilla' });
  });
  it('corregir datos y vender, de punta a punta', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await A.corregirDatosAction({ studentId: ana, lastName: 'Ruiz' })).toEqual({ ok: true, data: undefined });
    expect((await db.select().from(student).where(eq(student.id, ana)))[0].lastName).toBe('Ruiz');
    expect(await A.venderPaqueteAction({ studentId: ana, typeKey: '12', pago: { forma: 'efectivo', precioVisto: 210000 } })).toMatchObject({ ok: true, data: { priceCents: 210000 } });
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `P test tests/equipo-acciones-alumnas.test.ts`
Expected: FAIL (no existe el archivo de acciones).

- [ ] **Step 3: `actions.ts`**

```ts
// src/app/panel/alumnas/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { alumnaPorCorreo, corregirDatos, darDeAlta, datosCambioSchema, datosSchema } from '@/lib/equipo/alumna-datos';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { historialAlumna } from '@/lib/equipo/historial';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { DIAS_VENCIDO, MOTIVOS_AJUSTAR, MOTIVOS_DEVOLVER, QUEDAN_MAX, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { FILTROS } from '@/lib/equipo/senas';
import { entrada, id, idAlumna, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
import { darDeAltaConPaquete, paqueteSchema, venderPaquete } from '@/lib/equipo/ventas';

/*
 * Acciones del panel para Alumnas (sin páginas todavía). Solo traducen: sesión → `Equipo` → servicio → ActionResult. Leer
 * usa a la persona que se ve («Ver como», con `permisosParaLeer`: lo de salud solo si la cuenta real lo puede ver); guardar,
 * la cuenta real. Cada servicio revisa su permiso; aquí solo la forma de lo que llega (zod). Sin `export type`.
 */

const opcionalId = z.union([id, z.literal(''), z.null()]).optional().transform((v) => v || undefined);
const listaSchema = z.object({ filtro: z.enum(FILTROS), q: texto.max(200).optional().default('') });
const altaSchema = z.object({ datos: datosSchema, paquete: paqueteSchema.optional() });
const corregirSchema = z.object({ studentId: idAlumna }).and(datosCambioSchema);
const venderSchema = z.object({ studentId: idAlumna }).and(paqueteSchema);
const recibirSchema = z.object({
  classId: id,
  reformerId: opcionalId,
  alumna: z.union([z.object({ studentId: idAlumna }), z.object({ nueva: datosSchema })]),
  paquete: paqueteSchema.optional(),
  llegada: z.boolean(),
});
const devolverSchema = z.object({
  studentId: idAlumna,
  bookingId: id,
  motivo: z.enum(MOTIVOS_DEVOLVER),
  dias: z.union([z.literal(DIAS_VENCIDO[0]), z.literal(DIAS_VENCIDO[1]), z.literal(DIAS_VENCIDO[2])]).optional(),
});
const ajustarSchema = z.object({
  studentId: idAlumna,
  packageId: id,
  quedan: z.number().int().min(0).max(QUEDAN_MAX).optional(),
  vence: z.string().refine(isRealDate).optional(),
  motivo: z.enum(MOTIVOS_AJUSTAR),
});
const deshacerSchema = z.object({ studentId: idAlumna, adjustmentId: id });
// La nota mide su largo en el servicio (después de recortar); aquí solo se frena lo que no es texto o es enorme.
const notaSchema = z.object({ studentId: idAlumna, text: texto.max(4000) });
const correoSchema = texto.max(254);

const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function listaAlumnasAction(input: { filtro: string; q?: string }) {
  return runEquipoRead(async (e) => listaAlumnas(db, e, entrada(listaSchema, input), new Date()));
}
export async function fichaAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => fichaAlumna(db, e, entrada(idAlumna, studentId), new Date()));
}
export async function historialAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => historialAlumna(db, e, entrada(idAlumna, studentId), new Date()));
}
export async function alumnaPorCorreoAction(email: string) {
  return runEquipoRead(async (e) => alumnaPorCorreo(db, e, entrada(correoSchema, email)));
}

/** «Alumna nueva»: con paquete o «Sin paquete por ahora». Si el correo ya existe: `code: 'correo_existe'`, campo `email`. */
export async function darDeAltaAction(input: unknown) {
  return refrescar(
    await runEquipoAction(async (e) => {
      const v = entrada(altaSchema, input);
      return v.paquete ? darDeAltaConPaquete(db, e, { datos: v.datos, paquete: v.paquete }, new Date()) : darDeAlta(db, e, { datos: v.datos }, new Date());
    }),
  );
}
export async function corregirDatosAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => corregirDatos(db, e, entrada(corregirSchema, input), new Date())));
}
export async function venderPaqueteAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => venderPaquete(db, e, entrada(venderSchema, input), new Date())));
}
/** «Llegó sin reserva» (`llegada: true`) y reservarle a una alumna sin clases con su paquete (`llegada: false`). */
export async function recibirAlumnaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => recibirAlumna(db, e, entrada(recibirSchema, input), new Date())));
}
export async function devolverClaseAction(input: { studentId: string; bookingId: string; motivo: string; dias?: number }) {
  return refrescar(await runEquipoAction(async (e) => devolverClase(db, e, entrada(devolverSchema, input), new Date())));
}
export async function ajustarPaqueteAction(input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: string }) {
  return refrescar(await runEquipoAction(async (e) => ajustarPaquete(db, e, entrada(ajustarSchema, input), new Date())));
}
export async function deshacerCambioAction(input: { studentId: string; adjustmentId: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerCambio(db, e, entrada(deshacerSchema, input), new Date())));
}
export async function guardarNotaAlumnaAction(input: { studentId: string; text: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarNotaAlumna(db, e, entrada(notaSchema, input), new Date())));
}
```

`entrada` devuelve el campo con su ruta (`datos.phone`): así la pantalla sabe qué campo marcar. Si zod 4 pone otra ruta en `z.object(…).and(…)`, ajustar la prueba a la que dé y anotarlo.

- [ ] **Step 4: Correr las pruebas**

Run: `P test tests/equipo-acciones-alumnas.test.ts tests/equipo-acciones.test.ts`
Expected: PASS.

- [ ] **Step 5: tsc, lint, build y commit**

```bash
P exec tsc --noEmit; P lint; P build
git add src/app/panel/alumnas/actions.ts tests/equipo-acciones-alumnas.test.ts
git commit -m "Panel: acciones de servidor de Alumnas (lista, ficha, lo que ha pasado, alta, datos, vender, llegada, devolver, ajustar, deshacer y nota)"
```

---

### Tarea 15: Postgres real y lo que se encima

**Files:**
- Create: `tests/pg/panel-alumnas.pg.test.ts`

Con el mismo arranque que `tests/pg/panel.pg.test.ts` (`startRealPostgres`, `makeStudio`, `makeEquipo`, `overlapTools`, `holdStudent`, `holdClass`, `reason`): cada caso en los dos órdenes con `inOrder`/`overlap` como allá (leer `tests/pg/overlap.ts` para su forma exacta).

- [ ] **Step 1: Escribir los casos**

1. **Dos devoluciones de la misma clase a la vez** (`holdStudent`): una entra, la otra recibe «Esa clase ya se le devolvió.»; el saldo sube 1, no 2; nunca «Algo salió mal».
2. **Dos altas con el mismo correo a la vez**: una entra; la otra, `CorreoExisteError` (`code: 'correo_existe'`); una sola fila en `student`.
3. **«Llegó sin reserva» contra una alumna que reserva el último lugar** (`holdClass`), en los dos órdenes: o entra la llegada y la alumna recibe «lugar tomado» o «clase llena», o al revés; si la llegada pierde, **no queda ni la alumna nueva ni la venta**.
4. **Devolver contra el reloj que cierra la clase** de una reserva `falta` de un paquete vencido: si el reloj va primero, igual; la fecha queda la de la devolución.
5. **Deshacer contra reservar con la clase devuelta**, en los dos órdenes: o se deshace y la reserva sale «No le quedan clases» (`NoCreditError`), o se reserva y deshacer dice «Su paquete cambió después: ya no se puede deshacer.»; el saldo nunca queda en −1.
6. **Vender contra ajustar** (dos paquetes de la misma alumna, `holdStudent`): ninguno se traba (`CONCURRENT_CHANGE` no sale) y la fila queda acomodada (el nuevo espera detrás del ajustado).

Escribir cada uno con su código completo siguiendo el caso `'cerrar un día contra reservar una de sus clases, en los dos órdenes…'` de `tests/pg/panel.pg.test.ts:164` como molde.

- [ ] **Step 2: Correrlos**

Run: `P test:pg tests/pg/panel-alumnas.pg.test.ts`
Expected: PASS. Si uno falla, `superpowers:systematic-debugging` antes de cambiar el servicio.

- [ ] **Step 3: Toda la batería de Postgres**

Run: `P test:pg`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add tests/pg/panel-alumnas.pg.test.ts
git commit -m "Panel: Alumnas con Postgres real (devoluciones, altas y llegadas que se enciman, deshacer contra reservar)"
```

---

### Tarea 16: Cierre

**Files:**
- Modify: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` (reglas y sección 11)

- [ ] **Step 1: La spec.** En la sección donde están las reglas del panel (buscar con `grep -n "panel" docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md | head`), sumar un apartado «Alumnas en el panel (2026-12-07)» con las decisiones 3 a 13 de este plan, una por renglón, en el formato de las de al lado.

En la **sección 11** (línea 605; la última línea hoy es la 701, antes de `## 12.`), sumar al final un bloque:

```md
Salieron del bloque 2 del panel (Alumnas, 2026-12-06) y de su servidor (2026-12-07); lo dibujado o decidido va entre paréntesis y se cambia si las dueñas dicen otra cosa:

- **Devolver una clase:** ¿qué cubre y con qué motivos? (dibujado: la que faltó o canceló tarde; «Se enfermó», «Error nuestro», «Cortesía», «Otro»).
- **Paquete vencido:** ¿se puede devolver una clase de un paquete que ya venció, y cuántos días se le dan? (dibujado: sí, solo Gerencia, 7, 15 o 30 días desde hoy).
- **Ajustar:** ¿qué puede ajustar Gerencia y hasta cuánto? (decidido: las clases que le quedan, de 0 a 200, y el día en que vence).
- **Nota de la alumna:** ¿la coach también la escribe? (dibujado: no; la ve en su clase).
- **Cambiarla de clase:** ¿el equipo la puede cambiar sin costo con menos de 6 horas? (hoy: no, como a la alumna).
- **Formas de pago en mostrador:** ¿efectivo, tarjeta en la terminal y transferencia, o hay otra?
- **Cortesía:** ¿hay paquetes de cortesía y quién los da? (dibujado: solo Gerencia).
- **Avisos a la alumna:** ¿le llega un aviso cuando el equipo le vende un paquete, le devuelve una clase o le ajusta el paquete? (decidido: no; lo ve en Tus movimientos).
- **Deshacer una venta:** ¿quién puede anular una venta hecha por error y cómo se regresa el dinero? (decidido: va con Caja, 3c).
- **Llegó sin reserva:** ¿hasta cuándo se puede recibir a alguien sin reserva? (decidido: hasta que termina la clase).
- **«Nuevas» y «Vencen pronto»:** ¿cuántos días cuentan? (decidido: 30 y 5).
```

- [ ] **Step 2: Toda la batería**

Run, uno por uno: `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint`, `P build`, y el navegador completo: `$env:E2E_PORT='3106'; P test:e2e`.
Expected: todo en verde. Si el navegador falla en `reservar.alumna.ts:42` en lunes, es la falla conocida de la ruta (ola 1a), no de esta rama: anotarlo sin arreglarlo aquí.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md
git commit -m "Spec 2A: reglas de Alumnas en el panel y sus dudas para las dueñas"
git log --format=%B reservas-2..HEAD | grep -ci claude   # debe dar 0
```

- [ ] **Step 4: Fuera del repo (lo hace la sesión principal, no un subagente):** la memoria `luma-permisos` (los nueve permisos aprobados y programados, con su tabla), `luma\RUTA-EJECUCION-2.md` (nota de estado: 1c programado, sin unir ni subir) y la tabla de olas de `luma\HOJA-DE-RUTA.md`. No une ni sube: pide el OK del usuario.

---

## Revisión propia contra lo pedido

- **Lista y ficha con sus datos:** tareas 11 (lista, filtros, señas, búsqueda por teléfono), 12 (ficha) y 13 (lo que ha pasado).
- **Alta por el equipo con celular internacional:** tarea 4 (`datosSchema` con `normalizePhone`; prueba con +1); alta con paquete en la 5.
- **Llegó sin reserva:** tareas 3 (ventana y transacción) y 6.
- **Devolver una clase:** tarea 7 (y con el paquete vencido); deshacer en la 9.
- **Ajustar el saldo:** tarea 8; deshacer en la 9.
- **Vender un paquete:** tarea 5; lo de Caja (recibo, corte, devolver dinero, deshacer una venta) queda para el 3c (decisión 6).
- **Nota por alumna:** tarea 10 (y en la lista de la clase).
- **Corregir sus datos:** tarea 4 (con aviso al correo de antes).
- **Permisos nuevos y su reparto en `scripts/release.ts`:** tarea 1.
- **«Ya es alumna y no tiene clases» dentro de reservar por ella:** tarea 6 (`llegada: false`).
- **Dudas para las dueñas:** tarea 16, sección 11 de la spec 2A.
- **Migración:** solo la de la tarea 2, que pide el OK del usuario antes de programar.

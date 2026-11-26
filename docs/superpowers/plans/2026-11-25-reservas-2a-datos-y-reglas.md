# Reservas 2a (datos y reglas): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar en la base y en el servidor todo lo que decide el sistema de reservas (paquetes, reservar, cancelar, cambiar, lista de espera, congelar y el reloj), probado y sin ninguna pantalla.

**Architecture:** Una migración (0016) crea las tablas de reservas. Las reglas viven en `src/lib/booking/`, en dos capas:
- **decisiones puras** (`decide.ts`): reciben datos y la hora, devuelven la respuesta, no tocan la base;
- **operaciones** (un archivo por tema): abren una transacción, bloquean la clase y a la alumna, llaman a las decisiones y escriben.

Cada valor de regla es un campo del ajuste `reglasReservas` (tabla `setting`). Un reloj dentro del servidor corre cada minuto las tareas con tiempo.

**Tech Stack:** Next.js 16, TypeScript, Drizzle (PGlite en pruebas y local, Postgres en Railway), zod 4, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, secciones 2 («El módulo de reglas», «El reloj»), 3, 4 y 10 (paquete 2a).

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Rama:** `reservas-2a`, que ya existe y trae la spec. No se trabaja en `main`.
- **Commits:**
  - en español y en el estilo del repo;
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`. Las de Postgres real (`P test:pg`) solo en la tarea 14 y en el cierre.
- **Next.js:** este paquete no toca páginas. Si alguna tarea llegara a tocarlas, primero se lee la guía en `node_modules/next/dist/docs/` (`AGENTS.md`).
- **Textos de error:** en tú, sin palabras técnicas, como los del panel. Son los que verá la alumna.
- **Horas:** ninguna función usa `new Date()` por dentro. Todas reciben `now`; así se prueban con cualquier fecha.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\RUTA-EJECUCION-2.md` (carpeta `luma`). Este paquete cumple dos de sus puntos de control. En cada uno: marcarlo en ese archivo con la fecha y el commit, y decirle al usuario en ese momento qué puede abrir en paralelo.

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 3 tiene su commit | **C1** | Las tablas ya existen: si el plan del 2b está aprobado (C2), ya se puede ejecutar el 2b en otra sesión, sin esperar al resto del 2a. |
| La tarea 15 terminó con todo en verde y `reservas-2a` está unida a `reservas-2` (en local) | **C3** | El 2a está completo: lo del panel ya tiene sobre qué construirse cuando tenga spec y plan. Para los paquetes 2c a 2f falta además el 2b (C4). |

Orden de las tareas: 1, 2 y 3 se pueden hacer a la vez; 4, 5, 6, 7 y 8 van en fila; 9, 10, 11 y 12 a la vez (todas después de la 8); luego 13, 14 y 15.

## Qué entra (y qué no)

| Regla o pieza de la spec | Tarea |
|---|---|
| Ajuste `reglasReservas` con sus valores de arranque | 1 |
| Fechas y horas del estudio | 2 |
| Tablas, índices que cuidan los choques y movimientos que no se borran | 3 |
| Reglas 1, 2, 3, 4 y 11 como decisiones puras; chequeo de pausa; metas | 4 |
| Paquetes de la alumna, saldo, bandeja de avisos | 5 |
| Reservar (reglas 1, 2, 3, 6, 11) | 6 |
| Cancelar y cambiar de reformer (reglas 4 y 5) | 7 |
| Lista de espera (regla 7) | 8 |
| Cambiar de clase (regla 5) | 9 |
| Congelar (regla 8) | 10 |
| El estudio cancela una clase (regla 10) | 11 |
| El reloj: clases de 14 días, ofertas, cierre, tomadas, metas, recordatorios, vencimientos (reglas 9, 12, 13) | 12 |
| `reservas:cargar` y `reservas:paquete` | 13 |
| Choques con Postgres real | 14 |
| README y revisión completa | 15 |

**No entra en el 2a:**
- Pantallas, rutas ni acciones de servidor (2c en adelante).
- Cuentas de alumna con Better Auth y la tabla de salud (2b). Aquí `student` queda con lo mínimo.
- Mandar correos y push, los interruptores y los aparatos (2e). Aquí cada aviso solo se escribe en la bandeja.
- Los textos legales (2f).
- Permisos del panel y pantallas del equipo (2B).

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/db/schema/booking.ts` | Las tablas nuevas. |
| `drizzle/0016_reservas-2a.sql` | La migración, más el candado de los movimientos. |
| `src/lib/booking/rules.ts` | Esquema y lectura del ajuste `reglasReservas`. |
| `src/lib/booking/time.ts` | Fechas y horas de Cancún. |
| `src/lib/booking/decide.ts` | Decisiones puras. |
| `src/lib/booking/notices.ts` | El texto de cada aviso de la bandeja. |
| `src/lib/booking/core.ts` | Quién actúa, errores, bloqueos, lecturas compartidas, movimientos y avisos. |
| `src/lib/booking/packages.ts` | Dar un paquete y leer el saldo. |
| `src/lib/booking/book.ts` | Reservar. |
| `src/lib/booking/cancel.ts` | Cancelar y cambiar de reformer. |
| `src/lib/booking/offers.ts` | Ofrecer los lugares libres a la lista de espera. |
| `src/lib/booking/waitlist.ts` | Anotarse, salir, tomar o pasar el lugar. |
| `src/lib/booking/move.ts` | Cambiar de clase. |
| `src/lib/booking/freeze.ts` | Pedir, retirar y resolver una pausa. |
| `src/lib/booking/class-cancel.ts` | El estudio cancela una clase. |
| `src/lib/booking/clock.ts` | El paso del reloj y su arranque. |
| `src/lib/booking/seed-data.ts`, `seed.ts` | Los datos reales y su carga. |
| `scripts/reservas-cargar.ts`, `scripts/reservas-paquete.ts` | Los dos comandos. |
| `tests/helpers/booking.ts` | Estudio, alumna y clases de prueba. |
| `tests/booking-*.test.ts`, `tests/pg/booking.pg.test.ts` | Las pruebas. |

---

### Task 1: El ajuste `reglasReservas`

El ajuste se guarda en la tabla `setting`, pero con su propio esquema: `SETTING_SCHEMAS` es la lista de Datos del estudio y de «Publicar en mi página», y las reglas no van ahí. `readAllSettings` y `invalidSettingKeys` ya ignoran las claves que no conocen.

**Files:**
- Create: `src/lib/booking/rules.ts`
- Test: `tests/booking-rules.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-rules.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, getBookingRules, seedBookingRules } from '@/lib/booking/rules';
import { readAllSettings } from '@/lib/settings/service';
import { createTestDb } from './helpers/db';

describe('reglas de reservas', () => {
  it('arrancan con los valores de la spec', () => {
    expect(DEFAULT_BOOKING_RULES).toEqual({
      abreDias: 7,
      cierraMinutos: 0,
      cancelarHoras: 6,
      ilimitadoPorDia: 1,
      esperaMinutosOferta: 30,
      esperaDejaDeOfrecerMinutos: 60,
      esperaEnsenaLugar: false,
      pausaDiasMax: 15,
      recordatorioHoras: 3,
      venceAvisoDias: 5,
      pocasClases: 2,
      metas: [1, 10, 25, 50, 75, 100],
      llegaMinutosAntes: 10,
    });
  });

  it('sin nada guardado se leen las de arranque', async () => {
    const db = await createTestDb();
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
  });

  it('cargarlas dos veces no pisa lo que ya cambió el estudio', async () => {
    const db = await createTestDb();
    expect(await seedBookingRules(db)).toBe(true);
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 12 } }).where(eq(setting.key, BOOKING_RULES_KEY));
    expect(await seedBookingRules(db)).toBe(false);
    expect((await getBookingRules(db)).cancelarHoras).toBe(12);
  });

  it('un campo que falta en lo guardado toma su valor de arranque', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { cancelarHoras: 8 } });
    const r = await getBookingRules(db);
    expect(r.cancelarHoras).toBe(8);
    expect(r.abreDias).toBe(7);
  });

  it('si lo guardado no sirve, se usan las de arranque', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { cancelarHoras: 'seis' } });
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
  });

  it('no aparecen entre los datos del estudio', async () => {
    const db = await createTestDb();
    await seedBookingRules(db);
    expect(Object.keys(await readAllSettings(db))).not.toContain(BOOKING_RULES_KEY);
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-rules.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/rules`.

- [ ] **Step 3: Escribir `src/lib/booking/rules.ts`.**

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';

const int = (min: number, max: number, start: number) => z.number().int().min(min).max(max).default(start);

/**
 * Las reglas de reservas, un campo por regla, con su valor de arranque. Las edita el estudio desde su panel (2B).
 * Agregar una regla = agregar un campo aquí con su .default(): lo ya guardado la toma sin migrar.
 */
export const bookingRulesSchema = z.object({
  /** Reservar se abre estos días antes de la clase. */
  abreDias: int(1, 60, 7),
  /** Reservar se cierra estos minutos antes de que empiece (0 = hasta que empieza). */
  cierraMinutos: int(0, 240, 0),
  /** Cancelar hasta estas horas antes regresa la clase al paquete. */
  cancelarHoras: int(0, 72, 6),
  /** Clases por día con el Ilimitado. */
  ilimitadoPorDia: int(1, 5, 1),
  /** Minutos para tomar un lugar que se liberó. */
  esperaMinutosOferta: int(5, 240, 30),
  /** Dentro de estos minutos antes de la clase ya no se ofrece a la lista de espera. */
  esperaDejaDeOfrecerMinutos: int(0, 720, 60),
  /** Enseñarle a la alumna su lugar en la fila. */
  esperaEnsenaLugar: z.boolean().default(false),
  /** Días de pausa por paquete. */
  pausaDiasMax: int(1, 90, 15),
  /** El recordatorio de la clase sale estas horas antes. */
  recordatorioHoras: int(1, 48, 3),
  /** «Tu paquete vence» sale estos días antes. */
  venceAvisoDias: int(1, 30, 5),
  /** «Te quedan pocas clases» sale al llegar a este saldo. */
  pocasClases: int(1, 10, 2),
  /** Metas de Tu camino. */
  metas: z.array(z.number().int().positive()).min(1).max(12).default([1, 10, 25, 50, 75, 100]),
  /** «Llega N minutos antes». */
  llegaMinutosAntes: int(0, 60, 10),
});

export type BookingRules = z.output<typeof bookingRulesSchema>;

export const BOOKING_RULES_KEY = 'reglasReservas';
export const DEFAULT_BOOKING_RULES: BookingRules = bookingRulesSchema.parse({});

/** Las reglas vigentes. Sin fila, o con una fila que no pasa el esquema, valen las de arranque. */
export async function getBookingRules(db: DbOrTx): Promise<BookingRules> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY));
  if (!row) return DEFAULT_BOOKING_RULES;
  const parsed = bookingRulesSchema.safeParse(row.value);
  if (!parsed.success) {
    console.error('[reservas] las reglas guardadas no pasan su esquema; se usan las de arranque', parsed.error.issues);
    return DEFAULT_BOOKING_RULES;
  }
  return parsed.data;
}

/** Guarda las reglas de arranque si todavía no hay ninguna. Devuelve true si las puso. */
export async function seedBookingRules(db: DbOrTx): Promise<boolean> {
  const rows = await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: DEFAULT_BOOKING_RULES }).onConflictDoNothing().returning({ key: setting.key });
  return rows.length > 0;
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-rules.test.ts`. Expected: PASS, 6 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/rules.ts tests/booking-rules.test.ts
git commit -m "Reservas: el ajuste de reglas con sus valores de arranque"
```

---

### Task 2: Fechas y horas del estudio

Todo se calcula en la hora de Cancún. Cancún no cambia de horario desde 2015 (siempre UTC−5); la prueba lo comprueba contra `Intl` en verano y en invierno.

**Files:**
- Create: `src/lib/booking/time.ts`
- Test: `tests/booking-time.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-time.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { addDays, dayLabelShort, dayMonth, daysBetween, studioDate, studioInstant, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';

describe('la hora del estudio', () => {
  it('un instante se lee en el día y la hora de Cancún', () => {
    // 04:30 UTC del 26 son las 23:30 del 25 en Cancún.
    const d = new Date('2026-11-26T04:30:00Z');
    expect(studioDate(d)).toBe('2026-11-25');
    expect(studioTime(d)).toBe('23:30');
  });

  it('una fecha y hora de Cancún dan su instante, en invierno y en verano', () => {
    for (const date of ['2026-01-15', '2026-07-15', '2026-11-25']) {
      const d = studioInstant(date, '07:00');
      expect(studioDate(d)).toBe(date);
      expect(studioTime(d)).toBe('07:00');
    }
  });

  it('suma y resta días de calendario', () => {
    expect(addDays('2026-11-23', 30)).toBe('2026-12-23');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-11-26', '2026-12-02')).toBe(6);
    expect(daysBetween('2026-12-02', '2026-11-26')).toBe(-6);
  });

  it('el día de la semana empieza en lunes', () => {
    expect(weekdayOf('2026-11-23')).toBe(0); // lunes
    expect(weekdayOf('2026-11-28')).toBe(5); // sábado
    expect(weekdayOf('2026-11-29')).toBe(6); // domingo
  });

  it('escribe horas y fechas como el prototipo', () => {
    expect(timeLabel('07:00')).toBe('7:00 AM');
    expect(timeLabel('18:00')).toBe('6:00 PM');
    expect(timeLabel('12:30')).toBe('12:30 PM');
    expect(timeLabel('00:05')).toBe('12:05 AM');
    expect(dayLabelShort('2026-11-23')).toBe('Lun 23 nov');
    expect(dayMonth('2026-12-15')).toBe('15 dic');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-time.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/time`.

- [ ] **Step 3: Escribir `src/lib/booking/time.ts`.**

```ts
/** La hora del estudio. Cancún no cambia de horario desde 2015: siempre va 5 horas detrás de UTC. */
export const STUDIO_TZ = 'America/Cancun';
const OFFSET = '-05:00';
const DAY_MS = 24 * 60 * 60_000;
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Crear el formateador cuesta; se hace una sola vez.
const FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: STUDIO_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(d: Date) {
  return Object.fromEntries(FORMATTER.formatToParts(d).map((x) => [x.type, x.value])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>;
}

/** El día de Cancún de un instante: "2026-11-25". */
export function studioDate(d: Date): string {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

/** La hora de Cancún de un instante: "07:00". */
export function studioTime(d: Date): string {
  const p = parts(d);
  return `${p.hour}:${p.minute}`;
}

/** El instante de una fecha y hora de Cancún ("2026-11-25", "07:00"). */
export function studioInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00${OFFSET}`);
}

// Las fechas sin hora se operan a mediodía UTC: así ningún redondeo las cambia de día.
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);

export function addDays(date: string, n: number): string {
  return new Date(noon(date) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Días de calendario de `from` a `to` (negativo si `to` es antes). */
export function daysBetween(from: string, to: string): number {
  return Math.round((noon(to) - noon(from)) / DAY_MS);
}

/** 0 = lunes … 6 = domingo, igual que el horario de atención (`src/lib/settings/hours.ts`). */
export function weekdayOf(date: string): number {
  return (new Date(noon(date)).getUTCDay() + 6) % 7;
}

/** "07:00" → "7:00 AM". */
export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "2026-11-23" → "Lun 23 nov". */
export function dayLabelShort(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${DAYS[weekdayOf(date)]} ${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-15" → "15 dic". */
export function dayMonth(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-time.test.ts`. Expected: PASS, 5 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/time.ts tests/booking-time.test.ts
git commit -m "Reservas: fechas y horas en la hora del estudio"
```

---

### Task 3: Las tablas y la migración 0016

**Files:**
- Create: `src/db/schema/booking.ts`
- Modify: `src/db/schema/index.ts`
- Create: `drizzle/0016_reservas-2a.sql` (la genera drizzle-kit; se le agrega el candado al final)
- Test: `tests/schema-reservas-2a.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/schema-reservas-2a.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, packageType, reformer, student, studentNotification, studentPackage, teamMember, waitlistEntry } from '@/db/schema';
import { isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

let db: Db;
let ids: { a: string; b: string; cls: string; r1: string; r2: string; pkgA: string; pkgB: string };

beforeEach(async () => {
  db = await createTestDb();
  const a = randomUUID();
  const b = randomUUID();
  await db.insert(student).values([
    { id: a, name: 'Sofía', email: 'sofia@prueba.mx' },
    { id: b, name: 'Mariana', email: 'mariana@prueba.mx' },
  ]);
  const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
  const [r1, r2] = await db.insert(reformer).values([{ number: 1 }, { number: 2 }]).returning();
  const [type] = await db.insert(packageType).values({ key: '12', name: '12 clases', priceCents: 210000, classes: 12, validityDays: 30, sortOrder: 1 }).returning();
  const [cls] = await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: new Date('2026-11-25T12:00:00Z'), durationMinutes: 50, coachId: coach.id }).returning();
  const pkg = { typeId: type.id, name: type.name, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', origin: 'script' };
  const [pkgA] = await db.insert(studentPackage).values({ ...pkg, studentId: a }).returning();
  const [pkgB] = await db.insert(studentPackage).values({ ...pkg, studentId: b }).returning();
  ids = { a, b, cls: cls.id, r1: r1.id, r2: r2.id, pkgA: pkgA.id, pkgB: pkgB.id };
});

describe('migración 0016', () => {
  it('trae los valores por defecto', async () => {
    const [s] = await db.select().from(student).where(eq(student.id, ids.a));
    expect(s.active).toBe(true);
    expect(s.emailVerified).toBe(false);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, ids.cls));
    expect(c.status).toBe('programada');
    expect(c.closedAt).toBeNull();
    const [r] = await db.select().from(reformer).where(eq(reformer.id, ids.r1));
    expect(r.inUse).toBe(true);
  });

  it('no deja a dos personas en el mismo reformer de una clase', async () => {
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA });
    const second = db.insert(booking).values({ studentId: ids.b, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgB });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('no deja a una alumna reservar dos veces la misma clase', async () => {
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA });
    const second = db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r2, packageId: ids.pkgA });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('una reserva cancelada suelta su reformer', async () => {
    const [b1] = await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA }).returning();
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, b1.id));
    await db.insert(booking).values({ studentId: ids.b, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgB });
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r2, packageId: ids.pkgA });
    expect(await db.select().from(booking)).toHaveLength(3);
  });

  it('una alumna está una sola vez en cada lista de espera, y la fila lleva su orden', async () => {
    const [w1] = await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls }).returning();
    const [w2] = await db.insert(waitlistEntry).values({ studentId: ids.b, classId: ids.cls }).returning();
    expect(w2.position).toBeGreaterThan(w1.position);
    await expect(db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls })).rejects.toSatisfy(isUniqueViolation);
    await db.update(waitlistEntry).set({ status: 'retirada' }).where(eq(waitlistEntry.id, w1.id));
    await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls });
  });

  it('un reformer solo se le ofrece a una persona a la vez', async () => {
    await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls, status: 'ofrecida', reformerId: ids.r1 });
    const second = db.insert(waitlistEntry).values({ studentId: ids.b, classId: ids.cls, status: 'ofrecida', reformerId: ids.r1 });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('los movimientos de clases no se editan ni se borran', async () => {
    const [m] = await db.insert(creditMovement).values({ packageId: ids.pkgA, studentId: ids.a, delta: 12, reason: 'alta', actorKind: 'sistema' }).returning();
    await expect(db.update(creditMovement).set({ delta: 99 }).where(eq(creditMovement.id, m.id))).rejects.toThrow();
    await expect(db.delete(creditMovement).where(eq(creditMovement.id, m.id))).rejects.toThrow();
    expect((await db.select().from(creditMovement))[0].delta).toBe(12);
  });

  it('el mismo aviso no entra dos veces a la bandeja', async () => {
    const n = { studentId: ids.a, kind: 'meta', title: 'Llegaste a 10 clases', href: '/mis-clases/camino', dedupeKey: 'meta:10' };
    await db.insert(studentNotification).values(n);
    await expect(db.insert(studentNotification).values(n)).rejects.toSatisfy(isUniqueViolation);
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/schema-reservas-2a.test.ts`. Expected: FAIL, `@/db/schema` no exporta `booking`.

- [ ] **Step 3: Escribir `src/db/schema/booking.ts`.**

```ts
import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { teamMember } from './content';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/**
 * La alumna. En el 2a lleva lo mínimo (lo que pide Better Auth para una cuenta); el 2b le agrega
 * sus datos y las tablas de sesión. No comparte nada con `user`, que es la gente del equipo.
 */
export const student = pgTable('student', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** Una cuenta desactivada no entra ni reserva. */
  active: boolean('active').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Los reformers del salón. El cupo de una clase es cuántos están en uso. */
export const reformer = pgTable('reformer', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: integer('number').notNull().unique(),
  /** Dónde está, como se le dice a la alumna: "al centro del salón". */
  label: text('label').notNull().default(''),
  inUse: boolean('in_use').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
});

/** El horario semanal: de aquí salen las clases de cada fecha. */
export const scheduleSlot = pgTable(
  'schedule_slot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** 0 = lunes … 6 = domingo. */
    weekday: integer('weekday').notNull(),
    /** Hora de Cancún, "07:00". */
    startTime: text('start_time').notNull(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'restrict' }),
    durationMinutes: integer('duration_minutes').notNull().default(50),
    active: boolean('active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('schedule_slot_day_time_idx').on(t.weekday, t.startTime),
    check('schedule_slot_weekday_check', sql`${t.weekday} between 0 and 6`),
    check('schedule_slot_time_check', sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);

/** Una clase con su fecha. Sale del horario semanal, pero cada una se puede mover o cancelar sola. */
export const classSession = pgTable(
  'class_session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slotId: uuid('slot_id').references(() => scheduleSlot.id, { onDelete: 'set null' }),
    /** El día de Cancún en que cae: de él dependen el Ilimitado, las pausas y la vigencia. */
    localDate: date('local_date').notNull(),
    startsAt: ts('starts_at').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'restrict' }),
    /** 'programada' | 'cancelada' */
    status: text('status').notNull().default('programada'),
    cancelledAt: ts('cancelled_at'),
    cancelReason: text('cancel_reason'),
    /** Cuándo la cerró el reloj al terminar (reservas en pie marcadas como tomadas). */
    closedAt: ts('closed_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    // Una clase por renglón del horario y fecha: el reloj puede crearla muchas veces sin duplicar.
    uniqueIndex('class_session_slot_date_idx').on(t.slotId, t.localDate),
    // Un solo salón: no hay dos clases en pie a la misma hora.
    uniqueIndex('class_session_start_idx').on(t.startsAt).where(sql`${t.status} = 'programada'`),
    index('class_session_date_idx').on(t.localDate),
    check('class_session_status_check', sql`${t.status} in ('programada', 'cancelada')`),
  ],
);

/** Lo que vende el estudio. */
export const packageType = pgTable('package_type', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Nombre corto fijo ('muestra', 'suelta', '8', '12', '16', 'ilimitado'): por él lo reconoce la carga. */
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  /** En centavos de peso. */
  priceCents: integer('price_cents').notNull(),
  /** Número de clases; vacío = ilimitado. */
  classes: integer('classes'),
  validityDays: integer('validity_days').notNull(),
  /** La clase muestra: una sola vez por alumna. */
  isTrial: boolean('is_trial').notNull().default(false),
  recommended: boolean('recommended').notNull().default(false),
  sortOrder: integer('sort_order').notNull(),
  visible: boolean('visible').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** El paquete de una alumna. Su saldo no se guarda aquí: es la suma de sus movimientos. */
export const studentPackage = pgTable(
  'student_package',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    typeId: uuid('type_id')
      .notNull()
      .references(() => packageType.id, { onDelete: 'restrict' }),
    /** Copia del nombre y de las clases al darlo: si el estudio cambia el tipo, este no cambia. */
    name: text('name').notNull(),
    classes: integer('classes'),
    startsOn: date('starts_on').notNull(),
    /** Último día en que se puede tomar una clase. Una pausa aceptada lo recorre. */
    expiresOn: date('expires_on').notNull(),
    /** 'script' | 'recepcion' (pago y regalo llegan en el 3). */
    origin: text('origin').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('student_package_student_idx').on(t.studentId, t.expiresOn),
    check('student_package_origin_check', sql`${t.origin} in ('script', 'recepcion')`),
    check('student_package_dates_check', sql`${t.expiresOn} >= ${t.startsOn}`),
  ],
);

/** Una reserva. status: 'reservada' | 'cancelada' | 'cancelada_tarde' | 'tomada' | 'falta'. */
export const booking = pgTable(
  'booking',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'restrict' }),
    reformerId: uuid('reformer_id')
      .notNull()
      .references(() => reformer.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('reservada'),
    cancelledAt: ts('cancelled_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    // Los dos choques que la base no deja pasar (spec, regla 6).
    uniqueIndex('booking_class_reformer_idx').on(t.classId, t.reformerId).where(sql`${t.status} in ('reservada', 'tomada', 'falta')`),
    uniqueIndex('booking_class_student_idx').on(t.classId, t.studentId).where(sql`${t.status} in ('reservada', 'tomada', 'falta')`),
    index('booking_student_idx').on(t.studentId, t.status),
    check('booking_status_check', sql`${t.status} in ('reservada', 'cancelada', 'cancelada_tarde', 'tomada', 'falta')`),
  ],
);

/**
 * Cada movimiento de clases de un paquete. No se edita ni se borra (lo impide un disparador de la migración 0016).
 * delta: +N al darlo, −1 al reservar, +1 al regresar una clase; 0 en el Ilimitado, que no cuenta clases.
 */
export const creditMovement = pgTable(
  'credit_movement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    /** Quién lo hizo: 'alumna' | 'equipo' | 'sistema', y su id (de `student` o de `user`). */
    actorKind: text('actor_kind').notNull(),
    actorId: text('actor_id'),
    note: text('note'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('credit_movement_package_idx').on(t.packageId),
    index('credit_movement_student_idx').on(t.studentId, t.createdAt),
    check(
      'credit_movement_reason_check',
      sql`${t.reason} in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste')`,
    ),
    check('credit_movement_actor_check', sql`${t.actorKind} in ('alumna', 'equipo', 'sistema')`),
  ],
);

/** La fila de una clase llena. status: 'esperando' | 'ofrecida' | 'aceptada' | 'vencida' | 'retirada'. */
export const waitlistEntry = pgTable(
  'waitlist_entry',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    /** Orden de llegada. */
    position: integer('position').notNull().generatedAlwaysAsIdentity(),
    status: text('status').notNull().default('esperando'),
    /** El reformer que se le ofrece, apartado mientras dura la oferta. */
    reformerId: uuid('reformer_id').references(() => reformer.id, { onDelete: 'restrict' }),
    offeredAt: ts('offered_at'),
    offerExpiresAt: ts('offer_expires_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('waitlist_class_student_idx').on(t.classId, t.studentId).where(sql`${t.status} in ('esperando', 'ofrecida')`),
    uniqueIndex('waitlist_class_reformer_idx').on(t.classId, t.reformerId).where(sql`${t.status} = 'ofrecida'`),
    index('waitlist_class_idx').on(t.classId, t.status, t.position),
    index('waitlist_offer_idx').on(t.status, t.offerExpiresAt),
    check('waitlist_status_check', sql`${t.status} in ('esperando', 'ofrecida', 'aceptada', 'vencida', 'retirada')`),
  ],
);

/** Una solicitud de pausa. status: 'en_revision' | 'aceptada' | 'no_aceptada' | 'retirada'. */
export const freezeRequest = pgTable(
  'freeze_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    fromDate: date('from_date').notNull(),
    toDate: date('to_date').notNull(),
    /** 'viaje' | 'enfermedad' | 'otro' */
    reason: text('reason').notNull(),
    status: text('status').notNull().default('en_revision'),
    /** Lo que le escribe el equipo si no se acepta. */
    teamNote: text('team_note'),
    decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: ts('decided_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('freeze_one_open_idx').on(t.packageId).where(sql`${t.status} = 'en_revision'`),
    index('freeze_student_idx').on(t.studentId, t.status),
    check('freeze_reason_check', sql`${t.reason} in ('viaje', 'enfermedad', 'otro')`),
    check('freeze_status_check', sql`${t.status} in ('en_revision', 'aceptada', 'no_aceptada', 'retirada')`),
    check('freeze_dates_check', sql`${t.toDate} >= ${t.fromDate}`),
  ],
);

/** La bandeja de la campana de la alumna. El 2e le agrega los envíos por correo y app. */
export const studentNotification = pgTable(
  'student_notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    /** Tipo de aviso (NoticeKind en src/lib/booking/notices.ts). */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    /** A dónde lleva al tocarlo, dentro de la app de la alumna. */
    href: text('href').notNull(),
    /** Para no repetir el mismo aviso: "recordatorio:<reserva>", "meta:10". */
    dedupeKey: text('dedupe_key').notNull(),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('student_notification_dedupe_idx').on(t.studentId, t.dedupeKey), index('student_notification_inbox_idx').on(t.studentId, t.createdAt)],
);
```

- [ ] **Step 4: Exportarlo.** En `src/db/schema/index.ts` agregar al final:

```ts
export * from './booking';
```

- [ ] **Step 5: Generar la migración.**

Run: `P db:generate --name=reservas-2a`. Expected: crea `drizzle/0016_reservas-2a.sql` y `drizzle/meta/0016_snapshot.json`, y agrega la entrada al `_journal.json`.

Revisar el SQL generado: 11 `CREATE TABLE`, los índices con su `WHERE` y ningún `DROP` ni `ALTER` de tablas del 1. Si trae algo de otra tabla, detenerse y revisar el esquema.

- [ ] **Step 6: Agregar el candado de los movimientos.** Al final de `drizzle/0016_reservas-2a.sql`, después de la última sentencia (que debe terminar en `;`), agregar tal cual:

```sql
--> statement-breakpoint
CREATE FUNCTION credit_movement_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Los movimientos de clases no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER credit_movement_no_change BEFORE UPDATE OR DELETE ON "credit_movement" FOR EACH ROW EXECUTE FUNCTION credit_movement_no_change();
```

Drizzle parte el archivo por `--> statement-breakpoint`, así que la función completa viaja como una sola sentencia.

- [ ] **Step 7: Correr y ver que pasa.**

Run: `P test tests/schema-reservas-2a.test.ts`. Expected: PASS, 8 pruebas.

Run: `P test tests/db.test.ts tests/test-db.test.ts tests/seed.test.ts`. Expected: PASS (las migraciones de antes siguen bien).

- [ ] **Step 8: Tipos y estilo.**

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

- [ ] **Step 9: Commit.**

```bash
git add src/db/schema/booking.ts src/db/schema/index.ts drizzle/0016_reservas-2a.sql drizzle/meta tests/schema-reservas-2a.test.ts
git commit -m "Reservas: tablas de clases, paquetes, reservas, lista de espera y pausas (migración 0016)"
```

---

### Task 4: Las decisiones puras

Las funciones que deciden, sin tocar la base. Aquí van los casos borde de la spec (sección 9).

**Files:**
- Create: `src/lib/booking/decide.ts`
- Test: `tests/booking-decide.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-decide.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { bookingWindow, canOffer, cancelKind, coversDate, freezeProblem, milestonesReached, pickPackage, suggestReformer, type PackageView } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';

const pkg = (over: Partial<PackageView> = {}): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], ...over });

describe('qué paquete se usa (reglas 1 y 2)', () => {
  it('cubre la fecha entre su inicio y su vencimiento, los dos incluidos', () => {
    expect(coversDate(pkg(), '2026-11-01')).toBe(true);
    expect(coversDate(pkg(), '2026-11-30')).toBe(true);
    expect(coversDate(pkg(), '2026-10-31')).toBe(false);
    expect(coversDate(pkg(), '2026-12-01')).toBe(false);
  });

  it('no cubre los días de una pausa aceptada', () => {
    const p = pkg({ pauses: [{ from: '2026-11-10', to: '2026-11-12' }] });
    expect(coversDate(p, '2026-11-09')).toBe(true);
    expect(coversDate(p, '2026-11-10')).toBe(false);
    expect(coversDate(p, '2026-11-12')).toBe(false);
    expect(coversDate(p, '2026-11-13')).toBe(true);
  });

  it('con dos paquetes vigentes usa el que vence primero', () => {
    const a = pkg({ id: 'a', expiresOn: '2026-12-15' });
    const b = pkg({ id: 'b', expiresOn: '2026-11-30' });
    expect(pickPackage([a, b], '2026-11-20', {}, R)?.id).toBe('b');
  });

  it('salta el que no tiene clases o no cubre la fecha', () => {
    const vacio = pkg({ id: 'a', balance: 0, expiresOn: '2026-11-25' });
    const bueno = pkg({ id: 'b', expiresOn: '2026-12-15' });
    expect(pickPackage([vacio, bueno], '2026-11-20', {}, R)?.id).toBe('b');
    expect(pickPackage([vacio], '2026-11-20', {}, R)).toBeNull();
    expect(pickPackage([bueno], '2026-12-16', {}, R)).toBeNull();
  });

  it('el Ilimitado da una clase por día', () => {
    const ili = pkg({ id: 'i', classes: null, balance: 0 });
    expect(pickPackage([ili], '2026-11-20', {}, R)?.id).toBe('i');
    expect(pickPackage([ili], '2026-11-20', { i: 1 }, R)).toBeNull();
    expect(pickPackage([ili], '2026-11-20', { i: 1 }, { ilimitadoPorDia: 2 })?.id).toBe('i');
  });

  it('si vencen el mismo día, primero el Ilimitado, que no gasta clases', () => {
    const ili = pkg({ id: 'z', classes: null, balance: 0 });
    const doce = pkg({ id: 'a' });
    expect(pickPackage([doce, ili], '2026-11-20', {}, R)?.id).toBe('z');
    expect(pickPackage([doce, ili], '2026-11-20', { z: 1 }, R)?.id).toBe('a');
  });
});

describe('cuándo se puede reservar (regla 3)', () => {
  const clase = studioInstant('2026-12-02', '07:00');
  it('se abre 7 días de calendario antes', () => {
    expect(bookingWindow(clase, studioInstant('2026-11-24', '23:59'), R)).toBe('aun_no');
    expect(bookingWindow(clase, studioInstant('2026-11-25', '00:00'), R)).toBe('abierta');
  });
  it('se cierra al empezar', () => {
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:59'), R)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '07:00'), R)).toBe('cerrada');
  });
  it('con minutos de cierre, se cierra antes', () => {
    const r = { ...R, cierraMinutos: 30 };
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:29'), r)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:30'), r)).toBe('cerrada');
  });
});

describe('cancelar (regla 4)', () => {
  const clase = studioInstant('2026-12-02', '18:00');
  it('justo a las 6 horas todavía es a tiempo', () => {
    expect(cancelKind(clase, studioInstant('2026-12-02', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(clase, studioInstant('2026-12-02', '12:01'), R)).toBe('tarde');
  });
  it('un minuto antes de empezar es tarde; al empezar ya no se cancela', () => {
    expect(cancelKind(clase, studioInstant('2026-12-02', '17:59'), R)).toBe('tarde');
    expect(cancelKind(clase, studioInstant('2026-12-02', '18:00'), R)).toBe('ya_empezo');
  });
});

describe('lista de espera (regla 7)', () => {
  const clase = studioInstant('2026-12-02', '18:00');
  it('se ofrece mientras falten más de 60 minutos', () => {
    expect(canOffer(clase, studioInstant('2026-12-02', '16:59'), R)).toBe(true);
    expect(canOffer(clase, studioInstant('2026-12-02', '17:00'), R)).toBe(false);
  });
});

describe('reformer sugerido (regla 11)', () => {
  const todos = [1, 2, 3, 4, 5];
  it('la primera vez, el libre más cercano al centro', () => {
    expect(suggestReformer(todos, {}, todos)).toBe(3);
    expect(suggestReformer([1, 2, 4, 5], {}, todos)).toBe(2);
    expect(suggestReformer([1, 5], {}, todos)).toBe(1);
  });
  it('después, el que más ha usado; si está ocupado, el más cercano', () => {
    expect(suggestReformer(todos, { 4: 6, 2: 1 }, todos)).toBe(4);
    expect(suggestReformer([1, 2, 3, 5], { 4: 6 }, todos)).toBe(3);
    expect(suggestReformer([1, 2], { 4: 6 }, todos)).toBe(2);
  });
  it('sin lugares no sugiere nada', () => {
    expect(suggestReformer([], { 4: 6 }, todos)).toBeNull();
  });
});

describe('congelar (regla 8)', () => {
  const base = { pkg: pkg({ expiresOn: '2026-12-15' }), from: '2026-11-26', to: '2026-12-02', today: '2026-11-23', usedDays: 0, hasOpen: false };
  it('acepta una pausa de 7 días dentro del paquete', () => {
    expect(freezeProblem(base, R)).toBeNull();
  });
  it('acepta exactamente los 15 días y no 16', () => {
    expect(freezeProblem({ ...base, to: '2026-12-10' }, R)).toBeNull();
    expect(freezeProblem({ ...base, to: '2026-12-11' }, R)).toBe('Puedes pausar hasta 15 días.');
  });
  it('cuenta los días ya usados', () => {
    expect(freezeProblem({ ...base, usedDays: 10 }, R)).toBe('Te quedan 5 días de pausa en este paquete.');
    expect(freezeProblem({ ...base, usedDays: 15 }, R)).toBe('Ya usaste tus 15 días de pausa.');
  });
  it('no con otra solicitud en revisión, ni con el paquete vencido', () => {
    expect(freezeProblem({ ...base, hasOpen: true }, R)).toBe('Ya tienes una solicitud en revisión.');
    expect(freezeProblem({ ...base, pkg: pkg({ expiresOn: '2026-11-22' }) }, R)).toBe('Tu paquete ya venció, así que no se puede pausar.');
  });
  it('puede empezar el día en que vence, no después', () => {
    expect(freezeProblem({ ...base, from: '2026-12-15', to: '2026-12-16' }, R)).toBeNull();
    expect(freezeProblem({ ...base, from: '2026-12-16', to: '2026-12-17' }, R)).toBe('La pausa tiene que empezar antes de que venza tu paquete.');
  });
  it('revisa las fechas', () => {
    expect(freezeProblem({ ...base, from: '2026-11-22' }, R)).toBe('Elige fechas de hoy en adelante.');
    expect(freezeProblem({ ...base, from: '2026-12-02', to: '2026-11-26' }, R)).toBe('Revisa las fechas: el último día va después del primero.');
  });
  it('no se cruza con otra pausa del mismo paquete', () => {
    const p = pkg({ expiresOn: '2026-12-15', pauses: [{ from: '2026-12-01', to: '2026-12-03' }] });
    expect(freezeProblem({ ...base, pkg: p, usedDays: 3 }, R)).toBe('Esas fechas se cruzan con otra pausa de este paquete.');
  });
});

describe('metas (regla 12)', () => {
  it('da las metas que se cruzan al pasar de un número a otro', () => {
    expect(milestonesReached(0, 1, R.metas)).toEqual([1]);
    expect(milestonesReached(9, 10, R.metas)).toEqual([10]);
    expect(milestonesReached(10, 11, R.metas)).toEqual([]);
    expect(milestonesReached(8, 26, R.metas)).toEqual([10, 25]);
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-decide.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/decide`.

- [ ] **Step 3: Escribir `src/lib/booking/decide.ts`.**

```ts
import type { BookingRules } from './rules';
import { daysBetween, studioDate } from './time';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Un paquete como lo necesitan las decisiones: su saldo ya sumado y sus pausas aceptadas. */
export type PackageView = {
  id: string;
  /** Vacío = ilimitado. */
  classes: number | null;
  startsOn: string;
  expiresOn: string;
  balance: number;
  pauses: { from: string; to: string }[];
};

/** ¿El paquete sirve para una clase de esa fecha? Dentro de su vigencia y fuera de sus pausas. */
export function coversDate(p: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>, date: string): boolean {
  return p.startsOn <= date && date <= p.expiresOn && !p.pauses.some((x) => x.from <= date && date <= x.to);
}

/**
 * Reglas 1 y 2: el paquete con el que se reserva una clase de esa fecha, o null si no hay.
 * `usedThatDay` dice cuántas clases lleva ese día cada paquete (solo importa para el Ilimitado).
 */
export function pickPackage(packages: PackageView[], date: string, usedThatDay: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>): PackageView | null {
  const ok = packages.filter((p) => coversDate(p, date) && (p.classes === null ? (usedThatDay[p.id] ?? 0) < rules.ilimitadoPorDia : p.balance > 0));
  // El que vence primero; si empatan, el Ilimitado (no gasta clases); luego por id, para que siempre salga el mismo.
  ok.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || Number(a.classes !== null) - Number(b.classes !== null) || a.id.localeCompare(b.id));
  return ok[0] ?? null;
}

export type BookingWindow = 'abierta' | 'aun_no' | 'cerrada';

/** Regla 3: se abre N días de calendario antes y se cierra M minutos antes de empezar. */
export function bookingWindow(startsAt: Date, now: Date, rules: Pick<BookingRules, 'abreDias' | 'cierraMinutos'>): BookingWindow {
  if (now.getTime() >= startsAt.getTime() - rules.cierraMinutos * MIN) return 'cerrada';
  return daysBetween(studioDate(now), studioDate(startsAt)) <= rules.abreDias ? 'abierta' : 'aun_no';
}

export type CancelKind = 'a_tiempo' | 'tarde' | 'ya_empezo';

/** Regla 4: a tiempo hasta N horas antes (incluida esa hora exacta); después, tarde. */
export function cancelKind(startsAt: Date, now: Date, rules: Pick<BookingRules, 'cancelarHoras'>): CancelKind {
  const left = startsAt.getTime() - now.getTime();
  if (left <= 0) return 'ya_empezo';
  return left >= rules.cancelarHoras * HOUR ? 'a_tiempo' : 'tarde';
}

/** Regla 7: un lugar libre se ofrece a la lista de espera mientras falten más de N minutos. */
export function canOffer(startsAt: Date, now: Date, rules: Pick<BookingRules, 'esperaDejaDeOfrecerMinutos'>): boolean {
  return startsAt.getTime() - now.getTime() > rules.esperaDejaDeOfrecerMinutos * MIN;
}

/**
 * Regla 11: el reformer que se le propone. El que más ha usado si está libre; si no, el libre más
 * cercano a ese. La primera vez, el libre más cercano al centro del salón.
 */
export function suggestReformer(free: number[], timesUsed: Record<number, number>, inUse: number[]): number | null {
  if (free.length === 0) return null;
  const nearest = (target: number) => [...free].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0];
  const used = Object.entries(timesUsed)
    .map(([n, c]) => [Number(n), c] as const)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (used.length > 0) return nearest(used[0][0]);
  const sorted = [...inUse].sort((a, b) => a - b);
  return nearest(sorted.length > 0 ? sorted[Math.floor((sorted.length - 1) / 2)] : free[0]);
}

/** Regla 8: por qué no se puede pedir esta pausa, o null si sí se puede. Los días cuentan los dos extremos. */
export function freezeProblem(
  p: { pkg: Pick<PackageView, 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean },
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (p.hasOpen) return 'Ya tienes una solicitud en revisión.';
  if (p.pkg.expiresOn < p.today) return 'Tu paquete ya venció, así que no se puede pausar.';
  if (p.to < p.from) return 'Revisa las fechas: el último día va después del primero.';
  if (p.from < p.today) return 'Elige fechas de hoy en adelante.';
  if (p.from > p.pkg.expiresOn) return 'La pausa tiene que empezar antes de que venza tu paquete.';
  if (p.pkg.pauses.some((x) => x.from <= p.to && p.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  const left = rules.pausaDiasMax - p.usedDays;
  if (left <= 0) return `Ya usaste tus ${rules.pausaDiasMax} días de pausa.`;
  if (daysBetween(p.from, p.to) + 1 > left) return left === rules.pausaDiasMax ? `Puedes pausar hasta ${rules.pausaDiasMax} días.` : `Te quedan ${left} días de pausa en este paquete.`;
  return null;
}

/** Regla 12: las metas que se alcanzan al pasar de `before` a `after` clases tomadas. */
export function milestonesReached(before: number, after: number, metas: number[]): number[] {
  return metas.filter((m) => m > before && m <= after).sort((a, b) => a - b);
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-decide.test.ts`. Expected: PASS, 23 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/decide.ts tests/booking-decide.test.ts
git commit -m "Reservas: las decisiones puras (paquete, ventana, cancelar, sugerido, pausa, metas)"
```

> **Corrección tras la revisión (2026-11-25, commit `5a0ddf6`).** El código de arriba tenía dos huecos; el de la rama ya los cierra (25 pruebas):
> - `freezeProblem` recibe también `startsOn` y no acepta una pausa que empiece antes que el paquete («Tu pausa tiene que empezar cuando ya empezó tu paquete.»). Si no, al aceptarla se recorría el vencimiento con días que nunca fueron del paquete.
> - En `pickPackage`, el tope del Ilimitado es por alumna: se suman las clases del día de todos sus Ilimitados. Las clases tomadas con un paquete que cuenta clases no gastan el día del Ilimitado.
> - El tercer parámetro de `suggestReformer` se llama `inService` (todos los reformers en uso del salón, libres u ocupados).

---

### Task 5: La base de las operaciones, los paquetes y la bandeja

Lo que comparten todas las operaciones: quién actúa, los errores, los bloqueos, las lecturas, los movimientos y los avisos. Más la primera operación: dar un paquete.

**Orden de los bloqueos (para todas las tareas):** primero las clases, por id de menor a mayor; después la alumna. Nunca al revés.

**Files:**
- Create: `src/lib/booking/notices.ts`
- Create: `src/lib/booking/core.ts`
- Create: `src/lib/booking/packages.ts`
- Create: `tests/helpers/booking.ts`
- Test: `tests/booking-packages.test.ts`

- [ ] **Step 1: Ayudas de prueba.** Crear `tests/helpers/booking.ts`:

```ts
import { randomUUID } from 'node:crypto';
import type { Db } from '@/db';
import { classSession, packageType, reformer, student, teamMember } from '@/db/schema';
import { studioInstant } from '@/lib/booking/time';

export const SISTEMA = { kind: 'sistema' } as const;
export const alumna = (id: string) => ({ kind: 'alumna', id }) as const;
/** Un instante en hora de Cancún: at('2026-11-23', '10:00'). */
export const at = studioInstant;

export type Studio = { coachId: string; reformers: { id: string; number: number }[] };

/** Un estudio de prueba: una coach, 5 reformers y cuatro tipos de paquete ('muestra', '12', '3', 'ilimitado'), todos de 30 días. */
export async function makeStudio(db: Db): Promise<Studio> {
  const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
  const reformers = await db
    .insert(reformer)
    .values([1, 2, 3, 4, 5].map((number) => ({ number })))
    .returning({ id: reformer.id, number: reformer.number });
  await db.insert(packageType).values([
    { key: 'muestra', name: 'Clase muestra', priceCents: 15000, classes: 1, validityDays: 30, isTrial: true, sortOrder: 1 },
    { key: '12', name: '12 clases', priceCents: 210000, classes: 12, validityDays: 30, recommended: true, sortOrder: 2 },
    { key: '3', name: '3 clases', priceCents: 60000, classes: 3, validityDays: 30, sortOrder: 3 },
    { key: 'ilimitado', name: 'Ilimitado', priceCents: 340000, classes: null, validityDays: 30, sortOrder: 4 },
  ]);
  return { coachId: coach.id, reformers: reformers.sort((a, b) => a.number - b.number) };
}

export async function makeStudent(db: Db, name = 'Sofía'): Promise<string> {
  const id = randomUUID();
  await db.insert(student).values({ id, name, email: `${id}@prueba.mx` });
  return id;
}

/** Una clase de 50 minutos en esa fecha y hora de Cancún. */
export async function makeClass(db: Db, studio: Studio, date: string, time: string): Promise<string> {
  const [row] = await db.insert(classSession).values({ localDate: date, startsAt: studioInstant(date, time), durationMinutes: 50, coachId: studio.coachId }).returning({ id: classSession.id });
  return row.id;
}
```

- [ ] **Step 2: Prueba que falla.** Crear `tests/booking-packages.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { creditMovement, freezeRequest, student, studentNotification, studentPackage } from '@/db/schema';
import { balanceOf, loadPackages, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';

let db: Db;
let sofia: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  sofia = await makeStudent(db);
});

describe('dar un paquete', () => {
  it('empieza hoy, vence a los días de su vigencia y deja el movimiento de alta', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p).toMatchObject({ name: '12 clases', classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', origin: 'script' });
    const moves = await db.select().from(creditMovement);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ packageId: id, delta: 12, reason: 'alta', actorKind: 'sistema', actorId: null });
    expect(await balanceOf(db, id)).toBe(12);
  });

  it('puede empezar otro día', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12', startsOn: '2026-12-01' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.expiresOn).toBe('2026-12-31');
  });

  it('el Ilimitado no cuenta clases', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.classes).toBeNull();
    expect(await balanceOf(db, id)).toBe(0);
  });

  it('la clase muestra es una sola vez', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW);
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW)).rejects.toThrow('La clase muestra es una sola vez.');
  });

  it('no existe el paquete o la alumna', async () => {
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'nada' }, NOW)).rejects.toThrow('Ese paquete no existe.');
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW)).rejects.toThrow('No encontramos tu cuenta.');
  });
});

describe('lo que leen las reglas', () => {
  it('cada paquete trae su saldo y sus pausas aceptadas', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await db.insert(freezeRequest).values([
      { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-03', reason: 'viaje', status: 'aceptada' },
      { packageId: id, studentId: sofia, fromDate: '2026-12-10', toDate: '2026-12-11', reason: 'viaje', status: 'retirada' },
    ]);
    expect(await loadPackages(db, sofia)).toEqual([{ id, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', balance: 12, pauses: [{ from: '2026-12-01', to: '2026-12-03' }] }]);
  });
});

describe('la bandeja', () => {
  it('el mismo aviso no se repite', async () => {
    await db.transaction(async (tx) => {
      await notifyStudent(tx, sofia, notices.meta(10, 25));
      await notifyStudent(tx, sofia, notices.meta(10, 25));
    });
    const rows = await db.select().from(studentNotification);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'meta', title: 'Llegaste a 10 clases', body: 'La que sigue: 25', href: '/mis-clases/camino', dedupeKey: 'meta:10' });
  });

  it('la primera clase se dice distinto', () => {
    expect(notices.meta(1, 10).title).toBe('Tomaste tu primera clase');
    expect(notices.meta(100, null).body).toBe('');
  });
});
```

- [ ] **Step 3: Correr y ver que falla.**

Run: `P test tests/booking-packages.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/core`.

- [ ] **Step 4: Escribir `src/lib/booking/notices.ts`.** Los textos salen de la pantalla `avisos11` del prototipo.

```ts
import { dayMonth } from './time';

export type NoticeKind =
  | 'reserva_hecha'
  | 'reserva_cambiada'
  | 'recordatorio'
  | 'lugar_liberado'
  | 'tiempo_acabado'
  | 'clase_cancelada'
  | 'pausa_aceptada'
  | 'pausa_no_aceptada'
  | 'paquete_vence'
  | 'pocas_clases'
  | 'meta';

/** Un aviso listo para la bandeja. `dedupeKey` impide que el mismo aviso entre dos veces. */
export type Notice = { kind: NoticeKind; title: string; body: string; href: string; dedupeKey: string };

/** Cómo se nombra una clase en un aviso: "Lun 23 nov · 6:00 PM", "6:00 PM" y el nombre de la coach. */
export type ClassLabel = { when: string; time: string; coach: string };

export const notices = {
  reservaHecha: (bookingId: string, c: ClassLabel, reformerNumber: number): Notice => ({
    kind: 'reserva_hecha',
    title: 'Reserva confirmada',
    body: `${c.when} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `reserva:${bookingId}`,
  }),
  reservaCambiada: (bookingId: string, c: ClassLabel, reformerNumber: number, now: Date): Notice => ({
    kind: 'reserva_cambiada',
    title: 'Cambiaste tu reserva',
    body: `${c.when} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `cambio:${bookingId}:${now.getTime()}`,
  }),
  recordatorio: (bookingId: string, c: ClassLabel, reformerNumber: number): Notice => ({
    kind: 'recordatorio',
    title: 'Tu clase es hoy',
    body: `${c.time} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `recordatorio:${bookingId}`,
  }),
  lugarLiberado: (entryId: string, classId: string, c: ClassLabel): Notice => ({
    kind: 'lugar_liberado',
    title: 'Se liberó tu lugar',
    body: `${c.when} con ${c.coach}`,
    href: `/clase/${classId}`,
    dedupeKey: `liberado:${entryId}`,
  }),
  tiempoAcabado: (entryId: string, classId: string, c: ClassLabel): Notice => ({
    kind: 'tiempo_acabado',
    title: 'Se acabó el tiempo',
    body: `${c.when} con ${c.coach}`,
    href: `/clase/${classId}`,
    dedupeKey: `tiempo:${entryId}`,
  }),
  claseCancelada: (bookingId: string, c: ClassLabel): Notice => ({
    kind: 'clase_cancelada',
    title: 'El estudio canceló tu clase',
    body: `${c.when} con ${c.coach}. La clase regresó a tu paquete.`,
    href: '/mis-clases',
    dedupeKey: `cancelada:${bookingId}`,
  }),
  pausaAceptada: (requestId: string, from: string, to: string, newExpiry: string): Notice => ({
    kind: 'pausa_aceptada',
    title: 'Tu paquete está en pausa',
    body: `Del ${dayMonth(from)} al ${dayMonth(to)}. Ahora vence el ${dayMonth(newExpiry)}.`,
    href: '/mis-clases',
    dedupeKey: `pausa:${requestId}`,
  }),
  pausaNoAceptada: (requestId: string): Notice => ({
    kind: 'pausa_no_aceptada',
    title: 'No se pudo pausar tu paquete',
    body: 'Tu paquete sigue igual.',
    href: '/mis-clases',
    dedupeKey: `pausa:${requestId}`,
  }),
  /** `left` vacío = Ilimitado. La clave lleva la fecha: si una pausa recorre el vencimiento, vuelve a avisar. */
  paqueteVence: (packageId: string, expiresOn: string, left: number | null, total: number | null): Notice => ({
    kind: 'paquete_vence',
    title: `Tu paquete vence el ${dayMonth(expiresOn)}`,
    body: left === null ? 'Aprovecha tus clases.' : `Te quedan ${left} de ${total} clases`,
    href: '/paquetes',
    dedupeKey: `vence:${packageId}:${expiresOn}`,
  }),
  pocasClases: (packageId: string, left: number): Notice => ({
    kind: 'pocas_clases',
    title: `Te quedan ${left} clases`,
    body: 'Renueva cuando quieras.',
    href: '/paquetes',
    dedupeKey: `pocas:${packageId}`,
  }),
  meta: (n: number, next: number | null): Notice => ({
    kind: 'meta',
    title: n === 1 ? 'Tomaste tu primera clase' : `Llegaste a ${n} clases`,
    body: next ? `La que sigue: ${next}` : '',
    href: '/mis-clases/camino',
    dedupeKey: `meta:${n}`,
  }),
};
```

- [ ] **Step 5: Escribir `src/lib/booking/core.ts`.**

```ts
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, reformer, student, studentNotification, studentPackage, teamMember, waitlistEntry } from '@/db/schema';
import { UserFacingError, isConcurrencyFailure, isUniqueViolation } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { pickPackage, suggestReformer, type PackageView } from './decide';
import type { ClassLabel, Notice } from './notices';
import type { BookingRules } from './rules';
import { dayLabelShort, studioTime, timeLabel } from './time';

/** Quién hace la operación: la alumna, alguien del equipo (2B) o el sistema (el reloj y los scripts). */
export type BookingActor = { kind: 'alumna'; id: string } | { kind: 'equipo'; id: string } | { kind: 'sistema' };
export const actorId = (a: BookingActor): string | null => (a.kind === 'sistema' ? null : a.id);

/** El reformer que quería ya no está libre: la pantalla le pide elegir otro. */
export class PlaceTakenError extends UserFacingError {
  constructor() {
    super('Alguien acaba de tomar ese lugar. Elige otro.');
    this.name = 'PlaceTakenError';
  }
}

/** No queda ningún lugar: la pantalla ofrece la lista de espera. */
export class ClassFullError extends UserFacingError {
  constructor() {
    super('Esta clase está llena.');
    this.name = 'ClassFullError';
  }
}

/** No tiene una clase disponible para esa fecha: la pantalla ofrece «Ver paquetes». */
export class NoCreditError extends UserFacingError {
  constructor(message = 'No te quedan clases para este día.') {
    super(message);
    this.name = 'NoCreditError';
  }
}

/** Estados de una reserva que ocupan su reformer. */
export const HOLDING = ['reservada', 'tomada', 'falta'];
/** Estados que gastan la clase del día en el Ilimitado: los de arriba y la cancelada tarde. */
export const USES_DAY = [...HOLDING, 'cancelada_tarde'];

export type ClassRow = typeof classSession.$inferSelect;
export type BookingRow = typeof booking.$inferSelect;

/**
 * Una operación de reservas: una transacción que se repite si Postgres la corta por un cruce con otra.
 * Con `placeTaken`, un choque con los índices únicos sale como «lugar tomado».
 */
export async function inBookingTx<T>(db: Db, fn: (tx: Tx) => Promise<T>, opts: { placeTaken?: boolean } = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (err) {
      if (isConcurrencyFailure(err) && attempt < 3) continue;
      if (opts.placeTaken && isUniqueViolation(err)) throw new PlaceTakenError();
      throw err;
    }
  }
}

/** Bloquea la clase hasta que termine la transacción. Toda operación sobre una clase empieza aquí. */
export async function lockClass(tx: Tx, classId: string): Promise<ClassRow> {
  const [row] = isUuid(classId) ? await tx.select().from(classSession).where(eq(classSession.id, classId)).for('update') : [];
  if (!row) throw new UserFacingError('Esa clase ya no está en el horario.');
  return row;
}

/** Bloquea varias clases, siempre en el mismo orden, para que dos operaciones no se esperen entre sí. */
export async function lockClasses(tx: Tx, classIds: string[]): Promise<Map<string, ClassRow>> {
  const out = new Map<string, ClassRow>();
  for (const id of [...new Set(classIds)].sort()) out.set(id, await lockClass(tx, id));
  return out;
}

/** Bloquea a la alumna: así dos operaciones suyas a la vez no gastan la misma clase. Va después de las clases. */
export async function lockStudent(tx: Tx, studentId: string) {
  const [row] = await tx.select({ id: student.id, name: student.name, active: student.active }).from(student).where(eq(student.id, studentId)).for('update');
  if (!row || !row.active) throw new UserFacingError('No encontramos tu cuenta.');
  return row;
}

/** Los paquetes de la alumna con su saldo (la suma de sus movimientos) y sus pausas aceptadas. */
export async function loadPackages(db: DbOrTx, studentId: string): Promise<PackageView[]> {
  const pkgs = await db
    .select({ id: studentPackage.id, classes: studentPackage.classes, startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn })
    .from(studentPackage)
    .where(eq(studentPackage.studentId, studentId));
  if (pkgs.length === 0) return [];
  const sums = await db
    .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(eq(creditMovement.studentId, studentId))
    .groupBy(creditMovement.packageId);
  const pauses = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate })
    .from(freezeRequest)
    .where(and(eq(freezeRequest.studentId, studentId), eq(freezeRequest.status, 'aceptada')));
  const balance = new Map(sums.map((s) => [s.packageId, s.total]));
  return pkgs.map((p) => ({ ...p, balance: balance.get(p.id) ?? 0, pauses: pauses.filter((x) => x.packageId === p.id).map(({ from, to }) => ({ from, to })) }));
}

/** El saldo de un paquete: la suma de sus movimientos. */
export async function balanceOf(db: DbOrTx, packageId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(eq(creditMovement.packageId, packageId));
  return row.total;
}

/** Cuántas clases lleva ese día cada paquete de la alumna (para el Ilimitado). `exceptBookingId` deja fuera una reserva. */
export async function usedThatDay(db: DbOrTx, studentId: string, localDate: string, exceptBookingId?: string): Promise<Record<string, number>> {
  const rows = await db
    .select({ packageId: booking.packageId, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(classSession.localDate, localDate), inArray(booking.status, USES_DAY), exceptBookingId ? ne(booking.id, exceptBookingId) : undefined))
    .groupBy(booking.packageId);
  return Object.fromEntries(rows.map((r) => [r.packageId, r.n]));
}

/** El paquete con el que la alumna puede tomar una clase de esa fecha (reglas 1 y 2), o null si no tiene. */
export async function availablePackage(db: DbOrTx, studentId: string, localDate: string, rules: Pick<BookingRules, 'ilimitadoPorDia'>): Promise<PackageView | null> {
  return pickPackage(await loadPackages(db, studentId), localDate, await usedThatDay(db, studentId, localDate), rules);
}

/** Los reformers en uso que nadie tiene en esa clase: ni reservados ni apartados por una oferta. En orden. */
export async function freeReformers(db: DbOrTx, classId: string): Promise<{ id: string; number: number }[]> {
  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(reformer.number);
  const taken = await db
    .select({ id: booking.reformerId })
    .from(booking)
    .where(and(eq(booking.classId, classId), inArray(booking.status, HOLDING)));
  const held = await db
    .select({ id: waitlistEntry.reformerId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida')));
  const busy = new Set([...taken, ...held].map((r) => r.id));
  return all.filter((r) => !busy.has(r.id));
}

/** El número de un reformer. */
export async function reformerNumber(db: DbOrTx, reformerId: string): Promise<number> {
  const [row] = await db.select({ number: reformer.number }).from(reformer).where(eq(reformer.id, reformerId));
  return row.number;
}

/** Cuántas veces ha usado la alumna cada reformer (por número). */
export async function reformerUse(db: DbOrTx, studentId: string): Promise<Record<number, number>> {
  const rows = await db
    .select({ number: reformer.number, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada'])))
    .groupBy(reformer.number);
  return Object.fromEntries(rows.map((r) => [r.number, r.n]));
}

/**
 * El reformer para una reserva nueva: el que pidió, si sigue libre, o el sugerido (regla 11).
 * Lanza ClassFullError si no queda ninguno y PlaceTakenError si el que pidió ya no está.
 */
export async function chooseReformer(tx: Tx, classId: string, studentId: string, wantedId?: string): Promise<{ id: string; number: number }> {
  const free = await freeReformers(tx, classId);
  if (free.length === 0) throw new ClassFullError();
  if (wantedId) {
    const wanted = free.find((r) => r.id === wantedId);
    if (!wanted) throw new PlaceTakenError();
    return wanted;
  }
  const inUse = await tx.select({ number: reformer.number }).from(reformer).where(eq(reformer.inUse, true));
  const n = suggestReformer(
    free.map((r) => r.number),
    await reformerUse(tx, studentId),
    inUse.map((r) => r.number),
  );
  return free.find((r) => r.number === n) ?? free[0];
}

export type MovementReason = 'alta' | 'reserva' | 'cancelacion' | 'cancelacion_tarde' | 'cambio' | 'pausa' | 'clase_cancelada' | 'devolucion' | 'ajuste';

/** Anota un movimiento de clases. En el Ilimitado el movimiento queda en 0: no cuenta clases, pero deja el rastro. */
export async function addMovement(
  tx: Tx,
  actor: BookingActor,
  m: { pkg: { id: string; classes: number | null }; studentId: string; delta: number; reason: MovementReason; bookingId?: string; note?: string },
) {
  await tx.insert(creditMovement).values({
    packageId: m.pkg.id,
    studentId: m.studentId,
    delta: m.pkg.classes === null ? 0 : m.delta,
    reason: m.reason,
    bookingId: m.bookingId ?? null,
    actorKind: actor.kind,
    actorId: actorId(actor),
    note: m.note ?? null,
  });
}

/** El paquete de una reserva, con lo que piden los movimientos. */
export async function packageOf(db: DbOrTx, packageId: string): Promise<{ id: string; classes: number | null; expiresOn: string }> {
  const [row] = await db.select({ id: studentPackage.id, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, packageId));
  return row;
}

/**
 * Deja un aviso en la bandeja de la alumna, en la misma transacción que lo causa.
 * Si ya estaba, no lo repite. Devuelve true si lo puso.
 */
export async function notifyStudent(tx: DbOrTx, studentId: string, n: Notice): Promise<boolean> {
  const rows = await tx
    .insert(studentNotification)
    .values({ studentId, ...n })
    .onConflictDoNothing({ target: [studentNotification.studentId, studentNotification.dedupeKey] })
    .returning({ id: studentNotification.id });
  return rows.length > 0;
}

/** Cómo se nombra una clase en un aviso. */
export async function classLabel(db: DbOrTx, cls: Pick<ClassRow, 'localDate' | 'startsAt' | 'coachId'>): Promise<ClassLabel> {
  const [coach] = await db.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, cls.coachId));
  const time = timeLabel(studioTime(cls.startsAt));
  return { when: `${dayLabelShort(cls.localDate)} · ${time}`, time, coach: coach?.name ?? 'tu coach' };
}

/** De qué clase es una reserva de la alumna. Lectura sin bloqueo, solo para saber qué clase bloquear. */
export async function classOfBooking(db: DbOrTx, bookingId: string, studentId: string): Promise<string> {
  const [row] = isUuid(bookingId)
    ? await db
        .select({ classId: booking.classId })
        .from(booking)
        .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId)))
    : [];
  if (!row) throw new UserFacingError('No encontramos esa reserva.');
  return row.classId;
}

/** La reserva de la alumna, bloqueada y todavía en pie. Con la clase ya bloqueada. */
export async function lockOwnBooking(tx: Tx, bookingId: string, studentId: string): Promise<BookingRow> {
  const [row] = await tx
    .select()
    .from(booking)
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId)))
    .for('update');
  if (!row || row.status !== 'reservada') throw new UserFacingError('No encontramos esa reserva.');
  return row;
}
```

- [ ] **Step 6: Escribir `src/lib/booking/packages.ts`.**

```ts
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, inBookingTx, lockStudent, type BookingActor } from './core';
import { addDays, studioDate } from './time';

/**
 * Le da un paquete a una alumna. En el 2a lo usan el script y las pruebas; recepción (2B) y el pago (3) llamarán a esta misma.
 * Empieza hoy (o en `startsOn`) y vence a los días de su vigencia: del 23 de noviembre, 30 días, al 23 de diciembre.
 */
export async function grantPackage(db: Db, actor: BookingActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  return inBookingTx(db, async (tx) => {
    await lockStudent(tx, input.studentId);
    const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    if (!type) throw new UserFacingError('Ese paquete no existe.');
    if (type.isTrial) {
      const before = await tx
        .select({ id: studentPackage.id })
        .from(studentPackage)
        .where(and(eq(studentPackage.studentId, input.studentId), eq(studentPackage.typeId, type.id)))
        .limit(1);
      if (before.length > 0) throw new UserFacingError('La clase muestra es una sola vez.');
    }
    const startsOn = input.startsOn ?? studioDate(now);
    const [pkg] = await tx
      .insert(studentPackage)
      .values({
        studentId: input.studentId,
        typeId: type.id,
        name: type.name,
        classes: type.classes,
        startsOn,
        expiresOn: addDays(startsOn, type.validityDays),
        origin: actor.kind === 'equipo' ? 'recepcion' : 'script',
        createdBy: actor.kind === 'equipo' ? actor.id : null,
      })
      .returning({ id: studentPackage.id, classes: studentPackage.classes });
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: type.classes ?? 0, reason: 'alta' });
    return pkg.id;
  });
}
```

- [ ] **Step 7: Correr y ver que pasa.**

Run: `P test tests/booking-packages.test.ts`. Expected: PASS, 8 pruebas.

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

- [ ] **Step 8: Commit.**

```bash
git add src/lib/booking/notices.ts src/lib/booking/core.ts src/lib/booking/packages.ts tests/helpers/booking.ts tests/booking-packages.test.ts
git commit -m "Reservas: base de las operaciones, dar un paquete y la bandeja de avisos"
```

> **Corrección tras la revisión (2026-11-25, commits `3a9e64e` y `25d75ca`).** `core.ts` cambió respecto al código de arriba:
> - `lockClass`, `lockStudent` y `lockOwnBooking` bloquean con `for('no key update')`. Con `for('update')`, dos alumnas que se avisan entre sí (un lugar que se libera y se le ofrece a la otra) podían trabarse, porque cada llave foránea pide `FOR KEY SHARE` sobre la fila a la que apunta.
> - `inBookingTx` espera entre 10 y 50 ms entre intentos y, si los tres fallan, lanza `UserFacingError(CONCURRENT_CHANGE)` en vez del error de la base.
> - Solo el choque en `booking_class_reformer_idx` se vuelve «Alguien acaba de tomar ese lugar» (`pgConstraint` lee el nombre del índice).
> - Nuevo `assertActsFor(actor, studentId, mensaje?)`: una alumna solo actúa por sí misma. **Cada operación de las tareas 6 a 10 que recibe `studentId` lo llama al empezar.**
> - Avisos en singular cuando queda 1 clase. Pruebas nuevas en `tests/booking-core.test.ts`.

---

### Task 6: Reservar

**Files:**
- Create: `src/lib/booking/book.ts`
- Test: `tests/booking-book.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-book.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, reformer, studentNotification } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { ClassFullError, NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '07:00');
});

const reformerId = (n: number) => studio.reformers[n - 1].id;

describe('reservar', () => {
  it('aparta el reformer sugerido, descuenta una clase y deja el aviso', async () => {
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(3);
    expect(r.packageId).toBe(pkg);
    expect(await balanceOf(db, pkg)).toBe(11);
    const [b] = await db.select().from(booking).where(eq(booking.id, r.bookingId));
    expect(b).toMatchObject({ studentId: sofia, classId: cls, status: 'reservada' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, r.bookingId));
    expect(m).toMatchObject({ delta: -1, reason: 'reserva', actorKind: 'alumna', actorId: sofia });
    const [n] = await db.select().from(studentNotification);
    expect(n).toMatchObject({ kind: 'reserva_hecha', title: 'Reserva confirmada', body: 'Mié 25 nov · 7:00 AM con Gaby · Reformer 3' });
  });

  it('respeta el reformer que eligió', async () => {
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r.reformerNumber).toBe(5);
  });

  it('si otra tomó ese reformer, avisa del lugar tomado y no descuenta', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    const pkgM = await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(3) }, NOW);
    await expect(book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: reformerId(3) }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
    expect(await balanceOf(db, pkgM)).toBe(12);
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(2);
  });

  it('un reformer fuera de uso no se puede reservar', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId(5)));
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(5) }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
  });

  it('con los 5 lugares tomados, la clase está llena', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await makeStudent(db, `Alumna ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toBeInstanceOf(ClassFullError);
  });

  it('sin paquete no reserva', async () => {
    const nueva = await makeStudent(db, 'Nueva');
    await expect(book(db, alumna(nueva), { studentId: nueva, classId: cls }, NOW)).rejects.toBeInstanceOf(NoCreditError);
  });

  it('no reserva una clase fuera de la vigencia de su paquete', async () => {
    const lejos = await makeClass(db, studio, '2026-12-24', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, at('2026-12-20', '10:00'))).rejects.toBeInstanceOf(NoCreditError);
  });

  it('el Ilimitado reserva una clase por día y no cuenta clases', async () => {
    const vero = await makeStudent(db, 'Vero');
    const ili = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const tarde = await makeClass(db, studio, '2026-11-25', '18:00');
    const otroDia = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await expect(book(db, alumna(vero), { studentId: vero, classId: tarde }, NOW)).rejects.toBeInstanceOf(NoCreditError);
    await book(db, alumna(vero), { studentId: vero, classId: otroDia }, NOW);
    expect(await balanceOf(db, ili)).toBe(0);
  });

  it('con dos paquetes usa el que vence primero', async () => {
    const tres = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(r.packageId).toBe(tres);
    expect(await balanceOf(db, tres)).toBe(2);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('avisa una vez cuando le quedan 2 clases', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const rows = await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana));
    expect(rows.map((n) => n.kind).sort()).toEqual(['pocas_clases', 'reserva_hecha']);
    expect(rows.find((n) => n.kind === 'pocas_clases')?.title).toBe('Te quedan 2 clases');
  });

  it('no reserva dos veces la misma clase', async () => {
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('Ya tienes lugar en esta clase.');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('todavía no abre, ya empezó o la canceló el estudio', async () => {
    const lejos = await makeClass(db, studio, '2026-12-02', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '07:00'))).rejects.toThrow('Esta clase ya empezó.');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('una clase que no existe', async () => {
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: 'no-es-un-id' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-book.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/book`.

- [ ] **Step 3: Escribir `src/lib/booking/book.ts`.**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import {
  HOLDING,
  NoCreditError,
  addMovement,
  availablePackage,
  chooseReformer,
  classLabel,
  inBookingTx,
  lockClass,
  lockStudent,
  notifyStudent,
  type BookingActor,
  type ClassRow,
} from './core';
import { bookingWindow, type PackageView } from './decide';
import { notices } from './notices';
import { getBookingRules, type BookingRules } from './rules';

export type BookResult = { bookingId: string; reformerId: string; reformerNumber: number; packageId: string };

/** La clase sigue en pie y dentro de su ventana para reservar (regla 3). */
export function assertBookable(cls: ClassRow, now: Date, rules: BookingRules) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  const window = bookingWindow(cls.startsAt, now, rules);
  if (window === 'cerrada') throw new UserFacingError('Esta clase ya empezó.');
  if (window === 'aun_no') throw new UserFacingError(`Esta clase se abre ${rules.abreDias} días antes.`);
}

/** La alumna todavía no tiene lugar en esa clase. */
export async function assertNotBooked(tx: Tx, studentId: string, classId: string) {
  const mine = await tx
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));
  if (mine.length > 0) throw new UserFacingError('Ya tienes lugar en esta clase.');
}

/**
 * Escribe la reserva y su movimiento. Con la clase y la alumna ya bloqueadas.
 * La hora de la reserva es `now` (de ella depende el recordatorio).
 * Al reservar (no al cambiar de clase) avisa una vez cuando el paquete llega a pocas clases.
 */
export async function insertBooking(
  tx: Tx,
  actor: BookingActor,
  p: { studentId: string; cls: ClassRow; reformer: { id: string; number: number }; pkg: PackageView; reason: 'reserva' | 'cambio'; rules: BookingRules; now: Date },
): Promise<BookResult> {
  const [row] = await tx
    .insert(booking)
    .values({ studentId: p.studentId, classId: p.cls.id, reformerId: p.reformer.id, packageId: p.pkg.id, createdAt: p.now, updatedAt: p.now })
    .returning({ id: booking.id });
  await addMovement(tx, actor, { pkg: p.pkg, studentId: p.studentId, delta: -1, reason: p.reason, bookingId: row.id });
  if (p.reason === 'reserva' && p.pkg.classes !== null && p.pkg.balance - 1 === p.rules.pocasClases) {
    await notifyStudent(tx, p.studentId, notices.pocasClases(p.pkg.id, p.rules.pocasClases));
  }
  return { bookingId: row.id, reformerId: p.reformer.id, reformerNumber: p.reformer.number, packageId: p.pkg.id };
}

/** Reservar un lugar. Sin `reformerId` aparta el sugerido. */
export async function book(db: Db, actor: BookingActor, input: { studentId: string; classId: string; reformerId?: string }, now: Date): Promise<BookResult> {
  return inBookingTx(
    db,
    async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, input.classId);
      assertBookable(cls, now, rules);
      await lockStudent(tx, input.studentId);
      await assertNotBooked(tx, input.studentId, cls.id);
      const chosen = await chooseReformer(tx, cls.id, input.studentId, input.reformerId);
      const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
      if (!pkg) throw new NoCreditError();
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now });
      await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
      return result;
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-book.test.ts`. Expected: PASS, 13 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/book.ts tests/booking-book.test.ts
git commit -m "Reservas: reservar un lugar con el paquete que vence primero"
```

---

### Task 7: Cancelar y cambiar de reformer

**Files:**
- Create: `src/lib/booking/cancel.ts`
- Test: `tests/booking-cancel.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-cancel.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, studentNotification } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).bookingId;
});

describe('cancelar', () => {
  it('hasta 6 horas antes, la clase regresa al paquete', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
    const moves = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva));
    expect(moves.map((m) => [m.reason, m.delta]).sort()).toEqual([
      ['cancelacion', 1],
      ['reserva', -1],
    ]);
  });

  it('después, queda como cancelada tarde y la clase se pierde', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:01'));
    expect(r.kind).toBe('tarde');
    expect(await statusOf(reserva)).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(11);
    const moves = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva));
    expect(moves.find((m) => m.reason === 'cancelacion_tarde')?.delta).toBe(0);
  });

  it('cancelada, a tiempo o tarde, suelta el lugar', async () => {
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '17:00'));
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: studio.reformers[2].id }, at('2026-11-25', '17:05'));
    expect(r.reformerNumber).toBe(3);
  });

  it('cuando la clase ya empezó no se cancela', async () => {
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('no cancela la reserva de otra alumna ni una ya cancelada', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW);
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('con el Ilimitado: a tiempo libera el día, tarde lo gasta', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const manana = await makeClass(db, studio, '2026-11-25', '07:00');
    const b1 = (await book(db, alumna(vero), { studentId: vero, classId: manana }, NOW)).bookingId;
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b1 }, NOW);
    const b2 = (await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW)).bookingId;
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b2 }, at('2026-11-25', '15:00'));
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '15:05'))).rejects.toBeInstanceOf(NoCreditError);
  });
});

describe('cambiar de reformer', () => {
  it('se cambia hasta que empieza la clase, sin tocar el saldo', async () => {
    const r = await changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '17:59'));
    expect(r.reformerNumber).toBe(1);
    expect(await balanceOf(db, pkg)).toBe(11);
    const kinds = (await db.select().from(studentNotification)).map((n) => n.kind);
    expect(kinds).toContain('reserva_cambiada');
  });

  it('a un reformer ocupado, avisa del lugar tomado', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await expect(changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: m.reformerId }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
  });

  it('al mismo reformer no hace nada', async () => {
    const r = await changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[2].id }, NOW);
    expect(r.reformerNumber).toBe(3);
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'reserva_cambiada')).toHaveLength(0);
  });

  it('con la clase empezada ya no', async () => {
    await expect(changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-cancel.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/cancel`.

- [ ] **Step 3: Escribir `src/lib/booking/cancel.ts`.**

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import {
  PlaceTakenError,
  addMovement,
  classLabel,
  classOfBooking,
  freeReformers,
  inBookingTx,
  lockClass,
  lockOwnBooking,
  lockStudent,
  notifyStudent,
  packageOf,
  reformerNumber,
  type BookingActor,
} from './core';
import { cancelKind } from './decide';
import { notices } from './notices';
import { getBookingRules } from './rules';

/**
 * Cancelar una reserva (regla 4). A tiempo, la clase regresa a su paquete; tarde, se pierde.
 * En los dos casos el lugar queda libre. La pantalla pregunta antes de llamar aquí.
 */
export async function cancelBooking(db: Db, actor: BookingActor, input: { studentId: string; bookingId: string }, now: Date): Promise<{ kind: 'a_tiempo' | 'tarde' }> {
  const classId = await classOfBooking(db, input.bookingId, input.studentId);
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, classId);
    await lockStudent(tx, input.studentId);
    const b = await lockOwnBooking(tx, input.bookingId, input.studentId);
    const kind = cancelKind(cls.startsAt, now, rules);
    if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');
    await tx
      .update(booking)
      .set({ status: kind === 'a_tiempo' ? 'cancelada' : 'cancelada_tarde', cancelledAt: now, updatedAt: now })
      .where(eq(booking.id, b.id));
    await addMovement(tx, actor, {
      pkg: await packageOf(tx, b.packageId),
      studentId: input.studentId,
      delta: kind === 'a_tiempo' ? 1 : 0,
      reason: kind === 'a_tiempo' ? 'cancelacion' : 'cancelacion_tarde',
      bookingId: b.id,
    });
    return { kind };
  });
}

/** Cambiar de reformer en la misma clase (regla 5): hasta que empiece, sin tocar el saldo. */
export async function changeReformer(db: Db, actor: BookingActor, input: { studentId: string; bookingId: string; reformerId: string }, now: Date): Promise<{ reformerNumber: number }> {
  const classId = await classOfBooking(db, input.bookingId, input.studentId);
  return inBookingTx(
    db,
    async (tx) => {
      const cls = await lockClass(tx, classId);
      await lockStudent(tx, input.studentId);
      const b = await lockOwnBooking(tx, input.bookingId, input.studentId);
      if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
      // El mismo que ya tiene: no hay nada que cambiar.
      if (b.reformerId === input.reformerId) return { reformerNumber: await reformerNumber(tx, b.reformerId) };
      const chosen = (await freeReformers(tx, cls.id)).find((r) => r.id === input.reformerId);
      if (!chosen) throw new PlaceTakenError();
      await tx.update(booking).set({ reformerId: chosen.id, updatedAt: now }).where(eq(booking.id, b.id));
      await notifyStudent(tx, input.studentId, notices.reservaCambiada(b.id, await classLabel(tx, cls), chosen.number, now));
      return { reformerNumber: chosen.number };
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-cancel.test.ts`. Expected: PASS, 10 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/cancel.ts tests/booking-cancel.test.ts
git commit -m "Reservas: cancelar a tiempo o tarde y cambiar de reformer"
```

---

### Task 8: Lista de espera

Un lugar que se libera no vuelve al horario si hay fila: se aparta para la primera que tenga clase disponible. `offerFreePlaces` es el único lugar donde eso se decide, y lo llama toda operación que libera un lugar.

**Files:**
- Create: `src/lib/booking/offers.ts`
- Create: `src/lib/booking/waitlist.ts`
- Modify: `src/lib/booking/book.ts` (salir de la fila al reservar)
- Modify: `src/lib/booking/cancel.ts` (ofrecer el lugar que queda libre)
- Modify: `tests/helpers/booking.ts` (llenar una clase)
- Test: `tests/booking-waitlist.test.ts`

- [ ] **Step 1: Ayuda para llenar una clase.** En `tests/helpers/booking.ts` agregar los imports y la función:

```ts
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
```

```ts
export type Filled = { studentId: string; bookingId: string; reformerId: string; reformerNumber: number };

/** Llena la clase con 5 alumnas nuevas, cada una con su paquete de 12. Van en el orden en que reservaron. */
export async function fillClass(db: Db, classId: string, now: Date): Promise<Filled[]> {
  const out: Filled[] = [];
  for (let i = 1; i <= 5; i++) {
    const studentId = await makeStudent(db, `Llena ${i}`);
    await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, now);
    const r = await book(db, alumna(studentId), { studentId, classId }, now);
    out.push({ studentId, bookingId: r.bookingId, reformerId: r.reformerId, reformerNumber: r.reformerNumber });
  }
  return out;
}
```

- [ ] **Step 2: Prueba que falla.** Crear `tests/booking-waitlist.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
let sofia: string;
let mariana: string;
let pkgSofia: string;
const NOW = at('2026-11-23', '10:00');
/** El momento en que alguien cancela y se libera un lugar. */
const T = at('2026-11-24', '09:00');
const MIN = 60_000;

const entryOf = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0];
const noticesOf = async (studentId: string, kind: string) =>
  db
    .select()
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));
const join = (studentId: string, now = NOW) => joinWaitlist(db, alumna(studentId), { studentId, classId: cls }, now);
const cancelFirst = (now: Date) => cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, now);

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  llena = await fillClass(db, cls, NOW);
  sofia = await makeStudent(db, 'Sofía');
  mariana = await makeStudent(db, 'Mariana');
  pkgSofia = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
});

describe('anotarse', () => {
  it('en una clase llena, sin que cueste', async () => {
    const { entryId } = await join(sofia);
    expect((await entryOf(entryId)).status).toBe('esperando');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
  });

  it('no si la clase todavía tiene lugar', async () => {
    const vacia = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: vacia }, NOW)).rejects.toThrow('Esta clase todavía tiene lugar: resérvala.');
  });

  it('no sin una clase disponible para ese día', async () => {
    const nueva = await makeStudent(db, 'Nueva');
    await expect(join(nueva)).rejects.toBeInstanceOf(NoCreditError);
    await expect(join(nueva)).rejects.toThrow('Para anotarte necesitas tener una clase disponible para ese día.');
  });

  it('no dos veces, ni si ya tiene lugar en la clase', async () => {
    await join(sofia);
    await expect(join(sofia)).rejects.toThrow('Ya estás en la lista de esta clase.');
    await expect(join(llena[0].studentId)).rejects.toThrow('Ya tienes lugar en esta clase.');
  });

  it('no dentro de la última hora', async () => {
    await expect(join(sofia, at('2026-11-25', '17:00'))).rejects.toThrow('Ya falta poco para esta clase. Si se libera un lugar, lo verás en el horario.');
  });
});

describe('cuando se libera un lugar', () => {
  it('se le ofrece a la primera, con 30 minutos y ese reformer apartado', async () => {
    const s = await join(sofia);
    const m = await join(mariana);
    await cancelFirst(T);
    const e = await entryOf(s.entryId);
    expect(e.status).toBe('ofrecida');
    expect(e.reformerId).toBe(llena[0].reformerId);
    expect(e.offerExpiresAt).toEqual(new Date(T.getTime() + 30 * MIN));
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    const [n] = await noticesOf(sofia, 'lugar_liberado');
    expect(n).toMatchObject({ title: 'Se liberó tu lugar', body: 'Mié 25 nov · 6:00 PM con Gaby', href: `/clase/${cls}` });
  });

  it('mientras dura la oferta, nadie más puede reservar ese lugar', async () => {
    await join(sofia);
    await cancelFirst(T);
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    await expect(book(db, alumna(otra), { studentId: otra, classId: cls }, T)).rejects.toBeInstanceOf(ClassFullError);
    await expect(book(db, alumna(otra), { studentId: otra, classId: cls, reformerId: llena[0].reformerId }, T)).rejects.toBeInstanceOf(ClassFullError);
  });

  it('salta a quien ya no tiene clase para ese día, y esa sigue esperando', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const v = await join(vero);
    const m = await join(mariana);
    // Vero usa su clase del día en otra hora.
    const manana = await makeClass(db, studio, '2026-11-25', '07:00');
    await book(db, alumna(vero), { studentId: vero, classId: manana }, NOW);
    await cancelFirst(T);
    expect((await entryOf(v.entryId)).status).toBe('esperando');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
  });

  it('una cancelación tarde también libera y ofrece', async () => {
    const s = await join(sofia);
    const r = await cancelFirst(at('2026-11-25', '13:00'));
    expect(r.kind).toBe('tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
  });

  it('en la última hora ya no se ofrece: el lugar queda en el horario para quien llegue', async () => {
    const s = await join(sofia);
    await cancelFirst(at('2026-11-25', '17:10'));
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '17:15'));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
  });
});

describe('tomar o pasar el lugar', () => {
  let s: { entryId: string };
  let m: { entryId: string };
  beforeEach(async () => {
    s = await join(sofia);
    m = await join(mariana);
    await cancelFirst(T);
  });

  it('lo reserva en el reformer apartado y ahí descuenta la clase', async () => {
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 10 * MIN));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking.reformerNumber).toBe(llena[0].reformerNumber);
    expect(await balanceOf(db, pkgSofia)).toBe(11);
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'reserva_hecha')).toHaveLength(1);
  });

  it('a los 30 minutos justos ya no: se acabó el tiempo y pasa a la siguiente', async () => {
    const late = new Date(T.getTime() + 30 * MIN);
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late);
    expect(r).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
    const [n] = await noticesOf(sofia, 'tiempo_acabado');
    expect(n.title).toBe('Se acabó el tiempo');
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
    expect(next.offerExpiresAt).toEqual(new Date(late.getTime() + 30 * MIN));
  });

  it('si ya no tiene clase al tomarlo, pasa a la siguiente', async () => {
    await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.id, pkgSofia));
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r).toEqual({ ok: false, reason: 'sin_clase' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
    expect(await db.select().from(booking).where(eq(booking.studentId, sofia))).toHaveLength(0);
  });

  it('«Ya no puedo» pasa el lugar a la siguiente', async () => {
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect((await entryOf(s.entryId)).status).toBe('retirada');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
  });

  it('salir mientras espera no mueve nada', async () => {
    await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T);
    expect((await entryOf(m.entryId)).status).toBe('retirada');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
    await expect(leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
  });

  it('no toma la oferta de otra, ni un lugar que no se le ha ofrecido', async () => {
    await expect(acceptOffer(db, alumna(mariana), { studentId: mariana, entryId: s.entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
    await expect(acceptOffer(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T)).rejects.toThrow('Todavía no se libera un lugar para ti.');
  });

  it('después de que se le acabó el tiempo puede anotarse otra vez', async () => {
    const late = new Date(T.getTime() + 31 * MIN);
    await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late);
    const again = await join(sofia, late);
    expect((await entryOf(again.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
  });
});
```

- [ ] **Step 3: Correr y ver que falla.**

Run: `P test tests/booking-waitlist.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/waitlist`.

- [ ] **Step 4: Escribir `src/lib/booking/offers.ts`.**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { Tx } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { availablePackage, classLabel, freeReformers, notifyStudent, type ClassRow } from './core';
import { canOffer } from './decide';
import { notices } from './notices';
import type { BookingRules } from './rules';

export type EntryRow = typeof waitlistEntry.$inferSelect;

/**
 * Regla 7: aparta cada lugar libre para la primera de la fila que tenga clase disponible para ese día.
 * A las que no tienen se las salta y siguen esperando. Dentro de la última hora no ofrece nada.
 * Con la clase ya bloqueada. Devuelve cuántas ofertas hizo.
 */
export async function offerFreePlaces(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  if (cls.status !== 'programada' || !canOffer(cls.startsAt, now, rules)) return 0;
  let made = 0;
  for (;;) {
    const free = await freeReformers(tx, cls.id);
    if (free.length === 0) return made;
    const waiting = await tx
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'esperando')))
      .orderBy(waitlistEntry.position);
    let next: { id: string; studentId: string } | undefined;
    for (const w of waiting) {
      if (await availablePackage(tx, w.studentId, cls.localDate, rules)) {
        next = w;
        break;
      }
    }
    if (!next) return made;
    await tx
      .update(waitlistEntry)
      .set({ status: 'ofrecida', reformerId: free[0].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() + rules.esperaMinutosOferta * 60_000), updatedAt: now })
      .where(eq(waitlistEntry.id, next.id));
    await notifyStudent(tx, next.studentId, notices.lugarLiberado(next.id, cls.id, await classLabel(tx, cls)));
    made++;
  }
}

/** Se le acabó el tiempo a una oferta: se le avisa y el lugar pasa a la siguiente. Con la clase ya bloqueada. */
export async function expireOffer(tx: Tx, entry: Pick<EntryRow, 'id' | 'studentId'>, cls: ClassRow, rules: BookingRules, now: Date) {
  await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
  await notifyStudent(tx, entry.studentId, notices.tiempoAcabado(entry.id, cls.id, await classLabel(tx, cls)));
  await offerFreePlaces(tx, cls, rules, now);
}

/**
 * La alumna ya tiene lugar en la clase por otro camino: sale de su fila.
 * Devuelve true si tenía un reformer apartado, que entonces hay que ofrecer a la siguiente.
 */
export async function closeOwnEntries(tx: Tx, studentId: string, classId: string, now: Date): Promise<boolean> {
  const mine = await tx
    .select({ id: waitlistEntry.id, status: waitlistEntry.status })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  if (mine.length === 0) return false;
  await tx
    .update(waitlistEntry)
    .set({ status: 'aceptada', updatedAt: now })
    .where(
      inArray(
        waitlistEntry.id,
        mine.map((e) => e.id),
      ),
    );
  return mine.some((e) => e.status === 'ofrecida');
}
```

- [ ] **Step 5: Escribir `src/lib/booking/waitlist.ts`.**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { assertBookable, assertNotBooked, insertBooking, type BookResult } from './book';
import { NoCreditError, availablePackage, classLabel, freeReformers, inBookingTx, lockClass, lockStudent, notifyStudent, reformerNumber, type BookingActor } from './core';
import { canOffer } from './decide';
import { notices } from './notices';
import { expireOffer, offerFreePlaces, type EntryRow } from './offers';
import { getBookingRules } from './rules';

/** De qué clase es un lugar en la fila de la alumna. Lectura sin bloqueo, solo para saber qué clase bloquear. */
async function classOfEntry(db: DbOrTx, entryId: string, studentId: string): Promise<string> {
  const [row] = isUuid(entryId)
    ? await db
        .select({ classId: waitlistEntry.classId })
        .from(waitlistEntry)
        .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId)))
    : [];
  if (!row) throw new UserFacingError('Ya no estás en esa lista.');
  return row.classId;
}

/** El lugar en la fila de la alumna, bloqueado. Con la clase ya bloqueada. Cada operación revisa su estado. */
async function lockOwnEntry(tx: Tx, entryId: string, studentId: string): Promise<EntryRow> {
  const [row] = await tx
    .select()
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId)))
    .for('update');
  if (!row) throw new UserFacingError('Ya no estás en esa lista.');
  return row;
}

/** Anotarse en la lista de espera de una clase llena. No cuesta: la clase se descuenta al tomar el lugar. */
export async function joinWaitlist(db: Db, actor: BookingActor, input: { studentId: string; classId: string }, now: Date): Promise<{ entryId: string }> {
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, input.classId);
    assertBookable(cls, now, rules);
    if (!canOffer(cls.startsAt, now, rules)) throw new UserFacingError('Ya falta poco para esta clase. Si se libera un lugar, lo verás en el horario.');
    await lockStudent(tx, input.studentId);
    await assertNotBooked(tx, input.studentId, cls.id);
    const mine = await tx
      .select({ id: waitlistEntry.id })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.studentId, input.studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    if (mine.length > 0) throw new UserFacingError('Ya estás en la lista de esta clase.');
    if ((await freeReformers(tx, cls.id)).length > 0) throw new UserFacingError('Esta clase todavía tiene lugar: resérvala.');
    if (!(await availablePackage(tx, input.studentId, cls.localDate, rules))) throw new NoCreditError('Para anotarte necesitas tener una clase disponible para ese día.');
    const [row] = await tx.insert(waitlistEntry).values({ classId: cls.id, studentId: input.studentId, createdAt: now, updatedAt: now }).returning({ id: waitlistEntry.id });
    return { entryId: row.id };
  });
}

/** Salir de la lista. Si tenía un lugar apartado («Ya no puedo»), pasa a la siguiente. */
export async function leaveWaitlist(db: Db, actor: BookingActor, input: { studentId: string; entryId: string }, now: Date): Promise<void> {
  const classId = await classOfEntry(db, input.entryId, input.studentId);
  await inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, classId);
    const entry = await lockOwnEntry(tx, input.entryId, input.studentId);
    if (entry.status !== 'esperando' && entry.status !== 'ofrecida') throw new UserFacingError('Ya no estás en esa lista.');
    await tx.update(waitlistEntry).set({ status: 'retirada', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
    if (entry.status === 'ofrecida') await offerFreePlaces(tx, cls, rules, now);
  });
}

export type AcceptResult = { ok: true; booking: BookResult } | { ok: false; reason: 'se_acabo_el_tiempo' | 'sin_clase' };

/**
 * Tomar el lugar que se le ofreció. Aquí se descuenta la clase.
 * Si el tiempo ya pasó, o ya no tiene clase para ese día, el lugar pasa a la siguiente y se devuelve el motivo
 * (no se lanza: lo que se escribió tiene que quedar guardado).
 */
export async function acceptOffer(db: Db, actor: BookingActor, input: { studentId: string; entryId: string }, now: Date): Promise<AcceptResult> {
  const classId = await classOfEntry(db, input.entryId, input.studentId);
  return inBookingTx(
    db,
    async (tx): Promise<AcceptResult> => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, classId);
      await lockStudent(tx, input.studentId);
      const entry = await lockOwnEntry(tx, input.entryId, input.studentId);
      // El reloj pudo vencerla un instante antes: para la alumna es lo mismo, se acabó el tiempo.
      if (entry.status === 'vencida') return { ok: false, reason: 'se_acabo_el_tiempo' };
      if (entry.status === 'esperando') throw new UserFacingError('Todavía no se libera un lugar para ti.');
      if (entry.status !== 'ofrecida' || !entry.reformerId || !entry.offerExpiresAt) throw new UserFacingError('Ya no estás en esa lista.');
      const live = cls.status === 'programada' && now.getTime() < cls.startsAt.getTime() && now.getTime() < entry.offerExpiresAt.getTime();
      if (!live) {
        await expireOffer(tx, entry, cls, rules, now);
        return { ok: false, reason: 'se_acabo_el_tiempo' };
      }
      const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
      if (!pkg) {
        await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
        await offerFreePlaces(tx, cls, rules, now);
        return { ok: false, reason: 'sin_clase' };
      }
      await assertNotBooked(tx, input.studentId, cls.id);
      await tx.update(waitlistEntry).set({ status: 'aceptada', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
      const chosen = { id: entry.reformerId, number: await reformerNumber(tx, entry.reformerId) };
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now });
      await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
      return { ok: true, booking: result };
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 6: Al reservar, salir de la fila.** En `src/lib/booking/book.ts`:

Agregar el import:

```ts
import { closeOwnEntries, offerFreePlaces } from './offers';
```

y dentro de `book`, entre el `notifyStudent` y el `return result;`:

```ts
      // Si estaba en la fila de esta clase, sale de ella; si además tenía un reformer apartado, se le ofrece a la siguiente.
      if (await closeOwnEntries(tx, input.studentId, cls.id, now)) await offerFreePlaces(tx, cls, rules, now);
```

- [ ] **Step 7: Al cancelar o cambiar de reformer, ofrecer el lugar que queda libre.** En `src/lib/booking/cancel.ts`:

Agregar el import:

```ts
import { offerFreePlaces } from './offers';
```

En `cancelBooking`, entre el `addMovement` y el `return { kind };`:

```ts
    // El lugar queda libre: si hay fila, se aparta para la primera (regla 7).
    await offerFreePlaces(tx, cls, rules, now);
```

En `changeReformer`, entre el `notifyStudent` y el `return { reformerNumber: chosen.number };`:

```ts
      await offerFreePlaces(tx, cls, await getBookingRules(tx), now);
```

- [ ] **Step 8: Correr y ver que pasa.**

Run: `P test tests/booking-waitlist.test.ts tests/booking-book.test.ts tests/booking-cancel.test.ts`. Expected: PASS (17 + 13 + 10).

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

- [ ] **Step 9: Commit.**

```bash
git add src/lib/booking/offers.ts src/lib/booking/waitlist.ts src/lib/booking/book.ts src/lib/booking/cancel.ts tests/helpers/booking.ts tests/booking-waitlist.test.ts
git commit -m "Reservas: lista de espera con oferta de 30 minutos"
```

> **Corrección tras la revisión (2026-11-25, commit `eb213a9`).** La lista de espera cambió respecto al código de arriba:
> - **Una oferta abierta cuenta como clase apartada.** Al decidir si una alumna «tiene clase disponible», sus otras ofertas vivas se cobran como si fueran reservas (`pickPackageAfterHolds` en `decide.ts`, `couldTake` en `offers.ts`). Así una alumna con una clase no aparta tres lugares a la vez.
> - **La oferta nunca pasa del inicio:** `offerExpiresAt = min(ahora + esperaMinutosOferta, startsAt)`.
> - **Tomar el lugar con la clase empezada o cancelada** la deja `vencida` sin el aviso «Se acabó el tiempo» y sin ofrecerlo a nadie.
> - **Las ofertas vencidas se vencen al tocar la clase** (spec, «toda regla de tiempo se comprueba al abrir o tocar»): `settleDueOffers(db, classId, now)` corre en su propia transacción antes de `book`, `joinWaitlist` y `acceptOffer`, y `expireDueOffers(tx, cls, rules, now)` otra vez dentro. No hace nada con la clase ya empezada.
> - `joinWaitlist`, `leaveWaitlist` y `acceptOffer` llaman a `assertActsFor`; `lockOwnEntry` bloquea con `no key update`.
> - **Para la tarea 12:** el paso que vence ofertas usa `expireDueOffers` por clase (o salta las clases ya empezadas), para que al empezar la clase no salga «Se acabó el tiempo»; y nada de `for('update')`, sino `no key update`.

---

### Task 9: Cambiar de clase

**Files:**
- Create: `src/lib/booking/move.ts`
- Test: `tests/booking-move.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-move.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { ClassFullError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let from: string;
let to: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  from = await makeClass(db, studio, '2026-11-25', '18:00');
  to = await makeClass(db, studio, '2026-11-26', '07:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: from }, NOW)).bookingId;
});

describe('cambiar de clase', () => {
  it('suelta una y toma la otra en un paso, sin usar otra clase', async () => {
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW);
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(r.packageId).toBe(pkg);
    expect(await balanceOf(db, pkg)).toBe(11);
    const moves = (await db.select().from(creditMovement)).filter((m) => m.reason === 'cambio');
    expect(moves.map((m) => m.delta).sort()).toEqual([-1, 1]);
    const [n] = (await db.select().from(studentNotification)).filter((x) => x.kind === 'reserva_cambiada');
    expect(n.body).toBe('Jue 26 nov · 7:00 AM con Gaby · Reformer 3');
  });

  it('dentro de las 6 horas ya no se puede', async () => {
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '12:01'))).rejects.toThrow(
      'Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.',
    );
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('si la clase nueva está llena, se queda con la que tenía', async () => {
    await fillClass(db, to, NOW);
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW)).rejects.toBeInstanceOf(ClassFullError);
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si le ganan el reformer en la clase nueva, se queda con la que tenía', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: to }, NOW);
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to, reformerId: m.reformerId }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('la clase nueva tiene que caber en el mismo paquete', async () => {
    // Un paquete que vence el 26 de noviembre: la clase del 27 queda fuera.
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    const fuera = await makeClass(db, studio, '2026-11-27', '07:00');
    await expect(moveBooking(db, alumna(ana), { studentId: ana, bookingId: b.bookingId, toClassId: fuera }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete. Elige otra fecha.');
    expect(await statusOf(b.bookingId)).toBe('reservada');
  });

  it('con el Ilimitado: a otra hora del mismo día sí; a un día donde ya tiene clase, no', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    const mismoDia = await makeClass(db, studio, '2026-11-25', '19:00');
    const r = await moveBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, toClassId: mismoDia }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: to }, NOW);
    const otra26 = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: r.bookingId, toClassId: otra26 }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete. Elige otra fecha.');
  });

  it('no a la misma clase ni a una que no existe', async () => {
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: from }, NOW)).rejects.toThrow('Elige una clase distinta a la que ya tienes.');
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: 'nada' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });

  it('el lugar que deja se le ofrece a la lista de espera', async () => {
    for (let i = 0; i < 4; i++) {
      const id = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: from }, NOW);
    }
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: from }, NOW);
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('ofrecida');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-move.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/move`.

- [ ] **Step 3: Escribir `src/lib/booking/move.ts`.**

```ts
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { assertBookable, assertNotBooked, insertBooking, type BookResult } from './book';
import { addMovement, chooseReformer, classLabel, classOfBooking, inBookingTx, loadPackages, lockClasses, lockOwnBooking, lockStudent, notifyStudent, usedThatDay, type BookingActor, type ClassRow } from './core';
import { cancelKind, coversDate } from './decide';
import { notices } from './notices';
import { closeOwnEntries, offerFreePlaces } from './offers';
import { getBookingRules } from './rules';

/**
 * Cambiar una reserva a otra clase (regla 5), en un solo paso: o se sueltan y se toman las dos, o ninguna.
 * Solo si faltan más de las horas de cancelar para la clase que deja, y la nueva tiene que caber en el mismo paquete.
 */
export async function moveBooking(db: Db, actor: BookingActor, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date): Promise<BookResult> {
  const fromClassId = await classOfBooking(db, input.bookingId, input.studentId);
  if (fromClassId === input.toClassId) throw new UserFacingError('Elige una clase distinta a la que ya tienes.');
  return inBookingTx(
    db,
    async (tx) => {
      const rules = await getBookingRules(tx);
      const classes = await lockClasses(tx, [fromClassId, input.toClassId]);
      const from = classes.get(fromClassId) as ClassRow;
      const to = classes.get(input.toClassId) as ClassRow;
      await lockStudent(tx, input.studentId);
      const old = await lockOwnBooking(tx, input.bookingId, input.studentId);
      if (cancelKind(from.startsAt, now, rules) !== 'a_tiempo') {
        throw new UserFacingError(`Faltan menos de ${rules.cancelarHoras} horas para tu clase, así que ya no se puede cambiar.`);
      }
      assertBookable(to, now, rules);
      await assertNotBooked(tx, input.studentId, to.id);
      // El mismo paquete tiene que servir para la clase nueva. En el Ilimitado, sin contar la reserva que deja.
      const pkg = (await loadPackages(tx, input.studentId)).find((p) => p.id === old.packageId);
      const thatDay = await usedThatDay(tx, input.studentId, to.localDate, old.id);
      const fits = pkg !== undefined && coversDate(pkg, to.localDate) && (pkg.classes !== null || (thatDay[pkg.id] ?? 0) < rules.ilimitadoPorDia);
      if (!pkg || !fits) throw new UserFacingError('Esa clase queda fuera de tu paquete. Elige otra fecha.');
      const chosen = await chooseReformer(tx, to.id, input.studentId, input.reformerId);
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, old.id));
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'cambio', bookingId: old.id });
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls: to, reformer: chosen, pkg, reason: 'cambio', rules, now });
      await notifyStudent(tx, input.studentId, notices.reservaCambiada(result.bookingId, await classLabel(tx, to), chosen.number, now));
      if (await closeOwnEntries(tx, input.studentId, to.id, now)) await offerFreePlaces(tx, to, rules, now);
      await offerFreePlaces(tx, from, rules, now);
      return result;
    },
    { placeTaken: true },
  );
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-move.test.ts`. Expected: PASS, 8 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/move.ts tests/booking-move.test.ts
git commit -m "Reservas: cambiar de clase en un solo paso"
```

---

### Task 10: Congelar

La alumna pide y retira; el equipo (2B) acepta o no. En el 2a, aceptar se usa desde las pruebas.

**Files:**
- Create: `src/lib/booking/freeze.ts`
- Test: `tests/booking-freeze.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-freeze.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, freezeRequest, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
const NOW = at('2026-11-23', '10:00');
/** La pausa de las pruebas: del jueves 26 de noviembre al miércoles 2 de diciembre, 7 días. */
const PAUSA = { fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' as const };

const request = (over: Partial<typeof PAUSA> = {}, now = NOW) => requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, ...PAUSA, ...over }, now);
const reqOf = async (id: string) => (await db.select().from(freezeRequest).where(eq(freezeRequest.id, id)))[0];
const pkgOf = async () => (await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0];
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('pedir una pausa', () => {
  it('queda en revisión, dice cuántos días son y cuándo vencería; nada más cambia', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const r = await request();
    expect(r).toMatchObject({ days: 7, newExpiry: '2026-12-30' });
    expect(await reqOf(r.requestId)).toMatchObject({ status: 'en_revision', fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    expect(await statusOf(b.bookingId)).toBe('reservada');
  });

  it('una sola en revisión a la vez; al retirarla puede pedir otra', async () => {
    const r = await request();
    await expect(request({ fromDate: '2026-12-05', toDate: '2026-12-06' })).rejects.toThrow('Ya tienes una solicitud en revisión.');
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r.requestId }, NOW);
    expect((await reqOf(r.requestId)).status).toBe('retirada');
    await request({ fromDate: '2026-12-05', toDate: '2026-12-06' });
  });

  it('revisa el paquete, el motivo y las fechas', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(requestFreeze(db, alumna(mariana), { studentId: mariana, packageId: pkg, ...PAUSA }, NOW)).rejects.toThrow('No encontramos ese paquete.');
    await expect(requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, ...PAUSA, reason: 'flojera' as never }, NOW)).rejects.toThrow('Elige un motivo.');
    await expect(request({ fromDate: '2026-11-31' })).rejects.toThrow('Revisa las fechas.');
    await expect(request({ toDate: '2026-12-11' })).rejects.toThrow('Puedes pausar hasta 15 días.');
  });

  it('no retira la de otra alumna ni una ya resuelta', async () => {
    const r = await request();
    const mariana = await makeStudent(db, 'Mariana');
    await expect(withdrawFreeze(db, alumna(mariana), { studentId: mariana, requestId: r.requestId }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    await expect(withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r.requestId }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
  });
});

describe('aceptar una pausa', () => {
  it('recorre el vencimiento, regresa las clases de esos días y avisa', async () => {
    const antes = await makeClass(db, studio, '2026-11-25', '07:00');
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b1 = await book(db, alumna(sofia), { studentId: sofia, classId: antes }, NOW);
    const b2 = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    expect(await balanceOf(db, pkg)).toBe(10);
    const r = await request();
    expect(await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW)).toEqual({ status: 'aceptada' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
    expect(await statusOf(b1.bookingId)).toBe('reservada');
    expect(await statusOf(b2.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(11);
    const [n] = await db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'pausa_aceptada')));
    expect(n).toMatchObject({ title: 'Tu paquete está en pausa', body: 'Del 26 nov al 2 dic. Ahora vence el 30 dic.' });
  });

  it('en esos días ya no puede reservar; después sí', async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW)).rejects.toBeInstanceOf(NoCreditError);
    const despues = await makeClass(db, studio, '2026-12-03', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: despues }, at('2026-11-27', '10:00'));
  });

  it('sale de las listas de espera de esos días y su lugar se le ofrece a la que sigue', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '18:00');
    const llena = await fillClass(db, dentro, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    // Otra clase de esos días donde Sofía sí tiene lugar, llena y con Mariana en la fila.
    const otra = await makeClass(db, studio, '2026-11-28', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: otra }, NOW);
    for (let i = 0; i < 4; i++) await book(db, alumna(llena[i].studentId), { studentId: llena[i].studentId, classId: otra }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const wm = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: otra }, NOW);
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const entries = await db.select().from(waitlistEntry);
    expect(entries.find((e) => e.id === w.entryId)?.status).toBe('retirada');
    expect(entries.find((e) => e.id === wm.entryId)?.status).toBe('ofrecida');
  });

  it('los días se van gastando entre pausas', async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-18' })).rejects.toThrow('Te quedan 8 días de pausa en este paquete.');
    await request({ fromDate: '2026-12-10', toDate: '2026-12-17' });
  });

  it('no se resuelve dos veces', async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    await expect(resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
  });
});

describe('no aceptar una pausa', () => {
  it('el paquete sigue igual, queda la nota del equipo y se le avisa', async () => {
    const r = await request();
    expect(await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false, note: '  Ya usaste tus 15 días.  ' }, NOW)).toEqual({ status: 'no_aceptada' });
    expect(await reqOf(r.requestId)).toMatchObject({ status: 'no_aceptada', teamNote: 'Ya usaste tus 15 días.' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    const kinds = (await db.select().from(studentNotification)).map((n) => n.kind);
    expect(kinds).toContain('pausa_no_aceptada');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-freeze.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/freeze`.

- [ ] **Step 3: Escribir `src/lib/booking/freeze.ts`.**

```ts
import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, freezeRequest, studentPackage, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { addMovement, inBookingTx, loadPackages, lockClass, lockClasses, lockStudent, notifyStudent, type BookingActor } from './core';
import { freezeProblem, type PackageView } from './decide';
import { notices } from './notices';
import { offerFreePlaces } from './offers';
import { getBookingRules } from './rules';
import { addDays, daysBetween, studioDate } from './time';

export const FREEZE_REASONS = ['viaje', 'enfermedad', 'otro'] as const;
export type FreezeReason = (typeof FREEZE_REASONS)[number];

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && addDays(v, 0) === v;
const spanDays = (from: string, to: string) => daysBetween(from, to) + 1;
/** Días de pausa que ya lleva aceptados el paquete. */
const pausedDays = (pkg: PackageView) => pkg.pauses.reduce((n, x) => n + spanDays(x.from, x.to), 0);

/** Pedir una pausa (regla 8). Queda en revisión; mientras, nada cambia. Devuelve cuántos días son y cuándo vencería. */
export async function requestFreeze(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; packageId: string; fromDate: string; toDate: string; reason: FreezeReason },
  now: Date,
): Promise<{ requestId: string; days: number; newExpiry: string }> {
  if (!FREEZE_REASONS.includes(input.reason)) throw new UserFacingError('Elige un motivo.');
  if (!isDate(input.fromDate) || !isDate(input.toDate)) throw new UserFacingError('Revisa las fechas.');
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    await lockStudent(tx, input.studentId);
    const pkg = (await loadPackages(tx, input.studentId)).find((p) => p.id === input.packageId);
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    const open = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), eq(freezeRequest.status, 'en_revision')));
    const problem = freezeProblem({ pkg, from: input.fromDate, to: input.toDate, today: studioDate(now), usedDays: pausedDays(pkg), hasOpen: open.length > 0 }, rules);
    if (problem) throw new UserFacingError(problem);
    const [row] = await tx
      .insert(freezeRequest)
      .values({ packageId: pkg.id, studentId: input.studentId, fromDate: input.fromDate, toDate: input.toDate, reason: input.reason, createdAt: now })
      .returning({ id: freezeRequest.id });
    const days = spanDays(input.fromDate, input.toDate);
    return { requestId: row.id, days, newExpiry: addDays(pkg.expiresOn, days) };
  });
}

/** Retirar una solicitud que sigue en revisión. */
export async function withdrawFreeze(db: Db, actor: BookingActor, input: { studentId: string; requestId: string }, now: Date): Promise<void> {
  await inBookingTx(db, async (tx) => {
    await lockStudent(tx, input.studentId);
    const [req] = isUuid(input.requestId)
      ? await tx
          .select()
          .from(freezeRequest)
          .where(and(eq(freezeRequest.id, input.requestId), eq(freezeRequest.studentId, input.studentId)))
          .for('update')
      : [];
    if (!req || req.status !== 'en_revision') throw new UserFacingError('Esa solicitud ya no está en revisión.');
    await tx.update(freezeRequest).set({ status: 'retirada', decidedAt: now }).where(eq(freezeRequest.id, req.id));
  });
}

/** Las clases de esos días donde la alumna tiene reserva en pie o está en la fila. Lectura sin bloqueo. */
async function classesInRange(db: DbOrTx, studentId: string, from: string, to: string): Promise<string[]> {
  const inRange = and(gte(classSession.localDate, from), lte(classSession.localDate, to));
  const booked = await db
    .select({ id: booking.classId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), inRange));
  const waiting = await db
    .select({ id: waitlistEntry.classId })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida']), inRange));
  return [...new Set([...booked, ...waiting].map((r) => r.id))];
}

/**
 * El equipo acepta o no una pausa (2B; en el 2a, las pruebas).
 * Al aceptarse: el vencimiento se recorre esos días, las reservas de este paquete en esas fechas regresan,
 * la alumna sale de las listas de espera de esos días y cada lugar que deja se ofrece a su fila.
 */
export async function resolveFreeze(db: Db, actor: BookingActor, input: { requestId: string; accept: boolean; note?: string }, now: Date): Promise<{ status: 'aceptada' | 'no_aceptada' }> {
  const [seen] = isUuid(input.requestId) ? await db.select().from(freezeRequest).where(eq(freezeRequest.id, input.requestId)) : [];
  if (!seen) throw new UserFacingError('No encontramos esa solicitud.');
  const classIds = input.accept ? await classesInRange(db, seen.studentId, seen.fromDate, seen.toDate) : [];
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const classes = await lockClasses(tx, classIds);
    await lockStudent(tx, seen.studentId);
    const [req] = await tx.select().from(freezeRequest).where(eq(freezeRequest.id, seen.id)).for('update');
    if (!req || req.status !== 'en_revision') throw new UserFacingError('Esa solicitud ya no está en revisión.');
    const decided = { decidedBy: actor.kind === 'equipo' ? actor.id : null, decidedAt: now };

    if (!input.accept) {
      await tx
        .update(freezeRequest)
        .set({ status: 'no_aceptada', teamNote: input.note?.trim() || null, ...decided })
        .where(eq(freezeRequest.id, req.id));
      await notifyStudent(tx, req.studentId, notices.pausaNoAceptada(req.id));
      return { status: 'no_aceptada' as const };
    }

    const pkg = (await loadPackages(tx, req.studentId)).find((p) => p.id === req.packageId);
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    // Se revisa otra vez lo que pudo cambiar desde que la pidió. La fecha de inicio ya pudo pasar: eso no la frena.
    const days = spanDays(req.fromDate, req.toDate);
    if (pausedDays(pkg) + days > rules.pausaDiasMax) throw new UserFacingError(`Con esta pausa pasaría de ${rules.pausaDiasMax} días.`);
    if (pkg.pauses.some((x) => x.from <= req.toDate && req.fromDate <= x.to)) throw new UserFacingError('Esas fechas se cruzan con otra pausa de este paquete.');

    const newExpiry = addDays(pkg.expiresOn, days);
    await tx.update(studentPackage).set({ expiresOn: newExpiry }).where(eq(studentPackage.id, pkg.id));
    await tx
      .update(freezeRequest)
      .set({ status: 'aceptada', ...decided })
      .where(eq(freezeRequest.id, req.id));

    const inRange = and(gte(classSession.localDate, req.fromDate), lte(classSession.localDate, req.toDate));
    const mine = await tx
      .select({ id: booking.id, classId: booking.classId })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, req.studentId), eq(booking.packageId, pkg.id), eq(booking.status, 'reservada'), inRange));
    for (const b of mine) {
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, b.id));
      await addMovement(tx, actor, { pkg, studentId: req.studentId, delta: 1, reason: 'pausa', bookingId: b.id });
    }
    const entries = await tx
      .select({ id: waitlistEntry.id, classId: waitlistEntry.classId })
      .from(waitlistEntry)
      .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
      .where(and(eq(waitlistEntry.studentId, req.studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida']), inRange));
    if (entries.length > 0) {
      await tx
        .update(waitlistEntry)
        .set({ status: 'retirada', updatedAt: now })
        .where(
          inArray(
            waitlistEntry.id,
            entries.map((e) => e.id),
          ),
        );
    }
    // Cada lugar que deja se ofrece a su fila. Una clase que apareció después de la primera lectura se bloquea aquí
    // (fuera de orden: si eso choca con otra operación, Postgres corta una y `inBookingTx` la repite).
    for (const classId of new Set([...mine, ...entries].map((x) => x.classId))) {
      const cls = classes.get(classId) ?? (await lockClass(tx, classId));
      await offerFreePlaces(tx, cls, rules, now);
    }
    await notifyStudent(tx, req.studentId, notices.pausaAceptada(req.id, req.fromDate, req.toDate, newExpiry));
    return { status: 'aceptada' as const };
  });
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-freeze.test.ts`. Expected: PASS, 10 pruebas.

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/freeze.ts tests/booking-freeze.test.ts
git commit -m "Reservas: pedir, retirar y resolver una pausa del paquete"
```

---

### Task 11: El estudio cancela una clase

**Files:**
- Create: `src/lib/booking/class-cancel.ts`
- Test: `tests/booking-class-cancel.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-class-cancel.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
});

describe('el estudio cancela una clase', () => {
  it('regresa todas las reservas, cierra la fila y avisa a cada alumna', async () => {
    const llena = await fillClass(db, cls, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const r = await cancelClass(db, SISTEMA, { classId: cls, reason: '  La coach se enfermó  ' }, at('2026-11-25', '15:00'));
    expect(r.returned).toBe(5);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', cancelReason: 'La coach se enfermó' });
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.every((b) => b.status === 'cancelada')).toBe(true);
    expect(await balanceOf(db, rows[0].packageId)).toBe(12);
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_cancelada');
    expect(avisos).toHaveLength(5);
    expect(avisos.map((n) => n.studentId).sort()).toEqual(llena.map((l) => l.studentId).sort());
    expect(avisos[0]).toMatchObject({ title: 'El estudio canceló tu clase', body: 'Mié 25 nov · 6:00 PM con Gaby. La clase regresó a tu paquete.' });
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('vencida');
  });

  it('regresa la clase aunque falten menos de 6 horas, y libera el día del Ilimitado', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '17:30'));
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '17:35'));
  });

  it('una clase cancelada ya no se reserva ni se cancela otra vez', async () => {
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
    await expect(cancelClass(db, SISTEMA, { classId: cls }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-class-cancel.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/class-cancel`.

- [ ] **Step 3: Escribir `src/lib/booking/class-cancel.ts`.**

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, classLabel, inBookingTx, lockClass, notifyStudent, packageOf, type BookingActor } from './core';
import { notices } from './notices';

/**
 * El estudio cancela una clase (regla 10): todas sus reservas regresan a su paquete, sin importar cuánto falte,
 * su lista de espera se cierra y se avisa a cada alumna. La pantalla llega en la 2B.
 */
export async function cancelClass(db: Db, actor: BookingActor, input: { classId: string; reason?: string }, now: Date): Promise<{ returned: number }> {
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (cls.closedAt) throw new UserFacingError('Esta clase ya terminó.');
    await tx
      .update(classSession)
      .set({ status: 'cancelada', cancelledAt: now, cancelReason: input.reason?.trim() || null })
      .where(eq(classSession.id, cls.id));
    const label = await classLabel(tx, cls);
    const rows = await tx
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
      .for('update');
    for (const b of rows) {
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, b.id));
      await addMovement(tx, actor, { pkg: await packageOf(tx, b.packageId), studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
      await notifyStudent(tx, b.studentId, notices.claseCancelada(b.id, label));
    }
    await tx
      .update(waitlistEntry)
      .set({ status: 'vencida', updatedAt: now })
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    return { returned: rows.length };
  });
}
```

- [ ] **Step 4: Correr y ver que pasa.**

Run: `P test tests/booking-class-cancel.test.ts`. Expected: PASS, 3 pruebas.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/class-cancel.ts tests/booking-class-cancel.test.ts
git commit -m "Reservas: el estudio cancela una clase y regresan sus reservas"
```

---

### Task 12: El reloj

Cinco tareas que dependen de la hora. Cada una se puede repetir sin duplicar nada, y además toda regla de tiempo ya se revisa al tocar (por ejemplo, `acceptOffer` no acepta una oferta vencida aunque el reloj no la haya marcado).

**Files:**
- Create: `src/lib/booking/clock.ts`
- Modify: `src/lib/system-state.ts` (dos claves nuevas)
- Modify: `src/instrumentation.ts` (arrancar el reloj)
- Test: `tests/booking-clock.test.ts`

- [ ] **Step 1: Las claves del estado.** En `src/lib/system-state.ts`, agregar a `StateKey` (antes del `;` final):

```ts
  | 'reservas.reloj' // fecha ISO del último paso del reloj de reservas
  | 'reservas.clases_hasta' // hasta qué día (de Cancún) ya se crearon las clases desde el horario semanal
```

- [ ] **Step 2: Prueba que falla.** Crear `tests/booking-clock.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, scheduleSlot, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import {
  claimBookingTick,
  closeFinishedClasses,
  closeWaitlists,
  expireOffers,
  generateSessions,
  generateSessionsIfDue,
  runBookingTick,
  sendExpiryNotices,
  sendReminders,
} from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { studioInstant } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
/** Lunes 23 de noviembre de 2026, 10:00 AM. */
const NOW = at('2026-11-23', '10:00');
const MIN = 60_000;
const noticesOf = async (studentId: string, kind: string) =>
  db
    .select()
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('crear las clases desde el horario semanal', () => {
  beforeEach(async () => {
    await db.insert(scheduleSlot).values([
      { weekday: 0, startTime: '07:00', coachId: studio.coachId }, // lunes
      { weekday: 5, startTime: '18:00', coachId: studio.coachId }, // sábado
      { weekday: 2, startTime: '09:00', coachId: studio.coachId, active: false }, // miércoles, apagada
    ]);
  });

  it('crea las de hoy a 14 días, sin las horas que ya pasaron ni las apagadas', async () => {
    expect(await generateSessions(db, NOW)).toBe(4);
    const rows = await db.select().from(classSession).orderBy(classSession.startsAt);
    expect(rows.map((r) => r.localDate)).toEqual(['2026-11-28', '2026-11-30', '2026-12-05', '2026-12-07']);
    expect(rows[0].startsAt).toEqual(studioInstant('2026-11-28', '18:00'));
    expect(rows[0]).toMatchObject({ durationMinutes: 50, coachId: studio.coachId, status: 'programada' });
  });

  it('correrla otra vez no duplica, ni revive una clase cancelada', async () => {
    await generateSessions(db, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.localDate, '2026-11-28'));
    expect(await generateSessions(db, NOW)).toBe(0);
    expect(await db.select().from(classSession)).toHaveLength(4);
  });

  it('el reloj solo la corre cuando falta un día por crear', async () => {
    expect(await generateSessionsIfDue(db, NOW)).toBe(4);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    // Al día siguiente ya entra el martes 8 de diciembre, que no tiene clases: no crea, pero sí avanza.
    expect(await generateSessionsIfDue(db, at('2026-11-24', '00:01'))).toBe(0);
    // El lunes 30 ya alcanza al lunes 14 de diciembre.
    expect(await generateSessionsIfDue(db, at('2026-11-30', '06:00'))).toBe(2);
  });
});

describe('la lista de espera con el reloj', () => {
  let cls: string;
  let entry: string;
  let next: string;
  const T = at('2026-11-24', '09:00');
  beforeEach(async () => {
    cls = await makeClass(db, studio, '2026-11-25', '18:00');
    const llena = await fillClass(db, cls, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    entry = (await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).entryId;
    next = (await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW)).entryId;
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, T);
  });
  const statusOf = async (id: string) => (await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].s;

  it('vence la oferta a los 30 minutos, avisa y pasa a la siguiente', async () => {
    expect(await expireOffers(db, new Date(T.getTime() + 29 * MIN))).toBe(0);
    expect(await statusOf(entry)).toBe('ofrecida');
    expect(await expireOffers(db, new Date(T.getTime() + 30 * MIN))).toBe(1);
    expect(await statusOf(entry)).toBe('vencida');
    expect(await statusOf(next)).toBe('ofrecida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    expect(await expireOffers(db, new Date(T.getTime() + 30 * MIN))).toBe(0);
  });

  it('al empezar la clase cierra la fila, sin avisar', async () => {
    expect(await closeWaitlists(db, at('2026-11-25', '17:59'))).toBe(0);
    expect(await closeWaitlists(db, at('2026-11-25', '18:00'))).toBe(2);
    expect(await statusOf(entry)).toBe('vencida');
    expect(await statusOf(next)).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
  });
});

describe('al terminar una clase', () => {
  it('las reservas en pie cuentan como tomadas y la primera es una meta', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: m.bookingId }, NOW);

    expect(await closeFinishedClasses(db, at('2026-11-25', '18:49'))).toBe(0);
    expect(await closeFinishedClasses(db, at('2026-11-25', '18:50'))).toBe(1);
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.find((r) => r.id === b.bookingId)?.status).toBe('tomada');
    expect(rows.find((r) => r.id === m.bookingId)?.status).toBe('cancelada');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.closedAt).toEqual(at('2026-11-25', '18:50'));
    const [n] = await noticesOf(sofia, 'meta');
    expect(n).toMatchObject({ title: 'Tomaste tu primera clase', body: 'La que sigue: 10', dedupeKey: 'meta:1' });
    expect(await noticesOf(mariana, 'meta')).toHaveLength(0);
    expect(await closeFinishedClasses(db, at('2026-11-25', '19:00'))).toBe(0);
  });

  it('a las 10 clases sale la meta de 10, una sola vez', async () => {
    // Nueve clases ya tomadas, escritas directo en la base.
    for (let i = 1; i <= 9; i++) {
      const [old] = await db
        .insert(classSession)
        .values({ localDate: `2026-11-${String(i).padStart(2, '0')}`, startsAt: studioInstant(`2026-11-${String(i).padStart(2, '0')}`, '07:00'), durationMinutes: 50, coachId: studio.coachId, closedAt: NOW })
        .returning();
      await db.insert(booking).values({ studentId: sofia, classId: old.id, reformerId: studio.reformers[2].id, packageId: pkg, status: 'tomada' });
    }
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-25', '18:50'));
    const metas = await noticesOf(sofia, 'meta');
    expect(metas.map((n) => n.title)).toEqual(['Llegaste a 10 clases']);
    expect(metas[0].body).toBe('La que sigue: 25');
  });
});

describe('avisos con tiempo', () => {
  it('el recordatorio sale 3 horas antes, una sola vez', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await sendReminders(db, at('2026-11-25', '14:59'))).toBe(0);
    expect(await sendReminders(db, at('2026-11-25', '15:00'))).toBe(1);
    expect(await sendReminders(db, at('2026-11-25', '15:01'))).toBe(0);
    const [n] = await noticesOf(sofia, 'recordatorio');
    expect(n).toMatchObject({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' });
  });

  it('no sale si reservó con menos de 3 horas, ni si canceló', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '15:30'));
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: m.bookingId }, NOW);
    expect(await sendReminders(db, at('2026-11-25', '16:00'))).toBe(0);
  });

  it('«tu paquete vence» sale 5 días antes, si le quedan clases', async () => {
    // El paquete de Sofía vence el 23 de diciembre.
    expect(await sendExpiryNotices(db, at('2026-12-17', '09:00'))).toBe(0);
    expect(await sendExpiryNotices(db, at('2026-12-18', '09:00'))).toBe(1);
    expect(await sendExpiryNotices(db, at('2026-12-19', '09:00'))).toBe(0);
    const [n] = await noticesOf(sofia, 'paquete_vence');
    expect(n).toMatchObject({ title: 'Tu paquete vence el 23 dic', body: 'Te quedan 12 de 12 clases', href: '/paquetes' });
  });

  it('no sale con el paquete en ceros ni ya vencido; con el Ilimitado sí', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await sendExpiryNotices(db, at('2026-12-20', '09:00'));
    expect(await noticesOf(ana, 'paquete_vence')).toHaveLength(0);
    expect((await noticesOf(vero, 'paquete_vence'))[0].body).toBe('Aprovecha tus clases.');
    await sendExpiryNotices(db, at('2026-12-24', '09:00'));
    expect(await noticesOf(sofia, 'paquete_vence')).toHaveLength(1);
  });
});

describe('el paso del reloj', () => {
  it('corre todas las tareas y repetirlo no duplica nada', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const first = await runBookingTick(db, at('2026-11-25', '18:50'));
    expect(first).toMatchObject({ ofertas: 0, filas: 0, terminadas: 1 });
    const second = await runBookingTick(db, at('2026-11-25', '18:50'));
    expect(second).toMatchObject({ terminadas: 0, recordatorios: 0, vencimientos: 0 });
    expect(await noticesOf(sofia, 'meta')).toHaveLength(1);
  });

  it('solo un proceso toma cada minuto', async () => {
    expect(await claimBookingTick(db, NOW)).toBe(true);
    expect(await claimBookingTick(db, new Date(NOW.getTime() + 10_000))).toBe(false);
    expect(await claimBookingTick(db, new Date(NOW.getTime() + 60_000))).toBe(true);
  });
});
```

- [ ] **Step 3: Correr y ver que falla.**

Run: `P test tests/booking-clock.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/clock`.

- [ ] **Step 4: Escribir `src/lib/booking/clock.ts`.**

```ts
import { and, eq, gt, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, scheduleSlot, studentPackage, systemState, waitlistEntry } from '@/db/schema';
import { readState, writeState } from '@/lib/system-state';
import { balanceOf, classLabel, inBookingTx, lockClass, notifyStudent, reformerNumber } from './core';
import { milestonesReached } from './decide';
import { notices } from './notices';
import { expireOffer } from './offers';
import { getBookingRules } from './rules';
import { addDays, studioDate, studioInstant, weekdayOf } from './time';

const MIN = 60_000;
/** Hasta cuántos días adelante existen las clases. Reservar abre 7 días antes; el resto es margen para el equipo. */
export const SESSIONS_AHEAD_DAYS = 14;

/**
 * 1. Crea las clases de hoy a 14 días desde el horario semanal. Lo que ya existe no se toca:
 * una clase movida o cancelada sigue como la dejó el equipo. No crea horas que ya pasaron.
 */
export async function generateSessions(db: Db, now: Date, days = SESSIONS_AHEAD_DAYS): Promise<number> {
  const slots = await db.select().from(scheduleSlot).where(eq(scheduleSlot.active, true));
  const today = studioDate(now);
  const rows: (typeof classSession.$inferInsert)[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(today, i);
    for (const s of slots) {
      if (s.weekday !== weekdayOf(date)) continue;
      const startsAt = studioInstant(date, s.startTime);
      if (startsAt.getTime() > now.getTime()) rows.push({ slotId: s.id, localDate: date, startsAt, durationMinutes: s.durationMinutes, coachId: s.coachId });
    }
  }
  if (rows.length === 0) return 0;
  const made = await db.insert(classSession).values(rows).onConflictDoNothing().returning({ id: classSession.id });
  return made.length;
}

/** El reloj corre cada minuto, pero las clases solo se crean cuando entra un día nuevo a la ventana. */
export async function generateSessionsIfDue(db: Db, now: Date): Promise<number> {
  const until = addDays(studioDate(now), SESSIONS_AHEAD_DAYS);
  if ((await readState<string>(db, 'reservas.clases_hasta')) === until) return 0;
  const made = await generateSessions(db, now);
  await writeState(db, 'reservas.clases_hasta', until);
  return made;
}

/** 2. Vence las ofertas de la lista de espera cuyo tiempo pasó, avisa y ofrece el lugar a la siguiente. */
export async function expireOffers(db: Db, now: Date): Promise<number> {
  const due = await db
    .select({ id: waitlistEntry.id, classId: waitlistEntry.classId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.status, 'ofrecida'), lte(waitlistEntry.offerExpiresAt, now)));
  let n = 0;
  for (const d of due) {
    n += await inBookingTx(db, async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, d.classId);
      const [entry] = await tx.select().from(waitlistEntry).where(eq(waitlistEntry.id, d.id)).for('update');
      // Entre la lectura y el bloqueo la pudo tomar, pasar o vencer otra operación.
      if (!entry || entry.status !== 'ofrecida' || !entry.offerExpiresAt || entry.offerExpiresAt.getTime() > now.getTime()) return 0;
      await expireOffer(tx, entry, cls, rules, now);
      return 1;
    });
  }
  return n;
}

/** 3. Al empezar una clase, su lista de espera se cierra sin avisar. */
export async function closeWaitlists(db: Db, now: Date): Promise<number> {
  const started = db.select({ id: classSession.id }).from(classSession).where(lte(classSession.startsAt, now));
  const rows = await db
    .update(waitlistEntry)
    .set({ status: 'vencida', updatedAt: now })
    .where(and(inArray(waitlistEntry.status, ['esperando', 'ofrecida']), inArray(waitlistEntry.classId, started)))
    .returning({ id: waitlistEntry.id });
  return rows.length;
}

/**
 * 4. Al terminar una clase, sus reservas en pie cuentan como tomadas (regla 9) y se revisan las metas (regla 12).
 * El pase de lista de la 2B podrá cambiar una tomada a falta.
 */
export async function closeFinishedClasses(db: Db, now: Date): Promise<number> {
  const open = await db
    .select({ id: classSession.id, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), isNull(classSession.closedAt), lte(classSession.startsAt, now)));
  let n = 0;
  for (const c of open) {
    if (c.startsAt.getTime() + c.durationMinutes * MIN > now.getTime()) continue;
    n += await inBookingTx(db, async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, c.id);
      if (cls.closedAt || cls.status !== 'programada') return 0;
      const taken = await tx
        .update(booking)
        .set({ status: 'tomada', updatedAt: now })
        .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
        .returning({ studentId: booking.studentId });
      const metas = [...rules.metas].sort((a, b) => a - b);
      for (const t of taken) {
        const [{ total }] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(booking)
          .where(and(eq(booking.studentId, t.studentId), eq(booking.status, 'tomada')));
        for (const m of milestonesReached(total - 1, total, metas)) {
          await notifyStudent(tx, t.studentId, notices.meta(m, metas.find((x) => x > m) ?? null));
        }
      }
      await tx.update(classSession).set({ closedAt: now }).where(eq(classSession.id, cls.id));
      return 1;
    });
  }
  return n;
}

/** 5a. El recordatorio de la clase, N horas antes. No sale si reservó con menos anticipación que eso (regla 13). */
export async function sendReminders(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  const ahead = rules.recordatorioHoras * 60 * MIN;
  const rows = await db
    .select({ b: booking, c: classSession })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now), lte(classSession.startsAt, new Date(now.getTime() + ahead))));
  let n = 0;
  for (const { b, c } of rows) {
    if (b.createdAt.getTime() > c.startsAt.getTime() - ahead) continue;
    if (await notifyStudent(db, b.studentId, notices.recordatorio(b.id, await classLabel(db, c), await reformerNumber(db, b.reformerId)))) n++;
  }
  return n;
}

/** 5b. «Tu paquete vence», N días antes, si le quedan clases (regla 13). */
export async function sendExpiryNotices(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = await db
    .select({ id: studentPackage.id, studentId: studentPackage.studentId, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn })
    .from(studentPackage)
    .where(and(gte(studentPackage.expiresOn, today), lte(studentPackage.expiresOn, addDays(today, rules.venceAvisoDias))));
  let n = 0;
  for (const p of pkgs) {
    const left = p.classes === null ? null : await balanceOf(db, p.id);
    if (left !== null && left <= 0) continue;
    if (await notifyStudent(db, p.studentId, notices.paqueteVence(p.id, p.expiresOn, left, p.classes))) n++;
  }
  return n;
}

/** Un paso del reloj. Cada tarea va por su cuenta: si una falla, se anota y siguen las demás (queda en −1). */
export async function runBookingTick(db: Db, now: Date): Promise<Record<string, number>> {
  const steps: [string, () => Promise<number>][] = [
    ['clases', () => generateSessionsIfDue(db, now)],
    ['ofertas', () => expireOffers(db, now)],
    ['filas', () => closeWaitlists(db, now)],
    ['terminadas', () => closeFinishedClasses(db, now)],
    ['recordatorios', () => sendReminders(db, now)],
    ['vencimientos', () => sendExpiryNotices(db, now)],
  ];
  const out: Record<string, number> = {};
  for (const [name, step] of steps) {
    try {
      out[name] = await step();
    } catch (err) {
      console.error(`[reloj] falló "${name}"`, err);
      out[name] = -1;
    }
  }
  return out;
}

/**
 * Toma el paso de este minuto solo si el anterior fue hace 50 segundos o más, en una sola sentencia:
 * si dos procesos lo intentan a la vez, solo a uno le devuelve la fila (igual que `claimMaintenance`).
 */
export async function claimBookingTick(db: Db, now: Date): Promise<boolean> {
  const value = now.toISOString();
  const before = new Date(now.getTime() - 50_000).toISOString();
  const rows = await db
    .insert(systemState)
    .values({ key: 'reservas.reloj', value })
    .onConflictDoUpdate({
      target: systemState.key,
      set: { value, updatedAt: sql`now()` },
      setWhere: sql`(${systemState.value} #>> '{}')::timestamptz <= ${before}::timestamptz`,
    })
    .returning({ key: systemState.key });
  return rows.length > 0;
}

/** En el servidor: al arrancar y cada minuto. Nunca lanza: un fallo solo se anota. */
export function startBookingClock(getDb: () => Db) {
  const tick = () =>
    Promise.resolve()
      .then(async () => {
        const db = getDb();
        const now = new Date();
        if (await claimBookingTick(db, now)) await runBookingTick(db, now);
      })
      .catch((err) => console.error('[reloj] falló', err));
  void tick();
  const t = setInterval(tick, MIN);
  t.unref?.();
}
```

- [ ] **Step 5: Arrancarlo con el servidor.** En `src/instrumentation.ts`, después del bloque de la limpieza y antes de la llave que cierra `register`, agregar:

```ts
  if (process.env.NODE_ENV === 'production' || process.env.RELOJ === '1') {
    // El reloj de reservas tampoco debe impedir que el servidor arranque.
    try {
      const { startBookingClock } = await import('@/lib/booking/clock');
      const { db } = await import('@/db');
      startBookingClock(() => db);
    } catch (err) {
      console.error('[reloj] no se pudo arrancar el reloj de reservas', err);
    }
  }
```

- [ ] **Step 6: Correr y ver que pasa.**

Run: `P test tests/booking-clock.test.ts`. Expected: PASS, 13 pruebas.

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/booking/clock.ts src/lib/system-state.ts src/instrumentation.ts tests/booking-clock.test.ts
git commit -m "Reservas: el reloj (clases de 14 días, ofertas, tomadas, metas y avisos con tiempo)"
```

> **Correcciones de las tareas 9 a 12 tras su revisión (2026-11-25).** El código de la rama cambió respecto a los bloques de arriba:
> - **Tarea 9** (`ab49bcb`, `b05bdc3`): `moveBooking` llama a `assertActsFor`; el tope del Ilimitado es por alumna con `unlimitedUsed` (en `decide.ts`, que también usa `pickPackage`); vence las ofertas de las dos clases al tocarlas; con la clase que deja ya empezada dice «Esta clase ya empezó.». Si ella tiene un lugar ofrecido en la clase nueva (o al reservar, en `book`), se queda con ese reformer (`reformerForStudent` en `offers.ts`). 18 pruebas.
> - **Tarea 10** (`3d81100`, `147fcd1`): `requestFreeze` y `withdrawFreeze` llaman a `assertActsFor`; `resolveFreeze` es solo del equipo o el sistema (`StudioActor`, ahora en `core.ts`). Si al bloquear aparece una reserva en una clase no bloqueada, la transacción se repite (`LockSetChanged`). Una pausa aceptada tarde cuenta desde hoy (`effectiveSpan`), no toca clases ya empezadas y se rechaza si ya pasó toda o si el paquete venció. Cada clase regresa una sola vez (`status = 'reservada'` y `.returning()`). 17 pruebas.
> - **Tarea 11** (`8977282`, `d0d9b4d`): bloqueos con `no key update`; no se cancela una clase que ya terminó, aunque el reloj no la haya cerrado. Las canceladas tarde no recuperan su clase y la lista de espera no recibe aviso (dudas para las dueñas). 9 pruebas.
> - **Tarea 12** (`c8a3c9d`, `1633933`): las ofertas se vencen por clase con `lockClass` y `expireDueOffers` (sin «Se acabó el tiempo» al empezar); la fila se cierra bajo el bloqueo de su clase; cada clase va aparte, para que una falla no frene a las demás; el reloj arranca una sola vez por proceso; los recordatorios y vencimientos ya enviados no se vuelven a calcular; el recordatorio dice «hoy», «mañana» o el día. 21 pruebas.

---

### Task 13: La carga real y los dos comandos

`pnpm reservas:cargar` deja el estudio real y se puede correr muchas veces: solo pone lo que falta y nunca pisa lo que el estudio ya cambió. `pnpm reservas:paquete` le da un paquete a una alumna.

Dos datos son de ejemplo hasta que el estudio los confirme (spec, sección 11): qué coach da cada hora y el texto de dónde está cada reformer.

**Files:**
- Create: `src/lib/booking/seed-data.ts`
- Create: `src/lib/booking/seed.ts`
- Create: `scripts/reservas-cargar.ts`
- Create: `scripts/reservas-paquete.ts`
- Modify: `package.json` (dos scripts)
- Test: `tests/booking-seed.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-seed.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, packageType, reformer, scheduleSlot, setting } from '@/db/schema';
import { generateSessions } from '@/lib/booking/clock';
import { BOOKING_RULES_KEY } from '@/lib/booking/rules';
import { SEED_PACKAGE_TYPES, SEED_SCHEDULE } from '@/lib/booking/seed-data';
import { seedBooking } from '@/lib/booking/seed';
import { seedContent } from '@/lib/content/seed';
import { SEED_TEAM } from '@/lib/content/seed-data';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';
import { at } from './helpers/booking';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

describe('los datos reales', () => {
  it('los precios y vigencias son los de la página', () => {
    expect(SEED_PACKAGE_TYPES.map((t) => [t.key, t.priceCents / 100, t.classes, t.validityDays])).toEqual([
      ['muestra', 150, 1, 30],
      ['suelta', 200, 1, 30],
      ['8', 1450, 8, 30],
      ['12', 2100, 12, 30],
      ['16', 2650, 16, 45],
      ['ilimitado', 3400, null, 30],
    ]);
    expect(SEED_PACKAGE_TYPES.filter((t) => t.recommended).map((t) => t.key)).toEqual(['12']);
    expect(SEED_PACKAGE_TYPES.filter((t) => t.isTrial).map((t) => t.key)).toEqual(['muestra']);
  });

  it('el horario es de lunes a sábado, 7 a 10 AM y 6 a 8 PM, con coaches que están en el equipo', () => {
    expect(Object.keys(SEED_SCHEDULE)).toEqual(['07:00', '08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    const instructoras = SEED_TEAM.filter((t) => t.kind === 'instructora').map((t) => t.name);
    for (const [time, coaches] of Object.entries(SEED_SCHEDULE)) {
      expect(coaches, time).toHaveLength(6);
      for (const name of coaches) expect(instructoras, `${time}: ${name}`).toContain(name);
    }
  });
});

describe('pnpm reservas:cargar', () => {
  it('la primera vez pone reformers, paquetes, horario y reglas', async () => {
    expect(await seedBooking(db)).toEqual({ rules: true, reformers: 5, types: 6, slots: 42 });
    expect((await db.select().from(reformer)).map((r) => r.number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY))).toHaveLength(1);
    const lunes7 = await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '07:00'));
    expect(lunes7.map((s) => s.weekday).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('la segunda vez no agrega nada ni pisa lo que cambió el estudio', async () => {
    await seedBooking(db);
    await db.update(packageType).set({ priceCents: 220000 }).where(eq(packageType.key, '12'));
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const [slot] = await db.select().from(scheduleSlot).limit(1);
    await db.delete(scheduleSlot).where(eq(scheduleSlot.id, slot.id));
    expect(await seedBooking(db)).toEqual({ rules: false, reformers: 0, types: 0, slots: 0 });
    expect((await db.select().from(packageType).where(eq(packageType.key, '12')))[0].priceCents).toBe(220000);
    expect((await db.select().from(reformer).where(eq(reformer.number, 5)))[0].inUse).toBe(false);
    expect(await db.select().from(scheduleSlot)).toHaveLength(41);
  });

  it('con el horario cargado, el reloj crea las clases de 14 días', async () => {
    await seedBooking(db);
    // Lunes 23 de noviembre, 10:00 AM: de hoy quedan las 3 de la tarde; luego 5 días, una semana entera y el lunes 7.
    expect(await generateSessions(db, at('2026-11-23', '10:00'))).toBe(3 + 5 * 7 + 6 * 7 + 7);
    expect(await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-29'))).toHaveLength(0);
  });
});

describe('sin el equipo cargado', () => {
  it('avisa qué falta en vez de cargar un horario a medias', async () => {
    const vacia = await createTestDb();
    await expect(seedBooking(vacia)).rejects.toThrow('Corre primero pnpm db:seed');
    expect(await vacia.select().from(reformer)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Correr y ver que falla.**

Run: `P test tests/booking-seed.test.ts`. Expected: FAIL, no encuentra `@/lib/booking/seed-data`.

- [ ] **Step 3: Escribir `src/lib/booking/seed-data.ts`.**

```ts
/**
 * Los datos con los que arranca el sistema de reservas. Fuentes: `web/src/config/content.ts` (precios y vigencias)
 * y el horario que el estudio tiene hoy en Acuity. Todo se puede cambiar después desde el panel (2B).
 */

/** DE EJEMPLO: el texto de dónde está cada reformer falta confirmarlo con el estudio. */
export const SEED_REFORMERS = [
  { number: 1, label: 'junto a la entrada' },
  { number: 2, label: 'cerca de la entrada' },
  { number: 3, label: 'al centro del salón' },
  { number: 4, label: 'cerca del ventanal' },
  { number: 5, label: 'junto al ventanal' },
];

/** La vigencia de la clase muestra y de la suelta (30 días) falta confirmarla con el estudio. */
export const SEED_PACKAGE_TYPES: {
  key: string;
  name: string;
  subtitle: string;
  priceCents: number;
  classes: number | null;
  validityDays: number;
  isTrial: boolean;
  recommended: boolean;
  sortOrder: number;
}[] = [
  { key: 'muestra', name: 'Clase muestra', subtitle: 'Tu primera clase, una sola vez', priceCents: 15000, classes: 1, validityDays: 30, isTrial: true, recommended: false, sortOrder: 1 },
  { key: 'suelta', name: 'Clase suelta', subtitle: 'Sin compromiso', priceCents: 20000, classes: 1, validityDays: 30, isTrial: false, recommended: false, sortOrder: 2 },
  { key: '8', name: '8 clases', subtitle: '', priceCents: 145000, classes: 8, validityDays: 30, isTrial: false, recommended: false, sortOrder: 3 },
  { key: '12', name: '12 clases', subtitle: '', priceCents: 210000, classes: 12, validityDays: 30, isTrial: false, recommended: true, sortOrder: 4 },
  { key: '16', name: '16 clases', subtitle: '', priceCents: 265000, classes: 16, validityDays: 45, isTrial: false, recommended: false, sortOrder: 5 },
  { key: 'ilimitado', name: 'Ilimitado', subtitle: 'Una clase por día', priceCents: 340000, classes: null, validityDays: 30, isTrial: false, recommended: false, sortOrder: 6 },
];

/**
 * El horario semanal: por cada hora, la coach de lunes a sábado (6 nombres, como están en su ficha del equipo).
 * Las horas son las reales. DE EJEMPLO: qué coach da cada una falta confirmarlo con el estudio.
 */
export const SEED_SCHEDULE: Record<string, string[]> = {
  '07:00': ['Mary Tere', 'Mary Tere', 'Vero', 'Mary Tere', 'Vero', 'Gaby'],
  '08:00': ['Mary Tere', 'Gaby', 'Vero', 'Gaby', 'Vero', 'Gaby'],
  '09:00': ['Gaby', 'Vero', 'Mary Tere', 'Vero', 'Mary Tere', 'Vero'],
  '10:00': ['Vero', 'Mary Tere', 'Gaby', 'Mary Tere', 'Gaby', 'Vero'],
  '18:00': ['Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan'],
  '19:00': ['Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz'],
  '20:00': ['Vero', 'Gaby', 'Mary Tere', 'Gaby', 'Mary Tere', 'Andrea Silva Tappan'],
};
```

- [ ] **Step 4: Escribir `src/lib/booking/seed.ts`.**

```ts
import { count, isNull, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, reformer, scheduleSlot, teamMember } from '@/db/schema';
import { seedBookingRules } from './rules';
import { SEED_PACKAGE_TYPES, SEED_REFORMERS, SEED_SCHEDULE } from './seed-data';

/**
 * Pone los datos de arranque de reservas, solo donde faltan. Se puede correr muchas veces:
 * - reformers y tipos de paquete: agrega los que no están (por número y por clave) y no toca los demás;
 * - horario: solo se carga si no hay ninguna hora; una vez que el estudio lo edite, no se toca;
 * - reglas: solo si no hay.
 * Devuelve cuánto agregó de cada cosa.
 */
export async function seedBooking(db: Db): Promise<{ rules: boolean; reformers: number; types: number; slots: number }> {
  return db.transaction(async (tx) => {
    // Dos cargas a la vez se ponen en fila (si no, las dos verían el horario vacío).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reservas.cargar'))`);

    // El horario se arma primero: si falta una coach, no se carga nada.
    const [{ n }] = await tx.select({ n: count() }).from(scheduleSlot);
    const slotRows: (typeof scheduleSlot.$inferInsert)[] = [];
    if (n === 0) {
      const team = await tx.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(isNull(teamMember.removedAt));
      const byName = new Map(team.map((t) => [t.name, t.id]));
      for (const [startTime, coaches] of Object.entries(SEED_SCHEDULE)) {
        coaches.forEach((name, weekday) => {
          const coachId = byName.get(name);
          if (!coachId) throw new Error(`No está la ficha de "${name}" en el equipo. Corre primero pnpm db:seed.`);
          slotRows.push({ weekday, startTime, coachId });
        });
      }
    }

    const rules = await seedBookingRules(tx);
    const reformers = await tx.insert(reformer).values(SEED_REFORMERS).onConflictDoNothing({ target: reformer.number }).returning({ id: reformer.id });
    const types = await tx.insert(packageType).values(SEED_PACKAGE_TYPES).onConflictDoNothing({ target: packageType.key }).returning({ id: packageType.id });
    const slots = slotRows.length > 0 ? await tx.insert(scheduleSlot).values(slotRows).returning({ id: scheduleSlot.id }) : [];
    return { rules, reformers: reformers.length, types: types.length, slots: slots.length };
  });
}
```

- [ ] **Step 5: Correr y ver que pasa.**

Run: `P test tests/booking-seed.test.ts`. Expected: PASS, 6 pruebas.

- [ ] **Step 6: Escribir `scripts/reservas-cargar.ts`.**

```ts
import './_env';
import { closeDb, db } from '../src/db';
import { generateSessions } from '../src/lib/booking/clock';
import { seedBooking } from '../src/lib/booking/seed';

async function main() {
  const r = await seedBooking(db);
  const classes = await generateSessions(db, new Date());
  await closeDb();
  console.log(
    `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases de los próximos 14 días${r.rules ? ', más las reglas de arranque' : ''}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
```

- [ ] **Step 7: Escribir `scripts/reservas-paquete.ts`.**

```ts
import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { student } from '../src/db/schema';
import { balanceOf } from '../src/lib/booking/core';
import { grantPackage } from '../src/lib/booking/packages';
import { UserFacingError } from '../src/lib/errors';

const USAGE = 'Uso: pnpm reservas:paquete --correo sofia@correo.mx --paquete 12 [--nombre "Sofía Martínez"] [--desde 2026-12-01]\nPaquetes: muestra, suelta, 8, 12, 16, ilimitado.';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const { values } = parseArgs({
    options: {
      correo: { type: 'string' },
      paquete: { type: 'string' },
      nombre: { type: 'string' }, // solo hace falta si la alumna todavía no existe
      desde: { type: 'string' }, // día en que empieza; por omisión, hoy
    },
  });
  const email = values.correo?.trim().toLowerCase();
  const typeKey = values.paquete?.trim();
  if (!email || !typeKey) fail(USAGE);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`El correo "${email}" no parece válido.\n${USAGE}`);
  if (values.desde && !/^\d{4}-\d{2}-\d{2}$/.test(values.desde)) fail(`La fecha "${values.desde}" va como 2026-12-01.\n${USAGE}`);

  try {
    let [who] = await db.select({ id: student.id, name: student.name }).from(student).where(eq(student.email, email));
    if (!who) {
      const name = values.nombre?.trim();
      if (!name) fail(`No hay ninguna alumna con el correo ${email}. Para crearla, agrega --nombre "Su nombre".`);
      who = { id: randomUUID(), name };
      await db.insert(student).values({ ...who, email });
    }
    const packageId = await grantPackage(db, { kind: 'sistema' }, { studentId: who.id, typeKey, startsOn: values.desde }, new Date());
    console.log(`Listo: ${who.name} tiene su paquete "${typeKey}" (saldo: ${await balanceOf(db, packageId)}).`);
  } catch (err) {
    if (err instanceof UserFacingError) fail(err.message);
    throw err;
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 8: Los scripts en `package.json`.** En `"scripts"`, después de `"limpiar"`, agregar:

```json
    "reservas:cargar": "tsx scripts/reservas-cargar.ts",
    "reservas:paquete": "tsx scripts/reservas-paquete.ts",
```

- [ ] **Step 9: Probarlos a mano en una base aparte.** Para no tocar `.pglite/` (la base de `pnpm dev`):

En Git Bash:

```bash
P() { npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm "$@"; }
export DATABASE_URL=pglite:./.pglite-2a
P db:migrate && P db:seed && P reservas:cargar
P reservas:cargar
P reservas:paquete --correo sofia@prueba.mx --paquete 12 --nombre "Sofía Martínez"
P reservas:paquete --correo sofia@prueba.mx --paquete muestra
P reservas:paquete --correo sofia@prueba.mx --paquete muestra
unset DATABASE_URL && rm -rf .pglite-2a
```

Expected, en orden:
- la primera carga dice «5 reformers, 6 paquetes, 42 horas del horario» y un número de clases mayor que 0, «más las reglas de arranque»;
- la segunda dice «0 reformers, 0 paquetes, 0 horas del horario y 0 clases»;
- «Listo: Sofía Martínez tiene su paquete "12" (saldo: 12).»;
- la clase muestra entra la primera vez (saldo: 1) y la segunda responde «La clase muestra es una sola vez.» con salida 1.

`.pglite-*/` ya está en `.gitignore`: `git status --short` no debe listar esa carpeta.

- [ ] **Step 10: Tipos, estilo y commit.**

Run: `P exec tsc --noEmit` y `P lint`. Expected: sin errores.

```bash
git add src/lib/booking/seed-data.ts src/lib/booking/seed.ts scripts/reservas-cargar.ts scripts/reservas-paquete.ts package.json tests/booking-seed.test.ts
git commit -m "Reservas: carga del estudio real y comando para dar un paquete"
```

---

### Task 14: Los choques, con Postgres real

PGlite tiene una sola conexión, así que ahí nada corre a la vez. Estas pruebas usan un Postgres de verdad (`tests/pg/helpers.ts`) y obligan a que las operaciones se encimen: otra conexión toma un candado, se lanzan todas, se espera a que estén detenidas en Postgres y entonces se suelta.

**Files:**
- Test: `tests/pg/booking.pg.test.ts`

- [ ] **Step 1: Escribir `tests/pg/booking.pg.test.ts`.**

```ts
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { booking, classSession, student, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { expireOffers, runBookingTick } from '@/lib/booking/clock';
import { NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const MIN = 60_000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Obliga a que las operaciones se encimen de verdad: otra conexión toma el candado (`hold`), se lanzan todas,
 * se espera a que cada una esté detenida por un candado en Postgres y solo entonces se suelta.
 */
async function overlap<T>(hold: (tx: Tx) => Promise<unknown>, ops: (() => Promise<T>)[]) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held!: () => void;
  const holding = new Promise<void>((r) => (held = r));
  const holder = ctx.newDb().transaction(async (tx) => {
    await hold(tx);
    held();
    await gate;
  });
  await holding;
  const settled = Promise.allSettled(ops.map((op) => op()));
  try {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const r = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`);
      if ((r.rows[0] as { n: number }).n >= ops.length) break;
      if (Date.now() > deadline) throw new Error('Las operaciones no llegaron a esperar el candado');
      await sleep(25);
    }
  } finally {
    release();
    await holder;
  }
  return settled;
}

const holdClass = (classId: string) => (tx: Tx) => tx.select({ id: classSession.id }).from(classSession).where(eq(classSession.id, classId)).for('update');
const holdStudent = (studentId: string) => (tx: Tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, studentId)).for('update');
const reason = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? r.reason : null);

/** Cada prueba usa su propio día, para que las clases no choquen entre sí (un solo salón por hora). */
let day = 0;
const nextDate = () => `2026-11-${String(24 + (day++ % 6)).padStart(2, '0')}`;
let hour = 7;
const nextTime = () => `${String(hour++).padStart(2, '0')}:00`;

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

describe('reservas, con Postgres real', () => {
  it('dos alumnas por el mismo reformer a la vez: una lo toma y la otra ve el lugar tomado', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const a = await withPackage('A1');
    const b = await withPackage('B1');
    const want = studio.reformers[2].id;
    const r = await overlap(holdClass(cls), [
      () => book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls, reformerId: want }, NOW),
      () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cls, reformerId: want }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(PlaceTakenError);
    const rows = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.reformerId, want)));
    expect(rows).toHaveLength(1);
    expect((await balanceOf(ctx.db, a.pkg)) + (await balanceOf(ctx.db, b.pkg))).toBe(23);
  });

  it('la misma alumna reserva dos clases a la vez con una sola clase en su paquete: solo entra una', async () => {
    const date = nextDate();
    const c1 = await makeClass(ctx.db, studio, date, nextTime());
    const c2 = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A2', 'muestra');
    const r = await overlap(holdStudent(a.id), [
      () => book(ctx.db, alumna(a.id), { studentId: a.id, classId: c1 }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: c2 }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(NoCreditError);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(0);
  });

  it('una oferta que vence justo cuando la alumna la toma: se acabó el tiempo, una sola vez, y pasa a la siguiente', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const llena = await fillClass(ctx.db, cls, NOW);
    const a = await withPackage('A3');
    const b = await withPackage('B3');
    const ea = await joinWaitlist(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const eb = await joinWaitlist(ctx.db, alumna(b.id), { studentId: b.id, classId: cls }, NOW);
    const T = new Date(NOW.getTime() + 60 * MIN);
    await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, T);
    const late = new Date(T.getTime() + 30 * MIN);
    const r = await overlap<unknown>(holdClass(cls), [
      () => acceptOffer(ctx.db, alumna(a.id), { studentId: a.id, entryId: ea.entryId }, late),
      () => expireOffers(ctx.newDb(), late),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r[0] as PromiseFulfilledResult<unknown>).value).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    const entries = await ctx.db
      .select()
      .from(waitlistEntry)
      .where(inArray(waitlistEntry.id, [ea.entryId, eb.entryId]));
    expect(entries.find((e) => e.id === ea.entryId)?.status).toBe('vencida');
    expect(entries.find((e) => e.id === eb.entryId)?.status).toBe('ofrecida');
    const avisos = await ctx.db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, a.id), eq(studentNotification.kind, 'tiempo_acabado')));
    expect(avisos).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('una pausa que se acepta mientras la alumna reserva en esos días: no queda ninguna reserva dentro de la pausa', async () => {
    const date = nextDate();
    const cls = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A4');
    const req = await requestFreeze(ctx.db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate: date, toDate: date, reason: 'viaje' }, NOW);
    const r = await overlap<unknown>(holdStudent(a.id), [
      () => resolveFreeze(ctx.db, SISTEMA, { requestId: req.requestId, accept: true }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: cls }, NOW),
    ]);
    expect(r[0].status).toBe('fulfilled');
    // Si la pausa entró primero, reservar ya no se pudo; si la reserva entró primero, la pausa la regresó.
    if (r[1].status === 'rejected') expect(reason(r[1])).toBeInstanceOf(NoCreditError);
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.status, 'reservada')));
    expect(live).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('el estudio cancela una clase mientras una alumna la reserva: nadie se queda con lugar ni pierde su clase', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const a = await withPackage('A6');
    const r = await overlap<unknown>(holdClass(cls), [
      () => cancelClass(ctx.db, SISTEMA, { classId: cls }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: cls }, NOW),
    ]);
    expect(r[0].status).toBe('fulfilled');
    // Si la cancelación entró primero, reservar ya no se pudo; si la reserva entró primero, la cancelación la regresó.
    if (r[1].status === 'rejected') expect((reason(r[1]) as Error).message).toBe('El estudio canceló esta clase.');
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
    expect(live).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('dos pasos del reloj a la vez no duplican nada', async () => {
    const date = nextDate();
    const cls = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A5');
    await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const [c] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
    const end = new Date(c.startsAt.getTime() + 50 * MIN);
    const r = await Promise.all([runBookingTick(ctx.db, end), runBookingTick(ctx.newDb(), end)]);
    // Para esa hora ya terminaron también las clases de las pruebas de arriba: entre los dos pasos, cada una se cierra una sola vez.
    const closed = await ctx.db.select({ id: classSession.id }).from(classSession).where(isNotNull(classSession.closedAt));
    expect(r[0].terminadas).toBeGreaterThanOrEqual(0);
    expect(r[1].terminadas).toBeGreaterThanOrEqual(0);
    expect(r[0].terminadas + r[1].terminadas).toBe(closed.length);
    const taken = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.status, 'tomada')));
    expect(taken).toHaveLength(1);
    const metas = await ctx.db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, a.id), eq(studentNotification.kind, 'meta')));
    expect(metas).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correr.**

Run: `P test:pg`. Expected: PASS, las 6 nuevas y las que ya había (`concurrency.pg.test.ts`, `smoke.pg.test.ts`). La primera vez descarga los binarios de Postgres.

Si alguna falla, no se toca la prueba: el fallo dice qué bloqueo falta o en qué orden. Revisar la operación contra «Orden de los bloqueos» (tarea 5).

- [ ] **Step 3: Commit.**

```bash
git add tests/pg/booking.pg.test.ts
git commit -m "Reservas: pruebas de choques con Postgres real"
```

---

### Task 15: README y revisión completa

**Files:**
- Modify: `README.md`

- [ ] **Step 1: La variable del reloj.** En la tabla de variables de `README.md`, debajo del renglón de `LIMPIEZA`, agregar:

```md
| `RELOJ` | `1` corre el reloj de reservas también en local (cada minuto) | opcional | no |
```

- [ ] **Step 2: La sección de reservas.** Al final de `README.md` agregar:

```md
## Reservas (sub-proyecto 2)

Spec: `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`. Lo que hay hasta el paquete 2a son los datos y las reglas, sin pantallas.

- **Las reglas** viven en `src/lib/booking/`. `decide.ts` tiene las decisiones puras; cada operación (reservar, cancelar, cambiar, lista de espera, pausa) está en su archivo, abre una transacción, bloquea la clase y luego a la alumna, y escribe. Todas reciben la hora (`now`); ninguna usa `new Date()` por dentro.
- **Los valores de las reglas** (6 horas para cancelar, 30 minutos de la oferta, 15 días de pausa…) son el ajuste `reglasReservas` de la tabla `setting`, con su esquema en `src/lib/booking/rules.ts`. No está en `SETTING_SCHEMAS` porque no se publica en la página.
- **El saldo** de un paquete no se guarda: es la suma de `credit_movement`, que no se edita ni se borra (lo impide un disparador de la migración 0016).
- **El reloj** (`src/lib/booking/clock.ts`) corre cada minuto en producción: crea las clases de los próximos 14 días desde el horario semanal, vence las ofertas de la lista de espera, cierra las clases que terminaron y deja los recordatorios. En local, con `RELOJ=1`.
- **Los avisos** de la alumna se escriben en `student_notification`. Mandarlos por correo y a la app llega en el paquete 2e.

Comandos:

- `pnpm reservas:cargar` pone los 5 reformers, los 6 paquetes, el horario semanal, las reglas de arranque y las clases de los próximos 14 días. Necesita el equipo cargado (`pnpm db:seed`). Se puede correr muchas veces: solo agrega lo que falta y no pisa lo que el estudio ya cambió. Qué coach da cada hora y el texto de cada reformer son de ejemplo (`src/lib/booking/seed-data.ts`) hasta que el estudio los confirme.
- `pnpm reservas:paquete --correo x@y.mx --paquete 12 [--nombre "…"] [--desde 2026-12-01]` le da un paquete a una alumna (`muestra`, `suelta`, `8`, `12`, `16`, `ilimitado`). Con `--nombre` la crea si no existe.
```

- [ ] **Step 3: Revisión completa.** Detener `pnpm dev` si está corriendo y correr, en orden:

```bash
P lint
P exec tsc --noEmit
P test
P test:pg
P build
```

Expected: todo en verde. En `P test` deben pasar las pruebas nuevas (`booking-*.test.ts` y `schema-reservas-2a.test.ts`) y todas las que ya había.

Los e2e (`P test:e2e`) no cambian en este paquete: no se tocó ninguna pantalla. Se corren igual, una vez, para confirmar que la migración 0016 y el cambio en `src/instrumentation.ts` no rompen el panel. Expected: en verde.

- [ ] **Step 4: Ningún rastro en los commits.**

Run: `git log --format=%B main..HEAD | grep -ci claude`. Expected: `0`.

Run: `git status --short`. Expected: vacío.

- [ ] **Step 5: Commit.**

```bash
git add README.md
git commit -m "README: reservas (reglas, reloj y comandos del paquete 2a)"
```

- [ ] **Step 6: Avisar al usuario.** La rama `reservas-2a` queda lista en local. No se une a `main` ni se sube: lo decide el usuario.

---

## Pendientes que deja este paquete

- **Nombre de la coach en los avisos (2c).** `classLabel` usa el nombre de la ficha («Valeria de Santiago Ruiz»). El prototipo dice «Valeria». Cómo se acorta se decide con las pantallas del horario; se cambia en un solo lugar (`classLabel`, `src/lib/booking/core.ts`).
- **Datos de ejemplo.** Qué coach da cada hora y el texto de cada reformer (`src/lib/booking/seed-data.ts`). Están en las dudas para las dueñas.
- **Enseñar el lugar en la fila.** La regla `esperaEnsenaLugar` existe y arranca apagada; la consulta que da el lugar se escribe con su pantalla si algún día se enciende.
- **Aceptar pausas y cancelar clases** ya funcionan (`resolveFreeze`, `cancelClass`), sin pantalla hasta la 2B.
- **Mandar los avisos** por correo y a la app, con sus interruptores: paquete 2e.
- **Al desplegar:** correr `pnpm reservas:cargar` en Railway después de la migración; hasta entonces el reloj no encuentra horario y no crea clases.

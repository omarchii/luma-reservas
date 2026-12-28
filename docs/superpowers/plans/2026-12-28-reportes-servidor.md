# Reportes y pago a coaches, servidor (R0, N0 y R1): plan

> **Para quien lo ejecuta:** skill `superpowers:subagent-driven-development`, una tarea por agente, con la prueba primero. Pasos con `- [ ]`.

**Meta:** guardar el cupo y la coach titular de cada clase, y dejar hechas y probadas las cuentas de los reportes y el armado del Excel. Nada se ve.

**Cómo:** una migración sobre `class_session` (T1). Después, `src/lib/reportes/`: cada archivo separa la cuenta (función pura) de la lectura (consultas agrupadas). Aprobado por el usuario el 2026-12-28.

**Con:** Next 16, TypeScript, Drizzle, Postgres (PGlite en pruebas, Postgres real en `tests/pg`), Vitest, `write-excel-file` 4.1.13.

**Specs:** `docs/superpowers/specs/2026-12-22-reportes-4b-design.md` (§3 a §7, §10, §11) y `2026-12-22-nomina-4c-design.md` (§2, §3). La spec manda; si algo no cuadra con ella o con el código, se detiene esa parte y se avisa.

## Reglas para todas las tareas

- Solo servidor: ninguna pantalla, ruta, permiso, texto ni filtro nuevo a la vista. Nada de dinero: ni montos, ni ingresos.
- Todo solo lee, menos T1. Sin candados (`for update`) en `src/lib/reportes/`. Nunca una consulta por alumna o por clase.
- Los días son de Cancún: `studioDate`, `studioTime`, `addDays`, `daysBetween`, `weekdayOf` de `@/lib/booking/time`.
- Permiso en el servidor, al empezar cada lectura: `puede(e, 'clases.ver_todas')` o `puede(e, 'alumnas.ver')` (`@/lib/equipo/acceso`). `reportes.ver` y `reportes.exportar` nacen en R2.
- Comentarios y pruebas en español, como el código de al lado. El repo es público: nada real.
- Node 22.23.4: `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C <worktree> exec vitest run <archivo>`. Rutas absolutas, sin `cd`.
- Commit por tarea, en español, **sin** ninguna mención a Claude. Sin subir ni unir.

## Orden

| Tarea | Archivos | Espera a |
|---|---|---|
| T1 R0 y N0 | esquema, 0034, `cupo.ts`, `clock.ts`, `class-move.ts` | nada |
| T2 Periodo y ajuste | `periodo.ts`, `rules.ts` | T1 (el commit) |
| T3 Fin de paquete | `fin-de-paquete.ts` | T1 (el commit) |
| T4 Clases | `clases.ts` | T2 |
| T5 Paquetes y alumnas | `paquetes.ts`, `alumnas.ts`, `senas.ts` | T2 y T3 |
| T6 Excel | `columnas.ts`, `exportar.ts`, `package.json` | T4 y T5 (sus tipos) |
| T7 Medición y cuadre | `tests/pg/reportes-medida.pg.test.ts`, `tests/reportes-cuadre.test.ts` | T6 |

T2 y T3 van a la vez; T4 y T5 también. La revisión de T1 termina antes de T4.

---

### T1 · El cupo y la coach titular (R0 y N0)

**Archivos:** `src/db/schema/booking.ts`, `drizzle/0034_cupo-y-titular.sql` (con su `meta`), crear `src/lib/booking/cupo.ts`, `src/lib/booking/clock.ts` (`closeFinishedClasses`), `src/lib/booking/class-move.ts` (`changeCoachInTx`). Pruebas: `tests/booking-cupo.test.ts`, `tests/booking-titular.test.ts`, `tests/pg/migracion-cupo-titular.pg.test.ts`.

- [ ] **1. Pruebas que fallan.** Cupo: se guarda al cerrar (5 reformers, 2 alumnas: `cupo` 5, `cupoAproximado` false); sacar un reformer después no lo cambia; uno fuera de uso con alumna `tomada` o `falta` cuenta (4 en uso + 1 = 5); uno fuera de uso con `cancelada_tarde` no cuenta; clase sin reservas guarda su cupo; correr el reloj otra vez o corregir la lista no lo toca; una clase sin cerrar lo tiene vacío. Titular: el reloj, una clase extra, un horario nuevo y un `insert` directo la llenan; `changeClassCoach` cambia solo `coachId`; volver a su coach las deja iguales; un horario nuevo con otra coach cambia las dos.
- [ ] **2. Esquema**, en `classSession`:

```ts
    /** Cuántos lugares tuvo la clase, guardado al cerrarla (4b §3). Vacío: sin cerrar, o la cerró una versión anterior. No cambia después. */
    cupo: integer('cupo'),
    /** El cupo se calculó después y no al terminar (4b §3). */
    cupoAproximado: boolean('cupo_aproximado').notNull().default(false),
    /** A quién le tocaba la clase (4c §3): la llena el disparador `class_session_titular` al crearla. Vacía: no se sabe. */
    coachTitularId: uuid('coach_titular_id').references(() => teamMember.id, { onDelete: 'restrict' }),
```

y `check('class_session_cupo_check', sql`${t.cupo} >= 0`)`.

- [ ] **3. Migración:** `drizzle-kit generate --name cupo-y-titular`. Arriba, `SET LOCAL lock_timeout = '15s';--> statement-breakpoint` con el comentario de la 0033. Al final, a mano:

```sql
UPDATE "class_session" c SET
  "cupo" = (select count(*) from "reformer" r where r."in_use")
    + (select count(distinct b."reformer_id") from "booking" b join "reformer" r on r."id" = b."reformer_id"
       where b."class_id" = c."id" and not r."in_use" and b."status" in ('tomada', 'falta')),
  "cupo_aproximado" = true
WHERE c."closed_at" is not null;--> statement-breakpoint
UPDATE "class_session" SET "coach_titular_id" = "coach_id" WHERE "ajustada_at" is null;--> statement-breakpoint
CREATE FUNCTION class_session_titular() RETURNS trigger AS $$
BEGIN
  IF NEW.coach_titular_id IS NULL THEN NEW.coach_titular_id := NEW.coach_id; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER class_session_titular BEFORE INSERT ON "class_session" FOR EACH ROW EXECUTE FUNCTION class_session_titular();
```

- [ ] **4. `cupo.ts`:** `cupoSql(classId: SQLWrapper): SQL<number>`, la misma cuenta como subconsulta. La usan el cierre y, en T4, la lectura de una clase cerrada con `cupo` vacío.
- [ ] **5. Cierre:** `.set({ closedAt: now, cupo: cupoSql(classSession.id) })`, después de pasar las reservas a `tomada` o `falta`.
- [ ] **6. Coach:** `.set({ coachId: coach.id, ...(opts.manual ? { ajustadaAt: now } : { coachTitularId: coach.id }) })`.
- [ ] **7. Migración en Postgres real**, desde `carpetaAntesDe('cupo-y-titular')`: cerrada con uno fuera de uso ocupado, cerrada vacía, sin cerrar (queda vacía), ajustada (titular vacía), no ajustada; e insertar después sin titular.
- [ ] **8.** Vitest completo, `test:pg` de este archivo, `tsc --noEmit` y lint. Commit.

### T2 · Periodo y `renuevaDias`

**Archivos:** crear `src/lib/reportes/periodo.ts`; `src/lib/booking/rules.ts`; `tests/booking-rules.test.ts`, `tests/equipo-politicas.test.ts`. Prueba: `tests/reportes-periodo.test.ts`. Spec §4 y §7.4.

```ts
export type Seleccion = { tipo: 'semana' | 'mes'; dia: string } | { tipo: 'fechas'; desde: string; hasta: string };
export type Rango = { desde: string; hasta: string };
/** `hasta` nunca pasa de hoy; `fin` es el último día del periodo completo. */
export type Periodo = Rango & { tipo: Seleccion['tipo']; fin: string; enCurso: boolean; anterior: Rango };
export const PERIODO_DIAS_MAX = 366;
/** null: fecha que no existe, al revés, de más de 366 días o que empieza después de hoy. */
export function periodoDe(s: Seleccion, hoy: string): Periodo | null;
/** Sin comparación si el anterior empieza antes de la primera clase cerrada, o si no hay ninguna. */
export function seCompara(p: Periodo, primeraCerrada: string | null): boolean;
export async function primeraClaseCerrada(db: DbOrTx): Promise<string | null>;
/** El mes más reciente cuyo último día quedó a más de `renuevaDias` días de hoy. */
export function ultimoMesCompleto(hoy: string, renuevaDias: number): Rango;
```

- [ ] Pruebas primero: semana de lunes a domingo; en curso contra los mismos días del anterior; 31 de marzo contra febrero de 28 y de 29; dos fechas contra los mismos días justo antes y, en curso, contra los primeros días de ese anterior completo (del 10 al 19 de marzo, siendo 12: del 28 de febrero al 2 de marzo); 366 y 367 días; cruce de año; con 30, el 2 de marzo el último mes completo es diciembre y el 3 es enero.
- [ ] `renuevaDias: int(7, 90, 30)` en `bookingRulesSchema`, después de `nuevaDias`. Su renglón en Políticas espera a R2: súmalo a los excluidos de `equipo-politicas.test.ts` con el porqué.
- [ ] Commit.

### T3 · Cuándo se acabó un paquete

**Archivos:** crear `src/lib/reportes/fin-de-paquete.ts`. Prueba: `tests/reportes-fin-de-paquete.test.ts`. Spec §7.1.

```ts
export type MovimientoFin = { delta: number; reason: string; note: string | null; dia: string };
export type PaqueteFin = {
  id: string; studentId: string; typeId: string; name: string; classes: number | null;
  startsOn: string; expiresOn: string; createdAt: Date; saldo: number;
  /** Tiene una reserva `reservada`. */
  porVenir: boolean;
  /** Fecha de clase de su última reserva que gastó y no se devolvió. */
  ultimaGastada: string | null;
  /** Sus `ajuste` y `anulacion`, en orden. */
  movimientos: MovimientoFin[];
};
export function finDePaquete(p: PaqueteFin, hoy: string): string | null;
/** Sin anulados. Consultas agrupadas; sin `studentIds`, todas las alumnas. */
export async function leerPaquetesFin(db: Db, studentIds?: string[]): Promise<PaqueteFin[]>;
```

- [ ] Quitar lo deshecho: los movimientos de «Deshacer» llevan la nota `Se deshizo` (`src/lib/equipo/saldo.ts`) y solo se deshace el último cambio. Cada grupo `Se deshizo` se quita junto con los movimientos que revierte, los de justo antes. Exporta esa nota como constante desde `saldo.ts` para no repetir el texto.
- [ ] Una reserva «se devolvió» si la suma de sus movimientos en ese paquete ya no es negativa.
- [ ] Pruebas primero, con las funciones de verdad del panel (`devolverClase`, `ajustar…`, `deshacerCambio`): los trece casos de la prueba 5 de §11 y los dos ejemplos de §7.1 (10 de marzo; 1 de marzo). Commit.

### T4 · Clases: ocupación y faltas

**Archivos:** crear `src/lib/reportes/clases.ts`. Prueba: `tests/reportes-clases.test.ts`. Spec §5.

```ts
export type Cuenta = { clases: number; lugares: number; vinieron: number; faltaron: number; cancelaronTarde: number; sinMarcar: number };
export type ClaseContada = Cuenta & { id: string; dia: string; hora: string; coachId: string; aproximado: boolean };
export type Parte = { n: number; de: number; pct: number | null };
export const ocupacion: (c: Cuenta) => Parte;       // vinieron ÷ lugares
export const reservado: (c: Cuenta) => Parte;       // (vinieron + faltaron) ÷ lugares
export const faltasDeCien: (c: Cuenta) => Parte;    // faltaron ÷ (vinieron + faltaron)
export type ReporteClases = {
  total: Cuenta; anterior: Cuenta | null; canceladasPorEstudio: number; aproximado: boolean;
  porHora: (Cuenta & { diaSemana: number; hora: string })[];
  porCoach: (Cuenta & { coachId: string; nombre: string; horas: (Cuenta & { diaSemana: number; hora: string })[] })[];
  /** `studentId` solo con `alumnas.ver`; si no, null. */
  quienRepite: { studentId: string | null; nombre: string; faltas: number; tarde: number }[];
};
export async function reporteClases(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReporteClases>;
```

- [ ] Pruebas primero: 1, 3 y 4 de §11; se suma y luego se divide; lugares en 0 da `pct` null; cuenta desactivada cuenta en los números y no sale en `quienRepite`; clase movida va a su hora nueva; cancelada a mano cuenta y por horario no; clase cerrada con `cupo` vacío sale aproximada; dos coaches con el mismo nombre no se juntan; sin permiso, se niega. Commit.

### T5 · Paquetes y alumnas

**Archivos:** crear `src/lib/reportes/paquetes.ts` y `alumnas.ts`; `src/lib/equipo/senas.ts` solo si hace falta exportar algo que ya existe. **`FILTROS` no cambia.** Pruebas: `tests/reportes-paquetes.test.ts`, `tests/reportes-alumnas.test.ts`. Spec §6, §7.2 y §7.3.

```ts
export type Resultado = 'renovo' | 'a_tiempo' | 'no_renovo';
/** `activa` false: solo el nombre; `telefono` va null. */
export type AlumnaR = { studentId: string; nombre: string; telefono: string | null; activa: boolean };
export type RenglonRenovacion = AlumnaR & { packageId: string; paquete: string; fin: string; resultado: Resultado; renovadoPor: string | null };
export type RenglonMuestra = AlumnaR & { dia: string; resultado: 'compro' | 'a_tiempo' | 'no_compro' };
export type Proporcion = { si: number; aTiempo: number; no: number; de: number; pct: number | null }; // pct null mientras aTiempo > 0 o de = 0
export type ReportePaquetes = {
  renovacion: Proporcion; anterior: Proporcion | null; renglones: RenglonRenovacion[]; aTiempoHoy: RenglonRenovacion[];
  muestra: Proporcion; muestraAnterior: Proporcion | null; renglonesMuestra: RenglonMuestra[];
  ultimoMes: { mes: Rango; renovacion: Proporcion; anterior: Proporcion | null } | null;
};
export async function reportePaquetes(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReportePaquetes>;

export type RenglonAlumna = { studentId: string; nombre: string; telefono: string | null; desde: string; paquete: string; leQuedan: number | null };
export type ReporteAlumnas = { sinVenir: RenglonAlumna[]; noHanVuelto: RenglonAlumna[]; vencenPronto: RenglonAlumna[] };
export async function reporteAlumnas(db: Db, e: Equipo, now: Date): Promise<ReporteAlumnas>;
```

- [ ] `sinVenir` y `vencenPronto` salen de `evaluarAlumnas`; no se vuelven a definir.
- [ ] Pruebas primero: 2, 6 y 7 de §11, y las de §7.3 (compró antes de tomarla, suelta sí, cortesía no, muestra anulada no entra). Commit.

### T6 · El archivo de Excel

**Archivos:** crear `src/lib/reportes/columnas.ts` y `exportar.ts`; `package.json` y `pnpm-lock.yaml`. Prueba: `tests/reportes-exportar.test.ts`. Spec §10.1, §10.2 y §10.4.

- [ ] `write-excel-file` exacta en `4.1.13`. Revisa en el candado las que trae: nombres, licencias y que ninguna corra un script al instalar.

```ts
export type Archivo = 'clases' | 'alumnas' | 'paquetes' | 'todo';
/** `periodo` solo en 'clases' y 'paquetes'. */
export async function armarExcel(db: Db, e: Equipo, pedido: { archivo: Archivo; periodo?: Periodo }, now: Date): Promise<{ nombre: string; contenido: Buffer }>;
/** Cada columna de las tablas que se leen: 'permitida' o 'prohibida'. */
export const CLASIFICACION: Record<string, Record<string, 'permitida' | 'prohibida'>>;
```

- [ ] «Bajar todo» pide `clases.ver_todas` y `alumnas.ver`. Cada consulta nombra sus columnas; nunca `select()` completo.
- [ ] Pruebas primero, abriendo el `.xlsx`: hojas y columnas exactas; señuelos en cada campo prohibido y el año de nacimiento; columna sin clasificar falla; nombre con «=» como texto; el día no se recorre con `TZ` distinta; teléfono y claves como texto; desactivada, solo clave, nombre y estado. Commit.

### T7 · Cuadre y medición

- [ ] `tests/reportes-cuadre.test.ts`: pruebas 1, 2 y 10 de §11 juntas sobre un mes sembrado; pedir cada reporte y cada archivo no cambia ninguna tabla.
- [ ] `tests/pg/reportes-medida.pg.test.ts`, en Postgres real con 50,000 reservas (sembradas con `generate_series`): cada reporte en menos de 1 s y cuánto tarda «Bajar todo» y cuánta memoria pide. Anota los números en el archivo de estado. Si uno no llega, `explain analyze` y un índice en otra migración (0035).

## Cierre

- [ ] Revisión aparte de R1 contra la spec (Opus, high), y corregir.
- [ ] tsc, lint, Vitest completo y `test:pg` de lo nuevo.
- [ ] Avisar a la coordinación antes de subir. Una subida; leer CI y la lista de fotos de la Red (ninguna debe cambiar).
- [ ] Estado en `research\revisiones\reportes-4b-estado.md`: «Lista, espera el lote de enero».

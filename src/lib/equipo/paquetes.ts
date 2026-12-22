import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { auditLog, creditMovement, packageType, saleLine, student, studentPackage } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { formatMXN } from '@/lib/alumna/precios';
import { logAudit, type AuditEntry } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { vigenciaEnTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
import { A_LA_VENTA_MAX, NOMBRE_LARGO, NOMBRE_MAX_DE_ANTES, TOPE_A_LA_VENTA, VENDIDO_MIENTRAS, nombreLargo } from '@/lib/panel/ajustes/paquetes';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';

/*
 * Ajustes › Paquetes (dibujo del bloque 3, p7 y p8; plan de la 2b, rama 2, decisión 3). Un paquete se deja de vender
 * (`visible`) y se vuelve a vender; solo uno que nunca se vendió y no es la clase muestra se puede eliminar (crítica 1, F5).
 * Cambiarlo no toca lo ya comprado: `student_package` copia nombre, clases y vigencia, y el renglón de la venta
 * (`sale_line`) guarda su precio; quien estaba cobrando con el precio de antes recibe `PRECIO_CAMBIO`
 * (`venderEnTx`). Uno solo es el recomendado, y nunca la muestra. La clase muestra es fija: se cambia su precio, su
 * nombre, su vigencia y si se vende, pero no cuál es (la «una vez por persona», por cuenta y por celular, de
 * `grantPackageTx` y `muestra.ts` se revisa por tipo). Dos personas a la vez: cada paquete trae su marca. Recepción lee
 * (`ajustes.ver`); cambiar pide `paquetes.editar`.
 *
 * Los topes de la vitrina de Caja (3c, F6; dibujo `xf-tope` a `xf-nombre-error`, aprobado el 2026-12-22): hasta 10 a la venta
 * (cuentan también la muestra y la suelta) y nombres de hasta 30 letras. Lo que ya pasaba de eso se queda: no se suma otro, y
 * el nombre largo de antes solo tiene que caber si se cambia.
 */
export { NOMBRE_LARGO, TOPE_A_LA_VENTA };

export const NO_PAQUETE = 'Ese paquete ya no existe.';
export const SIN_PRECIO = 'Un paquete no cuesta $0: para darlo sin cobrar, se da como cortesía.';
export const NOMBRE_REPETIDO = 'Ya hay un paquete con ese nombre.';
/** El que se llama igual existe pero no se vende: no se ve en la venta, y sin esto no se entendería el choque. */
export const NOMBRE_REPETIDO_FUERA = 'Ya hay un paquete con ese nombre (no se está vendiendo).';
export const MUESTRA_UNA_CLASE = 'La clase muestra es de una clase.';
/** La muestra no puede ser la recomendada; cualquier otro paquete sí (el usuario, 2026-12-07). */
export const MUESTRA_NO_RECOMENDADA = 'La clase muestra no puede ser la recomendada.';
/** La clase muestra es fija (2b): se deja de vender, pero no se elimina (crítica 1, F5). */
export const MUESTRA_NO_SE_ELIMINA = 'La clase muestra no se elimina.';
const REVISA = 'Revisa los datos.';
const EN_PESOS = 'El precio va en pesos, sin centavos.';
const CLASES = 'Van de 1 a 200 clases.';
const VIGENCIA = 'La vigencia va de 1 a 365 días.';
/** $99,999, en centavos. */
const PRECIO_MAX = 9_999_900;

/** Sin caracteres de control: Postgres no acepta el nulo y saldría «Algo salió mal» en vez de «Revisa los datos.». */
const sinControl = (v: string) => !/\p{Cc}/u.test(v);
const marcaSchema = z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA);
/** Un nombre como se guarda: el acento en un solo carácter (NFC) y los espacios juntos. */
const nombreGuardado = (v: string) => v.normalize('NFC').replace(/\s+/g, ' ').trim();
/**
 * Con qué se comparan dos nombres para «no se repite» (revisión de calidad, M-3): una sola regla, en JS, sin depender del
 * `lower()` de Postgres (con el locale C no baja la «Á»). «Clásica» con el acento compuesto o suelto, en mayúsculas o con
 * espacios de más, es el mismo nombre.
 */
const claveNombre = (v: string) => nombreGuardado(v).toLocaleLowerCase('es');
const SIN_NOMBRE = 'Escribe el nombre del paquete.';
const subtituloSchema = z.string({ error: REVISA }).trim().max(80, 'El renglón de apoyo va hasta 80 letras.').refine(sinControl, REVISA);

export const datosPaqueteSchema = z.object({
  // Los caracteres de control se revisan antes de juntar los espacios (que convertiría un salto de renglón en espacio).
  nombre: z
    .string({ error: SIN_NOMBRE })
    .refine(sinControl, REVISA)
    .transform(nombreGuardado)
    // Lo que ya puede haber guardado; el tope de hoy (30, solo si el nombre cambia) lo revisa `revisarNombre`.
    .pipe(z.string().min(1, SIN_NOMBRE).max(NOMBRE_MAX_DE_ANTES, NOMBRE_LARGO)),
  subtitulo: subtituloSchema.default(''),
  precioCents: z.number({ error: 'Escribe el precio.' }).int(EN_PESOS).min(1, SIN_PRECIO).max(PRECIO_MAX, 'El precio va de $1 a $99,999.').refine((c) => c % 100 === 0, EN_PESOS),
  /** null = Ilimitado. */
  clases: z.number({ error: CLASES }).int(CLASES).min(1, CLASES).max(200, CLASES).nullable(),
  vigenciaDias: z.number({ error: VIGENCIA }).int(VIGENCIA).min(1, VIGENCIA).max(365, VIGENCIA),
  recomendado: z.boolean({ error: REVISA }).default(false),
});
export const cambioPaqueteSchema = datosPaqueteSchema.extend({
  // Al cambiar, `recomendado` es obligatorio (revisión P3-M4): sin él, el `default(false)` de crear le quitaría la marca sin
  // que nadie lo pidiera.
  recomendado: z.boolean({ error: REVISA }),
  // Sin `default('')`: el que no llega se queda como estaba (revisión de calidad, M-2); vacío sí lo borra.
  subtitulo: subtituloSchema.optional(),
  id: z.guid({ error: NO_PAQUETE }),
  marca: marcaSchema,
  /** Su lugar en la lista (1 = el primero; más allá del último, al final). Sin él, se queda donde está. */
  orden: z.number({ error: REVISA }).int(REVISA).min(1, REVISA).max(1000, REVISA).optional(),
  /**
   * «Deshacer»: a quién le vuelve la marca de recomendado que este tiene, con la marca que se le vio, en la misma transacción
   * que lo demás (revisión de los arreglos de E6, M1; revisión de F6). Si aquel ya cambió, choca con lo de aquel.
   */
  recomendadoA: z.object({ id: z.guid({ error: NO_PAQUETE }), marca: marcaSchema }).optional(),
  /**
   * «Volver a vender» de la hoja (crítica 1, F5; spec §8): además de guardar lo escrito, lo pone a la venta en la misma
   * transacción. Solo `true`: dejar de vender va por `ponerALaVenta`, que pregunta antes.
   */
  aLaVenta: z.literal(true, { error: REVISA }).optional(),
});
export const ventaPaqueteSchema = z.object({ id: z.guid({ error: NO_PAQUETE }), aLaVenta: z.boolean({ error: REVISA }), marca: marcaSchema });
export const eliminarPaqueteSchema = z.object({ id: z.guid({ error: NO_PAQUETE }) });
type DatosPaquete = z.output<typeof datosPaqueteSchema>;

export type PaqueteAjuste = {
  id: string;
  nombre: string;
  /** El renglón de apoyo («Solo este mes»); vacío si no trae. */
  subtitulo: string;
  precioCents: number;
  /** null = Ilimitado. */
  clases: number | null;
  vigenciaDias: number;
  recomendado: boolean;
  /** La clase muestra: una vez por persona, por cuenta y por celular (`muestra.ts`). Fija: el panel no la pone ni la quita. */
  muestra: boolean;
  /** Se vende en la app, en la web y en recepción. */
  aLaVenta: boolean;
  /** Su lugar en la lista, desde 1. */
  orden: number;
  /**
   * Alumnas que lo usan hoy (el dibujo: «14 alumnas lo tienen hoy; lo suyo no cambia»): activas, con un paquete de este tipo que
   * no vence y con clases por usar (el Ilimitado no tiene saldo: cuenta si no vence). Una alumna con dos iguales cuenta una vez.
   */
  alumnas: number;
  /** Alguna vez se vendió o se dio (hay un `student_package` de este tipo, en cualquier estado): ya no se puede eliminar. */
  seVendio: boolean;
  marca: string;
};
export type LecturaPaquetes = { paquetes: PaqueteAjuste[]; puedeCambiar: boolean };
/** Lo que devuelve un guardado: la lista ya cambiada (con las marcas nuevas de todos) y el paquete que se tocó. */
export type PaquetesGuardados = LecturaPaquetes & { id: string };
/**
 * Lo que devuelve `cambiarPaquete`: además, si cambió la vigencia, dónde los Términos siguen diciendo la de antes
 * (`vigenciaEnTextos`), para que la hoja avise con un botón a esa sección. El texto no cambia solo.
 */
export type PaqueteCambiado = PaquetesGuardados & { enTextos: EnTexto[] };

type FilaPaquete = typeof packageType.$inferSelect;

/** Lo que cuenta la marca: lo que cambia la hoja. El lugar en la lista no (moverlo no le pisa el guardado a nadie). */
const pieza = (t: FilaPaquete) => ({
  nombre: t.name, subtitulo: t.subtitle, precioCents: t.priceCents, clases: t.classes, vigenciaDias: t.validityDays, recomendado: t.recommended, aLaVenta: t.visible,
});
const ORDEN = [asc(packageType.sortOrder), asc(packageType.createdAt), asc(packageType.id)] as const;

async function paquetesDe(db: DbOrTx, now: Date): Promise<PaqueteAjuste[]> {
  const filas = await db.select().from(packageType).orderBy(...ORDEN);
  const tienen = await db
    .select({ typeId: studentPackage.typeId, n: sql<number>`count(distinct ${studentPackage.studentId})::int` })
    .from(studentPackage)
    .innerJoin(student, eq(student.id, studentPackage.studentId))
    // El saldo es la suma de sus movimientos, como en `loadPackagesMany`. Uno en fila que aún no empieza ya es suyo y cuenta.
    .where(
      and(
        eq(student.active, true),
        isNull(studentPackage.voidedAt),
        gte(studentPackage.expiresOn, studioDate(now)),
        or(isNull(studentPackage.classes), sql`(select coalesce(sum(${creditMovement.delta}), 0) from ${creditMovement} where ${creditMovement.packageId} = ${studentPackage.id}) > 0`),
      ),
    )
    .groupBy(studentPackage.typeId);
  const cuantas = new Map(tienen.map((x) => [x.typeId, Number(x.n)]));
  // Vendido alguna vez, en cualquier estado (vencido, en fila, de cortesía), o en una venta del 3a aunque su paquete no se
  // haya entregado (una compra en línea abierta, un renglón sin entregar): de eso depende «Eliminar».
  const vendidos = new Set([
    ...(await db.selectDistinct({ typeId: studentPackage.typeId }).from(studentPackage)).map((x) => x.typeId),
    ...(await db.selectDistinct({ typeId: saleLine.packageTypeId }).from(saleLine)).map((x) => x.typeId),
  ]);
  return filas.map((t, i) => ({
    id: t.id, ...pieza(t), muestra: t.isTrial, orden: i + 1, alumnas: cuantas.get(t.id) ?? 0, seVendio: vendidos.has(t.id), marca: marcaDe(pieza(t)),
  }));
}

const lectura = async (db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPaquetes> => ({
  paquetes: await paquetesDe(db, now),
  puedeCambiar: e.permissions.has('paquetes.editar'),
});

/** Gerencia y Recepción (`ajustes.ver`), o quien los cambia. */
export async function leerPaquetes(db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPaquetes> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('paquetes.editar')) throw new UserFacingError(SIN_PERMISO);
  return lectura(db, e, now);
}

/** Todo lo que cambia paquetes pasa por aquí primero: así «uno solo recomendado» y el orden no se cruzan entre dos. */
const candado = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:paquetes'))`);

/** Con el candado tomado: se leen todos los nombres (son pocos) y se comparan con `claveNombre`. */
async function nombreLibre(tx: Tx, nombre: string, salvo: string | null) {
  const filas = await tx.select({ id: packageType.id, name: packageType.name, visible: packageType.visible }).from(packageType);
  const otro = filas.find((f) => f.id !== salvo && claveNombre(f.name) === claveNombre(nombre));
  if (otro) throw new UserFacingError(otro.visible ? NOMBRE_REPETIDO : NOMBRE_REPETIDO_FUERA, 'nombre');
}

/**
 * Cómo dice la bitácora un cambio de nombre: «Cambió Promo: el nombre (antes, Oferta) y el precio…». De ahí lee
 * `seLlamabaAntes` el nombre anterior, así que se arma con esto y va siempre primero en el renglón (`queCambio`).
 */
const cambioA = (nombre: string) => `Cambió ${nombre}: `;
const SE_LLAMABA = 'el nombre (antes, ';

/** Si `nombre` es el que ese paquete tenía justo antes del de hoy: lo dice la última entrada que le puso el de hoy. */
async function seLlamabaAntes(tx: Tx, t: FilaPaquete, nombre: string): Promise<boolean> {
  const lePusoEste = cambioA(t.name) + SE_LLAMABA;
  const [ultimo] = await tx
    .select({ summary: auditLog.summary })
    .from(auditLog)
    .where(and(eq(auditLog.entity, 'paquete'), eq(auditLog.action, 'paquete.cambiar'), eq(auditLog.entityId, t.id), sql`starts_with(${auditLog.summary}, ${lePusoEste})`))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(1);
  const dice = `${lePusoEste}${nombre})`;
  // Después del nombre se acaba el renglón o sigue otro cambio («, » o « y »): un pedazo del nombre no cuenta.
  return !!ultimo?.summary.startsWith(dice) && /^(, | y |$)/.test(ultimo.summary.slice(dice.length));
}

/**
 * Un nombre nuevo, hasta 30 letras; el que ya estaba guardado más largo se acepta mientras no cambie, y también regresar a él
 * («Deshacer»): solo si es el que ese paquete tenía justo antes, y eso lo prueba la bitácora, no quien lo pide.
 */
async function revisarNombre(tx: Tx, nombre: string, t: FilaPaquete | null) {
  if (!nombreLargo({ nombre }, t && { nombre: t.name })) return;
  if (t && (await seLlamabaAntes(tx, t, nombre))) return;
  throw new UserFacingError(NOMBRE_LARGO, 'nombre');
}

/** Que quepa otro a la venta. Se cuenta con el candado de paquetes tomado: con nueve, dos personas a la vez no pasan las dos. */
async function cabeOtro(tx: Tx) {
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(packageType).where(eq(packageType.visible, true));
  if (Number(n) >= A_LA_VENTA_MAX) throw new UserFacingError(TOPE_A_LA_VENTA);
}

/** La bitácora de paquetes. Con la hora real: se escribe con el candado puesto, y de su orden depende `seLlamabaAntes`. */
const anotar = (tx: Tx, a: Pick<AuditEntry, 'actorId' | 'action' | 'entityId' | 'summary'>) => logAudit(tx, { ...a, entity: 'paquete', horaReal: true });

/** Le quita la marca de recomendado a todos (menos a `salvo`). */
const quitarRecomendado = (tx: Tx, salvo: string | null, now: Date) =>
  tx.update(packageType).set({ recommended: false, updatedAt: now }).where(and(eq(packageType.recommended, true), salvo ? ne(packageType.id, salvo) : undefined));

/** El paquete con el candado ya tomado, y que la marca sea la que se leyó. */
async function paraCambiar(tx: Tx, id: string, marca: string, now: Date): Promise<FilaPaquete> {
  const [t] = await tx.select().from(packageType).where(eq(packageType.id, id));
  if (!t) throw new UserFacingError(NO_PAQUETE);
  if (marcaDe(pieza(t)) !== marca) throw new CambioMientrasError((await paquetesDe(tx, now)).find((p) => p.id === id));
  return t;
}

/** Lo pone en el lugar `orden` (desde 1) y renumera la lista 1, 2, 3…; false si ya estaba ahí. */
async function reordenar(tx: Tx, id: string, orden: number): Promise<boolean> {
  const filas = await tx.select({ id: packageType.id, sortOrder: packageType.sortOrder }).from(packageType).orderBy(...ORDEN);
  const desde = filas.findIndex((f) => f.id === id);
  const hasta = Math.min(orden, filas.length) - 1;
  if (desde === hasta) return false;
  const lista = filas.filter((f) => f.id !== id);
  lista.splice(hasta, 0, filas[desde]);
  for (const [i, f] of lista.entries()) {
    if (f.sortOrder !== i + 1) await tx.update(packageType).set({ sortOrder: i + 1 }).where(eq(packageType.id, f.id));
  }
  return true;
}

const clasesTexto = (c: number | null) => (c === null ? 'Ilimitado' : String(c));

/** Lo que cambió, como lo dice la bitácora: «el precio de $2,100 a $2,300». */
function queCambio(t: FilaPaquete, d: DatosPaquete): string[] {
  const out: string[] = [];
  if (d.nombre !== t.name) out.push(`${SE_LLAMABA}${t.name})`);
  if (d.subtitulo !== t.subtitle) out.push('el renglón de apoyo');
  if (d.precioCents !== t.priceCents) out.push(`el precio de ${formatMXN(t.priceCents)} a ${formatMXN(d.precioCents)}`);
  if (d.clases !== t.classes) out.push(`las clases de ${clasesTexto(t.classes)} a ${clasesTexto(d.clases)}`);
  if (d.vigenciaDias !== t.validityDays) out.push(`la vigencia de ${t.validityDays} a ${d.vigenciaDias} días`);
  if (d.recomendado !== t.recommended) out.push(d.recomendado ? 'ahora es el recomendado' : 'ya no es el recomendado');
  return out;
}

/** Paquete nuevo: se vende al guardarlo, va al final de la lista y nunca es la muestra. */
export async function crearPaquete(db: Db, e: Equipo, raw: z.input<typeof datosPaqueteSchema>, now: Date): Promise<PaquetesGuardados> {
  puede(e, 'paquetes.editar');
  const d = parseInput(datosPaqueteSchema, raw);
  const id = await inBookingTx(db, async (tx) => {
    await candado(tx);
    await nombreLibre(tx, d.nombre, null);
    await revisarNombre(tx, d.nombre, null);
    await cabeOtro(tx);
    if (d.recomendado) await quitarRecomendado(tx, null, now);
    const [{ ultimo }] = await tx.select({ ultimo: sql<number | null>`max(${packageType.sortOrder})` }).from(packageType);
    const [t] = await tx
      .insert(packageType)
      .values({
        // La llave interna la pone el servidor (decisión 3): la usan la venta y la carga, nunca la pantalla.
        key: randomUUID(),
        name: d.nombre,
        subtitle: d.subtitulo,
        priceCents: d.precioCents,
        classes: d.clases,
        validityDays: d.vigenciaDias,
        recommended: d.recomendado,
        isTrial: false,
        visible: true,
        sortOrder: Number(ultimo ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: packageType.id });
    await anotar(tx, {
      actorId: e.id, action: 'paquete.crear', entityId: t.id,
      summary: `Creó el paquete ${d.nombre} · ${formatMXN(d.precioCents)}${d.recomendado ? ' · el recomendado' : ''}`,
    });
    return t.id;
  });
  return { id, ...(await lectura(db, e, now)) };
}

/**
 * Cambia lo de la hoja y, si viene `orden`, su lugar. Lo ya comprado no cambia. Sin nada distinto, no escribe nada. Si
 * cambió la vigencia, trae dónde los Términos dicen la de antes. Con `aLaVenta`, también lo pone a la venta (el «Volver a
 * vender» de la hoja).
 */
export async function cambiarPaquete(db: Db, e: Equipo, raw: z.input<typeof cambioPaqueteSchema>, now: Date): Promise<PaqueteCambiado> {
  puede(e, 'paquetes.editar');
  const d = parseInput(cambioPaqueteSchema, raw);
  const vigenciaAntes = await inBookingTx(db, async (tx) => {
    await candado(tx);
    let t = await paraCambiar(tx, d.id, d.marca, now);
    // En la misma transacción y con el mismo candado: entre la revisión y el guardado nadie más lo cambia.
    const otro = d.recomendadoA ? await paraCambiar(tx, d.recomendadoA.id, d.recomendadoA.marca, now) : null;
    if (otro && (otro.id === t.id || d.recomendado || !t.recommended)) throw new UserFacingError(REVISA);
    if (otro?.isTrial) throw new UserFacingError(MUESTRA_NO_RECOMENDADA, 'recomendado');
    if (t.isTrial && d.clases !== 1) throw new UserFacingError(MUESTRA_UNA_CLASE, 'clases');
    if (t.isTrial && d.recomendado) throw new UserFacingError(MUESTRA_NO_RECOMENDADA, 'recomendado');
    await nombreLibre(tx, d.nombre, t.id);
    await revisarNombre(tx, d.nombre, t);
    if (d.aLaVenta && !t.visible) await cabeOtro(tx);
    if (otro) {
      await quitarRecomendado(tx, otro.id, now);
      await tx.update(packageType).set({ recommended: true, updatedAt: now }).where(eq(packageType.id, otro.id));
      await anotar(tx, { actorId: e.id, action: 'paquete.cambiar', entityId: otro.id, summary: `${cambioA(otro.name)}ahora es el recomendado` });
      t = { ...t, recommended: false };
    }
    const datos: DatosPaquete = { ...d, subtitulo: d.subtitulo ?? t.subtitle };
    const cambios = queCambio(t, datos);
    if (cambios.length > 0) {
      if (d.recomendado && !t.recommended) await quitarRecomendado(tx, t.id, now);
      await tx
        .update(packageType)
        .set({ name: datos.nombre, subtitle: datos.subtitulo, priceCents: datos.precioCents, classes: d.clases, validityDays: d.vigenciaDias, recommended: d.recomendado, updatedAt: now })
        .where(eq(packageType.id, t.id));
    }
    if (d.orden !== undefined && (await reordenar(tx, t.id, d.orden))) cambios.push('su lugar en la lista');
    if (cambios.length > 0) {
      await anotar(tx, { actorId: e.id, action: 'paquete.cambiar', entityId: t.id, summary: cambioA(d.nombre) + joinEs(cambios) });
    }
    if (d.aLaVenta && !t.visible) {
      await tx.update(packageType).set({ visible: true, updatedAt: now }).where(eq(packageType.id, t.id));
      await anotar(tx, { actorId: e.id, action: 'paquete.a_la_venta', entityId: t.id, summary: `Volvió a vender ${datos.nombre}` });
    }
    return t.validityDays;
  });
  // Los Términos se leen después de guardar y fuera de la transacción: es un aviso, no bloquea nada.
  const enTextos = vigenciaAntes !== d.vigenciaDias ? vigenciaEnTextos(await getLegalTexts(db), vigenciaAntes, d.vigenciaDias) : [];
  return { id: d.id, ...(await lectura(db, e, now)), enTextos };
}

/**
 * Dejar de vender (lo esconde en la app, en la web y en recepción; quien ya lo tiene lo sigue usando hasta que venza) o
 * volver a vender. Una sola función: es el interruptor «Se vende» de la hoja.
 */
export async function ponerALaVenta(db: Db, e: Equipo, raw: z.input<typeof ventaPaqueteSchema>, now: Date): Promise<PaquetesGuardados> {
  puede(e, 'paquetes.editar');
  const d = parseInput(ventaPaqueteSchema, raw);
  await inBookingTx(db, async (tx) => {
    await candado(tx);
    const t = await paraCambiar(tx, d.id, d.marca, now);
    if (t.visible === d.aLaVenta) return;
    if (d.aLaVenta) await cabeOtro(tx);
    await tx.update(packageType).set({ visible: d.aLaVenta, updatedAt: now }).where(eq(packageType.id, t.id));
    await anotar(tx, {
      actorId: e.id, action: d.aLaVenta ? 'paquete.a_la_venta' : 'paquete.fuera_de_venta', entityId: t.id,
      summary: d.aLaVenta ? `Volvió a vender ${t.name}` : `Dejó de vender ${t.name}`,
    });
  });
  return { id: d.id, ...(await lectura(db, e, now)) };
}

/**
 * Eliminar un paquete (crítica 1, F5; spec §8): solo uno que nunca se vendió (ningún `student_package` ni renglón de
 * venta de ese tipo, en ningún estado) y que no es la clase muestra. Con el candado de paquetes y la fila tomada
 * (`for update`): una venta que ya lo leyó lo tiene con `for key share` (`grantPackageTx`) y aquí se espera a que termine;
 * al seguir, ve lo vendido y no borra (`VENDIDO_MIENTRAS`). Una venta que llega después espera al borrado y ya no lo
 * encuentra. Las FK `restrict` de `student_package.type_id` y de `sale_line.package_type_id` son el respaldo. Si era el
 * recomendado, ya no queda ninguno. Sin marca: no hay nada que pisar.
 */
export async function eliminarPaquete(db: Db, e: Equipo, raw: z.input<typeof eliminarPaqueteSchema>, now: Date): Promise<LecturaPaquetes> {
  puede(e, 'paquetes.editar');
  const d = parseInput(eliminarPaqueteSchema, raw);
  await inBookingTx(db, async (tx) => {
    await candado(tx);
    const [t] = await tx.select().from(packageType).where(eq(packageType.id, d.id)).for('update');
    if (!t) throw new UserFacingError(NO_PAQUETE);
    if (t.isTrial) throw new UserFacingError(MUESTRA_NO_SE_ELIMINA);
    const [vendido] = await tx.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.typeId, t.id)).limit(1);
    if (vendido) throw new UserFacingError(VENDIDO_MIENTRAS);
    // Con el 3a, un renglón de venta también ata el tipo (`sale_line.package_type_id`, FK `restrict`) aunque no haya
    // paquete: una compra en línea abierta o uno sin entregar. Mismo texto: sin esto, la FK daría «Algo salió mal».
    const [enVenta] = await tx.select({ id: saleLine.id }).from(saleLine).where(eq(saleLine.packageTypeId, t.id)).limit(1);
    if (enVenta) throw new UserFacingError(VENDIDO_MIENTRAS);
    await tx.delete(packageType).where(eq(packageType.id, t.id));
    await anotar(tx, { actorId: e.id, action: 'paquete.eliminar', entityId: t.id, summary: `Eliminó el paquete ${t.name}` });
  });
  return lectura(db, e, now);
}

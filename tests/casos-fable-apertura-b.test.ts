import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, gatewayEvent, moneyReview, packageAdjustment, payment, student, studentNote, studentVerification, teamMember, user } from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, celularesDeLosDatos, correosDeLosDatos } from '@/lib/acuity/plan';
import type { DatosAcuity } from '@/lib/acuity/formato';
import { borrarAlumna, buscarRestos, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { deliverPending } from '@/lib/avisos/entrega';
import { book } from '@/lib/booking/book';
import { closeFinishedClasses, runBookingTick } from '@/lib/booking/clock';
import { inBookingTx } from '@/lib/booking/core';
import { invariantesReservas } from '@/lib/booking/invariantes';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { yaLoRevise } from '@/lib/dinero/revisar';
import { corregirDatos, darDeAlta } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { cambiarPorAlumna, cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { recibirAviso } from '@/lib/pagos/aviso';
import { ESCENA, EXPORTADO_EL, datosDeEscena, datosDePrueba, escenaAcuity } from './helpers/acuity';
import { avisoDe, cobroEs } from './helpers/avisos';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, ELLA, SEÑAS, escenaCompleta, llenarY, rastros } from './helpers/borrar-alumna';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { entornoConekta, firmarComoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';
import { createTestDb } from './helpers/db';
import { anularDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

/*
 * Casos para romper `pnpm alumna:borrar` (Fable, 2026-12-22). Cada prueba dice lo que DEBE pasar. Las que quedan en `skip`
 * dicen encima por qué; el informe está en research/revisiones/apertura-casos-fable-b.md. Todas las horas se pasan como
 * `now`: ninguna depende del día en que se corre. Todos los datos son inventados.
 */

const correosMandados = vi.hoisted(() => [] as string[]);
vi.mock('@/lib/email', async (original) => ({
  ...(await original<typeof import('@/lib/email')>()),
  sendEmail: async (m: { to: string }) => void correosMandados.push(m.to),
}));

let db: Db;
let studio: Studio;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  correosMandados.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

const NOMBRE = `${ELLA.name} ${ELLA.lastName}`;
const esDeRecibo = (r: string) => r.startsWith('receipt: ');
const plan = async (correo = ELLA.email, now = AHORA) => {
  const p = await planBorrarAlumna(db, correo, now, { renuncia: true });
  if (!p) throw new Error('No la encontró');
  return p;
};
const borrar = async (correo = ELLA.email, now = AHORA) => {
  const p = await plan(correo, now);
  expect(p.detiene).toEqual([]);
  return borrarAlumna(db, { correo, codigo: p.codigo, renuncia: true }, now);
};
type Resultado = { ok: unknown } | { err: unknown };
const pronto = (p: Promise<unknown>): Promise<Resultado> => p.then((ok) => ({ ok }), (err: unknown) => ({ err }));

/** Todas las filas de todas las tablas, como texto. */
async function todo(): Promise<Record<string, string[]>> {
  const { rows } = await db.execute(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  const out: Record<string, string[]> = {};
  for (const { t } of rows as { t: string }[]) out[t] = ((await db.execute(sql`select row_to_json(x)::text as j from ${sql.identifier(t)} x`)).rows as { j: string }[]).map((r) => r.j);
  return out;
}

/* ───────────────────────────── El rastro ───────────────────────────── */

type Fk = { t: string; c: string; p: string; pc: string };
/**
 * Los renglones que son suyos, tabla por tabla: se baja desde `student` por las llaves foráneas (su venta, el pago de su
 * venta, el aviso de ese pago…). Devuelve la condición que los escoge en cada tabla. Sale del catálogo: una tabla nueva
 * que apunte a algo suyo entra sola.
 */
async function susRenglones(studentId: string): Promise<Map<string, SQL>> {
  const fks = (
    await db.execute(sql`
      select cl.relname as t, a.attname as c, pl.relname as p, pa.attname as pc
      from pg_constraint k
      join pg_class cl on cl.oid = k.conrelid
      join pg_class pl on pl.oid = k.confrelid
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      join pg_attribute pa on pa.attrelid = k.confrelid and pa.attnum = k.confkey[1]
      where k.contype = 'f' and k.connamespace = 'public'::regnamespace and array_length(k.conkey, 1) = 1`)
  ).rows as Fk[];
  const filas = new Map<string, Map<string, Record<string, unknown>>>();
  const guardar = (t: string, js: string[]) => {
    const m = filas.get(t) ?? new Map<string, Record<string, unknown>>();
    let nuevas = 0;
    for (const j of js) {
      if (m.has(j)) continue;
      m.set(j, JSON.parse(j) as Record<string, unknown>);
      nuevas += 1;
    }
    if (m.size) filas.set(t, m);
    return nuevas;
  };
  const leer = async (t: string, donde: SQL) => ((await db.execute(sql`select row_to_json(x)::text as j from ${sql.identifier(t)} as x where ${donde}`)).rows as { j: string }[]).map((r) => r.j);
  const condicion = (t: string): SQL | null => {
    const partes = fks
      .filter((f) => f.t === t && filas.has(f.p))
      .flatMap((f) => {
        const vals = [...new Set([...filas.get(f.p)!.values()].map((o) => o[f.pc]).filter((v) => v !== null && v !== undefined).map(String))];
        return vals.length ? [sql`x.${sql.identifier(f.c)}::text in (${sql.join(vals.map((v) => sql`${v}`), sql`, `)})`] : [];
      });
    return partes.length ? sql`(${sql.join(partes, sql` or `)})` : null;
  };
  guardar('student', await leer('student', sql`x.id = ${studentId}`));
  for (let crecio = true; crecio; ) {
    crecio = false;
    for (const t of new Set(fks.map((f) => f.t))) {
      if (t === 'student') continue;
      const donde = condicion(t);
      if (donde && guardar(t, await leer(t, donde)) > 0) crecio = true;
    }
  }
  const out = new Map<string, SQL>();
  for (const t of filas.keys()) {
    const d = t === 'student' ? null : condicion(t);
    if (d) out.set(t, d);
  }
  return out;
}

/**
 * Columnas de texto de sus renglones donde la app nunca escribe nada de ella: ids de quien cobró, referencias de la
 * pasarela, la copia del nombre del paquete, la tarjeta (marca y últimos 4, que se quedan con el dinero) y el recibo, que
 * conserva su nombre a propósito (decisión 4). Una columna nueva que no esté aquí se llena con sus datos y el borrado tiene
 * que limpiarla: si esta prueba falla por una columna nueva, o se limpia en borrar-alumna.ts o se anota aquí por qué no.
 */
const NO_LLEVAN_SUS_DATOS: Readonly<Record<string, readonly string[]>> = {
  sale: ['created_by', 'voided_by', 'terms_version'],
  sale_line: ['name'],
  payment: ['provider_ref', 'detail', 'registered_by'],
  refund: ['provider_ref', 'failure_code', 'created_by'],
  cash_movement: ['created_by'],
  credit_movement: ['actor_id'],
  money_review: ['reviewed_by'],
  gateway_event: ['event_id'],
  payment_attempt: ['attempt_ref'],
  student_package: ['name', 'voided_by'],
  receipt: ['prefix', 'snapshot'],
  package_sale: ['sold_by'],
  acuity_import_package: ['product'],
};
const TEXTO_SUYO = `${NOMBRE} ${ELLA.email} ${ELLA.phone}`;
const JSON_SUYO = { customer_info: { name: NOMBRE, email: ELLA.email, phone: ELLA.phone }, nota: TEXTO_SUYO, lista: [TEXTO_SUYO, { contacto: `${ELLA.name} 9987654321` }] };

/** Escribe su nombre, su correo y su celular en cada columna de texto y JSON de sus renglones (menos `student`, que se reescribe entera). */
async function llenarConSusDatos(studentId: string): Promise<{ llenas: string[]; noSeDejan: string[] }> {
  const donde = await susRenglones(studentId);
  const cols = (
    await db.execute(sql`
      select c.table_name as t, c.column_name as c, c.data_type as d from information_schema.columns c
      where c.table_schema = 'public' and c.data_type in ('text', 'character varying', 'json', 'jsonb')
        and not exists (select 1 from information_schema.key_column_usage k where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = c.column_name)
      order by 1, c.ordinal_position`)
  ).rows as { t: string; c: string; d: string }[];
  const llenas: string[] = [];
  const noSeDejan: string[] = [];
  await db.transaction(async (tx) => {
    // Sin los candados del dinero (son disparadores): es la prueba la que escribe, no la app. Las reglas `check` sí valen.
    await tx.execute(sql`set local session_replication_role = replica`);
    for (const { t, c, d } of cols) {
      const cond = donde.get(t);
      if (!cond || NO_LLEVAN_SUS_DATOS[t]?.includes(c)) continue;
      const valor = d === 'text' || d === 'character varying' ? sql`${TEXTO_SUYO}` : sql`${JSON.stringify(JSON_SUYO)}::jsonb`;
      // Renglón por renglón: una regla `check` que no deja llenar uno (la nota de anulada en una venta que no lo está) no impide llenar los demás.
      const renglones = (await tx.execute(sql`select x.ctid::text as r from ${sql.identifier(t)} as x where ${cond}`)).rows as { r: string }[];
      let alguno = false;
      for (const { r } of renglones) {
        try {
          await tx.transaction((sp) => sp.execute(sql`update ${sql.identifier(t)} set ${sql.identifier(c)} = ${valor} where ctid = ${r}::tid`));
          alguno = true;
        } catch {
          // No se deja: es un valor de lista (un estado, un motivo) o pide otra columna.
        }
      }
      (alguno ? llenas : noSeDejan).push(`${t}.${c}`);
    }
  });
  return { llenas, noSeDejan };
}

describe('el rastro', () => {
  it('con sus datos escritos en cada columna de texto y JSON de sus renglones, no queda nada salvo su nombre en el recibo', async () => {
    const e = await escenaCompleta(db, studio);
    // Lo que a esa escena le falta: una fila, un ajuste por salud y una venta anulada con su nota.
    const duena = await makeEquipo(db, 'duena');
    const llena = await makeClass(db, studio, '2026-12-23', '08:00');
    await llenarY(db, llena, 5, AHORA);
    await joinWaitlist(db, alumna(e.id), { studentId: e.id, classId: llena }, AHORA);
    await ajustarPaquete(db, duena, { studentId: e.id, packageId: e.caja.packageId, quedan: 8, motivo: 'salud_viaje' }, AHORA);
    const anulada = await ventaDeCajaDePrueba(db, { studentId: e.id, typeKey: '3', conRecibo: true, now: at('2026-12-11', '09:00') });
    await anularDePrueba(db, { saleId: anulada.saleId, por: duena.id, now: at('2026-12-11', '09:30') });

    const { llenas, noSeDejan } = await llenarConSusDatos(e.id);
    // Lo mínimo que tiene que haberse llenado: si la escena deja de tocar una de estas, la prueba ya no dice nada de ella.
    expect(llenas).toEqual(
      expect.arrayContaining([
        'cash_movement.note', 'credit_movement.note', 'freeze_request.team_note', 'gateway_event.note', 'gateway_event.raw', 'money_review.review_note', 'push_subscription.device',
        'refund.note', 'sale.buyer_name', 'sale.void_note', 'student_account.access_token', 'student_health.injury', 'student_note.text', 'student_notification.body',
        'student_notification.datos', 'student_session.ip_address', 'student_session.user_agent',
      ]),
    );
    expect((await rastros(db)).length).toBeGreaterThan(40);

    await borrar();
    expect({ quedo: await rastros(db), noSeDejan }).toEqual({ quedo: ['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela'], noSeDejan: expect.any(Array) as string[] });
    const restos = await buscarRestos(db, { correo: ELLA.email, telefono: ELLA.phone, nombre: NOMBRE });
    expect([...new Set(restos.map((x) => `${x.tabla}.${x.columna} ${x.que}`))]).toEqual(['receipt.snapshot nombre']);
  });

  it('la bitácora que escribe el panel de verdad, con el nombre, el correo y el celular que tenía antes de corregirlos', async () => {
    const VIEJA = { name: 'Ximena', lastName: 'Yzaguirre Tovalín', email: 'ximena.yzaguirre@ejemplo.mx', phone: '+52 998 111 2233' };
    const SEÑAS_VIEJAS = ['ximena', 'yzaguirre', 'tovalín', 'tovalin', '1112233', '111 2233'];
    const duena = await makeEquipo(db, 'duena');
    const t = (dia: string, hora: string) => at(`2026-12-${dia}`, hora);
    const { studentId: id } = await darDeAlta(db, duena, { altaId: randomUUID(), datos: VIEJA }, t('08', '09:00'));
    const venta = { ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] } };
    const v = await venderPaquete(db, duena, { studentId: id, ...venta }, t('08', '09:05'));
    await venderPaquete(db, duena, { studentId: id, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: true } }, t('08', '09:06'));
    await guardarNotaAlumna(db, duena, { studentId: id, text: 'Prefiere el reformer 2' }, t('08', '09:07'));

    // Reserva, cambio, cancelación a tiempo y tarde, llegada sin reserva: todo por el equipo.
    const [c1, c2, c3, c4] = [await makeClass(db, studio, '2026-12-10', '08:00'), await makeClass(db, studio, '2026-12-10', '18:00'), await makeClass(db, studio, '2026-12-11', '08:00'), await makeClass(db, studio, '2026-12-12', '08:00')];
    const r1 = await reservarPorAlumna(db, duena, { studentId: id, classId: c1 }, t('08', '10:00'));
    await cambiarPorAlumna(db, duena, { studentId: id, bookingId: r1.bookingId, toClassId: c2 }, t('08', '10:05'));
    const r3 = await reservarPorAlumna(db, duena, { studentId: id, classId: c3 }, t('08', '10:10'));
    await cancelarPorAlumna(db, duena, { studentId: id, bookingId: r3.bookingId, expected: 'a_tiempo' }, t('08', '10:15'));
    const r3b = await reservarPorAlumna(db, duena, { studentId: id, classId: c3 }, t('08', '10:20'));
    await cancelarPorAlumna(db, duena, { studentId: id, bookingId: r3b.bookingId, expected: 'tarde' }, t('11', '07:30'));
    await devolverClase(db, duena, { studentId: id, bookingId: r3b.bookingId, motivo: 'se_enfermo' }, t('11', '07:40'));
    const [devuelta] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.studentId, id));
    await deshacerCambio(db, duena, { studentId: id, adjustmentId: devuelta.id }, t('11', '07:41'));
    await ajustarPaquete(db, duena, { studentId: id, packageId: v.packageId, quedan: 9, motivo: 'salud_viaje' }, t('11', '07:45'));
    await recibirAlumna(db, duena, { classId: c4, alumna: { studentId: id }, llegada: true }, t('12', '08:05'));
    await closeFinishedClasses(db, t('12', '10:00'));

    // Una compra en línea, y otro cobro de la misma compra: pago de más, que Gerencia revisa.
    const compra = await compraDePrueba(db, { studentId: id, now: t('13', '09:00'), typeKey: '3' });
    await pagarCompraDePrueba(db, compra, t('13', '09:05'));
    const otra = 'ch_de_mas_1';
    const deMas = await pagoPendienteDePrueba(db, { saleId: compra.saleId, amountCents: compra.totalCents, referencia: otra, now: t('13', '09:06') });
    await pagarCompraDePrueba(db, { paymentId: deMas, referencia: otra, totalCents: compra.totalCents }, t('13', '09:10'));
    const [porRevisar] = await db.select().from(moneyReview).where(isNull(moneyReview.reviewedAt));
    await yaLoRevise(db, duena, { id: porRevisar.id, nota: 'Se le devolvió desde la pasarela' }, t('13', '10:00'));

    // Y entonces le corrigen el nombre, el correo y el celular: lo de arriba quedó escrito con los de antes.
    await corregirDatos(db, duena, { studentId: id, ...ELLA }, t('14', '09:00'));
    const frases = (await db.select().from(auditLog).where(eq(auditLog.actorId, duena.id))).map((a) => a.action);
    expect([...new Set(frases)].sort()).toEqual(['alumna.ajustar', 'alumna.alta', 'alumna.datos', 'alumna.deshacer', 'alumna.devolver', 'alumna.nota', 'alumna.vender', 'por_revisar.revisado', 'reserva.cambiar', 'reserva.cancelar', 'reserva.reservar']);
    expect((await rastros(db, SEÑAS_VIEJAS)).filter((r) => r.startsWith('audit_log')).length).toBeGreaterThan(0);

    await borrar();
    // Los recibos conservan el nombre con que se emitieron (decisión 4).
    expect((await rastros(db, [...SEÑAS, ...SEÑAS_VIEJAS])).filter((r) => !esDeRecibo(r))).toEqual([]);
    // Nada de salud en los motivos, y ninguna frase suya se quedó con otro nombre.
    const suyas = await db.select().from(auditLog).where(eq(auditLog.actorId, duena.id));
    expect(suyas.map((a) => a.summary).filter((s) => /enferm|salud/i.test(s))).toEqual([]);
    expect(await db.select().from(packageAdjustment).where(sql`${packageAdjustment.reason} in ('se_enfermo', 'salud_viaje')`)).toEqual([]);
    expect(await invariantesReservas(db, id, AHORA)).toEqual([]);
  });
});

/* ─────────────────────── Escrito de otra manera ─────────────────────── */

describe('su nombre escrito de otra manera en una nota de SU dinero', () => {
  /**
   * La nota la escribe Recepción a mano en «Ya lo revisé», ligada a su devolución. El borrado limpia esa nota; si algo de
   * ella no lo reconoce, al menos el comando debe decirlo (`buscarRestos`), no «no quedó nada más de ella».
   */
  it.each([
    { caso: 'en minúsculas', ella: { name: 'Xiomara', lastName: 'Zarzuela Quiroz' }, nota: 'ya le avisé a xiomara que no salió su devolución', queda: /xiomara/i },
    { caso: 'con el acento que ella no escribió al registrarse', ella: { name: 'Sofia', lastName: 'Zarzuela Quiroz' }, nota: 'Sofía pasó por su efectivo el viernes', queda: /sof[ií]a/i },
    { caso: 'con un apellido que son solo partículas (De la O)', ella: { name: 'Marisol', lastName: 'De la O' }, nota: 'La Sra. De la O pidió su devolución por teléfono', queda: /de la o(?![a-zñ])/i },
  ])('$caso: no queda, o el comando lo avisa', async ({ ella, nota, queda }) => {
    const id = await makeStudent(db, ella.name);
    await db.update(student).set({ ...ella, email: ELLA.email, phone: ELLA.phone }).where(eq(student.id, id));
    const c = await compraDePrueba(db, { studentId: id, now: at('2026-12-16', '09:00'), typeKey: '3' });
    await pagarCompraDePrueba(db, c, at('2026-12-16', '09:05'));
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: 100, status: 'fallido', now: AHORA });
    await db.insert(moneyReview).values({ kind: 'reembolso_fallido', causeId: refundId, refundId, saleId: c.saleId, reviewedBy: 'alguien', reviewedAt: AHORA, reviewNote: nota });
    const p = await plan();
    await borrar();
    const [m] = await db.select().from(moneyReview);
    const restos = await buscarRestos(db, p);
    const avisado = restos.some((r) => r.tabla === 'money_review' && r.columna === 'review_note');
    expect(queda.test(m.reviewNote ?? '') && !avisado, `quedó «${m.reviewNote}» y el comando dice que no quedó nada de ella`).toBe(false);
  });
});

describe('su nombre de pila en la nota de una clase suya', () => {
  it('en minúsculas y con algo de salud, como la escribe una coach: no queda, o el comando lo avisa', async () => {
    const e = await escenaCompleta(db, studio);
    await db.update(classSession).set({ staffNote: 'xiomara embarazada, cuidar abdominales' }).where(eq(classSession.id, e.pasada));
    const p = await plan();
    const r = await borrar();
    const [c] = await db.select().from(classSession).where(eq(classSession.id, e.pasada));
    const avisado = (r?.porLeer ?? []).some((x) => x.que === 'La nota de una clase' && x.cuando === 'Mar 15 dic · 8:00 AM') || (await buscarRestos(db, p)).some((x) => x.tabla === 'class_session');
    expect(/xiomara/i.test(c.staffNote ?? '') && !avisado, `quedó «${c.staffNote}» y el comando dice que no quedó nada de ella`).toBe(false);
  });
});

/* ───────────────────────────── Las demás ───────────────────────────── */

/**
 * Su escena, más una gemela (mismo nombre, mismo celular, un correo que contiene el suyo) con su propio dinero y sus
 * propias notas, una persona del equipo con su mismo correo y nombre que además es coach, y textos de otras que la nombran.
 */
async function conGemelaYEquipo() {
  const e = await escenaCompleta(db, studio);
  const gemela = await makeStudent(db, ELLA.name);
  const correoGemela = `la.${ELLA.email}`;
  await db.update(student).set({ lastName: ELLA.lastName, phone: ELLA.phone, email: correoGemela, emergencyName: 'Tránsito', emergencyPhone: '9981230099' }).where(eq(student.id, gemela));
  await db.insert(studentNote).values({ studentId: gemela, text: `Es prima de ${NOMBRE}, vienen juntas. Su cel: ${ELLA.phone}` });
  const caja = await ventaDeCajaDePrueba(db, { studentId: gemela, typeKey: '12', conRecibo: true, now: at('2026-12-10', '09:30') });
  const compra = await compraDePrueba(db, { studentId: gemela, now: at('2026-12-16', '10:00'), typeKey: '3' });
  await pagarCompraDePrueba(db, compra, at('2026-12-16', '10:05'));
  const raw = { type: 'order.paid', data: { object: { id: 'ord_gemela', customer_info: { name: NOMBRE, email: correoGemela, phone: '+529987654321' }, metadata: { pago_id: compra.paymentId } } } };
  await db.insert(gatewayEvent).values({ provider: 'conekta', eventId: 'ev-gemela', type: 'cobro.pagado', raw, receivedAt: AHORA, processedAt: AHORA, result: 'aplicado', paymentId: compra.paymentId, note: `Es de ${NOMBRE}` });
  const refundId = await reembolsoPasarelaDePrueba(db, { saleId: compra.saleId, paymentId: compra.paymentId, montoCents: 100, status: 'fallido', now: AHORA });
  await db.insert(moneyReview).values({ kind: 'reembolso_fallido', causeId: refundId, refundId, saleId: compra.saleId, reviewedBy: 'alguien', reviewedAt: AHORA, reviewNote: `Hablé con ${ELLA.name} al 9987654321 (${correoGemela})` });
  // La gemela va a la clase del lunes con ella, y a otra sola con su propia nota.
  await book(db, alumna(gemela), { studentId: gemela, classId: e.lunes }, AHORA);
  const sola = await makeClass(db, studio, '2026-12-24', '08:00');
  const r = await book(db, alumna(gemela), { studentId: gemela, classId: sola }, AHORA);
  await db.update(classSession).set({ staffNote: `${ELLA.name} pidió el reformer 2` }).where(eq(classSession.id, sola));
  await db.insert(auditLog).values([
    { action: 'alumna.alta', entity: 'alumna', entityId: gemela, summary: `Dio de alta a ${NOMBRE}` },
    { action: 'reserva.reservar', entity: 'reserva', entityId: r.bookingId, summary: `Reservó a ${NOMBRE} en la clase del jue 24 dic · 8:00 AM` },
    { action: 'venta.pago_en_linea', entity: 'venta', entityId: compra.saleId, summary: `${NOMBRE} pagó 3 clases en línea · $600` },
  ]);
  await db.insert(studentVerification).values({ id: 'de-la-gemela', identifier: `sign-in-otp-${correoGemela}`, value: '1:0', expiresAt: at('2026-12-21', '10:00') });
  // Otra alumna, con otro nombre, cuya nota la nombra a ella.
  const amiga = await makeStudent(db, 'Renata');
  await db.insert(studentNote).values({ studentId: amiga, text: `Viene con su amiga ${NOMBRE}` });
  // Del equipo: una cuenta con su mismo correo y su nombre, que además es coach, y su bitácora.
  await db.insert(user).values({ id: 'u-ella', name: NOMBRE, email: ELLA.email, role: 'recepcion', emailVerified: true });
  const [ficha] = await db.insert(teamMember).values({ name: ELLA.name, role: 'Instructora', kind: 'instructora', sortOrder: 2, userId: 'u-ella' }).returning();
  const suClase = await makeClass(db, studio, '2026-12-26', '08:00');
  await db.update(classSession).set({ coachId: ficha.id, staffNote: `La da ${ELLA.name}` }).where(eq(classSession.id, suClase));
  await db.insert(auditLog).values([
    { actorId: 'u-ella', action: 'clase.coach', entity: 'clase', entityId: suClase, summary: `Cambió la coach de la clase del sáb 26 dic · 8:00 AM (de Gaby a ${ELLA.name})` },
    { actorId: 'u-ella', action: 'cuenta.nombre', entity: 'user', entityId: 'u-ella', summary: `Cambió su nombre a ${NOMBRE}` },
  ]);
  return { e, gemela, amiga, caja, compra, suClase, ficha };
}

/** Las filas que son suyas: las que llevan su id o el id de otra fila suya (su venta, su pago, su reserva…). */
function suyasDe(foto: Record<string, string[]>, studentId: string): Set<string> {
  const ids = new Set([studentId]);
  const suyas = new Set<string>();
  const filas = Object.entries(foto).flatMap(([t, js]) => js.map((j) => ({ k: `${t}\u0000${j}`, o: JSON.parse(j) as Record<string, unknown> })));
  for (let crecio = true; crecio; ) {
    crecio = false;
    for (const f of filas) {
      if (suyas.has(f.k) || !Object.values(f.o).some((v) => typeof v === 'string' && ids.has(v))) continue;
      suyas.add(f.k);
      if (typeof f.o.id === 'string') ids.add(f.o.id);
      crecio = true;
    }
  }
  return suyas;
}

describe('las demás', () => {
  it('ninguna fila que no es suya cambia: ni la gemela, ni la cuenta del equipo con su correo, ni la coach con su nombre', async () => {
    const { e, gemela } = await conGemelaYEquipo();
    const antes = await todo();
    const suyas = suyasDe(antes, e.id);
    const p = await plan();
    const r = await borrar();
    // La clase del lunes tiene a la gemela: su nota no se toca y se avisa.
    expect(r?.notasPorRevisar).toHaveLength(1);
    const despues = await todo();
    const cambiadas: string[] = [];
    for (const [t, js] of Object.entries(antes)) {
      // Sus códigos se reconocen por su correo, no por su id: se miran aparte, abajo.
      if (t === 'student_verification' || t === 'student_rate_limit') continue;
      const quedan = new Set(despues[t]);
      for (const j of js) if (!suyas.has(`${t}\u0000${j}`) && !quedan.has(j)) cambiadas.push(`${t}: ${j.slice(0, 160)}`);
    }
    expect(cambiadas).toEqual([]);
    expect((await db.select().from(studentVerification)).map((x) => x.id)).toEqual(['de-la-gemela']);
    expect(await invariantesReservas(db, gemela, AHORA)).toEqual([]);
    // Lo que no se tocó porque no se sabe si es suyo, el comando lo dice (no «no quedó nada más de ella»).
    const restos = (await buscarRestos(db, p)).map((x) => `${x.tabla}.${x.columna} ${x.que}`);
    expect(restos).toEqual(expect.arrayContaining(['user.email correo', 'student_note.text nombre', 'audit_log.summary nombre', 'money_review.review_note celular']));
  });

  it('el dinero queda igual: ni una fila de más o de menos, y solo cambian los textos', async () => {
    const { e } = await conGemelaYEquipo();
    const DINERO: Readonly<Record<string, readonly string[]>> = {
      sale: ['buyer_name', 'void_note'], sale_line: ['delivery_issue'], payment: [], refund: ['note'], cash_movement: ['note'], receipt: ['email_attempts'], payment_attempt: [],
      payment_hold: [], money_review: ['review_note'], gateway_event: ['raw', 'note'], student_package: ['void_reason'], package_adjustment: ['reason'], cash_cut: [], cash_cut_line: [],
      folio_counter: [], package_sale: [], package_sale_payment: [],
    };
    const porId = (js: string[]) => new Map(js.map((j) => JSON.parse(j) as Record<string, unknown>).map((o) => [String(o.id ?? o.kind ?? JSON.stringify(o)), o]));
    const sumas = async () => (await db.execute(sql`
      select (select coalesce(sum(total_cents), 0) from sale where status = 'pagada')::int as vendido,
             (select coalesce(sum(amount_cents), 0) from payment where status = 'pagado')::int as cobrado,
             (select coalesce(sum(amount_cents), 0) from cash_movement)::int as caja,
             (select coalesce(sum(amount_cents), 0) from refund where status = 'hecho')::int as devuelto,
             (select count(*) from receipt)::int as recibos`)).rows[0];
    const antes = await todo();
    const sumasAntes = await sumas();
    const movAntes = new Set(antes.credit_movement);
    await borrar();
    const despues = await todo();
    const distinto: string[] = [];
    for (const [t, puede] of Object.entries(DINERO)) {
      const a = porId(antes[t]);
      const d = porId(despues[t]);
      if (a.size !== d.size) distinto.push(`${t}: había ${a.size} filas y hay ${d.size}`);
      for (const [id, fila] of a) {
        const ahora = d.get(id);
        if (!ahora) distinto.push(`${t} ${id}: ya no está`);
        else for (const k of Object.keys(fila)) if (!puede.includes(k) && JSON.stringify(fila[k]) !== JSON.stringify(ahora[k])) distinto.push(`${t}.${k} ${id}: ${JSON.stringify(fila[k])} → ${JSON.stringify(ahora[k])}`);
      }
    }
    expect(distinto).toEqual([]);
    expect(await sumas()).toEqual(sumasAntes);
    // Las clases: los movimientos de antes siguen (solo cambia la nota de salud) y los nuevos son de ella, por sus reservas canceladas.
    const sinNota = (j: string) => JSON.stringify({ ...(JSON.parse(j) as Record<string, unknown>), note: null });
    const antesSinNota = new Set([...movAntes].map(sinNota));
    const nuevos = despues.credit_movement.filter((j) => !antesSinNota.has(sinNota(j))).map((j) => JSON.parse(j) as { student_id: string; reason: string });
    expect(despues.credit_movement.length - nuevos.length).toBe(movAntes.size);
    expect(nuevos.every((m) => m.student_id === e.id && m.reason.startsWith('cancelacion'))).toBe(true);
    expect(await invariantesReservas(db, e.id, AHORA)).toEqual([]);
  });
});

/* ─────────────────────── Lo que llega después ─────────────────────── */

describe('lo que llega después de borrarla', () => {
  it('un aviso de Conekta de un pago suyo (devolución hecha desde el panel de Conekta) no vuelve a guardar su nombre, su correo ni su celular', async () => {
    const { publica, privada } = llavesAvisoDePrueba();
    for (const [k, v] of Object.entries(entornoConekta(publica))) vi.stubEnv(k, v);
    const id = await makeStudent(db, ELLA.name);
    await db.update(student).set(ELLA).where(eq(student.id, id));
    const pagada = at('2026-12-16', '09:05');
    const c = await compraDePrueba(db, { studentId: id, now: at('2026-12-16', '09:00'), typeKey: '3', pendiente: null });
    const orden = 'ord_2tardia8Kq';
    const paymentId = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, proveedor: 'conekta', referencia: orden, now: at('2026-12-16', '09:00') });
    await inBookingTx(db, (tx) =>
      aplicarAvisoTx(tx, { proveedor: 'conekta', aviso: avisoDe({ tipo: 'cobro.pagado', referencia: orden, pagoId: paymentId, montoCents: c.totalCents, cobradoEn: pagada }), confirmado: cobroEs({ estado: 'pagado', referencia: orden, montoCents: c.totalCents, cobradoEn: pagada }) }, pagada),
    );
    await borrar();
    expect((await rastros(db)).filter((r) => !esDeRecibo(r))).toEqual([]);

    // Tres días después. La forma del aviso es la de docs/order de Conekta, la misma que usa `sinDatosEnAviso`.
    const tarde = at('2026-12-23', '12:00');
    const cuerpo = JSON.stringify({
      id: 'evt_tardio_1', type: 'order.refunded', livemode: false, object: 'event',
      data: {
        object: {
          id: orden, object: 'order', amount: c.totalCents, amount_refunded: c.totalCents, currency: 'MXN', payment_status: 'refunded',
          customer_info: { customer_id: 'cus_2x', name: NOMBRE, email: ELLA.email, phone: '+529987654321', object: 'customer_info' },
          metadata: { pago_id: paymentId },
        },
        previous_attributes: { amount_refunded: 0, payment_status: 'paid' },
      },
    });
    const res = await recibirAviso(db, { proveedor: 'conekta', cuerpo, encabezados: new Headers({ digest: firmarComoConekta(cuerpo, privada) }) }, tarde);
    expect(res.status).toBe(200);
    // Sí llegó, sí quedó ligado a su pago y sí está en «Por revisar».
    const [g] = await db.select().from(gatewayEvent).where(eq(gatewayEvent.eventId, 'evt_tardio_1'));
    expect(g).toMatchObject({ result: 'no_cuadra', paymentId });
    expect(await db.select().from(moneyReview).where(and(eq(moneyReview.gatewayEventId, g.id), isNull(moneyReview.reviewedAt)))).toHaveLength(1);
    // Y de ella no volvió nada.
    expect((await rastros(db)).filter((r) => !esDeRecibo(r))).toEqual([]);
  });

  /** Dejó vencer una compra (la pasarela confirmó que se canceló el cobro), se borró, y días después Conekta avisa que ese cobro sí se pagó. */
  async function pagoTardio() {
    const id = await makeStudent(db, ELLA.name);
    await db.update(student).set(ELLA).where(eq(student.id, id));
    const c = await compraDePrueba(db, { studentId: id, now: at('2026-12-18', '09:00'), typeKey: '12', status: 'vencida' });
    await db.update(payment).set({ status: 'vencido', closedAt: at('2026-12-18', '09:30') }).where(eq(payment.id, c.paymentId));
    await borrar();
    const tarde = at('2026-12-23', '12:00');
    const r = await pagarCompraDePrueba(db, c, tarde);
    return { id, c, tarde, r };
  }

  // PENDIENTE, lo decide la coordinación (es dinero y espera al usuario). Causa: `aplicarAvisoTx` (src/lib/pagos/aplicar.ts)
  // entrega el paquete «sin exigir cuenta activa» y `deMas` no mira si la cuenta es de una borrada: el pago se aplica y no
  // queda nada en «Por revisar».
  it.skip('un pago tardío de una compra suya que había vencido queda en «Por revisar»: el estudio tiene dinero de alguien que ya no existe', async () => {
    const { id, c } = await pagoTardio();
    const [p] = await db.select().from(payment).where(eq(payment.id, c.paymentId));
    expect(p.status).toBe('pagado');
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s).toMatchObject({ name: 'Alumna borrada', active: false });
    const enRevision = await db.select().from(moneyReview).where(isNull(moneyReview.reviewedAt));
    expect(enRevision.filter((m) => m.paymentId === c.paymentId || m.saleId === c.saleId)).toHaveLength(1);
  });

  // PENDIENTE, lo decide la coordinación junto con el de arriba. Causa: `mandarRecibosPendientes` (src/lib/compra/correo-recibo.ts)
  // no mira si la cuenta está activa ni el dominio del correo, y le manda el recibo a `<uuid>@alumna-borrada.invalid`.
  it.skip('por ese pago tardío no sale ningún correo a la dirección de una borrada, ni vuelve nada de ella', async () => {
    const { tarde } = await pagoTardio();
    vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
    const correos: string[] = [];
    for (const min of [1, 40, 200, 800]) {
      const t = new Date(tarde.getTime() + min * 60_000);
      await runBookingTick(db, t);
      await mandarRecibosPendientes(db, t, { armar: (r) => ({ to: r.correo, subject: '', html: '', text: '' }) as never, enviar: async (m) => void correos.push(m.to) });
    }
    expect(correos).toEqual([]);
    expect((await rastros(db)).filter((r) => !esDeRecibo(r))).toEqual([]);
  });

  it('con una clase suya que ya empezó y todavía sin pasar lista: o se detiene, o el reloj la cierra después sin fallar, sin correos y con sus clases cuadradas', async () => {
    const id = await makeStudent(db, ELLA.name);
    await db.update(student).set(ELLA).where(eq(student.id, id));
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-19', '09:00'));
    const enCurso = await makeClass(db, studio, '2026-12-20', '09:50');
    const { bookingId } = await book(db, alumna(id), { studentId: id, classId: enCurso }, at('2026-12-19', '09:05'));
    const p = await plan();
    if (p.detiene.length > 0) {
      expect(p.detiene.join(' ')).toMatch(/termine/);
      return;
    }
    await borrarAlumna(db, { correo: ELLA.email, codigo: p.codigo, renuncia: true }, AHORA);
    const correos: string[] = [];
    for (const t of [at('2026-12-20', '10:41'), at('2026-12-20', '12:00'), at('2026-12-21', '12:00')]) {
      await runBookingTick(db, t);
      await deliverPending(db, t, { sendEmail: async (m) => void correos.push(m.to), push: null, origin: 'https://app.ejemplo.mx', assetsBase: 'https://app.ejemplo.mx' });
    }
    const [b] = await db.select().from(booking).where(eq(booking.id, bookingId));
    expect(b.status).not.toBe('reservada');
    expect(correos).toEqual([]);
    expect(await invariantesReservas(db, id, at('2026-12-21', '12:00'))).toEqual([]);
    expect(await rastros(db)).toEqual([]);
  });

  it('el equipo ya no puede escribirle una nota (la ficha que se quedó abierta en Recepción)', async () => {
    const e = await escenaCompleta(db, studio);
    const duena = await makeEquipo(db, 'duena');
    await borrar();
    const r = await pronto(guardarNotaAlumna(db, duena, { studentId: e.id, text: `${ELLA.name} pidió que la borráramos: no volver a escribirle` }, at('2026-12-20', '10:05')));
    expect({ rechazada: 'err' in r, notas: await db.select().from(studentNote).where(eq(studentNote.studentId, e.id)) }).toEqual({ rechazada: true, notas: [] });
  });
});

/* ───────────────────────────── Acuity ───────────────────────────── */

describe('una importada de Acuity', () => {
  const { corte, ahora } = ESCENA;
  const importar = async (datos: DatosAcuity) => {
    const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora, celularesDeLosDatos(datos));
    const p = armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: true });
    return aplicarPlan(db, datos, { corte, exportHora: EXPORTADO_EL, planHash: p.hash, planSeco: p }, ahora);
  };
  /** La escena importada y Eva borrada. Devuelve su correo y lo que Acuity sabe de ella. */
  async function evaBorrada() {
    db = await createTestDb(); // la escena trae su propio estudio
    const escena = await escenaAcuity(db);
    const datos = datosDeEscena();
    await importar(datos);
    const [eva] = await db.select().from(student).where(eq(student.id, escena.eva));
    const correo = eva.email.toLowerCase();
    const seco = await planBorrarAlumna(db, eva.email, ahora, { renuncia: true });
    await borrarAlumna(db, { correo: eva.email, codigo: seco!.codigo, renuncia: true }, ahora);
    expect(await db.select().from(student).where(sql`lower(${student.email}) = ${correo}`)).toEqual([]);
    return { correo, datos, enAcuity: datos.clientas.find((c) => c.correo === correo)! };
  }
  const conSuCorreo = (correo: string) => db.select({ name: student.name, lastName: student.lastName, phone: student.phone }).from(student).where(sql`lower(${student.email}) = ${correo}`);

  it('si se vuelve a importar el mismo archivo después de borrarla, no vuelve a aparecer', async () => {
    const { correo, datos } = await evaBorrada();
    await pronto(importar(datos));
    expect(await conSuCorreo(correo)).toEqual([]);
  });

  // DECIDIDO por la sesión (2026-12-22): se cuida a mano. `alumna:borrar` y su guía mandan borrarla en Acuity mismo, de donde
  // sale un archivo nuevo. Causa: el importador (src/lib/acuity/foto.ts) no sabe quién pidió que la borraran.
  it.skip('con un archivo nuevo de Acuity, donde ella sigue de clienta y trae una cita nueva, no la vuelve a crear con su nombre y su celular', async () => {
    const { correo, datos, enAcuity } = await evaBorrada();
    const nuevo = datosDePrueba({
      clientas: [{ ...enAcuity, fila: 2 }],
      paquetes: [],
      reservas: [{
        idAcuity: 'A-9', correo, nombre: enAcuity.nombre, apellido: enAcuity.apellido, telefono: enAcuity.telefono, fecha: '2027-01-07', hora: '18:00', tipo: 'Reformer grupal',
        coach: 'Gaby', codigo: '', pagada: true, pagadoEnLineaCents: 25000, reservadaEl: '2026-12-29T10:00:00-05:00', cancelada: false, fila: 2,
      }],
      mapa: datos.mapa,
    });
    await pronto(importar(nuevo));
    // Que el importador se niegue o que la salte, pero que sus datos no vuelvan solos a la base.
    expect(await conSuCorreo(correo)).toEqual([]);
  });
});

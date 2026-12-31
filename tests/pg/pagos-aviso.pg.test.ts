import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { gatewayEvent, moneyReview, sale, studentNotification, studentPackage } from '@/db/schema';
import type * as Conductores from '@/lib/pagos/conductores';
import { aplicarConsulta, recibirAviso } from '@/lib/pagos/aviso';
import { at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { ventaAbiertaDePrueba } from '../helpers/dinero';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/* El mismo pago por dos caminos a la vez, de verdad en Postgres (spec del dinero, §18: carrera 2; §9: la fila del aviso primero). */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => ({ ...(await importOriginal<typeof Conductores>()), conductorDe: vi.fn(() => h.conductor) }));

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');

async function preparar(ref: string) {
  const ana = await makeStudent(ctx.db, 'Ana');
  const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: ref } });
  const pasarela = nuevoConductorFalso();
  const estado = cobroEs({ estado: 'pagado', referencia: ref, montoCents: v.totalCents });
  pasarela.consultarCobro.mockResolvedValue(estado);
  h.conductor = pasarela;
  const recibir = (eventoId: string) => () =>
    recibirAviso(ctx.newDb(), { proveedor: 'simulado', cuerpo: JSON.stringify(avisoDe({ eventoId, tipo: 'cobro.pagado', referencia: ref, pagoId: v.paymentId, montoCents: v.totalCents })), encabezados: new Headers() }, NOW);
  return { ana, v, pasarela, estado, recibir };
}

describe('carrera 2: el mismo aviso llega dos veces a la vez', () => {
  it('se guarda una vez y se entrega una vez; la fila del aviso se toma antes que la alumna (spec §9)', async () => {
    const { ana, recibir } = await preparar('ch_c2');
    // Con la alumna tomada por otra conexión: el primero ya tiene la fila del aviso y espera a la alumna; el segundo espera
    // en la fila del aviso. Si `procesar` tomara a la alumna primero, los dos esperarían en `student`.
    let esperas: string[] = [];
    const r = await conCambioEnMedio(
      holdStudent(ana),
      [recibir('ev-c2'), recibir('ev-c2')],
      async () => {
        const q = await ctx.db.execute(sql`select query from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
        esperas = (q.rows as { query: string }[])
          .map((x) => (x.query.includes('"gateway_event"') ? 'aviso' : x.query.includes('"student"') ? 'alumna' : x.query))
          .sort();
      },
      [],
    );
    expect(esperas).toEqual(['alumna', 'aviso']);
    expect(r.map(reason)).toEqual([null, null]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.status : 0))).toEqual([200, 200]);
    expect(await ctx.db.select({ result: gatewayEvent.result }).from(gatewayEvent).where(eq(gatewayEvent.eventId, 'ev-c2'))).toEqual([{ result: 'aplicado' }]);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
  });
});

describe('dos cargos cobrados: el aviso de la orden y los de sus dos cargos a la vez', () => {
  it('una entrega y una sola cosa en «Por revisar»', async () => {
    const { ana, v, pasarela, estado, recibir } = await preparar('ch_c4');
    pasarela.consultarCobro.mockResolvedValue({ ...estado, cargosCobrados: ['chr_1', 'chr_2'] });
    const delCargo = (id: string) => () =>
      recibirAviso(ctx.newDb(), { proveedor: 'simulado', cuerpo: JSON.stringify(avisoDe({ eventoId: `ev-${id}`, tipo: 'otro', referencia: 'ch_c4', cargoCobrado: id, mueveDinero: false })), encabezados: new Headers() }, NOW);
    // La venta, tomada por otra conexión: los tres llegan hasta sus candados y salen a la vez.
    const r = await overlap((tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, v.saleId)).for('update'), [recibir('ev-c4'), delCargo('chr_1'), delCargo('chr_2')]);
    expect(r.map(reason)).toEqual([null, null, null]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.status : 0))).toEqual([200, 200, 200]);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    const cosas = await ctx.db.select({ kind: moneyReview.kind }).from(moneyReview).innerJoin(gatewayEvent, eq(gatewayEvent.id, moneyReview.gatewayEventId)).where(eq(gatewayEvent.paymentId, v.paymentId!));
    expect(cosas).toEqual([{ kind: 'aviso_no_cuadra' }]);
  });
});

describe('la consulta del reloj y el aviso del mismo pago a la vez', () => {
  it('uno lo aplica y el otro lo encuentra pagado; se entrega una vez', async () => {
    const { ana, v, pasarela, estado, recibir } = await preparar('ch_c3');
    const r = await overlap(holdStudent(ana), [recibir('ev-c3'), () => aplicarConsulta(ctx.newDb(), { conductor: pasarela, pagoId: v.paymentId!, estado }, NOW)]);
    expect(r.map(reason)).toEqual([null, null]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.status : 0))).toEqual([200, 200]);
    const res = await ctx.db.select({ result: gatewayEvent.result }).from(gatewayEvent).where(inArray(gatewayEvent.eventId, ['ev-c3', `consulta:${v.paymentId}`]));
    expect(res.map((g) => g.result).sort()).toEqual(['aplicado', 'ignorado']);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
  });
});

describe('dos avisos del mismo cobro a la vez, con la clase reservada (R21)', () => {
  it('queda un solo «Reserva confirmada» y una sola reserva', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const clase = await makeClass(ctx.db, studio, '2026-11-24', '08:00');
    const c = await compraDePrueba(ctx.db, { studentId: ana, classId: clase, reformerId: studio.reformers[2].id, now: NOW });
    const pagar = () => pagarCompraDePrueba(ctx.newDb(), c, at('2026-11-23', '10:01'), at('2026-11-23', '10:01'));
    const r = await overlap(holdStudent(ana), [pagar, pagar]);
    expect(r.map(reason)).toEqual([null, null]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : 'error')).sort()).toEqual(['aplicado', 'ignorado']);
    const avisos = await ctx.db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, ana));
    expect(avisos).toEqual([{ kind: 'reserva_hecha' }]);
  });
});

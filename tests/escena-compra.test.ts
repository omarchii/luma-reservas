import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { payment, receipt, refund, sale } from '@/db/schema';
import { armarHorizonte } from '@/lib/booking/clock';
import { seedBooking } from '@/lib/booking/seed';
import { studioTime } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { reciboDeAlumna, recibosDeAlumna } from '@/lib/compra/recibos';
import { seedContent } from '@/lib/content/seed';
import { conductorParaCobrar } from '@/lib/pagos/conductores';
import { ESCENA_COMPRA, MINUTOS_LUGAR, prepararEscenaCompra, type DatosEscenaCompra } from '../scripts/e2e-datos-escena-compra';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * La escena del dibujo de la compra (T0, paso 6): cada compra sembrada, leída con `compraParaAlumna` (lo que lee la
 * pantalla), da el estado que pide su caso. La base se arma como e2e-prepare.ts (contenido, reservas y su horizonte), a la
 * hora de la Red (`RED_HORA`, 9 dic, 11:00 de Cancún), y se lee un minuto después de la siembra.
 */
const AHORA = at('2026-12-09', '11:00');
const LEER = new Date(AHORA.getTime() + 60_000);
let db: Db;
let datos: DatosEscenaCompra;

beforeAll(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'e'.repeat(48));
  vi.stubEnv('PAGOS_SIMULADO_PANTALLA', 'embebido');
  db = await createTestDb({ compartida: true });
  await seedContent(db);
  await seedBooking(db);
  await armarHorizonte(db, AHORA);
  datos = await prepararEscenaCompra(db, AHORA);
}, 120_000);
afterAll(() => vi.unstubAllEnvs());

const vista = async (clave: string) => {
  const c = datos.cuentas[clave];
  expect(c?.saleId, clave).toBeTruthy();
  const r = await compraParaAlumna(db, c.studentId, c.saleId!, LEER);
  expect(r, clave).not.toBeNull();
  return r!.vista;
};

describe('la escena de la compra', () => {
  it.each([
    ['porPagarConLugar', 'por_pagar_con_lugar'],
    ['porPagarSinLugar', 'por_pagar_sin_lugar'],
    ['porPagarPerdioTiempo', 'por_pagar_sin_lugar'],
    ['irAPagar', 'por_pagar_sin_lugar'],
    ['sinAbrir', 'sin_abrir'],
    ['confirmando', 'confirmando'],
    ['muchosIntentos', 'muchos_intentos'],
    ['cerrada', 'cerrada'],
    ['anulada', 'anulada'],
    ['pagadaSinClase', 'pagada_sin_clase'],
    ['pagadaConReserva', 'pagada_con_reserva'],
    ['pagadaPerdioLugar', 'pagada_perdio_lugar'],
    ['pagadaReservar', 'pagada_clase_pendiente'],
    ['pagadaTomarMiLugar', 'pagada_clase_pendiente'],
    ['pagadaElegirOtra', 'pagada_clase_pendiente'],
    ['sinEntregar', 'pagada_sin_entregar'],
  ] as const)('%s da %s', async (clave, estado) => {
    expect((await vista(clave)).estado).toBe(estado);
  });

  it('cada motivo de «no pasó» tiene su cuenta', async () => {
    for (const motivo of ['fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'] as const) {
      const v = await vista(`noPaso${motivo[0].toUpperCase()}${motivo.slice(1)}`);
      expect(v, motivo).toMatchObject({ estado: 'no_paso', motivoRechazo: motivo });
    }
  });

  it('lo que pide cada caso además del estado', async () => {
    expect(await vista('porPagarPerdioTiempo')).toMatchObject({ porQuePerdio: 'tiempo' });
    expect(await vista('pagadaReservar')).toMatchObject({ claseDespues: 'reservar' });
    expect(await vista('pagadaTomarMiLugar')).toMatchObject({ claseDespues: 'tomar_mi_lugar' });
    expect(await vista('pagadaElegirOtra')).toMatchObject({ claseDespues: 'elegir_otra' });
    // El lugar de la escena dura lo más que dejan los ajustes desde la siembra (R11), en el reformer 3 de `clase`.
    const conLugar = await vista('porPagarConLugar');
    expect(conLugar.lugarHasta).toEqual(new Date(AHORA.getTime() + MINUTOS_LUGAR * 60_000));
    expect(conLugar.revisandoLugar).toBe(false);
    expect(datos.cuentas.porPagarConLugar).toMatchObject({ classId: datos.clases.clase.id, reformer: 3 });
    expect(datos.cuentas.pagadaConReserva).toMatchObject({ classId: datos.clases.clase2.id, reformer: 3 });
  });

  it('la clase de la escena es la primera de las 10:00 que viene (R11)', () => {
    expect(studioTime(new Date(datos.clases.clase.startsAt))).toBe('10:00');
    expect(datos.clases.clase.startsAt).toBe(at('2026-12-10', '10:00').toISOString());
  });

  it('las dos formas de Pago en el mismo servidor: la pieza, y «Ir a pagar» en las marcadas', async () => {
    const conductor = conductorParaCobrar(db)!;
    expect(conductor.capacidades().embebido).toBe(true);
    const pantalla = async (clave: string) => {
      const [p] = await db.select({ ref: payment.providerRef }).from(payment).where(eq(payment.saleId, datos.cuentas[clave].saleId!));
      return conductor.pantallaDeCobro!(p.ref!, `http://reservas.localhost:3000/compra/${datos.cuentas[clave].saleId}`);
    };
    expect((await pantalla('porPagarSinLugar'))?.tipo).toBe('embebido');
    expect((await pantalla('irAPagar'))?.tipo).toBe('redirigir');
    expect((await pantalla('e2eRedirigido-telefono'))?.tipo).toBe('redirigir');
  });

  it('los recibos del dibujo: cinco en la lista y la devolución de $2,650 con su comprobante', async () => {
    const lista = await recibosDeAlumna(db, datos.cuentas.recibos.studentId, LEER);
    expect(lista).toHaveLength(5);
    const devuelta = await db.select().from(refund).where(and(eq(refund.saleId, datos.cuentas.recibos.saleId!), eq(refund.status, 'hecho')));
    expect(devuelta.map((r) => r.amountCents)).toEqual([265000]);
    const r = await reciboDeAlumna(db, datos.cuentas.recibos.studentId, datos.cuentas.recibos.saleId!);
    expect(r?.devoluciones).toHaveLength(1);
    expect(await recibosDeAlumna(db, datos.cuentas.reciboRecepcion.studentId, LEER)).toHaveLength(1);
    // Sustituido: su recibo apunta al de la venta nueva; el cancelado, de la venta anulada.
    const cambios = await reciboDeAlumna(db, datos.cuentas.recibosCambios.studentId, datos.cuentas.recibosCambios.saleId!);
    expect(cambios).toMatchObject({ estado: 'cancelado' });
    expect(cambios?.sustituidoPor).toBeTruthy();
    const deCambios = await db.select({ status: receipt.status }).from(receipt).innerJoin(sale, eq(sale.id, receipt.saleId)).where(eq(sale.studentId, datos.cuentas.recibosCambios.studentId));
    expect(deCambios.map((x) => x.status).sort()).toEqual(['cancelado', 'sustituido', 'vigente']);
  });

  it('cada cuenta de la tabla quedó sembrada, y las de foto no son de e2e', () => {
    const correos = Object.values(datos.cuentas).map((c) => c.email);
    expect(new Set(correos).size).toBe(correos.length);
    for (const [clave, c] of Object.entries(ESCENA_COMPRA)) {
      const cuentas = typeof c === 'function' ? [c('telefono'), c('computadora')] : [c];
      for (const x of cuentas) {
        expect(correos, clave).toContain(x.email);
        expect(x.uso === 'e2e', clave).toBe(clave.startsWith('e2e'));
      }
    }
  });
});

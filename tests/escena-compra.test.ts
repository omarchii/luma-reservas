import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, moneyReview, payment, receipt, refund, sale, saleLine, studentNotification, teamMember } from '@/db/schema';
import { RECIBO } from '@/lib/alumna/compra-textos';
import { hasTakenClass } from '@/lib/alumna/precios';
import { loadTuPaquete } from '@/lib/alumna/tu-paquete';
import { armarHorizonte } from '@/lib/booking/clock';
import { freeReformers, loadPackages } from '@/lib/booking/core';
import { reservaCerrada } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { seedBooking } from '@/lib/booking/seed';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { reciboSnapshotSchema } from '@/lib/dinero/recibo-esquema';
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
// La foto de Mary Tere se guarda como en e2e-prepare (`foto: true`), en una carpeta de paso.
const fotos = mkdtempSync(path.join(tmpdir(), 'escena-compra-'));

beforeAll(async () => {
  vi.stubEnv('PHOTO_DIR', fotos);
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'e'.repeat(48));
  vi.stubEnv('PAGOS_SIMULADO_PANTALLA', 'embebido');
  db = await createTestDb({ compartida: true });
  await seedContent(db);
  await seedBooking(db);
  await armarHorizonte(db, AHORA);
  datos = await prepararEscenaCompra(db, AHORA, { foto: true });
}, 120_000);
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(fotos, { recursive: true, force: true });
});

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
    ['irAPagar', 'por_pagar_con_lugar'],
    ['sinAbrir', 'sin_abrir'],
    ['correoNoAceptado', 'correo_no_aceptado'],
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
    ['cobradaDeMas', 'cobrada_de_mas'],
    ['enRevision', 'cobrada_de_mas'],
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

  it('«varias» de la parte p: en espera, te quedan 6, terminado, vencido y anulado con lo devuelto; las viejas, en el estudio', async () => {
    const c = datos.cuentas.recibos;
    const lista = await recibosDeAlumna(db, c.studentId, LEER);
    expect(lista.map((r) => [r.paquete, r.fecha, r.totalCents, r.canal, r.quedanClases])).toEqual([
      ['12 clases', addDays(studioDate(AHORA), -9), 210_000, 'en_linea', 12],
      ['8 clases', addDays(studioDate(AHORA), -24), 145_000, 'estudio', 6],
      ['8 clases', '2026-10-01', 145_000, 'estudio', 0],
      ['Clase suelta', '2026-09-12', 20_000, 'estudio', 1],
      ['16 clases', '2026-08-03', 265_000, 'estudio', null],
    ]);
    expect(lista.map((r) => r.estado)).toEqual(['en_espera', 'vigente', expect.any(String), 'vencido', 'anulado']);
    expect(lista[4]).toMatchObject({ saleId: c.saleId, devueltoCents: 265_000 });
    expect(lista[0].saleId).toBe(c.pagadaId);
    // El recibo de la de 12: a las 9:12 AM, con tarjeta 4242, y la razón social y el RFC del estudio (solo en esta escena).
    const [r12] = await db.select().from(receipt).where(eq(receipt.saleId, c.pagadaId!));
    expect(studioTime(r12.issuedAt)).toBe('09:12');
    const s = reciboSnapshotSchema.parse(r12.snapshot);
    expect(s.pagos.map((x) => x.ultimos4)).toEqual(['4242']);
    expect(s.estudio).toMatchObject({ razonSocial: 'Razón social del estudio', rfc: 'XAXX010101000' });
    // La de 16: pagada en la terminal con 4242 a las 6:40 PM; devuelta el 5 ago a las 10:15 AM.
    const [p16] = await db.select().from(payment).where(eq(payment.saleId, c.saleId!));
    expect(p16).toMatchObject({ method: 'terminal', detail: { ultimos4: '4242' } });
    const recibos16 = await db.select().from(receipt).where(eq(receipt.saleId, c.saleId!));
    expect(recibos16.map((x) => [x.kind, studioTime(x.issuedAt)]).sort()).toEqual([['devolucion', '10:15'], ['pago', '18:40']]);
  });

  it('«varias»: la de 8 clases del 1 oct, 8 de 8, dice «Terminado» aunque ya venció (como el dibujo)', async () => {
    const lista = await recibosDeAlumna(db, datos.cuentas.recibos.studentId, LEER);
    expect(lista[2]).toMatchObject({ paquete: '8 clases', estado: 'terminado', quedanClases: 0 });
  });

  it('«ya vino» en todas menos `nunca` (sin «¿Es tu primera vez?»), con reservas tomadas en el pasado', async () => {
    for (const [clave, c] of Object.entries(datos.cuentas)) expect(await hasTakenClass(db, c.studentId), clave).toBe(!clave.startsWith('nunca-') && !clave.startsWith('e2ePrimera-'));
  });

  it('las e2e propias: la clase de «Continuar» fuera de las fotos y la de los recibos con su compra', async () => {
    const c = datos.clases.claseE2e;
    expect(c).not.toBeNull();
    expect(studioTime(new Date(c!.startsAt))).not.toBe('10:00');
    expect((await freeReformers(db, c!.id)).length).toBeGreaterThanOrEqual(2);
    const fotos = ['clase', 'clase2', 'llena', 'llena2', 'claseVence', 'cerro'] as const;
    expect(fotos.map((k) => datos.clases[k]?.id)).not.toContain(c!.id);
    for (const p of ['telefono', 'computadora'] as const) {
      expect(await recibosDeAlumna(db, datos.cuentas[`e2eRecibos-${p}`].studentId, LEER), p).toHaveLength(1);
      expect(await recibosDeAlumna(db, datos.cuentas[`e2eContinuar-${p}`].studentId, LEER), p).toHaveLength(0);
    }
  });

  it('los avisos de la compra (p-avi): uno por cuenta, nuevo y a la hora del dibujo, con el resto de la bandeja', async () => {
    const casos = [
      ['avisosLista', 'compra_lista', 5],
      ['avisosSinLugar', 'compra_sin_lugar', 1],
      ['avisosSinEnt', 'compra_sin_entregar', 1],
    ] as const;
    for (const p of ['telefono', 'computadora'] as const) {
      for (const [k, kind, min] of casos) {
        const c = datos.cuentas[`${k}-${p}`];
        const avisos = await db.select().from(studentNotification).where(eq(studentNotification.studentId, c.studentId));
        const deCompra = avisos.filter((a) => a.kind.startsWith('compra_'));
        expect(deCompra.map((a) => [a.kind, a.href, a.readAt]), k).toEqual([[kind, `/compra/${c.saleId}`, null]]);
        expect(deCompra[0].createdAt.getTime(), k).toBe(AHORA.getTime() - min * 60_000);
        expect(avisos.filter((a) => !a.deliveredAt), k).toEqual([]);
        expect(avisos.filter((a) => !a.readAt).map((a) => a.title).sort(), k).toEqual([deCompra[0].title, 'El estudio cambió tu reserva'].sort());
        expect(avisos.filter((a) => a.readAt).map((a) => a.title).sort(), k).toEqual(['El estudio canceló tu clase', 'Tu clase es hoy']);
      }
    }
    expect((await vista('avisosSinEnt-telefono')).estado).toBe('pagada_sin_entregar');
  });

  it('«Este pago sí se cobró»: la A cancelada con su pago de más, en su renglón, y la B que le dio el paquete (DIBUJO-r)', async () => {
    const c = datos.cuentas.cobradaDeMas;
    expect(await vista('cobradaDeMas')).toMatchObject({ estado: 'cobrada_de_mas', devolverCents: 210_000 });
    const lista = await recibosDeAlumna(db, c.studentId, LEER);
    expect(lista.map((r) => [r.paquete, r.estado])).toEqual([
      ['12 clases', 'vigente'],
      ['12 clases', 'cobrado_de_mas'],
      ['8 clases', 'terminado'],
      ['Clase suelta', 'vencido'],
    ]);
    expect(lista[0]).toMatchObject({ saleId: c.pagadaId, quedanClases: 12 });
    expect(lista[1]).toMatchObject({ saleId: c.saleId, folio: null, totalCents: 210_000, deMasCents: 210_000, fecha: addDays(studioDate(AHORA), -9) });
    // Como lo deja `cobroPagadoTx` de la rama del panel: la venta sigue cancelada y el pago de más va a «Por revisar».
    const [a] = await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId!));
    expect(a.status).toBe('cancelada');
    const [p] = await db.select().from(payment).where(eq(payment.saleId, c.saleId!));
    expect(p).toMatchObject({ status: 'pagado', excess: true });
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview).where(eq(moneyReview.paymentId, p.id))).toEqual([{ kind: 'pago_de_mas' }]);
  });

  it('«En revisión» (DIBUJO-u): la A cobrada de más y la B pagada sin entregar, con las dos viejas de «cobrado de más»', async () => {
    const c = datos.cuentas.enRevision;
    expect(await vista('enRevision')).toMatchObject({ estado: 'cobrada_de_mas', enRevision: true, devolverCents: null });
    const dia = addDays(studioDate(AHORA), -9);
    const lista = await recibosDeAlumna(db, c.studentId, LEER);
    expect(lista.map((r) => [r.saleId === c.pagadaId ? 'B' : r.saleId === c.saleId ? 'A' : '', r.paquete, r.fecha, r.totalCents, r.estado, r.canal])).toEqual([
      ['B', '12 clases', dia, 210_000, 'sin_entregar', 'en_linea'],
      ['A', '12 clases', dia, 210_000, 'en_revision', 'en_linea'],
      ['', '8 clases', '2026-10-01', 145_000, 'terminado', 'estudio'],
      ['', 'Clase suelta', '2026-09-12', 20_000, 'vencido', 'estudio'],
    ]);
    expect((await vista('cobradaDeMas')).enRevision).toBe(false);
    // El menú de computadora: con las dos viejas ya terminadas, «0 clases te quedan · Se terminó». El dibujo no trae boleto ahí, pero
    // el armazón de la app lo pinta siempre (sin ningún paquete diría «Aún sin paquete»): no hay dato que lo quite.
    const { t, vista: boleto } = await loadTuPaquete(db, c.studentId, AHORA);
    expect([t.kind, boleto.big, boleto.sub]).toEqual(['terminado', 0, 'Se terminó']);
  });

  it('la foto arma los datos del dibujo: sin entregar y sustituido en 12 clases · $2,100, cobrado de más con dos del estudio', async () => {
    // «Pagó y falta entregar»: 12 clases · $2,100 (la clase muestra no se vende en línea), el 30 nov en la lista de recibos.
    const sinent = await recibosDeAlumna(db, datos.cuentas.recibosSinEnt.studentId, LEER);
    expect(sinent[0]).toMatchObject({ paquete: '12 clases', totalCents: 210_000, estado: 'sin_entregar', canal: 'en_linea', fecha: addDays(studioDate(AHORA), -9) });
    const [renglon] = await db.select({ name: saleLine.name, total: saleLine.totalCents }).from(saleLine).where(eq(saleLine.saleId, datos.cuentas.sinEntregar.saleId!));
    expect(renglon).toEqual({ name: '12 clases', total: 210_000 });
    // Sustituido: el recibo nuevo (30 nov, 9:12 AM) lleva 12 clases y $2,100; su dinero es un traspaso, sin «Pagaste con».
    const c = datos.cuentas.recibosCambios;
    const viejo = await reciboDeAlumna(db, c.studentId, c.saleId!);
    const nuevo = await reciboDeAlumna(db, c.studentId, viejo!.sustituidoPor!);
    expect(nuevo).toMatchObject({ estado: 'vigente', clases: 12, snapshot: { totalCents: 210_000 } });
    expect(nuevo!.snapshot!.pagos.map((x) => [x.forma, x.ultimos4])).toEqual([['traspaso', null]]);
    expect(RECIBO.forma(nuevo!.snapshot!.pagos)).toBeNull();
    expect(studioTime(nuevo!.emitido)).toBe('09:12');
    // Cobrado de más: las dos viejas son del estudio.
    const lista = await recibosDeAlumna(db, datos.cuentas.cobradaDeMas.studentId, LEER);
    expect(lista.map((r) => [r.paquete, r.fecha, r.canal])).toEqual([
      ['12 clases', addDays(studioDate(AHORA), -9), 'en_linea'],
      ['12 clases', addDays(studioDate(AHORA), -9), 'en_linea'],
      ['8 clases', '2026-10-01', 'estudio'],
      ['Clase suelta', '2026-09-12', 'estudio'],
    ]);
  });

  it('el Horario de atrás trae la cara de cada coach, y en `clase` quedan libres el 2 y el 4 (con el 3 apartado)', async () => {
    const coaches = await db.select({ name: teamMember.name, foto: teamMember.photoId }).from(teamMember).where(inArray(teamMember.name, ['Mary Tere', 'Gaby', 'Vero', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan']));
    expect(coaches).toHaveLength(5);
    for (const x of coaches) expect(x.foto, x.name).toEqual(expect.any(String));
    const libres = await freeReformers(db, datos.clases.clase.id);
    expect(libres.map((r) => r.number).sort()).toEqual([2, 4]);
    // `porPagarEnFila` aparta el 3 en una clase propia de las 10:00, no en ninguna de las de las fotos de Elegir lugar.
    const fila = datos.cuentas.porPagarEnFila;
    expect(fila.reformer).toBe(3);
    expect(Object.values(datos.clases).map((c) => c?.id)).not.toContain(fila.classId);
    const [cf] = await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, fila.classId!));
    expect(studioTime(cf.startsAt)).toBe('10:00');
    expect(studioDate(cf.startsAt)).not.toBe(studioDate(new Date(datos.clases.claseVence.startsAt)));
    expect(datos.clases.claseVence.id).not.toBe(datos.clases.clase2.id);
    expect((await freeReformers(db, datos.clases.claseVence.id)).map((r) => r.number).sort()).toEqual([2, 3, 4]);
  });

  it('las clases de la escena: `llena` sin lugar, `cerro` ya cerrada (hoy a las 10:00) y Mary Tere con su foto en `clase`', async () => {
    expect(await freeReformers(db, datos.clases.llena.id)).toEqual([]);
    const reglas = await getBookingRules(db);
    expect(datos.clases.cerro).not.toBeNull();
    expect(reservaCerrada(new Date(datos.clases.cerro!.startsAt), AHORA, reglas)).toBe(true);
    expect(datos.clases.cerro!.startsAt).toBe(at('2026-12-09', '10:00').toISOString());
    for (const cual of ['clase', 'cerro'] as const) {
      const [c] = await db
        .select({ coach: teamMember.name, foto: teamMember.photoId })
        .from(classSession)
        .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
        .where(eq(classSession.id, datos.clases[cual]!.id));
      expect(c, cual).toMatchObject({ coach: 'Mary Tere', foto: expect.any(String) });
    }
  });

  it('los paquetes de Tu cuenta: `vence` el día antes de `claseVence` y `vigente` en 10 de 12', async () => {
    for (const p of ['telefono', 'computadora'] as const) {
      const [vence] = await loadPackages(db, datos.cuentas[`vence-${p}`].studentId);
      expect(vence, p).toMatchObject({ classes: 8, balance: 3, expiresOn: addDays(studioDate(new Date(datos.clases.claseVence.startsAt)), -1) });
      // Tiene también un paquete de 16 ya acabado y vencido, con el que tomó nueve de sus diez clases («Tu camino · 10 clases»).
      const vigente = (await loadPackages(db, datos.cuentas[`vigente-${p}`].studentId)).find((x) => x.classes === 12);
      expect(vigente, p).toMatchObject({ classes: 12, balance: 10, expiresOn: addDays(studioDate(AHORA), 15) });
      const tomadas = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.studentId, datos.cuentas[`vigente-${p}`].studentId), eq(booking.status, 'tomada')));
      expect(tomadas, p).toHaveLength(10);
    }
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

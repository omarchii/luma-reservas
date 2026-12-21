import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, payment, paymentHold, reformer, simulatedCharge, studentNotification, studentPackage } from '@/db/schema';
import { armarHorizonte } from '@/lib/booking/clock';
import { igualParaClase, lastPackage, vistaSinClases } from '@/lib/alumna/sin-clases';
import { noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { freeReformers, loadPackages } from '@/lib/booking/core';
import { seedBooking } from '@/lib/booking/seed';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { recibosDeAlumna } from '@/lib/compra/recibos';
import { revisarCompra } from '@/lib/compra/revisar';
import { seedContent } from '@/lib/content/seed';
import { runPagosTick } from '@/lib/pagos/reloj';
import { prepararEscenaCompra, type DatosEscenaCompra } from '../scripts/e2e-datos-escena-compra';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Las cuentas de e2e que ya traen su compra con lugar (`e2ePagar`, `e2eVencer`; M11 de la revisión de T3), a varias horas y
 * días (R11): la de la Red, casi medianoche, de madrugada, un domingo y con el estudio abierto en la tarde.
 */
const HORAS = [
  ['la de la Red (mié 9 dic, 11:00)', at('2026-12-09', '11:00')],
  ['sábado casi a medianoche', at('2026-12-12', '23:55')],
  ['domingo de madrugada', at('2026-12-13', '00:05')],
  ['viernes en la tarde', at('2026-12-18', '18:30')],
] as const;
const P = ['telefono', 'computadora'] as const;

beforeAll(() => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'e'.repeat(48));
  vi.stubEnv('PAGOS_SIMULADO_PANTALLA', 'embebido');
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe.each(HORAS)('la compra con lugar de las e2e: %s', (_nombre, ahora) => {
  const min = (n: number) => new Date(ahora.getTime() + n * 60_000);
  let db: Db;
  let datos: DatosEscenaCompra;
  const cuenta = (clave: string) => datos.cuentas[clave];
  const vista = async (clave: string, now: Date) => (await compraParaAlumna(db, cuenta(clave).studentId, cuenta(clave).saleId!, now, { conPieza: true }))!;

  beforeAll(async () => {
    db = await createTestDb({ compartida: true });
    await seedContent(db);
    await seedBooking(db);
    await armarHorizonte(db, ahora);
    datos = await prepararEscenaCompra(db, ahora);
  }, 120_000);

  it('su clase no es de las fotos ni la de «Continuar», y sus cuatro lugares son distintos', async () => {
    const { claseE2ePago, ...otras } = datos.clases;
    expect(studioTime(new Date(claseE2ePago.startsAt))).not.toBe('10:00');
    expect(Object.values(otras).map((c) => c?.id)).not.toContain(claseE2ePago.id);
    const lugares = await db.select().from(paymentHold).where(and(eq(paymentHold.classId, claseE2ePago.id), eq(paymentHold.status, 'apartado')));
    expect(new Set(lugares.map((h) => h.reformerId)).size).toBe(4);
    expect(lugares.map((h) => h.saleId).sort()).toEqual(P.flatMap((p) => [cuenta(`e2ePagar-${p}`).saleId!, cuenta(`e2eVencer-${p}`).saleId!]).sort());
    const numeros = await db.select({ number: reformer.number }).from(reformer).where(inArray(reformer.id, lugares.map((h) => h.reformerId)));
    expect(numeros.map((r) => r.number).sort()).toEqual(P.flatMap((p) => [cuenta(`e2ePagar-${p}`).reformer!, cuenta(`e2eVencer-${p}`).reformer!]).sort());
  });

  it('ninguna clase tomada cae fuera de su paquete', async () => {
    const tomadas = await db
      .select({ fecha: classSession.localDate, empieza: studentPackage.startsOn, vence: studentPackage.expiresOn })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
      .where(eq(booking.status, 'tomada'));
    expect(tomadas.length).toBeGreaterThan(40);
    expect(tomadas.filter((t) => t.fecha < t.empieza! || t.fecha > t.vence!)).toEqual([]);
  });

  it('`e2eCerrada`: su venta venció, una por proyecto', async () => {
    for (const p of P) expect((await vista(`e2eCerrada-${p}`, min(1))).vista.estado).toBe('cerrada');
  });

  it('«conf» y «sinent» de Pagos y recibos: las cuatro compras viejas abajo, como en el dibujo', async () => {
    const viejas = ['8 clases', '8 clases', 'Clase suelta', '16 clases'];
    const lista = async (clave: string) => (await recibosDeAlumna(db, cuenta(clave).studentId, min(1))).map((r) => ({ paquete: r.paquete, estado: r.estado }));
    const varias = await lista('recibos');
    expect(varias.slice(1).map((r) => r.paquete)).toEqual(viejas);
    const conf = await lista('recibosConf');
    expect(conf[0].estado).toBe('confirmando');
    expect(conf.slice(1)).toEqual(varias.slice(1));
    expect((await vista('recibosConf', min(1))).vista.estado).toBe('confirmando');
    const sinent = await lista('recibosSinEnt');
    expect(sinent.slice(1)).toEqual(varias.slice(1));
    expect(sinent[0].estado).toBe('sin_entregar');
    expect((await vista('recibosSinEnt', min(1))).vista.estado).toBe('pagada_sin_entregar');
  });

  it('`e2eReservar` y `e2eTomar`: ya pagaron y su clase quedó pendiente, cada una en su clase', async () => {
    const { claseE2eReservar, claseE2eTomar, ...otras } = datos.clases;
    const ids = Object.values(otras).map((c) => c?.id);
    for (const c of [claseE2eReservar, claseE2eTomar]) {
      expect(studioTime(new Date(c.startsAt))).not.toBe('10:00');
      expect(ids).not.toContain(c.id);
    }
    expect(claseE2eReservar.id).not.toBe(claseE2eTomar.id);
    // Con lugar para las dos, y para que cada una escoja otro.
    expect((await freeReformers(db, claseE2eReservar.id)).length).toBeGreaterThanOrEqual(4);
    for (const p of P) {
      for (const now of [min(1), min(60)]) {
        const r = await vista(`e2eReservar-${p}`, now);
        expect(r.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' });
        expect(r.clase!.id).toBe(claseE2eReservar.id);
        const t = await vista(`e2eTomar-${p}`, now);
        expect(t.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'tomar_mi_lugar' });
        expect(t.clase!.id).toBe(claseE2eTomar.id);
        expect(t.ofertaHasta! > now).toBe(true);
      }
    }
  });

  it('`e2eHechaCancelada` y `e2eHechaPasada`: pagadas con su reserva, y la clase ya cancelada o ya dada', async () => {
    const clase = async (clave: string) => (await db.select().from(classSession).where(eq(classSession.id, cuenta(clave).classId!)))[0];
    for (const p of P) {
      expect((await vista(`e2eHechaCancelada-${p}`, min(1))).vista.estado).toBe('pagada_con_reserva');
      const cancelada = await clase(`e2eHechaCancelada-${p}`);
      expect(cancelada.status).toBe('cancelada');
      expect(cancelada.startsAt > min(24 * 60)).toBe(true);
      expect((await vista(`e2eHechaPasada-${p}`, min(1))).vista.estado).toBe('pagada_con_reserva');
      const pasada = await clase(`e2eHechaPasada-${p}`);
      expect(pasada.status).toBe('programada');
      expect(pasada.startsAt < min(-60)).toBe(true);
      const [b] = await db.select().from(booking).where(and(eq(booking.classId, pasada.id), eq(booking.studentId, cuenta(`e2eHechaPasada-${p}`).studentId)));
      expect(b.status).toBe('tomada');
    }
  });

  it('las dos fotos nuevas: Ilimitado y una sola clase, pagadas y sin clase elegida', async () => {
    expect(await vista('pagadaIlimitado', min(1))).toMatchObject({ vista: { estado: 'pagada_sin_clase' }, paquete: { classes: null }, clase: null });
    expect(await vista('pagadaSuelta', min(1))).toMatchObject({ vista: { estado: 'pagada_sin_clase' }, paquete: { classes: 1 }, clase: null });
  });

  it('`e2eSinClases` y `e2eVencido`: su aviso de «sin clases» sin ver y «Comprar otro igual» de 8 clases a $1,450', async () => {
    const hoy = studioDate(ahora);
    const clase = datos.clases.claseE2eReservar;
    for (const p of P) {
      for (const k of ['e2eSinClases', 'e2eVencido'] as const) {
        const { studentId } = cuenta(`${k}-${p}`);
        const [paquete] = await loadPackages(db, studentId);
        expect(await loadPackages(db, studentId), `${k}-${p}`).toHaveLength(1);
        expect(paquete, `${k}-${p}`).toMatchObject({ classes: 8 });
        // El aviso sin ver: la hoja sale al abrir la clase.
        expect(await noClassesNoticeDue(db, studentId), `${k}-${p}`).toBe(true);
        const vista = vistaSinClases(await lastPackage(db, studentId, ahora), await igualParaClase(db, studentId, clase.id, ahora));
        expect(vista.clases, `${k}-${p}`).toBe(8);
        expect(vista.igual, `${k}-${p}`).toMatchObject({ classes: 8, priceCents: 145000 });
        if (k === 'e2eSinClases') {
          // Terminado: las 8 tomadas y todavía vigente (no es que venciera).
          expect(paquete.balance).toBe(0);
          expect(paquete.expiresOn >= hoy).toBe(true);
          expect(vista).toMatchObject({ vencioEl: null, palomitas: { total: 8, tomadas: 8 } });
        } else {
          // Vencido con clases sin usar.
          expect(paquete.balance).toBe(7);
          expect(paquete.expiresOn < hoy).toBe(true);
          expect(vista).toMatchObject({ vencioEl: paquete.expiresOn, palomitas: null });
          expect(paquete.expiresOn).toBe(addDays(hoy, p === 'telefono' ? -10 : -11));
        }
      }
    }
  });

  it('`e2eEntradas`: su clase es solo suya, con cuatro lugares, y sin compra ni paquete con clases', async () => {
    const { claseE2eEntradas, ...otras } = datos.clases;
    expect(studioTime(new Date(claseE2eEntradas.startsAt))).not.toBe('10:00');
    expect(Object.values(otras).map((c) => c?.id)).not.toContain(claseE2eEntradas.id);
    expect((await freeReformers(db, claseE2eEntradas.id)).length).toBeGreaterThanOrEqual(4);
    for (const p of P) {
      expect(cuenta(`e2eEntradas-${p}`).saleId).toBeNull();
      // `e2eAjeno` ya vio el aviso de «sin clases»: Elegir lugar sale sin la hoja encima.
      expect(await noClassesNoticeDue(db, cuenta(`e2eAjeno-${p}`).studentId), p).toBe(false);
      // Solo su clase suelta vieja (como casi todas): ningún paquete de varias clases con que reservar.
      expect((await loadPackages(db, cuenta(`e2eEntradas-${p}`).studentId)).filter((x) => x.classes !== 1 || x.balance > 0)).toEqual([]);
    }
  });

  it('`e2eVieja`: 12 clases pagadas en línea, las 12 tomadas, sin vencer, sin clase elegida', async () => {
    for (const p of P) {
      const c = cuenta(`e2eVieja-${p}`);
      expect((await vista(`e2eVieja-${p}`, min(1))).vista.estado).toBe('pagada_sin_clase');
      const [paquete] = await loadPackages(db, c.studentId);
      expect(paquete, p).toMatchObject({ classes: 12, balance: 0 });
      expect(paquete.expiresOn >= studioDate(ahora), p).toBe(true);
      const tomadas = await db.select().from(booking).where(and(eq(booking.studentId, c.studentId), eq(booking.status, 'tomada')));
      expect(tomadas, p).toHaveLength(12);
      expect(tomadas.every((b) => b.packageId === paquete.id), p).toBe(true);
    }
  });

  it('`pagadaCancelada` y `pagadaMovida` (R26): pagó y el estudio canceló o movió su clase, cada una en su clase propia', async () => {
    const { clasePagadaCancelada: cc, clasePagadaMovida: cm } = datos.clases;
    const ids = Object.entries(datos.clases).filter(([k]) => !k.startsWith('clasePagada')).map(([, c]) => c?.id);
    expect(ids).not.toContain(cc.id);
    expect(ids).not.toContain(cm.id);
    expect(cc.id).not.toBe(cm.id);
    for (const now of [min(1), min(60)]) {
      const a = await vista('pagadaCancelada', now);
      expect(a.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra', porQuePerdio: 'clase_cancelada' });
      const b = await vista('pagadaMovida', now);
      expect(b.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar', porQuePerdio: 'clase_movida' });
    }
    const [cancelada] = await db.select().from(classSession).where(eq(classSession.id, cc.id));
    expect(cancelada.status).toBe('cancelada');
    const [movida] = await db.select().from(classSession).where(eq(classSession.id, cm.id));
    expect(movida.status).toBe('programada');
    expect(studioTime(movida.startsAt)).toBe('15:05');
  });

  it('el aviso «El estudio cambió tu reserva» de la bandeja lleva el texto que genera el servidor (R30)', async () => {
    const [a] = await db.select().from(studentNotification).where(and(eq(studentNotification.studentId, cuenta('avisosLista-telefono').studentId), eq(studentNotification.kind, 'reserva_cambiada')));
    expect(a.body).toBe('Ahora es el jue 17 dic · 7:00 PM con Andrea, en el reformer 4.');
  });

  it('las fotos de Pago con clase (tabla de fotos): cada una en el estado que pide, con su clase', async () => {
    const e = (clave: string, now = min(1)) => vista(clave, now);
    expect((await e('porPagarEnFila')).vista.estado).toBe('por_pagar_sin_lugar');
    expect((await e('porPagarLugarEnCero')).vista).toMatchObject({ estado: 'por_pagar_con_lugar', revisandoLugar: true });
    expect((await e('porPagarClaseCancelada')).vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'clase_cancelada' });
    expect((await e('porPagarClaseMovida')).vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'clase_movida' });
    expect((await e('porPagarReformerFuera')).vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'clase_llena' }); // su reformer sigue en uso (R36)
    const otro = await e('porPagarOtroReformer');
    expect(otro.vista.estado).toBe('por_pagar_con_lugar');
    expect(otro.reformerCambio).toEqual({ antes: 3 });
    const ofe = await e('porPagarConOferta');
    expect(ofe.vista.estado).toBe('por_pagar_sin_lugar');
    expect(ofe.ofertaHasta! > min(1)).toBe(true);
    // Las que no traían clase la traen, y las que dicen «no pasó» o «muchos intentos» con su lugar vivo.
    for (const k of ['confirmando', 'sinAbrir', 'irAPagar', 'muchosIntentos', 'noPasoFondos', 'noPasoDatos', 'noPasoVencida', 'noPasoVerificacion', 'noPasoBanco', 'noPasoTecnico']) {
      expect(cuenta(k).classId, k).toBeTruthy();
    }
    for (const k of ['noPasoFondos', 'noPasoTecnico']) expect((await e(k)).vista.lugarHasta, k).not.toBeNull();
    expect((await e('confirmando')).vista.estado).toBe('confirmando');
    for (const p of P) for (const k of ['acaboHorario', 'acaboClase']) expect((await e(`${k}-${p}`)).vista, `${k}-${p}`).toMatchObject({ estado: 'por_pagar_con_lugar', revisandoLugar: true });
  });

  it('`acaboClase`: en una clase de la siembra que nadie más de la escena usa, con lugar de sobra', async () => {
    const suya = cuenta('acaboClase-computadora').classId!;
    expect(cuenta('acaboClase-telefono').classId).toBe(suya);
    expect(Object.values(datos.clases).map((c) => c?.id)).not.toContain(suya);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, suya));
    expect(studioTime(c.startsAt)).toMatch(/:00$/);
    expect((await db.select({ id: paymentHold.id }).from(paymentHold).where(eq(paymentHold.classId, suya))).length).toBe(2);
    expect((await freeReformers(db, suya)).length).toBeGreaterThanOrEqual(2);
  });

  it('las fotos de N3 sin ver el aviso: vencido, no se vende, Ilimitado, suelta y suelta tomada', async () => {
    const clase = datos.clases.claseE2eReservar;
    const caso = async (k: string) => {
      const { studentId } = cuenta(k);
      expect(await noClassesNoticeDue(db, studentId), k).toBe(true);
      return vistaSinClases(await lastPackage(db, studentId, ahora), await igualParaClase(db, studentId, clase.id, ahora));
    };
    const vencio = addDays(studioDate(ahora), Math.round((Date.parse('2026-11-28T12:00:00Z') - Date.parse('2026-12-09T12:00:00Z')) / 86_400_000));
    expect(await caso('sinClasesVencido')).toMatchObject({ clases: 8, vencioEl: vencio });
    expect(await caso('sinClasesIlimitado')).toMatchObject({ clases: null, vencioEl: vencio });
    expect(await caso('sinClasesSuelta')).toMatchObject({ clases: 1, vencioEl: vencio, igual: null });
    expect(await caso('sinClasesSueltaTomada')).toMatchObject({ clases: 1, vencioEl: null, igual: null });
    expect(await caso('sinClasesNoSeVende')).toMatchObject({ clases: 8, vencioEl: null, igual: null, palomitas: { total: 8, tomadas: 8 } });
  });

  it('`e2ePagar`: por pagar con su lugar vigente y la pieza de prueba', async () => {
    for (const p of P) {
      const c = await vista(`e2ePagar-${p}`, min(1));
      expect(c.vista).toMatchObject({ estado: 'por_pagar_con_lugar', revisandoLugar: false });
      expect(c.pantalla?.tipo).toBe('embebido');
      expect(c.vence > min(50)).toBe(true);
    }
  });

  it('`e2eVuelta`, `e2eSalidas` y `e2eMudo`: por pagar sin clase; la primera con «Ir a pagar» y la última con un cobro que no contesta', async () => {
    for (const p of P) {
      for (const [k, tipo] of [['e2eVuelta', 'redirigir'], ['e2eSalidas', 'embebido'], ['e2eMudo', 'embebido']] as const) {
        const c = await vista(`${k}-${p}`, min(1));
        expect(c.vista.estado, k).toBe('por_pagar_sin_lugar');
        expect(c.pantalla?.tipo, k).toBe(tipo);
      }
      // Al volver de pagar se queda en «Confirmando»: el servidor no sabe cómo quedó.
      const mudo = cuenta(`e2eMudo-${p}`);
      expect((await compraParaAlumna(db, mudo.studentId, mudo.saleId!, min(1), { vuelveDePagar: true }))!.vista.estado).toBe('confirmando');
      const [cobro] = await db.select({ extra: simulatedCharge.extra }).from(simulatedCharge).innerJoin(payment, eq(payment.id, simulatedCharge.paymentId)).where(eq(payment.saleId, mudo.saleId!));
      expect(cobro.extra.mudo).toBe(true);
    }
  });

  it('`e2eVencer`: su lugar y su compra ya pasaron de su hora y siguen abiertos, igual al minuto que a la hora', async () => {
    for (const p of P) {
      for (const now of [min(1), min(60)]) {
        const c = await vista(`e2eVencer-${p}`, now);
        expect(c.vista).toMatchObject({ estado: 'por_pagar_con_lugar', revisandoLugar: true });
        expect(c.pantalla?.tipo).toBe('embebido');
        expect(c.vence < now).toBe(true);
      }
    }
  });

  it('`e2eVencer`: «revisar» le cierra el lugar por tiempo, y el reloj de pagos cierra la compra', async () => {
    const c = cuenta('e2eVencer-telefono');
    const r = await revisarCompra(db, c.studentId, c.saleId!, min(2));
    expect(r!.vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'tiempo' });
    await runPagosTick(db, min(3));
    expect((await vista('e2eVencer-telefono', min(3))).vista.estado).toBe('cerrada');
    // La de `e2ePagar` sigue: su hora no ha llegado.
    expect((await vista('e2ePagar-telefono', min(3))).vista.estado).toBe('por_pagar_con_lugar');
  });
});

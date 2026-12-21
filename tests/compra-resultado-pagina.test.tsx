import { and, eq } from 'drizzle-orm';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, packageType, studentPackage } from '@/db/schema';

/*
 * La página `/compra/<id>` con la compra ya pagada (T4), con una base de prueba: qué pantalla pinta lo dice el servidor. Solo
 * son de mentira la sesión, el horario de atrás y las acciones. `redirect` corta la página, como el de Next.
 */
const puente = vi.hoisted(() => ({ db: undefined as unknown, ana: '', falta: {} as object }));
vi.mock('@/db', () => ({
  get db() {
    return puente.db;
  },
}));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
  redirect: (a: string) => {
    throw new Error(`a ${a}`);
  },
  usePathname: () => '/compra/x',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
const alumna = () => ({ id: puente.ana, name: 'Ana', lastName: 'Ruiz', ...puente.falta });
vi.mock('@/lib/alumna/session', () => ({ requireAlumna: async () => alumna(), getAlumna: async () => alumna() }));
vi.mock('@/lib/alumna/escribenos', () => ({ loadEscribenos: async () => ({ topics: [{ id: 'paquete', whatsappUrl: 'https://wa.me/5219981234567' }] }) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
vi.mock('@/app/alumna/(app)/horario-con-cuenta', () => ({ HorarioConCuenta: ({ dia }: { dia?: string }) => <div data-horario={dia} /> }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/avisos', () => ({ pushKeyAction: vi.fn(), removeDeviceAction: vi.fn(), saveDeviceAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-resultado', () => ({ reservarDeCompraAccion: vi.fn(), tomarLugarDeCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/espera', () => ({ tomarLugarAction: vi.fn(), soltarLugarAction: vi.fn(), salirDeListaAction: vi.fn(), anotarmeAction: vi.fn() }));

import ClasePage from '@/app/alumna/(app)/clase/[id]/page';
import CompraPage, { generateMetadata } from '@/app/alumna/(app)/compra/[id]/page';
import { QuitaMarca } from '@/components/alumna/compra/marca-direccion';
import { PAGO_LISTO } from '@/lib/alumna/compra-textos';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { reservar } from '@/lib/alumna/reservar';
import { reciboDeAlumna } from '@/lib/compra/recibos';
import { SISTEMA, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { buscar } from './helpers/ganchos';

const MIN = 60_000;
let db: Db;
let studio: Studio;
let now: Date;
let manana: string;
beforeEach(async () => {
  db = await createTestDb();
  puente.db = db;
  puente.falta = {};
  studio = await makeStudio(db);
  puente.ana = await makeStudent(db, 'Ana');
  now = new Date();
  manana = addDays(studioDate(now), 1);
});

const abre = async (saleId: string, busqueda: Record<string, string> = {}) =>
  renderToStaticMarkup(await CompraPage({ params: Promise.resolve({ id: saleId }), searchParams: Promise.resolve(busqueda) }));
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const estado = (h: string) => h.match(/data-resultado-compra="([^"]+)"/)?.[1];

/** Pagó con su lugar apartado: su clase quedó reservada. */
async function conReserva() {
  const classId = await makeClass(db, studio, manana, '10:00');
  const c = await compraDePrueba(db, { studentId: puente.ana, now, classId, reformerId: studio.reformers[0].id });
  await pagarCompraDePrueba(db, c, now);
  return { ...c, classId };
}
const suReserva = async (classId: string) => (await db.select().from(booking).where(and(eq(booking.classId, classId), eq(booking.studentId, puente.ana))))[0];

describe('La compra pagada', () => {
  it('sin clase: Pago listo con su saldo de verdad', async () => {
    const c = await compraDePrueba(db, { studentId: puente.ana, now });
    await pagarCompraDePrueba(db, c, now);
    const h = await abre(c.saleId);
    expect(estado(h)).toBe('pagada_sin_clase');
    expect(h).toContain('data-boleto-cargado');
    expect(texto(h)).toContain('12 clases te quedan');
  });

  it('con su clase pendiente y con lugar: su tarjeta y «Reservar la de las 10:00 AM»', async () => {
    const classId = await makeClass(db, studio, manana, '10:00');
    const c = await compraDePrueba(db, { studentId: puente.ana, now, classId });
    await pagarCompraDePrueba(db, c, now);
    const h = await abre(c.saleId);
    expect(estado(h)).toBe('pagada_clase_pendiente');
    expect(h).toContain('data-clase-resultado');
    expect(texto(h)).toContain('Reservar la de las 10:00 AM');
  });

  it('sin entregar: «Escribir al estudio» al WhatsApp del estudio', async () => {
    // Ya había tomado su clase muestra: el pago entra y su paquete no se entrega.
    await grantPackage(db, SISTEMA, { studentId: puente.ana, typeKey: 'muestra' }, now);
    const c = await compraDePrueba(db, { studentId: puente.ana, typeKey: 'muestra', now });
    await pagarCompraDePrueba(db, c, now);
    const h = await abre(c.saleId);
    expect(estado(h)).toBe('pagada_sin_entregar');
    expect(h).toContain('href="https://wa.me/5219981234567"');
  });

  it('con su clase reservada: la Reserva hecha con su recibo, sobre el horario de ese día', async () => {
    const { saleId } = await conReserva();
    const h = await abre(saleId);
    expect(estado(h)).toBe('pagada_con_reserva');
    expect(h).toContain(`data-horario="${manana}"`);
    expect(texto(h)).toContain('Reserva confirmada');
    expect(texto(h)).toContain(PAGO_LISTO.recibo);
    expect(h).not.toContain('data-boleto-cargado');
  });

  it('la marca de la vuelta no cambia lo que dice el servidor: con `?volvio=1` sigue pagada', async () => {
    const { saleId } = await conReserva();
    expect(estado(await abre(saleId, { volvio: '1' }))).toBe('pagada_con_reserva');
  });
  it('la Reserva hecha quita la marca de la dirección (tercera vuelta de T3, 9)', async () => {
    const { saleId } = await conReserva();
    const arbol = await CompraPage({ params: Promise.resolve({ id: saleId }), searchParams: Promise.resolve({ volvio: '1' }) });
    expect(buscar(arbol, (e) => e.type === QuitaMarca)).not.toBeNull();
  });
});

describe('El título de la pestaña', () => {
  const titulo = async (saleId: string) => (await generateMetadata({ params: Promise.resolve({ id: saleId }), searchParams: Promise.resolve({}) })).title;
  it('«Pago» sin pagar o si no es suya; «Pago listo» y «Reserva confirmada», pagada', async () => {
    expect(await titulo((await compraDePrueba(db, { studentId: await makeStudent(db, 'Bea'), now })).saleId)).toBe('Pago');
    const c = await compraDePrueba(db, { studentId: puente.ana, now });
    expect(await titulo(c.saleId)).toBe('Pago');
    await pagarCompraDePrueba(db, c, now);
    expect(await titulo(c.saleId)).toBe('Pago listo');
    expect(await titulo((await conReserva()).saleId)).toBe('Reserva confirmada');
  });
  it('le falta un paso de la primera vez o aceptar los textos: «Pago», sin leer la compra (la página la va a mandar a otro lado)', async () => {
    const c = await compraDePrueba(db, { studentId: puente.ana, now });
    await pagarCompraDePrueba(db, c, now);
    for (const falta of [{ firstTime: { key: 'conocete' } }, { textosPendientes: true }]) {
      puente.falta = falta;
      expect(await titulo(c.saleId)).toBe('Pago');
    }
    puente.falta = {};
    expect(await titulo(c.saleId)).toBe('Pago listo');
  });
  it('sin entregar: la etiqueta de su pantalla', async () => {
    await grantPackage(db, SISTEMA, { studentId: puente.ana, typeKey: 'muestra' }, now);
    const c = await compraDePrueba(db, { studentId: puente.ana, typeKey: 'muestra', now });
    await pagarCompraDePrueba(db, c, now);
    expect(await titulo(c.saleId)).toBe('Tu pago');
  });
});

describe('Un aviso viejo: su clase ya no está en pie', () => {
  /** A la clase, y ahí se queda: esa página pinta, no manda a otra (si no, sería un ciclo). */
  async function aLaClase(saleId: string, classId: string) {
    await expect(abre(saleId)).rejects.toThrow(new Error(`a /clase/${classId}`));
    expect(await ClasePage({ params: Promise.resolve({ id: classId }), searchParams: Promise.resolve({}) })).toBeTruthy();
  }

  it('la canceló ella', async () => {
    const { saleId, classId } = await conReserva();
    await cancelBooking(db, SISTEMA, { studentId: puente.ana, bookingId: (await suReserva(classId)).id }, now);
    await aLaClase(saleId, classId);
  });

  it('ya pasó y la tomó', async () => {
    const { saleId, classId } = await conReserva();
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, (await suReserva(classId)).id));
    await aLaClase(saleId, classId);
  });

  it('ya empezó y todavía no se pasa lista: tampoco dice «Te esperamos»', async () => {
    const { saleId, classId } = await conReserva();
    await db.update(classSession).set({ startsAt: new Date(now.getTime() - 5 * MIN), localDate: studioDate(new Date(now.getTime() - 5 * MIN)) }).where(eq(classSession.id, classId));
    await aLaClase(saleId, classId);
  });
});

describe('Una compra vieja: su paquete ya se acabó o ya venció (R25)', () => {
  /** «Clase suelta»: un paquete de una sola clase. */
  const sembrarSuelta = () => db.insert(packageType).values({ key: 'suelta', name: 'Clase suelta', priceCents: 20_000, classes: 1, validityDays: 30, sortOrder: 5 });
  const compraPagada = async (x: { typeKey?: string; classId?: string; reformerId?: string } = {}) => {
    const c = await compraDePrueba(db, { studentId: puente.ana, now, ...x });
    await pagarCompraDePrueba(db, c, now);
    return c;
  };
  const suPaquete = async () => (await db.select().from(studentPackage).where(eq(studentPackage.studentId, puente.ana)))[0];
  /** Gasta las clases del paquete, como si ya las hubiera tomado. */
  const gastar = async (n: number) => db.insert(creditMovement).values({ packageId: (await suPaquete()).id, studentId: puente.ana, delta: -n, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba' });
  /** Ya venció: su último día fue ayer. */
  const vencer = async () => db.update(studentPackage).set({ startsOn: addDays(studioDate(now), -31), expiresOn: addDays(studioDate(now), -1) }).where(eq(studentPackage.id, (await suPaquete()).id));
  async function alRecibo(saleId: string) {
    await expect(abre(saleId)).rejects.toThrow(new Error(`a /cuenta/pagos/${saleId}`));
    // Y el recibo existe y es suyo: no acaba en un 404.
    expect(await reciboDeAlumna(db, puente.ana, saleId)).toMatchObject({ saleId });
  }

  it('sin clases: a su recibo; con una por usar, no', async () => {
    const { saleId } = await compraPagada();
    await gastar(11);
    expect(estado(await abre(saleId))).toBe('pagada_sin_clase');
    await gastar(1);
    await alRecibo(saleId);
  });

  it('vencido con clases sin usar: a su recibo; su último día, todavía no', async () => {
    const { saleId } = await compraPagada();
    await db.update(studentPackage).set({ expiresOn: studioDate(now) }).where(eq(studentPackage.studentId, puente.ana));
    expect(estado(await abre(saleId))).toBe('pagada_sin_clase');
    await vencer();
    await alRecibo(saleId);
  });

  it('el Ilimitado: vigente no se acaba, aunque su saldo sea 0; vencido, a su recibo', async () => {
    const { saleId } = await compraPagada({ typeKey: 'ilimitado' });
    expect(estado(await abre(saleId))).toBe('pagada_sin_clase');
    await vencer();
    await alRecibo(saleId);
  });

  it('en fila, todavía sin empezar: Pago listo, aunque el que usa ya se haya acabado', async () => {
    const viejo = await grantPackage(db, SISTEMA, { studentId: puente.ana, typeKey: '3' }, now);
    const { saleId } = await compraPagada();
    const suyo = (await db.select().from(studentPackage).where(eq(studentPackage.studentId, puente.ana))).find((p) => p.id !== viejo)!;
    expect(suyo.startsOn > studioDate(now)).toBe(true);
    expect(estado(await abre(saleId))).toBe('pagada_sin_clase');
    await db.insert(creditMovement).values({ packageId: viejo, studentId: puente.ana, delta: -3, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba' });
    expect(texto(await abre(saleId))).toContain('12 clases te quedan');
  });

  it('se acabó el de esta compra, pero tiene otro vigente: igual a su recibo', async () => {
    const { saleId } = await compraPagada();
    await gastar(12);
    await grantPackage(db, SISTEMA, { studentId: puente.ana, typeKey: '12' }, now);
    await alRecibo(saleId);
  });

  it('anulado por el estudio con la venta en pie: no se acabó ni venció, se queda con «Tu pago sí pasó.»', async () => {
    const { saleId } = await compraPagada();
    await gastar(12);
    await db.update(studentPackage).set({ voidedAt: now, voidReason: 'Prueba' }).where(eq(studentPackage.studentId, puente.ana));
    const h = await abre(saleId);
    expect(estado(h)).toBe('pagada_sin_clase');
    expect(texto(h)).toContain('Tu pago sí pasó.');
  });

  it('pagada sin entregar: nunca al recibo sin decirle qué pasó, aunque su paquete de antes ya se haya acabado', async () => {
    await grantPackage(db, SISTEMA, { studentId: puente.ana, typeKey: 'muestra' }, now);
    await gastar(1);
    await vencer();
    const { saleId } = await compraPagada({ typeKey: 'muestra' });
    const h = await abre(saleId);
    expect(estado(h)).toBe('pagada_sin_entregar');
    expect(texto(h)).toContain('Falta un detalle con tu paquete y el estudio te va a escribir.');
  });

  describe('una sola clase', () => {
    beforeEach(async () => void (await sembrarSuelta()));

    it('recién comprada, sin usar: «Ya tienes tu clase.»', async () => {
      const h = await abre((await compraPagada({ typeKey: 'suelta' })).saleId);
      expect(estado(h)).toBe('pagada_sin_clase');
      expect(texto(h)).toContain('Ya tienes tu clase.');
    });

    it('reservada al pagar: le quedan 0 y no es una compra vieja, ve su Reserva hecha; ya que pasó su clase, a su recibo', async () => {
      const classId = await makeClass(db, studio, manana, '10:00');
      const { saleId } = await compraPagada({ typeKey: 'suelta', classId, reformerId: studio.reformers[0].id });
      const h = await abre(saleId);
      expect(estado(h)).toBe('pagada_con_reserva');
      expect(texto(h)).toContain('Te esperamos, Ana.');
      expect(texto(h)).toContain('0 clases');
      await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, (await suReserva(classId)).id));
      await alRecibo(saleId);
    });

    it('reservada al pagar, y su clase empezó antes de que abriera la página: a su clase, no al recibo; ya cerrada la lista, a su recibo', async () => {
      const classId = await makeClass(db, studio, manana, '10:00');
      const { saleId } = await compraPagada({ typeKey: 'suelta', classId, reformerId: studio.reformers[0].id });
      const empezo = new Date(now.getTime() - 5 * MIN);
      await db.update(classSession).set({ startsAt: empezo, localDate: studioDate(empezo) }).where(eq(classSession.id, classId));
      expect((await suReserva(classId)).status).toBe('reservada');
      await expect(abre(saleId)).rejects.toThrow(new Error(`a /clase/${classId}`));
      await db.update(booking).set({ status: 'falta' }).where(eq(booking.classId, classId));
      await alRecibo(saleId);
    });

    it('la reserva desde esta misma pantalla: al volver a abrirla, su Reserva hecha', async () => {
      const classId = await makeClass(db, studio, manana, '10:00');
      const { saleId } = await compraPagada({ typeKey: 'suelta', classId });
      expect(texto(await abre(saleId))).toContain('Reservar la de las 10:00 AM');
      expect(await reservar(db, puente.ana, { classId }, now)).toMatchObject({ kind: 'hecha' });
      expect(estado(await abre(saleId))).toBe('pagada_con_reserva');
    });

    it('si el estudio cancela esa clase, le regresa: a la clase, que dice cómo está, no a su recibo', async () => {
      const classId = await makeClass(db, studio, manana, '10:00');
      const { saleId } = await compraPagada({ typeKey: 'suelta', classId, reformerId: studio.reformers[0].id });
      await cancelClass(db, SISTEMA, { classId }, now);
      await expect(abre(saleId)).rejects.toThrow(new Error(`a /clase/${classId}`));
    });

    it('la gastó en otra clase y la que pidió sigue pendiente: a su recibo', async () => {
      const pedida = await makeClass(db, studio, manana, '10:00');
      const otra = await makeClass(db, studio, manana, '12:00');
      const { saleId } = await compraPagada({ typeKey: 'suelta', classId: pedida });
      await reservar(db, puente.ana, { classId: otra }, now);
      await alRecibo(saleId);
    });
  });
});

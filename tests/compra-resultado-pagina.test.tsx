import { and, eq } from 'drizzle-orm';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';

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
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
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

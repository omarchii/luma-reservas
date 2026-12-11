import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, freezeRequest, packageType, setting, studentPackage } from '@/db/schema';
import { apagado, celdasMes, diasCelular, estadoCongelar, mesesComputadora, resumenPausa, tocarDia, alertaTexto, type Limites, type Seleccion } from '@/lib/alumna/calendario-pausa';
import { cambiarClase, loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { entendidoPausa, loadCongelar, pedirPausa, quitarPausa, type PaqueteCongelable } from '@/lib/alumna/congelar';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { CANCEL_YA_TARDE, cambioToast, cancelToast } from '@/lib/alumna/mis-clases-textos';
import { CANCELAR_FALLA, cancelarVista, claseEstado, fallaDelServidor, notaCambia, paquetesVista, pausaAQuitar, reservaFuera, vacio } from '@/lib/alumna/mis-clases-vista';
import { loadSaldo, saldoTexto } from '@/lib/alumna/saldo';
import { cancelar as cancelarEnLaApp } from '@/lib/alumna/tu-clase';
import { loadTuPaquete, saldoCardTexto } from '@/lib/alumna/tu-paquete';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf } from '@/lib/booking/core';
import { freezeProblem } from '@/lib/booking/decide';
import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { listFreezeRequests } from '@/lib/booking/freeze-list';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Casos para romper lo delicado de las pantallas del 2d: congelar, cancelar y los paquetes en fila, como los ve la
 * alumna (Mis clases, Congelar, el boleto de Paquetes, la tarjeta del menú y Tu cuenta). Los del servidor están en
 * `casos-fable-2d.test.ts`; aquí cada caso llega desde la base hasta lo que pinta la pantalla.
 * Un caso que pasa es un `it`. El que enseña un error va con `it.fails` y un comentario «FALLA»: dice lo que debería
 * pasar y hoy no pasa (cuando se arregle, vitest avisa y se le quita el `.fails`). Antes de cada `it.fails` hay un
 * `it` que arma lo mismo y comprueba cómo se llega ahí, para que un error al armarlo no se esconda. Lo que la spec no
 * deja claro va con `it.todo` y un comentario «DUDA».
 * Los paquetes de prueba duran 30 días: el que se da el lunes 23 de noviembre de 2026 vence el miércoles 23 de diciembre.
 */

let db: Db;
let studio: Studio;
let sofia: string;
const NOW = at('2026-11-23', '10:00');
const EL25 = at('2026-11-25', '10:00');
const EL26 = at('2026-11-26', '10:00');

const clases = new Map<string, string>();
/** La clase de ese día y hora (una sola por hora: el salón es uno). */
async function clase(date: string, time = '07:00'): Promise<string> {
  const key = `${date} ${time}`;
  let id = clases.get(key);
  if (!id) {
    id = await makeClass(db, studio, date, time);
    clases.set(key, id);
  }
  return id;
}
const dar = (typeKey: string, now = NOW, startsOn?: string, who = sofia) => grantPackage(db, SISTEMA, { studentId: who, typeKey, startsOn }, now);
const reservar = async (date: string, now = NOW, time = '07:00') => book(db, alumna(sofia), { studentId: sofia, classId: await clase(date, time) }, now);
const cancelar = (bookingId: string, now = NOW, expected?: 'a_tiempo' | 'tarde') => cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId, expected }, now);
const pedir = (packageId: string, fromDate: string, toDate: string, now = NOW) => requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate, toDate, reason: 'viaje' }, now);
const resolver = (requestId: string, accept: boolean, now = NOW, note?: string) => resolveFreeze(db, SISTEMA, { requestId, accept, note }, now);
/** Pide y acepta una pausa en un paso. */
async function pausar(packageId: string, from: string, to: string, now = NOW): Promise<string> {
  const r = await pedir(packageId, from, to, now);
  await resolver(r.requestId, true, now);
  return r.requestId;
}
const paquete = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return { ...p, saldo: await balanceOf(db, id) };
};
const estado = async (bookingId: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, bookingId)))[0].s;
const reglas = (cambios: Partial<typeof DEFAULT_BOOKING_RULES>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...cambios } });
const mensaje = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

/** Lo que ve la alumna a esa hora en cada lugar: el boleto de Paquetes, la tarjeta del menú, Tu cuenta, Mis clases y Congelar. */
async function pantallas(now: Date) {
  const today = studioDate(now);
  const { t, vista: boleto } = await loadTuPaquete(db, sofia, now);
  const mis = await loadMisClases(db, sofia, now);
  return {
    today,
    boleto,
    tarjeta: saldoCardTexto(boleto, t.kind === 'sin'),
    cuenta: saldoTexto(await loadSaldo(db, sofia, now)),
    mis,
    tarjetas: paquetesVista(mis, today),
    congelar: await loadCongelar(db, sofia, now),
  };
}

/** La misma cuenta que `congelar/page.tsx` con `?paquete=` (la página pide la sesión y no se puede traer aquí). */
const elDeLaPagina = (paquetes: PaqueteCongelable[], pedido: string | null) => paquetes.find((x) => x.id === pedido) ?? paquetes[0] ?? null;

beforeEach(async () => {
  clases.clear();
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
});

/*
 * El caso raro (pendiente T26): un paquete que aún no empieza y ya no tiene clases, con otro en fila.
 *
 * Cómo se llega: solo con un paquete dado con fecha de inicio (`grantPackage` con `startsOn`; hoy lo usa el script, y
 * lo usará quien dé un paquete «para que empiece el día X»). La alumna recibe otro, que espera en fila detrás, y
 * reserva todas las clases del primero para sus primeros días. Al primero ya no le quedan clases, así que el de la fila
 * empieza el mismo día que él (`filaFechas`: «el día que empezó ese o hoy, lo que sea más tarde»). Sin fecha de inicio
 * no se llega: al acabarse las clases del primero, el de la fila empieza hoy.
 *
 * Decisión (Fable, 2026-12-05): nada «se terminó». El de la fila ya no espera a que se acabe nada: tiene día de inicio.
 * La alumna ve lo que la spec ya dice para «un paquete que empieza otro día», con las clases del que sí tiene:
 * - Boleto de Paquetes: «12 · clases te esperan · Empieza el 26 nov» y abajo «Empieza el jueves 26 de noviembre. Ya
 *   puedes apartar clases de ese día en adelante.», sin «Después: …».
 * - Tarjeta del menú: lo mismo que el boleto, «12 · clases te esperan · Empieza el 26 nov».
 * - Tu cuenta: como hoy, «12 · clases te quedan · de 12 · vence 26 dic» (ya es lo que dice de un paquete que no empieza).
 * - Mis clases: lo mismo que verá el día que empiecen, dos tarjetas y ningún «Después: …»: primero «12 · clases te
 *   quedan · de 12 · Vence el 26 dic» y luego «0 · clases te quedan · de 3 · Vence el 26 dic».
 * Elegir lugar ya lo dice así: «Tu paquete empieza el jueves 26, después de esta clase.».
 */
describe('el caso raro: un paquete que aún no empieza y ya no tiene clases, con otro en fila', () => {
  /** El de 3 empieza el jueves 26 (fecha fija); el de 12 espera detrás; reserva las tres del primero. */
  async function raro() {
    const p = await dar('3', NOW, '2026-11-26');
    const q = await dar('12');
    const reservas = [await reservar('2026-11-26'), await reservar('2026-11-27'), await reservar('2026-11-28')];
    return { p, q, reservas };
  }

  it('cómo se llega: con fecha de inicio, el de la fila empieza el mismo día que el primero; Tu cuenta y Elegir lugar ya cuentan sus 12 clases', async () => {
    const p = await dar('3', NOW, '2026-11-26');
    const q = await dar('12');
    expect(await paquete(q)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26', followsId: p });
    for (const d of ['2026-11-26', '2026-11-27', '2026-11-28']) expect((await reservar(d)).packageId).toBe(p);
    expect(await paquete(p)).toMatchObject({ startsOn: '2026-11-26', expiresOn: '2026-12-26', saldo: 0, followsId: null });
    expect(await paquete(q)).toMatchObject({ startsOn: '2026-11-26', expiresOn: '2026-12-26', saldo: 12, followsId: p });

    const v = await pantallas(NOW);
    expect(v.cuenta).toEqual({ big: 12, title: 'clases te quedan', sub: 'de 12 · vence 26 dic' });
    const antes = await loadClase(db, await clase('2026-11-25'), sofia, NOW);
    expect(antes?.credit).toMatchObject({ kind: 'sin', reason: 'empieza_despues', frase: 'Tu paquete empieza el jueves 26, después de esta clase.' });
    const eseDia = await loadClase(db, await clase('2026-11-26', '09:00'), sofia, NOW);
    expect(eseDia?.credit).toEqual({ kind: 'ok', line: 'Usa 1 de tus 12 clases' });
  });

  it('sin fecha de inicio no se llega: al reservar la última del primero, el de la fila empieza hoy y es el que se ve', async () => {
    const a = await dar('3');
    const b = await dar('12');
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) expect((await reservar(d)).packageId).toBe(a);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', saldo: 12 });
    const v = await pantallas(NOW);
    expect(v.boleto).toMatchObject({ big: 12, titulo: 'clases te quedan', sub: 'de 12 · vence 23 dic', despues: null });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.despues.length])).toEqual([
      [b, 12, 0],
      [a, 0, 0],
    ]);
  });

  // FALLABA (arreglado el 2026-12-05): el boleto dice «0 · clases te quedan · Se terminó» aunque tiene 12 clases que empiezan el jueves.
  // `tuPaquete` (tu-paquete.ts) deja fuera de `vivos` al de la fila y da `terminado`.
  it('el boleto de Paquetes: «12 · clases te esperan · Empieza el 26 nov» y su aviso, sin «Después: …»', async () => {
    await raro();
    const { boleto } = await pantallas(NOW);
    expect(boleto).toMatchObject({
      big: 12,
      unidad: 'clases',
      titulo: 'clases te esperan',
      sub: 'Empieza el 26 nov',
      aviso: { icono: 'cal', texto: 'Empieza el jueves 26 de noviembre. Ya puedes apartar clases de ese día en adelante.' },
      despues: null,
    });
  });

  // FALLABA (arreglado el 2026-12-05): la tarjeta del menú dice «0 · clases te quedan · Se terminó» y Tu cuenta, en la misma pantalla, «12 · clases te quedan».
  it('la tarjeta del menú dice lo mismo que el boleto: «12 · clases te esperan · Empieza el 26 nov»', async () => {
    await raro();
    const { tarjeta } = await pantallas(NOW);
    expect(tarjeta).toMatchObject({ big: 12, title: 'clases te esperan', sub: 'Empieza el 26 nov', copo: false, apagado: false });
  });

  // FALLABA (arreglado el 2026-12-05): Mis clases enseña una sola tarjeta, la del paquete sin clases («0 · de 3», con «Ver paquetes»), y debajo
  // «Después: Paquete 12 clases · Empieza cuando se acabe este.», cuando «este» ya se acabó. `paquetesVista`
  // (mis-clases-vista.ts) toma al de 12 por «en fila» y lo cuelga del otro.
  it('Mis clases: primero el paquete que sí tiene clases y después el que ya no, sin «Después: …»', async () => {
    const { p, q } = await raro();
    const { tarjetas } = await pantallas(NOW);
    expect(tarjetas.map((t) => [t.id, t.num, t.a, t.de, t.fecha, t.despues.length])).toEqual([
      [q, 12, 'clases te esperan', 'de 12', 'Empieza el jueves 26', 0],
      [p, 0, 'clases te quedan', 'de 3', 'Empieza el jueves 26', 0],
    ]);
  });

  // Revisión del 2026-12-05: con un Ilimitado detrás, Tu cuenta decía «Se terminó» mientras el menú y el boleto decían
  // «∞ · Empieza el 26 nov». `saldoResumen` (saldo.ts) mira la fila con `esperaEnFila`, como el boleto.
  it('con un Ilimitado detrás: boleto, menú y Tu cuenta dicen Ilimitado (que empieza el 26), ninguno «Se terminó»', async () => {
    const p = await dar('3', NOW, '2026-11-26');
    const i = await dar('ilimitado');
    for (const d of ['2026-11-26', '2026-11-27', '2026-11-28']) expect((await reservar(d)).packageId).toBe(p);
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-11-26', expiresOn: '2026-12-26', followsId: p });
    const v = await pantallas(NOW);
    expect(v.boleto).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'Empieza el 26 nov', despues: null });
    expect(v.tarjeta).toMatchObject({ big: '∞', title: 'Paquete ilimitado', sub: 'Empieza el 26 nov' });
    expect(v.cuenta).toEqual({ big: '∞', title: 'Ilimitado', sub: 'vence 26 dic' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.despues.length])).toEqual([
      [i, null, 0],
      [p, 0, 0],
    ]);
  });

  it('el día que empiezan ya se ve como se decidió: el de 12 es el que usa, en dos tarjetas y sin «Después: …»', async () => {
    const { p, q } = await raro();
    const el26 = at('2026-11-26', '06:00');
    const v = await pantallas(el26);
    expect(v.boleto).toMatchObject({ big: 12, titulo: 'clases te quedan', sub: 'de 12 · vence 26 dic', despues: null, aviso: null });
    expect(v.tarjeta).toMatchObject({ big: 12, title: 'clases te quedan', sub: 'de 12 · vence 26 dic' });
    expect(v.cuenta).toEqual({ big: 12, title: 'clases te quedan', sub: 'de 12 · vence 26 dic' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.de, t.fecha, t.despues.length])).toEqual([
      [q, 12, 'de 12', 'Vence el 26 dic', 0],
      [p, 0, 'de 3', 'Vence el 26 dic', 0],
    ]);
  });

  it('si recupera una clase del primero, el de la fila vuelve a esperar a que venza y las pantallas lo dicen', async () => {
    const { p, q, reservas } = await raro();
    await cancelar(reservas[2].bookingId);
    expect(await paquete(p)).toMatchObject({ saldo: 1, startsOn: '2026-11-26' });
    expect(await paquete(q)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    const v = await pantallas(NOW);
    expect(v.boleto).toMatchObject({ big: 1, titulo: 'clase te espera', sub: 'Empieza el 26 nov', despues: 'Después: Paquete 12 clases' });
    expect(v.tarjeta).toMatchObject({ big: 13, title: 'clases te esperan', sub: 'en 2 paquetes' });
    expect(v.cuenta).toMatchObject({ big: 13 });
  });
});

describe('congelar: el calendario contra lo que acepta el servidor', () => {
  /** Paquetes y días de «hoy» que cruzan fin de mes, año nuevo y el 29 de febrero; uno de 45 días y uno que vence hoy. */
  const CASOS: { nombre: string; today: string; startsOn: string; expiresOn: string }[] = [
    { nombre: '30 días', today: '2026-11-30', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
    { nombre: 'vence pasado el año nuevo', today: '2026-12-20', startsOn: '2026-12-03', expiresOn: '2027-01-02' },
    { nombre: 'hoy es domingo y fin de mes', today: '2027-01-31', startsOn: '2027-01-29', expiresOn: '2027-02-28' },
    { nombre: 'vence el 29 de febrero', today: '2028-02-10', startsOn: '2028-01-30', expiresOn: '2028-02-29' },
    { nombre: '45 días', today: '2026-12-20', startsOn: '2026-12-20', expiresOn: '2027-02-03' },
    { nombre: 'vence hoy', today: '2026-12-23', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
  ];
  const MAX = 15;
  const limites = (c: (typeof CASOS)[number]): Limites => ({ today: c.today, expiresOn: c.expiresOn, diasQuedan: MAX });
  /** ¿Se puede elegir ese rango tocando el primer día y luego el último? */
  function seElige(lim: Limites, from: string, to: string): boolean {
    const uno = tocarDia(null, from, lim);
    if (uno.alerta || uno.sel?.from !== from) return false;
    const dos = tocarDia(uno.sel, to, lim);
    return dos.alerta === null && dos.sel?.from === from && dos.sel?.to === to;
  }

  it.each(CASOS)('$nombre: un rango se puede elegir en el calendario justo cuando el servidor lo aceptaría', (c) => {
    const lim = limites(c);
    const pkg = { startsOn: c.startsOn, expiresOn: c.expiresOn, pauses: [] };
    let aceptados = 0;
    for (let i = -2; i <= 50; i++) {
      const from = addDays(c.today, i);
      for (let j = -2; j <= MAX + 3; j++) {
        const to = addDays(from, j);
        const servidor = freezeProblem({ pkg, from, to, today: c.today, usedDays: 0, hasOpen: false, usada: false, enFila: false }, { pausaDiasMax: MAX }) === null;
        expect(seElige(lim, from, to), `${from} a ${to}`).toBe(servidor);
        if (servidor) aceptados++;
      }
    }
    expect(aceptados).toBeGreaterThan(0);
  });

  it.each(CASOS)('$nombre: lo que se ve apagado es lo que sacude, y todo lo que se puede tocar está a la vista en celular y en computadora', (c) => {
    const lim = limites(c);
    const selecciones: Seleccion[] = [null];
    for (let d = c.today; d <= c.expiresOn; d = addDays(d, 1)) selecciones.push({ from: d, to: null });
    for (const sel of selecciones) {
      const cel = diasCelular(sel, lim);
      const pc = mesesComputadora(sel, lim).flatMap((m) => celdasMes(m).dias);
      expect(cel.length % 7).toBe(0);
      expect(cel).toContain(c.today);
      for (const d of [...new Set([...cel, ...pc])]) {
        if (d < c.today) continue;
        const r = tocarDia(sel, d, lim);
        expect(apagado(d, sel, lim), `${sel?.from ?? 'sin elegir'}: ${d}`).toBe(r.alerta !== null);
      }
      // Hasta dónde puede tocar: sin primer día, el vencimiento; con él, su tope.
      const ultimo = sel ? addDays(sel.from, MAX - 1) : c.expiresOn;
      for (const d of [c.today, c.expiresOn, ultimo]) {
        expect(cel, `celular, ${sel?.from ?? 'sin elegir'}: ${d}`).toContain(d);
        expect(pc, `computadora, ${sel?.from ?? 'sin elegir'}: ${d}`).toContain(d);
      }
      // Y el día siguiente al tope se ve apagado si está a la vista (nunca se puede tocar).
      const fuera = addDays(ultimo, 1);
      if (cel.includes(fuera)) expect(apagado(fuera, sel, lim)).toBe(true);
    }
  });

  it('un tope que cruza de mes y de año: el aviso dice el día de enero, y computadora abre enero solo al elegir ese primer día', () => {
    const lim: Limites = { today: '2026-12-05', expiresOn: '2026-12-31', diasQuedan: MAX };
    expect(mesesComputadora(null, lim)).toEqual(['2026-12']);
    const sel: Seleccion = { from: '2026-12-31', to: null };
    expect(mesesComputadora(sel, lim)).toEqual(['2026-12', '2027-01']);
    expect(celdasMes('2027-01')).toMatchObject({ blancos: 4 });
    const pasado = tocarDia(sel, '2027-01-15', lim);
    expect(pasado).toEqual({ sel, alerta: 'tope' });
    expect(alertaTexto(pasado.alerta, sel, lim)).toBe('Una pausa dura 15 días como máximo. Puedes elegir hasta el jueves 14 de enero.');
    expect(tocarDia(sel, '2027-01-14', lim)).toEqual({ sel: { from: '2026-12-31', to: '2027-01-14' }, alerta: null });
    // Con el 29 de febrero en medio el tope cae un día antes que en un año normal.
    expect(tocarDia({ from: '2028-02-20', to: null }, '2028-03-05', { today: '2028-02-10', expiresOn: '2028-02-29', diasQuedan: MAX }).alerta).toBeNull();
    expect(tocarDia({ from: '2028-02-20', to: null }, '2028-03-06', { today: '2028-02-10', expiresOn: '2028-02-29', diasQuedan: MAX }).alerta).toBe('tope');
    expect(tocarDia({ from: '2027-02-20', to: null }, '2027-03-06', { today: '2027-02-10', expiresOn: '2027-02-28', diasQuedan: MAX }).alerta).toBeNull();
  });

  // FALLABA (arreglado el 2026-12-05): con el rango ya elegido, sus días de después del vencimiento se ven apagados (.36) y el lector dice «martes 5
  // de enero, no se puede» del último día que ella eligió y que sí se puede (lectura 17). `apagado` (calendario-pausa.ts)
  // solo mira el vencimiento cuando el rango está completo; el prototipo (`diaC` de mas-2d.js) tiene el mismo descuido.
  it('con el rango elegido, ninguno de sus días se ve apagado, aunque el último caiga después del vencimiento', () => {
    const lim: Limites = { today: '2026-11-30', expiresOn: '2026-12-30', diasQuedan: MAX };
    const sel = tocarDia(tocarDia(null, '2026-12-28', lim).sel, '2027-01-05', lim).sel;
    expect(sel).toEqual({ from: '2026-12-28', to: '2027-01-05' });
    const apagados = [];
    for (let d = '2026-12-28'; d <= '2027-01-05'; d = addDays(d, 1)) if (apagado(d, sel, lim)) apagados.push(d);
    expect(apagados).toEqual([]);
  });
});

describe('congelar: fechas en el borde', () => {
  it('el día que vence, de noche (en UTC ya es mañana): puede empezar hoy, el resumen nombra su clase de hoy y al aceptarse queda en pausa', async () => {
    const a = await dar('12');
    // 8:30 PM del 23 de diciembre en Cancún es la 1:30 AM del 24 en UTC.
    const noche = at('2026-12-23', '20:30');
    expect(noche.toISOString().slice(0, 10)).toBe('2026-12-24');
    const x = await reservar('2026-12-23', noche, '21:30');
    const [p] = await loadCongelar(db, sofia, noche);
    expect(p).toMatchObject({ id: a, expiresOn: '2026-12-23', diasQuedan: 15, problema: null, reservas: [{ bookingId: x.bookingId, date: '2026-12-23', time: '21:30' }] });
    const lim: Limites = { today: studioDate(noche), expiresOn: p.expiresOn, diasQuedan: p.diasQuedan };
    expect(lim.today).toBe('2026-12-23');
    expect(estadoCongelar(p, lim.today)).toBe('pedir');
    expect(diasCelular(null, lim)[0]).toBe('2026-12-21');
    expect(tocarDia(null, '2026-12-24', lim).alerta).toBe('vence');
    const sel = tocarDia(tocarDia(null, '2026-12-23', lim).sel, '2027-01-06', lim).sel;
    expect(resumenPausa(p, sel, lim.today, 15)).toEqual({
      paso: 'listo',
      dias: 15,
      maximo: true,
      rango: 'del miércoles 23 de diciembre al miércoles 6 de enero',
      venceria: '7 de enero',
      regresan: 'Tu clase de hoy regresa a tu paquete.',
    });

    const r = await pedirPausa(db, sofia, { packageId: a, fromDate: '2026-12-23', toDate: '2027-01-06', reason: 'viaje' }, noche);
    expect(r).toMatchObject({ days: 15, newExpiry: '2027-01-07' });
    await resolver(r.requestId, true, at('2026-12-23', '20:40'));
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-07', saldo: 12 });
    expect(await estado(x.bookingId)).toBe('cancelada');
    const v = await pantallas(at('2026-12-23', '23:55'));
    expect(v.tarjetas[0]).toMatchObject({ num: 12, fecha: 'En pausa', pausa: { estado: null, texto: 'Sigue el jueves 7 de enero.' }, congelar: false });
    expect(v.boleto).toMatchObject({ titulo: 'clases, en pausa', estado: { texto: 'En pausa · sigue el 7 ene' }, acento: null });
    expect(v.tarjeta).toMatchObject({ title: 'clases, en pausa', sub: 'Sigue el 7 ene', copo: true, apagado: true });
  });

  it('pasada la medianoche del día que vence, con la página abierta de antes: ya no hay paquete que congelar y el servidor lo dice', async () => {
    const a = await dar('12');
    const antes = at('2026-12-23', '23:55');
    expect((await loadCongelar(db, sofia, antes)).map((p) => p.id)).toEqual([a]);
    const pasada = at('2026-12-24', '00:05');
    const lista = await loadCongelar(db, sofia, pasada);
    expect(lista).toEqual([]);
    expect(estadoCongelar(elDeLaPagina(lista, a), studioDate(pasada))).toBe('sinpaq');
    // La página de antes todavía deja elegir del 23 en adelante; al mandarla, el servidor dice por qué no.
    expect(await mensaje(pedirPausa(db, sofia, { packageId: a, fromDate: '2026-12-23', toDate: '2026-12-27', reason: 'viaje' }, pasada))).toBe('Tu paquete ya venció, así que no se puede pausar.');
    expect(await mensaje(pedirPausa(db, sofia, { packageId: a, fromDate: '2026-12-24', toDate: '2026-12-27', reason: 'viaje' }, pasada))).toBe('Tu paquete ya venció, así que no se puede pausar.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
    const v = await pantallas(pasada);
    expect(vacio(v.mis, v.today)).toMatchObject({ texto: 'Tu paquete venció el 23 de diciembre.', accion: { label: 'Ver paquetes', href: '/paquetes?de=mis-clases' } });
  });

  it('con la página abierta desde ayer, un rango que empieza ayer se ve bien en el resumen pero el servidor pide fechas de hoy en adelante', async () => {
    const a = await dar('12');
    const [p] = await loadCongelar(db, sofia, at('2026-11-30', '23:50'));
    // La pantalla sigue con el «hoy» que le dio el servidor al abrir.
    expect(resumenPausa(p, { from: '2026-11-30', to: '2026-12-04' }, '2026-11-30', 15)).toMatchObject({ paso: 'listo', dias: 5 });
    const ya = at('2026-12-01', '00:10');
    expect(await mensaje(pedirPausa(db, sofia, { packageId: a, fromDate: '2026-11-30', toDate: '2026-12-04', reason: 'viaje' }, ya))).toBe('Elige fechas de hoy en adelante.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
  });

  it('una pausa que cruza el año nuevo: la víspera a las 11:50 PM sigue en pausa y dice «Sigue el lunes 4 de enero»; el 4 a las 12:10 AM ya la usó y reserva', async () => {
    const el10 = at('2026-12-10', '10:00');
    const a = await dar('12', el10);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-09' });
    await pausar(a, '2026-12-30', '2027-01-03', el10);
    const vispera = await pantallas(at('2026-12-31', '23:50'));
    expect(vispera.today).toBe('2026-12-31');
    expect(vispera.tarjetas[0]).toMatchObject({ de: 'de 12', fecha: 'En pausa', pausa: { estado: null, texto: 'Sigue el lunes 4 de enero.' } });
    expect(vispera.boleto).toMatchObject({ sub: 'de 12 · vence 14 ene', estado: { texto: 'En pausa · sigue el 4 ene' } });
    const ultimo = await pantallas(at('2027-01-03', '23:50'));
    expect(ultimo.tarjetas[0].fecha).toBe('En pausa');
    const sigue = at('2027-01-04', '00:10');
    const v = await pantallas(sigue);
    expect(v.tarjetas[0]).toMatchObject({ pausa: { estado: null, texto: 'Ya usaste la pausa de este paquete.' }, acciones: [], congelar: false });
    expect(v.boleto).toMatchObject({ titulo: 'clases te quedan', estado: null });
    expect(estadoCongelar(v.congelar[0], v.today)).toBe('usada');
    expect((await reservar('2027-01-04', sigue, '19:00')).packageId).toBe(a);
  });

  it('un paquete de 45 días en fila: sus fechas siguen al primero con la pausa, y al empezar se congela hasta su propio vencimiento', async () => {
    await db.insert(packageType).values({ key: '8x45', name: '8 clases', priceCents: 150000, classes: 8, validityDays: 45, sortOrder: 9 });
    const a = await dar('3');
    const b = await dar('8x45');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-02-07', followsId: a });
    await pausar(a, '2026-12-01', '2026-12-15');
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-07' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2027-01-08', expiresOn: '2027-02-22' });
    // Mientras espera, Congelar dice que todavía no empieza, aunque le pasen su `?paquete=`.
    const espera = await loadCongelar(db, sofia, NOW);
    expect(estadoCongelar(elDeLaPagina(espera, b), '2026-11-23')).toBe('fila');
    expect(await mensaje(pedir(b, '2027-01-08', '2027-01-10'))).toBe('Tu paquete todavía no empieza: lo puedes congelar cuando empiece.');

    // Se le acaban las clases al primero: el de 45 empieza hoy y vence a los 45 días.
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await reservar(d);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2027-01-07' });
    const p = elDeLaPagina(await loadCongelar(db, sofia, NOW), b)!;
    expect(p).toMatchObject({ id: b, enFila: false, problema: null, expiresOn: '2027-01-07', diasQuedan: 15 });
    const lim: Limites = { today: '2026-11-23', expiresOn: p.expiresOn, diasQuedan: p.diasQuedan };
    expect(mesesComputadora(null, lim)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(diasCelular(null, lim)).toHaveLength(49);
    // El último día para empezar es el del vencimiento, y con el tope vence 15 días después.
    const sel = tocarDia(tocarDia(null, '2027-01-07', lim).sel, '2027-01-21', lim).sel;
    expect(resumenPausa(p, sel, lim.today, 15)).toMatchObject({ paso: 'listo', dias: 15, maximo: true, venceria: '22 de enero' });
    expect(await pedir(b, '2027-01-07', '2027-01-21')).toMatchObject({ days: 15, newExpiry: '2027-01-22' });
  });
});

describe('congelar: `?paquete=`', () => {
  it('uno ajeno, uno vencido o algo que no es un paquete abren el suyo; el de la fila abre «todavía no empieza»; y el servidor no deja pedir con ninguno', async () => {
    const vencido = await dar('3', NOW, '2026-10-01');
    const a = await dar('12');
    const fila = await dar('3');
    const otra = await makeStudent(db, 'Otra');
    const ajeno = await dar('12', NOW, undefined, otra);
    expect(await paquete(a)).toMatchObject({ startsOn: '2026-11-23', followsId: null });
    expect(await paquete(fila)).toMatchObject({ startsOn: '2026-12-24', followsId: a });

    const lista = await loadCongelar(db, sofia, NOW);
    expect(lista.map((p) => p.id)).toEqual([a, fila]);
    for (const pedido of [ajeno, vencido, 'no-es-un-paquete', '', null]) expect(elDeLaPagina(lista, pedido)?.id, String(pedido)).toBe(a);
    expect(estadoCongelar(elDeLaPagina(lista, ajeno), '2026-11-23')).toBe('pedir');
    expect(estadoCongelar(elDeLaPagina(lista, fila), '2026-11-23')).toBe('fila');

    const con = (packageId: unknown) => mensaje(pedirPausa(db, sofia, { packageId, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW));
    expect(await con(ajeno)).toBe('No encontramos ese paquete.');
    expect(await con(vencido)).toBe('Tu paquete ya venció, así que no se puede pausar.');
    expect(await con(fila)).toBe('Tu paquete todavía no empieza: lo puedes congelar cuando empiece.');
    expect(await con('no-es-un-paquete')).toBe('No encontramos ese paquete.');
    expect(await con('')).toBe('Elige tu paquete.');
    expect(await con(undefined)).toBe('Elige tu paquete.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
    // La otra alumna no ve nada de esto.
    expect((await loadCongelar(db, otra, NOW)).map((p) => p.id)).toEqual([ajeno]);
  });
});

describe('tocar dos veces: el segundo toque no cuenta doble y la alumna ve por qué', () => {
  it('«Enviar solicitud» dos veces a la vez: queda una sola, y la otra dice que ya hay una en revisión', async () => {
    const a = await dar('12');
    const datos = { packageId: a, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' };
    const r = await Promise.allSettled([pedirPausa(db, sofia, datos, NOW), pedirPausa(db, sofia, datos, NOW)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const falla = r.find((x) => x.status === 'rejected') as PromiseRejectedResult;
    expect((falla.reason as Error).message).toBe('Ya tienes una solicitud en revisión.');
    expect(await db.select({ s: freezeRequest.status }).from(freezeRequest)).toEqual([{ s: 'en_revision' }]);
    expect((await pantallas(NOW)).tarjetas[0].acciones.map((x) => x.label)).toEqual(['Ver mi solicitud', 'Retirar solicitud']);
  });

  it('«Quitar la pausa» dos veces a la vez, con la misma fecha: el vencimiento regresa una vez y la otra dice «Esa pausa ya no está en curso.»', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29' });
    const el3 = at('2026-12-03', '10:00');
    const vio = (await pantallas(el3)).mis.paquetes[0].pausa;
    expect(vio).toMatchObject({ estado: 'pausa', venceSiQuita: '2026-12-25' });
    const datos = { requestId: p, expectedExpiry: '2026-12-25' };
    const r = await Promise.allSettled([quitarPausa(db, sofia, datos, el3), quitarPausa(db, sofia, datos, el3)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const falla = r.find((x) => x.status === 'rejected') as PromiseRejectedResult;
    expect(fallaDelServidor((falla.reason as Error).message, 'No pudimos quitar la pausa. Inténtalo de nuevo.')).toBe('Esa pausa ya no está en curso.');
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-25' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-26', expiresOn: '2027-01-25' });
  });

  it('«Sí, cancelar» dos veces a la vez: la clase regresa una sola vez y la otra dice que ya está cancelada', async () => {
    const a = await dar('12');
    const x = await reservar('2026-11-25');
    const datos = { bookingId: x.bookingId, expected: 'a_tiempo' };
    const r = await Promise.allSettled([cancelarEnLaApp(db, sofia, datos, NOW), cancelarEnLaApp(db, sofia, datos, NOW)]);
    expect(r.map((y) => y.status).sort()).toEqual(['fulfilled', 'rejected']);
    const falla = r.find((y) => y.status === 'rejected') as PromiseRejectedResult;
    expect(fallaDelServidor((falla.reason as Error).message, CANCELAR_FALLA)).toBe('Esta reserva ya está cancelada.');
    expect(await paquete(a)).toMatchObject({ saldo: 12 });
    expect((await pantallas(NOW)).tarjetas[0].num).toBe(12);
  });
});

/** El estado que dice la tarjeta de Mis clases: «En pausa» y «En revisión», en el lugar de la fecha (D-63); los demás, en su bloque. */
const estadoTarjeta = (t: ReturnType<typeof paquetesVista>[number]) => (t.copo ? t.fecha : (t.pausa?.estado ?? t.pausa?.texto ?? null));

describe('congelar: lo que ve cada tarjeta', () => {
  it('de principio a fin (pide, retira, no se pudo, entendido, aceptada, en pausa, usada): Mis clases, Congelar, el boleto y el menú dicen lo mismo en cada paso', async () => {
    const a = await dar('12');
    const hora = (h: number) => at('2026-11-23', `${h}:00`);
    /** [Mis clases: estado, botones, ¿copo?] [Congelar] [boleto] [menú: ¿copo?] */
    const ver = async (now: Date) => {
      const v = await pantallas(now);
      const t = v.tarjetas[0];
      const pagina = estadoCongelar(elDeLaPagina(v.congelar, a), v.today);
      // El copo de Mis clases solo se ofrece si Congelar abre el formulario, y entonces el servidor no tiene por qué negarse.
      if (t.congelar) expect([pagina, v.congelar[0].problema]).toEqual(['pedir', null]);
      return [estadoTarjeta(t), t.acciones.map((x) => x.label).join(' | '), t.congelar, pagina, v.boleto.estado?.texto ?? null, v.tarjeta.copo];
    };
    expect(await ver(hora(10))).toEqual([null, '', true, 'pedir', null, false]);

    const r1 = await pedir(a, '2026-12-01', '2026-12-05', hora(10));
    expect(await ver(hora(10))).toEqual(['En revisión', 'Ver mi solicitud | Retirar solicitud', false, 'revision', 'En revisión', false]);
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r1.requestId }, hora(11));
    expect(await ver(hora(11))).toEqual([null, '', true, 'pedir', null, false]);

    const r2 = await pedir(a, '2026-12-01', '2026-12-05', hora(12));
    await resolver(r2.requestId, false, hora(13), 'Mejor en enero.');
    expect(await ver(hora(13))).toEqual(['No se pudo congelar tu paquete', 'Entendido | Escríbenos', false, 'no', null, false]);
    // «Pedir otras fechas» y retirarla: vuelve a «No se pudo», que todavía no ha cerrado con «Entendido».
    const r3 = await pedir(a, '2026-12-02', '2026-12-06', hora(14));
    expect(await ver(hora(14))).toEqual(['En revisión', 'Ver mi solicitud | Retirar solicitud', false, 'revision', 'En revisión', false]);
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r3.requestId }, hora(15));
    expect(await ver(hora(15))).toEqual(['No se pudo congelar tu paquete', 'Entendido | Escríbenos', false, 'no', null, false]);
    await entendidoPausa(db, sofia, { requestId: r2.requestId }, hora(16));
    expect(await ver(hora(16))).toEqual([null, '', true, 'pedir', null, false]);

    const r4 = await pedir(a, '2026-12-02', '2026-12-06', hora(17));
    await resolver(r4.requestId, true, hora(18));
    expect(await ver(hora(18))).toEqual(['Pausa aceptada', 'Quitar la pausa', false, 'pausa', 'Pausa aceptada', false]);
    // La víspera a las 11:50 PM todavía no empieza; a las 12:10 AM ya está en pausa, en los cuatro lugares.
    expect(await ver(at('2026-12-01', '23:50'))).toEqual(['Pausa aceptada', 'Quitar la pausa', false, 'pausa', 'Pausa aceptada', false]);
    expect(await ver(at('2026-12-02', '00:10'))).toEqual(['En pausa', 'Quitar la pausa', false, 'pausa', 'En pausa · sigue el 7 dic', true]);
    expect(await ver(at('2026-12-06', '23:50'))).toEqual(['En pausa', 'Quitar la pausa', false, 'pausa', 'En pausa · sigue el 7 dic', true]);
    expect(await ver(at('2026-12-07', '00:10'))).toEqual(['Ya usaste la pausa de este paquete.', '', false, 'usada', null, false]);
  });

  it('quitada a medias y quitada antes de empezar: en los dos casos ya la usó, sin copo ni botones, y Congelar dice cuál fue', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-02', '2026-12-06');
    const el4 = at('2026-12-04', '10:00');
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p }, el4);
    const v = await pantallas(el4);
    expect(v.tarjetas[0]).toMatchObject({ de: 'de 12', fecha: 'Vence el 25 dic', pausa: { estado: null, texto: 'Ya usaste la pausa de este paquete.' }, acciones: [], congelar: false });
    expect(v.congelar[0]).toMatchObject({ usada: true, diasQuedan: 0, pausa: { estado: 'usada', from: '2026-12-02', to: '2026-12-03', quitada: false } });
    expect(v.boleto).toMatchObject({ titulo: 'clases te quedan', sub: 'de 12 · vence 25 dic', estado: null });

    const otra = await makeStudent(db, 'Otra');
    sofia = otra;
    const a2 = await dar('12');
    const p2 = await pausar(a2, '2026-12-02', '2026-12-06');
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p2 }, NOW);
    const v2 = await pantallas(NOW);
    expect(v2.tarjetas[0]).toMatchObject({ de: 'de 12', fecha: 'Vence el 23 dic', pausa: { estado: null, texto: 'Ya usaste la pausa de este paquete.' }, acciones: [], congelar: false });
    expect(v2.congelar[0].pausa).toMatchObject({ estado: 'usada', quitada: true });
    expect(estadoCongelar(v2.congelar[0], v2.today)).toBe('usada');
    expect(await mensaje(pedir(a2, '2026-12-10', '2026-12-12'))).toBe('Ya usaste la pausa de este paquete.');
  });

  /** Paquete al 23 de diciembre con pausa del 20 al 30: vence el 3 de enero. */
  async function enPausaYPorVencer() {
    const a = await dar('12');
    await pausar(a, '2026-12-20', '2026-12-30', at('2026-12-19', '10:00'));
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-03' });
    return a;
  }

  it('en pausa y a 5 días de vencer: el boleto no dice «vence en 5 días» (sus días no corren); al terminar la pausa, boleto y Mis clases lo dicen los dos', async () => {
    await enPausaYPorVencer();
    const el29 = await pantallas(at('2026-12-29', '10:00'));
    expect(el29.boleto).toMatchObject({ titulo: 'clases, en pausa', sub: 'de 12 · vence 3 ene', acento: null, estado: { texto: 'En pausa · sigue el 31 dic' } });
    expect(el29.tarjetas[0]).toMatchObject({ fecha: 'En pausa', urge: null });
    const el31 = await pantallas(at('2026-12-31', '10:00'));
    expect(el31.boleto).toMatchObject({ sub: 'de 12 · ', acento: 'vence en 3 días' });
    expect(el31.tarjetas[0]).toMatchObject({ urge: 'Vence en 3 días', verPaquetes: true });
  });

  // FALLABA (arreglado el 2026-12-05): en pausa, la tarjeta de Mis clases dice «En pausa… tus días no corren» y, junto, «Vence en 5 días» con el
  // reloj en tierra y «Ver paquetes»; al día siguiente, «Vence en 4 días». El boleto de Paquetes no lo dice en pausa.
  // `porVencer` (mis-clases.ts, `avisa`) no mira si hoy está en pausa, como sí lo hace `tuPaqueteVista`.
  it('en pausa y a 5 días de vencer: Mis clases tampoco dice «Vence en 5 días» ni ofrece «Ver paquetes»', async () => {
    await enPausaYPorVencer();
    const { tarjetas } = await pantallas(at('2026-12-29', '10:00'));
    expect(tarjetas[0]).toMatchObject({ urge: null, verPaquetes: false });
  });

  it('un paquete con fecha de inicio que aún no empieza: Congelar dice «todavía no empieza» y el boleto, «clases te esperan»', async () => {
    const p = await dar('3', NOW, '2026-11-26');
    const v = await pantallas(NOW);
    expect(estadoCongelar(elDeLaPagina(v.congelar, p), v.today)).toBe('fila');
    expect(v.boleto).toMatchObject({ big: 3, titulo: 'clases te esperan', sub: 'Empieza el 26 nov' });
    expect(v.tarjetas.map((t) => t.id)).toEqual([p]);
  });

  // FALLABA (arreglado el 2026-12-05): Mis clases ofrece el copo («Congelar») en un paquete que aún no empieza, y al tocarlo Congelar dice «Tu
  // paquete todavía no empieza. Lo puedes congelar cuando empiece.». `puedeCongelar` (mis-clases.ts) solo mira `enFila`
  // (que pide `followsId`) y la página mira `startsOn > today` (`estadoCongelar`).
  it('un paquete con fecha de inicio que aún no empieza: Mis clases no ofrece «Congelar»', async () => {
    await dar('3', NOW, '2026-11-26');
    const { tarjetas } = await pantallas(NOW);
    expect(tarjetas[0].congelar).toBe(false);
  });
});

describe('dos paquetes que corren a la vez', () => {
  /**
   * Se le acaban las clases al de 3, el de 12 empieza ese día (el 25) y luego recupera las tres del primero: los dos
   * corren. Es fácil llegar: basta reservar la última clase de un paquete y cancelar a tiempo cualquiera de las suyas.
   */
  async function dosQueCorren() {
    const a = await dar('3');
    const b = await dar('12');
    const deA = [await reservar('2026-11-26', EL25), await reservar('2026-11-27', EL25), await reservar('2026-11-28', EL25)];
    for (const r of deA) await cancelar(r.bookingId, EL25);
    expect(await paquete(a)).toMatchObject({ saldo: 3, expiresOn: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ saldo: 12, startsOn: '2026-11-25', expiresOn: '2026-12-25' });
    return { a, b };
  }

  it('cada tarjeta con lo suyo: la solicitud de uno no toca al otro, y la suma es la misma en el boleto, el menú y Tu cuenta', async () => {
    const { a, b } = await dosQueCorren();
    await pedir(b, '2026-12-01', '2026-12-05', EL25);
    const v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => [t.id, t.num, estadoTarjeta(t), t.congelar, t.congelarHref])).toEqual([
      [a, 3, null, true, `/congelar?paquete=${a}`],
      [b, 12, 'En revisión', false, `/congelar?paquete=${b}`],
    ]);
    expect(estadoCongelar(elDeLaPagina(v.congelar, a), v.today)).toBe('pedir');
    expect(estadoCongelar(elDeLaPagina(v.congelar, b), v.today)).toBe('revision');
    expect(v.boleto).toMatchObject({ big: 15, titulo: 'clases te quedan', sub: 'en 2 paquetes', nota: 'Se usan primero las que vencen antes.' });
    expect(v.tarjeta).toMatchObject({ big: 15, sub: 'en 2 paquetes' });
    expect(v.cuenta).toMatchObject({ big: 15, sub: 'vence 23 dic' });
  });

  it('cada clase que cancela regresa al paquete del que salió, y las tarjetas lo cuentan', async () => {
    const { a, b } = await dosQueCorren();
    // Las tres primeras salen del que vence primero; la cuarta, del otro.
    const rs = [await reservar('2026-11-26', EL25), await reservar('2026-11-27', EL25), await reservar('2026-11-28', EL25), await reservar('2026-11-30', EL25)];
    expect(rs.map((r) => r.packageId)).toEqual([a, a, a, b]);
    let v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => [t.id, t.num])).toEqual([
      [b, 11],
      [a, 0],
    ]);
    expect(await cancelar(rs[3].bookingId, EL25)).toEqual({ kind: 'a_tiempo' });
    expect(await cancelar(rs[0].bookingId, EL25)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(a)).toMatchObject({ saldo: 1 });
    expect(await paquete(b)).toMatchObject({ saldo: 12, startsOn: '2026-11-25', expiresOn: '2026-12-25' });
    v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => [t.id, t.num, t.a])).toEqual([
      [a, 1, 'clase te queda'],
      [b, 12, 'clases te quedan'],
    ]);
    expect([v.boleto.big, v.tarjeta.big, v.cuenta.big]).toEqual([13, 13, 13]);
  });

  it('uno en pausa hoy y el otro no: hoy sí puede reservar, con el que corre', async () => {
    const { a, b } = await dosQueCorren();
    await pausar(a, '2026-11-25', '2026-11-28', EL25);
    const v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => [t.id, estadoTarjeta(t)])).toEqual([
      [b, null],
      [a, 'En pausa'],
    ]);
    expect(v.mis.proximas).toEqual([]);
    expect((await loadClase(db, await clase('2026-11-25', '19:00'), sofia, EL25))?.credit).toEqual({ kind: 'ok', line: 'Usa 1 de tus 15 clases' });
    expect((await reservar('2026-11-25', EL25, '19:00')).packageId).toBe(b);
  });

  // FALLABA (arreglado el 2026-12-05): sin clases reservadas, Mis clases dice «No tienes clases reservadas. Cuando termine tu pausa podrás
  // reservar.» y no ofrece «Ver el horario», aunque hoy mismo puede reservar con su otro paquete. `vacio` y
  // `enPausaHoy` (mis-clases-vista.ts) se conforman con que alguno de sus paquetes esté en pausa (`some`).
  it('uno en pausa hoy y el otro no: sin clases reservadas, Mis clases ofrece «Ver el horario»', async () => {
    const { a } = await dosQueCorren();
    await pausar(a, '2026-11-25', '2026-11-28', EL25);
    const v = await pantallas(EL25);
    expect(vacio(v.mis, v.today)).toEqual({ texto: 'Aún no tienes clases reservadas.', icono: 'cal', accion: { label: 'Ver el horario', href: '/' } });
  });

  it('los dos con pausa: cada tarjeta dice la suya y las dos traen «Quitar la pausa»', async () => {
    const { a, b } = await dosQueCorren();
    await pausar(a, '2026-11-25', '2026-11-28', EL25);
    await pausar(b, '2026-11-26', '2026-11-30', EL25);
    const v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => [t.id, estadoTarjeta(t), t.acciones.map((x) => x.label).join()])).toEqual([
      [b, 'Pausa aceptada', 'Quitar la pausa'],
      [a, 'En pausa', 'Quitar la pausa'],
    ]);
    // Cada una vencería en su fecha si la quita.
    expect(v.mis.paquetes.map((p) => (p.pausa?.estado === 'pausa' ? p.pausa.venceSiQuita : null))).toEqual(['2026-12-25', '2026-12-23']);
  });

  // FALLABA (arreglado el 2026-12-05): «Quitar la pausa» lleva a `/mis-clases?quitar=pausa` en las dos tarjetas, y la página abre la primera pausa
  // que encuentra (`mis-clases/page.tsx`). Aquí toca la del paquete en pausa y se abre la del otro («Pausa aceptada»,
  // que aún no empieza): si confirma, quita la que no quería, y esa ya no se puede volver a pedir (una por paquete).
  // Lo mismo desde el botón apagado de Elegir lugar. La liga tendría que decir cuál (como `?paquete=` en Congelar).
  it('los dos con pausa: «Quitar la pausa» de cada tarjeta abre la suya', async () => {
    const { a, b } = await dosQueCorren();
    const pa = await pausar(a, '2026-11-25', '2026-11-28', EL25);
    const pb = await pausar(b, '2026-11-26', '2026-11-30', EL25);
    const { tarjetas, mis } = await pantallas(EL25);
    const ligas = tarjetas.map((t) => [t.id, t.acciones.find((x) => x.id === 'quitar')]).map(([id, x]) => [id, x && typeof x === 'object' && 'href' in x ? x.href : null]);
    // Cada tarjeta lleva su paquete en la liga…
    expect(ligas).toEqual([
      [b, `/mis-clases?quitar=pausa&paquete=${b}`],
      [a, `/mis-clases?quitar=pausa&paquete=${a}`],
    ]);
    // …y la página (la misma cuenta que `mis-clases/page.tsx`) abre la pausa de ese paquete, no la primera.
    const abre = (href: string) => {
      const q = new URL(href, 'http://x').searchParams;
      return pausaAQuitar(mis.paquetes, q.get('quitar') ?? undefined, q.get('paquete') ?? undefined)?.requestId;
    };
    expect(abre(`/mis-clases?quitar=pausa&paquete=${a}`)).toBe(pa);
    expect(abre(`/mis-clases?quitar=pausa&paquete=${b}`)).toBe(pb);
    // Desde Elegir lugar, un día que tapan las dos: abre la que termina primero (la de `a`), la misma de su frase.
    const credito = (await loadClase(db, await clase('2026-11-27', '19:00'), sofia, EL25))?.credit;
    expect(credito).toMatchObject({ kind: 'sin', reason: 'pausa', accion: { label: 'Quitar la pausa', href: `/mis-clases?quitar=pausa&paquete=${a}` } });
  });

  it('con otro más en fila: espera al que se le dio al último (el de 12), no al que vence primero', async () => {
    const { a, b } = await dosQueCorren();
    const c = await dar('3', EL25);
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-26', followsId: b });
    const v = await pantallas(EL25);
    expect(v.tarjetas.map((t) => t.id)).toEqual([a, b]);
    expect(v.tarjeta).toMatchObject({ big: 18, sub: 'en 3 paquetes' });
    expect(v.cuenta).toMatchObject({ big: 18 });
  });

  // FALLABA (arreglado el 2026-12-05): «Después: Paquete 3 clases · Empieza cuando se acabe este.» sale en la tarjeta del primer paquete, pero el de
  // la fila espera al segundo (`followsId`): empieza cuando se acabe aquel. `paquetesVista` cuelga toda la fila de la
  // primera tarjeta (`i === 0`).
  it('con otro más en fila: «Después: … Empieza cuando se acabe este.» va en la tarjeta del paquete al que espera', async () => {
    await dosQueCorren();
    await dar('3', EL25);
    const { tarjetas } = await pantallas(EL25);
    expect(tarjetas.map((t) => t.despues.map((d) => d.titulo))).toEqual([[], ['Después: Paquete 3 clases']]);
  });

  // DECIDIDO (2026-12-05): con dos que corren y otro en fila, el boleto de Paquetes también lleva «Después: …», con el
  // mismo texto y orden que Mis clases (el que sigue según `followsId`, sin los ya gastados); el menú suma las tres.
  it('con otro más en fila: el boleto con varios también dice «Después: Paquete 3 clases», como Mis clases', async () => {
    await dosQueCorren();
    await dar('3', EL25);
    const v = await pantallas(EL25);
    expect(v.boleto).toMatchObject({ big: 15, sub: 'en 2 paquetes', despues: 'Después: Paquete 3 clases' });
    expect(v.tarjetas.flatMap((t) => t.despues.map((d) => d.titulo))).toEqual([v.boleto.despues]);
    expect(v.tarjeta).toMatchObject({ big: 18, sub: 'en 3 paquetes' });
  });
  // DECIDIDO (2026-12-05): con todos los que corren en pausa hoy, el boleto y el menú dicen la pausa como con un solo
  // paquete: el número apagado, el copo y «Sigue el…» (el día más próximo en que vuelve a poder usar uno).
  it('los dos en pausa hoy: el boleto y el menú dicen la pausa, con «Sigue el…» del que vuelve primero', async () => {
    const { a, b } = await dosQueCorren();
    await pausar(a, '2026-11-25', '2026-11-28', EL25);
    await pausar(b, '2026-11-25', '2026-11-30', EL25);
    const v = await pantallas(EL25);
    expect(v.boleto).toMatchObject({ big: 15, titulo: 'clases, en pausa', sub: 'en 2 paquetes', apagado: true, estado: null });
    expect(v.boleto.renglones.map((r) => [r.titulo, r.copo, r.sub])).toEqual([
      ['3 de 3 clases', 'En pausa', 'sigue el 29 nov'],
      ['12 de 12 clases', 'En pausa', 'sigue el 1 dic'],
    ]);
    expect(v.tarjeta).toEqual({ big: 15, title: 'clases, en pausa', sub: 'Sigue el 29 nov', acento: null, copo: true, apagado: true });
    // Y de verdad: hoy no reserva; el 29, sí.
    expect((await loadClase(db, await clase('2026-11-25', '19:00'), sofia, EL25))?.credit).toMatchObject({ kind: 'sin', reason: 'pausa' });
    expect((await reservar('2026-11-29', EL25)).packageId).toBe(a);
    // Si solo uno sigue en pausa (la del otro terminó), el número ya no se apaga, pero su renglón lo sigue diciendo (D-63).
    const sinPausa = await pantallas(at('2026-11-29', '10:00'));
    expect(sinPausa.boleto).toMatchObject({ titulo: 'clases te quedan', apagado: false, estado: null });
    expect(sinPausa.boleto.renglones.map((r) => r.sub).sort()).toEqual(['sigue el 1 dic', expect.stringMatching(/^vencen el /)]);
  });
});

describe('cancelar', () => {
  it('el límite exacto: a las 6 horas justas todavía es a tiempo y la clase regresa; un milisegundo después ya no cancela sin volver a preguntar', async () => {
    const a = await dar('12');
    const x = await reservar('2026-11-24', NOW, '18:00');
    const y = await reservar('2026-11-25', NOW, '18:00');
    expect(await paquete(a)).toMatchObject({ saldo: 10 });

    const justo = at('2026-11-24', '12:00');
    let mis = await loadMisClases(db, sofia, justo);
    expect(mis.proximas[0]).toMatchObject({ bookingId: x.bookingId, puede: { cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' }, cambiaHasta: justo });
    expect(claseEstado(mis.proximas[0], mis.reglas.cancelarHoras)).toBeNull();
    expect(cancelarVista(mis.proximas[0], 'a_tiempo', false, true, 6, '2026-11-24')).toMatchObject({ eyebrow: 'Estás a tiempo', renglon: 'La clase regresa a tu paquete.', tierra: false });
    expect(await cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected: 'a_tiempo' }, justo)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(a)).toMatchObject({ saldo: 11 });

    // La otra: abre la ventana a las 6 horas justas y confirma un milisegundo después.
    const justoY = at('2026-11-25', '12:00');
    mis = await loadMisClases(db, sofia, justoY);
    const c = mis.proximas[0];
    expect(c).toMatchObject({ bookingId: y.bookingId, puede: { cancelar: 'a_tiempo' } });
    const tarde = new Date(justoY.getTime() + 1);
    expect(await cancelarEnLaApp(db, sofia, { bookingId: y.bookingId, expected: 'a_tiempo' }, tarde)).toEqual({ kind: 'ya_es_tarde' });
    expect(await estado(y.bookingId)).toBe('reservada');
    expect(await paquete(a)).toMatchObject({ saldo: 11 });
    // La ventana le vuelve a preguntar con lo de tarde, y Mis clases ya la marca.
    expect(cancelarVista(c, 'tarde', true, true, 6, '2026-11-25')).toMatchObject({ eyebrow: null, title: '¿Segura que quieres cancelarla?', renglon: CANCEL_YA_TARDE, icono: 'reloj', tierra: true, primero: 'keep' });
    const ya = (await loadMisClases(db, sofia, tarde)).proximas[0];
    expect(ya.puede).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' });
    expect(claseEstado(ya, 6)).toEqual({ texto: 'Faltan menos de 6 horas', tierra: true });
    expect((await loadCambio(db, sofia, y.bookingId, tarde))?.cerrado).toBe('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.');
    expect(await cancelarEnLaApp(db, sofia, { bookingId: y.bookingId, expected: 'tarde' }, tarde)).toEqual({ kind: 'tarde' });
    expect(await estado(y.bookingId)).toBe('cancelada_tarde');
    expect(await paquete(a)).toMatchObject({ saldo: 11 });
    expect(cancelToast('tarde', c.date, '2026-11-25', c.ilimitado, true)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Esta clase sí se usó de tu paquete.');
    expect((await pantallas(tarde)).tarjetas[0].num).toBe(11);
  });

  it('la clase que ya empezó: un milisegundo antes todavía la cancela tarde; a su hora ya no, y la alumna ve «Esta clase ya empezó.»', async () => {
    const a = await dar('12');
    const x = await reservar('2026-11-24', NOW, '18:00');
    const y = await reservar('2026-11-25', NOW, '18:00');
    const empieza = at('2026-11-24', '18:00');
    const antes = new Date(empieza.getTime() - 1);
    expect((await loadMisClases(db, sofia, antes)).proximas[0].puede).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' });

    // Con la ventana abierta de antes, confirma cuando ya empezó.
    const mis = await loadMisClases(db, sofia, empieza);
    expect(mis.proximas[0]).toMatchObject({ bookingId: x.bookingId, puede: { cambiarLugar: false, cambiarClase: false, cancelar: null } });
    expect(claseEstado(mis.proximas[0], 6)).toEqual({ texto: 'Ya empezó', tierra: false });
    for (const expected of ['tarde', 'a_tiempo']) {
      const err = await mensaje(cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected }, empieza));
      expect(fallaDelServidor(err ?? undefined, CANCELAR_FALLA)).toBe('Esta clase ya empezó.');
    }
    expect(await estado(x.bookingId)).toBe('reservada');
    expect(await paquete(a)).toMatchObject({ saldo: 10 });
    // Sigue en Mis clases hasta que termina (50 minutos); después ya no.
    expect((await loadMisClases(db, sofia, at('2026-11-24', '18:49'))).proximas.map((c) => c.bookingId)).toEqual([x.bookingId, y.bookingId]);
    expect((await loadMisClases(db, sofia, at('2026-11-24', '18:50'))).proximas.map((c) => c.bookingId)).toEqual([y.bookingId]);

    // La de mañana, un milisegundo antes de empezar: se cancela tarde y no regresa.
    const casi = new Date(at('2026-11-25', '18:00').getTime() - 1);
    expect(await cancelarEnLaApp(db, sofia, { bookingId: y.bookingId, expected: 'tarde' }, casi)).toEqual({ kind: 'tarde' });
    expect(await paquete(a)).toMatchObject({ saldo: 10 });
  });

  it('con «cancelar hasta 0 horas antes»: es a tiempo hasta que empieza, nunca sale «Faltan menos de…» y la clase regresa', async () => {
    await reglas({ cancelarHoras: 0 });
    const a = await dar('12');
    const x = await reservar('2026-11-24', NOW, '18:00');
    const casi = new Date(at('2026-11-24', '18:00').getTime() - 1);
    const mis = await loadMisClases(db, sofia, casi);
    expect(mis.proximas[0].puede).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' });
    expect(claseEstado(mis.proximas[0], mis.reglas.cancelarHoras)).toBeNull();
    expect(notaCambia(mis.reglas.cancelarHoras)).toBe('Cambia o cancela sin costo hasta que empiece.');
    expect(await cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected: 'a_tiempo' }, casi)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(a)).toMatchObject({ saldo: 12 });
  });

  it('con «cancelar hasta 1 hora antes»: Mis clases y la ventana lo dicen en singular', async () => {
    await reglas({ cancelarHoras: 1 });
    await dar('12');
    await reservar('2026-11-24', NOW, '18:00');
    const tarde = at('2026-11-24', '17:30');
    const mis = await loadMisClases(db, sofia, tarde);
    expect(claseEstado(mis.proximas[0], mis.reglas.cancelarHoras)).toEqual({ texto: 'Faltan menos de 1 hora', tierra: true });
    expect(cancelarVista(mis.proximas[0], 'tarde', false, true, mis.reglas.cancelarHoras, '2026-11-24').renglon).toBe('Faltan menos de 1 hora: sí se usa de tu paquete.');
    expect(notaCambia(1)).toBe('Cambia o cancela sin costo hasta 1 hora antes.');
  });

  // FALLABA (texto; arreglado el 2026-12-05): si abre «Cambiar a otra clase» cuando ya es tarde, lee «Faltan menos de 1 horas para tu clase, así
  // que ya no se puede cambiar.». `loadCambio` (cambiar-clase.ts) arma la frase sin el singular que sí usan los demás.
  it('con «cancelar hasta 1 hora antes»: «Cambiar a otra clase» ya cerrada también lo dice en singular', async () => {
    await reglas({ cancelarHoras: 1 });
    await dar('12');
    const x = await reservar('2026-11-24', NOW, '18:00');
    const tarde = at('2026-11-24', '17:30');
    const cambio = await loadCambio(db, sofia, x.bookingId, tarde);
    expect(cambio?.cerrado).toBe('Faltan menos de 1 hora para tu clase, así que ya no se puede cambiar.');
    // El servidor lo dice igual, al cambiar y al cancelar «a tiempo» cuando ya es tarde (revisión, 2026-12-05).
    expect(await mensaje(cambiarClase(db, sofia, { bookingId: x.bookingId, toClassId: await clase('2026-11-25') }, tarde))).toBe(
      'Faltan menos de 1 hora para tu clase, así que ya no se puede cambiar.',
    );
    expect(await mensaje(cancelar(x.bookingId, tarde, 'a_tiempo'))).toBe('Ya faltan menos de 1 hora para tu clase, así que si la cancelas sí se usa de tu paquete.');
  });

  /** La ventana de cancelar tarde su clase de hoy con el Ilimitado, y lo que pasa después con otra clase de ese día. */
  async function tardeConIlimitado() {
    const i = await dar('ilimitado');
    const x = await reservar('2026-11-24');
    const tarde = at('2026-11-24', '03:00');
    const mis = await loadMisClases(db, sofia, tarde);
    const c = mis.proximas[0];
    expect(c).toMatchObject({ bookingId: x.bookingId, ilimitado: true, puede: { cancelar: 'tarde' } });
    const ventana = cancelarVista(c, 'tarde', false, mis.reglas.ilimitadoTardeGastaDia, mis.reglas.cancelarHoras, '2026-11-24');
    expect(await cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected: 'tarde' }, tarde)).toEqual({ kind: 'tarde' });
    const aviso = cancelToast('tarde', c.date, '2026-11-24', c.ilimitado, mis.reglas.ilimitadoTardeGastaDia);
    const otra = await loadClase(db, await clase('2026-11-24', '19:00'), sofia, tarde);
    return { i, ventana, aviso, otra: otra?.credit, tarde };
  }

  it('tarde con Ilimitado y el ajuste encendido: la ventana dice que cuenta como su clase de hoy, y de verdad ya no reserva otra ese día', async () => {
    const { ventana, aviso, otra, tarde } = await tardeConIlimitado();
    expect(ventana).toMatchObject({ renglon: 'Faltan menos de 6 horas: cuenta como tu clase de hoy.', icono: 'reloj', tierra: true });
    expect(aviso).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Cuenta como tu clase de hoy.');
    expect(otra).toMatchObject({ kind: 'sin', reason: 'ilimitado_dia' });
    // Mañana sí.
    expect((await loadClase(db, await clase('2026-11-25', '19:00'), sofia, tarde))?.credit).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
  });

  it('tarde con Ilimitado y el ajuste apagado: la ventana dice que puede reservar otra para hoy, y de verdad puede', async () => {
    await reglas({ ilimitadoTardeGastaDia: false });
    const { i, ventana, aviso, otra, tarde } = await tardeConIlimitado();
    expect(ventana).toMatchObject({ renglon: 'Puedes reservar otra clase para hoy.', icono: 'cal', tierra: false });
    expect(aviso).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Puedes reservar otra para hoy.');
    expect(otra).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
    expect((await reservar('2026-11-24', tarde, '19:00')).packageId).toBe(i);
  });

  it('tarde con Ilimitado y un paquete de clases en fila: el día se gasta, el de la fila no la rescata y las tarjetas no cambian', async () => {
    const i = await dar('ilimitado');
    const b = await dar('12');
    const x = await reservar('2026-11-24');
    const tarde = at('2026-11-24', '03:00');
    const antes = await pantallas(tarde);
    expect(await cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected: 'tarde' }, tarde)).toEqual({ kind: 'tarde' });
    expect((await loadClase(db, await clase('2026-11-24', '19:00'), sofia, tarde))?.credit).toMatchObject({ kind: 'sin', reason: 'ilimitado_dia' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', saldo: 12, followsId: i });
    const v = await pantallas(tarde);
    expect(v.boleto).toMatchObject({ big: null, titulo: 'Paquete ilimitado', sub: 'vence 23 dic', despues: 'Después: Paquete 12 clases' });
    expect(v.tarjeta).toEqual(antes.tarjeta);
    expect(v.tarjeta).toMatchObject({ big: '∞', title: 'Paquete ilimitado', sub: 'y 1 paquete más' });
    expect(v.cuenta).toEqual({ big: '∞', title: 'Ilimitado', sub: 'vence 23 dic' });
  });

  it('la clase regresa a un paquete en pausa: el saldo sube, la tarjeta sigue «En pausa» y puede volver a reservarla para después de la pausa', async () => {
    const a = await dar('12');
    await pausar(a, '2026-12-01', '2026-12-05');
    const r = await reservar('2026-12-07', at('2026-11-30', '10:00'));
    expect(await paquete(a)).toMatchObject({ saldo: 11, expiresOn: '2026-12-28' });
    const el2 = at('2026-12-02', '10:00');
    const mis = await loadMisClases(db, sofia, el2);
    expect(cancelarVista(mis.proximas[0], 'a_tiempo', false, true, 6, '2026-12-02').renglon).toBe('La clase regresa a tu paquete.');
    expect(await cancelarEnLaApp(db, sofia, { bookingId: r.bookingId, expected: 'a_tiempo' }, el2)).toEqual({ kind: 'a_tiempo' });
    const v = await pantallas(el2);
    expect(v.tarjetas[0]).toMatchObject({ num: 12, fecha: 'En pausa' });
    expect(v.boleto).toMatchObject({ big: 12, titulo: 'clases, en pausa', apagado: true });
    expect(v.mis.proximas).toEqual([]);
    expect((await reservar('2026-12-07', el2, '08:00')).packageId).toBe(a);
  });

  // DECIDIDO (2026-12-05): en pausa y sin clases reservadas, Mis clases ofrece «Ver el horario» y dice desde cuándo puede
  // reservar (ya puede reservar los días de después de la pausa, el caso de arriba).
  it('en pausa y sin clases: «Puedes reservar desde el domingo 6.» con «Ver el horario», y ese día sí reserva', async () => {
    const a = await dar('12');
    await pausar(a, '2026-12-01', '2026-12-05');
    const el2 = at('2026-12-02', '10:00');
    const v = await pantallas(el2);
    expect(v.mis.proximas).toEqual([]);
    // «Ver el horario» abre en ese día: ya está entre los días abiertos (revisión del 2026-12-05, M1).
    expect(vacio(v.mis, v.today)).toEqual({ texto: 'No tienes clases reservadas. Puedes reservar desde el domingo 6.', icono: 'cal', accion: { label: 'Ver el horario', href: '/?dia=2026-12-06' } });
    // La misma fecha que el boleto y el menú («Sigue el 6 dic»).
    expect(v.tarjeta).toMatchObject({ sub: 'Sigue el 6 dic' });
    expect((await loadClase(db, await clase('2026-12-05'), sofia, el2))?.credit).toMatchObject({ kind: 'sin', reason: 'pausa' });
    expect((await reservar('2026-12-06', el2)).packageId).toBe(a);
  });

  // Revisión del 2026-12-05 (M2): en pausa y con otro paquete de fecha de inicio por venir (sin fila) que empieza antes de
  // que termine la pausa, Mis clases dice la misma fecha que el menú: el día en que empieza ese. El boleto dice, en cada renglón, lo del suyo (D-63).
  it('en pausa hasta el 15 y otro paquete que empieza el 10: Mis clases y el menú dicen el 10, el boleto lo de cada uno, y ese día reserva', async () => {
    const a = await dar('12');
    await pausar(a, '2026-12-01', '2026-12-15');
    const b = await dar('3', NOW, '2026-12-10');
    const el2 = at('2026-12-02', '10:00');
    const v = await pantallas(el2);
    expect(v.mis.proximas).toEqual([]);
    // El 10 cae fuera de los días abiertos (el 2 + 7): solo el texto, sin «Ver el horario» ni «Reservar otra clase»
    // (decidido por el usuario el 2026-12-05, I2 opción a).
    expect(vacio(v.mis, v.today)).toEqual({ texto: 'No tienes clases reservadas. Puedes reservar desde el jueves 10.', icono: 'cal', accion: null });
    expect(reservaFuera(v.mis, v.today)).toBe(true);
    expect(v.boleto).toMatchObject({ apagado: true, estado: null });
    expect(v.boleto.renglones.map((r) => [r.titulo, r.copo, r.sub])).toEqual([
      ['12 de 12 clases', 'En pausa', 'sigue el 16 dic'],
      ['3 de 3 clases', null, 'empieza el 10 dic'],
    ]);
    expect(v.tarjeta).toMatchObject({ sub: 'Sigue el 10 dic' });
    const el5 = at('2026-12-05', '10:00');
    expect(vacio((await pantallas(el5)).mis, '2026-12-05').accion).toEqual({ label: 'Ver el horario', href: '/?dia=2026-12-10' });
    expect((await reservar('2026-12-10', el5)).packageId).toBe(b);
  });

  it('cancela a tiempo su clase del día que vence el paquete: regresa, y Mis clases y el boleto dicen que vence hoy', async () => {
    const a = await dar('12');
    const x = await reservar('2026-12-23', at('2026-12-20', '10:00'), '19:00');
    const el23 = at('2026-12-23', '10:00');
    expect(await cancelarEnLaApp(db, sofia, { bookingId: x.bookingId, expected: 'a_tiempo' }, el23)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(a)).toMatchObject({ saldo: 12, expiresOn: '2026-12-23' });
    const v = await pantallas(el23);
    expect(v.tarjetas[0]).toMatchObject({ num: 12, de: 'de 12', fecha: 'Vence el miércoles 23', urge: 'Vence hoy', verPaquetes: true });
    expect(v.boleto).toMatchObject({ big: 12, sub: 'de 12 · ', acento: 'vence hoy' });
    // Y a las 12:05 AM ya venció con sus 12.
    const v24 = await pantallas(at('2026-12-24', '00:05'));
    expect(vacio(v24.mis, v24.today).texto).toBe('Tu paquete venció el 23 de diciembre.');
    expect(v24.boleto).toMatchObject({ big: 0, sub: 'Se terminó' });
  });
});

describe('la fila en las tarjetas', () => {
  /** El número del menú, el de Tu cuenta y la suma de sus paquetes de clases vigentes son siempre el mismo. */
  async function cuadra(now: Date) {
    const v = await pantallas(now);
    const suma = v.mis.paquetes.filter((p) => p.classes !== null).reduce((n, p) => n + p.quedan, 0);
    expect([v.tarjeta.big, v.cuenta.big], studioDate(now)).toEqual([suma, suma]);
    return v;
  }

  it('la suma de la tarjeta del menú es la de Tu cuenta en cada paso: reservar con el de la fila, cambiar al de la fila, cancelar, la pausa que mueve la fila y el día que empieza', async () => {
    const a = await dar('3');
    const b = await dar('12');
    let v = await cuadra(NOW);
    expect(v.boleto).toMatchObject({ big: 3, sub: 'de 3 · vence 23 dic', despues: 'Después: Paquete 12 clases' });
    expect(v.tarjeta).toMatchObject({ big: 15, title: 'clases te quedan', sub: 'en 2 paquetes' });
    expect(v.cuenta).toEqual({ big: 15, title: 'clases te quedan', sub: 'vence 23 dic' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.despues])).toEqual([[a, 3, [{ titulo: 'Después: Paquete 12 clases', detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' }]]]);

    // La pausa del primero mueve la fila; las tarjetas siguen sumando lo mismo.
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    v = await cuadra(NOW);
    expect(v.boleto).toMatchObject({ big: 3, estado: { texto: 'Pausa aceptada' }, despues: 'Después: Paquete 12 clases' });
    v = await cuadra(at('2026-12-02', '10:00'));
    expect(v.tarjeta).toMatchObject({ big: 15, title: 'clases, en pausa', sub: 'Sigue el 6 dic', copo: true, apagado: true });
    expect(v.tarjetas[0]).toMatchObject({ num: 3, fecha: 'En pausa' });
    expect(v.tarjetas[0].despues).toHaveLength(1);
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p }, at('2026-12-03', '10:00'));
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-25' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-26', expiresOn: '2027-01-25' });

    // Una clase para después del vencimiento del primero sale del de la fila.
    const el22 = at('2026-12-22', '10:00');
    const x = await reservar('2026-12-24', el22);
    const y = await reservar('2026-12-27', el22);
    expect([x.packageId, y.packageId]).toEqual([a, b]);
    v = await cuadra(el22);
    expect(v.tarjeta).toMatchObject({ big: 13, sub: 'en 2 paquetes' });
    expect(v.boleto).toMatchObject({ big: 2 });

    // Cambia la del primero a un día del de la fila: «Se toma de tu siguiente paquete.» y la suma no cambia.
    const cambio = await loadCambio(db, sofia, x.bookingId, el22);
    expect(cambio?.fechas).toContain('2026-12-28');
    const hecho = await cambiarClase(db, sofia, { bookingId: x.bookingId, toClassId: await clase('2026-12-28') }, el22);
    expect(hecho).toMatchObject({ kind: 'hecho', paquete: 'siguiente', date: '2026-12-28' });
    if (hecho.kind !== 'hecho') throw new Error('no se cambió');
    expect(cambioToast({ date: hecho.date, time: hecho.time, reformer: hecho.reformerNumber }, '2026-12-22', hecho.paquete)).toBe(
      `Listo: tu clase ahora es el lunes 28 a las 7:00 AM, lugar ${hecho.reformerNumber}. Se toma de tu siguiente paquete.`,
    );
    expect(await paquete(a)).toMatchObject({ saldo: 3 });
    expect(await paquete(b)).toMatchObject({ saldo: 10, startsOn: '2026-12-26' });
    v = await cuadra(el22);
    expect(v.tarjeta).toMatchObject({ big: 13 });
    expect(v.boleto).toMatchObject({ big: 3 });

    // La cancela: regresa al de la fila, que sigue esperando.
    expect(await cancelarEnLaApp(db, sofia, { bookingId: hecho.bookingId, expected: 'a_tiempo' }, el22)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(b)).toMatchObject({ saldo: 11, startsOn: '2026-12-26' });
    v = await cuadra(el22);
    expect(v.tarjeta).toMatchObject({ big: 14 });

    // El día que empieza el de la fila (el primero venció ayer con sus 3): ya es el que usa, sin «Después».
    v = await cuadra(at('2026-12-26', '06:00'));
    expect(v.boleto).toMatchObject({ big: 11, titulo: 'clases te quedan', sub: 'de 12 · vence 25 ene', despues: null });
    expect(v.tarjeta).toMatchObject({ big: 11, sub: 'de 12 · vence 25 ene' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.despues.length])).toEqual([[b, 11, 0]]);
  });

  it('el Ilimitado detrás de uno de clases: mientras espera no es «Ilimitado» en ningún lado; al acabarse las clases empieza hoy y lo es en todos', async () => {
    const a = await dar('3');
    const i = await dar('ilimitado');
    let v = await pantallas(NOW);
    expect(v.boleto).toMatchObject({ big: 3, titulo: 'clases te quedan', despues: 'Después: Ilimitado' });
    expect(v.tarjeta).toMatchObject({ big: 3, title: 'clases te quedan', sub: 'en 2 paquetes' });
    expect(v.cuenta).toEqual({ big: 3, title: 'clases te quedan', sub: 'de 3 · vence 23 dic' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.despues.map((d) => d.titulo)])).toEqual([[a, 3, ['Después: Ilimitado']]]);
    // Una segunda clase el mismo día no sale del Ilimitado que espera.
    await reservar('2026-11-24');
    await reservar('2026-11-24', NOW, '08:00');
    expect(await paquete(a)).toMatchObject({ saldo: 1 });
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-12-24' });

    await reservar('2026-11-25');
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    v = await pantallas(NOW);
    expect(v.boleto).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'vence 23 dic', despues: null });
    expect(v.tarjeta).toMatchObject({ big: '∞', title: 'Paquete ilimitado', sub: 'vence 23 dic' });
    expect(v.cuenta).toEqual({ big: '∞', title: 'Ilimitado', sub: 'vence 23 dic' });
    expect(v.tarjetas.map((t) => [t.id, t.num, t.a, t.despues.length])).toEqual([
      [i, null, 'una clase por día', 0],
      [a, 0, 'clases te quedan', 0],
    ]);
  });

  /** El de 12 en uso; el de 3 en fila con sus tres clases ya reservadas (saldo 0); y otro de 8 detrás de ese. */
  async function filaConUnoGastado() {
    await db.insert(packageType).values({ key: '8', name: '8 clases', priceCents: 150000, classes: 8, validityDays: 30, sortOrder: 9 });
    const a = await dar('12');
    const b = await dar('3');
    const el20 = at('2026-12-20', '10:00');
    for (const d of ['2026-12-24', '2026-12-25', '2026-12-26']) expect((await reservar(d, el20)).packageId).toBe(b);
    const c = await dar('8', el20);
    return { a, b, c, el20 };
  }

  it('tres en fila y el de en medio ya reservó todas sus clases: el último empieza el mismo día que él, y el boleto y el menú solo cuentan lo que queda', async () => {
    const { a, b, c, el20 } = await filaConUnoGastado();
    expect(await paquete(b)).toMatchObject({ saldo: 0, startsOn: '2026-12-24', followsId: a });
    expect(await paquete(c)).toMatchObject({ saldo: 8, startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: b });
    const v = await pantallas(el20);
    expect(v.boleto).toMatchObject({ big: 12, despues: 'Después: Paquete 8 clases' });
    expect(v.tarjeta).toMatchObject({ big: 20, sub: 'en 2 paquetes' });
    expect(v.cuenta).toMatchObject({ big: 20 });
    expect(v.tarjetas.map((t) => t.id)).toEqual([a]);
  });

  // FALLABA (arreglado el 2026-12-05): Mis clases dice «Después: Paquete 8 clases» y luego «Después: Paquete 3 clases», al revés de la fila y con
  // uno al que ya no le queda ninguna clase; el boleto de Paquetes solo dice «Después: Paquete 8 clases».
  // `paquetesVista` toma la fila en el orden de `paquetesVigentes` (primero los que tienen clases) y no quita los gastados.
  it('tres en fila y el de en medio ya reservó todas sus clases: Mis clases dice lo mismo que el boleto, solo el que todavía tiene clases', async () => {
    const { el20 } = await filaConUnoGastado();
    const v = await pantallas(el20);
    expect(v.tarjetas[0].despues.map((d) => d.titulo)).toEqual(['Después: Paquete 8 clases']);
  });

  // DECIDIDO (2026-12-05): con otro en fila, el boleto de Paquetes tampoco dice «vence en N días» en tierra (sus clases
  // siguen con el otro, regla 1): dice la fecha, como Mis clases; el menú y Tu cuenta tampoco lo dicen.
  it('a 3 días de vencer y con otro en fila: ni el boleto, ni el menú, ni Tu cuenta, ni Mis clases dicen «vence en…»', async () => {
    const a = await dar('12');
    await dar('3');
    const v = await pantallas(at('2026-12-20', '10:00'));
    expect(v.boleto).toMatchObject({ big: 12, sub: 'de 12 · vence 23 dic', acento: null, despues: 'Después: Paquete 3 clases' });
    expect(v.tarjeta).toMatchObject({ big: 15, sub: 'en 2 paquetes', acento: null });
    expect(v.cuenta).toEqual({ big: 15, title: 'clases te quedan', sub: 'vence 23 dic' });
    expect(v.tarjetas[0]).toMatchObject({ id: a, de: 'de 12', fecha: 'Vence el 23 dic', urge: null });
  });
});

describe('dudas que no son de una pantalla', () => {
  // DUDA: pide la pausa el día que vence (o el equipo contesta tarde) y el paquete vence con la solicitud en revisión.
  // Ya no la ve en ningún lado (Mis clases dice «Tu paquete venció…»), no la puede retirar y el equipo ya no la puede
  // aceptar («Ese paquete ya venció.»), aunque la pidió a tiempo. Va a la sección 11 de la spec.
  it.todo('DUDA: ¿qué pasa con una solicitud de pausa que sigue en revisión cuando el paquete vence?');
  // DECIDIDO (2026-12-05): un paquete con fecha de inicio que aún no empieza no se congela, como dice Congelar. El
  // servidor lo niega al pedirla (con el texto de Congelar) y al aceptarla el equipo (por si quedó una de antes).
  it('un paquete con fecha de inicio que aún no empieza no se congela: ni al pedirla ni al aceptarla; el día que empieza, el equipo ya la acepta', async () => {
    const a = await dar('12', NOW, '2026-11-26');
    const NO = 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.';
    expect(await mensaje(pedir(a, '2026-11-26', '2026-11-28'))).toBe(NO);
    expect(await mensaje(pedir(a, '2026-11-30', '2026-12-02'))).toBe(NO);
    expect(await db.select().from(freezeRequest)).toEqual([]);
    // Congelar dice lo mismo.
    const { congelar } = await pantallas(NOW);
    expect(congelar[0]).toMatchObject({ id: a, problema: NO });
    expect(estadoCongelar(congelar[0], studioDate(NOW))).toBe('fila');
    // Una solicitud que quedó de antes: el panel ya avisa que no se puede, y aceptarla no cambia nada.
    const [vieja] = await db.insert(freezeRequest).values({ packageId: a, studentId: sofia, fromDate: '2026-11-30', toDate: '2026-12-02', reason: 'viaje', createdAt: NOW }).returning({ id: freezeRequest.id });
    expect((await listFreezeRequests(db, NOW)).map((r) => r.noSePuede)).toEqual(['Ese paquete todavía no empieza.']);
    expect(await mensaje(resolver(vieja.id, true))).toBe('Ese paquete todavía no empieza.');
    expect(await paquete(a)).toMatchObject({ startsOn: '2026-11-26', expiresOn: '2026-12-26' });
    // El día que empieza ya se acepta.
    expect(await resolver(vieja.id, true, EL26)).toEqual({ status: 'aceptada', regresaron: 0 });
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-29' });
  });
});

import { describe, expect, it } from 'vitest';
import { NO_EMPIEZA, acceptProblem, apartadosPorPaquete, bookingWindow, canOffer, cancelKind, coversDate, esperaEnFila, freezeProblem, fueraDelPaquete, liftPreview, milestonesReached, modoEspera, pickPackage, pickPackageAfterHolds, suggestReformer, topeFila, unlimitedUsed, type PackageView } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';

const pkg = (over: Partial<PackageView> = {}): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 29, ...over });

describe('qué paquete se usa (reglas 1 y 2)', () => {
  it('cubre la fecha entre su inicio y su vencimiento, los dos incluidos', () => {
    expect(coversDate(pkg(), '2026-11-01')).toBe(true);
    expect(coversDate(pkg(), '2026-11-30')).toBe(true);
    expect(coversDate(pkg(), '2026-10-31')).toBe(false);
    expect(coversDate(pkg(), '2026-12-01')).toBe(false);
  });

  it('no cubre los días de una pausa aceptada', () => {
    const p = pkg({ pauses: [{ from: '2026-11-10', to: '2026-11-12' }] });
    expect(coversDate(p, '2026-11-09')).toBe(true);
    expect(coversDate(p, '2026-11-10')).toBe(false);
    expect(coversDate(p, '2026-11-12')).toBe(false);
    expect(coversDate(p, '2026-11-13')).toBe(true);
  });

  it('con dos paquetes vigentes usa el que vence primero', () => {
    const a = pkg({ id: 'a', expiresOn: '2026-12-15' });
    const b = pkg({ id: 'b', expiresOn: '2026-11-30' });
    expect(pickPackage([a, b], '2026-11-20', {}, R)?.id).toBe('b');
  });

  // Decidido por el usuario el 2026-12-05: si vencen el mismo día, primero el más viejo; el id, solo al final.
  describe('si vencen el mismo día: el Ilimitado, luego el más viejo', () => {
    const V = '2026-11-30';
    it('el que espera en fila va después del que sigue, sea cual sea su id, también más atrás en la fila', () => {
      const z = pkg({ id: 'z', expiresOn: V });
      const a = pkg({ id: 'a', expiresOn: V, followsId: 'z' });
      expect(pickPackage([a, z], '2026-11-20', {}, R)?.id).toBe('z');
      expect(pickPackage([z, a], '2026-11-20', {}, R)?.id).toBe('z');
      // z ← m ← a: a va detrás de z aunque m (el de en medio) ya no sirva.
      const m = pkg({ id: 'm', expiresOn: V, followsId: 'z', balance: 0 });
      const a2 = pkg({ id: 'a', expiresOn: V, followsId: 'm' });
      expect(pickPackage([a2, m, z], '2026-11-20', {}, R)?.id).toBe('z');
    });

    it('sin fila entre ellos, el que empezó antes; si empezaron el mismo día, el que se dio antes; el id al final', () => {
      expect(pickPackage([pkg({ id: 'a', expiresOn: V, startsOn: '2026-11-05' }), pkg({ id: 'z', expiresOn: V, startsOn: '2026-11-01' })], '2026-11-20', {}, R)?.id).toBe('z');
      expect(pickPackage([pkg({ id: 'a', expiresOn: V, grantedAt: 2000 }), pkg({ id: 'z', expiresOn: V, grantedAt: 1000 })], '2026-11-20', {}, R)?.id).toBe('z');
      expect(pickPackage([pkg({ id: 'z', expiresOn: V }), pkg({ id: 'a', expiresOn: V })], '2026-11-20', {}, R)?.id).toBe('a');
    });

    it('el Ilimitado sigue primero, aunque sea el más nuevo: no gasta clases y la del otro le queda para ese mismo día', () => {
      const viejo = pkg({ id: 'a', expiresOn: V });
      const ili = pkg({ id: 'z', classes: null, balance: 0, expiresOn: V, followsId: 'a' });
      expect(pickPackage([viejo, ili], '2026-11-20', {}, R)?.id).toBe('z');
      // Con su clase del día ya usada, el de clases.
      expect(pickPackage([viejo, ili], '2026-11-20', { z: 1 }, R)?.id).toBe('a');
    });
  });

  it('salta el que no tiene clases o no cubre la fecha', () => {
    const vacio = pkg({ id: 'a', balance: 0, expiresOn: '2026-11-25' });
    const bueno = pkg({ id: 'b', expiresOn: '2026-12-15' });
    expect(pickPackage([vacio, bueno], '2026-11-20', {}, R)?.id).toBe('b');
    expect(pickPackage([vacio], '2026-11-20', {}, R)).toBeNull();
    expect(pickPackage([bueno], '2026-12-16', {}, R)).toBeNull();
  });

  it('el Ilimitado da una clase por día', () => {
    const ili = pkg({ id: 'i', classes: null, balance: 0 });
    expect(pickPackage([ili], '2026-11-20', {}, R)?.id).toBe('i');
    expect(pickPackage([ili], '2026-11-20', { i: 1 }, R)).toBeNull();
    expect(pickPackage([ili], '2026-11-20', { i: 1 }, { ilimitadoPorDia: 2 })?.id).toBe('i');
  });

  it('si vencen el mismo día, primero el Ilimitado, que no gasta clases', () => {
    const ili = pkg({ id: 'z', classes: null, balance: 0 });
    const doce = pkg({ id: 'a' });
    expect(pickPackage([doce, ili], '2026-11-20', {}, R)?.id).toBe('z');
    expect(pickPackage([doce, ili], '2026-11-20', { z: 1 }, R)?.id).toBe('a');
  });

  it('el tope del Ilimitado es por alumna, aunque tenga dos que se cruzan', () => {
    const uno = pkg({ id: 'i1', classes: null, balance: 0 });
    const otro = pkg({ id: 'i2', classes: null, balance: 0, expiresOn: '2026-12-15' });
    expect(pickPackage([uno, otro], '2026-11-20', { i1: 1 }, R)).toBeNull();
    expect(pickPackage([uno, otro], '2026-11-20', { i1: 1 }, { ilimitadoPorDia: 2 })?.id).toBe('i1');
  });

  it('las clases del día con el Ilimitado suman todos sus Ilimitados y nada más', () => {
    const uno = pkg({ id: 'i1', classes: null });
    const otro = pkg({ id: 'i2', classes: null });
    const doce = pkg({ id: 'a' });
    expect(unlimitedUsed([uno, otro, doce], { i1: 1, i2: 1, a: 3 })).toBe(2);
    expect(unlimitedUsed([doce], { a: 3 })).toBe(0);
    expect(unlimitedUsed([uno], {})).toBe(0);
  });
});

describe('la fila como la ve la alumna (`esperaEnFila`, casos de Fable del 2d)', () => {
  const HOY = '2026-11-23';
  it('espera mientras el de adelante tenga clases, aunque haya en medio uno que ya reservó todas', () => {
    const a = pkg({ id: 'a', expiresOn: '2026-12-23' });
    const b = pkg({ id: 'b', balance: 0, startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: 'a' });
    const c = pkg({ id: 'c', balance: 8, startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: 'b' });
    expect([a, b, c].map((p) => esperaEnFila(p, [a, b, c], HOY))).toEqual([false, true, true]);
    // Un Ilimitado adelante, aunque su saldo sea 0, sigue contando.
    const i = pkg({ id: 'a', classes: null, balance: 0, expiresOn: '2026-12-23' });
    expect(esperaEnFila(c, [i, b, c], HOY)).toBe(true);
  });

  it('el caso raro: el de adelante empieza otro día y ya no tiene clases; el de atrás ya no espera a nada', () => {
    const p = pkg({ id: 'p', classes: 3, balance: 0, startsOn: '2026-11-26', expiresOn: '2026-12-26' });
    const q = pkg({ id: 'q', balance: 12, startsOn: '2026-11-26', expiresOn: '2026-12-26', followsId: 'p' });
    expect(esperaEnFila(q, [p, q], HOY)).toBe(false);
    // Si recupera una clase, vuelve a esperar.
    expect(esperaEnFila(q, [{ ...p, balance: 1 }, q], HOY)).toBe(true);
  });

  it('el que ya empezó o no espera a nadie no está en fila; uno que espera a un paquete que no está en la lista, sí', () => {
    expect(esperaEnFila(pkg({ followsId: 'x', startsOn: HOY }), [], HOY)).toBe(false);
    expect(esperaEnFila(pkg({ startsOn: '2026-12-01' }), [], HOY)).toBe(false);
    expect(esperaEnFila(pkg({ followsId: 'x', startsOn: '2026-12-01' }), [], HOY)).toBe(true);
  });
});

describe('cuándo se puede reservar (regla 3)', () => {
  const clase = studioInstant('2026-12-02', '07:00');
  // Sin días abiertos antes (con ellos: `tests/dias-abiertos.test.ts`).
  const NINGUNO: ReadonlySet<string> = new Set();
  it('se abre 7 días de calendario antes', () => {
    expect(bookingWindow(clase, studioInstant('2026-11-24', '23:59'), R, NINGUNO)).toBe('aun_no');
    expect(bookingWindow(clase, studioInstant('2026-11-25', '00:00'), R, NINGUNO)).toBe('abierta');
  });
  it('se cierra al empezar', () => {
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:59'), R, NINGUNO)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '07:00'), R, NINGUNO)).toBe('cerrada');
  });
  it('con minutos de cierre, se cierra antes', () => {
    const r = { ...R, cierraMinutos: 30 };
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:29'), r, NINGUNO)).toBe('abierta');
    expect(bookingWindow(clase, studioInstant('2026-12-02', '06:30'), r, NINGUNO)).toBe('cerrada');
  });
});

describe('cancelar (regla 4)', () => {
  const clase = studioInstant('2026-12-02', '18:00');
  it('justo a las 6 horas todavía es a tiempo', () => {
    expect(cancelKind(clase, studioInstant('2026-12-02', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(clase, studioInstant('2026-12-02', '12:01'), R)).toBe('tarde');
  });
  it('un minuto antes de empezar es tarde; al empezar ya no se cancela', () => {
    expect(cancelKind(clase, studioInstant('2026-12-02', '17:59'), R)).toBe('tarde');
    expect(cancelKind(clase, studioInstant('2026-12-02', '18:00'), R)).toBe('ya_empezo');
  });
});

describe('lista de espera (regla 7)', () => {
  const HOY = '2026-11-18';
  const clase = studioInstant('2026-12-02', '18:00');
  it('se ofrece mientras falten más de 60 minutos', () => {
    expect(canOffer(clase, studioInstant('2026-12-02', '16:59'), R)).toBe(true);
    expect(canOffer(clase, studioInstant('2026-12-02', '17:00'), R)).toBe(false);
  });

  describe('un lugar que ya se le ofreció cuenta como reservado', () => {
    const D = '2026-11-20';
    it('con una sola clase y una oferta en pie ya no le alcanza; con dos, sí', () => {
      expect(pickPackageAfterHolds([pkg({ balance: 1 })], D, {}, ['2026-11-19'], R, HOY)).toBeNull();
      expect(pickPackageAfterHolds([pkg({ balance: 2 })], D, {}, ['2026-11-19'], R, HOY)?.id).toBe('a');
      expect(pickPackageAfterHolds([pkg({ balance: 2 })], D, {}, ['2026-11-19', '2026-11-21'], R, HOY)).toBeNull();
    });

    it('a qué paquete se le cuenta cada oferta: el mismo reparto, en orden (el tope de quitar la pausa lo usa)', () => {
      const corto = pkg({ id: 'c', balance: 1, expiresOn: '2026-11-25' });
      const largo = pkg({ id: 'l', balance: 1, expiresOn: '2026-12-15' });
      expect(apartadosPorPaquete([corto, largo], {}, ['2026-11-19', '2026-11-21', '2026-11-22'], R, HOY)).toEqual([
        { date: '2026-11-19', packageId: 'c' },
        { date: '2026-11-21', packageId: 'l' },
        { date: '2026-11-22', packageId: null },
      ]);
      expect(apartadosPorPaquete([corto], {}, [], R, HOY)).toEqual([]);
    });

    it('con el Ilimitado: una oferta por día; la segunda del mismo día va al de clases', () => {
      const ili = pkg({ id: 'i', classes: null, balance: 0, expiresOn: '2026-11-25' });
      const doce = pkg({ id: 'd', balance: 3, expiresOn: '2026-12-15' });
      expect(apartadosPorPaquete([ili, doce], {}, ['2026-11-21', '2026-11-21', '2026-11-22'], R, HOY)).toEqual([
        { date: '2026-11-21', packageId: 'i' },
        { date: '2026-11-21', packageId: 'd' },
        { date: '2026-11-22', packageId: 'i' },
      ]);
      // Si ese día ya tiene su clase del Ilimitado, la oferta va al otro.
      expect(apartadosPorPaquete([ili, doce], { '2026-11-21': { i: 1 } }, ['2026-11-21'], R, HOY)).toEqual([{ date: '2026-11-21', packageId: 'd' }]);
    });

    it('sin ofertas es lo mismo que pickPackage', () => {
      expect(pickPackageAfterHolds([pkg({ balance: 1 })], D, {}, [], R, HOY)?.id).toBe('a');
    });

    it('el Ilimitado: una oferta ese mismo día le gasta el día; en otro día, no', () => {
      const ili = pkg({ id: 'i', classes: null, balance: 0 });
      expect(pickPackageAfterHolds([ili], D, {}, [D], R, HOY)).toBeNull();
      expect(pickPackageAfterHolds([ili], D, {}, ['2026-11-21'], R, HOY)?.id).toBe('i');
      expect(pickPackageAfterHolds([ili], D, {}, [D], { ilimitadoPorDia: 2 }, HOY)?.id).toBe('i');
      expect(pickPackageAfterHolds([ili], D, { [D]: { i: 1 } }, [D], { ilimitadoPorDia: 2 }, HOY)).toBeNull();
    });

    it('cada oferta usa el paquete que vence primero', () => {
      const corto = pkg({ id: 'c', balance: 1, expiresOn: '2026-11-25' });
      const largo = pkg({ id: 'l', balance: 1, expiresOn: '2026-12-15' });
      expect(pickPackageAfterHolds([corto, largo], D, {}, ['2026-11-19'], R, HOY)?.id).toBe('l');
      expect(pickPackageAfterHolds([corto, largo], D, {}, ['2026-11-19', '2026-11-21'], R, HOY)).toBeNull();
    });

    it('una oferta que no podría tomar no aparta nada, y no cambia lo que recibe', () => {
      const p = pkg({ balance: 1, startsOn: '2026-11-10' });
      const used = { [D]: {} };
      expect(pickPackageAfterHolds([p], D, used, ['2026-11-05'], R, HOY)?.id).toBe('a');
      expect(pickPackageAfterHolds([p], D, used, ['2026-11-19'], R, HOY)).toBeNull();
      expect(p.balance).toBe(1);
      expect(used).toEqual({ [D]: {} });
    });
  });
});

describe('por turnos o para todas (regla 7, 2e-espera)', () => {
  const clase = studioInstant('2026-12-02', '18:00');
  const R = { esperaDejaDeOfrecerMinutos: 60, esperaSinTurnos: false };
  it('por turnos mientras falten más de N minutos; después, para todas', () => {
    expect(modoEspera(clase, studioInstant('2026-12-02', '16:59'), R)).toBe('turnos');
    expect(modoEspera(clase, studioInstant('2026-12-02', '17:00'), R)).toBe('todas');
    expect(modoEspera(clase, studioInstant('2026-12-02', '15:30'), { ...R, esperaDejaDeOfrecerMinutos: 180 })).toBe('todas');
  });
  it('con «sin turnos», siempre para todas', () => {
    expect(modoEspera(clase, studioInstant('2026-11-30', '08:00'), { ...R, esperaSinTurnos: true })).toBe('todas');
  });
});

describe('reformer sugerido (regla 11)', () => {
  const todos = [1, 2, 3, 4, 5];
  it('la primera vez, el libre más cercano al centro', () => {
    expect(suggestReformer(todos, {}, todos)).toBe(3);
    expect(suggestReformer([1, 2, 4, 5], {}, todos)).toBe(2);
    expect(suggestReformer([1, 5], {}, todos)).toBe(1);
  });
  it('después, el que más ha usado; si está ocupado, el más cercano', () => {
    expect(suggestReformer(todos, { 4: 6, 2: 1 }, todos)).toBe(4);
    expect(suggestReformer([1, 2, 3, 5], { 4: 6 }, todos)).toBe(3);
    expect(suggestReformer([1, 2], { 4: 6 }, todos)).toBe(2);
  });
  it('sin lugares no sugiere nada', () => {
    expect(suggestReformer([], { 4: 6 }, todos)).toBeNull();
  });
});

describe('congelar (regla 8)', () => {
  const base = { pkg: pkg({ expiresOn: '2026-12-15' }), from: '2026-11-26', to: '2026-12-02', today: '2026-11-23', usedDays: 0, hasOpen: false, usada: false, enFila: false };
  it('acepta una pausa de 7 días dentro del paquete', () => {
    expect(freezeProblem(base, R)).toBeNull();
  });
  it('acepta exactamente los 15 días y no 16', () => {
    expect(freezeProblem({ ...base, to: '2026-12-10' }, R)).toBeNull();
    expect(freezeProblem({ ...base, to: '2026-12-11' }, R)).toBe('Puedes pausar hasta 15 días.');
  });
  it('cuenta los días ya usados', () => {
    expect(freezeProblem({ ...base, usedDays: 10 }, R)).toBe('Te quedan 5 días de pausa en este paquete.');
    expect(freezeProblem({ ...base, usedDays: 15 }, R)).toBe('Ya usaste tus 15 días de pausa.');
  });
  it('no con otra solicitud en revisión, ni con el paquete vencido', () => {
    expect(freezeProblem({ ...base, hasOpen: true }, R)).toBe('Ya tienes una solicitud en revisión.');
    expect(freezeProblem({ ...base, pkg: pkg({ expiresOn: '2026-11-22' }) }, R)).toBe('Tu paquete ya venció, así que no se puede pausar.');
  });
  it('un paquete que todavía no empieza no se congela, ni con la pausa desde el día que empieza (decidido el 2026-12-05)', () => {
    const p = pkg({ startsOn: '2026-12-01', expiresOn: '2026-12-31' });
    const NO = 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.';
    expect(freezeProblem({ ...base, pkg: p, from: '2026-11-30', to: '2026-12-05' }, R)).toBe(NO);
    expect(freezeProblem({ ...base, pkg: p, from: '2026-12-01', to: '2026-12-05' }, R)).toBe(NO);
    // El mismo texto que en fila; y el día que empieza ya se puede.
    expect(freezeProblem({ ...base, pkg: p, from: '2026-12-01', to: '2026-12-05', enFila: true }, R)).toBe(NO);
    expect(freezeProblem({ ...base, pkg: p, from: '2026-12-01', to: '2026-12-05', today: '2026-12-01' }, R)).toBeNull();
  });
  it('la pausa no puede empezar antes de que empiece el paquete', () => {
    const p = pkg({ startsOn: '2026-11-20', expiresOn: '2026-12-31' });
    expect(freezeProblem({ ...base, pkg: p, from: '2026-11-19', to: '2026-11-25', today: '2026-11-19' }, R)).toBe(NO_EMPIEZA);
    expect(freezeProblem({ ...base, pkg: p, from: '2026-11-19', to: '2026-11-25' }, R)).toBe('Tu pausa tiene que empezar cuando ya empezó tu paquete.');
  });
  it('puede empezar el día en que vence, no después', () => {
    expect(freezeProblem({ ...base, from: '2026-12-15', to: '2026-12-16' }, R)).toBeNull();
    expect(freezeProblem({ ...base, from: '2026-12-16', to: '2026-12-17' }, R)).toBe('La pausa tiene que empezar a más tardar el día que vence tu paquete.');
  });
  it('revisa las fechas', () => {
    expect(freezeProblem({ ...base, from: '2026-11-22' }, R)).toBe('Elige fechas de hoy en adelante.');
    expect(freezeProblem({ ...base, from: '2026-12-02', to: '2026-11-26' }, R)).toBe('Revisa las fechas: el último día va después del primero.');
  });
  it('no se cruza con otra pausa del mismo paquete', () => {
    const p = pkg({ expiresOn: '2026-12-15', pauses: [{ from: '2026-12-01', to: '2026-12-03' }] });
    expect(freezeProblem({ ...base, pkg: p, usedDays: 3 }, R)).toBe('Esas fechas se cruzan con otra pausa de este paquete.');
  });
  it('una pausa por paquete: con la suya ya usada no se pide otra (H1)', () => {
    expect(freezeProblem({ ...base, usada: true }, R)).toBe('Ya usaste la pausa de este paquete.');
    // Con una en revisión se dice eso primero (no puede haber las dos, pero el orden queda fijo).
    expect(freezeProblem({ ...base, usada: true, hasOpen: true }, R)).toBe('Ya tienes una solicitud en revisión.');
  });
});

describe('aceptar una pausa (regla 8): lo que revisa resolveFreeze y ve el panel', () => {
  // Vence el 23 de diciembre y ya tiene 10 días pausados (del 1 al 10).
  const p = pkg({ expiresOn: '2026-12-23', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] });
  it('se puede, o por qué no, con los mismos textos de resolveFreeze', () => {
    expect(acceptProblem(p, { from: '2026-12-15', to: '2026-12-18' }, '2026-11-30', R)).toBeNull();
    // `effectiveSpan` ya movió el primer día a hoy y quedó después del último.
    expect(acceptProblem(p, { from: '2026-12-02', to: '2026-11-30' }, '2026-12-02', R)).toBe('Esas fechas ya pasaron.');
    expect(acceptProblem(p, { from: '2026-12-24', to: '2026-12-30' }, '2026-12-24', R)).toBe('Ese paquete ya venció.');
    expect(acceptProblem(p, { from: '2026-12-15', to: '2026-12-20' }, '2026-11-30', R)).toBe('Con esta pausa pasaría de 15 días.');
    expect(acceptProblem(p, { from: '2026-12-09', to: '2026-12-12' }, '2026-11-30', R)).toBe('Esas fechas se cruzan con otra pausa de este paquete.');
  });
  it('un paquete que todavía no empieza no se congela (decidido el 2026-12-05)', () => {
    const q = pkg({ startsOn: '2026-12-01', expiresOn: '2026-12-31' });
    expect(acceptProblem(q, { from: '2026-12-01', to: '2026-12-05' }, '2026-11-30', R)).toBe('Ese paquete todavía no empieza.');
    expect(acceptProblem(q, { from: '2026-12-01', to: '2026-12-05' }, '2026-12-01', R)).toBeNull();
  });
  it('una pausa por paquete (H1): si el paquete ya usó la suya, no se acepta otra', () => {
    expect(acceptProblem({ ...p, usada: true }, { from: '2026-12-15', to: '2026-12-16' }, '2026-11-30', R)).toBe('Ese paquete ya usó su pausa.');
    expect(acceptProblem({ ...p, usada: false }, { from: '2026-12-15', to: '2026-12-16' }, '2026-11-30', R)).toBeNull();
  });
});

describe('metas (regla 12)', () => {
  it('da las metas que se cruzan al pasar de un número a otro', () => {
    expect(milestonesReached(0, 1, R.metas)).toEqual([1]);
    expect(milestonesReached(9, 10, R.metas)).toEqual([10]);
    expect(milestonesReached(10, 11, R.metas)).toEqual([]);
    expect(milestonesReached(8, 26, R.metas)).toEqual([10, 25]);
  });
});

describe('cambiar de clase: por qué una clase queda fuera (regla 5, cambiada el 2026-12-04, y H10)', () => {
  // `packages` ya llegan como quedan al soltar la vieja (`paquetesAlSoltar`): aquí solo importa qué fechas cubren y su saldo.
  const HOY = '2026-11-18';
  const doce = pkg({ id: 'p', startsOn: '2026-11-01', expiresOn: '2026-11-30', pauses: [{ from: '2026-11-20', to: '2026-11-22' }] });
  const ili = pkg({ id: 'i', classes: null, balance: 0 });

  it('si algún paquete sirve, null: ya no tiene que ser el mismo', () => {
    expect(fueraDelPaquete([doce], '2026-11-25', {}, R, HOY)).toBeNull();
    const siguiente = pkg({ id: 's', startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12 });
    expect(fueraDelPaquete([doce, siguiente], '2026-12-05', {}, R, HOY)).toBeNull();
    // Con saldo en cero no sirve: la clase que suelta ya se sumó antes (`paquetesAlSoltar`).
    expect(fueraDelPaquete([pkg({ id: 'p', balance: 0 })], '2026-11-25', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete. Elige otra fecha.');
  });

  it('con un solo paquete, cada motivo con su texto', () => {
    expect(fueraDelPaquete([doce], '2026-12-01', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
    expect(fueraDelPaquete([pkg({ startsOn: '2026-11-25' })], '2026-11-24', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: todavía no empieza ese día.');
    expect(fueraDelPaquete([doce], '2026-11-21', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: ese día está en pausa.');
    expect(fueraDelPaquete([], '2026-11-25', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete. Elige otra fecha.');
  });

  it('el Ilimitado con su tope del día ya usado (sin contar la que deja), con uno o con varios', () => {
    expect(fueraDelPaquete([ili], '2026-11-24', {}, R, HOY)).toBeNull();
    expect(fueraDelPaquete([ili], '2026-11-24', { i: 1 }, R, HOY)).toBe('Ese día ya tienes tu clase del Ilimitado.');
    expect(fueraDelPaquete([ili], '2026-11-24', { i: 2 }, { ...R, ilimitadoPorDia: 2 }, HOY)).toBe('Ese día ya tienes tus 2 clases del Ilimitado.');
    expect(fueraDelPaquete([ili, pkg({ id: 'p', balance: 0 })], '2026-11-24', { i: 1 }, R, HOY)).toBe('Ese día ya tienes tu clase del Ilimitado.');
  });

  it('con varios paquetes, «tus paquetes»', () => {
    const otro = pkg({ id: 'o', startsOn: '2026-11-01', expiresOn: '2026-12-10', balance: 0 });
    expect(fueraDelPaquete([doce, otro], '2026-12-15', {}, R, HOY)).toBe('Esa clase queda fuera de tus paquetes: vencen antes de ese día.');
    expect(fueraDelPaquete([doce, otro], '2026-12-05', {}, R, HOY)).toBe('Esa clase queda fuera de tus paquetes. Elige otra fecha.');
    // Uno vencido ya no cuenta como «tus paquetes».
    expect(fueraDelPaquete([doce, pkg({ id: 'v', expiresOn: '2026-11-10' })], '2026-12-01', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
  });

  // Duda 2 (decidido por el usuario el 2026-12-04): con otro en fila que todavía no empieza, lo que se lo impide es la pausa.
  it('con varios, si lo que se lo impide es la pausa de uno, la pausa', () => {
    const fila = pkg({ id: 'f', startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12, followsId: 'p' });
    expect(fueraDelPaquete([doce, fila], '2026-11-21', {}, R, HOY)).toBe('Esa clase queda fuera de tu paquete: ese día está en pausa.');
    expect(fueraDelPaquete([doce, pkg({ id: 'f', classes: null, balance: 0, startsOn: '2026-12-01', expiresOn: '2026-12-31' })], '2026-11-21', {}, R, HOY)).toBe(
      'Esa clase queda fuera de tu paquete: ese día está en pausa.',
    );
    // El pausado sin clases: la pausa no es lo que se lo impide.
    expect(fueraDelPaquete([pkg({ ...doce, balance: 0 }), fila], '2026-11-21', {}, R, HOY)).toBe('Esa clase queda fuera de tus paquetes. Elige otra fecha.');
  });
});

describe('quitar la pausa (regla 8, H1)', () => {
  // Vencía el 23 de diciembre; la pausa del 1 al 5 lo recorrió al 28.
  const p = { expiresOn: '2026-12-28' };
  const pausa = { from: '2026-12-01', to: '2026-12-05' };

  it('si todavía no empieza, se quita entera y regresan todos sus días', () => {
    expect(liftPreview(p, pausa, '2026-11-23')).toEqual({ newExpiry: '2026-12-23', dias: 5, entera: true });
  });

  it('si empieza hoy, también entera', () => {
    expect(liftPreview(p, pausa, '2026-12-01')).toEqual({ newExpiry: '2026-12-23', dias: 5, entera: true });
  });

  it('si ya empezó, termina ayer: regresan los días de hoy al último', () => {
    expect(liftPreview(p, pausa, '2026-12-03')).toEqual({ newExpiry: '2026-12-25', dias: 3, entera: false });
    expect(liftPreview(p, pausa, '2026-12-05')).toEqual({ newExpiry: '2026-12-27', dias: 1, entera: false });
  });

  it('si ya terminó, no regresa nada', () => {
    expect(liftPreview(p, pausa, '2026-12-06')).toEqual({ newExpiry: '2026-12-28', dias: 0, entera: false });
  });

  describe('el tope por los lugares apartados a la fila de detrás (topeFila)', () => {
    const HOY = '2026-12-09';
    // A, en pausa, vence el 16 de diciembre; B lo espera (17 dic al 16 ene) y C espera a B (17 ene al 16 feb).
    const A = pkg({ id: 'A', startsOn: '2026-11-11', expiresOn: '2026-12-16', balance: 5 });
    const B = pkg({ id: 'B', startsOn: '2026-12-17', expiresOn: '2027-01-16', balance: 12, followsId: 'A', validityDays: 30 });
    const C = pkg({ id: 'C', startsOn: '2027-01-17', expiresOn: '2027-02-16', balance: 12, followsId: 'B', validityDays: 30 });

    it('el de la fila tiene que seguir cubriendo su lugar: A vence a lo más tan pronto como lo permita', () => {
      expect(topeFila([A, B], 'A', [{ date: '2027-01-15', packageId: 'B' }], HOY)).toBe('2026-12-15');
      expect(topeFila([A, B], 'A', [{ date: '2027-01-16', packageId: 'B' }], HOY)).toBe('2026-12-16');
    });

    it('también a través de otro de la fila (C espera a B, que espera a A)', () => {
      expect(topeFila([A, B, C], 'A', [{ date: '2027-02-14', packageId: 'C' }], HOY)).toBe('2026-12-14');
    });

    it('sin lugares en la fila de detrás, o de otro paquete, no pone tope', () => {
      expect(topeFila([A, B], 'A', [], HOY)).toBeNull();
      expect(topeFila([A, B], 'A', [{ date: '2026-12-14', packageId: 'A' }, { date: '2026-12-20', packageId: null }], HOY)).toBeNull();
      const otro = pkg({ id: 'O', startsOn: '2026-12-20', expiresOn: '2027-01-19', followsId: 'X' });
      expect(topeFila([A, B, otro], 'A', [{ date: '2027-01-18', packageId: 'O' }], HOY)).toBeNull();
    });

    it('un lugar que la fila no cubre ni con la pausa puesta no le quita el tope a los demás', () => {
      // A tiene una clase: el reparto le cuenta el 13 y le cuenta el 14 a B (como si B empezara hoy), pero B empieza el 17.
      const unaClase = { ...A, balance: 1 };
      const apartados = [
        { date: '2026-12-13', packageId: 'A' },
        { date: '2026-12-14', packageId: 'B' },
        { date: '2027-01-15', packageId: 'B' },
      ];
      expect(topeFila([unaClase, B], 'A', apartados, HOY)).toBe('2026-12-15');
    });

    it('un lugar cerca del inicio del de la fila no lo detiene: puede regresar hasta hoy', () => {
      expect(topeFila([A, B], 'A', [{ date: '2026-12-20', packageId: 'B' }], HOY)).toBe(HOY);
    });
  });

  describe('con el tope de su última clase en pie (decidido por el usuario el 2026-12-04)', () => {
    it('con una clase después del vencimiento que quedaría, vence el día de esa clase', () => {
      expect(liftPreview(p, pausa, '2026-12-03', '2026-12-27')).toEqual({ newExpiry: '2026-12-27', dias: 3, entera: false });
      expect(liftPreview(p, pausa, '2026-11-23', '2026-12-26')).toEqual({ newExpiry: '2026-12-26', dias: 5, entera: true });
    });

    it('con una clase antes, o el mismo día, o sin clases, no cambia nada', () => {
      expect(liftPreview(p, pausa, '2026-12-03', '2026-12-20')).toMatchObject({ newExpiry: '2026-12-25' });
      expect(liftPreview(p, pausa, '2026-12-03', '2026-12-25')).toMatchObject({ newExpiry: '2026-12-25' });
      expect(liftPreview(p, pausa, '2026-12-03', null)).toMatchObject({ newExpiry: '2026-12-25' });
    });

    it('nunca vence más tarde que con la pausa puesta', () => {
      expect(liftPreview(p, pausa, '2026-12-03', '2026-12-31')).toMatchObject({ newExpiry: '2026-12-28' });
    });
  });
});

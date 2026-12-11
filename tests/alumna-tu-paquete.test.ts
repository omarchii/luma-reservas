import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import type { Pausa } from '@/lib/alumna/congelar';
import { loadSaldo, saldoResumen } from '@/lib/alumna/saldo';
import { loadTuPaquete, rangoLargo, saldoCardTexto, tuPaquete, tuPaqueteVista } from '@/lib/alumna/tu-paquete';
import type { PackageView } from '@/lib/booking/decide';
import { loadPackages } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const HOY = '2026-11-30';
const rules = { venceAvisoDias: 5 };
const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-15', expiresOn: '2026-12-30', balance: 7, pauses: [], followsId: null, validityDays: 45, ...o });
/** Una pausa aceptada: la trae el paquete (`loadPackages`), no `loadPausas`. */
const enPausa = (from: string, to: string, o: Partial<PackageView> = {}) => pkg({ pauses: [{ from, to }], ...o });
const revision = (from: string, to: string): Pausa => ({ estado: 'revision', requestId: 'r', from, to, dias: 8, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-07', reservas: [] });
const vista = (pkgs: PackageView[], pz: [string, Pausa][] = [], nombres: [string, string][] = []) => tuPaqueteVista(tuPaquete(pkgs, new Map(pz), HOY, rules, new Map(nombres)), HOY);
const ids = (v: ReturnType<typeof vista>) => v.pie.map((a) => a.id);

describe('tu paquete en el boleto', () => {
  it('le quedan 7 de 8', () => {
    const v = vista([pkg({})]);
    expect(v).toMatchObject({ big: 7, unidad: 'clases', titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, aviso: null, estado: null, despues: null, resumen: 'Te quedan 7 de 8 · vence 30 dic' });
    expect(v.aria).toBe('Tu paquete: 7 clases te quedan, de 8 · vence 30 dic');
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([['Ver movimientos', '/paquetes?ver=movimientos']]);
  });

  it('le queda una: en singular', () => {
    expect(vista([pkg({ balance: 1 })])).toMatchObject({ big: 1, unidad: 'clase', titulo: 'clase te queda' });
  });

  it('por vencer: la fecha cambia por «vence en 5 días», en tierra', () => {
    expect(vista([pkg({ balance: 2, expiresOn: '2026-12-05' })])).toMatchObject({ big: 2, sub: 'de 8 · ', acento: 'vence en 5 días' });
    expect(vista([pkg({ balance: 2, expiresOn: '2026-12-06' })])).toMatchObject({ sub: 'de 8 · vence 6 dic', acento: null });
    expect(vista([pkg({ balance: 2, expiresOn: '2026-12-01' })]).acento).toBe('vence mañana');
    expect(vista([pkg({ balance: 2, expiresOn: HOY })]).acento).toBe('vence hoy');
  });

  it('Ilimitado', () => {
    expect(vista([pkg({ classes: null, balance: 0 })])).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'vence 30 dic', resumen: 'Ilimitado · vence 30 dic' });
    expect(vista([pkg({ classes: null, balance: 0 })]).aria).toBe('Tu paquete: ilimitado, vence 30 dic');
    expect(vista([pkg({ classes: null, balance: 0, expiresOn: '2026-12-02' })])).toMatchObject({ sub: '', acento: 'vence en 2 días' });
  });

  it('en pausa: el estado en palabras lleva a Mis clases; el número apagado y solo «Ver movimientos» (H3)', () => {
    const v = vista([enPausa('2026-11-28', '2026-12-15')]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases, en pausa', sub: 'de 8 · vence 30 dic', apagado: true, resumen: 'En pausa · sigue el 16 dic' });
    expect(v.estado).toEqual({ texto: 'En pausa · sigue el 16 dic', detalle: null, href: '/mis-clases' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('Ilimitado en pausa: el lector de pantalla dice «en pausa»', () => {
    expect(vista([enPausa('2026-11-28', '2026-12-15', { classes: null, balance: 0 })]).aria).toBe('Tu paquete: ilimitado, en pausa, vence 30 dic');
  });

  it('la pausa que termina hoy todavía es pausa; sigue mañana', () => {
    const v = vista([enPausa('2026-11-25', HOY)]);
    expect(v.titulo).toBe('clases, en pausa');
    expect(v.estado?.texto).toBe('En pausa · sigue el 1 dic');
  });

  it('una pausa que ya pasó no cuenta; con dos, la que corre', () => {
    expect(vista([enPausa('2026-11-20', '2026-11-25')])).toMatchObject({ titulo: 'clases te quedan', estado: null, apagado: false });
    expect(vista([pkg({ pauses: [{ from: '2026-12-20', to: '2026-12-22' }, { from: '2026-11-28', to: '2026-12-02' }] })]).estado?.texto).toBe('En pausa · sigue el 3 dic');
  });

  it('una pausa aceptada que todavía no empieza: el boleto igual y «Pausa aceptada» con sus fechas, como Mis clases (revisión C3)', () => {
    const v = vista([enPausa('2026-12-08', '2026-12-15')]);
    expect(v).toMatchObject({ titulo: 'clases te quedan', apagado: false });
    expect(v.estado).toEqual({ texto: 'Pausa aceptada', detalle: 'Del 8 al 15 de diciembre. Esos días no corren y no podrás reservar.', href: '/mis-clases' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('con una solicitud en revisión: «En revisión», sin aviso abajo y solo «Ver movimientos»', () => {
    const v = vista([pkg({})], [['p1', revision('2026-12-08', '2026-12-15')]]);
    expect(v).toMatchObject({ aviso: null, estado: { texto: 'En revisión', detalle: null, href: '/mis-clases' } });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('«No se pudo» y «ya la usó» no cambian el boleto', () => {
    const no: Pausa = { estado: 'no', requestId: 'r', from: '2026-12-08', to: '2026-12-15', nota: null };
    const usada: Pausa = { estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false };
    for (const p of [no, usada]) {
      const v = vista([pkg({})], [['p1', p]]);
      expect(v).toMatchObject({ titulo: 'clases te quedan', aviso: null, estado: null, tarjeta: null });
      expect(ids(v)).toEqual(['movimientos']);
    }
  });

  it('se le terminó: «Se terminó», solo «Ver movimientos»', () => {
    const v = vista([pkg({ balance: 0 })]);
    expect(v).toMatchObject({ big: 0, titulo: 'clases te quedan', sub: 'Se terminó', resumen: 'Tu paquete se terminó' });
    expect(ids(v)).toEqual(['movimientos']);
    expect(vista([pkg({ expiresOn: '2026-11-20' })]).sub).toBe('Se terminó');
  });

  it('nunca ha tenido: «Aún sin paquete · Elige el tuyo», sin pie y sin el 0 para el lector de pantalla', () => {
    const v = vista([]);
    expect(v).toMatchObject({ big: 0, titulo: 'Aún sin paquete', sub: 'Elige el tuyo', pie: [] });
    expect(v.aria).toBe('Tu paquete: aún sin paquete. Elige el tuyo');
  });

  it('dos paquetes a la vez (sin fila): la suma, uno por renglón y solo «Ver movimientos»', () => {
    const v = vista([pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' }), pkg({ balance: 2, expiresOn: '2026-12-12' })]);
    expect(v).toMatchObject({ big: 14, titulo: 'clases te quedan', sub: 'en 2 paquetes', nota: 'Se usan primero las que vencen antes.', resumen: 'Te quedan 14 en 2 paquetes' });
    expect(v.renglones).toEqual([
      { titulo: '2 de 8 clases', sub: 'vencen el 12 dic', copo: null },
      { titulo: '12 de 12 clases', sub: 'vencen el 11 ene', copo: null },
    ]);
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('con uno en fila: el que usa, y «Después: …» sin la frase (decisión 7)', () => {
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-31', expiresOn: '2027-02-14', followsId: 'p1' });
    const v = vista([pkg({}), fila], [], [['p2', 'Paquete 12 clases']]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', renglones: [], despues: 'Después: Paquete 12 clases', aviso: null });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('por vencer con otro en fila: sin «vence en N días» en tierra, la fecha de siempre, como Mis clases (decidido el 2026-12-05)', () => {
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-06', expiresOn: '2027-01-05', followsId: 'p1' });
    const v = vista([pkg({ balance: 2, expiresOn: '2026-12-05' }), fila], [], [['p2', 'Paquete 12 clases']]);
    expect(v).toMatchObject({ big: 2, sub: 'de 8 · vence 5 dic', acento: null, despues: 'Después: Paquete 12 clases' });
    // El menú suma las dos, sin tierra.
    expect(saldoCardTexto(v, false)).toMatchObject({ big: 14, sub: 'en 2 paquetes', acento: null });
  });

  it('dos a la vez y otro en fila: también «Después: …», el que sigue (decidido el 2026-12-05)', () => {
    const fila = pkg({ id: 'p3', classes: 3, balance: 3, startsOn: '2027-01-12', expiresOn: '2027-02-11', followsId: 'p2' });
    const v = vista([pkg({}), pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' }), fila], [], [['p3', 'Paquete 3 clases']]);
    expect(v).toMatchObject({ big: 19, sub: 'en 2 paquetes', despues: 'Después: Paquete 3 clases', estado: null });
    // Uno de la fila ya sin clases no se dice.
    expect(vista([pkg({}), pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' }), { ...fila, balance: 0 }], [], [['p3', 'Paquete 3 clases']]).despues).toBeNull();
  });

  it('dos a la vez, los dos en pausa hoy: como con uno, el número apagado; cada renglón dice cuándo sigue el suyo (D-63)', () => {
    const a = enPausa('2026-11-28', '2026-12-04');
    const b = enPausa('2026-11-30', '2026-12-02', { id: 'p2', classes: 12, balance: 12, startsOn: '2026-11-20', expiresOn: '2027-01-11' });
    const v = vista([a, b]);
    expect(v).toMatchObject({ big: 19, titulo: 'clases, en pausa', sub: 'en 2 paquetes', apagado: true, resumen: 'En pausa · sigue el 3 dic' });
    expect(v.estado).toBeNull();
    expect(v.renglones).toEqual([
      { titulo: '7 de 8 clases', sub: 'sigue el 5 dic', copo: 'En pausa' },
      { titulo: '12 de 12 clases', sub: 'sigue el 3 dic', copo: 'En pausa' },
    ]);
    // El menú, como antes: el día en que vuelve a poder usar uno.
    expect(saldoCardTexto(v, false)).toMatchObject({ big: 19, sub: 'Sigue el 3 dic', copo: true, apagado: true });
  });

  describe('varios a la vez: el estado de cada uno va en su renglón, en el lugar de «vencen el…» (B2, D-63)', () => {
    const doce = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-11-20', expiresOn: '2027-01-11' });
    const enPausaOcho = enPausa('2026-11-28', '2026-12-04');
    const enRevision: [string, Pausa][] = [['p2', revision('2026-12-08', '2026-12-15')]];
    const filas = (v: ReturnType<typeof vista>) => v.renglones.map((r) => [r.titulo, r.copo, r.sub]);

    it('uno en pausa hoy y otro que corre: «sigue el…» con el copo; hoy reserva con el otro', () => {
      const v = vista([enPausaOcho, doce]);
      expect(v).toMatchObject({ big: 19, titulo: 'clases te quedan', sub: 'en 2 paquetes', apagado: false, estado: null });
      expect(filas(v)).toEqual([
        ['7 de 8 clases', 'En pausa', 'sigue el 5 dic'],
        ['12 de 12 clases', null, 'vencen el 11 ene'],
      ]);
    });

    it('uno en pausa y otro en revisión', () => {
      const v = vista([enPausaOcho, doce], enRevision);
      expect(v).toMatchObject({ titulo: 'clases te quedan', apagado: false, estado: null });
      expect(filas(v)).toEqual([
        ['7 de 8 clases', 'En pausa', 'sigue el 5 dic'],
        ['12 de 12 clases', 'Solicitud para congelar', 'en revisión'],
      ]);
    });

    it('la pausa aceptada que todavía no empieza: cuándo se pausa', () => {
      expect(filas(vista([enPausa('2026-12-08', '2026-12-15'), doce]))[0]).toEqual(['7 de 8 clases', 'Pausa aceptada', 'se pausa el 8 dic']);
    });

    it('el único que ya corre, en pausa, y el otro empieza después: «empieza el…» sin copo; el número apagado', () => {
      const luego = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-10', expiresOn: '2027-01-11' });
      const v = vista([enPausaOcho, luego]);
      expect(v).toMatchObject({ big: 19, titulo: 'clases, en pausa', apagado: true, estado: null });
      expect(filas(v)).toEqual([
        ['7 de 8 clases', 'En pausa', 'sigue el 5 dic'],
        ['12 de 12 clases', null, 'empieza el 10 dic'],
      ]);
    });

    it('el Ilimitado en pausa y otro que corre', () => {
      const v = vista([enPausa('2026-11-28', '2026-12-04', { classes: null, balance: 0 }), doce]);
      expect(filas(v)[0]).toEqual(['Ilimitado', 'En pausa', 'sigue el 5 dic']);
    });

    it('tres a la vez: pausa, revisión y pausa', () => {
      const dieciseis = enPausa('2026-11-30', '2026-12-10', { id: 'p3', classes: 16, balance: 16, startsOn: '2026-11-20', expiresOn: '2027-01-25' });
      const v = vista([enPausaOcho, doce, dieciseis], enRevision);
      expect(v).toMatchObject({ big: 35, sub: 'en 3 paquetes', apagado: false });
      expect(filas(v).map((f) => f[2])).toEqual(['sigue el 5 dic', 'en revisión', 'sigue el 11 dic']);
    });

    it('«No se pudo» y «ya la usó» no cambian el boleto', () => {
      const no: Pausa = { estado: 'no', requestId: 'r', from: '2026-12-08', to: '2026-12-15', nota: null };
      expect(filas(vista([pkg({}), doce], [['p2', no]])).map((f) => f[1])).toEqual([null, null]);
    });
  });

  it('el de la fila que ya empezó (el de adelante se acabó) es el que usa', () => {
    const usado = pkg({ balance: 0 });
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-29', followsId: 'p1' });
    expect(vista([usado, fila], [], [['p2', 'Paquete 12 clases']])).toMatchObject({ big: 12, sub: 'de 12 · vence 29 ene', despues: null });
  });

  it('dos paquetes, uno Ilimitado: ∞ y «y 1 paquete más» (lectura 24)', () => {
    const v = vista([pkg({ balance: 3 }), pkg({ id: 'p2', classes: null, balance: 0, expiresOn: '2026-12-20' })]);
    expect(v).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'y 1 paquete más' });
    expect(v.renglones).toEqual([
      { titulo: 'Ilimitado', sub: 'vence el 20 dic', copo: null },
      { titulo: '3 de 8 clases', sub: 'vencen el 30 dic', copo: null },
    ]);
  });

  it('el paquete sin clases que sigue vigente no cuenta como otro paquete', () => {
    expect(vista([pkg({ balance: 0, expiresOn: '2026-12-10' }), pkg({ id: 'p2' })])).toMatchObject({ big: 7, sub: 'de 8 · vence 30 dic', renglones: [] });
  });

  it('empieza otro día: «clases te esperan», el aviso con la fecha y solo «Ver movimientos»', () => {
    const v = vista([pkg({ balance: 8, startsOn: '2026-12-07', expiresOn: '2027-01-06' })]);
    expect(v).toMatchObject({ big: 8, titulo: 'clases te esperan', sub: 'Empieza el 7 dic' });
    expect(v.aviso).toEqual({ icono: 'cal', texto: 'Empieza el lunes 7 de diciembre. Ya puedes apartar clases de ese día en adelante.' });
    expect(ids(v)).toEqual(['movimientos']);
  });

  it('el criterio de vigente es el del saldo: el día que vence todavía cuenta', () => {
    for (const pkgs of [[], [pkg({})], [pkg({ expiresOn: HOY })], [pkg({ expiresOn: '2026-11-29' })], [pkg({ balance: 0 })]]) {
      const t = tuPaquete(pkgs, new Map(), HOY, rules).kind;
      const s = saldoResumen(pkgs, HOY).kind;
      expect({ sin: 'nunca', terminado: 'terminado', uno: 'clases', varios: 'clases' }[t]).toBe(s);
    }
  });

  it('las fechas de la solicitud, en palabras', () => {
    expect(rangoLargo('2026-12-28', '2027-01-03')).toBe('del 28 de diciembre al 3 de enero');
  });
});

describe('la tarjeta del saldo del menú sigue al boleto', () => {
  const card = (pkgs: PackageView[], pz: [string, Pausa][] = []) => {
    const t = tuPaquete(pkgs, new Map(pz), HOY, rules);
    return saldoCardTexto(tuPaqueteVista(t, HOY), t.kind === 'sin');
  };

  it('un paquete: «de 8 · vence 30 dic»', () => {
    expect(card([pkg({})])).toEqual({ big: 7, title: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, copo: false, apagado: false });
  });

  it('por vencer: «de 8 · » y «vence en 5 días» en tierra', () => {
    expect(card([pkg({ balance: 2, expiresOn: '2026-12-05' })])).toMatchObject({ big: 2, sub: 'de 8 · ', acento: 'vence en 5 días' });
  });

  it('en pausa: número apagado, «clases, en pausa», copo y «Sigue el»', () => {
    expect(card([enPausa('2026-11-28', '2026-12-14')])).toEqual({ big: 7, title: 'clases, en pausa', sub: 'Sigue el 15 dic', acento: null, copo: true, apagado: true });
  });

  it('con H3 la tarjeta no cambia: en pausa dice «Sigue el» con el copo; en revisión o con la pausa que no empieza, la fecha de siempre', () => {
    expect(card([enPausa('2026-11-28', '2026-12-14', { classes: null, balance: 0 })])).toEqual({ big: '∞', title: 'Ilimitado, en pausa', sub: 'Sigue el 15 dic', acento: null, copo: true, apagado: true });
    expect(card([enPausa('2026-12-08', '2026-12-15')])).toEqual({ big: 7, title: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, copo: false, apagado: false });
    expect(card([pkg({})], [['p1', revision('2026-12-08', '2026-12-15')]])).toEqual({ big: 7, title: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, copo: false, apagado: false });
  });

  it('dos paquetes: «en 2 paquetes»', () => {
    expect(card([pkg({}), pkg({ id: 'p2', balance: 7, expiresOn: '2027-01-10' })])).toMatchObject({ big: 14, title: 'clases te quedan', sub: 'en 2 paquetes' });
  });

  it('con uno en fila: suma todas sus clases, como saldoResumen y Tu cuenta (decisión 4), en la forma de «varios»', () => {
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-31', expiresOn: '2027-02-14', followsId: 'p1' });
    const pkgs = [pkg({}), fila];
    expect(card(pkgs)).toEqual({ big: 19, title: 'clases te quedan', sub: 'en 2 paquetes', acento: null, copo: false, apagado: false });
    const s = saldoResumen(pkgs, HOY);
    expect(s.kind === 'clases' && s.quedan).toBe(19);
    // El boleto sigue enseñando solo el que usa.
    expect(vista(pkgs, [], [['p2', '12 clases']])).toMatchObject({ big: 7, sub: 'de 8 · vence 30 dic', despues: 'Después: Paquete 12 clases' });
  });

  it('con uno en fila y en pausa: el número sumado, apagado, con el copo y «Sigue el»', () => {
    const fila = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2027-01-14', expiresOn: '2027-02-27', followsId: 'p1' });
    expect(card([enPausa('2026-11-28', '2026-12-14'), fila])).toEqual({ big: 19, title: 'clases, en pausa', sub: 'Sigue el 15 dic', acento: null, copo: true, apagado: true });
  });

  it('dos a la vez, todos en pausa hoy: el copo y «Sigue el…», el número sumado y apagado (decidido el 2026-12-05)', () => {
    const a = enPausa('2026-11-28', '2026-12-04');
    const b = enPausa('2026-11-30', '2026-12-02', { id: 'p2', classes: 12, balance: 12, startsOn: '2026-11-20', expiresOn: '2027-01-11' });
    expect(card([a, b])).toEqual({ big: 19, title: 'clases, en pausa', sub: 'Sigue el 3 dic', acento: null, copo: true, apagado: true });
    const fila = pkg({ id: 'p3', classes: 3, balance: 3, startsOn: '2027-01-12', expiresOn: '2027-02-11', followsId: 'p2' });
    expect(card([a, b, fila])).toEqual({ big: 22, title: 'clases, en pausa', sub: 'Sigue el 3 dic', acento: null, copo: true, apagado: true });
    expect(card([a, { ...b, classes: null, balance: 0 }])).toEqual({ big: '∞', title: 'Ilimitado, en pausa', sub: 'Sigue el 3 dic', acento: null, copo: true, apagado: true });
  });

  it('con fila detrás de un Ilimitado o de dos a la vez: lo mismo que «varios»', () => {
    const filaDe = (followsId: string) => pkg({ id: 'p3', classes: 12, balance: 12, startsOn: '2027-01-14', expiresOn: '2027-02-27', followsId });
    expect(card([pkg({ classes: null, balance: 0 }), filaDe('p1')])).toEqual({ big: '∞', title: 'Paquete ilimitado', sub: 'y 1 paquete más', acento: null, copo: false, apagado: false });
    expect(card([pkg({}), pkg({ id: 'p2', balance: 2, expiresOn: '2026-12-12' }), filaDe('p1')])).toMatchObject({ big: 21, title: 'clases te quedan', sub: 'en 3 paquetes' });
    // Un Ilimitado que espera en fila todavía no corre: no vuelve ∞ la tarjeta (como saldoResumen).
    expect(card([pkg({}), pkg({ id: 'p3', classes: null, balance: 0, startsOn: '2026-12-31', expiresOn: '2027-01-30', followsId: 'p1' })])).toMatchObject({ big: 7, sub: 'en 2 paquetes' });
  });

  it('empieza otro día: «8 clases te esperan · Empieza el 7 dic»', () => {
    expect(card([pkg({ balance: 8, startsOn: '2026-12-07', expiresOn: '2027-01-06' })])).toMatchObject({ big: 8, title: 'clases te esperan', sub: 'Empieza el 7 dic', copo: false, apagado: false });
  });

  it('Ilimitado: «∞» y «Paquete ilimitado»', () => {
    expect(card([pkg({ classes: null, balance: 0 })])).toMatchObject({ big: '∞', title: 'Paquete ilimitado', sub: 'vence 30 dic' });
  });

  it('se terminó y sin paquete no cambian', () => {
    expect(card([pkg({ balance: 0 })])).toEqual({ big: 0, title: 'clases te quedan', sub: 'Se terminó', acento: null, copo: false, apagado: false });
    expect(card([])).toEqual({ big: 0, title: 'Aún sin paquete', sub: 'Elige el tuyo', acento: null, copo: false, apagado: false, sinNumero: true });
  });
});

describe('tu paquete, desde la base', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  it('lee sus paquetes y sus pausas', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    expect((await loadTuPaquete(db, sofia, at(HOY, '09:00'))).t).toEqual({ kind: 'sin' });
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    const { vista: v } = await loadTuPaquete(db, sofia, at(HOY, '09:00'));
    expect(v).toMatchObject({ big: 12, titulo: 'clases te quedan', sub: 'de 12 · vence 30 dic' });
  });

  it('la pausa que pide, que le aceptan y en la que entra', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    const [{ id: packageId }] = await loadPackages(db, sofia);
    const r = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: '2026-12-08', toDate: '2026-12-15', reason: 'viaje' }, at(HOY, '09:00'));
    const pedida = (await loadTuPaquete(db, sofia, at(HOY, '10:00'))).vista;
    expect(pedida).toMatchObject({ aviso: null, estado: { texto: 'En revisión', href: '/mis-clases' } });
    expect(pedida.pie.map((a) => a.id)).toEqual(['movimientos']);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at(HOY, '11:00'));
    const aceptada = (await loadTuPaquete(db, sofia, at(HOY, '12:00'))).vista;
    // Aceptada y sin empezar: el boleto igual (ya con los 8 días de la pausa en la fecha).
    expect(aceptada).toMatchObject({ titulo: 'clases te quedan', sub: 'de 12 · vence 7 ene', estado: { texto: 'Pausa aceptada', detalle: 'Del 8 al 15 de diciembre. Esos días no corren y no podrás reservar.' } });
    expect((await loadTuPaquete(db, sofia, at('2026-12-10', '09:00'))).vista).toMatchObject({ titulo: 'clases, en pausa', apagado: true, estado: { texto: 'En pausa · sigue el 16 dic' } });
    expect((await loadTuPaquete(db, sofia, at('2026-12-16', '09:00'))).vista).toMatchObject({ titulo: 'clases te quedan', estado: null });
  });

  it('dos a la vez y una solicitud en uno: el boleto dice «En revisión» y el nombre de ese paquete (E5)', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, at(HOY, '09:00'));
    const doce = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12', startsOn: '2026-11-25' }, at(HOY, '09:00'));
    await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: doce, fromDate: '2026-12-08', toDate: '2026-12-15', reason: 'viaje' }, at(HOY, '09:30'));
    const { t, vista: v } = await loadTuPaquete(db, sofia, at(HOY, '10:00'));
    expect(t.kind).toBe('varios');
    expect(v.estado).toBeNull();
    expect(v.renglones.map((r) => [r.titulo, r.copo, r.sub])).toContainEqual(['12 de 12 clases', 'Solicitud para congelar', 'en revisión']);
  });

  it('un segundo paquete espera en fila: el boleto enseña el primero y «Después: …»', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:30'));
    const { t, vista: v } = await loadTuPaquete(db, sofia, at(HOY, '10:00'));
    expect(t.kind).toBe('uno');
    expect(v.big).toBe(12);
    expect(v.despues).toMatch(/^Después: \S/);
    expect(v.renglones).toEqual([]);
    // La tarjeta del menú suma las dos, igual que el saldo de Tu cuenta (decisión 4).
    expect(saldoCardTexto(v, false)).toMatchObject({ big: 24, sub: 'en 2 paquetes' });
    expect(await loadSaldo(db, sofia, at(HOY, '10:00'))).toMatchObject({ kind: 'clases', quedan: 24 });
  });
});

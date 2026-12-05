import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import type { Pausa } from '@/lib/alumna/congelar';
import { saldoResumen } from '@/lib/alumna/saldo';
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
const vista = (pkgs: PackageView[], pz: [string, Pausa][] = []) => tuPaqueteVista(tuPaquete(pkgs, new Map(pz), HOY, rules), HOY);
const ids = (v: ReturnType<typeof vista>) => v.pie.map((a) => a.id);

describe('tu paquete en el boleto', () => {
  it('le quedan 7 de 8', () => {
    const v = vista([pkg({})]);
    expect(v).toMatchObject({ big: 7, unidad: 'clases', titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, aviso: null, resumen: 'Te quedan 7 de 8 · vence 30 dic' });
    expect(v.aria).toBe('Tu paquete: 7 clases te quedan, de 8 · vence 30 dic');
    expect(ids(v)).toEqual(['movimientos', 'congelar']);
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

  it('en pausa: «Sigue» el día después de la pausa, con el copo y «Quitar la pausa»', () => {
    const v = vista([enPausa('2026-11-28', '2026-12-15')]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases, en pausa', sub: 'Sigue el 16 dic', copo: true, apagado: true, resumen: 'En pausa · sigue el 16 dic' });
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([
      ['Ver movimientos', '/paquetes?ver=movimientos'],
      ['Quitar la pausa', '/paquetes?quitar=pausa'],
    ]);
  });

  it('Ilimitado en pausa: el lector de pantalla dice «en pausa»', () => {
    expect(vista([enPausa('2026-11-28', '2026-12-15', { classes: null, balance: 0 })]).aria).toBe('Tu paquete: ilimitado, en pausa, sigue el 16 dic');
  });

  it('la pausa que termina hoy todavía es pausa; sigue mañana', () => {
    expect(vista([enPausa('2026-11-25', HOY)])).toMatchObject({ titulo: 'clases, en pausa', sub: 'Sigue el 1 dic' });
  });

  it('una pausa que ya pasó no cuenta; con dos, la que corre', () => {
    expect(vista([enPausa('2026-11-20', '2026-11-25')])).toMatchObject({ titulo: 'clases te quedan', copo: false });
    expect(ids(vista([enPausa('2026-11-20', '2026-11-25')]))).toEqual(['movimientos', 'congelar']);
    expect(vista([pkg({ pauses: [{ from: '2026-12-20', to: '2026-12-22' }, { from: '2026-11-28', to: '2026-12-02' }] })])).toMatchObject({ sub: 'Sigue el 3 dic', copo: true });
  });

  it('en pausa y con otra solicitud en revisión del mismo paquete: sigue en pausa, y la solicitud abajo', () => {
    // En pausa del 1 al 5 dic; el día 3 pide otra del 10 al 14. `loadPausas` solo devuelve la de revisión.
    const hoy = '2026-12-03';
    const t = tuPaquete([enPausa('2026-12-01', '2026-12-05')], new Map([['p1', revision('2026-12-10', '2026-12-14')]]), hoy, rules);
    const v = tuPaqueteVista(t, hoy);
    expect(v).toMatchObject({ titulo: 'clases, en pausa', sub: 'Sigue el 6 dic', copo: true, apagado: true, resumen: 'En pausa · sigue el 6 dic' });
    expect(v.pie.map((a) => a.id)).toEqual(['movimientos', 'quitar']);
    expect(v.aviso).toEqual({ icono: 'copo', texto: 'Pediste congelarlo del 10 al 14 de diciembre. Te avisamos en cuanto el estudio lo acepte.' });
  });

  it('una pausa aceptada que todavía no empieza: el boleto igual, y el pie ya ofrece quitarla (lectura 23)', () => {
    const v = vista([enPausa('2026-12-08', '2026-12-15')]);
    expect(v).toMatchObject({ titulo: 'clases te quedan', copo: false });
    expect(ids(v)).toEqual(['movimientos', 'quitar']);
  });

  it('con una solicitud en revisión: el aviso abajo y «Ver mi solicitud»', () => {
    const v = vista([pkg({})], [['p1', revision('2026-12-08', '2026-12-15')]]);
    expect(v.aviso).toEqual({ icono: 'copo', texto: 'Pediste congelarlo del 8 al 15 de diciembre. Te avisamos en cuanto el estudio lo acepte.' });
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([
      ['Ver movimientos', '/paquetes?ver=movimientos'],
      ['Ver mi solicitud', '/mis-clases'],
    ]);
    expect(vista([pkg({})], [['p1', revision('2026-11-28', '2026-12-03')]]).aviso!.texto).toBe('Pediste congelarlo del 28 de noviembre al 3 de diciembre. Te avisamos en cuanto el estudio lo acepte.');
  });

  it('«No se pudo» del 2d no cambia el boleto', () => {
    const no: Pausa = { estado: 'no', requestId: 'r', from: '2026-12-08', to: '2026-12-15', nota: null };
    const v = vista([pkg({})], [['p1', no]]);
    expect(v).toMatchObject({ titulo: 'clases te quedan', aviso: null, copo: false });
    expect(ids(v)).toEqual(['movimientos', 'congelar']);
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

  it('dos paquetes a la vez: la suma, uno por renglón y cuál se usa primero', () => {
    const v = vista([pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' }), pkg({ balance: 2, expiresOn: '2026-12-12' })]);
    expect(v).toMatchObject({ big: 14, titulo: 'clases te quedan', sub: 'en 2 paquetes', nota: 'Se usan primero las que vencen antes.', resumen: 'Te quedan 14 en 2 paquetes' });
    expect(v.renglones).toEqual([
      { titulo: '2 de 8 clases', sub: 'vencen el 12 dic' },
      { titulo: '12 de 12 clases', sub: 'vencen el 11 ene' },
    ]);
    expect(ids(v)).toEqual(['movimientos', 'congelar']);
  });

  it('dos paquetes, uno Ilimitado: ∞ y «y 1 paquete más» (lectura 24)', () => {
    const v = vista([pkg({ balance: 3 }), pkg({ id: 'p2', classes: null, balance: 0, expiresOn: '2026-12-20' })]);
    expect(v).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'y 1 paquete más' });
    expect(v.renglones).toEqual([
      { titulo: 'Ilimitado', sub: 'vence el 20 dic' },
      { titulo: '3 de 8 clases', sub: 'vencen el 30 dic' },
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

  it('dos paquetes: «en 2 paquetes»', () => {
    expect(card([pkg({}), pkg({ id: 'p2', balance: 7, expiresOn: '2027-01-10' })])).toMatchObject({ big: 14, title: 'clases te quedan', sub: 'en 2 paquetes' });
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
    expect(pedida.aviso?.texto).toBe('Pediste congelarlo del 8 al 15 de diciembre. Te avisamos en cuanto el estudio lo acepte.');
    expect(pedida.pie.map((a) => a.id)).toEqual(['movimientos', 'solicitud']);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at(HOY, '11:00'));
    const aceptada = (await loadTuPaquete(db, sofia, at(HOY, '12:00'))).vista;
    // Aceptada y sin empezar: el boleto igual (ya con los 8 días de la pausa en la fecha) y el pie ofrece quitarla.
    expect(aceptada).toMatchObject({ titulo: 'clases te quedan', sub: 'de 12 · vence 7 ene', aviso: null });
    expect(aceptada.pie.map((a) => a.id)).toEqual(['movimientos', 'quitar']);
    expect((await loadTuPaquete(db, sofia, at('2026-12-10', '09:00'))).vista).toMatchObject({ titulo: 'clases, en pausa', sub: 'Sigue el 16 dic', copo: true });
    expect((await loadTuPaquete(db, sofia, at('2026-12-16', '09:00'))).vista).toMatchObject({ titulo: 'clases te quedan', copo: false });
  });

  // Antes (2c) pedía otra pausa del mismo paquete; con una pausa por paquete (H1, 2d) ya no se puede.
  it('en pausa, ya no puede pedir otra (una por paquete) y el boleto sigue en pausa', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    const [{ id: packageId }] = await loadPackages(db, sofia);
    const pide = (fromDate: string, toDate: string, dia: string) => requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate, toDate, reason: 'viaje' }, at(dia, '09:00'));
    const r = await pide('2026-12-01', '2026-12-05', HOY);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at(HOY, '10:00'));
    await expect(pide('2026-12-10', '2026-12-14', '2026-12-03')).rejects.toThrow('Ya usaste la pausa de este paquete.');
    const v = (await loadTuPaquete(db, sofia, at('2026-12-03', '10:00'))).vista;
    expect(v).toMatchObject({ titulo: 'clases, en pausa', sub: 'Sigue el 6 dic', copo: true });
    expect(v.pie.map((a) => a.id)).toEqual(['movimientos', 'quitar']);
    expect(v.aviso).toBeNull();
  });
});

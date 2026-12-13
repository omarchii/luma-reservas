import { describe, expect, it } from 'vitest';
import type { Ficha } from '@/lib/equipo/ficha';
import { FECHA_NO_EXISTE, MOTIVOS_AJUSTAR, MOTIVO_TEXTO, QUEDAN_FUERA, QUEDAN_MAX, venceMuyLejosTexto, venceTope } from '@/lib/equipo/saldo';
import {
  FECHA_NO_EXISTE_TEXTO,
  MAS_DIAS_OPCIONES,
  MOTIVOS_AJUSTAR_OPCIONES,
  QUEDAN_FUERA_TEXTO,
  QUEDAN_TOPE,
  alDiaTrasCambio,
  avisoAjustado,
  avisoDelQueSigue,
  botonAjustar,
  cambiosDelAjuste,
  darUna,
  entradaAjustar,
  estadoInicial,
  cajasTrasCambio,
  etiquetaAlAbrir,
  etiquetaVenciaAlAbrir,
  etiquetaClases,
  etiquetaVence,
  masDias,
  otraFecha,
  paqueteParaAjustar,
  quitarUna,
  revisarAjuste,
  fechaGrande,
  textoAjustado,
  textoVenceMuyLejos,
  venceMaximo,
  venceMuyLejos,
  yaSeHabiaAjustado,
  type PaqueteAjustable,
} from '@/lib/panel/alumnas/ajustar';

const HOY = '2026-12-09';
const PUEDE = { reservar: true, vender: true, cortesia: true, ajustar: true, devolver: true, devolverVencido: true, nota: true, datos: true };
const PAQ = { id: 'p-1', name: '12 clases', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-14', vencido: false, quedan: 8, circulos: [] };
const ficha = (o: Partial<Ficha> = {}): Ficha => ({
  alumna: { id: 'st-1', name: 'Sofía', lastName: 'Herrera', email: 's@prueba.mx', phone: null, birthDate: null, memberSince: null, image: null },
  sena: null, saldo: {} as Ficha['saldo'], paquete: PAQ, enFila: [], porEmpezar: [], clases: { proximas: [], pasadas: [] },
  salud: null, nota: null, puede: PUEDE, paquetesParaVender: [],
  // De la tarea 1: aquí no se usan.
  hoy: HOY, reglas: { abreDias: 7, ilimitadoPorDia: 1 }, abiertos: [], clasesTomadas: 0,
  ...o,
});
const sofia: PaqueteAjustable = { id: 'p-1', name: '12 clases', startsOn: '2026-11-20', expiresOn: '2026-12-14', quedan: 8, ilimitado: false, vencido: false };
const libre: PaqueteAjustable = { id: 'p-2', name: 'Ilimitado', startsOn: '2026-12-01', expiresOn: '2026-12-31', quedan: null, ilimitado: true, vencido: false };
/** Venció el 5 con clases sin usar: la ficha enseña 0 (C15, `ficha.ts`). */
const vencida: PaqueteAjustable = { ...sofia, expiresOn: '2026-12-05', quedan: 0, vencido: true, vencieron: 4 };

describe('copias de saldo.ts (lee la base: no se importa en el navegador)', () => {
  it('motivos, textos y tope son los del servidor', () => {
    expect(MOTIVOS_AJUSTAR_OPCIONES.map((m) => m.value)).toEqual([...MOTIVOS_AJUSTAR]);
    for (const m of MOTIVOS_AJUSTAR_OPCIONES) expect(m.label).toBe(MOTIVO_TEXTO[m.value]);
    expect(QUEDAN_TOPE).toBe(QUEDAN_MAX);
    expect(QUEDAN_FUERA_TEXTO).toBe(QUEDAN_FUERA);
    expect(FECHA_NO_EXISTE_TEXTO).toBe(FECHA_NO_EXISTE);
  });
  it('el `max` de la fecha es el tope del servidor: un año desde hoy (caso 6, 2026-12-12)', () => {
    expect(venceMaximo(sofia, HOY)).toBe(venceTope(HOY));
    expect(venceMaximo(sofia, HOY)).toBe('2027-12-09');
    // Si ya vence más lejos, su fecha: el campo no nace inválido.
    expect(venceMaximo({ expiresOn: '2028-03-01' }, HOY)).toBe('2028-03-01');
  });
  it('los días que se suman son los del dibujo (+3, +7, +15; p2-linea.js:243)', () => {
    expect(MAS_DIAS_OPCIONES.map((o) => o.label)).toEqual(['+3', '+7', '+15']);
  });
});

describe('paqueteParaAjustar', () => {
  it('el que usa, con lo que le queda; el Ilimitado sin cuenta', () => {
    expect(paqueteParaAjustar(ficha(), 'p-1')).toEqual({ tipo: 'si', p: sofia });
    const f = ficha({ paquete: { ...PAQ, id: 'p-2', name: 'Ilimitado', classes: null, quedan: null, startsOn: '2026-12-01', expiresOn: '2026-12-31' } });
    expect(paqueteParaAjustar(f, 'p-2')).toEqual({ tipo: 'si', p: libre });
  });
  it('uno por empezar sí, con lo que de verdad le queda (ya ajustado: 3 de 8); uno en fila no; sin permiso o que no existe, no', () => {
    const f = ficha({
      porEmpezar: [
        { id: 'p-3', name: '8 clases', classes: 8, startsOn: '2026-12-20', expiresOn: '2027-01-19', quedan: 3, circulos: [] },
        { id: 'p-5', name: 'Ilimitado', classes: null, startsOn: '2027-01-20', expiresOn: '2027-02-19', quedan: null, circulos: [] },
      ],
      enFila: [{ id: 'p-4', name: '12 clases', classes: 12, startsOn: '2026-12-15', expiresOn: '2027-01-14' }],
    });
    expect(paqueteParaAjustar(f, 'p-3')).toEqual({ tipo: 'si', p: { id: 'p-3', name: '8 clases', startsOn: '2026-12-20', expiresOn: '2027-01-19', quedan: 3, ilimitado: false, vencido: false } });
    expect(paqueteParaAjustar(f, 'p-5')).toEqual({ tipo: 'si', p: { id: 'p-5', name: 'Ilimitado', startsOn: '2027-01-20', expiresOn: '2027-02-19', quedan: null, ilimitado: true, vencido: false } });
    // La ficha no ofrece «Ajustar» en estos casos; su cara no está dibujada: la hoja no se abre.
    expect(paqueteParaAjustar(f, 'p-4')).toEqual({ tipo: 'no' });
    expect(paqueteParaAjustar(f, 'p-x')).toEqual({ tipo: 'no' });
    expect(paqueteParaAjustar(ficha({ puede: { ...PUEDE, ajustar: false } }), 'p-1')).toEqual({ tipo: 'no' });
  });
});

describe('el paquete vencido (respuesta 3 del 2026-12-09: las que no usó no regresan)', () => {
  it('arranca en 0, manda siempre `quedan` en cuanto algo cambia y «+N» cuenta desde hoy', () => {
    const f = ficha({ paquete: { ...PAQ, expiresOn: '2026-12-05', vencido: true, quedan: 0, vencieron: 4 } });
    expect(paqueteParaAjustar(f, 'p-1')).toEqual({ tipo: 'si', p: vencida });
    const e = estadoInicial(vencida);
    expect(cambiosDelAjuste(vencida, e)).toEqual({});
    const dias = masDias(e, vencida, '15', HOY);
    expect(dias.vence).toBe('2026-12-24');
    // Solo días: va también `quedan` (0); sin él, el servidor compara con su saldo real y le dejaría las que no usó.
    expect(cambiosDelAjuste(vencida, dias)).toEqual({ quedan: 0, vence: '2026-12-24' });
    expect(cambiosDelAjuste(vencida, darUna(e))).toEqual({ quedan: 1 });
    // Para revivirlo hacen falta clases y días: mientras falte algo, el botón apagado dice qué falta (grupo F, 2026-12-12).
    expect(botonAjustar(vencida, { ...dias, motivo: 'salud_viaje' }, HOY)).toEqual({ texto: 'Falta darle clases', listo: false });
    // El Ilimitado vencido no lleva cuenta: solo su fecha, también desde hoy.
    const libreVencido: PaqueteAjustable = { ...libre, expiresOn: '2026-12-05', vencido: true };
    expect(cambiosDelAjuste(libreVencido, masDias(estadoInicial(libreVencido), libreVencido, '3', HOY))).toEqual({ vence: '2026-12-12' });
  });
});

describe('lo que se toca', () => {
  it('− y + no salen de 0 a 200', () => {
    expect(quitarUna({ ...estadoInicial(sofia), quedan: 0 }).quedan).toBe(0);
    expect(darUna({ ...estadoInicial(sofia), quedan: 200 }).quedan).toBe(200);
    expect(darUna(estadoInicial(sofia)).quedan).toBe(9);
    expect(quitarUna(estadoInicial(sofia)).quedan).toBe(7);
    // El Ilimitado no tiene cuenta que mover.
    expect(darUna(estadoInicial(libre)).quedan).toBeNull();
  });
  it('+3, +7 y +15 cuentan desde el vencimiento de antes (no se suman entre sí); otra fecha suelta la opción', () => {
    const e = masDias(masDias(estadoInicial(sofia), sofia, '15', HOY), sofia, '7', HOY);
    expect(e).toMatchObject({ vence: '2026-12-21', mas: '7' });
    expect(otraFecha(e, '2026-12-10')).toMatchObject({ vence: '2026-12-10', mas: null });
  });
  it('solo manda lo que cambió; sin cambios o sin motivo, nada', () => {
    const e = estadoInicial(sofia);
    expect(cambiosDelAjuste(sofia, e)).toEqual({});
    expect(cambiosDelAjuste(sofia, darUna(e))).toEqual({ quedan: 9 });
    expect(cambiosDelAjuste(sofia, masDias(e, sofia, '3', HOY))).toEqual({ vence: '2026-12-17' });
    // Volver al número de antes es «sin cambio».
    expect(cambiosDelAjuste(sofia, quitarUna(darUna(e)))).toEqual({});
    expect(cambiosDelAjuste(libre, darUna(estadoInicial(libre)))).toEqual({});
    expect(entradaAjustar('st-1', sofia, darUna(e))).toBeNull();
    expect(entradaAjustar('st-1', sofia, { ...e, motivo: 'otro' })).toBeNull();
    expect(entradaAjustar('st-1', sofia, { ...darUna(e), motivo: 'correccion' })).toEqual({ studentId: 'st-1', packageId: 'p-1', quedan: 9, motivo: 'correccion', vio: { quedan: 8, vence: '2026-12-14' } });
  });
  it('bajar a 0 manda 0 (no es «sin cambio»)', () => {
    let e = estadoInicial(sofia);
    for (let i = 0; i < 8; i++) e = quitarUna(e);
    expect(entradaAjustar('st-1', sofia, { ...e, motivo: 'otro' })).toEqual({ studentId: 'st-1', packageId: 'p-1', quedan: 0, motivo: 'otro', vio: { quedan: 8, vence: '2026-12-14' } });
  });
  it('el Ilimitado nunca manda `quedan` (el servidor lo rechaza)', () => {
    const e = { ...masDias(estadoInicial(libre), libre, '7', HOY), motivo: 'cortesia' as const };
    expect(entradaAjustar('st-1', libre, e)).toEqual({ studentId: 'st-1', packageId: 'p-2', vence: '2027-01-07', motivo: 'cortesia', vio: { quedan: null, vence: '2026-12-31' } });
  });
});

describe('lo apartado, grupo F (dibujo aprobado el 2026-12-12)', () => {
  it('vencido: «Cambia algo primero», «Falta darle clases», «Falta darle días»; con las dos y el motivo, el resultado', () => {
    const e = estadoInicial(vencida);
    expect(botonAjustar(vencida, e, HOY)).toEqual({ texto: 'Cambia algo primero', listo: false });
    const dias = masDias(e, vencida, '7', HOY);
    expect(botonAjustar(vencida, dias, HOY)).toEqual({ texto: 'Falta darle clases', listo: false });
    const clases = darUna(darUna(e));
    expect(botonAjustar(vencida, clases, HOY)).toEqual({ texto: 'Falta darle días', listo: false });
    expect(botonAjustar(vencida, { ...clases, motivo: 'cortesia' }, HOY)).toEqual({ texto: 'Falta darle días', listo: false });
    // Una fecha del calendario que sigue antes de hoy: le siguen faltando días.
    expect(botonAjustar(vencida, otraFecha(clases, '2026-12-08'), HOY)).toEqual({ texto: 'Falta darle días', listo: false });
    // Hoy ya vale: vence al acabar el día.
    expect(botonAjustar(vencida, { ...otraFecha(clases, HOY), motivo: 'otro' }, HOY)).toEqual({ texto: 'Dejarle 2 clases, hasta el 9 dic', listo: true });
    const todo = { ...masDias(clases, vencida, '7', HOY), motivo: 'cortesia' as const };
    expect(botonAjustar(vencida, todo, HOY)).toEqual({ texto: 'Dejarle 2 clases, hasta el 16 dic', listo: true });
    expect(botonAjustar(vencida, { ...masDias(clases, vencida, '7', HOY), motivo: null }, HOY)).toEqual({ texto: 'Elige el motivo', listo: false });
  });
  it('vencido: la fecha dice «venció · sin cambio» y, con días, «vence · venció el 5 dic»; las clases, «tenía 0»', () => {
    const e = estadoInicial(vencida);
    expect(etiquetaVence(vencida, e)).toBe('venció · sin cambio');
    expect(etiquetaVence(vencida, masDias(e, vencida, '7', HOY))).toBe('vence · venció el 5 dic');
    expect(etiquetaClases(vencida, darUna(e))).toBe('clases · tenía 0');
  });
  it('vencido: las clases dicen cuántas se le vencieron, como el dibujo (grupo F, `f-vencido`; decidido el 2026-12-12)', () => {
    const e = estadoInicial(vencida);
    expect(etiquetaClases(vencida, e)).toBe('clases · se le vencieron 4');
    // Volver a 0 tras darle una: otra vez cuántas se le vencieron.
    expect(etiquetaClases(vencida, quitarUna(darUna(e)))).toBe('clases · se le vencieron 4');
    // Las usó todas: «sin cambio» (el dibujo no trae «se le vencieron 0»).
    const sinNinguna: PaqueteAjustable = { ...vencida, vencieron: 0 };
    expect(etiquetaClases(sinNinguna, estadoInicial(sinNinguna))).toBe('clases · sin cambio');
    // De una ficha sin el dato (no vencido), nunca lo dice.
    expect(etiquetaClases(sofia, estadoInicial(sofia))).toBe('clases · sin cambio');
  });
  it('el Ilimitado: solo la fecha y «Dejarlo hasta el …»', () => {
    const e = estadoInicial(libre);
    expect(botonAjustar(libre, e, HOY)).toEqual({ texto: 'Cambia algo primero', listo: false });
    expect(botonAjustar(libre, masDias(e, libre, '7', HOY), HOY)).toEqual({ texto: 'Elige el motivo', listo: false });
    expect(botonAjustar(libre, { ...masDias(e, libre, '7', HOY), motivo: 'salud_viaje' }, HOY)).toEqual({ texto: 'Dejarlo hasta el 7 ene', listo: true });
    expect(entradaAjustar('st-1', libre, { ...masDias(e, libre, '7', HOY), motivo: 'salud_viaje' })).toEqual({ studentId: 'st-1', packageId: 'p-2', vence: '2027-01-07', motivo: 'salud_viaje', vio: { quedan: null, vence: '2026-12-31' } });
    // Vencido, le faltan días mientras la fecha siga antes de hoy.
    const libreVencido: PaqueteAjustable = { ...libre, expiresOn: '2026-12-05', vencido: true };
    expect(botonAjustar(libreVencido, otraFecha(estadoInicial(libreVencido), '2026-12-07'), HOY)).toEqual({ texto: 'Falta darle días', listo: false });
    expect(botonAjustar(libreVencido, { ...masDias(estadoInicial(libreVencido), libreVencido, '3', HOY), motivo: 'otro' }, HOY)).toEqual({ texto: 'Dejarlo hasta el 12 dic', listo: true });
  });
});

describe('lo que dice', () => {
  it('el botón nombra el resultado, siempre con las clases y la fecha, como el dibujo (p2-linea.js:241)', () => {
    const e = estadoInicial(sofia);
    expect(botonAjustar(sofia, e, HOY)).toEqual({ texto: 'Cambia algo primero', listo: false });
    expect(botonAjustar(sofia, { ...e, motivo: 'otro' }, HOY)).toEqual({ texto: 'Cambia algo primero', listo: false });
    expect(botonAjustar(sofia, darUna(e), HOY)).toEqual({ texto: 'Elige el motivo', listo: false });
    expect(botonAjustar(sofia, { ...masDias(darUna(e), sofia, '7', HOY), motivo: 'cortesia' }, HOY)).toEqual({ texto: 'Dejarle 9 clases, hasta el 21 dic', listo: true });
    // Solo el número o solo la fecha: también las dos cosas (el dibujo: `'Dejarle ' + q + ' clases, hasta el ' + fc(v0 + di)`).
    expect(botonAjustar(sofia, { ...darUna(e), motivo: 'otro' }, HOY)).toEqual({ texto: 'Dejarle 9 clases, hasta el 14 dic', listo: true });
    expect(botonAjustar(sofia, { ...masDias(e, sofia, '3', HOY), motivo: 'otro' }, HOY)).toEqual({ texto: 'Dejarle 8 clases, hasta el 17 dic', listo: true });
    expect(botonAjustar(sofia, { ...e, quedan: 1, motivo: 'otro' }, HOY)).toEqual({ texto: 'Dejarle 1 clase, hasta el 14 dic', listo: true });
  });
  it('las etiquetas de los números (p2-linea.js:242-243)', () => {
    const e = estadoInicial(sofia);
    expect(etiquetaClases(sofia, e)).toBe('clases · sin cambio');
    expect(etiquetaClases(sofia, darUna(e))).toBe('clases · tenía 8');
    expect(etiquetaVence(sofia, e)).toBe('vence · sin cambio');
    expect(etiquetaVence(sofia, masDias(e, sofia, '7', HOY))).toBe('vence · era el 14 dic');
  });
  it('lo que revisa antes de mandar, con su campo', () => {
    const e = { ...estadoInicial(sofia), motivo: 'otro' as const };
    expect(revisarAjuste(sofia, { ...e, quedan: 201 })).toEqual({ field: 'quedan', message: 'Las clases van de 0 a 200.' });
    expect(revisarAjuste(sofia, { ...e, quedan: -1 })).toEqual({ field: 'quedan', message: 'Las clases van de 0 a 200.' });
    expect(revisarAjuste(sofia, { ...e, quedan: 2.5 })).toEqual({ field: 'quedan', message: 'Las clases van de 0 a 200.' });
    expect(revisarAjuste(sofia, { ...e, vence: '2026-02-30' })).toEqual({ field: 'vence', message: 'Esa fecha no existe.' });
    expect(revisarAjuste(sofia, { ...e, vence: '2026-11-19' })).toEqual({ field: 'vence', message: 'No puede vencer antes de empezar.' });
    expect(revisarAjuste(sofia, { ...e, vence: '2026-11-20' })).toBeNull();
    expect(revisarAjuste(sofia, darUna(e))).toBeNull();
  });
  it('«Listo» dice lo del paquete ajustado (p2-linea.js:240), no el total de sus paquetes', () => {
    // Con otro de 12 en fila, el `quedan` del servidor diría 21 (`clasesQuedan`): no entra. Van las que se mandaron o, si
    // solo cambió la fecha, las que tenía; la fecha, la del servidor (la de ese paquete).
    const f = ficha({ enFila: [{ id: 'p-4', name: '12 clases', classes: 12, startsOn: '2026-12-15', expiresOn: '2027-01-14' }] });
    expect(paqueteParaAjustar(f, 'p-1')).toEqual({ tipo: 'si', p: { ...sofia, sigue: { clases: 12 } } });
    const e = { ...masDias(darUna(estadoInicial(sofia)), sofia, '7', HOY), motivo: 'cortesia' as const };
    expect(textoAjustado('Sofía', sofia, entradaAjustar('st-1', sofia, e)!, '2026-12-21')).toBe('Listo. Sofía tiene 9 clases, hasta el 21 dic.');
    expect(textoAjustado('Sofía', sofia, { vence: '2026-12-21' }, '2026-12-21')).toBe('Listo. Sofía tiene 8 clases, hasta el 21 dic.');
    expect(textoAjustado('Sofía', sofia, { quedan: 1 }, '2026-12-14')).toBe('Listo. Sofía tiene 1 clase, hasta el 14 dic.');
    expect(textoAjustado('Sofía', vencida, { quedan: 0, vence: '2026-12-24' }, '2026-12-24')).toBe('Listo. Sofía tiene 0 clases, hasta el 24 dic.');
  });
  it('«Deshacer» solo si el servidor dice que se puede (C7: si movió la fila, no)', () => {
    const r = { adjustmentId: 'aj-1', puedeDeshacer: true, quedan: 21, vence: '2026-12-21' };
    expect(avisoAjustado('Sofía', sofia, { quedan: 9 }, r)).toEqual({ texto: 'Listo. Sofía tiene 9 clases, hasta el 21 dic.', deshacer: { adjustmentId: 'aj-1' } });
    expect(avisoAjustado('Sofía', sofia, { quedan: 9 }, { ...r, puedeDeshacer: false }).deshacer).toBeNull();
  });
  it('tras la red caída, «No cambiaste nada.» quiere decir que el primer envío sí se guardó', () => {
    expect(yaSeHabiaAjustado('No cambiaste nada.', true)).toBe(true);
    expect(yaSeHabiaAjustado('No cambiaste nada.', false)).toBe(false);
    expect(yaSeHabiaAjustado('No puede vencer antes de empezar.', true)).toBe(false);
  });
});

describe('la fecha de Ajustar (caso 14 del dinero, aprobado el 2026-12-12)', () => {
  it('el año junto a la fecha grande, solo si no es este año (B)', () => {
    expect(fechaGrande('2026-12-19', HOY)).toEqual({ dia: '19 dic', ano: null });
    expect(fechaGrande('2027-01-12', HOY)).toEqual({ dia: '12 ene', ano: '2027' });
    expect(fechaGrande('2025-12-10', HOY)).toEqual({ dia: '10 dic', ano: '2025' });
  });
  it('más de un año desde hoy: lo dice en cuanto la elige y el botón se apaga con «Cambia la fecha» (A); justo un año, sí', () => {
    expect(textoVenceMuyLejos(HOY)).toBe('Lo más lejos que puede vencer es el 9 dic 2027, a un año de hoy.');
    // El servidor dice lo mismo.
    expect(venceMuyLejosTexto(HOY)).toBe(textoVenceMuyLejos(HOY));
    const lejos = { ...otraFecha(estadoInicial(sofia), '2028-01-12'), motivo: 'salud_viaje' as const };
    expect(venceMuyLejos(sofia, lejos, HOY)).toBe(true);
    expect(botonAjustar(sofia, lejos, HOY)).toEqual({ texto: 'Cambia la fecha', listo: false });
    const justo = { ...otraFecha(estadoInicial(sofia), '2027-12-09'), motivo: 'salud_viaje' as const };
    expect(venceMuyLejos(sofia, justo, HOY)).toBe(false);
    expect(botonAjustar(sofia, justo, HOY)).toEqual({ texto: 'Dejarle 8 clases, hasta el 9 dic', listo: true });
    // Uno que ya vencía más lejos (no debería haberlo): si la fecha no cambia, no avisa (como el servidor).
    const lejano = { ...sofia, expiresOn: '2028-03-01' };
    expect(venceMuyLejos(lejano, estadoInicial(lejano), HOY)).toBe(false);
  });
});

describe('con otro paquete en fila: dejar este en 0 o vencido (caso 13 del dinero, opción B, aprobada el 2026-12-12)', () => {
  const conFila = ficha({ enFila: [{ id: 'p-4', name: '12 clases', classes: 12, startsOn: '2026-12-15', expiresOn: '2027-01-14' }] });
  const p = (paqueteParaAjustar(conFila, 'p-1') as { tipo: 'si'; p: PaqueteAjustable }).p;
  it('sabe cuántas clases trae el que sigue; sin otro en fila, no', () => {
    expect(p.sigue).toEqual({ clases: 12 });
    expect(paqueteParaAjustar(ficha(), 'p-1')).toEqual({ tipo: 'si', p: sofia });
  });
  it('en 0 clases o con una fecha que ya pasó: el renglón del dibujo; si no, nada', () => {
    let e = estadoInicial(p);
    for (let i = 0; i < 8; i++) e = quitarUna(e);
    expect(avisoDelQueSigue(p, e, HOY)).toBe('Con 0 clases, este se acaba y empieza el de 12.');
    expect(avisoDelQueSigue(p, otraFecha(estadoInicial(p), '2026-12-08'), HOY)).toBe('Con esa fecha, este se vence y empieza el de 12.');
    // Hoy todavía vale (`coversDate`): no se vence.
    expect(avisoDelQueSigue(p, otraFecha(estadoInicial(p), HOY), HOY)).toBeNull();
    expect(avisoDelQueSigue(p, quitarUna(estadoInicial(p)), HOY)).toBeNull();
    expect(avisoDelQueSigue(p, estadoInicial(p), HOY)).toBeNull();
    // Sin otro en fila, o si el que sigue es un Ilimitado (el dibujo no lo trae): nada.
    expect(avisoDelQueSigue(sofia, otraFecha(estadoInicial(sofia), '2026-12-08'), HOY)).toBeNull();
    expect(avisoDelQueSigue({ ...p, sigue: { clases: null } }, otraFecha(estadoInicial(p), '2026-12-08'), HOY)).toBeNull();
  });
  it('uno por empezar no trae al que sigue (la fila espera al que usa)', () => {
    const f = ficha({ ...conFila, porEmpezar: [{ id: 'p-3', name: '8 clases', classes: 8, startsOn: '2026-12-20', expiresOn: '2027-01-19', quedan: 3, circulos: [] }] });
    expect((paqueteParaAjustar(f, 'p-3') as { tipo: 'si'; p: PaqueteAjustable }).p.sigue).toBeUndefined();
  });
});

describe('su paquete cambió con la hoja abierta (caso 16 del dinero, opción A, aprobada el 2026-12-12)', () => {
  it('lo que se manda lleva siempre lo que vio al abrir', () => {
    const e = { ...darUna(estadoInicial(sofia)), motivo: 'correccion' as const };
    expect(entradaAjustar('st-1', sofia, e)).toMatchObject({ quedan: 9, vio: { quedan: 8, vence: '2026-12-14' } });
    expect(entradaAjustar('st-1', libre, { ...masDias(estadoInicial(libre), libre, '7', HOY), motivo: 'otro' })).toMatchObject({ vio: { quedan: null, vence: '2026-12-31' } });
  });
  it('se pone al día sola: lo movido se borra, el motivo se queda, el botón pide cambiar algo; la caja dice cuántas tenía', () => {
    const movido = { ...masDias(darUna(estadoInicial(sofia)), sofia, '7', HOY), motivo: 'correccion' as const };
    const ahora = { ...sofia, quedan: 7 };
    const e = alDiaTrasCambio(ahora, movido);
    expect(e).toEqual({ quedan: 7, vence: '2026-12-14', mas: null, motivo: 'correccion' });
    expect(botonAjustar(ahora, e, HOY)).toEqual({ texto: 'Cambia algo primero', listo: false });
    expect(etiquetaAlAbrir(sofia)).toBe('clases · al abrir tenía 8');
  });
  it('cuando cambió la fecha (opción A, aprobada el 2026-12-13): «al abrir vencía el 14 dic», sin «vence ·»; el año solo si no es este', () => {
    expect(etiquetaVenciaAlAbrir(sofia, HOY)).toBe('al abrir vencía el 14 dic');
    expect(etiquetaVenciaAlAbrir({ expiresOn: '2027-01-12' }, HOY)).toBe('al abrir vencía el 12 ene 2027');
  });
  it('qué caja va en tierra: solo la que cambió; si cambiaron las dos, las dos; la otra, null (en blanco, «sin cambio»)', () => {
    expect(cajasTrasCambio(sofia, { ...sofia, quedan: 7 }, HOY)).toEqual({ clases: 'clases · al abrir tenía 8', vence: null });
    expect(cajasTrasCambio(sofia, { ...sofia, expiresOn: '2026-12-21' }, HOY)).toEqual({ clases: null, vence: 'al abrir vencía el 14 dic' });
    expect(cajasTrasCambio(sofia, { ...sofia, quedan: 7, expiresOn: '2026-12-21' }, HOY)).toEqual({ clases: 'clases · al abrir tenía 8', vence: 'al abrir vencía el 14 dic' });
    expect(cajasTrasCambio(sofia, sofia, HOY)).toEqual({ clases: null, vence: null });
  });
});

import { describe, expect, it } from 'vitest';
import {
  MIENTRAS_LO_VEIAS,
  NO_SE_CARGO,
  TEXTO_LISTO_NOMBRE,
  YA_LO_SACARON,
  apoyoAlAgregar,
  botonNombre,
  conMayuscula,
  detalleReformer,
  estadoHojaSacar,
  lugaresEtiqueta,
  reservasEtiqueta,
  resumenSalon,
  sePuedeDeshacer,
  textoDelCambio,
  textoListoDentro,
  textoListoFuera,
  textoListoNuevo,
} from '@/app/panel/ajustes/reformers/logica';
import * as marca from '@/lib/ajustes/marca';
import type { ReformerFuera } from '@/lib/booking/reformer-fuera';
import * as servidor from '@/lib/equipo/reformers';
import type { FilaNoCabe, PreviaSacar, ReformerVista } from '@/lib/equipo/reformers';

const r = (number: number, label: string, inUse = true, reservas = 0): ReformerVista => ({ id: `r${number}`, number, label, inUse, reservas, marca: `m${number}` });
const CINCO = [r(1, 'junto a la entrada'), r(2, 'cerca de la entrada'), r(3, 'al centro del salón'), r(4, 'cerca del ventanal', true, 3), r(5, 'junto al ventanal')];

type Lista = Extract<PreviaSacar, { estado: 'lista' }>;
const HOY: FilaNoCabe = { bookingId: 'b1', cuando: 'Hoy · 7:00 PM', alumna: 'Renata M.' };
const LUN: FilaNoCabe = { bookingId: 'b2', cuando: 'Lun 14 dic · 8:00 AM', alumna: 'Paola S.' };
/** Una vista previa: `pasan` y las filas que se cancelan; `reservas` es la suma. */
const lista = (pasan: number, noCaben: FilaNoCabe[], o: { lugares?: number; ilimitadas?: number } = {}): Lista => ({
  estado: 'lista',
  reservas: pasan + noCaben.length,
  pasan,
  cancelan: noCaben.length,
  ilimitadas: o.ilimitadas ?? 0,
  lugares: o.lugares ?? 4,
  noCaben,
  apartadosFuera: [],
  visto: 'v',
});
const fila = (i: number): FilaNoCabe => ({ bookingId: `x${i}`, cuando: 'Sáb 12 dic · 9:00 AM', alumna: null });

describe('los reformers (C3)', () => {
  it('los textos que la pantalla repite son los del servidor', () => {
    expect(YA_LO_SACARON).toBe(servidor.YA_LO_SACARON);
    expect(MIENTRAS_LO_VEIAS).toBe(marca.MIENTRAS_LO_VEIAS);
    expect(NO_SE_CARGO).toBe('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
  });

  it('el salón: cuántos en uso y cuántos guardados', () => {
    expect(resumenSalon({ reformers: CINCO, enUso: 5 })).toBe('5 en uso');
    expect(resumenSalon({ reformers: CINCO, enUso: 4 })).toBe('4 en uso · 1 guardado');
    expect(resumenSalon({ reformers: CINCO, enUso: 3 })).toBe('3 en uso · 2 guardados');
  });

  it('cada renglón: dónde está con mayúscula, y «guardado» si está fuera de uso', () => {
    expect(conMayuscula('junto al ventanal')).toBe('Junto al ventanal');
    expect(detalleReformer(r(4, 'cerca del ventanal'))).toBe('Cerca del ventanal');
    expect(detalleReformer(r(4, 'cerca del ventanal', false))).toBe('Cerca del ventanal · guardado');
  });

  it('las etiquetas de los números, en singular y en plural', () => {
    expect([reservasEtiqueta(1), reservasEtiqueta(3), lugaresEtiqueta(1), lugaresEtiqueta(4)]).toEqual(['reserva por venir', 'reservas por venir', 'lugar por clase', 'lugares por clase']);
  });

  it('la hoja «¿Sacar de uso…?»: todas caben (a), una sola (e3-una) y ninguna reserva (c)', () => {
    // a
    expect(estadoHojaSacar(4, lista(3, []))).toEqual({
      tipo: 'lista',
      titulo: '¿Sacar de uso el reformer 4?',
      numeros: [
        { icono: 'boleto', valor: 3, etiqueta: 'reservas por venir' },
        { icono: 'users', valor: 4, etiqueta: 'lugares por clase' },
      ],
      filas: [],
      apartados: [],
      apoyo: { icono: 'chat', texto: 'Las pasamos a otro reformer y les avisamos.' },
      boton: 'Sí, sacarlo de uso',
    });
    // e3-una · cabe y dos (quedan dos en uso: 1 lugar por clase)
    const cabe = estadoHojaSacar(4, lista(1, []));
    expect(cabe.tipo === 'lista' && [cabe.numeros, cabe.apoyo, cabe.boton]).toEqual([
      [
        { icono: 'boleto', valor: 1, etiqueta: 'reserva por venir' },
        { icono: 'users', valor: 4, etiqueta: 'lugares por clase' },
      ],
      { icono: 'chat', texto: 'La pasamos a otro reformer y le avisamos.' },
      'Sí, sacarlo de uso',
    ]);
    const dos = estadoHojaSacar(4, lista(1, [], { lugares: 1 }));
    expect(dos.tipo === 'lista' && dos.numeros[1]).toEqual({ icono: 'users', valor: 1, etiqueta: 'lugar por clase' });
    // c
    const c = estadoHojaSacar(4, lista(0, []));
    expect(c.tipo === 'lista' && [c.numeros[0], c.apoyo, c.boton]).toEqual([
      { icono: 'boleto', valor: 0, etiqueta: 'reservas por venir' },
      { icono: 'ren', texto: 'Lo vuelves a poner cuando quieras.' },
      'Sí, sacarlo de uso',
    ]);
  });

  it('la hoja: algunas no caben (b, bm, e3-una pasa y cero)', () => {
    expect(estadoHojaSacar(4, lista(2, [HOY]))).toEqual({
      tipo: 'lista',
      titulo: '¿Sacar de uso el reformer 4?',
      numeros: [
        { icono: 'pasa', valor: 2, etiqueta: 'pasan a otro reformer' },
        { icono: 'cancela', valor: 1, etiqueta: 'se cancela' },
      ],
      filas: [HOY],
      apartados: [],
      apoyo: { icono: 'chat', texto: 'Le avisamos y se le regresa la clase.' },
      boton: 'Sí, sacarlo y cancelar 1',
    });
    const bm = estadoHojaSacar(4, lista(4, [HOY, fila(1), fila(2), fila(3), fila(4)]));
    expect(bm.tipo === 'lista' && [bm.numeros, bm.apoyo.texto, bm.boton, bm.filas.length]).toEqual([
      [
        { icono: 'pasa', valor: 4, etiqueta: 'pasan a otro reformer' },
        { icono: 'cancela', valor: 5, etiqueta: 'se cancelan' },
      ],
      'Les avisamos y se les regresa la clase.',
      'Sí, sacarlo y cancelar 5',
      5,
    ]);
    const pasa = estadoHojaSacar(4, lista(1, [HOY]));
    expect(pasa.tipo === 'lista' && pasa.numeros.map((n) => `${n.valor} ${n.etiqueta}`)).toEqual(['1 pasa a otro reformer', '1 se cancela']);
    // Los dos números se ven siempre, aunque uno sea 0.
    const cero = estadoHojaSacar(4, lista(0, [HOY]));
    expect(cero.tipo === 'lista' && cero.numeros.map((n) => `${n.valor} ${n.etiqueta}`)).toEqual(['0 pasan a otro reformer', '1 se cancela']);
  });

  it('la hoja: los apartados mientras pagan que no caben van al final de la lista; ni los números ni el botón los cuentan (T7)', () => {
    const apartado = { id: 'h1', alumna: 'Sofía Martínez', cuando: 'Hoy · 9:00 AM', hasta: new Date('2026-12-09T15:02:00Z') };
    const sin = estadoHojaSacar(4, lista(2, [HOY]));
    const con = estadoHojaSacar(4, { ...lista(2, [HOY]), apartadosFuera: [apartado] });
    expect(con.tipo === 'lista' && con.apartados).toEqual([apartado]);
    expect(con.tipo === 'lista' && sin.tipo === 'lista' && [con.numeros, con.apoyo, con.boton, con.filas]).toEqual([sin.numeros, sin.apoyo, sin.boton, sin.filas]);
  });

  it('la hoja: las que se cancelan tienen Ilimitado (no se les regresa clase)', () => {
    const texto = (p: Lista) => {
      const h = estadoHojaSacar(4, p);
      return h.tipo === 'lista' ? h.apoyo.texto : null;
    };
    expect(texto(lista(2, [HOY], { ilimitadas: 1 }))).toBe('Le avisamos.');
    expect(texto(lista(4, [HOY, fila(1), fila(2)], { ilimitadas: 3 }))).toBe('Les avisamos.');
    expect(texto(lista(4, [HOY, fila(1), fila(2)], { ilimitadas: 2 }))).toBe('Les avisamos y se les regresa la clase.');
  });

  it('la hoja: es el único en uso (d) y ya lo sacaron (h2), con «Entendido»', () => {
    expect(estadoHojaSacar(4, { estado: 'unico' })).toEqual({ tipo: 'aviso', titulo: 'El reformer 4 es el único en uso', bajoTitulo: 'Pon otro en uso primero.', error: null });
    expect(estadoHojaSacar(4, { estado: 'fuera' })).toEqual({ tipo: 'aviso', titulo: '¿Sacar de uso el reformer 4?', bajoTitulo: null, error: 'Alguien más ya lo sacó de uso.' });
  });

  it('cambió mientras lo veía: dos frases, qué cambió y cómo queda', () => {
    const antes = lista(2, [HOY]);
    const M = MIENTRAS_LO_VEIAS;
    // h, el dibujado en la vuelta 2: una reserva más en él
    expect(textoDelCambio(lista(1, [HOY]), lista(1, [HOY, LUN]), M)).toBe('Entró otra reserva. Ahora se cancelan 2.');
    // las mismas reservas en él, pero su clase se llenó en otro reformer
    expect(textoDelCambio(antes, lista(1, [HOY, LUN]), M)).toBe('Cambiaron los lugares. Ahora se cancelan 2.');
    // los cinco del grupo F
    expect(textoDelCambio(antes, lista(2, [HOY, LUN, fila(1)]), M)).toBe('Entraron 2 reservas. Ahora se cancelan 3.');
    expect(textoDelCambio(antes, lista(2, []), M)).toBe('Hay una reserva menos. Ahora todas caben en otro reformer.');
    expect(textoDelCambio(lista(0, [HOY]), lista(0, []), M)).toBe('Hay una reserva menos. Ya no tiene reservas por venir.');
    expect(textoDelCambio(lista(3, []), lista(2, [HOY], { lugares: 3 }), M)).toBe('Cambiaron los lugares. Ahora se cancela 1.');
    expect(textoDelCambio(antes, lista(2, [LUN]), M)).toBe('Alguien cambió esto mientras lo veías.');
    // Solo cambiaron los lugares por clase: nada nuevo que decir con «Ahora…» (desde c, nunca tuvo; desde a, siguen cabiendo).
    expect(textoDelCambio(lista(0, []), lista(0, [], { lugares: 3 }), M)).toBe('Alguien cambió esto mientras lo veías.');
    expect(textoDelCambio(lista(3, []), lista(3, [], { lugares: 3 }), M)).toBe('Alguien cambió esto mientras lo veías.');
    expect(textoDelCambio(antes, lista(2, [HOY], { lugares: 3 }), M)).toBe('Alguien cambió esto mientras lo veías.');
    // y los demás del plan
    expect(textoDelCambio(lista(5, [HOY]), lista(2, [HOY]), M)).toBe('Hay 3 reservas menos. Ahora se cancela 1.');
    expect(textoDelCambio(lista(2, [HOY, LUN]), lista(1, [HOY]), M)).toBe('Hay 2 reservas menos. Ahora se cancela 1.');
    // ya lo sacaron o es el único: lo dice la hoja misma (h2 y d)
    expect(textoDelCambio(antes, { estado: 'fuera' }, YA_LO_SACARON)).toBeNull();
    expect(textoDelCambio(antes, { estado: 'unico' }, servidor.ULTIMO_EN_USO)).toBeNull();
  });

  it('el aviso de después (ga, gb, gc y los cinco que faltaban) y cuándo se puede deshacer', () => {
    const f = (movidas: number, canceladas: number) => ({ movidas, canceladas, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(textoListoFuera(4, f(3, 0))).toBe('Listo. Las 3 reservas pasaron a otro reformer.');
    expect(textoListoFuera(4, f(2, 1))).toBe('Listo. 2 reservas pasaron a otro reformer y 1 se canceló.');
    expect(textoListoFuera(4, f(0, 0))).toBe('Listo. El reformer 4 quedó guardado.');
    expect(textoListoFuera(4, f(1, 0))).toBe('Listo. La reserva pasó a otro reformer.');
    expect(textoListoFuera(4, f(0, 1))).toBe('Listo. La reserva se canceló.');
    expect(textoListoFuera(4, f(0, 3))).toBe('Listo. Las 3 reservas se cancelaron.');
    expect(textoListoFuera(4, f(1, 2))).toBe('Listo. 1 reserva pasó a otro reformer y 2 se cancelaron.');
    expect(textoListoFuera(4, f(1, 1))).toBe('Listo. 1 reserva pasó a otro reformer y 1 se canceló.');
    expect(sePuedeDeshacer(f(0, 0))).toBe(true);
    // Las ofertas de la lista de espera no cuentan (plan, duda 6).
    const conOfertas: ReformerFuera = { ...f(0, 0), ofertasMovidas: 2 };
    expect(sePuedeDeshacer(conOfertas)).toBe(true);
    expect(sePuedeDeshacer(f(1, 0))).toBe(false);
    expect(sePuedeDeshacer(f(0, 1))).toBe(false);
  });

  it('los otros «Listo» (p3-linea.js:158-162)', () => {
    expect(textoListoDentro(4)).toBe('Listo. El reformer 4 ya se puede reservar.');
    expect(textoListoNuevo(6, 0)).toBe('Listo. Ya son 6 reformers.');
    expect(textoListoNuevo(5, 1)).toBe('Listo. Ya son 5 reformers en uso.');
    expect(TEXTO_LISTO_NOMBRE).toBe('Listo. Ya se ve así al elegir lugar.');
  });

  it('agregar: cuántos lugares por clase', () => {
    expect(apoyoAlAgregar({ enUso: 5 })).toEqual(['Cada clase pasa de 5 a 6 lugares.']);
  });

  it('cambiar dónde está: igual (sin contar espacios en las orillas) no se guarda', () => {
    expect(botonNombre('junto al ventanal', ' junto al ventanal ')).toEqual({ texto: 'Cambia algo primero', apagado: true });
    expect(botonNombre('junto al ventanal', 'junto al espejo')).toEqual({ texto: 'Guardar', apagado: false });
  });
});

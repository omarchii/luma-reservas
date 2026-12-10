import { describe, expect, it } from 'vitest';
import {
  LUGAR_MAX,
  TEXTO_LISTO_NOMBRE,
  ULTIMO_EN_USO,
  apoyoAlAgregar,
  apoyoAlSacar,
  botonNombre,
  conMayuscula,
  detalleReformer,
  errorAlSacar,
  lugaresEtiqueta,
  lugaresSin,
  reservasEtiqueta,
  resumenSalon,
  textoListoDentro,
  textoListoFuera,
  textoListoNuevo,
} from '@/app/panel/ajustes/reformers/logica';
import * as servidor from '@/lib/equipo/reformers';
import type { ReformerVista } from '@/lib/equipo/reformers';

const r = (number: number, label: string, inUse = true, reservas = 0): ReformerVista => ({ id: `r${number}`, number, label, inUse, reservas, marca: `m${number}` });
const CINCO = [r(1, 'junto a la entrada'), r(2, 'cerca de la entrada'), r(3, 'al centro del salón'), r(4, 'cerca del ventanal', true, 3), r(5, 'junto al ventanal')];

describe('los reformers (C3)', () => {
  it('los textos que la pantalla repite son los del servidor', () => {
    expect(ULTIMO_EN_USO).toBe(servidor.ULTIMO_EN_USO);
    expect(LUGAR_MAX).toBe(servidor.LUGAR_MAX);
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

  it('sacar de uso: el renglón solo con reservas; el único en uso, con su error de una vez', () => {
    expect(apoyoAlSacar(r(4, 'x', true, 3))).toEqual(['A cada una se le avisa para que elija otro lugar.']);
    expect(apoyoAlSacar(r(4, 'x', true, 0))).toEqual([]);
    expect(errorAlSacar({ enUso: 1 }, r(1, 'x'))).toBe(ULTIMO_EN_USO);
    expect(errorAlSacar({ enUso: 2 }, r(1, 'x'))).toBeNull();
    expect(lugaresSin({ enUso: 5 }, r(4, 'x'))).toBe(4);
    // Otra persona ya lo sacó mientras la hoja estaba abierta: ya no se resta otra vez.
    expect(lugaresSin({ enUso: 4 }, r(4, 'x', false))).toBe(4);
    expect([reservasEtiqueta(1), reservasEtiqueta(3), lugaresEtiqueta(1), lugaresEtiqueta(4)]).toEqual(['reserva por venir', 'reservas por venir', 'lugar por clase', 'lugares por clase']);
  });

  it('los «Listo» (p3-linea.js:158-162)', () => {
    expect(textoListoFuera(4, { canceladas: 0 })).toBe('Listo. El reformer 4 ya no se puede reservar.');
    expect(textoListoFuera(4, { canceladas: 1 })).toBe('Listo. El reformer 4 ya no se puede reservar. A una alumna se le canceló por falta de lugar y se le regresó la clase.');
    expect(textoListoFuera(4, { canceladas: 2 })).toBe('Listo. El reformer 4 ya no se puede reservar. Se cancelaron 2 reservas por falta de lugar y a cada alumna se le regresó su clase.');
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

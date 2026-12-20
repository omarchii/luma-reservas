import { describe, expect, it } from 'vitest';
import { FORMAS_EN_LINEA } from '@/lib/dinero/reglas';
import {
  ORDEN_FORMAS,
  bajoMinutos,
  botonFormas,
  botonMinutos,
  controlesMinutos,
  minutosReductor,
  formasTexto,
  listoFormas,
  pasoMinutos,
  pastillasFormas,
  tocanLasFormas,
  topeTexto,
} from '@/lib/panel/ajustes/cobro-en-linea';

/* H9, lo puro de «Cobro en línea» (dibujo aprobado el 2026-12-20, 1797790293-4a3b; `p16b.js`, `p16cob`). */

describe('las formas de pago', () => {
  it('el orden copiado es el de FORMAS_EN_LINEA', () => {
    expect(ORDEN_FORMAS).toEqual(FORMAS_EN_LINEA);
  });
  it('el valor del renglón (p16fj)', () => {
    expect(formasTexto([])).toBe('Ninguna');
    expect(formasTexto(['tarjeta'])).toBe('Tarjeta');
    expect(formasTexto(['apple_pay', 'tarjeta'])).toBe('Tarjeta y Apple Pay');
    expect(formasTexto(['tarjeta', 'apple_pay', 'google_pay'])).toBe('Tarjeta y 2 más');
  });
  it('se tocan con más de una que ofrecer, o con ninguna elegida', () => {
    expect(tocanLasFormas(['tarjeta'], ['tarjeta'])).toBe(false);
    expect(tocanLasFormas(['tarjeta'], [])).toBe(true);
    expect(tocanLasFormas(['tarjeta', 'spei'], ['tarjeta'])).toBe(true);
    // Sin pasarela no hay nada que elegir: no se abre una hoja vacía.
    expect(tocanLasFormas([], [])).toBe(false);
    // Con una elegida que Conekta ya no ofrece, sí: para quitarla.
    expect(tocanLasFormas(['tarjeta'], ['tarjeta', 'spei'])).toBe(true);
  });
  it('las pastillas: las que ofrece y, al final, la elegida que ya no', () => {
    expect(pastillasFormas(['tarjeta', 'apple_pay', 'google_pay'], ['spei', 'tarjeta'])).toEqual(['tarjeta', 'apple_pay', 'google_pay', 'spei']);
  });
  it('el botón de la hoja', () => {
    const ofrece = ['tarjeta', 'apple_pay', 'google_pay', 'spei'] as const;
    expect(botonFormas(['tarjeta', 'apple_pay'], ['tarjeta', 'apple_pay'], [...ofrece])).toEqual({ texto: 'Cambia alguna primero', puede: false });
    expect(botonFormas(['tarjeta'], [], [...ofrece])).toEqual({ texto: 'Deja al menos una', puede: false });
    // Sin ninguna elegida y sin tocar nada (`sinf`, como abre): primero «Cambia alguna primero» (p16b.js: `abre` antes que `tope`).
    expect(botonFormas([], [], [...ofrece])).toEqual({ texto: 'Cambia alguna primero', puede: false });
    expect(botonFormas(['tarjeta'], ['tarjeta', 'apple_pay', 'google_pay'], [...ofrece])).toEqual({ texto: 'Guardar 3 formas', puede: true });
    expect(botonFormas([], ['tarjeta'], [...ofrece])).toEqual({ texto: 'Guardar', puede: true });
    expect(botonFormas(['tarjeta'], ['tarjeta', 'spei'], ['tarjeta', 'apple_pay'])).toEqual({ texto: 'Guardar', puede: false });
  });
  it('el «Listo»', () => {
    expect(listoFormas(['google_pay', 'tarjeta', 'apple_pay'])).toBe('Listo. Ya se puede pagar con tarjeta, Apple Pay y Google Pay.');
  });
});

describe('los minutos, de 5 en 5', () => {
  it('el pago va de 15 a 60 y nunca baja del lugar', () => {
    expect(pasoMinutos('cobro', 30, 10, 1)).toBe(35);
    expect(pasoMinutos('cobro', 60, 10, 1)).toBeNull();
    expect(pasoMinutos('cobro', 15, 10, -1)).toBeNull();
    expect(pasoMinutos('cobro', 25, 20, -1)).toBe(20);
    expect(pasoMinutos('cobro', 20, 20, -1)).toBeNull();
  });
  it('el lugar va de 5 a 20 y nunca pasa del pago', () => {
    expect(pasoMinutos('lugar', 10, 30, 1)).toBe(15);
    expect(pasoMinutos('lugar', 20, 30, 1)).toBeNull();
    expect(pasoMinutos('lugar', 5, 30, -1)).toBeNull();
    expect(pasoMinutos('lugar', 15, 15, 1)).toBeNull();
  });
  it('el renglón del tope, solo cuando lo pone el otro número', () => {
    expect(topeTexto('cobro', 20, 20)).toBe('No puede ser menos que el lugar apartado: 20\u00a0min.');
    expect(topeTexto('cobro', 15, 10)).toBeNull();
    expect(topeTexto('cobro', 30, 20)).toBeNull();
    expect(topeTexto('lugar', 15, 15)).toBe('No puede pasar del tiempo para pagar: 15\u00a0min.');
    expect(topeTexto('lugar', 20, 30)).toBeNull();
  });
  it('el botón y lo de bajo el número', () => {
    expect(botonMinutos(30, 30)).toBeNull();
    expect(botonMinutos(45, 30)).toBe('Dejarlo en 45 min');
    expect(bajoMinutos(30, 30)).toBe('Como está hoy');
    expect(bajoMinutos(45, 30)).toBe('Hoy: 30 min');
  });
});

describe('la hoja de los minutos: sus «−», «+» y su botón (`p16cob`, hp «choque»)', () => {
  it('sin choque: los topes de siempre y el botón con el número', () => {
    expect(controlesMinutos('cobro', 45, 30, 10, false)).toEqual({ menos: 40, mas: 50, boton: 'Dejarlo en 45 min' });
    expect(controlesMinutos('cobro', 30, 30, 10, false)).toEqual({ menos: 25, mas: 35, boton: null });
    expect(controlesMinutos('lugar', 15, 10, 15, false)).toEqual({ menos: 10, mas: null, boton: 'Dejarlo en 15 min' });
    // Fuera de lo que deja el otro (el otro cambió y ya llegó): apagado.
    expect(controlesMinutos('lugar', 20, 10, 15, false)).toEqual({ menos: 15, mas: null, boton: null });
  });
  it('tras el choque, antes de que llegue el otro número: el paso hacia el otro y el botón, apagados', () => {
    // Pago en 15 y el lugar ya dura 20 (aquí aún dice 10): «−» apagado.
    expect(controlesMinutos('cobro', 25, 30, 10, true)).toEqual({ menos: null, mas: 30, boton: null });
    // Lugar en 15 y el pago ya es de 15 (aquí aún dice 30): «+» apagado.
    expect(controlesMinutos('lugar', 15, 10, 30, true)).toEqual({ menos: 10, mas: null, boton: null });
  });
  it('tras el choque, con el otro número ya leído: el tope nuevo manda', () => {
    expect(controlesMinutos('cobro', 15, 30, 20, true)).toEqual({ menos: null, mas: 20, boton: null });
    expect(controlesMinutos('lugar', 20, 10, 15, true)).toEqual({ menos: 15, mas: null, boton: null });
  });
});

describe('la hoja de los minutos: el choque se queda hasta que cambie el número (`minutosReductor`, lo que usa la hoja)', () => {
  const inicio = { valor: 30, choque: false };
  it('cambiar el número', () => {
    expect(minutosReductor(inicio, { tipo: 'cambia', valor: 35 })).toEqual({ valor: 35, choque: false });
  });
  it('el choque apaga (sin mover el número) y cambiar el número lo suelta', () => {
    const chocada = minutosReductor({ valor: 15, choque: false }, { tipo: 'choque' });
    expect(chocada).toEqual({ valor: 15, choque: true });
    expect(controlesMinutos('cobro', chocada.valor, 30, 10, chocada.choque).boton).toBeNull();
    const suelta = minutosReductor(chocada, { tipo: 'cambia', valor: 20 });
    expect(suelta).toEqual({ valor: 20, choque: false });
    expect(controlesMinutos('cobro', suelta.valor, 30, 20, suelta.choque).boton).toBe('Dejarlo en 20 min');
  });
});

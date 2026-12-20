import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ alumnaDeLaClaseAction: vi.fn(), claseAction: vi.fn(), cancelarPorAlumnaAction: vi.fn(), cancelarTardeYRegresarAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { CuerpoCancelar, type CuerpoCancelarProps } from '@/app/panel/clases/cancelar-reserva';

const nada = () => {};
const base: CuerpoCancelarProps = {
  caso: 'a_tiempo', pila: 'Bety', pasaALaEspera: true, yaEsTarde: false, regresa: false, motivo: null, error: null, guardando: false,
  alRegresa: nada, alMotivo: nada, alConfirmar: nada, alDejar: nada,
};
const pinta = (p: Partial<CuerpoCancelarProps>) => renderToStaticMarkup(<CuerpoCancelar {...base} {...p} />);
/** El `<button …>` (sus atributos y lo de antes del texto) que lleva ese texto. */
const boton = (html: string, texto: string) => {
  const fin = html.indexOf(texto);
  expect(fin, texto).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', fin), fin);
};
const APAGADO = / (aria-)?disabled="(true)?"/;

describe('la hoja de cancelar su reserva (spec 6.2; regresa6)', () => {
  it('a tiempo: que su lugar pasa a la lista y el aviso, sin nada que elegir', () => {
    const h = pinta({});
    expect(h).toContain('Su lugar pasa a la lista de espera.');
    expect(h).toContain('Le avisamos a Bety en su app y por correo.');
    expect(h).toContain('Sí, cancelar su reserva');
    expect(h).toContain('No, dejarla');
    expect(h).not.toContain('role="radio"');
  });

  it('sin nadie en espera, sin ese renglón', () => {
    expect(pinta({ pasaALaEspera: false })).not.toContain('Su lugar pasa a');
  });

  it('tarde con elección: «Se le descuenta» viene elegida', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana' });
    expect(boton(h, 'Se le descuenta')).toContain('aria-checked="true"');
    expect(boton(h, 'Se le regresa')).toContain('aria-checked="false"');
    expect(h).toContain('Como dice la política');
    expect(h).toContain('Por decisión tuya');
    expect(h).toContain('Su lugar pasa a la lista de espera.');
    expect(h).not.toContain('¿Por qué?');
  });

  it('«Se le regresa»: «¿Por qué?» toma el lugar de «Su lugar pasa a …» y el botón espera el motivo', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana', regresa: true });
    expect(h).toContain('¿Por qué?');
    for (const m of ['Se enfermó', 'Error nuestro', 'Cortesía', 'Otro']) expect(h).toContain(m);
    expect(h).not.toContain('Su lugar pasa a');
    expect(h).toContain('Le avisamos a Ana en su app y por correo.');
    expect(boton(h, 'Elige por qué')).toMatch(APAGADO);
    expect(boton(pinta({ caso: 'elige', pila: 'Ana', regresa: true, motivo: 'cortesia' }), 'Sí, cancelar y regresársela')).not.toMatch(APAGADO);
  });

  it('sin «Devolver una clase»: una sola opción y «Regresarle la clase lo decide Gerencia.»', () => {
    const h = pinta({ caso: 'descuenta', pila: 'Pía' });
    expect(h).toContain('Se le descuenta');
    expect(h).not.toContain('Se le regresa');
    expect(h).toContain('Regresarle la clase lo decide Gerencia.');
    expect(h).not.toContain('Su lugar pasa a');
    expect(h).not.toContain('role="radio"');
  });

  it('Ilimitado: «No se le descuenta nada · Cuenta como su clase de ese día»', () => {
    const h = pinta({ caso: 'ilimitado', pila: 'Ilse' });
    expect(h).toContain('No se le descuenta nada');
    expect(h).toContain('Cuenta como su clase de ese día');
    expect(h).toContain('Sí, cancelar su reserva');
    expect(h).not.toContain('lo decide Gerencia');
  });

  it('si se abrió a tiempo y ya es tarde, lo dice solo si sí cuesta una clase', () => {
    expect(pinta({ caso: 'descuenta', yaEsTarde: true })).toContain('Ya es tarde: si la cancelas, la clase sí se usa de su paquete.');
    expect(pinta({ caso: 'elige', yaEsTarde: true })).toContain('Ya es tarde');
    expect(pinta({ caso: 'elige', yaEsTarde: true, regresa: true })).not.toContain('Ya es tarde');
    expect(pinta({ caso: 'ilimitado', yaEsTarde: true })).not.toContain('Ya es tarde');
  });

  it('con error, el error va solo y lo elegido se queda (D-54)', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana', regresa: true, motivo: 'cortesia', error: 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.' });
    expect(h).toContain('role="alert"');
    expect(h).toContain('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    expect(h).not.toContain('Le avisamos a Ana');
    expect(boton(h, 'Se le regresa')).toContain('aria-checked="true"');
    expect(boton(h, 'Cortesía')).toContain('aria-checked="true"');
    expect(h).toContain('Sí, cancelar y regresársela');
    expect(pinta({ caso: 'descuenta', error: 'Esta clase ya empezó.' })).not.toContain('lo decide Gerencia');
  });

  it('mientras guarda: «Cancelando…», sin «No, dejarla» y con lo elegido quieto', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana', regresa: true, motivo: 'cortesia', guardando: true });
    expect(h).toContain('Cancelando…');
    expect(h).not.toContain('No, dejarla');
    expect(boton(h, 'Se le descuenta')).toContain('aria-disabled="true"');
    expect(boton(h, 'Se enfermó')).toContain('aria-disabled="true"');
  });
});

describe('con el boleto de la clase (crítica 1, F9: desde el Inicio)', () => {
  it('lo pinta arriba de las opciones; sin él, nada cambia', () => {
    const con = pinta({ boleto: <p>Boleto de prueba</p> });
    expect(con).toContain('Boleto de prueba');
    expect(con.indexOf('Boleto de prueba')).toBeLessThan(con.indexOf('Su lugar pasa a la lista de espera.'));
    expect(pinta({})).not.toContain('Boleto de prueba');
  });
});

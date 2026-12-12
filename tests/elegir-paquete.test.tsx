import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';

const pk = (p: Partial<PaqueteParaVender> & Pick<PaqueteParaVender, 'key' | 'name'>): PaqueteParaVender => ({
  classes: 8, validityDays: 30, priceCents: 145000, isTrial: false, recommended: false, yaLaTomo: false, conOtraCuenta: null, ...p,
});
// Los de la semilla (src/lib/booking/seed-data.ts:27-32).
const MUESTRA = pk({ key: 'muestra', name: 'Clase muestra', classes: 1, priceCents: 15000, isTrial: true });
const OCHO = pk({ key: '8', name: '8 clases' });
const DOCE = pk({ key: '12', name: '12 clases', classes: 12, priceCents: 210000, recommended: true });
const nada = () => {};
/** Cada botón, por su nombre. */
const boton = (html: string, nombre: string) => html.split('<button').slice(1).find((b) => b.includes(nombre)) ?? '';

describe('elegir el paquete', () => {
  it('un grupo de radio: su nombre, «N días · $…» y «El recomendado»', () => {
    const html = renderToStaticMarkup(<ElegirPaquete paquetes={[MUESTRA, OCHO, DOCE]} elegido="12" alElegir={nada} />);
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Qué paquete"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html).toContain('30 días · $2,100');
    expect(html).toContain('30 días · $150');
    expect(html.match(/El recomendado/g)).toHaveLength(1);
    expect(boton(html, '12 clases')).toContain('aria-checked="true"');
    expect(boton(html, '8 clases')).toContain('aria-checked="false"');
  });

  it('un nombre largo (se cambian en Ajustes) puede bajar de renglón: no se sale de su tarjeta', () => {
    const html = renderToStaticMarkup(<ElegirPaquete paquetes={[{ ...OCHO, name: 'Paquete de verano con 10 clases' }]} elegido={null} alElegir={nada} />);
    expect(html).not.toContain('whitespace-nowrap');
  });

  it('con Tab entra solo el elegido; sin elegido, el primero que se puede', () => {
    const con = renderToStaticMarkup(<ElegirPaquete paquetes={[OCHO, DOCE]} elegido="12" alElegir={nada} />);
    expect(con.match(/tabindex="0"/g)).toHaveLength(1);
    expect(boton(con, '12 clases')).toContain('tabindex="0"');
    const sin = renderToStaticMarkup(<ElegirPaquete paquetes={[{ ...MUESTRA, yaLaTomo: true }, OCHO, DOCE]} elegido={null} alElegir={nada} />);
    expect(boton(sin, '8 clases')).toContain('tabindex="0"');
    expect(boton(sin, 'Clase muestra')).toContain('tabindex="-1"');
  });

  it('la muestra que ya tomó: apagada, «Ya la tomó», sin precio; igual si la tomó otra cuenta con su celular', () => {
    for (const m of [{ ...MUESTRA, yaLaTomo: true }, { ...MUESTRA, yaLaTomo: true, conOtraCuenta: 'Ana López' }]) {
      const b = boton(renderToStaticMarkup(<ElegirPaquete paquetes={[m, DOCE]} elegido="muestra" alElegir={nada} />), 'Clase muestra');
      expect(b).toContain('disabled=""');
      expect(b).toContain('Ya la tomó');
      expect(b).toContain('aria-checked="false"');
      expect(b).not.toContain('$150');
      expect(b).not.toContain('Ana López');
    }
  });

  it('sin paquetes, nada (la hoja pone su vacío); la etiqueta se puede cambiar', () => {
    expect(renderToStaticMarkup(<ElegirPaquete paquetes={[]} elegido={null} alElegir={nada} />)).toBe('');
    expect(renderToStaticMarkup(<ElegirPaquete paquetes={[DOCE]} elegido={null} alElegir={nada} etiqueta="¿Con qué entra?" />)).toContain('aria-label="¿Con qué entra?"');
  });

  it('apagado (mientras la hoja guarda): ninguno se puede tocar y el elegido sigue marcado', () => {
    const html = renderToStaticMarkup(<ElegirPaquete paquetes={[OCHO, DOCE]} elegido="12" alElegir={nada} apagado />);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(boton(html, '12 clases')).toContain('aria-checked="true"');
    expect(renderToStaticMarkup(<ElegirPaquete paquetes={[OCHO, DOCE]} elegido="12" alElegir={nada} />)).not.toContain('disabled=""');
  });
});

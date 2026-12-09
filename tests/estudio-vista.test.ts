import { describe, expect, it } from 'vitest';
import { datosDe, instagramDe } from '@/app/panel/estudio/estudio-vista';
import type { Values } from '@/app/panel/estudio/studio-form-utils';
import { SEED_SETTINGS } from '@/lib/content/seed-data';

const base = (): Values => structuredClone(SEED_SETTINGS) as Values;

describe('instagramDe', () => {
  it('saca el usuario del enlace', () => {
    expect(instagramDe('https://instagram.com/lumapilates.cun')).toBe('@lumapilates.cun');
    expect(instagramDe('https://www.instagram.com/lumapilates.cun/')).toBe('@lumapilates.cun');
  });
  it('vacío no dice nada; algo que no es de Instagram se enseña tal cual', () => {
    expect(instagramDe('  ')).toBe('');
    expect(instagramDe('lumapilates')).toBe('lumapilates');
  });
});

describe('datosDe', () => {
  it('Contacto: con el mismo número, el WhatsApp dice «El mismo número»; sin correo, no hay renglón', () => {
    const v = base();
    v.contacto = { telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: '' };
    expect(datosDe('contacto', v)).toEqual([
      { icono: 'telefono', etiqueta: 'Teléfono', valor: '+52 998 407 8307' },
      { icono: 'whatsapp', etiqueta: 'WhatsApp', valor: 'El mismo número' },
    ]);
  });
  it('Dirección: la ciudad lleva el código postal y el estado; «Cómo llegar» solo con enlace', () => {
    const v = base();
    v.direccion = { ...v.direccion, direccion: 'Av. Las Torres', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: '' };
    expect(datosDe('direccion', v)).toEqual([
      { icono: 'calle', etiqueta: 'Calle y local', valor: 'Av. Las Torres' },
      { icono: 'ciudad', etiqueta: 'Ciudad', valor: '77535 Cancún, Quintana Roo' },
    ]);
    v.direccion.enlaceMapa = 'https://maps.app.goo.gl/x';
    expect(datosDe('direccion', v).at(-1)).toEqual({ icono: 'mapa', etiqueta: 'Cómo llegar', valor: 'Enlace de Google Maps' });
  });
  it('Horario: un renglón por grupo de días; «Cerrado» con su ícono', () => {
    const v = base();
    v.horario = { ...v.horario, renglones: [{ dias: 'Lunes a Sábado', horas: '6 a 11 AM · 5 a 10 PM' }, { dias: 'Domingo', horas: 'Cerrado' }] } as Values['horario'];
    expect(datosDe('horario', v).map((d) => [d.icono, d.etiqueta, d.valor])).toEqual([
      ['horario', 'Lunes a Sábado', '6 a 11 AM · 5 a 10 PM'],
      ['cerrado', 'Domingo', 'Cerrado'],
    ]);
  });
  it('Redes: el usuario de Instagram; sin Instagram, nada', () => {
    const v = base();
    v.redes = { instagram: 'https://instagram.com/lumapilates.cun' };
    expect(datosDe('redes', v)).toEqual([{ icono: 'instagram', etiqueta: 'Instagram', valor: '@lumapilates.cun' }]);
    v.redes = { instagram: '' };
    expect(datosDe('redes', v)).toEqual([]);
  });
});

// tests/email-layout.test.ts
import { describe, expect, it } from 'vitest';
import { renderEmail, type EmailInput } from '@/lib/email/layout';

const base: EmailInput = {
  subject: 'Ya eres parte del equipo de LÜMA',
  preheader: 'Elige tu contraseña para entrar.',
  eyebrow: 'Invitación al equipo',
  heading: 'Ya eres parte del equipo de LÜMA',
  intro: ['Hola, <b>Gaby</b>: te agregaron al equipo.'],
  button: { label: 'Elegir mi contraseña', url: 'https://app.lumapilates.mx/api/auth/reset-password/abc?callbackURL=%2Fponer-contrasena' },
  details: [{ label: 'Vence', value: 'En 24 horas' }],
  after: ['Si se te pasa la hora, pide otra invitación.'],
  fallbackLink: true,
  help: '¿Algo no cuadra?',
  signoff: 'Qué gusto tenerte con nosotras,',
  reason: 'Recibes este correo porque te invitaron al equipo de LÜMA Pilates.',
  footer: {
    direccion: 'Av. Las Torres MZA.30 Lote 01',
    mapa: 'https://maps.app.goo.gl/abc',
    whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' },
    instagram: { texto: '@lumapilates.cun', url: 'https://instagram.com/lumapilates.cun' },
  },
  assetsBase: 'https://app.lumapilates.mx/correo',
};

describe('renderEmail', () => {
  const { html, text } = renderEmail(base);

  it('es un documento de correo completo', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="es-MX"');
    expect(html).toContain('<title>Ya eres parte del equipo de LÜMA</title>');
    expect(html).toContain('name="color-scheme" content="light dark"');
    expect(html).not.toMatch(/<script|<svg|<form/i);
  });

  it('lleva vista previa, logos absolutos, botón y ficha', () => {
    expect(html).toContain('Elige tu contraseña para entrar.');
    expect(html).toContain('src="https://app.lumapilates.mx/correo/logo-carbon.png"');
    expect(html).toContain('src="https://app.lumapilates.mx/correo/logo-marfil.png"');
    expect(html).toContain('href="https://app.lumapilates.mx/api/auth/reset-password/abc?callbackURL=%2Fponer-contrasena"');
    expect(html).toContain('Elegir mi contraseña');
    expect(html).toContain('Vence');
  });

  it('escapa lo que viene de datos', () => {
    expect(html).toContain('&lt;b&gt;Gaby&lt;/b&gt;');
    expect(html).not.toContain('<b>Gaby</b>');
  });

  it('pie con dirección, mapa, WhatsApp, Instagram y motivo', () => {
    for (const s of ['Av. Las Torres MZA.30 Lote 01', 'https://maps.app.goo.gl/abc', 'https://wa.me/529984078307', '+52 998 407 8307', '@lumapilates.cun', 'Recibes este correo porque']) {
      expect(html).toContain(s);
    }
  });

  it('sin datos del pie no deja líneas vacías ni la ayuda por WhatsApp', () => {
    const r = renderEmail({ ...base, footer: {} });
    expect(r.html).not.toContain('wa.me');
    expect(r.html).not.toContain('¿Algo no cuadra?');
    expect(r.html).not.toContain('maps.app.goo.gl');
    expect(r.html).toContain('Recibes este correo porque');
  });

  it('versión en texto con todo lo importante y la URL completa', () => {
    expect(text).toContain('Ya eres parte del equipo de LÜMA');
    expect(text).toContain('Hola, <b>Gaby</b>: te agregaron al equipo.');
    expect(text).toContain('Elegir mi contraseña: https://app.lumapilates.mx/api/auth/reset-password/abc?callbackURL=%2Fponer-contrasena');
    expect(text).toContain('Vence: En 24 horas');
    expect(text).toContain('WhatsApp +52 998 407 8307: https://wa.me/529984078307');
    expect(text).toContain('El equipo de LÜMA');
    expect(text).not.toMatch(/<(table|td|p|a)\b/);
  });

  it('correo interno: sin despedida no hay puntos ni firma', () => {
    const r = renderEmail({ ...base, signoff: undefined });
    expect(r.html).not.toContain('El equipo de LÜMA');
    expect(r.text).not.toContain('El equipo de LÜMA');
  });
});

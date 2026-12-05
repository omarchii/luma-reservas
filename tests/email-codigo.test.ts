import { describe, expect, it } from 'vitest';
import type { EmailFooter } from '@/lib/email/footer';
import { codeEmail, emailChangeCodeEmail, emailChangedEmail } from '@/lib/email/templates';

const footer: EmailFooter = { whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' }, direccion: 'Av. Las Torres' };
const assetsBase = 'https://app.lumapilates.mx/correo';

describe('codeEmail', () => {
  const m = codeEmail({ code: '482917', minutes: 10, footer, assetsBase });

  it('lleva el código en el asunto y en el cuerpo', () => {
    expect(m.subject).toBe('482917 es tu código de LÜMA');
    expect(m.text).toContain('482917');
    expect(m.html).toContain('482917');
  });

  it('dice cuándo vence y qué hacer si no lo pidió', () => {
    expect(m.text).toContain('10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo');
  });

  it('lleva el pie del estudio y ningún enlace para entrar', () => {
    expect(m.text).toContain('Av. Las Torres');
    expect(m.html).not.toContain('/api/');
    expect(m.html).not.toContain('reservas.');
  });
});

describe('emailChangeCodeEmail', () => {
  const m = emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase });

  it('lleva el código en el asunto y en el cuerpo, y dice para qué es', () => {
    expect(m.subject).toBe('482917 es tu código para cambiar tu correo');
    expect(m.text).toContain('482917');
    expect(m.html).toContain('482917');
    expect(m.text).toContain('Mis datos');
  });

  it('dice cuándo vence y que sin el código nada cambia', () => {
    expect(m.text).toContain('10 minutos');
    expect(m.text).toContain('tu cuenta sigue con el correo de antes');
  });

  it('lleva el pie del estudio y ningún enlace para entrar', () => {
    expect(m.text).toContain('Av. Las Torres');
    expect(m.html).not.toContain('/api/');
    expect(m.html).not.toContain('reservas.');
  });
});

describe('emailChangedEmail para una alumna', () => {
  const m = emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase });

  it('le avisa al correo de antes que ya no sirve para entrar a la app', () => {
    expect(m.subject).toBe('Cambió tu correo de LÜMA');
    expect(m.text).toContain('Hola, Sofía: desde hoy entras a la app de LÜMA con tu correo nuevo');
    expect(m.text).toContain('Este ya no sirve para entrar');
    expect(m.text).toContain('¿No fuiste tú?');
  });

  it('no lleva el correo nuevo ni un enlace', () => {
    expect(m.text).not.toContain('@');
    expect(m.html).not.toContain('/api/');
  });

  it('sin donde, sigue siendo el del panel', () => {
    expect(emailChangedEmail({ name: 'Ana', footer, assetsBase }).text).toContain('desde hoy entras al panel');
  });

  it('desde la app dice que con este correo se crearía una cuenta aparte; el del panel no', () => {
    expect(m.text).toContain('Este ya no sirve para entrar; con él se crearía una cuenta aparte.');
    expect(m.html).toContain('con él se crearía una cuenta aparte');
    expect(emailChangedEmail({ name: 'Ana', footer, assetsBase }).text).not.toContain('cuenta aparte');
  });

  it('desde la app dice que lo demás sigue igual; el del panel no', () => {
    expect(m.text).toContain('Tus clases, tu paquete y tus datos siguen igual.');
    expect(m.html).toContain('Tus clases, tu paquete y tus datos siguen igual.');
    expect(emailChangedEmail({ name: 'Ana', footer, assetsBase }).text).not.toContain('siguen igual');
  });

  it('el correo del código no cambia', () => {
    expect(emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase }).text).not.toContain('siguen igual');
  });
});

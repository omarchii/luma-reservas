import { describe, expect, it } from 'vitest';
import type { EmailFooter } from '@/lib/email/footer';
import { codigoCorreoDeHoyEmail, passwordChangedEmail, passwordCodeEmail, passwordCreatedEmail } from '@/lib/email/templates';
import { LO_QUE_SALE, previaDe } from './helpers/correos';

const footer: EmailFooter = { whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' }, direccion: 'Av. Las Torres' };
const assetsBase = 'https://app.lumapilates.mx/correo';
const cuando = 'Martes 15 de diciembre, 7:12 PM';

describe('passwordCodeEmail (El boleto, plantilla «código», como los de entrar y cambiar el correo)', () => {
  it('para crear: el código en el asunto y grande, «crear» y «sigue sin contraseña»', () => {
    const m = passwordCodeEmail({ code: '482916', minutes: 10, tiene: false, footer, assetsBase });
    expect(m.subject).toBe('482916 es tu código para tu contraseña de LÜMA');
    expect(previaDe(m.html)).toBe('Escríbelo en la app para crear tu contraseña. Vence en 10 minutos.');
    expect(m.html).toContain('>Tu código para tu contraseña</h1>');
    expect(m.html).toMatch(/class="ink gc"[^>]*font-size:68px;[^>]*>482916</);
    expect(m.text).toContain('Tu código para tu contraseña');
    expect(m.text).toContain('Escríbelo en la app para crear tu contraseña. Vence en 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo: tu cuenta sigue sin contraseña.');
    expect(m.html).not.toContain('/api/');
    for (const s of LO_QUE_SALE) expect(m.html).not.toContain(s);
  });

  // Tu cuenta › Contraseña › «Cambiarla»: el renglón aprobado por el usuario el 2026-12-16 (el mismo aviso del caso 15).
  it('para cambiar: «cambiar» y, si no lo pidió, que alguien más entró y cómo cerrarlo', () => {
    const m = passwordCodeEmail({ code: '482916', minutes: 10, tiene: true, footer, assetsBase });
    expect(previaDe(m.html)).toBe('Escríbelo en la app para cambiar tu contraseña. Vence en 10 minutos.');
    expect(m.text).toContain('para cambiar tu contraseña.');
    expect(m.text).toContain('Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás aparatos.');
    // En el HTML, `junta` de El boleto pega la última palabra a la anterior para que no quede sola en su renglón.
    expect(m.html).toContain('Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás\u00a0aparatos.');
    expect(m.text).not.toContain('ignora este correo');
    expect(m.text).not.toContain('Tu correo sigue igual.');
  });
});

describe('avisos de la contraseña', () => {
  it('«Creaste tu contraseña de LÜMA», con nombre, cuándo y qué hacer si no fue ella', () => {
    const m = passwordCreatedEmail({ name: 'Sofía', cuando, footer, assetsBase });
    expect(m.subject).toBe('Creaste tu contraseña de LÜMA');
    expect(m.text).toContain('Hola, Sofía: ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.');
    expect(m.text).toContain('Si un día la olvidas, entras con un código a tu correo.');
    expect(m.text).toContain(cuando);
    expect(m.text).toContain('Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.');
    expect(m.text).not.toContain('sesión');
  });

  it('«Cambiaste tu contraseña de LÜMA» dice que se cerraron las otras sesiones', () => {
    const m = passwordChangedEmail({ name: 'Sofía', cuando, footer, assetsBase });
    expect(m.subject).toBe('Cambiaste tu contraseña de LÜMA');
    expect(m.text).toContain('Hola, Sofía: desde hoy entras a la app de LÜMA con tu contraseña nueva.');
    expect(m.text).toContain('Cerramos tu sesión en tus otros aparatos; ahí entras de nuevo. Tus clases, tu paquete y tus datos siguen igual.');
  });

  it('sin nombre (la carrera del paso 2): «Hola:»', () => {
    expect(passwordChangedEmail({ name: '', cuando, footer, assetsBase }).text).toContain('Hola: desde hoy entras');
    expect(passwordCreatedEmail({ name: '', cuando, footer, assetsBase }).text).toContain('Hola: ya puedes entrar');
  });
});

describe('codigoCorreoDeHoyEmail (caso 15: antes de cambiar el correo, con la sesión que entró con contraseña)', () => {
  it('los textos aprobados (ELECCIONES-ACCESO, «Caso 15», con el renglón cambiado)', () => {
    const m = codigoCorreoDeHoyEmail({ code: '482916', minutes: 10, footer, assetsBase });
    expect(m.subject).toBe('482916 es tu código para confirmar que eres tú');
    expect(m.html).toContain('Escríbelo en la app para cambiar el correo de tu cuenta. Vence en 10 minutos.');
    expect(m.text).toContain('Confirma que eres tú');
    expect(m.text).toContain('Escribe este código en la app de LÜMA para cambiar el correo de tu cuenta.');
    expect(m.text).toContain('En 10 minutos');
    expect(m.text).toContain('Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás aparatos. Tu correo sigue igual.');
    expect(m.text).not.toContain('alguien más sabe tu contraseña');
    expect(m.text).toContain('¿No fuiste tú?');
    expect(m.text).toContain('Nos vemos en el estudio,');
    expect(m.text).toContain('Recibes este correo porque alguien pidió cambiar el correo de esta cuenta de LÜMA Pilates.');
    expect(m.html).not.toContain('/api/');
  });
});

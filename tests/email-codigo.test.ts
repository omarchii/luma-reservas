import { describe, expect, it } from 'vitest';
import type { EmailFooter } from '@/lib/email/footer';
import { codeEmail } from '@/lib/email/templates';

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

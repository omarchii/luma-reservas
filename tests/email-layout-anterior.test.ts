// tests/email-layout-anterior.test.ts: «La diéresis», que siguen usando los dos avisos de la contraseña sin dibujo en El boleto.
import { describe, expect, it } from 'vitest';
import { renderEmail, safeUrl, type EmailInput } from '@/lib/email/layout-anterior';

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

describe('safeUrl', () => {
  it('acepta https, http, mailto y tel', () => {
    for (const u of ['https://a.mx/x?y=1', 'http://a.mx', 'mailto:a@b.mx', 'tel:+529984078307']) expect(safeUrl(u)).toBe(u);
  });

  it('rechaza otros esquemas y lo ilegible', () => {
    for (const u of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', '/ruta', 'no es url', '']) {
      expect(safeUrl(u)).toBe('#');
    }
  });
});

describe('renderEmail: esquema de URL', () => {
  const bad = 'javascript:alert(1)';

  it('un botón con javascript: no deja el esquema en html ni texto', () => {
    const r = renderEmail({ ...base, button: { label: 'Entrar', url: bad } });
    expect(r.html).not.toMatch(/javascript:/i);
    expect(r.text).not.toMatch(/javascript:/i);
    expect(r.html).toContain('href="#"');
    expect(r.text).toContain('Entrar');
  });

  it('enlaces del pie con esquema malo quedan en # y no salen en texto', () => {
    const r = renderEmail({
      ...base,
      footer: { mapa: bad, whatsapp: { texto: '+52 1', url: bad }, instagram: { texto: '@x', url: bad } },
    });
    expect(r.html).not.toMatch(/javascript:/i);
    expect(r.text).not.toMatch(/javascript:/i);
  });
});

describe('renderEmail: saltos de línea', () => {
  it('intro y after convierten \\n en <br>', () => {
    const r = renderEmail({ ...base, intro: ['uno\ndos'], after: ['tres\r\ncuatro'] });
    expect(r.html).toContain('uno<br>dos');
    expect(r.html).toContain('tres<br>cuatro');
  });

  it('en texto, un \\n en el valor de la ficha se conserva con sangría de dos espacios', () => {
    const r = renderEmail({ ...base, details: [{ label: 'Lugar', value: 'Sala A\nPiso 2' }] });
    expect(r.text).toContain('Lugar: Sala A\n  Piso 2');
  });
});

describe('renderEmail: casos borde', () => {
  const hueco = /<(p|td)[^>]*>\s*<\/\1>/;

  it('details vacío no pinta la ficha', () => {
    expect(renderEmail({ ...base, details: [] }).html).not.toContain('bg-ficha ficha');
  });

  it('un valor con \\n da <br>', () => {
    const r = renderEmail({ ...base, details: [{ label: 'Lugar', value: 'Sala A\nPiso 2' }] });
    expect(r.html).toContain('Sala A<br>Piso 2');
  });

  it('pie con solo mapa muestra el mapa y no deja líneas vacías', () => {
    const r = renderEmail({ ...base, footer: { mapa: 'https://maps.app.goo.gl/abc' } });
    expect(r.html).toContain('Ver en el mapa');
    expect(r.html).not.toMatch(/<br>\s*<\/p>|<p[^>]*>\s*<br>/);
    expect(r.html).not.toMatch(hueco);
    expect(r.text).not.toMatch(/\n\n\n/);
  });

  it('fallbackLink sin botón no muestra "Si el botón no abre"', () => {
    const r = renderEmail({ ...base, button: undefined, fallbackLink: true });
    expect(r.html).not.toContain('Si el botón no abre');
  });

  it('el correo interno no lleva puntos de la Ü', () => {
    const r = renderEmail({ ...base, signoff: undefined });
    expect(r.html).not.toContain('&bull;&bull;');
    expect(r.html).not.toContain('&#9679;&#9679;');
  });

  it('ninguna variante deja <p> o <td> vacíos', () => {
    const variants: EmailInput[] = [
      base,
      { ...base, signoff: undefined },
      { ...base, footer: {} },
      { ...base, footer: { mapa: 'https://maps.app.goo.gl/abc' } },
      { ...base, details: [] },
      { ...base, button: undefined, fallbackLink: true },
      { ...base, button: undefined, details: undefined, after: undefined, fallbackLink: false },
      { ...base, after: [], fallbackLink: false },
      { ...base, help: undefined },
    ];
    for (const v of variants) expect(renderEmail(v).html).not.toMatch(hueco);
  });
});

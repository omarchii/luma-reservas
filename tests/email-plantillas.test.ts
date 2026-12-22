import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { fotoCoachUrl } from '@/lib/email/assets';
import { footerFrom } from '@/lib/email/footer';
import { esc, safeUrl } from '@/lib/email/layout';
import { armarCorreoRecibo } from '@/lib/email/recibo';
import { accountEmail, codeEmail, emailChangeCodeEmail, emailChangeEmail, emailChangedEmail } from '@/lib/email/templates';
import { LO_QUE_SALE, letrasDe, previaDe } from './helpers/correos';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const base = { footer, assetsBase: 'https://app.prueba.mx/correo' };
const ELEGIR = 'https://app.prueba.mx/elegir-contrasena?token=abc';
const CONFIRMAR = 'https://app.prueba.mx/confirmar-correo?token=abc';
const wa = footer.whatsapp!;
const waEnPie = `>WhatsApp ${wa.texto.replace(/ /g, '&nbsp;')}<`;

const siete = {
  codigo: codeEmail({ code: '482913', minutes: 10, ...base }),
  codigoCorreo: emailChangeCodeEmail({ code: '705264', minutes: 10, ...base }),
  correoAlumna: emailChangedEmail({ name: 'Sofía', donde: 'app', ...base }),
  invitacion: accountEmail({ kind: 'invite', name: 'Andrea', url: ELEGIR, ...base }),
  contrasena: accountEmail({ kind: 'reset', name: 'Andrea', url: ELEGIR, ...base }),
  confirma: emailChangeEmail({ name: 'Andrea', url: CONFIRMAR, ...base }),
  correoEquipo: emailChangedEmail({ name: 'Andrea', donde: 'panel', ...base }),
  // El recibo de la compra (T7) también es El boleto: los mismos chequeos comunes.
  recibo: armarCorreoRecibo(base)({
    snapshot: {
      v: 1,
      tipo: 'pago',
      folio: 'R-2026-00128',
      fecha: '2026-11-30',
      estudio: { nombre: 'LÜMA Pilates', direccion: 'Av. Bonampak 77', razonSocial: null, rfc: null },
      cliente: 'Sofía Martínez',
      renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
      pagos: [{ forma: 'en_linea', montoCents: 210000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }],
      iva: { modo: 'no_mostrar', tasa: 16, baseCents: null, ivaCents: null },
      totalCents: 210000,
    },
    liga: 'https://app.prueba.mx/cuenta/pagos/abc',
    correo: 'sofia@prueba.mx',
    nombre: 'Sofía',
    emitido: new Date('2026-11-30T14:12:00Z'),
    clases: 12,
    vigenciaDias: 30,
    entregado: true,
  }),
};
const todos = Object.entries(siete);

describe('El boleto: lo de todos (DIBUJO-correos.md §3)', () => {
  it.each(todos)('%s: documento completo, logo de 128 × 55 desde el sistema, tarjeta, corte, celular y modo oscuro', (_, m) => {
    expect(m.html.startsWith('<!doctype html>')).toBe(true);
    expect(m.html).toContain('<meta name="color-scheme" content="light dark">');
    expect(m.html).toContain('src="https://app.prueba.mx/correo/logo-carbon.png" width="128" height="55" alt="LÜMA"');
    expect(m.html).toContain('src="https://app.prueba.mx/correo/logo-marfil.png" width="128" height="55" alt="LÜMA"');
    expect(m.html).toContain('max-width:600px');
    expect(m.html).toContain('border-radius:24px;');
    expect(m.html).toContain('border-top:2px dashed #e3dbc9;');
    expect(m.html).toContain('@media (max-width:600px){.wr{padding:22px 12px 34px !important;}');
    expect(m.html).toContain('@media (prefers-color-scheme:dark){.pg{background-color:#1d1a18 !important;}');
    expect(m.html).toContain('[data-ogsc] .ink{color:#f3ecdf !important;}');
  });

  it.each(todos)('%s: nada por debajo de 16 y sin despedida', (_, m) => {
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
    for (const s of LO_QUE_SALE) {
      expect(m.html).not.toContain(s);
      expect(m.text).not.toContain(s);
    }
  });

  it.each(todos)('%s: el pie lleva la dirección que abre el mapa, Instagram y la web; sin «Apaga estos correos»', (_, m) => {
    expect(m.html).toContain(`href="${esc(footer.mapa!)}"`);
    expect(m.html).toContain(`href="${esc(footer.instagram!.url)}"`);
    expect(m.html).toContain('href="https://lumapilates.mx"');
    expect(m.html).not.toContain('Apaga estos correos');
    expect(m.text).toContain(footer.direccion!);
    expect(m.text).toContain(`Mapa: ${footer.mapa}`);
  });

  it('en la dirección del pie, «CP 77535» y la ciudad con su estado no se parten (como el dibujo)', () => {
    const m = codeEmail({ code: '482913', minutes: 10, ...base });
    expect(m.html).toContain('SM.523, CP 77535, Cancún, Quintana Roo</a>');
    expect(m.text).toContain(footer.direccion!);
  });

  it('sin datos del estudio, el pie solo lleva la web y no deja renglones vacíos', () => {
    const m = codeEmail({ code: '482913', minutes: 10, footer: {}, assetsBase: base.assetsBase });
    expect(m.html).not.toContain('WhatsApp');
    expect(m.html).toContain('href="https://lumapilates.mx"');
    expect(m.html).not.toMatch(/<p[^>]*><\/p>/);
    expect(m.html).not.toMatch(/<td[^>]*><\/td>/);
  });

  it('safeUrl deja https, http, mailto y tel, y lo demás queda en «#»', () => {
    for (const u of ['https://a.mx', 'http://a.mx', 'mailto:a@prueba.mx', 'tel:+529980000000']) expect(safeUrl(u)).toBe(u);
    for (const u of ['javascript:alert(1)', 'data:text/html,x', 'no es url', '']) expect(safeUrl(u)).toBe('#');
  });

  it('la foto de la coach vive en /correo/coach/<id>.jpg, junto a los logos', () => {
    expect(fotoCoachUrl('https://app.prueba.mx/correo/', '0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c')).toBe('https://app.prueba.mx/correo/coach/0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c.jpg');
  });
});

describe('«código» (1 y 2)', () => {
  it('código para entrar: el código en el asunto y grande, en Outfit 500', () => {
    const m = siete.codigo;
    expect(m.subject).toBe('482913 es tu código de LÜMA');
    expect(previaDe(m.html)).toBe('Vence en 10 minutos.');
    expect(m.html).toContain('>Tu código para entrar</h1>');
    expect(m.html).toMatch(/class="ink gc"[^>]*font-size:68px;line-height:76px;font-weight:500;[^>]*letter-spacing:8px;[^>]*>482913</);
    expect(m.html).not.toContain('class="bta"');
    expect(m.html).toContain(waEnPie);
    expect(m.html).not.toContain('¿Dudas?');
    expect(m.text).toContain('482913');
    expect(m.text).toContain('Vence en 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo.');
  });

  it('código para cambiar su correo', () => {
    const m = siete.codigoCorreo;
    expect(m.subject).toBe('705264 es tu código para cambiar tu correo');
    expect(previaDe(m.html)).toBe('Escríbelo en Mis datos. Vence en 10 minutos.');
    expect(m.html).toContain('Tu código para cambiar tu correo');
    expect(m.text).toContain('Escríbelo en Mis datos. Vence en 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo: tu cuenta sigue igual.');
  });
});

describe('«cuenta» (3, 17 a 20)', () => {
  it('invitación: botón a todo lo ancho, la dirección para copiar y la nota de las 24 horas', () => {
    const m = siete.invitacion;
    expect(m.subject).toBe('Ya eres parte del equipo de LÜMA');
    expect(previaDe(m.html)).toBe('Elige tu contraseña para entrar. Tienes 24 horas.');
    expect(m.html).toContain('Ya eres parte del equipo</h1>');
    expect(m.html).toMatch(/class="bta" href="https:\/\/app\.prueba\.mx\/elegir-contrasena\?token=abc"[^>]*>Elegir mi contraseña</);
    expect(m.html).toContain('Si el botón no abre, copia esta dirección:<br>');
    expect(m.text).toContain('Hola, Andrea. Elige tu contraseña y entra al panel del estudio.');
    expect(m.text).toContain(`Elegir mi contraseña: ${ELEGIR}`);
    expect(m.text).toContain('El botón sirve 24 horas. Si se te pasa, pide otra invitación a quien te invitó.');
    expect(m.html).toContain(waEnPie);
  });

  it('contraseña nueva y confirmar correo', () => {
    expect(siete.contrasena.subject).toBe('Cambia tu contraseña de LÜMA');
    expect(previaDe(siete.contrasena.html)).toBe('Elige una nueva. Tienes 24 horas.');
    expect(siete.contrasena.text).toContain('Hola, Andrea. Pediste cambiar tu contraseña del panel.');
    expect(siete.contrasena.text).toContain('El botón sirve 24 horas. Si no lo pediste, ignora este correo: tu contraseña sigue igual.');
    expect(siete.confirma.subject).toBe('Confirma tu correo de LÜMA');
    expect(previaDe(siete.confirma.html)).toBe('Con este correo vas a entrar al panel. Tienes 24 horas.');
    expect(siete.confirma.text).toContain('Hola, Andrea. Con este correo vas a entrar al panel. Tu contraseña sigue igual.');
    expect(siete.confirma.text).toContain(`Confirmar mi correo: ${CONFIRMAR}`);
    expect(siete.confirma.text).toContain('El botón sirve 24 horas. Si no sabes de qué se trata, ignora este correo.');
  });

  it('cambió su correo (alumna): «¿No fuiste tú?» con el botón a WhatsApp, y el pie ya no repite el WhatsApp', () => {
    const m = siete.correoAlumna;
    expect(m.subject).toBe('Cambió el correo de tu cuenta');
    expect(previaDe(m.html)).toBe('Desde hoy entras a la app con tu correo nuevo.');
    expect(m.text).toContain('Hola, Sofía. Desde hoy entras a la app con tu correo nuevo. Si entras con este, se crea una cuenta aparte.');
    expect(m.text).toContain('Tus clases y tu paquete siguen igual.');
    expect(m.html).toContain('¿No fuiste tú?');
    expect(m.html).toContain(`class="bta" href="${esc(wa.url)}"`);
    expect(m.html).toContain('>Escribir por WhatsApp<');
    expect(m.html).not.toContain(waEnPie);
    expect(m.html).not.toContain('Si el botón no abre');
  });

  it('cambió su correo (equipo)', () => {
    const m = siete.correoEquipo;
    expect(previaDe(m.html)).toBe('Desde hoy entras al panel con tu correo nuevo.');
    expect(m.text).toContain('Hola, Andrea. Desde hoy entras al panel con tu correo nuevo. Este ya no sirve para entrar.');
    expect(m.text).not.toContain('cuenta aparte');
  });

  it('sin WhatsApp en los datos del estudio, «Cambió tu correo» no lleva la pregunta ni el botón', () => {
    const m = emailChangedEmail({ name: 'Sofía', donde: 'app', footer: { ...footer, whatsapp: undefined }, assetsBase: base.assetsBase });
    expect(m.html).not.toContain('¿No fuiste');
    expect(m.html).not.toContain('class="bta"');
  });

  it('escapa el nombre, y un enlace con otro esquema queda en «#» en el botón, en la dirección para copiar y fuera del texto', () => {
    const m = accountEmail({ kind: 'invite', name: '<b>Ana</b> & "Lu"', url: 'javascript:alert(1)', ...base });
    expect(m.html).toContain('&lt;b&gt;Ana&lt;/b&gt; &amp; &quot;Lu&quot;');
    expect(m.html).not.toContain('<b>Ana');
    expect(m.html).not.toContain('javascript:');
    expect(m.text).not.toContain('javascript:');
  });
});

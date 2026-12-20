import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { armarCorreoRecibo } from '@/lib/email/recibo';
import { footerFrom } from '@/lib/email/footer';
import { esc } from '@/lib/email/layout';
import { LO_QUE_SALE, letrasDe, previaDe } from './helpers/correos';

/*
 * P4 · El correo del recibo (T7, dibujo `p-cor`; respuesta 4 del usuario: con la plantilla vigente «El boleto» y sin
 * «¿Algo no cuadra?»). La escena es la del dibujo: Sofía Martínez, 12 clases, $2,100, 30 días, tarjeta 4242.
 */

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const base = { footer, assetsBase: 'https://app.prueba.mx/correo' };
const VENTA = '0b6f5c1e-3c2a-4d7e-9f10-2a3b4c5d6e7f';
const LIGA = `https://reservas.prueba.mx/cuenta/pagos/${VENTA}`;

const SNAPSHOT: ReciboSnapshot = {
  v: 1,
  tipo: 'pago',
  folio: 'R-2026-00128',
  fecha: '2026-11-30',
  estudio: { nombre: 'LÜMA Pilates', direccion: 'Av. Bonampak 77, SM 3, Cancún, Q. Roo', razonSocial: null, rfc: null },
  cliente: 'Sofía Martínez',
  renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
  pagos: [{ forma: 'en_linea', montoCents: 210000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }],
  iva: { modo: 'no_mostrar', tasa: 16, baseCents: null, ivaCents: null },
  totalCents: 210000,
};
const DATOS = {
  snapshot: SNAPSHOT,
  liga: LIGA,
  correo: 'sofia.martinez@gmail.com',
  nombre: 'Sofía',
  // 9:12 AM en Cancún (UTC−5).
  emitido: new Date('2026-11-30T14:12:00Z'),
  clases: 12,
  vigenciaDias: 30,
  entregado: true,
};
const armar = armarCorreoRecibo(base);

/** El texto que se ve en el HTML (sin la vista previa oculta), sin etiquetas ni espacios duros, para buscar frases. */
const visible = (html: string) =>
  html
    .slice(html.indexOf('<div class="pg"'))
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&amp;/g, '&');

describe('el correo del recibo (P4, `p-cor`, con «El boleto»)', () => {
  const m = armar(DATOS);

  it('va a su correo, con el asunto del dibujo', () => {
    expect(m.to).toBe('sofia.martinez@gmail.com');
    expect(m.subject).toBe('Tu recibo de LÜMA: 12 clases');
  });

  it('el título, el saludo, la ficha y la liga a Pagos y recibos, en ese orden', () => {
    const v = visible(m.html);
    const orden = [
      'Tu recibo',
      'Gracias por tu compra, Sofía. Ya tienes tus 12 clases.',
      'Folio',
      'R-2026-00128',
      'Fecha',
      '30 nov 2026, 9:12 AM',
      'Paquete',
      '12 clases',
      'Vigencia',
      '30 días',
      'Pagaste con',
      'Tarjeta terminada en 4242',
      'Total',
      '$2,100.00 MXN',
      'Lo puedes ver y descargar cuando quieras en Pagos y recibos.',
    ];
    let desde = 0;
    for (const t of orden) {
      const i = v.indexOf(t, desde);
      expect(i, t).toBeGreaterThanOrEqual(desde);
      desde = i + t.length;
    }
    expect(m.html).toContain(`<h1 class="ink"`);
  });

  it('«Pagos y recibos» es la liga a su recibo, en tierra y sin raya', () => {
    expect(m.html).toContain(`<a class="ac" href="${esc(LIGA)}" target="_blank" style="color:#9c5449;text-decoration:none;font-weight:500;">Pagos y recibos</a>`);
  });

  it('la ficha: fondo marfil con radio 16 y 22 · 24 de aire; la etiqueta de 120 en 16/25 gris y el dato en 17/25, 500', () => {
    expect(m.html).toContain('padding:22px 24px;background-color:#f9f3e8;border-radius:16px;');
    expect(m.html).toMatch(/width:120px;padding:0 10px 0 0;[^"]*font-size:16px;line-height:25px;color:#6b625b;/);
    expect(m.html).toMatch(/font-size:17px;line-height:25px;font-weight:500;color:#2c2c2c;/);
  });

  it('el logo es la imagen del sistema, no letra', () => {
    expect(m.html).toContain('src="https://app.prueba.mx/correo/logo-carbon.png"');
    // Lo primero que se lee es el título: arriba no va «LÜMA» escrito (con las imágenes apagadas sale su texto alterno).
    expect(visible(m.html).trim().startsWith('Tu recibo')).toBe(true);
  });

  it('lo que ya no lleva ningún correo, y nada por debajo de 16', () => {
    for (const s of LO_QUE_SALE) {
      expect(m.html).not.toContain(s);
      expect(m.text).not.toContain(s);
    }
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
  });

  it('la vista previa es el saludo', () => {
    expect(previaDe(m.html)).toBe('Gracias por tu compra, Sofía. Ya tienes tus 12 clases.');
  });

  it('el texto simple dice lo mismo, con la liga escrita', () => {
    expect(m.text).toContain('Tu recibo');
    expect(m.text).toContain('Gracias por tu compra, Sofía. Ya tienes tus 12 clases.');
    for (const r of ['Folio: R-2026-00128', 'Fecha: 30 nov 2026, 9:12 AM', 'Paquete: 12 clases', 'Vigencia: 30 días', 'Pagaste con: Tarjeta terminada en 4242', 'Total: $2,100.00 MXN']) {
      expect(m.text).toContain(r);
    }
    expect(m.text).toContain(`Lo puedes ver y descargar cuando quieras en Pagos y recibos.\n${LIGA}`);
    expect(m.text).toContain(footer.direccion!);
  });

  it('escapa los datos de la alumna y del recibo', () => {
    const malo = armar({
      ...DATOS,
      nombre: 'Sofía <b>',
      snapshot: { ...SNAPSHOT, folio: 'R-<x>', renglones: [{ ...SNAPSHOT.renglones[0], nombre: '12 "clases" & <i>' }] },
    });
    expect(malo.html).not.toContain('<b>');
    expect(malo.html).not.toContain('<x>');
    expect(malo.html).not.toContain('<i>');
    expect(malo.html).toContain('Sofía &lt;b&gt;');
    // La última palabra va pegada a la anterior con un espacio duro (`junta`).
    expect(malo.html).toMatch(/12 &quot;clases&quot; &amp;[ \u00a0]&lt;i&gt;/);
  });

  it('una liga que no es http(s) no llega al HTML ni al texto', () => {
    const malo = armar({ ...DATOS, liga: 'javascript:alert(1)' });
    expect(malo.html).not.toContain('javascript:');
    expect(malo.text).not.toContain('javascript:');
    expect(malo.html).toContain('href="#"');
  });
});

describe('lo que el dibujo no trae (respuesta 1 del usuario: se quita la frase, no se escribe otra)', () => {
  it('con una clase: el asunto en singular y sin el saludo («tus N clases» solo se dibujó con varias)', () => {
    const m = armar({ ...DATOS, clases: 1, snapshot: { ...SNAPSHOT, renglones: [{ ...SNAPSHOT.renglones[0], nombre: 'Clase suelta' }] } });
    expect(m.subject).toBe('Tu recibo de LÜMA: 1 clase');
    expect(m.html).not.toContain('Gracias por tu compra');
    expect(m.text).not.toContain('Gracias por tu compra');
    expect(visible(m.html)).toContain('Clase suelta');
  });

  it('con el Ilimitado: sin asunto propio (va el título, «Tu recibo») y sin el saludo', () => {
    const m = armar({ ...DATOS, clases: null });
    expect(m.subject).toBe('Tu recibo');
    expect(m.html).not.toContain('Gracias por tu compra');
  });

  it('sin tarjeta (SPEI o la pasarela no dijo los últimos 4): sin el renglón «Pagaste con»', () => {
    const m = armar({ ...DATOS, snapshot: { ...SNAPSHOT, pagos: [{ ...SNAPSHOT.pagos[0], forma: 'spei', marca: null, ultimos4: null }] } });
    expect(m.html).not.toContain('Pagaste con');
    expect(m.text).not.toContain('Pagaste con');
    expect(visible(m.html)).toContain('$2,100.00 MXN');
  });

  it('con más de una forma de pago (R17): sin el renglón «Pagaste con»', () => {
    const dos = [
      { ...SNAPSHOT.pagos[0], montoCents: 100000 },
      { forma: 'efectivo' as const, montoCents: 110000, marca: null, ultimos4: null, cartera: null, meses: null },
    ];
    const m = armar({ ...DATOS, snapshot: { ...SNAPSHOT, pagos: dos } });
    expect(m.html).not.toContain('Pagaste con');
    expect(m.text).not.toContain('Pagaste con');
    expect(m.text).not.toContain('Tarjeta terminada');
  });

  it('una hora de otro día no se escribe: con el recibo del 30 y las 00:10 del 1, solo «30 nov 2026»', () => {
    const m = armar({ ...DATOS, emitido: new Date('2026-12-01T05:10:00Z') });
    expect(m.text).toContain('Fecha: 30 nov 2026');
    expect(m.text).not.toContain('12:10 AM');
    expect(m.text).not.toContain('1 dic');
  });

  it('sin entregar (el renglón sin paquete): sin «Ya tienes tus 12 clases»', () => {
    const m = armar({ ...DATOS, entregado: false });
    expect(m.html).not.toContain('Gracias por tu compra');
    expect(m.text).not.toContain('Ya tienes tus');
    expect(m.subject).toBe('Tu recibo de LÜMA: 12 clases');
  });

  it('sin vigencia guardada: sin el renglón «Vigencia»', () => {
    const m = armar({ ...DATOS, vigenciaDias: null });
    expect(m.html).not.toContain('Vigencia');
  });
});

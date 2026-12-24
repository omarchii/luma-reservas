import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFParse } from 'pdf-parse';
import type { ReciboParaAlumna } from '@/lib/compra/recibos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';

/*
 * El PDF del recibo (T6, P4; spec 3b §8). El texto del PDF se saca con `pdf-parse` (las letras van incrustadas como
 * subconjunto, así que el flujo no trae las cadenas tal cual: hay que leerlo como lo lee un visor).
 */

const getAlumna = vi.hoisted(() => vi.fn());
const reciboDeAlumna = vi.hoisted(() => vi.fn());
const contacto = vi.hoisted(() => ({ whatsapp: { texto: '+52 998 123 4567', digits: '529981234567' } as { texto: string; digits: string } | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna }));
vi.mock('@/lib/compra/recibos', () => ({ reciboDeAlumna }));
vi.mock('@/lib/alumna/contacto', () => ({ loadStudioContact: async () => contacto }));

import { GET } from '@/app/api/alumna/recibos/[venta]/route';
import { armarReciboPdf } from '@/lib/compra/recibo-pdf';
import { SITE_HOST } from '@/lib/site-url';

const VENTA = '0b6f5c1e-3c2a-4d7e-9f10-2a3b4c5d6e7f';
const AJENA = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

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

const recibo = (over: Partial<ReciboParaAlumna> = {}): ReciboParaAlumna => ({
  saleId: VENTA,
  estado: 'vigente',
  snapshot: SNAPSHOT,
  sustituidoPor: null,
  devoluciones: [],
  devolucionesEmitido: [],
  // 9:12 AM de Cancún (UTC−5).
  emitido: new Date('2026-11-30T14:12:00Z'),
  vigenciaDias: 30,
  reemplazaA: null,
  clases: 12,
  ...over,
});
/** Lo que pasa la ruta de la alumna; el panel puede llamar sin los opcionales. */
const BASE = { snapshot: SNAPSHOT, vigenciaDias: 30, devoluciones: [], reemplazaA: null };

const llamar = (venta: string) => GET(new Request(`http://x/api/alumna/recibos/${venta}`), { params: Promise.resolve({ venta }) });

async function textoDe(pdf: Buffer | ArrayBuffer): Promise<string> {
  const p = new PDFParse({ data: new Uint8Array(pdf) });
  try {
    return (await p.getText()).text;
  } finally {
    await p.destroy();
  }
}

/**
 * Las etiquetas van en mayúsculas y con espaciado (`.gp-pd-et`), y el lector las saca letra por letra («R E C I B O»):
 * se compara sin espacios y sin distinguir mayúsculas.
 */
const plano = (t: string) => t.replace(/\s/g, '').toLowerCase();

beforeEach(() => {
  getAlumna.mockReset();
  reciboDeAlumna.mockReset();
  contacto.whatsapp = { texto: '+52 998 123 4567', digits: '529981234567' };
});

describe('GET /api/alumna/recibos/[venta]', () => {
  it('sin sesión: 401 y no pregunta por el recibo', async () => {
    getAlumna.mockResolvedValue(null);
    expect((await llamar(VENTA)).status).toBe(401);
    expect(reciboDeAlumna).not.toHaveBeenCalled();
  });

  it('la venta de otra alumna (reciboDeAlumna da null): 404', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(null);
    expect((await llamar(AJENA)).status).toBe(404);
    expect(reciboDeAlumna).toHaveBeenCalledWith({}, 'alumna-1', AJENA);
  });

  it('un id que no es uuid: 404 sin preguntar a la base', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    expect((await llamar('no-es-uuid')).status).toBe(404);
    expect(reciboDeAlumna).not.toHaveBeenCalled();
  });

  it('un recibo cancelado: 404 (no hay qué descargar)', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo({ estado: 'cancelado' }));
    expect((await llamar(VENTA)).status).toBe(404);
    reciboDeAlumna.mockResolvedValue(recibo({ estado: 'cancelado', snapshot: null }));
    expect((await llamar(VENTA)).status).toBe(404);
  });

  it('el suyo: 200, PDF para bajar, sin guardarse, con folio, quién pagó, total y «no es una factura»', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo());
    const res = await llamar(VENTA);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="recibo-R-2026-00128.pdf"');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const bytes = await res.arrayBuffer();
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const texto = await textoDe(bytes);
    expect(texto).toContain('R-2026-00128');
    expect(plano(texto)).toContain(plano('Recibimos de'));
    expect(texto).toContain('Sofía Martínez');
    expect(texto).toContain('$2,100.00 MXN');
    expect(texto).toContain('Este recibo no es una factura. Si la necesitas, pídela por WhatsApp con este folio.');
  });

  it('el suyo trae la hora, «Paquete de 12 clases» y el pie con el WhatsApp de Datos del estudio y la web (R16)', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo());
    const texto = await textoDe(await (await llamar(VENTA)).arrayBuffer());
    expect(texto).toContain('30 de noviembre de 2026, 9:12 AM');
    expect(texto).toContain('Paquete de 12 clases');
    expect(texto).toContain(`WhatsApp +52 998 123 4567 · ${SITE_HOST}`);
  });

  it('sin WhatsApp en Datos del estudio, el pie lleva solo la web', async () => {
    contacto.whatsapp = null;
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo());
    const texto = await textoDe(await (await llamar(VENTA)).arrayBuffer());
    expect(texto).not.toContain('WhatsApp +52');
    expect(texto).toContain(SITE_HOST);
  });

  it('el nombre del archivo: sin comillas ni saltos de renglón; si el folio queda vacío, «recibo.pdf»', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo({ snapshot: { ...SNAPSHOT, folio: 'R-2026"\r\n-00128' } }));
    expect((await llamar(VENTA)).headers.get('Content-Disposition')).toBe('attachment; filename="recibo-R-2026-00128.pdf"');
    reciboDeAlumna.mockResolvedValue(recibo({ snapshot: { ...SNAPSHOT, folio: '"\r\n ' } }));
    expect((await llamar(VENTA)).headers.get('Content-Disposition')).toBe('attachment; filename="recibo.pdf"');
  });
});

describe('armarReciboPdf', () => {
  it('lo que dice el dibujo, en su orden, con lo que guardó el recibo', async () => {
    const texto = await textoDe(
      await armarReciboPdf({ ...BASE, emitido: new Date('2026-11-30T14:12:00Z'), clases: 12, contacto: { whatsapp: '+52 998 123 4567', web: 'lumapilates.mx' } }),
    );
    const orden = ['LÜMA', 'Pilates · Cancún', 'Recibo', 'R-2026-00128', '30 de noviembre de 2026, 9:12 AM', 'Recibimos de', 'Sofía Martínez', 'Concepto', 'Vigencia', 'Importe', 'Paquete de 12 clases', '30 días', '$2,100.00', 'Total', '$2,100.00 MXN', 'Forma de pago', 'Tarjeta terminada en 4242', 'LÜMA Pilates', 'Av. Bonampak 77, SM 3, Cancún, Q. Roo', 'WhatsApp +52 998 123 4567 · lumapilates.mx', 'Este recibo no es una factura.'];
    const todo = plano(texto);
    let desde = 0;
    for (const t of orden.map(plano)) {
      const i = todo.indexOf(t, desde);
      expect(i, `«${t}» después de lo anterior`).toBeGreaterThanOrEqual(0);
      desde = i + t.length;
    }
  });

  it('de la tarjeta, solo los últimos 4: nunca un número de tarjeta', async () => {
    const texto = await textoDe(await armarReciboPdf(BASE));
    expect(texto).toContain('Tarjeta terminada en 4242');
    expect(texto.replace(/\s/g, '')).not.toMatch(/\d{12,}/);
  });

  it('sin vigencia guardada, la vigencia va vacía; SPEI (sin texto aprobado), no sale «Forma de pago»', async () => {
    const spei: ReciboSnapshot = { ...SNAPSHOT, pagos: [{ forma: 'spei', montoCents: 210000, marca: null, ultimos4: null, cartera: null, meses: null }] };
    const texto = await textoDe(await armarReciboPdf({ ...BASE, snapshot: spei, vigenciaDias: null }));
    expect(texto).not.toContain('30 días');
    expect(plano(texto)).not.toContain(plano('Forma de pago'));
    expect(texto).not.toContain('Tarjeta terminada');
  });

  it('cómo pagó con la misma función que la pantalla (R17): «Efectivo»; con dos formas, no sale', async () => {
    const pago = (forma: 'efectivo' | 'terminal', montoCents: number) => ({ forma, montoCents, marca: null, ultimos4: null, cartera: null, meses: null });
    const efectivo = await textoDe(await armarReciboPdf({ ...BASE, snapshot: { ...SNAPSHOT, pagos: [pago('efectivo', 210000)] } }));
    expect(efectivo).toContain('Efectivo');
    const dos = await textoDe(await armarReciboPdf({ ...BASE, snapshot: { ...SNAPSHOT, pagos: [pago('efectivo', 100000), pago('terminal', 110000)] } }));
    expect(plano(dos)).not.toContain(plano('Forma de pago'));
    expect(dos).not.toContain('Efectivo');
  });

  it('sin los opcionales (firma de antes): solo el día, el nombre guardado y sin pie de contacto', async () => {
    const texto = await textoDe(await armarReciboPdf(BASE));
    expect(texto).toContain('30 de noviembre de 2026');
    expect(texto).not.toMatch(/\d:\d\d [AP]M/);
    expect(texto).not.toContain('Paquete de');
    expect(texto).toContain('12 clases');
    expect(texto).not.toContain('WhatsApp +52');
  });

  it('con una sola clase o el Ilimitado, el concepto es el nombre guardado (no hay dibujo de «Paquete de 1 clase»)', async () => {
    for (const clases of [1, null]) {
      const texto = await textoDe(await armarReciboPdf({ ...BASE, clases }));
      expect(texto).not.toContain('Paquete de');
      expect(texto).toContain('12 clases');
    }
  });

  it('una hora de otro día no se escribe: un cobro de las 23:50 avisado a las 00:10 dice solo su día', async () => {
    // El recibo es del 30 (día del cobro); `emitido` llega con las 00:10 del 1 de diciembre (Cancún).
    const texto = await textoDe(await armarReciboPdf({ ...BASE, emitido: new Date('2026-12-01T05:10:00Z') }));
    expect(texto).toContain('30 de noviembre de 2026');
    expect(texto).not.toContain('12:10 AM');
    expect(texto).not.toContain('1 de diciembre');
  });

  it('el correo de la alumna no sale (el recibo no lo guarda)', async () => {
    const texto = await textoDe(await armarReciboPdf({ ...BASE, clases: 12, contacto: { whatsapp: '+52 998 123 4567', web: 'lumapilates.mx' } }));
    expect(texto).not.toContain('@');
  });

  it('razón social y RFC solo si el recibo los guardó', async () => {
    const sin = await textoDe(await armarReciboPdf(BASE));
    expect(sin).not.toContain('RFC');
    const con: ReciboSnapshot = { ...SNAPSHOT, estudio: { ...SNAPSHOT.estudio, razonSocial: 'Luma Estudio SA de CV', rfc: 'LES201231AB1' } };
    const texto = await textoDe(await armarReciboPdf({ ...BASE, snapshot: con }));
    expect(texto).toContain('Luma Estudio SA de CV · LES201231AB1');
  });
});

/*
 * U2 de los arreglos de U4 (DIBUJO-u, `u-pdf`): lo devuelto, bajo «Forma de pago». Los datos son los del dibujo.
 * Para compararlo a la vista, sin navegador: `FOTOS_PDF=<carpeta> pnpm exec vitest run tests/compra-recibo-pdf.test.ts` deja
 * cada caso como imagen de 816 × 1056 (`u-pdf-<caso>-<hoja>.png`), del tamaño de la hoja del dibujo.
 */
describe('armarReciboPdf con devoluciones (DIBUJO-u)', () => {
  type Pago = ReciboSnapshot['pagos'][number];
  const pago = (montoCents: number, x: Partial<Pago> = {}): Pago => ({ forma: 'terminal', montoCents, marca: 'visa', ultimos4: '4242', cartera: null, meses: null, ...x });
  const renglon = (nombre: string, cents: number) => ({ nombre, listaCents: cents, descuentoCents: 0, totalCents: cents, cortesia: false });
  const ESTUDIO = { ...SNAPSHOT.estudio, razonSocial: 'Razón social del estudio', rfc: 'RFC del estudio' };
  const RECIBO_16: ReciboSnapshot = { ...SNAPSHOT, tipo: 'pago', folio: 'R-2026-00041', fecha: '2026-08-03', estudio: ESTUDIO, renglones: [renglon('16 clases', 265_000)], pagos: [pago(265_000)], totalCents: 265_000 };
  /**
   * El recibo todavía no guarda el código (parte t, sin programar): un segundo renglón ocupa lo mismo que ocupará el suyo.
   */
  const CON_OTRO_RENGLON: ReciboSnapshot = { ...RECIBO_16, renglones: [renglon('16 clases', 265_000), renglon('Código BIENVENIDA', 0)] };
  const dev = (folio: string, fecha: string, cents: number, x: Partial<Pago> = {}): ReciboSnapshot => ({
    ...RECIBO_16, tipo: 'devolucion', devuelveDe: 'R-2026-00041', folio, fecha, renglones: [renglon('16 clases', cents)], pagos: [pago(cents, x)], totalCents: cents,
  });
  const TOTAL = [dev('D-2026-00003', '2026-08-05', 265_000)];
  const DOS = [dev('D-2026-00003', '2026-08-05', 100_000), dev('D-2026-00007', '2026-08-12', 65_000)];
  const NO_SE_SABE = { forma: 'pasarela', ultimos4: null, marca: null } as const;

  /** El texto de cada hoja; con `FOTOS_PDF`, también su imagen. */
  async function hojas(caso: string, devoluciones: ReciboSnapshot[], snapshot = RECIBO_16): Promise<string[]> {
    const pdf = await armarReciboPdf({
      snapshot, devoluciones, vigenciaDias: 45, reemplazaA: null, emitido: new Date('2026-08-03T23:40:00Z'), clases: 16, contacto: { whatsapp: '+52 998 123 4567', web: 'lumapilates.mx' },
    });
    const p = new PDFParse({ data: new Uint8Array(pdf) });
    try {
      const carpeta = process.env.FOTOS_PDF;
      if (carpeta) {
        mkdirSync(carpeta, { recursive: true });
        for (const [i, h] of (await p.getScreenshot({ desiredWidth: 816 })).pages.entries()) writeFileSync(path.join(carpeta, `u-pdf-${caso}-${i + 1}.png`), h.data);
      }
      return (await p.getText()).pages.map((h) => h.text);
    } finally {
      await p.destroy();
    }
  }
  const enOrden = (texto: string, orden: string[]) => {
    const todo = plano(texto);
    let desde = 0;
    for (const t of orden.map(plano)) {
      const i = todo.indexOf(t, desde);
      expect(i, `«${t}» después de lo anterior`).toBeGreaterThanOrEqual(0);
      desde = i + t.length;
    }
  };

  it('sin devoluciones, nada nuevo', async () => {
    const [h, ...mas] = await hojas('hoy', []);
    expect(mas).toEqual([]);
    expect(plano(h)).not.toContain(plano('Devoluci'));
  });

  it('una: «Devolución», folio, fecha, forma e importe bajo «Forma de pago»; el total pagado no cambia y no hay «Total devuelto»', async () => {
    const [h, ...mas] = await hojas('total', TOTAL);
    expect(mas).toEqual([]);
    enOrden(h, ['Total', '$2,650.00 MXN', 'Forma de pago', 'Tarjeta terminada en 4242', 'Devolución', 'Folio', 'Fecha', 'Forma', 'Importe', 'D-2026-00003', '5 de agosto de 2026', 'Tarjeta terminada en 4242', '$2,650.00', 'LÜMA Pilates', 'Este recibo no es una factura.']);
    expect(plano(h)).not.toContain(plano('Total devuelto'));
    expect(plano(h)).not.toContain(plano('Devoluciones'));
  });

  it('parcial: el total pagado sigue entero, sin resta ni signo menos', async () => {
    const [h] = await hojas('parcial', [DOS[0]]);
    enOrden(h, ['$2,650.00 MXN', 'Devolución', '$1,000.00']);
    expect(h).not.toContain('1,650');
    expect(h).not.toMatch(/[-−]\s*\$/);
  });

  it('dos: «Devoluciones» y «Total devuelto» con la suma', async () => {
    const [h, ...mas] = await hojas('dos', DOS);
    expect(mas).toEqual([]);
    enOrden(h, ['$2,650.00 MXN', 'Devoluciones', 'D-2026-00003', '5 de agosto de 2026', '$1,000.00', 'D-2026-00007', '12 de agosto de 2026', '$650.00', 'Total devuelto', '$1,650.00 MXN', 'LÜMA Pilates']);
  });

  it('dos y un renglón de código: todo en una hoja, con el pie completo', async () => {
    const [h, ...mas] = await hojas('dos-con-codigo', DOS, CON_OTRO_RENGLON);
    expect(mas).toEqual([]);
    enOrden(h, ['Código BIENVENIDA', 'Total devuelto', '$1,650.00 MXN', 'LÜMA Pilates', 'Este recibo no es una factura.']);
  });

  it('la forma: sin sus últimos 4, «Tarjeta»; si no se sabe de ninguna, sin columna; si de una sí y de otra no, su celda vacía', async () => {
    const sin4 = (await hojas('sin4', DOS.map((d) => ({ ...d, pagos: [pago(d.totalCents, { ultimos4: null })] }))))[0];
    expect(sin4.match(/Tarjeta terminada en 4242/g)).toHaveLength(1); // la de «Forma de pago»
    expect(sin4.match(/Tarjeta/g)).toHaveLength(3);
    const nada = (await hojas('nada', DOS.map((d) => ({ ...d, pagos: [pago(d.totalCents, NO_SE_SABE)] }))))[0];
    expect(plano(nada)).toContain(plano('Folio Fecha Importe'));
    enOrden(nada, ['Devoluciones', '5 de agosto de 2026', '$1,000.00', 'Total devuelto', '$1,650.00 MXN']);
    const mixta = (await hojas('mixta', [DOS[0], { ...DOS[1], pagos: [pago(65_000, NO_SE_SABE)] }]))[0];
    expect(plano(mixta)).toContain(plano('Folio Fecha Forma Importe'));
    expect(mixta.match(/Tarjeta/g)).toHaveLength(2);
  });

  it('ningún dato se parte, tampoco las fechas más largas', async () => {
    const dias = Array.from({ length: 21 }, (_, i) => i + 10);
    const h = (await hojas('fechas', dias.map((d) => dev(`D-2026-000${d}`, `2026-09-${d}`, 1_000)))).join('\n');
    for (const d of dias) expect(h).toContain(`${d} de septiembre de 2026`);
  });

  it('con más de las que caben (sin dibujo): sigue en otra hoja, con todos los datos y el pie entero en la última', async () => {
    for (const [caso, n, snapshot] of [['tres-con-codigo', 3, CON_OTRO_RENGLON], ['cuatro', 4, RECIBO_16], ['treinta', 30, RECIBO_16]] as const) {
      const muchas = Array.from({ length: n }, (_, i) => dev(`D-2026-001${String(i).padStart(2, '0')}`, '2026-09-30', 1_000 + i));
      const hs = await hojas(caso, muchas, snapshot);
      expect(hs.length, caso).toBeGreaterThan(1);
      for (const d of muchas) expect(hs.filter((h) => h.includes(d.folio)), `${caso} ${d.folio}`).toHaveLength(1);
      enOrden(hs.at(-1)!, ['Razón social del estudio', 'Av. Bonampak 77', 'Este recibo no es una factura.']);
      expect(hs.slice(0, -1).join('')).not.toContain('Razón social del estudio');
    }
  });

  it('no dice cuándo ni por dónde llega el dinero, ni «reembolso» o «Regresó a»', async () => {
    const h = (await hojas('dos', DOS)).join(' ').toLowerCase();
    for (const no of ['reembolso', 'regresó', 'días hábiles', 'banco', 'conekta', 'saldo', 'llega']) expect(h).not.toContain(no);
  });

  it('la ruta de la alumna le pasa sus devoluciones', async () => {
    getAlumna.mockResolvedValue({ id: 'alumna-1' });
    reciboDeAlumna.mockResolvedValue(recibo({ snapshot: RECIBO_16, devoluciones: TOTAL, devolucionesEmitido: [null], clases: 16 }));
    expect(await textoDe(await (await llamar(VENTA)).arrayBuffer())).toContain('D-2026-00003');
  });
});

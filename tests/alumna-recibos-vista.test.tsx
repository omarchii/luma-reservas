import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// La cabeza de la página hija lleva la ✕ con `LigaRegreso`, que lee el router; aquí no hay router.
vi.mock('next/navigation', () => ({ usePathname: () => '/cuenta/pagos', useRouter: () => ({ back: () => {}, push: () => {} }) }));

import { RecibosLista } from '@/components/alumna/recibos/lista';
import { ReciboVista } from '@/components/alumna/recibos/recibo';
import type { ReciboEnLista, ReciboParaAlumna } from '@/lib/compra/recibos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';

/*
 * T5 (P2 y P3): la lista de Pagos y recibos y el recibo, como el dibujo (`DIBUJO-p.md`, `DIBUJO-r.md`). Nada se da por
 * pagado ni devuelto sin que lo digan las filas: cada estado sale solo de su clave.
 */

const fila = (x: Partial<ReciboEnLista>): ReciboEnLista => ({
  saleId: 's1',
  folio: 'R-2026-00128',
  fecha: '2026-11-30',
  paquete: '12 clases',
  totalCents: 210_000,
  estado: 'vigente',
  quedanClases: 12,
  devueltoCents: 0,
  deMasCents: 0,
  canal: 'en_linea',
  ...x,
});

const html = (recibos: ReciboEnLista[]) => renderToStaticMarkup(<RecibosLista recibos={recibos} />);
/** El texto sin etiquetas (React parte con `<!-- -->` lo que va junto). */
const texto = (h: string) => h.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '');
/** ¿Lleva este estado, con lo vivo («si») o lo pasado («no»)? */
const vivo = (h: string, t: string, v: 'si' | 'no') => new RegExp(`data-vivo="${v}"[^>]*>${t}<`).test(h);

describe('Pagos y recibos (P2)', () => {
  it('cada estado en dos palabras: lo vivo en carbón y lo pasado en gris, sin pastillas', () => {
    const h = html([
      fila({ saleId: 'a', estado: 'en_espera' }),
      fila({ saleId: 'b', estado: 'vigente', quedanClases: 6 }),
      fila({ saleId: 'c', estado: 'terminado', quedanClases: 0 }),
      fila({ saleId: 'd', estado: 'vencido' }),
      fila({ saleId: 'e', estado: 'anulado', devueltoCents: 265_000, quedanClases: null }),
      fila({ saleId: 'f', estado: 'sin_entregar', quedanClases: null }),
    ]);
    for (const t of ['En espera', 'Te quedan 6', 'Terminado', 'Vencido', 'Anulado', 'Pagado']) expect(h).toContain(`>${t}<`);
    expect(vivo(h, 'En espera', 'si')).toBe(true);
    expect(vivo(h, 'Te quedan 6', 'si')).toBe(true);
    expect(vivo(h, 'Terminado', 'no')).toBe(true);
    expect(vivo(h, 'Pagado', 'no')).toBe(true);
  });

  it('el renglón de más solo en «en espera», con devolución y sin entregar (éste en tierra, con ícono)', () => {
    const h = html([
      fila({ saleId: 'a', estado: 'en_espera' }),
      fila({ saleId: 'b', estado: 'anulado', devueltoCents: 265_000 }),
      fila({ saleId: 'c', estado: 'sin_entregar' }),
      fila({ saleId: 'd', estado: 'vigente' }),
    ]);
    expect(h).toContain('Empieza cuando se acabe el que tienes.');
    expect(h).toContain('Te devolvimos $2,650.');
    expect(h).toContain('Falta un detalle. El estudio te va a escribir.');
    expect(h.match(/data-aviso-fila="tierra"/g)).toHaveLength(1);
    // No es el `data-aviso` del «Listo»: con él, `alumna.css` apagaba «LÜMA» arriba en celular y tableta (T9, G1).
    expect(h).not.toMatch(/\sdata-aviso[\s=>]/);
  });

  it('cada compra con recibo abre su recibo; el nombre accesible termina en «Ver recibo»', () => {
    const h = html([fila({ saleId: 'abc', estado: 'vigente', quedanClases: 6 })]);
    expect(h).toContain('href="/cuenta/pagos/abc"');
    expect(h).toContain('aria-label="12 clases, 30 nov 2026, $2,100. Te quedan 6. Ver recibo"');
  });

  it('un pago confirmándose va arriba y aparte, con su aro, y no abre un recibo', () => {
    const h = html([fila({ saleId: 'conf', folio: null, estado: 'confirmando', quedanClases: null }), fila({ saleId: 'b' })]);
    expect(h.indexOf('Confirmando tu pago')).toBeLessThan(h.indexOf('<ul'));
    expect(h).toContain('12 clases · $2,100');
    expect(h).toContain('aria-label="Estamos confirmando tu pago de 12 clases, $2,100. Ver mi compra"');
    expect(h).not.toContain('href="/cuenta/pagos/conf"');
    // A la compra, con carga completa (R2): una liga normal, no un botón ni `<Link>`.
    expect(h).toMatch(/<a href="\/compra\/conf" aria-label="Estamos confirmando/);
  });

  it('cobrado de más: con una parte devuelta sigue «Te lo devolvemos.»; devuelto entero, «Te devolvimos $2,100.», sin aviso (F1)', () => {
    const de = (devueltoCents: number) => html([fila({ saleId: 'mas', folio: null, estado: 'cobrado_de_mas', quedanClases: null, deMasCents: 210_000, devueltoCents })]);
    expect(de(60_000)).toContain('Te lo devolvemos.');
    const h = de(210_000);
    expect(h).toContain('Te devolvimos $2,100.');
    expect(h).not.toMatch(/te lo devolvemos/i);
    expect(h).not.toContain('data-aviso-fila="tierra"');
    expect(h).toContain('Cobrado de más: te devolvimos $2,100. Ver mi compra');
  });

  it('cobrado de más (DIBUJO-r): renglón de la lista, en carbón y «Te lo devolvemos.» en tierra; no dice «recibo» y abre su compra', () => {
    const h = html([fila({ saleId: 'b' }), fila({ saleId: 'mas', folio: null, estado: 'cobrado_de_mas', quedanClases: null, deMasCents: 210_000 })]);
    expect(vivo(h, 'Cobrado de más', 'si')).toBe(true);
    expect(h).toContain('Te lo devolvemos.');
    expect(h.match(/data-aviso-fila="tierra"/g)).toHaveLength(1);
    expect(h).toContain('aria-label="12 clases, 30 nov 2026, $2,100. Cobrado de más: te lo devolvemos. Ver mi compra"');
    expect(h).not.toContain('href="/cuenta/pagos/mas"');
    expect(h).toMatch(/<a href="\/compra\/mas" aria-label="12 clases, 30 nov 2026, \$2,100\. Cobrado de más/);
    expect(h).not.toContain('<button');
    expect(h.indexOf('/cuenta/pagos/b')).toBeLessThan(h.indexOf('Cobrado de más'));
  });

  it('en revisión (DIBUJO-u): la misma forma del renglón «Cobrado de más», con otras dos frases y su nombre accesible', () => {
    const de = (estado: 'cobrado_de_mas' | 'en_revision') => html([fila({ saleId: 'mas', folio: null, estado, quedanClases: null, deMasCents: 210_000 })]);
    const h = de('en_revision');
    expect(vivo(h, 'En revisión', 'si')).toBe(true);
    expect(h).toMatch(/<a href="\/compra\/mas" aria-label="12 clases, 30 nov 2026, \$2,100\. En revisión: el estudio te va a escribir\. Ver mi compra"/);
    expect(h).toBe(
      de('cobrado_de_mas')
        .replace('Cobrado de más: te lo devolvemos', 'En revisión: el estudio te va a escribir')
        .replace('Cobrado de más', 'En revisión')
        .replace('Te lo devolvemos.', 'El estudio te va a escribir.'),
    );
  });

  it('lo cobrado de más de una venta pagada o anulada no pinta «Cobrado de más» (solo la clave lo dice)', () => {
    const h = html([fila({ estado: 'vigente', deMasCents: 210_000 }), fila({ saleId: 'x', estado: 'anulado', deMasCents: 210_000 })]);
    expect(h).not.toContain('Cobrado de más');
    expect(h).not.toContain('Te lo devolvemos.');
  });

  it('vacía: «Aquí van a salir tus recibos.» y «Ver paquetes»', () => {
    const h = html([]);
    expect(h).toContain('Aquí van a salir tus <em');
    expect(h).toContain('href="/paquetes"');
    expect(h).toContain('Ver paquetes');
    expect(h).not.toContain('<ul');
  });

  it('el Ilimitado vigente dice «Sin límite», en carbón como lo vivo (la palabra de Tu paquete)', () => {
    const h = html([fila({ estado: 'vigente', quedanClases: null })]);
    expect(vivo(h, 'Sin límite', 'si')).toBe(true);
    expect(h).toContain('aria-label="12 clases, 30 nov 2026, $2,100. Sin límite. Ver recibo"');
  });

  /*
   * Computadora: «Cómo está» al centro de su renglón. Sin renglón de más, todo va en un solo renglón de la cuadrícula (si
   * las piezas ocuparan dos, el renglón vacío se lleva la mitad del alto y «Cómo está» queda arriba del centro). Con
   * renglón de más, las demás piezas ocupan los dos y «Cómo está» con su renglón quedan juntos al centro (`.gp-c3`).
   */
  it('en computadora, las piezas ocupan dos renglones solo si hay renglón de más', () => {
    const sin = html([fila({ estado: 'vigente', quedanClases: 6 })]);
    expect(sin).not.toContain('lg:row-span-2');
    const con = html([fila({ estado: 'en_espera' })]);
    // El ícono, el paquete, la fecha, el total y la flecha.
    expect(con.match(/lg:row-span-2/g)).toHaveLength(5);
  });

  it('en computadora, las columnas y dónde se compró: «en línea» o «en el estudio»', () => {
    const h = html([fila({ saleId: 'a' }), fila({ saleId: 'b', canal: 'estudio' })]);
    for (const c of ['Paquete', 'Fecha', 'Cómo está', 'Total']) expect(h).toContain(`>${c}<`);
    expect(texto(h)).toContain('30 nov 2026 · en línea');
    expect(texto(h)).toContain('30 nov 2026 · en el estudio');
  });
});

const snap = (x: Partial<ReciboSnapshot> = {}): ReciboSnapshot =>
  ({
    v: 1,
    tipo: 'pago',
    folio: 'R-2026-00128',
    fecha: '2026-11-30',
    estudio: { nombre: 'LÜMA Pilates', direccion: 'Av. Bonampak 77, SM 3, Cancún, Q. Roo', razonSocial: null, rfc: null },
    cliente: 'Sofía Martínez',
    renglones: [{ nombre: '12 clases', listaCents: 210_000, descuentoCents: 0, totalCents: 210_000, cortesia: false }],
    pagos: [{ forma: 'en_linea', montoCents: 210_000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }],
    iva: { modo: 'incluido', tasa: 16, baseCents: null, ivaCents: null },
    totalCents: 210_000,
    ...x,
  }) as ReciboSnapshot;

const recibo = (x: Partial<ReciboParaAlumna> = {}): ReciboParaAlumna => ({
  saleId: 's1',
  estado: 'vigente',
  snapshot: snap(),
  sustituidoPor: null,
  devoluciones: [],
  devolucionesEmitido: [],
  // 9:12 AM de Cancún (UTC−5).
  emitido: new Date('2026-11-30T14:12:00Z'),
  vigenciaDias: 30,
  clases: 12,
  reemplazaA: null,
  ...x,
});
const rec = (r: ReciboParaAlumna, factura: string | null = 'https://wa.me/529981234567?text=R-2026-00128') => renderToStaticMarkup(<ReciboVista r={r} factura={factura} />);

describe('El recibo (P3)', () => {
  it('como cualquiera: folio, fecha y hora, paquete, vigencia en días, cómo pagó y el total con centavos y MXN', () => {
    const h = rec(recibo());
    expect(h).toContain('R-2026-00128');
    expect(h).toContain('30 nov 2026, 9:12 AM');
    expect(h).toContain('>12 clases<');
    expect(h).toContain('30 días');
    expect(h).toContain('Tarjeta terminada en 4242');
    expect(h).toContain('$2,100.00');
    expect(h).toContain('MXN');
    expect(h).toContain('LÜMA Pilates');
    expect(h).toContain('Av. Bonampak 77, SM 3, Cancún, Q. Roo');
    expect(h).not.toContain('no es una factura');
  });

  it('una hora de otro día no se escribe: con el recibo del 30 y las 00:10 del 1, solo «30 nov 2026»', () => {
    const h = texto(rec(recibo({ emitido: new Date('2026-12-01T05:10:00Z') })));
    expect(h).toContain('Fecha30 nov 2026');
    expect(h).not.toContain('12:10 AM');
  });

  it('razón social y RFC solo si el ajuste los tenía', () => {
    expect(rec(recibo())).not.toContain('RFC');
    const h = rec(recibo({ snapshot: snap({ estudio: { nombre: 'LÜMA Pilates', direccion: 'Av. Bonampak 77', razonSocial: 'Luma SA de CV', rfc: 'LUM010101AAA' } }) }));
    expect(h).toContain('Luma SA de CV · LUM010101AAA');
  });

  it('sin vigencia guardada, el renglón no sale', () => {
    expect(rec(recibo({ vigenciaDias: null }))).not.toContain('Vigencia');
  });

  it('«Descargar» es una liga al PDF, sin estado propio; «Pedir factura» abre WhatsApp con el folio', () => {
    const h = rec(recibo());
    expect(h).toContain('href="/api/alumna/recibos/s1"');
    expect(h).toContain('Descargar');
    expect(h).toContain('href="https://wa.me/529981234567?text=R-2026-00128"');
    expect(h).toContain('Pedir factura');
    expect(h).not.toContain('aria-busy="');
  });

  it('con devolución: sale dentro del recibo, con su folio, fecha y hora, monto y a dónde regresó; el total no se tacha', () => {
    const dev = snap({ tipo: 'devolucion', folio: 'D-2026-00003', fecha: '2026-12-02', pagos: [{ forma: 'pasarela', montoCents: 210_000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }], devuelveDe: 'R-2026-00128' } as Partial<ReciboSnapshot>);
    const h = rec(recibo({ devoluciones: [dev], devolucionesEmitido: [new Date('2026-12-02T15:15:00Z')] }));
    expect(h).toContain('Devolución');
    expect(h).toContain('D-2026-00003');
    expect(h).toContain('2 dic 2026, 10:15 AM');
    expect(h).toContain('$2,100.00 MXN');
    expect(h).toContain('Regresó a');
    expect(h).not.toContain('line-through');
  });

  it('una devolución con la hora de otro día, o sin hora: sale solo el día', () => {
    const dev = snap({ tipo: 'devolucion', folio: 'D-2026-00003', fecha: '2026-12-02', pagos: [{ forma: 'pasarela', montoCents: 210_000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null }], devuelveDe: 'R-2026-00128' } as Partial<ReciboSnapshot>);
    for (const hora of [new Date('2026-12-04T15:15:00Z'), null]) {
      const h = rec(recibo({ devoluciones: [dev], devolucionesEmitido: [hora] }));
      expect(h).toContain('2 dic 2026');
      expect(h).not.toContain('2 dic 2026, ');
    }
  });

  it('cómo pagó, con el patrón de la tarjeta: «Efectivo», «Tarjeta», «Transferencia»; SPEI no tiene texto', () => {
    const con = (forma: ReciboSnapshot['pagos'][number]['forma'], ultimos4: string | null = null) =>
      texto(rec(recibo({ snapshot: snap({ pagos: [{ forma, montoCents: 210_000, marca: null, ultimos4, cartera: null, meses: null }] }) })));
    expect(con('efectivo')).toContain('Pagaste conEfectivo');
    expect(con('terminal')).toContain('Pagaste conTarjeta');
    expect(con('terminal', '1881')).toContain('Pagaste conTarjeta terminada en 1881');
    expect(con('transferencia')).toContain('Pagaste conTransferencia');
    expect(con('spei')).not.toContain('Pagaste con');
    expect(con('en_linea')).not.toContain('Pagaste con');
  });

  it('con más de una forma de pago, «Pagaste con» no sale (R17)', () => {
    const h = rec(
      recibo({
        snapshot: snap({
          pagos: [
            { forma: 'efectivo', montoCents: 100_000, marca: null, ultimos4: null, cartera: null, meses: null },
            { forma: 'terminal', montoCents: 110_000, marca: 'visa', ultimos4: '4242', cartera: null, meses: null },
          ],
        }),
      }),
    );
    expect(h).not.toContain('Pagaste con');
    expect(h).not.toContain('Tarjeta terminada');
    expect(h).not.toContain('Efectivo');
  });

  it('una devolución en efectivo dice «Regresó a» «Efectivo»', () => {
    const dev = snap({ tipo: 'devolucion', folio: 'D-2026-00004', pagos: [{ forma: 'efectivo', montoCents: 50_000, marca: null, ultimos4: null, cartera: null, meses: null }], totalCents: 50_000, devuelveDe: 'R-2026-00128' } as Partial<ReciboSnapshot>);
    expect(texto(rec(recibo({ devoluciones: [dev], devolucionesEmitido: [new Date('2026-12-02T15:15:00Z')] })))).toContain('Regresó aEfectivo');
  });

  it('sustituido: el recibo nuevo dice a cuál reemplaza', () => {
    expect(rec(recibo({ reemplazaA: 'R-2026-00099' }))).toContain('Reemplaza al recibo R-2026-00099.');
  });

  it('cancelado de verdad (venta anulada, el recibo guardado sigue ahí): solo «Este recibo se canceló.»', () => {
    const h = rec(recibo({ estado: 'cancelado' }));
    expect(texto(h)).toBe('Este recibo se canceló.');
  });

  it('cancelado: «Este recibo se canceló.» y nada más (ni tarjeta ni botones)', () => {
    const h = rec(recibo({ estado: 'cancelado', snapshot: null }));
    expect(h).toContain('Este recibo se canceló.');
    expect(h).not.toContain('Descargar');
    expect(h).not.toContain('Pedir factura');
    expect(h).not.toContain('MXN');
  });
});

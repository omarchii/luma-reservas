import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// La hoja va en un portal, que no se pinta en el servidor: aquí, lo que lleva dentro.
vi.mock('@/components/alumna/sheet', () => ({
  ASheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? <section>{children}</section> : null),
  ASheetHeader: ({ title, lead }: { title: ReactNode; lead?: ReactNode }) => (
    <>
      <h2>{title}</h2>
      {lead ? <p>{lead}</p> : null}
    </>
  ),
}));

import { HojaTransferir, Transferir } from '@/components/alumna/compra/transferir';
import { mensajeTransferir, transferirDe, type DatosTransferir } from '@/lib/alumna/escribenos';
import { studioInstant } from '@/lib/booking/time';

/* «¿Prefieres transferir?» en Pago (parte w del dibujo de la compra, 1797936606-e792): el mensaje, los datos y la hoja. */

const AHORA = studioInstant('2026-12-09', '09:00');
const HOY = studioInstant('2026-12-09', '10:00');
const quien = { name: 'Sofía', lastName: 'Martínez' };
const contacto = { whatsapp: { texto: '+52 998 123 4567', digits: '529981234567' }, telefono: { texto: '+52 998 123 4567', url: 'tel:+529981234567' } };
const dice = (url: string) => new URL(url).searchParams.get('text');

describe('El mensaje de WhatsApp', () => {
  it('con clase y sin clase, como el dibujo', () => {
    expect(mensajeTransferir('Sofía Martínez', '12 clases', HOY, AHORA)).toBe('Hola, soy Sofía Martínez. Quiero pagar por transferencia el paquete 12 clases, para mi clase de hoy a las 10:00 AM.');
    expect(mensajeTransferir('Sofía Martínez', '12 clases', null, AHORA)).toBe('Hola, soy Sofía Martínez. Quiero pagar por transferencia el paquete 12 clases.');
  });
  it('mañana, otro día y sin nombre', () => {
    expect(mensajeTransferir('', 'Ilimitado', studioInstant('2026-12-10', '18:00'), AHORA)).toBe('Hola. Quiero pagar por transferencia el paquete Ilimitado, para mi clase de mañana a las 6:00 PM.');
    expect(mensajeTransferir('', 'Ilimitado', studioInstant('2026-12-15', '08:00'), AHORA)).toContain('para mi clase del martes 15 de diciembre a las 8:00 AM.');
  });
});

describe('Con quién hablar', () => {
  it('sale de Datos del estudio, con el teléfono como se lee', () => {
    const d = transferirDe(contacto, quien, '12 clases', HOY, AHORA);
    expect(d.whatsapp!.conClase).toMatch(/^https:\/\/wa\.me\/529981234567\?text=/);
    expect(dice(d.whatsapp!.conClase)).toContain('para mi clase de hoy');
    expect(dice(d.whatsapp!.sinClase)).not.toContain('clase de');
    expect(d.telefono).toEqual({ texto: '998 123 4567', url: 'tel:+529981234567' });
  });
  it('lo que falta va en null', () => {
    expect(transferirDe({ whatsapp: null, telefono: null }, quien, '12 clases', HOY, AHORA)).toEqual({ whatsapp: null, telefono: null });
  });
});

describe('La liga', () => {
  const DATOS = transferirDe(contacto, quien, '12 clases', HOY, AHORA);
  const pinta = (sale: boolean, escondida: boolean) => renderToStaticMarkup(<Transferir datos={DATOS} conClase sale={sale} escondida={escondida} />);
  const boton = (h: string) => /<button[^>]*data-liga-transferir[^>]*>/.exec(h)?.[0] ?? '';
  it('se ve y se toca', () => {
    const b = boton(pinta(true, false));
    expect(b).not.toContain('invisible');
    expect(b).not.toContain('aria-hidden');
    expect(b).not.toContain('tabindex');
  });
  it('con un cobro en camino: guarda su lugar, sin verse, tocarse ni enfocarse', () => {
    const h = pinta(true, true);
    const b = boton(h);
    expect(b).toMatch(/class="[^"]*\binvisible\b/);
    expect(b).toContain('aria-hidden="true"');
    expect(b).toContain('tabindex="-1"');
    // Lo demás, igual: por eso mide lo mismo.
    expect(h.replace(' invisible', '').replace(' aria-hidden="true" tabindex="-1"', '')).toBe(pinta(true, false));
  });
  it('sin poder pagar desde aquí, no está', () => {
    expect(pinta(false, false)).toBe('');
    expect(pinta(false, true)).toBe('');
  });
});

describe('La hoja', () => {
  const DATOS = transferirDe(contacto, quien, '12 clases', HOY, AHORA);
  const pinta = (x: Partial<DatosTransferir> = {}, conClase = true) => renderToStaticMarkup(<HojaTransferir open datos={{ ...DATOS, ...x }} conClase={conClase} onClose={() => undefined} />);
  const texto = (h: string) => h.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '|').replace(/\u00a0/g, ' ').replace(/\|+/g, '|');
  const enlaces = (h: string) => [...h.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));

  it('con clase: el renglón del lugar y los dos botones', () => {
    const h = pinta();
    expect(texto(h)).toBe('|Para transferir, habla con el |estudio.|Por transferencia no se guarda tu lugar. Si queda alguno, el estudio te reserva.|Escribir por WhatsApp|Llamar al 998 123 4567|');
    expect(enlaces(h)).toEqual([DATOS.whatsapp!.conClase, 'tel:+529981234567']);
    expect(h).toContain('aria-label="Llamar al estudio, 998 123 4567"');
  });
  it('sin clase a la vista: sin renglón, y el mensaje no la nombra', () => {
    const h = pinta({}, false);
    expect(h).not.toContain('lugar');
    expect(enlaces(h)[0]).toBe(DATOS.whatsapp!.sinClase);
  });
  it('con solo uno, ese es el principal; sin ninguno, Escríbenos', () => {
    const tel = pinta({ whatsapp: null });
    expect(tel).not.toContain('WhatsApp');
    expect(tel).toMatch(/<a href="tel:[^"]*"[^>]*class="[^"]*bg-ink/);
    expect(pinta({ telefono: null })).not.toContain('Llamar');
    expect(enlaces(pinta({ whatsapp: null, telefono: null }))).toEqual(['/cuenta/escribenos']);
  });
});

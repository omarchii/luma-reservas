import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/avisos', () => ({ pushKeyAction: vi.fn(), removeDeviceAction: vi.fn(), saveDeviceAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-resultado', () => ({ reservarDeCompraAccion: vi.fn(), tomarLugarDeCompraAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
// La liga del router, marcada: de la compra se sale siempre con carga completa (R2).
vi.mock('next/link', () => ({ default: ({ href, children, ...x }: { href: string; children: React.ReactNode }) => <a data-router="" href={href} {...x}>{children}</a> }));
const compu = vi.hoisted(() => ({ si: false }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => compu.si }));
// La ventana de la computadora se pinta en un portal: aquí, en su lugar.
vi.mock('@/components/alumna/modal', () => ({ AModal: ({ children }: { children: React.ReactNode }) => <div data-ventana="">{children}</div>, AModalTitle: ({ children }: { children: React.ReactNode }) => <h1>{children}</h1> }));
vi.mock('@/components/alumna/reservar/te-recordamos', () => ({ TeRecordamos: () => null }));
vi.mock('@/components/alumna/reservar/pon-luma', () => ({ useInstallDevice: () => null, PonLumaSheet: () => null }));

import { Resultado, type ResultadoProps } from '@/components/alumna/compra/resultado';
import { trasReservar, trasTomar } from '@/components/alumna/compra/resultado-clase';
import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { PAGO_LISTO } from '@/lib/alumna/compra-textos';
import { ERROR_TOMAR, FUERA_DE_USO, SIN_CLASE_AL_TOMAR } from '@/lib/alumna/espera-textos';
import type { Hecha } from '@/lib/alumna/hecha';
import type { VistaCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import type { DatosResultado } from '@/lib/compra/resultado';
import { SESSION_CLOSED } from '@/lib/messages';

/*
 * La vista del resultado (T4): los valores de `p.golisto.est` y la Reserva hecha con su recibo (`o-listo-*`, `o-hecha-*`).
 * La pantalla se elige solo por `vista.estado`, que da el servidor. Los toques los prueba la e2e.
 */

const CLASE = '22222222-2222-4222-8222-222222222222';
const compra = (v: Partial<VistaCompra>, x: Partial<CompraParaAlumna> = {}): CompraParaAlumna => ({
  saleId: '11111111-1111-4111-8111-111111111111',
  pagoId: null,
  vista: { estado: 'pagada_sin_clase', motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false, ...v },
  paquete: { name: '12 clases', classes: 12, validityDays: 30 },
  totalCents: 210_000,
  empiezaEnFila: false,
  clase: { id: CLASE, startsAt: new Date('2026-11-30T15:00:00.000Z'), coach: 'Mary Tere' },
  lugar: null,
  pantalla: null,
  ofertaHasta: null,
  ofertaReformer: null,
  reformerCambio: null,
  vence: new Date('2026-11-30T14:40:00.000Z'),
  eleccion: { typeId: null, precioVistoCents: 210_000, reformerId: null, reformerNumber: null, claseVista: null },
  coach: { short: 'Mary Tere', photo: null },
  ...x,
});
const DATOS: DatosResultado = {
  boleto: { numero: 12, unidad: 'clases', titulo: 'clases te quedan', sub: 'de 12 · vence 30 dic' },
  clase: { id: CLASE, date: '2026-11-30', time: '10:00', dia: 'Hoy, lunes 30', duracion: 50, coach: { short: 'Mary Tere', photo: null }, cambio: null },
  ofertaId: '55555555-5555-4555-8555-555555555555',
};
const pinta = (c: CompraParaAlumna, x: Partial<ResultadoProps> = {}) =>
  renderToStaticMarkup(<Resultado compra={c} escribirUrl="https://wa.me/5219981234567?text=hola" datos={DATOS} {...x} />);
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const boton = (h: string) => texto(h.match(/<(button|a)[^>]*data-boton-resultado[^>]*>[\s\S]*?<\/\1>/)?.[0] ?? '').trim();
const liga = (h: string) => texto(h.match(/<a[^>]*data-liga-resultado[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '').trim();
const hrefDe = (h: string, marca: string) => h.match(new RegExp(`<a[^>]*${marca}[^>]*>`))?.[0].match(/href="([^"]*)"/)?.[1].replace(/&amp;/g, '&');
const conCargado = (h: string) => h.includes('data-boleto-cargado');

/** Lo que vale para los cinco: su ✕, sin negación, sin «Regresar» y sin ligas del router. */
function deTodos(h: string) {
  expect(h).toContain('aria-label="Cerrar"');
  expect(h).not.toContain('Regresar a Elige tu paquete');
  expect(texto(h)).not.toMatch(/Ahora no|Mejor no/);
  expect(h).not.toContain('data-router');
  expect(texto(h)).toContain('Tu compra');
  expect(texto(h)).toContain('Vigencia 30 días · no es reembolsable');
}

describe('Pago listo (O4)', () => {
  it('sin clase: el boleto cargado, el recibo y «Elegir mi clase» al horario', () => {
    const h = pinta(compra({}, { clase: null, coach: null }), { datos: { ...DATOS, clase: null, ofertaId: null } });
    deTodos(h);
    const t = texto(h);
    expect(t).toContain('Pago listo');
    expect(t).toContain('Ya tienes tus 12 clases.');
    expect(conCargado(h)).toBe(true);
    expect(t).toContain('clases te quedan');
    expect(t).toContain('de 12 · vence 30 dic');
    expect(t).toContain('El recibo va en camino a tu correo.');
    expect(boton(h)).toBe('Elegir mi clase');
    expect(hrefDe(h, 'data-boton-resultado')).toBe('/');
    expect(h).not.toContain('data-clase-resultado');
  });

  it('el número del boleto sube de 0 a lo que le queda en 700 ms, sin espera, y el lector lo oye entero', () => {
    const h = pinta(compra({}));
    const n = h.match(/<b[^>]*a-cuenta[^>]*>/)?.[0] ?? '';
    expect(n).toContain('--a-h:12');
    expect(n).toContain('--a-dc:0s');
    expect(n).toContain('animation-duration:0.7s');
    expect(n).toContain('aria-hidden="true"');
    expect(texto(h)).toContain('12 clases te quedan');
  });

  it('pendiente con lugar: su clase, «Reservar la de las 10:00 AM» y «Elegir otra clase» en su día', () => {
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' }));
    deTodos(h);
    const t = texto(h);
    expect(t).toContain('Ya tienes tus 12 clases.');
    expect(t).toContain('Hoy, lunes 30');
    expect(t).toContain('con Mary Tere · 50 min');
    expect(t).not.toContain('Te lo guardamos');
    expect(boton(h)).toBe('Reservar la de las 10:00 AM');
    expect(liga(h)).toBe('Elegir otra clase');
    expect(hrefDe(h, 'data-liga-resultado')).toBe('/?dia=2026-11-30');
  });

  it('pendiente con oferta viva: «Tomar mi lugar» y «Te lo guardamos hasta las 9:20 AM»', () => {
    // 14:20 UTC son las 9:20 de Cancún.
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'tomar_mi_lugar' }, { ofertaHasta: new Date('2026-11-30T14:20:00.000Z') }));
    expect(texto(h)).toContain('Te lo guardamos hasta las 9:20 AM');
    expect(boton(h)).toBe('Tomar mi lugar');
    expect(liga(h)).toBe('Elegir otra clase');
    deTodos(h);
  });

  it('pendiente con oferta, pero sin la fila de la lista: como sin lugar, sin tarjeta que prometa uno', () => {
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'tomar_mi_lugar' }), { datos: { ...DATOS, ofertaId: null } });
    expect(h).not.toContain('data-clase-resultado');
    expect(texto(h)).not.toContain('Te lo guardamos');
    expect(boton(h)).toBe('');
    expect(liga(h)).toBe('Elegir otra clase');
  });

  it('pendiente sin lugar en su clase: sin su tarjeta y solo «Elegir otra clase»', () => {
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' }));
    deTodos(h);
    expect(h).not.toContain('data-clase-resultado');
    expect(boton(h)).toBe('');
    expect(liga(h)).toBe('Elegir otra clase');
  });

  /** El renglón de apoyo, bajo el título. */
  const apoyo = (h: string) => texto(h.match(/<\/h1><p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '').trim();
  const conCambio = (cambio: 'cancelada' | 'movida') => ({ datos: { ...DATOS, clase: { ...DATOS.clase!, cambio } } });

  it('el estudio canceló su clase: «El estudio canceló esa clase.» en el lugar del renglón de apoyo (R26)', () => {
    const pendiente = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' }), conCambio('cancelada'));
    deTodos(pendiente);
    expect(texto(pendiente)).toContain('Ya tienes tus 12 clases.');
    expect(apoyo(pendiente)).toBe('El estudio canceló esa clase.');
    expect(liga(pendiente)).toBe('Elegir otra clase');
    // Pagó a tiempo y, cuando llegó el pago, la clase ya estaba cancelada: eso, y no «Tu lugar ya no estaba.».
    const perdio = pinta(compra({ estado: 'pagada_perdio_lugar' }), conCambio('cancelada'));
    expect(apoyo(perdio)).toBe('El estudio canceló esa clase.');
    expect(texto(perdio)).not.toContain('Tu lugar ya no estaba.');
    expect(boton(perdio)).toBe('Elegir otra hora');
  });

  /** Las clases de la etiqueta que lleva la marca. */
  const claseDe = (h: string, marca: string) => h.match(new RegExp(`<a[^>]*${marca}[^>]*>`))?.[0].match(/class="([^"]*)"/)?.[1];

  it('«Elegir otra clase» como única salida es botón carbón, igual que «Elegir otra hora»; con un botón arriba, sigue de liga (decisión del usuario, 2026-12-21)', () => {
    const otraHora = claseDe(pinta(compra({ estado: 'pagada_perdio_lugar' })), 'data-boton-resultado');
    expect(otraHora).toContain('bg-ink');
    for (const x of [{}, conCambio('cancelada')]) {
      const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' }), x);
      expect(claseDe(h, 'data-liga-resultado')).toBe(otraHora);
      expect(liga(h)).toBe('Elegir otra clase');
      expect(hrefDe(h, 'data-liga-resultado')).toBe('/?dia=2026-11-30');
    }
    for (const claseDespues of ['reservar', 'tomar_mi_lugar'] as const) {
      const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues }));
      expect(boton(h)).not.toBe('');
      expect(claseDe(h, 'data-liga-resultado')).not.toContain('bg-ink');
    }
  });

  it('el estudio movió su clase: «Esa clase cambió de hora.», con su clase a la hora nueva si todavía hay lugar (R26)', () => {
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' }), conCambio('movida'));
    expect(apoyo(h)).toBe('Esa clase cambió de hora.');
    expect(boton(h)).toBe('Reservar la de las 10:00 AM');
  });

  it('sin cambio del estudio no sale ningún renglón; sin entregar, siempre el suyo (R26)', () => {
    expect(apoyo(pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' })))).toBe('');
    expect(apoyo(pinta(compra({ estado: 'pagada_sin_entregar' }), conCambio('cancelada')))).toBe('Falta un detalle con tu paquete y el estudio te va a escribir.');
  });

  it('la tarjeta de su clase, con las medidas del dibujo: borde transparente de 1 y «AM» a 4 px y .06em (`.tj`, `.go-cl .hora small`)', () => {
    const h = pinta(compra({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' }));
    const tarjeta = h.match(/<section[^>]*data-clase-resultado[^>]*>/)![0];
    expect(tarjeta).toMatch(/\bborder border-transparent\b/);
    expect(h).toContain('[&amp;_small]:ml-1 [&amp;_small]:tracking-[.06em]');
  });

  it('su paquete se anuló y la venta sigue en pie: sin boleto cargado y sin decir que lo tiene, sea cual sea', () => {
    for (const v of [{}, { estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' }] as const) {
      for (const classes of [12, 1, null]) {
        const h = pinta(compra(v, { paquete: { name: 'X', classes, validityDays: 30 } }), { datos: { ...DATOS, boleto: null } });
        expect(conCargado(h)).toBe(false);
        expect(texto(h)).toContain('Tu pago sí pasó.');
        expect(texto(h)).not.toContain('Ya tienes');
      }
    }
  });

  it('perdió el lugar: «Tu pago sí pasó.», «Tu lugar ya no estaba.» y «Elegir otra hora» en su día', () => {
    const h = pinta(compra({ estado: 'pagada_perdio_lugar' }));
    deTodos(h);
    const t = texto(h);
    expect(t).toContain('Pago listo');
    expect(t).toContain('Tu pago sí pasó.');
    expect(t).toContain('Tu lugar ya no estaba.');
    expect(conCargado(h)).toBe(true);
    expect(boton(h)).toBe('Elegir otra hora');
    expect(hrefDe(h, 'data-boton-resultado')).toBe('/?dia=2026-11-30');
    expect(h).not.toContain('data-clase-resultado');
  });

  it('no se entregó: sin boleto cargado, lo que pagó con su recibo y «Escribir al estudio»', () => {
    const h = pinta(compra({ estado: 'pagada_sin_entregar' }));
    deTodos(h);
    const t = texto(h);
    expect(t).toContain('Tu pago sí pasó.');
    expect(t).toContain('Falta un detalle con tu paquete y el estudio te va a escribir.');
    expect(t).not.toContain('Pago listo');
    expect(t).not.toContain('Ya tienes');
    expect(conCargado(h)).toBe(false);
    // En la columna (celular y tableta) y en el riel (computadora).
    expect(h.match(/data-boleto-compra/g)?.length).toBe(2);
    expect(t).toContain('$2,100');
    expect(boton(h)).toBe('Escribir al estudio');
    expect(hrefDe(h, 'data-boton-resultado')).toBe('https://wa.me/5219981234567?text=hola');
  });

  it('no se entregó y el estudio no tiene WhatsApp: sin botón', () => {
    expect(boton(pinta(compra({ estado: 'pagada_sin_entregar' }), { escribirUrl: null }))).toBe('');
  });

  it('con una sola clase: «Ya tienes tu clase.» y su boleto en singular (R24)', () => {
    const h = pinta(compra({}, { paquete: { name: 'Clase suelta', classes: 1, validityDays: 30 } }), {
      datos: { ...DATOS, boleto: { numero: 1, unidad: 'clase', titulo: 'clase te queda', sub: 'de 1 · vence 30 dic' } },
    });
    expect(h).toContain('Ya tienes tu <em class="not-italic">clase.</em>');
    expect(texto(h)).toContain('1 clase te queda');
    expect(texto(h)).not.toContain('Tu pago sí');
  });

  it('con el Ilimitado: «Ya tienes tu plan ilimitado.» y el ∞ de Tu paquete, sin inventar un número (R24)', () => {
    const h = pinta(compra({}, { paquete: { name: 'Ilimitado', classes: null, validityDays: 30 } }), {
      datos: { ...DATOS, boleto: { numero: null, unidad: 'sin límite', titulo: 'Ilimitado', sub: 'vence 30 dic' } },
    });
    const t = texto(h);
    expect(h).toContain('Ya tienes tu <em class="not-italic">plan ilimitado.</em>');
    expect(t).not.toContain('Tu pago sí');
    expect(t).toContain('sin límite');
    expect(h).not.toContain('a-cuenta');
  });

  it('un estado que no es un resultado pagado no pinta nada', () => {
    for (const estado of ['confirmando', 'por_pagar_sin_lugar', 'cerrada', 'cobrada_de_mas'] as const) expect(pinta(compra({ estado }))).toBe('');
  });
});

describe('lo que sigue tras reservar o tomar su lugar', () => {
  it('reservar: hecha, a su Reserva hecha; el error que trajo la acción; sin internet; se llenó', () => {
    expect(trasReservar({ ok: true, data: { kind: 'hecha', classId: CLASE, reformerNumber: 3 } })).toEqual({ ir: `/clase/${CLASE}/hecha` });
    expect(trasReservar({ ok: false, message: 'Las reservas ya cerraron.' })).toEqual({ error: 'Las reservas ya cerraron.', releer: true });
    expect(trasReservar(null)).toEqual({ error: ALUMNA_NETWORK_ERROR, releer: false });
    expect(trasReservar({ ok: true, data: { kind: 'tomado', seats: [], suggestedId: null, llena: true } })).toEqual({ cerro: 'Alguien tomó el último lugar.' });
  });
  it('la sesión cerrada: recarga la página entera (R2), sin releer con el router', () => {
    expect(trasReservar({ ok: false, message: SESSION_CLOSED })).toEqual({ recargar: true });
    expect(trasTomar({ ok: false, message: SESSION_CLOSED })).toEqual({ recargar: true });
  });
  it('tomar: hecha; el tiempo se acabó, sin clase y fuera de uso lo dicen y releen (la acción ya no pinta); error y sin internet', () => {
    expect(trasTomar({ ok: true, data: { kind: 'hecha', classId: CLASE, reformerNumber: 3 } })).toEqual({ ir: `/clase/${CLASE}/hecha` });
    expect(trasTomar({ ok: true, data: { kind: 'tiempo' } })).toEqual({ cerro: 'Se acabó el tiempo.', releer: true });
    expect(trasTomar({ ok: true, data: { kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR } })).toEqual({ cerro: SIN_CLASE_AL_TOMAR, definitivo: true, releer: true });
    expect(trasTomar({ ok: true, data: { kind: 'fuera_de_uso' } })).toEqual({ cerro: FUERA_DE_USO, releer: true });
    expect(trasTomar({ ok: false, message: 'Ya no estás en esa lista.' })).toEqual({ error: 'Ya no estás en esa lista.', releer: true });
    expect(trasTomar(null)).toEqual({ error: ERROR_TOMAR, releer: false });
  });
});

describe('Pagó con su clase reservada: la Reserva hecha con su recibo', () => {
  afterEach(() => void (compu.si = false));
  const hecha: Hecha = {
    classId: CLASE,
    date: '2026-11-30',
    time: '10:00',
    duration: 50,
    day: { long: 'Lunes 30 de noviembre' } as Hecha['day'],
    coach: { id: 'c', name: 'Mary Tere', short: 'Mary Tere', photo: null } as unknown as Hecha['coach'],
    reformer: 3,
    quedan: { label: 'Te quedan', value: '11 clases' },
    frase: 'Ya está en Mis clases. Te quedan 11 clases.',
    first: false,
    notas: ['Llega 10 minutos antes.'],
    ejemplo: '',
    recordatorioHoras: 3,
  };
  const recibo = { renglon: PAGO_LISTO.recibo, frase: PAGO_LISTO.confirmacionYRecibo('Te quedan 11 clases.') };
  const h = (r?: typeof recibo) => renderToStaticMarkup(<ReservaHecha hecha={hecha} name="Sofía" icono="/i.png" recibo={r} />);

  it('celular: el recibo bajo el boleto, antes de «Ver mis clases», y se sale sin el router', () => {
    const t = texto(h(recibo));
    expect(t).toContain('Te esperamos, Sofía.');
    expect(t.indexOf('El recibo va en camino a tu correo.')).toBeGreaterThan(t.indexOf('11 clases'));
    expect(t.indexOf('El recibo va en camino a tu correo.')).toBeLessThan(t.indexOf('Ver mis clases'));
    expect(h(recibo)).toMatch(/<a href="\/mis-clases"/);
    expect(h(recibo)).not.toContain('data-router');
  });
  it('computadora: la ventana con «La confirmación y tu recibo van en camino a tu correo. Te quedan 11 clases.»', () => {
    compu.si = true;
    const v = texto(h(recibo).split('data-ventana')[1]);
    expect(v).toContain('La confirmación y tu recibo van en camino a tu correo. Te quedan 11 clases.');
    expect(v).not.toContain('Ya está en Mis clases');
  });
  it('sin el recibo no cambia: sin su renglón, la frase de siempre y la liga del router', () => {
    compu.si = true;
    const s = h();
    expect(texto(s)).not.toContain('recibo');
    expect(texto(s)).toContain('Ya está en Mis clases. Te quedan 11 clases.');
    expect(s).toContain('data-router');
  });
});

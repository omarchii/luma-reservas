import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));

import { CabezaPago, Pago, type PagoProps } from '@/components/alumna/compra/pago';
import type { MotivoRechazo } from '@/db/schema';
import type { VistaCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';

/*
 * La vista de Pago (T3 paso 3 del plan de las pantallas de la compra): un caso por cada valor de `p.gopage.est` y de
 * `p.gopagt.tiempo` que pinta el servidor, y los seis motivos. Lo de este aparato («Pagando…», «Sin internet.», «Está
 * tardando») lo prueba la e2e.
 */

const AHORA = '2026-12-09T15:51:13.000Z';
const HASTA = new Date('2026-12-09T16:00:00.000Z');
const vista = (x: Partial<VistaCompra>): VistaCompra => ({
  estado: 'por_pagar_con_lugar',
  motivoRechazo: null,
  porQuePerdio: null,
  lugarHasta: HASTA,
  revisandoLugar: false,
  claseDespues: null,
  devolverCents: null,
  devueltoCents: null,
  enRevision: false,
  ...x,
});
const compra = (x: Partial<CompraParaAlumna> = {}, v: Partial<VistaCompra> = {}): CompraParaAlumna => ({
  saleId: '11111111-1111-4111-8111-111111111111',
  vista: vista(v),
  paquete: { name: '12 clases', classes: 12, validityDays: 30 },
  totalCents: 210_000,
  empiezaEnFila: false,
  clase: { id: '22222222-2222-4222-8222-222222222222', startsAt: new Date('2026-12-09T16:00:00.000Z'), coach: 'Mary Tere' },
  lugar: { reformerNumber: 3, hasta: HASTA },
  pantalla: { tipo: 'embebido', datos: { ref: 'sim_1' } },
  pagoId: '55555555-5555-4555-8555-555555555555',
  ofertaHasta: null,
  ofertaReformer: null,
  reformerCambio: null,
  vence: new Date('2026-12-09T16:40:00.000Z'),
  eleccion: { typeId: '33333333-3333-4333-8333-333333333333', precioVistoCents: 210_000, reformerId: '44444444-4444-4444-8444-444444444444', reformerNumber: 3, claseVista: new Date('2026-12-09T16:00:00.000Z') },
  coach: { short: 'Mary Tere', photo: null },
  ...x,
});
const props = (c: CompraParaAlumna, x: Partial<PagoProps> = {}): PagoProps => ({
  compra: c,
  ahora: AHORA,
  volvio: null,
  clase: { cuando: 'Hoy, 10:00 AM', coach: { short: 'Mary Tere', photo: null }, coachNombre: 'Mary Tere' },
  escribirUrl: 'https://wa.me/5219981234567?text=hola',
  pedir: null,
  transferir: { whatsapp: { conClase: 'https://wa.me/1?text=con', sinClase: 'https://wa.me/1?text=sin' }, telefono: { texto: '998 123 4567', url: 'tel:+529981234567' } },
  eleccion: { typeId: '33333333-3333-4333-8333-333333333333', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
  regresarHref: '/comprar?paquete=33333333-3333-4333-8333-333333333333',
  cerrarHref: '/',
  piezaDePrueba: true,
  motivos: ['fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'],
  ...x,
});
const pinta = (c: CompraParaAlumna, x?: Partial<PagoProps>) => renderToStaticMarkup(<Pago {...props(c, x)} />);
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const sinPieza = (h: string) => !h.includes('data-pieza-cobro');
const boton = (h: string) => texto(h.match(/<button[^>]*data-boton-pago[^>]*>[\s\S]*?<\/button>|<a[^>]*data-boton-pago[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '').trim();
const conRegresar = (h: string) => h.includes('aria-label="Regresar a Elige tu paquete"');
const conEquis = (h: string) => h.includes('aria-label="Cerrar"');

describe('Pago: por pagar (O1)', () => {
  const h = pinta(compra());
  it('etiqueta, título, boleto y pieza; Regresar y la ✕', () => {
    const t = texto(h);
    expect(t).toContain('Para reservar tu clase');
    expect(t).toContain('Paga tu paquete.');
    expect(t).toContain('12 clases');
    expect(t).toContain('$2,100');
    expect(t).toContain('Vigencia 30 días · no es reembolsable');
    expect(t).toContain('Hoy, 10:00 AM');
    expect(t).toContain('con Mary Tere · Reformer 3');
    expect(h).toContain('role="timer"');
    expect(t).toContain('Apartado · te quedan 8:47');
    expect(h).toContain('data-pieza-cobro');
    expect(boton(h)).toBe('Pagar $2,100');
    expect(conRegresar(h) && conEquis(h)).toBe(true);
  });
  it('la etiqueta se quita a 360 (lo secundario primero)', () => {
    expect(h).toMatch(/class="[^"]*max-\[374px\]:hidden[^"]*">Para reservar tu clase/);
  });
  it('el boleto va en el riel de computadora también', () => {
    expect(h.match(/data-boleto-compra/g)?.length).toBe(2);
    expect(texto(h)).toContain('Tu compra');
  });
  it('ya tiene un paquete: «Empieza cuando se acabe el que tienes.»', () => {
    expect(texto(pinta(compra({ empiezaEnFila: true })))).toContain('Empieza cuando se acabe el que tienes.');
  });
  it('cobro en la página de Conekta: el renglón y «Ir a pagar · $2,100», sin pieza', () => {
    const r = pinta(compra({ pantalla: { tipo: 'redirigir', url: 'http://x/dev/pasarela/sim_1' } }));
    expect(texto(r)).toContain('Pagas en la página segura de Conekta y regresas aquí.');
    expect(boton(r)).toBe('Ir a pagar · $2,100');
    expect(sinPieza(r)).toBe(true);
  });
});

describe('Pago: el tiempo del lugar (O2)', () => {
  it('con menos de 2 minutos, todo el renglón en tierra', () => {
    const h = pinta(compra(), { ahora: new Date(HASTA.getTime() - 108_000).toISOString() });
    expect(texto(h)).toContain('Apartado · te quedan 1:48');
    expect(h).toMatch(/role="timer"[^>]*class="[^"]*text-em-photo/);
  });
  // F1: el reformer es el de su lugar de ahora; sin lugar (reservó por otro camino, lo tomó otra compra) no se enseña el que ya soltó.
  it('sin lugar apartado y sin motivo que decir: la clase, sin el reformer que ya no tiene', () => {
    const t = texto(pinta(compra({ lugar: null }, { estado: 'por_pagar_sin_lugar', lugarHasta: null, porQuePerdio: null })));
    expect(t).toContain('Hoy, 10:00 AM');
    expect(t).not.toContain('Reformer');
  });
  it('en cero: «Revisando tu lugar…»', () => {
    const h = pinta(compra({ lugar: null }, { revisandoLugar: true, lugarHasta: null }));
    expect(texto(h)).toContain('Revisando tu lugar…');
    expect(h).not.toContain('role="timer"');
  });
  it.each([
    ['tiempo', 'Se acabó el tiempo de tu lugar. Puedes comprar tu paquete y reservar después.'],
    ['clase_cancelada', 'El estudio canceló esa clase. Tu paquete sí lo puedes comprar.'],
    ['clase_movida', 'El estudio cambió la hora de esa clase.'],
    ['reformer_fuera', 'Ese lugar salió de uso y la clase se llenó.'],
  ] as const)('perdió el lugar (%s): su renglón en vez de la clase, sin etiqueta; la pieza sigue', (motivo, frase) => {
    const h = pinta(compra({ lugar: null }, { estado: 'por_pagar_sin_lugar', porQuePerdio: motivo, lugarHasta: null }));
    const t = texto(h);
    expect(t).toContain(frase);
    expect(t).not.toContain('Hoy, 10:00 AM');
    expect(t).not.toContain('Para reservar tu clase');
    expect(h).toContain('data-pieza-cobro');
    expect(boton(h)).toBe('Pagar $2,100');
  });
  it('sin lugar desde el principio: el boleto sin clase', () => {
    const h = pinta(compra({ clase: null, lugar: null }, { estado: 'por_pagar_sin_lugar', lugarHasta: null }), { clase: null });
    const t = texto(h);
    expect(t).not.toContain('Hoy, 10:00 AM');
    expect(t).not.toContain('Para reservar tu clase');
    expect(t).toContain('no es reembolsable');
  });
  it('con oferta viva: «Te lo guardamos hasta las 9:20 AM», sin cuenta regresiva', () => {
    // 14:20 UTC son las 9:20 de Cancún: la hora la saca la pantalla de `ofertaHasta` (M6).
    const h = pinta(compra({ ofertaHasta: new Date('2026-12-09T14:20:00.000Z') }));
    expect(texto(h)).toContain('Te lo guardamos hasta las 9:20 AM');
    expect(h).not.toContain('role="timer"');
  });
  // G1: la oferta viva manda sobre cómo perdió el lugar apartado antes; el renglón de «lo perdió» es solo sin nada vivo.
  it.each(['tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera', 'clase_llena'] as const)(
    'perdió el lugar (%s) y ahora tiene una oferta viva: su clase con «Te lo guardamos hasta las 9:20 AM», no el renglón de perderlo',
    (motivo) => {
      const h = pinta(compra({ lugar: null, ofertaHasta: new Date('2026-12-09T14:20:00.000Z') }, { estado: 'por_pagar_sin_lugar', porQuePerdio: motivo, lugarHasta: null }));
      const t = texto(h);
      expect(t).toContain('Hoy, 10:00 AM');
      expect(t).toContain('Te lo guardamos hasta las 9:20 AM');
      expect(t).not.toContain('Se acabó el tiempo');
      expect(t).not.toContain('El estudio');
      expect(t).not.toContain('se llenó');
      expect(h).not.toContain('role="timer"');
      expect(h).toContain('data-pieza-cobro');
    },
  );
  // Fable, sesión 6, punto 2 (dibujo `o-tiempo-390-oferta`, `mas-3e-o.js:67` y `:97`): con la oferta viva y sin lugar
  // apartado, la etiqueta y «con Mary Tere · Reformer N» con el reformer de la oferta.
  it('sin lugar apartado y con oferta viva: «Para reservar tu clase» y «con Mary Tere · Reformer 4», el de la oferta', () => {
    const h = pinta(compra({ lugar: null, ofertaHasta: new Date('2026-12-09T14:20:00.000Z'), ofertaReformer: 4 }, { estado: 'por_pagar_sin_lugar', lugarHasta: null }));
    const t = texto(h);
    expect(t).toContain('Para reservar tu clase');
    expect(t).toContain('con Mary Tere · Reformer 4');
    expect(t).toContain('Te lo guardamos hasta las 9:20 AM');
  });
  it('la oferta manda sobre el lugar apartado también en el número del reformer', () => {
    const t = texto(pinta(compra({ ofertaHasta: new Date('2026-12-09T14:20:00.000Z'), ofertaReformer: 4 })));
    expect(t).toContain('con Mary Tere · Reformer 4');
  });
  it('una oferta sin reformer: la clase sin el renglón de la coach (no se inventa el número)', () => {
    const t = texto(pinta(compra({ lugar: null, ofertaHasta: new Date('2026-12-09T14:20:00.000Z'), ofertaReformer: null }, { estado: 'por_pagar_sin_lugar', lugarHasta: null })));
    expect(t).toContain('Hoy, 10:00 AM');
    expect(t).not.toContain('Reformer');
  });
  it('sin lugar apartado y sin oferta: sin etiqueta', () => {
    const t = texto(pinta(compra({ lugar: null }, { estado: 'por_pagar_sin_lugar', lugarHasta: null, porQuePerdio: null })));
    expect(t).not.toContain('Para reservar tu clase');
  });
  it('con oferta y un error: sin etiqueta (lo secundario se va)', () => {
    const t = texto(pinta(compra({ lugar: null, ofertaHasta: new Date('2026-12-09T14:20:00.000Z'), ofertaReformer: 4 }, { estado: 'no_paso', motivoRechazo: 'fondos', lugarHasta: null })));
    expect(t).not.toContain('Para reservar tu clase');
  });
});

describe('Pago: los estados (O3)', () => {
  const MOTIVOS: [MotivoRechazo, string, string][] = [
    ['fondos', 'No pasó tu pago. No se te cobró.', 'Tu tarjeta no tiene saldo suficiente.'],
    ['datos', 'No pasó tu pago. No se te cobró.', 'Revisa el número, la fecha y el código.'],
    ['vencida', 'No pasó tu pago. No se te cobró.', 'Esa tarjeta ya venció.'],
    ['verificacion', 'No pasó tu pago. No se te cobró.', 'No se completó la verificación de tu banco.'],
    ['banco', 'No pasó tu pago. No se te cobró.', 'Tu banco no autorizó el pago. Llámale o usa otra tarjeta.'],
    ['tecnico', 'No pudimos cobrar. No se te cobró.', 'Intenta otra vez.'],
  ];
  it.each(MOTIVOS)('no pasó (%s): el error entre el boleto y la pieza, sin etiqueta; «Intentar otra vez» con su precio', (motivo, fuerte, resto) => {
    const h = pinta(compra({}, { estado: 'no_paso', motivoRechazo: motivo }));
    const t = texto(h);
    expect(t).toContain(fuerte);
    expect(t).toContain(resto);
    expect(h).toContain('role="alert"');
    expect(t).not.toContain('Para reservar tu clase');
    expect(t).toContain('no es reembolsable');
    const i = { boleto: h.indexOf('data-boleto-compra'), aviso: h.indexOf('data-aviso-pago'), pieza: h.indexOf('data-pieza-cobro') };
    expect(i.boleto).toBeLessThan(i.aviso);
    expect(i.aviso).toBeLessThan(i.pieza);
    expect(boton(h)).toBe('Intentar otra vez · $2,100');
  });
  it('el error, desde 600 px, va al centro como un grupo: ícono y texto juntos, la letra a la izquierda dentro (decisión del usuario, 2026-12-21)', () => {
    for (const v of [{ estado: 'no_paso', motivoRechazo: 'banco' }, { estado: 'sin_abrir' }, { estado: 'muchos_intentos' }] as const) {
      const aviso = pinta(compra({ pantalla: null }, v)).match(/<p[^>]*data-aviso-pago[^>]*>/)![0];
      const clases = aviso.match(/class="([^"]*)"/)![1].split(' ');
      expect(clases).toEqual(expect.arrayContaining(['min-[600px]:mx-auto', 'min-[600px]:w-fit']));
      expect(clases.filter((c) => /text-center|justify-center/.test(c))).toEqual([]);
    }
  });
  it('no pasó y la pasarela no reintenta en el mismo cobro: sin pieza, el mismo botón', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'no_paso', motivoRechazo: 'fondos' }));
    expect(sinPieza(h)).toBe(true);
    expect(boton(h)).toBe('Intentar otra vez · $2,100');
  });
  it('no se abrió el pago: sin pieza, «Intentar otra vez»', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'sin_abrir' }));
    expect(texto(h)).toContain('No pudimos abrir el pago.');
    expect(texto(h)).toContain('No se te cobró nada.');
    expect(sinPieza(h)).toBe(true);
    expect(boton(h)).toBe('Intentar otra vez');
    expect(conRegresar(h)).toBe(true);
  });
  it('muchos intentos: sin pieza, solo la ✕ y «Escribir al estudio» al WhatsApp', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'muchos_intentos' }));
    expect(texto(h)).toContain('Van varios intentos.');
    expect(sinPieza(h)).toBe(true);
    expect(conRegresar(h)).toBe(false);
    expect(conEquis(h)).toBe(true);
    expect(boton(h)).toBe('Escribir al estudio');
    expect(h).toContain('href="https://wa.me/5219981234567?text=hola"');
  });
  describe('la pasarela no acepta su correo (Parte zk)', () => {
    const pedir = { conClase: 'https://wa.me/1?text=compro-con', sinClase: 'https://wa.me/1?text=compro-sin' };
    const correo = (c: Partial<CompraParaAlumna> = {}, x: Partial<PagoProps> = {}, v: Partial<VistaCompra> = {}) => pinta(compra({ pantalla: null, ...c }, { estado: 'correo_no_aceptado', ...v }), { pedir, ...x });
    it('el mensaje, sin tarjeta, sin transferir, un botón y solo la ✕', () => {
      const h = correo();
      expect(texto(h)).toContain('El pago en línea no acepta tu correo.');
      expect(texto(h)).toContain('Escríbenos y te ayudamos a pagar.');
      expect(sinPieza(h)).toBe(true);
      expect(conRegresar(h)).toBe(false);
      expect(conEquis(h)).toBe(true);
      expect(texto(h)).not.toContain('Intentar otra vez');
      expect(texto(h)).not.toContain('transferir');
      expect(h.match(/data-boton-pago/g)).toHaveLength(1);
    });
    it('con WhatsApp: «Escribir al estudio», con su clase si el boleto la enseña', () => {
      const h = correo();
      expect(boton(h)).toBe('Escribir al estudio');
      expect(h).toContain(`href="${pedir.conClase}"`);
      const sin = correo({ clase: null, lugar: null }, { clase: null }, { lugarHasta: null });
      expect(sin).toContain(`href="${pedir.sinClase}"`);
    });
    it('sin WhatsApp: «Escríbenos», sin ícono, a la pantalla Escríbenos', () => {
      const h = correo({}, { pedir: null });
      expect(boton(h)).toBe('Escríbenos');
      const a = h.match(/<a href="\/cuenta\/escribenos"[^>]*>(.*?)<\/a>/)!;
      expect(a[1]).not.toContain('<svg');
    });
  });
  it('confirmando: cambia el título, con su aro; sin botón, sin pieza, sin reloj y solo la ✕', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'confirmando' }));
    const t = texto(h);
    expect(t).toContain('Tu pago');
    expect(h).toContain('Estamos\u00a0confirmando tu\u00a0<em');
    expect(h).toContain('aria-label="Confirmando"');
    expect(boton(h)).toBe('');
    expect(sinPieza(h)).toBe(true);
    expect(h).not.toContain('role="timer"');
    expect(t).toContain('Hoy, 10:00 AM');
    expect(conRegresar(h)).toBe(false);
    expect(t).toContain('no es reembolsable');
  });
  it('cerrada: «Esta compra se cerró.», «No se te cobró nada.», el boleto sin clase y «Empezar otra vez»', () => {
    const h = pinta(compra({ pantalla: null, lugar: null }, { estado: 'cerrada', lugarHasta: null }));
    const t = texto(h);
    expect(t).toContain('Tu compra');
    expect(t).toContain('Esta compra se cerró.');
    expect(t).toContain('No se te cobró nada.');
    expect(t).not.toContain('Hoy, 10:00 AM');
    expect(t).toContain('no es reembolsable');
    expect(boton(h)).toBe('Empezar otra vez');
    expect(conRegresar(h)).toBe(false);
  });
  it('el pago de más (R15): su título, lo que se devuelve, sin vigencia, «Ver mis pagos» y «Escríbenos»', () => {
    const h = pinta(compra({ pantalla: null, lugar: null }, { estado: 'cobrada_de_mas', devolverCents: 210_000, lugarHasta: null }));
    const t = texto(h);
    expect(h).toContain('Este pago sí se\u00a0<em');
    expect(t).toContain('Ya tenías tu paquete con tu otra compra.');
    expect(t).toContain('$2,100.');
    expect(t).not.toContain('no es reembolsable');
    expect(t).not.toContain('No se te cobró');
    expect(boton(h)).toBe('Ver mis pagos');
    expect(h).toContain('aria-label="Escríbenos por WhatsApp"');
    expect(conRegresar(h)).toBe(false);
    expect(conEquis(h)).toBe(true);
  });
  // U1 de los arreglos de U4 (DIBUJO-u, versión 1797934498-7a96).
  it('el pago de más con su otra compra sin entregar: la página de siempre con otro renglón de apoyo y nada más', () => {
    const base = { estado: 'cobrada_de_mas', lugarHasta: null } as const;
    const antes = pinta(compra({ pantalla: null, lugar: null }, { ...base, devolverCents: 210_000 }));
    const h = pinta(compra({ pantalla: null, lugar: null }, { ...base, enRevision: true }));
    const NB = '\u00a0';
    const nueva = `Lo estamos revisando junto con tu otra compra. El${NB}estudio te${NB}va a${NB}escribir.`;
    expect(h).toContain(`>${nueva}</p>`);
    expect(h).toBe(antes.replace(`Ya tenías tu paquete con tu otra compra. Te${NB}vamos a devolver${NB}$2,100.`, nueva));
    for (const no of ['devolver', 'Ya tenías', 'No se te cobró', 'días', 'Conekta']) expect(texto(h)).not.toContain(no);
  });
  it('ya devuelto y con su otra compra sin entregar (aprobado el 2026-12-22): solo «Te devolvimos $2,100.» y nada más cambia', () => {
    const base = { estado: 'cobrada_de_mas', lugarHasta: null, devueltoCents: 210_000 } as const;
    const antes = pinta(compra({ pantalla: null, lugar: null }, base));
    const h = pinta(compra({ pantalla: null, lugar: null }, { ...base, otraSinEntregar: true }));
    expect(antes).toContain('>Ya tenías tu paquete con tu otra compra. Te\u00a0devolvimos\u00a0$2,100.</p>');
    expect(h).toBe(antes.replace('Ya tenías tu paquete con tu otra compra. ', ''));
    expect(texto(h)).not.toContain('Ya tenías');
  });
  it('«no es reembolsable» en todos los estados de Pago salvo el pago de más', () => {
    for (const estado of ['por_pagar_con_lugar', 'por_pagar_sin_lugar', 'no_paso', 'sin_abrir', 'muchos_intentos', 'confirmando', 'cerrada'] as const)
      expect(texto(pinta(compra({}, { estado })))).toContain('no es reembolsable');
  });
});

describe('Pago: el reformer cambió (O2, «el lugar salió de uso»)', () => {
  it('con `reformerCambio`, el renglón bajo la clase y antes del reloj; el boleto con el número nuevo', () => {
    const h = pinta(compra({ reformerCambio: { antes: 3 }, lugar: { reformerNumber: 5, hasta: HASTA } }));
    const t = texto(h);
    expect(t).toContain('con Mary Tere · Reformer 5');
    expect(t).toContain('Tu lugar cambió: el Reformer 3 salió de uso.');
    expect(t.indexOf('Reformer 5')).toBeLessThan(t.indexOf('Tu lugar cambió'));
    expect(t.indexOf('Tu lugar cambió')).toBeLessThan(t.indexOf('Apartado · te quedan'));
    expect(h).toMatch(/<p role="status"[^>]*data-reformer-cambio/);
  });
  it('si se lo cedió a otra alumna, el que tiene ahora, en el mismo renglón (R36)', () => {
    const h = pinta(compra({ reformerCambio: { ahora: 5 }, lugar: { reformerNumber: 5, hasta: HASTA } }));
    expect(texto(h)).toContain('Tu lugar cambió: ahora es el Reformer 5.');
    expect(texto(h)).not.toContain('salió de uso');
    expect(h).toMatch(/<p role="status"[^>]*data-reformer-cambio/);
  });
  it('sin él, no sale', () => {
    expect(texto(pinta(compra()))).not.toContain('Tu lugar cambió');
  });
});

describe('Pago: «Pagando…» (la cabeza)', () => {
  const cab = (pagando: boolean, soloEquis = false) =>
    renderToStaticMarkup(<CabezaPago pagando={pagando} soloEquis={soloEquis} regresarHref="/comprar?paquete=x" cerrarHref="/" />);
  it('mientras paga, «Regresar» y la ✕ se esconden guardando su lugar (invisibles, fuera del lector y del tabulador)', () => {
    const h = cab(true);
    const ligas = (h.match(/<a [^>]*>/g) ?? []).filter((a) => /aria-label="(Cerrar|Regresar a Elige tu paquete)"/.test(a));
    // Las dos cabezas (celular y tableta; computadora): «Regresar» y la ✕ en cada una.
    expect(ligas.length).toBe(4);
    for (const a of ligas) {
      expect(a).toContain('invisible');
      expect(a).toContain('aria-hidden="true"');
      expect(a).toContain('tabindex="-1"');
    }
  });
  it('sin pagar, a la vista', () => {
    for (const a of (cab(false).match(/<a [^>]*>/g) ?? []).filter((x) => x.includes('aria-label="Cerrar"') || x.includes('Regresar'))) expect(a).not.toMatch(/invisible|aria-hidden|tabindex/);
  });
  it('solo con la ✕: sin «Regresar», con su lugar en computadora', () => {
    const h = cab(true, true);
    expect(h).not.toContain('Regresar');
    expect(h.match(/aria-label="Cerrar"/g)?.length).toBe(2);
  });
});

describe('Pago: el título, su etiqueta y su apoyo (`.ln .tit{gap:16px}` más lo de `.go-tit`, tercera vuelta, 10)', () => {
  it('la etiqueta a 18 px y el apoyo a 24, a cualquier ancho', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'cobrada_de_mas', devolverCents: 210_000 }));
    expect(h.match(/<p class="([^"]*)">Tu compra<\/p><h1/)?.[1]).toContain('mb-[18px]');
    const apoyo = h.match(/<\/h1><p class="([^"]*)"/)?.[1];
    expect(apoyo).toMatch(/(^| )mt-6( |$)/);
    expect(apoyo).toContain('leading-[1.625]');
  });
  // Fable, sesión 6, punto 6 (`r-pago-360`, `o-pago-360`): a 360 solo se quita «Para reservar tu clase».
  it('a 360 las otras etiquetas se quedan («Tu compra», «Tu pago»)', () => {
    const deMas = pinta(compra({ pantalla: null }, { estado: 'cobrada_de_mas', devolverCents: 210_000 }));
    expect(deMas.match(/<p class="([^"]*)">Tu compra<\/p><h1/)?.[1]).not.toContain('max-[374px]:hidden');
    const cerrada = pinta(compra({ pantalla: null, lugar: null }, { estado: 'cerrada', lugarHasta: null }));
    expect(cerrada.match(/<p class="([^"]*)">Tu compra<\/p><h1/)?.[1]).not.toContain('max-[374px]:hidden');
    const conf = pinta(compra({ pantalla: null }, { estado: 'confirmando' }));
    expect(conf.match(/<p class="([^"]*)">Tu pago<\/p><h1/)?.[1]).not.toContain('max-[374px]:hidden');
  });
  // Puntos 7 y 8: Chromium en Linux redondea cada letra a px enteros y esos renglones medían 3 % más que en el dibujo.
  it('«Ya tenías tu paquete…» en computadora: un renglón dentro de su columna, sin márgenes negativos; la letra se mide sin redondear', () => {
    const h = pinta(compra({ pantalla: null }, { estado: 'cobrada_de_mas', devolverCents: 210_000 }));
    const clases = h.match(/<\/h1><p class="([^"]*)"/)?.[1];
    expect(clases).toContain('lg:[text-rendering:geometricPrecision]');
    expect(clases).not.toContain('-mx-');
  });
  it('«Pagas en la página segura…» en celular: un renglón dentro de su columna, sin margen negativo; la letra se mide sin redondear', () => {
    const h = pinta(compra({ pantalla: { tipo: 'redirigir', url: 'http://x/dev/pasarela/sim_1' } }));
    const clases = h.match(/<p class="([^"]*)">Pagas en la página segura de Conekta y regresas aquí\.<\/p>/)?.[1];
    expect(clases).toContain('max-[599px]:[text-rendering:geometricPrecision]');
    expect(clases).not.toContain('-mr-');
  });
});

// Parte w del dibujo (1797937337-4fbb): sola en su renglón, justo arriba de la tarjeta.
describe('Pago: «¿Prefieres transferir?»', () => {
  const liga = (h: string) => h.includes('¿Prefieres transferir?');
  it('por pagar, con su clase, sin ella y con el reloj en cero: entre el boleto y la tarjeta', () => {
    for (const h of [pinta(compra()), pinta(compra({ clase: null, lugar: null }, { estado: 'por_pagar_sin_lugar', lugarHasta: null }), { clase: null }), pinta(compra({}, { revisandoLugar: true }))]) {
      expect(h.indexOf('¿Prefieres transferir?')).toBeGreaterThan(h.lastIndexOf('$2,100', h.indexOf('data-pieza-cobro')));
      expect(h.indexOf('¿Prefieres transferir?')).toBeLessThan(h.indexOf('data-pieza-cobro'));
    }
  });
  it('tras «No pasó tu pago», debajo del error', () => {
    const h = pinta(compra({}, { estado: 'no_paso', motivoRechazo: 'fondos' }));
    expect(h.indexOf('¿Prefieres transferir?')).toBeGreaterThan(h.indexOf('data-aviso-pago'));
    expect(h.indexOf('¿Prefieres transferir?')).toBeLessThan(h.indexOf('data-pieza-cobro'));
  });
  it('no sale confirmando, cerrada, sin abrir, con muchos intentos, cobrada de más, en $0 ni con el cobro en otra página', () => {
    for (const estado of ['confirmando', 'cerrada', 'sin_abrir', 'muchos_intentos', 'cobrada_de_mas'] as const) expect(liga(pinta(compra({ pantalla: null }, { estado, devolverCents: 210_000 }))), estado).toBe(false);
    expect(liga(pinta(compra({ totalCents: 0 })))).toBe(false);
    expect(liga(pinta(compra({ pantalla: { tipo: 'redirigir', url: 'http://x/dev/pasarela/sim_1' } })))).toBe(false);
  });
});

// Punto 3 (`mas-3e-o.css:23`, `.ln.go-pg .btn.ocup{opacity:1}`): en Pago el botón ocupado va en carbón pleno; el resto de la app, igual.
describe('Pago: «Pagando…» en carbón pleno', () => {
  it('el botón de Pago trae su excepción a la opacidad de ocupado', () => {
    expect(pinta(compra())).toMatch(/<button[^>]*class="[^"]*not-disabled:aria-busy:opacity-100[^"]*"[^>]*data-boton-pago/);
    expect(pinta(compra())).not.toMatch(/<button[^>]*class="[^"]*opacity-\[\.82\][^"]*"[^>]*data-boton-pago/);
  });
});

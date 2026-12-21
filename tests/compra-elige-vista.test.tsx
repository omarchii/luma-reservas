import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/comprar',
  useSearchParams: () => nav.params,
}));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));

import { EligeCelular } from '@/components/alumna/compra/elige-paquete-celular';
import { EligeCompu, TuClaseRail } from '@/components/alumna/compra/elige-paquete-compu';
import type { AccionesElige, DatosElige, EstadoElige } from '@/components/alumna/compra/elige-paquete';
import { LugarCuerpo, useReservar } from '@/components/alumna/reservar/lugar-panel';
import type { Clase } from '@/lib/alumna/clase';
import { planFrom } from '@/lib/alumna/precios';
import type { OpcionCompra } from '@/lib/compra/opciones';

/*
 * Elige tu paquete (N2, T2): la vista pura, con la escena del dibujo (`n-b-paq-*`, pieza b, `fuente\n-piezas\b-mas.js`).
 * Celular abre sin ninguno marcado y con «Elige un paquete» apagado; computadora, con el recomendado (como Paquetes).
 */

const tipo = (id: string, name: string, priceCents: number, classes: number | null, validityDays: number, recommended = false) => ({
  id,
  key: id,
  name,
  subtitle: classes === 1 ? 'Sin compromiso' : '',
  priceCents,
  classes,
  validityDays,
  isTrial: false,
  recommended,
});
const TIPOS = [
  tipo('00000000-0000-4000-8000-000000000001', 'Clase suelta', 20000, 1, 30),
  tipo('00000000-0000-4000-8000-000000000008', '8 clases', 145000, 8, 30),
  tipo('00000000-0000-4000-8000-000000000012', '12 clases', 210000, 12, 30, true),
  tipo('00000000-0000-4000-8000-000000000016', '16 clases', 265000, 16, 45),
  tipo('00000000-0000-4000-8000-0000000000ff', 'Ilimitado', 340000, null, 30),
];
const [SUELTA, OCHO, DOCE, DIECISEIS] = TIPOS.map((t) => t.id);
const opcion = (t: (typeof TIPOS)[number], sirve: boolean | null = true): OpcionCompra => ({
  typeId: t.id,
  name: t.name,
  classes: t.classes,
  validityDays: t.validityDays,
  priceCents: t.priceCents,
  sirveParaClase: sirve,
  empiezaEnFila: false,
});

const coach = { id: 'c1', name: 'Mary Tere', short: 'Mary Tere', first: 'Mary', photo: null };
const CLASE: NonNullable<DatosElige['clase']> = {
  id: '11111111-1111-4111-8111-111111111111',
  startsAt: '2026-11-30T15:00:00.000Z',
  cuando: 'Hoy, lunes 30 · 10:00 AM',
  coachCel: 'Con Mary Tere · Reformer 3',
  coachPc: 'Con Mary Tere · 50 minutos',
  reformerTxt: 'Reformer 3',
  reformerId: '22222222-2222-4222-8222-222222222222',
  day: { date: '2026-11-30', tag: 'HOY', day: 30, title: 'Hoy, lunes 30', short: 'Hoy 30', eyebrow: 'Hoy · lunes 30', eyebrowDia: 'Hoy · lunes 30', long: 'Lunes 30 de noviembre', month: 'Noviembre 2026' },
  time: '10:00',
  coach,
  pagandoHasta: null,
};
const AHORA = '2026-11-30T14:00:00.000Z';

function datos(cambia: Partial<DatosElige> = {}, sirve: (id: string) => boolean | null = () => true): DatosElige {
  return {
    plans: TIPOS.map(planFrom),
    opciones: TIPOS.map((t) => opcion(t, sirve(t.id))),
    clase: CLASE,
    whatsappMuestra: null,
    escribirUrl: null,
    madre: { href: `/clase/${CLASE.id}`, nombre: 'Elige tu lugar' },
    ahora: AHORA,
    reglas: { llegaMinutosAntes: 10, cancelarHoras: 6 },
    ...cambia,
  };
}
const estado = (cambia: Partial<EstadoElige> = {}): EstadoElige => ({ selCel: null, selPc: DOCE, ocupado: false, falla: null, hoja: null, ...cambia });
const acciones: AccionesElige = { elegirCel: () => {}, elegirPc: () => {}, continuar: () => {}, cerrarHoja: () => {}, soloPaquete: () => {} };

const cel = (d: DatosElige, e: EstadoElige) => renderToStaticMarkup(<EligeCelular datos={d} estado={e} acciones={acciones} />);
const pc = (d: DatosElige, e: EstadoElige) => renderToStaticMarkup(<EligeCompu datos={d} estado={e} acciones={acciones} />);
const rail = (d: DatosElige, e: EstadoElige) => renderToStaticMarkup(<TuClaseRail datos={d} estado={e} />);
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** El botón principal del pie de celular (`data-continuar`). */
const boton = (h: string) => h.match(/<button[^>]*data-continuar[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
const marcados = (h: string) => [...h.matchAll(/role="radio" aria-checked="true"/g)].length;

describe('Elige tu paquete · celular', () => {
  it('abre sin ninguno marcado y con «Elige un paquete» apagado', () => {
    const h = cel(datos(), estado());
    expect(texto(h)).toContain('Sin contratos, sin permanencia');
    expect(texto(h)).toContain('Elige tu paquete.');
    expect(marcados(h)).toBe(0);
    expect([...h.matchAll(/role="radio"/g)].length).toBe(5);
    const b = boton(h);
    expect(texto(b).trim()).toBe('Elige un paquete');
    expect(b).toMatch(/disabled=""/);
  });
  it('la clase chica arriba: el día y la hora, la coach y el reformer', () => {
    const t = texto(cel(datos(), estado()));
    expect(t).toContain('Hoy, lunes 30 · 10:00 AM');
    expect(t).toContain('Con Mary Tere · Reformer 3');
  });
  it('sin clase: no sale la tira', () => {
    const t = texto(cel(datos({ clase: null }), estado()));
    expect(t).not.toContain('Hoy, lunes 30');
  });
  it('con ?paquete= (16 clases) lo trae marcado', () => {
    const h = cel(datos({ clase: null }), estado({ selCel: DIECISEIS }));
    expect(marcados(h)).toBe(1);
    expect(h).toMatch(new RegExp(`role="radio" aria-checked="true"[^>]*data-paquete="${DIECISEIS}"`));
  });
  it('marcado: «Continuar · $2,100» y el botón sirve', () => {
    const b = boton(cel(datos(), estado({ selCel: DOCE })));
    expect(texto(b).trim()).toBe('Continuar · $2,100');
    expect(b).not.toMatch(/disabled=""/);
  });
  it('noalc marcado: la tarjeta dice «No alcanza para esta clase», la clase se apaga y junto al botón «Este paquete no aparta tu lugar.»', () => {
    const h = cel(datos({}, (id) => id !== OCHO), estado({ selCel: OCHO }));
    const t = texto(h);
    expect(t.match(/No alcanza para esta clase/g)?.length).toBe(1);
    expect(t).toContain('Este paquete no aparta tu lugar.');
    expect(h).toMatch(/aria-label="Tu clase"[^>]*class="[^"]*opacity-45/);
  });
  it('noalc sin marcar: la clase no se apaga ni sale la frase', () => {
    const h = cel(datos({}, (id) => id !== OCHO), estado({ selCel: DOCE }));
    expect(texto(h)).not.toContain('Este paquete no aparta tu lugar.');
    expect(h).not.toMatch(/aria-label="Tu clase"[^>]*class="[^"]*opacity-45/);
  });
  it('volvió de Pago: el reloj del lugar apartado en su clase', () => {
    const h = cel(datos({ clase: { ...CLASE, pagandoHasta: new Date(Date.parse(AHORA) + 527_000).toISOString() } }), estado({ selCel: DOCE }));
    expect(texto(h)).toContain('Apartado · te quedan 8:47');
    expect(h).toContain('role="timer"');
  });
  it('sin internet: la frase sola junto al botón, que sigue sirviendo; el renglón de primera vez se quita', () => {
    const d = datos({ whatsappMuestra: 'https://wa.me/529981234567' });
    expect(texto(cel(d, estado()))).toContain('¿Es tu primera vez?');
    const h = cel(d, estado({ selCel: DOCE, falla: { tipo: 'red' } }));
    const t = texto(h);
    expect(t).toContain('Parece que no hay internet.');
    expect(t).toContain('Revisa tu conexión y vuelve a intentar.');
    expect(h).toContain('role="alert"');
    expect(t).not.toContain('¿Es tu primera vez?');
    expect(boton(h)).not.toMatch(/disabled=""/);
  });
  it('quien nunca ha venido: el renglón con la liga a WhatsApp', () => {
    const h = cel(datos({ whatsappMuestra: 'https://wa.me/529981234567' }), estado());
    expect(texto(h)).toContain('¿Es tu primera vez? Pide tu clase muestra por WhatsApp');
    expect(h).toContain('href="https://wa.me/529981234567"');
  });
  it('tocó «Continuar»: el botón ocupado, la ✕ apagada y las demás tarjetas sin tocarse', () => {
    const h = cel(datos(), estado({ selCel: DOCE, ocupado: true }));
    expect(boton(h)).toContain('aria-busy="true"');
    expect(h).toMatch(/<button[^>]*aria-label="Cerrar y regresar"[^>]*disabled=""/);
    // Las cinco tarjetas sin tocarse; las cuatro no marcadas, al 55 %.
    expect([...h.matchAll(/role="radio"[^>]*disabled=""/g)].length).toBe(5);
    expect([...h.matchAll(/role="radio" aria-checked="false"[^>]*class="[^"]*opacity-55/g)].length).toBe(4);
  });
  it('muchas compras: el texto de muchos intentos junto al botón', () => {
    const t = texto(cel(datos(), estado({ selCel: DOCE, falla: { tipo: 'muchos' } })));
    expect(t).toContain('Van varios intentos.');
    expect(t).toContain('Espera una hora o escríbenos.');
  });
});

describe('Elige tu paquete · computadora', () => {
  it('abre con el recomendado y «Continuar» sin precio en la tarjeta', () => {
    const h = pc(datos(), estado());
    expect(h).toMatch(/role="radio" aria-checked="true" aria-label="12 clases, recomendado"/);
    const b = boton(h);
    expect(texto(b).trim()).toBe('Continuar');
  });
  it('con ?paquete= (16 clases), ese', () => {
    expect(pc(datos(), estado({ selPc: DIECISEIS }))).toMatch(/role="radio" aria-checked="true" aria-label="16 clases"/);
  });
  it('«Tu clase» a la derecha, con su reformer; sin clase no sale', () => {
    const t = texto(rail(datos(), estado()));
    expect(t).toContain('Tu clase');
    expect(t).toContain('Con Mary Tere · 50 minutos');
    expect(t).toContain('Reformer 3');
    expect(t).toContain('Bueno saber');
    expect(texto(rail(datos({ clase: null }), estado()))).not.toContain('Tu clase');
  });
  it('noalc marcado: «No alcanza…» en la tarjeta, la frase debajo y «Tu clase» apagada', () => {
    const d = datos({}, (id) => id !== SUELTA);
    const h = pc(d, estado({ selPc: SUELTA }));
    expect(texto(h)).toContain('No alcanza para esta clase');
    expect(texto(h)).toContain('Este paquete no aparta tu lugar.');
    expect(rail(d, estado({ selPc: SUELTA }))).toMatch(/opacity-45/);
  });
  it('tocó «Continuar»: la ✕ apagada y el botón ocupado', () => {
    const h = pc(datos(), estado({ ocupado: true }));
    expect(h).toMatch(/<button[^>]*aria-label="Cerrar y regresar"[^>]*disabled=""/);
    expect(boton(h)).toContain('aria-busy="true"');
  });
});

describe('Elegir lugar con ?tomado=1 (R10)', () => {
  const clase = (comprar: boolean) =>
    ({
      id: CLASE.id,
      date: '2026-11-30',
      time: '10:00',
      seats: [
        { id: 'r1', number: 1, free: true },
        { id: 'r3', number: 3, free: false },
      ],
      suggestedId: 'r1',
      razon: null,
      credit: { kind: 'ok', line: 'Usa 1 de tus 8 clases.' },
      notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo hasta 6 horas antes.'],
      ...(comprar ? { comprar: { activo: true } } : {}),
    }) as unknown as Clase;
  function Salon({ c }: { c: Clase }) {
    return <LugarCuerpo clase={c} r={useReservar(c)} />;
  }
  const pinta = (comprar: boolean, q: string) => {
    nav.params = new URLSearchParams(q);
    const h = renderToStaticMarkup(<Salon c={clase(comprar)} />);
    nav.params = new URLSearchParams();
    return texto(h);
  };
  it('con el cobro encendido, abre con «Alguien tomó ese lugar. Elige otro.»', () => {
    expect(pinta(true, 'tomado=1')).toContain('Alguien tomó ese lugar. Elige otro.');
  });
  it('sin la bandera, o con el cobro apagado, como siempre', () => {
    expect(pinta(true, '')).not.toContain('Alguien tomó ese lugar.');
    expect(pinta(false, 'tomado=1')).not.toContain('Alguien tomó ese lugar.');
  });
});

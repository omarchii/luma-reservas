import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ markNoClassesNoticeAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn() }));
vi.mock('@base-ui/react/dialog', () => {
  const Parte = (Tag: 'div' | 'h2' | 'p' | 'button') =>
    function Parte({ className, children, 'aria-label': label }: { className?: string; children?: React.ReactNode; 'aria-label'?: string }) {
      return (
        <Tag className={className} aria-label={label}>
          {children}
        </Tag>
      );
    };
  const Pasa = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return { Dialog: { Root: Pasa, Portal: Pasa, Backdrop: () => null, Popup: Parte('div'), Title: Parte('h2'), Description: Parte('p'), Close: Parte('button') } };
});
vi.mock('@/components/kit/use-sheet-drag', () => ({ useSheetDrag: () => ({ dragging: false, style: undefined, handle: {}, reset: () => undefined }) }));

import { SinClasesHoja } from '@/components/alumna/compra/sin-clases-compra';
import { vistaSinClases, type LastPackage, type VistaSinClases } from '@/lib/alumna/sin-clases';
import type { OpcionCompra } from '@/lib/compra/opciones';

/* N3 de la compra (T8): «Uy, se acabaron tus clases.» y «Tu paquete venció.» con sus dos botones (`n-c-fin-*`, pieza c). */

const last = (o: Partial<LastPackage> = {}): LastPackage => ({ name: '8 clases', classes: 8, used: 8, expired: false, expiresOn: '2026-12-10', ...o });
const igual = (o: Partial<OpcionCompra> = {}): OpcionCompra => ({ typeId: 't8', name: '8 clases', classes: 8, validityDays: 30, priceCents: 145000, sirveParaClase: true, empiezaEnFila: false, ...o });

describe('Qué enseña', () => {
  it('se le acabaron: las clases de su paquete, sus palomitas y otro igual', () => {
    expect(vistaSinClases(last(), igual())).toEqual({ clases: 8, vencioEl: null, palomitas: { total: 8, tomadas: 8 }, igual: igual() });
  });
  it('venció con clases sin usar: el día y sin palomitas', () => {
    expect(vistaSinClases(last({ used: 5, expired: true, expiresOn: '2026-11-28' }), igual())).toMatchObject({ clases: 8, vencioEl: '2026-11-28', palomitas: null });
  });
  it.each([
    ['ya no se vende', last(), null],
    ['no le sirve para esa clase', last(), igual({ sirveParaClase: false })],
    ['una clase suelta (apartado por el usuario)', last({ classes: 1, used: 1 }), igual({ classes: 1, priceCents: 20000 })],
    ['ese tipo ya trae otras clases: no sería igual', last(), igual({ classes: 10 })],
  ] as const)('%s: sin «otro igual»', (_, l, o) => expect(vistaSinClases(l, o).igual).toBeNull());
});

const pinta = (v: Partial<VistaSinClases>, o: { desktop?: boolean; ocupado?: boolean; falla?: { tipo: 'red' } | null } = {}) =>
  renderToStaticMarkup(
    <SinClasesHoja
      v={{ clases: 8, vencioEl: null, palomitas: { total: 8, tomadas: 8 }, igual: igual(), ...v }}
      desktop={o.desktop ?? false}
      paquetesHref="/comprar?clase=c1"
      ocupado={o.ocupado ?? false}
      falla={o.falla ?? null}
      escribirUrl={null}
      onIgual={() => {}}
      onClose={() => {}}
    />,
  );

describe('La hoja', () => {
  it('celular: el aro, un renglón y los dos botones; sin «Ahora no»', () => {
    const h = pinta({});
    expect(h).toMatch(/Uy, se acabaron tus <em[^>]*>clases\.<\/em>/);
    expect(h).toContain('Tu paquete de 8 clases se\u00a0terminó.');
    expect(h).toContain('Comprar otro igual · $1,450');
    expect(h).toMatch(/<a href="\/comprar\?clase=c1"[^>]*>Ver paquetes<\/a>/);
    expect(h).toContain('aria-label="Cerrar"');
    expect(h).not.toContain('8 de 8');
    expect(h).not.toContain('Ahora no');
  });
  it('computadora: «¿Vamos por otra ronda?» con las palomitas y sin renglón', () => {
    const h = pinta({}, { desktop: true });
    expect(h).toMatch(/¿Vamos por otra <em[^>]*>ronda\?<\/em>/);
    expect(h.replace(/<!-- -->/g, '')).toContain('8 de 8 clases tomadas');
    expect(h).not.toContain('terminó');
  });
  it('venció: el mismo título y renglón en los tres anchos, sin aro', () => {
    for (const desktop of [false, true]) {
      const h = pinta({ vencioEl: '2026-11-28', palomitas: null }, { desktop });
      expect(h).toMatch(/Tu paquete <em[^>]*>venció\.<\/em>/);
      expect(h).toContain('Tu paquete de 8 clases venció el 28\u00a0de\u00a0noviembre.');
      expect(h).not.toContain('viewBox="0 0 92 92"');
    }
  });
  it('venció el Ilimitado o una clase suelta: su renglón, sin número de clases, en los tres anchos (R32)', () => {
    for (const desktop of [false, true]) {
      const plan = pinta(vistaSinClases(last({ name: 'Ilimitado', classes: null, used: 0, expired: true, expiresOn: '2026-11-28' }), igual({ classes: null, priceCents: 340000 })), { desktop });
      expect(plan).toContain('Tu plan ilimitado venció el 28\u00a0de\u00a0noviembre.');
      expect(plan).toContain('Comprar otro igual · $3,400');
      expect(plan).not.toMatch(/\d+ clases|clases tomadas/);
      const suelta = pinta(vistaSinClases(last({ classes: 1, used: 0, expired: true, expiresOn: '2026-11-28' }), null), { desktop });
      expect(suelta).toContain('Tu clase venció el 28\u00a0de\u00a0noviembre.');
      expect(suelta).not.toMatch(/\d+ clases|clases tomadas/);
    }
  });
  it('ya tomó su clase suelta: sin renglón', () => {
    for (const desktop of [false, true]) expect(pinta(vistaSinClases(last({ classes: 1, used: 1 }), null), { desktop })).not.toMatch(/<p[ >]/);
  });
  it('las medidas de su dibujo, y mientras carga no se mueve nada', () => {
    // El aire de arriba lo pone la hoja y no la ✕: con el aro, 4 px (`.gn-c-h>.aro`); sin él, 12 (`.gn-c-sola`); en computadora, nada.
    const cabeza = (h: string) => h.match(/<div class="([^"]*relative justify-center[^"]*)"/)![1].split(' ').filter((c) => /(^|:)pt-/.test(c));
    for (const ocupado of [false, true]) {
      expect(cabeza(pinta({}, { ocupado }))).toEqual(['pt-1', 'lg:pt-0']);
      expect(cabeza(pinta({ vencioEl: '2026-11-28', palomitas: null }, { ocupado }))).toEqual(['pt-3', 'lg:pt-0']);
    }
    const h = pinta({});
    // Tableta: 36 de aire (`.tel.tab .ln .hoja.gn-c-h`), sin el 32 de las demás; título a renglón, 6 de la cabeza y 2 más: 8.
    expect(h).toMatch(/class="[^"]*min-\[600px\]:max-lg:pt-9[ "]/);
    expect(h).not.toContain('min-[600px]:max-lg:pt-8');
    expect(h).toMatch(/<p class="[^"]*\bmt-0\.5\b/);
  });
  it('sin otro igual: solo «Ver paquetes», en carbón', () => {
    const h = pinta({ igual: null });
    expect(h).not.toContain('Comprar otr');
    expect(h).toMatch(/<a href="\/comprar\?clase=c1" class="[^"]* bg-ink [^"]*">Ver paquetes/);
  });
  it('tocó «Comprar otro igual»: aro y el mismo texto, «Ver paquetes» apagado y sin ✕', () => {
    const h = pinta({}, { ocupado: true });
    expect(h).toMatch(/aria-busy="true"[^>]*>[\s\S]*animate-spin[\s\S]*Comprar otro igual · \$1,450/);
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Ver paquetes<\/button>/);
    expect(h).not.toContain('aria-label="Cerrar"');
  });
  it('sin internet: la frase toma el lugar del renglón y los botones siguen', () => {
    const h = pinta({}, { falla: { tipo: 'red' } });
    expect(h).toContain('role="alert"');
    expect(h).toContain('Parece que no hay internet.');
    expect(h).not.toContain('terminó');
    expect(h).toContain('Comprar otro igual · $1,450');
  });
  it('sin internet, como el dibujo: a la izquierda y pegado al ícono, 500 e interlínea 1.4, cada frase sin partirse (`c-mas.css:15-16`)', () => {
    for (const desktop of [false, true]) {
      const h = pinta({}, { desktop, falla: { tipo: 'red' } });
      const alerta = h.match(/<span role="alert" class="([^"]*)"/)![1].split(' ');
      expect(alerta).toEqual(expect.arrayContaining(['flex', 'items-start', 'justify-center', 'gap-1.5', 'text-left', 'text-sm', 'leading-[1.4]', 'font-medium', 'text-em']));
      expect(alerta).not.toContain('leading-[1.45]');
      // En tableta las dos frases caben en un renglón solo si Chromium en Linux no redondea cada letra (450 de 448).
      expect(alerta).toContain('min-[600px]:max-lg:[text-rendering:geometricPrecision]');
      // Una frase por pieza, seguidas: a 768 caben las dos en un renglón; si no caben, baja la segunda entera.
      const frases = [...h.matchAll(/<i class="([^"]*)">([^<]*)<\/i>/g)].map((m) => [m[1], m[2]]);
      expect(frases).toEqual([
        ['inline-block not-italic text-balance', 'Parece que no hay internet.'],
        ['inline-block not-italic text-balance', 'Revisa tu conexión y vuelve a intentar.'],
      ]);
    }
  });
  it('celular: la ✕ a 16 de arriba (`.gn-c-x{top:16px}`), encima de la franja de la manija', () => {
    const hoja = pinta({}).match(/<div class="(group\/hoja[^"]*)"/)![1].replace(/&amp;/g, '&').replace(/&gt;/g, '>').split(' ');
    expect(hoja).toEqual(expect.arrayContaining(['max-[600px]:[&_[data-cerrar]]:-top-4', 'max-[600px]:[&_[data-cabeza]]:z-30']));
    // La cabeza encima no le quita la franja a la manija: su relleno deja pasar el toque y solo su renglón (título y ✕) lo recibe.
    expect(hoja).toEqual(expect.arrayContaining(['max-[600px]:[&_[data-cabeza]]:pointer-events-none', 'max-[600px]:[&_[data-cabeza]>*]:pointer-events-auto']));
    const h = pinta({});
    const cabeza = h.slice(h.search(/data-cabeza="[^"]*"/));
    // Un solo hijo, el renglón, que guarda el título y la ✕ (la ✕ no pone su propio `pointer-events`).
    expect(cabeza).toMatch(/^data-cabeza="true" class="[^"]*"><div class="[^"]*relative justify-center[^"]*">/);
    expect(h.match(/<button class="([^"]*)" aria-label="Cerrar"/)![1]).not.toContain('pointer-events');
    // En tableta y computadora, como estaba.
    expect(hoja).toEqual(expect.arrayContaining(['min-[600px]:max-lg:[&_[data-cerrar]]:-top-5', 'lg:[&_[data-cerrar]]:-top-6']));
  });
});

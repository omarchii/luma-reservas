import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * «¿Quién da la clase?» (bloque 8, coach8; D-65). Sin navegador no hay quien vuelva a pintar: los ganchos guardan su valor
 * entre un pintado y otro (por orden, como React), los efectos corren al pintar si cambió lo que miran y la transición se
 * espera con `tocar` (como `hoja-cancelar-clase.test.tsx`).
 */
const react = vi.hoisted(() => ({
  celdas: [] as unknown[],
  i: 0,
  enCurso: Promise.resolve() as Promise<unknown>,
  botones: [] as { texto: string; onClick?: () => void }[],
  tarjetas: [] as { nombre: string; alElegir: () => void }[],
}));
vi.mock('react', async (original) => {
  const celda = (inicial: () => unknown) => {
    const k = react.i++;
    if (!(k in react.celdas)) react.celdas[k] = inicial();
    return k;
  };
  return {
    ...(await original<typeof import('react')>()),
    useState: (v: unknown) => {
      const k = celda(() => (typeof v === 'function' ? v() : v));
      return [react.celdas[k], (n: unknown) => (react.celdas[k] = typeof n === 'function' ? n(react.celdas[k]) : n)];
    },
    useRef: (v: unknown) => react.celdas[celda(() => ({ current: v }))],
    useEffect: (f: () => void | (() => void), mira: unknown[]) => {
      const e = react.celdas[celda(() => ({}))] as { mira?: unknown[]; limpiar?: void | (() => void) };
      if (e.mira && mira.every((x, i) => Object.is(x, e.mira![i]))) return;
      e.limpiar?.();
      e.mira = mira;
      e.limpiar = f();
    },
    useTransition: () => [false, (f: () => Promise<void>) => (react.enCurso = f())],
  };
});
vi.mock('@/app/panel/clases/actions', () => ({ cambiarCoachAction: vi.fn(), coachesDeLaClaseAction: vi.fn(), moverClaseAction: vi.fn(), paraMoverAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => {
    react.botones.push({ texto: [children].flat(3).filter((x) => typeof x === 'string').join(''), onClick });
    return <button type="button">{children}</button>;
  },
}));
// La tarjeta de verdad es de Motion; aquí basta con su nombre, si está elegida y cómo se elige.
vi.mock('@/app/panel/clases/elegir', async (original) => ({
  ...(await original<typeof import('@/app/panel/clases/elegir')>()),
  TarjetaCoach: ({ coach, on, alElegir, children }: { coach: { short: string }; on: boolean; alElegir: () => void; children: ReactNode }) => {
    react.tarjetas.push({ nombre: coach.short, alElegir });
    return (
      <button type="button" role="radio" aria-checked={on}>
        {children}
      </button>
    );
  },
}));

import { cambiarCoachAction } from '@/app/panel/clases/actions';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { Coach } from '@/app/panel/clases/hoja-mover';
import type { CoachParaClase, CoachesDeLaClase } from '@/lib/equipo/coaches-clase';
import type { LoDeAtras } from '@/lib/panel/releer-con-red';

const coach = (short: string, extra: Partial<CoachParaClase> = {}): CoachParaClase => ({
  id: short.toLowerCase(), name: short, short, first: short, photo: null, manana: false, tarde: false, sinCuenta: false, ...extra,
});
const CUATRO = [coach('Cami'), coach('José', { manana: true }), coach('Ross', { sinCuenta: true }), coach('Andy')];
const datos = (coaches = CUATRO, deSiempre: string | null = 'Mary Tere'): CoachesDeLaClase => ({
  actual: coach('Mary Tere'), deSiempre, time: '19:00', alumnas: 4, coaches,
});
const atras = { alDia: vi.fn(), quedoViejo: vi.fn() } as unknown as LoDeAtras;
const contexto = { ventana: { hoy: '2026-12-09' }, ocupar: () => () => {} } as unknown as ContextoDeClases;
const sinEtiquetas = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Pinta lo de adentro de la hoja con lo que guardan sus ganchos. */
function pinta(d = datos(), dia = '2026-12-09') {
  react.i = 0;
  react.botones = [];
  react.tarjetas = [];
  const html = renderToStaticMarkup(
    <Contexto value={contexto}>
      <Coach classId="k1" dia={dia} hoy="2026-12-09" datos={d} atras={atras} cerrar={() => {}} bajoTitulo="Hoy, 7:00 PM · con Mary Tere" />
    </Contexto>,
  );
  return { html, texto: sinEtiquetas(html), apoyo: /<p class="flex items-center[^"]*"[^>]*>.*?<span[^>]*>(.*?)<\/span><\/p>/.exec(html)?.[1] ?? null, alerta: /role="alert"[^>]*>.*?<\/svg><span[^>]*>(.*?)<\/span><\/p>/.exec(html)?.[1] ?? null };
}
const elegir = (nombre: string, d = datos()) => {
  react.tarjetas.find((t) => t.nombre === nombre)!.alElegir();
  return pinta(d);
};
const tocar = async (texto: string, d = datos()) => {
  react.botones.find((b) => b.texto === texto)!.onClick!();
  await react.enCurso;
  return pinta(d);
};

beforeEach(() => {
  vi.clearAllMocks();
  react.celdas = [];
  react.enCurso = Promise.resolve();
});

describe('«¿Quién da la clase?» (bloque 8, coach8)', () => {
  it('cuatro coaches: las cuatro en un renglón, en celular y en computadora', () => {
    const { html } = pinta();
    expect(html).toContain('--en-celular:4;--en-computadora:4');
    expect(react.tarjetas.map((t) => t.nombre)).toEqual(['Cami', 'José', 'Ross', 'Andy']);
  });

  it('por cuántas son: cinco, las cinco en un renglón en celular y en computadora; seis, tres y tres en celular y las seis en computadora', () => {
    expect(pinta(datos([...CUATRO, coach('Vero')])).html).toContain('--en-celular:5;--en-computadora:5');
    expect(pinta(datos([...CUATRO, coach('Vero'), coach('Gaby')])).html).toContain('--en-celular:3;--en-computadora:6');
  });

  it('la ✕ (D-69; crítica 1, 2026-12-15): con alumnas, su «No, dejarla como está»; sin alumnas o sin otra coach, sin el «No»', () => {
    expect(pinta().texto).toMatch(/No, dejarla como está$/);
    expect(pinta({ ...datos(), alumnas: 0 }).texto).not.toContain('No, dejarla como está');
    const sinOtra = pinta({ ...datos(), coaches: [] }).texto;
    expect(sinOtra).not.toContain('No, dejarla como está');
    expect(react.botones).toHaveLength(0);
  });

  it('un solo renglón de apoyo, quién sigue después; sin hablar de las alumnas', () => {
    const { texto, apoyo } = pinta();
    expect(apoyo).toBe('Solo esta clase; después sigue Mary Tere.');
    expect(texto).not.toMatch(/avisamos|su lugar/);
    expect(texto).toBe('Cami Libre hoy José Da la mañana Ross Libre hoy Andy Libre hoy Solo esta clase; después sigue Mary Tere. Elige quién la da No, dejarla como está');
  });

  it('otro día, también «Libre hoy» (decisión del usuario del 2026-12-11); el renglón no cambia', () => {
    const { texto } = pinta(datos(), '2026-12-10');
    expect(texto).toContain('Cami Libre hoy José Da la mañana Ross Libre hoy Andy Libre hoy Solo esta clase; después sigue Mary Tere.');
  });

  it('en una clase extra, que es solo esta vez', () => {
    expect(pinta(datos(CUATRO, null)).apoyo).toBe('Es solo esta vez; el horario fijo va en Ajustes.');
  });

  it('si la elegida no tiene cuenta, el renglón lo dice en vez de quién sigue; con otra, vuelve', () => {
    pinta();
    const ross = elegir('Ross');
    expect(ross.apoyo).toBe('Ross no tiene cuenta: avísale tú.');
    expect(ross.texto).not.toContain('después sigue');
    expect(ross.texto).toContain('Dejarle la clase a Ross');
    expect(elegir('Cami').apoyo).toBe('Solo esta clase; después sigue Mary Tere.');
  });

  it('el error toma el lugar del renglón, también el de la coach sin cuenta', async () => {
    vi.mocked(cambiarCoachAction).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    pinta();
    elegir('Ross');
    const r = await tocar('Dejarle la clase a Ross');
    expect(r.alerta).toBe('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    expect(r.texto).not.toContain('no tiene cuenta');
    expect(r.texto).not.toContain('después sigue');
  });
});

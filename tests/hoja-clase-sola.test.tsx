import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Sin navegador no hay quien vuelva a pintar: aquí los ganchos de la hoja guardan su valor entre un pintado y otro (por
 * orden, como React), los efectos corren al pintar si cambió lo que miran (y antes, su limpieza) y la transición se espera
 * con `tocar`.
 */
const react = vi.hoisted(() => ({ celdas: [] as unknown[], i: 0, enCurso: Promise.resolve() as Promise<unknown>, botones: [] as { texto: string; onClick?: () => void }[] }));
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
      return [react.celdas[k], (n: unknown) => (react.celdas[k] = n)];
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
vi.mock('@/app/panel/clases/actions', () => ({ abrirClaseSolaAction: vi.fn(), cerrarClaseSolaAction: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
// Al volver a leer, primero se le pregunta al servidor si hay red: aquí contesta que sí.
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => {
    react.botones.push({ texto: [children].flat(3).filter((x) => typeof x === 'string').join(''), onClick });
    return <button type="button">{children}</button>;
  },
}));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su cuerpo, el de verdad.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return { ...d33, HojaD33: d33.CuerpoHojaD33 };
});

import { abrirClaseSolaAction, cerrarClaseSolaAction } from '@/app/panel/clases/actions';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { HojaClaseSola } from '@/app/panel/clases/hoja-clase-sola';
import { avisarListo } from '@/components/panel/listo';
import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_EMPEZO_LA_CLASE, YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { agarra, arbol } from './helpers/arbol-html';

const COACH = { id: 'c1', name: 'Andrea', short: 'Andrea', first: 'Andrea', photo: null };
const CLASE = { id: 'k1', dia: '2026-12-17', time: '18:00', coach: COACH };
const abrirClase = vi.fn();
const ir = vi.fn();
const alCerrar = vi.fn();
type Tipo = 'abrir-clase' | 'cerrar-clase';

/** Pinta la hoja con lo que guardan sus ganchos. */
function pinta(tipo: Tipo, desde: 'dia' | 'semana' = 'dia') {
  react.i = 0;
  react.botones = [];
  const html = renderToStaticMarkup(
    <Contexto value={{ ventana: { hoy: '2026-12-09', vistaHasta: '2026-12-16' }, abrirClase, ir } as unknown as ContextoDeClases}>
      <HojaClaseSola hoja={{ tipo, clase: CLASE, desde }} open onOpenChange={alCerrar} />
    </Contexto>,
  );
  return {
    html,
    texto: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
    error: /role="alert"[^>]*>.*?<\/svg><span[^>]*>(.*?)<\/span><\/p>/.exec(html)?.[1] ?? null,
    botones: react.botones.map((b) => b.texto),
  };
}
async function tocar(texto: string, tipo: Tipo, desde: 'dia' | 'semana' = 'dia') {
  react.botones.find((b) => b.texto === texto)!.onClick!();
  await react.enCurso;
  return pinta(tipo, desde);
}

beforeEach(() => {
  vi.clearAllMocks();
  react.celdas = [];
  react.enCurso = Promise.resolve();
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { pathname: '/panel/clases' } }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
});
afterEach(() => void vi.unstubAllGlobals());

describe('«¿Abrir solo esta clase?»', () => {
  it('sin renglón de apoyo; «Abrir esta clase» y «Ver la clase»', () => {
    const { texto, botones } = pinta('abrir-clase');
    expect(texto).toContain('con Andrea');
    expect(texto).not.toContain('Se abre sola');
    expect(botones).toEqual(['Abrir esta clase', 'Ver la clase']);
  });
  it('sale bien: «Listo» y se cierra', async () => {
    vi.mocked(abrirClaseSolaAction).mockResolvedValueOnce({ ok: true, data: { yaEstaba: false } });
    pinta('abrir-clase');
    await tocar('Abrir esta clase', 'abrir-clase');
    expect(vi.mocked(avisarListo).mock.calls[0][0].replaceAll(' ', ' ')).toBe('Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.');
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
  it('sin red: el error del dibujo y sin «Ver la clase»', async () => {
    vi.mocked(abrirClaseSolaAction).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    pinta('abrir-clase');
    const r = await tocar('Abrir esta clase', 'abrir-clase');
    expect(r.error).toBe('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    expect(r.botones).toEqual(['Abrir esta clase']);
  });
  it.each([YA_LO_VEN, YA_EMPEZO_LA_CLASE])('ya no se puede abrir («%s»): el error y el botón pasa a «Ver la clase», desde el día y la semana', async (message) => {
    vi.mocked(abrirClaseSolaAction).mockResolvedValueOnce({ ok: false, message });
    pinta('abrir-clase');
    const r = await tocar('Abrir esta clase', 'abrir-clase');
    expect(r.error).toBe(message);
    expect(r.botones).toEqual(['Ver la clase']);
    await tocar('Ver la clase', 'abrir-clase');
    expect(abrirClase).toHaveBeenCalledWith('k1');
    react.celdas = [];
    vi.mocked(abrirClaseSolaAction).mockResolvedValueOnce({ ok: false, message });
    pinta('abrir-clase', 'semana');
    const s = await tocar('Abrir esta clase', 'abrir-clase', 'semana');
    expect(s.error).toBe(message);
    expect(s.botones).toEqual(['Ver la clase']);
    await tocar('Ver la clase', 'abrir-clase', 'semana');
    expect(ir).toHaveBeenCalledWith({ dia: '2026-12-17', clase: 'k1' });
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
  it('ya estaba cancelada: el error y se queda «Abrir esta clase»', async () => {
    vi.mocked(abrirClaseSolaAction).mockResolvedValueOnce({ ok: false, message: 'Esta clase ya estaba cancelada.' });
    pinta('abrir-clase');
    const r = await tocar('Abrir esta clase', 'abrir-clase');
    expect(r.error).toBe('Esta clase ya estaba cancelada.');
    expect(r.botones).toEqual(['Abrir esta clase']);
  });
  it('«Ver la clase» la abre: en el día con `abrirClase`, en la semana yendo a su día', async () => {
    pinta('abrir-clase');
    await tocar('Ver la clase', 'abrir-clase');
    expect(abrirClase).toHaveBeenCalledWith('k1');
    react.celdas = [];
    pinta('abrir-clase', 'semana');
    await tocar('Ver la clase', 'abrir-clase', 'semana');
    expect(ir).toHaveBeenCalledWith({ dia: '2026-12-17', clase: 'k1' });
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
});

describe('«¿Cerrar esta clase?»', () => {
  it('con su renglón: cuándo se abre con su día', () => {
    const { texto, botones } = pinta('cerrar-clase');
    expect(texto).toContain('Se abre sola el jueves 10.');
    expect(botones).toEqual(['Cerrar esta clase', 'Ver la clase']);
  });
  it('en celular, su renglón parte a 272 (c1-a.css:92): el tope agarra ese renglón y nada más; en ventana, sin tope', () => {
    expect(agarra(arbol(pinta('cerrar-clase').html), 'max-ventana:[&>p>span]:max-w-[17rem]', ['p', 'span'])).toEqual(['Se abre sola el jueves 10.']);
  });
  it('alguien reservó mientras tanto: el error y el botón pasa a «Ver la clase»', async () => {
    vi.mocked(cerrarClaseSolaAction).mockResolvedValueOnce({ ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA });
    pinta('cerrar-clase');
    const r = await tocar('Cerrar esta clase', 'cerrar-clase');
    expect(r.error).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect(r.texto).not.toContain('Se abre sola');
    expect(r.botones).toEqual(['Ver la clase']);
    await tocar('Ver la clase', 'cerrar-clase');
    expect(abrirClase).toHaveBeenCalledWith('k1');
  });
  it.each([YA_LO_VEN, YA_EMPEZO_LA_CLASE])('ya no se puede cerrar («%s»): el error y el botón pasa a «Ver la clase»', async (message) => {
    vi.mocked(cerrarClaseSolaAction).mockResolvedValueOnce({ ok: false, message });
    pinta('cerrar-clase', 'semana');
    const r = await tocar('Cerrar esta clase', 'cerrar-clase', 'semana');
    expect(r.error).toBe(message);
    expect(r.botones).toEqual(['Ver la clase']);
    await tocar('Ver la clase', 'cerrar-clase', 'semana');
    expect(ir).toHaveBeenCalledWith({ dia: '2026-12-17', clase: 'k1' });
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
});

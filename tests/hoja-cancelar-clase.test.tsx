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
vi.mock('@/app/panel/clases/actions', () => ({ cancelarClaseAction: vi.fn() }));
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

import { toast } from 'sonner';
import { cancelarClaseAction } from '@/app/panel/clases/actions';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { CancelarClase, HojaCancelarClase } from '@/app/panel/clases/hoja-cancelar-clase';
import { CLASE_YA_EMPEZO } from '@/lib/booking/class-cancel';
import { avisarListo } from '@/components/panel/listo';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { SERVER_ERROR } from '@/lib/messages';
import { agarra, arbol } from './helpers/arbol-html';

const accion = vi.mocked(cancelarClaseAction);
const lugar = (n: number, tomado: boolean): LugarEquipo => ({
  reformer: { id: `rf${n}`, number: n, label: `${n}` },
  apartado: false,
  reserva: tomado
    ? { id: `b${n}`, alumna: { id: `s${n}`, name: `A${n}`, lastName: 'X' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null }
    : null,
});
/** Una clase con esas alumnas con lugar y lo que pasaría si se cancela. */
const clase = (conLugar: number, siSeCancela: ClaseEquipo['siSeCancela']): ClaseEquipo => ({
  id: 'k1', localDate: '2026-12-09', time: '08:00', startsAt: new Date('2026-12-09T13:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, cancelada: null, movidaDe: null, coach: { id: 'c1', name: 'Andrea', short: 'Andrea', first: 'Andrea', photo: null }, ocupados: conLugar,
  lugares: [1, 2, 3, 4, 5].map((n) => lugar(n, n <= conLugar)), nota: null, fila: [], ofreceLugar: false, siSeCancela, abiertaSola: false, cerrable: false,
  acceso: { ver: true, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true },
});
const dos = clase(2, { avisadas: ['s1', 's2'], regresan: 2 });
const alCerrar = vi.fn();

/** Pinta la hoja con lo que guardan sus ganchos. El texto, sin etiquetas. */
function pinta(c = dos, open = true) {
  react.i = 0;
  react.botones = [];
  const html = renderToStaticMarkup(
    <Contexto value={{ ventana: { hoy: '2026-12-09' } } as ContextoDeClases}>
      <HojaCancelarClase hoja={{ tipo: 'cancelar-clase', clase: c }} open={open} onOpenChange={alCerrar} />
    </Contexto>,
  );
  return { html, texto: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), error: /role="alert"[^>]*>.*?<\/svg><span[^>]*>(.*?)<\/span><\/p>/.exec(html)?.[1] ?? null };
}
/** Toca un botón de los recién pintados, espera a que conteste y vuelve a pintar. */
async function tocar(texto: string, c = dos) {
  react.botones.find((b) => b.texto === texto)!.onClick!();
  await react.enCurso;
  return pinta(c);
}
/** La hoja se cierra: lo que esté por volver a leerse, se lee. */
async function cerrarla() {
  pinta(dos, false);
  await new Promise((listo) => setTimeout(listo));
}
const SI = 'Sí, cancelar la clase';
const sinRespuesta = () => accion.mockRejectedValueOnce(new TypeError('Failed to fetch'));

beforeEach(() => {
  vi.clearAllMocks();
  react.celdas = [];
  react.enCurso = Promise.resolve();
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { pathname: '/panel/clases' } }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
});
afterEach(() => void vi.unstubAllGlobals());

describe('a quiénes se avisa y qué regresa', () => {
  it('una de hoy que ya terminó, sin su lista: los lugares no dicen que llegaron', () => {
    const { html } = pinta({ ...dos, terminada: true });
    expect(html).toContain('2 de 5 lugares ocupados');
    expect(html).not.toContain('2 llegaron');
  });
  it('con la que canceló tarde: el total del aviso la cuenta; las que se quedan sin clase, no', () => {
    const { texto } = pinta(clase(2, { avisadas: ['s1', 's2', 's9'], regresan: 3 }));
    expect(texto).toContain('2 alumnas se quedan sin esta clase');
    expect(texto).toContain('3 reservas se les regresan');
    expect(texto).toContain('Les avisamos a las 3; una canceló tarde.');
  });
  it('solo queda una que canceló tarde: se le puede escribir', () => {
    const { texto } = pinta(clase(0, { avisadas: ['s9'], regresan: 1 }));
    expect(texto).not.toContain('sin esta clase');
    expect(texto).toContain('1 reserva se le regresa');
    expect(texto).toContain('Le avisamos a la que canceló tarde.');
    expect(texto).toContain('Escribirles un mensaje');
  });
  it('nada que regresar no se cuenta; sin nadie, ni aviso ni mensaje', () => {
    expect(pinta(clase(1, { avisadas: ['s1'], regresan: 0 })).texto).not.toContain('regresa');
    react.celdas = [];
    const { texto } = pinta(clase(0, { avisadas: [], regresan: 0 }));
    expect(texto).not.toMatch(/avisamos|regresa|sin esta clase|Escribir/);
    expect(texto).toContain(SI);
  });
  it('en celular, el renglón de apoyo parte a 272 (c1-a.css:92): el tope agarra ese renglón y nada más; en ventana, sin tope', () => {
    const sola = { ...dos, abiertaSola: true };
    expect(agarra(arbol(pinta(sola).html), 'max-ventana:[&>p>span]:max-w-[17rem]', ['p', 'span'])).toEqual(['Les avisamos en su app y por correo.']);
  });
});

describe('al cancelar', () => {
  it('sale bien: «Listo» con a cuántas avisó el servidor, y se cierra', async () => {
    accion.mockResolvedValueOnce({ ok: true, data: { returned: 4, avisadas: 3 } });
    pinta();
    await tocar(SI);
    expect(avisarListo).toHaveBeenCalledWith('Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 3 alumnas.');
    expect(alCerrar).toHaveBeenCalledWith(false);
  });

  it('sin respuesta, reintento y «ya estaba cancelada»: fue el primero, «Listo»', async () => {
    sinRespuesta();
    pinta();
    expect((await tocar(SI)).error).toBe('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    expect(alCerrar).not.toHaveBeenCalled();
    accion.mockResolvedValueOnce({ ok: false, message: 'Esta clase ya estaba cancelada.' });
    expect((await tocar(SI)).error).toBeNull();
    expect(avisarListo).toHaveBeenCalledWith('Listo. Se canceló la clase de las 8:00 AM.');
    expect(alCerrar).toHaveBeenCalledWith(false);
    expect(router.refresh).not.toHaveBeenCalled();
    await cerrarla();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('ya la canceló otra persona: el error, y al cerrar la hoja la pantalla de atrás se vuelve a leer', async () => {
    accion.mockResolvedValueOnce({ ok: false, message: 'Esta clase ya estaba cancelada.' });
    pinta();
    expect((await tocar(SI)).error).toBe('Esta clase ya estaba cancelada.');
    expect(avisarListo).not.toHaveBeenCalled();
    expect(alCerrar).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
    await cerrarla();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('si falla el servidor, nadie recibió aviso; pero tras un intento sin respuesta ya no se dice', async () => {
    accion.mockResolvedValue({ ok: false, message: SERVER_ERROR });
    pinta();
    expect((await tocar(SI)).error).toBe('No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.');
    sinRespuesta();
    await tocar(SI);
    expect((await tocar(SI)).error).toBe('No se pudo cancelar. Vuelve a intentar.');
    expect(router.refresh).not.toHaveBeenCalled();
    // El de en medio pudo haberse guardado.
    await cerrarla();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('si solo falló el servidor, al cerrar no se vuelve a leer: podría tumbar la pantalla', async () => {
    accion.mockResolvedValue({ ok: false, message: SERVER_ERROR });
    pinta();
    await tocar(SI);
    await cerrarla();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('sale bien: la acción ya trajo la pantalla nueva, no se vuelve a leer aunque antes se perdiera una respuesta', async () => {
    sinRespuesta();
    pinta();
    await tocar(SI);
    accion.mockResolvedValueOnce({ ok: true, data: { returned: 2, avisadas: 2 } });
    await tocar(SI);
    await cerrarla();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('tras un intento sin respuesta, el mensaje ya no cambia: pudo haberles llegado', async () => {
    pinta();
    expect((await tocar('Escribirles un mensaje')).html).toContain('<textarea');
    accion.mockResolvedValueOnce({ ok: false, message: SERVER_ERROR });
    expect((await tocar(SI)).html).not.toMatch(/readonly/i);
    sinRespuesta();
    const { html } = await tocar(SI);
    expect(html).toMatch(/<textarea[^>]*readonly/i);
    expect(html).toContain('Qué les decimos');
  });

  it('si la cerraron mientras guardaba, sale en un aviso, también sin prometer de más', async () => {
    sinRespuesta();
    pinta();
    await tocar(SI);
    accion.mockResolvedValueOnce({ ok: false, message: SERVER_ERROR });
    react.botones.find((b) => b.texto === SI)!.onClick!();
    pinta(dos, false);
    await react.enCurso;
    expect(toast.error).toHaveBeenCalledWith('No se pudo cancelar la clase de las 8:00 AM. Vuelve a intentar.');
    expect(alCerrar).not.toHaveBeenCalled();
  });
});

describe('quién pide que no haya empezado (decisión del usuario, 2026-12-16)', () => {
  it('Clases no lo pide: la que ya empezó hoy se puede cancelar (la coach no llegó)', async () => {
    accion.mockResolvedValueOnce({ ok: true, data: { returned: 2, avisadas: 2 } });
    pinta();
    await tocar(SI);
    expect(accion).toHaveBeenCalledTimes(1);
    expect(accion.mock.calls[0][0]).toEqual({ classId: 'k1', reason: undefined });
    expect(accion.mock.calls[0][0]).not.toHaveProperty('soloSinEmpezar');
  });

  /** El paso solo, como lo pone el Inicio (F9) dentro de su hoja. */
  function pintaDelInicio() {
    react.i = 0;
    react.botones = [];
    const html = renderToStaticMarkup(<CancelarClase clase={dos} hoy="2026-12-09" abierta volver={alVolver} cerrar={() => alCerrar(false)} soloSinEmpezar />);
    return { html, error: /role="alert"[^>]*>.*?<\/svg><span[^>]*>(.*?)<\/span><\/p>/.exec(html)?.[1] ?? null };
  }
  const alVolver = vi.fn();

  it('el Inicio sí: si ya empezó, el servidor dice por qué y la hoja se queda con sus dos botones', async () => {
    accion.mockResolvedValueOnce({ ok: false, message: CLASE_YA_EMPEZO });
    pintaDelInicio();
    react.botones.find((b) => b.texto === SI)!.onClick!();
    await react.enCurso;
    const { error, html } = pintaDelInicio();
    expect(accion).toHaveBeenCalledWith({ classId: 'k1', reason: undefined, soloSinEmpezar: true });
    expect(error).toBe(CLASE_YA_EMPEZO);
    expect(react.botones.map((b) => b.texto)).toEqual([SI, 'No, dejarla']);
    expect(html).not.toContain('Escribirles un mensaje');
    expect(alCerrar).not.toHaveBeenCalled();
    expect(avisarListo).not.toHaveBeenCalled();
  });
});

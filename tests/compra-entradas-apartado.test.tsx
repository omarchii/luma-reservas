import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => {
  const real = await o<typeof import('react')>();
  const { ganchos, enMontaje } = await import('./helpers/ganchos');
  // Dentro de `montar`, los ganchos de prueba; al pintar con `renderToStaticMarkup`, los de React.
  const doble = Object.fromEntries(Object.entries(ganchos).map(([k, f]) => [k, (...a: unknown[]) => ((enMontaje() ? f : (real as unknown as Record<string, unknown>)[k]) as (...x: unknown[]) => unknown)(...a)]));
  return { ...real, ...doble };
});
const m = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), revisar: vi.fn(), empezar: vi.fn(), irACompra: vi.fn() }));
vi.mock('next/navigation', () => {
  // El mismo objeto siempre, como el router de Next.
  const router = { refresh: m.refresh, push: m.push };
  return { useRouter: () => router, usePathname: () => '/', useSearchParams: () => new URLSearchParams() };
});
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: m.empezar, revisarCompraAccion: m.revisar }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn(), markNoClassesNoticeAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/espera', () => ({ tomarLugarAction: vi.fn(), soltarLugarAction: vi.fn(), salirDeListaAction: vi.fn(), anotarmeAction: vi.fn() }));
vi.mock('@/components/alumna/compra/ir-a-compra', async (o) => ({ ...(await o<typeof import('@/components/alumna/compra/ir-a-compra')>()), irACompra: m.irACompra }));

import { ApartadoAcabo } from '@/components/alumna/compra/apartado-horario';
import { ACABO_CABEZA, ACABO_VENTANA, LugarApartadoCuerpo, useLugarApartado } from '@/components/alumna/compra/lugar-apartado';
import { conTopeDeAccion, enVueloDe } from '@/components/alumna/compra/tope-accion';
import { useApartadoAcabo } from '@/components/alumna/compra/use-apartado';
import { DayList } from '@/components/alumna/horario/day-list';
import { claseConApartado, sinApartados, suApartado } from '@/lib/alumna/apartado';
import type { Clase } from '@/lib/alumna/clase';
import type { ClassView, CoachView, DayView, Horario } from '@/lib/alumna/horario';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { montar } from './helpers/ganchos';

/* N5 de la compra (T8): su lugar apartado, visto desde fuera de Pago (`n-a-hor-*` y `n-a-apa-*`, pieza a). */

const AHORA = '2026-11-30T14:00:00.000Z';
const en = (seg: number) => new Date(Date.parse(AHORA) + seg * 1000).toISOString();
const MIO: MiLugarEnPago = { saleId: 'v1', reformerId: 'r3', reformer: 3, hasta: en(372), typeId: 't12', priceCents: 210000, classes: 12, validityDays: 30 };
const seats = [1, 2, 3, 4, 5].map((n) => ({ id: `r${n}`, number: n, free: n === 2 || n === 4 }));
const CLASE = { id: 'c1', date: '2026-11-30', time: '10:00', duration: 50, day: { short: 'Hoy 30' }, seats, suggestedId: 'r2', razon: null, credit: { kind: 'sin', reason: 'terminado' }, notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo.'], comprar: { activo: true }, pagando: MIO } as unknown as Clase;
const coach = { id: 'k1', name: 'Mary Tere', short: 'Mary Tere', photo: null } as unknown as CoachView;
const cls = (o: Partial<ClassView>) => ({ id: 'c1', date: '2026-11-30', time: '10:00', turno: 'manana', coachId: 'k1', state: 'libre', label: '3 lugares', lista: null, pagando: MIO, ...o }) as unknown as ClassView;
const dia = (c: ClassView) => ({ date: '2026-11-30', classes: [c] }) as unknown as DayView;
const lista = (c: ClassView, o: { selectedId?: string; coach?: string } = {}) => renderToStaticMarkup(<DayList day={dia(c)} coaches={[coach]} coach={o.coach ?? null} href={(id) => `/clase/${id}`} selectedId={o.selectedId} onVerTodas={() => {}} lista ahora={AHORA} />);

const oyentes = new Map<string, () => void>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: Date.parse(AHORA) });
  oyentes.clear();
  const oye = { addEventListener: (n: string, f: () => void) => void oyentes.set(n, f), removeEventListener: (n: string, f: () => void) => void (oyentes.get(n) === f && oyentes.delete(n)) };
  vi.stubGlobal('window', { ...oye, location: { reload: vi.fn() } });
  vi.stubGlobal('document', { ...oye, visibilityState: 'visible' });
  const guardado = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Lo que dice el servidor', () => {
  const h = (c: ClassView) => ({ days: [dia(c)] }) as unknown as Horario;
  it('su apartado sale de la clase que lo trae; en una cerrada, pasada o suya, ninguno', () => {
    expect(suApartado(h(cls({})))).toEqual({ classId: 'c1', lugar: MIO });
    expect(suApartado(h(cls({ state: 'llena', label: 'Llena' })))).toEqual({ classId: 'c1', lugar: MIO });
    for (const state of ['cerrada', 'paso', 'mia'] as const) expect(suApartado(h(cls({ state })))).toBeNull();
    expect(suApartado(h(cls({ pagando: undefined })))).toBeNull();
    // Con una oferta de la lista de espera en esa clase manda la oferta, como en su página.
    expect(suApartado(h(cls({ state: 'llena', lista: 'ofrecida' })))).toBeNull();
  });
  it('sin el cobro, el horario va sin ningún apartado', () => {
    expect(sinApartados(h(cls({}))).days[0].classes[0]).not.toHaveProperty('pagando');
  });
  it('Elegir lugar: solo con el cobro encendido y si la clase se puede tomar (la llena por el suyo, también)', () => {
    expect(claseConApartado(CLASE)).toEqual(MIO);
    expect(claseConApartado({ ...CLASE, razon: 'llena' })).toEqual(MIO);
    expect(claseConApartado({ ...CLASE, comprar: undefined })).toBeNull();
    expect(claseConApartado({ ...CLASE, pagando: undefined })).toBeNull();
    for (const razon of ['cerro', 'empezo', 'quito', 'abre', 'mia'] as const) expect(claseConApartado({ ...CLASE, razon })).toBeNull();
  });
});

describe('Su clase en la lista del día', () => {
  it('«Tu lugar apartado» y el reloj; se toca entera, con «Verlo» en computadora', () => {
    for (const c of [cls({}), cls({ state: 'llena', label: 'Llena' })]) {
      const html = lista(c);
      expect(html).toContain('Tu lugar apartado');
      // R31: junto a «Tu lugar apartado», el celular dice «Te quedan 6:12» y la computadora solo «6:12»; el lector, todo.
      expect(html).not.toContain('Apartado ·');
      const relojes = html.split('role="timer"').slice(1);
      // El renglón va dos veces en la fila (celular y computadora).
      expect([...new Set(relojes.map((r) => r.slice(r.indexOf('</svg>')).replace(/<\/b>[\s\S]*/, '').replace(/<[^>]+>/g, '')))]).toEqual(['Te quedan 6:12', '6:12']);
      for (const r of relojes) expect(r).toContain('aria-label="Tu lugar está apartado. Te quedan 6 minutos 12 segundos"');
      expect(html).toContain('aria-label="10:00 AM con Mary Tere, tu lugar está apartado"');
      expect(html).toContain('href="/clase/c1"');
      expect(html).toContain('>Verlo<');
      expect(html).not.toMatch(/3 lugares|Llena|Reservar/);
    }
  });
  it('computadora: «Tu lugar apartado · 6:12» en un solo renglón a 1024 y 1280 (R31; `a-mas.css:9-10`, fila con 6 px)', () => {
    const html = lista(cls({}));
    // El renglón de la clase mide 34 rem a 1024 y 1280 (546 y 554 px): con 37 rem bajaba el tiempo a otro renglón. Con la
    // letra al 150 % no llega a 33 rem y el tiempo baja, sin encimarse con «Verlo».
    expect(html).toContain('lg:@min-[33rem]:flex-row');
    expect(html).toContain('lg:@min-[33rem]:gap-1.5');
    expect(html).toMatch(/class="hidden [^"]*lg:@min-\[33rem\]:inline"[^>]*>·</);
    expect(html).not.toContain('37rem');
  });
  it('elegida en Elegir lugar dice «Elegida»', () => expect(lista(cls({}), { selectedId: 'c1' })).toContain('>Elegida<'));
  it('sin que el servidor lo diga, o en una clase cerrada, como siempre', () => {
    expect(lista(cls({ pagando: undefined }))).not.toContain('partado');
    expect(lista(cls({ state: 'cerrada', label: 'Reservas cerradas' }))).not.toContain('partado');
  });
});

describe('Elegir lugar de su clase', () => {
  const montado = (clase = CLASE) => montar(() => useLugarApartado(clase, MIO));
  const de = (c: ReturnType<typeof montado>) => c.arbol as ReturnType<typeof useLugarApartado>;
  const html = (l: Partial<ReturnType<typeof useLugarApartado>>, columna = false) =>
    renderToStaticMarkup(<LugarApartadoCuerpo clase={CLASE} l={{ seats, mio: MIO, chosen: 'r3', choose: () => {}, otro: null, ocupado: false, falla: null, tomado: false, seguir: () => {}, ...l } as ReturnType<typeof useLugarApartado>} escribirUrl={null} columna={columna} />);
  const vuelta = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };

  it('el suyo «Tuyo», «Apartaste el reformer 3» y «Seguir con mi compra», que solo va a su compra', async () => {
    const h = html({});
    expect(h).toContain('Reformer 3, el tuyo');
    expect(h).toMatch(/Apartaste el <b[^>]*>reformer 3<\/b>/);
    expect(h).toContain('Seguir con mi compra');
    const c = montado();
    de(c).seguir();
    await vuelta();
    expect(m.irACompra).toHaveBeenCalledWith('v1');
    expect(m.empezar).not.toHaveBeenCalled();
  });

  it('marca otro: «Nuevo», el suyo sigue «Tuyo», «Cambias al reformer 4» y «Seguir con el lugar 4»', () => {
    const h = html({ chosen: 'r4', otro: 4 });
    expect(h).toContain('>Nuevo<');
    expect(h).toContain('>Tuyo<');
    expect(h).not.toContain('El de ahora');
    expect(h).toMatch(/Cambias al <b[^>]*>reformer 4<\/b>/);
    expect(h).toContain('Seguir con el lugar 4');
  });

  it('cambiar pide la compra con el mismo paquete y clase, lo que vio y el reformer nuevo; el doble toque, una sola', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: true, saleId: 'v2', abierta: true } });
    const c = montado();
    de(c).choose('r4');
    await vuelta();
    de(c).seguir();
    de(c).seguir();
    await vuelta();
    expect(m.empezar).toHaveBeenCalledTimes(1);
    expect(m.empezar.mock.calls[0][0]).toMatchObject({ typeId: 't12', classId: 'c1', reformerId: 'r4', vio: { priceCents: 210000, classes: 12, validityDays: 30, startsAt: '2026-11-30T15:00:00.000Z' } });
    expect(m.irACompra).toHaveBeenCalledWith('v2');
    expect(de(c).ocupado).toBe(true);
  });

  it('sin internet: el error junto al botón y el mismo pedido al intentar otra vez', async () => {
    m.empezar.mockRejectedValue(new Error('red'));
    const c = montado();
    de(c).choose('r4');
    await vuelta();
    de(c).seguir();
    await vuelta();
    expect(de(c)).toMatchObject({ falla: { tipo: 'red' }, ocupado: false });
    de(c).seguir();
    await vuelta();
    expect(m.empezar.mock.calls[1][0].ventaId).toBe(m.empezar.mock.calls[0][0].ventaId);
    expect(html({ falla: { tipo: 'red' }, chosen: 'r4', otro: 4 })).toContain('Parece que no hay internet.');
  });

  it('el precio cambió: a Elige tu paquete con ese paquete marcado, nunca directo a cobrar', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'paquete_cambio', nuevo: { typeId: 't12' } } });
    const c = montado();
    de(c).choose('r4');
    await vuelta();
    de(c).seguir();
    await vuelta();
    expect(m.push).toHaveBeenCalledWith('/comprar?clase=c1&lugar=r4&paquete=t12');
    expect(m.irACompra).not.toHaveBeenCalled();
  });

  it('su paquete ya no se vende: se dice bajo el botón, su compra de antes sigue y se relee la clase (R36)', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'no_se_vende' } });
    const c = montado();
    de(c).choose('r4');
    await vuelta();
    de(c).seguir();
    await vuelta();
    expect(de(c)).toMatchObject({ falla: { tipo: 'otro', mensaje: 'Este paquete ya no está a la venta. Elige otro.' }, ocupado: false });
    expect(m.push).not.toHaveBeenCalled();
    expect(m.refresh).toHaveBeenCalled();
    expect(html({ falla: de(c).falla, chosen: 'r4', otro: 4 })).toContain('Este paquete ya no está a la venta. Elige otro.');
  });

  it('le ganaron el lugar nuevo: el aviso de siempre, el suyo marcado otra vez y se relee la clase', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'lugar_tomado' } });
    const c = montado();
    de(c).choose('r4');
    await vuelta();
    de(c).seguir();
    await vuelta();
    expect(de(c)).toMatchObject({ tomado: true, chosen: 'r3', ocupado: false });
    expect(m.refresh).toHaveBeenCalled();
    expect(html({ tomado: true })).toContain('Alguien tomó ese lugar. Elige otro.');
  });
});

describe('El tiempo que se acaba', () => {
  const vigila = (inicial: MiLugarEnPago | null, alAcabar = vi.fn()) => {
    let p = inicial;
    const c = montar(() => useApartadoAcabo(p, AHORA, alAcabar));
    return { alAcabar, pon: (x: MiLugarEnPago | null) => void (p = x), quitar: () => c.quitar() };
  };
  const vista = (v: Record<string, unknown>, hasta: string | null = null) => ({ ok: true, data: { vista: { lugarHasta: null, porQuePerdio: null, ...v }, lugar: hasta && { reformerNumber: 3, hasta: new Date(hasta) } } });

  it('antes del cero no pregunta; en cero lo dice solo si el servidor confirma que se perdió por tiempo, una vez', async () => {
    m.revisar.mockResolvedValue(vista({ porQuePerdio: 'tiempo' }));
    const v = vigila({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(3000);
    expect(m.revisar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4000);
    expect(m.revisar).toHaveBeenCalledWith('v1', false);
    expect(v.alAcabar).toHaveBeenCalledTimes(1);
    expect(v.alAcabar).toHaveBeenCalledWith('v1');
    expect(m.refresh).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(v.alAcabar).toHaveBeenCalledTimes(1);
    v.quitar();
  });

  it('en cero y todavía apartado (la espera del servidor): no dice nada y vuelve a preguntar a los 10 s', async () => {
    m.revisar.mockResolvedValueOnce(vista({ lugarHasta: new Date(en(5)), revisandoLugar: true }, en(5))).mockResolvedValue(vista({ porQuePerdio: 'tiempo' }));
    const v = vigila({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(7000);
    expect(v.alAcabar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(m.revisar).toHaveBeenCalledTimes(2);
    expect(v.alAcabar).toHaveBeenCalledTimes(1);
    v.quitar();
  });

  // `lugarHasta` de la vista solo va en «por pagar» y «no pasó»: en los demás estados es nulo aunque siga apartado.
  it.each(['confirmando', 'sin_abrir', 'muchos_intentos'])('en cero y «%s», con su lugar todavía apartado: sigue preguntando hasta que se resuelve', async (estado) => {
    m.revisar.mockResolvedValue(vista({ estado }, en(5)));
    const v = vigila({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(7000);
    // La página se relee y trae el mismo lugar.
    v.pon({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(m.revisar).toHaveBeenCalledTimes(4);
    expect(v.alAcabar).not.toHaveBeenCalled();
    m.revisar.mockResolvedValue(vista({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'tiempo' }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(v.alAcabar).toHaveBeenCalledTimes(1);
    v.quitar();
  });
  it('el reloj del aparato va adelantado (misma hora y todavía no la revisa): vuelve a preguntar, sin releer', async () => {
    m.revisar.mockResolvedValue(vista({ lugarHasta: new Date(en(5)), revisandoLugar: false }, en(5)));
    const v = vigila({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(17_000);
    expect(m.revisar).toHaveBeenCalledTimes(2);
    expect(m.refresh).not.toHaveBeenCalled();
    v.quitar();
  });
  it('con una hora posterior (lo pasó a otro reformer en otro lado): se relee la página y ya no pregunta', async () => {
    m.revisar.mockResolvedValue(vista({ lugarHasta: new Date(en(300)), revisandoLugar: false }, en(300)));
    const v = vigila({ ...MIO, hasta: en(5) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.revisar).toHaveBeenCalledTimes(1);
    expect(m.refresh).toHaveBeenCalledTimes(1);
    expect(v.alAcabar).not.toHaveBeenCalled();
    v.quitar();
  });
  it('gastadas sus vueltas, al volver la señal o a la vista pregunta otra vez, y la cuenta empieza de cero', async () => {
    m.revisar.mockRejectedValue(new Error('red'));
    const v = vigila({ ...MIO, hasta: en(1) });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(m.revisar).toHaveBeenCalledTimes(20);
    oyentes.get('online')!();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(m.revisar).toHaveBeenCalledTimes(40);
    m.revisar.mockResolvedValue(vista({ porQuePerdio: 'tiempo' }));
    vi.stubGlobal('document', { visibilityState: 'hidden' });
    oyentes.get('visibilitychange')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.revisar).toHaveBeenCalledTimes(40);
    vi.stubGlobal('document', { visibilityState: 'visible', removeEventListener: vi.fn() });
    oyentes.get('visibilitychange')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(v.alAcabar).toHaveBeenCalledTimes(1);
    v.quitar();
  });
  describe('si la consulta se cuelga (Next forma las demás acciones detrás de ella)', () => {
    const nunca = () => new Promise(() => {});
    const recarga = () => (window as unknown as { location: { reload: ReturnType<typeof vi.fn> } }).location.reload;
    it('a los 25 s recarga la página, una sola vez, y ya no pregunta', async () => {
      m.revisar.mockImplementation(nunca);
      const v = vigila({ ...MIO, hasta: en(1) });
      await vi.advanceTimersByTimeAsync(25_000);
      expect(recarga()).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      oyentes.get('online')?.();
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      expect(m.revisar).toHaveBeenCalledTimes(1);
      expect(v.alAcabar).not.toHaveBeenCalled();
      v.quitar();
      // Recargada y otra vez colgada: no se recarga seguido.
      const w = vigila({ ...MIO, hasta: en(1) });
      vi.setSystemTime(Date.parse(AHORA) + 60_000);
      await vi.advanceTimersByTimeAsync(40_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      w.quitar();
    });
    it('con un «Reservar» en vuelo no recarga encima de él; si tampoco contesta en 60 s, ya sí (F1)', async () => {
      m.revisar.mockImplementation(nunca);
      const v = vigila({ ...MIO, hasta: en(1) });
      void enVueloDe(nunca());
      await vi.advanceTimersByTimeAsync(55_000);
      expect(recarga()).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      v.quitar();
    });
    it('sin señal no recarga: sigue preguntando y, al volver, si se cuelga otra vez, recarga', async () => {
      m.revisar.mockImplementation(nunca);
      vi.stubGlobal('navigator', { onLine: false });
      const v = vigila({ ...MIO, hasta: en(1) });
      await vi.advanceTimersByTimeAsync(30_000);
      expect(recarga()).not.toHaveBeenCalled();
      vi.stubGlobal('navigator', { onLine: true });
      oyentes.get('online')!();
      expect(m.revisar).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(25_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      v.quitar();
    });
    it('con su compra empezando (la consulta espera detrás de ella), no la corta', async () => {
      m.revisar.mockImplementation(nunca);
      let contesta!: (x: unknown) => void;
      const compra = conTopeDeAccion(new Promise((r) => (contesta = r)), vi.fn());
      const v = vigila({ ...MIO, hasta: en(1) });
      await vi.advanceTimersByTimeAsync(30_000);
      expect(recarga()).not.toHaveBeenCalled();
      contesta(null);
      await compra;
      await vi.advanceTimersByTimeAsync(36_000);
      expect(recarga()).toHaveBeenCalledTimes(1);
      v.quitar();
    });
    it('ya en otra página, no la recarga', async () => {
      m.revisar.mockImplementation(nunca);
      const v = vigila({ ...MIO, hasta: en(1) });
      await vi.advanceTimersByTimeAsync(3_000);
      v.quitar();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(recarga()).not.toHaveBeenCalled();
    });
  });
  it('dos avisos seguidos (señal y vista) no preguntan dos veces a la vez', async () => {
    let contesta!: (x: unknown) => void;
    m.revisar.mockImplementation(() => new Promise((r) => (contesta = r)));
    const v = vigila({ ...MIO, hasta: en(1) });
    await vi.advanceTimersByTimeAsync(3000);
    oyentes.get('online')!();
    oyentes.get('visibilitychange')!();
    expect(m.revisar).toHaveBeenCalledTimes(1);
    contesta(vista({ estado: 'confirmando' }, en(1)));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(m.revisar).toHaveBeenCalledTimes(2);
    v.quitar();
  });

  it('si ya no está apartado por otra cosa (pagó, lo soltó): solo se relee la página', async () => {
    m.revisar.mockResolvedValue(vista({}));
    const v = vigila({ ...MIO, hasta: en(1) });
    await vi.advanceTimersByTimeAsync(3000);
    expect(v.alAcabar).not.toHaveBeenCalled();
    expect(m.refresh).toHaveBeenCalled();
    v.quitar();
  });

  it('sin respuesta no supone nada: pregunta otra vez, con tope', async () => {
    m.revisar.mockRejectedValue(new Error('red'));
    const v = vigila({ ...MIO, hasta: en(1) });
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(v.alAcabar).not.toHaveBeenCalled();
    expect(m.revisar.mock.calls.length).toBeGreaterThan(3);
    expect(m.revisar.mock.calls.length).toBeLessThanOrEqual(20);
    v.quitar();
  });
});

describe('En computadora, lo que se ve con «Se acabó el tiempo»', () => {
  it('el aviso del horario va marcado, y con él se apagan «Hoy» y las caritas del renglón del título (`n-a-hor-1280-acabo`)', () => {
    expect(renderToStaticMarkup(<ApartadoAcabo pagando={MIO} ahora={AHORA} />)).toMatch(/^<div data-aviso-acabo="" class="contents"><div role="status"/);
    const css = readFileSync('src/app/alumna/alumna.css', 'utf8').replace(/\s+/g, ' ');
    // Solo en computadora y con el título en un renglón; la fecha, «Horario», la vista y la campana se quedan.
    expect(css).toContain(
      "@media (width >= 64rem) { :root:has([data-aviso-acabo] [data-aviso]:not([data-saliendo])) [data-titulo-horario]:not([data-dos-renglones]) :is([data-caritas], [data-apaga-con-aviso~='hoy-tira']) { opacity: 0; visibility: hidden; } }",
    );
  });
  it('la ventana de su clase: la ✕ de 36 a 14 de arriba y de la derecha, y el reloj a 36 de arriba (`n-a-apa-1280-acabo`)', () => {
    // La ventana lleva 32 arriba y 36 a los lados (`ofertaFin`): la ✕ sube 18 y sale 22 del renglón, que ya no deja aire.
    expect(ACABO_VENTANA.split(' ')).toEqual(['lg:[&_[data-cerrar]]:-top-[18px]', 'lg:[&_[data-cerrar]]:-right-[22px]', 'lg:[&_[data-cerrar]]:size-9']);
    expect(ACABO_CABEZA).toBe('lg:pt-0');
  });
});

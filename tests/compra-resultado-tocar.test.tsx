import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos, useId: () => 'e' }));
const m = vi.hoisted(() => ({ refresh: vi.fn(), reservar: vi.fn(), tomar: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock('@/app/alumna/_acciones/compra-resultado', () => ({ reservarDeCompraAccion: m.reservar, tomarLugarDeCompraAccion: m.tomar }));

vi.mock('@/app/alumna/_acciones/avisos', () => ({ pushKeyAction: vi.fn(), removeDeviceAction: vi.fn(), saveDeviceAction: vi.fn() }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => true }));
vi.mock('@/components/alumna/reservar/pon-luma', () => ({ useInstallDevice: () => null, PonLumaSheet: () => null }));
vi.mock('@/components/alumna/reservar/te-recordamos', () => ({ TeRecordamos: () => null }));

import { AccionClase } from '@/components/alumna/compra/resultado-clase';
import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import { SIN_CLASE_AL_TOMAR } from '@/lib/alumna/espera-textos';
import type { Hecha } from '@/lib/alumna/hecha';
import type { VistaCompra } from '@/lib/compra/estado';
import type { ClaseDelResultado } from '@/lib/compra/resultado';
import { ACEPTA_LOS_TEXTOS, COMPLETA_TUS_DATOS, SESSION_CLOSED } from '@/lib/messages';
import { buscar, montar } from './helpers/ganchos';

/* Lo que hace el botón de su clase al tocarlo (T4b): la espera, la sesión cerrada, «Atrás» y a dónde va el foco. */

const CLASE: ClaseDelResultado = { id: 'c1', date: '2026-11-30', time: '10:00', dia: 'Hoy, lunes 30', duracion: 50, coach: null, cambio: null };
const cuerpo = {};
const doc = { body: cuerpo, activeElement: cuerpo as unknown };
const escuchas = new Map<string, (e: unknown) => void>();
const ventana = {
  location: { assign: vi.fn(), reload: vi.fn() },
  addEventListener: (n: string, f: (e: unknown) => void) => void escuchas.set(n, f),
  removeEventListener: (n: string) => void escuchas.delete(n),
};
beforeEach(() => {
  vi.clearAllMocks();
  escuchas.clear();
  doc.activeElement = cuerpo;
  vi.stubGlobal('window', ventana);
  vi.stubGlobal('document', doc);
});
afterEach(() => vi.unstubAllGlobals());

const vuelta = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
type Props = { despues: VistaCompra['claseDespues']; clase: ClaseDelResultado | null; ofertaId: string | null };
/** La pieza montada, con sus props de ahora; `foco` cuenta las veces que el foco pasó a «Elegir otra clase». */
function pieza(inicial: Props) {
  let props = inicial;
  const foco = vi.fn();
  const c = montar(() => {
    const arbol = AccionClase(props);
    const liga = buscar(arbol, (e) => 'data-liga-resultado' in e.props);
    if (liga) (liga.props.ref as { current: unknown }).current = { focus: foco };
    return arbol;
  });
  const boton = () => buscar(c.arbol, (e) => 'data-boton-resultado' in e.props);
  return {
    foco,
    boton,
    tocar: async () => {
      (boton()!.props.onClick as () => void)();
      await vuelta();
    },
    aviso: () => buscar(c.arbol, (e) => e.props.al === 'centro')?.props.children ?? null,
    /** Lo que el servidor contesta al releer: props nuevas para la siguiente vez que se pinte. */
    pon: (p: Partial<Props>) => void (props = { ...props, ...p }),
    quitar: () => c.quitar(),
  };
}
const reservar = () => pieza({ despues: 'reservar', clase: CLASE, ofertaId: null });
const tomar = () => pieza({ despues: 'tomar_mi_lugar', clase: CLASE, ofertaId: 'o1' });

describe('Tocar el botón de su clase', () => {
  it('ocupado mientras espera y hasta que la página cambia: sale con carga completa, sin el router', async () => {
    let contesta!: (r: unknown) => void;
    m.reservar.mockReturnValue(new Promise((ok) => (contesta = ok)));
    const p = reservar();
    await p.tocar();
    expect(m.reservar).toHaveBeenCalledWith({ classId: 'c1' });
    expect(p.boton()!.props.loading).toBe(true);
    contesta({ ok: true, data: { kind: 'hecha', classId: 'c1', reformerNumber: 3 } });
    await vuelta();
    expect(ventana.location.assign).toHaveBeenCalledWith('/clase/c1/hecha');
    expect(p.boton()!.props.loading).toBe(true);
    expect(m.refresh).not.toHaveBeenCalled();
    p.quitar();
  });

  it('sesión cerrada: recarga la página entera, no el router, y sigue ocupado', async () => {
    for (const [abre, accion] of [[reservar, m.reservar], [tomar, m.tomar]] as const) {
      ventana.location.reload.mockClear();
      accion.mockResolvedValue({ ok: false, message: SESSION_CLOSED });
      const p = abre();
      await p.tocar();
      expect(ventana.location.reload).toHaveBeenCalledTimes(1);
      expect(m.refresh).not.toHaveBeenCalled();
      expect(p.boton()!.props.loading).toBe(true);
      p.quitar();
    }
  });

  it('otro error: el botón sigue, con su frase, y se relee', async () => {
    m.reservar.mockResolvedValue({ ok: false, message: 'Las reservas ya cerraron.' });
    const p = reservar();
    await p.tocar();
    expect(p.boton()!.props.loading).toBe(false);
    expect(p.aviso()).toBe('Las reservas ya cerraron.');
    expect(m.refresh).toHaveBeenCalledTimes(1);
    expect(p.foco).not.toHaveBeenCalled();
    p.quitar();
  });

  it('«Tomar mi lugar» tarde: «Se acabó el tiempo.», sin botón, se relee y el foco va a «Elegir otra clase»', async () => {
    m.tomar.mockResolvedValue({ ok: true, data: { kind: 'tiempo' } });
    const p = tomar();
    await p.tocar();
    expect(p.aviso()).toBe('Se acabó el tiempo.');
    expect(p.boton()).toBeNull();
    expect(m.refresh).toHaveBeenCalledTimes(1);
    expect(p.foco).toHaveBeenCalledTimes(1);
    p.quitar();
  });

  it('se acabó el tiempo, pero al releer su clase tiene lugar: el botón de reservar, sin el aviso que lo contradice', async () => {
    const p = tomar();
    m.tomar.mockImplementation(async () => {
      p.pon({ despues: 'reservar', ofertaId: null });
      return { ok: true, data: { kind: 'tiempo' } };
    });
    await p.tocar();
    expect(p.aviso()).toBeNull();
    expect(String(p.boton()!.props.children).replace(/\u00a0/g, ' ')).toBe('Reservar la de las 10:00 AM');
    p.quitar();
  });

  it('«Tomar mi lugar» falló y al releer el botón es otro: sin el error del que ya no está; si no queda botón, el error dice por qué', async () => {
    const MSG = 'Ya no estás en esa lista.';
    for (const [despues, aviso] of [['reservar', null], ['elegir_otra', MSG]] as const) {
      const p = tomar();
      m.tomar.mockImplementation(async () => {
        p.pon({ despues, ofertaId: null });
        return { ok: false, message: MSG };
      });
      await p.tocar();
      expect(p.aviso(), despues).toBe(aviso);
      if (despues === 'reservar') expect(p.boton()!.props).toMatchObject({ failed: false, 'aria-describedby': undefined });
      else expect(p.boton()).toBeNull();
      p.quitar();
    }
  });

  it('ya no tenía clase disponible: el aviso se queda y el botón no vuelve, aunque su clase tenga lugar (volvería a fallar)', async () => {
    const p = tomar();
    m.tomar.mockImplementation(async () => {
      p.pon({ despues: 'reservar', ofertaId: null });
      return { ok: true, data: { kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR } };
    });
    await p.tocar();
    expect(p.aviso()).toBe(SIN_CLASE_AL_TOMAR);
    expect(p.boton()).toBeNull();
    expect(p.foco).toHaveBeenCalledTimes(1);
    p.quitar();
  });

  it('le faltan sus datos o aceptar los textos: también recarga la página entera', async () => {
    for (const message of [COMPLETA_TUS_DATOS, ACEPTA_LOS_TEXTOS]) {
      ventana.location.reload.mockClear();
      m.reservar.mockResolvedValue({ ok: false, message });
      const p = reservar();
      await p.tocar();
      expect(ventana.location.reload, message).toHaveBeenCalledTimes(1);
      expect(m.refresh).not.toHaveBeenCalled();
      p.quitar();
    }
  });

  it('el servidor quita el botón al releer (ya no hay lugar): el foco también pasa a la liga', async () => {
    const p = reservar();
    m.reservar.mockImplementation(async () => {
      p.pon({ despues: 'elegir_otra' });
      return { ok: false, message: 'Las reservas ya cerraron.' };
    });
    await p.tocar();
    expect(p.boton()).toBeNull();
    expect(p.foco).toHaveBeenCalledTimes(1);
    p.quitar();
  });

  it('si el foco ya está en otro lado, no se lo quita; y al abrir sin botón, tampoco lo mueve', async () => {
    m.tomar.mockResolvedValue({ ok: true, data: { kind: 'tiempo' } });
    const p = tomar();
    doc.activeElement = {};
    await p.tocar();
    expect(p.foco).not.toHaveBeenCalled();
    p.quitar();
    doc.activeElement = cuerpo;
    const q = pieza({ despues: 'elegir_otra', clase: CLASE, ofertaId: null });
    expect(q.foco).not.toHaveBeenCalled();
    q.quitar();
  });

  it('«Atrás» trae la página guardada (bfcache): se carga de nuevo; una carga normal, no', () => {
    const p = reservar();
    escuchas.get('pageshow')!({ persisted: false });
    expect(ventana.location.reload).not.toHaveBeenCalled();
    escuchas.get('pageshow')!({ persisted: true });
    expect(ventana.location.reload).toHaveBeenCalledTimes(1);
    p.quitar();
    expect(escuchas.has('pageshow')).toBe(false);
  });
});

describe('«Atrás» hacia la Reserva hecha', () => {
  const hecha = { classId: 'c1', date: '2026-11-30', first: false, frase: '' } as unknown as Hecha;
  const abre = (recibo?: { renglon: string; frase: string }) => montar(() => ReservaHecha({ hecha, name: 'Ana', icono: '/i.png', recibo }));
  it('en la compra (con su recibo) se carga de nuevo: la ventana ya se había cerrado y quedaría el horario suelto', () => {
    const p = abre({ renglon: 'r', frase: 'f' });
    escuchas.get('pageshow')!({ persisted: true });
    expect(ventana.location.reload).toHaveBeenCalledTimes(1);
    p.quitar();
  });
  it('en `/clase/<id>/hecha`, como siempre', () => {
    const p = abre();
    expect(escuchas.has('pageshow')).toBe(false);
    p.quitar();
  });
});

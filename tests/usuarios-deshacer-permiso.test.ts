import { beforeEach, describe, expect, it, vi } from 'vitest';

type Opts = { id: string; action: { onClick: () => void } };
const { success, error, dismiss } = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success, error, dismiss }) }));

import { alVerPuesto, avisarConDeshacer, cerrarDeshacer, enFila, vueltaDe, YA_CAMBIO_SU_PUESTO } from '@/app/panel/usuarios/[id]/fila-de-cuenta';

const bien = { ok: true as const, data: undefined };
const avisos = () => success.mock.calls.filter((c) => c[1]).map((c) => c[1] as Opts);
const turno = () => new Promise((r) => setTimeout(r, 0));
let n = 0;
let cuenta = '';

beforeEach(() => {
  vi.clearAllMocks();
  cuenta = `u${++n}`;
});

describe('el «Deshacer» de un permiso y el puesto', () => {
  it('sin cambio de puesto, deshace como siempre', async () => {
    const deshacer = vi.fn(async () => bien);
    avisarConDeshacer(cuenta, 'Listo. Dani ya no puede ver a las alumnas.', deshacer);
    avisos()[0].action.onClick();
    await turno();
    expect(deshacer).toHaveBeenCalledOnce();
    expect(error).not.toHaveBeenCalled();
  });

  it('al cambiar de puesto se quita el aviso y, si se alcanzó a tocar, ya no hace nada', async () => {
    const deshacer = vi.fn(async () => bien);
    avisarConDeshacer(cuenta, 'Listo. Dani ya no puede ver a las alumnas.', deshacer);
    const vivo = avisos()[0];
    cerrarDeshacer(cuenta);
    expect(dismiss).toHaveBeenCalledWith(vivo.id);
    vivo.action.onClick(); // sonner lo deja en pantalla mientras se va
    await turno();
    expect(deshacer).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(YA_CAMBIO_SU_PUESTO);
  });

  it('el de otra cuenta se queda', async () => {
    const deshacer = vi.fn(async () => bien);
    avisarConDeshacer(cuenta, 'Listo.', deshacer);
    cerrarDeshacer('otra');
    expect(dismiss).not.toHaveBeenCalled();
    avisos()[0].action.onClick();
    await turno();
    expect(deshacer).toHaveBeenCalledOnce();
  });

  it('lo que estaba formado cuando le cambiaron el puesto no se guarda', async () => {
    let soltar = () => {};
    const orden: string[] = [];
    const puesto = enFila(cuenta, async () => {
      await new Promise<void>((r) => (soltar = r));
      cerrarDeshacer(cuenta); // como «Su puesto»: al quedar guardado, antes de que siga la fila
      orden.push('puesto');
      return bien;
    });
    const permiso = vi.fn(async () => bien);
    const tarde = enFila(cuenta, permiso);
    await turno();
    soltar();
    await puesto;
    expect(await tarde).toEqual({ ok: false, message: YA_CAMBIO_SU_PUESTO });
    expect(permiso).not.toHaveBeenCalled();
    // Lo que se pide después sí corre.
    expect(await enFila(cuenta, permiso)).toEqual(bien);
    expect(orden).toEqual(['puesto']);
  });

  it('«Su puesto» formado detrás de «Regresar a lo de su puesto»: corre igual, aunque ese cierre los «Deshacer»', async () => {
    let soltar = () => {};
    const regreso = enFila(cuenta, async () => {
      await new Promise<void>((r) => (soltar = r));
      cerrarDeshacer(cuenta); // como «Regresar a lo de su puesto»
      return bien;
    });
    const puesto = vi.fn(async () => bien);
    const permiso = vi.fn(async () => bien);
    const deSuPuesto = enFila(cuenta, puesto, null);
    const deUnPermiso = enFila(cuenta, permiso);
    await turno();
    soltar();
    expect(await regreso).toEqual(bien);
    expect(await deSuPuesto).toEqual(bien);
    expect(puesto).toHaveBeenCalledOnce();
    expect(await deUnPermiso).toEqual({ ok: false, message: YA_CAMBIO_SU_PUESTO }); // un permiso, como siempre
    expect(permiso).not.toHaveBeenCalled();
  });

  it('si uno falla, los demás siguen', async () => {
    await expect(enFila(cuenta, () => Promise.reject(new Error('x')))).rejects.toThrow();
    expect(await enFila(cuenta, async () => bien)).toEqual(bien);
  });

  it('la cuenta llega con otro puesto (otra pestaña u otra persona): también se cierra; con el mismo, no', () => {
    const antes = vueltaDe(cuenta);
    alVerPuesto(cuenta, 'recepcion');
    alVerPuesto(cuenta, 'recepcion');
    expect(vueltaDe(cuenta)).toBe(antes);
    alVerPuesto(cuenta, 'coach');
    expect(vueltaDe(cuenta)).toBe(antes + 1);
    alVerPuesto(cuenta, null);
    expect(vueltaDe(cuenta)).toBe(antes + 2);
  });
});

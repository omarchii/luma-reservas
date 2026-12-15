import { afterEach, describe, expect, it, vi } from 'vitest';
import { contarConsulta, medir, registrarPool } from '@/lib/tiempos';

const encendido = { LUMA_TIEMPOS: '1', NODE_ENV: 'development' };

afterEach(() => {
  vi.restoreAllMocks();
  registrarPool(undefined);
});

describe('tiempos', () => {
  it('cuenta las consultas del contexto y escribe una sola línea con las llaves acordadas', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    registrarPool({ totalCount: 4, idleCount: 1, waitingCount: 2 });
    const r = await medir('reservarPorAlumnaAction', async () => {
      contarConsulta();
      contarConsulta();
      return 7;
    }, encendido);
    expect(r).toBe(7);
    expect(info).toHaveBeenCalledTimes(1);
    const linea = JSON.parse(info.mock.calls[0][0] as string);
    expect(Object.keys(linea).sort()).toEqual(['consultas', 'id', 'ms', 'ok', 'pool', 'que', 't']);
    expect(linea).toMatchObject({ t: 'tiempos', que: 'reservarPorAlumnaAction', consultas: 2, ok: true, pool: { total: 4, libres: 1, esperando: 2 } });
  });

  it('sin pool (PGlite) va null, y una falla se anota con ok false y se vuelve a lanzar', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    await expect(medir('x', async () => { throw new Error('no'); }, encendido)).rejects.toThrow('no');
    const linea = JSON.parse(info.mock.calls[0][0] as string);
    expect(linea).toMatchObject({ pool: null, ok: false, consultas: 0 });
  });

  it('las partes de dentro cuentan lo suyo, comparten id y suman al padre', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    await medir('padre', async () => {
      contarConsulta();
      await medir('hija', async () => contarConsulta(), encendido);
    }, encendido);
    const [hija, padre] = info.mock.calls.map((c) => JSON.parse(c[0] as string));
    expect(hija).toMatchObject({ que: 'hija', consultas: 1 });
    expect(padre).toMatchObject({ que: 'padre', consultas: 2 });
    expect(hija.id).toBe(padre.id);
  });

  it('apagado (pruebas, o desarrollo sin la variable) solo corre la función', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    expect(await medir('a', async () => 1, { NODE_ENV: 'test', LUMA_TIEMPOS: '1' })).toBe(1);
    expect(await medir('a', async () => 2, { NODE_ENV: 'development' })).toBe(2);
    expect(info).not.toHaveBeenCalled();
  });
});

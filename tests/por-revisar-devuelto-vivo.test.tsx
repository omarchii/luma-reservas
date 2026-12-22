import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/panel/por-revisar/actions', () => ({ anotarDevueltoAccion: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

import { HojaYaSeDevolvio } from '@/app/panel/por-revisar/hoja-ya-se-devolvio';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { buscar, montar } from './helpers/ganchos';

/* «Sí, anotarlo» con el tiempo corriendo: una sola pregunta por toque, sin salida mientras Conekta no contesta. */

const cosa: CosaDeLaVista = {
  id: 'c1', que: null, alumna: { id: 'al-1', nombre: 'Mariana Ortiz' }, montoCents: 210_000, cuando: 'Ayer, 7:42 PM', estado: null, ventaId: 'v1', conRecibo: false, pagoPorAnotar: 'p1',
};
const pausa = () => new Promise((r) => setTimeout(r, 0));

function abre() {
  const contestas: ((r: ActionResult<DevueltoFuera>) => void)[] = [];
  const accion = vi.fn(() => new Promise<ActionResult<DevueltoFuera>>((r) => contestas.push(r)));
  const alCerrar = vi.fn();
  const alQuitar = vi.fn();
  const m = montar(() => HojaYaSeDevolvio({ abierta: true, cosa, vez: 1, accion, alCerrar, alQuitar }));
  const boton = (texto: string) => buscar(m.arbol, (e) => e.props.children === texto && ('onClick' in e.props || 'loading' in e.props));
  const toca = (texto: string) => (boton(texto)!.props.onClick as () => void)();
  const afuera = () => (m.arbol as { props: { onOpenChange: (o: boolean) => void } }).props.onOpenChange(false);
  return { accion, alCerrar, alQuitar, boton, toca, afuera, contesta: (r: ActionResult<DevueltoFuera>) => contestas.shift()!(r) };
}

describe('«Sí, anotarlo»', () => {
  it('dos toques seguidos, una sola pregunta; mientras tanto no hay cómo salir', async () => {
    const h = abre();
    h.toca('Sí, anotarlo');
    h.toca('Sí, anotarlo');
    await pausa();
    expect(h.accion).toHaveBeenCalledExactlyOnceWith({ id: 'c1' });
    expect(h.boton('Preguntando a Conekta…')?.props.loading).toBe(true);
    expect(h.boton('Sí, anotarlo')).toBeNull();
    expect(h.boton('No, todavía no')).toBeNull();
    h.afuera();
    expect(h.alCerrar).not.toHaveBeenCalled();
  });

  it('con error vuelven los dos botones y se puede preguntar otra vez', async () => {
    const h = abre();
    h.toca('Sí, anotarlo');
    await pausa();
    h.contesta({ ok: true, data: { tipo: 'sin_respuesta' } });
    await pausa();
    expect(h.boton('No, todavía no')).not.toBeNull();
    h.toca('Sí, anotarlo');
    await pausa();
    expect(h.accion).toHaveBeenCalledTimes(2);
    h.contesta({ ok: true, data: { tipo: 'anotado', anotadoCents: 210_000, devueltoCents: 210_000, faltaCents: 0, folios: ['D-0007'] } });
    await pausa();
    expect(h.alQuitar).toHaveBeenCalledExactlyOnceWith('pago');
    expect(h.alCerrar).toHaveBeenCalledTimes(1);
    // Mientras baja no vuelve a ofrecer «Sí, anotarlo».
    expect(h.boton('Sí, anotarlo')).toBeNull();
  });

  it('otra persona ya la revisó: solo «Entendido», que la cierra', async () => {
    const h = abre();
    h.toca('Sí, anotarlo');
    await pausa();
    h.contesta({ ok: false, message: 'Paulina ya lo revisó.', code: 'conflict' });
    await pausa();
    expect(h.boton('Sí, anotarlo')).toBeNull();
    expect(h.boton('No, todavía no')).toBeNull();
    h.toca('Entendido');
    expect(h.alCerrar).toHaveBeenCalledTimes(1);
  });
});

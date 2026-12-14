import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextoAjuste } from '@/lib/equipo/textos';

/*
 * Guardar un texto legal (`useGuardarTexto`, bloque 14, parte D) cuando alguien más guardó mientras se cambiaba. Aquí no
 * hay navegador: `useState` y `useRef` van con un pintor mínimo que, como React, junta los cambios de estado y los aplica
 * en orden al volver a pintar (gana el último), y cada pintada da funciones nuevas que ven el estado de esa pintada. Así se
 * ve lo que el navegador no puede (allá lo guardado es igual a lo de antes): que «Guardar mi texto», en una página por
 * paso, deje lo que devolvió el servidor y no lo de la otra persona.
 */

const p = vi.hoisted(() => {
  const celdas = new Map<number, unknown>();
  const cola: (() => void)[] = [];
  let i = 0;
  return {
    celdas,
    cola,
    reiniciar() {
      i = 0;
    },
    useState<T>(inicial: T | (() => T)) {
      const k = i++;
      if (!celdas.has(k)) celdas.set(k, typeof inicial === 'function' ? (inicial as () => T)() : inicial);
      const poner = (v: T | ((antes: T) => T)) =>
        cola.push(() => celdas.set(k, typeof v === 'function' ? (v as (antes: T) => T)(celdas.get(k) as T) : v));
      return [celdas.get(k) as T, poner] as const;
    },
    useRef<T>(inicial: T) {
      const k = i++;
      if (!celdas.has(k)) celdas.set(k, { current: inicial });
      return celdas.get(k) as { current: T };
    },
  };
});

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useState: p.useState, useRef: p.useRef }));
const guardarTextoAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/panel/ajustes/actions', () => ({ guardarTextoAction, cuantasAceptaranAction: async () => ({ ok: true, data: { alumnas: 3 } }) }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
vi.mock('@/components/kit/guardar', () => ({ enfocarElError: vi.fn(), BotonGuardar: () => null, PreguntaAlSalir: () => null }));

const { useGuardarTexto } = await import('@/app/panel/ajustes/textos/[doc]/editor');
// Con otro nombre: aquí el hook corre fuera de un componente, con el pintor de arriba.
const guardarTexto = useGuardarTexto<TextoAjuste>;

const texto = (marca: string, titulo: string): TextoAjuste => ({
  documento: 'terminos',
  titulo: 'Términos y condiciones',
  version: '2026-10-31',
  actualizado: '2026-10-31',
  intro: '',
  secciones: [{ titulo, bloques: [{ tipo: 'parrafo', texto: 'Uno.' }] }],
  marca,
});
const ANTES = texto('m1', 'Reservaciones');
const AJENO = texto('m2', 'Reservas');
const SERVIDOR = texto('m3', 'Mis reservaciones');
const MIO = { intro: '', secciones: [{ titulo: 'Mis reservaciones', bloques: [{ tipo: 'parrafo' as const, texto: 'Uno.' }] }] };
const promesas = () => new Promise((r) => setTimeout(r, 0));

/** Una pintada: aplica lo pendiente y llama al hook. `alGuardar`, como en una página por paso: regresa a la lista con el `limpiar` de esa pintada. */
function pintar() {
  for (const cambio of p.cola.splice(0)) cambio();
  p.reiniciar();
  const g: ReturnType<typeof guardarTexto> = guardarTexto(ANTES, () => g.limpiar());
  return g;
}

describe('useGuardarTexto: alguien guardó mientras se cambiaba', () => {
  beforeEach(() => {
    p.celdas.clear();
    p.cola.splice(0);
    guardarTextoAction.mockReset();
    guardarTextoAction
      .mockResolvedValueOnce({ ok: false, code: 'conflict', message: 'Alguien cambió esto mientras lo veías.', actual: AJENO })
      .mockResolvedValueOnce({ ok: true, data: { texto: SERVIDOR } });
  });

  async function hastaElChoque() {
    let g = pintar();
    g.pedir(MIO);
    g = pintar();
    g.guardar();
    await promesas();
    g = pintar();
    expect(g.choque).toBe(true);
    return g;
  }

  it('«Guardar mi texto» que sale bien, en una página por paso, deja lo que devolvió el servidor', async () => {
    const g = await hastaElChoque();
    g.guardarMio(() => MIO);
    await promesas();
    const despues = pintar();
    expect(guardarTextoAction).toHaveBeenLastCalledWith(expect.objectContaining({ marca: 'm2', tipo: 'correccion' }));
    expect(despues.choque).toBe(false);
    expect(despues.texto.marca).toBe('m3');
    expect(despues.texto).toEqual(SERVIDOR);
  });

  it('cambiar de sección después del choque se queda con lo que guardó la otra persona', async () => {
    const g = await hastaElChoque();
    g.limpiar();
    const despues = pintar();
    expect(despues.choque).toBe(false);
    expect(despues.texto).toEqual(AJENO);
  });

  it('«Ver el que quedó guardado» enseña lo de la otra persona y un cambio de sección después no lo vuelve a poner', async () => {
    let g = await hastaElChoque();
    g.verGuardado();
    g = pintar();
    expect(g.texto).toEqual(AJENO);
    g.limpiar();
    expect(pintar().texto).toEqual(AJENO);
  });
});

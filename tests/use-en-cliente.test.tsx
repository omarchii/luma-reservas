import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useEnCliente } from '@/lib/use-en-cliente';

// Lo que recibe useSyncExternalStore, para mirar los dos valores sin un navegador (Vitest corre en node, sin DOM).
const visto = vi.hoisted(() => ({ args: [] as unknown[] }));
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return {
    ...react,
    useSyncExternalStore: (...args: Parameters<typeof react.useSyncExternalStore>) => {
      visto.args = args;
      return react.useSyncExternalStore(...args);
    },
  };
});

function Muestra() {
  return <i>{String(useEnCliente())}</i>;
}

describe('useEnCliente', () => {
  it('en el servidor (y al hidratar, que usa el mismo valor): false', () => {
    expect(renderToStaticMarkup(<Muestra />)).toBe('<i>false</i>');
  });
  it('en el navegador: true, y no avisa nunca de un cambio', () => {
    renderToStaticMarkup(<Muestra />);
    const [suscribir, delNavegador, delServidor] = visto.args as [(avisar: () => void) => () => void, () => boolean, () => boolean];
    expect(delNavegador()).toBe(true);
    expect(delServidor()).toBe(false);
    const avisar = vi.fn();
    const soltar = suscribir(avisar);
    expect(typeof soltar).toBe('function');
    soltar();
    expect(avisar).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { guardarConTeclas } from '@/app/panel/estudio/teclas-hoja';
import { GUARDAR_ATTR } from '@/components/kit/guardar';

const tecla = (o: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; isComposing: boolean }> = {}) => ({
  key: 's',
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  preventDefault: vi.fn(),
  ...o,
});

/** La hoja con su BotonGuardar (fuera del <form>, pero en `elements` por `form=`); `requestSubmit` lo deja guardando. */
function hoja(boton: Record<string, string> = {}) {
  const attrs = new Map<string, string>([[GUARDAR_ATTR, ''], ...Object.entries(boton)]);
  const b = { hasAttribute: (n: string) => attrs.has(n), getAttribute: (n: string) => attrs.get(n) ?? null };
  const f = {
    elements: [{ hasAttribute: () => false, getAttribute: () => null }, b],
    requestSubmit: vi.fn(() => {
      attrs.set('aria-disabled', 'true');
      attrs.set('aria-busy', 'true');
    }),
  };
  return { f, b };
}

describe('guardarConTeclas', () => {
  it('Ctrl S guarda con el botón y no abre el «Guardar como»; otra vez, ya guardando, no guarda dos veces', () => {
    const { f, b } = hoja();
    const e = tecla();
    guardarConTeclas(e, f);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(f.requestSubmit).toHaveBeenCalledWith(b);
    guardarConTeclas(tecla({ ctrlKey: false, metaKey: true }), f);
    expect(f.requestSubmit).toHaveBeenCalledTimes(1);
  });
  it('con el botón apagado («Cambia algo primero») no guarda, pero sí detiene al navegador', () => {
    const { f } = hoja({ disabled: '' });
    const e = tecla();
    guardarConTeclas(e, f);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(f.requestSubmit).not.toHaveBeenCalled();
  });
  it('otra tecla, o componiendo un acento, no hace nada', () => {
    const { f } = hoja();
    const e = tecla({ key: 'a' });
    guardarConTeclas(e, f);
    guardarConTeclas(tecla({ isComposing: true }), f);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(f.requestSubmit).not.toHaveBeenCalled();
  });
});

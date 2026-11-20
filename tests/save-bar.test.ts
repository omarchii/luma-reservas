import { describe, expect, it } from 'vitest';
import { blocksNavigation, isSaveShortcut } from '@/components/shell/link-guard';
import { pillText } from '@/lib/publish/messages';

const HERE = 'http://localhost:3000/panel/estudio';
const click = (o: Partial<Parameters<typeof blocksNavigation>[0]> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...o });
const link = (href: string, o: { target?: string | null; download?: boolean } = {}) => ({ href, target: o.target ?? null, download: o.download ?? false });

describe('enlaces con cambios sin guardar', () => {
  it('detiene los enlaces a otra pantalla del panel', () => {
    expect(blocksNavigation(click(), link('/panel/equipo'), HERE)).toBe(true);
    expect(blocksNavigation(click(), link('http://localhost:3000/panel'), HERE)).toBe(true);
    expect(blocksNavigation(click(), link('/panel/equipo', { target: '_self' }), HERE)).toBe(true);
    // Misma ruta con otra búsqueda: también cambia lo que se ve.
    expect(blocksNavigation(click(), link('/panel/estudio?x=1'), HERE)).toBe(true);
  });

  it('deja pasar lo que no cambia de pantalla o abre otra pestaña', () => {
    expect(blocksNavigation(click(), link('#contenido'), HERE)).toBe(false);
    expect(blocksNavigation(click(), link('/panel/estudio#contacto'), HERE)).toBe(false);
    expect(blocksNavigation(click(), link('https://lumapilates.mx'), HERE)).toBe(false);
    expect(blocksNavigation(click(), link('/panel/equipo', { target: '_blank' }), HERE)).toBe(false);
    expect(blocksNavigation(click(), link('/archivo.pdf', { download: true }), HERE)).toBe(false);
    for (const k of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) expect(blocksNavigation(click({ [k]: true }), link('/panel/equipo'), HERE)).toBe(false);
    expect(blocksNavigation(click({ button: 1 }), link('/panel/equipo'), HERE)).toBe(false);
    expect(blocksNavigation(click({ defaultPrevented: true }), link('/panel/equipo'), HERE)).toBe(false);
  });
});

describe('pastilla de Publicar', () => {
  it('dice cuántos cambios faltan, en singular o plural', () => {
    expect(pillText({ count: 1, running: false })).toEqual({ state: 'changes', text: '1 cambio sin publicar', label: 'Publicar, 1 cambio sin publicar' });
    expect(pillText({ count: 3, running: false })).toEqual({ state: 'changes', text: '3 cambios sin publicar', label: 'Publicar, 3 cambios sin publicar' });
  });

  it('sin cambios, "Todo publicado"; mientras publica, "Publicando…"; el nombre siempre empieza con Publicar', () => {
    expect(pillText({ count: 0, running: false })).toEqual({ state: 'done', text: 'Todo publicado', label: 'Publicar, todo publicado' });
    expect(pillText({ count: 2, running: true })).toEqual({ state: 'running', text: 'Publicando…', label: 'Publicar, publicando…' });
  });
});

describe('Ctrl S / ⌘ S', () => {
  const key = (o: Partial<Parameters<typeof isSaveShortcut>[0]> = {}) => ({ key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, isComposing: false, ...o });
  it('guarda con Ctrl S o ⌘ S, también con mayúscula', () => {
    expect(isSaveShortcut(key(), false)).toBe(true);
    expect(isSaveShortcut(key({ ctrlKey: false, metaKey: true }), false)).toBe(true);
    expect(isSaveShortcut(key({ key: 'S' }), false)).toBe(true);
  });
  it('no con un diálogo abierto, componiendo un acento, con otras teclas o sin Ctrl/⌘', () => {
    expect(isSaveShortcut(key(), true)).toBe(false);
    expect(isSaveShortcut(key({ isComposing: true }), false)).toBe(false);
    expect(isSaveShortcut(key({ shiftKey: true }), false)).toBe(false);
    expect(isSaveShortcut(key({ altKey: true }), false)).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: false }), false)).toBe(false);
    expect(isSaveShortcut(key({ key: 'a' }), false)).toBe(false);
  });
});

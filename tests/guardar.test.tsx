import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BotonGuardar, CAMBIA_ALGO_PRIMERO, destinoAlSalir, pedirSalir, registrarSalida, textoGuardar } from '@/components/kit/guardar';

const AQUI = 'http://localhost:3000/panel/estudio';
const clic = (o: Partial<Parameters<typeof destinoAlSalir>[0]> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...o });
const enlace = (href: string) => ({ href: new URL(href, AQUI).href, target: null, download: false });

describe('lo que dice el botón de guardar', () => {
  it('sin cambios pide cambiar algo; con cambios guarda; guardando espera', () => {
    expect(textoGuardar({ cambios: false, guardando: false })).toBe(CAMBIA_ALGO_PRIMERO);
    expect(CAMBIA_ALGO_PRIMERO).toBe('Cambia algo primero');
    expect(textoGuardar({ cambios: true, guardando: false })).toBe('Guardar');
    expect(textoGuardar({ cambios: true, guardando: true })).toBe('Guardando…');
    // Mi perfil «manda» en vez de guardar (p5-linea.js:236).
    expect(textoGuardar({ cambios: true, guardando: false, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandar a revisión');
    expect(textoGuardar({ cambios: true, guardando: true, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandando…');
  });

  it('es el submit de la pantalla, apagado sin cambios y sin «Descartar»', () => {
    const sin = renderToStaticMarkup(<BotonGuardar cambios={false} guardando={false} />);
    expect(sin).toContain('type="submit"');
    expect(sin).toContain('disabled');
    expect(sin).toContain('data-guardar');
    expect(sin).toContain(CAMBIA_ALGO_PRIMERO);
    expect(sin).not.toContain('Descartar');
    const con = renderToStaticMarkup(<BotonGuardar cambios guardando={false} />);
    expect(con).not.toMatch(/\sdisabled(=""|\s|>)/);
    expect(renderToStaticMarkup(<BotonGuardar cambios guardando={false} apagado />)).toContain('disabled');
  });
});

describe('salir con cambios sin guardar', () => {
  it('un enlace a otra pantalla del panel pregunta y da a dónde ir', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/equipo'), AQUI)).toBe('/panel/equipo');
    expect(destinoAlSalir(clic(), enlace('/panel/estudio?x=1'), AQUI)).toBe('/panel/estudio?x=1');
  });

  it('lo que no cambia de pantalla o abre otra pestaña no pregunta', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/estudio#contacto'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic(), enlace('https://lumapilates.mx'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic({ ctrlKey: true }), enlace('/panel/equipo'), AQUI)).toBeNull();
  });
});

describe('la ✕ y el gesto de regresar piden salir (la misma hoja que un enlace)', () => {
  it('sin cambios registrados no pregunta: quien llama sale', () => {
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(false);
    expect(salir).not.toHaveBeenCalled();
  });

  it('con cambios abre la pregunta de la pantalla y sale solo si confirman', () => {
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(true);
    expect(pregunta).toHaveBeenCalledWith(salir);
    expect(salir).not.toHaveBeenCalled(); // corre cuando tocan «Salir sin guardar»
    quitar();
    expect(pedirSalir(vi.fn())).toBe(false);
  });

  it('quitar una pregunta vieja no quita la de la pantalla nueva', () => {
    const quitarVieja = registrarSalida(vi.fn());
    const nueva = vi.fn();
    const quitarNueva = registrarSalida(nueva);
    quitarVieja();
    expect(pedirSalir(vi.fn())).toBe(true);
    expect(nueva).toHaveBeenCalledOnce();
    quitarNueva();
  });
});

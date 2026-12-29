import { describe, expect, it } from 'vitest';
import { buscaPersonas, destinosDeBusqueda, pistaDe } from '@/lib/panel/buscador-destinos';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { matchItems } from '@/lib/search';

const gerencia = new Set(DEFAULT_ROLE_TEMPLATES.duena);
const coach = new Set(DEFAULT_ROLE_TEMPLATES.coach);

describe('destinos del buscador', () => {
  it('Gerencia: lo del menú, los renglones de Ajustes por grupo (Permisos, no Usuarios), Avisos y Cuenta', () => {
    const d = destinosDeBusqueda(gerencia);
    // B2: Clases ya tiene pantalla. Alumnas: tarea 5, ya tiene pantalla (después de Clases).
    // «Tu página» primero, como la página de Ajustes (duda 24).
    expect(d.map((x) => x.label)).toEqual(['Inicio', 'Clases', 'Alumnas', 'Reportes', 'Ajustes', 'Estudio', 'Equipo', 'Galería', 'Publicar', 'El horario de siempre', 'Los reformers', 'Paquetes', 'Políticas', 'Textos legales', 'Ícono de la app', 'Permisos', 'Avisos', 'Cuenta']);
    expect(d.find((x) => x.label === 'Permisos')).toMatchObject({ kind: 'seccion', label: 'Permisos', href: '/panel/usuarios', hint: 'Ajustes · quién entra y qué puede hacer' });
    // Reportes es un solo destino: sus partes no salen (4b, T7).
    expect(d.filter((x) => x.href.startsWith('/panel/reportes'))).toEqual([{ kind: 'seccion', label: 'Reportes', href: '/panel/reportes', hint: 'Cómo va el estudio' }]);
    expect(d.find((x) => x.label === 'Ajustes')?.hint).toBeUndefined();
    expect(d.find((x) => x.label === 'Estudio')?.hint).toBe('Tu página · contacto, dirección y redes');
    expect(d.some((x) => x.label === 'Usuarios')).toBe(false);
  });

  it('la coach: Inicio, Mis clases (B2), Mi perfil, Avisos y Cuenta', () => {
    expect(destinosDeBusqueda(coach).map((x) => x.label)).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Avisos', 'Cuenta']);
  });

  it('se encuentran por su nombre y por la frase de la derecha', () => {
    const d = destinosDeBusqueda(gerencia);
    expect(matchItems(d, 'permisos')[0]?.label).toBe('Permisos');
    expect(matchItems(d, 'contraseña')[0]?.label).toBe('Cuenta');
  });

  it('también por palabras que no se ven (las de las frases de antes)', () => {
    const d = destinosDeBusqueda(gerencia);
    const primero = (q: string) => matchItems(d, q)[0]?.label;
    expect(primero('teléfono')).toBe('Estudio');
    // «El horario de siempre» lo dice en su nombre y va primero; Estudio («Cambiar horario») sigue saliendo.
    expect(primero('horario')).toBe('El horario de siempre');
    expect(matchItems(d, 'horario').map((x) => x.label)).toContain('Estudio');
    expect(primero('coach')).toBe('Equipo');
    expect(primero('bio')).toBe('Equipo');
    expect(primero('usuarios')).toBe('Permisos');
    expect(primero('cerrar sesión')).toBe('Cuenta');
    expect(primero('letra')).toBe('Cuenta');
    // La coach no tiene Equipo: «bio» la lleva a Mi perfil.
    expect(matchItems(destinosDeBusqueda(coach), 'bio')[0]?.label).toBe('Mi perfil');
    // Las palabras no se ven: la frase de la derecha es la del dibujo.
    expect(d.find((x) => x.label === 'Estudio')?.hint).toBe('Tu página · contacto, dirección y redes');
  });

  it('las tres que sugiere el buscador vacío encuentran algo a Gerencia', () => {
    const d = destinosDeBusqueda(gerencia);
    for (const q of ['equipo', 'horario', 'publicar']) expect(matchItems(d, q).length, q).toBeGreaterThan(0);
  });

  it('la frase va por la dirección; sin frase propia, un renglón de Ajustes sigue a su grupo', () => {
    expect(pistaDe('/panel/estudio', 'Datos del estudio', 'Tu página')).toBe('Tu página · contacto, dirección y redes');
    expect(pistaDe('/panel/resenas', 'Reseñas', 'Tu página')).toBe('Tu página · reseñas');
    expect(pistaDe('/panel/paquetes', 'Paquetes', 'Lo que vendes')).toBe('Ajustes · lo que vendes');
    expect(pistaDe('/panel/otra', 'Otra')).toBeUndefined();
  });

  it('busca personas solo con quien edita fichas o gestiona cuentas', () => {
    expect(buscaPersonas(gerencia)).toBe(true);
    expect(buscaPersonas(coach)).toBe(false);
  });
});

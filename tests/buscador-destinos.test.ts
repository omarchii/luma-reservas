import { describe, expect, it } from 'vitest';
import { buscaPersonas, destinosDeBusqueda } from '@/lib/panel/buscador-destinos';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { matchItems } from '@/lib/search';

const gerencia = new Set(DEFAULT_ROLE_TEMPLATES.duena);
const coach = new Set(DEFAULT_ROLE_TEMPLATES.coach);

describe('destinos del buscador', () => {
  it('Gerencia: lo del menú, los renglones de Ajustes por grupo (Permisos, no Usuarios), Avisos y Cuenta', () => {
    const d = destinosDeBusqueda(gerencia);
    // Clases y Alumnas entran cuando tengan pantalla (`existe`): entonces esta lista las suma después de Inicio.
    // «Tu página» primero, como la página de Ajustes (duda 24).
    expect(d.map((x) => x.label)).toEqual(['Inicio', 'Ajustes', 'Estudio', 'Equipo', 'Galería', 'Publicar', 'Permisos', 'Avisos', 'Cuenta']);
    expect(d.find((x) => x.label === 'Permisos')).toEqual({ kind: 'seccion', label: 'Permisos', href: '/panel/usuarios', hint: 'Ajustes · quién entra y qué puede hacer' });
    expect(d.find((x) => x.label === 'Estudio')?.hint).toBe('Tu página · contacto, dirección y redes');
    expect(d.some((x) => x.label === 'Usuarios')).toBe(false);
  });

  it('la coach: Inicio, Mi perfil, Avisos y Cuenta', () => {
    expect(destinosDeBusqueda(coach).map((x) => x.label)).toEqual(['Inicio', 'Mi perfil', 'Avisos', 'Cuenta']);
  });

  it('se encuentran por su nombre y por la frase de la derecha', () => {
    const d = destinosDeBusqueda(gerencia);
    expect(matchItems(d, 'permisos')[0]?.label).toBe('Permisos');
    expect(matchItems(d, 'contraseña')[0]?.label).toBe('Cuenta');
  });

  it('busca personas solo con quien edita fichas o gestiona cuentas', () => {
    expect(buscaPersonas(gerencia)).toBe(true);
    expect(buscaPersonas(coach)).toBe(false);
  });
});

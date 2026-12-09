import { describe, expect, it } from 'vitest';
import { syncCatalog } from '@/lib/permissions/service';
import { groupItems, matchItems, type SearchItem } from '@/lib/search';
import { createTeamMember, listSearchTeam, removeTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

const items = [
  { kind: 'seccion' as const, label: 'Datos del estudio', href: '/panel/estudio' },
  { kind: 'persona' as const, label: 'Valeria de Santiago Ruiz', href: '/panel/equipo/1' },
  { kind: 'persona' as const, label: 'Vero', href: '/panel/equipo/2' },
];

describe('matchItems', () => {
  it('encuentra sin acentos ni mayúsculas, por inicio de palabra primero', () => {
    expect(matchItems(items, 'vero').map((i) => i.label)).toEqual(['Vero']);
    expect(matchItems(items, 'santiago').map((i) => i.label)).toEqual(['Valeria de Santiago Ruiz']);
    expect(matchItems(items, 'ESTUDIO')[0].href).toBe('/panel/estudio');
  });
  it('sin texto devuelve las secciones', () => {
    expect(matchItems(items, '').every((i) => i.kind === 'seccion')).toBe(true);
  });
  it('sin texto muestra todas las secciones; con texto, máximo 8', () => {
    const many: SearchItem[] = Array.from({ length: 10 }, (_, n) => ({ kind: 'seccion', label: `Sección ${n}`, href: `/panel/s${n}` }));
    expect(matchItems(many, '')).toHaveLength(10);
    expect(matchItems(many, 'seccion')).toHaveLength(8);
  });
  it('busca también en la pista y en las palabras escondidas, después del nombre', () => {
    const more: SearchItem[] = [
      { kind: 'seccion', label: 'Estudio', hint: 'Tu página · contacto, dirección y redes', keywords: ['teléfono', 'horario'], href: '/panel/estudio' },
      { kind: 'seccion', label: 'Horario de clases', href: '/panel/horario' },
      { kind: 'cuenta', label: 'Ana López', hint: 'ana@prueba.mx', href: '/panel/usuarios/a' },
    ];
    expect(matchItems(more, 'horario').map((i) => i.label)).toEqual(['Horario de clases', 'Estudio']);
    expect(matchItems(more, 'ana@').map((i) => i.label)).toEqual(['Ana López']);
    expect(matchItems(more, 'direccion').map((i) => i.label)).toEqual(['Estudio']);
    expect(matchItems(more, 'telefono').map((i) => i.label)).toEqual(['Estudio']);
  });
  it('las palabras escondidas van después de la pista y encuentran la frase entera', () => {
    const more: SearchItem[] = [
      { kind: 'seccion', label: 'Cuenta', keywords: ['cerrar sesión'], href: '/panel/cuenta' },
      { kind: 'seccion', label: 'Galería', hint: 'Las fotos y su cerrado', href: '/panel/galeria' },
    ];
    expect(matchItems(more, 'cerra').map((i) => i.label)).toEqual(['Galería', 'Cuenta']);
    expect(matchItems(more, 'cerrar sesion').map((i) => i.label)).toEqual(['Cuenta']);
    expect(matchItems(more, 'sesión').map((i) => i.label)).toEqual(['Cuenta']);
    expect(matchItems(more, 'esion')).toEqual([]);
  });
  it('agrupa por tipo en un orden fijo, sin mezclar', () => {
    const mixed: SearchItem[] = [
      { kind: 'cuenta', label: 'Gaby R', href: '/panel/usuarios/g' },
      { kind: 'persona', label: 'Gaby', href: '/panel/equipo/g' },
      { kind: 'seccion', label: 'Galería', href: '/panel/galeria' },
    ];
    const groups = groupItems(matchItems(mixed, 'ga'));
    expect(groups.map((g) => g.label)).toEqual(['Secciones', 'Equipo', 'Cuentas']);
    expect(groups.flatMap((g) => g.items.map((i) => i.href))).toEqual(['/panel/galeria', '/panel/equipo/g', '/panel/usuarios/g']);
  });
});

describe('fichas del buscador', () => {
  it('no trae a quien se quitó del equipo', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const duena = await makeMember(db);
    const a = await createTeamMember(db, duena, { name: 'Gaby', certification: '', bio: '', kind: 'instructora', photoId: null });
    await createTeamMember(db, duena, { name: 'Vero', certification: '', bio: '', kind: 'instructora', photoId: null });
    await removeTeamMember(db, duena, a.id, { expectedVersion: 1 });
    expect(await listSearchTeam(db)).toEqual([expect.objectContaining({ name: 'Vero', role: 'Instructora' })]);
  });
});

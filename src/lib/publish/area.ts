import type { ChangeTarget } from './diff';

export type Area = 'Estudio' | 'Equipo' | 'Galería';

/** De qué parte de «Tu página» es un cambio (dibujo CAM5, p5-linea.js:210). */
export function areaDe(t: ChangeTarget): Area {
  if (t.kind === 'setting') return 'Estudio';
  if (t.kind === 'gallery') return 'Galería';
  return 'Equipo';
}

/** «Estudio · Hoy, 8:40 AM · Ximena» (dibujo, p5-linea.js:218): la parte, cuándo y quién, sin huecos. */
export function detalleDe(c: { target: ChangeTarget; when: string | null; who: string | null }): string {
  return [areaDe(c.target), c.when, c.who].filter(Boolean).join(' · ');
}

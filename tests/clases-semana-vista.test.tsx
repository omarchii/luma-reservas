import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseDeLaSemana, DiaDeLaSemana } from '@/lib/equipo/semana';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
// `prefetch` no llega al HTML: aquí se anota.
vi.mock('next/link', () => ({
  default: ({ prefetch, scroll, ...p }: React.ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean }) => <a {...p} data-prefetch={String(prefetch)} data-scroll={String(scroll)} />,
}));
const { ClasesVista } = await import('@/app/panel/clases/clases-vista');

const HOY = '2026-12-09';
const LUNES = '2026-12-21';
const c = (time: string, origen: CancelOrigen | null = null): ClaseDeLaSemana => ({
  id: `c${time}`, time, durationMinutes: 50, coach: { id: 'a', first: 'Andrea', name: 'Andrea', short: 'Andrea', photo: null } as ClaseDeLaSemana['coach'],
  ocupados: 0, faltaron: null, cupo: 5, status: origen ? 'cancelada' : 'programada', terminada: false, extra: false, ajustada: false,
  cancelada: origen ? { origen, por: 'Ximena' } : null,
  abiertaSola: false,
  cerrable: false,
});
const d = (fecha: string, clases: ClaseDeLaSemana[], huecos?: string[]): DiaDeLaSemana => ({ fecha, pasado: false, abierto: false, abreEl: '2026-12-14', abiertoAntes: false, clases, huecos });

/** La semana del 21 (las alumnas aún no la ven; ya está armada), como la ve quien tiene esos permisos. */
const html = (permisos: PermissionKey[], dias: DiaDeLaSemana[] = [d(LUNES, [c('08:00')], ['09:00'])], armadoHasta = '2026-12-26') => {
  const h = renderToStaticMarkup(
    <ClasesVista
      direccion={{ dia: HOY, clase: null, vista: 'semana', semana: LUNES }}
      ventana={{ hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta, descansa: [6], descansosConClase: [], listaAbreMinutos: 30 }}
      permisos={permisos}
      dia={{ ok: true, data: [] }}
      clase={null}
      semana={{ ok: true, data: { lunes: LUNES, vistaHasta: '2026-12-16', dias } }}
      foto={null}
      leido={studioInstant(HOY, '08:30').getTime()}
    />,
  );
  return h.slice(h.indexOf('data-vista="semana"'), h.indexOf('data-vista="dias"'));
};
const veces = (s: string, t: string | RegExp) => s.split(t).length - 1;
/** El candado de «Cerrado» (un `<svg>` de lucide), justo antes del texto. */
const CANDADO = '<svg [^>]*lucide-lock[^>]*>.*?</svg>';
const GERENCIA: PermissionKey[] = ['clases.ver_todas', 'clases.abrir'];

describe('abrir desde la semana pide los dos permisos, como el servidor (`puedeAbrir`)', () => {
  it('con los dos: toda la semana, cada día y los huecos', () => {
    const h = html(GERENCIA);
    expect(h).toContain('Abrir ya toda la semana');
    expect(h).toContain('aria-label="Abrir ya el lunes 21"');
    expect(h).toContain('aria-label="Agregar una clase a las 9:00 AM"');
  });
  it('un turno vacío sin horas de siempre: la caja «Agregar una clase · en la tarde», no «Sin clases» (`sem8`)', () => {
    const h = html(GERENCIA);
    expect(h).toMatch(/<button type="button" aria-haspopup="dialog"[^>]*>.*?<b[^>]*>Agregar una clase<\/b><span>en la tarde<\/span><\/button>/);
    expect(h).not.toContain('Sin clases');
    // Después de lo armado, no: el servidor no la agregaría.
    const lejos = html(GERENCIA, [d('2026-12-28', [c('08:00')])]);
    expect(lejos).not.toMatch(/Agregar una clase<\/b>/);
  });
  it('la coach con `clases.abrir` pero solo sus clases, o quien las ve todas sin abrir: nada', () => {
    for (const p of [['clases.ver_propias', 'clases.abrir'], ['clases.ver_todas']] as PermissionKey[][]) {
      const h = html(p);
      expect(h).toContain('Se abre el');
      expect(h).not.toMatch(/Abrir ya|Agregar/);
    }
  });
});

describe('lo cerrado en la semana (decisión del usuario, 2026-12-11)', () => {
  const tarde = [d(LUNES, [c('08:00'), c('18:00', 'tarde'), c('19:00', 'tarde')], ['18:00', '19:00'])];
  it('la tarde cerrada: solo «Cerrado», que lleva a ese día; sin sus canceladas ni «Agregar»', () => {
    const h = html(GERENCIA, tarde);
    expect(h).toMatch(new RegExp(`<a href="/panel/clases\\?dia=${LUNES}"[^>]*aria-label="Cerrado el lunes 21 en la tarde"[^>]*>${CANDADO}Cerrado</a>`));
    // El renglón «Agregar» del pie sí sale: la mañana sigue abierta (crítica 1, F2·1).
    expect(h).toContain('aria-label="Agregar una clase el lunes 21"');
    expect(h.replace(/<button[^>]*aria-label="Agregar una clase el lunes 21"[^>]*>.*?<\/button>/, '')).not.toMatch(/Cancelada|Agregar/);
    expect(h).toContain('clase=c08:00');
  });
  it('«Cerrado» lleva su candado en tierra, en fila y a 6 del texto (bloque 8, `sem8`), en el turno y en el día', () => {
    for (const dias of [tarde, [d(LUNES, [c('08:00', 'dia'), c('18:00', 'dia')], ['08:00', '18:00'])]]) {
      const h = html(GERENCIA, dias);
      expect(h).toMatch(new RegExp(`<a [^>]*class="[^"]*\\bflex-row\\b[^"]*\\bgap-1\\.5\\b[^"]*"[^>]*>${CANDADO}Cerrado</a>`));
      expect(h).toMatch(/<svg (?=[^>]*aria-hidden="true")(?=[^>]*class="[^"]*lucide-lock\b[^"]*\btext-em\b)[^>]*>/);
    }
  });
  it('el día cerrado lo dice una sola vez', () => {
    const h = html(GERENCIA, [d(LUNES, [c('08:00', 'dia'), c('18:00', 'dia')], ['08:00', '18:00'])]);
    expect(veces(h, '>Cerrado</a>')).toBe(1);
    expect(h).toContain('aria-label="Cerrado el lunes 21"');
    expect(h).not.toMatch(/Cancelada|Agregar|Sin clases<br/);
  });
  it('la coach también lo ve «Cerrado», no «No das clase»', () => {
    const h = html(['clases.ver_propias'], [d(LUNES, [c('18:00', 'tarde')])]);
    expect(h).toContain('aria-label="Cerrado el lunes 21 en la tarde"');
    expect(veces(h, 'No das clase<br')).toBe(1); // la mañana
  });
  it('una cancelada sola sigue tachada, con su hueco', () => {
    const h = html(GERENCIA, [d(LUNES, [c('08:00'), c('09:00', 'clase')], ['09:00'])]);
    expect(h).toContain('aria-label="9:00 AM, cancelada"');
    expect(h).toContain('aria-label="Agregar una clase a las 9:00 AM"');
    expect(h).not.toContain('>Cerrado<');
  });
});

it('las ligas de la semana no se piden por adelantado', () => {
  const h = html(GERENCIA, [d(LUNES, [c('08:00'), c('18:00', 'tarde')])]);
  expect(h.match(/data-prefetch="[^"]*"/g)).toEqual(Array(3).fill('data-prefetch="false"'));
});

describe('agregar desde la semana (crítica 1, F2·1)', () => {
  const PIE = /<button[^>]*aria-label="Agregar una clase el lunes 21"[^>]*>(<svg[^>]*lucide-plus[^>]*>.*?<\/svg>) Agregar<\/button>/;
  it('«Agregar» al pie del día, después de lo que dice el pie, con su + de 16 en tierra', () => {
    const h = html(GERENCIA);
    const [, mas] = h.match(PIE) ?? [];
    expect(mas).toMatch(/class="[^"]*\bsize-4\b[^"]*\btext-em\b/);
    expect(h.indexOf('aria-label="Agregar una clase el lunes 21"')).toBeGreaterThan(h.indexOf('Se abre el'));
  });
  it('no sale sin los dos permisos, en un día cerrado, ya pasado o más allá de lo armado', () => {
    expect(html(['clases.ver_propias', 'clases.abrir'])).not.toMatch(PIE);
    expect(html(['clases.ver_todas'])).not.toMatch(PIE);
    expect(html(GERENCIA, [d(LUNES, [c('08:00', 'dia'), c('18:00', 'dia')], ['08:00', '18:00'])])).not.toMatch(PIE);
    expect(html(GERENCIA, [{ ...d(LUNES, [c('08:00')]), pasado: true }])).not.toMatch(PIE);
    expect(html(GERENCIA, [d(LUNES, [c('08:00')])], '2026-12-20')).not.toMatch(PIE);
  });
  it('el domingo, en una liga arriba, si no sale en la semana y ya está armado', () => {
    const liga = /<button[^>]*aria-haspopup="dialog"[^>]*><svg[^>]*lucide-plus[^>]*>.*?<\/svg> Agregar el domingo 27<\/button>/;
    expect(html(GERENCIA, undefined, '2026-12-27')).toMatch(liga);
    // Sin armar aún, o sin poder agregar: no.
    expect(html(GERENCIA)).not.toContain('domingo 27');
    expect(html(['clases.ver_todas'], undefined, '2026-12-27')).not.toContain('domingo 27');
  });
});

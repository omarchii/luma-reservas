import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { ClasesVista } = await import('@/app/panel/clases/clases-vista');

const HOY = '2026-12-09';
const c = (time: string): ClaseEquipo => ({
  id: time, localDate: HOY, time, startsAt: studioInstant(HOY, time), durationMinutes: 50, status: 'programada', terminada: false, cancelReason: null,
  cancelada: null, ofreceLugar: false, movidaDe: null, coach: { id: 'a', first: 'Andrea', name: 'Andrea', photo: null } as unknown as ClaseEquipo['coach'],
  ocupados: 0, nota: null, fila: [], acceso: { esSuya: false } as ClaseEquipo['acceso'],
  lugares: Array.from({ length: 5 }, (_, i) => ({ reformer: { id: `${i}`, number: i + 1, label: `${i + 1}` }, reserva: null, apartado: false })),
});
const html = (leido: string) =>
  renderToStaticMarkup(
    <ClasesVista
      direccion={{ dia: HOY, clase: null, vista: 'dia', semana: null }}
      ventana={{ hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], listaAbreMinutos: 30 }}
      permisos={['clases.ver_todas']}
      dia={{ ok: true, data: [c('08:00'), c('09:00'), c('10:00')] }}
      clase={null}
      semana={null}
      foto={null}
      leido={studioInstant(HOY, leido).getTime()}
    />,
  );

describe('el primer HTML de Clases lleva la hora del servidor', () => {
  // El reloj de quien pinta marca otra cosa: manda la hora que leyó el servidor.
  beforeEach(() => void vi.useFakeTimers({ now: studioInstant(HOY, '23:00') }));
  afterEach(() => void vi.useRealTimers());
  it('«La que sigue» ya sale arriba, una vez, y no se repite en la lista', () => {
    const h = html('08:52');
    expect(h).toContain('aria-label="La que sigue: 9:00 AM, con Andrea, Quedan 5 lugares, sigue en 8 min"');
    expect(h).toContain('Sigue en 8 min</span>'); // con su punto, en lugar de «La que sigue»
    expect(h).not.toContain('La que sigue</span>');
    expect(h.match(/clase=09:00/g)).toHaveLength(1);
    expect(h.match(/clase=(08|10):00/g)).toHaveLength(2);
  });
  it('a más de una hora de empezar dice «La que sigue», sin punto', () => {
    const h = html('06:30');
    expect(h).toContain('La que sigue</span>');
    expect(h).not.toContain('sigue en');
  });
  it('sin ninguna por empezar, no sale', () => {
    expect(html('10:00')).not.toContain('La que sigue');
  });
});

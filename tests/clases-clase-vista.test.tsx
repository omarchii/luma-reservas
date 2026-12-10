import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import { acceso, type Equipo } from '@/lib/equipo/acceso';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { limitesDeLectura, tocaReleer } from '@/lib/panel/clases/reloj';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { VistaClase } = await import('@/app/panel/clases/vista-clase');
const { Contexto, Hojas } = await import('@/app/panel/clases/contexto');

const HOY = '2026-12-09';
const en = (hora: string) => studioInstant(HOY, hora);
const REGLAS = { listaAbreMinutos: 30, saludDiasAtras: 2, cierraMinutos: 60 };
const JOSE: Equipo = { id: 'u', name: 'José', permissions: new Set<PermissionKey>(['clases.ver_propias', 'lista.pasar', 'clases.nota']), coachId: 'jose', role: null };

/** Una clase de José a las 8:00 AM con Clara en el lugar 1, como la contesta el servidor a esa hora. */
function leida(hora: string): ClaseEquipo {
  const fila = { coachId: 'jose', localDate: HOY, startsAt: en('08:00'), durationMinutes: 50, status: 'programada' as const, closedAt: null };
  return {
    id: 'c1', localDate: HOY, time: '08:00', startsAt: fila.startsAt, durationMinutes: 50, status: 'programada', terminada: false, cancelReason: null, cancelada: null,
    ofreceLugar: false, movidaDe: null, coach: { id: 'jose', name: 'José', short: 'José', first: 'José', photo: null }, ocupados: 1, nota: null, fila: [],
    acceso: acceso(JOSE, fila, en(hora), REGLAS),
    lugares: Array.from({ length: 5 }, (_, i) => ({
      reformer: { id: `r${i}`, number: i + 1, label: `${i + 1}` },
      apartado: false,
      reserva: i > 0 ? null : { id: 'b1', alumna: { id: 's1', name: 'Clara', lastName: 'Clases' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null },
    })),
  };
}

const ventana = { hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 };
const nada = () => {};
const html = (clase: ClaseEquipo | null, hora: string, ir: { yendo?: boolean; yendoAClase?: string } = {}) =>
  renderToStaticMarkup(
    <Contexto value={{ permisos: JOSE.permissions, ventana, dia: HOY, titulo: 'Mis clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: ir.yendo ?? false, yendoA: null, yendoAClase: ir.yendoAClase ?? null, ahora: en(hora), ocupar: () => nada }}>
      <Hojas value={{ abrir: nada, cerrar: nada }}>
        <VistaClase clase={clase} error={null} alCerrar={nada} />
      </Hojas>
    </Contexto>,
  );

describe('una clase abierta', () => {
  it('si la coach la abre antes de tiempo, al abrir la lista se vuelve a leer y salen los círculos, sin recargar', () => {
    const antes = leida('07:20');
    expect(html(antes, '07:20')).not.toContain('Marcar a Clara C.');
    const limites = limitesDeLectura([antes], REGLAS.listaAbreMinutos);
    const leido = en('07:20').getTime();
    expect(tocaReleer({ limites, leido, ahora: en('07:29').getTime(), previo: null })).toBeNull();
    expect(tocaReleer({ limites, leido, ahora: en('07:30').getTime(), previo: null })).not.toBeNull();
    const despues = html(leida('07:30'), '07:30');
    expect(despues).toContain('aria-label="Marcar a Clara C.: llegó"');
    expect(despues).toContain('Sigue en 30 min');
  });

  it('al cerrarla se queda como está; «Cargando la lista…» solo al ir a otra clase', () => {
    const c = leida('08:05');
    expect(html(c, '08:05', { yendo: true })).not.toContain('Cargando la lista');
    expect(html(c, '08:05', { yendo: true })).toContain('Clara C.');
    expect(html(c, '08:05', { yendo: true, yendoAClase: 'c2' })).toContain('Cargando la lista');
  });
});

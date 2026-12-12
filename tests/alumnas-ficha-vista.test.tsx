import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
// `vi.mock` sube solo arriba de los imports: la vista ya carga con el contexto de mentira.
import { VistaFicha } from '@/app/panel/alumnas/vista-ficha';
import type { Ficha } from '@/lib/equipo/ficha';

/*
 * La ficha pintada (tras la comparación de Fable de la tanda 2, 2026-12-11): la cabecera con las clases que ha tomado, la
 * ficha sin paquete sin nada en su lugar y la foto de la carga redonda.
 */

const ctx = { abriendo: false };
vi.mock('@/app/panel/alumnas/contexto', () => ({
  useContextoDeAlumnas: () => ({ direccion: { filtro: 'todas', q: '', alumna: 'a1' }, abriendo: ctx.abriendo, permisos: new Set() }),
  useHojasDeAlumnas: () => ({ abrir: () => {}, cerrar: () => {} }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(), recibirAlumnaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), claseAction: vi.fn(), diaAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));

const HOY = '2026-12-09';
const ficha = (o: Partial<Ficha> = {}): Ficha => ({
  alumna: { id: 'a1', name: 'Sofía', lastName: 'Herrera', email: 'sofia@prueba.mx', phone: null, birthDate: null, memberSince: '2026-03-14', image: null },
  sena: null,
  clasesTomadas: 24,
  saldo: { kind: 'clases', quedan: 3, de: 8, vence: '2026-12-31' },
  paquete: { id: 'p1', name: '8 clases', classes: 8, startsOn: '2026-12-01', expiresOn: '2026-12-31', vencido: false, quedan: 3, circulos: [] },
  enFila: [],
  porEmpezar: [],
  clases: { proximas: [], pasadas: [] },
  salud: null,
  nota: null,
  puede: { reservar: true, vender: true, cortesia: false, ajustar: true, devolver: true, devolverVencido: false, nota: true, datos: true },
  paquetesParaVender: [],
  hoy: HOY,
  reglas: { abreDias: 7, ilimitadoPorDia: 1 },
  abiertos: [],
  ...o,
});
const pintar = (f: Ficha | null) => renderToStaticMarkup(createElement(VistaFicha, { ficha: f, error: null }));

describe('la ficha pintada', () => {
  it('«Alumna desde marzo · 24 clases» (Fable 6; `cabF`, p2-linea.js:140)', () => {
    expect(pintar(ficha())).toContain('Alumna desde marzo · 24 clases');
    expect(pintar(ficha({ clasesTomadas: 0 }))).toContain('Alumna desde marzo</p>');
  });

  it('sin paquete: su tarjeta dice «Aún sin paquete» y no lleva «Ajustar» (lo apartado, grupo A, dibujo aprobado el 2026-12-12)', () => {
    const html = pintar(ficha({ paquete: null, saldo: { kind: 'nunca' } }));
    expect(html).toContain('aria-label="Su paquete"');
    expect(html).toContain('Aún sin paquete');
    expect(html).not.toContain('Ajustar');
    expect(html).toContain('Vender paquete');
    // Con paquete, la tarjeta sigue y no dice «Aún sin paquete».
    expect(pintar(ficha())).toContain('aria-label="Su paquete"');
    expect(pintar(ficha())).not.toContain('Aún sin paquete');
  });

  it('cargando, la foto es un círculo de 64 también en la columna (Fable 10: salía de 52 × 64)', () => {
    const html = pintar(null);
    const foto = html.match(/<span[^>]*data-hueso=""[^>]*>/)![0];
    expect(foto).toContain('rounded-full');
    expect(foto).toContain('width:4rem');
    expect(foto).toContain('height:4rem');
    expect(html).not.toContain('size-[3.25rem]');
  });
});

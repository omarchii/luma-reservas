import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { setting } from '@/db/schema';
import type { Hecha } from '@/lib/alumna/hecha';
import { ICONOS_APP, ICONO_APP_KEY, archivosIcono } from '@/lib/ajustes/icono';
import { createTestDb } from './helpers/db';

// La página de verdad (`/clase/<id>/hecha`) con una base de prueba: solo son de mentira la sesión, la reserva, el
// horario de atrás y el teléfono.
const puente = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('@/db', () => ({
  get db() {
    return puente.db;
  },
}));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => ({ id: 'a1', name: 'Sofía' }) }));
vi.mock('@/app/alumna/(app)/horario-con-cuenta', () => ({ HorarioConCuenta: () => null }));
vi.mock('@/components/alumna/reservar/pon-luma', () => ({ useInstallDevice: () => 'ios27', PonLumaSheet: () => null }));
vi.mock('@/lib/alumna/hecha', () => ({
  loadHecha: async (): Promise<Hecha> => ({
    classId: 'c1',
    date: '2026-12-14',
    time: '10:00',
    duration: 50,
    day: { long: 'Lunes 14 de diciembre' } as Hecha['day'],
    coach: { name: 'Andrea', short: 'Andrea', photo: null } as unknown as Hecha['coach'],
    reformer: 3,
    quedan: { label: 'Te quedan', value: '7 clases' },
    frase: '',
    first: false,
    notas: [],
    ejemplo: '',
    recordatorioHoras: 3,
  }),
}));
import HechaPage from '@/app/alumna/(app)/clase/[id]/hecha/page';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  puente.db = db;
});

const pagina = async () => renderToStaticMarkup(await HechaPage({ params: Promise.resolve({ id: 'c1' }) }));

/** La imagen que va en la tarjeta «Pon LÜMA en tu inicio», y su dirección. */
async function tarjeta() {
  return (await pagina()).match(/<button(?:(?!<\/button>).)*Pon LÜMA en tu inicio.*?<\/button>/)?.[0] ?? '';
}
async function imagenDeLaTarjeta() {
  return (await tarjeta()).match(/<img[^>]*>/)?.[0] ?? '';
}
const iconoDeLaTarjeta = async () => (await imagenDeLaTarjeta()).match(/src="([^"]+)"/)?.[1];

describe('el ícono de «Pon LÜMA en tu inicio» en Reserva hecha', () => {
  it('sin elegir, el de inicio: la Ü en carbón sobre marfil', async () => {
    expect(await iconoDeLaTarjeta()).toBe('/reservas/icono-apple-marfil-carbon.png');
  });

  it('con cada opción de Ajustes, el de esa opción', async () => {
    for (const icono of ICONOS_APP) {
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: icono }).onConflictDoUpdate({ target: setting.key, set: { value: icono } });
      expect(await iconoDeLaTarjeta()).toBe(archivosIcono(icono).apple);
    }
    expect(new Set(ICONOS_APP.map((i) => archivosIcono(i).apple)).size).toBe(ICONOS_APP.length);
  });

  // La misma pieza que «¿Te recordamos tu clase?» y Qué te avisamos (IconoApp, parte D de la 4c).
  it('mide 44 con esquinas de 12, y su línea fina va por dentro: no le quita tamaño', async () => {
    const [, deCaja, deImg] = (await tarjeta()).match(/<span class="([^"]+)"><img [^>]*class="([^"]+)"/)!;
    expect(deCaja.split(' ')).toEqual(expect.arrayContaining(['size-11', 'rounded-[12px]', 'overflow-hidden', 'after:shadow-[inset_0_0_0_1px_var(--a-hair)]']));
    expect(deImg).toBe('block size-full');
    expect(`${deCaja} ${deImg}`.split(' ')).not.toContain('border');
  });
});

describe('el boleto de Reserva hecha en celular y tableta', () => {
  it('va en dos piezas: la clase arriba y, en el talón rasgado, lugar, duración y lo que le queda', async () => {
    const boleto = (await pagina()).match(/<section aria-label="Tu boleto".*?<\/section>/)![0];
    const [arriba, talon] = boleto.split(/<div class="[^"]*\ba-rasga-b\b/);
    expect(arriba).toMatch(/\ba-rasga-a\b/);
    expect(arriba).toContain('Lunes 14 de diciembre');
    expect(talon).toContain('Reformer 3');
    expect(talon).toContain('7 clases');
    expect(boleto).not.toContain('border-dashed');
  });
});

describe('el efecto del boleto en celular y tableta (D-23: se inclina, la luz lo sigue y al terminar se corta)', () => {
  it('las dos piezas se inclinan juntas y la luz va en la de arriba; ya no cruza el brillo de antes', async () => {
    const boleto = (await pagina()).match(/<section aria-label="Tu boleto".*?<\/section>/)![0];
    const [, inclina] = boleto.match(/<div class="([^"]*\ba-inclina\b[^"]*)"/) ?? [];
    expect(inclina, 'la pieza que se inclina').toBeDefined();
    const dentro = boleto.slice(boleto.indexOf('a-inclina'));
    expect(dentro).toMatch(/\ba-rasga-a\b[\s\S]*\ba-brillo\b[\s\S]*\ba-rasga-b\b/);
    expect(boleto).not.toMatch(/\ba-luz\b/);
  });
});

describe('la palomita de «Reserva confirmada»', () => {
  // El efecto elegido (inclinarse) tomó el lugar de «Se sella: la palomita y un brillo que pasa» (D-22 y D-23): en el
  // dibujo cerrado la palomita ya está puesta al entrar.
  it('ya no se sella al entrar', async () => {
    const html = await pagina();
    const titulo = html.indexOf('Reserva confirmada');
    const sello = html.slice(html.lastIndexOf('<span aria-hidden', titulo), titulo);
    expect(sello).toContain('rounded-full');
    expect(sello).not.toMatch(/\ba-sello\b/);
  });
});

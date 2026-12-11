import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { setting } from '@/db/schema';
import { ICONO_APP_KEY } from '@/lib/ajustes/icono';
import { createTestDb } from './helpers/db';

// «¿Te recordamos tu clase?», Reserva hecha y Qué te avisamos enseñan el ícono elegido en Ajustes › Ícono, no el de
// inicio (las pruebas de navegador solo ven el de inicio: ahí nadie elige otro).
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => ({ id: 'a', name: 'Sofía', email: 'sofia@prueba.mx' }) }));
vi.mock('@/lib/alumna/hecha', () => ({ loadHecha: async () => ({ date: '2026-12-14' }) }));

const g = globalThis as unknown as { __lumaDb?: Db };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
});
afterAll(() => {
  g.__lumaDb = undefined;
});

const { ElegirAvisos } = await import('@/components/alumna/avisos/elegir');
const { ReservaHecha } = await import('@/components/alumna/reservar/hecha');
const { default: AvisosPage } = await import('@/app/alumna/(app)/avisos/page');
const { default: ElegirAvisosPage } = await import('@/app/alumna/(app)/cuenta/avisos/page');
const { default: HechaPage } = await import('@/app/alumna/(app)/clase/[id]/hecha/page');

/** El `icono` que la página le pasa a `tipo`, buscándolo en lo que devuelve (sin pintarlo). */
function iconoDe(nodo: ReactNode, tipo: unknown): string | undefined {
  if (Array.isArray(nodo)) return nodo.map((n) => iconoDe(n, tipo)).find(Boolean);
  if (!isValidElement(nodo)) return undefined;
  const props = (nodo as ReactElement<Record<string, unknown>>).props;
  if (nodo.type === tipo) return props.icono as string;
  return Object.values(props).map((v) => iconoDe(v as ReactNode, tipo)).find(Boolean);
}

describe('el ícono elegido en Ajustes', () => {
  it.each([
    ['tierra', '/reservas/icono-apple.png'],
    ['ele', '/reservas/icono-apple-ele.png'],
  ])('con «%s» guardado, cada pantalla enseña ese', async (icono, apple) => {
    await db.insert(setting).values({ key: ICONO_APP_KEY, value: icono });
    expect(iconoDe(await AvisosPage(), ElegirAvisos)).toBe(apple);
    expect(iconoDe(await ElegirAvisosPage(), ElegirAvisos)).toBe(apple);
    expect(iconoDe(await HechaPage({ params: Promise.resolve({ id: 'c' }) }), ReservaHecha)).toBe(apple);
  });

  it('sin elegir, el de inicio', async () => {
    expect(iconoDe(await ElegirAvisosPage(), ElegirAvisos)).toBe('/reservas/icono-apple-marfil-carbon.png');
  });
});

describe('la pieza del ícono (parte D de la 4c)', () => {
  it('la línea fina va por dentro, encima de la imagen, y la imagen llena la caja: no la achica', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { IconoApp } = await import('@/components/alumna/icono-app');
    const html = renderToStaticMarkup(<IconoApp src="/i.png" className="size-7 rounded-[8px]" />);
    // React adelanta la imagen con un <link rel="preload"> al principio.
    const caja = html.match(/<span class="([^"]*)"><img src="\/i\.png" alt="" class="([^"]*)"\/><\/span>$/);
    expect(caja).not.toBeNull();
    const [, deCaja, deImg] = caja!;
    expect(deCaja.split(' ')).toEqual(expect.arrayContaining(['size-7', 'rounded-[8px]', 'overflow-hidden', 'after:shadow-[inset_0_0_0_1px_var(--a-hair)]']));
    expect(deCaja).not.toMatch(/\bsize-11\b|rounded-\[12px\]/);
    expect(deImg).toBe('block size-full');
  });
});

import { eq } from 'drizzle-orm';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, setting } from '@/db/schema';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, makeStudent, makeStudio } from './helpers/booking';
import { tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { buscar } from './helpers/ganchos';

/*
 * Arreglos de U4, duda 6: con «Cobrar en línea» apagado, quien tocó un precio en el sitio web llega a Paquetes con ese
 * paquete señalado y «Pedirlo por WhatsApp» (parte u del dibujo de la compra, U3, versión 1797934498-7a96). Las páginas
 * corren con la base de verdad.
 */

const m = vi.hoisted(() => ({ alumna: { id: '', name: 'Sofía', lastName: 'Martínez' }, cobra: false }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ requireAlumna: async () => m.alumna, getAlumna: async () => (m.alumna.id ? m.alumna : null) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => m.cobra }));
vi.mock('next/navigation', () => ({
  redirect: (a: string) => {
    throw new Error(`a ${a}`);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/paquetes',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn(), revisarCompraAccion: vi.fn() }));

const g = globalThis as unknown as { __lumaDb?: Db };
const { default: ComprarPage } = await import('@/app/alumna/(app)/comprar/page');
const { default: PaquetesPage } = await import('@/app/alumna/(app)/paquetes/page');
const { PaquetesElige } = await import('@/components/alumna/paquetes/elige');
const { VerMovimientos } = await import('@/components/alumna/paquetes/movimientos');
const { TuPaqueteBoleto } = await import('@/components/alumna/paquetes/boleto');
const { PlanesLista } = await import('@/components/alumna/paquetes/planes-lista');
const { PaquetesEligeSenalado } = await import('@/components/alumna/paquetes/elige-senalado');
const { alLlegar, cuantoBajar } = await import('@/components/alumna/paquetes/tarjeta-senalada');
const { mensajePedirPaquete, pedirEnPago, pedirPaquetes } = await import('@/lib/alumna/escribenos');
const { planFrom, planPedido } = await import('@/lib/alumna/plan');

const WA = '529984078307';
const chat = (texto: string) => `https://wa.me/${WA}?text=${encodeURIComponent(texto)}`;
const ESCRIBENOS = '/cuenta/escribenos';

const plan = (id: string, name: string, classes: number | null, o: { isTrial?: boolean; recommended?: boolean } = {}) =>
  planFrom({ id, key: `k${id}`, name, subtitle: '', priceCents: 210000, classes, validityDays: 30, isTrial: false, recommended: false, ...o });
const PLANES = [plan('s', 'Clase suelta', 1), plan('d', '12 clases', 12, { recommended: true }), plan('z', '16 clases', 16)];

let db: Db;
async function abre() {
  db = await createTestDb();
  g.__lumaDb = db;
  await makeStudio(db);
  m.alumna.id = await makeStudent(db);
  m.cobra = false;
  await db.insert(setting).values({ key: 'contacto', value: SEED_SETTINGS.contacto });
}
afterAll(() => {
  g.__lumaDb = undefined;
});

type Param = string | string[] | undefined;
const comprar = (q: Record<string, Param>) => ComprarPage({ searchParams: Promise.resolve(q) }).then(() => 'se queda', (e: Error) => e.message);
/** Lo que pinta Paquetes: las tarjetas de celular y lo de computadora. */
async function paquetes(q: Record<string, Param>) {
  const arbol = await PaquetesPage({ searchParams: Promise.resolve(q) });
  const de = (tipo: unknown) => buscar(arbol, (e) => e.type === tipo)?.props ?? null;
  return { lista: de(PlanesLista), senalado: de(PaquetesEligeSenalado), elige: de(PaquetesElige), boleto: de(TuPaqueteBoleto), movimientos: de(VerMovimientos) };
}

describe('El paquete de `?paquete=`', () => {
  it('por su id o por su clave; repetido, vacío o que no está, ninguno', () => {
    expect(planPedido(PLANES, 'd')).toBe(PLANES[1]);
    expect(planPedido(PLANES, 'kd')).toBe(PLANES[1]);
    for (const v of [undefined, '', 'KD', 'no-existe', ['kd'], ['kd', 'ks']]) expect(planPedido(PLANES, v), String(v)).toBeNull();
  });
});

describe('/comprar con «Cobrar en línea» apagado', () => {
  beforeEach(abre);
  it('pasa el paquete a Paquetes, escrito para la dirección; sin él, o repetido, como siempre', async () => {
    expect(await comprar({ paquete: '12' })).toBe('a /paquetes?paquete=12');
    expect(await comprar({ paquete: 'a&de=mis-clases' })).toBe('a /paquetes?paquete=a%26de%3Dmis-clases');
    expect(await comprar({ paquete: '12', clase: 'x' })).toBe('a /paquetes?paquete=12');
    for (const q of [{}, { paquete: '' }, { paquete: ['12', '3'] }]) expect(await comprar(q)).toBe('a /paquetes');
  });
});

describe('Paquetes con uno señalado', () => {
  beforeEach(abre);

  it('por su clave o por su id: la tarjeta y la ficha de ese, con su mensaje', async () => {
    const { id } = await tipoDe(db, '3');
    for (const paquete of ['3', id]) {
      const p = await paquetes({ paquete });
      expect(p.lista?.senal).toEqual({ typeId: id, href: chat('Hola, soy Sofía Martínez. Quiero comprar el paquete 3 clases.') });
      expect(p.senalado?.abre).toBe(id);
      expect(p.elige).toBeNull();
      // Cada ficha con lo suyo, por si toca otra; la muestra se pide en el estudio y no lleva botón.
      const doce = await tipoDe(db, '12');
      const muestra = await tipoDe(db, 'muestra');
      const pedir = p.senalado?.pedir as Record<string, string>;
      expect(pedir[doce.id]).toBe(chat('Hola, soy Sofía Martínez. Quiero comprar el paquete 12 clases.'));
      expect(Object.keys(pedir)).toHaveLength(3);
      expect(pedir[muestra.id]).toBeUndefined();
    }
  });

  it('escondido, la muestra, repetido o que no existe: Paquetes como siempre, sin señalar ni liga', async () => {
    const tres = await tipoDe(db, '3');
    const muestra = await tipoDe(db, 'muestra');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    for (const paquete of [undefined, '', '3', tres.id, 'muestra', muestra.id, 'no-existe', ['12', '3'], ['12']]) {
      const p = await paquetes({ paquete });
      expect(Object.keys(p.lista!), String(paquete)).toEqual(['plans']);
      expect(Object.keys(p.elige!), String(paquete)).toEqual(['plans']);
      expect(p.senalado, String(paquete)).toBeNull();
    }
  });

  it('«Ver movimientos» y su cierre conservan el señalado, también si llegó desde Mis clases; sin él, como siempre', async () => {
    await grantPackage(db, SISTEMA, { studentId: m.alumna.id, typeKey: '12' }, new Date());
    const ligas = async (q: Record<string, Param>) => {
      const p = await paquetes({ ...q, ver: 'movimientos' });
      return [(p.boleto?.vista as { pie: { href: string }[] }).pie[0].href, p.movimientos?.volver];
    };
    expect(await ligas({})).toEqual(['/paquetes?ver=movimientos', '/paquetes']);
    expect(await ligas({ de: 'mis-clases' })).toEqual(['/paquetes?ver=movimientos&de=mis-clases', '/paquetes?de=mis-clases']);
    expect(await ligas({ paquete: '3' })).toEqual(['/paquetes?ver=movimientos&paquete=3', '/paquetes?paquete=3']);
    expect(await ligas({ paquete: 'no-existe' })).toEqual(['/paquetes?ver=movimientos', '/paquetes']);
    expect(await ligas({ paquete: '3', de: 'mis-clases' })).toEqual(['/paquetes?ver=movimientos&de=mis-clases&paquete=3', '/paquetes?de=mis-clases&paquete=3']);
  });

  it('con el cobro encendido, el parámetro no cambia nada', async () => {
    m.cobra = true;
    const p = await paquetes({ paquete: '12' });
    expect([p.lista, p.senalado, p.elige]).toEqual([null, null, null]);
  });

  it('sin WhatsApp en Datos del estudio, lleva a Escríbenos', async () => {
    await db.update(setting).set({ value: { ...SEED_SETTINGS.contacto, whatsapp: '' } }).where(eq(setting.key, 'contacto'));
    const p = await paquetes({ paquete: '12' });
    expect((p.lista?.senal as { href: string }).href).toBe(ESCRIBENOS);
    expect(new Set(Object.values(p.senalado?.pedir as Record<string, string>))).toEqual(new Set([ESCRIBENOS]));
  });
});

describe('El mensaje', () => {
  it('con su nombre y, sin él, como los demás mensajes', () => {
    expect(mensajePedirPaquete('Sofía Martínez', '12 clases')).toBe('Hola, soy Sofía Martínez. Quiero comprar el paquete 12 clases.');
    expect(mensajePedirPaquete('  ', '12 clases')).toBe('Hola. Quiero comprar el paquete 12 clases.');
  });
  it('en Pago, con el correo que Conekta no acepta, nombra también su clase (Parte zk)', () => {
    const ahora = new Date('2026-12-09T14:00:00Z');
    const hoy = new Date('2026-12-09T15:00:00Z');
    expect(mensajePedirPaquete('Sofía Martínez', '12 clases', hoy, ahora)).toBe('Hola, soy Sofía Martínez. Quiero comprar el paquete 12 clases, para mi clase de hoy a las 10:00 AM.');
    expect(pedirEnPago({ texto: '', digits: WA }, { name: 'Sofía', lastName: 'Martínez' }, '12 clases', hoy, ahora)).toEqual({
      conClase: chat('Hola, soy Sofía Martínez. Quiero comprar el paquete 12 clases, para mi clase de hoy a las 10:00 AM.'),
      sinClase: chat('Hola, soy Sofía Martínez. Quiero comprar el paquete 12 clases.'),
    });
    expect(pedirEnPago(null, { name: 'Sofía', lastName: 'Martínez' }, '12 clases', hoy, ahora)).toBeNull();
  });
  it('sin apellido no deja un espacio de más', () => {
    expect(pedirPaquetes({ digits: WA }, { name: 'Sofía', lastName: '' }, [PLANES[1]])).toEqual({ d: chat('Hola, soy Sofía. Quiero comprar el paquete 12 clases.') });
    expect(pedirPaquetes(null, { name: 'Sofía', lastName: '' }, [PLANES[1]])).toEqual({ d: ESCRIBENOS });
  });
});

describe('La tarjeta señalada (celular y tableta)', () => {
  const html = (href: string) => renderToStaticMarkup(<PlanesLista plans={PLANES} senal={{ typeId: 'd', href }} />);
  const deTarjetas = (h: string) => h.match(/<li[\s\S]*?<\/li>/g)!;

  it('solo ella lleva `aria-current`, el contorno y la liga; las demás, idénticas a hoy', () => {
    const con = deTarjetas(html(chat('x')));
    const sin = deTarjetas(renderToStaticMarkup(<PlanesLista plans={PLANES} />));
    expect(con).toHaveLength(3);
    expect([con[0], con[2]]).toEqual([sin[0], sin[2]]);
    expect(con[1]).toMatch(/^<li[^>]*aria-current="true"/);
    expect(con[1]).toMatch(/^<li[^>]*border-ink/);
    expect(con[1]).toContain('Recomendado');
    expect(con[1]).not.toContain('role="radio"');
    expect(sin.join('')).not.toMatch(/aria-current|WhatsApp/);
  });
  it('la liga: su texto, su nombre accesible y a dónde va', () => {
    const wa = html(chat('hola'));
    expect(wa).toMatch(/<a [^>]*aria-label="Pedir 12 clases por WhatsApp"[^>]*><span>Pedirlo por WhatsApp<\/span><\/a>/);
    expect(wa).toContain(`href="${chat('hola')}" target="_blank" rel="noreferrer"`);
    const sin = html(ESCRIBENOS);
    expect(sin).toContain(`href="${ESCRIBENOS}"`);
    expect(sin).not.toContain('target="_blank"');
  });
});

describe('Cuánto baja la página', () => {
  // Medidas del dibujo: a 390 × 844 lo que se ve mide 726 y «12 clases» va de 496 a 616.
  it('si ya se ve entera, con 24 de aire, no se mueve; si no, al centro', () => {
    expect(cuantoBajar({ top: 496, bottom: 616 }, 726)).toBe(0);
    expect(cuantoBajar({ top: 24, bottom: 702 }, 726)).toBe(0);
    expect(cuantoBajar({ top: 583, bottom: 703 }, 726)).toBe(280);
    expect(cuantoBajar({ top: 10, bottom: 130 }, 726)).toBe(-293);
  });
  it('en la app, con paquete vigente, cabe donde el dibujo baja: lo medido en las fotos (la barra flota a 12 y mide 68)', () => {
    const barra = (alto: number) => alto - 12 - 68;
    // 360 × 740, «12 clases»: acaba en 606 y tiene hasta 636. 390 × 844, «16 clases»: acaba en 694 y tiene hasta 740.
    expect(cuantoBajar({ top: 488, bottom: 606 }, barra(740))).toBe(0);
    expect(cuantoBajar({ top: 576, bottom: 694 }, barra(844))).toBe(0);
    // Las mismas, con la ventana que deja la barra del navegador: ya no caben y bajan al centro.
    expect(cuantoBajar({ top: 488, bottom: 606 }, barra(640))).toBe(267);
    expect(cuantoBajar({ top: 576, bottom: 694 }, barra(664))).toBe(343);
  });
});

describe('Al llegar', () => {
  let hoja = false;
  let cambio: () => void = () => undefined;
  const oyentes = new Map<string, () => void>();
  const sueltos: (() => void)[] = [];
  const cuadros = () => {
    while (sueltos.length) sueltos.shift()!();
  };
  beforeEach(() => {
    hoja = false;
    cambio = () => undefined;
    oyentes.clear();
    sueltos.length = 0;
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => sueltos.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.stubGlobal('document', { body: {}, querySelector: () => (hoja ? {} : null) });
    vi.stubGlobal('window', { addEventListener: (n: string, f: () => void) => oyentes.set(n, f), removeEventListener: (n: string) => oyentes.delete(n) });
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(f: () => void) {
          cambio = f;
        }
        observe() {}
        disconnect() {
          cambio = () => undefined;
        }
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sin ninguna hoja encima, una vez', () => {
    const f = vi.fn();
    alLlegar(f);
    cuadros();
    cambio();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('con una hoja encima («Crea tu contraseña»), al cerrarse', () => {
    const f = vi.fn();
    hoja = true;
    alLlegar(f);
    cuadros();
    oyentes.get('pointerdown')!(); // la ✕ de la hoja
    expect(f).not.toHaveBeenCalled();
    hoja = false;
    cambio();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('en cuanto ella toca la página, ya no se mueve sola', () => {
    const f = vi.fn();
    alLlegar(f);
    cuadros();
    oyentes.get('pointerdown')!();
    hoja = true;
    cambio();
    hoja = false;
    cambio();
    expect(f).toHaveBeenCalledTimes(1);
    expect(oyentes.size).toBe(0);
  });
});

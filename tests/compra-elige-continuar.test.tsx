import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/comprar',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn() }));

import type { ClaseElige, DatosElige, EstadoElige } from '@/components/alumna/compra/elige-paquete';
import { EligeCelular } from '@/components/alumna/compra/elige-paquete-celular';
import { claseSirve, conCambios, continuarCompra, selPcVivo, type CambioContinuar } from '@/components/alumna/compra/elige-reglas';
import { siguienteVentaId, type VentaId } from '@/components/alumna/compra/use-venta-id';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import type { ActionResult } from '@/lib/action-result';
import type { Clase } from '@/lib/alumna/clase';
import { planFrom } from '@/lib/alumna/plan';
import type { CompraEmpezada } from '@/lib/compra/empezar';
import type { OpcionCompra } from '@/lib/compra/opciones';

/*
 * «Continuar» de Elige tu paquete (T2, arreglos de su revisión): la función pura que usa la pantalla con la acción simulada,
 * y lo que pinta con lo que trae (`paquete_cambio`), más el teclado de las tarjetas y la tarjeta de detalle de computadora.
 */

const tipo = (id: string, name: string, priceCents: number, classes: number | null, validityDays: number, recommended = false) => ({
  id,
  key: id,
  name,
  subtitle: '',
  priceCents,
  classes,
  validityDays,
  isTrial: false,
  recommended,
});
const TIPOS = [
  tipo('00000000-0000-4000-8000-000000000008', '8 clases', 145000, 8, 30),
  tipo('00000000-0000-4000-8000-000000000012', '12 clases', 210000, 12, 30, true),
  tipo('00000000-0000-4000-8000-000000000016', '16 clases', 265000, 16, 45),
];
const [OCHO, DOCE, DIECISEIS] = TIPOS.map((t) => t.id);
const opcion = (t: (typeof TIPOS)[number]): OpcionCompra => ({ typeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, priceCents: t.priceCents, sirveParaClase: true, empiezaEnFila: false });
const DOCE_OP = opcion(TIPOS[1]);
const CLASE = { id: '11111111-1111-4111-8111-111111111111', startsAt: '2026-11-30T15:00:00.000Z', reformerId: '22222222-2222-4222-8222-222222222222' } as ClaseElige;

const datos = (cambia: Partial<DatosElige> = {}): DatosElige => ({
  plans: TIPOS.map(planFrom),
  opciones: TIPOS.map(opcion),
  clase: null,
  whatsappMuestra: null,
  escribirUrl: null,
  madre: { href: '/paquetes', nombre: 'Paquetes' },
  ahora: '2026-11-30T14:00:00.000Z',
  reglas: { llegaMinutosAntes: 10, cancelarHoras: 6 },
  ...cambia,
});
const estado = (cambia: Partial<EstadoElige> = {}): EstadoElige => ({ selCel: null, selPc: null, ocupado: false, falla: null, hoja: null, ...cambia });
const acciones = { elegirCel: vi.fn(), elegirPc: vi.fn(), continuar: vi.fn(), cerrarHoja: vi.fn(), soloPaquete: vi.fn() };

type Respuesta = ActionResult<CompraEmpezada>;
const empezo = (saleId: string): Respuesta => ({ ok: true, data: { ok: true, saleId } as CompraEmpezada });
const noEmpezo = (motivo: string, extra: object = {}): Respuesta => ({ ok: true, data: { ok: false, motivo, ...extra } as unknown as CompraEmpezada });

/** La pantalla de mentiras: lo que pone `continuarCompra`, y una `ventaId` como la de `useVentaId` (la misma elección, el mismo id). */
function pantalla(responde: (n: number) => Promise<Respuesta>) {
  let venta: VentaId | null = null;
  let n = 0;
  const cambios: CambioContinuar[] = [];
  const e = {
    pedir: vi.fn<(p: unknown) => Promise<Respuesta>>(() => responde(++n)),
    conTope: <T,>(p: Promise<T>) => p,
    irACompra: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    poner: (c: CambioContinuar) => cambios.push(c),
  };
  const candado = { current: false };
  const tocar = (o: OpcionCompra | null = DOCE_OP, clase: ClaseElige | null = null) =>
    continuarCompra(
      {
        o,
        clase,
        candado,
        ventaId: () => {
          venta = siguienteVentaId(venta, { typeId: o?.typeId ?? '', classId: clase?.id, reformerId: clase?.reformerId ?? undefined });
          return venta.id;
        },
      },
      e,
    );
  const ventaIds = () => e.pedir.mock.calls.map((c) => (c[0] as { ventaId: string }).ventaId);
  const juntos = () => Object.assign({}, ...cambios) as CambioContinuar;
  return { e, tocar, cambios, candado, ventaIds, juntos };
}

describe('«Continuar» (continuarCompra)', () => {
  it('el doble toque pide una sola vez, y el segundo intento (tras sin red) manda el mismo ventaId', async () => {
    const p = pantalla(async (n) => (n === 1 ? Promise.reject(new Error('sin red')) : empezo('venta-1')));
    await Promise.all([p.tocar(), p.tocar()]);
    expect(p.e.pedir).toHaveBeenCalledTimes(1);
    expect(p.juntos().falla).toEqual({ tipo: 'red' });
    await p.tocar();
    expect(p.e.pedir).toHaveBeenCalledTimes(2);
    const [a, b] = p.ventaIds();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(b).toBe(a);
    expect(p.e.irACompra).toHaveBeenCalledWith('venta-1');
  });

  it('`ir` → irACompra y la pantalla sigue ocupada (no se vuelve a tocar)', async () => {
    const p = pantalla(async () => empezo('venta-9'));
    await p.tocar();
    expect(p.e.irACompra).toHaveBeenCalledWith('venta-9');
    expect(p.juntos().ocupado).toBe(true);
    await p.tocar();
    expect(p.e.pedir).toHaveBeenCalledTimes(1);
  });

  it('`paquete_cambio`: el precio nuevo, sin hoja, y la página se vuelve a leer', async () => {
    const nuevo = { ...DOCE_OP, priceCents: 220000 };
    const p = pantalla(async () => noEmpezo('paquete_cambio', { nuevo }));
    await p.tocar();
    expect(p.juntos()).toMatchObject({ precioNuevo: nuevo, ocupado: false });
    expect(p.cambios.some((c) => c.hoja)).toBe(false);
    expect(p.e.refresh).toHaveBeenCalledTimes(1);
  });

  it('`lugar_tomado` con clase: al salón con `?tomado=1`', async () => {
    const p = pantalla(async () => noEmpezo('lugar_tomado'));
    await p.tocar(DOCE_OP, CLASE);
    expect(p.e.replace).toHaveBeenCalledWith(`/clase/${CLASE.id}?tomado=1`);
    expect(p.e.pedir.mock.calls[0][0]).toMatchObject({ classId: CLASE.id, reformerId: CLASE.reformerId, vio: { startsAt: CLASE.startsAt } });
  });

  it('`muchas_compras`: el error de muchos intentos', async () => {
    const p = pantalla(async () => noEmpezo('muchas_compras'));
    await p.tocar();
    expect(p.juntos()).toMatchObject({ falla: { tipo: 'muchos' }, ocupado: false });
  });

  it('`no_se_vende` y `algo_cambio` → recargar, sin texto', async () => {
    for (const motivo of ['no_se_vende', 'algo_cambio']) {
      const p = pantalla(async () => noEmpezo(motivo));
      await p.tocar();
      expect(p.e.refresh, motivo).toHaveBeenCalledTimes(1);
      expect(p.cambios.some((c) => c.falla), motivo).toBe(false);
    }
  });

  it('`clase_llena`: la hoja', async () => {
    const p = pantalla(async () => noEmpezo('clase_llena'));
    await p.tocar(DOCE_OP, CLASE);
    expect(p.juntos().hoja).toBe('clase_llena');
  });

  it('`clase_cerrada` (cerró con la página abierta): su hoja, sin ir a Pago, y se puede volver a tocar', async () => {
    const p = pantalla(async () => noEmpezo('clase_cerrada'));
    await p.tocar(DOCE_OP, CLASE);
    expect(p.juntos()).toMatchObject({ hoja: 'clase_cerrada', ocupado: false });
    expect(p.cambios.some((c) => c.falla)).toBe(false);
    expect(p.e.irACompra).not.toHaveBeenCalled();
    expect(p.candado.current).toBe(false);
  });

  it('sin paquete marcado no pide nada', async () => {
    const p = pantalla(async () => empezo('x'));
    await p.tocar(null);
    expect(p.e.pedir).not.toHaveBeenCalled();
  });
});

describe('lo que pinta con el precio nuevo (conCambios)', () => {
  it('el botón y la tarjeta dicen el precio nuevo', () => {
    const d = conCambios(datos(), { [DOCE]: { ...DOCE_OP, priceCents: 220000 } });
    const html = renderToStaticMarkup(<EligeCelular datos={d} estado={estado({ selCel: DOCE })} acciones={acciones} />);
    expect(html).toContain('Continuar · $2,200');
    expect(html).toContain('$2,200');
    expect(html).not.toContain('$2,100');
    expect(d.plans.find((p) => p.id === DOCE)).toMatchObject({ price: '$2,200', perClassLabel: '$183', recommended: true, name: '12 clases' });
  });
  it('sin cambios, las mismas', () => {
    const d0 = datos();
    expect(conCambios(d0, {})).toEqual(d0);
  });
});

describe('computadora tras recargar (selPcVivo)', () => {
  it('si el marcado ya no se vende, el recomendado; sin recomendado, el primero', () => {
    const d = datos();
    expect(selPcVivo(d, DIECISEIS)).toBe(DIECISEIS);
    expect(selPcVivo(d, 'ya-no-esta')).toBe(DOCE);
    expect(selPcVivo(d, null)).toBe(DOCE);
    expect(selPcVivo(datos({ plans: [TIPOS[0], TIPOS[2]].map(planFrom), opciones: [TIPOS[0], TIPOS[2]].map(opcion) }), DOCE)).toBe(OCHO);
    expect(selPcVivo(datos({ plans: [], opciones: [] }), DOCE)).toBeNull();
  });
});

describe('la clase que sí cuenta (claseSirve)', () => {
  const clase = (razon: Clase['razon'], pagando = false) => ({ razon, ...(pagando ? { pagando: {} } : {}) }) as Clase;
  it('quito, empezo, cerro, abre y mia: como sin clase, salvo con su lugar apartado', () => {
    for (const r of ['quito', 'empezo', 'cerro', 'abre', 'mia'] as const) {
      expect(claseSirve(clase(r)), r).toBe(false);
      expect(claseSirve(clase(r, true)), r).toBe(true);
    }
    expect(claseSirve(clase(null))).toBe(true);
    expect(claseSirve(clase('llena'))).toBe(true);
  });
});

describe('las tarjetas de celular como opciones: un solo tabulador', () => {
  const plans = TIPOS.map(planFrom);
  const eleccion = { onSel: vi.fn(), ocupado: false, noAlcanza: () => false, aria: 'Paquetes', noAlcanzaTexto: '' };
  const tabs = (html: string) => [...html.matchAll(/role="radio"[^>]*?tabindex="(-?\d)"/g)].map((m) => m[1]);
  it('sin marcar, la primera; marcada, la suya', () => {
    expect(tabs(renderToStaticMarkup(<PlanesLista plans={plans} eleccion={{ ...eleccion, sel: null }} />))).toEqual(['0', '-1', '-1']);
    expect(tabs(renderToStaticMarkup(<PlanesLista plans={plans} eleccion={{ ...eleccion, sel: DIECISEIS }} />))).toEqual(['-1', '-1', '0']);
  });
  it('Paquetes (sin elección) no cambia: ni radios ni tabindex', () => {
    const html = renderToStaticMarkup(<PlanesLista plans={plans} />);
    expect(html).not.toContain('tabindex');
    expect(html).not.toContain('role="radio"');
  });
});

describe('las fichas y la tarjeta de detalle de computadora', () => {
  const plans = TIPOS.map(planFrom);
  const eleccion = { sel: DOCE, onSel: vi.fn(), ocupado: false, noAlcanza: () => false, noAlcanzaTexto: '', accion: null };
  it('con elección: renglones de 21 (14 × 1,5, como el dibujo) y la opacidad en 200 ms', () => {
    const html = renderToStaticMarkup(<PaquetesElige plans={plans} eleccion={eleccion} />);
    expect(html).toContain('leading-[1.5]');
    expect(html).toContain('duration-[300ms,300ms,300ms,200ms]');
  });
  it('Paquetes, como siempre', () => {
    const html = renderToStaticMarkup(<PaquetesElige plans={plans} />);
    expect(html).not.toContain('leading-[1.5]');
    expect(html).not.toContain('duration-[300ms');
  });
});

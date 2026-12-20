import { vi } from 'vitest';
import type { Provider } from '@/db/schema';
import { FirmaInvalidaError, sinOrigenes, type AvisoNormalizado, type Capacidades, type Conductor } from '@/lib/pagos/tipos';

/*
 * Una pasarela de mentira para las pruebas del aviso y del reloj (E3, E5): cada método es un `vi.fn` que la prueba
 * cambia. El aviso es el `AvisoNormalizado` en JSON; el encabezado `x-firma: mala` es una firma que no vale.
 */
export const FIRMA_MALA = 'mala';
export const CAPACIDADES_FALSAS: Capacidades = {
  embebido: true, applePay: false, googlePay: false, meses: false, spei: true, link: true, huellaTarjeta: false, reembolsoParcial: true,
  ventanaClaveHoras: 24, reintentoMismoCobro: false, origenes: sinOrigenes(), modo: 'prueba',
};

/** Del JSON a un aviso: `cobradoEn` viene como texto. */
function leer(raw: unknown): AvisoNormalizado {
  const a = raw as Omit<AvisoNormalizado, 'cobradoEn'> & { cobradoEn: string | null };
  return { ...a, cobradoEn: a.cobradoEn ? new Date(a.cobradoEn) : null };
}

export function nuevoConductorFalso(proveedor: Provider = 'simulado') {
  return {
    proveedor,
    capacidades: vi.fn<Conductor['capacidades']>(() => CAPACIDADES_FALSAS),
    crearCobro: vi.fn<Conductor['crearCobro']>(async (p) => ({ referencia: `ch_${p.pagoId.slice(0, 8)}`, pantalla: { tipo: 'redirigir', url: `https://pasarela.falsa/${p.pagoId}` } })),
    pantallaDeCobro: vi.fn<Conductor['pantallaDeCobro']>(async (referencia, volverA) => ({ tipo: 'redirigir', url: `https://pasarela.falsa/${referencia}?volver=${encodeURIComponent(volverA)}` })),
    consultarCobro: vi.fn<Conductor['consultarCobro']>(async () => ({ estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null })),
    cancelarCobro: vi.fn<Conductor['cancelarCobro']>(async () => true),
    reembolsar: vi.fn<Conductor['reembolsar']>(async () => ({ estado: 'pendiente', referencia: null, codigoFallo: null })),
    consultarReembolso: vi.fn<Conductor['consultarReembolso']>(async () => ({ estado: 'no_existe', referencia: null, codigoFallo: null })),
    leerAviso: vi.fn<Conductor['leerAviso']>((cuerpo, encabezados) => {
      if (encabezados.get('x-firma') === FIRMA_MALA) throw new FirmaInvalidaError();
      try {
        return leer(JSON.parse(cuerpo));
      } catch {
        throw new FirmaInvalidaError();
      }
    }),
    traducirAviso: vi.fn<Conductor['traducirAviso']>((raw) => leer(raw)),
  } satisfies Conductor;
}
export type ConductorFalso = ReturnType<typeof nuevoConductorFalso>;

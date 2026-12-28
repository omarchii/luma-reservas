import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASE_CONEKTA, ConektaError, VERSION_CONEKTA, conductorConekta, type ConfigConekta } from '@/lib/pagos/conekta';
import { pagosFromEnv } from '@/lib/pagos/entorno';
import type { PedidoCobro } from '@/lib/pagos/tipos';

// Habla con la cuenta de PRUEBA de Conekta. Solo en la computadora del usuario, con CONEKTA_SANDBOX=1 y las llaves en
// .env.conekta-prueba (ignorado por git). Nunca en la CI: el repo es público.
const ACTIVA = process.env.CONEKTA_SANDBOX === '1';
if (ACTIVA) {
  if (process.env.CI) throw new Error('La prueba con la cuenta de prueba de Conekta nunca corre en la CI.');
  const archivo = join(process.cwd(), '.env.conekta-prueba');
  if (existsSync(archivo)) process.loadEnvFile(archivo);
}

function config(o: Partial<ConfigConekta> = {}): ConfigConekta {
  const c = pagosFromEnv({ ...process.env, PAYMENTS_PROVIDER: 'conekta', CONEKTA_PANTALLA: undefined }).conekta;
  if (!c || c.modo !== 'prueba') throw new Error('Solo corre con las llaves de prueba y CONEKTA_MODO=prueba.');
  return { ...c, ...o };
}
const pedido = (o: Partial<PedidoCobro> = {}): PedidoCobro => ({
  pagoId: randomUUID(),
  montoCents: 12345, // monto inventado: el modo de prueba no cobra
  alumna: { id: 'q4a', nombre: 'Prueba Q4a’ 🌸', correo: 'pruebas@example.com', telefono: '+525555555555' }, // inventados: van al aviso guardado (Paso 3b)
  descripcion: 'Prueba Q4a',
  vence: new Date(Date.now() + 30 * 60_000),
  forma: 'tarjeta',
  volverA: 'https://example.com/compra/q4',
  ...o,
});
/** La orden como la da Conekta, para anotar en el estado su forma real (sin llaves ni datos de nadie). */
async function ordenCruda(referencia: string) {
  const r = await fetch(`${BASE_CONEKTA}/orders/${referencia}`, { headers: { Accept: VERSION_CONEKTA, Authorization: `Bearer ${config().llavePrivada}` } });
  return (await r.json()) as Record<string, unknown>;
}

describe.skipIf(!ACTIVA)('Conekta, cuenta de prueba (Q4a)', () => {
  it('crea la orden embebida; la misma clave da la misma orden; la pieza se vuelve a pedir igual', async () => {
    const c = conductorConekta(config());
    const p = pedido();
    const a = await c.crearCobro(p);
    expect(a.referencia).toMatch(/^ord_/);
    expect(a.pantalla).toMatchObject({ tipo: 'embebido', datos: { locale: 'es' } });
    expect((await c.crearCobro(p)).referencia).toBe(a.referencia); // Idempotency-Key = id del pago
    expect(await c.pantallaDeCobro(a.referencia, p.volverA)).toEqual(a.pantalla);
    expect(await c.consultarCobro({ referencia: a.referencia, pagoId: p.pagoId })).toMatchObject({ estado: 'pendiente', montoCents: 12345, moneda: 'MXN' });
    const o = await ordenCruda(a.referencia);
    console.info('Q4 · orden recién creada:', { payment_status: o.payment_status, livemode: o.livemode, expires_at: o.expires_at, checkout: Object.keys((o.checkout ?? {}) as object) });
  }, 30_000);

  it('cancelar: true; queda fallido; cancelar otra vez: true, sin volver a cancelar', async () => {
    const c = conductorConekta(config());
    const p = pedido();
    const { referencia } = await c.crearCobro(p);
    expect(await c.cancelarCobro(referencia)).toBe(true);
    expect(await c.consultarCobro({ referencia, pagoId: p.pagoId })).toMatchObject({ estado: 'fallido' });
    expect(await c.cancelarCobro(referencia)).toBe(true);
    const o = await ordenCruda(referencia);
    console.info('Q4 · orden cancelada:', { payment_status: o.payment_status, checkout: (o.checkout as { status?: unknown } | null)?.status });
  }, 30_000);

  it('redirigido: la dirección es de Conekta', async () => {
    const { pantalla } = await conductorConekta(config({ pantalla: 'redirigido' })).crearCobro(pedido());
    expect(pantalla.tipo).toBe('redirigir');
    if (pantalla.tipo === 'redirigir') expect(new URL(pantalla.url).hostname).toMatch(/(^|\.)conekta\.com$/);
  }, 30_000);

  it('un vencimiento a menos de 5 minutos lo rechaza Conekta (investigación, renglón 11)', async () => {
    // Con el reloj del conductor atrasado: si no, su propia guardia de los 5 minutos no deja llegar a Conekta.
    await expect(conductorConekta(config(), { ahora: () => new Date(Date.now() - 3_600_000) }).crearCobro(pedido({ vence: new Date(Date.now() + 2 * 60_000) }))).rejects.toBeInstanceOf(ConektaError);
  }, 30_000);

  it('una orden que no existe: lanza (un 404 no es «no pagada»)', async () => {
    // Con referencia, un 404 lanza y cuenta como sin respuesta (revisión «Dinero: nunca suponer», hallazgo 5): se anota su código.
    await expect(conductorConekta(config()).consultarCobro({ referencia: 'ord_NoExiste000000000' })).rejects.toThrow();
  }, 30_000);

  it('GET /orders/{id} trae sus cargos dentro (revisión, hallazgo 22): se anota su forma', async () => {
    const { referencia } = await conductorConekta(config()).crearCobro(pedido());
    const o = await ordenCruda(referencia);
    console.info('Q4a · ¿la orden trae charges?', { tieneCharges: 'charges' in o, forma: Object.keys((o.charges ?? {}) as object) });
    // Si falla: los cargos no vienen en la orden y Q2 suma su consulta antes de traducir (ver el comentario de estadoDeOrden).
    expect('charges' in o).toBe(true);
  }, 30_000);

  // Punto 4 de la lista: con el reto del banco abierto en la pieza, CONEKTA_ORDEN=<ord_…> y CONEKTA_ESPERA=en_proceso.
  it.skipIf(!process.env.CONEKTA_ORDEN)('consulta la orden que se le dé y la compara con lo esperado', async () => {
    const ref = process.env.CONEKTA_ORDEN!;
    const estado = await conductorConekta(config()).consultarCobro({ referencia: ref });
    const o = await ordenCruda(ref);
    const cargos = ((o.charges as { data?: { status?: unknown }[] } | undefined)?.data ?? []).map((x) => x.status);
    console.info('Q4a · orden dada:', { payment_status: o.payment_status, cargos, traducida: estado.estado, cobradoEn: estado.cobradoEn });
    if (process.env.CONEKTA_ESPERA) expect(estado.estado).toBe(process.env.CONEKTA_ESPERA);
  }, 30_000);

  // Punto 8: con CONEKTA_PAGO y CONEKTA_VENCE fijos, se corre al empezar y a los 61 minutos; las dos veces debe salir la misma orden.
  it.skipIf(!process.env.CONEKTA_PAGO || !process.env.CONEKTA_VENCE)('misma clave: el mismo pago da la misma orden (se corre dos veces)', async () => {
    const { referencia } = await conductorConekta(config()).crearCobro(pedido({ pagoId: process.env.CONEKTA_PAGO!, vence: new Date(process.env.CONEKTA_VENCE!) }));
    console.info('Q4a · misma clave:', { hora: new Date().toISOString(), referencia });
  }, 30_000);
});

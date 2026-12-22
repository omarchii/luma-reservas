import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { CAJA_METHODS, folioCounter, setting } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { filaBloqueada } from '@/lib/compra/encender';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { MODOS_IVA, type ModoIva } from '@/lib/dinero/iva';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY, getReglasDinero, reglasDineroDe, reglasDineroSchema, type ReglasDinero } from '@/lib/dinero/reglas';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { fullAddress } from '@/lib/settings/address';
import { getSetting } from '@/lib/settings/service';
import type { FormaCaja } from './tipos';

/*
 * Ajustes › Cobros y recibos (3c, S6; dibujo parte I y `xf-prefijo`). Escribe los grupos `caja`, `iva` y `recibo` de la
 * misma fila que «Cobro en línea» (`reglasDinero`, que escribe `enLinea`): las dos la bloquean con `filaBloqueada` y mezclan
 * sobre lo ya bloqueado, así ninguna borra lo de la otra. Lo ya emitido no cambia: cada recibo guarda su copia.
 */

export type HojaCobros = 'formas' | 'terminal' | 'iva' | 'fiscal' | 'folio';
export type CobrosYRecibos = {
  /** Las encendidas, en el orden de siempre y nunca vacía. Si la de una venta no está aquí, está apagada. */
  formas: FormaCaja[]; terminal: string; iva: { modo: ModoIva; tasa: number }; fiscal: { razonSocial: string; rfc: string };
  /** Cómo empieza el número de los recibos y cuál es el que sigue: la pantalla lo escribe con `formatoFolio` («L-0051»). Leerlo no lo aparta. */
  prefijo: string; siguiente: number;
  /** El nombre y la dirección que salen en el recibo, para la muestra. */
  estudio: { nombre: string; direccion: string[] };
  marcas: Record<HojaCobros, string>;
};
/** Un cambio a la vez, uno por hoja del dibujo, con la marca de lo que esa hoja enseñó. */
export type CambioCobros = { marca: string } & (
  | { hoja: 'formas'; formas: FormaCaja[] }
  | { hoja: 'terminal'; terminal: string }
  | { hoja: 'iva'; modo: ModoIva; tasa: number }
  | { hoja: 'fiscal'; razonSocial: string; rfc: string }
  | { hoja: 'folio'; prefijo: string });

const DATOS = 'Revisa los datos.';
/** Los topes del dibujo, más cortos que los del esquema de `reglasDinero` (40 y 150). */
const TOPE = { terminal: 24, razonSocial: 80 };

const marca = z.string().min(1).max(200);
const cambioSchema = z.discriminatedUnion('hoja', [
  z.strictObject({ hoja: z.literal('formas'), marca, formas: z.array(z.enum(CAJA_METHODS)).max(CAJA_METHODS.length) }),
  z.strictObject({ hoja: z.literal('terminal'), marca, terminal: z.string().trim() }),
  z.strictObject({ hoja: z.literal('iva'), marca, modo: z.enum(MODOS_IVA), tasa: z.number().int().min(0) }),
  z.strictObject({ hoja: z.literal('fiscal'), marca, razonSocial: z.string().trim(), rfc: z.string().trim() }),
  z.strictObject({ hoja: z.literal('folio'), marca, prefijo: z.string().trim().toUpperCase() }),
]);

/** Lo que guarda cada hoja. De aquí sale su marca y se sabe si «ya está así». La del folio no lleva el número: se mueve con cada venta. */
const deHoja = (r: ReglasDinero): Record<HojaCobros, unknown> => ({
  formas: r.caja.formas,
  terminal: r.caja.nombreTerminal,
  iva: r.iva,
  fiscal: { razonSocial: r.recibo.razonSocial, rfc: r.recibo.rfc },
  folio: r.recibo.prefijoPagos,
});

async function lectura(db: DbOrTx): Promise<CobrosYRecibos> {
  const r = await getReglasDinero(db);
  const [folio] = await db.select({ n: folioCounter.nextNumber }).from(folioCounter).where(eq(folioCounter.kind, 'pago'));
  const d = (await getSetting(db, 'direccion'))?.value ?? SEED_SETTINGS.direccion;
  const h = deHoja(r);
  return {
    formas: [...r.caja.formas], terminal: r.caja.nombreTerminal, iva: { ...r.iva }, fiscal: { razonSocial: r.recibo.razonSocial, rfc: r.recibo.rfc },
    prefijo: r.recibo.prefijoPagos, siguiente: folio?.n ?? 1,
    // La misma dirección que el recibo (`fullAddress`), en dos renglones: la calle, y lo demás.
    estudio: { nombre: r.recibo.nombre, direccion: [d.direccion.trim(), fullAddress({ ...d, direccion: '' })].filter(Boolean) },
    marcas: { formas: marcaDe(h.formas), terminal: marcaDe(h.terminal), iva: marcaDe(h.iva), fiscal: marcaDe(h.fiscal), folio: marcaDe(h.folio) },
  };
}

/** Lo que enseña la pantalla. Pide `cobros.editar`: Recepción no ve el renglón (dibujo p15-i). */
export async function leerCobrosYRecibos(db: Db, e: Equipo): Promise<CobrosYRecibos> {
  puede(e, 'cobros.editar');
  return lectura(db);
}

/**
 * Las formas encendidas y el nombre de la terminal, para las hojas de Caja: sin permiso propio, lo pide quien la llama. Una
 * apagada solo deja de ofrecerse; el servidor sí la acepta, porque ese dinero ya se recibió (D13).
 */
export async function formasParaCobrar(db: DbOrTx): Promise<{ formas: FormaCaja[]; nombreTerminal: string }> {
  const { caja } = await getReglasDinero(db);
  return { formas: [...caja.formas], nombreTerminal: caja.nombreTerminal };
}

/** Un texto nuevo no pasa de su tope; el que ya estaba guardado más largo se puede quedar. */
function topado(nuevo: string, antes: string, tope: number, campo: string): string {
  if (nuevo !== antes && nuevo.length > tope) throw new UserFacingError(DATOS, campo);
  return nuevo;
}

/** Solo las letras, como el dibujo (`esD`): «D», «-D» y «D1» se confunden igual que «D-». */
const letras = (prefijo: string) => prefijo.toUpperCase().replace(/[^A-ZÑ]/g, '');

/** Lo nuevo de cada hoja sobre lo que hay, con las frases del dibujo si algo no va. */
function mezclar(antes: ReglasDinero, c: z.output<typeof cambioSchema>): { nuevo: ReglasDinero; que: string } {
  switch (c.hoja) {
    case 'formas':
      if (c.formas.length === 0) throw new UserFacingError('Deja al menos una prendida.', 'formas');
      return { nuevo: { ...antes, caja: { ...antes.caja, formas: c.formas } }, que: 'Cambió las formas de pago' };
    case 'terminal': {
      const nombreTerminal = topado(c.terminal, antes.caja.nombreTerminal, TOPE.terminal, 'terminal');
      return { nuevo: { ...antes, caja: { ...antes.caja, nombreTerminal } }, que: 'Cambió el nombre de la terminal' };
    }
    case 'iva':
      if (c.tasa > 100) throw new UserFacingError('No puede pasar de 100 %.', 'tasa');
      return { nuevo: { ...antes, iva: { modo: c.modo, tasa: c.tasa } }, que: 'Cambió el IVA del recibo' };
    case 'fiscal': {
      const { rfc } = c;
      const razonSocial = topado(c.razonSocial, antes.recibo.razonSocial, TOPE.razonSocial, 'razonSocial');
      if (razonSocial && !rfc) throw new UserFacingError('Falta el RFC', 'rfc');
      if (!razonSocial && rfc) throw new UserFacingError('Falta la razón social', 'razonSocial');
      if (!reglasDineroSchema.shape.recibo.safeParse({ rfc }).success) throw new UserFacingError('Revisa el RFC: lleva 12 o 13 letras y números.', 'rfc');
      return { nuevo: { ...antes, recibo: { ...antes.recibo, razonSocial, rfc } }, que: 'Cambió la razón social y el RFC del recibo' };
    }
    case 'folio': {
      // Los números van por tipo: «D-0007» en un recibo y en una devolución serían dos papeles con el mismo folio.
      const suyo = antes.recibo.prefijoDevoluciones;
      if (letras(c.prefijo) === letras(suyo)) throw new UserFacingError(`Las devoluciones ya empiezan con «${suyo}». Elige otro.`, 'prefijo');
      return { nuevo: { ...antes, recibo: { ...antes.recibo, prefijoPagos: c.prefijo } }, que: 'Cambió cómo empieza el número de recibo' };
    }
  }
}

/**
 * Guarda un cambio sobre lo que hay en ese momento, si esa hoja sigue como se vio. Con la fila ya bloqueada: primero si ya
 * está así (no choca ni escribe, aunque la marca sea vieja) y luego la marca, como `cambiarRegla` en Políticas. Lo que
 * devuelve se lee en la misma transacción: es lo que quedó con este cambio.
 */
export async function cambiarCobrosYRecibos(db: Db, e: Equipo, cambio: CambioCobros, now: Date): Promise<CobrosYRecibos> {
  puede(e, 'cobros.editar');
  const c = cambioSchema.safeParse(cambio);
  if (!c.success) throw new UserFacingError(DATOS);
  const { hoja } = c.data;
  return inBookingTx(db, async (tx) => {
    const antes = reglasDineroDe(await filaBloqueada(tx, REGLAS_DINERO_KEY, DEFAULT_REGLAS_DINERO));
    const { nuevo, que } = mezclar(antes, c.data);
    // El esquema pone orden (las formas en el suyo, el RFC en mayúsculas) y revisa lo que falte.
    const limpio = reglasDineroSchema.safeParse(nuevo);
    if (!limpio.success) throw new UserFacingError(DATOS, hoja);
    const habia = marcaDe(deHoja(antes)[hoja]);
    if (marcaDe(deHoja(limpio.data)[hoja]) === habia) return lectura(tx);
    if (habia !== c.data.marca) throw new CambioMientrasError(await lectura(tx));
    await tx.update(setting).set({ value: limpio.data, version: sql`${setting.version} + 1`, updatedBy: e.id, updatedAt: now }).where(eq(setting.key, REGLAS_DINERO_KEY));
    await logAudit(tx, { actorId: e.id, action: 'cobros.cambiar', entity: 'politica', entityId: hoja, summary: que, horaReal: true });
    return lectura(tx);
  });
}

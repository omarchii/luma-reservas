'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { empezarCompra, pedidoCompraSchema, reintentarCobro, type CompraEmpezada } from '@/lib/compra/empezar';
import { paquetesParaComprar, type OpcionCompra } from '@/lib/compra/opciones';
import { revisarCompra, type CompraRevisada } from '@/lib/compra/revisar';

/*
 * La compra desde la app (3b). Siempre por la alumna de la sesión: del navegador solo llegan el pedido, la compra o la
 * clase; el precio nunca (spec 3b §11.1). Ninguna devuelve texto: datos y claves, que el hueco H10 vuelve palabras. Una
 * compra que no es suya da `data: null` (la pantalla hace lo que la página: 404). Sin `refresh()`: a `/compra/*` se entra
 * y se sale con carga completa (spec 3b §3).
 */

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** «Continuar»: empieza la compra. Un pedido mal armado da `algo_cambio`. */
export async function empezarCompraAccion(raw: unknown): Promise<ActionResult<CompraEmpezada>> {
  return runAlumnaAction(async (alumna): Promise<CompraEmpezada> => {
    const pedido = pedidoCompraSchema.safeParse(raw);
    if (!pedido.success) return { ok: false, motivo: 'algo_cambio' };
    return empezarCompra(db, alumna.id, pedido.data, new Date());
  });
}

/** «Intentar otra vez»: null si no se puede (la pantalla vuelve a leer la compra). */
export async function reintentarCobroAccion(saleId: unknown): Promise<ActionResult<{ abierta: boolean } | null>> {
  return runAlumnaAction((alumna) => reintentarCobro(db, alumna.id, texto(saleId), new Date()));
}

/**
 * «Revisar»: al terminar la pieza, al volver del banco, al recuperar la señal y mientras confirma (spec 3b §4). Sin
 * `conPieza`: la pieza ya está en la página y no se le vuelve a pedir a la pasarela cada pocos segundos (revisión,
 * hallazgo 10). La pide solo la página al cargarse (`compraParaAlumna(…, { conPieza: true })`).
 */
export async function revisarCompraAccion(saleId: unknown, vuelveDePagar: unknown, escribiendo?: unknown): Promise<ActionResult<CompraRevisada | null>> {
  return runAlumnaAction((alumna) => revisarCompra(db, alumna.id, texto(saleId), new Date(), { vuelveDePagar: vuelveDePagar === true, escribiendo: escribiendo === true }));
}

/** Elige tu paquete: lo que puede comprar, con su clase si viene de una. */
export async function opcionesDeCompraAccion(raw: unknown): Promise<ActionResult<OpcionCompra[]>> {
  return runAlumnaAction((alumna) => {
    const classId = raw && typeof raw === 'object' && 'classId' in raw ? texto(raw.classId) : '';
    return paquetesParaComprar(db, alumna.id, classId ? { classId } : {}, new Date());
  });
}

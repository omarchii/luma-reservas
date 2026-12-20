'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import { AVISO_TARDA_MS, type EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { ESPERA_LUGAR_MS } from '@/lib/compra/lugar-puro';

/*
 * El sondeo de Pago (plan de las pantallas de la compra, T3 paso 2 y R4). Solo pregunta al servidor y pinta lo que
 * devuelve: nunca da algo por pagado, cobrado o cerrado por su cuenta («Dinero: nunca suponer»). Una sola llamada en vuelo
 * (como `avisos-contexto.tsx`): si se pide otra mientras tanto, se hace una más al terminar. Con `pagada_*` o `anulada`
 * recarga la página entera, que pinta el resultado o lleva al recibo.
 */

/** Los primeros 20 s de «Confirmando», cada 2 s; luego cada 5 s hasta `AVISO_TARDA_MS`. Con la pieza abierta, cada 15 s. */
export const ESPERA_RAPIDA_MS = 2_000;
export const TRAMO_RAPIDO_MS = 20_000;
export const ESPERA_LENTA_MS = 5_000;
export const ESPERA_PIEZA_MS = 15_000;
/** Durante la gracia del lugar en cero (`ESPERA_LUGAR_MS`), cada 10 s. */
export const ESPERA_GRACIA_MS = 10_000;
/** Un poco después de la hora exacta: que el servidor ya la vea pasada. */
export const MARGEN_MS = 500;
/** Tras una consulta que falló, la siguiente no antes de esto (M1 de la revisión aparte de T3). */
export const ESPERA_TRAS_FALLA_MS = 5_000;

const SONDEA: ReadonlySet<EstadoCompra> = new Set(['confirmando', 'por_pagar_con_lugar', 'por_pagar_sin_lugar', 'no_paso', 'sin_abrir']);

/** Qué estados se vuelven a preguntar solos. `cobrada_de_mas`, `cerrada`, `muchos_intentos` y los pagados son finales aquí. */
export function debeSondear(estado: EstadoCompra): boolean {
  return SONDEA.has(estado);
}

export type DatosEspera = {
  estado: EstadoCompra;
  /** Desde cuándo está en «Confirmando» (ms del reloj de la página); solo cuenta en ese estado. */
  confirmandoDesdeMs: number | null;
  piezaAbierta: boolean;
  ahoraMs: number;
  /** La hora en que su lugar llega a cero (la última que se supo), o null sin lugar. */
  lugarHastaMs: number | null;
  /** La hora en que vence la compra (`vence`). */
  venceMs: number;
};

/**
 * Cuánto esperar para volver a preguntar, o null si ya no se pregunta sola (queda «Revisar otra vez» o el estado es final).
 * - «Confirmando»: cada 2 s los primeros 20 s, luego cada 5 s, hasta los 2 min (`AVISO_TARDA_MS`).
 * - Por pagar, no pasó, no se abrió: con la pieza abierta cada 15 s; además al llegar el lugar a cero, cada 10 s durante su
 *   gracia y al vencer la compra, para que «Revisando tu lugar…», el cierre del lugar y «Esta compra se cerró» lleguen solos.
 */
export function siguienteEspera(d: DatosEspera): number | null {
  if (!debeSondear(d.estado)) return null;
  if (d.estado === 'confirmando') {
    const t = d.ahoraMs - (d.confirmandoDesdeMs ?? d.ahoraMs);
    if (t >= AVISO_TARDA_MS) return null;
    return Math.min(t < TRAMO_RAPIDO_MS ? ESPERA_RAPIDA_MS : ESPERA_LENTA_MS, AVISO_TARDA_MS - t);
  }
  const opciones: number[] = [];
  if (d.piezaAbierta) opciones.push(ESPERA_PIEZA_MS);
  if (d.lugarHastaMs !== null) {
    const falta = d.lugarHastaMs - d.ahoraMs;
    if (falta > 0) opciones.push(falta + MARGEN_MS);
    else if (-falta < ESPERA_LUGAR_MS) opciones.push(Math.min(ESPERA_GRACIA_MS, ESPERA_LUGAR_MS + falta + MARGEN_MS));
  }
  if (d.venceMs > d.ahoraMs) opciones.push(d.venceMs - d.ahoraMs + MARGEN_MS);
  return opciones.length ? Math.min(...opciones) : null;
}

/** Si la respuesta pide la página entera: el resultado (`pagada_*`) o el recibo (`anulada`, lo manda el servidor). */
export function pideRecarga(estado: EstadoCompra): boolean {
  return estado.startsWith('pagada_') || estado === 'anulada';
}

/** Tras una falla, la siguiente pregunta espera al menos `ESPERA_TRAS_FALLA_MS` (M1); sin espera, nada. */
export function esperaTrasFalla(espera: number | null, fallo: boolean): number | null {
  return fallo && espera !== null ? Math.max(espera, ESPERA_TRAS_FALLA_MS) : espera;
}

/**
 * La respuesta del sondeo no trae la pieza (`pantalla: null`, para no llamar a la pasarela cada vez): se conserva la de la
 * carga mientras el estado siga siendo el de la carga (B1). Si cambió una vez, ya no se vuelve a poner aunque regrese: esa
 * pieza ya no se da por buena sin una carga nueva (queda «Intentar otra vez», que recarga con la suya).
 */
export function conPiezaDeCarga(carga: CompraParaAlumna, nueva: CompraParaAlumna, yaCambio: boolean): { compra: CompraParaAlumna; cambio: boolean } {
  const cambio = yaCambio || nueva.vista.estado !== carga.vista.estado;
  if (cambio || nueva.pantalla !== null || carga.pantalla === null) return { compra: nueva, cambio };
  return { compra: { ...nueva, pantalla: carga.pantalla }, cambio };
}

/**
 * Una sola consulta en vuelo (I2). Quien pide mientras corre una recibe la promesa de la que sigue (una sola para todos los
 * que pidieron), que empieza al terminar la de vuelo: así «Pagar» espera una respuesta que salió después de mandar el pago.
 */
export function unaALaVez(correr: () => Promise<void>): () => Promise<void> {
  let enVuelo: Promise<void> | null = null;
  let siguiente: Promise<void> | null = null;
  const pedir = (): Promise<void> => {
    if (!enVuelo) {
      enVuelo = correr().finally(() => {
        enVuelo = null;
      });
      return enVuelo;
    }
    siguiente ??= enVuelo
      .catch(() => undefined)
      .then(() => {
        siguiente = null;
        return pedir();
      });
    return siguiente;
  };
  return pedir;
}

/** Lo que devuelve la pieza al mandar el pago (`pieza-cobro.tsx`). */
type Envio = 'enviado' | 'sin_red' | 'fallo';

/**
 * «Pagar»: la pieza manda el pago y luego se le pregunta al servidor cómo quedó (nunca se da por pagado aquí). Termina con la
 * respuesta de esa consulta (I2): mientras, «Pagando…». Con `fallo` (el pago no salió) no se marca como enviado, para que el
 * servidor no diga «Confirmando» de un pago que no salió (I1); se pregunta igual, sin «vuelve de pagar».
 */
export async function enviarYRevisar(enviar: () => Promise<Envio>, d: { pagoEnviado: () => void; revisar: () => Promise<void>; sinRed: () => void }): Promise<void> {
  const r = await enviar();
  if (r === 'sin_red') return d.sinRed();
  if (r === 'enviado') d.pagoEnviado();
  await d.revisar();
}

type Opciones = {
  inicial: CompraParaAlumna;
  /** La hora del servidor al pintar (ISO): las horas del lugar y del vencimiento se comparan con ella, no con el reloj del aparato (M2). */
  ahora: string;
  /** Vino de la pasarela (`?volvio=1`): «vuelve de pagar» los primeros 2 minutos de la página. */
  vuelveDePagar: boolean;
  piezaAbierta: boolean;
  /** Para las pruebas. */
  recargar?: () => void;
};

/**
 * La compra viva de Pago. `revisar()` pregunta ya (botones, la pieza al terminar, al volver a la pestaña o a la red) y
 * devuelve la promesa de esa respuesta; `pagoEnviado()` marca que acaba de mandar su pago: los 2 minutos siguientes
 * pregunta como «vuelve de pagar».
 */
export function useRevisarCompra({ inicial, ahora, vuelveDePagar, piezaAbierta, recargar = () => window.location.reload() }: Opciones) {
  const [compra, setCompra] = useState(inicial);
  const [sinRed, setSinRed] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [tarda, setTarda] = useState(false);
  // Cada respuesta (buena o no) mueve el sondeo: si una falla, el siguiente turno se agenda igual (M1).
  const [vueltas, setVueltas] = useState(0);
  const [fallo, setFallo] = useState(false);
  // El desfase del reloj del aparato con el del servidor, al montar (M2).
  const [desfase] = useState(() => Date.parse(ahora) - Date.now());
  // Desde cuándo está en «Confirmando» (en esta página): cambia solo con la respuesta del servidor.
  const [confirmandoDesde, setConfirmandoDesde] = useState<number | null>(() => (inicial.vista.estado === 'confirmando' ? Date.now() : null));
  const vueltaDesde = useRef<number | null>(null);
  const lugarHasta = useRef<number | null>(inicial.lugar ? new Date(inicial.lugar.hasta).getTime() : null);
  const cargaCambio = useRef(false);
  const cargaRef = useRef(inicial);
  const recargarRef = useRef(recargar);
  useEffect(() => {
    recargarRef.current = recargar;
  }, [recargar]);

  useEffect(() => {
    if (vuelveDePagar) vueltaDesde.current = Date.now();
  }, [vuelveDePagar]);

  const saleId = inicial.saleId;
  const [revisar] = useState(() =>
    unaALaVez(async () => {
      setRevisando(true);
      let ok = false;
      try {
        const vuelve = vueltaDesde.current !== null && Date.now() - vueltaDesde.current < AVISO_TARDA_MS;
        const r = await revisarCompraAccion(saleId, vuelve).catch(() => null);
        if (r === null) {
          setSinRed(true);
          return;
        }
        setSinRed(false);
        if (!r.ok) return;
        ok = true;
        // Ya no es suya o no existe: la página dice cómo quedó (404).
        if (r.data === null || pideRecarga(r.data.vista.estado)) {
          recargarRef.current();
          return;
        }
        if (r.data.lugar) lugarHasta.current = new Date(r.data.lugar.hasta).getTime();
        const confirma = r.data.vista.estado === 'confirmando';
        setConfirmandoDesde((antes) => (confirma ? (antes ?? Date.now()) : null));
        if (!confirma) setTarda(false);
        const sigue = conPiezaDeCarga(cargaRef.current, r.data, cargaCambio.current);
        cargaCambio.current = sigue.cambio;
        setCompra(sigue.compra);
      } finally {
        setRevisando(false);
        setFallo(!ok);
        setVueltas((n) => n + 1);
      }
    }),
  );

  const estado = compra.vista.estado;

  // «Está tardando» a los 2 minutos de «Confirmando».
  useEffect(() => {
    if (confirmandoDesde === null) return;
    const t = window.setTimeout(() => setTarda(true), Math.max(0, AVISO_TARDA_MS - (Date.now() - confirmandoDesde)));
    return () => window.clearTimeout(t);
  }, [confirmandoDesde]);

  // La siguiente pregunta, según el estado (y tras cada respuesta, aunque haya fallado).
  useEffect(() => {
    const espera = esperaTrasFalla(
      siguienteEspera({
        estado,
        confirmandoDesdeMs: confirmandoDesde === null ? null : confirmandoDesde + desfase,
        piezaAbierta,
        ahoraMs: Date.now() + desfase,
        lugarHastaMs: lugarHasta.current,
        venceMs: new Date(compra.vence).getTime(),
      }),
      fallo,
    );
    if (espera === null) return;
    const t = window.setTimeout(() => void revisar(), espera);
    return () => window.clearTimeout(t);
  }, [compra, estado, confirmandoDesde, piezaAbierta, revisar, vueltas, fallo, desfase]);

  // Al regresar a la pestaña y al recuperar la red.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && debeSondear(estado)) void revisar();
    };
    const sinSenal = () => setSinRed(true);
    const conSenal = () => {
      setSinRed(false);
      if (debeSondear(estado)) void revisar();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('offline', sinSenal);
    window.addEventListener('online', conSenal);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('offline', sinSenal);
      window.removeEventListener('online', conSenal);
    };
  }, [estado, revisar]);

  const pagoEnviado = useCallback(() => {
    vueltaDesde.current = Date.now();
  }, []);

  return { compra, sinRed, setSinRed, revisando, tarda, revisar, pagoEnviado };
}

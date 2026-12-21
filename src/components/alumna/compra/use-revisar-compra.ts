'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import type { ActionResult } from '@/lib/action-result';
import { AVISO_TARDA_MS, type EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { ESPERA_LUGAR_MS } from '@/lib/compra/lugar-puro';
import { conMarca, type Volvio } from '@/lib/compra/volver';
import type { EnvioPieza } from './pieza-cobro';

/*
 * El sondeo de Pago (plan de las pantallas de la compra, T3 paso 2 y R4). Solo pregunta al servidor y pinta lo que
 * devuelve: nunca da algo por pagado, cobrado o cerrado por su cuenta («Dinero: nunca suponer»). Una sola llamada en vuelo
 * (como `avisos-contexto.tsx`): si se pide otra mientras tanto, se hace una más al terminar. Con `pagada_*` o `anulada`
 * recarga la página entera, que pinta el resultado o lleva al recibo.
 *
 * «Pagar» tras mandar un pago solo vuelve con una respuesta buena que salió después de mandarlo (spec 3b §17, caso 3:
 * «Nunca el formulario otra vez mientras no se sepa»). Una falla, un `ok: false` o que vuelva la señal no son respuesta.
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
/** Tras una consulta que falló, la siguiente no antes de esto (M1 de la revisión aparte de T3) ni después de `ESPERA_PIEZA_MS`. */
export const ESPERA_TRAS_FALLA_MS = 5_000;
/** «Pagando…» sin respuesta: a los 30 s vuelven «Regresar», la ✕ y el gesto. «Pagar» sigue sin activarse. */
export const ATORADO_MS = 30_000;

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

/** Tras una falla, la siguiente pregunta espera entre 5 y 15 s (M1): sin pieza, la de siempre tardaría minutos. Sin espera, nada. */
export function esperaTrasFalla(espera: number | null, fallo: boolean): number | null {
  return fallo && espera !== null ? Math.min(Math.max(espera, ESPERA_TRAS_FALLA_MS), ESPERA_PIEZA_MS) : espera;
}

const POR_PAGAR: ReadonlySet<EstadoCompra> = new Set(['por_pagar_con_lugar', 'por_pagar_sin_lugar']);

/**
 * La respuesta del sondeo no trae la pieza (`pantalla: null`, para no llamar a la pasarela cada vez): se conserva la de la
 * carga mientras sea el mismo pago y el estado siga siendo el de la carga (B1), o pase entre los dos «por pagar»: al acabarse
 * el tiempo del lugar no se pierde lo que haya escrito (spec 3b §4 y caso 16; DIBUJO-o, decisión 5). Si cambió de otra forma,
 * ya no se vuelve a poner aunque regrese: esa pieza ya no se da por buena sin una carga nueva.
 */
export function conPiezaDeCarga(carga: CompraParaAlumna, nueva: CompraParaAlumna, yaCambio: boolean): { compra: CompraParaAlumna; cambio: boolean } {
  const [antes, ahora] = [carga.vista.estado, nueva.vista.estado];
  const siguePorPagar = antes === ahora || (POR_PAGAR.has(antes) && POR_PAGAR.has(ahora));
  const cambio = yaCambio || !siguePorPagar || nueva.pagoId !== carga.pagoId;
  if (cambio || nueva.pantalla !== null || carga.pantalla === null) return { compra: nueva, cambio };
  return { compra: { ...nueva, pantalla: carga.pantalla }, cambio };
}

/**
 * Una sola consulta en vuelo (I2). Quien pide mientras corre una recibe la promesa de la que sigue (una sola para todos los
 * que pidieron), que empieza al terminar la de vuelo: así «Pagar» espera una respuesta que salió después de mandar el pago.
 */
export function unaALaVez<T>(correr: () => Promise<T>): () => Promise<T> {
  let enVuelo: Promise<T> | null = null;
  let siguiente: Promise<T> | null = null;
  const pedir = (): Promise<T> => {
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

/**
 * Cómo terminó una consulta: `ok`, una respuesta buena que ya está pintada; `recarga`, el resultado va en la página entera, que
 * ya viene (nada se vuelve a activar); `sin_respuesta`, no contestó o contestó `ok: false`: no se sabe.
 */
export type Respuesta = 'ok' | 'recarga' | 'sin_respuesta';

/**
 * El pago mandado desde esta página:
 * - `libre`: ninguno sin resolver; se puede pagar.
 * - `mandando`: la pieza lo está mandando.
 * - `por_saber`: ya se mandó y falta una respuesta buena que haya salido después.
 * - `revisando`: la dirección dice que mandó uno hace más de 2 minutos; antes de dejar pagar se pregunta una vez.
 */
export type EnvioEnCurso = 'libre' | 'mandando' | 'por_saber' | 'revisando';

export type EstadoMotor = {
  compra: CompraParaAlumna;
  /** «Sin internet.»: solo lo quita una respuesta buena, no que vuelva la señal. */
  sinRed: boolean;
  /** «Está tardando», a los 2 minutos de «Confirmando». */
  tarda: boolean;
  envio: EnvioEnCurso;
  /** Lleva `ATORADO_MS` sin saber cómo quedó: se le devuelven las salidas. */
  atorado: boolean;
  /** La página entera ya viene. */
  recargando: boolean;
};

type OpcionesMotor = {
  inicial: CompraParaAlumna;
  /** La hora del servidor al pintar (ISO): todas las horas se comparan con ella, no con el reloj del aparato (M2). */
  ahora: string;
  /** Lo que decía la dirección al cargar (`volvioDe`). */
  volvio: Volvio | null;
  piezaAbierta: boolean;
};
type DepsMotor = {
  pedir: (vuelveDePagar: boolean) => Promise<ActionResult<CompraParaAlumna | null>>;
  recargar: () => void;
  /** Deja la marca de la dirección en esa hora del servidor, o la quita. */
  marcar: (desde: number | null) => void;
};

/**
 * El motor de Pago, sin React: la compra viva, el sondeo y el pago mandado. `useRevisarCompra` lo conecta a la página.
 */
export function crearMotor(o: OpcionesMotor, d: DepsMotor) {
  const desfase = Date.parse(o.ahora) - Date.now();
  const hora = () => Date.now() + desfase;
  let s: EstadoMotor = { compra: o.inicial, sinRed: false, tarda: false, envio: o.volvio && !o.volvio.vigente ? 'revisando' : 'libre', atorado: false, recargando: false };
  const avisos = new Set<() => void>();
  const pon = (x: Partial<EstadoMotor>) => {
    s = { ...s, ...x };
    avisos.forEach((f) => f());
  };

  // Desde cuándo «vuelve de pagar» (hora del servidor): 2 minutos desde que lo mandó, no desde cada recarga. Si el servidor,
  // sabiendo que vuelve, no dice «Confirmando», ya se sabe cómo quedó y la marca no hace falta.
  let vuelta = o.volvio && (!o.volvio.vigente || o.inicial.vista.estado === 'confirmando') ? o.volvio.desde : null;
  let confirmandoDesde = o.inicial.vista.estado === 'confirmando' ? hora() : null;
  let lugarHasta = o.inicial.lugar ? new Date(o.inicial.lugar.hasta).getTime() : null;
  let cargaCambio = false;
  let fallo = false;
  let montado = false;
  type Reloj = ReturnType<typeof setTimeout> | undefined;
  let sonda: Reloj;
  let relojTarda: Reloj;
  let relojAtorado: Reloj;

  /** La siguiente pregunta, según el estado. Sin red o con un pago por saber, cada 5 s en cualquier estado, hasta una respuesta buena. */
  const agenda = () => {
    clearTimeout(sonda);
    if (!montado || s.recargando) return;
    const espera =
      s.sinRed || s.envio === 'por_saber' || s.envio === 'revisando'
        ? ESPERA_TRAS_FALLA_MS
        : esperaTrasFalla(
            siguienteEspera({
              estado: s.compra.vista.estado,
              confirmandoDesdeMs: confirmandoDesde,
              piezaAbierta: o.piezaAbierta,
              ahoraMs: hora(),
              lugarHastaMs: lugarHasta,
              venceMs: new Date(s.compra.vence).getTime(),
            }),
            fallo,
          );
    if (espera !== null) sonda = setTimeout(() => void revisar(), espera);
  };
  const agendaTarda = () => {
    clearTimeout(relojTarda);
    if (montado && confirmandoDesde !== null) relojTarda = setTimeout(() => pon({ tarda: true }), Math.max(0, AVISO_TARDA_MS - (hora() - confirmandoDesde)));
  };

  /** Pregunta ya (los botones, la pieza al terminar, al volver a la pestaña o a la red); da cómo terminó esa consulta. */
  const revisar = unaALaVez(async (): Promise<Respuesta> => {
    clearTimeout(sonda);
    // Solo una consulta que sale después de mandar el pago dice cómo quedó.
    const antes = s.envio;
    const resuelve = antes === 'por_saber' || antes === 'revisando';
    const vuelve = vuelta !== null && hora() - vuelta < AVISO_TARDA_MS;
    const r = await d.pedir(vuelve).catch(() => null);
    if (r === null || !r.ok) {
      fallo = true;
      if (r === null) pon({ sinRed: true });
      agenda();
      return 'sin_respuesta';
    }
    fallo = false;
    // Pagada, anulada, o ya no es suya: lo dice la página. Mientras llega, nada se activa ni se vuelve a preguntar (otra
    // recarga empezaría la carga de nuevo).
    if (r.data === null || pideRecarga(r.data.vista.estado)) {
      pon({ sinRed: false, recargando: true });
      d.recargar();
      return 'recarga';
    }
    if (r.data.lugar) lugarHasta = new Date(r.data.lugar.hasta).getTime();
    const confirma = r.data.vista.estado === 'confirmando';
    confirmandoDesde = confirma ? (confirmandoDesde ?? hora()) : null;
    const sigue = conPiezaDeCarga(o.inicial, r.data, cargaCambio);
    cargaCambio = sigue.cambio;
    if (resuelve) clearTimeout(relojAtorado);
    pon({ compra: sigue.compra, sinRed: false, ...(!confirma && { tarda: false }), ...(resuelve && { envio: 'libre', atorado: false }) });
    // Ya se sabe cómo quedó: la marca se va (no, si la consulta es de antes de un pago que va en camino).
    if (!confirma && vuelta !== null && antes !== 'mandando' && s.envio === 'libre') olvidarVuelta();
    agendaTarda();
    agenda();
    return 'ok';
  });

  const olvidarVuelta = () => {
    vuelta = null;
    d.marcar(null);
  };

  /**
   * «Pagar»: la pieza manda el pago y luego se le pregunta al servidor cómo quedó (nunca se da por pagado aquí). La marca va en
   * la dirección **antes** de mandarlo, para que recargar a media respuesta no traiga el formulario; se quita solo con `fallo`
   * (seguro que no salió). `sin_red`, o una pieza que lanza, pudo salir: cuenta como enviado.
   */
  const pagar = async (enviar: () => Promise<EnvioPieza>): Promise<void> => {
    if (s.envio !== 'libre' || s.recargando) return;
    pon({ envio: 'mandando', atorado: false });
    clearTimeout(relojAtorado);
    relojAtorado = setTimeout(() => pon({ atorado: true }), ATORADO_MS);
    d.marcar(hora());
    const r = await enviar().catch((): EnvioPieza => 'sin_red');
    if (r === 'fallo') olvidarVuelta();
    else {
      vuelta = hora();
      d.marcar(vuelta);
    }
    pon({ envio: 'por_saber', ...(r === 'sin_red' && { sinRed: true }) });
    await revisar();
  };

  /** «Sin internet.»: el navegador lo dijo o una acción no contestó. Se vuelve a preguntar sola. */
  const sinSenal = () => {
    if (!s.sinRed) pon({ sinRed: true });
    agenda();
  };
  /** Volvió la señal: se pregunta ya, en cualquier estado. «Sin internet.» lo quita la respuesta. */
  const conSenal = () => {
    if (s.sinRed || debeSondear(s.compra.vista.estado)) void revisar();
  };
  const alVolver = () => {
    if (s.sinRed || s.envio === 'por_saber' || debeSondear(s.compra.vista.estado)) void revisar();
  };

  /** Arranca al montar la página; da la limpieza. */
  const montar = () => {
    montado = true;
    // La marca de la dirección, ya con su hora (o fuera, si era rara o ya no hace falta). En otro turno a propósito: Next cambia
    // `history.replaceState` por el suyo en un efecto del Router, que por ser el padre corre después de los de esta página.
    // Antes de eso el router no se entera, y cualquier `router.refresh()` volvía a poner `?volvio=1`.
    const marca = setTimeout(() => d.marcar(vuelta), 0);
    if (s.envio === 'revisando') void revisar();
    else agenda();
    agendaTarda();
    return () => {
      montado = false;
      for (const t of [marca, sonda, relojTarda, relojAtorado]) clearTimeout(t);
    };
  };

  return {
    leer: () => s,
    suscribir: (f: () => void) => {
      avisos.add(f);
      return () => void avisos.delete(f);
    },
    montar,
    revisar,
    pagar,
    sinSenal,
    conSenal,
    alVolver,
  };
}

/**
 * Sin el estado de Next (`null`): así su `replaceState` se entera de la dirección y no la vuelve a poner como estaba. Si ya
 * está así, nada.
 */
function marcarDireccion(desde: number | null) {
  const url = new URL(window.location.href);
  const nueva = conMarca(url.href, desde);
  if (nueva !== url.pathname + url.search + url.hash) window.history.replaceState(null, '', nueva);
}

/** La compra viva de Pago: el motor (`crearMotor`) con la red, la pestaña y la dirección de esta página. */
export function useRevisarCompra(o: OpcionesMotor) {
  const [motor] = useState(() =>
    crearMotor(o, {
      pedir: (vuelve) => revisarCompraAccion(o.inicial.saleId, vuelve),
      recargar: () => window.location.reload(),
      marcar: marcarDireccion,
    }),
  );
  const estado = useSyncExternalStore(motor.suscribir, motor.leer, motor.leer);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') motor.alVolver();
    };
    const parar = motor.montar();
    // Sin señal desde que abrió.
    if (navigator.onLine === false) motor.sinSenal();
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('offline', motor.sinSenal);
    window.addEventListener('online', motor.conSenal);
    return () => {
      parar();
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('offline', motor.sinSenal);
      window.removeEventListener('online', motor.conSenal);
    };
  }, [motor]);

  return { ...estado, revisar: motor.revisar, pagar: motor.pagar, sinSenal: motor.sinSenal };
}

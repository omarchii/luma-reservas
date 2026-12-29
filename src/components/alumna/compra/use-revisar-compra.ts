'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import type { ActionResult } from '@/lib/action-result';
import { AVISO_TARDA_MS, type EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { ESPERA_LUGAR_MS } from '@/lib/compra/lugar-puro';
import type { CompraRevisada } from '@/lib/compra/revisar';
import type { Volvio } from '@/lib/compra/volver';
import { LLEVAN_A_OTRA } from '@/lib/messages';
import { marcarDireccion } from './marca-direccion';
import type { EnvioPieza } from './pieza-cobro';
import { conTopeDeAccion, CONSULTA_TOPE_MS, oTope, puedeRecargar, type ConTope } from './tope-accion';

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
/** Durante la gracia del lugar en cero (`ESPERA_LUGAR_MS`) y la de la compra vencida (`GRACIA_CIERRE_MS`), cada 10 s. */
export const ESPERA_GRACIA_MS = 10_000;
/**
 * Tras `vence`, cuánto se sigue preguntando. La compra la cierra el reloj del servidor (`vencerVentas`, `pagos/reloj.ts`): en su
 * vuelta de cada minuto o, si la pasarela no contesta, en la que siga a sus 2 minutos de gracia (hasta 3 min, y lo que tarde).
 */
export const GRACIA_CIERRE_MS = 210_000;
/** Un poco después de la hora exacta: que el servidor ya la vea pasada. */
export const MARGEN_MS = 500;
/** Tras una consulta que falló, la siguiente no antes de esto (M1 de la revisión aparte de T3) ni después de `ESPERA_PIEZA_MS`. */
export const ESPERA_TRAS_FALLA_MS = 5_000;
/** «Pagando…» sin respuesta: a los 30 s vuelven «Regresar», la ✕ y el gesto. «Pagar» sigue sin activarse. */
export const ATORADO_MS = 30_000;
/** Cuánto se cuenta con que «Ir a pagar» va saliendo. Si a los 25 s sigue aquí, no salió: la página vuelve a cuidarse sola. */
export const SALIDA_MS = 25_000;

const SONDEA: ReadonlySet<EstadoCompra> = new Set(['confirmando', 'por_pagar_con_lugar', 'por_pagar_sin_lugar', 'no_paso', 'sin_abrir', 'correo_no_aceptado']);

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
 *   gracia, y al vencer la compra y cada 10 s durante la suya, para que «Revisando tu lugar…», el cierre del lugar y «Esta
 *   compra se cerró» lleguen solos.
 */
export function siguienteEspera(d: DatosEspera): number | null {
  if (!debeSondear(d.estado)) return null;
  if (d.estado === 'confirmando') {
    const t = d.ahoraMs - (d.confirmandoDesdeMs ?? d.ahoraMs);
    if (t >= AVISO_TARDA_MS) return null;
    return Math.min(t < TRAMO_RAPIDO_MS ? ESPERA_RAPIDA_MS : ESPERA_LENTA_MS, AVISO_TARDA_MS - t);
  }
  const opciones: number[] = [];
  // Con el correo que la pasarela no acepta, también: en cuanto el estudio lo corrige, el servidor abre el cobro.
  if (d.piezaAbierta || d.estado === 'correo_no_aceptado') opciones.push(ESPERA_PIEZA_MS);
  /** Al llegar esa hora y, después, cada 10 s mientras dure su gracia. */
  const alLlegar = (horaMs: number, graciaMs: number) => {
    const falta = horaMs - d.ahoraMs;
    if (falta > 0) opciones.push(falta + MARGEN_MS);
    else if (-falta < graciaMs) opciones.push(Math.min(ESPERA_GRACIA_MS, graciaMs + falta + MARGEN_MS));
  };
  if (d.lugarHastaMs !== null) alLlegar(d.lugarHastaMs, ESPERA_LUGAR_MS);
  alLlegar(d.venceMs, GRACIA_CIERRE_MS);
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
 * - `revisando`: la dirección dice que mandó uno (hace más de 2 minutos, o con una hora rara), o acaba de salir a pagar a la
 *   pasarela; antes de dejar pagar se pregunta.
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
  /** El formulario no se pudo abrir y, preguntado después, el servidor dijo que sigue por pagar: ya se puede decir «No se te cobró nada.». */
  sinCobro: boolean;
};

type OpcionesMotor = {
  inicial: CompraParaAlumna;
  /** La hora del servidor al pintar (ISO): todas las horas se comparan con ella, no con el reloj del aparato (M2). */
  ahora: string;
  /** Lo que decía la dirección al cargar (`volvioDe`). */
  volvio: Volvio | null;
  /** Se puede pagar desde aquí: con la pieza o con «Ir a pagar». */
  piezaAbierta: boolean;
};
type DepsMotor = {
  /** `escribiendo`: tiene la pieza abierta y no ha mandado ningún pago (R29). */
  pedir: (vuelveDePagar: boolean, escribiendo: boolean) => Promise<ActionResult<CompraRevisada | null>>;
  recargar: () => void;
  /** Con señal: sin ella, recargar trae la página de error del navegador. */
  haySenal: () => boolean;
  /** Tras una consulta que no contestó: si ahora puede recargarse sola (no otra vez seguida). */
  puedeRecargar: () => boolean;
  /** Deja la marca de la dirección en esa hora del servidor, o la quita. */
  marcar: (desde: number | null) => void;
};

/**
 * El motor de Pago, sin React: la compra viva, el sondeo y el pago mandado. `useRevisarCompra` lo conecta a la página.
 */
export function crearMotor(o: OpcionesMotor, d: DepsMotor) {
  const desfase = Date.parse(o.ahora) - Date.now();
  const hora = () => Date.now() + desfase;
  let s: EstadoMotor = { compra: o.inicial, sinRed: false, tarda: false, envio: o.volvio && !o.volvio.vigente ? 'revisando' : 'libre', atorado: false, recargando: false, sinCobro: false };
  const avisos = new Set<() => void>();
  const pon = (x: Partial<EstadoMotor>) => {
    s = { ...s, ...x };
    avisos.forEach((f) => f());
  };

  // Desde cuándo «vuelve de pagar» (hora del servidor): 2 minutos desde que lo mandó, no desde cada recarga. Si el servidor,
  // sabiendo que vuelve, no dice «Confirmando», ya se sabe cómo quedó y la marca no hace falta.
  let vuelta = o.volvio && (!o.volvio.vigente || o.inicial.vista.estado === 'confirmando') ? o.volvio.desde : null;
  // Con la marca ya no vigente se pregunta sin decir que vuelve: manda lo que diga la pasarela.
  let vuelveHasta = o.volvio?.vigente ? o.volvio.desde + AVISO_TARDA_MS : 0;
  let confirmandoDesde = o.inicial.vista.estado === 'confirmando' ? hora() : null;
  let lugarHasta = o.inicial.lugar ? new Date(o.inicial.lugar.hasta).getTime() : null;
  let cargaCambio = false;
  let fallo = false;
  let montado = false;
  // Tocó «Ir a pagar» y la página de la pasarela ya viene.
  let saliendo = false;
  // Hay que recargar, pero no había señal: al volver.
  let recargarConSenal = false;
  // Sube con cada pago que no salió de nuestro botón (`pagoSolo`): una consulta de antes no dice cómo quedó.
  let solos = 0;
  // El formulario no se pudo abrir (`formulario`).
  let caido = false;
  // Sube con cada falla: una consulta de antes de la última no cuenta.
  let caidas = 0;
  type Reloj = ReturnType<typeof setTimeout> | undefined;
  let sonda: Reloj;
  let relojTarda: Reloj;
  let relojAtorado: Reloj;
  let relojSalida: Reloj;

  // La consulta que no contestó en su tope y sigue en vuelo: Next pone en fila las acciones de servidor, así que otra solo se
  // formaría detrás. Mientras siga, no se manda ninguna más.
  let colgada = false;
  /** El formulario no abrió y falta que el servidor diga que sigue por pagar: ella ve las barras, sin nada escrito que perder. */
  const sinConfirmar = () => caido && !s.sinCobro && POR_PAGAR.has(s.compra.vista.estado);
  /** Un pago sin resolver (mandado, por confirmar) o el formulario caído sin confirmar: solo entonces la página se recarga sola; con la tarjeta a medio escribir, no. */
  const sinResolver = () => s.compra.vista.estado === 'confirmando' || s.envio === 'por_saber' || s.envio === 'revisando' || sinConfirmar();
  /** La página entera, si se puede: con señal, sin ir saliendo a la pasarela y no otra vez seguida. Nunca mientras se manda el pago. */
  const recargarPorPago = (): boolean => {
    if (!sinResolver() || s.envio === 'mandando' || saliendo || !d.haySenal() || !d.puedeRecargar()) return false;
    recargar();
    return true;
  };

  /**
   * La siguiente pregunta, según el estado. Sin red o con un pago por saber, cada 5 s en cualquier estado, hasta una respuesta
   * buena. Mientras sale a la pasarela, a los 15 s: que no vea «Confirmando» antes de irse.
   */
  const agenda = () => {
    clearTimeout(sonda);
    if (!montado || s.recargando) return;
    const espera = saliendo
      ? ESPERA_PIEZA_MS
      : s.sinRed || s.envio === 'por_saber' || s.envio === 'revisando' || sinConfirmar()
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

  /** La página entera. Mientras llega, nada se activa ni se vuelve a preguntar (otra recarga empezaría la carga de nuevo). */
  const recargar = () => {
    clearTimeout(sonda);
    pon({ recargando: true });
    d.recargar();
  };

  /**
   * «Intentar otra vez» y «Empezar otra vez» con su tope; sin señal, la página se recarga cuando vuelve (`conSenal`). Si la página
   * entera ya viene por otra cosa, `recarga`: ni otra recarga ni lo que diga la respuesta.
   */
  const conTope: ConTope = async (accion) => {
    const r = await conTopeDeAccion(accion, () => {
      if (s.recargando) return;
      if (montado && d.haySenal()) recargar();
      else recargarConSenal = true;
    });
    return s.recargando ? 'recarga' : r;
  };

  /** Pregunta ya (los botones, la pieza al terminar, al volver a la pestaña o a la red); da cómo terminó esa consulta. */
  const revisar = unaALaVez(async (): Promise<Respuesta> => {
    if (s.recargando) return 'recarga';
    if (!montado) return 'sin_respuesta';
    clearTimeout(sonda);
    // Solo una consulta que sale después de mandar el pago dice cómo quedó.
    const antes = s.envio;
    const solosAntes = solos;
    const caidasAntes = caido ? caidas : 0;
    const resuelve = antes === 'por_saber' || antes === 'revisando';
    const vuelve = vuelta !== null && hora() < vuelveHasta;
    // R29: con la pieza a la vista y sin haber tocado «Pagar», una pasarela que no contesta no se la quita.
    // Con el formulario caído no hay nada escrito que cuidar: que diga «Confirmando» si no se sabe.
    const escribiendo = !caido && antes === 'libre' && vuelta === null && s.compra.pantalla?.tipo === 'embebido' && POR_PAGAR.has(s.compra.vista.estado);
    let r: ActionResult<CompraRevisada | null> | null | 'tope' = 'tope';
    if (!colgada) {
      let contesto = false;
      const pedida = d
        .pedir(vuelve, escribiendo)
        .catch(() => null)
        .finally(() => {
          contesto = true;
          colgada = false;
        });
      r = await oTope(pedida, CONSULTA_TOPE_MS);
      if (r === 'tope' && !contesto) colgada = true;
    }
    // Ya en otra página: no se recarga ni se marca esa. O la recarga ya viene.
    if (!montado) return 'sin_respuesta';
    if (s.recargando) return 'recarga';
    if (r === 'tope') {
      fallo = true;
      // Next pone en fila las acciones de servidor: mientras la colgada siga, ninguna otra sale. Con un pago sin resolver, la
      // página entera (con la marca ya en la dirección) es la única que pregunta. Si va saliendo a la pasarela, no se le estorba.
      if (recargarPorPago()) return 'recarga';
      agenda();
      return 'sin_respuesta';
    }
    if (r === null || !r.ok) {
      fallo = true;
      if (r === null) pon({ sinRed: true });
      // Se cerró su sesión o le falta un paso (sus datos, los textos) a medio pago: preguntar otra vez dirá lo mismo. La página
      // entera la lleva a donde toca, con la marca ya en la dirección (como `resultado-clase.tsx`).
      else if (LLEVAN_A_OTRA.includes(r.message) && recargarPorPago()) return 'recarga';
      agenda();
      return 'sin_respuesta';
    }
    fallo = false;
    // Pagada, anulada, o ya no es suya: lo dice la página. También si ya le aceptaron su correo: la tarjeta solo viene con la página.
    if (r.data === null || pideRecarga(r.data.vista.estado) || (s.compra.vista.estado === 'correo_no_aceptado' && POR_PAGAR.has(r.data.vista.estado))) {
      pon({ sinRed: false });
      recargar();
      return 'recarga';
    }
    // Contestó con lo guardado, que puede ser de antes de mandar el pago: no dice cómo quedó. Se enseña solo «Confirmando», el
    // pago sigue sin resolver y se vuelve a preguntar a los 5 s.
    const sinSaber = resuelve && r.data.sinTurno === true;
    if (sinSaber && r.data.vista.estado !== 'confirmando') {
      pon({ sinRed: false });
      agenda();
      return 'sin_respuesta';
    }
    const resuelto = resuelve && !sinSaber && solos === solosAntes;
    if (r.data.lugar) lugarHasta = new Date(r.data.lugar.hasta).getTime();
    const confirma = r.data.vista.estado === 'confirmando';
    // La pieza todavía no termina y el cobro ya va en curso: no se le quita, porque el banco puede estar pidiendo su código ahí
    // dentro (DIBUJO-o, decisión 10). «Pagar» sigue ocupado; al terminar la pieza, o a su tope, sale «Confirmando».
    if (confirma && s.envio === 'mandando' && s.compra.pantalla?.tipo === 'embebido') {
      pon({ sinRed: false });
      agenda();
      return 'ok';
    }
    confirmandoDesde = confirma ? (confirmandoDesde ?? hora()) : null;
    const sigue = conPiezaDeCarga(o.inicial, r.data, cargaCambio);
    cargaCambio = sigue.cambio;
    if (resuelto) clearTimeout(relojAtorado);
    // Lo guardado (`sinTurno`) no lo confirma ni lo desmiente. Un rechazo sí, salvo que venga de pagar o que después avisara un pago sin
    // nuestro botón: puede ser el rechazo de antes.
    const sigueSinPagar = POR_PAGAR.has(r.data.vista.estado) || (r.data.vista.estado === 'no_paso' && solos === 0 && o.volvio === null);
    const sinCobro = caido && sigueSinPagar && (s.sinCobro || (caidasAntes === caidas && r.data.sinTurno !== true && solos === solosAntes));
    pon({ compra: sigue.compra, sinRed: false, sinCobro, ...(!confirma && { tarda: false }), ...(resuelto && { envio: 'libre', atorado: false }) });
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
  /** Vuelve de pagar desde ahora: la marca a la dirección. */
  const marcarVuelta = () => {
    vuelta = hora();
    vuelveHasta = vuelta + AVISO_TARDA_MS;
    d.marcar(vuelta);
  };

  /**
   * «Ir a pagar»: la marca va en la dirección **antes** de salir, para que «Atrás» desde la pasarela no traiga el botón sin
   * preguntar (spec 3b §17, caso 3). Mientras la otra página carga, el botón queda apagado y una consulta de antes no la borra.
   */
  const irAPagar = (salir: () => void) => {
    if (s.envio !== 'libre' || s.recargando) return;
    saliendo = true;
    clearTimeout(relojSalida);
    relojSalida = setTimeout(() => {
      saliendo = false;
    }, SALIDA_MS);
    marcarVuelta();
    pon({ envio: 'revisando' });
    agenda();
    salir();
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
    // Ya en otra página: la marca que se puso antes de mandarlo se queda en la dirección de esta.
    if (!montado) return;
    if (r === 'fallo') olvidarVuelta();
    else marcarVuelta();
    pon({ envio: 'por_saber', ...(r === 'sin_red' && { sinRed: true }) });
    await revisar();
  };

  /**
   * La pieza avisó de un pago que no salió de nuestro botón (R29), o que llegó tarde: cuenta como mandado ahora, también con otro
   * por saber, porque la consulta que ya salió no lo cuenta. Mientras manda uno, no: la pieza dirá cómo terminó.
   */
  const pagoSolo = () => {
    if (!montado || s.recargando || s.envio === 'mandando') return;
    solos += 1;
    clearTimeout(relojAtorado);
    relojAtorado = setTimeout(() => pon({ atorado: true }), ATORADO_MS);
    marcarVuelta();
    pon({ envio: 'por_saber', atorado: false, sinCobro: false });
    void revisar();
  };

  /** La pieza dijo si su formulario no se pudo abrir (`EstadoPieza.fallo`), o que ya abrió. Antes de avisarlo se le pregunta al servidor. */
  const formulario = (noAbrio: boolean) => {
    if (noAbrio === caido) return;
    caido = noAbrio;
    if (caido) caidas += 1;
    pon({ sinCobro: false });
    if (caido) void revisar();
  };
  /**
   * «Intentar otra vez» si el formulario no se pudo abrir. Primero pregunta cómo va la compra: si cambió, se ve eso; sin internet, se
   * dice. Si abrió mientras tanto, se queda. Si sigue igual, la página entera, que trae un formulario nuevo: nunca dos en la misma página, porque no está escrito que
   * el de Conekta se pueda montar dos veces.
   */
  const otroFormulario = async (): Promise<void> => {
    if ((await revisar()) === 'recarga' || !montado) return;
    if (!caido || s.sinRed || s.envio !== 'libre' || s.compra.pantalla === null) return;
    if (d.haySenal()) recargar();
    else sinSenal();
  };

  /** «Sin internet.»: el navegador lo dijo o una acción no contestó. Se vuelve a preguntar sola. */
  const sinSenal = () => {
    if (!s.sinRed) pon({ sinRed: true });
    agenda();
  };
  /** Volvió la señal: se pregunta ya, en cualquier estado. «Sin internet.» lo quita la respuesta. */
  const conSenal = () => {
    if (recargarConSenal) return recargar();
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
    // Una que ya no es vigente se queda como está hasta saber: reescribirla podría volverla vigente.
    const marca = setTimeout(() => {
      if (s.envio !== 'revisando') d.marcar(vuelta);
    }, 0);
    if (s.envio === 'revisando') void revisar();
    else agenda();
    agendaTarda();
    return () => {
      montado = false;
      for (const t of [marca, sonda, relojTarda, relojAtorado, relojSalida]) clearTimeout(t);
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
    pagoSolo,
    formulario,
    otroFormulario,
    irAPagar,
    conTope,
    recargar,
    sinSenal,
    conSenal,
    alVolver,
  };
}

/** La compra viva de Pago: el motor (`crearMotor`) con la red, la pestaña y la dirección de esta página. */
export function useRevisarCompra(o: OpcionesMotor) {
  const [motor] = useState(() =>
    crearMotor(o, {
      pedir: (vuelve, escribiendo) => revisarCompraAccion(o.inicial.saleId, vuelve, escribiendo),
      recargar: () => window.location.reload(),
      haySenal: () => navigator.onLine !== false,
      puedeRecargar: () => puedeRecargar(o.inicial.saleId),
      marcar: marcarDireccion,
    }),
  );
  const estado = useSyncExternalStore(motor.suscribir, motor.leer, motor.leer);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') motor.alVolver();
    };
    // «Atrás» y el navegador devuelve esta página tal cual (bfcache): se carga de nuevo (como `elige-paquete.tsx`).
    const alMostrar = (e: PageTransitionEvent) => {
      if (e.persisted) motor.recargar();
    };
    const parar = motor.montar();
    // Sin señal desde que abrió.
    if (navigator.onLine === false) motor.sinSenal();
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('offline', motor.sinSenal);
    window.addEventListener('online', motor.conSenal);
    window.addEventListener('pageshow', alMostrar);
    return () => {
      parar();
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('offline', motor.sinSenal);
      window.removeEventListener('online', motor.conSenal);
      window.removeEventListener('pageshow', alMostrar);
    };
  }, [motor]);

  return { ...estado, revisar: motor.revisar, pagar: motor.pagar, pagoSolo: motor.pagoSolo, formulario: motor.formulario, otroFormulario: motor.otroFormulario, irAPagar: motor.irAPagar, conTope: motor.conTope, sinSenal: motor.sinSenal };
}

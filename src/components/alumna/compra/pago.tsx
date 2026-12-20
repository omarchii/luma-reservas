'use client';

import { ChevronLeft, CircleAlert, MessageCircle, WifiOff, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { empezarCompraAccion, reintentarCobroAccion } from '@/app/alumna/_acciones/compra';
import { AButton, aButton } from '@/components/alumna/button';
import { CIRCULO_CAMPANA } from '@/components/alumna/cerrar-hija';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { useSalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { AppColumns } from '@/components/alumna/shell';
import { Spinner } from '@/components/publish/spinner';
import type { MotivoRechazo } from '@/db/schema';
import type { CoachView } from '@/lib/alumna/horario';
import { studioTime } from '@/lib/booking/time';
import { PAGO, llevaVigencia, textosDeEstado, type Mensaje, type TituloCompra } from '@/lib/alumna/compra-textos';
import type { EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { cn } from '@/lib/utils';
import { BoletoCompra, type BajaBoleto } from './boleto-compra';
import { irACompra, queHacer, salirDeCompra, sinRedEsNull } from './ir-a-compra';
import { PiezaCobro, type PiezaCobroRef } from './pieza-cobro';
import { useVentaId } from './use-venta-id';
import { enviarYRevisar, useRevisarCompra } from './use-revisar-compra';

/*
 * Pago (O1 a O3 y R1 de la parte r; T3 del plan de las pantallas de la compra), con las medidas de `mas-3e-o.css` y
 * `mas-3e-r.css`. Pinta solo lo que dice el servidor (`compra.vista.estado`): ninguna pieza da algo por pagado, cobrado o
 * cerrado por su cuenta. Lo único que decide la página es lo que pasa en este aparato: «Pagando…» mientras manda el pago,
 * «Sin internet.» y «Está tardando» a los 2 minutos de «Confirmando».
 *
 * Celular: la cabeza con «Regresar» y la ✕, el título, el boleto, el aviso, la pieza y el botón pegado abajo. Tableta y
 * computadora: todo al centro (R14) y el botón bajo la pieza, de su ancho. Computadora: el armazón de Paquetes, la
 * columna de 550 (496 a 1024) y el boleto en el riel «Tu compra».
 */

export type EleccionDeCompra = {
  typeId: string;
  classId?: string;
  reformerId?: string;
  vio: { priceCents: number; classes: number | null; validityDays: number; startsAt?: string };
};

export type PagoProps = {
  compra: CompraParaAlumna;
  /** La hora del servidor al pintar (ISO): el reloj del lugar corre con ella. */
  ahora: string;
  vuelveDePagar: boolean;
  /** Su clase: «Hoy, 10:00 AM», la coach (foto y nombre corto) y el número de su reformer. */
  clase: { cuando: string; coach: Pick<CoachView, 'short' | 'photo'> | null; coachNombre: string | null; reformer: number | null } | null;
  /** El WhatsApp del estudio con el mensaje de «Un pago o mi paquete» (D5), o null si no hay. */
  escribirUrl: string | null;
  eleccion: EleccionDeCompra;
  /** «Regresar»: a Elige tu paquete con lo de esta compra. */
  regresarHref: string;
  /** La ✕. */
  cerrarHref: string;
  piezaDePrueba: boolean;
  motivos: readonly MotivoRechazo[];
};

/** Los estados con pieza o con «Ir a pagar»: se puede pagar desde aquí. */
const PARA_PAGAR: ReadonlySet<EstadoCompra> = new Set(['por_pagar_con_lugar', 'por_pagar_sin_lugar', 'no_paso']);
/** Solo la ✕ (DIBUJO-o, decisiones 12 y 13; DIBUJO-r, R1). */
const SOLO_EQUIS: ReadonlySet<EstadoCompra> = new Set(['confirmando', 'cerrada', 'muchos_intentos', 'cobrada_de_mas']);

function TituloDe({ t, chico }: { t: TituloCompra; chico: boolean }) {
  return (
    <h1
      className={cn(
        'font-heading tracking-[-0.025em] text-ink [text-wrap:balance]',
        chico ? 'text-(length:--a-l-h2) leading-[1.1] lg:text-[28px]' : 'text-(length:--a-l-h1) leading-[1.1] lg:text-[40px]',
      )}
    >
      {t.antes}
      {t.unido ? '\u00a0' : ' '}
      <em className="not-italic">{t.enfasis}</em>
    </h1>
  );
}

/** El aviso, solo: ícono y letra, sin caja (`.go-msg`). Entra entero en 200 ms subiendo 4 px; con menos movimiento, sin viaje. */
function Aviso({ m, icono, error }: { m: Mensaje; icono: ReactNode; error: boolean }) {
  const quieto = useReducedMotion();
  return (
    <motion.p
      key={m.fuerte + (m.resto ?? '')}
      initial={{ opacity: 0, y: quieto ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      role={error ? 'alert' : 'status'}
      data-aviso-pago
      className="flex items-start gap-2 text-(length:--a-l-txt) leading-[1.4] min-[600px]:justify-center min-[600px]:text-center"
    >
      <span className={cn('mt-0.5 shrink-0 [&_svg]:size-[18px]', error && 'text-em-photo')}>{icono}</span>
      <span className="[text-wrap:balance] text-(--a-txt2)">
        <b className="block font-medium text-ink">{m.fuerte}</b>
        {m.resto}
      </span>
    </motion.p>
  );
}

/**
 * La cabeza de Pago: en celular y tableta «Regresar», LÜMA y la ✕; en computadora «Regresar» con su palabra y la ✕. Con
 * `soloEquis`, sin «Regresar» (en computadora queda su lugar). Mientras paga, las dos se esconden guardando su lugar.
 */
export function CabezaPago({ pagando, soloEquis, regresarHref, cerrarHref }: { pagando: boolean; soloEquis: boolean; regresarHref: string; cerrarHref: string }) {
  const esconde = pagando ? 'invisible' : null;
  const equis = (
    <a href={cerrarHref} aria-label={PAGO.cabeza.cerrar} aria-hidden={pagando || undefined} tabIndex={pagando ? -1 : undefined} onClick={(ev) => (ev.preventDefault(), salirDeCompra(cerrarHref))} className={cn(CIRCULO_CAMPANA, 'hover:bg-(--a-sand)', esconde)}>
      <X aria-hidden className="size-5" strokeWidth={2} />
    </a>
  );
  const regresar = (pc: boolean) =>
    soloEquis ? (
      pc ? <span /> : null
    ) : (
      <a
        href={regresarHref}
        aria-label={PAGO.cabeza.regresarAria}
        aria-hidden={pagando || undefined}
        tabIndex={pagando ? -1 : undefined}
        onClick={(ev) => (ev.preventDefault(), salirDeCompra(regresarHref))}
        className={pc ? cn('inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink no-underline', esconde) : cn(CIRCULO_CAMPANA, 'hover:bg-(--a-sand)', esconde)}
      >
        <ChevronLeft aria-hidden className={pc ? 'size-[18px]' : 'size-5'} strokeWidth={2} />
        {pc ? <span>{PAGO.cabeza.regresar}</span> : null}
      </a>
    );
  return (
    <>
      {/* Celular y tableta: «Regresar», LÜMA y la ✕. */}
      <header className="-mt-1 flex min-h-11 items-center gap-2 lg:hidden">
        {regresar(false)}
        <Marca className="mr-auto ml-1" />
        {equis}
      </header>
      {/* Computadora: «Regresar» con su palabra y la ✕. */}
      <header className="mb-5 hidden min-h-11 items-center justify-between lg:flex">
        {regresar(true)}
        {equis}
      </header>
    </>
  );
}

export function Pago(p: PagoProps) {
  // La pieza, por su `ref` en estado (no se lee un `ref` al pintar).
  const [pieza, setPieza] = useState<PiezaCobroRef | null>(null);
  const [fase, setFase] = useState<'lista' | 'pagando' | 'ocupada'>('lista');
  const estadoInicial = p.compra.vista.estado;
  const conPieza = p.compra.pantalla?.tipo === 'embebido' && PARA_PAGAR.has(estadoInicial);
  const { compra, sinRed, setSinRed, tarda, revisar, pagoEnviado } = useRevisarCompra({ inicial: p.compra, ahora: p.ahora, vuelveDePagar: p.vuelveDePagar, piezaAbierta: conPieza });
  // «Empezar otra vez»: el mismo id mientras la elección sea la misma (R5), no uno nuevo por toque (M10).
  const ventaId = useVentaId(p.eleccion);
  const pagando = fase === 'pagando';
  const soloEquis = SOLO_EQUIS.has(compra.vista.estado);
  // Deslizar para regresar hace lo que «Regresar» (o la ✕ cuando solo hay ✕), con carga completa (R2); nada mientras paga (M7).
  useSalidaDelGesto(() => {
    if (!pagando) salirDeCompra(soloEquis ? p.cerrarHref : p.regresarHref);
  });

  // «Pagar»: la pieza manda el pago; luego se le pregunta al servidor cómo quedó (nunca se da por pagado aquí). «Pagando…»
  // hasta la respuesta de una consulta que salió después de mandarlo (I2).
  const pagar = useCallback(async () => {
    const pz = pieza;
    if (!pz) return;
    setFase('pagando');
    await enviarYRevisar(() => pz.enviar(), { pagoEnviado, revisar, sinRed: () => setSinRed(true) });
    setFase('lista');
  }, [pieza, pagoEnviado, revisar, setSinRed]);

  // Sin señal desde que abrió.
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) setSinRed(true);
  }, [setSinRed]);
  // «Vuelve de pagar» dura 2 minutos en esta página (lo lleva el sondeo); la marca de la dirección se quita para que
  // recargar más tarde no diga «Confirmando» de un pago que ya no está en camino.
  useEffect(() => {
    if (!p.vuelveDePagar) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('volvio');
    // Sin el estado de Next (`null`): así el router también se queda con la dirección sin la marca. Con su estado la tomaba
    // como suya y no la anotaba, y al responder una acción del servidor volvía a poner `?volvio=1`: la recarga siguiente
    // decía «Confirmando» y no traía la pieza (la corrida fallida de las fotos de T3).
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, [p.vuelveDePagar]);

  const v = compra.vista;
  const e = v.estado;
  const textos = textosDeEstado(e, {
    precioCents: compra.totalCents,
    clases: compra.paquete.classes,
    motivoRechazo: v.motivoRechazo,
    claseDespues: v.claseDespues,
    hora: null,
    tarda,
    devolverCents: v.devolverCents,
  });
  // `anulada` y los pagados no llegan aquí (la página): si llegaran, nada que pintar.
  if (!textos) return null;

  const pantalla = PARA_PAGAR.has(e) ? compra.pantalla : null;
  const hayPieza = pantalla?.tipo === 'embebido';
  const redirigir = pantalla?.tipo === 'redirigir' ? pantalla.url : null;
  // «Te lo guardamos hasta las 9:20 AM»: con la hora que trae el sondeo (M6).
  const ofertaHora = compra.ofertaHasta ? studioTime(new Date(compra.ofertaHasta)) : null;

  // La parte de abajo del boleto.
  let baja: BajaBoleto = { tipo: 'nada' };
  if (e !== 'cerrada' && e !== 'cobrada_de_mas' && compra.clase && p.clase) {
    if (v.porQuePerdio) baja = { tipo: 'perdio', motivo: v.porQuePerdio };
    else
      baja = {
        tipo: 'clase',
        cuando: p.clase.cuando,
        coach: p.clase.coach,
        coachNombre: p.clase.coachNombre,
        reformer: compra.lugar?.reformerNumber ?? p.clase.reformer,
        reformerAntes: compra.reformerCambio?.antes ?? null,
        tiempo:
          e === 'confirmando'
            ? null
            : ofertaHora
              ? { tipo: 'oferta', hora: ofertaHora }
              : v.revisandoLugar
                ? { tipo: 'revisando' }
                : compra.lugar
                  ? { tipo: 'reloj', hasta: compra.lugar.hasta, ahora: p.ahora }
                  : null,
      };
  }
  const conClase = baja.tipo === 'clase';

  // El aviso: sin internet gana (es lo último que pasó); si no, el del estado.
  const aviso = sinRed ? (
    <Aviso m={PAGO.sinInternet} icono={<WifiOff aria-hidden strokeWidth={1.8} />} error={false} />
  ) : textos.mensaje ? (
    <Aviso m={textos.mensaje} icono={<CircleAlert aria-hidden strokeWidth={1.8} />} error />
  ) : null;
  // La etiqueta es lo secundario: solo con su clase, sin aviso, y se quita a 360.
  const etiqueta = textos.etiqueta && (e !== 'por_pagar_con_lugar' || (conClase && !aviso)) ? textos.etiqueta : null;
  const marca =
    e === 'confirmando' ? (
      <span role="status" aria-label={PAGO.confirmando.aria} className="grid size-12 shrink-0 place-items-center rounded-full bg-sage text-ink">
        <Spinner className="size-5 border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" />
      </span>
    ) : null;

  const reintentar = async () => {
    setFase('ocupada');
    const r = await sinRedEsNull(reintentarCobroAccion(compra.saleId));
    // `{ abierta: false }`: no se abrió; la página lo dice. Todo lo demás, la página entera dice cómo quedó.
    if (r?.ok && r.data && !r.data.abierta) {
      await revisar();
      setFase('lista');
      return;
    }
    if (r === null) {
      setSinRed(true);
      setFase('lista');
      return;
    }
    // La página entera, sin «vuelve de pagar»: el cobro nuevo todavía no se intenta.
    window.location.replace(window.location.pathname);
  };
  const empezarOtraVez = async () => {
    setFase('ocupada');
    const r = await sinRedEsNull(empezarCompraAccion({ ventaId: ventaId(), ...p.eleccion }));
    const q = queHacer(r);
    if ('ir' in q) return irACompra(q.ir);
    if ('error' in q && q.error === 'red') {
      setSinRed(true);
      setFase('lista');
      return;
    }
    // Lo demás (el precio cambió, la clase se llenó, el lugar se tomó…) lo dice Elige tu paquete.
    salirDeCompra(p.regresarHref);
  };

  // El botón de cada estado.
  let boton: ReactNode = null;
  const B = (texto: string, onClick: () => void, x: { apagado?: boolean; icono?: ReactNode } = {}) => (
    <AButton block loading={pagando || fase === 'ocupada'} apagado={x.apagado} onClick={onClick} data-boton-pago>
      {x.icono}
      {pagando ? PAGO.pagando : texto}
    </AButton>
  );
  if (PARA_PAGAR.has(e)) {
    if (redirigir) boton = B(PAGO.redirigido.boton(compra.totalCents), () => window.location.assign(redirigir), { apagado: sinRed });
    // En `no_paso` con pieza (la pasarela reintenta en el mismo cobro), «Intentar otra vez» paga por la pieza: desviación justificada de R6 (M3).
    else if (hayPieza) boton = B(textos.boton!, () => void pagar(), { apagado: sinRed });
    else boton = B(textos.boton!, () => void reintentar(), { apagado: sinRed });
  } else if (e === 'sin_abrir') boton = B(textos.boton!, () => void reintentar(), { apagado: sinRed });
  else if (e === 'muchos_intentos')
    boton = p.escribirUrl ? (
      <a href={p.escribirUrl} className={aButton({ block: true })} data-boton-pago>
        <MessageCircle aria-hidden strokeWidth={1.8} className="size-[18px]!" />
        {textos.boton}
      </a>
    ) : null;
  else if (e === 'confirmando' && textos.boton) boton = B(textos.boton, () => void revisar());
  else if (e === 'cerrada') boton = B(textos.boton!, () => void empezarOtraVez(), { apagado: sinRed });
  else if (e === 'cobrada_de_mas') boton = B(textos.boton!, () => salirDeCompra('/cuenta/pagos'));
  const liga =
    e === 'cobrada_de_mas' && p.escribirUrl && textos.liga ? (
      <a href={p.escribirUrl} aria-label={textos.ligaAria ?? undefined} data-liga className="inline-flex min-h-11 items-center justify-center self-center text-sm font-medium text-ink no-underline">
        {textos.liga}
      </a>
    ) : null;
  const pie = boton || liga ? (
    <>
      {boton}
      {liga}
    </>
  ) : null;

  const boleto = (fondo?: string) => (
    <BoletoCompra nombre={compra.paquete.name} totalCents={compra.totalCents} vigenciaDias={llevaVigencia(e) ? compra.paquete.validityDays : null} enFila={compra.empiezaEnFila} baja={baja} fondo={fondo} />
  );
  const apoyo = redirigir && !aviso && !pagando ? <p className="text-sm leading-[1.45] text-(--a-txt2) [text-wrap:balance] min-[600px]:text-center">{PAGO.redirigido.apoyo}</p> : null;

  return (
    <AppColumns
      railLabel={PAGO.riel}
      railDesktopOnly
      rail={
        <section aria-label={PAGO.riel} className="flex flex-col gap-3">
          <p className={ET}>{PAGO.riel}</p>
          {boleto()}
        </section>
      }
    >
      <div data-pago={e} className={cn('flex flex-col gap-4 max-lg:px-1 min-[600px]:gap-5 min-[600px]:pt-2 lg:pt-0', pie && 'max-[599px]:pb-[104px]', pie && liga && 'max-[599px]:pb-[152px]')}>
        <CabezaPago pagando={pagando} soloEquis={soloEquis} regresarHref={p.regresarHref} cerrarHref={p.cerrarHref} />
        <div className="flex flex-col gap-4 min-[600px]:gap-5 lg:mx-auto lg:w-full lg:max-w-[550px]">
          <div className={cn('flex flex-col min-[600px]:items-center min-[600px]:text-center', marca ? 'gap-3' : null)}>
            {marca}
            <div className="flex min-w-0 flex-col">
              {etiqueta ? <p className={cn(ET, 'mb-0.5 max-[374px]:hidden')}>{etiqueta}</p> : null}
              <TituloDe t={textos.titulo!} chico={PARA_PAGAR.has(e) || e === 'sin_abrir' || e === 'muchos_intentos'} />
              {textos.lead ? <p className="mt-2 text-(length:--a-l-txt) leading-[1.5] text-(--a-txt2) [text-wrap:balance]">{textos.lead}</p> : null}
            </div>
          </div>
          <div className="lg:hidden">{boleto()}</div>
          {aviso}
          {apoyo}
          {hayPieza ? <PiezaCobro ref={setPieza} saleId={compra.saleId} prueba={p.piezaDePrueba} motivos={p.motivos} quieta={pagando} /> : null}
          {pie ? (
            <div data-pie-pago className="flex flex-col items-stretch gap-1 max-[599px]:fixed max-[599px]:inset-x-0 max-[599px]:bottom-0 max-[599px]:z-30 max-[599px]:border-t max-[599px]:border-[rgba(44,44,44,.1)] max-[599px]:bg-background max-[599px]:px-6 max-[599px]:pt-3 max-[599px]:pb-[calc(env(safe-area-inset-bottom)+20px)] min-[600px]:mt-1 min-[600px]:items-center min-[600px]:[&>*]:w-full min-[600px]:[&>[data-liga]]:w-auto">
              {pie}
            </div>
          ) : null}
        </div>
      </div>
    </AppColumns>
  );
}

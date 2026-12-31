'use client';

import { ChevronLeft, CircleAlert, WifiOff, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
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
import type { DatosTransferir, LigasPedir } from '@/lib/alumna/escribenos';
import { PAGO, llevaVigencia, textosDeEstado, type Mensaje, type TituloCompra } from '@/lib/alumna/compra-textos';
import type { EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import type { Volvio } from '@/lib/compra/volver';
import { cn } from '@/lib/utils';
import { BoletoCompra, type BajaBoleto } from './boleto-compra';
import { datosConekta } from './conekta-componente';
import { EscribirEstudio } from './escribir-estudio';
import { irACompra, queHacer, salirDeCompra, sinRedEsNull } from './ir-a-compra';
import { PiezaCobro, type PiezaCobroRef } from './pieza-cobro';
import { Transferir } from './transferir';
import { useVentaId } from './use-venta-id';
import { useRevisarCompra } from './use-revisar-compra';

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
  /** La marca de la dirección (`volvioDe`): cuándo mandó su pago y si todavía «vuelve de pagar». */
  volvio: Volvio | null;
  /** Su clase: «Hoy, 10:00 AM», la coach (foto y nombre corto) y el número de su reformer. */
  clase: { cuando: string; coach: Pick<CoachView, 'short' | 'photo'> | null; coachNombre: string | null } | null;
  /** El WhatsApp del estudio con el mensaje de «Un pago o mi paquete» (D5), o null si no hay. */
  escribirUrl: string | null;
  /** «Escribir al estudio» cuando la pasarela no acepta su correo (Parte zk), o null sin WhatsApp: entonces, Escríbenos. */
  pedir: LigasPedir;
  /** «¿Prefieres transferir?»: con quién hablar (parte w). */
  transferir: DatosTransferir;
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
const SOLO_EQUIS: ReadonlySet<EstadoCompra> = new Set(['confirmando', 'cerrada', 'muchos_intentos', 'correo_no_aceptado', 'cobrada_de_mas']);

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

/**
 * El aviso, solo: ícono y letra, sin caja (`.go-msg`). Desde 600 px el grupo va al centro con la letra a la izquierda dentro,
 * para que el ícono no quede lejos del texto (decisión del usuario del 2026-12-21). Entra entero en 200 ms subiendo 4 px;
 * con menos movimiento, sin viaje.
 */
function Aviso({ m, icono, error, largo = false }: { m: Mensaje; icono: ReactNode; error: boolean; /** Reparte sus palabras para no dejar una sola abajo (`.gzk .go-msg span`). */ largo?: boolean }) {
  const quieto = useReducedMotion();
  return (
    <motion.p
      key={m.fuerte + (m.resto ?? '')}
      initial={{ opacity: 0, y: quieto ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      role={error ? 'alert' : 'status'}
      data-aviso-pago
      className="flex items-start gap-2 text-(length:--a-l-txt) leading-[1.4] min-[600px]:mx-auto min-[600px]:w-fit"
    >
      <span className={cn('mt-0.5 shrink-0 [&_svg]:size-[18px]', error && 'text-em-photo')}>{icono}</span>
      <span className={cn('text-(--a-txt2)', largo ? '[text-wrap:pretty]' : '[text-wrap:balance]')}>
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
  // Mientras contesta «Intentar otra vez» o «Empezar otra vez».
  const [ocupada, setOcupada] = useState(false);
  // «Empezar otra vez» contestó `muchas_compras`: lo dice aquí (respuesta 6).
  const [muchas, setMuchas] = useState(false);
  const estadoInicial = p.compra.vista.estado;
  // Con la pieza o con «Ir a pagar» puede estar pagando: se pregunta cada 15 s.
  const piezaAbierta = p.compra.pantalla !== null && PARA_PAGAR.has(estadoInicial);
  const { compra, sinRed, tarda, envio, atorado, recargando, sinCobro, revisar, pagar, pagoSolo, formulario, otroFormulario, irAPagar, conTope, sinSenal } = useRevisarCompra({ inicial: p.compra, ahora: p.ahora, volvio: p.volvio, piezaAbierta });
  const noAbrio = pieza?.fallo === true;
  useEffect(() => formulario(noAbrio), [formulario, noAbrio]);
  // «Empezar otra vez»: el mismo id mientras la elección sea la misma (R5), no uno nuevo por toque (M10).
  const ventaId = useVentaId(p.eleccion);
  // «Pagando…» desde que se manda hasta saber cómo quedó; sin internet se dice eso, con el botón apagado (DIBUJO-o, 11).
  const pagando = (envio === 'mandando' || envio === 'por_saber') && !sinRed && PARA_PAGAR.has(compra.vista.estado);
  // Mientras paga no hay salida (DIBUJO-o, 9), salvo que lleve 30 s sin respuesta: su pago sigue y se le avisa.
  const sinSalida = pagando && !atorado;
  const soloEquis = SOLO_EQUIS.has(compra.vista.estado);
  // Deslizar para regresar hace lo que «Regresar» (o la ✕ cuando solo hay ✕), con carga completa (R2); nada mientras paga (M7).
  useSalidaDelGesto(() => {
    if (!sinSalida) salirDeCompra(soloEquis ? p.cerrarHref : p.regresarHref);
  });

  const v = compra.vista;
  const e = v.estado;
  // «Te lo guardamos hasta las 9:20 AM»: con la hora que trae el sondeo (M6).
  const ofertaHora = compra.ofertaHasta ? studioTime(new Date(compra.ofertaHasta)) : null;
  const pantalla = PARA_PAGAR.has(e) ? compra.pantalla : null;
  const hayPieza = pantalla?.tipo === 'embebido';
  const conekta = pantalla?.tipo === 'embebido' && !p.piezaDePrueba ? datosConekta(pantalla.datos) : null;
  // El formulario de Conekta no cargó: lo mismo que `sin_abrir`, con «No se te cobró nada.» (aprobado el 2026-12-25). Solo si el
  // servidor lo confirmó después (`sinCobro`) y sin ningún pago mandado o por saber; mientras, como cargando. Sin internet manda su
  // aviso, y con la página entera en camino no se dice nada.
  const noAbre = conekta !== null && noAbrio && sinCobro && envio === 'libre' && !sinRed && !recargando;
  /** Lo que se ve: el estado que dice el servidor o, si no cargó el formulario, `sin_abrir`. */
  const ve: EstadoCompra = noAbre ? 'sin_abrir' : e;
  const textos = textosDeEstado(ve, {
    precioCents: compra.totalCents,
    clases: compra.paquete.classes,
    motivoRechazo: v.motivoRechazo,
    claseDespues: v.claseDespues,
    hora: null,
    tarda,
    devolverCents: v.devolverCents,
    devueltoCents: v.devueltoCents,
    enRevision: v.enRevision,
    otraSinEntregar: v.otraSinEntregar,
    oferta: ofertaHora !== null,
  });
  // `anulada` y los pagados no llegan aquí (la página): si llegaran, nada que pintar.
  if (!textos) return null;

  // «Pagar» apagado mientras la pieza de Conekta carga (DIBUJO-o, «De quién es el botón de pagar»): hasta que dé su función de cobrar.
  const cargaPieza = conekta !== null && !pieza?.lista;
  const redirigir = pantalla?.tipo === 'redirigir' ? pantalla.url : null;

  // La parte de abajo del boleto.
  let baja: BajaBoleto = { tipo: 'nada' };
  if (e !== 'cerrada' && e !== 'cobrada_de_mas' && compra.clase && p.clase) {
    // Una oferta viva de la lista de espera en esa clase manda sobre cómo perdió antes el lugar apartado (G1): el renglón
    // de «lo perdió» es solo cuando no hay nada vivo.
    if (v.porQuePerdio && !ofertaHora) baja = { tipo: 'perdio', motivo: v.porQuePerdio };
    else
      baja = {
        tipo: 'clase',
        cuando: p.clase.cuando,
        coach: p.clase.coach,
        coachNombre: p.clase.coachNombre,
        // Con la oferta viva, el reformer que se le guarda (Fable, sesión 6, punto 2); sin él, ninguno: no se inventa.
        reformer: ofertaHora ? compra.ofertaReformer : (compra.lugar?.reformerNumber ?? null),
        reformerCambio: compra.reformerCambio,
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
  const muchos = e === 'cerrada' && muchas;

  // El aviso: sin internet gana (es lo último que pasó); si no, el del estado.
  const aviso = sinRed ? (
    // «Lo que escribiste sigue aquí.» solo con la pieza de la tarjeta a la vista (R28). Es error: ícono en tierra (`mas-3e-o.js:108`).
    <Aviso m={hayPieza && !cargaPieza ? PAGO.sinInternet : { ...PAGO.sinInternet, resto: null }} icono={<WifiOff aria-hidden strokeWidth={1.8} />} error />
  ) : muchos || textos.mensaje ? (
    <Aviso m={muchos ? PAGO.muchos : textos.mensaje!} icono={<CircleAlert aria-hidden strokeWidth={1.8} />} error largo={e === 'correo_no_aceptado'} />
  ) : null;
  // «Para reservar tu clase» es lo secundario: solo con su clase (también la de una oferta viva), sin aviso, y se quita a
  // 360. Las otras etiquetas («Tu compra», «Tu pago») se quedan a 360 (`r-pago-360`).
  const porPagar = e === 'por_pagar_con_lugar' || e === 'por_pagar_sin_lugar';
  const etiqueta = textos.etiqueta && (!porPagar || (conClase && !aviso)) ? textos.etiqueta : null;
  const marca =
    e === 'confirmando' ? (
      <span role="status" aria-label={PAGO.confirmando.aria} className="grid size-12 shrink-0 place-items-center rounded-full bg-sage text-ink">
        <Spinner className="size-5 border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" />
      </span>
    ) : null;

  const reintentar = async () => {
    setOcupada(true);
    const r = await conTope(sinRedEsNull(reintentarCobroAccion(compra.saleId)));
    // No contestó y la página entera ya viene: el botón sigue ocupado.
    if (r === 'recarga') return;
    // `{ abierta: false }`: no se abrió; la página lo dice. Todo lo demás, la página entera dice cómo quedó.
    if (r?.ok && r.data && !r.data.abierta) {
      if ((await revisar()) !== 'recarga') setOcupada(false);
      return;
    }
    if (r === null) {
      sinSenal();
      setOcupada(false);
      return;
    }
    // La página entera, sin «vuelve de pagar»: el cobro nuevo todavía no se intenta.
    window.location.replace(window.location.pathname);
  };
  // Repetirla es seguro: con el mismo `ventaId` el servidor devuelve la misma compra (`porVentaId` de `empezar.ts`).
  const empezarOtraVez = async () => {
    setOcupada(true);
    setMuchas(false);
    const r = await conTope(sinRedEsNull(empezarCompraAccion({ ventaId: ventaId(), ...p.eleccion })));
    if (r === 'recarga') return;
    const q = queHacer(r);
    if ('ir' in q) return irACompra(q.ir);
    if ('error' in q && q.error === 'red') {
      sinSenal();
      setOcupada(false);
      return;
    }
    if ('error' in q && q.error === 'muchas_compras') {
      setMuchas(true);
      setOcupada(false);
      return;
    }
    // Lo demás (el precio cambió, la clase se llenó, el lugar se tomó…) lo dice Elige tu paquete.
    salirDeCompra(p.regresarHref);
  };

  // «¿Prefieres transferir?»: mientras se puede pagar o volver a intentar, también sin internet y mientras carga la tarjeta.
  const conTransferir = PARA_PAGAR.has(ve) && !redirigir && compra.totalCents > 0;
  // Nunca con un pago mandado del que no se sabe (`envio`), aunque se haya ido el internet: sería un segundo camino con uno en
  // curso. Se esconde guardando su lugar, para que la tarjeta no se mueva (aprobado por el usuario el 2026-12-22).
  const escondeTransferir = envio !== 'libre' || recargando;

  // El botón de cada estado.
  let boton: ReactNode = null;
  // Apagado sin internet, mientras llega la página entera y mientras no se sepa cómo quedó un pago (spec 3b §17, caso 3).
  const apagado = sinRed || recargando;
  const sinPagar = apagado || envio !== 'libre';
  const B = (texto: string, onClick: () => void, x: { apagado?: boolean; icono?: ReactNode } = {}) => (
    // Solo en Pago: ocupado en carbón pleno y apagado al 38 % (`.ln.go-pg .btn.ocup` y `.go-apagado`); el resto de la app, .82 y 50 %.
    <AButton block loading={pagando || ocupada} apagado={x.apagado} onClick={onClick} className="not-disabled:aria-busy:opacity-100 data-apagado:opacity-[.38]" data-boton-pago>
      {x.icono}
      {pagando ? PAGO.pagando : texto}
    </AButton>
  );
  const abrirOtraVez = async () => {
    setOcupada(true);
    await otroFormulario();
    setOcupada(false);
  };
  if (noAbre) boton = B(textos.boton!, () => void abrirOtraVez());
  else if (PARA_PAGAR.has(e)) {
    if (redirigir) boton = B(PAGO.redirigido.boton(compra.totalCents), () => irAPagar(() => window.location.assign(redirigir)), { apagado: sinPagar });
    // En `no_paso` con pieza (la pasarela reintenta en el mismo cobro), «Intentar otra vez» paga por la pieza: desviación justificada de R6 (M3).
    else if (hayPieza) boton = B(textos.boton!, () => pieza && void pagar(() => pieza.enviar()), { apagado: sinPagar || cargaPieza });
    else boton = B(textos.boton!, () => void reintentar(), { apagado: sinPagar });
  } else if (e === 'sin_abrir') boton = B(textos.boton!, () => void reintentar(), { apagado: sinPagar });
  else if (e === 'muchos_intentos') boton = p.escribirUrl ? <EscribirEstudio href={p.escribirUrl} data-boton-pago /> : null;
  else if (e === 'correo_no_aceptado')
    boton = p.pedir ? (
      <EscribirEstudio href={conClase ? p.pedir.conClase : p.pedir.sinClase} data-boton-pago />
    ) : (
      // Con carga completa: `<a>` (R2).
      <a href="/cuenta/escribenos" className={aButton({ block: true })} data-boton-pago>
        {PAGO.escribenos}
      </a>
    );
  else if (muchos && p.escribirUrl) boton = <EscribirEstudio href={p.escribirUrl} data-boton-pago />;
  else if (e === 'confirmando' && textos.boton) boton = B(textos.boton, () => void revisar());
  else if (e === 'cerrada') boton = B(textos.boton!, () => void empezarOtraVez(), { apagado: sinPagar });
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
  // `geometricPrecision`: Chromium en Linux redondea cada letra a px enteros y el renglón medía 345 de 342 a 390; sin redondear
  // mide 337, como en el dibujo, y queda dentro de la columna; bajo unos 385 px parte en dos. Donde la letra ya no se redondea no cambia nada.
  const apoyo = redirigir && !aviso && !pagando ? <p className="text-sm leading-[1.45] text-(--a-txt2) [text-wrap:balance] max-[599px]:[text-rendering:geometricPrecision] min-[600px]:text-center">{PAGO.redirigido.apoyo}</p> : null;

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
      <div data-pago={ve} className={cn('flex flex-col gap-4 max-lg:px-1 min-[600px]:gap-5 min-[600px]:pt-2 lg:pt-0', pie && 'max-[599px]:pb-[104px]', pie && liga && 'max-[599px]:pb-[152px]')}>
        <CabezaPago pagando={sinSalida} soloEquis={soloEquis} regresarHref={p.regresarHref} cerrarHref={p.cerrarHref} />
        <div className={cn('flex flex-col gap-4 min-[600px]:gap-5 lg:mx-auto lg:w-full lg:max-w-[550px]', noAbre && 'relative')}>
          {/* `.ln .tit` separa 16 sus renglones, y `.go-tit` suma 2 a la etiqueta y 8 al apoyo: 18 y 24 del título. */}
          <div className={cn('flex flex-col min-[600px]:items-center min-[600px]:text-center', marca ? 'gap-3' : null)}>
            {marca}
            <div className="flex min-w-0 flex-col">
              {etiqueta ? <p className={cn(ET, 'mb-[18px]', etiqueta === PAGO.etiqueta && 'max-[374px]:hidden')}>{etiqueta}</p> : null}
              <TituloDe t={textos.titulo!} chico={PARA_PAGAR.has(e) || e === 'sin_abrir' || e === 'muchos_intentos' || e === 'correo_no_aceptado'} />
              {/* «Ya tenías tu paquete…» en computadora va justo en la columna de 550 (548 en el dibujo): `geometricPrecision` quita
                  el redondeo de letras de Chromium en Linux, que lo hacía de 568. Con $2,650 o $3,400 (552 y 554), y siempre a 1024 (496), parte en dos. */}
              {textos.lead ? <p className={cn('mt-6 text-[length:clamp(16px,16px_+_(100vw_-_400px)_*_2_/_30,18px)] leading-[1.625] text-(--a-txt2) [text-wrap:balance]', e === 'cobrada_de_mas' && 'lg:[text-rendering:geometricPrecision]')}>{textos.lead}</p> : null}
            </div>
          </div>
          <div className="lg:hidden">{boleto()}</div>
          {aviso}
          {apoyo}
          <Transferir datos={p.transferir} conClase={conClase} sale={conTransferir} escondida={escondeTransferir} sinAbrir={noAbre} />
          {hayPieza ? <PiezaCobro ref={setPieza} saleId={compra.saleId} prueba={p.piezaDePrueba} motivos={p.motivos} quieta={pagando} conekta={conekta} alPagarSola={pagoSolo} escondida={noAbre} /> : null}
          {pie ? (
            <div data-pie-pago className="flex flex-col items-stretch gap-1 max-[599px]:fixed max-[599px]:inset-x-0 max-[599px]:bottom-0 max-[599px]:z-30 max-[599px]:border-t max-[599px]:border-[rgba(44,44,44,.1)] max-[599px]:bg-background max-[599px]:px-6 max-[599px]:pt-3 max-[599px]:pb-[calc(env(safe-area-inset-bottom)+20px)] min-[600px]:mt-1 lg:mt-0 min-[600px]:items-center min-[600px]:[&>*]:w-full min-[600px]:[&>[data-liga]]:w-auto">
              {pie}
            </div>
          ) : null}
        </div>
      </div>
    </AppColumns>
  );
}

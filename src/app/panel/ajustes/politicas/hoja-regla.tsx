'use client';

import { Bell, Calendar, CircleCheck, Clock, FileText, Info, Plus, Search, Ticket, User, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button, buttonVariants } from '@/components/ui/button';
import { studioDate } from '@/lib/booking/time';
import type { ReglaAjuste, ReglaCambiada, VistaPrevia } from '@/lib/equipo/politicas';
import { brinco, conDetalle, intentar, loNuevo, refrescaSiChoca, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { dicenOtraCosa, ligaDeEnTextos } from '@/lib/panel/ajustes/liga-textos';
import {
  AVISANDO,
  CAMBIA_PRIMERO,
  NO_SE_AVISO,
  NO_SE_CARGO_VISTA,
  NO_SE_QUITO,
  QUITANDO,
  YA_QUEDO,
  apoyoConLupa,
  apoyoDe,
  bajoElNumero,
  bajoTituloDesde,
  conDeshacer,
  botonAvisar,
  botonDesde,
  enLaCampana,
  etiquetaAlumnas,
  etiquetaReservas,
  fechasDesde,
  listoYaNoCambia,
  pideDesde,
  preguntaDe,
  quitarCambioTexto,
  renglonDesde,
  resumenCambio,
  sabianDelCambio,
  siguiente,
  textoAvisadas,
  textoBoton,
  textoListo,
  usanLaApp,
  valorTexto,
  yaNoCambia,
  type ReglaNumero,
} from '@/lib/panel/ajustes/politicas';
import { cn } from '@/lib/utils';
import { avisarCambioReglaAction, cambiarReglaAction, vistaPreviaReglaAction } from '../actions';

/**
 * Los pasos de la hoja (grupo F, una cosa por paso): el número; «¿Desde cuándo vale?» (solo al subir las horas); «Ya
 * quedó guardado» (el aviso a las alumnas); «Los Términos dicen otra cosa» (solo si existe Textos legales, `conTerminos`);
 * y «Ya no cambia…» (al quitar un cambio del que ya se les había avisado).
 */
type Paso = 'numero' | 'desde' | 'aviso' | 'terminos' | 'yaNoCambia';
type Ocupado = 'guardando' | 'avisando' | 'quitando' | null;

/** El error de una acción: el del servidor si dice qué pasó; si no, el del dibujo para esa acción. */
const fallo = (r: { message: string } | null, delDibujo: string) => (r && conDetalle(r.message) ? r.message : delDibujo);

/** − o + (`.b3-num .c-ib`, p3-linea.css:71-72): 44, blanco con línea marcada, letra 22; en la orilla, apagado a .35. */
export function BotonPaso({ etiqueta, onClick, children }: { etiqueta: string; onClick: (() => void) | null; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      disabled={onClick === null}
      onClick={onClick ?? undefined}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-[1.375rem] text-ink inset-ring inset-ring-line-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-35 motion-safe:transition-transform motion-safe:ease-ui motion-safe:active:scale-[.94] [&>svg]:size-5"
    >
      {children}
    </button>
  );
}

/**
 * La pista de «¿Desde cuándo vale?» (`.b1-seg.b3-fs`, p1-linea.css:47-51 y p3-linea.css:126): tres píldoras en un
 * renglón, 5 entre ellas; la elegida en carbón con letra marfil (como las metas); en computadora, al pasar el ratón, las
 * otras se pintan en arena. La elegida da su brinquito.
 */
function PistaDesde({ opciones, valor, onChange }: { opciones: { value: string; label: string }[]; valor: string; onChange: (v: string) => void }) {
  const quieta = useReducedMotion();
  return (
    <div role="group" aria-label="Desde cuándo" className="flex flex-nowrap justify-center gap-[5px] self-center">
      {opciones.map((o) => {
        const on = o.value === valor;
        return (
          <motion.button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => !on && onChange(o.value)}
            {...brinco(quieta, on)}
            className={cn(
              'min-h-11 rounded-full px-3.5 text-[0.9375rem] font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
              on ? 'bg-primary text-primary-foreground' : 'bg-surface text-ink shadow-card lg:hover:bg-arena',
            )}
          >
            {o.label}
          </motion.button>
        );
      })}
    </div>
  );
}

/**
 * La hoja de una regla de número (`numHoja`, p3-linea.js:59-66; grupo F del bloque 10): − el valor en grande +, y el
 * botón dice cómo va a quedar («Guardar: …»). Subir «Cancela sin perder su clase» sigue en «¿Desde cuándo vale?»; si al
 * guardar hay a quién avisar, «Ya quedó guardado»; después, si los Términos dicen otro número y Textos legales existe,
 * su hoja. Lo último que se le dice es el «Listo» (con «Deshacer»), salvo que ya se le haya dicho que se les avisó. Un
 * choque enseña lo de ahora (spec 9).
 */
export function HojaRegla({
  regla,
  conTerminos,
  open,
  onOpenChange,
  onQuitado,
}: {
  regla: ReglaNumero;
  conTerminos: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Se quitó el cambio para otro día (con la marca que tenía): la lista deja de decirlo sin esperar la lectura nueva. */
  onQuitado?: (marca: string) => void;
}) {
  const [base, setBase] = useState(regla);
  const [valor, setValor] = useState(regla.valor);
  const [paso, setPaso] = useState<Paso>('numero');
  // El día de Cancún de cuando se abrió «¿Desde cuándo vale?» (no el de cuando se dibujó la página).
  const [hoy, setHoy] = useState(() => studioDate(new Date()));
  const [desde, setDesde] = useState(hoy);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<Ocupado>(null);
  const [hecho, setHecho] = useState<ReglaCambiada | null>(null);
  // El día del cambio que se quitó (para «Ya no cambia el 18 dic»).
  const [quitado, setQuitado] = useState<string | null>(null);
  // Ya se dijo arriba algo de lo que pasó («Listo. Les avisamos a 12 alumnas.»): al terminar no se repite.
  const [dicho, setDicho] = useState(false);
  // Cuántas reservas y alumnas pierden tiempo para cancelar, para la fecha elegida (lectura: no guarda nada).
  const vista = useLectura<VistaPrevia>(open && paso === 'desde' ? `${valor}|${desde}` : null, () => vistaPreviaReglaAction({ clave: base.clave, valor, desde }));
  const cerrar = () => onOpenChange(false);
  const router = useRouter();
  // Algo va en camino (guardar, quitar, avisar): lo demás se ve igual pero no hace nada, y la hoja no se cierra.
  const enCurso = useRef(false);
  // «Deshacer» solo si se escribió algo y antes no había un cambio guardado para otro día (deshacer lo borraría).
  const deshacible = useRef(false);
  async function enCamino<T>(como: Exclude<Ocupado, null>, accion: () => Promise<T>): Promise<T | null> {
    enCurso.current = true;
    setOcupado(como);
    setError(null);
    try {
      return await intentar(accion);
    } finally {
      enCurso.current = false;
      setOcupado(null);
    }
  }

  /**
   * «Listo» con «Deshacer»: lo de antes con la marca nueva, por la misma acción. En una regla con fecha, lo de antes vale
   * desde hoy (quita el cambio para otro día; si se habían bajado las horas, volver a subirlas pide `desde`).
   */
  function listo(c: ReglaCambiada) {
    if (!deshacible.current) return void avisarListo(textoListo(c));
    // El día se toma al apretar «Deshacer»: pasada la medianoche no manda ayer.
    const desdeHoy = () => (c.regla.tipo === 'numero' && c.regla.conFecha ? { desde: studioDate(new Date()) } : {});
    avisarListo(
      textoListo(c),
      refrescaSiChoca(
        () => router.refresh(),
        () => cambiarReglaAction({ clave: c.regla.clave, valor: c.antes, marca: c.regla.marca, ...desdeHoy() }),
      ),
    );
  }
  const terminosPendientes = (c: ReglaCambiada) => conTerminos && c.enTextos.length > 0;
  /** Al terminar: el «Listo» si nada se dijo antes, y cerrar. */
  function terminar(c: ReglaCambiada, yaDicho = dicho) {
    if (!yaDicho) listo(c);
    cerrar();
  }

  async function guardar(cambio: { valor: number; desde?: string }) {
    if (enCurso.current) return;
    const habiaOtroDia = base.programado !== null;
    const r = await enCamino('guardando', () => cambiarReglaAction({ clave: base.clave, marca: base.marca, ...cambio }));
    if (r?.ok) {
      const c = r.data;
      deshacible.current = conDeshacer(c, habiaOtroDia);
      setHecho(c);
      if (c.aviso?.tipo === 'cambia' && c.aviso.alumnas > 0) return setPaso('aviso');
      if (terminosPendientes(c)) return setPaso('terminos');
      return terminar(c, false);
    }
    const nuevo = loNuevo<ReglaAjuste>(r);
    if (nuevo?.tipo === 'numero') {
      setBase(nuevo);
      setPaso('numero');
      router.refresh(); // el renglón de atrás, también con lo de ahora
    }
    setError(textoDeFallo(r));
  }

  /** «Quitar el cambio del 18 dic»: mandar lo que vale hoy (`destinoDe`, sin preguntar). */
  async function quitar() {
    const dia = base.programado?.desde;
    const marca = base.marca;
    if (!dia || enCurso.current) return;
    const r = await enCamino('quitando', () => cambiarReglaAction({ clave: base.clave, marca: base.marca, valor: base.valor }));
    if (r?.ok) {
      onQuitado?.(marca);
      if (r.data.aviso?.tipo === 'yaNoCambia' && r.data.aviso.alumnas > 0) {
        setHecho(r.data);
        setQuitado(dia);
        return setPaso('yaNoCambia');
      }
      avisarListo(listoYaNoCambia(dia));
      return cerrar();
    }
    const nuevo = loNuevo<ReglaAjuste>(r);
    if (nuevo?.tipo === 'numero') {
      setBase(nuevo);
      router.refresh();
    }
    setError(fallo(r, NO_SE_QUITO));
  }

  async function avisar(c: ReglaCambiada) {
    if (enCurso.current) return;
    const r = await enCamino('avisando', () => avisarCambioReglaAction({ clave: c.regla.clave, marca: c.regla.marca }));
    if (!r?.ok) {
      // Un choque: de regreso al número con lo de ahora y la frase del choque, como al guardar (no queda la marca vieja).
      const nuevo = loNuevo<ReglaAjuste>(r);
      if (nuevo?.tipo === 'numero') {
        setBase(nuevo);
        setValor(nuevo.valor);
        setHecho(null);
        setDicho(false);
        setPaso('numero');
        router.refresh();
        return setError(textoDeFallo(r));
      }
      return setError(fallo(r, NO_SE_AVISO));
    }
    const avisadas = r.data.avisadas;
    if (paso === 'yaNoCambia') {
      avisarListo(avisadas > 0 ? textoAvisadas(avisadas) : listoYaNoCambia(quitado ?? ''));
      return cerrar();
    }
    // Con 0 (ya se les había avisado) no se dice nada nuevo: al terminar sale el «Listo» de siempre.
    const yaDicho = avisadas > 0;
    if (yaDicho) avisarListo(textoAvisadas(avisadas));
    setDicho(yaDicho);
    if (terminosPendientes(c)) return setPaso('terminos');
    terminar(c, yaDicho);
  }

  function noAvisar(c: ReglaCambiada) {
    if (enCurso.current) return;
    setError(null);
    if (paso === 'yaNoCambia') {
      avisarListo(listoYaNoCambia(quitado ?? ''));
      return cerrar();
    }
    if (terminosPendientes(c)) return setPaso('terminos');
    terminar(c);
  }

  function seguir() {
    if (enCurso.current) return;
    if (!pideDesde(base, valor)) return void guardar({ valor });
    const ahora = studioDate(new Date());
    setHoy(ahora);
    setDesde(ahora);
    setError(null);
    setPaso('desde');
  }

  const guardando = ocupado !== null;
  let cuerpo: ReactNode = null;
  let apoyo: ReactNode[] = [];
  let errorVisible = error;
  let principal: ReactNode = null;
  let secundario: ReactNode = null;

  if (paso === 'numero') {
    const menos = siguiente(base, valor, -1);
    const mas = siguiente(base, valor, 1);
    const boton = textoBoton(base, valor);
    const ap = apoyoDe(base.clave);
    const liga = quitarCambioTexto(base);
    const cambiaA = (v: number) => {
      if (enCurso.current) return; // se ve igual, pero mientras guarda o quita no cambia nada
      setValor(v);
      setError(null);
    };
    cuerpo = (
      <>
        {/* b3-num (p3-linea.css:67-70): 18 de espacio, el centro de 170, el valor 30/1.15 en serif y «Hoy: …» 14 secundaria.
            El centro mide lo que su valor (170 o más); a 390 un valor largo («Hasta 6 horas antes») parte en dos renglones: en
            uno no cabe sin taparse con − y + (hojas.css:130). */}
        <div className="flex items-center justify-center gap-[1.125rem]">
          <BotonPaso etiqueta="Menos" onClick={menos === null ? null : () => cambiaA(menos)}>
            {/* El «−» es letra, como en el dibujo (`.b3-num .c-ib`, p3-linea.css:71: 22/1): el ícono salía más largo. */}
            <span aria-hidden className="text-[1.375rem] leading-none">−</span>
          </BotonPaso>
          <p aria-live="polite" className="flex min-w-[10.625rem] shrink flex-col items-center gap-0.5 text-center">
            <b className="font-heading text-[1.875rem] leading-[1.15] font-normal text-balance">{valorTexto(base, valor)}</b>
            <span className="text-sm whitespace-nowrap text-muted-ink">{bajoElNumero(base, valor)}</span>
          </p>
          <BotonPaso etiqueta="Más" onClick={mas === null ? null : () => cambiaA(mas)}>
            <Plus />
          </BotonPaso>
        </div>
        {/* La liga bajo el número (`.e3-lg`, hojas.css:120): sin raya, sin pedir confirmación. Con error se queda (es lo
            que se intentó); mientras quita, «Quitando el cambio…» apagado. */}
        {liga ? (
          <Button variant="link" className="-mt-3.5 -mb-3 self-center no-underline" disabled={ocupado === 'quitando'} onClick={quitar}>
            {ocupado === 'quitando' ? QUITANDO : liga}
          </Button>
        ) : null}
      </>
    );
    apoyo = ap ? [<Pie key="apoyo" icono={apoyoConLupa(base.clave) ? <Search /> : <User />}>{ap}</Pie>] : [];
    principal =
      boton === null ? (
        <Button disabled>{CAMBIA_PRIMERO}</Button>
      ) : (
        <Button loading={ocupado === 'guardando'} onClick={seguir}>
          {boton}
        </Button>
      );
  } else if (paso === 'desde') {
    const v = vista?.tipo === 'lista' ? vista.datos : null;
    const renglon = vista?.tipo === 'lista' ? renglonDesde(v, desde !== hoy) : null;
    cuerpo = (
      <>
        <CambiaEncabezado icono={<Clock />} titulo="¿Desde cuándo vale?" bajoTitulo={bajoTituloDesde(base, valor)} bajoTituloSoloPc />
        <PistaDesde
          opciones={fechasDesde(hoy)}
          valor={desde}
          onChange={(d) => {
            if (guardando) return;
            setDesde(d);
            setError(null);
          }}
        />
        {/* Mientras llegan los números, dos huesos de su alto (`.e3-hs .c-hueso`, hojas.css:122: 105, radio 20). */}
        {vista?.tipo === 'cargando' ? (
          <Forma alto={105} renglones={2} className="grid grid-cols-2 gap-2 [&>[data-hueso]]:rounded-[1.25rem]" />
        ) : v && v.reservas > 0 ? (
          <NumerosGrandes>
            <NumeroGrande valor={v.reservas} etiqueta={etiquetaReservas(v.reservas)} icono={<Ticket />} />
            <NumeroGrande valor={v.alumnas} etiqueta={etiquetaAlumnas(v.alumnas)} icono={<Users />} />
          </NumerosGrandes>
        ) : null}
      </>
    );
    apoyo = renglon ? [<Pie key="desde" icono={renglon.icono === 'cal' ? <Calendar /> : <User />}>{renglon.texto}</Pie>] : [];
    errorVisible = error ?? (vista?.tipo === 'error' ? NO_SE_CARGO_VISTA : null);
    principal = (
      <Button loading={ocupado === 'guardando'} onClick={() => guardar({ valor, desde })}>
        {ocupado === 'guardando' ? 'Guardando…' : botonDesde(hoy, desde)}
      </Button>
    );
    secundario = guardando ? null : (
      <Button
        variant="secondary"
        onClick={() => {
          setPaso('numero');
          setError(null);
        }}
      >
        Cambiar el número
      </Button>
    );
  } else if ((paso === 'aviso' || paso === 'yaNoCambia') && hecho?.aviso) {
    const a = hecho.aviso;
    const yaNo = paso === 'yaNoCambia';
    cuerpo = (
      <>
        {yaNo ? (
          <CambiaEncabezado icono={<CircleCheck />} titulo={yaNoCambia(quitado ?? '')} />
        ) : (
          <CambiaEncabezado icono={<CircleCheck />} titulo={YA_QUEDO} bajoTitulo={resumenCambio(hecho)} bajoTituloSoloPc />
        )}
        <NumerosGrandes>
          <NumeroGrande valor={a.alumnas} etiqueta={yaNo ? sabianDelCambio(a.alumnas) : usanLaApp(a.alumnas)} icono={<Users />} />
        </NumerosGrandes>
      </>
    );
    apoyo = [
      <Pie key="campana" icono={<Bell />}>
        {enLaCampana(a.alumnas)}
      </Pie>,
    ];
    principal = (
      <Button loading={ocupado === 'avisando'} onClick={() => avisar(hecho)}>
        {ocupado === 'avisando' ? AVISANDO : botonAvisar(a)}
      </Button>
    );
    secundario = guardando ? null : (
      <Button variant="secondary" onClick={() => noAvisar(hecho)}>
        No avisar
      </Button>
    );
  } else if (paso === 'terminos' && hecho) {
    const otra = dicenOtraCosa(hecho.enTextos);
    const liga = ligaDeEnTextos(hecho.enTextos);
    cuerpo = otra ? <CambiaEncabezado icono={<FileText />} titulo={otra.titulo} bajoTitulo={resumenCambio(hecho)} bajoTituloSoloPc /> : null;
    apoyo = otra ? [<Pie key="terminos" icono={<Info />}>{otra.renglon}</Pie>] : [];
    // Sin «Ahora no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15). Sin liga, sin botones.
    principal = liga ? (
      // Sin el «Listo · Deshacer»: la regla ya quedó guardada y arriba de los Términos taparía las migas y el título (ELECCIONES-P10).
      <Link href={liga.href} onClick={() => terminar(hecho, true)} className={buttonVariants()}>
        {liga.texto}
      </Link>
    ) : null;
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda, avisa o quita no se cierra: la respuesta, al llegar, cerraría otra hoja abierta después.
      // Ya guardado, cerrarla (con la ✕, deslizando o con Escape) es como su negación: «No avisar», o lo que era «Ahora no».
      onOpenChange={(o) => {
        if (o) return onOpenChange(true);
        if (guardando) return;
        if (hecho && paso === 'yaNoCambia') return noAvisar(hecho);
        if (hecho && (paso === 'aviso' || paso === 'terminos')) return terminar(hecho);
        onOpenChange(false);
      }}
      icono={<Clock />}
      titulo={preguntaDe(base)}
      apoyo={apoyo}
      error={errorVisible}
      // Con ✕ el número, «¿Desde cuándo vale?» (que guarda su «Cambiar el número») y los Términos; el aviso a las alumnas, con
      // su «No avisar» y sin ✕ (D-69; crítica 1, 2026-12-15). Mientras guarda, avisa o quita, sin ✕.
      sinSalida={!guardando && (paso === 'numero' || paso === 'desde' || paso === 'terminos')}
      botones={principal || secundario ? <BotonesHoja principal={principal} secundario={secundario} /> : null}
    >
      {cuerpo}
    </HojaD33>
  );
}

'use client';

import { Calendar, CircleAlert, MessageSquare, RefreshCw } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { contestarPausaAction, pausaAction } from '@/app/panel/pausas/actions';
import { Copo } from '@/components/alumna/copo';
import { limitState } from '@/components/kit/limit-ring';
import { Hueso } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI_CSS } from '@/lib/curva';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { NOTA_PAUSA_MAX } from '@/lib/equipo/inicio/textos';
import type { PausaPorContestar } from '@/lib/equipo/pausas';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import {
  AYUDA_NOTA_CELULAR,
  AYUDA_NOTA_GRANDE,
  YA_NO_ESPERA,
  clasesQueRegresan,
  cuandoLaPidio,
  diasDePausa,
  fechaCorta,
  listoAceptada,
  listoNoSePudo,
  motivoDePausa,
  noSeContesto,
  noSupimos,
  notaLarga,
  pidioDesde,
  quePaquete,
  venceHoy,
} from './hojas-textos';
import { NotaDePausa } from './nota-de-pausa';
import { BotonesSinLeer, LeyendoHoja, QuitaIconoSiNoCabe, SIN_ICONO_SI_NO_CABE, esperar, useALaVista, useCelular, useLeerAlAbrir, useUltima } from './piezas-de-hoja';

export type TarjetaPausa = Extract<Tarjeta, { tipo: 'pausa' }>;
type Acciones = { leer: typeof pausaAction; contestar: typeof contestarPausaAction };
const ACCIONES: Acciones = { leer: pausaAction, contestar: contestarPausaAction };

type Props = {
  /** La que se tocó; null, cerrada. Siempre montada: Base UI no anima lo que nace abierto. */
  tarjeta: TarjetaPausa | null;
  /** Hay otra alumna con el mismo nombre en «Te esperan»: va con apellido. */
  conApellido: boolean;
  ahora: Date;
  alCerrar: () => void;
  /** Ya se contestó (o ya no espera respuesta): la tarjeta se va. */
  alQuitar: (t: TarjetaPausa) => void;
  /** Solo el muestrario y las pruebas: con datos armados. */
  acciones?: Acciones;
};

/**
 * Contestar una pausa (spec, sección 6; `pausaP`, p1-linea.js:362; la tarjeta de las fechas en blanco, D-44). Las fechas
 * llegan con la tarjeta; el motivo completo y lo que cambia se leen al abrir: a la tarjeta del Inicio no viajan.
 */
export function HojaPausa({ tarjeta, conApellido, ahora, alCerrar, alQuitar, acciones = ACCIONES }: Props) {
  const ultima = useUltima(tarjeta && { t: tarjeta, nombre: conApellido ? `${tarjeta.alumna.name} ${tarjeta.alumna.lastName}` : tarjeta.alumna.name });
  // La ✕ (D-67, ELECCIONES-P10): solo mientras sus botones son «Aceptar la pausa» y «No se puede», que deciden los dos. Con
  // «Cerrar» (no cargó, ya no se puede aceptar), en «No se puede esta vez» (trae «Regresar») y mientras guarda, sin ella.
  const [conEquis, setConEquis] = useState(true);
  return (
    <HojaD33
      open={tarjeta !== null}
      onOpenChange={(abierta) => !abierta && alCerrar()}
      icono={<Copo />}
      titulo={ultima ? tituloPausa(ultima.valor.nombre) : ''}
      botones={null}
      sinSalida={conEquis}
      // Un nombre de una sola palabra muy larga se parte en lugar de salirse. El título no se aparta de la ✕: va en la
      // esquina, arriba del ícono, y no lo toca (hojas-2026-12-11, def\inicio-clases.cjs:37-39).
      className={cn('[&_h2]:wrap-anywhere [&>div>div:has(>h2)]:px-0', SIN_ICONO_SI_NO_CABE)}
    >
      {ultima && <ContenidoPausa key={ultima.vez} {...ultima.valor} ahora={ahora} acciones={acciones} alCerrar={alCerrar} alQuitar={() => alQuitar(ultima.valor.t)} alCambiarEquis={setConEquis} />}
    </HojaD33>
  );
}

const tituloPausa = (nombre: string) => `${nombre} pide una pausa`;
const TITULO_NO = 'No se puede esta vez';

type PropsContenido = { t: TarjetaPausa; nombre: string; ahora: Date; acciones: Acciones; alCerrar: () => void; alQuitar: () => void; alCambiarEquis: (con: boolean) => void };

function ContenidoPausa({ t, nombre, ahora, acciones, alCerrar, alQuitar, alCambiarEquis }: PropsContenido) {
  const zona = useRef<HTMLDivElement>(null);
  const aLaVista = useALaVista();
  const leer = () => acciones.leer({ requestId: t.id });
  const lectura = useLeerAlAbrir(leer, zona);
  // Vuelta a leer tras un «no se pudo»: pudo cambiar mientras la hoja estaba abierta.
  const [otraVez, setOtraVez] = useState<PausaPorContestar | null>(null);
  const p = otraVez ?? lectura.datos;
  const [paso, setPaso] = useState<'ver' | 'no'>('ver');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<{ mensaje: string; enLaNota: boolean } | null>(null);
  const ocupada = useRef(false);
  const celular = useCelular();

  // Se leyó y ya no espera respuesta.
  const yaNoEspera = lectura.listo && p === null;
  const salir = useRef(() => {});
  useEffect(() => {
    salir.current = () => {
      avisarListo(YA_NO_ESPERA);
      alQuitar();
    };
  });
  useEffect(() => {
    if (yaNoEspera) salir.current();
  }, [yaNoEspera]);

  // Al cambiar de paso, lo que se tocó ya no está: el foco va a la nota o, al regresar, al principio de la hoja. En el mismo
  // cambio (`useLayoutEffect`): si no, la hoja se lo lleva ella (Base UI, `restoreFocus`).
  const anterior = useRef(paso);
  useLayoutEffect(() => {
    if (anterior.current === paso) return;
    anterior.current = paso;
    const z = zona.current;
    for (let e = z?.parentElement; e && e.role !== 'dialog'; e = e.parentElement) e.scrollTo(0, 0);
    (z?.querySelector<HTMLElement>('textarea') ?? z)?.focus({ preventScroll: true });
  }, [paso]);
  // Antes de pintar (`useLayoutEffect`): la ✕ no se asoma un instante donde no va.
  const conEquis = paso === 'ver' && !lectura.fallo && !p?.noSePuede && !guardando;
  useLayoutEffect(() => alCambiarEquis(conEquis), [alCambiarEquis, conEquis]);
  const notaPasada = limitState(nota, NOTA_PAUSA_MAX).over > 0;
  const ir = (a: 'ver' | 'no') => {
    setError(null);
    setPaso(a);
  };

  const contestar = async (accept: boolean) => {
    if (!p || ocupada.current) return;
    ocupada.current = true;
    setGuardando(true);
    setError(null); // Dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    // Sin respuesta (null) pudo guardarse o no: el siguiente intento lo dice («ya no espera respuesta»).
    const r = await esperar(acciones.contestar({ requestId: t.id, accept, ...(accept ? {} : { note: nota }) }));
    if (r?.ok) {
      avisarListo(r.data.status === 'aceptada' && p.alAceptar ? listoAceptada(nombre, p.alAceptar, r.data.regresaron) : listoNoSePudo(nombre));
      return alQuitar(); // Sigue ocupada: mientras baja, el botón no cambia.
    }
    const enLaNota = !!r && r.field === 'note';
    // No se pudo: se vuelve a leer, por si otra persona ya la contestó, ella la quitó o ya no se puede aceptar.
    const ahoraEs = r && !enLaNota ? await esperar(leer()) : null;
    if (ahoraEs?.ok && !ahoraEs.data) return salir.current();
    ocupada.current = false;
    const mensaje = r?.message ?? NETWORK_ERROR;
    if (!aLaVista.current) return void toast.error(r ? noSeContesto(nombre, mensaje) : noSupimos(nombre));
    if (ahoraEs?.ok) setOtraVez(ahoraEs.data);
    setGuardando(false);
    setError({ mensaje, enLaNota });
  };

  return (
    <div ref={zona} role="group" aria-label={paso === 'no' ? TITULO_NO : tituloPausa(nombre)} tabIndex={-1} className="outline-none">
      <QuitaIconoSiNoCabe />
      {paso === 'no' ? (
        <>
          {/* En celular, «Si quieres, dile por qué.» baja al pie del campo: es su único renglón de apoyo (bloque 9, js:250 y 255). */}
          <CambiaEncabezado key="no" icono={<MessageSquare />} titulo={TITULO_NO} bajoTitulo={celular ? undefined : AYUDA_NOTA_CELULAR} />
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!notaPasada) void contestar(false);
            }}
          >
            <CuerpoHojaD33
              error={error && !error.enLaNota ? error.mensaje : null}
              botones={
                <BotonesHoja
                  principal={
                    <Button type="submit" loading={guardando} disabled={notaPasada}>
                      {guardando ? 'Enviando…' : 'Enviar la respuesta'}
                    </Button>
                  }
                  secundario={
                    <Button variant="outline" disabled={guardando} onClick={() => ir('ver')}>
                      Regresar
                    </Button>
                  }
                />
              }
            >
              <NotaDePausa
                id="pausa-nota"
                nombre={nombre}
                valor={nota}
                alCambiar={(v) => {
                  setNota(v);
                  setError(null);
                }}
                max={NOTA_PAUSA_MAX}
                error={error?.enLaNota ? error.mensaje : undefined}
                ayuda={error && !error.enLaNota ? null : celular ? AYUDA_NOTA_CELULAR : AYUDA_NOTA_GRANDE}
                guardando={guardando}
              />
            </CuerpoHojaD33>
          </form>
        </>
      ) : (
        <>
          {/* De qué paquete es: en tableta y computadora, siempre; en celular, solo si no va otro renglón de apoyo ni un error,
              que va solo (D-64; decidido por el usuario el 2026-12-11; bloque 9, js:267-269). Cargando y sin poder leer, nada. */}
          {p ? <CambiaEncabezado key="ver" icono={<Copo />} titulo={tituloPausa(nombre)} bajoTitulo={celular && (apoyoDe(p) || error) ? undefined : quePaquete(p.package.name)} /> : null}
          <CuerpoHojaD33
            boleto={p ? <Fechas {...(p.alAceptar ?? p)} /> : undefined}
            apoyo={p ? apoyoDe(p) : undefined}
            error={error?.mensaje}
            botones={
              lectura.fallo ? (
                <BotonesSinLeer lectura={lectura} alCerrar={alCerrar} />
              ) : p?.noSePuede ? (
                <BotonesHoja
                  principal={<Button onClick={() => ir('no')}>No se puede</Button>}
                  secundario={
                    <Button variant="outline" onClick={alCerrar}>
                      Cerrar
                    </Button>
                  }
                />
              ) : (
                <BotonesHoja
                  principal={
                    <Button loading={guardando} disabled={!p} onClick={() => contestar(true)}>
                      {guardando ? 'Aceptando…' : 'Aceptar la pausa'}
                    </Button>
                  }
                  secundario={
                    <Button variant="outline" disabled={!p || guardando} onClick={() => ir('no')}>
                      No se puede
                    </Button>
                  }
                />
              )
            }
          >
            {p ? (
              <QuePide p={p} ahora={ahora} />
            ) : (
              // Cargando: la forma de las fechas, de lo que pide y de lo que cambia (bloque 9, js:257).
              <LeyendoHoja lectura={lectura}>
                <Hueso alto={84} ancho="100%" className="rounded-[1.25rem]" />
                <Hueso alto={22} ancho="70%" className="rounded-[1.25rem]" />
                <Hueso alto={96} ancho="100%" className="rounded-[1.25rem]" />
              </LeyendoHoja>
            )}
          </CuerpoHojaD33>
        </>
      )}
    </div>
  );
}

/** Si ya empezó, desde qué día cuenta; si ya no se puede aceptar, por qué. */
function apoyoDe(p: PausaPorContestar): React.ReactNode[] | undefined {
  if (p.noSePuede) return [<Pie key="no" icono={<CircleAlert aria-hidden />}>{p.noSePuede}</Pie>];
  if (p.alAceptar && p.alAceptar.from !== p.from) return [<Pie key="hoy" icono={<Calendar aria-hidden />}>{pidioDesde(p.from)}</Pie>];
  return undefined;
}

/** De qué día a qué día (`.b1-cam.b1-fe`, p1-linea.css:98-107), en blanco (D-44). */
function Fechas({ from, to, dias }: { from: string; to: string; dias: number }) {
  const orilla = (que: string, fecha: string) => (
    <span className="flex flex-col items-center gap-1.5">
      <span className="text-xs leading-[1.4] font-semibold tracking-[.14em] uppercase">{que}</span>
      <b className="font-heading text-[1.875rem] leading-none font-normal whitespace-nowrap">{fechaCorta(fecha)}</b>
    </span>
  );
  return (
    <p className="flex items-center justify-center gap-3 rounded-[1.5rem] bg-surface p-[1.125rem] shadow-card min-[23.75rem]:gap-[1.125rem]">
      {orilla('Desde', from)}
      <span className="flex min-w-0 max-w-[6.875rem] flex-1 flex-col items-center gap-2">
        <span className="text-[0.8125rem] leading-[1.4] font-medium whitespace-nowrap">{diasDePausa(dias)}</span>
        <span aria-hidden className="block w-full border-t-[1.5px] border-dashed border-ink/45" />
      </span>
      {orilla('Hasta', to)}
    </p>
  );
}

/** Lo que escribió (`.b1-cita`, p1-linea.css:108-110) y, en números, qué cambia si se acepta. */
function QuePide({ p, ahora }: { p: PausaPorContestar; ahora: Date }) {
  const motivo = motivoDePausa(p);
  return (
    <>
      <Cita texto={motivo.texto} cuando={cuandoLaPidio(p.createdAt, ahora, motivo.escrito)} escrito={motivo.escrito} />
      {p.alAceptar ? (
        <NumerosGrandes>
          <NumeroGrande icono={<Calendar aria-hidden />} valor={fechaCorta(p.alAceptar.venceria)} etiqueta={venceHoy(p.alAceptar.venceria, p.package.expiresOn)} />
          {p.alAceptar.regresan > 0 ? <NumeroGrande icono={<RefreshCw aria-hidden />} valor={p.alAceptar.regresan} etiqueta={clasesQueRegresan(p.alAceptar.regresan)} /> : null}
        </NumerosGrandes>
      ) : null}
    </>
  );
}

/**
 * Abre o cierra la nota deslizando el alto (250 ms, la curva de siempre; excepción a «solo transform y opacity», DESIGN_RULES §6).
 * Al cerrar, primero baja hasta tres renglones y luego se corta: la animación se queda en los tres renglones (`fill`) hasta
 * que React ya puso la nota cortada (`flushSync`, porque `onfinish` no es un evento de React), y solo entonces se quita.
 * Sin eso se alcanzaba a ver un cuadro con la nota entera antes de cortarse.
 * Mientras corre una (`corre`), otro toque no hace nada: al cerrar, `toda` sigue en true hasta que acaba de bajar, y un
 * segundo toque arrancaba otra bajada encima; al abrir, empezaba a cerrar a medias. Exportada para su prueba.
 */
export function verTodaOMenos(el: HTMLElement, toda: boolean, setToda: (toda: boolean) => void, corre: { current: Animation | null }) {
  if (corre.current) return;
  const antes = el.getBoundingClientRect().height;
  const curva = { duration: 250, easing: CURVA_UI_CSS };
  const suelta = (a: Animation) => () => {
    if (corre.current === a) corre.current = null;
  };
  if (toda) {
    const tres = parseFloat(getComputedStyle(el).lineHeight) * 3;
    const baja = el.animate([{ height: `${antes}px`, overflow: 'hidden' }, { height: `${tres}px`, overflow: 'hidden' }], { ...curva, fill: 'forwards' });
    corre.current = baja;
    baja.oncancel = suelta(baja);
    baja.onfinish = () => {
      suelta(baja)();
      flushSync(() => setToda(false));
      baja.cancel();
    };
    return;
  }
  flushSync(() => setToda(true));
  const sube = el.animate([{ height: `${antes}px`, overflow: 'hidden' }, { height: `${el.getBoundingClientRect().height}px`, overflow: 'hidden' }], curva);
  corre.current = sube;
  sube.onfinish = sube.oncancel = suelta(sube);
}

/**
 * El motivo o la nota de ella, siempre en la hoja. Con más de 90 letras, a 15 px (p9-inicio.css:14). En celular, la nota que
 * pasa de tres renglones (medido, no por letras) se corta ahí con «…», con 6 px de aire a cada lado para los puntos, y junto a
 * «Lo escribió ella…» sale «Ver toda» / «Ver menos» (p9-inicio.css:24-27; js:242-245), que abre y cierra con efecto (sin él con
 * «reducir movimiento»). En tableta y computadora va entera y sin liga, también si se abrió en celular y luego se ensanchó.
 */
function Cita({ texto, cuando, escrito }: { texto: string; cuando: string; escrito: boolean }) {
  const caja = useRef<HTMLSpanElement>(null);
  const celular = useCelular();
  const [toda, setToda] = useState(false);
  const [cortada, setCortada] = useState(false);
  // El efecto que corre, si hay (`verTodaOMenos`): mientras tanto, otro toque no hace nada.
  const corre = useRef<Animation | null>(null);
  const alternar = () => {
    const el = caja.current;
    if (!el || prefersReducedMotion()) return setToda(!toda);
    verTodaOMenos(el, toda, setToda, corre);
  };
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el || !escrito || toda) return;
    const medir = () => setCortada(el.scrollHeight > el.clientHeight + 1);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [escrito, toda, texto]);
  return (
    <p className="rise flex flex-col gap-1.5 px-1.5 text-center">
      <span
        ref={caja}
        className={cn(
          'font-heading text-balance wrap-anywhere',
          notaLarga(texto) ? 'text-[0.9375rem] leading-[1.35]' : 'text-[1.1875rem] leading-[1.3]',
          escrito && !toda && 'max-[600px]:-mx-1.5 max-[600px]:line-clamp-3 max-[600px]:px-1.5 max-[600px]:text-wrap',
        )}
      >
        {texto}
      </span>
      <span className="text-[0.8125rem] leading-[1.4] text-muted-ink">
        {cuando}
        {celular && (cortada || toda) ? (
          <>
            {' · '}
            {/* 44 de alto para el dedo, sin abrir el renglón. */}
            <Button variant="link" aria-expanded={toda} onClick={alternar} className="-my-[0.8125rem] ml-0.5 align-middle">
              {toda ? 'Ver menos' : 'Ver toda'}
            </Button>
          </>
        ) : null}
      </span>
    </p>
  );
}

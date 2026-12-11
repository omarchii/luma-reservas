'use client';

import { Calendar, CircleAlert, MessageSquare, RefreshCw } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { contestarPausaAction, pausaAction } from '@/app/panel/pausas/actions';
import { Copo } from '@/components/alumna/copo';
import { limitState } from '@/components/kit/limit-ring';
import { LimitedField } from '@/components/limited-field';
import { Hueso } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { addDays, daysBetween } from '@/lib/booking/time';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { NOTA_PAUSA_MAX } from '@/lib/equipo/inicio/textos';
import type { PausaPorContestar } from '@/lib/equipo/pausas';
import { NETWORK_ERROR } from '@/lib/messages';
import { diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { YA_NO_ESPERA, clasesQueRegresan, cuandoLaPidio, diasDePausa, fechaCorta, listoAceptada, listoNoSePudo, motivoDePausa, noSeContesto, noSupimos, quePaquete, venceHoy } from './hojas-textos';
import { LeyendoHoja, esperar, useALaVista, useLeerAlAbrir, useUltima } from './piezas-de-hoja';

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
  return (
    <HojaD33
      open={tarjeta !== null}
      onOpenChange={(abierta) => !abierta && alCerrar()}
      icono={<Copo />}
      titulo={ultima ? tituloPausa(ultima.valor.nombre) : ''}
      bajoTitulo={<Hueso alto={16} ancho="15rem" className="mx-auto my-[0.15rem] max-w-full" />}
      botones={null}
      // Un nombre de una sola palabra muy larga se parte en lugar de salirse.
      className="[&_h2]:wrap-anywhere"
    >
      {ultima && <ContenidoPausa key={ultima.vez} {...ultima.valor} ahora={ahora} acciones={acciones} alCerrar={alCerrar} alQuitar={() => alQuitar(ultima.valor.t)} />}
    </HojaD33>
  );
}

const tituloPausa = (nombre: string) => `${nombre} pide una pausa`;
const TITULO_NO = 'No se puede esta vez';

type PropsContenido = { t: TarjetaPausa; nombre: string; ahora: Date; acciones: Acciones; alCerrar: () => void; alQuitar: () => void };

function ContenidoPausa({ t, nombre, ahora, acciones, alCerrar, alQuitar }: PropsContenido) {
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
      {paso === 'no' ? (
        <>
          <CambiaEncabezado key="no" icono={<MessageSquare />} titulo={TITULO_NO} bajoTitulo="Si quieres, dile por qué." />
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void contestar(false);
            }}
          >
            <CuerpoHojaD33
              error={error && !error.enLaNota ? error.mensaje : null}
              botones={
                <BotonesHoja
                  principal={
                    <Button type="submit" loading={guardando}>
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
              <Nota
                nombre={nombre}
                valor={nota}
                alCambiar={(v) => {
                  setNota(v);
                  setError(null);
                }}
                error={error?.enLaNota ? error.mensaje : undefined}
                conAyuda={!error}
                guardando={guardando}
              />
            </CuerpoHojaD33>
          </form>
        </>
      ) : (
        <>
          {p ? <CambiaEncabezado key="ver" icono={<Copo />} titulo={tituloPausa(nombre)} bajoTitulo={quePaquete(p.package.name)} /> : lectura.fallo ? <CambiaEncabezado key="fallo" icono={<Copo />} titulo={tituloPausa(nombre)} /> : null}
          <CuerpoHojaD33
            boleto={<Fechas {...(p?.alAceptar ?? p ?? { from: t.desde, to: t.hasta, dias: daysBetween(t.desde, addDays(t.hasta, 1)) })} />}
            apoyo={p ? apoyoDe(p) : undefined}
            error={error?.mensaje}
            botones={
              lectura.fallo ? (
                <BotonesHoja
                  principal={
                    <Button variant="outline" onClick={alCerrar}>
                      Cerrar
                    </Button>
                  }
                />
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
              <LeyendoHoja lectura={lectura}>
                <Hueso alto={46} ancho="80%" className="mx-auto" />
                <div className="grid grid-cols-2 gap-2">
                  <Hueso alto={122} className="rounded-[1.25rem]" />
                  <Hueso alto={122} className="rounded-[1.25rem]" />
                </div>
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
  if (p.alAceptar && p.alAceptar.from !== p.from) return [<Pie key="hoy" icono={<Calendar aria-hidden />}>La pidió desde el {diaMesLargo(p.from)}; cuenta desde hoy.</Pie>];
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
      <p className="rise flex flex-col gap-1.5 px-1.5 text-center">
        <span className="font-heading text-[1.1875rem] leading-[1.3] text-balance wrap-anywhere">{motivo.texto}</span>
        <span className="text-[0.8125rem] leading-[1.4] text-muted-ink">{cuandoLaPidio(p.createdAt, ahora, motivo.escrito)}</span>
      </p>
      {p.alAceptar ? (
        <NumerosGrandes>
          <NumeroGrande icono={<Calendar aria-hidden />} valor={fechaCorta(p.alAceptar.venceria)} etiqueta={venceHoy(p.alAceptar.venceria, p.package.expiresOn)} />
          {p.alAceptar.regresan > 0 ? <NumeroGrande icono={<RefreshCw aria-hidden />} valor={p.alAceptar.regresan} etiqueta={clasesQueRegresan(p.alAceptar.regresan)} /> : null}
        </NumerosGrandes>
      ) : null}
    </>
  );
}

type PropsNota = { nombre: string; valor: string; alCambiar: (v: string) => void; error?: string; conAyuda: boolean; guardando: boolean };

/** La nota para la alumna (`b1-cp`, p1-linea.css:55-60). Va opcional, como en el servidor: sin ella, solo le avisamos que no se pudo. */
function Nota({ nombre, valor, alCambiar, error, conAyuda, guardando }: PropsNota) {
  const ayuda = conAyuda && limitState(valor, NOTA_PAUSA_MAX).over === 0;
  return (
    <div className="flex flex-col gap-1.5">
      <LimitedField
        id="pausa-nota"
        label={`Qué le decimos a ${nombre}`}
        value={valor}
        onChange={alCambiar}
        max={NOTA_PAUSA_MAX}
        multiline
        busy={guardando}
        error={error}
        overMessage="Acórtalo para que quepa."
        overAnnounce="Lo que sobra no cabe."
        describedBy={ayuda ? 'pausa-nota-ayuda' : undefined}
      />
      {ayuda ? (
        <p id="pausa-nota-ayuda" className="text-[0.875rem] leading-[1.45] text-muted-ink">
          Lo lee en su app, en Mis clases.
        </p>
      ) : null}
    </div>
  );
}

'use client';

import { CalendarDays, CircleX, FileText, Info, Ticket, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type ReactNode } from 'react';
import { BotonesHoja, CambiaEncabezado, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import type { EnTexto } from '@/lib/legal/reglas-en-textos';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { dicenOtraCosa, ligaDeEnTextos } from '@/lib/panel/ajustes/liga-textos';
import {
  ELLAS_LO_SIGUEN,
  ESCRIBE_PRIMERO,
  bajoTituloDe,
  campoDelError,
  datosDe,
  datosDeAntes,
  formaDe,
  hayCambios,
  listoCambiado,
  listoCreado,
  listoFuera,
  listoOtraVez,
  preguntaQuitar,
  puedeGuardar,
  textoGuardar,
  vigenciaTexto,
  type FormaPaquete,
} from '@/lib/panel/ajustes/paquetes';
import { cn } from '@/lib/utils';
import { useVentana } from '@/lib/use-ventana';
import { cambiarPaqueteAction, crearPaqueteAction, ponerALaVentaAction } from '../actions';

type Paso = 'forma' | 'quitar' | 'terminos';
type Fallo = { texto: string; campo: keyof FormaPaquete | null };

/**
 * Un campo (c-cp, libre-c.css:111-116): la etiqueta 13/500 arriba, 6 de espacio; el campo de 52, radio 16 (el `Input` de
 * la 3d). Con su error, marcado (`aria-invalid`, el estilo del `Input`) y nombrando el renglón del error: ESPERA DIBUJO
 * (bloque 13, «el campo marcado con su error»).
 */
function Campo(p: { id: string; etiqueta: string; valor: string; onCambia: (v: string) => void; ejemplo: string; idError?: string | false; disabled?: boolean; numerico?: boolean; angosto?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={p.id} className={cn('text-[0.8125rem] font-medium', p.angosto && 'whitespace-nowrap')}>
        {p.etiqueta}
      </label>
      <Input
        id={p.id}
        value={p.valor}
        onChange={(e) => p.onCambia(e.target.value)}
        placeholder={p.ejemplo}
        autoComplete="off"
        inputMode={p.numerico ? 'numeric' : undefined}
        aria-invalid={!!p.idError || undefined}
        aria-describedby={describedBy(p.idError)}
        disabled={p.disabled}
        className={p.angosto ? 'px-3' : undefined}
      />
    </div>
  );
}

/** Un renglón con interruptor (b3-ops en b3-ph, p3-linea.css:180-182): 56 de alto en la hoja; título 16/500 y su detalle 14 secundaria. */
function ConInterruptor({ titulo, detalle, checked, onCambia }: { titulo: string; detalle?: string; checked: boolean; onCambia: (v: boolean) => void }) {
  return (
    <div className="flex min-h-14 items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-base leading-[1.3] font-medium">{titulo}</span>
        {detalle ? <span className="text-sm leading-[1.35] text-muted-ink">{detalle}</span> : null}
      </span>
      <Switch checked={checked} onCheckedChange={(v) => onCambia(v)} aria-label={titulo} />
    </div>
  );
}

/** La hoja del formulario (`b3-ph`): 600 en computadora y, en tableta, la ventana que la `Sheet` no deja pasar de 560 (D-66). */
const ANCHO_FORMA = 'ventana:w-[min(37.5rem,calc(100vw-2.5rem))]';
/** b3-ph (p3-linea.css:180-181): 12 entre piezas en celular; en la ventana, los 16 de la hoja. */
const ESPACIO_FORMA = 'max-ventana:[&_[data-desplaza]>div]:gap-3';

/**
 * La hoja de un paquete (`paqHoja`, p3-linea.js:191-198) y su pregunta para dejar de venderlo (`:201-202`). Lo nuevo va al
 * final y nunca es la muestra (2b). «Se vende» apagado pregunta antes; encendido, vale al instante. El «Listo» lleva
 * «Deshacer» al cambiar un paquete y al dejar de venderlo; al crear, no (decisión del usuario, 2026-12-13). Mientras
 * guarda, sin botón secundario y sin cerrarse (D-67, como Políticas). Si cambió la vigencia y los Términos dicen la de
 * antes, sigue en «Los Términos dicen otra cosa» (la forma de Políticas), solo cuando exista Textos legales (`conTerminos`):
 * ESPERA DIBUJO (bloque 13).
 */
export function HojaPaquete({ paquete, conTerminos, open, onOpenChange }: { paquete: PaqueteAjuste | null; conTerminos: boolean; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const ventana = useVentana();
  const idError = useId();
  const [base, setBase] = useState(paquete);
  const [forma, setForma] = useState<FormaPaquete>(() => formaDe(paquete));
  const [paso, setPaso] = useState<Paso>('forma');
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [enTextos, setEnTextos] = useState<EnTexto[]>([]);
  // Algo va en camino: lo demás se ve igual pero no hace nada, y la hoja no se cierra (la respuesta cerraría otra después).
  const enCurso = useRef(false);
  const cerrar = () => onOpenChange(false);
  const cambia = <K extends keyof FormaPaquete>(campo: K, v: FormaPaquete[K]) => {
    if (enCurso.current) return;
    setForma((f) => ({ ...f, [campo]: v }));
    setFallo(null);
  };
  const de = (lista: PaqueteAjuste[], id: string) => lista.find((p) => p.id === id);

  async function enCamino<T>(accion: () => Promise<T>): Promise<T | null> {
    enCurso.current = true;
    setGuardando(true);
    setFallo(null);
    try {
      return await intentar(accion);
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  }

  /** Lo que no se guardó: su texto y su campo; si alguien lo cambió mientras se veía, lo de ahora a la vista (spec 9). */
  function noSeGuardo(r: ActionResult<unknown> | null) {
    const actual = loNuevo<PaqueteAjuste>(r);
    if (actual) {
      setBase(actual);
      setForma(formaDe(actual));
      router.refresh();
    }
    const no = r && !r.ok ? r : null;
    const campo = no ? campoDelError(no.field) : null;
    if (campo || actual) setPaso('forma');
    setFallo({ texto: textoDeFallo(no), campo });
  }

  async function guardar() {
    if (enCurso.current) return;
    if (base && !hayCambios(forma, base)) return cerrar();
    const datos = datosDe(forma, base);
    if (!base) {
      const r = await enCamino(() => crearPaqueteAction(datos));
      if (!r?.ok) return noSeGuardo(r);
      avisarListo(listoCreado(de(r.data.paquetes, r.data.id)?.nombre ?? datos.nombre));
      return cerrar();
    }
    const antes = base;
    const r = await enCamino(() => cambiarPaqueteAction({ ...datos, id: antes.id, marca: antes.marca }));
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, antes.id);
    if (ahora) setBase(ahora);
    // «Deshacer»: lo de antes, con la marca nueva.
    avisarListo(listoCambiado(ahora?.nombre ?? datos.nombre), ahora ? () => cambiarPaqueteAction({ ...datosDeAntes(antes), marca: ahora.marca }) : undefined);
    if (!conTerminos || r.data.enTextos.length === 0) return cerrar();
    setEnTextos(r.data.enTextos);
    setPaso('terminos');
  }

  /** «Se vende»: apagarlo pregunta antes; encenderlo vale al instante (volver a venderlo: ESPERA DIBUJO, bloque 13). */
  async function seVende(on: boolean) {
    if (!base || enCurso.current) return;
    if (!on) {
      setFallo(null);
      return setPaso('quitar');
    }
    const r = await enCamino(() => ponerALaVentaAction({ id: base.id, aLaVenta: true, marca: base.marca }));
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, base.id);
    if (ahora) setBase(ahora);
    avisarListo(listoOtraVez(ahora?.nombre ?? base.nombre));
  }

  /** «Sí, dejar de venderlo»: primero guarda lo escrito (con su marca nueva) y luego deja de venderlo. */
  async function dejarDeVender() {
    if (!base || enCurso.current) return;
    const quitar = async (): Promise<ActionResult<{ paquetes: PaqueteAjuste[] }> | null> => {
      let marca = base.marca;
      if (hayCambios(forma, base)) {
        const c = await intentar(() => cambiarPaqueteAction({ ...datosDe(forma, base), id: base.id, marca }));
        if (!c?.ok) return c;
        const guardado = de(c.data.paquetes, base.id);
        if (guardado) {
          setBase(guardado);
          marca = guardado.marca;
        }
      }
      return ponerALaVentaAction({ id: base.id, aLaVenta: false, marca });
    };
    const r = await enCamino(quitar);
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, base.id);
    // «Deshacer»: volver a venderlo, con la marca nueva.
    avisarListo(listoFuera(ahora?.nombre ?? base.nombre), ahora ? () => ponerALaVentaAction({ id: ahora.id, aLaVenta: true, marca: ahora.marca }) : undefined);
    cerrar();
  }

  const muestra = base?.muestra ?? false;
  const ilimitado = base !== null && base.clases === null;
  const errorDe = (c: keyof FormaPaquete) => fallo?.campo === c && idError;
  let cuerpo: ReactNode = null;
  let apoyo: ReactNode[] = [];
  let principal: ReactNode = null;
  let secundario: ReactNode = null;

  if (paso === 'forma') {
    cuerpo = (
      <>
        {/* b3-fo y b3-f2 (p3-linea.css:174): 10 entre campos; Nombre y Renglón lado a lado en computadora (`:183`). */}
        <div className="@container/forma flex flex-col gap-2.5">
          <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-2">
            <Campo id="paq-nombre" etiqueta="Nombre" valor={forma.nombre} onCambia={(v) => cambia('nombre', v)} ejemplo="Promoción de enero" idError={errorDe('nombre')} />
            <Campo id="paq-apoyo" etiqueta="Renglón de apoyo (opcional)" valor={forma.subtitulo} onCambia={(v) => cambia('subtitulo', v)} ejemplo="Solo este mes" idError={errorDe('subtitulo')} />
          </div>
          {/* b3-f3 (p3-linea.css:175-177): 3 columnas con 8, relleno 0 12, la etiqueta sin partir; con menos de 336, en 2. */}
          <div className="grid grid-cols-3 gap-2 @max-[21rem]/forma:grid-cols-2">
            <Campo id="paq-precio" etiqueta="Precio" valor={forma.precio} onCambia={(v) => cambia('precio', v)} ejemplo="$" numerico angosto idError={errorDe('precio')} />
            {/* La muestra (de 1) y el Ilimitado no cambian sus clases (duda nueva 6): apagado, ESPERA DIBUJO (bloque 13). */}
            <Campo id="paq-clases" etiqueta="Clases" valor={forma.clases} onCambia={(v) => cambia('clases', v)} ejemplo="10" numerico angosto idError={errorDe('clases')} disabled={muestra || ilimitado} />
            <Campo id="paq-dias" etiqueta="Días para usarlas" valor={forma.vigencia} onCambia={(v) => cambia('vigencia', v)} ejemplo="30" numerico angosto idError={errorDe('vigencia')} />
          </div>
        </div>
        <div className="flex flex-col divide-y divide-line">
          {/* La muestra nunca es la recomendada (2b): sin su renglón, ESPERA DIBUJO (bloque 13). «Solo uno a la vez», solo
              en la ventana (en celular, un renglón de apoyo como máximo, D-64; decisión del usuario, 2026-12-13). */}
          {!muestra ? <ConInterruptor titulo="Es el recomendado" detalle={ventana ? 'Solo uno a la vez' : undefined} checked={forma.recomendado} onCambia={(v) => cambia('recomendado', v)} /> : null}
          {base ? <ConInterruptor titulo="Se vende" checked={base.aLaVenta} onCambia={seVende} /> : null}
        </div>
      </>
    );
    principal = guardando ? (
      <Button loading>Guardando…</Button>
    ) : puedeGuardar(forma) ? (
      <Button onClick={guardar}>{textoGuardar(forma)}</Button>
    ) : (
      <Button disabled>{ESCRIBE_PRIMERO}</Button>
    );
    secundario = guardando ? null : (
      <Button variant="secondary" onClick={cerrar}>
        No, dejarlo así
      </Button>
    );
  } else if (paso === 'quitar' && base) {
    cuerpo = (
      <>
        <CambiaEncabezado icono={<CircleX />} titulo={preguntaQuitar(base.nombre)} />
        {/* Con 0 y con 1 alumnas, ESPERA DIBUJO (bloque 13): mientras, los mismos dos números. */}
        <NumerosGrandes>
          <NumeroGrande valor={base.alumnas} etiqueta={base.alumnas === 1 ? 'alumna lo tiene' : 'alumnas lo tienen'} icono={<Users />} />
          <NumeroGrande valor={vigenciaTexto(base.vigenciaDias)} etiqueta="para usarlo" icono={<CalendarDays />} />
        </NumerosGrandes>
      </>
    );
    apoyo = [
      <Pie key="siguen" icono={<Ticket />}>
        {ELLAS_LO_SIGUEN}
      </Pie>,
    ];
    principal = (
      <Button loading={guardando} onClick={dejarDeVender}>
        {guardando ? 'Guardando…' : 'Sí, dejar de venderlo'}
      </Button>
    );
    secundario = guardando ? null : (
      <Button
        variant="secondary"
        onClick={() => {
          setPaso('forma');
          setFallo(null);
        }}
      >
        No, seguir vendiéndolo
      </Button>
    );
  } else if (paso === 'terminos') {
    const otra = dicenOtraCosa(enTextos);
    const liga = ligaDeEnTextos(enTextos);
    cuerpo = otra ? <CambiaEncabezado icono={<FileText />} titulo={otra.titulo} /> : null;
    apoyo = otra ? [<Pie key="terminos" icono={<Info />}>{otra.renglon}</Pie>] : [];
    principal = liga ? (
      <Link href={liga.href} onClick={cerrar} className={buttonVariants()}>
        {liga.texto}
      </Link>
    ) : null;
    secundario = (
      <Button variant="secondary" onClick={cerrar}>
        Ahora no
      </Button>
    );
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra (D-67: ni ✕ ni salida); ya guardado, bajarla es como «Ahora no».
      onOpenChange={(o) => {
        if (!o && enCurso.current) return;
        onOpenChange(o);
      }}
      // En celular, la hoja sin ícono y el título al centro (`eq === 'pc' ? 'boleto' : ''`, p3-linea.js:197); la pregunta,
      // con el suyo (CambiaEncabezado).
      icono={ventana ? <Ticket /> : null}
      centrado={!ventana}
      titulo={base ? base.nombre : 'Paquete nuevo'}
      // Con error, va solo el error: sin el renglón bajo el título (D-54).
      bajoTitulo={fallo ? undefined : bajoTituloDe(base)}
      apoyo={apoyo}
      error={fallo?.texto ?? null}
      idError={idError}
      botones={<BotonesHoja principal={principal} secundario={secundario} />}
      // La pregunta es una `b1hoja` sin `b3-ph`: los 500 de la hoja (D9).
      className={paso === 'quitar' ? undefined : cn(ANCHO_FORMA, paso === 'forma' && ESPACIO_FORMA)}
    >
      {cuerpo}
    </HojaD33>
  );
}

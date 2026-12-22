'use client';

import { Calendar, CircleX, FileText, Info, Ticket, Trash2, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { BotonesHoja, CambiaEncabezado, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import type { EnTexto } from '@/lib/legal/reglas-en-textos';
import { intentar, loNuevo, refrescaSiChoca, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { dicenOtraCosa, ligaDeEnTextos } from '@/lib/panel/ajustes/liga-textos';
import {
  ACORTA_NOMBRE,
  ESCRIBE_PRIMERO,
  NOMBRE_LARGO,
  NOMBRE_MAX,
  SALE_CORTADO,
  SE_BORRA,
  TOPE_A_LA_VENTA,
  VENDIDO_MIENTRAS,
  bajoTituloDe,
  campoDelError,
  contadorNombre,
  datosDe,
  deshacerPaquete,
  detalleRecomendado,
  enLaFila,
  eraLargo,
  formaDe,
  hayCambios,
  letrasDe,
  listoCambiado,
  listoCreado,
  listoEliminado,
  listoFuera,
  listoOtraVez,
  nombreEscrito,
  nombreLargo,
  preguntaEliminar,
  preguntaQuitar,
  puedeEliminar,
  puedeGuardar,
  siguenUsandolo,
  textoGuardar,
  vigenciaTexto,
  type FormaPaquete,
} from '@/lib/panel/ajustes/paquetes';
import { cn } from '@/lib/utils';
import { useVentana } from '@/lib/use-ventana';
import { cambiarPaqueteAction, crearPaqueteAction, eliminarPaqueteAction, paquetesAction, ponerALaVentaAction } from '../actions';

type Paso = 'forma' | 'quitar' | 'borrar' | 'terminos';
type Fallo = { texto: string; campo: keyof FormaPaquete | null };
/** Qué va en camino: guardar lo escrito (también «Volver a vender»), dejar de venderlo o eliminarlo. */
type Ocupado = 'guardando' | 'quitando' | 'borrando' | null;

/**
 * El «Listo» al crear, en tableta (600 a 1023; bloque 14, E3, p14-e.css:15 sobre p13-faltantes.css:9; elegido por el usuario
 * el 2026-12-14): al centro, del ancho de su texto y a 20 de arriba, nunca más ancho que el hueco entre «LÜMA» y la ✕
 * (la pantalla menos 242: «LÜMA» acaba a 105 y la ✕ empieza a 68 de la otra orilla, más 16 de aire por lado). A 600 mide
 * 358 y parte en dos renglones; a 768 cabe en uno. Solo este aviso: los demás «Listo» de tableta siguen como están.
 * Sonner trata 600 como celular (su lista empieza a 16 y baja 14): ahí el centro se corrige con 50vw − 1rem y 6 más abajo.
 * El corrimiento va con `translate`, aparte del `transform` con que sonner lo baja al llegar y lo arrastra.
 */
const LISTO_CREADO_TABLETA =
  'ventana:max-lg:!right-auto ventana:max-lg:!left-1/2 ventana:max-lg:!w-max ventana:max-lg:!max-w-[min(600px,calc(100vw-242px))] ventana:max-lg:-translate-x-1/2' +
  ' ventana:[@media(max-width:600px)]:!left-[calc(50vw-1rem)] ventana:[@media(max-width:600px)]:!top-1.5';

/**
 * Un campo (c-cp, libre-c.css:111-116): la etiqueta 13/500 arriba (renglón de 1.4, el del dibujo: 18), 6 de espacio; el campo de 52, radio 16 (el `Input` de
 * la 3d). Con su error (bloque 13, parte 6): la línea tierra del `Input` (`aria-invalid`) y, si es Nombre o Renglón, la frase
 * debajo, a 6, dentro del c-cp (`FieldMessage`, `msg13` en p13-faltantes.js:80); los de la fila de tres la llevan bajo la fila. Apagado (la muestra y el Ilimitado, parte 4): el
 * `Input` apagado, con su valor a la vista. El nombre, además (3c, F6; p15n-a-zvc-ficha.js:54-58): su contador a la derecha de
 * la etiqueta (`.xf-ct`: 13 en secundaria, números parejos; si se pasa, tierra 500; entra en .3 s desde 4 arriba) y su nota
 * debajo, que no es error (`.xf-nt`: 14/1.35 en secundaria, ícono de 20). Mientras el teclado compone (Android, la palabra
 * entera; en Mac, los acentos) no se le quita nada, para no cortarle la letra: se recorta al terminar.
 */
function Campo(p: { id: string; escribe?: (nuevo: string, antes: string, cursor: number) => { valor: string; cursor: number | null }; contador?: { texto: string; pasa: boolean } | null; nota?: string | null; etiqueta: string; valor: string; onCambia: (v: string) => void; ejemplo: string; idError?: string | false; mensaje?: string | null; disabled?: boolean; numerico?: boolean; angosto?: boolean }) {
  // Lo que había antes de empezar a componer; null si no se está componiendo.
  const antesDeComponer = useRef<string | null>(null);
  /** Lo que no cabe se quita del campo aquí mismo: si se dejara a React, el cursor se iría al final. */
  const recorta = (campo: HTMLInputElement) => {
    const antes = antesDeComponer.current ?? p.valor;
    antesDeComponer.current = null;
    // El final de lo seleccionado: al soltar texto arrastrado, el navegador lo deja seleccionado.
    const queda = p.escribe?.(campo.value, antes, campo.selectionEnd ?? campo.value.length);
    if (!queda || queda.cursor === null) return;
    campo.value = queda.valor;
    campo.setSelectionRange(queda.cursor, queda.cursor);
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={p.id} className={cn('text-[0.8125rem] leading-[1.4] font-medium', p.angosto && 'whitespace-nowrap')}>
          {p.etiqueta}
        </label>
        {p.contador ? (
          <span
            id={`${p.id}-letras`}
            className={cn(
              'shrink-0 text-[0.8125rem] leading-[1.4] tabular-nums motion-safe:animate-in motion-safe:duration-300 motion-safe:ease-ui motion-safe:fade-in-0 motion-safe:slide-in-from-top-1',
              p.contador.pasa ? 'font-medium text-em' : 'text-muted-ink',
            )}
          >
            {p.contador.texto}
          </span>
        ) : null}
      </div>
      <Input
        id={p.id}
        value={p.valor}
        onChange={(e) => {
          if ((e.nativeEvent as InputEvent).isComposing) antesDeComponer.current ??= p.valor;
          else recorta(e.target);
          p.onCambia(e.target.value);
        }}
        // Chrome no manda otro `input` al terminar de componer; Firefox sí, y entonces ya no hay nada que quitar.
        onCompositionEnd={(e) => {
          recorta(e.currentTarget);
          if (e.currentTarget.value !== p.valor) p.onCambia(e.currentTarget.value);
        }}
        placeholder={p.ejemplo}
        autoComplete="off"
        inputMode={p.numerico ? 'numeric' : undefined}
        aria-invalid={!!p.idError || undefined}
        aria-describedby={describedBy(p.idError, !!p.nota && `${p.id}-nota`, !!p.contador && `${p.id}-letras`)}
        disabled={p.disabled}
        className={p.angosto ? 'px-3' : undefined}
      />
      {p.mensaje && p.idError ? (
        <FieldMessage id={p.idError}>
          {p.mensaje}
        </FieldMessage>
      ) : null}
      {p.nota ? (
        <p id={`${p.id}-nota`} className="flex items-start gap-2 text-left text-sm leading-[1.35] text-muted-ink">
          <Info aria-hidden className="-mt-px size-5 shrink-0" />
          <span>{p.nota}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Un renglón con interruptor (b3-ops en b3-ph, p3-linea.css:180-182): 56 de alto en la hoja; título 16/500 y su detalle 14 secundaria. */
function ConInterruptor({ titulo, detalle, checked, onCambia, disabled }: { titulo: string; detalle?: string; checked: boolean; onCambia: (v: boolean) => void; disabled?: boolean }) {
  const idDetalle = useId();
  return (
    <div className="flex min-h-14 items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-base leading-[1.3] font-medium">{titulo}</span>
        {detalle ? (
          <span id={idDetalle} className="text-sm leading-[1.35] text-muted-ink">
            {detalle}
          </span>
        ) : null}
      </span>
      {/* Su renglón también se oye («Solo uno a la vez»: cambia otro paquete; revisión C4, B2). */}
      <Switch
        checked={checked}
        onCheckedChange={(v) => onCambia(v)}
        aria-label={titulo}
        aria-describedby={describedBy(!!detalle && idDetalle)}
        disabled={disabled}
      />
    </div>
  );
}

/** La hoja del formulario (`b3-ph`): 600 en computadora y, en tableta, la ventana que la `Sheet` no deja pasar de 560 (D-66). */
const ANCHO_FORMA = 'ventana:w-[min(37.5rem,calc(100vw-2.5rem))]';
/** b3-ph (p3-linea.css:180-181): 12 entre piezas en celular; en la ventana, los 16 de la hoja. */
const ESPACIO_FORMA = 'max-ventana:[&_[data-desplaza]>div]:gap-3';
/**
 * Las ligas de abajo de la hoja (`.c1b-lgs` y `.c1b-lg`, c1-b.css:18-22): al centro, 8 y 20 entre ellas, 6 más cerca de
 * los botones y 10 menos abajo; cada una con su ícono de 18 en tierra y letra 14/500, sin raya y de 44 de alto; en
 * computadora, tierra al pasar; al apretar, .96.
 */
const LIGAS = '-mt-1.5 -mb-2.5 flex flex-wrap justify-center gap-x-5 gap-y-2';
const LIGA =
  'inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-ink transition-[color,scale] duration-200 ease-ui outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hover:text-em motion-safe:active:scale-[.96] [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:text-em';

/**
 * La hoja de un paquete (`paqHoja`, p3-linea.js:191-198; bloque 13, `hoja13`; crítica 1, F5, `c1bHoja`, c1-b.js:51-63) y sus
 * pasos: la pregunta para dejar de venderlo (`pregunta13`), la de eliminarlo (`c1bBorra`) y «Los Términos dicen otra cosa»
 * (`terminos13`). Lo nuevo va al final y nunca es la muestra (2b). «Se vende» ya no es interruptor: abajo, «Dejar de vender»
 * (si se vende) y «Eliminar» (si nunca se vendió y no es la muestra), como ligas; en uno que ya no se vende, el botón es
 * «Volver a vender», que guarda lo escrito y lo pone a la venta en un solo paso, y no lleva «Es el recomendado». El «Listo»
 * lleva «Deshacer» al cambiar y al dejar de vender; al crear, al volver a vender y al eliminar, no. La forma y los Términos,
 * con ✕; las dos preguntas, con su «No…» y sin ✕ (D-69). Mientras guarda, sin ✕, sin botón secundario, sin ligas y sin
 * cerrarse. Con error, el error solo y sin ligas. El nombre va hasta 30 letras (3c, F6): uno largo de antes no se bloquea, lo
 * dice su nota (que es el único renglón de apoyo de la hoja), y si se cambia tiene que caber («Acorta el nombre»). Los Términos solo cuando exista Textos legales y la persona pueda abrirlos
 * (`conTerminos`, `saleHojaDeTerminos`), con el «Listo» arriba.
 */
export function HojaPaquete({
  paquete,
  recomendadoId,
  conTerminos,
  open,
  onOpenChange,
}: {
  paquete: PaqueteAjuste | null;
  /** El que era el recomendado al abrir la hoja: si al guardar este pasa a serlo, «Deshacer» se lo regresa. */
  recomendadoId: string | null;
  conTerminos: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const ventana = useVentana();
  const idError = useId();
  const [base, setBase] = useState(paquete);
  const [forma, setForma] = useState<FormaPaquete>(() => formaDe(paquete));
  const [paso, setPaso] = useState<Paso>('forma');
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [ocupado, setOcupado] = useState<Ocupado>(null);
  const [enTextos, setEnTextos] = useState<EnTexto[]>([]);
  // Algo va en camino: lo demás se ve igual pero no hace nada, y la hoja no se cierra (la respuesta cerraría otra después).
  const enCurso = useRef(false);
  // La hoja está abierta en «Los Términos dicen otra cosa»: si se toca «Deshacer» arriba, se cierra (el cambio por el que
  // pregunta ya no existe). Al cerrarse o desmontarse vale false: así «Deshacer» nunca cierra otra hoja abierta después.
  const enTerminos = useRef(false);
  useEffect(() => () => void (enTerminos.current = false), []);
  const cerrar = () => {
    enTerminos.current = false;
    onOpenChange(false);
  };
  const cambia = <K extends keyof FormaPaquete>(campo: K, v: FormaPaquete[K]) => {
    if (enCurso.current) return;
    setForma((f) => ({ ...f, [campo]: v }));
    setFallo(null);
  };
  const de = (lista: PaqueteAjuste[], id: string) => lista.find((p) => p.id === id);

  async function enCamino<T>(como: Exclude<Ocupado, null>, accion: () => Promise<T>): Promise<T | null> {
    enCurso.current = true;
    setOcupado(como);
    setFallo(null);
    try {
      return await intentar(accion);
    } finally {
      enCurso.current = false;
      setOcupado(null);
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
    // Alguien puso otro a la venta mientras: la lista de atrás se vuelve a leer (ya sin «Paquete nuevo»).
    if (no?.message === TOPE_A_LA_VENTA) router.refresh();
    setFallo({ texto: textoDeFallo(no), campo });
  }

  /**
   * «Deshacer» lo regresa todo (`deshacerPaquete`) en un solo guardado, con la marca que devolvió el propio guardado (`marca`): si
   * alguien lo cambió mientras, el servidor choca y no se pisa nada (spec 9). Si falla, sale su aviso de error y nada queda
   * a medias (la lista se vuelve a leer con el choque, `refrescaSiChoca`).
   */
  const deshacerTodo = (antes: PaqueteAjuste, marca: string, cambio: boolean, quitado: boolean) =>
    refrescaSiChoca(
      () => router.refresh(),
      () => deshacerPaquete({ leer: paquetesAction, cambiar: cambiarPaqueteAction, vender: ponerALaVentaAction }, { antes, marca, recomendadoId, cambio, quitado }),
    );

  async function guardar() {
    if (enCurso.current) return;
    if (base && !hayCambios(forma, base)) return cerrar();
    const datos = datosDe(forma, base);
    if (!base) {
      const r = await enCamino('guardando', () => crearPaqueteAction(datos));
      if (!r?.ok) return noSeGuardo(r);
      // Sin «Deshacer»: el aviso de siempre, con la forma de tableta que pide su dibujo (`LISTO_CREADO_TABLETA`).
      toast.success(listoCreado(de(r.data.paquetes, r.data.id)?.nombre ?? datos.nombre), { className: LISTO_CREADO_TABLETA });
      return cerrar();
    }
    const antes = base;
    const r = await enCamino('guardando', () => cambiarPaqueteAction({ ...datos, id: antes.id, marca: antes.marca }));
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, antes.id);
    if (ahora) setBase(ahora);
    // El «Listo», con «Deshacer», sale ya: si siguen los Términos, se queda arriba mientras la hoja pregunta (parte 2).
    // Sin el paquete en la respuesta (no pasa), la marca de antes: el servidor la rechaza y nada se pisa.
    const deshacer = deshacerTodo(antes, ahora?.marca ?? antes.marca, true, false);
    avisarListo(listoCambiado(ahora?.nombre ?? datos.nombre), () => {
      if (enTerminos.current) cerrar();
      return deshacer();
    });
    if (!conTerminos || r.data.enTextos.length === 0) return cerrar();
    setEnTextos(r.data.enTextos);
    enTerminos.current = true;
    setPaso('terminos');
  }

  /** «Volver a vender» (uno que ya no se vende): lo escrito y a la venta en un solo paso (spec §8); el «Listo», sin «Deshacer». */
  async function volverAVender() {
    if (!base || enCurso.current) return;
    const antes = base;
    const r = await enCamino('guardando', () => cambiarPaqueteAction({ ...datosDe(forma, antes), id: antes.id, marca: antes.marca, aLaVenta: true }));
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, antes.id);
    if (ahora) setBase(ahora);
    avisarListo(listoOtraVez(ahora?.nombre ?? antes.nombre));
    // Si cambió la vigencia y los Términos dicen otra, como al guardar.
    if (!conTerminos || r.data.enTextos.length === 0) return cerrar();
    setEnTextos(r.data.enTextos);
    enTerminos.current = true;
    setPaso('terminos');
  }

  /**
   * «Sí, eliminarlo». Si alguien lo compró mientras, el error en la pregunta, «Sí, eliminarlo» se va (solo queda «No,
   * dejarlo») y la hoja ya no ofrece «Eliminar» (spec §8).
   */
  async function eliminar() {
    if (!base || enCurso.current) return;
    const antes = base;
    const r = await enCamino('borrando', () => eliminarPaqueteAction({ id: antes.id }));
    if (r?.ok) {
      avisarListo(listoEliminado(antes.nombre));
      return cerrar();
    }
    if (r && !r.ok && r.message === VENDIDO_MIENTRAS) {
      setBase({ ...antes, seVendio: true });
      router.refresh();
    }
    setFallo({ texto: textoDeFallo(r && !r.ok ? r : null), campo: null });
  }

  /** De una pregunta a la forma, sin error. */
  const aLaForma = () => {
    setPaso('forma');
    setFallo(null);
  };
  /** A una pregunta desde las ligas de abajo. */
  const aPregunta = (p: 'quitar' | 'borrar') => {
    setFallo(null);
    setPaso(p);
  };

  /** «Sí, dejar de venderlo»: primero guarda lo escrito (con su marca nueva) y luego deja de venderlo. */
  async function dejarDeVender() {
    if (!base || enCurso.current) return;
    const antes = base;
    const cambio = hayCambios(forma, base);
    const quitar = async (): Promise<ActionResult<{ paquetes: PaqueteAjuste[] }> | null> => {
      let marca = base.marca;
      if (cambio) {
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
    const r = await enCamino('quitando', quitar);
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, base.id);
    // «Deshacer»: volver a venderlo y, si también se cambió algo en la hoja, lo de antes (revisión C4, M1).
    avisarListo(listoFuera(ahora?.nombre ?? base.nombre), deshacerTodo(antes, ahora?.marca ?? antes.marca, cambio, true));
    cerrar();
  }

  const guardando = ocupado !== null;
  const muestra = base?.muestra ?? false;
  const ilimitado = base !== null && base.clases === null;
  const fuera = base !== null && !base.aLaVenta;
  // El nombre no cabe (se dice al escribir, sin esperar al servidor) o ya era largo y no se ha tocado.
  const largo = nombreLargo(forma, base);
  const deAntes = eraLargo(base);
  const letras = contadorNombre(forma.nombre);
  const campoMal = largo ? 'nombre' : (fallo?.campo ?? null);
  const conError = largo || fallo !== null;
  const errorDe = (c: keyof FormaPaquete) => campoMal === c && idError;
  // El de un campo va junto al campo; el que no es de un campo, abajo, solo (D-54).
  const mensajeDe = (c: keyof FormaPaquete) => (campoMal === c && !enLaFila(c) ? (largo ? NOMBRE_LARGO : fallo?.texto) : null);
  let cuerpo: ReactNode = null;
  let apoyo: ReactNode[] = [];
  let principal: ReactNode = null;
  let secundario: ReactNode = null;
  let ligas: ReactNode = null;

  if (paso === 'forma') {
    cuerpo = (
      <>
        {/* b3-fo y b3-f2 (p3-linea.css:174): 10 entre campos; Nombre y Renglón lado a lado en la ventana (`:183`; p13-faltantes.css:20).
            En celular, del renglón bajo el título (o del título) al primer campo, los 12 de b3-ph (p3-linea.css:180): la `Sheet`
            deja 16 (12 abajo del encabezado y 4 arriba de lo que se desplaza), así que se suben 4. */}
        <div className="@container/forma flex flex-col gap-2.5 max-ventana:-mt-1">
          <div className="flex flex-col gap-2.5 ventana:grid ventana:grid-cols-2 ventana:items-start">
            <Campo
              id="paq-nombre"
              etiqueta="Nombre"
              valor={forma.nombre}
              onCambia={(v) => cambia('nombre', v)}
              ejemplo="Promoción de enero"
              idError={errorDe('nombre')}
              mensaje={mensajeDe('nombre')}
              escribe={(nuevo, antes, cursor) => nombreEscrito(nuevo, antes, cursor, base)}
              contador={letras ? { texto: letras, pasa: letrasDe(forma.nombre) > NOMBRE_MAX } : null}
              nota={deAntes && !conError && letrasDe(forma.nombre) > NOMBRE_MAX ? SALE_CORTADO : null}
            />
            <Campo id="paq-apoyo" etiqueta="Renglón de apoyo (opcional)" valor={forma.subtitulo} onCambia={(v) => cambia('subtitulo', v)} ejemplo="Solo este mes" idError={errorDe('subtitulo')} mensaje={mensajeDe('subtitulo')} />
          </div>
          {/* b3-f3 (p3-linea.css:175-177): 3 columnas con 8, relleno 0 12, la etiqueta sin partir; con menos de 336, en 2. */}
          <div className="grid grid-cols-3 gap-2 @max-[21rem]/forma:grid-cols-2">
            <Campo id="paq-precio" etiqueta="Precio" valor={forma.precio} onCambia={(v) => cambia('precio', v)} ejemplo="$" numerico angosto idError={errorDe('precio')} />
            {/* La muestra (de 1) y el Ilimitado no cambian sus clases (duda nueva 6): apagado, con su valor a la vista (parte 4). */}
            <Campo id="paq-clases" etiqueta="Clases" valor={forma.clases} onCambia={(v) => cambia('clases', v)} ejemplo="10" numerico angosto idError={errorDe('clases')} disabled={muestra || ilimitado} />
            <Campo id="paq-dias" etiqueta="Días para usarlas" valor={forma.vigencia} onCambia={(v) => cambia('vigencia', v)} ejemplo="30" numerico angosto idError={errorDe('vigencia')} />
          </div>
          {/* El error de la fila de tres, bajo la fila, a todo lo ancho (parte 6). */}
          {campoMal && enLaFila(campoMal) ? <FieldMessage id={idError}>{fallo?.texto}</FieldMessage> : null}
        </div>
        {/* Uno que ya no se vende no lleva «Es el recomendado» (`c1bHoja`, c1-b.js:56). */}
        {fuera ? null : (
          <div className="flex flex-col divide-y divide-line">
            {/* La muestra nunca es la recomendada (2b): apagado y a la vista (parte 4). Su renglón, solo en la ventana y sin error
                (en celular, un renglón de apoyo como máximo, D-64). */}
            <ConInterruptor
              titulo="Es el recomendado"
              detalle={ventana && !conError && !deAntes ? detalleRecomendado(muestra) : undefined}
              checked={muestra ? false : forma.recomendado}
              onCambia={(v) => cambia('recomendado', v)}
              disabled={muestra}
            />
          </div>
        )}
      </>
    );
    principal =
      ocupado === 'guardando' ? (
        <Button loading>Guardando…</Button>
      ) : !puedeGuardar(forma) ? (
        <Button disabled>{ESCRIBE_PRIMERO}</Button>
      ) : largo ? (
        <Button disabled>{ACORTA_NOMBRE}</Button>
      ) : fuera ? (
        <Button onClick={volverAVender}>Volver a vender</Button>
      ) : (
        <Button onClick={guardar}>{textoGuardar(forma)}</Button>
      );
    // Las ligas de abajo (`c1bHoja`, c1-b.js:59): con error o guardando, no.
    if (base && !guardando && !conError && (!fuera || puedeEliminar(base))) {
      ligas = (
        <div className={LIGAS}>
          {fuera ? null : (
            <button type="button" className={LIGA} onClick={() => aPregunta('quitar')}>
              <CircleX aria-hidden />
              Dejar de vender
            </button>
          )}
          {puedeEliminar(base) ? (
            <button type="button" className={LIGA} onClick={() => aPregunta('borrar')}>
              <Trash2 aria-hidden />
              Eliminar
            </button>
          ) : null}
        </div>
      );
    }
  } else if (paso === 'quitar' && base) {
    const n = base.alumnas;
    cuerpo = (
      <>
        <CambiaEncabezado icono={<CircleX />} titulo={preguntaQuitar(base.nombre)} />
        {/* Con ninguna, sin los dos números (parte 5). */}
        {n > 0 ? (
          <NumerosGrandes>
            <NumeroGrande valor={n} etiqueta={n === 1 ? 'alumna lo tiene' : 'alumnas lo tienen'} icono={<Users />} />
            <NumeroGrande valor={vigenciaTexto(base.vigenciaDias)} etiqueta="para usarlo" icono={<Calendar />} />
          </NumerosGrandes>
        ) : null}
      </>
    );
    apoyo = [
      <Pie key="siguen" icono={n > 0 ? <Ticket /> : <Users />}>
        {siguenUsandolo(n)}
      </Pie>,
    ];
    principal = (
      <Button loading={guardando} onClick={dejarDeVender}>
        {guardando ? 'Guardando…' : 'Sí, dejar de venderlo'}
      </Button>
    );
    secundario = guardando ? null : (
      <Button variant="secondary" onClick={aLaForma}>
        No, seguir vendiéndolo
      </Button>
    );
  } else if (paso === 'borrar' && base) {
    // `c1bBorra` (c1-b.js:66-69): el bote, «¿Eliminar …?», «Se borra para siempre.» (el error toma su lugar) y su «No…».
    cuerpo = <CambiaEncabezado icono={<Trash2 />} titulo={preguntaEliminar(base.nombre)} />;
    apoyo = [
      <Pie key="borra" icono={<Info />}>
        {SE_BORRA}
      </Pie>,
    ];
    if (base.seVendio) {
      // Lo compraron mientras: ya no se ofrece eliminarlo.
      principal = (
        <Button variant="secondary" onClick={aLaForma}>
          No, dejarlo
        </Button>
      );
    } else {
      principal = (
        <Button loading={guardando} onClick={eliminar}>
          {guardando ? 'Eliminando…' : 'Sí, eliminarlo'}
        </Button>
      );
      secundario = guardando ? null : (
        <Button variant="secondary" onClick={aLaForma}>
          No, dejarlo
        </Button>
      );
    }
  } else if (paso === 'terminos') {
    const otra = dicenOtraCosa(enTextos);
    const liga = ligaDeEnTextos(enTextos);
    cuerpo = otra ? <CambiaEncabezado icono={<FileText />} titulo={otra.titulo} /> : null;
    apoyo = otra ? [<Pie key="terminos" icono={<Info />}>{otra.renglon}</Pie>] : [];
    // Sin «Ahora no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15). Sin liga, sin botones.
    principal = liga ? (
      <Link href={liga.href} onClick={cerrar} className={buttonVariants()}>
        {liga.texto}
      </Link>
    ) : null;
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra (ni ✕ ni salida); en la forma, cerrarla es como era «No, dejarlo así», y ya guardado,
      // como era «Ahora no».
      onOpenChange={(o) => {
        if (!o && enCurso.current) return;
        if (!o) enTerminos.current = false;
        onOpenChange(o);
      }}
      // En celular, la hoja sin ícono y el título al centro (`eq === 'pc' ? 'boleto' : ''`, p3-linea.js:197); la pregunta y
      // los Términos, con el suyo (CambiaEncabezado).
      icono={ventana ? <Ticket /> : null}
      centrado={!ventana}
      titulo={base ? base.nombre : 'Paquete nuevo'}
      // Con error, va solo el error: sin el renglón bajo el título (D-54).
      bajoTitulo={conError || deAntes ? undefined : bajoTituloDe(base)}
      apoyo={apoyo}
      // El error de un campo va junto al campo (parte 6); el otro, aquí.
      error={fallo && !fallo.campo ? fallo.texto : null}
      idError={fallo && !fallo.campo ? idError : undefined}
      // La ✕ en la forma y en los Términos; las dos preguntas traen su «No…» (D-69; crítica 1, 2026-12-15).
      sinSalida={(paso === 'forma' || paso === 'terminos') && !guardando}
      botones={
        principal || secundario || ligas ? (
          <>
            {principal || secundario ? <BotonesHoja principal={principal} secundario={secundario} /> : null}
            {ligas}
          </>
        ) : null
      }
      // La pregunta y los Términos son una `b1hoja` sin `b3-ph`: los 500 de la hoja (D9; bloque 13, medidas).
      className={paso === 'forma' ? cn(ANCHO_FORMA, ESPACIO_FORMA) : undefined}
    >
      {cuerpo}
    </HojaD33>
  );
}

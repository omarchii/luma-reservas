'use client';

import { TriangleAlert } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { cuantasAceptaranAction, guardarTextoAction } from '@/app/panel/ajustes/actions';
import { BotonGuardar, PreguntaAlSalir, enfocarElError } from '@/components/kit/guardar';
import { FieldMessage } from '@/components/kit/field-message';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TEXTOS_DOS_COLUMNAS_MQ } from '@/lib/breakpoints';
import { describedBy } from '@/lib/aria-campo';
import { CURVA_UI } from '@/lib/curva';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { campoDelError, textoListo, type Contenido } from '@/lib/panel/textos-ajuste';
import { cn } from '@/lib/utils';
import { CajaTexto } from './caja-texto';

export type Tipo = 'correccion' | 'fondo';
/** El error al guardar: el del servidor junto a su campo (`campo`) o, sin campo, abajo con el triángulo (D7). */
export type ErrorTexto = { mensaje: string; campo: 'titulo' | 'texto' | null };
/** La cuenta de alumnas de la hoja: llegando, cuántas, o `null` si no llegó (queda la frase sin número y se puede guardar igual). */
export type Cuenta = 'llega' | number | null;

/*
 * Lo que comparten los Términos, el Aviso de privacidad y el Permiso de salud al guardar (bloque 14, parte D, versión
 * `1797213017-de82`): el editor (`p14dEd`, p14-d.js:68-87) y lo que pasa al guardar.
 */

function suscribir(cambio: () => void) {
  const mq = window.matchMedia(TEXTOS_DOS_COLUMNAS_MQ);
  mq.addEventListener('change', cambio);
  return () => mq.removeEventListener('change', cambio);
}
/**
 * ¿Van las secciones y el editor lado a lado? En computadora y en tableta desde 720 de ancho; más angosto, una página por
 * paso, como en celular (D10; p14-d.js:162). null en el servidor y antes de hidratar.
 */
export function useDosColumnas(): boolean | null {
  return useSyncExternalStore(suscribir, () => window.matchMedia(TEXTOS_DOS_COLUMNAS_MQ).matches, () => null);
}
export const sonDosColumnas = () => window.matchMedia(TEXTOS_DOS_COLUMNAS_MQ).matches;

/**
 * Guardar un texto: «¿Qué tanto cambió?», guardando, el error junto a su campo y, si alguien más guardó mientras se
 * cambiaba (D6), el texto propio se queda y se elige: «Guardar mi texto» (con lo ya contestado en la hoja, sin volver a
 * preguntar) o «Ver el que quedó guardado». `alGuardar`: después del «Listo» (en celular, de vuelta a la lista).
 */
export function useGuardarTexto<T extends TextoAjuste>(inicial: T, alGuardar?: () => void) {
  const [texto, setTexto] = useState(inicial);
  const [hoja, setHoja] = useState(false);
  const [tipo, setTipo] = useState<Tipo>('correccion');
  const [pendiente, setPendiente] = useState<Contenido | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<ErrorTexto | null>(null);
  // Lo que quedó guardado por otra persona; mientras haya, el editor enseña las dos salidas.
  const [choque, setChoqueEstado] = useState<T | null>(null);
  // El mismo choque, al día aunque se lea desde una pintada vieja: `limpiar` corre desde `alGuardar` con las funciones de la
  // pintada en que se tocó «Guardar mi texto», y ahí el choque todavía estaba puesto.
  const choqueAhora = useRef<T | null>(null);
  function setChoque(c: T | null) {
    choqueAhora.current = c;
    setChoqueEstado(c);
  }
  const [cuenta, setCuenta] = useState<Cuenta>('llega');
  // Sube con «Ver el que quedó guardado»: el editor se vuelve a montar aunque la marca sea la misma.
  const [vista, setVista] = useState(0);
  // La cuenta que vale es la del último «Guardar los cambios».
  const vuelta = useRef(0);

  async function enviar(base: T, contenido: Contenido, t: Tipo) {
    setGuardando(true);
    setError(null);
    const r = await intentar(() => guardarTextoAction({ documento: base.documento, tipo: t, marca: base.marca, contenido }));
    setGuardando(false);
    if (r?.ok) {
      setChoque(null);
      setTexto(r.data.texto as T);
      // El editor vuelve a empezar de lo guardado aunque la marca no cambie (el servidor contestó «sin cambio»): tras el
      // «Listo», «Cambia algo primero» apagado, como el dibujo.
      setVista((v) => v + 1);
      avisarListo(textoListo(base.documento, t));
      alGuardar?.();
      return;
    }
    const nuevo = loNuevo<T>(r);
    if (nuevo) setChoque(nuevo);
    else setError({ mensaje: textoDeFallo(r), campo: r && !r.ok ? campoDelError(r.field) : null });
    enfocarElError();
  }

  return {
    texto,
    /** Para la `key` del editor, con la marca. */
    vista,
    hoja,
    setHoja,
    tipo,
    setTipo,
    guardando,
    error,
    choque: choque !== null,
    cuenta,
    /** «Guardar los cambios»: abre la hoja con «Solo corregí algo» elegido y, en Términos y Privacidad, pide la cuenta de hoy. */
    pedir(c: Contenido) {
      setPendiente(c);
      setTipo('correccion');
      setHoja(true);
      if (texto.documento === 'permisoSalud') return;
      const esta = ++vuelta.current;
      setCuenta('llega');
      void intentar(() => cuantasAceptaranAction()).then((r) => {
        if (esta === vuelta.current) setCuenta(r?.ok ? r.data.alumnas : null);
      });
    },
    /** El botón principal de la hoja. */
    guardar() {
      setHoja(false);
      if (pendiente) void enviar(texto, pendiente, tipo);
    },
    /** «Guardar mi texto»: lo propio sobre lo que quedó guardado (`contenidoDe` lo arma sobre eso), con el tipo ya elegido. */
    guardarMio(contenidoDe: (base: T) => Contenido) {
      if (choque) void enviar(choque, contenidoDe(choque), tipo);
    },
    /** «Ver el que quedó guardado»: el editor se vuelve a montar con eso. */
    verGuardado() {
      if (choque) setTexto(choque);
      setVista((v) => v + 1);
      setChoque(null);
      setError(null);
    },
    /** Al cambiar de sección: sin error ni choque. Si hubo choque, se queda con lo que guardó la otra persona, para no pisarlo. */
    limpiar() {
      if (choqueAhora.current) setTexto(choqueAhora.current);
      setError(null);
      setChoque(null);
    },
  };
}

const ID_ERROR = 'error-texto';
/** El de `CambioMientrasError` (`src/lib/ajustes/marca.ts`, que no entra al navegador). */
const MIENTRAS_LO_VEIAS = 'Alguien cambió esto mientras lo veías.';
const DESPIERTA = { opacity: [0.38, 1], scale: [0.97, 1] };
const QUIETO = { opacity: 1, scale: 1 };

/**
 * El editor (`.d-tj.b3-ed.p14d-ed`, p3-linea.css:211; p14-d.css): el título de la sección (la Introducción y el Permiso de
 * salud no lo llevan), la caja del texto y su botón. El error del servidor va junto a su campo (`FieldMessage`, 8 debajo,
 * se mece); el que no toca un campo y «Alguien cambió esto mientras lo veías.», abajo con el triángulo, a 14 de la caja y
 * de los botones. Los dos botones del choque, en un renglón si el editor mide 402 o más por dentro (container query); si
 * no, en columna (p14-d.css:24-28). `entra`: al tocar otra sección en dos columnas, lo de adentro sube 8 y aparece una vez
 * (D11, `p14d-fx-ed`); no al volver a montarse por guardar o por «Ver el que quedó guardado».
 */
export function EditorTexto({
  conTitulo,
  tituloInicial = '',
  cuerpoInicial,
  hayCambios,
  guardando,
  error,
  choque,
  entra = false,
  onGuardar,
  onGuardarMio,
  onVerGuardado,
  className,
}: {
  conTitulo: boolean;
  tituloInicial?: string;
  cuerpoInicial: string;
  hayCambios: (titulo: string, cuerpo: string) => boolean;
  guardando: boolean;
  error: ErrorTexto | null;
  choque: boolean;
  entra?: boolean;
  onGuardar: (titulo: string, cuerpo: string) => void;
  onGuardarMio: (titulo: string, cuerpo: string) => void;
  onVerGuardado: () => void;
  className?: string;
}) {
  const quieto = useReducedMotion();
  // La entrada vale solo para este montaje: al terminar se quita, y lo que aparece después (los botones del choque) no sube.
  const [entrando, setEntrando] = useState(entra);
  const [titulo, setTitulo] = useState(tituloInicial);
  const [cuerpo, setCuerpo] = useState(cuerpoInicial);
  const cambios = hayCambios(titulo, cuerpo);
  const enTitulo = error?.campo === 'titulo' ? error.mensaje : null;
  const enTexto = error?.campo === 'texto' ? error.mensaje : null;
  // Con error sin campo, el error solo (D-54), también en el choque: si «Guardar mi texto» no llega, se ve, se mece y se
  // anuncia, y quedan las dos salidas.
  const abajo = error && !error.campo ? error.mensaje : choque ? MIENTRAS_LO_VEIAS : null;
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (cambios && !guardando && !choque) onGuardar(titulo, cuerpo);
      }}
      onAnimationEnd={(ev) => {
        if (entrando && ev.animationName === 'luma-entra') setEntrando(false);
      }}
      className={cn(
        '@container/editor flex flex-col gap-3.5 rounded-card bg-surface p-5 shadow-card lg:p-6',
        entrando && 'motion-safe:*:animate-[luma-entra_0.25s_var(--e-ui)_backwards]',
        className,
      )}
    >
      <PreguntaAlSalir cambios={cambios} />
      {/* .c-cp (libre-c.css:111-112; p14-d.css:11-12): la etiqueta 13/500, 6 hasta el campo y 8 hasta su error. */}
      {conTitulo ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="titulo-seccion">Título de la sección</Label>
          <Input
            id="titulo-seccion"
            value={titulo}
            maxLength={120}
            autoComplete="off"
            aria-invalid={enTitulo ? true : undefined}
            aria-describedby={describedBy(enTitulo && `${ID_ERROR}-titulo`)}
            onChange={(ev) => setTitulo(ev.target.value)}
          />
          <FieldMessage key={enTitulo ?? ''} id={`${ID_ERROR}-titulo`} className="mt-0.5 text-balance">
            {enTitulo}
          </FieldMessage>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label id="etiqueta-texto" onClick={() => document.getElementById('texto-seccion')?.focus()}>
          Texto
        </Label>
        <CajaTexto
          id="texto-seccion"
          idEtiqueta="etiqueta-texto"
          inicial={cuerpoInicial}
          onCambio={setCuerpo}
          invalido={!!enTexto}
          describedBy={describedBy(enTexto && `${ID_ERROR}-texto`, abajo && ID_ERROR)}
        />
        <FieldMessage key={enTexto ?? ''} id={`${ID_ERROR}-texto`} className="mt-0.5 text-balance">
          {enTexto}
        </FieldMessage>
      </div>
      {abajo ? (
        // c-err b1-c con p14d-err (libre-c.css:118-119; p14-d.css:15-16): al centro, 14/500 en tierra, el triángulo de 20; si
        // parte en dos renglones, parejos y pegados a su triángulo. Se mece una vez.
        <p key={abajo} id={ID_ERROR} role="alert" className="mece flex items-start justify-center gap-2 self-stretch text-left text-sm leading-[1.35] font-medium text-em">
          <TriangleAlert aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
          <span className="text-balance">{abajo}</span>
        </p>
      ) : null}
      {choque && !guardando ? (
        // .b3-ed-b.p14d-b2 (p14-d.css:22-28): en celular, en columna a todo lo ancho, el principal arriba, 10 entre ellos; desde
        // 600, del ancho del más largo y al centro; con 402 o más por dentro, en un renglón, el principal a la derecha, 12.
        <div className="flex flex-col items-stretch gap-2.5 ventana:grid ventana:grid-cols-[max-content] ventana:justify-center ventana:@min-[402px]/editor:flex ventana:@min-[402px]/editor:flex-row-reverse ventana:@min-[402px]/editor:flex-wrap ventana:@min-[402px]/editor:justify-center ventana:@min-[402px]/editor:gap-3">
          <Button type="button" data-savebar-focus="" onClick={() => onGuardarMio(titulo, cuerpo)}>
            Guardar mi texto
          </Button>
          <Button type="button" variant="secondary" onClick={onVerGuardado}>
            Ver el que quedó guardado
          </Button>
        </div>
      ) : (
        // «Guardar los cambios» despierta al primer cambio: de .38 y .97 a entero, 250 ms (p14-d.css:76; D11).
        <motion.div initial={false} animate={cambios && !quieto ? DESPIERTA : QUIETO} transition={{ duration: 0.25, ease: CURVA_UI }}>
          <BotonGuardar cambios={cambios} guardando={guardando} texto="Guardar los cambios" />
        </motion.div>
      )}
    </form>
  );
}

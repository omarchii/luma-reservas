'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';
import { ET } from '@/components/alumna/et';
import { ASheetHeader } from '@/components/alumna/sheet';
import type { ActionResult } from '@/lib/action-result';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { EJEMPLO_CONTRASENA, MUY_CORTA, NO_SE_GUARDO, NO_SON_IGUALES, PASE, SE_CIERRAN_OTRAS } from '@/lib/alumna/contrasena-textos';
import { passwordRules } from '@/lib/password-rules';
import { cn } from '@/lib/utils';

export type ResultadoGuardar = { ok: true; creada: boolean } | { ok: false; message: string; field?: string };

/** La respuesta de `guardarContrasenaAction`, como la lee la hoja. Sin respuesta, lanza: la hoja dice sin internet. */
export function aResultado(r: ActionResult<{ creada: boolean }> | undefined): ResultadoGuardar {
  if (!r) throw new Error('Sin respuesta al guardar la contraseña');
  return r.ok ? { ok: true, creada: r.data.creada } : { ok: false, message: r.message, field: r.field };
}

type Props = {
  rotulo: 'Ya entraste' | 'Tu cuenta';
  modo: 'crear' | 'cambiar';
  /** Para el gestor de contraseñas: guarda la pareja correo y contraseña. */
  email: string;
  onGuardar: (password: string) => Promise<ResultadoGuardar>;
  onListo: (creada: boolean) => void;
  /** Mientras guarda, la ASheet de quien la usa no se deja cerrar (su `onClose` contesta `false`) y la ✕ se va. */
  onGuardando: (guardando: boolean) => void;
  /** El pase venció o se perdió (Decidido 7): quien la usa decide (Tu cuenta: al código; Entrar: pasa `vencido`, T12). */
  onPaseVencido: () => void;
  /**
   * Decidido 5: llega con la contraseña del paso 2 en los dos campos y su error: bajo el botón (no se guardó, sin
   * internet) o bajo el primero (`campo: 'p1'`: corta o muy conocida, Decidido en el plan 6).
   */
  inicial?: { password: string; error: string; campo?: 'p1' | 'boton' };
  /**
   * Entrar: el pase venció; la hoja se queda quieta con este aviso (`j-ven`). Bajo el botón, solo (la misma pieza y el mismo
   * lugar que «No pudimos guardarla…»); el botón se apaga de verdad, los campos quedan quietos con lo que escribió, sin
   * renglón de apoyo, y la ✕ es la salida.
   */
  vencido?: string;
};

type Falla = { campo: 'p1' | 'p2' | 'boton'; texto: string } | null;

/**
 * Lo de dentro de la hoja de la contraseña, la misma pieza en Entrar («Ya entraste», `gjcre` de la página 1) y en Tu cuenta
 * («Tu cuenta», `gkcon` de la 2). La `ASheet` la pone quien la usa, con `teclado` y 12 px entre piezas (`.hoja{gap:12px}`:
 * `[--a-hueco:12px]`, que también sigue la cabeza fija).
 *
 * En celular, el rótulo y el título van juntos junto a la ✕ y el renglón de apoyo abajo, a todo el ancho; con el teclado
 * (`data-teclado` de la hoja) se van el rótulo y el renglón de apoyo, quedan 8 px entre las piezas y, si no cabe, lo de
 * abajo del título se esconde por arriba (`gj-rueda`): el campo donde escribe y el botón se ven enteros. La ✕ va arriba en
 * las dos (`.gk .gk-h .hoja-c` de Tu cuenta, la cabeza de siempre, como «Escribe tu código»; Entrar la toma de ahí desde la
 * comparación de Fable, aprobado por texto el 2026-12-15), y con el teclado el título queda arriba, a la altura de la ✕.
 */
export function HojaContrasena({ rotulo, modo, email, onGuardar, onListo, onGuardando, onPaseVencido, inicial, vencido }: Props) {
  const [p1, setP1] = useState(inicial?.password ?? '');
  const [p2, setP2] = useState(inicial?.password ?? '');
  const [ve, setVe] = useState(false);
  const [error, setError] = useState<Falla>(inicial ? { campo: inicial.campo ?? 'boton', texto: inicial.error } : null);
  const [guardando, setGuardando] = useState(false);
  const primero = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  // Al vencer el pase baja el teclado (los campos ya no se escriben) y el foco va a la ✕, la salida (`j-ven`): el botón se
  // apaga y, sin esto, el foco caería en la página. La ✕ ya está: «Guardando…» se va en el mismo cambio que trae el aviso.
  useEffect(() => {
    if (!vencido) return;
    const cerrar = form.current?.querySelector<HTMLElement>('[data-cabeza] [data-cerrar]');
    if (cerrar) return cerrar.focus();
    const activo = document.activeElement;
    if (activo instanceof HTMLElement && form.current?.contains(activo)) activo.blur();
  }, [vencido]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (guardando || vencido) return;
    if (!passwordRules(p1).ok) return setError({ campo: 'p1', texto: MUY_CORTA });
    if (p1 !== p2) return setError({ campo: 'p2', texto: NO_SON_IGUALES });
    setError(null);
    setGuardando(true);
    onGuardando(true);
    let guardada = false;
    try {
      const r = await onGuardar(p1);
      if (r.ok) {
        guardada = true;
        return onListo(r.creada);
      }
      if (r.field === PASE) return onPaseVencido();
      if (r.field === 'password') setError({ campo: 'p1', texto: r.message });
      else setError({ campo: 'boton', texto: NO_SE_GUARDO });
    } catch {
      setError({ campo: 'boton', texto: ALUMNA_NETWORK_ERROR });
    } finally {
      // Ya se guardó: la hoja se queda en «Guardando…», sin ✕, mientras baja (Tu cuenta) o carga la página a la que iba
      // (Entrar); no vuelve a «Guardar contraseña» como si no se hubiera guardado.
      if (!guardada) setGuardando(false);
      onGuardando(false);
    }
  }

  // Sin cursiva ni color aparte: así salen en el dibujo (`j-cre-*`, `k-con-*`: `.ln em{font-style:normal}` y el acento del
  // título en carbón), como «Qué gusto verte.» de Entrar.
  const titulo = modo === 'crear' ? 'Crea tu contraseña.' : 'Tu contraseña nueva.';
  const fallaBoton = !vencido && error?.campo === 'boton';
  const quieto = guardando || !!vencido;
  return (
    // Con el teclado, la hoja tiene alto fijo: este bloque se deja achicar (y lo de abajo del título rueda por dentro). Lleva
    // los 12 entre piezas de la hoja (`--a-hueco`): la cabeza fija del celular (`ASheetHeader`) tapa eso mismo.
    <form ref={form} onSubmit={guardar} noValidate className="flex flex-col gap-(--a-hueco) [--a-hueco:12px] group-data-[teclado]/hoja:min-h-0">
      <ASheetHeader
        compact
        leadAncho
        step={<p className={cn(ET, 'in-data-[teclado]:hidden')}>{rotulo}</p>}
        title={titulo}
        // Solo si ya tenía; con error (o el pase vencido) se va (D-54 y «Para Fable B»).
        lead={modo === 'cambiar' && !error && !vencido ? SE_CIERRAN_OTRAS : undefined}
        leadClassName="in-data-[teclado]:hidden"
        // La ✕ la da la ASheet de quien la usa (su `onClose`); mientras guarda no sale.
        sinCerrar={guardando}
      />
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      {/* `gj-rueda`: sin teclado no cuenta (12 entre piezas, como la hoja); con él, 8 entre piezas y lo que no cabe se esconde
          por arriba, con 4 px de más a los lados y abajo para que el aro del foco no se corte. */}
      <div className="flex flex-col gap-3 group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mb-1 group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:justify-end group-data-[teclado]/hoja:gap-2 group-data-[teclado]/hoja:overflow-hidden group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pb-1 [&>*]:shrink-0">
        <CampoContrasena
          id="contrasena-nueva"
          label="Contraseña nueva"
          value={p1}
          onChange={setP1}
          autoComplete="new-password"
          placeholder={EJEMPLO_CONTRASENA}
          ve={ve}
          onVe={() => setVe((v) => !v)}
          error={!vencido && error?.campo === 'p1' ? error.texto : undefined}
          readOnly={quieto}
          inputRef={primero}
        />
        <CampoContrasena
          id="contrasena-otra"
          label="Escríbela otra vez"
          value={p2}
          onChange={setP2}
          autoComplete="new-password"
          ve={ve}
          error={!vencido && error?.campo === 'p2' ? error.texto : undefined}
          readOnly={quieto}
        />
        {/* Con el pase vencido se queda y se apaga (`disabled`, sin el aro de falla ni giro): reintentar no sirve. */}
        <AButton
          type="submit"
          block
          loading={guardando}
          failed={fallaBoton}
          disabled={!!vencido}
          aria-describedby={fallaBoton || vencido ? 'contrasena-falla' : undefined}
        >
          {guardando ? 'Guardando…' : 'Guardar contraseña'}
        </AButton>
        {/* A 6 px del botón, como el dibujo (`.btn.falla+.campo-m{margin-top:-6px}` sobre los 12 de la hoja), sin aire abajo. */}
        {vencido ? (
          <AButtonError id="contrasena-falla" className="my-0 -mt-1.5">
            {vencido}
          </AButtonError>
        ) : fallaBoton ? (
          error.texto === ALUMNA_NETWORK_ERROR ? (
            <ASinInternet id="contrasena-falla" className="my-0 -mt-1.5" />
          ) : (
            <AButtonError id="contrasena-falla" className="my-0 -mt-1.5">
              {error.texto}
            </AButtonError>
          )
        ) : null}
      </div>
    </form>
  );
}

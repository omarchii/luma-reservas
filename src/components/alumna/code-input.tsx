'use client';

import { Clock, Info } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { LARGO_CODIGO, empezarDeNuevo, soloCodigo } from '@/lib/alumna/codigo';
import { cn } from '@/lib/utils';

/**
 * De 600 a 1023 px (D-58, tableta) las casillas y su renglón («Reenviar…» y «Cambiar correo») van en un bloque de 376
 * al centro: casillas de 56 × 60. En celular y en la ventana de computadora, a todo lo ancho como siempre.
 */
export const BLOQUE_CODIGO = 'w-full min-[600px]:max-lg:mx-auto min-[600px]:max-lg:max-w-[376px]';

/** El renglón de las dos ligas bajo las casillas: juntas al centro, a 40 px, en todos los anchos (D-60). */
export const LIGAS_CODIGO = 'flex flex-wrap items-center justify-center gap-x-10';

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Al escribir el sexto número. */
  onComplete: (value: string) => void;
  disabled?: boolean;
  /** El código no era: las casillas van en tierra y lo que se escriba empieza de nuevo desde la primera. */
  error?: boolean;
  /** No se supo si el código era el bueno (sin internet, el servidor falló): pegar el mismo lo vuelve a mandar. */
  retry?: boolean;
  /** Sube con cada error, para que las casillas se sacudan otra vez. */
  shake?: number;
  /** El id del mensaje de error, si lo hay. */
  errorId?: string;
  /** Apagadas (al 50 %): el código ya no sirve y toca pedir otro. */
  dim?: boolean;
};

/**
 * Seis casillas para el código (`.cod` de linea.css). Por dentro es un solo campo, transparente y encima de
 * las casillas: así el teléfono ofrece pegar el código del correo y el lector de pantalla lee un campo.
 *
 * Tras un código equivocado los seis números se quedan a la vista y el aro va en la primera casilla: teclear, pegar o
 * borrar los quita todos y empieza desde ahí (2026-12-11). El mismo código equivocado no se vuelve a mandar.
 */
export function ACodeInput({ value, onChange, onComplete, disabled, error, retry, shake = 0, errorId, dim }: Props) {
  const field = useRef<HTMLInputElement>(null);
  // Qué estaba seleccionado justo antes de cada cambio: en `onChange` ya se perdió. Con el evento del navegador, porque el
  // `onBeforeInput` de React no avisa al borrar.
  const selection = useRef<[number, number] | null>(null);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const note = () => {
      selection.current = [el.selectionStart ?? 0, el.selectionEnd ?? 0];
    };
    el.addEventListener('beforeinput', note);
    return () => el.removeEventListener('beforeinput', note);
  }, []);

  // Un solo envío por cada vez que se pinta: quien lo recibe apaga el campo o cambia el aviso, y con eso se puede otra vez.
  const sent = useRef(false);
  useEffect(() => {
    sent.current = false;
  });

  const full = value.length === LARGO_CODIGO;
  const startOver = !!error && full;
  // La casilla que espera el número: tras un error, la primera.
  const next = disabled ? -1 : startOver ? 0 : value.length;

  function write(text: string) {
    const before = selection.current;
    selection.current = null;
    const code = startOver ? empezarDeNuevo(value, text, before) : soloCodigo(text);
    const same = code === value;
    // El mismo código equivocado (el teléfono lo vuelve a ofrecer): no se manda, y el aviso se queda.
    if (startOver && same && !retry) return;
    onChange(code);
    if (code.length === LARGO_CODIGO && (!same || startOver) && !sent.current) {
      sent.current = true;
      onComplete(code);
    }
  }

  return (
    // Apagadas (vencido o sin intentos): al 45 % y sin la tierra del error (`.cod.apag>span{opacity:.45}` sin `.err`, caso 15).
    <div className={cn('relative', dim && 'opacity-45')}>
      <label htmlFor="codigo" className="sr-only">
        Tu código de 6 números
      </label>
      <input
        ref={field}
        id="codigo"
        value={value}
        // Pegar el mismo código sobre el de antes deja el campo igual, y entonces React no llama a `onChange`: avisa solo aquí.
        onInput={(e) => {
          if (startOver && e.currentTarget.value === value) write(value);
        }}
        onChange={(e) => write(e.target.value)}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        disabled={disabled}
        autoFocus
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn("peer absolute inset-0 z-10 size-full cursor-text text-base opacity-0", dim ? "disabled:cursor-not-allowed" : "disabled:cursor-progress")}
      />
      {/* La key cambia con cada error: así la animación de sacudirse corre otra vez. */}
      <div aria-hidden key={shake} className={cn('flex gap-2', error ? 'peer-focus:[&>[data-next]]:shadow-[0_0_0_2px_var(--em)]' : 'peer-focus:[&>[data-next]]:shadow-[0_0_0_2px_var(--ink)]', shake > 0 && error && 'a-tiembla', full && !error && 'peer-focus-visible:[&>span]:shadow-[0_0_0_2px_var(--ink)]')}>
        {Array.from({ length: LARGO_CODIGO }, (_, i) => (
          <span
            key={i}
            data-next={i === next ? '' : undefined}
            className={cn(
              'grid h-[60px] min-w-0 flex-1 place-items-center rounded-[16px] border bg-(--a-card) font-heading text-2xl leading-none text-ink transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none',
              // Llenas en carbón (`.cod>span.ll`); vacías con el borde suave de los campos, carbón al 55 % (`.cod>span` con
              // `--l-campo-b`, página 2 del acceso, 2026-12-15). Con error, las seis en tierra, salvo apagadas.
              error && !dim ? 'border-em' : value[i] ? 'border-ink' : 'border-edge',
            )}
          >
            {value[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}

// Sin internet también lleva el círculo con «i», como el resto de los errores (sexta página, punto 14).
const ICONS = { info: Info, reloj: Clock, red: Info };

/**
 * Lo que falló con el código, bajo las casillas y en tierra (`.ga-cod .cod-m`, D-60): en celular y tableta, al centro, con el
 * ícono en el primer renglón; en computadora, el ícono a un lado y el texto a la izquierda si toma dos renglones. `centro`: al
 * centro también en computadora (los correos no están saliendo, `n-con-1280`, y el tope del día, `q-cod-1280`).
 */
export function ACodeError({ id, icon = 'info', centro = false, children }: { id: string; icon?: keyof typeof ICONS; centro?: boolean; children: React.ReactNode }) {
  const Icon = ICONS[icon];
  return (
    <p id={id} role="alert" className={cn('text-center text-sm leading-[1.4] font-medium text-balance text-em', !centro && 'lg:flex lg:items-center lg:justify-center lg:gap-2 lg:text-left')}>
      <Icon aria-hidden className={cn('mr-1.5 inline-block size-4 shrink-0 align-[-3px]', !centro && 'lg:mr-0 lg:block')} strokeWidth={1.8} />
      <span className={centro ? undefined : 'lg:text-balance'}>{children}</span>
    </p>
  );
}

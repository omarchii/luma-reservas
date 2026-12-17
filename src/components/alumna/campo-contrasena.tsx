'use client';

import { Eye, EyeOff } from 'lucide-react';
import type { Ref } from 'react';
import { AFieldError } from '@/components/alumna/field';
import { OCULTAR_CONTRASENA, VER_CONTRASENA } from '@/lib/alumna/contrasena-textos';
import { PASSWORD_MAX_LENGTH } from '@/lib/password-rules';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  /** ¿Se ve lo escrito? Un solo ojo puede enseñar los dos campos de la hoja (LEEME, «Para Fable B»). */
  ve: boolean;
  /** Sin esto, el campo no lleva ojo (el segundo de la hoja). */
  onVe?: () => void;
  placeholder?: string;
  error?: string;
  /** Mientras guarda: no se escribe, se ve igual (el dibujo no lo apaga). */
  readOnly?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /**
   * La etiqueta se va de la vista y se queda para el lector de pantalla (`.gks4-sinet` del dibujo, sesión 4): la hoja de la
   * contraseña con el teclado y un error, cuando no cabe.
   */
  sinEtiqueta?: boolean;
};

/**
 * El campo de contraseña de la alumna (`gj-pw` de la página 1; `gk-pwc` de la 2 es la misma pieza, «Dos avisos para
 * programar», b): el campo de siempre (`A_INPUT`: 54 px, borde, aro de foco carbón de 2 px, error en tierra de 1 px) con
 * 20 px a la izquierda, 4 a la derecha y el ojo de 44 dentro. Letra de 16; los puntos con `.12em` solo si hay algo escrito
 * y oculto; lo que se ve y el ejemplo, sin espaciado.
 */
export function CampoContrasena({ id, label, value, onChange, autoComplete, ve, onVe, placeholder, error, readOnly, inputRef, sinEtiqueta = false }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* El rótulo como el dibujo (`.campo>label>span`): 14 px y 500 dentro de un renglón de la letra de la hoja (17 px y
          1.5), así que mide 25.5 y no 21 como `ALabel`. Con eso dan los altos aprobados (336 a 390 × 844 con el teclado). */}
      <label htmlFor={id} className={cn('text-[17px] leading-normal', sinEtiqueta && 'sr-only')}>
        <span className="text-sm font-medium text-ink">{label}</span>
      </label>
      <div
        className={cn(
          // El borde, el foco y el error de A_INPUT, sobre la caja (el foco es del campo de adentro).
          'flex h-[54px] w-full min-w-0 items-center gap-1 rounded-full border border-(--a-field) bg-(--a-card) pr-1 pl-5 text-base text-ink transition-[border-color,box-shadow] duration-200 hover:border-ink focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)] motion-reduce:transition-none',
          // Con error y sin el foco, tierra aunque el puntero pase encima (`.error:not(:focus-within)`).
          error && 'border-em shadow-[0_0_0_1px_var(--em)] hover:not-focus-within:border-em focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)]',
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type={ve ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAX_LENGTH}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn('min-w-0 flex-1 bg-transparent py-3.5 outline-none placeholder:text-ink/60', !ve && 'not-placeholder-shown:tracking-[.12em]')}
        />
        {onVe ? (
          <button
            type="button"
            onClick={onVe}
            aria-label={ve ? OCULTAR_CONTRASENA : VER_CONTRASENA}
            aria-pressed={ve}
            className="grid size-11 shrink-0 place-items-center rounded-full text-(--a-txt2) transition-colors duration-150 ease-[ease] outline-none hover:bg-[rgba(44,44,44,.06)] hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink aria-pressed:text-ink motion-reduce:transition-none"
          >
            {ve ? <EyeOff aria-hidden className="size-5" strokeWidth={1.5} /> : <Eye aria-hidden className="size-5" strokeWidth={1.5} />}
          </button>
        ) : null}
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}

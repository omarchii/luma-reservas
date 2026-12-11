'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { LimitRing, OVER_LIMIT, limitState } from '@/components/kit/limit-ring';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { describedBy } from '@/lib/aria-campo';

/**
 * ¿Hay en este formulario algún LimitedField pasado de su límite? Para guardar por otro camino que no
 * sea el envío normal (por ejemplo "Guardar de todos modos"): si da true, llama a
 * `form.requestSubmit()` en vez de guardar, y cada campo pasado muestra su aviso y se lleva el foco.
 */
export function isFormOverLimit(form: HTMLFormElement | null | undefined): boolean {
  return !!form?.querySelector('[data-over-limit]');
}

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  multiline?: boolean;
  hint?: string;
  error?: string;
  readOnly?: boolean;
  required?: boolean;
  type?: 'text' | 'tel';
  onBlur?: () => void;
  /** Se está guardando: se anuncia, pero se puede seguir escribiendo. */
  busy?: boolean;
  /** Otro texto que describe el campo (por ejemplo, el título de su sección cuando se repite en la página). */
  describedBy?: string;
  /** Qué decir si se intenta guardar pasado del límite. Por omisión, "Acórtalo para que quepa en tu página." */
  overMessage?: string;
  /** Lo que oye el lector al pasarse del límite. Por omisión, "Lo que sobra no cabe en tu página." */
  overAnnounce?: string;
  /** Clases de la etiqueta; p. ej. `sr-only` cuando un encabezado de columna ya la dice en pantalla. */
  labelClassName?: string;
  placeholder?: string;
  /** El límite sigue, pero el contador solo sale si se pasan. Para lo que casi nunca se acerca a su límite. */
  quiet?: boolean;
};

/**
 * Campo con límite amable: se puede escribir de más, el anillo (a la derecha de la etiqueta) dice "Te pasaste por N" y lo que no cabe
 * se ve tachado abajo. Mientras sobre algo, su formulario no se envía: el envío se detiene antes de que
 * llegue al onSubmit de React, aparece "Acórtalo para que quepa en tu página." y el foco vuelve al campo.
 * Si se guarda sin formulario (con un botón suelto), revisa antes con limitState y pasa el aviso en `error`.
 */
export function LimitedField({
  id,
  label,
  value,
  onChange,
  max,
  multiline,
  hint,
  error,
  readOnly,
  required,
  type = 'text',
  onBlur,
  busy,
  describedBy: extraDescribedBy,
  overMessage = OVER_LIMIT,
  overAnnounce,
  labelClassName,
  placeholder,
  quiet,
}: Props) {
  const s = limitState(value, max);
  const over = !readOnly && s.over > 0;
  const showCount = !readOnly && (!quiet || over);
  // Veces que se intentó guardar pasado del límite (0 = ninguna desde que volvió a caber).
  const [attempts, setAttempts] = useState(0);
  const shownError = error ?? (attempts > 0 && over ? overMessage : undefined);
  const wrap = useRef<HTMLDivElement>(null);
  const overRef = useRef(over);
  useLayoutEffect(() => {
    overRef.current = over;
  }, [over]);

  // React escucha el envío en la raíz de la página: este oyente, puesto en el mismo formulario, corre
  // antes y lo detiene.
  useEffect(() => {
    const form = wrap.current?.closest('form');
    if (!form) return;
    function onSubmit(e: SubmitEvent) {
      if (!overRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      setAttempts((n) => n + 1);
    }
    form.addEventListener('submit', onSubmit);
    return () => form.removeEventListener('submit', onSubmit);
  }, []);

  // Con el aviso ya en pantalla (para que el lector lo lea), el foco va al primer campo pasado del formulario.
  useEffect(() => {
    if (attempts === 0) return;
    const el = document.getElementById(id);
    const first = (el?.closest('form') ?? document).querySelector<HTMLElement>('[data-over-limit]');
    if (first === el) el?.focus();
  }, [attempts, id]);

  function handleChange(next: string) {
    if (limitState(next, max).over === 0) setAttempts(0);
    onChange(next);
  }

  const ids = describedBy(extraDescribedBy, hint && `${id}-hint`, showCount && `${id}-count`, over && `${id}-extra`, shownError && `${id}-error`);
  const common = {
    id,
    value,
    readOnly,
    required,
    onBlur,
    placeholder,
    'data-over-limit': over || undefined,
    'aria-required': required || undefined,
    // Inválido mientras sobre algo, aunque todavía no se intente guardar: el anillo ya está en tierra
    // y dice "Te pasaste por N", así que el lector de pantalla debe oír lo mismo que se ve.
    'aria-invalid': shownError || over ? true : undefined,
    'aria-busy': busy || undefined,
    'aria-describedby': ids,
  } as const;

  return (
    <div ref={wrap} className="flex flex-col gap-1.5">
      {/* El contador va en el renglón de la etiqueta, a la derecha, en 13 (`.c-cp>span>i`, p5-linea.css:43-44); si no caben
          los dos («Te pasaste por 12»), baja. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Label htmlFor={id} className={labelClassName}>
          {label}
        </Label>
        {showCount && <LimitRing id={`${id}-count`} text={value} max={max} overAnnounce={overAnnounce} className="ml-auto" />}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-base text-muted-foreground [overflow-wrap:anywhere]">
          {hint}
        </p>
      )}
      {multiline ? (
        // 96 de alto por lo menos (`.b5-ta`, p5-linea.css:45).
        <Textarea {...common} rows={3} className="min-h-24" onChange={(e) => handleChange(e.target.value)} />
      ) : (
        <Input {...common} type={type} autoComplete="off" onChange={(e) => handleChange(e.target.value)} />
      )}
      {over && (
        <p id={`${id}-extra`} className="text-base break-words text-muted-foreground">
          Esto no cabe: <del className="text-em">{s.extra}</del>
        </p>
      )}
      {/* FieldMessage lleva role="alert": se anuncia aunque el foco ya esté en el campo; la key lo vuelve
          a montar en cada intento de guardar para que se oiga y se meza otra vez. */}
      <FieldMessage key={attempts} id={`${id}-error`}>
        {shownError}
      </FieldMessage>
    </div>
  );
}

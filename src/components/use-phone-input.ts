'use client';

import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { countryOptions, formatNational, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { caretPosition, phoneTyped } from '@/lib/phone-caret';

const noop = () => () => {};
/** Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla. */
const useOnClient = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * La lógica del celular con su país, igual en el panel (components/phone-field.tsx) y en la alumna
 * (components/alumna/phone-field.tsx): cada uno pone su piel. `prefer` es el país elegido cuando el número no lo
 * dice (+1 compartido); quien lo guarda es el campo, y `setPrefer` lo cambia.
 */
export function usePhoneInput({ value, onChange, prefer, setPrefer }: { value: string; onChange: (value: string) => void; prefer: CountryCode; setPrefer: (c: CountryCode) => void }) {
  const { country, national } = splitPhone(value, prefer);
  const shown = formatNational(country, national);
  const onClient = useOnClient();
  const options = useMemo(() => (onClient ? countryOptions() : []), [onClient]);
  const input = useRef<HTMLInputElement>(null);
  // Cuántos dígitos quedan antes del cursor: al acomodar los espacios, el cursor no salta al final.
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = input.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    const pos = caretPosition(shown, caret.current);
    caret.current = null;
    el.setSelectionRange(pos, pos);
  });

  function type(e: React.ChangeEvent<HTMLInputElement>) {
    const r = phoneTyped(e.target.value, e.target.selectionStart, country);
    if (r.country) setPrefer(r.country);
    // Al pegar no se acomoda el cursor. Con condición a propósito: si quedó un cursor pendiente de una escritura
    // que no volvió a pintar el campo, se conserva como antes (asignar null aquí cambiaría ese caso).
    if (r.caretDigits !== null) caret.current = r.caretDigits;
    onChange(r.value);
  }

  function pick(next: CountryCode) {
    setPrefer(next);
    onChange(joinPhone(next, national));
  }

  return { country, national, shown, options, onClient, input, type, pick };
}

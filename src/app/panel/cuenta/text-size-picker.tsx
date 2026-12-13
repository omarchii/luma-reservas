'use client';

import { ALargeSmall } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { RenglonDato } from '@/components/kit/renglon-dato';
import { TEXT_SIZES, TEXT_SIZE_LABELS, type TextSize } from '@/lib/accounts/text-size';
import { applyTextSize } from '@/lib/accounts/text-size-cookie';
import { NETWORK_ERROR } from '@/lib/messages';
import { setTextSizeAction } from './text-size-action';
import { siRedirige } from '@/lib/panel/sin-sesion';

const OPTIONS = TEXT_SIZES.map((s) => ({ value: s, label: TEXT_SIZE_LABELS[s] }));

/**
 * Cuenta › El panel › Tamaño de la letra (bloque 5): un renglón y, debajo, las tres opciones en la Pista del kit; las flechas
 * solo mueven el foco (selectOnFocus={false}) porque cada elección se guarda. La letra cambia al tocar,
 * sin esperar; si no se pudo guardar, regresa a la última guardada y dice por qué. En "Ver como" no se muestra.
 */
export function TextSizePicker({ initial }: { initial: TextSize }) {
  const labelId = useId();
  const msgId = useId();
  const [value, setValue] = useState<TextSize>(initial);
  const [error, setError] = useState<string | null>(null);
  // Lo último que el servidor confirmó, y el número de la elección más nueva: si se tocan dos opciones
  // seguidas, solo cuenta la respuesta de la última; si falla, se regresa a lo confirmado.
  const saved = useRef<{ size: TextSize; seq: number }>({ size: initial, seq: 0 });
  const seq = useRef(0);

  async function choose(next: TextSize) {
    if (next === value) return;
    const mine = ++seq.current;
    setValue(next);
    setError(null);
    applyTextSize(next);
    let message: string | null = null;
    try {
      const r = await setTextSizeAction(next);
      // Una confirmación vieja no pisa a una más nueva que ya llegó.
      if (!r.ok) message = r.message;
      else if (mine > saved.current.seq) saved.current = { size: r.data, seq: mine };
    } catch (e) {
      await siRedirige(e);
      message = NETWORK_ERROR;
    }
    if (mine !== seq.current) return; // ya hay una elección más nueva
    if (message) {
      setValue(saved.current.size);
      applyTextSize(saved.current.size);
      setError(message);
    }
  }

  // La pista va debajo y a todo lo ancho, también en computadora (`pista5()`, p5-v2.css:174-176). Con error, el error
  // toma el lugar de «Solo para ti» (D-54).
  return (
    <div className="flex flex-col pb-2">
      <RenglonDato icono={<ALargeSmall />} titulo={<span id={labelId}>Tamaño de la letra</span>} apoyo={error ? undefined : 'Solo para ti'} className="pb-1" />
      <Pista
        options={OPTIONS}
        value={value}
        onChange={choose}
        labelledBy={labelId}
        describedBy={error ? msgId : undefined}
        selectOnFocus={false}
        className={PISTA_A_LO_ANCHO}
      />
      <FieldMessage id={msgId}>{error}</FieldMessage>
    </div>
  );
}

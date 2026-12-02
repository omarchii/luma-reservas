'use client';

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { callingCode, countryOptions, digitsOf, formatNational, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const noop = () => () => {};
/** Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla. */
const useOnClient = () => useSyncExternalStore(noop, () => true, () => false);

/** La bandera en círculo (`.band` de linea.css). Si un país no trae bandera, el círculo queda vacío. */
function Bandera({ code }: { code: CountryCode }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG chico ya en public/reservas/banderas (scripts/banderas-alumna.ts)
    <img
      src={`/reservas/banderas/${code}.svg`}
      alt=""
      width={22}
      height={22}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
      className="size-[22px] shrink-0 rounded-full bg-(--a-sand) object-cover shadow-[0_0_0_1px_rgb(44_44_44/.16)]"
    />
  );
}

type Props = {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** "+52 998 214 5530" o vacío. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

/**
 * El celular con su país (`celH` en pantallas.js, forma «bandera»): la bandera y la lada a la izquierda, que abren
 * la lista de países (nace en México; México, Estados Unidos y Canadá arriba), y el número, que se acomoda solo con
 * sus espacios. Guarda en formato internacional: "+52 998 214 5530". La lógica es la del campo del panel
 * (src/components/phone-field.tsx y src/lib/phone.ts); aquí cambia la pieza.
 */
export function APhoneField({ id, label, icon, value, onChange, error }: Props) {
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(value).country);
  const { country, national } = splitPhone(value, prefer);
  const shown = formatNational(country, national);
  const onClient = useOnClient();
  const options = useMemo(() => (onClient ? countryOptions() : []), [onClient]);
  const name = options.find((o) => o.code === country)?.name ?? country;
  const input = useRef<HTMLInputElement>(null);
  // Cuántos dígitos quedan antes del cursor: al acomodar los espacios, el cursor no salta al final.
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = input.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    let pos = 0;
    for (let seen = 0; pos < shown.length && seen < caret.current; pos++) if (/\d/.test(shown[pos])) seen++;
    caret.current = null;
    el.setSelectionRange(pos, pos);
  });

  function type(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    // Pegaron el número completo: la lada pasa a su lugar.
    if (raw.trim().startsWith('+')) {
      const pasted = splitPhone(raw, country);
      setPrefer(pasted.country);
      onChange(joinPhone(pasted.country, pasted.national));
      return;
    }
    caret.current = digitsOf(raw.slice(0, e.target.selectionStart ?? raw.length)).length;
    onChange(joinPhone(country, raw));
  }

  function pick(next: CountryCode) {
    setPrefer(next);
    onChange(joinPhone(next, national));
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ALabel htmlFor={id} icon={icon}>
        {label}
      </ALabel>
      <div
        className={cn(
          'flex h-[54px] w-full items-stretch rounded-full border bg-(--a-card) transition-[border-color,box-shadow] duration-200 hover:border-ink has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)] motion-reduce:transition-none',
          error ? 'border-em shadow-[0_0_0_1px_var(--em)]' : 'border-(--a-field)',
        )}
      >
        <Select.Root value={country} onValueChange={(next) => next && pick(next as CountryCode)}>
          <Select.Trigger
            aria-label={`País: ${name}, +${callingCode(country)}. Cambiar`}
            className="flex shrink-0 items-center gap-2 rounded-l-full border-r border-ink/25 pr-3 pl-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-inset"
          >
            <Bandera code={country} />
            <span className="tabular-nums">+{callingCode(country)}</span>
            <ChevronDown aria-hidden className="size-4 text-(--a-txt2)" strokeWidth={1.6} />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="z-50 outline-none">
              <Select.Popup className="max-h-[min(360px,var(--available-height))] w-[min(calc(100vw-32px),300px)] overflow-y-auto rounded-[18px] bg-(--a-card) p-1.5 shadow-[0_16px_48px_rgb(44_44_44/.18),0_0_0_1px_rgb(44_44_44/.06)] outline-none">
                {options.map((o) => (
                  <Select.Item
                    key={o.code}
                    value={o.code}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] pr-3 pl-2 text-[15px] text-ink outline-none select-none data-highlighted:bg-[color-mix(in_srgb,var(--a-sand)_50%,var(--a-card))] data-highlighted:shadow-[inset_0_0_0_1px_var(--ink)] data-selected:bg-background"
                  >
                    <Bandera code={o.code} />
                    <Select.ItemText className="min-w-0 flex-1 truncate">{o.name}</Select.ItemText>
                    <span className="text-(--a-txt2) tabular-nums">+{o.calling}</span>
                    <Select.ItemIndicator>
                      <Check aria-hidden className="size-4" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        <input
          ref={input}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={shown}
          onChange={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-w-0 flex-1 rounded-r-full bg-transparent px-3.5 text-base text-ink tabular-nums outline-none"
        />
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}

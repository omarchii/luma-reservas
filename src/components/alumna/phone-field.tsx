'use client';

import { Popover } from '@base-ui/react/popover';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Bandera, CountryList } from '@/components/alumna/country-list';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { useDesktop } from '@/components/alumna/use-desktop';
import { callingCode, countryOptions, digitsOf, formatNational, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const noop = () => () => {};
/** Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla. */
const useOnClient = () => useSyncExternalStore(noop, () => true, () => false);

type Props = {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** "+52 998 214 5530" o vacío. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** El país que se prefiere cuando el número está vacío (+1 compartido). Si se pasa, quien lo guarda es el padre. */
  country?: CountryCode;
  onCountryChange?: (country: CountryCode) => void;
  /** En celular, tocar la lada no abre una lista flotante: avisa para que la hoja cambie a la lista de países. */
  onOpenList?: () => void;
};

const TRIGGER = 'flex shrink-0 items-center gap-2 rounded-l-full border-r border-ink/25 pr-3 pl-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-inset';

/**
 * El celular con su país (`celH` en pantallas.js, forma «bandera»): la bandera y la lada a la izquierda, que abren
 * la lista de países con buscador (nace en México; México, Estados Unidos y Canadá arriba; en celular la lista es la de la hoja), y el número, que se acomoda solo con
 * sus espacios. Guarda en formato internacional: "+52 998 214 5530". La lógica es la del campo del panel
 * (src/components/phone-field.tsx y src/lib/phone.ts); aquí cambia la pieza.
 */
export function APhoneField({ id, label, icon, value, onChange, error, country: preferred, onCountryChange, onOpenList }: Props) {
  const [own, setOwn] = useState<CountryCode>(() => splitPhone(value).country);
  const prefer = preferred ?? own;
  const setPrefer = (next: CountryCode) => {
    setOwn(next);
    onCountryChange?.(next);
  };
  const [open, setOpen] = useState(false);
  const desktop = useDesktop();
  const mobile = !!onOpenList && desktop === false;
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

  function pickAndClose(next: CountryCode) {
    setPrefer(next);
    onChange(joinPhone(next, national));
    setOpen(false);
  }
  const triggerLabel = `País: ${name}, +${callingCode(country)}. Cambiar`;
  const triggerBody = (
    <>
      <Bandera code={country} />
      <span className="tabular-nums">+{callingCode(country)}</span>
      <ChevronDown aria-hidden className="size-4 text-(--a-txt2)" strokeWidth={1.6} />
    </>
  );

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
        {mobile ? (
          <button type="button" id={`${id}-pais`} aria-label={triggerLabel} onClick={onOpenList} className={TRIGGER}>
            {triggerBody}
          </button>
        ) : (
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger id={`${id}-pais`} aria-label={triggerLabel} className={TRIGGER}>
              {triggerBody}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner sideOffset={6} align="start" className="z-50 outline-none">
                <Popover.Popup className="w-[min(calc(100vw-32px),300px)] rounded-[18px] bg-(--a-card) p-1.5 shadow-[0_16px_48px_rgb(44_44_44/.18),0_0_0_1px_rgb(44_44_44/.06)] outline-none">
                  <CountryList options={options} selected={country} onPick={pickAndClose} autoFocus listClassName="max-h-[min(292px,calc(var(--available-height)-64px))]" />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        )}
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

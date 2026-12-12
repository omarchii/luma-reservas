'use client';

import { Popover } from '@base-ui/react/popover';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Bandera, CountryList } from '@/components/alumna/country-list';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { usePhoneInput } from '@/components/use-phone-input';
import { describedBy } from '@/lib/aria-campo';
import { callingCode, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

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
};

const TRIGGER = 'group flex shrink-0 items-center gap-2 rounded-l-full border-r border-ink/25 pr-3 pl-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-inset';

/**
 * El celular con su país (`celH` en pantallas.js, forma «bandera»): la bandera y la lada a la izquierda, que abren
 * la lista de países con buscador (nace en México; México, Estados Unidos y Canadá arriba), y el número, que se acomoda
 * solo con sus espacios. Guarda en formato internacional: "+52 998 214 5530". La lógica es la del campo del panel
 * (src/components/phone-field.tsx y src/lib/phone.ts); aquí cambia la pieza.
 *
 * La lista es la misma en todos los anchos (4c, quinta página, grupo 4: «en todos lados»): se despliega bajo el campo con su
 * buscador arriba, como en computadora, sin ✕ ni flecha, y se cierra al elegir o al tocar fuera. No pasa de lo que cabe
 * bajo el campo (`--available-height`).
 */
export function APhoneField({ id, label, icon, value, onChange, error, country: preferred, onCountryChange }: Props) {
  const [own, setOwn] = useState<CountryCode>(() => splitPhone(value).country);
  const prefer = preferred ?? own;
  const setPrefer = (next: CountryCode) => {
    setOwn(next);
    onCountryChange?.(next);
  };
  const [open, setOpen] = useState(false);
  const { country, shown, options, input, type, pick } = usePhoneInput({ value, onChange, prefer, setPrefer });
  const name = options.find((o) => o.code === country)?.name ?? country;

  function pickAndClose(next: CountryCode) {
    pick(next);
    setOpen(false);
  }
  const triggerLabel = `País: ${name}, +${callingCode(country)}. Cambiar`;
  const triggerBody = (
    <>
      <Bandera code={country} />
      <span className="tabular-nums">+{callingCode(country)}</span>
      {/* Con la lista abierta apunta arriba (`h-pais-1280`). */}
      <ChevronDown aria-hidden className="size-4 text-(--a-txt2) transition-transform duration-200 group-data-popup-open:rotate-180 motion-reduce:transition-none" strokeWidth={1.6} />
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
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger id={`${id}-pais`} aria-label={triggerLabel} className={TRIGGER}>
            {triggerBody}
          </Popover.Trigger>
          <Popover.Portal>
            {/* Siempre abajo, nunca encima del campo («se despliega bajo el campo»): si falta lugar, la lista se acorta y rueda. */}
            <Popover.Positioner sideOffset={6} align="start" collisionAvoidance={{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }} className="z-50 outline-none">
              <Popover.Popup className="w-[min(calc(100vw-32px),300px)] rounded-[18px] bg-(--a-card) p-1.5 shadow-[0_16px_48px_rgb(44_44_44/.18),0_0_0_1px_rgb(44_44_44/.06)] outline-none">
                <CountryList options={options} selected={country} onPick={pickAndClose} listClassName="max-h-[min(292px,calc(var(--available-height)-64px))]" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <input
          ref={input}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={shown}
          onChange={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(error && `${id}-error`)}
          className="min-w-0 flex-1 rounded-r-full bg-transparent px-3.5 text-base text-ink tabular-nums outline-none"
        />
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}

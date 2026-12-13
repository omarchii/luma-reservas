'use client';

import { Popover } from '@base-ui/react/popover';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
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
  /**
   * En celular, la lista va en su lugar dentro de la hoja, bajo el campo, y la hoja crece («Tu celular» de Mis datos, `i-pais-*`
   * de la 4c): «Guardar» y «Cancelar» bajan y nada queda tapado. El buscador no toma el foco al abrir (el teclado sale si ella
   * lo toca). En tableta y computadora flota bajo el campo, como siempre.
   */
  enLugarEnCelular?: boolean;
};

/** Celular: lo que no es ventana (la hoja sube de abajo por debajo de 600 px, como `ASheet`). */
const CELULAR_MQ = '(width < 37.5rem)';
function alCambiarAncho(onChange: () => void) {
  const mq = window.matchMedia(CELULAR_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** La tarjeta blanca de la lista (`.lada-l`): radio 18, 6 de relleno y su sombra. */
const TARJETA = 'rounded-[18px] bg-(--a-card) p-1.5 shadow-[0_16px_48px_rgb(44_44_44/.18),0_0_0_1px_rgb(44_44_44/.06)] outline-none';

/**
 * Lo que mide la lista en su lugar (`i-pais-*`): el buscador, cuatro países y asoma el quinto (271). A 360 × 740, 262: lo
 * demás de la hoja «Tu celular» mide 367 y la hoja no pasa de su tope de 85 % (629). Nunca menos que el buscador y un país
 * (108: 6 + 44 + 8 + 44 + 6): con el celular acostado la cuenta sale negativa; ahí la hoja rueda.
 */
const ALTO_EN_LUGAR = 'max-h-[min(271px,max(108px,calc(85dvh-367px)))]';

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
export function APhoneField({ id, label, icon, value, onChange, error, country: preferred, onCountryChange, enLugarEnCelular = false }: Props) {
  const [own, setOwn] = useState<CountryCode>(() => splitPhone(value).country);
  const prefer = preferred ?? own;
  const setPrefer = (next: CountryCode) => {
    setOwn(next);
    onCountryChange?.(next);
  };
  const [open, setOpen] = useState(false);
  const { country, shown, options, input, type, pick } = usePhoneInput({ value, onChange, prefer, setPrefer });
  const name = options.find((o) => o.code === country)?.name ?? country;
  const celular = useSyncExternalStore(alCambiarAncho, () => window.matchMedia(CELULAR_MQ).matches, () => false);
  const enLugar = enLugarEnCelular && celular;
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const listaId = useId();

  function pickAndClose(next: CountryCode) {
    pick(next);
    setOpen(false);
    // En su lugar no hay quien devuelva el foco (en la que flota lo hace la lista): va a la bandera, como al cerrar la que flota.
    if (enLugar) boton.current?.focus();
  }

  // En su lugar, se cierra al tocar fuera: con el clic ya hecho, para que «Guardar» o «Cancelar» no se muevan bajo el dedo.
  useEffect(() => {
    if (!enLugar || !open) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('click', fuera);
    return () => document.removeEventListener('click', fuera);
  }, [enLugar, open]);
  const triggerLabel = `País: ${name}, +${callingCode(country)}. Cambiar`;
  const triggerBody = (
    <>
      <Bandera code={country} />
      <span className="tabular-nums">+{callingCode(country)}</span>
      {/* Con la lista abierta apunta arriba (`h-pais-1280`). */}
      <ChevronDown aria-hidden className="size-4 text-(--a-txt2) transition-transform duration-200 group-data-popup-open:rotate-180 motion-reduce:transition-none" strokeWidth={1.6} />
    </>
  );

  // En su lugar, Esc con la lista abierta (el foco en la bandera, en el número o en la lista) cierra solo la lista: lo marca
  // como usado (`preventDefault`) y la hoja no se cierra (`ASheet`), así no se pierde lo escrito. Si el foco estaba en la
  // lista, regresa a la bandera.
  const escCierraLaLista = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!enLugar || !open || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    const enLaLista = document.getElementById(listaId)?.contains(document.activeElement);
    setOpen(false);
    if (enLaLista) boton.current?.focus();
  };

  return (
    <div ref={caja} className="flex min-w-0 flex-col gap-2" onKeyDown={escCierraLaLista}>
      <ALabel htmlFor={id} icon={icon}>
        {label}
      </ALabel>
      <div
        className={cn(
          'flex h-[54px] w-full items-stretch rounded-full border bg-(--a-card) transition-[border-color,box-shadow] duration-200 hover:border-ink has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)] motion-reduce:transition-none',
          error ? 'border-em shadow-[0_0_0_1px_var(--em)]' : 'border-(--a-field)',
        )}
      >
        {enLugar ? (
          <button
            ref={boton}
            type="button"
            id={`${id}-pais`}
            aria-label={triggerLabel}
            aria-expanded={open}
            aria-controls={open ? listaId : undefined}
            data-popup-open={open ? '' : undefined}
            onClick={() => setOpen((v) => !v)}
            className={TRIGGER}
          >
            {triggerBody}
          </button>
        ) : (
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger id={`${id}-pais`} aria-label={triggerLabel} className={TRIGGER}>
              {triggerBody}
            </Popover.Trigger>
            <Popover.Portal>
              {/* Siempre abajo, nunca encima del campo («se despliega bajo el campo»): si falta lugar, la lista se acorta y rueda.
                  Tope de 292 con el buscador: cuatro países y asoma el quinto (`i-pais-768`, `i-pais-1280`). A 6 de la orilla del
                  campo (`.lada-l{top:calc(100% + 6px)}`): la bandera va dentro de su borde de 1 px. */}
              <Popover.Positioner sideOffset={7} align="start" collisionAvoidance={{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }} className="z-50 outline-none">
                <Popover.Popup className={cn('flex max-h-[min(292px,var(--available-height))] w-[min(calc(100vw-32px),300px)] flex-col', TARJETA)}>
                  <CountryList options={options} selected={country} onPick={pickAndClose} className="min-h-0" />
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
          aria-describedby={describedBy(error && `${id}-error`)}
          className="min-w-0 flex-1 rounded-r-full bg-transparent px-3.5 text-base text-ink tabular-nums outline-none"
        />
      </div>
      {enLugar && open ? (
        // En su lugar: a todo el ancho del campo, 6 px bajo él (8 del hueco menos 2). Esc la cierra sin cerrar la hoja (arriba).
        <div id={listaId} className={cn('-mt-0.5 flex flex-col', ALTO_EN_LUGAR, TARJETA)}>
          <CountryList options={options} selected={country} onPick={pickAndClose} className="min-h-0" />
        </div>
      ) : null}
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}

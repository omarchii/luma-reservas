'use client';

import { Popover } from '@base-ui/react/popover';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Bandera, CountryList } from '@/components/alumna/country-list';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { useTeclado } from '@/components/alumna/use-teclado';
import { usePhoneInput } from '@/components/use-phone-input';
import { describedBy } from '@/lib/aria-campo';
import { callingCode, splitPhone, type CountryCode } from '@/lib/phone';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** "+52 998 111 5530" o vacío. */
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
   * Con el teclado arriba (`data-teclado` de la hoja; `l-tec-pais`, `l-tec-cel` de la primera crítica, tanda 9): al tocar la
   * bandera el teclado se queda y pasa al buscador; la lista toma lo de en medio con un alto que no cambia al buscar y el número
   * rueda hacia arriba, fuera de la vista; al escoger, el foco vuelve al número.
   */
  enLugarEnCelular?: boolean;
};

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
 * solo con sus espacios. Guarda en formato internacional: "+52 998 111 5530". La lógica es la del campo del panel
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
  // Celular: lo que no es ventana (la hoja sube de abajo por debajo de 600 px, como `ASheet`); en el servidor y al hidratar, no.
  const celular = useVentana() === false;
  const enLugar = enLugarEnCelular && celular;
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const listaId = useId();
  // La hoja va sobre el teclado (`data-teclado`, lo pone `ASheet teclado`): solo en su lugar, en celular.
  const conTeclado = () => enLugar && !!caja.current?.closest('[data-teclado]');
  // Los px del teclado con la lista en su lugar abierta: si cambia (o sale al tocar el buscador), la lista se vuelve a medir.
  const kb = useTeclado(enLugar && open);

  // En su lugar no hay quien devuelva el foco (en la que flota lo hace la lista). Con el teclado arriba, al número: el teclado
  // se queda y pasa a los números (`l-tec-pais`). Sin él, a la bandera, como al cerrar la que flota.
  function regresa(teclado: boolean) {
    if (teclado) input.current?.focus({ preventScroll: true });
    else boton.current?.focus();
  }

  function pickAndClose(next: CountryCode) {
    const teclado = conTeclado();
    pick(next);
    setOpen(false);
    if (enLugar) regresa(teclado);
  }

  // Con el teclado arriba (`l-tec-cel`, «la lista abierta»): la lista toma todo lo de en medio, entre el título y «Guardar»
  // (12 y 20; 8 y 12 a 360), con un alto fijo que no cambia al buscar (216 a 390 × 844, 189 a 360 × 740: lo que se ve de lo que
  // rueda menos su relleno), y lo que rueda baja hasta el final: el rótulo y el número quedan arriba, fuera de la vista. Se mide
  // contra el tope de la hoja, no contra lo que mide ahora. Nunca menos que el buscador y un país (108, como `ALTO_EN_LUGAR`).
  // Sin el teclado, la de la 4c.
  useLayoutEffect(() => {
    const l = lista.current;
    if (!enLugar || !open || !l) return;
    const hoja = l.closest<HTMLElement>('[data-teclado]');
    let rueda: HTMLElement = l;
    while (hoja && rueda.parentElement && rueda.parentElement !== hoja) rueda = rueda.parentElement;
    const tope = hoja ? parseFloat(getComputedStyle(hoja).maxHeight) : NaN;
    if (!hoja || rueda === l || !Number.isFinite(tope)) {
      l.style.removeProperty('height');
      l.style.removeProperty('max-height');
      return;
    }
    const r = getComputedStyle(rueda);
    const seVe = tope - (hoja.getBoundingClientRect().height - rueda.clientHeight);
    l.style.height = `${Math.max(Math.floor(seVe - parseFloat(r.paddingTop) - parseFloat(r.paddingBottom)), 108)}px`;
    l.style.maxHeight = 'none';
    rueda.scrollTop = rueda.scrollHeight;
  }, [enLugar, open, kb]);

  // En su lugar, se cierra al tocar fuera: con el clic ya hecho, para que «Guardar» o «Cancelar» no se muevan bajo el dedo.
  // Con el teclado arriba (decidido por el usuario al ver la tanda 9): tocar cualquier parte de la hoja que no sea la lista ni
  // la bandera cierra la lista y el foco vuelve al número, como al escoger; el teclado se queda y la hoja regresa a su alto.
  // Para que el buscador no pierda el foco antes (en Android el teclado parpadeaba), el `mousedown` de ese toque no hace lo
  // suyo, salvo en un control (la ✕, «Guardar», el número): esos conservan su clic y, si toman el foco, ahí se queda.
  // Un deslizamiento (bajar la hoja, rodar) no cuenta: en el celular no da `mousedown` ni `click`, y si los diera, un toque
  // que se movió más de 10 px desde donde empezó (`pointerdown`) no es un toque. Sin el teclado, como la 4c.
  useEffect(() => {
    if (!enLugar || !open) return;
    let inicio: { x: number; y: number } | null = null;
    const hojaConTeclado = () => caja.current?.closest<HTMLElement>('[data-teclado]') ?? null;
    const fueraEnLaHoja = (t: Node) => {
      const hoja = hojaConTeclado();
      return !!hoja && hoja.contains(t) && !lista.current?.contains(t) && !boton.current?.contains(t);
    };
    const esControl = (t: Node) => t instanceof Element && !!t.closest('button, a[href], input, textarea, select');
    const empieza = (e: PointerEvent) => {
      inicio = { x: e.clientX, y: e.clientY };
    };
    const aprieta = (e: MouseEvent) => {
      const t = e.target as Node;
      if (fueraEnLaHoja(t) && !esControl(t)) e.preventDefault();
    };
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      // Cada `pointerdown` vale para un solo `click`: un clic de teclado (Enter o espacio, sin `pointerdown`, en 0 y 0) no se
      // compara con el toque de antes.
      const desde = inicio;
      inicio = null;
      if (hojaConTeclado()) {
        if (desde && Math.hypot(e.clientX - desde.x, e.clientY - desde.y) > 10) return;
        if (!fueraEnLaHoja(t)) return;
        setOpen(false);
        if (!esControl(t)) input.current?.focus({ preventScroll: true });
        return;
      }
      if (!caja.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', empieza, true);
    document.addEventListener('mousedown', aprieta, true);
    document.addEventListener('click', fuera);
    return () => {
      document.removeEventListener('pointerdown', empieza, true);
      document.removeEventListener('mousedown', aprieta, true);
      document.removeEventListener('click', fuera);
    };
  }, [enLugar, open, input]);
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
    const teclado = conTeclado();
    setOpen(false);
    if (enLaLista) regresa(teclado);
  };

  return (
    // `data-campo`: Tus datos le cambia el aire entre rótulo, campo y aviso cuando hay avisos (`.gl-err .campo`).
    <div ref={caja} data-campo="" className="flex min-w-0 flex-col gap-2" onKeyDown={escCierraLaLista}>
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
            // Con el teclado arriba, tocar la bandera no le quita el foco al número (en Android el teclado parpadeaba).
            onMouseDown={(e) => {
              if (conTeclado()) e.preventDefault();
            }}
            onClick={() => {
              if (!conTeclado()) return setOpen((v) => !v);
              // Con el teclado arriba (`l-tec-pais`, «el teclado se queda»): al abrir, el foco pasa al buscador en el mismo toque
              // (así iOS deja el teclado y lo cambia a letras); la lista se pinta de una vez para poder enfocarlo. Al cerrar, al número.
              if (open) {
                setOpen(false);
                return regresa(true);
              }
              flushSync(() => setOpen(true));
              lista.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
            }}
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
                {/* En monitor grande, ×1.15 como las ventanas (`data-a-ventana`, crítica 1, PC3). El zoom va en la lista y no en
                    `Positioner`: este se coloca con px de pantalla, que el zoom multiplicaría. `--available-height` llega en px de
                    pantalla: se divide entre el zoom. */}
                <Popover.Popup data-a-ventana="" className={cn('flex max-h-[min(292px,calc(var(--available-height)/var(--gv,1)))] w-[min(calc(100vw-32px),300px)] flex-col', TARJETA)}>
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
        // Con el teclado: su alto lo pone el efecto de arriba, y lleva solo la orilla de su sombra (la grande se cortaba en cuadro
        // dentro de lo que rueda). Tocar un país no le quita el foco al buscador: el teclado no parpadea antes de pasar al número.
        // Con el teclado, 6 px más el hueco del campo (14; 10 a 360, `.gi-pl{margin-top:6px}` sobre `.campo{gap}` de
        // mas-3e-l.css, «lo que rueda mide 325 / 286» de DIBUJO-l): con 2 a 360, la orilla del número asomaba sobre la lista.
        <div
          ref={lista}
          id={listaId}
          onMouseDown={(e) => {
            if (conTeclado() && !(e.target instanceof HTMLInputElement)) e.preventDefault();
          }}
          className={cn('-mt-0.5 flex flex-col in-data-[teclado]:mt-1.5', ALTO_EN_LUGAR, TARJETA, 'in-data-[teclado]:shadow-[0_1px_2px_rgb(44_44_44/.06),0_0_0_1px_rgb(44_44_44/.08)]')}
        >
          <CountryList options={options} selected={country} onPick={pickAndClose} className="min-h-0" />
        </div>
      ) : null}
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}

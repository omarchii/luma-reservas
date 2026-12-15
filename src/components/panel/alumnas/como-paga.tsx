'use client';

import { ArrowLeftRight, Banknote, CircleAlert, CircleCheck, CreditCard, Gift, Pencil, Split, UserRound, Wallet } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { LIGA } from '@/components/kit/renglon-dato';
import { CambiaEncabezado, CuerpoHojaD33, Pie } from '@/components/panel/hoja-d33';
import { CURVA_UI_CSS } from '@/lib/curva';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { formatMXN } from '@/lib/formato-dinero';
import {
  FORMAS,
  NOMBRE_FORMA,
  cuentaDelPago,
  elegirCortesia,
  elegirReparto,
  escribirMonto,
  leerPesos,
  ofreceCortesia,
  tocarForma,
  type CuentaDelPago,
  type EstadoDeLaCuenta,
  type EstadoPago,
  type Forma,
  type MontoDelPago,
} from '@/lib/panel/alumnas/pago';
import type { AvisoGuardada } from '@/lib/panel/alumnas/venta';
import { cn } from '@/lib/utils';
import { TARJETA_OPCION, TARJETA_OPCION_OFF, TARJETA_OPCION_ON } from './elegir-paquete';

/*
 * «¿Cómo paga?» (spec 8.2 y 8.3; bloque 6, `pago6h`, p6-linea.js:242-252, con `rep: 'toca'`): la boleta del paquete, las
 * tres formas (sin el reparto, tocar una la elige sola; con «Diferentes formas de pago», tocar = prender o apagar y, con
 * dos o más, su número; crítica 1, 2026-12-15), los montos con «Se pone solo» y el renglón de estado. La cuenta es de
 * `cuentaDelPago`: aquí solo se pinta. Las ligas (`LigasDelPago`, con `ligas`) van justo bajo las tres formas, también
 * con el reparto prendido (entre las formas y los montos), y con error se quedan: son controles, no apoyo (crítica 1,
 * 2026-12-15). El apoyo no va aquí: la hoja lo pone en `apoyo` de `HojaD33`, para que el error lo quite (D-54); el renglón
 * de estado sí se queda. `apagado`: mientras la hoja guarda, las formas y los montos no se tocan y se ven igual.
 */

// Íconos de `FP` (p2-linea.js:255): bill, tarj, trans.
const ICONO: Record<Forma, ReactNode> = {
  efectivo: <Banknote strokeWidth={1.8} aria-hidden />,
  tarjeta: <CreditCard strokeWidth={1.8} aria-hidden />,
  transferencia: <ArrowLeftRight strokeWidth={1.8} aria-hidden />,
};
// Íconos de `st6` (p6-linea.js:220-224): okc, lapiz, aviso.
const ICONO_ESTADO: Record<EstadoDeLaCuenta['tipo'], ReactNode> = {
  cuadra: <CircleCheck strokeWidth={1.8} aria-hidden />,
  falta_escribir: <Pencil strokeWidth={1.8} aria-hidden />,
  faltan: <CircleAlert strokeWidth={1.8} aria-hidden />,
  sobran: <CircleAlert strokeWidth={1.8} aria-hidden />,
  en_cero: <CircleAlert strokeWidth={1.8} aria-hidden />,
};
/** El orden en que se tocó, para el lector (el número que se ve va oculto). */
const ORDEN = ['primera', 'segunda', 'tercera'];
/*
 * Los efectos de lo que cambia con un toque (D-47; p6-linea.css:112 y 116): lo que ya estaba al llegar no se mueve, y lo que
 * se quita se va en ese momento, como el dibujo. Por eso no llevan `AnimatePresence`: los montos que se van se quedarían un
 * instante y escribir en uno regresaría la forma que se acaba de quitar.
 */
const MONTOS = [{ opacity: 0, transform: 'translateY(8px)' }, {}]; // b5x-entra (p5-v2.css:224)
const NUMERO = [{ transform: 'scale(.7)' }, { transform: 'scale(1.14)', offset: 0.6 }, { transform: 'none' }]; // d-pop (libre-d.css:545)
const PRECIO = [{ opacity: 0, transform: 'translateY(-4px)' }, {}];
/** Anima el elemento cada vez que cambia `valor`; al llegar, o con menos movimiento, nada. */
function useSeNota<T extends HTMLElement>(valor: string | number | null, cuadros: Keyframe[], ms: number) {
  const quieto = useReducedMotion();
  const el = useRef<T>(null);
  const antes = useRef(valor);
  useLayoutEffect(() => {
    if (antes.current === valor) return;
    antes.current = valor;
    if (!quieto) el.current?.animate(cuadros, { duration: ms, easing: CURVA_UI_CSS });
  }, [valor, cuadros, ms, quieto]);
  return el;
}

/** «1,200» (sin el signo: el `$` va fuera del campo, `b6-m-i i`); vacío con 0. */
const sinSigno = (cents: number) => (cents > 0 ? formatMXN(cents).slice(1) : '');

export type ComoPagaProps = {
  paquete: PaqueteParaVender;
  /** El renglón chico de la boleta («Vence el viernes 8 de enero»; al recibir, «Hoy, 10:00 AM · lugar 4»). */
  abajo: string;
  estado: EstadoPago;
  alCambiar: (e: EstadoPago) => void;
  /** Sin `paquetes.vender` (solo cortesía): no se pintan las formas. */
  conFormas?: boolean;
  /** Mientras la hoja guarda: las formas y los montos no se tocan y se ven igual. */
  apagado?: boolean;
  /**
   * El renglón de las ligas («Es cortesía | Diferentes formas de pago») bajo las formas; `cortesia`, su permiso. Sin él, o
   * sin las formas (solo cortesía), no sale (crítica 1, 2026-12-15).
   */
  ligas?: { cortesia: boolean };
};

export function ComoPaga({ paquete, abajo, estado, alCambiar, conFormas = true, apagado = false, ligas }: ComoPagaProps) {
  const cuenta = cuentaDelPago(estado, paquete.priceCents);
  const montos = useSeNota<HTMLDivElement>(cuenta.montos.length, MONTOS, 220);
  const varias = estado.formas.length > 1;
  return (
    // b6-pg (p6-linea.css:76): 14 entre cada cosa.
    <div className="flex flex-col gap-3.5">
      <Boleta nombre={paquete.name} abajo={abajo} precio={estado.cortesia ? '$0' : formatMXN(paquete.priceCents)} />
      {conFormas ? (
        // b2-fps: tres columnas con 8 (p2-linea.css:262); cada forma 84 de alto, 6 entre ícono y nombre, 12 4 (263).
        <div role="group" aria-label="Cómo paga" className="@container/formas grid grid-cols-3 gap-2">
          {FORMAS.map((f) => {
            const i = estado.formas.indexOf(f);
            const on = i >= 0;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                disabled={apagado}
                onClick={() => alCambiar(tocarForma(estado, f))}
                className={cn(TARJETA_OPCION, 'relative min-h-[5.25rem] gap-1.5 px-1 [&>svg]:size-6 [&>svg]:text-em', on ? TARJETA_OPCION_ON : TARJETA_OPCION_OFF)}
              >
                {ICONO[f]}
                {/* 15/500 en un renglón; con la letra grande o en 360 baja lo justo para que «Transferencia» (6.7 em) quepa en su tercio (piso, 13), como la `Pista`. */}
                <b className="text-[length:clamp(13px,calc(((100cqi_-_1rem)/3_-_0.5rem)/6.7),0.9375rem)] leading-[1.15] font-medium whitespace-nowrap">{NOMBRE_FORMA[f].nombre}</b>
                <Numero n={on && varias ? i + 1 : null} />
              </button>
            );
          })}
        </div>
      ) : null}
      {/* Justo bajo las tres formas, también con el reparto prendido; con error se queda (crítica 1, 2026-12-15). */}
      {conFormas && ligas ? <LigasDelPago estado={estado} alCambiar={alCambiar} cortesia={ligas.cortesia} apagado={apagado} /> : null}
      {cuenta.montos.length > 0 ? (
        // b6-ms (p6-linea.css:81): uno sobre otro con 8; entra en .22 cada vez que cambia cuántas son (112; `fx`, p6-linea.js:235).
        <div ref={montos} role="group" aria-label="Cuánto con cada forma" className="@container/montos flex flex-col gap-2">
          {cuenta.montos.map((m) => (
            <Monto key={m.forma} m={m} apagado={apagado} alEscribir={(texto) => alCambiar(escribirMonto(estado, m.forma, texto))} />
          ))}
        </div>
      ) : null}
      {/* stH (p6-linea.js:226; b6-st, p6-linea.css:98-100): siempre montado para que el lector oiga el primer estado. Es el
          estado de lo escrito y no se tapa (ELECCIONES-P6; Fable, dif. 5): si los botones se quedan fijos abajo
          (`--alto-botones`, `CuerpoHojaD33`), se queda encima de ellos con su fondo, que también cubre los 16 de en medio;
          sin botones fijos, la variable no existe y no se mueve. */}
      <p
        role="status"
        aria-live="polite"
        className={
          cuenta.estado
            ? cn(
                'flex min-h-6 items-center justify-center gap-2 text-center text-[0.875rem] leading-[1.35] [&>svg]:size-[1.125rem] [&>svg]:shrink-0',
                'sticky bottom-(--alto-botones) z-[5] bg-background shadow-[0_16px_0_var(--color-background)] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-3 before:bg-linear-to-t before:from-background before:to-transparent',
                cuenta.estado.tipo === 'cuadra' ? 'font-medium text-ink' : 'text-muted-ink [&>svg]:text-em',
              )
            : 'sr-only'
        }
      >
        {cuenta.estado ? (
          <>
            {ICONO_ESTADO[cuenta.estado.tipo]}
            <span>{cuenta.estado.texto}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}

/** El orden en que se tocó (b6-n, p6-linea.css:80): 20, carbón, número 12/600 en marfil, arriba a la derecha a 8; entra con su pop (116). */
function Numero({ n }: { n: number | null }) {
  const el = useSeNota<HTMLElement>(n, NUMERO, 250);
  if (n === null) return null;
  return (
    <>
      <i ref={el} aria-hidden className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-ink text-[0.75rem] leading-none font-semibold text-primary-foreground not-italic">
        {n}
      </i>
      <span className="sr-only">, {ORDEN[n - 1]}</span>
    </>
  );
}

/**
 * La boleta (b2-tk, p2-linea.css:256-260; `boleta()`, p2-linea.js:259): radio 24, 16 20; el precio en 30. En blanco con
 * sombra, no en arena: dentro de lo que se abre encima las tarjetas van en blanco (D-44, p6-linea.css:5-6).
 */
function Boleta({ nombre, abajo, precio }: { nombre: string; abajo: string | string[]; precio: string }) {
  // El precio que cambió se nota (spec 3, «Efectos»): con la cortesía o con el precio nuevo tras volver a leer.
  const el = useSeNota<HTMLElement>(precio, PRECIO, 200);
  return (
    <div className="flex min-w-0 items-center justify-between gap-4 rounded-[1.5rem] bg-surface px-5 py-4 text-ink shadow-card">
      <span className="flex min-w-0 flex-col gap-0.5 text-left">
        <b className="font-heading text-[1.375rem] leading-[1.15] font-normal wrap-anywhere">{nombre}</b>
        {/* Repartida en pagos, un renglón por pago (caso 15: «$1,000 en efectivo», «$1,100 por transferencia»). */}
        {typeof abajo === 'string' ? (
          <span className="text-[0.875rem] leading-[1.3] text-balance text-muted-ink">{abajo}</span>
        ) : (
          <span className="flex flex-col text-[0.875rem] leading-[1.3] text-muted-ink">
            {abajo.map((r) => (
              <span key={r}>{r}</span>
            ))}
          </span>
        )}
      </span>
      <b ref={el} className="font-heading text-[1.875rem] leading-[1.15] font-normal whitespace-nowrap">
        {precio}
      </b>
    </div>
  );
}

/**
 * Un monto (b6-m, p6-linea.css:82-97). Controlado y con `key` fija por forma (la pone `ComoPaga`): no se vuelve a montar al
 * escribir y el foco no se pierde. Cada tecla pasa por `escribirMonto` (que limpia con `leerPesos`) y se vuelve a escribir
 * con sus comas. La que se pone sola lleva la línea punteada y «Se pone solo» como descripción.
 *
 * Como el valor se vuelve a escribir, el navegador manda el cursor al final: aquí se repone donde iba, contando las cifras a
 * su izquierda. Y la que se pone sola se corrige escribiendo encima: se selecciona toda al entrar (con el dedo, el ratón o
 * Tab) y cuando se vuelve a llenar porque se borró; si no, lo tecleado se pegaría a lo que ya había (1,100 y 500: 110,050).
 */
function Monto({ m, apagado, alEscribir }: { m: MontoDelPago; apagado: boolean; alEscribir: (texto: string) => void }) {
  const id = useId();
  const { nombre, como } = NOMBRE_FORMA[m.forma];
  const campo = useRef<HTMLInputElement>(null);
  /** Lo que se acaba de escribir: cuántas cifras quedaron a la izquierda del cursor y si se borró hacia adelante. */
  const escrito = useRef<{ cifras: number; adelante: boolean } | null>(null);
  /** Si ya se ponía solo: al quitar la forma de después, este pasa a ponerse solo y puede tener el foco todavía. */
  const eraSolo = useRef(m.solo);
  /** El toque que entra al campo (los que siguen, ya dentro, ponen el cursor donde se toca). */
  const entrando = useRef(false);
  // Sin dependencias: lo escrito puede dejar el mismo valor (una coma borrada, una letra) y el cursor igual se repone.
  useLayoutEffect(() => {
    const el = campo.current;
    const { cifras, adelante } = escrito.current ?? {};
    escrito.current = null;
    const pasaASolo = m.solo && !eraSolo.current;
    eraSolo.current = m.solo;
    if (!el || document.activeElement !== el) return;
    if (m.solo && (pasaASolo || cifras !== undefined)) return el.select();
    if (cifras === undefined) return;
    let i = 0;
    for (let n = 0; n < cifras && i < el.value.length; i++) if (el.value[i] !== ',') n++;
    // Borrando hacia adelante, del otro lado de la coma: si no, se atora en ella.
    if (adelante && el.value[i] === ',') i++;
    // Solo si se movió: reponerlo en cada tecla puede cortar lo que está componiendo el teclado del teléfono.
    if (el.selectionStart !== i || el.selectionEnd !== i) el.setSelectionRange(i, i);
  });
  return (
    // Si no cabe (360 o la letra grande): primero se va el ícono y, si aún falta, el campo baja a su propio renglón.
    <label className="flex min-h-[4.25rem] cursor-text flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[1.25rem] bg-surface py-2.5 pr-2.5 pl-4 text-ink shadow-card">
      <span className="flex min-w-0 items-center gap-3 [&>svg]:hidden [&>svg]:size-[1.375rem] [&>svg]:shrink-0 [&>svg]:text-em @min-[20rem]/montos:[&>svg]:block">
        {ICONO[m.forma]}
        <span className="flex min-w-0 flex-col gap-px leading-[1.25]">
          <b className="text-base leading-[1.25] font-medium">{nombre}</b>
          {m.solo ? (
            <em id={id} className="text-[0.8125rem] text-muted-ink not-italic">
              Se pone solo
            </em>
          ) : null}
        </span>
      </span>
      <span
        className={cn(
          // b6-m-i (p6-linea.css:89, 93): 136 de ancho, 48 de alto, 8 14, radio 14; con el foco, aro de 2 en carbón y fondo blanco.
          'ml-auto flex min-h-12 w-[8.5rem] flex-none items-baseline gap-1 rounded-[0.875rem] px-3.5 py-2 transition-[box-shadow,background-color] duration-200 focus-within:bg-surface focus-within:shadow-[inset_0_0_0_2px_var(--ink)] motion-reduce:transition-none',
          // El que se pone solo (p6-linea.css:96-97): sin fondo y con línea punteada.
          m.solo
            ? 'outline-[1.5px] -outline-offset-[1.5px] outline-ink/40 outline-dashed focus-within:outline-0'
            : 'bg-background shadow-[inset_0_0_0_1px_var(--line-2)]',
        )}
      >
        <i aria-hidden className="text-base text-muted-ink not-italic">
          $
        </i>
        {/* `disabled:opacity-100`: el iPhone aclara solo un campo apagado, y mientras guarda se ve igual. */}
        <input
          ref={campo}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={sinSigno(m.cents)}
          placeholder="0"
          disabled={apagado}
          onChange={(e) => {
            const { value, selectionStart } = e.target;
            escrito.current = {
              cifras: leerPesos(value.slice(0, selectionStart ?? value.length)).length,
              adelante: (e.nativeEvent as InputEvent).inputType === 'deleteContentForward',
            };
            alEscribir(value);
          }}
          onMouseDown={(e) => {
            entrando.current = m.solo && document.activeElement !== e.currentTarget;
          }}
          onFocus={(e) => {
            if (m.solo) e.currentTarget.select();
          }}
          // Al entrar tocando, hay navegadores (Safari) que ponen el cursor después del foco y deshacen la selección: se repone al final del toque.
          onClick={(e) => {
            const el = e.currentTarget;
            if (entrando.current && el.selectionStart === el.selectionEnd) el.select();
            entrando.current = false;
          }}
          aria-label={`Cuánto paga ${como}`}
          aria-describedby={m.solo ? id : undefined}
          className="w-0 flex-1 bg-transparent text-right font-heading text-[1.5rem] leading-[1.3] outline-none placeholder:text-ink/40 disabled:opacity-100"
        />
      </span>
    </label>
  );
}

type PropsLigas = { estado: EstadoPago; alCambiar: (e: EstadoPago) => void; apagado?: boolean };

/**
 * El renglón de las ligas del pago (crítica 1, 2026-12-15): «Es cortesía» a la izquierda y «Diferentes formas de pago» a
 * la derecha. La cortesía sale con su permiso (`cortesia`) y mientras el pago no esté repartido (D-51, `ofreceCortesia`);
 * si no, «Diferentes formas de pago» se queda sola a la derecha. Si no caben las dos (360 con la letra grande), la de la
 * derecha baja a su propio renglón, sin cortar (DESIGN_RULES §6, «Todo se adapta al espacio que tiene»). Va dentro de
 * `ComoPaga`, justo bajo las tres formas (crítica 1, 2026-12-15: «bajo las tres formas», también con el reparto), y con
 * error se queda; queda a 8 de lo de arriba y de lo de abajo (−6, porque `ComoPaga` separa con 14; antes, −8 bajo los 16 de
 * `CuerpoHojaD33`). `apagado`: mientras guarda, no se tocan y se ven igual.
 */
export function LigasDelPago({ estado, alCambiar, cortesia, apagado = false }: PropsLigas & { cortesia: boolean }) {
  return (
    <div className="-my-1.5 flex flex-wrap items-center justify-between gap-x-4">
      {ofreceCortesia(estado, cortesia) ? <LigaCortesia estado={estado} alCambiar={alCambiar} apagado={apagado} /> : null}
      <LigaReparto estado={estado} alCambiar={alCambiar} apagado={apagado} />
    </div>
  );
}

/** «Es cortesía» (c-tx b2-co, p2-linea.css:266-267; sin «: no se cobra» desde la crítica 1, 2026-12-15): la liga de siempre, de 40 de alto. */
function LigaCortesia({ estado, alCambiar, apagado = false }: PropsLigas) {
  const Icono = estado.cortesia ? CircleCheck : Gift;
  return (
    <button
      type="button"
      aria-pressed={estado.cortesia}
      disabled={apagado}
      onClick={() => alCambiar(elegirCortesia(estado, !estado.cortesia))}
      className={cn(LIGA, 'min-h-10 disabled:not-aria-busy:opacity-100')}
    >
      <Icono className="size-[1.125rem] text-em" strokeWidth={1.8} aria-hidden />
      Es cortesía
    </button>
  );
}

/**
 * «Diferentes formas de pago» (crítica 1, 2026-12-15): prende el reparto (ahí se tocan dos o tres y salen los montos) y,
 * tocada otra vez, regresa a una sola forma (`elegirReparto`). Igual que la cortesía: la misma liga, su ícono a la
 * izquierda (`Split`, «varias formas»; prendida, la palomita) y `aria-pressed`. Siempre a la derecha (`ml-auto`).
 */
function LigaReparto({ estado, alCambiar, apagado = false }: PropsLigas) {
  const Icono = estado.repartir ? CircleCheck : Split;
  return (
    <button
      type="button"
      aria-pressed={estado.repartir}
      disabled={apagado}
      onClick={() => alCambiar(elegirReparto(estado, !estado.repartir))}
      className={cn(LIGA, 'ml-auto min-h-10 disabled:not-aria-busy:opacity-100')}
    >
      <Icono className="size-[1.125rem] text-em" strokeWidth={1.8} aria-hidden />
      Diferentes formas de pago
    </button>
  );
}

/** El renglón de apoyo del pago (spec 3, tabla: «¿Cómo paga?» y «Cortesía»), para `apoyo` de `HojaD33`; con el pago repartido, ninguno. */
export function apoyoDelPago(c: CuentaDelPago): ReactNode[] {
  if (!c.apoyo) return [];
  // Listo sin que se cobre: solo la cortesía (`CuentaDelPago.cuadra`).
  const cortesia = c.boton.listo && !c.cuadra;
  return [
    <Pie key="pago" icono={cortesia ? <UserRound aria-hidden /> : <Wallet aria-hidden />}>
      {c.apoyo}
    </Pie>,
  ];
}

/**
 * La venta ya había quedado con otra forma de pago (caso 15 del dinero, opción A, aprobada el 2026-12-12; `c15` del dibujo): la
 * hoja se queda y cambia a aviso. «Quedó guardada en efectivo» con ✕ (solo avisa, D-67) y el ícono del círculo con la palomita,
 * la boleta de esa venta y el renglón de lo que no se guardó, sin botón. La usan las hojas que venden; quien la pone no pone
 * otro `CambiaEncabezado`. `abajo`: el de la boleta del paso de pago de esa hoja (si la venta no quedó repartida).
 */
export function AvisoVentaGuardada({ aviso, nombre, abajo }: { aviso: AvisoGuardada; nombre: string; abajo: string }) {
  return (
    <>
      <CambiaEncabezado icono={<CircleCheck />} titulo={aviso.titulo} sinSalida />
      <CuerpoHojaD33
        botones={null}
        apoyo={[
          <Pie key="no-se-guardo" icono={null} parejo>
            {aviso.renglon}
          </Pie>,
        ]}
      >
        <Boleta nombre={nombre} abajo={aviso.abajo ?? abajo} precio={aviso.precio} />
      </CuerpoHojaD33>
    </>
  );
}

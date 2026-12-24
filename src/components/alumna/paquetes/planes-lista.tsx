import { ChevronRight, Info, Layers2 } from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Spinner } from '@/components/publish/spinner';
import type { Plan } from '@/lib/alumna/precios';
import { moverEn } from '@/lib/teclas';
import { cn } from '@/lib/utils';
import { PedirWhatsApp } from './pedir-whatsapp';
import { TarjetaSenalada } from './tarjeta-senalada';

/** El sello del recomendado: tierra, sin carbón en la tarjeta (en toda la app). */
export function Sello({ className }: { className?: string }) {
  return <span className={cn('absolute -top-3 rounded-full bg-em px-4 py-1 text-xs leading-4 font-medium tracking-[.025em] whitespace-nowrap text-white uppercase', className)}>Recomendado</span>;
}

/** «Por ahora no hay paquetes a la venta.» (`sinPaquetes`). */
export function SinPaquetes() {
  return (
    <div className="flex items-center gap-3.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center">
        <Layers2 className="size-5" strokeWidth={1.6} />
      </span>
      <span className="flex flex-col gap-0.5">
        <b className="font-medium">Por ahora no hay paquetes a la venta.</b>
        <span className="text-sm text-(--a-txt2)">Escríbenos y te ayudamos a conseguir el tuyo.</span>
      </span>
    </div>
  );
}

/**
 * Elegir un paquete con las tarjetas de celular (Elige tu paquete, N2; pieza b del dibujo de la compra, `b-mas.css`).
 * `sel`: el typeId marcado o null. `ocupado`: tocó «Continuar» (ninguna se toca y las demás quedan al 55 %).
 * `noAlcanza`: los que no cubren su clase (dicen «No alcanza para esta clase»). `aria` nombra el grupo.
 */
export type EleccionLista = { sel: string | null; onSel: (typeId: string) => void; ocupado: boolean; noAlcanza: (typeId: string) => boolean; aria: string; noAlcanzaTexto: string };

/** «No alcanza para esta clase» (`.gn-b-no`): 14 px, 500, tierra, con su ícono de 14 y 6 de separación, en un renglón. */
export function NoAlcanza({ texto, className }: { texto: string; className?: string }) {
  return (
    <span className={cn('flex items-center gap-1.5 text-sm leading-[1.45] font-medium whitespace-nowrap text-em', className)}>
      <Info aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
      {texto}
    </span>
  );
}

/**
 * Las tarjetas como opciones (`.gn-b-o`, `.gn-b-r`): el radio de 22 a la izquierda (borde carbón al 55 %); marcada, el
 * contorno carbón de 2 (borde de 1 más su sombra de 1) y el punto de 12, en 200 ms. El sello va a 50 px (pasa el radio).
 * Un grupo de opciones: un solo tabulador (la marcada o, sin marcar, la primera) y las flechas mueven y marcan, como las
 * fichas de computadora (`PaquetesElige`, `moverEn`). Sin ganchos: el foco se mueve con el DOM del propio grupo.
 */
function ListaParaElegir({ plans, eleccion }: { plans: Plan[]; eleccion: EleccionLista }) {
  const { sel, onSel, ocupado, noAlcanza, aria, noAlcanzaTexto } = eleccion;
  const enFila = plans.some((p) => p.id === sel) ? sel : (plans[0]?.id ?? null);
  const mover = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const j = moverEn(e.key, i, plans.length - 1);
    if (j === null) return;
    e.preventDefault();
    onSel(plans[j].id);
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[j]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={aria} className="flex flex-col gap-2.5">
      {plans.map((p, i) => {
        const on = p.id === sel;
        const no = noAlcanza(p.id);
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-paquete={p.id}
            tabIndex={p.id === enFila ? 0 : -1}
            disabled={ocupado}
            onClick={() => (on ? undefined : onSel(p.id))}
            onKeyDown={(e) => mover(e, i)}
            className={cn(
              'relative flex w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-[24px] border bg-(--a-card) p-4 text-left outline-none transition-[border-color,box-shadow,opacity] duration-200 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none disabled:cursor-default',
              on ? 'border-ink shadow-[0_0_0_1px_var(--color-ink)]' : 'border-transparent shadow-(--a-card-shadow)',
              ocupado && !on && 'opacity-55',
              p.recommended && 'mt-3',
            )}
          >
            {p.recommended ? <Sello className="left-[50px]" /> : null}
            <i aria-hidden className={cn('grid size-[22px] shrink-0 place-items-center rounded-full border', on ? 'border-ink after:size-3 after:rounded-full after:bg-ink' : 'border-ink/55')} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-heading text-(length:--a-l-h3) leading-6 font-normal">{p.name}</b>
              <span className="text-sm text-(--a-txt2)">{p.detalle}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <b className="font-heading text-(length:--a-l-precio) leading-[1.1] font-normal tabular-nums">{p.price}</b>
              <span className="text-sm text-(--a-txt2)">{p.por}</span>
            </span>
            {/* `.gn-b-cel .gn-b-o>.gn-b-no`: su propio renglón, bajo el nombre (34 = el radio y su separación). */}
            {no ? <NoAlcanza texto={noAlcanzaTexto} className="basis-full pl-[34px]" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Comprar tocando la tarjeta (Paquetes con «Cobrar en línea» encendido, N4; `gncpaq` de la pieza c, `c-mas.css`). `seVende`:
 * los que se venden en línea; `cargando`: el que tocó, con el aro en lugar de su flecha; `enEstudio`: lo que dice la clase
 * muestra, que no se toca; `falla`: el aviso bajo la tarjeta que tocó.
 */
export type CompraLista = { seVende: (typeId: string) => boolean; onComprar: (typeId: string) => void; cargando: string | null; enEstudio: string; falla?: { typeId: string; id: string; aviso: ReactNode } };

const TARJETA = 'relative flex w-full items-center gap-3 rounded-[24px] p-4 text-left';
const BLANCA = 'bg-(--a-card) shadow-(--a-card-shadow)';

function ListaParaComprar({ plans, compra }: { plans: Plan[]; compra: CompraLista }) {
  const { seVende, onComprar, cargando, enEstudio, falla } = compra;
  return (
    <ul className="flex flex-col gap-2.5">
      {plans.map((p) => {
        const dentro = (
          <>
            {p.recommended ? <Sello className="left-4" /> : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-heading text-(length:--a-l-h3) leading-6 font-normal">{p.name}</b>
              <span className="text-sm text-(--a-txt2)">{p.trial ? enEstudio : p.detalle}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <b className="font-heading text-(length:--a-l-precio) leading-[1.1] font-normal tabular-nums">{p.price}</b>
              <span className="text-sm text-(--a-txt2)">{p.por}</span>
            </span>
          </>
        );
        const ocupada = cargando === p.id;
        const suFalla = falla?.typeId === p.id ? falla : null;
        return (
          <li key={p.id} className={cn(p.recommended && 'mt-3')}>
            {p.trial ? (
              // `.gn-c-est`: sin tarjeta blanca, solo línea fina; el hueco (18) deja su precio en línea con los demás.
              <div data-muestra className={cn(TARJETA, 'border border-ink/12 px-[15px]')}>
                {dentro}
                <span aria-hidden className="w-[18px] shrink-0" />
              </div>
            ) : seVende(p.id) ? (
              <button
                type="button"
                data-paquete={p.id}
                aria-busy={ocupada || undefined}
                aria-describedby={suFalla?.id}
                onClick={() => onComprar(p.id)}
                className={cn(
                  TARJETA,
                  BLANCA,
                  // `.gn-c-toca`: al tocar se hunde y pierde la sombra, 150 ms; con menos movimiento, sin hundirse.
                  'group outline-none transition-[scale,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                  ocupada ? 'cursor-progress' : 'cursor-pointer active:scale-[.98] active:shadow-none motion-reduce:active:scale-100',
                )}
              >
                {dentro}
                {ocupada ? (
                  // `.gn-c-aro`: 18, trazo 1.6, gris de texto; una vuelta en 0.8 s (2.4 con menos movimiento).
                  <Spinner className="size-[18px] border-[1.6px] border-current border-r-transparent text-(--a-txt2) [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" />
                ) : (
                  <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2) group-active:text-ink" strokeWidth={1.6} />
                )}
              </button>
            ) : (
              <div className={cn(TARJETA, BLANCA)}>{dentro}</div>
            )}
            {suFalla?.aviso}
          </li>
        );
      })}
    </ul>
  );
}

/** Celular: un renglón por paquete, en tarjeta. Con `eleccion`, las tarjetas son opciones (Elige tu paquete); con `compra`, se tocan para comprar (Paquetes); con `senal`, la del que tocó en el sitio web va señalada y con «Pedirlo por WhatsApp» (Paquetes con el cobro apagado). */
export function PlanesLista({ plans, eleccion, compra, senal }: { plans: Plan[]; eleccion?: EleccionLista; compra?: CompraLista; senal?: { typeId: string; href: string } }) {
  if (plans.length === 0) return <SinPaquetes />;
  if (eleccion) return <ListaParaElegir plans={plans} eleccion={eleccion} />;
  if (compra) return <ListaParaComprar plans={plans} compra={compra} />;
  return (
    <ul className="flex flex-col gap-2.5">
      {plans.map((p) => {
        const dentro = (
          <>
            {p.recommended ? <Sello className="left-4" /> : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-heading text-(length:--a-l-h3) leading-6 font-normal">{p.name}</b>
              <span className="text-sm text-(--a-txt2)">{p.detalle}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <b className="font-heading text-(length:--a-l-precio) leading-[1.1] font-normal tabular-nums">{p.price}</b>
              <span className="text-sm text-(--a-txt2)">{p.por}</span>
            </span>
          </>
        );
        if (senal?.typeId === p.id)
          return (
            <TarjetaSenalada key={p.id} className={cn(p.recommended && 'mt-3')}>
              {dentro}
              {/* `.gu-wa-r`: su propio renglón, bajo el nombre; los márgenes le quitan el aire de más a la liga de 44. */}
              <span className="mt-1 -mb-2.5 flex basis-full">
                <PedirWhatsApp href={senal.href} nombre={p.name} />
              </span>
            </TarjetaSenalada>
          );
        return (
          <li key={p.id} className={cn('relative flex items-center gap-3 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)', p.recommended && 'mt-3')}>
            {dentro}
          </li>
        );
      })}
    </ul>
  );
}

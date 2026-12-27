'use client';

import { forwardRef, useEffect, useId, useImperativeHandle, useState, type ForwardedRef } from 'react';
import { pagoDePruebaAccion } from '@/app/alumna/_acciones/compra-prueba';
import { ETIQUETAS } from '@/app/dev/pasarela/[ref]/botones';
import type { MotivoRechazo } from '@/db/schema';
import type { ActionResult } from '@/lib/action-result';
import { PAGO } from '@/lib/alumna/compra-textos';
import type { AccionDePrueba } from '@/lib/compra/pago-de-prueba';
import { cn } from '@/lib/utils';
import { crearPiezaConekta, ID_PIEZA, type DatosConekta, type EstadoPieza } from './conekta-componente';

/*
 * El lugar de la pieza de cobro dentro de Pago (T3 paso 5), con el tamaño que midió el dibujo para la de Conekta
 * (`.go-ck` de `mas-3e-o.css`): a todo el ancho de la columna y hasta 550 (342 × 342 a 390, 312 × 342 a 360, 512 × 374 a
 * 768, 496 × 374 a 1024, 550 × 374 desde 1280); su blanco, esquinas de 6, sombra, y 16 de margen en celular y 24 en
 * tableta y computadora. Dos piezas, y nuestro botón «Pagar» les manda el pago (`enviar`):
 * - `PiezaConekta`, la real, solo con los datos que da el conductor de Conekta. Lo que se sabe y no se sabe de ella está en
 *   `conekta-componente.ts`.
 * - `PiezaPrueba`, la del simulado, fuera de producción (respuesta 2 del usuario): elige qué hace el pago. Herramienta de
 *   pruebas, como /dev/pasarela: HTML simple. Sin ella y sin Conekta, el lugar vacío.
 */

/**
 * Cómo le fue a la pieza al mandar el pago. Es dinero, así que manda la duda (spec 3b §17, caso 3):
 * - `fallo`: **solo** con la certeza de que el pago no salió (la pieza lo sabe: no llegó a mandar nada, o se lo dijeron).
 * - `enviado`: salió.
 * - `sin_red`: no llegó respuesta. Pudo salir y perderse la respuesta: se trata como `enviado`.
 * Todo lo que no sea seguro (se acabó el tiempo, un error que no dice si cobró, una promesa que se rechaza) es `sin_red` o
 * `enviado`, nunca `fallo`. Ninguno dice que se cobró: eso lo dice el servidor.
 */
export type EnvioPieza = 'enviado' | 'sin_red' | 'fallo';
export type PiezaCobroRef = {
  enviar(): Promise<EnvioPieza>;
  /** La de Conekta: si ya se puede pagar. La de prueba no lo dice: siempre se puede. */
  lista?: boolean;
  /** La de Conekta: no se pudo abrir y es seguro que de aquí no salió ningún pago (`EstadoPieza.fallo`). */
  fallo?: boolean;
};

/**
 * Lo que contestó `pagoDePruebaAccion`: sin respuesta (null), `sin_red`; `ok: false` es un error que no dice si se movió, así que
 * va como `enviado`; solo `false`, seguro que no movió nada, es `fallo`.
 */
export function envioDe(r: ActionResult<boolean> | null): EnvioPieza {
  if (r === null) return 'sin_red';
  return r.ok && !r.data ? 'fallo' : 'enviado';
}

export const PIEZA = 'block w-full max-w-[550px] h-[342px] rounded-[6px] bg-[#FDFEFF] p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,.1),0_2px_4px_-1px_rgba(0,0,0,.06)] min-[600px]:h-[374px] min-[600px]:p-6';

type PropsPrueba = {
  saleId: string;
  /** La pieza de prueba del simulado (solo fuera de producción). Sin ella, el lugar vacío. */
  prueba: boolean;
  motivos: readonly MotivoRechazo[];
  /** Mientras paga: su contenido baja a 45 % y no se toca. */
  quieta: boolean;
};

type Props = PropsPrueba & {
  /** Los datos de la pieza real, o null si el cobro no es de Conekta. */
  conekta: DatosConekta | null;
  /** La pieza real avisó de un pago que no salió de nuestro botón. */
  alPagarSola: () => void;
  /** La pieza real no se pudo abrir y Pago lo dice: no se ve ni ocupa lugar, pero sigue montada por si carga tarde. */
  escondida?: boolean;
};

export const PiezaCobro = forwardRef<PiezaCobroRef, Props>(function PiezaCobro({ conekta, alPagarSola, escondida, ...prueba }, ref) {
  // Con `key`: otro checkout es otra pieza, con su contenedor nuevo.
  if (conekta) return <PiezaConekta key={conekta.checkoutRequestId} datos={conekta} quieta={prueba.quieta} escondida={escondida} alPagarSola={alPagarSola} mango={ref} />;
  return <PiezaPrueba {...prueba} mango={ref} />;
});

/** Una barra del esqueleto: late de .55 a 1 en 1.2 s, ida y vuelta (`go-late`); con menos movimiento, quieta. */
const Barra = ({ className }: { className: string }) => <i data-barra className={cn('block rounded-[4px] bg-[rgba(44,44,44,.08)] motion-safe:animate-[a-pago-late_1.2s_ease-in-out_infinite_alternate]', className)} />;
const Campo = () => (
  <span className="flex min-w-0 flex-col gap-2">
    <Barra className="my-[3px] h-[14px] w-[118px]" />
    <Barra className="h-10" />
  </span>
);

/** «La pieza cargando» (`.go-ck-esq` de `mas-3e-o.css`): barras en el lugar de su cabecera, sus etiquetas y sus cuatro campos. */
function EsqueletoPieza() {
  return (
    <div aria-hidden className="col-start-1 row-start-1 h-[342px] rounded-[6px] bg-white/60 p-4 min-[600px]:h-[374px] min-[600px]:p-6">
      <div className="flex h-5 items-center">
        <Barra className="h-[14px] w-[132px]" />
      </div>
      {/* El lugar de su logo (22, con 8 arriba) queda vacío, como en el dibujo; luego 24 a los campos. */}
      <div className="mt-[54px] flex flex-col gap-4 min-[600px]:gap-6">
        <Campo />
        <Campo />
        <div className="grid grid-cols-[121fr_173fr] gap-8 min-[600px]:grid-cols-2 min-[600px]:gap-5">
          <Campo />
          <Campo />
        </div>
      </div>
    </div>
  );
}

/**
 * La pieza real. Su tarjeta (blanco, esquinas, sombra y márgenes) la pinta Conekta, así que el lugar no lleva los nuestros ni alto:
 * con `autoResize` mide lo que su contenido. Mientras paga se atenúa, pero se puede tocar: el banco podría pedir su código ahí
 * dentro. Dónde lo pide no está escrito (docs/3ds2-component, 2026-08-05, solo dice que no se mande `return_url`).
 */
export function PiezaConekta({ datos, quieta, escondida = false, alPagarSola, mango }: { datos: DatosConekta; quieta: boolean; escondida?: boolean; alPagarSola: () => void; mango: ForwardedRef<PiezaCobroRef> }) {
  const [{ visible, lista, fallo }, setEstado] = useState<EstadoPieza>({ visible: false, lista: false, fallo: false });
  const [pieza] = useState(() => crearPiezaConekta({ datos, alCambiar: setEstado, alPagarSola }));
  useEffect(() => pieza.montar(), [pieza]);
  useImperativeHandle(mango, () => ({ lista, fallo, enviar: pieza.enviar }), [lista, fallo, pieza]);
  return (
    <section aria-label={visible ? PAGO.piezaAria : PAGO.piezaCargandoAria} aria-busy={!visible || undefined} data-pieza-cobro className={cn('grid w-full max-w-[550px]', escondida && 'invisible absolute inset-x-0 h-0 overflow-hidden')}>
      {visible || escondida ? null : <EsqueletoPieza />}
      {/* Lo de dentro lo pone Conekta: React no le pinta hijos. Escondido, no `display: none`, para que mida su ancho. */}
      <div id={ID_PIEZA} className={cn('col-start-1 row-start-1 min-w-0', !visible && 'invisible', quieta && 'opacity-45')} />
    </section>
  );
}

function PiezaPrueba({ saleId, prueba, motivos, quieta, mango }: PropsPrueba & { mango: ForwardedRef<PiezaCobroRef> }) {
  const [accion, setAccion] = useState<AccionDePrueba>('pagar');
  const [motivo, setMotivo] = useState<MotivoRechazo>(motivos[0] ?? 'fondos');
  const nombre = useId();

  useImperativeHandle(
    mango,
    () => ({
      async enviar() {
        if (!prueba) return 'fallo';
        return envioDe(await pagoDePruebaAccion(saleId, accion === 'rechazar_intento' ? { accion, motivo } : { accion }).catch(() => null));
      },
    }),
    [prueba, saleId, accion, motivo],
  );

  return (
    // Mientras paga se atenúa solo el contenido de la pieza, sin transición (`.go-ck-q .go-ck-c{opacity:.45}`, M8).
    <section aria-label={PAGO.piezaAria} data-pieza-cobro className={cn(PIEZA, quieta && 'pointer-events-none')}>
      {prueba ? (
        <fieldset className={cn('flex h-full flex-col gap-3 font-sans text-sm leading-5 text-ink', quieta && 'opacity-45')} disabled={quieta}>
          <legend className="mb-2 text-xs font-semibold tracking-[.08em] uppercase">Pago de prueba</legend>
          {(['pagar', 'rechazar_intento', 'vencer'] as const).map((a) => (
            <label key={a} className="flex items-center gap-2">
              <input type="radio" name={nombre} value={a} checked={accion === a} onChange={() => setAccion(a)} />
              <span>{ETIQUETAS[a]}</span>
            </label>
          ))}
          {accion === 'rechazar_intento' ? (
            <label className="flex items-center gap-2">
              <span>Motivo</span>
              <select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoRechazo)} className="rounded-[4px] border border-[#D8D8E8] bg-white px-2 py-1">
                {motivos.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </fieldset>
      ) : null}
    </section>
  );
}

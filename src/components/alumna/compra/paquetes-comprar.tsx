'use client';

import { MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { empezarCompraAccion } from '@/app/alumna/_acciones/compra';
import { AButton } from '@/components/alumna/button';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import type { ActionResult } from '@/lib/action-result';
import { PAQUETES_Y_HORARIO as T } from '@/lib/alumna/compra-textos';
import type { Plan } from '@/lib/alumna/precios';
import type { CompraEmpezada, PedidoCompra } from '@/lib/compra/empezar';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { CONTORNO_CARBON } from './contorno';
import type { Falla } from './elige-paquete';
import { pedidoDe } from './elige-reglas';
import { EscribirEstudio, escribirPor } from './escribir-estudio';
import { FallaBoton } from './falla-boton';
import { irACompra, queHacer, sinRedEsNull } from './ir-a-compra';
import { useTopeDeAccion, type ConTope } from './tope-accion';
import { useRecargarAlVolver } from './use-recargar-al-volver';
import { siguienteVentaId, type VentaId } from './use-venta-id';

/*
 * Comprar desde Paquetes con «Cobrar en línea» encendido (N4 de la compra, T8; `gncpaq` de la pieza c): en celular se toca la
 * tarjeta; en computadora, «Comprar» del paquete marcado. Las dos empiezan la compra sin clase y van a Pago con carga
 * completa. La clase muestra se paga en el estudio. Con el cobro apagado la página pinta las piezas de siempre, sin esto.
 */

type Cambio = { cargando: string | null; falla: Falla | null };

type Efectos = {
  pedir: (p: PedidoCompra) => Promise<ActionResult<CompraEmpezada>>;
  conTope: ConTope;
  irACompra: (saleId: string) => void;
  push: (href: string) => void;
  refresh: () => void;
  poner: (c: Cambio) => void;
};

/** Lo que hace el toque: una sola compra aunque toque dos veces (`candado` y el mismo `ventaId`, R5). */
export async function comprarDesdePaquetes(a: { o: OpcionCompra; ventaId: () => string; candado: { current: boolean } }, e: Efectos): Promise<void> {
  if (a.candado.current) return;
  a.candado.current = true;
  e.poner({ cargando: a.o.typeId, falla: null });
  const r = await e.conTope(sinRedEsNull(e.pedir(pedidoDe(a.ventaId(), a.o, null))));
  // No contestó y la página entera ya viene: sigue ocupado.
  if (r === 'recarga') return;
  const q = queHacer(r);
  if ('ir' in q) return e.irACompra(q.ir);
  // Cambió el precio: Elige tu paquete lo enseña con ese paquete marcado, antes de cobrar (menores del plan).
  if ('precioNuevo' in q) return e.push(`/comprar?paquete=${encodeURIComponent(q.precioNuevo.typeId)}`);
  a.candado.current = false;
  const falla: Falla | null = !('error' in q) ? null : q.error === 'generico' ? { tipo: 'otro', mensaje: q.mensaje } : q.error === 'red' ? { tipo: 'red' } : { tipo: 'muchos' };
  e.poner({ cargando: null, falla });
  if (!falla) e.refresh();
}

/** `escribirUrl`: «Escribir al estudio» tras muchos intentos (`escribirDePago`). */
type PaquetesComprarProps = { plans: Plan[]; opciones: OpcionCompra[]; escribirUrl: string | null };

function useComprar(opciones: OpcionCompra[]) {
  const router = useRouter();
  const [estado, setEstado] = useState<Cambio & { ultimo: string | null }>({ cargando: null, falla: null, ultimo: null });
  const candado = useRef(false);
  const venta = useRef<VentaId | null>(null);
  const conTope = useTopeDeAccion();
  useRecargarAlVolver();
  const opcion = (typeId: string) => opciones.find((o) => o.typeId === typeId);
  const comprar = (typeId: string) => {
    const o = opcion(typeId);
    if (!o) return;
    const ventaId = () => {
      venta.current = siguienteVentaId(venta.current, { typeId });
      return venta.current.id;
    };
    void comprarDesdePaquetes(
      { o, ventaId, candado },
      { pedir: empezarCompraAccion, conTope, irACompra, push: (h) => router.push(h), refresh: () => router.refresh(), poner: (c) => setEstado({ ...c, ultimo: typeId }) },
    );
  };
  return { ...estado, comprar, seVende: (typeId: string) => !!opcion(typeId) };
}

/** Celular y tableta. El error, bajo la tarjeta que tocó; tras muchos intentos, con «Escribir al estudio» debajo. */
export function PaquetesComprarCel({ plans, opciones, escribirUrl }: PaquetesComprarProps) {
  const c = useComprar(opciones);
  const fallaId = useId();
  const escribir = escribirPor(c.falla, escribirUrl);
  return (
    <PlanesLista
      plans={plans}
      compra={{
        seVende: c.seVende,
        onComprar: c.comprar,
        cargando: c.cargando,
        enEstudio: T.enEstudio,
        falla:
          c.falla && c.ultimo
            ? {
                typeId: c.ultimo,
                id: fallaId,
                aviso: (
                  <>
                    <FallaBoton falla={c.falla} id={fallaId} />
                    {escribir ? <EscribirEstudio href={escribir} /> : null}
                  </>
                ),
              }
            : undefined,
      }}
    />
  );
}

/** Computadora: «Comprar» de contorno bajo el precio (`btn('sec xs w')`). El error, bajo el botón del paquete que tocó. */
export function PaquetesComprarPc({ plans, opciones, escribirUrl }: PaquetesComprarProps) {
  const c = useComprar(opciones);
  const fallaId = useId();
  return (
    <PaquetesElige
      plans={plans}
      // La muestra solo viene en la lista de quien nunca ha venido (`loadPlans`): abre marcada (R33, `n-c-paq-1280-nueva`).
      abre={plans.find((p) => p.trial)?.id}
      comprar={(p) => {
        if (p.trial)
          return (
            <span className="flex min-h-11 items-center justify-end gap-1.5 text-sm text-(--a-txt2)">
              <MapPin aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
              {T.enEstudio}
            </span>
          );
        if (!c.seVende(p.id)) return null;
        const falla = c.ultimo === p.id ? c.falla : null;
        const escribir = escribirPor(falla, escribirUrl);
        return (
          <>
            {escribir ? (
              <EscribirEstudio href={escribir} contorno aria-describedby={fallaId} className={CONTORNO_CARBON} />
            ) : (
              <AButton variant="outline" size="sm" block loading={c.cargando === p.id} onClick={() => c.comprar(p.id)} failed={!!falla} aria-describedby={falla ? fallaId : undefined} className={CONTORNO_CARBON}>
                {T.comprar}
              </AButton>
            )}
            {falla ? <FallaBoton falla={falla} id={fallaId} /> : null}
          </>
        );
      }}
    />
  );
}

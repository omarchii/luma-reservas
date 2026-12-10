import { Suspense } from 'react';
import { db } from '@/db';
import { leerSaludo, type SaludoBase } from '@/lib/equipo/inicio/saludo';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { cn } from '@/lib/utils';
import { ErrorDelDia } from './error-del-dia';
import { FormaSeccion } from './formas';
import { piezasDe } from './piezas';
import { Saludo } from './saludo';
import { SeccionCelebrar, SeccionClases, SeccionHacerAlgo, SeccionNumeros, SeccionSeguimiento, SeccionSemana, SeccionTeEsperan, SeccionUltimo, type PropsSeccion } from './secciones';

/**
 * El saludo y las piezas del Inicio. Cada una pide su dato por su lado, carga y falla sola; si falla lo del día (el
 * saludo), sale el error de página.
 *
 * Dos columnas (la derecha de 372, `.d-2c`, libre-d.css:59) en computadora y solo si caben: se mira el ancho del contenido
 * y no el de la ventana, porque a 1024 con la letra grande la izquierda se quedaría sin lugar. Sin ellas las columnas se
 * deshacen (`display: contents`) y cada pieza toma su lugar con `order`, el del celular. El lector de pantalla y el
 * tabulador siguen el orden del DOM: cada pieza es una sección con su título, así que el sentido no cambia.
 */
export async function Dia({ yo, now }: { yo: SaludoBase; now: Date }) {
  const r = await runEquipoRead(async (e) => ({ saludo: await leerSaludo(db, e, now), permisos: [...e.permissions] }));
  if (!r.ok) return <ErrorDelDia yo={yo} />;
  const { saludo, permisos } = r.data;
  const sale = piezasDe(saludo.quien, new Set(permisos));
  const p: PropsSeccion = { now, quien: saludo.quien, permisos };
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 lg:gap-6">
        <Saludo saludo={saludo} />
        <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start">
          <Columna>
            <Pieza i={1} orden="order-1"><SeccionTeEsperan {...p} /></Pieza>
            {sale.celebrar && <Pieza i={3} orden="order-3"><SeccionCelebrar {...p} /></Pieza>}
            {sale.clases && <Pieza i={4} orden="order-4"><SeccionClases {...p} /></Pieza>}
          </Columna>
          <Columna>
            <Pieza i={2} orden="order-2"><SeccionHacerAlgo {...p} /></Pieza>
            {sale.seguimiento && <Pieza i={4} orden="order-5"><SeccionSeguimiento {...p} /></Pieza>}
            {sale.numeros && <Pieza i={4} orden="order-6"><SeccionNumeros {...p} /></Pieza>}
            {sale.semana && <Pieza i={4} orden="order-7"><SeccionSemana {...p} /></Pieza>}
            {sale.ultimo && <Pieza i={4} orden="order-8" className="max-lg:hidden"><SeccionUltimo {...p} /></Pieza>}
          </Columna>
        </div>
      </div>
    </div>
  );
}

function Columna({ children }: { children: React.ReactNode }) {
  return <div className="contents lg:@min-[43rem]:flex lg:@min-[43rem]:min-w-0 lg:@min-[43rem]:flex-col lg:@min-[43rem]:gap-6">{children}</div>;
}

/** El lugar de una pieza: entra suave (`.rise`, `i` es su turno), trae su propia forma de cargando y, si no tiene nada que enseñar, no deja hueco. */
function Pieza({ i, orden, className, children }: { i: number; orden: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rise min-w-0 empty:hidden lg:@min-[43rem]:order-none', orden, className)} style={{ '--i': i } as React.CSSProperties}>
      <Suspense fallback={<FormaSeccion />}>{children}</Suspense>
    </div>
  );
}

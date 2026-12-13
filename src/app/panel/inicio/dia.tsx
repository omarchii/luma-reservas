import { Suspense } from 'react';
import { db } from '@/db';
import { leerSaludo, type SaludoBase } from '@/lib/equipo/inicio/saludo';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { cn } from '@/lib/utils';
import { ErrorDelDia } from './error-del-dia';
import { FormaSeccion } from './formas';
import { piezasDe } from './piezas';
import { SaludoDelDia } from './saludo';
import { SeccionCelebrar, SeccionClases, SeccionHacerAlgo, SeccionNumeros, SeccionSeguimiento, SeccionSemana, SeccionTeEsperan, SeccionUltimo, type PropsSeccion } from './secciones';

/**
 * El saludo y las piezas del Inicio. Cada una pide su dato por su lado, carga y falla sola; si falla lo del día (el
 * saludo), sale el error de página.
 *
 * El orden del DOM es el del celular y la tableta (ELECCIONES-P9, vuelta 5), para que el tabulador y el lector de pantalla
 * sigan lo que se ve: «Hacer algo», «Te esperan», lo demás de la izquierda y lo demás de la derecha. Sin `order` ni renglones
 * al revés: es la única forma de acomodarlas, y en computadora la dan los flotantes.
 *
 * Dos columnas (la derecha de 372, `.d-2c`, libre-d.css:59) en computadora y solo si caben: se mira el ancho del contenido
 * y no el de la ventana, porque a 1024 con la letra grande la izquierda se quedaría sin lugar. Se arman con flotantes y no
 * con una rejilla, que amarraría las alturas de una columna con las de la otra. El último grupo NO flota: un flotante no
 * puede empezar más arriba que otro anterior, y quedaría un hueco bajo «Hacer algo» si «Te esperan» es más alta.
 * Cada pieza trae su aire abajo (así, la que no sale no deja hueco) y la caja quita el de la última.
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
        <SaludoDelDia saludo={saludo} leido={now.getTime()} />
        <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:-mb-6 lg:@min-[43rem]:flow-root">
          {/* «Hacer algo» flota a la derecha y «Te esperan» a la izquierda: las dos empiezan arriba, cada una en su columna. */}
          <Pieza i={1} className="lg:@min-[43rem]:float-right lg:@min-[43rem]:w-[23.25rem]"><SeccionHacerAlgo {...p} /></Pieza>
          <Pieza i={2} className={IZQUIERDA}><SeccionTeEsperan {...p} /></Pieza>
          <div className={cn('contents lg:@min-[43rem]:block', IZQUIERDA)}>
            {sale.celebrar && <Pieza i={3}><SeccionCelebrar {...p} /></Pieza>}
            {sale.clases && <Pieza i={4}><SeccionClases {...p} /></Pieza>}
          </div>
          <div className="contents lg:@min-[43rem]:clear-right lg:@min-[43rem]:ml-[calc(100%-23.25rem)] lg:@min-[43rem]:flow-root">
            {sale.seguimiento && <Pieza i={4}><SeccionSeguimiento {...p} /></Pieza>}
            {sale.numeros && <Pieza i={4}><SeccionNumeros {...p} /></Pieza>}
            {sale.semana && <Pieza i={4}><SeccionSemana {...p} /></Pieza>}
            {sale.ultimo && <Pieza i={4} className="max-lg:hidden"><SeccionUltimo {...p} /></Pieza>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** La columna izquierda: lo que deja la derecha (23.25rem) y el aire entre las dos (1.5rem). */
const IZQUIERDA = 'lg:@min-[43rem]:float-left lg:@min-[43rem]:clear-left lg:@min-[43rem]:w-[calc(100%-24.75rem)]';

/** El lugar de una pieza: entra suave (`.rise`, `i` es su turno), trae su propia forma de cargando y, si no tiene nada que enseñar, no deja hueco. */
function Pieza({ i, className, children }: { i: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rise min-w-0 empty:hidden lg:@min-[43rem]:mb-6', className)} style={{ '--i': i } as React.CSSProperties}>
      <Suspense fallback={<FormaSeccion />}>{children}</Suspense>
    </div>
  );
}

'use client';

import { CalendarDays, CircleX, Pencil, RefreshCw, Repeat, Ticket, Undo2, UserRound } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Forma } from '@/components/panel/forma';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { Ficha } from '@/lib/equipo/ficha';
import type { RenglonHistorial } from '@/lib/equipo/historial';
import { HISTORIAL_A_LA_VISTA, ICONO_DE_RENGLON, huellaDeFicha, type IconoDeRenglon } from '@/lib/panel/alumnas/secciones';
import type { EstadoLectura } from '@/lib/panel/lectura';
import { historialAlumnaAction } from './actions';

/*
 * «Lo que ha pasado» (spec 7; `movs` y `secMovs`, p2-linea.js:158-163): las últimas 60 cosas de sus clases, la más
 * nueva arriba: un título corto, el número con signo a la derecha (`b2-dl`) y abajo quién o cómo, y cuándo. Todo llega
 * armado del servidor (`historialAlumna`); aquí solo se pinta. La vista la monta al abrir la sección: aquí se lee.
 */

const ICONO: Record<IconoDeRenglon, ReactNode> = {
  paquete: <Ticket />,
  devolver: <RefreshCw />,
  ajuste: <Pencil />,
  deshecho: <Undo2 />,
  alta: <UserRound />,
  cambio: <Repeat />,
  cancelada: <CircleX />,
  clase: <CalendarDays />,
};

export function FichaHistorial({ ficha }: { ficha: Ficha }) {
  const [intento, setIntento] = useState(0);
  const id = ficha.alumna.id;
  // Otra clave con cada intento y cada vez que cambia algo de la ficha que sale aquí (vender, devolver, ajustar…).
  const lectura = useLectura(`${id}|${intento}|${huellaDeFicha(ficha)}`, () => historialAlumnaAction(id));
  return <ListaHistorial lectura={lectura ?? { tipo: 'cargando' }} alReintentar={() => setIntento((n) => n + 1)} />;
}

/** Lo de adentro según la lectura (se prueba sin navegador). */
export function ListaHistorial({ lectura, alReintentar }: { lectura: EstadoLectura<RenglonHistorial[]>; alReintentar: () => void }) {
  const [todos, setTodos] = useState(false);
  if (lectura.tipo === 'cargando') return <Forma renglones={3} alto={46} className="py-2" />;
  if (lectura.tipo === 'error') {
    return (
      <div className="flex flex-col items-center gap-2 py-2">
        <p role="alert" className="mece text-center text-[0.875rem] leading-[1.35] font-medium text-em">
          {lectura.mensaje}
        </p>
        <Button variant="link" onClick={alReintentar}>
          Intentar de nuevo
        </Button>
      </div>
    );
  }
  const rs = lectura.datos;
  // b2-nd (p2-linea.css:163). El dibujo no trae vacío: propuesta, la confirma la comprobación visual.
  if (rs.length === 0) return <p className="py-2.5 text-[0.9375rem] text-muted-ink">Todavía no hay movimientos.</p>;
  const ver = todos ? rs : rs.slice(0, HISTORIAL_A_LA_VISTA);
  return (
    <div className="flex flex-col">
      <ol className="flex flex-col divide-y divide-line">
        {ver.map((r, i) => (
          // b2-cl (p2-linea.css:146-150): 62 de alto, 12 entre piezas; entra al llegar (.rise, D-47).
          <li key={r.id} className="rise flex min-h-[3.875rem] items-center gap-3 py-2" style={{ '--i': Math.min(i, 4) } as CSSProperties}>
            {/* d-ci (libre-d.css:20-21): círculo de 40 sobre marfil con línea fina, ícono de 20. */}
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&>svg]:size-5 [&>svg]:stroke-[1.8]">
              {ICONO[ICONO_DE_RENGLON[r.tipo]]}
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
              <b className="text-[0.9375rem] font-medium [overflow-wrap:anywhere]">{r.titulo}</b>
              <span className="text-[0.8125rem] text-muted-ink">{[r.detalle, r.cuando].filter(Boolean).join(' · ')}</span>
            </span>
            {/* b2-dl (p2-linea.css:152): Young Serif de 20, a la derecha, 30 de ancho por lo menos. */}
            {r.numero ? <b className="min-w-[1.875rem] shrink-0 text-right font-heading text-[1.25rem] leading-none font-normal">{r.numero}</b> : null}
          </li>
        ))}
      </ol>
      {rs.length > ver.length ? (
        // b2-mas (p2-linea.css:162): liga a la izquierda, 6 menos abajo.
        <Button variant="link" className="-mb-1.5 self-start" onClick={() => setTodos(true)}>
          Ver los {rs.length}
        </Button>
      ) : null}
    </div>
  );
}

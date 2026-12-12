'use client';

import { CalendarDays, CircleX, Pencil, RefreshCw, Repeat, Ticket, TriangleAlert, Undo2, UserRound } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { Ficha } from '@/lib/equipo/ficha';
import type { RenglonHistorial } from '@/lib/equipo/historial';
import { HISTORIAL_A_LA_VISTA, ICONO_DE_RENGLON, huellaDeFicha, type IconoDeRenglon } from '@/lib/panel/alumnas/secciones';
import type { EstadoLectura } from '@/lib/panel/lectura';
import { cn } from '@/lib/utils';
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

/** Un hueso (`.hu`, linea.css:32 de lo apartado): `--hueso`, radio 8, baja a .55 y regresa en 1,4 s; con movimiento reducido, quieto. */
function Hueso({ className, quieto }: { className: string; quieto: boolean }) {
  return (
    <motion.i
      aria-hidden
      data-hueso=""
      className={cn('block shrink-0 bg-hueso', className)}
      animate={quieto ? undefined : { opacity: [1, 0.55, 1] }}
      transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity }}
    />
  );
}

/**
 * Lo de adentro según la lectura (se prueba sin navegador). Cargando, error y vacío: el dibujo de lo apartado (grupo B,
 * `b-movs`, aprobado el 2026-12-12). «Sus clases» sigue a estos mismos estados (su vacío; cargar y fallar los trae la ficha).
 */
export function ListaHistorial({ lectura, alReintentar }: { lectura: EstadoLectura<RenglonHistorial[]>; alReintentar: () => void }) {
  const [todos, setTodos] = useState(false);
  const quieto = !!useReducedMotion();
  if (lectura.tipo === 'cargando') {
    // Huesos con la forma del renglón (punto 5): el círculo de 40, dos líneas (62 % de 14 y 40 % de 11, 8 entre ellas) y el
    // número (26 × 18), en tres renglones de 62 como los de la lista: al llegar no brinca.
    return (
      <div role="status" aria-busy="true" className="flex flex-col divide-y divide-line">
        <span className="sr-only">Cargando…</span>
        {[0, 1, 2].map((i) => (
          <div key={i} data-renglon-hueso="" className="flex min-h-[3.875rem] items-center gap-3 py-2">
            <Hueso quieto={quieto} className="size-10 rounded-full" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Hueso quieto={quieto} className="h-3.5 w-[62%] rounded-[0.5rem]" />
              <Hueso quieto={quieto} className="h-[0.6875rem] w-[40%] rounded-[0.5rem]" />
            </span>
            <Hueso quieto={quieto} className="h-[1.125rem] w-[1.625rem] rounded-[0.5rem]" />
          </div>
        ))}
      </div>
    );
  }
  if (lectura.tipo === 'error') {
    // `.aviso` y `.err` (linea.css:95-96, 124-125 de lo apartado): ícono y letra en tierra, a la izquierda, y la liga debajo.
    // El texto es el del dibujo (no el del servidor, que no se enseña): falle como falle, es no poder leer.
    return (
      <div className="flex flex-col items-start pt-0.5 pb-1">
        <p role="alert" className="mece text-[0.875rem] leading-[1.4] font-medium text-balance text-em">
          <TriangleAlert aria-hidden className="mr-1.5 inline-block size-[1.125rem] align-[-0.25rem]" strokeWidth={1.8} />
          No se pudo cargar. Revisa tu internet y vuelve a intentar.
        </p>
        <Button variant="link" onClick={alReintentar}>
          Intentar de nuevo
        </Button>
      </div>
    );
  }
  const rs = lectura.datos;
  // `.nd` (linea.css:94 de lo apartado): 6 arriba y 10 abajo; igual que la app (vacío sin elección).
  if (rs.length === 0) return <p className="pt-1.5 pb-2.5 text-[0.9375rem] text-muted-ink">Todavía no hay movimientos.</p>;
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

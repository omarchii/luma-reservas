'use client';

import { ArrowLeftRight, CalendarDays, ChevronDown, Clock, Info, Layers, Snowflake, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { ET } from '@/components/alumna/et';
import { ANotice } from '@/components/alumna/notice';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { FilaMov, GrupoMov, IconoMov } from '@/lib/alumna/movimientos';
import { cn } from '@/lib/utils';

const ICONO: Record<IconoMov, LucideIcon> = { paquete: Layers, reserva: CalendarDays, regreso: ArrowLeftRight, tarde: Clock, pausa: Snowflake, ajuste: SlidersHorizontal, cambio: ArrowLeftRight };
const MAX = 5;

function Fila({ f }: { f: FilaMov }) {
  const Icon = ICONO[f.icono];
  return (
    <li className="flex items-center gap-3 py-3 not-first:border-t not-first:border-(--a-hair)">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-medium">{f.titulo}</b>
        <span className="text-sm text-(--a-txt2)">{f.detalle}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
        {f.delta !== null ? (
          <b className={cn('font-heading text-xl leading-none font-normal', f.regreso && 'text-em')}>
            <span className="sr-only">{f.delta > 0 ? 'suma' : 'resta'} </span>
            {f.delta > 0 ? `+${f.delta}` : `−${-f.delta}`}
          </b>
        ) : null}
        <span className="text-sm text-(--a-txt2)">{f.cuando}</span>
      </span>
    </li>
  );
}

function Lista({ filas, id }: { filas: FilaMov[]; id?: string }) {
  const [todas, setTodas] = useState(false);
  const vistas = todas ? filas : filas.slice(0, MAX);
  return (
    <div id={id} className="flex flex-col gap-2.5">
      <ul className="flex flex-col rounded-[24px] bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)">
        {vistas.map((f) => (
          <Fila key={f.id} f={f} />
        ))}
      </ul>
      {filas.length > MAX && !todas ? (
        <ATextLink onClick={() => setTodas(true)} className="self-start text-sm">
          {`Ver los ${filas.length} movimientos`}
        </ATextLink>
      ) : null}
    </div>
  );
}

function Grupo({ g }: { g: GrupoMov }) {
  const [abierto, setAbierto] = useState(false);
  const lista = useId();
  if (g.anterior) {
    return (
      <section className="flex flex-col gap-2.5">
        <button type="button" aria-expanded={abierto} aria-controls={lista} onClick={() => setAbierto(!abierto)} className="flex w-full items-center justify-between gap-3 rounded-[24px] bg-(--a-card) px-4 py-3 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink">
          <span className="flex flex-col gap-0.5">
            <span className={ET}>Paquete anterior</span>
            <span className="text-sm text-(--a-txt2)">{g.anterior}</span>
          </span>
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-background">
            <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} strokeWidth={1.8} />
          </span>
        </button>
        <div id={lista} hidden={!abierto}>
          {abierto ? <Lista filas={g.filas} /> : null}
        </div>
      </section>
    );
  }
  return (
    <section aria-label={g.titulo} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className={ET}>{g.titulo}</p>
        {g.derecha ? <span className="text-sm text-(--a-txt2)">{g.derecha}</span> : null}
      </div>
      <Lista filas={g.filas} />
    </section>
  );
}

/**
 * «Ver movimientos» (F4): hoja que sube en celular, ventana de 560 px en computadora (`ASheet` ya hace las dos).
 * Se cierra de regreso a Paquetes. El 3 cambia «Recibiste» por «Compraste» y agrega el precio (lo escribe `movimientos.ts`).
 */
export function VerMovimientos({ resumen, grupos }: { resumen: string; grupos: GrupoMov[] }) {
  const router = useRouter();
  const cerrar = () => router.replace('/paquetes', { scroll: false });
  return (
    <ASheet open onClose={cerrar} size="lg" tall>
      <ASheetHeader compact step={<p className={ET}>Tu paquete</p>} title="Tus movimientos." lead={resumen} />
      {grupos.map((g) => (
        <Grupo key={g.id} g={g} />
      ))}
      <ANotice icon={Info}>Aquí sale cada clase que reservas o cancelas y cada paquete que recibes.</ANotice>
    </ASheet>
  );
}

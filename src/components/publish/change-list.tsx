'use client';

import { Image, MapPin, Users } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { areaDe, detalleDe, type Area } from '@/lib/publish/area';
import type { ChangeView } from '@/lib/publish/view-types';
import { CURVA_UI } from '@/lib/curva';

/** El ícono de cada parte de «Tu página» (dibujo CAM5: pin, users, img). */
const ICONO = { Estudio: MapPin, Equipo: Users, Galería: Image } satisfies Record<Area, typeof MapPin>;

/**
 * Un cambio, un renglón (dibujo `d-pe`, libre-d.css:93-100): el ícono de su parte en un círculo de 40 marfil con línea
 * fina (`d-ci`, libre-d.css:20-21), qué cambió (16) y, debajo, la parte, cuándo y quién (14). «Regresar» pregunta antes.
 */
function ChangeRow({ c, busy, canRevert, onAsk, index }: { c: ChangeView; busy: boolean; canRevert: boolean; onAsk: (c: ChangeView) => void; index: number }) {
  const Icono = ICONO[areaDe(c.target)];
  const quieta = useReducedMotion();
  return (
    // El renglón regresado se va (aparece al revés) y los de abajo suben a su lugar; con movimiento reducido, nada.
    <motion.li
      layout={quieta ? false : 'position'}
      exit={quieta ? undefined : { opacity: 0 }}
      transition={{ duration: 0.25, ease: CURVA_UI }}
      data-change-id={c.id}
      tabIndex={-1}
      style={{ '--i': Math.min(index, 4) } as React.CSSProperties}
      className="rise flex min-h-16 items-center gap-3.5 border-t border-line py-2.5 outline-none first:border-t-0 focus-visible:ring-2 focus-visible:ring-(--em)"
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5">
        <Icono />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
        {/* Un título largo se parte; nunca se sale del renglón. */}
        <b className="font-medium break-words">{c.summary}</b>
        <em className="text-[0.875rem] break-words text-muted-ink not-italic">{detalleDe(c)}</em>
      </span>
      {canRevert && c.canRevert && (
        <Button variant="link" className="shrink-0" disabled={busy} focusableWhenDisabled aria-label={`Regresar: ${c.summary}`} onClick={() => onAsk(c)}>
          Regresar
        </Button>
      )}
    </motion.li>
  );
}

/** Los cambios por publicar, uno por renglón; entran uno tras otro al llegar. */
export function ChangeList({
  changes,
  busy,
  onAsk,
  canRevert = true,
}: {
  changes: ChangeView[];
  busy: boolean;
  /** «Regresar» no regresa todavía: abre la pregunta. */
  onAsk: (c: ChangeView) => void;
  /** Mientras se publica, los cambios se ven pero ya no se regresan. */
  canRevert?: boolean;
}) {
  return (
    <ol aria-label="Cambios por publicar" className="mt-2.5 flex flex-col">
      <AnimatePresence initial={false}>
        {changes.map((c, i) => (
          <ChangeRow key={c.id} c={c} index={i} busy={busy} canRevert={canRevert} onAsk={onAsk} />
        ))}
      </AnimatePresence>
    </ol>
  );
}

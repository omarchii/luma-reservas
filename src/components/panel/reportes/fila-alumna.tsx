import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/kit/avatar';
import { LlamarYEscribir } from '@/components/panel/llamar-y-escribir';
import { nombreDePila } from '@/lib/alumna-borrada';
import { ligasDeTelefono } from '@/lib/panel/telefono';
import { cn } from '@/lib/utils';

export type FilaAlumnaProps = {
  nombre: string;
  /** Lo que se dice de ella, en un renglón. */
  detalle: string;
  /** A dónde lleva (su ficha). null: solo el nombre, sin liga ni flecha (no tiene permiso de verla). */
  href: string | null;
  /** Con teléfono, llamar y WhatsApp en lugar de la flecha; en computadora, también el número escrito. */
  telefono?: string | null;
  /** Su cuenta está desactivada: solo su nombre y «Cuenta desactivada». Lo demás no se pinta. */
  desactivada?: boolean;
};

/** Un renglón de alumna en las listas de Reportes (`fila`, rep-r.js). Va dentro de `ListaCorta`, que pone el `<li>`. */
export function FilaAlumna({ nombre, detalle, href, telefono, desactivada = false }: FilaAlumnaProps) {
  const ligas = href && !desactivada ? ligasDeTelefono(telefono ?? null) : null;
  const quien = (
    <>
      <Avatar name={nombre} className={cn('size-10 text-[1rem]', desactivada && 'opacity-55')} />
      <span className="flex min-w-0 flex-1 flex-col gap-px leading-[1.3]">
        <b className="text-[1rem] font-medium wrap-anywhere transition-colors duration-200 lg:group-hover/fila:text-em">{nombre}</b>
        <em className="text-[0.875rem] text-muted-ink not-italic">{desactivada ? 'Cuenta desactivada' : detalle}</em>
      </span>
    </>
  );
  const RENGLON = 'flex min-h-16 items-center gap-3 py-2.5';
  if (!href || desactivada) return <div className={RENGLON}>{quien}</div>;
  return (
    <div className={RENGLON}>
      <Link href={href} className="group/fila flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
        {quien}
        {ligas ? null : <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />}
      </Link>
      {ligas ? (
        <span className="flex shrink-0 items-center gap-2">
          <span className="mr-1 hidden text-[0.9375rem] whitespace-nowrap text-muted-ink tabular-nums lg:inline">{ligas.texto}</span>
          <LlamarYEscribir ligas={ligas} nombre={nombreDePila(nombre)} />
        </span>
      ) : null}
    </div>
  );
}

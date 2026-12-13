import { Bell, ChevronRight, Clock, Info, Ticket, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { aInlineLink } from '@/components/alumna/text-link';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { claseHref, type Linea, type Titulo } from '@/lib/alumna/espera-textos';
import type { CreditAccion } from '@/lib/alumna/clase';
import { fijaN } from '@/lib/alumna/fechas';
import type { ClassView, CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/*
 * Las piezas sin estado de la lista de espera (dibujo Ph2sLS… v4, `fuente\mas-2e.js` y `mas-2e.css`): las usan la clase
 * (tarea 10), la ventana «Se liberó tu lugar» (tarea 11) y Mis clases (tarea 12).
 */

const ICONOS: Record<Linea['icono'], LucideIcon> = { campana: Bell, reloj: Clock, gente: Users, boleto: Ticket };

/**
 * Un título del dibujo con su última palabra en `<em>` (lectura 29). En la línea cerrada `.t2 em` usa `--l-c-tit-ac`,
 * que vale carbón (#2c2c2c, «Tierra solo de acento»): la palabra va derecha y del color del título, no en tierra.
 */
export function TituloE({ t }: { t: Titulo }) {
  return (
    <>
      {t.antes} <em className="not-italic">{t.enfasis}</em>
    </>
  );
}

/** El ícono en círculo de arriba (`.np-i`); con la palomita de «Ya estás en la lista», en carbón (`.np-i.si`). */
export function IconoCirculo({ icon: Icon, oscuro = false }: { icon: LucideIcon; oscuro?: boolean }) {
  return (
    <span aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-full shadow-(--a-card-shadow)', oscuro ? 'bg-ink text-background' : 'bg-(--a-card) text-ink')}>
      <Icon className="size-6" strokeWidth={1.6} />
    </span>
  );
}

/** Una frase por renglón (`dosR`). Van en `<span>`: caben dentro del `<p>` de la hoja (`Dialog.Description`). */
export function Frases({ lineas }: { lineas: string[] }) {
  return (
    <>
      {lineas.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
    </>
  );
}

/** Los renglones con ícono, al centro como grupo (`.e2-d`); en computadora, en un recuadro blanco (`.e2-dt`). */
export function Lineas({ lineas, caja = false }: { lineas: Linea[]; caja?: boolean }) {
  const lista = (
    <ul className="mx-auto flex w-fit max-w-full flex-col gap-2 text-left">
      {lineas.map((l) => {
        const Icon = ICONOS[l.icono];
        return (
          <li key={`${l.antes}${l.fuerte}`} className="flex items-center gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
            <Icon aria-hidden className="size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
            <span>
              {l.antes}
              {l.fuerte ? <b className="font-medium text-ink">{l.fuerte}</b> : null}
              {l.despues}
            </span>
          </li>
        );
      })}
    </ul>
  );
  if (!caja) return lista;
  // `.tj.e2-dt`: la tarjeta de la línea (24 px de radio y su borde transparente) con 14 × 16 px de aire.
  return <div className="w-full rounded-[24px] border border-transparent bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow)">{lista}</div>;
}

/**
 * «Otras clases de hoy con lugar» (`.e2-o`), en renglones que se tocan y llevan a Elegir lugar (lecturas 10 y 27), con
 * el filtro de coach que traía (lectura 33).
 */
export function OtrasClases({ otras, coaches, hoy, coach, className }: { otras: ClassView[]; coaches: CoachView[]; hoy: boolean; coach: string | null; className?: string }) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const filas = otras.filter((c) => byId.has(c.coachId));
  if (filas.length === 0) return null;
  return (
    <div className={cn('flex w-full flex-col text-left', className)}>
      <p className={cn(ET, 'pb-2')}>{hoy ? 'Otras clases de hoy con lugar' : 'Otras clases de ese día con lugar'}</p>
      {filas.map((c) => {
        const coachView = byId.get(c.coachId)!;
        return (
          <Link
            key={c.id}
            href={claseHref(c.id, { coach })}
            aria-label={`Reservar ${timeLabel(c.time)} con ${coachView.short}`}
            className="flex min-h-[52px] w-full items-center gap-3 border-t border-(--a-hair) py-2 outline-none last:border-b focus-visible:ring-2 focus-visible:ring-ink"
          >
            <CoachAvatar coach={coachView} size="s" />
            <span className="mr-auto flex min-w-0 flex-col gap-px">
              <b className="font-medium">{timeLabel(c.time)}</b>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">con {coachView.short}</span>
            </span>
            <span className={cn('inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap', c.state === 'ultimo' ? 'font-medium text-em' : 'text-(--a-txt2)')}>
              {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
              {c.label}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-(--a-txt2)" />
          </Link>
        );
      })}
    </div>
  );
}

/**
 * La frase de por qué no, con su botón al lado (`.ap-r`): el mismo acomodo del botón apagado de Elegir lugar. El botón es
 * la acción de Elegir lugar (`Clase.credit.accion`: «Ver paquetes» o, con el paquete en pausa, «Quitar la pausa»,
 * decisión del 2026-12-05); en la ventana de la oferta, `VER_PAQUETES` si `oferta.paquetes`. Sin acción, solo la frase.
 */
export function SinClaseRenglon({ texto, accion, onAccion }: { texto: string; accion: CreditAccion | null; onAccion?: () => void }) {
  return (
    <div className="ap-r mt-1 flex w-full items-center justify-between gap-3 text-left">
      <span className="text-sm leading-[1.45] text-(--a-txt2) [text-wrap:balance]">{fijaN(texto)}</span>
      {accion ? (
        <Link href={accion.href} onClick={onAccion} className={cn(aButton({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
          {accion.label}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Ya no tiene clase para ese día con su lugar liberado en pie (G17, `.e2-no`): el ícono de información, la frase en
 * tierra y «Ver paquetes» dentro del texto. «Tomar mi lugar» va apagado y lo apunta con `aria-describedby` (`id`). La
 * usan la ventana (un renglón de su lista, `li`) y la tarjeta de Mis clases (`p`). Con `liga={false}` va solo la frase:
 * el boleto de Mis clases en computadora no lleva «Ver paquetes» (G23, salida B del 2026-12-05).
 */
export function SinClaseLinea({
  usa,
  paquetes,
  liga = true,
  id,
  como = 'p',
  onVerPaquetes,
  href = '/paquetes',
  className,
}: {
  usa: string;
  paquetes: boolean;
  liga?: boolean;
  id?: string;
  como?: 'p' | 'li';
  onVerPaquetes?: () => void;
  /** A dónde lleva «Ver paquetes»: desde Mis clases, con su `?de=` (B9). */
  href?: string;
  className?: string;
}) {
  const Tag = como;
  return (
    <Tag id={id} className={cn('flex items-start gap-2.5 text-sm leading-[1.4] text-em', className)}>
      <Info aria-hidden className="mt-px size-[18px] shrink-0" strokeWidth={1.6} />
      <span>
        {usa}
        {paquetes && liga ? (
          <>
            {' '}
            {/* En computadora va subrayada (mas-2e.css:28, revisión de G23); en celular y tableta, sin línea como las demás (D-61). */}
            <Link href={href} onClick={onVerPaquetes} className={cn(aInlineLink, 'lg:underline')}>
              Ver paquetes
            </Link>
          </>
        ) : null}
      </span>
    </Tag>
  );
}

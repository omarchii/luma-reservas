/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { ArrowRight, Store } from 'lucide-react';
import Link from 'next/link';
import { focusPosition, type Focus } from '@/lib/photos/frame';
import type { PublishView } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { CambiosArea } from './cambios-area';
import { CARD, CARD_TAP, order } from './estilos';

const AVATARS = 6;

export type SectionData =
  | { area: 'estudio'; phone: string; email: string }
  | { area: 'equipo'; people: { id: string; name: string; photoUrl: string | null }[]; founders: number; coaches: number }
  | { area: 'galeria'; photos: { slot: number; url: string; focus: Focus | null }[] };

const HREF: Record<keyof PublishView['countByArea'], string> = { estudio: '/panel/estudio', equipo: '/panel/equipo', galeria: '/panel/galeria' };
const TITLE = { estudio: 'Estudio', equipo: 'Equipo', galeria: 'Galería' } as const;
const GO = { estudio: 'Contacto, dirección y horario', equipo: 'Fotos, textos y orden', galeria: 'Cambiar o acomodar fotos' } as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Top({ data }: { data: SectionData }) {
  if (data.area === 'estudio') {
    return (
      <span aria-hidden className="grid size-11 place-items-center rounded-full bg-tint">
        <Store className="size-5" />
      </span>
    );
  }
  if (data.area === 'equipo') {
    const shown = data.people.slice(0, AVATARS);
    const rest = data.people.length - shown.length;
    return (
      <span aria-hidden className="flex">
        {shown.map((p, i) =>
          p.photoUrl ? (
            <img key={p.id} src={p.photoUrl} alt="" loading="lazy" className={cn('size-8 rounded-full bg-rose object-cover object-[50%_18%] shadow-[0_0_0_2.5px_var(--surface)]', i > 0 && '-ml-2.5')} />
          ) : (
            <span key={p.id} className={cn('grid size-8 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground shadow-[0_0_0_2.5px_var(--surface)]', i > 0 && '-ml-2.5')}>
              {p.name.trim().charAt(0).toUpperCase()}
            </span>
          ),
        )}
        {rest > 0 && (
          <span className="-ml-2.5 grid size-8 place-items-center rounded-full bg-accent text-[13px] font-semibold text-accent-foreground shadow-[0_0_0_2.5px_var(--surface)]">+{rest}</span>
        )}
      </span>
    );
  }
  return (
    <span aria-hidden className="flex gap-1.5">
      {data.photos.slice(0, 4).map((p) => (
        <img key={p.slot} src={p.url} alt="" className="size-11 rounded-[12px] object-cover" style={{ objectPosition: focusPosition(p.focus) }} />
      ))}
    </span>
  );
}

function Lines({ data }: { data: SectionData }) {
  if (data.area === 'estudio') {
    return (
      <>
        {data.phone ? `Teléfono ${data.phone}` : 'Falta el teléfono'}
        {data.email && (
          <>
            <br />
            {data.email}
          </>
        )}
      </>
    );
  }
  if (data.area === 'equipo') {
    const n = data.founders + data.coaches;
    return (
      <>
        {n === 0 ? 'Nadie sale todavía en tu página' : `${plural(n, 'persona', 'personas')} en tu página`}
        {n > 0 && (
          <>
            <br />
            {plural(data.founders, 'fundadora', 'fundadoras')} y {plural(data.coaches, 'coach', 'coaches')}
          </>
        )}
      </>
    );
  }
  const n = data.photos.length;
  return (
    <>
      {n === 0 ? 'Todavía no hay fotos del estudio' : plural(n, 'foto del estudio', 'fotos del estudio')}
      <br />
      en tu página
    </>
  );
}

/** Una sección de la página (Estudio, Equipo o Galería) con su dato real y cuántos cambios esperan. */
export function SeccionCard({ data, index, className }: { data: SectionData; index: number; className?: string }) {
  return (
    <Link href={HREF[data.area]} className={cn(CARD, CARD_TAP, 'rise flex flex-col gap-1.5 no-underline', className)} style={order(index)}>
      <span className="mb-1.5 flex min-h-11 items-center justify-between gap-3">
        <Top data={data} />
        <CambiosArea area={data.area} />
      </span>
      <span className="text-lg leading-[1.3] font-medium">{TITLE[data.area]}</span>
      <span className="mb-2.5 text-base text-muted-foreground">
        <Lines data={data} />
      </span>
      <span className="mt-auto flex items-center justify-between gap-2.5 border-t border-[var(--line)] pt-3 font-medium text-em">
        {GO[data.area]}
        <ArrowRight className="size-5 transition-transform duration-[var(--t-base)] ease-[var(--e-out)] group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
      </span>
    </Link>
  );
}

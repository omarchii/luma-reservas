import { Avatar } from '@/components/kit/avatar';
import { inicial } from '@/lib/text';
import { cn } from '@/lib/utils';
import type { SidePerson } from './side-nav';

const CARBON = 'bg-ink text-[0.9375rem] font-semibold text-(color:--on-primary)';

/**
 * Quién tiene la sesión: su foto o, sin foto, su inicial, en un círculo (`.c-av`, libre-c.css:6). Decorativo: el nombre va al lado.
 * `tono="carbon"`: la sesión del menú de computadora (.c-yo .c-av), fondo carbón e inicial marfil de 15 y peso 600.
 */
export function PersonAvatar({
  person,
  className,
  tono = 'claro',
}: {
  person: Pick<SidePerson, 'name' | 'photoUrl'>;
  className?: string;
  tono?: 'claro' | 'carbon';
}) {
  // `sinFoto`: si su foto no carga, la inicial de su tono, igual que sin foto.
  if (person.photoUrl)
    return <Avatar name={person.name} src={person.photoUrl} className={cn('aspect-square h-auto', className)} sinFoto={tono === 'carbon' ? CARBON : undefined} />;
  return (
    <span
      aria-hidden
      className={cn(
        'flex aspect-square shrink-0 items-center justify-center rounded-full',
        tono === 'carbon' ? CARBON : 'bg-arena font-semibold',
        className,
      )}
    >
      {inicial(person.name)}
    </span>
  );
}

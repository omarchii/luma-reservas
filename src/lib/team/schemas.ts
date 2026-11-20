import { z } from 'zod';
import { limitedText } from '@/lib/content/schemas';

export const TEAM_KINDS = ['fundadora', 'instructora'] as const;
export type TeamKind = (typeof TEAM_KINDS)[number];

/** "Qué es en LÜMA": una sola lista que llena `kind` y `role` (la web lee los dos). */
export const TEAM_ROLES = { instructora: 'Instructora', fundadora: 'Co-Fundadora' } as const satisfies Record<TeamKind, string>;
export const roleOfKind = (kind: TeamKind) => TEAM_ROLES[kind];
/** Cómo se nombra cada opción en las pantallas: lo mismo que su rol. */
export const TEAM_KIND_LABELS: Record<TeamKind, string> = TEAM_ROLES;

export const bioField = limitedText('bio', { label: 'La bio' });
export const certificationField = limitedText('certification', { label: 'La certificación' });
// z.guid, como en las fotos: acepta cualquier uuid que Postgres acepte. En minúsculas, como lo devuelve
// Postgres, para que la misma foto escrita en mayúsculas no cuente como cambio.
export const photoIdField = z
  .guid({ error: 'Revisa los datos.' })
  .nullable()
  .transform((v) => v?.toLowerCase() ?? null);

/** El rol no viene del navegador: sale de `kind`. Así una pestaña vieja no puede mandar un rol distinto (zod lo ignora). */
export const teamInput = z
  .object({
    name: limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' }),
    certification: certificationField,
    bio: bioField,
    kind: z.enum(TEAM_KINDS, { error: 'Elige qué es en LÜMA.' }),
    photoId: photoIdField,
  })
  .transform((v) => ({ ...v, role: roleOfKind(v.kind) as string }));
export type TeamInput = z.input<typeof teamInput>;
export type TeamInputOutput = z.output<typeof teamInput>;

/** Nombre de cada campo en la bitácora: "Cambió la bio de Gaby". `role` y `kind` cambian juntos con "Qué es en LÜMA". */
export const TEAM_FIELD_LABELS: Record<keyof z.output<typeof teamInput>, string> = {
  name: 'el nombre',
  role: 'lo que es en LÜMA',
  certification: 'la certificación',
  bio: 'la bio',
  kind: 'lo que es en LÜMA',
  photoId: 'la foto',
};

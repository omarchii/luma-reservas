import { z } from 'zod';
import { limitedText } from '@/lib/content/schemas';

export const TEAM_KINDS = ['fundadora', 'instructora'] as const;
export type TeamKind = (typeof TEAM_KINDS)[number];
export const TEAM_KIND_LABELS: Record<TeamKind, string> = { fundadora: 'Fundadora', instructora: 'Instructora' };

export const bioField = limitedText('bio', { label: 'La bio' });
export const certificationField = limitedText('certification', { label: 'La certificación' });
// z.guid, como en las fotos: acepta cualquier uuid que Postgres acepte. En minúsculas, como lo devuelve
// Postgres, para que la misma foto escrita en mayúsculas no cuente como cambio.
export const photoIdField = z
  .guid({ error: 'Revisa los datos.' })
  .nullable()
  .transform((v) => v?.toLowerCase() ?? null);

export const teamInput = z.object({
  name: limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' }),
  role: limitedText('teamRole', { label: 'El rol', required: 'Escribe su rol, por ejemplo Instructora.' }),
  certification: certificationField,
  bio: bioField,
  kind: z.enum(TEAM_KINDS, { error: 'Elige si es fundadora o instructora.' }),
  photoId: photoIdField,
});
export type TeamInput = z.input<typeof teamInput>;
export type TeamInputOutput = z.output<typeof teamInput>;

/** Nombre de cada campo en la bitácora: "Cambió la bio de Gaby". */
export const TEAM_FIELD_LABELS: Record<keyof z.output<typeof teamInput>, string> = {
  name: 'el nombre',
  role: 'el rol',
  certification: 'la certificación',
  bio: 'la bio',
  kind: 'el grupo',
  photoId: 'la foto',
};

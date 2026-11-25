import { z } from 'zod';
import { httpsUrl, limitedText, optionalHttpsUrl } from '@/lib/content/schemas';
import { normalizePhone } from '@/lib/phone';
import { splitAddress } from './address';
import { normalizeRows, validTurnos, type Turno } from './hours';

/** Anota lo que le falta a un teléfono; el largo es amplio porque aquí solo se guarda ya limpio. */
function phone(v: string, ctx: z.RefinementCtx<string>, label: string) {
  const wrong = /[^+\d\s().-]/.test(v);
  const n = wrong || v.length > 40 ? null : normalizePhone(v);
  if (!n) ctx.addIssue({ code: 'custom', message: wrong ? `Revisa ${label}: usa solo números.` : `Revisa ${label}: le faltan o le sobran números.` });
  return n;
}

/**
 * Un esquema por grupo. Agregar un ajuste nuevo = agregar un campo aquí (con .default() si ya hay
 * datos guardados), sin migrar la base.
 */
export const SETTING_SCHEMAS = {
  contacto: z.object({
    // Los dos se guardan en un solo formato: el teléfono como se lee en la página, el WhatsApp en dígitos (wa.me).
    telefono: z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe el teléfono.').transform((v, ctx) => phone(v, ctx, 'el teléfono')?.display ?? z.NEVER),
    whatsapp: z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe el WhatsApp.').transform((v, ctx) => phone(v, ctx, 'el WhatsApp')?.digits ?? z.NEVER),
    correo: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .toLowerCase()
      .max(254, 'Revisa el correo, parece que le falta algo.')
      .pipe(z.email('Revisa el correo, parece que le falta algo.')),
  }),
  // La de antes venía en un solo renglón: se separa al guardar y al leer (ver address.ts).
  direccion: z.preprocess(
    splitAddress,
    z.object({
      direccion: limitedText('address', { label: 'La calle y el local', required: 'Escribe la calle y el local.' }),
      cp: z.string({ error: 'Revisa los datos.' }).trim().regex(/^\d{5}$/, 'El código postal lleva 5 números.'),
      ciudad: limitedText('addressCity', { label: 'La ciudad', required: 'Escribe la ciudad.' }),
      estado: limitedText('addressState', { label: 'El estado', required: 'Escribe el estado.' }),
      enlaceMapa: httpsUrl('el enlace del mapa'),
    }),
  ),
  horario: z.object({
    // Antes de revisarlos, los renglones se arman de nuevo desde sus días y horas (ver hours.ts): al guardar y al leer.
    renglones: z.preprocess(
      normalizeRows,
      z
        .array(
          z.object({
            dias: limitedText('hoursDays', { label: 'Los días', required: 'Escribe los días, por ejemplo Lunes a viernes.' }),
            horas: limitedText('hoursLine', { label: 'El horario', required: 'Escribe el horario o "Cerrado".' }),
            // De dónde salió el texto: los días (0 = lunes) y sus turnos. Los lleva todo renglón que se entiende.
            semana: z.array(z.number().int().min(0).max(6)).optional(),
            turnos: z.custom<Turno[]>(validTurnos).optional(),
          }),
          { error: 'Revisa los datos.' },
        )
        .min(1, 'Agrega al menos un horario.')
        .max(7, 'Puedes tener hasta 7 horarios.'),
    ),
  }),
  redes: z.object({
    instagram: optionalHttpsUrl('el enlace de Instagram'),
  }),
  reservas: z.object({
    enlaceReservas: httpsUrl('el enlace para reservar'),
  }),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.output<(typeof SETTING_SCHEMAS)[K]>;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];

export function isSettingKey(v: string): v is SettingKey {
  return Object.hasOwn(SETTING_SCHEMAS, v);
}

export const SETTING_LABELS: Record<SettingKey, string> = {
  contacto: 'Contacto',
  direccion: 'Dirección',
  horario: 'Horario de atención',
  redes: 'Redes sociales',
  reservas: 'Reservas',
};

/** Nombre de cada campo para la bitácora y el resumen de publicar: "Cambió el teléfono del estudio". */
export const SETTING_FIELD_LABELS: { [K in SettingKey]: Record<keyof SettingValue<K>, string> } = {
  contacto: { telefono: 'el teléfono', whatsapp: 'el WhatsApp', correo: 'el correo' },
  direccion: { direccion: 'la calle y el local', cp: 'el código postal', ciudad: 'la ciudad', estado: 'el estado', enlaceMapa: 'el enlace del mapa' },
  horario: { renglones: 'el horario de atención' },
  redes: { instagram: 'el Instagram' },
  reservas: { enlaceReservas: 'el enlace para reservar' },
};

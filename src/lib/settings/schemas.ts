import { z } from 'zod';
import { httpsUrl, limitedText, optionalHttpsUrl } from '@/lib/content/schemas';

/**
 * Un esquema por grupo. Agregar un ajuste nuevo = agregar un campo aquí (con .default() si ya hay
 * datos guardados), sin migrar la base.
 */
export const SETTING_SCHEMAS = {
  contacto: z.object({
    telefono: limitedText('phone', { label: 'El teléfono', required: 'Escribe el teléfono.' })
      .refine((v) => v === '' || /^[+\d\s()-]+$/.test(v), 'Revisa el teléfono: usa solo números, espacios, +, paréntesis o guiones.')
      .refine((v) => v === '' || v.replace(/\D/g, '').length >= 7, 'Revisa el teléfono: le faltan números, escribe al menos 7.'),
    whatsapp: z
      .string({ error: 'Revisa los datos.' })
      .transform((v) => v.replace(/\D/g, ''))
      // 10 dígitos es un número de México sin lada de país: se le agrega el 52.
      .transform((v) => (v.length === 10 ? `52${v}` : v))
      .pipe(z.string().regex(/^\d{11,15}$/, 'Revisa el WhatsApp: escribe el número con lada, por ejemplo 52 998 407 8307.')),
    correo: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .toLowerCase()
      .max(254, 'Revisa el correo, parece que le falta algo.')
      .pipe(z.email('Revisa el correo, parece que le falta algo.')),
  }),
  direccion: z.object({
    direccion: limitedText('address', { label: 'La dirección', required: 'Escribe la dirección.' }),
    enlaceMapa: httpsUrl('el enlace del mapa'),
  }),
  horario: z.object({
    renglones: z
      .array(
        z.object({
          dias: limitedText('hoursDays', { label: 'Los días', required: 'Escribe los días, por ejemplo Lunes a viernes.' }),
          horas: limitedText('hoursLine', { label: 'El horario', required: 'Escribe el horario o "Cerrado".' }),
        }),
        { error: 'Revisa los datos.' },
      )
      .min(1, 'Agrega al menos un horario.')
      .max(7, 'Puedes tener hasta 7 renglones.'),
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
  direccion: { direccion: 'la dirección', enlaceMapa: 'el enlace del mapa' },
  horario: { renglones: 'el horario de atención' },
  redes: { instagram: 'el Instagram' },
  reservas: { enlaceReservas: 'el enlace para reservar' },
};

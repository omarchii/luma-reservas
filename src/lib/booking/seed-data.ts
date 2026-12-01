/**
 * Los datos con los que arranca el sistema de reservas. Fuentes: `web/src/config/content.ts` (precios y vigencias)
 * y el horario que el estudio tiene hoy en Acuity. Todo se puede cambiar después desde el panel (2B).
 */

/** DE EJEMPLO: el texto de dónde está cada reformer falta confirmarlo con el estudio. */
export const SEED_REFORMERS = [
  { number: 1, label: 'junto a la entrada' },
  { number: 2, label: 'cerca de la entrada' },
  { number: 3, label: 'al centro del salón' },
  { number: 4, label: 'cerca del ventanal' },
  { number: 5, label: 'junto al ventanal' },
];

/** La vigencia de la clase muestra y de la suelta (30 días) falta confirmarla con el estudio. */
export const SEED_PACKAGE_TYPES: {
  key: string;
  name: string;
  subtitle: string;
  priceCents: number;
  classes: number | null;
  validityDays: number;
  isTrial: boolean;
  recommended: boolean;
  sortOrder: number;
}[] = [
  { key: 'muestra', name: 'Clase muestra', subtitle: 'Tu primera clase, una sola vez', priceCents: 15000, classes: 1, validityDays: 30, isTrial: true, recommended: false, sortOrder: 1 },
  { key: 'suelta', name: 'Clase suelta', subtitle: 'Sin compromiso', priceCents: 20000, classes: 1, validityDays: 30, isTrial: false, recommended: false, sortOrder: 2 },
  { key: '8', name: '8 clases', subtitle: '', priceCents: 145000, classes: 8, validityDays: 30, isTrial: false, recommended: false, sortOrder: 3 },
  { key: '12', name: '12 clases', subtitle: '', priceCents: 210000, classes: 12, validityDays: 30, isTrial: false, recommended: true, sortOrder: 4 },
  { key: '16', name: '16 clases', subtitle: '', priceCents: 265000, classes: 16, validityDays: 45, isTrial: false, recommended: false, sortOrder: 5 },
  { key: 'ilimitado', name: 'Ilimitado', subtitle: 'Una clase por día', priceCents: 340000, classes: null, validityDays: 30, isTrial: false, recommended: false, sortOrder: 6 },
];

/**
 * El horario semanal: por cada hora, la coach de lunes a sábado (6 nombres, como están en su ficha del equipo).
 * Las horas son las reales. DE EJEMPLO: qué coach da cada una falta confirmarlo con el estudio.
 */
export const SEED_SCHEDULE: Record<string, string[]> = {
  '07:00': ['Mary Tere', 'Mary Tere', 'Vero', 'Mary Tere', 'Vero', 'Gaby'],
  '08:00': ['Mary Tere', 'Gaby', 'Vero', 'Gaby', 'Vero', 'Gaby'],
  '09:00': ['Gaby', 'Vero', 'Mary Tere', 'Vero', 'Mary Tere', 'Vero'],
  '10:00': ['Vero', 'Mary Tere', 'Gaby', 'Mary Tere', 'Gaby', 'Vero'],
  '18:00': ['Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan'],
  '19:00': ['Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz'],
  '20:00': ['Vero', 'Gaby', 'Mary Tere', 'Gaby', 'Mary Tere', 'Andrea Silva Tappan'],
};

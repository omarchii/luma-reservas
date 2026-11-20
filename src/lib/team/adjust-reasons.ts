/** Motivos de un toque al pedir un ajuste: escriben el mensaje, que la dueña puede cambiar antes de mandar. */
export const ADJUST_REASONS = [
  { label: 'Foto movida o oscura', message: 'La foto se ve movida u oscura. ¿Me mandas otra con más luz?' },
  { label: 'Texto muy largo', message: 'El texto quedó largo para la tarjeta. ¿Lo dejas más corto?' },
  { label: 'Falta un dato', message: 'Falta un dato para publicarlo. ¿Lo agregas?' },
  { label: 'Otra cosa', message: '' },
] as const;

/** El enlace de invitación o de cambio de contraseña dura lo mismo que promete el correo (y la pantalla). */
export const RESET_LINK_SECONDS = 60 * 60 * 24;

/** La duración en palabras, para los textos: "24 horas". */
export function resetLinkDurationText(seconds = RESET_LINK_SECONDS): string {
  const hours = Math.round(seconds / 3600);
  return hours === 1 ? '1 hora' : `${hours} horas`;
}

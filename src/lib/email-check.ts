/** Lo que le falta a un correo escrito a mano, o null si se ve bien. Se revisa antes de llamar al servidor. */
export function checkEmail(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Escribe tu correo.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'A este correo le falta algo. Debe verse como nombre@correo.com.';
  return null;
}

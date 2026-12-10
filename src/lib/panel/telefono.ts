import { digitsOf, normalizePhone } from '@/lib/phone';

/**
 * Llamar y escribir por WhatsApp (spec 6.2, la alumna desde la clase). El teléfono se guarda como se lee
 * («+52 998 214 5530»); con 10 dígitos y sin «+» es de México. WhatsApp sale solo con un número completo
 * (`normalizePhone`): mejor sin botón que escribirle a otra persona. Puro: lo usa el navegador.
 */
export function ligasDeTelefono(tel: string | null): { llamar: string; whatsapp: string | null } | null {
  // El primer número de lo escrito (dos teléfonos no se pegan en uno), con «00» como «+».
  const escrito = (tel?.match(/\+?[\d\s().-]*\d/)?.[0] ?? '').trim().replace(/^00/, '+');
  const digitos = digitsOf(escrito);
  if (digitos.length < 7 || digitos.length > 15) return null;
  // «+52 1», 044, 045 y 01 delante de un celular de México son de antes de 2019: ya no se marcan.
  const deMexico = /^(?:521|04[45]|01)(\d{10})$/.exec(digitos)?.[1];
  const numero = deMexico ? `+52${deMexico}` : escrito;
  const conLada = numero.startsWith('+') || digitos.length > 10;
  const completo = normalizePhone(numero)?.digits ?? null;
  return {
    llamar: completo && conLada ? `tel:+${completo}` : `tel:${numero.replace(/[^+\d]/g, '')}`,
    whatsapp: completo && `https://wa.me/${completo}`,
  };
}

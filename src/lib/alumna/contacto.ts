import type { DbOrTx } from '@/db';
import { whatsappDisplay } from '@/lib/phone';
import type { SettingValue } from '@/lib/settings/schemas';
import { readAllSettings } from '@/lib/settings/service';

/**
 * El contacto del estudio para la app de la alumna, de «Datos del estudio». Se lee lo guardado (no la última
 * publicación): en la app se ve al guardar. Un dato que falta sale vacío y su pieza no se pinta.
 */
export type StudioContact = {
  /** "+52 998 123 4567" y su liga para llamar. */
  telefono: { texto: string; url: string } | null;
  /** Para leerlo y para armar la liga de WhatsApp (`whatsappLink`). */
  whatsapp: { texto: string; digits: string } | null;
  correo: string | null;
  /** "Cancún, Quintana Roo, México", como la web. */
  ciudad: string | null;
  /**
   * «Dónde» de Escríbenos: la calle y la ciudad, un renglón cada una, y la liga del mapa (la guardada; sin ella, una
   * búsqueda de Google Maps con la dirección completa). Sin calle, null: el renglón no sale.
   */
  donde: { lineas: string[]; mapa: string } | null;
  /** El horario de atención, un renglón por grupo de días: "Lunes a Sábado · 6AM - 11AM · 5PM - 10PM". */
  horario: string[];
};

type Settings = {
  contacto?: SettingValue<'contacto'> | null;
  direccion?: SettingValue<'direccion'> | null;
  horario?: SettingValue<'horario'> | null;
};

export function studioContactFrom(s: Settings): StudioContact {
  const tel = s.contacto?.telefono?.trim();
  const wa = s.contacto?.whatsapp?.trim();
  const ciudad = s.direccion?.ciudad?.trim();
  const calle = s.direccion?.direccion?.trim();
  const buscar = () => {
    const d = s.direccion;
    const q = [calle, d?.cp?.trim(), ciudad, d?.estado?.trim()].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  };
  return {
    telefono: tel ? { texto: tel, url: `tel:${tel.replace(/[^\d+]/g, '')}` } : null,
    whatsapp: wa ? { texto: whatsappDisplay(wa), digits: wa } : null,
    correo: s.contacto?.correo?.trim() || null,
    ciudad: ciudad ? [ciudad, s.direccion?.estado?.trim(), 'México'].filter(Boolean).join(', ') : null,
    donde: calle ? { lineas: ciudad ? [calle, ciudad] : [calle], mapa: s.direccion?.enlaceMapa?.trim() || buscar() } : null,
    horario: (s.horario?.renglones ?? []).map((r) => `${r.dias} · ${r.horas}`),
  };
}

export async function loadStudioContact(db: DbOrTx): Promise<StudioContact> {
  const s = await readAllSettings(db);
  return studioContactFrom({ contacto: s.contacto?.value, direccion: s.direccion?.value, horario: s.horario?.value });
}

/** «Escribir por WhatsApp» cuando los correos no están saliendo (acceso, página 3). */
export const MENSAJE_NO_LLEGA = 'Hola, no me llega el código para entrar a mi cuenta de LÜMA.';

/** El chat de WhatsApp del estudio con el mensaje ya escrito (ella lo puede cambiar antes de mandarlo). */
export function whatsappLink(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

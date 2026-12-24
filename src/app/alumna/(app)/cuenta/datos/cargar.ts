import { db } from '@/db';
import { MENSAJE_NO_LLEGA, loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { birthdayLabel } from '@/lib/alumna/fechas';
import { getHealth, type Health } from '@/lib/alumna/health';
import { mensajeBorrarCuenta, mensajeCorreoTomado, mensajeCorreoViejo, type MisDatos, type SaludVista } from '@/lib/alumna/mis-datos';
import type { Alumna } from '@/lib/alumna/session';
import { longDate, longDateShort } from '@/lib/dates';
import { getLegalTexts } from '@/lib/legal/texts';
import { displayPhone, phoneWithCode } from '@/lib/phone';

/**
 * Mis datos (y Tu salud en computadora, que es una ventana sobre esta página): sus datos ya en palabras, lo de salud
 * (solo con `getHealth`) y las ligas de WhatsApp ya armadas (contacto.ts lee la base: no va al cliente).
 */
export async function loadMisDatos(alumna: Alumna): Promise<{ datos: MisDatos; health: Health | null }> {
  const [health, contacto] = await Promise.all([getHealth(db, alumna.id), loadStudioContact(db)]);
  const nombreCompleto = [alumna.name, alumna.lastName].filter(Boolean).join(' ');
  const wa = contacto.whatsapp?.digits;
  return {
    health,
    datos: {
      name: alumna.name,
      lastName: alumna.lastName,
      nombreCompleto,
      phone: alumna.phone,
      celular: alumna.phone ? phoneWithCode(alumna.phone) : null,
      birthDate: alumna.birthDate,
      cumple: alumna.birthDate ? birthdayLabel(alumna.birthDate) : null,
      contacto:
        alumna.emergencyName || alumna.emergencyPhone
          ? { nombre: alumna.emergencyName, telefono: alumna.emergencyPhone, celular: alumna.emergencyPhone ? displayPhone(alumna.emergencyPhone) : '' }
          : null,
      correo: alumna.email,
      permisoEl: health?.consentAt ? longDate(health.consentAt) : null,
      waBorrarCuenta: wa ? whatsappLink(wa, mensajeBorrarCuenta(nombreCompleto)) : null,
      waCorreoTomado: wa ? whatsappLink(wa, mensajeCorreoTomado(nombreCompleto)) : null,
      waCorreoViejo: wa ? whatsappLink(wa, mensajeCorreoViejo(nombreCompleto)) : null,
      waCodigo: wa ? whatsappLink(wa, MENSAJE_NO_LLEGA) : null,
    },
  };
}

/** Mis datos con lo de Tu salud: lo usan las dos páginas (en computadora Tu salud es una ventana sobre Mis datos). */
export async function loadTuSalud(alumna: Alumna): Promise<{ datos: MisDatos; salud: SaludVista }> {
  const [{ datos, health }, legales] = await Promise.all([loadMisDatos(alumna), getLegalTexts(db)]);
  return {
    datos,
    salud: {
      health,
      consentText: legales.permisoSalud.texto,
      permisoEl: datos.permisoEl,
      borradoEl: health?.withdrawnAt ? longDateShort(health.withdrawnAt) : null,
    },
  };
}

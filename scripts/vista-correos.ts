import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { VERSION_DATOS, type ClaseDelAviso, type DatosAviso } from '@/lib/avisos/datos';
import { studioInstant } from '@/lib/booking/time';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import {
  accountEmail,
  avisoEmail,
  codeEmail,
  emailChangeCodeEmail,
  emailChangeEmail,
  emailChangedEmail,
  passwordChangedEmail,
  passwordCodeEmail,
  passwordCreatedEmail,
} from '@/lib/email/templates';

// Escribe en .correos-vista/ los once correos que se quedan (primera crítica del panel, F8), los casos de cada aviso y
// los de la contraseña de la alumna, para revisarlos en el navegador junto al dibujo, sin servidor ni base de datos.
// La foto de la coach la sirve el servidor: aquí el círculo sale con sus iniciales.
const out = resolve('.correos-vista');
mkdirSync(out, { recursive: true });

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const assetsBase = pathToFileURL(resolve('public/correo')).href;
const enlace = 'https://app.lumapilates.mx/api/auth/reset-password/abc123?callbackURL=%2Fponer-contrasena';
const app = 'https://reservas.lumapilates.mx';
/** Martes 15 de diciembre, 9:00 AM: la clase del miércoles 16 es «mañana», como en el dibujo. */
const now = studioInstant('2026-12-15', '09:00');
const v = VERSION_DATOS;
const clase = (hora: string): ClaseDelAviso => ({ inicio: studioInstant('2026-12-16', hora).toISOString(), coach: { nombre: 'Gaby', fotoId: null } });
const TITULO: Record<DatosAviso['tipo'], string> = {
  recordatorio: 'Tu clase es mañana',
  clase_movida: 'Tu clase cambió de hora',
  clase_cancelada: 'El estudio canceló tu clase',
  reserva_cancelada: 'El estudio canceló tu reserva',
};
const conDatos = (datos: DatosAviso) =>
  avisoEmail({ aviso: { kind: datos.tipo, title: TITULO[datos.tipo], body: '' }, datos, url: `${app}/mis-clases`, button: 'Ver mis clases', now, footer, assetsBase });
const reserva = (o: Partial<Extract<DatosAviso, { tipo: 'reserva_cancelada' }>> = {}): DatosAviso => ({
  v,
  tipo: 'reserva_cancelada',
  clase: clase('08:00'),
  version: 'equipo',
  tarde: false,
  ilimitado: false,
  tardeGasta: false,
  ...o,
});
/** «Creaste» y «Cambiaste tu contraseña» siguen con el diseño de antes (`layout-anterior.ts`) hasta tener su dibujo. */
const cuando = 'Martes 15 de diciembre, 9:00 AM';

const correos = {
  // De la alumna.
  'codigo-alumna': codeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'codigo-cambiar-correo': emailChangeCodeEmail({ code: '705264', minutes: 10, footer, assetsBase }),
  'correo-cambiado-alumna': emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase }),
  recordatorio: conDatos({ v, tipo: 'recordatorio', clase: clase('08:00'), reformer: 3 }),
  'clase-movida': conDatos({ v, tipo: 'clase_movida', clase: clase('09:00'), antes: studioInstant('2026-12-16', '08:00').toISOString(), reformer: 3 }),
  'clase-cancelada': conDatos({ v, tipo: 'clase_cancelada', clase: clase('08:00'), tarde: false, ilimitado: false, mensaje: 'Mañana no hay luz en el edificio.' }),
  'clase-cancelada-devuelta': conDatos({ v, tipo: 'clase_cancelada', clase: clase('08:00'), tarde: true, ilimitado: false, mensaje: null }),
  'reserva-cancelada': conDatos(reserva()),
  'reserva-cancelada-tarde': conDatos(reserva({ tarde: true })),
  'reserva-cancelada-ilimitado': conDatos(reserva({ tarde: true, ilimitado: true, tardeGasta: true })),
  'reserva-sin-lugar': conDatos(reserva({ version: 'sin_lugar' })),
  'aviso-sin-datos': avisoEmail({
    aviso: { kind: 'recordatorio', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' },
    datos: null,
    url: `${app}/mis-clases`,
    button: 'Ver mis clases',
    now,
    footer,
    assetsBase,
  }),
  // De la alumna, su contraseña.
  'codigo-contrasena-crear': passwordCodeEmail({ code: '318604', minutes: 10, tiene: false, footer, assetsBase }),
  'codigo-contrasena-cambiar': passwordCodeEmail({ code: '318604', minutes: 10, tiene: true, footer, assetsBase }),
  'contrasena-creada': passwordCreatedEmail({ name: 'Sofía', cuando, footer, assetsBase }),
  'contrasena-cambiada': passwordChangedEmail({ name: 'Sofía', cuando, footer, assetsBase }),
  // Del equipo.
  invitacion: accountEmail({ kind: 'invite', name: 'Gaby', url: enlace, footer, assetsBase }),
  contrasena: accountEmail({ kind: 'reset', name: 'Gaby', url: enlace, footer, assetsBase }),
  'confirmar-correo': emailChangeEmail({ name: 'Gaby', url: enlace, footer, assetsBase }),
  'correo-cambiado-equipo': emailChangedEmail({ name: 'Gaby', donde: 'panel', footer, assetsBase }),
};

for (const [name, m] of Object.entries(correos)) {
  writeFileSync(join(out, `${name}.html`), m.html);
  writeFileSync(join(out, `${name}.txt`), m.text);
  console.log(`${name}: ${m.subject}`);
}
console.log(`Listo en ${out}`);

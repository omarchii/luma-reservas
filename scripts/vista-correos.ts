import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import { accountEmail, codeEmail, emailChangeCodeEmail, emailChangedEmail, noticeEmail, requestEmail, tokenEmail } from '@/lib/email/templates';

// Escribe los correos del equipo y de las alumnas en .correos-vista/ para revisarlos en el navegador, sin servidor ni base de datos.
const out = resolve('.correos-vista');
mkdirSync(out, { recursive: true });

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const assetsBase = pathToFileURL(resolve('public/correo')).href;
const url = 'https://app.lumapilates.mx/api/auth/reset-password/abc123?callbackURL=%2Fponer-contrasena';

const correos = {
  invitacion: accountEmail({ kind: 'invite', name: 'Gaby', url, footer, assetsBase }),
  contrasena: accountEmail({ kind: 'reset', name: 'Gaby', url, footer, assetsBase }),
  'aviso-tecnico': tokenEmail({ daysLeft: 30, repo: 'omarchii/luma-web', footer, assetsBase }),
  'aviso-solicitud': requestEmail({ name: 'Ximena', coach: 'Gaby', changes: ['la presentación', 'la foto'], url: 'https://app.lumapilates.mx/panel/equipo/solicitudes/abc', footer, assetsBase }),
  'codigo-alumna': codeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'aviso-recordatorio': noticeEmail({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3', url: 'https://reservas.lumapilates.mx/mis-clases', button: 'Ver mis clases', footer, assetsBase }),
  'aviso-lugar': noticeEmail({ title: 'Se liberó tu lugar', body: 'Jue 26 nov · 9:00 AM con Gaby. Tienes hasta las 7:42 AM para tomarlo.', url: 'https://reservas.lumapilates.mx/clase/abc', button: 'Ver la clase', footer, assetsBase }),
  'aviso-vence': noticeEmail({ title: 'Tu paquete vence el 28 nov', body: 'Te quedan 3 de 12 clases', url: 'https://reservas.lumapilates.mx/paquetes', button: 'Ver paquetes', footer, assetsBase }),
  'codigo-cambiar-correo': emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'correo-cambiado-alumna': emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase }),
};

for (const [name, m] of Object.entries(correos)) {
  writeFileSync(join(out, `${name}.html`), m.html);
  writeFileSync(join(out, `${name}.txt`), m.text);
  console.log(`${name}: ${m.subject}`);
}
console.log(`Listo en ${out}`);

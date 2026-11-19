import type { EmailMessage } from './drivers';
import type { EmailFooter } from './footer';
import { renderEmail } from './layout';

export function accountEmail(opts: { kind: 'invite' | 'reset'; name: string; url: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const { name, url, footer, assetsBase } = opts;
  if (opts.kind === 'invite') {
    const subject = 'Ya eres parte del equipo de LÜMA';
    return {
      subject,
      ...renderEmail({
        subject,
        preheader: 'Elige tu contraseña para entrar. La invitación vence en 24 horas.',
        eyebrow: 'Invitación al equipo',
        heading: subject,
        intro: [`Hola, ${name}: te agregaron al equipo del estudio. Para entrar por primera vez solo falta que elijas tu contraseña.`],
        button: { label: 'Elegir mi contraseña', url },
        details: [
          { label: 'Vence', value: 'En 24 horas a partir de este correo' },
          { label: 'Después', value: `Entras cuando quieras en ${new URL(url).host}` },
        ],
        after: ['Si se te pasa la hora, pídele a quien te invitó que te mande otra invitación.'],
        fallbackLink: true,
        help: '¿No esperabas esta invitación o algo no cuadra?',
        signoff: 'Qué gusto tenerte con nosotras,',
        reason: 'Recibes este correo porque alguien de LÜMA Pilates te invitó al equipo del estudio con esta dirección.',
        footer,
        assetsBase,
      }),
    };
  }
  const subject = 'Cambia tu contraseña de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Pediste cambiar tu contraseña. El enlace vence en 24 horas.',
      eyebrow: 'Tu cuenta',
      heading: 'Elige una contraseña nueva',
      intro: [`Hola, ${name}: pediste cambiar tu contraseña. Elige una nueva con el botón.`],
      button: { label: 'Cambiar mi contraseña', url },
      details: [{ label: 'Vence', value: 'En 24 horas a partir de este correo' }],
      after: ['Si no lo pediste, ignora este correo: tu contraseña sigue igual.'],
      fallbackLink: true,
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien pidió cambiar la contraseña de tu cuenta de LÜMA Pilates.',
      footer,
      assetsBase,
    }),
  };
}

/** Para el desarrollador: el token con que el botón Publicar arranca el build en GitHub está por vencer (o venció). */
export function tokenEmail(opts: { daysLeft: number; repo: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const gone = opts.daysLeft < 0;
  const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const subject = gone ? 'El botón Publicar de LÜMA dejó de funcionar' : 'El botón Publicar de LÜMA deja de funcionar pronto';
  const when = gone
    ? `El token de GitHub que usa el botón Publicar venció hace ${days(-opts.daysLeft)}.`
    : opts.daysLeft === 0
      ? 'El token de GitHub que usa el botón Publicar vence hoy.'
      : `El token de GitHub que usa el botón Publicar vence en ${days(opts.daysLeft)}.`;
  const repo = opts.repo || 'el repo de la web';
  const steps = [
    `Crea un token nuevo de grano fino en GitHub, solo para ${repo}, con el permiso Actions en lectura y escritura y vigencia de 1 año.`,
    'Ponlo en Railway, en la variable GITHUB_TOKEN_PUBLICAR.',
    'Anota la fecha de vencimiento nueva en el README del sistema.',
  ];
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: when,
      eyebrow: 'Aviso para el desarrollador',
      heading: subject,
      intro: [`${when} Mientras tanto, el botón Publicar en mi página del panel no podrá actualizar la web.`],
      details: steps.map((value, i) => ({ label: `Paso ${i + 1}`, value })),
      reason: 'Recibes este aviso porque tu correo está en CORREO_DESARROLLADOR del sistema de LÜMA.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

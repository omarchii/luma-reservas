import type { EmailMessage } from './drivers';
import type { EmailFooter } from './footer';
import { joinEs } from '@/lib/text';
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

/** A una alumna, al correo nuevo: el código para cambiar su correo en Mis datos. Sin enlace, como el de entrar. */
export function emailChangeCodeEmail(opts: { code: string; minutes: number; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = `${opts.code} es tu código para cambiar tu correo`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en Mis datos para entrar a LÜMA con este correo. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para cambiar tu correo',
      intro: ['Escribe este código en Mis datos, en la app de LÜMA. Desde ese momento entras con este correo.'],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: ['Si no lo pediste, ignora este correo: tu cuenta sigue con el correo de antes.'],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien quiere usarlo en su cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** Al correo nuevo: confirmar que es suyo. Hasta entonces entra con el de siempre. */
export function emailChangeEmail(opts: { name: string; url: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = 'Confirma tu correo de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Con este correo vas a entrar al panel. El enlace vence en 24 horas.',
      eyebrow: 'Tu cuenta',
      heading: 'Confirma tu correo',
      intro: [`Hola, ${opts.name}: de ahora en adelante vas a entrar al panel con este correo. Confírmalo con el botón; tu contraseña sigue igual.`],
      button: { label: 'Confirmar mi correo', url: opts.url },
      details: [{ label: 'Vence', value: 'En 24 horas a partir de este correo' }],
      after: ['Si no sabes de qué se trata, ignora este correo: no cambia nada.'],
      fallbackLink: true,
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien de LÜMA Pilates lo puso como el correo de tu cuenta.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** Al correo de antes, cuando el cambio ya quedó (del panel o de la app de la alumna). No dice cuál es el nuevo. */
export function emailChangedEmail(opts: { name: string; donde?: 'panel' | 'app'; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = 'Cambió tu correo de LÜMA';
  const a = opts.donde === 'app' ? 'a la app de LÜMA' : 'al panel';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Desde hoy entras ${a} con otro correo.`,
      eyebrow: 'Tu cuenta',
      heading: 'Cambió tu correo',
      intro: [
        // Desde la app, Entrar crea la cuenta si el correo no existe: con el de antes quedaría en una cuenta vacía (lo
        // decidió el usuario el 2026-12-05, spec 2A, sección 11). El panel no crea cuentas así.
        `Hola, ${opts.name}: desde hoy entras ${a} con tu correo nuevo. ${opts.donde === 'app' ? 'Este ya no sirve para entrar; con él se crearía una cuenta aparte.' : 'Este ya no sirve para entrar.'}`,
        // Desde la app (2f, 2026-12-04): que no se preocupe por lo demás. El del panel no lo lleva.
        ...(opts.donde === 'app' ? ['Tus clases, tu paquete y tus datos siguen igual.'] : []),
      ],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque era el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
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

/** A quien revisa solicitudes: una coach mandó una propuesta nueva para su perfil. */
export function requestEmail(opts: { name: string; coach: string; changes: string[]; url: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const what = joinEs(opts.changes);
  const subject = `${opts.coach} propone un cambio a su perfil`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Quiere cambiar ${what}. Revísalo cuando puedas para que no se quede esperando.`,
      eyebrow: 'Equipo',
      heading: subject,
      intro: [`Hola, ${opts.name}: ${opts.coach} quiere cambiar ${what} de su perfil en la página. Nada cambia hasta que lo apruebes y publiques.`],
      button: { label: 'Revisar la propuesta', url: opts.url },
      after: ['Puedes aprobarlo tal cual, ajustarlo o pedirle un cambio.'],
      fallbackLink: true,
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque en tu cuenta de LÜMA tienes encendido "Cuando una coach propone un cambio". Lo apagas en Cuenta.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** A la alumna: el código de 6 números para entrar. Lo pide ella en ese momento, así que sale siempre (no es un aviso). */
export function codeEmail(opts: { code: string; minutes: number; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  const subject = `${opts.code} es tu código de LÜMA`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en la app para entrar. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para entrar',
      intro: ['Escribe este código en la app de LÜMA para entrar a tu cuenta. Si es tu primera vez, con él queda creada.'],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: ['Si no lo pediste, ignora este correo: nadie entra a tu cuenta sin el código.'],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien pidió entrar a LÜMA Pilates con esta dirección.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** A una alumna: el código para crear o cambiar su contraseña (acceso, página 2, «Los correos»). Sin enlace, como el de entrar. */
export function passwordCodeEmail(opts: { code: string; minutes: number; tiene: boolean; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const verbo = opts.tiene ? 'cambiar' : 'crear';
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  const subject = `${opts.code} es tu código para tu contraseña de LÜMA`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en la app para ${verbo} tu contraseña. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para tu contraseña',
      intro: [`Escribe este código en la app de LÜMA para ${verbo} tu contraseña.`],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      // Para cambiarla (Tu cuenta › «Cambiarla»), el renglón aprobado el 2026-12-16: quien la pidió ya entró a su cuenta.
      after: [
        opts.tiene
          ? 'Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás aparatos.'
          : 'Si no lo pediste, ignora este correo: tu cuenta sigue sin contraseña.',
      ],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: `Recibes este correo porque alguien pidió ${verbo} la contraseña de esta cuenta de LÜMA Pilates.`,
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/**
 * A una alumna, al correo de hoy: el código para cambiar su correo en Mis datos cuando su sesión entró con contraseña (caso
 * 15, ELECCIONES-ACCESO, 2026-12-16, con el renglón de «Si no lo pediste…» cambiado y aprobado). Sin enlace, como el de entrar.
 */
export function codigoCorreoDeHoyEmail(opts: { code: string; minutes: number; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = `${opts.code} es tu código para confirmar que eres tú`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en la app para cambiar el correo de tu cuenta. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Confirma que eres tú',
      intro: ['Escribe este código en la app de LÜMA para cambiar el correo de tu cuenta.'],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: ['Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás aparatos. Tu correo sigue igual.'],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien pidió cambiar el correo de esta cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

type AvisoDeContrasena = { name: string; cuando: string; footer: EmailFooter; assetsBase: string };
const hola = (name: string) => (name ? `Hola, ${name}:` : 'Hola:');
const NO_FUISTE = 'Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.';

/** A una alumna: creó su contraseña (en el alta no sale: contraseña, Decidido 9). */
export function passwordCreatedEmail(opts: AvisoDeContrasena): Omit<EmailMessage, 'to'> {
  const subject = 'Creaste tu contraseña de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.',
      eyebrow: 'Tu cuenta',
      heading: 'Creaste tu contraseña',
      intro: [`${hola(opts.name)} ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.`, 'Si un día la olvidas, entras con un código a tu correo.'],
      details: [{ label: 'Cuándo', value: opts.cuando }],
      after: [NO_FUISTE],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque es el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** A una alumna: cambió su contraseña; sus otras sesiones se cerraron. */
export function passwordChangedEmail(opts: AvisoDeContrasena): Omit<EmailMessage, 'to'> {
  const subject = 'Cambiaste tu contraseña de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Desde hoy entras a la app de LÜMA con tu contraseña nueva.',
      eyebrow: 'Tu cuenta',
      heading: 'Cambiaste tu contraseña',
      intro: [
        `${hola(opts.name)} desde hoy entras a la app de LÜMA con tu contraseña nueva.`,
        'Cerramos tu sesión en tus otros aparatos; ahí entras de nuevo. Tus clases, tu paquete y tus datos siguen igual.',
      ],
      details: [{ label: 'Cuándo', value: opts.cuando }],
      after: [NO_FUISTE],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque es el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/**
 * A la alumna: un aviso de su bandeja, por correo (spec, sección 7). Sale solo con el correo y ese tipo encendidos.
 * Asunto y titular son el título del aviso; el párrafo, su texto; el botón lleva a su pantalla en la app.
 */
export function noticeEmail(opts: { title: string; body: string; url: string; button: string; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = opts.title;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: opts.body || opts.title,
      eyebrow: 'Tus avisos',
      heading: opts.title,
      intro: opts.body ? [opts.body] : [],
      button: { label: opts.button, url: opts.url },
      fallbackLink: true,
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque tienes encendidos los avisos por correo en tu cuenta de LÜMA Pilates. Puedes apagarlos en Tu cuenta › Avisos.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

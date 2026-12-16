import type { EmailMessage } from './drivers';
import { plantillaCambioSencilla, plantillaCodigo, plantillaCuenta, type BaseDelCorreo } from './layout';
import { renderEmail } from './layout-anterior';

/*
 * Los correos que se quedan (primera crítica del panel, F8): asuntos, vistas previas y textos del dibujo (luma-docs,
 * critica-panel-2026-12-15/correos/fuente/plantillas.js, objeto CORREOS), con El boleto (`layout.ts`).
 * Coordinación con `reservas-acceso` (spec §11.5): la rama que se una segunda pasa sus correos nuevos de la alumna a
 * El boleto, aquí, con `plantillaCodigo` (un código) o `plantillaCuenta` (un enlace o un aviso de su cuenta), igual que
 * estos. Los tres de la contraseña que ya trajo A1: el código va con `plantillaCodigo`; «Creaste» y «Cambiaste» siguen
 * con «La diéresis» (`layout-anterior.ts`) hasta que El boleto tenga su dibujo aprobado.
 */
type Correo = Omit<EmailMessage, 'to'>;

/** 17 y 18: invitación al equipo y contraseña nueva (panel). */
export function accountEmail(opts: { kind: 'invite' | 'reset'; name: string; url: string } & BaseDelCorreo): Correo {
  if (opts.kind === 'invite') {
    return plantillaCuenta(
      {
        asunto: 'Ya eres parte del equipo de LÜMA',
        previa: 'Elige tu contraseña para entrar. Tienes 24 horas.',
        titulo: 'Ya eres parte del equipo',
        parrafos: [`Hola, ${opts.name}. Elige tu contraseña y entra al panel del estudio.`],
        boton: { label: 'Elegir mi contraseña', url: opts.url },
        ligaCopiar: true,
        nota: 'El botón sirve 24 horas. Si se te pasa, pide otra invitación a quien te invitó.',
      },
      opts,
    );
  }
  return plantillaCuenta(
    {
      asunto: 'Cambia tu contraseña de LÜMA',
      previa: 'Elige una nueva. Tienes 24 horas.',
      titulo: 'Elige una contraseña nueva',
      parrafos: [`Hola, ${opts.name}. Pediste cambiar tu contraseña del panel.`],
      boton: { label: 'Cambiar mi contraseña', url: opts.url },
      ligaCopiar: true,
      nota: 'El botón sirve 24 horas. Si no lo pediste, ignora este correo: tu contraseña sigue igual.',
    },
    opts,
  );
}

/** 2: a una alumna, al correo nuevo, el código para cambiar su correo en Mis datos. Sin enlace, como el de entrar. */
export function emailChangeCodeEmail(opts: { code: string; minutes: number } & BaseDelCorreo): Correo {
  return plantillaCodigo(
    {
      asunto: `${opts.code} es tu código para cambiar tu correo`,
      previa: `Escríbelo en Mis datos. Vence en ${opts.minutes} minutos.`,
      titulo: 'Tu código para cambiar tu correo',
      codigo: opts.code,
      sub: `Escríbelo en Mis datos. Vence en ${opts.minutes} minutos`,
      nota: 'Si no lo pediste, ignora este correo: tu cuenta sigue igual.',
    },
    opts,
  );
}

/** 19: al correo nuevo, confirmar que es suyo. Hasta entonces entra con el de siempre. */
export function emailChangeEmail(opts: { name: string; url: string } & BaseDelCorreo): Correo {
  return plantillaCuenta(
    {
      asunto: 'Confirma tu correo de LÜMA',
      previa: 'Con este correo vas a entrar al panel. Tienes 24 horas.',
      titulo: 'Confirma tu correo',
      parrafos: [`Hola, ${opts.name}. Con este correo vas a entrar al panel. Tu contraseña sigue igual.`],
      boton: { label: 'Confirmar mi correo', url: opts.url },
      ligaCopiar: true,
      nota: 'El botón sirve 24 horas. Si no sabes de qué se trata, ignora este correo.',
    },
    opts,
  );
}

/** 3 y 20: al correo de antes, cuando el cambio ya quedó (de la app de la alumna o del panel). No dice cuál es el nuevo. */
export function emailChangedEmail(opts: { name: string; donde?: 'panel' | 'app' } & BaseDelCorreo): Correo {
  const app = opts.donde === 'app';
  const wa = opts.footer.whatsapp;
  return plantillaCuenta(
    {
      asunto: 'Cambió el correo de tu cuenta',
      previa: app ? 'Desde hoy entras a la app con tu correo nuevo.' : 'Desde hoy entras al panel con tu correo nuevo.',
      titulo: 'Cambió tu correo',
      // Desde la app, Entrar crea la cuenta si el correo no existe: con el de antes quedaría en una cuenta vacía (lo
      // decidió el usuario el 2026-12-05, spec 2A, sección 11). El panel no crea cuentas así.
      parrafos: app
        ? [`Hola, ${opts.name}. Desde hoy entras a la app con tu correo nuevo. Si entras con este, se crea una cuenta aparte.`, 'Tus clases y tu paquete siguen igual.']
        : [`Hola, ${opts.name}. Desde hoy entras al panel con tu correo nuevo. Este ya no sirve para entrar.`],
      // Sin WhatsApp en los datos del estudio no hay a dónde escribir: ni la pregunta ni el botón (como la ayuda de antes).
      ...(wa ? { pregunta: '¿No fuiste tú?', boton: { label: 'Escribir por WhatsApp', url: wa.url } } : {}),
    },
    opts,
    { sinWhatsApp: true },
  );
}

/** 1: a la alumna, el código de 6 números para entrar. Lo pide ella en ese momento: sale siempre (no es un aviso). */
export function codeEmail(opts: { code: string; minutes: number } & BaseDelCorreo): Correo {
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  return plantillaCodigo(
    {
      asunto: `${opts.code} es tu código de LÜMA`,
      previa: `Vence en ${opts.minutes} minutos.`,
      titulo: 'Tu código para entrar',
      codigo: opts.code,
      sub: `Vence en ${opts.minutes} minutos`,
      nota: 'Si no lo pediste, ignora este correo.',
    },
    opts,
  );
}

/**
 * A una alumna: el código para crear o cambiar su contraseña (acceso, página 2, «Los correos»). Sin enlace, como el
 * de entrar. Plantilla «código» como el 2 (`codigo_correo` del dibujo): la vista previa y el renglón bajo el código son
 * la vista previa aprobada en acceso; título, asunto y nota, los de acceso.
 */
export function passwordCodeEmail(opts: { code: string; minutes: number; tiene: boolean } & BaseDelCorreo): Correo {
  const verbo = opts.tiene ? 'cambiar' : 'crear';
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  return plantillaCodigo(
    {
      asunto: `${opts.code} es tu código para tu contraseña de LÜMA`,
      previa: `Escríbelo en la app para ${verbo} tu contraseña. Vence en ${opts.minutes} minutos.`,
      titulo: 'Tu código para tu contraseña',
      codigo: opts.code,
      sub: `Escríbelo en la app para ${verbo} tu contraseña. Vence en ${opts.minutes} minutos`,
      nota: `Si no lo pediste, ignora este correo: ${opts.tiene ? 'tu contraseña sigue igual.' : 'tu cuenta sigue sin contraseña.'}`,
    },
    opts,
  );
}

// «Creaste» y «Cambiaste tu contraseña»: siguen en «La diéresis» (`layout-anterior.ts`), con los textos aprobados en
// acceso. El boleto no los dibujó, y su ficha «Cuándo» y su «Si no fuiste tú…» no tienen lugar claro en «cuenta».
type AvisoDeContrasena = { name: string; cuando: string } & BaseDelCorreo;
const hola = (name: string) => (name ? `Hola, ${name}:` : 'Hola:');
const NO_FUISTE = 'Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.';

/** A una alumna: creó su contraseña (en el alta no sale: contraseña, Decidido 9). */
export function passwordCreatedEmail(opts: AvisoDeContrasena): Correo {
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
export function passwordChangedEmail(opts: AvisoDeContrasena): Correo {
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
 * Un aviso de la bandeja de la alumna, por correo, en su versión sencilla de «cambio» (título, texto y botón a su
 * pantalla). La tarea D6 lo cambia por `avisoEmail`, que usa los datos del aviso.
 */
export function noticeEmail(opts: { title: string; body: string; url: string; button: string } & BaseDelCorreo): Correo {
  return plantillaCambioSencilla(
    { asunto: opts.title, previa: opts.body || opts.title, titulo: opts.title, parrafos: opts.body ? [opts.body] : [], boton: { label: opts.button, url: opts.url } },
    opts,
    new URL('/cuenta/avisos', opts.url).href,
  );
}

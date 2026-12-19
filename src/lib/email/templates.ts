import type { DatosAviso } from '@/lib/avisos/datos';
import { addDays, laHora, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { diaConNumero, fechaLarga } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';
import { fotoCoachUrl } from './assets';
import type { EmailMessage } from './drivers';
import { plantillaCambio, plantillaCambioSencilla, plantillaClase, plantillaCodigo, plantillaCuenta, type BaseDelCorreo } from './layout';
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
      // Para cambiarla (Tu cuenta › «Cambiarla»), el renglón aprobado el 2026-12-16: quien la pidió ya entró a su cuenta.
      nota: opts.tiene
        ? 'Si no lo pediste, alguien más entró a tu cuenta. Cambia tu contraseña en Tu cuenta: así se cierra en los demás aparatos.'
        : 'Si no lo pediste, ignora este correo: tu cuenta sigue sin contraseña.',
    },
    opts,
  );
}

/**
 * A una alumna, al correo de hoy: el código para cambiar su correo en Mis datos cuando su sesión entró con contraseña (caso
 * 15, ELECCIONES-ACCESO, 2026-12-16, con el renglón de «Si no lo pediste…» cambiado y aprobado). Sin enlace, como el de entrar.
 * Sigue en «La diéresis» (`layout-anterior.ts`), como se aprobó en acceso: El boleto no lo ha dibujado (unión U1, 2026-12-19).
 */
export function codigoCorreoDeHoyEmail(opts: { code: string; minutes: number } & BaseDelCorreo): Correo {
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

/** «hoy», «mañana» o «el viernes 18», según el día en que sale el correo (no el día en que se escribió el aviso). */
function cuandoEs(fecha: string, hoy: string): { es: string; de: string } {
  if (fecha === hoy) return { es: 'hoy', de: 'de hoy' };
  if (fecha === addDays(hoy, 1)) return { es: 'mañana', de: 'de mañana' };
  return { es: `el ${diaConNumero(fecha)}`, de: `del ${diaConNumero(fecha)}` };
}

/** El renglón grande de una clase o reserva cancelada (DIBUJO-correos.md §4, «Casos que no se dibujaron»). */
function renglonDeCancelada(d: Extract<DatosAviso, { tipo: 'clase_cancelada' | 'reserva_cancelada' }>): string {
  if (d.tipo === 'clase_cancelada') {
    // Si ya la había cancelado tarde, se le devolvió lo que le costó; si estaba en pie, como el aviso de siempre.
    if (d.tarde) return d.ilimitado ? 'Puedes reservar otra clase ese día.' : 'Te devolvimos la clase a tu paquete.';
    return 'La clase regresó a tu paquete.';
  }
  if (!d.tarde) return d.ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresó a tu paquete.';
  if (!d.ilimitado) return 'Ya era tarde para cancelarla: la clase sí se usó.';
  return d.tardeGasta ? 'Cuenta como tu clase de ese día.' : 'Puedes reservar otra clase ese día.';
}

/** Lo del aviso que usa su correo: de la fila de `student_notification`. */
export type AvisoParaCorreo = { kind: string; title: string; body: string };

/**
 * 4 a 7: un aviso de la bandeja de la alumna, por correo. Con sus `datos` (`src/lib/avisos/datos.ts`), El boleto de su
 * clase; sin ellos (un aviso de antes del despliegue) o con datos de otro tipo, la versión sencilla de «cambio», con su
 * título, su texto y su botón. `url`: a dónde lleva el aviso en la app (`appLink`); las demás ligas salen de ahí.
 * `now`: la hora en que sale, para «hoy» y «mañana».
 */
export function avisoEmail(o: { aviso: AvisoParaCorreo; datos: DatosAviso | null; url: string; button: string; now: Date } & BaseDelCorreo): Correo {
  const enApp = (ruta: string) => new URL(ruta, o.url).href;
  const avisosUrl = enApp('/cuenta/avisos');
  const d = o.datos;
  if (!d || d.tipo !== o.aviso.kind) {
    const { title, body } = o.aviso;
    return plantillaCambioSencilla({ asunto: title, previa: body || title, titulo: title, parrafos: body ? [body] : [], boton: { label: o.button, url: o.url } }, o, avisosUrl);
  }
  const inicio = new Date(d.clase.inicio);
  const fecha = studioDate(inicio);
  const hora = studioTime(inicio);
  const { es, de } = cuandoEs(fecha, studioDate(o.now));
  const clase = { dia: capitalizar(fechaLarga(fecha)), hora: timeLabel(hora) };
  const coach = { nombre: d.clase.coach.nombre, fotoUrl: d.clase.coach.fotoId ? fotoCoachUrl(o.assetsBase, d.clase.coach.fotoId) : null };
  const misClases = { label: 'Ver mis clases', url: enApp('/mis-clases') };
  const otrasClases = { label: 'Ver otras clases', url: enApp('/') };
  switch (d.tipo) {
    case 'recordatorio':
      return plantillaClase(
        { asunto: `Tu clase es ${es} a ${laHora(hora)}`, previa: `Con ${coach.nombre}, en el reformer ${d.reformer}.`, titulo: `Tu clase es ${es}`, ...clase, coach, reformer: d.reformer, boton: misClases },
        o,
        avisosUrl,
      );
    case 'clase_movida': {
      // El dibujo no enseña el reformer aquí: se guarda en `datos` y no se pinta.
      const antes = studioTime(new Date(d.antes));
      return plantillaCambio(
        {
          asunto: `Tu clase ${de} ahora es a ${laHora(hora)}`,
          previa: `Antes era a ${laHora(antes)}. Si no te queda, cancélala sin costo.`,
          titulo: 'Tu clase cambió de hora',
          ...clase,
          antes: timeLabel(antes),
          coach,
          parrafo: 'Si no te queda, cancélala sin costo.',
          boton: misClases,
        },
        o,
        avisosUrl,
      );
    }
    case 'clase_cancelada': {
      const renglon = renglonDeCancelada(d);
      return plantillaCambio(
        { asunto: `Cancelamos tu clase ${de}, ${clase.hora}`, previa: renglon, titulo: 'Cancelamos tu clase', ...clase, cancelada: true, renglon, mensaje: d.mensaje, boton: otrasClases },
        o,
        avisosUrl,
      );
    }
    case 'reserva_cancelada': {
      const renglon = renglonDeCancelada(d);
      const sinLugar = d.version === 'sin_lugar';
      return plantillaCambio(
        {
          asunto: `Cancelamos tu reserva ${de}, ${clase.hora}`,
          previa: sinLugar ? `Un reformer dejó de usarse. ${renglon}` : renglon,
          titulo: 'Cancelamos tu reserva',
          ...clase,
          cancelada: true,
          renglon,
          ...(sinLugar ? { parrafo: 'Un reformer dejó de usarse y ya no quedó lugar para ti en esa clase.' } : {}),
          boton: otrasClases,
        },
        o,
        avisosUrl,
      );
    }
  }
}

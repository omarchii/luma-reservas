import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { emailAssetsBase } from '@/lib/email/assets';
import type { EmailMessage } from '@/lib/email/drivers';
import { plantillaCuenta } from '@/lib/email/layout';
import { fechaLarga } from '@/lib/fechas-es';

/** Lo que se dice de una falla. Todo ya pasó por `falla.ts`: aquí no llega nada de una persona. */
export type FallaDelCorreo = { modulo: string; tipo: string; codigo: string | null; lugar: string | null; ruta: string | null; veces: number; ultima: Date };

/** Cuántas se detallan; las demás solo se cuentan. */
const DETALLE = 10;

const renglon = (f: FallaDelCorreo) =>
  [
    f.modulo,
    [f.tipo, f.codigo].filter(Boolean).join(' '),
    f.lugar,
    f.ruta && `en ${f.ruta}`,
    `${f.veces} ${f.veces === 1 ? 'vez' : 'veces'}, la última el ${fechaLarga(studioDate(f.ultima))} a las ${timeLabel(studioTime(f.ultima))} de Cancún`,
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * El aviso para quien programa (texto interno), con la plantilla «Cuenta» que ya existe. El pie va sin los datos del estudio:
 * leerlos de la base al avisar de una falla sería otra falla.
 */
export function correoDeFallas(fallas: readonly FallaDelCorreo[], opts: { ultimoDelDia: boolean }): Omit<EmailMessage, 'to'> {
  const primera = fallas[0]!;
  const mas = fallas.length - 1;
  const sobran = fallas.length - DETALLE;
  return plantillaCuenta(
    {
      asunto: `Falla en el sistema: ${primera.modulo}${mas > 0 ? ` y ${mas} más` : ''}`,
      previa: `${primera.modulo}: ${[primera.tipo, primera.codigo].filter(Boolean).join(' ')}`,
      titulo: fallas.length === 1 ? 'Falló algo en el sistema' : 'Fallaron varias cosas en el sistema',
      parrafos: [
        ...fallas.slice(0, DETALLE).map(renglon),
        ...(sobran > 0 ? [`Y ${sobran} ${sobran === 1 ? 'falla' : 'fallas'} más.`] : []),
        'El detalle está en Railway › app › Logs, a esa hora.',
      ],
      nota: opts.ultimoDelDia
        ? 'Es el último correo de hoy: ya no saldrán más hoy, hasta las 7:00 PM de Cancún. Lo que falle mientras se ve en /api/salud/relojes y en Logs.'
        : 'La misma falla no se repite antes de 6 horas.',
    },
    { footer: {}, assetsBase: emailAssetsBase() },
  );
}

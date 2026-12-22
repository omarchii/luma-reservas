import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { emailAssetsBase } from '@/lib/email/assets';
import type { EmailMessage } from '@/lib/email/drivers';
import { plantillaCuenta } from '@/lib/email/layout';
import { fechaLarga } from '@/lib/fechas-es';
import type { Registro } from './cuenta';

/** Cuántas se detallan; las demás solo se cuentan. */
const DETALLE = 10;

const renglon = (f: Registro) => {
  const ultima = new Date(f.ultima);
  return [
    f.modulo,
    [f.tipo, f.codigo].filter(Boolean).join(' '),
    [f.lugar, f.donde && `anotado en ${f.donde}`].filter(Boolean).join(', '),
    f.ruta && `en ${f.ruta}`,
    `${f.veces} ${f.veces === 1 ? 'vez' : 'veces'}, la última el ${fechaLarga(studioDate(ultima))} a las ${timeLabel(studioTime(ultima))} de Cancún`,
  ]
    .filter(Boolean)
    .join(' · ');
};

/**
 * El aviso para quien programa (texto interno), con la plantilla «Cuenta» que ya existe. El pie va sin los datos del estudio:
 * leerlos de la base al avisar de una falla sería otra falla.
 */
export function correoDeFallas(todas: readonly Registro[], opts: { ultimoDelDia: boolean }): Omit<EmailMessage, 'to'> {
  // Lo importante primero: es lo que se detalla. El orden y el texto salen solo de las fallas: un reintento debe mandar
  // exactamente lo mismo, y Postgres devuelve las claves de un jsonb en otro orden.
  const orden = (f: Registro) => [f.importante ? 0 : 1, f.desde, f.modulo, f.lugar, f.donde, f.tipo, f.codigo, f.ruta].join('|');
  const fallas = [...todas].sort((a, b) => (orden(a) < orden(b) ? -1 : 1));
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
        ? 'Es el último correo de hoy: ya no saldrán más hoy, hasta las 7:00 PM de Cancún. Lo que falle mientras se ve en /api/salud/avisos y en Logs.'
        : 'La misma falla no se repite antes de 6 horas.',
    },
    { footer: {}, assetsBase: emailAssetsBase() },
  );
}

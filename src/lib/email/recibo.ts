import { conCentavos, fechaYHora } from '@/components/alumna/recibos/formato';
import { CORREO_RECIBO, RECIBO } from '@/lib/alumna/compra-textos';
import type { ArmarCorreoRecibo } from '@/lib/compra/correo-recibo';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { plantillaRecibo, type BaseDelCorreo } from './layout';

/*
 * El correo del recibo (compra de la alumna, T7; dibujo `p-cor`, DIBUJO-p punto 14). Sale una vez, al quedar pagada una compra
 * en línea (`mandarRecibosPendientes`, paso `recibos` del reloj de pagos). Con la plantilla vigente «El boleto» y sin
 * «¿Algo no cuadra?» (respuesta 4 del usuario): de lo dibujado salen también la etiqueta «Tu compra», la firma y el renglón
 * «Recibes este correo…» del pie, que El boleto ya no lleva (`LO_QUE_SALE`). Textos de `CORREO_RECIBO` y `RECIBO` (T1).
 */

/** «Tarjeta terminada en 4242», si el recibo guardó sus últimos 4 (como el recibo de la app y el PDF). Otras formas no tienen texto en el dibujo. */
function comoPago(s: ReciboSnapshot): string | null {
  const tarjeta = s.pagos.find((p) => p.ultimos4);
  return tarjeta?.ultimos4 ? RECIBO.tarjeta(tarjeta.ultimos4) : null;
}

/** Con `base` (el pie del estudio y los logos) leída una vez por vuelta del reloj, arma el correo de cada recibo. */
export function armarCorreoRecibo(base: BaseDelCorreo): ArmarCorreoRecibo {
  return ({ snapshot: s, liga, correo, nombre, emitido, clases, vigenciaDias }) => {
    const R = CORREO_RECIBO.renglones;
    const filas: [string, string | null][] = [
      [R.folio, s.folio],
      [R.fecha, fechaYHora(emitido)],
      [R.paquete, s.renglones.map((x) => x.nombre).join(', ')],
      [R.vigencia, vigenciaDias === null ? null : RECIBO.vigencia(vigenciaDias)],
      [R.pagaste, comoPago(s)],
      [R.total, `${conCentavos(s.totalCents)} ${RECIBO.renglones.moneda}`],
    ];
    // Con una clase o el Ilimitado el saludo no tiene dibujo (T1: null): se quita, no se escribe otro.
    const saludo = CORREO_RECIBO.gracias(nombre.trim(), clases);
    // El Ilimitado no tiene asunto dibujado: va el título del correo, «Tu recibo».
    const asunto = CORREO_RECIBO.asunto(clases) ?? CORREO_RECIBO.titulo;
    const listo = plantillaRecibo(
      {
        asunto,
        previa: saludo ?? '',
        titulo: CORREO_RECIBO.titulo,
        saludo,
        ficha: filas.filter((f): f is [string, string] => f[1] !== null),
        verlo: { ...CORREO_RECIBO.verlo, url: liga },
      },
      base,
    );
    return { to: correo, ...listo };
  };
}

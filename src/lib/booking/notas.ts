/*
 * Notas fijas de `credit_movement` que la app de la alumna lee para decir algo distinto del renglón de siempre. Viven
 * aquí, neutrales, para que la app de la alumna no dependa de `src/lib/equipo`.
 */

/** El `ajuste` que cierra las clases sin usar de un paquete vencido al devolverle una (devolver con el paquete vencido). */
export const SIN_USAR_VENCIDO = 'Clases sin usar del paquete vencido';

/**
 * La `clase_cancelada` que le regresa la clase a quien se quedó sin lugar porque un reformer salió de uso: la clase sigue,
 * lo que canceló el estudio fue su reserva. Los dos historiales la leen para no decir que se canceló la clase entera.
 * No cambiar el texto: está guardado en la base y los historiales lo comparan.
 */
export const NOTA_SIN_LUGAR = 'Un reformer salió de uso y su clase se quedó sin lugar';

/**
 * La `clase_cancelada` de una reserva que se canceló con su paquete: la venta se anuló, o pasó a otra alumna (3c). La clase
 * sigue. No cambiar el texto: está guardado en la base y los historiales lo comparan.
 */
export const NOTA_VENTA_ANULADA = 'Se anuló la venta de su paquete';

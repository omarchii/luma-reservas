/** La página pública del estudio. Con NEXT_PUBLIC_WEB_URL se apunta a otra (por ejemplo, en pruebas). */
export const SITE_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';

/** Cómo se escribe la dirección para leerla: sin "https://" ni la barra del final, por ejemplo "lumapilates.mx". */
export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');

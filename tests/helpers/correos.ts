/** La vista previa oculta de un correo: el renglón que enseña el buzón, sin el relleno. */
export const previaDe = (html: string) => /mso-hide:all;">([\s\S]*?) &#847;/.exec(html)?.[1] ?? '';

/** Los tamaños de letra del cuerpo, sin el <head>, sin la vista previa (1 px, oculta) y sin los renglones de aire (0). */
export const letrasDe = (html: string) =>
  [...html.slice(html.indexOf('</div>')).matchAll(/font-size:(\d+)px/g)].map((m) => Number(m[1])).filter((n) => n > 0);

/** Lo que ya no lleva ningún correo (DIBUJO-correos.md §4): la despedida y lo de «La diéresis». */
export const LO_QUE_SALE = ['Nos vemos en el estudio', 'El equipo de LÜMA', 'Qué gusto tenerte', '¿Algo no cuadra?', 'Recibes este correo', 'Tus avisos'];

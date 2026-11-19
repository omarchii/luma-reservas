// Solo el tipo, para que la base de los correos compile. La Task 1 completa este archivo
// (con loadEmailFooter) y al unir las ramas se queda su versión.
export type EmailFooter = { direccion?: string; mapa?: string; whatsapp?: { texto: string; url: string }; instagram?: { texto: string; url: string } };

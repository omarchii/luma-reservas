# Correos del sistema: diseño y entrega

Fecha: 2026-11-19. Estado: diseño aprobado por el usuario en la conversación. Sale de B3 de 1D (puesta en marcha): la primera invitación real llegó a no deseado de Outlook y se veía pobre.

## Problema

1. **No deseado.** El encabezado de la invitación de prueba en Outlook da `spf=pass`, `dkim=pass` (d=lumapilates.mx), `dmarc=pass` y `compauth=pass`, pero `SCL:5` y `RF:JunkEmail`. Tiene `BCL:0`, así que no lo trata como masivo. La autenticación está bien. El problema es el contenido y la reputación:
   - El dominio es nuevo enviando.
   - El correo es un párrafo con un botón hacia `.../reset-password/...` en un subdominio recién creado, que es el patrón del phishing.
   - No tiene logo, ni pie, ni dirección física.
   - Sale de `no-responder@`, en un dominio que no recibe correo (no tiene MX).
2. **Presentación.** Todo lo que ven las alumnas y el equipo es la carta de presentación del estudio. El correo actual es texto con un botón.

## Decisiones

| Tema | Decisión |
|---|---|
| Diseño | Propuesta **"La diéresis"** (hecha con Fable), elegida entre dos en el artifact https://claude.ai/artifact/AqZS7FK5UySRMvDM3w6ZV8. Es una hoja de papelería marfil alineada a la izquierda, con Young Serif y Outfit (respaldo Georgia y Arial), y los puntos de la Ü como único adorno. El modo oscuro tiene paleta propia y logo marfil. |
| Forma | Una sola columna de 600 px también en computadora. Dentro de la columna, los datos pueden ir en dos mitades que se apilan en el celular. |
| Qué se programa ahora | La base compartida y los 3 correos del equipo: invitación, cambio de contraseña y aviso técnico del token de GitHub. Cada uno con versión HTML y versión en texto simple. |
| Correos de alumnas | Los 8 diseños (bienvenida, reserva confirmada, recordatorio, cancelación, clase cancelada por el estudio, lugar disponible, recibo y paquete por vencer) se guardan en el repo como referencia aprobada, en `docs/correos/la-dieresis/`. Se programan en los sub-proyectos 2 a 4 sobre esta misma base. |
| Textos | Se corrigen los errores de hecho; por ejemplo, el aviso técnico es del token de GitHub, no de Cloudflare. **No son definitivos**: se confirman con la clienta en la revisión antes de la entrega (ver `luma\HOJA-DE-RUTA.md`, "Revisión con la clienta"). |
| Datos del pie | Dirección, enlace del mapa, WhatsApp e Instagram salen de la última publicación, que es lo mismo que muestra la web. Si todavía no hay publicación, salen de los ajustes guardados. Nada de esto queda fijo en el código. Si falta un dato, su línea no aparece. |
| Logo | PNG transparente en versión carbón y marfil, servido por el propio sistema en `/correo/logo-carbon.png` y `/correo/logo-marfil.png`, con URL absoluta a partir de `BETTER_AUTH_URL`. Viaja con el código, así que no hay que subir nada a mano. |
| Remitente | `LÜMA Pilates <hola@lumapilates.mx>` (variable `EMAIL_FROM` en Railway). No lleva *Responder a* aparte: las respuestas llegan a `hola@`. |
| Buzón de `hola@` | Cloudflare Email Routing, gratis. Por ahora reenvía a `omar.chi.dev@outlook.com`, que es el correo de pruebas del desarrollador. En la entrega se cambia al buzón del estudio. Activarlo agrega MX en la raíz y cambia el SPF de la raíz (hoy `v=spf1 -all`) al que pida Cloudflare. DMARC (`p=reject`) y los registros de Resend no se tocan. Lo hace el usuario en Cloudflare, paso a paso. |

## Cómo queda armado

- `src/lib/email/layout.ts`: la base. Recibe asunto, texto de vista previa, saludo, párrafos, botón (texto y URL), nota secundaria, despedida y los datos del pie, y devuelve `{ html, text }`.
  - El HTML se arma con tablas, estilos en línea y un `<style>` solo para fuentes, celular y modo oscuro, como en la propuesta.
  - Todo texto que venga de datos se escapa. El texto simple se arma con las mismas piezas.
- `src/lib/email/templates.ts`: `accountEmail` y `tokenEmail` cambian por dentro para usar la base. Su firma solo suma los datos del pie.
- `src/lib/email/footer.ts` (o equivalente): lee los datos del pie como se describe en Decisiones.
- `public/correo/`: los dos PNG del logo.
- Los llamadores (`auth.ts`, `invite.ts`, `maintenance/run.ts`) pasan los datos del pie.

## Errores

- Si no se pueden leer los datos del pie, el correo sale sin esas líneas. Nunca falla el envío por el pie.
- El envío sigue igual: si Resend responde con error, se lanza como hoy.

## Pruebas

- **Automáticas:** cada correo lleva el texto de vista previa, el nombre escapado, el enlace del botón, el pie con los datos y la versión en texto con el enlace completo. Sin datos del pie, no aparecen sus líneas. El HTML no contiene `<script>` ni SVG.
- **Revisión visual:** se renderizan los 3 correos con datos reales, en claro y oscuro, a 600 px y 375 px.
- **En vivo** (después del despliegue, con Email Routing activo y `EMAIL_FROM` cambiado):
  - Mandar una invitación a Outlook (`omar.chi.dev@outlook.com`) y otra a un Gmail.
  - Anotar si llegan a la bandeja de entrada o a no deseado, con el `SCL` del encabezado.
  - Probar que una respuesta a `hola@` llega al buzón de pruebas.

## Fuera de este trabajo

- Programar los correos de alumnas: sub-proyectos 2 a 4.
- Cambiar el destino de `hola@` al estudio: en la entrega.
- Botón con esquinas redondas en Outlook de escritorio (VML): no se hace, porque ahí sale cuadrado y funciona igual.

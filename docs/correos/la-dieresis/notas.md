# Propuesta de correos LÜMA: "La diéresis"

## Concepto

Cada correo es una hoja de papelería del estudio, no una notificación: fondo marfil, una sola tarjeta clara y texto alineado a la izquierda, como una carta.
El dato que importa se compone como una hoja de calendario: el día en grande con Young Serif y la hora al lado, para leerlo en 3 segundos sin buscarlo en un párrafo.
El único adorno sale del logo: los dos puntos de la Ü. Abren cada etiqueta, cierran el correo antes del pie y cuentan las clases del paquete (un punto por clase, llenos los que quedan).
No hay fotos, íconos ni franjas de color; lo premium viene del espacio, la tipografía y el tono.
Cada correo cierra con una despedida escrita por personas ("Nos vemos en el estudio, el equipo de LÜMA") y con la misma línea de ayuda por WhatsApp.
El modo oscuro tiene su propia paleta cálida (carbón café, texto marfil, botón terracota claro con texto oscuro) y usa el logo marfil.
El aviso técnico usa la misma base sin puntos ni despedida, para que se note que es interno.

## Decisiones de diseño

- **Colores.** Marfil `#f9f3e8` de fondo y dentro de las fichas; tarjeta `#fffdf8` con borde `#eadfce`; texto carbón `#2c2c2c`; texto secundario `#6b625b`. El botón y los textos de acento usan la tierra oscura `#9c5449` porque `#b2665a` con texto claro da 4.25:1 y no alcanza el mínimo; `#b2665a` queda solo en los puntos decorativos. Contrastes medidos: carbón sobre tarjeta 13.7:1, secundario 5.4 a 5.9:1, acento 5.0 a 5.5:1, botón 5.5:1. En oscuro todo queda arriba de 6.9:1.
- **Sin blanco ni negro puros**, porque Apple Mail los invierte por su cuenta.
- **Tipografía.** Cuerpo de 17 px con interlínea de 27 px; pie de 14 px; títulos de 32 px (27 px en teléfono). Con el respaldo (Georgia y Arial) el diseño se sostiene porque no depende de pesos especiales. Hay un bloque condicional para Outlook de escritorio que fija Georgia y Arial; sin él, Outlook cambia todo a Times New Roman cuando no puede cargar la fuente web.
- **Un solo botón por correo**, de 56 px de alto, pegado a la izquierda en escritorio y de ancho completo en teléfono. Fondo en la celda y padding en el enlace; en Outlook de escritorio sale con esquinas rectas.
- **Fechas absolutas además de los plazos.** "Vence en 24 horas" se acompaña de "viernes 20 de noviembre, 11:30 a.m."; "12 horas antes" de "lunes 23 de noviembre a las 7:00 p.m."; "30 minutos" de "antes de las 2:45 p.m.".
- **Contador de clases** con puntos y siempre con el texto al lado ("Te quedan 7 de 8 clases"); los puntos están ocultos para lectores de pantalla y el color nunca es el único aviso.
- **Correos de contraseña e invitación** incluyen la dirección escrita como respaldo del botón.
- **Pie** con dirección física, mapa, WhatsApp, Instagram, web y la razón por la que llega el correo, distinta en cada uno.
- **Técnica.** Tablas con `role="presentation"`, estilos en línea, 600 px de ancho máximo, tabla fantasma para Outlook, `lang="es-MX"`, preheader oculto con relleno. El `<style>` solo trae fuentes, pantalla chica y modo oscuro (`prefers-color-scheme`, `[data-ogsc]`, `[data-ogsb]`). Cada archivo pesa de 14 a 18 KB, lejos del corte de Gmail a 102 KB.
- **Logo.** 160 × 69 px, los dos dentro del mismo enlace; el marfil está oculto y se muestra en oscuro, y queda fuera de Outlook de escritorio con un comentario condicional.

## Asuntos y texto de vista previa

El asunto de cada correo es el `<title>` del archivo. Remitente: `LÜMA Pilates <hola@lumapilates.mx>`.

| Archivo | Asunto |
|---|---|
| 01-invitacion.html | Ximena te invitó al equipo de LÜMA |
| 02-contrasena.html | Elige tu contraseña nueva de LÜMA |
| 03-aviso-tecnico.html | Aviso: el botón Publicar deja de funcionar en 30 días |
| 04-bienvenida.html | Te damos la bienvenida a LÜMA |
| 05-reserva-confirmada.html | Tu clase está confirmada: martes 24 de noviembre, 7:00 a.m. |
| 06-recordatorio.html | Mañana tienes clase: martes, 7:00 a.m., con Gaby |
| 07-cancelacion.html | Cancelaste tu clase del martes 24 de noviembre |
| 08-clase-cancelada-estudio.html | Tuvimos que cancelar tu clase del martes 24 de noviembre |
| 09-lugar-disponible.html | Se liberó un lugar: jueves 26, 6:00 p.m., con Ximena |
| 10-compra-paquete.html | Tu recibo: Paquete 12 clases, folio LUMA-000123 |
| 11-paquete-por-vencer.html | Te quedan 2 clases y tu paquete vence en 5 días |

## Qué se revisó y qué no

- Revisado: cierre de etiquetas, estilos en línea en cada elemento, enlaces `https`, contraste calculado, y capturas en Chrome a 600 px y 375 px, en claro y oscuro.
- No revisado: clientes de correo reales. Falta probar en Gmail (web y app), Outlook de escritorio, Outlook.com y Apple Mail antes de decidir.

## Supuestos y pendientes

- **IVA en el recibo.** El desglose supone que los $2,200 ya incluyen 16 % de IVA ($1,896.55 + $303.45). Hay que confirmarlo con el estudio; si no desglosan IVA, se quitan esas dos filas.
- **Aviso técnico.** El brief no dice por qué deja de funcionar Publicar. Supuse que vence el permiso de Cloudflare que reconstruye la web; los 3 pasos, la fecha (19 de diciembre de 2026) y el "te lo recordaremos 7 días antes" son de ejemplo.
- **Datos de ejemplo inventados:** alumna Sofía, integrante Andrea, quien invita es Ximena, horas de vencimiento (11:30 a.m., 2:45 p.m.), vencimiento del paquete de 8 clases (domingo 13 de diciembre de 2026), códigos de los enlaces y la mención del café en UMAMI en la bienvenida.
- **Motivo de la cancelación.** El correo 08 dice "Gaby se enfermó". Conviene que el estudio decida si quiere dar el motivo o solo decir que la coach no podrá dar la clase.
- **Gmail en modo oscuro** no respeta `prefers-color-scheme`: invierte los colores por su cuenta y no cambia el logo. El logo carbón puede perder contraste ahí. Solución para producción: exportar el logo carbón con un contorno marfil fino.
- **Rutas del logo.** Son relativas (`../logo-carbon.png`) para la maqueta; al enviar deben ser direcciones `https` públicas.
- **Entregabilidad.** El diseño ayuda, pero lo que saca los correos de no deseado en Outlook es configurar SPF, DKIM y DMARC del dominio lumapilates.mx, que `hola@lumapilates.mx` reciba respuestas y mandar también la versión en texto plano.
- **Archivo extra.** `_generar.py` produce los 11 archivos desde la misma base; no es parte de la entrega y se puede borrar.

## Fuentes

- Litmus, modo oscuro: https://www.litmus.com/blog/coding-emails-for-dark-mode — metas `color-scheme`, `[data-ogsc]` y `[data-ogsb]` con prefijo en cada selector, los dos logos dentro de un enlace, evitar blanco y negro puros.
- Parcel, guía de modo oscuro: https://parcel.io/guides/dark-mode — patrón de mostrar y ocultar imagen, condicional `!mso` para el logo oscuro, Gmail invierte sin dejar controlar, evitar tonos medios.
- Can I email, `prefers-color-scheme`: https://www.caniemail.com/features/css-at-media-prefers-color-scheme/ — Yahoo no lo soporta; Outlook.com agrega sus propios atributos.
- Litmus, botones a prueba de balas: https://www.litmus.com/blog/a-guide-to-bulletproof-buttons-in-email-design — técnica de padding y borde con fondo en la celda, esquinas rectas en Outlook, alto táctil de 42 a 72 px.
- Litmus, correos accesibles: https://www.litmus.com/blog/ultimate-guide-accessible-emails — `role="presentation"`, `lang`, encabezados reales, interlínea de 1.5, texto a la izquierda, enlaces descriptivos, no depender del color.
- Ohio State, accesibilidad de correo: https://marketing.osu.edu/communities/email-community/email-accessibility — mínimo de 14 px, interlínea amplia y lectura con zoom al 200 %.
- Microsoft, requisitos para remitentes de Outlook: https://techcommunity.microsoft.com/blog/microsoftdefenderforoffice365blog/strengthening-email-ecosystem-outlook%E2%80%99s-new-requirements-for-high%E2%80%90volume-senders/4399730 — SPF, DKIM y DMARC, remitente válido que reciba respuestas, asuntos honestos.
- Suped, transaccionales en no deseado: https://www.suped.com/learn/email-deliverability/why-are-my-transactional-emails-going-to-the-junk-folder-and-what-can-i-do-about-it — separar transaccional de promocional y revisar encabezados reales.
- Nielsen Norman Group, correo transaccional: https://www.nngroup.com/articles/state-transactional-email/ — lo importante primero, asunto y vista previa útiles, nada de promoción, responder sin obligar a entrar a la cuenta.
- Email Love, confirmación de pedido de Aesop: https://emaillove.com/email-inspiration-from-aesop-31 — referencia boutique: fondo blanco roto cálido, tipografía sobria y mucho aire.
- Xola, confirmaciones de reserva: https://www.xola.com/articles/10-great-booking-confirmation-emails/ — todos los datos de la reserva en el correo, mapa, qué llevar y tono acorde a la marca.
- Zoho ZeptoMail, confirmación de reserva: https://www.zoho.com/zeptomail/articles/booking-confirmation-email.html — lenguaje llano en lugar de términos de cobranza. Lo conocí por el resumen del buscador; no abrí la página.

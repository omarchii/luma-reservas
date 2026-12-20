import type { EmailFooter } from './footer';

/**
 * La base anterior de los correos: diseño "La diéresis" (docs/correos/la-dieresis/). El boleto (`layout.ts`, primera
 * crítica del panel, F8) la reemplaza; aquí quedan solo «Creaste tu contraseña» y «Cambiaste tu contraseña»
 * (`templates.ts`), que no tienen dibujo en El boleto. Se borra cuando se dibujen, se aprueben y pasen a `plantillaCuenta`.
 * El marcado sale de 01-invitacion.html; sin despedida sigue 03-aviso-tecnico.html (correo interno).
 * Cada pieza es una función chica para que los correos de alumnas sumen piezas nuevas sin reescribir la base.
 */
export type EmailInput = {
  /** Asunto: va en <title>. */
  subject: string;
  /** Texto de vista previa, oculto al inicio del correo. */
  preheader: string;
  /** Etiqueta corta sobre el titular, por ejemplo "Invitación al equipo". */
  eyebrow: string;
  heading: string;
  /** Párrafos antes del botón. Texto plano: se escapa. */
  intro: string[];
  button?: { label: string; url: string };
  /** Filas etiqueta / valor (la "ficha"). */
  details?: { label: string; value: string }[];
  /** Párrafos después de la ficha. */
  after?: string[];
  /** Muestra "Si el botón no abre, copia y pega esta dirección…" con la URL del botón. */
  fallbackLink?: boolean;
  /** Línea de ayuda en negritas antes del enlace de WhatsApp. Si no hay WhatsApp en el pie, no aparece. */
  help?: string;
  /** Despedida en serif + "El equipo de LÜMA". Sin despedida (correo interno), tampoco van los puntos. */
  signoff?: string;
  /** Por qué recibe el correo. */
  reason: string;
  footer: EmailFooter;
  /** Base absoluta de los logos, por ejemplo "https://app.lumapilates.mx/correo". */
  assetsBase: string;
};

// Fija a propósito, sin NEXT_PUBLIC_WEB_URL (src/lib/site-url.ts): un correo sale de la bandeja de alguien y
// siempre debe llevar a la web real, aunque se haya mandado desde un panel de pruebas.
const WEB = { texto: 'lumapilates.mx', url: 'https://lumapilates.mx' };
const SIGNATURE = 'El equipo de LÜMA';

const SANS = "font-family:Outfit, 'Helvetica Neue', Arial, sans-serif;mso-line-height-rule:exactly;";
const SERIF = "font-family:'Young Serif', Georgia, 'Times New Roman', serif;";

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Solo https, http, mailto y tel. Cualquier otro esquema, o lo que no se pueda leer, queda en "#". */
export function safeUrl(u: string): string {
  try {
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(u).protocol) ? u : '#';
  } catch {
    return '#';
  }
}

/** Para el texto simple: "etiqueta: url", o solo la etiqueta si la URL se rechazó. */
function textLink(label: string, url: string): string {
  return safeUrl(url) === '#' ? label : `${label}: ${url}`;
}

/** Texto de datos con saltos de línea: se escapa y cada salto queda como <br>. */
function escLines(s: string): string {
  return esc(s).replace(/\r?\n/g, '<br>');
}

function spacer(px: number): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="${px}" style="height:${px}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

/** Párrafo de cuerpo (17/27, carbón). `word-break`: una liga larga que escriba el equipo baja de renglón en vez de ensanchar el correo. */
function para(content: string, marginBottom: number): string {
  return `<p class="t-ink" style="margin:0 0 ${marginBottom}px 0;${SANS}font-size:17px;line-height:27px;font-weight:400;color:#2c2c2c;word-break:break-word;">${content}</p>`;
}

/** Párrafo chico (16/24). */
function small(content: string, cls: 't-ink' | 't-soft', marginBottom: number): string {
  const color = cls === 't-ink' ? '#2c2c2c' : '#6b625b';
  return `<p class="${cls}" style="margin:0 0 ${marginBottom}px 0;${SANS}font-size:16px;line-height:24px;font-weight:400;color:${color};">${content}</p>`;
}

function accentLink(url: string, label: string): string {
  return `<a class="t-accent" href="${esc(safeUrl(url))}" target="_blank" style="color:#9c5449;font-weight:500;text-decoration:underline;">${label}</a>`;
}

function footerLink(url: string, label: string): string {
  return `<a href="${esc(safeUrl(url))}" class="t-soft" target="_blank" style="color:#6b625b;text-decoration:underline;">${label}</a>`;
}

const PREHEADER_FILL = '&#847;&zwnj;&nbsp;'.repeat(90);

function head(subject: string): string {
  return `<!doctype html>
<html lang="es-MX" dir="ltr" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="x-ua-compatible" content="ie=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<!--[if mso]>
<xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
<style>
  td, th, div, p, a, h1, h2, span, strong { font-family: Arial, sans-serif !important; }
  .serif, .serif * { font-family: Georgia, 'Times New Roman', serif !important; }
</style>
<![endif]-->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600&amp;family=Young+Serif&amp;display=swap" rel="stylesheet">
<style>
  /* Solo fuentes, pantallas chicas y modo oscuro. Todo lo demás va en línea. */
  :root { color-scheme: light dark; supported-color-schemes: light dark; }

  @media (max-width: 600px) {
    .wrap { padding: 20px 10px 32px 10px !important; }
    .px { padding-left: 22px !important; padding-right: 22px !important; }
    .card { padding-top: 30px !important; padding-bottom: 28px !important; }
    .h1 { font-size: 27px !important; line-height: 34px !important; }
    .ficha { padding: 18px 16px 18px 16px !important; }
    .btn-t { width: 100% !important; }
    .btn-a { display: block !important; padding-left: 12px !important; padding-right: 12px !important; }
    .lbl { width: 96px !important; }
  }

  @media (prefers-color-scheme: dark) {
    .bg-page { background-color:#1d1a18 !important; }
    .bg-card { background-color:#292522 !important; }
    .bg-ficha { background-color:#1d1a18 !important; }
    .bg-tile { background-color:#292522 !important; }
    .bd { border-color:#3f3833 !important; }
    .t-ink { color:#f3ecdf !important; }
    .t-soft { color:#c4b9ab !important; }
    .t-accent { color:#e6ab9e !important; }
    .t-dot { color:#dfa093 !important; }
    .t-dot-off { color:#5a504a !important; }
    .btn-td { background-color:#dfa093 !important; }
    .btn-a { background-color:#dfa093 !important; }
    .btn-a { color:#1d1a18 !important;border-color:#dfa093 !important; }
    .logo-light { display:none !important; }
    .logo-dark { display:block !important;width:160px !important;height:69px !important;max-height:none !important; }
  }

  /* Outlook.com y la app de Outlook */
  [data-ogsb] .bg-page { background-color:#1d1a18 !important; }
  [data-ogsb] .bg-card { background-color:#292522 !important; }
  [data-ogsb] .bg-ficha { background-color:#1d1a18 !important; }
  [data-ogsb] .bg-tile { background-color:#292522 !important; }
  [data-ogsc] .bd { border-color:#3f3833 !important; }
  [data-ogsc] .t-ink { color:#f3ecdf !important; }
  [data-ogsc] .t-soft { color:#c4b9ab !important; }
  [data-ogsc] .t-accent { color:#e6ab9e !important; }
  [data-ogsc] .t-dot { color:#dfa093 !important; }
  [data-ogsc] .t-dot-off { color:#5a504a !important; }
  [data-ogsb] .btn-td { background-color:#dfa093 !important; }
  [data-ogsb] .btn-a { background-color:#dfa093 !important; }
  [data-ogsc] .btn-a { color:#1d1a18 !important;border-color:#dfa093 !important; }
  [data-ogsc] .logo-light { display:none !important; }
  [data-ogsc] .logo-dark { display:block !important;width:160px !important;height:69px !important;max-height:none !important; }
</style>
</head>`;
}

function preheader(text: string): string {
  return `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:#f9f3e8;">${esc(text)} ${PREHEADER_FILL}</div>`;
}

function logo(assetsBase: string): string {
  const base = esc(assetsBase.replace(/\/+$/, ''));
  const img = "border:0;outline:none;text-decoration:none;font-family:'Young Serif', Georgia, 'Times New Roman', serif;font-size:26px;line-height:69px;";
  return `      <tr>
        <td align="center" style="padding:4px 0 26px 0;">
          <a href="${WEB.url}" target="_blank" style="text-decoration:none;display:inline-block;">
            <img class="logo-light" src="${base}/logo-carbon.png" width="160" height="69" alt="LÜMA Pilates" style="display:block;width:160px;height:69px;${img}color:#2c2c2c;">
            <!--[if !mso]><!-->
            <img class="logo-dark" src="${base}/logo-marfil.png" width="160" height="69" alt="LÜMA Pilates" style="display:none;width:160px;height:69px;max-height:0;${img}color:#f3ecdf;">
            <!--<![endif]-->
          </a>
        </td>
      </tr>`;
}

/** Etiqueta sobre el titular. Los dos puntos de la Ü solo en correos con despedida. */
function eyebrow(text: string, dots: boolean): string {
  const mark = dots ? '<span aria-hidden="true" style="letter-spacing:3px;">&bull;&bull;</span>&nbsp; ' : '';
  return `<p class="t-accent" style="margin:0 0 14px 0;${SANS}font-size:14px;line-height:20px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#9c5449;">${mark}${esc(text)}</p>`;
}

function heading(text: string): string {
  return `<h1 class="h1 serif t-ink" style="margin:0 0 18px 0;${SERIF}font-size:32px;line-height:40px;font-weight:400;color:#2c2c2c;mso-line-height-rule:exactly;">${esc(text)}</h1>`;
}

/** Botón "a prueba de balas": el fondo en la celda y el relleno en el enlace. */
function button(b: { label: string; url: string }): string {
  return `<table role="presentation" class="btn-t" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
  <tr>
    <td class="btn-td" align="center" bgcolor="#9c5449" style="background-color:#9c5449;border-radius:28px;mso-padding-alt:16px 34px 16px 34px;">
      <a class="btn-a" href="${esc(safeUrl(b.url))}" target="_blank" style="display:inline-block;padding:16px 34px 16px 34px;border:1px solid #9c5449;border-radius:28px;background-color:#9c5449;${SANS.replace('mso-line-height-rule:exactly;', '')}font-size:17px;line-height:22px;font-weight:600;color:#fffdf8;text-decoration:none;text-align:center;mso-line-height-rule:exactly;">${esc(b.label)}</a>
    </td>
  </tr>
</table>`;
}

/** La ficha: filas etiqueta / valor sobre fondo marfil. */
function details(rows: { label: string; value: string }[]): string {
  const body = rows
    .map((r, i) => {
      const pb = i === rows.length - 1 ? 0 : 10;
      return `  <tr>
    <td class="lbl t-soft" width="120" valign="top" style="width:120px;padding:0 10px ${pb}px 0;${SANS}font-size:16px;line-height:25px;font-weight:400;color:#6b625b;">${esc(r.label)}</td>
    <td class="t-ink" valign="top" style="padding:0 0 ${pb}px 0;${SANS}font-size:17px;line-height:25px;font-weight:500;color:#2c2c2c;">${escLines(r.value)}</td>
  </tr>`;
    })
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
  <tr>
    <td class="bg-ficha ficha" bgcolor="#f9f3e8" style="background-color:#f9f3e8;border-radius:16px;padding:22px 24px 22px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
</table>
    </td>
  </tr>
</table>`;
}

function fallback(url: string): string {
  const u = esc(safeUrl(url));
  return small(
    `Si el botón no abre, copia y pega esta dirección en tu navegador:<br><a class="t-soft" href="${u}" target="_blank" style="color:#6b625b;text-decoration:underline;word-break:break-all;">${u}</a>`,
    't-soft',
    0,
  );
}

function separator(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="bd" style="padding:26px 0 0 0;border-bottom:1px solid #eadfce;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td height="22" style="height:22px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

/** Ayuda por WhatsApp. El cierre cambia como en el diseño: cálido con despedida, seco en el correo interno. */
function helpLine(help: string, wa: { texto: string; url: string }, warm: boolean): string {
  const end = warm ? ' y lo revisamos contigo.' : ' del estudio.';
  return small(
    `<strong style="font-weight:600;">${esc(help)}</strong> Escríbenos por ${accentLink(wa.url, `WhatsApp al ${esc(wa.texto)}`)}${end}`,
    't-ink',
    0,
  );
}

function signoffHtml(text: string): string {
  return `<p class="serif t-ink" style="margin:0 0 2px 0;${SERIF}font-size:20px;line-height:28px;font-weight:400;color:#2c2c2c;mso-line-height-rule:exactly;">${esc(text)}</p>
${small(SIGNATURE, 't-soft', 0)}`;
}

/** El contenido de la tarjeta, en el orden de 01-invitacion.html. Ninguna pieza ausente deja fila vacía. */
function card(input: EmailInput): string {
  const out: string[] = [eyebrow(input.eyebrow, !!input.signoff), heading(input.heading)];

  const after = input.after ?? [];
  const showFallback = !!(input.fallbackLink && input.button);
  const hasDetails = !!input.details?.length;
  const hasTail = after.length > 0 || showFallback;

  // Lo que sigue a los párrafos de entrada decide su último margen (26 antes del botón, 24 antes de la ficha).
  const nextMargin = input.button ? 26 : hasDetails ? 24 : hasTail ? 14 : 0;
  input.intro.forEach((p, i) => out.push(para(escLines(p), i === input.intro.length - 1 ? nextMargin : 14)));

  if (input.button) {
    out.push(button(input.button));
    if (hasDetails) out.push(spacer(28));
    else if (hasTail) out.push(spacer(22));
  }
  if (hasDetails) {
    out.push(details(input.details!));
    if (hasTail) out.push(spacer(22));
  }
  after.forEach((p, i) => out.push(para(escLines(p), i === after.length - 1 && !showFallback ? 0 : 14)));
  if (showFallback) out.push(fallback(input.button!.url));

  const wa = input.footer.whatsapp;
  const help = input.help && wa ? helpLine(input.help, wa, !!input.signoff) : '';
  if (help || input.signoff) out.push(separator());
  if (help) out.push(help);
  if (help && input.signoff) out.push(spacer(26));
  if (input.signoff) out.push(signoffHtml(input.signoff));

  return out.join('\n');
}

function footerHtml(f: EmailFooter, reason: string, dots: boolean): string {
  const p = (content: string, margin: string) =>
    `<p class="t-soft" style="margin:${margin};${SANS}font-size:14px;line-height:22px;font-weight:400;color:#6b625b;">${content}</p>`;
  const out: string[] = [];
  if (dots) {
    out.push(
      `<p class="t-dot" aria-hidden="true" style="margin:0 0 14px 0;font-family:Arial, sans-serif;font-size:12px;line-height:14px;letter-spacing:8px;color:#b2665a;mso-line-height-rule:exactly;">&#9679;&#9679;</p>`,
    );
  }
  out.push(`<p class="t-ink" style="margin:0 0 6px 0;${SANS}font-size:15px;line-height:22px;font-weight:600;color:#2c2c2c;">LÜMA Pilates</p>`);

  const place = [f.direccion ? esc(f.direccion) : '', f.mapa ? footerLink(f.mapa, 'Ver en el mapa') : ''].filter(Boolean);
  if (place.length) out.push(p(place.join('<br>'), '0 0 10px 0'));

  const links = [
    f.whatsapp ? footerLink(f.whatsapp.url, `WhatsApp ${esc(f.whatsapp.texto)}`) : '',
    f.instagram ? footerLink(f.instagram.url, `Instagram ${esc(f.instagram.texto)}`) : '',
    footerLink(WEB.url, WEB.texto),
  ].filter(Boolean);
  out.push(p(links.join(' &nbsp;&middot;&nbsp; '), '0 0 10px 0'));

  out.push(p(esc(reason), '0'));
  return `      <tr>
        <td class="px" align="center" style="padding:28px 44px 0 44px;">
${out.join('\n')}
        </td>
      </tr>`;
}

function toText(input: EmailInput): string {
  const blocks: string[] = [input.heading, ...input.intro];
  if (input.button) blocks.push(textLink(input.button.label, input.button.url));
  if (input.details?.length) blocks.push(input.details.map((r) => `${r.label}: ${r.value.replace(/[ \t]*\r?\n\s*/g, '\n  ')}`).join('\n'));
  blocks.push(...(input.after ?? []));
  const f = input.footer;
  if (input.help && f.whatsapp) blocks.push(`${input.help} Escríbenos por ${textLink(`WhatsApp ${f.whatsapp.texto}`, f.whatsapp.url)}`);
  if (input.signoff) blocks.push(`${input.signoff}\n${SIGNATURE}`);
  const pie = ['LÜMA Pilates'];
  if (f.direccion) pie.push(f.direccion);
  if (f.mapa && safeUrl(f.mapa) !== '#') pie.push(`Mapa: ${f.mapa}`);
  if (f.whatsapp) pie.push(textLink(`WhatsApp ${f.whatsapp.texto}`, f.whatsapp.url));
  if (f.instagram) pie.push(textLink(`Instagram ${f.instagram.texto}`, f.instagram.url));
  pie.push(input.reason);
  blocks.push(pie.join('\n'));
  return blocks.join('\n\n') + '\n';
}

export function renderEmail(input: EmailInput): { html: string; text: string } {
  const html = `${head(input.subject)}
<body class="bg-page" style="margin:0;padding:0;width:100%;background-color:#f9f3e8;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
${preheader(input.preheader)}
<table role="presentation" class="bg-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f9f3e8" style="width:100%;background-color:#f9f3e8;">
  <tr>
    <td class="wrap" align="center" style="padding:32px 16px 44px 16px;">
      <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;">
${logo(input.assetsBase)}
      <tr>
        <td class="bg-card bd px card" align="left" bgcolor="#fffdf8" style="background-color:#fffdf8;border:1px solid #eadfce;border-radius:20px;padding:40px 44px 36px 44px;text-align:left;">
${card(input)}
        </td>
      </tr>
${footerHtml(input.footer, input.reason, !!input.signoff)}
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>
`;
  return { html, text: toText(input) };
}

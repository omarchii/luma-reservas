import { inicial } from '@/lib/text';
import type { EmailFooter } from './footer';

/**
 * La base de los correos: «El boleto» (primera crítica del panel, F8, aprobado por el usuario el 2026-12-15). Sale del
 * dibujo (luma-docs, research/diseno-ui-ux/critica-panel-2026-12-15/correos/fuente/plantillas.js: `boleto`, `documento`,
 * `CEL` y `OSC`; medidas en DIBUJO-correos.md §3). Una tarjeta cortada en dos: arriba lo que importa, al centro y grande;
 * abajo el talón. Todo va en tablas y estilos en línea; el <style> solo trae fuentes, celular y modo oscuro. Sin despedida.
 * Cinco plantillas: código, cuenta, clase, cambio y recibo, cada una con su versión en texto simple. Reemplaza a «La diéresis».
 */

export type CorreoListo = { subject: string; html: string; text: string };
/** Lo que todo correo necesita: el pie del estudio (`loadEmailFooter`) y dónde están los logos (`emailAssetsBase`). */
export type BaseDelCorreo = { footer: EmailFooter; assetsBase: string };
export type BotonDelCorreo = { label: string; url: string };
/** Sin `fotoUrl`, el círculo arena con sus iniciales (también lo que se ve con las imágenes apagadas). */
export type CoachDelCorreo = { nombre: string; fotoUrl: string | null };
/** `avisosUrl`: es un aviso (pie con «¿Dudas?» y «Apaga estos correos»). `sinWhatsApp`: el botón ya lleva a WhatsApp. */
export type PieDelCorreo = { avisosUrl?: string; sinWhatsApp?: boolean };
type Pie = PieDelCorreo & { footer: EmailFooter };

// Fija a propósito, sin NEXT_PUBLIC_WEB_URL (src/lib/site-url.ts): un correo sale de la bandeja de alguien y
// siempre debe llevar a la web real, aunque se haya mandado desde un panel de pruebas.
const WEB = { texto: 'lumapilates.mx', url: 'https://lumapilates.mx' };

const SANS = "font-family:Outfit,'Helvetica Neue',Arial,sans-serif;";
const SERIF = "font-family:'Young Serif',Georgia,'Times New Roman',serif;font-weight:400;";
const INK = '#2c2c2c';
const SOFT = '#6b625b';
const ACC = '#9c5449';
const PG = '#f9f3e8';
const CD = '#fffdf8';
const LN = '#e3dbc9';
const ARENA = '#e3dbc9';
const CT = 'text-align:center;';
/** Celular, hasta 600 px (`CEL` del dibujo, las clases que usa El boleto). */
const CEL = [
  '.wr{padding:22px 12px 34px !important;}',
  '.pa{padding:28px 18px 20px !important;}',
  '.pb{padding:16px 22px 26px !important;}',
  '.pf{padding:24px 14px 0 !important;}',
  '.gh{font-size:66px !important;line-height:72px !important;}',
  '.gc{font-size:54px !important;line-height:62px !important;}',
  '.btw{width:100% !important;}',
];
/** Modo oscuro (`OSC` del dibujo; DIBUJO-correos.md §3, columna «Oscuro»). */
const OSC = [
  '.pg{background-color:#1d1a18 !important;}',
  '.cd{background-color:#292522 !important;}',
  '.ar{background-color:#463e38 !important;}',
  '.ln{border-color:#463e38 !important;}',
  '.ink{color:#f3ecdf !important;}',
  '.sf{color:#c4b9ab !important;}',
  '.ac{color:#e6ab9e !important;}',
  '.bt{background-color:#f3ecdf !important;}',
  '.bta{color:#1d1a18 !important;}',
  '.lgc{display:none !important;}',
  '.lgm{display:block !important;}',
];
const RELLENO = '&#847;&zwnj;&nbsp;'.repeat(90);

export function esc(s: string): string {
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

/** La última palabra no se queda sola en un renglón, y «8:00 AM» no se parte (`junta` del dibujo). Antes de escapar. */
function junta(s: string): string {
  return s.replace(/ (\S{1,10})$/, ' $1').replace(/ (AM|PM)\b/g, ' $1');
}
/** Un texto de datos, listo para el HTML. */
const txt = (s: string) => esc(junta(s));
/**
 * La dirección del pie (`fullAddress`: «…, CP 77535, Cancún, Quintana Roo»), como el dibujo: «CP 77535» no se parte, y
 * la ciudad con su estado tampoco si son cortas. Antes de escapar.
 */
function juntaDireccion(s: string): string {
  const conCp = s.replace(/\bCP (\d)/g, 'CP\u00a0$1');
  const partes = conCp.split(', ');
  const cola = partes.slice(-2).join(', ');
  if (partes.length < 3 || cola.length > 24) return junta(conCp);
  return [...partes.slice(0, -2), cola.replace(/ /g, '\u00a0')].join(', ');
}

/** «Mary Tere» → «MT»; «José» → «J». Lo que se ve sin foto o con las imágenes apagadas. */
export const iniciales = (nombre: string) => nombre.trim().split(/\s+/).slice(0, 2).map(inicial).join('');

type POpc = { serif?: boolean; k?: string; s?: number; l?: number; w?: number; c?: 'ink' | 'sf'; m?: string; x?: string };
/** Un párrafo (`P` del dibujo). `html` ya viene escapado. Cuerpo Outfit 17/26 si no se dice otra cosa. */
function P(html: string, o: POpc = {}): string {
  const c = o.c ?? 'ink';
  return `<p class="${c}${o.k ? ` ${o.k}` : ''}" style="margin:${o.m ?? '0'};${o.serif ? SERIF : SANS}font-size:${o.s ?? 17}px;line-height:${o.l ?? 26}px;${o.w ? `font-weight:${o.w};` : ''}color:${c === 'sf' ? SOFT : INK};mso-line-height-rule:exactly;${o.x ?? ''}">${html}</p>`;
}
function T(attrs: string, style: string, rows: string, cls?: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs}${cls ? ` class="${cls}"` : ''} style="${style}">${rows}</table>`;
}
function aire(n: number): string {
  return T('width="100%"', '', `<tr><td height="${n}" style="height:${n}px;font-size:0;line-height:0;">&nbsp;</td></tr>`);
}
function titulo(t: string, m: string): string {
  return `<h1 class="ink" style="margin:${m};${SERIF}font-size:26px;line-height:34px;color:${INK};${CT}mso-line-height-rule:exactly;">${txt(t)}</h1>`;
}
/** Lo de antes, tachado y en color secundario. */
function tachado(t: string, extra = ''): string {
  return `<s class="sf" style="color:${SOFT};text-decoration:line-through;white-space:nowrap;${extra}">${txt(t)}</s>`;
}
/** Una liga sin raya (peso 500 si no se dice otra cosa). `html` ya viene escapado. */
function liga(url: string, html: string, c: 'sf' | 'ac' = 'sf', x = 'font-weight:500;'): string {
  return `<a class="${c}" href="${esc(safeUrl(url))}" target="_blank" style="color:${c === 'ac' ? ACC : SOFT};text-decoration:none;${x}">${html}</a>`;
}
/** El círculo de la coach. Sin imágenes, el texto alterno son sus iniciales y queda igual que el de quien no tiene foto. */
function cara(coach: CoachDelCorreo, n: number): string {
  const est = `${SERIF}font-size:${Math.round(n * 0.36)}px;line-height:${n}px;text-align:center;color:${INK};`;
  const ini = esc(iniciales(coach.nombre));
  const dentro = coach.fotoUrl
    ? `<img src="${esc(coach.fotoUrl)}" width="${n}" height="${n}" alt="${ini}" class="ink" style="display:block;border:0;width:${n}px;height:${n}px;border-radius:${n / 2}px;${est}">`
    : ini;
  return T(
    `width="${n}"`,
    `width:${n}px;`,
    `<tr><td class="ar ink" align="center" valign="middle" width="${n}" height="${n}" bgcolor="${ARENA}" style="width:${n}px;height:${n}px;border-radius:${n / 2}px;background-color:${ARENA};${est}">${dentro}</td></tr>`,
  );
}
/** El botón lleno, a todo lo ancho: 54 de alto, radio 28, letra 17 en 600. */
function boton(b: BotonDelCorreo): string {
  return T(
    'width="100%"',
    'width:100%;',
    `<tr><td class="bt" align="center" bgcolor="${INK}" style="background-color:${INK};border-radius:28px;mso-padding-alt:16px 30px;"><a class="bta" href="${esc(safeUrl(b.url))}" target="_blank" style="display:block;padding:16px 30px;border-radius:28px;${SANS}font-size:17px;line-height:22px;font-weight:600;color:${CD};text-decoration:none;text-align:center;mso-line-height-rule:exactly;">${esc(b.label)}</a></td></tr>`,
    'btw',
  );
}
/** El logo de 128 × 55: carbón en claro y marfil en oscuro. Sin imágenes, «LÜMA» en Young Serif. */
function logo(assetsBase: string): string {
  const base = esc(assetsBase.replace(/\/+$/, ''));
  const st = `${SERIF}font-size:26px;line-height:55px;border:0;text-decoration:none;text-align:center;width:128px;`;
  return `<a href="${WEB.url}" target="_blank" style="text-decoration:none;display:inline-block;"><img class="lgc ink" src="${base}/logo-carbon.png" width="128" height="55" alt="LÜMA" style="display:block;height:55px;${st}color:${INK};"><!--[if !mso]><!--><img class="lgm ink" src="${base}/logo-marfil.png" width="128" height="55" alt="LÜMA" style="display:none;height:55px;${st}color:#f3ecdf;"><!--<![endif]--></a>`;
}
/** El pie: WhatsApp, la dirección que abre el mapa, Instagram y la web; en los avisos, cómo apagarlos. Solo lo que hay. */
function pie(p: Pie): string {
  const f = p.footer;
  const renglon = (html: string, m = '0') => P(html, { s: 16, l: 24, c: 'sf', x: CT, m });
  const out: string[] = [];
  if (f.whatsapp && !p.sinWhatsApp) {
    out.push(renglon(`${p.avisosUrl ? '¿Dudas? ' : ''}${liga(f.whatsapp.url, `WhatsApp ${esc(f.whatsapp.texto).replace(/ /g, '&nbsp;')}`, 'ac')}`, '0 0 10px'));
  }
  if (f.direccion) {
    const dir = esc(juntaDireccion(f.direccion));
    out.push(renglon(f.mapa ? liga(f.mapa, dir, 'sf', 'font-weight:400;') : dir, '0 0 10px'));
  }
  out.push(renglon([f.instagram ? liga(f.instagram.url, esc(f.instagram.texto)) : '', liga(WEB.url, WEB.texto)].filter(Boolean).join(' &nbsp;&middot;&nbsp; ')));
  if (p.avisosUrl) out.push(renglon(`Apaga estos correos en ${liga(p.avisosUrl, 'Tu cuenta &rsaquo;&nbsp;Avisos')}.`, '10px 0 0'));
  return out.join('');
}

/** El correo entero (`documento` y `cuerpo` del dibujo): `arriba` y `talon` ya vienen armados y escapados. */
function documento(d: { asunto: string; previa: string; arriba: string; talon: string; pie: Pie; assetsBase: string }): string {
  const muesca = (izq: boolean) =>
    `<td class="pg" width="13" height="26" bgcolor="${PG}" style="width:13px;height:26px;background-color:${PG};border-radius:${izq ? '0 13px 13px 0' : '13px 0 0 13px'};font-size:0;line-height:0;">&nbsp;</td>`;
  const linea = T('width="100%"', '', `<tr><td class="ln" style="border-top:2px dashed ${LN};font-size:0;line-height:0;">&nbsp;</td></tr>`);
  const corte = T('width="100%"', '', `<tr>${muesca(true)}<td style="padding:0 10px;">${linea}</td>${muesca(false)}</tr>`);
  const tarjeta = T('width="100%"', '', `<tr><td class="pa" style="padding:34px 56px 24px;">${d.arriba}</td></tr><tr><td>${corte}</td></tr><tr><td class="pb" style="padding:20px 56px 34px;">${d.talon}</td></tr>`);
  const filas =
    `<tr><td align="center" style="padding:0 0 22px;">${logo(d.assetsBase)}</td></tr>` +
    `<tr><td class="cd" bgcolor="${CD}" style="background-color:${CD};border-radius:24px;">${tarjeta}</td></tr>` +
    `<tr><td class="pf" align="center" style="padding:26px 40px 0;">${pie(d.pie)}</td></tr>`;
  const ancho = T('width="100%"', 'width:100%;max-width:600px;margin:0 auto;', filas);
  const fondo = T(
    `width="100%" bgcolor="${PG}"`,
    `width:100%;background-color:${PG};`,
    `<tr><td class="wr" align="center" style="padding:32px 16px 44px;"><!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->${ancho}<!--[if mso]></td></tr></table><![endif]--></td></tr>`,
    'pg',
  );
  const oscuroOutlook = OSC.map((r) => `${/background/.test(r) ? '[data-ogsb] ' : '[data-ogsc] '}${r}`).join('');
  return (
    `<!doctype html>\n<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no, date=no, address=no, email=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(d.asunto)}</title>\n` +
    `<!--[if mso]><style>td,p,a,s,span{font-family:Arial,sans-serif !important;}h1,.gh,.gc{font-family:Georgia,serif !important;}</style><![endif]-->\n` +
    `<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600&amp;family=Young+Serif&amp;display=swap" rel="stylesheet">\n` +
    `<style>:root{color-scheme:light dark;}\n@media (max-width:600px){${CEL.join('')}}\n@media (prefers-color-scheme:dark){${OSC.join('')}}\n${oscuroOutlook}</style></head>\n` +
    `<body style="margin:0;padding:0;-webkit-text-size-adjust:100%;"><div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(d.previa)} ${RELLENO}</div>\n` +
    `<div class="pg" style="margin:0;padding:0;background-color:${PG};">${fondo}</div>\n</body></html>\n`
  );
}

/** Para el texto simple: «etiqueta: url», o solo la etiqueta si la URL se rechazó. */
const enTexto = (label: string, url: string) => (safeUrl(url) === '#' ? label : `${label}: ${url}`);
function pieTexto(p: Pie): string {
  const f = p.footer;
  const out: string[] = [];
  if (f.whatsapp && !p.sinWhatsApp) out.push(enTexto(`${p.avisosUrl ? '¿Dudas? ' : ''}WhatsApp ${f.whatsapp.texto}`, f.whatsapp.url));
  if (f.direccion) out.push(f.direccion);
  if (f.mapa && safeUrl(f.mapa) !== '#') out.push(`Mapa: ${f.mapa}`);
  if (f.instagram) out.push(enTexto(`Instagram ${f.instagram.texto}`, f.instagram.url));
  out.push(WEB.url);
  if (p.avisosUrl) out.push(enTexto('Apaga estos correos en Tu cuenta › Avisos', p.avisosUrl));
  return out.join('\n');
}
/** La versión en texto simple: un bloque por renglón del correo y el pie. */
function texto(bloques: (string | false | null | undefined)[], p: Pie): string {
  return [...bloques.filter((b): b is string => !!b), pieTexto(p)].join('\n\n') + '\n';
}

export type CorreoCodigo = { asunto: string; previa: string; titulo: string; codigo: string; sub: string; nota: string };

/** «Código»: el código grande al centro, en Outfit 500 (en Young Serif sus números suben y bajan, y el 1 parece una i). */
export function plantillaCodigo(c: CorreoCodigo, base: BaseDelCorreo): CorreoListo {
  const p: Pie = { footer: base.footer };
  const arriba =
    titulo(c.titulo, '0 0 18px') +
    P(esc(c.codigo), { k: 'gc', s: 68, l: 76, w: 500, x: `${CT}letter-spacing:8px;padding-left:8px;white-space:nowrap;` }) +
    P(txt(c.sub), { m: '16px 0 0', x: CT });
  const talon = P(txt(c.nota), { s: 16, l: 24, c: 'sf', x: CT });
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba, talon, pie: p, assetsBase: base.assetsBase }), text: texto([c.titulo, c.codigo, c.sub, c.nota], p) };
}

export type CorreoCuenta = {
  asunto: string;
  previa: string;
  titulo: string;
  parrafos: string[];
  /** En peso 500, antes del botón: «¿No fuiste tú?». */
  pregunta?: string;
  boton?: BotonDelCorreo;
  /** «Si el botón no abre, copia esta dirección:» (solo invitación, contraseña y confirmar correo). */
  ligaCopiar?: boolean;
  /** En letra secundaria, después del botón. */
  nota?: string;
};

/** «Cuenta»: el título arriba y, en el talón, sus párrafos, el botón y la nota. */
export function plantillaCuenta(c: CorreoCuenta, base: BaseDelCorreo, opc: PieDelCorreo = {}): CorreoListo {
  const p: Pie = { footer: base.footer, ...opc };
  let talon = c.parrafos.map((x, i) => P(txt(x), { x: CT, m: i ? '12px 0 0' : '0' })).join('');
  if (c.pregunta) talon += P(txt(c.pregunta), { w: 500, m: '20px 0 0', x: CT });
  if (c.boton) talon += aire(c.pregunta ? 12 : 22) + boton(c.boton);
  if (c.nota) talon += P(txt(c.nota), { s: 16, l: 24, c: 'sf', m: '18px 0 0', x: CT });
  if (c.ligaCopiar && c.boton) {
    talon += P(`Si el botón no abre, copia esta dirección:<br>${liga(c.boton.url, esc(safeUrl(c.boton.url)), 'sf', 'word-break:break-all;')}`, { s: 16, l: 24, c: 'sf', m: '14px 0 0', x: CT });
  }
  const bloques = [c.titulo, ...c.parrafos, c.pregunta, c.boton && enTexto(c.boton.label, c.boton.url), c.nota];
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba: titulo(c.titulo, '0'), talon, pie: p, assetsBase: base.assetsBase }), text: texto(bloques, p) };
}

/** «Cambio», versión sencilla: un aviso sin datos (de antes del despliegue) sale con su título, su texto y su botón. */
export function plantillaCambioSencilla(c: CorreoCuenta, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return plantillaCuenta(c, base, { avisosUrl });
}

export type CorreoClase = {
  asunto: string;
  previa: string;
  titulo: string;
  /** «Miércoles 16 de diciembre». */
  dia: string;
  /** «8:00 AM»: la hora grande (tachada si se canceló). */
  hora: string;
  /** La hora de antes, tachada arriba de la nueva (clase movida). */
  antes?: string;
  /** Se canceló: la hora va tachada y el talón lleva `renglon` en grande, sin la coach. */
  cancelada?: boolean;
  coach?: CoachDelCorreo;
  reformer?: number;
  /** Cancelada: el renglón grande del talón. Si no: en 500, bajo la coach. */
  renglon?: string;
  /** Lo que escribió el equipo, ya en un renglón: va bajo «Mensaje del estudio». */
  mensaje?: string | null;
  parrafo?: string;
  boton: BotonDelCorreo;
};

/** La rama de la clase de `boleto` (dibujo, renglones 96-109): el día, la hora grande y, en el talón, la coach y su reformer. */
function boletoDeClase(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  const p: Pie = { footer: base.footer, avisosUrl };
  const grande = (html: string) => P(html, { serif: true, k: 'gh', s: 76, l: 84, x: `${CT}white-space:nowrap;` });
  let arriba = titulo(c.titulo, '0 0 18px') + P(txt(c.dia), { s: 18, l: 26, x: CT, m: '0 0 6px' });
  if (c.antes && !c.cancelada) arriba += P(`<span class="sf" style="color:${SOFT};">Antes</span> ${tachado(c.antes)}`, { s: 22, l: 30, x: CT, m: '0 0 2px' });
  arriba += grande(c.cancelada ? tachado(c.hora) : txt(c.hora));

  let talon = '';
  if (c.cancelada) {
    if (c.renglon) talon += P(txt(c.renglon), { serif: true, s: 20, l: 28, x: CT });
  } else {
    if (c.coach) {
      const quien = T(
        '',
        '',
        `<tr><td width="64" style="width:64px;">${cara(c.coach, 64)}</td><td style="padding:0 0 0 14px;" valign="middle">${P(txt(c.coach.nombre), { serif: true, s: 21, l: 28 })}${P('Coach', { s: 16, l: 22, c: 'sf' })}</td></tr>`,
      );
      const reformer = c.reformer
        ? `<td valign="middle" align="right">${P(String(c.reformer), { serif: true, s: 32, l: 34, x: 'text-align:right;' })}${P('Reformer', { s: 16, l: 22, c: 'sf', x: 'text-align:right;' })}</td>`
        : '';
      talon += T('width="100%"', '', `<tr><td valign="middle" align="${c.reformer ? 'left' : 'center'}">${quien}</td>${reformer}</tr>`);
    }
    if (c.renglon) talon += P(txt(c.renglon), { w: 500, m: '20px 0 0', x: CT });
  }
  if (c.mensaje) talon += P('Mensaje del estudio', { s: 16, l: 24, c: 'sf', m: '16px 0 0', x: CT }) + P(txt(c.mensaje), { x: CT });
  if (c.parrafo) talon += P(txt(c.parrafo), { m: `${c.cancelada ? 12 : 20}px 0 0`, x: CT });
  talon += aire(22) + boton(c.boton);

  const bloques = [
    c.titulo,
    `${c.dia}, ${c.hora}${c.antes && !c.cancelada ? ` (antes, ${c.antes})` : ''}`,
    !c.cancelada && c.coach && `Coach: ${c.coach.nombre}${c.reformer ? ` · Reformer ${c.reformer}` : ''}`,
    c.renglon,
    c.mensaje && `Mensaje del estudio: ${c.mensaje}`,
    c.parrafo,
    enTexto(c.boton.label, c.boton.url),
  ];
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba, talon, pie: p, assetsBase: base.assetsBase }), text: texto(bloques, p) };
}

/** «Clase»: el recordatorio. */
export function plantillaClase(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return boletoDeClase(c, base, avisosUrl);
}

/** «Cambio»: la clase movida y las canceladas. La de un aviso sin datos es `plantillaCambioSencilla`. */
export function plantillaCambio(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return boletoDeClase(c, base, avisosUrl);
}

export type CorreoRecibo = {
  asunto: string;
  previa: string;
  titulo: string;
  /** El saludo, arriba de la ficha; null: sin saludo. */
  saludo: string | null;
  /** La ficha: etiqueta y dato, en orden. Un renglón sin dato no se pasa. */
  ficha: [string, string][];
  /** «Lo puedes ver y descargar cuando quieras en Pagos y recibos.»: `liga` es la parte que abre `url`. */
  verlo: { antes: string; liga: string; despues: string; url: string };
};

/**
 * «Recibo» (compra de la alumna, T7; dibujo `p-cor` vestido con El boleto, respuesta 4 del usuario): el título arriba y, en
 * el talón, el saludo, la ficha y la liga a su recibo, como «Cuenta». La ficha es la del dibujo (`.gp-co-fi` de
 * `mas-3e-p.css`): fondo marfil, radio 16, 22 · 24 de aire, 10 entre renglones; la etiqueta de 120 (más 10) en 16/25 gris y
 * el dato en 17/25, 500. Sin botón: el dibujo no trae.
 */
export function plantillaRecibo(c: CorreoRecibo, base: BaseDelCorreo): CorreoListo {
  const p: Pie = { footer: base.footer };
  const filas = c.ficha
    .map(([et, dato], i) => {
      const arriba = i ? '10px' : '0';
      return (
        `<tr><td class="sf" width="120" valign="top" style="width:120px;padding:${arriba} 10px 0 0;${SANS}font-size:16px;line-height:25px;color:${SOFT};mso-line-height-rule:exactly;">${txt(et)}</td>` +
        `<td class="ink" valign="top" style="padding:${arriba} 0 0;${SANS}font-size:17px;line-height:25px;font-weight:500;color:${INK};word-break:break-word;mso-line-height-rule:exactly;">${txt(dato)}</td></tr>`
      );
    })
    .join('');
  const ficha = T(
    'width="100%"',
    '',
    `<tr><td class="pg" bgcolor="${PG}" style="padding:22px 24px;background-color:${PG};border-radius:16px;">${T('width="100%"', '', filas)}</td></tr>`,
  );
  const v = c.verlo;
  const talon =
    (c.saludo ? P(txt(c.saludo), { x: CT, m: '0 0 24px' }) : '') +
    ficha +
    P(`${esc(v.antes)}${liga(v.url, esc(v.liga), 'ac')}${esc(v.despues)}`, { x: CT, m: '22px 0 0' });
  const bloques = [
    c.titulo,
    c.saludo,
    c.ficha.map(([et, dato]) => `${et}: ${dato}`).join('\n'),
    `${v.antes}${v.liga}${v.despues}${safeUrl(v.url) === '#' ? '' : `\n${v.url}`}`,
  ];
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba: titulo(c.titulo, '0'), talon, pie: p, assetsBase: base.assetsBase }), text: texto(bloques, p) };
}

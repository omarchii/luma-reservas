// Piezas compartidas: íconos lucide, datos reales del estudio y armazón.
const P = {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  key: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  cr: '<path d="m9 18 6-6-6-6"/>', cl: '<path d="m15 18-6-6 6-6"/>', cd: '<path d="m6 9 6 6 6-6"/>', cu: '<path d="m18 15-6-6-6 6"/>',
  ar: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', al: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  au: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>', ad: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  mailcheck: '<path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><path d="m16 19 2 2 4-4"/>',
  insta: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>',
  cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  tri: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  move: '<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
  mobile: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  zoom: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="11" x2="11" y1="8" y2="14"/><line x1="8" x2="14" y1="11" y2="11"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
};
export const ic = (n, c = '') => { if (!P[n]) throw new Error('icono ' + n); return `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`; };
export const img = (key) => `{{img:${key}}}`;

// Equipo real (web/src/data/sistema.json)
export const T = {
  xi: { n: 'Ximena', full: 'Ximena', rol: 'Co-Fundadora', cert: 'Barista UMAMI', bio: '', mail: 'ximena@lumapilates.mx', alt: 'Ximena' },
  va: { n: 'Valeria', full: 'Valeria', rol: 'Co-Fundadora', cert: 'Nutrióloga', bio: '', mail: 'valeria@lumapilates.mx' },
  an: { n: 'Angelia', full: 'Angelia', rol: 'Co-Fundadora', cert: 'Barista UMAMI', bio: 'Co-fundadora de LÜMA y barista de UMAMI, el café dentro del estudio. Cree que el bienestar va más allá del movimiento — también se disfruta en una buena taza.', mail: 'angelia@lumapilates.mx' },
  mt: { n: 'Mary Tere', full: 'Mary Tere', rol: 'Instructora', cert: 'Certificada en Pilates & Yoga', bio: 'Aporta una combinación única de fuerza y flexibilidad a cada clase. Su enfoque integral conecta cuerpo y mente.', mail: 'marytere@ejemplo.mx' },
  ga: { n: 'Gaby', full: 'Gaby', rol: 'Instructora', cert: 'Pilates Reformer · Avalada por la SEP', bio: 'Combina fortalecimiento y flexibilidad en cada clase. Su energía y motivación hacen de cada sesión una experiencia transformadora.', mail: 'gaby@ejemplo.mx' },
  ve: { n: 'Vero', full: 'Vero', rol: 'Instructora', cert: 'Certificada en Pilates Reformer', bio: 'Aporta dedicación y calidez a cada clase. Su compromiso con el movimiento consciente inspira a conectar con tu cuerpo.', mail: 'vero@ejemplo.mx' },
  vs: { n: 'Valeria S.', full: 'Valeria de Santiago Ruiz', rol: 'Instructora', cert: 'Pilates Reformer', bio: 'Cree que el Pilates es para todos y que LÜMA es un espacio seguro, tranquilo y divertido para moverte a tu ritmo.', mail: 'valeria.desantiago@ejemplo.mx' },
  at: { n: 'Andrea', full: 'Andrea Silva Tappan', rol: 'Instructora', cert: 'Pilates Reformer', bio: 'Le encantan Disney, Glee, cantar en el coche, el mar y los amaneceres. La motivan su familia, sus perritos y la versión de sí misma que quiere llegar a ser.', mail: 'andrea@ejemplo.mx' },
};
export const ORDER = ['xi', 'va', 'an', 'mt', 'ga', 've', 'vs', 'at'];
export const av = (k, c = '') => `<img class="av ${c}" src="${img('a-' + k)}" alt="" width="96" height="96">`;
export const arch = (k, style = '') => `<span class="arch" style="${style}"><img src="${img('p-' + k)}" alt="Foto de ${T[k].full}"></span>`;
// Tarjeta tal como sale en lumapilates.mx (TeamGrid): texto sobre la foto
export const webcard = (k, o = {}) => `<figure class="webcard" ${o.attrs || ''}><img src="${img('p-' + k)}" alt="Foto de ${T[k].full}" ${o.imgAttrs || ''}><figcaption><b data-wc="name">${o.name || T[k].full}</b><span data-wc="rol">${o.rol || T[k].rol}</span><small data-wc="cert">${o.cert || T[k].cert}</small></figcaption></figure>`;
export const WEBCARD_CSS = `
.webcard{position:relative;aspect-ratio:3/4;border-radius:24px;overflow:hidden;background:#e3dbc9;color:#fff;font-family:"Outfit",sans-serif}
.webcard img{width:100%;height:100%;object-fit:cover;object-position:50% 18%}
.webcard figcaption{position:absolute;left:0;right:0;bottom:0;padding:64px 20px 18px;background:linear-gradient(to top,rgba(0,0,0,.8),rgba(0,0,0,.65) 55%,transparent);display:flex;flex-direction:column;gap:2px}
.webcard b{font:400 19px/1.25 "Young Serif",Georgia,serif}
.webcard span{font-size:15px;opacity:.92}.webcard small{font-size:14px;opacity:.82}
`;
export const counter = (id, max) => `<span class="counter" id="${id}" aria-live="polite"><svg class="ring" viewBox="0 0 22 22" aria-hidden="true"><circle class="tr" cx="11" cy="11" r="9"/><circle class="pr" cx="11" cy="11" r="9"/></svg><span class="nn">0 de ${max}</span></span>`;
export const msg = (id, text) => `<p class="msg" id="${id}">${ic('alert', 's')}<span>${text}</span></p>`;
export const seal = (cls = '') => `<div class="seal ${cls}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></div>`;
export const closeBtn = `<button type="button" class="ib" data-close aria-label="Cerrar">${ic('x')}</button>`;
export const sheet = (id, title, body, foot = '', o = {}) => `<aside class="sheet ${o.cls || ''}" id="${id}" role="dialog" aria-modal="true" aria-labelledby="${id}-t"><div class="grab" aria-hidden="true"></div><div class="sheet-h"><div class="tt">${o.eyebrow ? `<p class="eyebrow" style="margin-bottom:6px">${o.eyebrow}</p>` : ''}<h2 id="${id}-t">${title}</h2></div>${closeBtn}</div><div class="sheet-b">${body}</div>${foot ? `<div class="sheet-f">${foot}</div>` : ''}</aside>`;

const NAV = [
  { id: 'inicio', t: 'Inicio', i: 'home', h: '02-inicio.html' },
  { grp: 'Tu página', only: 'duena' },
  { id: 'estudio', t: 'Estudio', i: 'store', h: '03-estudio.html', only: 'duena' },
  { id: 'equipo', t: 'Equipo', i: 'users', h: '04-equipo.html', only: 'duena', badge: 1, bl: '1 solicitud por revisar' },
  { id: 'galeria', t: 'Galería', i: 'image', h: '06-galeria.html', only: 'duena' },
  { grp: 'Accesos', only: 'duena' },
  { id: 'usuarios', t: 'Usuarios', i: 'key', h: '07-usuarios.html', only: 'duena' },
  { id: 'perfil', t: 'Mi perfil', i: 'user', h: '09-mi-perfil.html', only: 'coach' },
  { grp: 'Para ti' },
  { id: 'avisos', t: 'Avisos', i: 'bell', h: '12-avisos.html', badge: 2, bl: '2 avisos sin leer' },
  { id: 'cuenta', t: 'Mi cuenta', i: 'lock', h: '12-avisos.html#cuenta' },
];
const DOCK = [
  { id: 'inicio', t: 'Inicio', i: 'home', h: '02-inicio.html' },
  { id: 'estudio', t: 'Estudio', i: 'store', h: '03-estudio.html', only: 'duena' },
  { id: 'equipo', t: 'Equipo', i: 'users', h: '04-equipo.html', only: 'duena', badge: 1 },
  { id: 'galeria', t: 'Galería', i: 'image', h: '06-galeria.html', only: 'duena' },
  { id: 'perfil', t: 'Mi perfil', i: 'user', h: '09-mi-perfil.html', only: 'coach' },
  { id: 'avisos', t: 'Avisos', i: 'bell', h: '12-avisos.html', only: 'coach', badge: 2 },
  { id: 'mas', t: 'Más', i: 'menu', open: 'mas' },
];
const only = (o) => (o ? ` data-only="${o}"` : '');
const cur = (a, id) => (a === id ? ' aria-current="page"' : '');

export function shell(o) {
  const a = o.active;
  const side = NAV.map((n) => n.grp ? `<p class="grp"${only(n.only)}>${n.grp}</p>` :
    `<a class="ni" href="${n.h}"${only(n.only)}${cur(a, n.id)}>${ic(n.i)}<span>${n.t}</span>${n.badge ? `<span class="badge" aria-label="${n.bl}">${n.badge}</span>` : ''}</a>`).join('');
  const dock = DOCK.map((n) => n.open ?
    `<a href="#" role="button" data-open="${n.open}"${cur(['usuarios', 'cuenta'].includes(a) ? 'mas' : '', 'mas')}${a === 'avisos' ? ' data-cur-duena' : ''}>${ic(n.i)}<span>${n.t}</span></a>` :
    `<a href="${n.h}"${only(n.only)}${cur(a, n.id)}>${ic(n.i)}<span>${n.t}</span>${n.badge ? `<span class="badge" aria-hidden="true">${n.badge}</span>` : ''}</a>`).join('');
  const crumbs = o.crumbs ? `<nav class="crumbs only-d" aria-label="Estás en">${o.crumbs.map((c, i) => (c[1] ? `<a href="${c[1]}">${c[0]}</a>${ic('cr', 's')}` : `<b>${c[0]}</b>`)).join('')}</nav>` : '';
  const left = o.back ?
    `<a class="back only-m" href="${o.back[1]}">${ic('cl')}<span>${o.back[0]}</span></a>` :
    `<a class="only-m" href="02-inicio.html" aria-label="LÜMA, ir a Inicio"><svg class="wm" viewBox="397 237 685 222" aria-hidden="true">{{wordmark}}</svg></a>`;
  const mas = sheet('mas', 'Más', `
    <a class="row" href="12-avisos.html#cuenta" style="border:0"><span data-only="duena">${av('xi', 'l')}</span><span data-only="coach">${av('at', 'l')}</span><span class="t"><b data-only="duena">Ximena</b><b data-only="coach">Andrea Silva Tappan</b><span data-only="duena">Dueña · Mi cuenta</span><span data-only="coach">Coach · Mi cuenta</span></span>${ic('cr', 'chev')}</a>
    <div class="card" style="padding:4px 16px"><div class="rows">
      <a class="row" href="12-avisos.html">${ic('bell')}<span class="t"><b>Avisos</b></span><span class="badge">2</span>${ic('cr', 'chev')}</a>
      <a class="row" href="07-usuarios.html" data-only="duena">${ic('key')}<span class="t"><b>Usuarios</b><span>Quién entra al panel y qué puede hacer</span></span>${ic('cr', 'chev')}</a>
      <a class="row" href="https://lumapilates.mx" target="_blank" rel="noopener">${ic('globe')}<span class="t"><b>Ver mi página</b><span>lumapilates.mx</span></span>${ic('ext', 'chev')}</a>
    </div></div>
    <a class="btn ghost block" href="01-entrar.html">${ic('logout')}Cerrar sesión</a>`);
  const K = [['Inicio', '02-inicio.html', 'home', 'Ir'], ['Estudio: contacto, dirección y horario', '03-estudio.html', 'store', 'Tu página'], ['Equipo', '04-equipo.html', 'users', 'Tu página'], ['Gaby', '05-ficha.html', 'user', 'Equipo'], ['Galería', '06-galeria.html', 'image', 'Tu página'], ['Usuarios', '07-usuarios.html', 'key', 'Accesos'], ['Agregar persona', '07-usuarios.html#agregar', 'userplus', 'Acción'], ['Publicar cambios', '11-publicar.html', 'send', 'Acción'], ['Avisos', '12-avisos.html', 'bell', 'Para ti'], ['Mi cuenta', '12-avisos.html#cuenta', 'user', 'Para ti']];
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return `
<div class="app">
  <aside class="side" aria-label="Menú">
    <a href="02-inicio.html" aria-label="LÜMA, ir a Inicio"><svg class="wm" viewBox="397 237 685 222" aria-hidden="true">{{wordmark}}</svg></a>
    <p class="tag">Panel del equipo</p>
    <nav>${side}</nav>
    <span class="sp"></span>
    <a class="ni" href="https://lumapilates.mx" target="_blank" rel="noopener">${ic('globe')}<span>Ver mi página</span>${ic('ext', 's')}</a>
    <a class="me" href="12-avisos.html#cuenta"><span data-only="duena">${av('xi')}</span><span data-only="coach">${av('at')}</span><span><b data-only="duena">Ximena</b><b data-only="coach">Andrea</b><span data-only="duena">Dueña</span><span data-only="coach">Coach</span></span></a>
  </aside>
  <div class="main" id="main">
    <header class="top">
      ${left}${crumbs}<span class="grow"></span>
      <button type="button" class="kbtn" data-open="cmdk">${ic('search', 's')}<span>Buscar o ir a…</span><kbd>Ctrl K</kbd></button>
      <a class="pub" href="11-publicar.html"><span class="dot" aria-hidden="true"></span><span><span class="n num">3</span> <span class="txt">cambios sin publicar</span></span><span class="go">Publicar</span><span class="ok-t">${ic('check', 's')}<span class="only-d">Tu página está al día</span><span class="only-m">Al día</span></span></a>
      <a class="ib bell" href="12-avisos.html" aria-label="Avisos, 2 sin leer">${ic('bell')}<span class="badge" aria-hidden="true">2</span></a>
    </header>
    <main class="page">${o.body}</main>
  </div>
  <nav class="dock" aria-label="Secciones">${dock}</nav>
  ${o.savebar ? `<div class="savebar" role="region" aria-label="Cambios sin guardar"><span class="st"><span class="dot" aria-hidden="true"></span><span id="sb-t">${o.savebar === true ? 'Cambios sin guardar' : o.savebar}</span></span><button type="button" class="btn x" id="sb-x">Descartar</button><button type="button" class="btn go" id="sb-go">Guardar</button></div>` : ''}
</div>
${mas}
<div class="cmdk" id="cmdk" role="dialog" aria-modal="true" aria-label="Buscar o ir a"><div class="q">${ic('search')}<input type="text" placeholder="¿A dónde vamos?" aria-label="Buscar" autocomplete="off">${closeBtn}</div><ul>${K.map((k) => `<li data-k="${norm(k[0] + ' ' + k[3])}"><a href="${k[1]}">${ic(k[2])}${k[0]}<span>${k[3]}</span></a></li>`).join('')}</ul><p class="none" hidden>No encontré eso. Prueba con “equipo”, “horario” o “publicar”.</p></div>
${o.extra || ''}`;
}

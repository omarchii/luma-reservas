import { ic, av, shell, sheet, T, msg } from '../lib.mjs';
const U = [
  ['xi', 'Ximena', 'Dueña', 'Todo', 'Ahora', 'ok', 'Activa', 'Tú'],
  ['va', 'Valeria', 'Dueña', 'Todo', 'Hoy, 3:20 p. m.', 'ok', 'Activa'],
  ['an', 'Angelia', 'Dueña', 'Todo', 'Hoy, 2:58 p. m.', 'ok', 'Activa'],
  ['rc', 'Recepción', 'Recepción', 'Datos del estudio', 'Hoy, 7:02 a. m.', 'ok', 'Activa'],
  ['mt', 'Mary Tere', 'Coach', 'Su perfil', 'Hace 3 días', 'ok', 'Activa'],
  ['ga', 'Gaby', 'Coach', 'Su perfil y la galería', 'Ayer, 7:12 p. m.', 'ok', 'Activa'],
  ['ve', 'Vero', 'Coach', 'Su perfil', 'Todavía no entra', 'warn', 'Invitación enviada'],
  ['vs', 'Valeria de Santiago Ruiz', 'Coach', 'Su perfil', 'Hace 1 semana', 'ok', 'Activa'],
  ['at', 'Andrea Silva Tappan', 'Coach', 'Su perfil', 'Hoy, 1:10 p. m.', 'ok', 'Activa'],
];
const mail = (k) => (k === 'rc' ? 'recepcion@lumapilates.mx' : T[k].mail);
const pic = (k) => (k === 'rc' ? `<span class="av ini" aria-hidden="true">R</span>` : av(k));
const tr = (u) => `<tr data-rol="${u[2]}" data-q="${(u[1] + ' ' + mail(u[0]) + ' ' + u[2]).toLowerCase()}">
  <td><a class="per" href="08-persona.html">${pic(u[0])}<span class="t"><b>${u[1]}${u[7] ? ` <span class="pill" style="min-height:22px;padding:1px 9px">${u[7]}</span>` : ''}</b><span>${mail(u[0])}</span></span></a></td>
  <td data-l="Rol">${u[2]}</td><td data-l="Puede editar">${u[3]}</td><td data-l="Entró por última vez">${u[4]}</td>
  <td><span class="pill ${u[5]}"><span class="dot"></span>${u[6]}</span></td>
  <td class="go"><a class="ib" href="08-persona.html" aria-label="Abrir la cuenta de ${u[1]}">${ic('cr')}</a></td></tr>`;
const rol = (v, t, d, on) => `<label class="rolc"><input type="radio" name="rol" value="${v}" ${on ? 'checked' : ''}><span class="rb" aria-hidden="true"></span><span class="t"><b>${t}</b><span>${d}</span></span></label>`;
const add = sheet('agregar', 'Agregar persona', `
  <p class="muted">Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla.</p>
  <div class="field" id="f-n"><label for="p-n">Nombre</label><input class="input" id="p-n" autocomplete="off" placeholder="Ej. Daniela">${msg('m-n', 'Escribe su nombre.')}</div>
  <div class="field" id="f-m"><label for="p-m">Correo</label><input class="input" id="p-m" type="email" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="nombre@correo.com">${msg('m-m', 'A este correo le falta algo. Debe verse como nombre@correo.com.')}</div>
  <fieldset class="rolf"><legend class="label">¿Qué va a hacer en el panel?</legend>
    ${rol('Coach', 'Coach', 'Edita su propio perfil. Sus cambios pasan por una dueña antes de publicarse.', true)}
    ${rol('Recepción', 'Recepción', 'Edita los datos del estudio: horario, dirección y contacto. No publica.')}
    ${rol('Dueña', 'Dueña', 'Hace todo: edita, aprueba, publica y decide quién entra.')}
  </fieldset>
  <p class="hint">${ic('info', 's')} Después puedes afinar sus permisos uno por uno desde su cuenta.</p>`,
  `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" id="inv">${ic('send', 's')}Mandar invitación</button>`, { eyebrow: 'Usuarios' });
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Accesos</p><h1 style="margin-top:10px">Quién entra al <em>panel</em></h1><p class="lead" style="margin-top:8px">9 personas del equipo y lo que puede hacer cada una.</p></div>
  <div class="acts"><button type="button" class="btn" data-open="agregar">${ic('userplus', 's')}Agregar persona</button></div>
</header>
<div class="tools rise" style="--i:1">
  <div class="seg" id="flt" role="group" aria-label="Filtrar por rol" data-clipok><button type="button" aria-pressed="true" data-v="">Todas</button><button type="button" aria-pressed="false" data-v="Dueña">Dueñas</button><button type="button" aria-pressed="false" data-v="Recepción">Recepción</button><button type="button" aria-pressed="false" data-v="Coach">Coaches</button></div>
  <label class="srch">${ic('search', 's')}<span class="sr">Buscar persona</span><input class="input" id="q" type="search" placeholder="Buscar por nombre o correo"></label>
</div>
<section class="card rise tblc" style="--i:2">
  <table class="tbl">
    <thead><tr><th>Persona</th><th>Rol</th><th>Puede editar</th><th>Entró por última vez</th><th>Estado</th><th><span class="sr">Abrir</span></th></tr></thead>
    <tbody id="tb">
      <tr class="new" data-show="invitada" data-rol="Recepción" data-q="daniela daniela@ejemplo.mx recepción"><td><a class="per" href="08-persona.html"><span class="av ini" aria-hidden="true">D</span><span class="t"><b>Daniela <span class="pill hi" style="min-height:22px;padding:1px 9px">Nueva</span></b><span>daniela@ejemplo.mx</span></span></a></td><td data-l="Rol">Recepción</td><td data-l="Puede editar">Datos del estudio</td><td data-l="Entró por última vez">Todavía no entra</td><td><span class="pill warn"><span class="dot"></span>Invitación enviada</span></td><td class="go"><a class="ib" href="08-persona.html" aria-label="Abrir la cuenta de Daniela">${ic('cr')}</a></td></tr>
      ${U.map(tr).join('')}
    </tbody>
  </table>
  <div class="empty" id="none" hidden><div class="niche">${ic('search')}</div><h3>No encontré a nadie con ese nombre</h3><p>Revisa cómo lo escribiste o quita el filtro.</p><button type="button" class="btn soft" id="clr">Quitar búsqueda y filtro</button></div>
</section>`;
export default {
  file: '07-usuarios.html', title: 'Usuarios',
  states: [['lista', 'Lista'], ['agregar', 'Agregar persona'], ['invitada', 'Invitación enviada'], ['sin-resultados', 'Búsqueda sin resultados']],
  cfg: { agregar: { open: 'agregar' } },
  css: `
.tools{display:flex;flex-direction:column;gap:12px}
.tools .seg{overflow-x:auto;scrollbar-width:none;align-self:flex-start;max-width:100%}
.srch{position:relative;display:block}
.srch .ic{position:absolute;left:16px;top:50%;transform:translateY(-50%);color:var(--muted)}
.srch .input{padding-left:44px;border-radius:99px;min-height:48px}
.tblc{padding:4px 16px}
.tbl{width:100%;border-collapse:collapse;text-align:left}
.tbl thead{display:none}
.tbl tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;align-items:center;padding:14px 0;border-top:1px solid var(--line)}
.tbl tbody tr:first-child,.tbl tbody tr[hidden]+tr:not([hidden]):first-of-type{border-top:0}
.tbl td{padding:0;min-width:0}
.tbl td:nth-child(1){grid-column:1}
.tbl td:nth-child(2),.tbl td:nth-child(3),.tbl td:nth-child(4){display:none}
.tbl td:nth-child(5){grid-column:1;padding-left:58px}
.tbl td.go{grid-column:2;grid-row:1/3}
.per{display:flex;align-items:center;gap:14px;text-decoration:none;min-height:48px}
.per .t{min-width:0}
.per b{display:flex;align-items:center;gap:8px;font-weight:500;line-height:1.3}
.per .t>span{display:block;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbl tr.new{animation:flash 1.6s var(--e-out);border-radius:12px}
.rolf{border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:10px;min-width:0}
.rolf legend{padding:0;margin-bottom:8px}
.rolc{position:relative;display:flex;gap:14px;align-items:flex-start;padding:14px 16px;border-radius:var(--r-m);background:var(--surface);box-shadow:inset 0 0 0 1px var(--field);cursor:pointer;transition:box-shadow var(--t-fast),background-color var(--t-fast)}
.rolc input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.rolc .rb{flex:none;width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 2px var(--field);margin-top:1px;display:grid;place-items:center;transition:box-shadow var(--t-fast)}
.rolc .rb::after{content:"";width:12px;height:12px;border-radius:50%;background:var(--primary);transform:scale(0);transition:transform var(--t-sheet) var(--e-spring)}
.rolc b{display:block;font-weight:500}.rolc .t span{color:var(--muted);line-height:1.4;display:block}
.rolc:has(input:checked){box-shadow:inset 0 0 0 2px var(--primary);background:var(--tint)}
.rolc:has(input:checked) .rb{box-shadow:inset 0 0 0 2px var(--primary)}
.rolc:has(input:checked) .rb::after{transform:none}
.rolc:has(input:focus-visible){outline:3px solid var(--accent);outline-offset:3px}
.hint .ic{vertical-align:-3px}
@media(min-width:1024px){
  .tools{flex-direction:row;align-items:center;justify-content:space-between}
  .srch{width:340px}
  .tblc{padding:6px 10px 10px}
  .tbl thead{display:table-header-group}
  .tbl tr{display:table-row;border:0}
  .tbl th{font:500 14px/1 var(--f-text);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);padding:16px 14px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
  .tbl td,.tbl td:nth-child(2),.tbl td:nth-child(3),.tbl td:nth-child(4){display:table-cell;padding:8px 14px;border-top:1px solid var(--line);vertical-align:middle}
  .tbl td:nth-child(5){padding-left:14px}
  .tbl tbody tr:first-child td{border-top:0}
  .tbl tbody tr{transition:background-color var(--t-fast)}
  .tbl tbody tr:hover{background:var(--tint)}
  .tbl tbody tr td:first-child{border-radius:12px 0 0 12px}.tbl tbody tr td:last-child{border-radius:0 12px 12px 0}
  .tbl td.go{width:60px;text-align:right}
}
`,
  body: shell({ active: 'usuarios', body, extra: add }),
  js: `
const q=$('#q');let rolF='';
function filter(){const v=q.value.trim().toLowerCase();let n=0;$$('#tb tr').forEach(r=>{if(r.dataset.show&&LU.state!=='invitada'){r.hidden=true;return}const ok=(!rolF||r.dataset.rol===rolF)&&(!v||r.dataset.q.includes(v));r.hidden=!ok;if(ok)n++});$('#none').hidden=n>0;$('.tbl').hidden=n===0}
q.addEventListener('input',filter);$('#flt').addEventListener('lu:seg',e=>{rolF=e.detail;filter()});
$('#clr').addEventListener('click',()=>{q.value='';rolF='';$$('#flt button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0));LU.segSync();filter();q.focus()});
$('#inv').addEventListener('click',()=>{let ok=true;const n=$('#p-n'),m=$('#p-m');$('#f-n').classList.toggle('bad',!n.value.trim());$('#f-m').classList.toggle('bad',!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(m.value.trim()));
  const b=$('.sheet.on .field.bad input');if(b){b.focus();return}
  LU.setState('invitada',{user:1})});
$$('#agregar input').forEach(i=>i.addEventListener('input',()=>i.closest('.field')&&i.closest('.field').classList.remove('bad')));
LU.onState((s,o)=>{q.value=s==='sin-resultados'?'Mariana':'';rolF='';$$('#flt button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0));$$('.field.bad').forEach(f=>f.classList.remove('bad'));LU.segSync();filter();
  if(s==='invitada')LU.toast('Invitación enviada a daniela@ejemplo.mx. El enlace le sirve 48 horas.',{action:'Deshacer',onAction:()=>LU.setState('lista',{user:1})})});
`,
};

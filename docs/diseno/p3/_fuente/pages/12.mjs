import { ic, av, shell, msg } from '../lib.mjs';
const n = (k, html, when, href, cta, unread) => `<li class="nt${unread ? ' un' : ''}"><a class="nt-a" href="${href}">${k === 'sys' ? `<span class="av ini" aria-hidden="true">${ic('globe')}</span>` : av(k)}<span class="t"><span class="tx">${html}</span><span class="wh">${when}</span></span>${unread ? '<span class="ud"><span class="sr">Sin leer</span></span>' : ''}</a>${cta ? `<a class="btn soft sm" href="${href}">${cta}</a>` : ''}</li>`;
const body = `
<!-- ============ AVISOS ============ -->
<div data-show="avisos leidos vacio" class="col">
<header class="ph rise">
  <div><p class="eyebrow rule">Para ti</p><h1 style="margin-top:10px">Avisos</h1></div>
  <div class="acts" data-show="avisos"><button type="button" class="btn soft" id="allread">${ic('check', 's')}Marcar todo como leído</button></div>
</header>
<div data-show="avisos leidos" class="stack">
  <div class="seg rise" id="flt" role="group" aria-label="Filtrar avisos" style="align-self:flex-start;--i:1"><button type="button" aria-pressed="true" data-v="all">Todos</button><button type="button" aria-pressed="false" data-v="un">Sin leer <span class="num" id="uc">2</span></button></div>
  <section class="rise" style="--i:2"><h2 class="dayh">Hoy</h2><ul class="card nlist">
    ${n('at', '<b>Andrea</b> propone cambios a su perfil. Tú decides si salen en la página.', 'Hace 2 horas', '10-solicitud.html', 'Revisar', true)}
    ${n('va', '<b>Valeria</b> cambió el horario del sábado. Todavía no está publicado.', '3:20 p. m.', '11-publicar.html', '', true)}
    ${n('sys', 'Se <b>publicaron 2 cambios</b> en tu página: el teléfono y la foto 1 de la galería.', '2:47 p. m.', '11-publicar.html#al-dia', '', false)}
  </ul></section>
  <section class="rise" style="--i:3"><h2 class="dayh">Esta semana</h2><ul class="card nlist">
    ${n('ga', '<b>Gaby</b> entró al panel por primera vez.', 'Ayer, 7:12 p. m.', '08-persona.html', '', false)}
    ${n('ve', '<b>Vero</b> todavía no acepta su invitación. La mandaste hace 5 días.', 'Lunes', '07-usuarios.html', 'Mandarla otra vez', false)}
  </ul></section>
  <div class="empty" id="noun" hidden><div class="niche">${ic('check')}</div><h3>No tienes avisos sin leer</h3><p>Ya viste todo. Buen trabajo.</p></div>
</div>
<div data-show="vacio" class="empty rise"><div class="niche">${ic('bell')}</div><h2>Todo tranquilo por aquí</h2><p>Te avisamos cuando una coach proponga un cambio, cuando alguien publique o cuando una invitación se quede sin abrir.</p><a class="btn ghost" href="02-inicio.html">Volver al inicio</a></div>
</div>

<!-- ============ SIN ACCESO ============ -->
<div data-show="sin-acceso" class="empty rise" style="max-width:520px;padding-top:56px">
  <div class="niche">${ic('lock')}</div>
  <h1 style="font-size:34px">Esta parte la llevan <em>las dueñas</em></h1>
  <p class="lead">“Usuarios” es de Ximena, Valeria y Angelia. Si necesitas algo de aquí, pídeselo a cualquiera de ellas.</p>
  <div class="eacts"><a class="btn lg" href="09-mi-perfil.html">Ir a mi perfil</a><a class="btn lg ghost" href="02-inicio.html#coach">Volver al inicio</a></div>
</div>

<!-- ============ MI CUENTA ============ -->
<div data-show="cuenta" class="stack" style="gap:26px">
<header class="ph rise"><div class="who">${av('xi', 'l')}<div><p class="eyebrow">Mi cuenta</p><h1 style="margin-top:6px">Ximena</h1></div></div></header>
<div class="acc">
  <section class="card rise" style="--i:1"><div class="card-h"><h2>Tus datos</h2></div>
    <div class="form">
      <div class="field"><label for="c-n">Nombre</label><input class="input" id="c-n" value="Ximena" autocomplete="given-name"></div>
      <div class="field"><label for="c-m">Correo</label><input class="input" id="c-m" value="ximena@lumapilates.mx" readonly aria-describedby="h-cm"><p class="hint" id="h-cm">${ic('lock', 's')} Con este correo entras. Para cambiarlo, pídeselo a otra dueña.</p></div>
      <div><button type="button" class="btn sm" id="save-n">Guardar nombre</button></div>
    </div>
  </section>
  <section class="card rise" style="--i:2"><div class="card-h"><h2>Contraseña</h2></div>
    <div id="pw-closed"><p class="muted" style="margin-bottom:14px">La cambiaste por última vez el 2 de noviembre.</p><button type="button" class="btn soft" id="pw-open">${ic('lock', 's')}Cambiar contraseña</button></div>
    <form id="pw-form" class="form" hidden novalidate>
      <div class="field" id="f-p1"><label for="p1">Contraseña de ahora</label><div class="pw"><input class="input" id="p1" type="password" autocomplete="current-password"><button type="button" class="show" aria-pressed="false" aria-controls="p1">${ic('eye')}<span>Mostrar</span></button></div>${msg('m-p1', 'Escribe tu contraseña de ahora.')}</div>
      <div class="field" id="f-p2"><label for="p2">Contraseña nueva</label><div class="pw"><input class="input" id="p2" type="password" autocomplete="new-password" aria-describedby="h-p2"><button type="button" class="show" aria-pressed="false" aria-controls="p2">${ic('eye')}<span>Mostrar</span></button></div>${msg('m-p2', 'Le faltan letras o números: deben ser 8 o más, con al menos una letra y un número.')}<p class="hint" id="h-p2">8 letras o números, o más. Al menos una letra y un número.</p></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button type="submit" class="btn">Guardar contraseña</button><button type="button" class="btn ghost" id="pw-x">Cancelar</button></div>
    </form>
  </section>
  <section class="card rise" style="--i:3;padding-bottom:8px"><div class="card-h" style="margin-bottom:0"><h2>Avisos por correo</h2></div>
    <div class="toggle-row"><div class="t"><b id="a1">Cuando una coach propone un cambio</b><span>Para que no se quede esperando.</span></div><button type="button" class="switch" role="switch" aria-checked="true" aria-labelledby="a1" data-say="las propuestas de las coaches"></button></div>
    <div class="toggle-row"><div class="t"><b id="a2">Cuando alguien publica</b><span>Un resumen de lo que salió en la página.</span></div><button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="a2" data-say="lo que se publica"></button></div>
  </section>
  <section class="card rise" style="--i:4"><div class="card-h"><h2>Cómo se ve el panel</h2></div>
    <div class="field"><span class="label" id="l-sz">Tamaño de la letra</span><div class="seg" id="sz" role="group" aria-labelledby="l-sz"><button type="button" aria-pressed="true" data-v="1">Normal</button><button type="button" aria-pressed="false" data-v="1.1">Grande</button><button type="button" aria-pressed="false" data-v="1.2">Más grande</button></div><p class="hint">Se queda así en este teléfono o computadora.</p></div>
  </section>
  <section class="card sunk rise ses" style="--i:5"><div><h3>Sesión</h3><p class="muted">Entraste hoy a las 12:40 p. m. desde este teléfono.</p></div><div class="sesb"><a class="btn ghost" href="01-entrar.html">${ic('logout', 's')}Cerrar sesión</a><button type="button" class="btn quiet" id="allout">Cerrar en todos mis dispositivos</button></div></section>
</div>
</div>`;
export default {
  file: '12-avisos.html', title: 'Avisos y Mi cuenta', pub: 3,
  states: [['avisos', 'Avisos'], ['leidos', 'Todo leído'], ['vacio', 'Sin avisos'], ['sin-acceso', 'Sin acceso (coach)'], ['cuenta', 'Mi cuenta']],
  cfg: { 'sin-acceso': { role: 'coach', pub: 0 } },
  css: `
.col{display:flex;flex-direction:column;gap:26px;max-width:760px;width:100%;margin:0 auto}
.dayh{font:500 14px/1.2 var(--f-text);letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin:0 0 10px 4px}
.nlist{padding:4px 8px}
.nt{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;padding:6px 8px;border-top:1px solid var(--line);border-radius:14px;transition:background-color var(--t-base)}
.nt:first-child{border-top-color:transparent}
.nt-a{flex:1;min-width:0;display:flex;align-items:flex-start;gap:14px;padding:10px 0;text-decoration:none;min-height:64px}
.nt .t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.nt .tx{line-height:1.4;color:var(--muted)}.nt .tx b{font-weight:500;color:var(--ink)}
.nt .wh{color:var(--muted);font-size:15px}
.nt.un{background:var(--accent-soft)}
.nt.un .tx{color:var(--ink)}
.nt.un+.nt,.nt.un{border-top-color:transparent}
.nt.un+.nt.un{margin-top:4px}
.nt .ud{width:11px;height:11px;border-radius:50%;background:var(--accent);margin-top:8px;flex:none}
.nt .btn{margin:0 0 10px 58px}
@media(max-width:1023px){.nt-a{flex:1 1 100%}}
.nt .av.ini{color:var(--ink);background:var(--tint)}
#uc{display:inline-grid;place-items:center;min-width:22px;height:22px;border-radius:99px;background:var(--hi);color:var(--on-hi);font-size:14px;margin-left:4px}
.eacts{display:flex;flex-direction:column;gap:10px;width:100%;margin-top:8px}
.who{display:flex;align-items:center;gap:16px}
.acc{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
.hint .ic{vertical-align:-3px}
.ses{display:flex;flex-direction:column;gap:14px}
.sesb{display:flex;flex-wrap:wrap;gap:8px}
@media(min-width:1024px){
  .nt .btn{margin:0 4px 0 0}
  .nt{flex-wrap:nowrap}
  .eacts{flex-direction:row;justify-content:center}
  .acc{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;align-items:start}
  .ses{grid-column:1/-1;flex-direction:row;align-items:center;justify-content:space-between}
}
`,
  body: shell({ active: 'avisos', body }),
  js: `
function unread(){const k=$$('.nt.un').length;$('#uc').textContent=k;$('#uc').hidden=!k;$$('.bell .badge,.side .ni[href^="12-avisos.html"]:not([href*="cuenta"]) .badge,.dock .badge,#mas .badge').forEach(b=>{b.textContent=k;b.hidden=!k});const ar=$('#allread');if(ar)ar.disabled=!k;return k}
function filt(v){$$('.nt').forEach(li=>li.hidden=v==='un'&&!li.classList.contains('un'));$$('.nlist').forEach(l=>l.parentElement.hidden=!$$('.nt:not([hidden])',l).length);$('#noun').hidden=!(v==='un'&&!$$('.nt.un').length)}
let fv='all';$('#flt').addEventListener('lu:seg',e=>{fv=e.detail;filt(fv)});
$('#allread').addEventListener('click',()=>{const was=$$('.nt.un');was.forEach(li=>li.classList.remove('un'));unread();filt(fv);LU.toast('Marcaste todo como leído.',{action:'Deshacer',onAction:()=>{was.forEach(li=>li.classList.add('un'));unread();filt(fv)}})});
$$('.nt-a').forEach(a=>a.addEventListener('click',()=>{a.parentElement.classList.remove('un');unread()}));
document.addEventListener('lu:switch',e=>{LU.toast(e.detail?'Te avisaremos por correo de '+e.target.dataset.say+'.':'Ya no te llegará correo de '+e.target.dataset.say+'.',{action:'Deshacer',onAction:()=>e.target.setAttribute('aria-checked',!e.detail)})});
$('#sz').addEventListener('lu:seg',e=>{$('.page').style.zoom=e.detail;setTimeout(LU.segSync,30)});
$('#save-n').addEventListener('click',()=>LU.toast('Nombre guardado.'));
$('#allout').addEventListener('click',()=>LU.toast('Cerramos tu sesión en los demás dispositivos. Aquí sigues dentro.'));
const pf=$('#pw-form');$('#pw-open').addEventListener('click',()=>{pf.hidden=false;$('#pw-closed').hidden=true;$('#p1').focus()});
$('#pw-x').addEventListener('click',()=>{pf.hidden=true;$('#pw-closed').hidden=false;pf.reset();$$('.field.bad',pf).forEach(f=>f.classList.remove('bad'))});
pf.addEventListener('submit',e=>{e.preventDefault();const a=$('#p1'),b=$('#p2');$('#f-p1').classList.toggle('bad',!a.value);const ok=b.value.length>=8&&/[a-zA-Z]/.test(b.value)&&/\\d/.test(b.value);$('#f-p2').classList.toggle('bad',!ok);const bad=$('.field.bad input',pf);if(bad){bad.focus();return}$('#pw-x').click();LU.toast('Contraseña cambiada.')});
pf.addEventListener('input',e=>{const f=e.target.closest('.field');f&&f.classList.remove('bad')});
LU.onState(s=>{$('.page').style.zoom='';$$('#sz button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0));$$('.nt').forEach((li,i)=>li.classList.toggle('un',s!=='leidos'&&s!=='vacio'&&i<2));fv='all';$$('#flt button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0));
  if(s==='vacio'||s==='leidos'){$$('.nt').forEach(li=>li.classList.remove('un'))}unread();filt('all');
  const isAcc=s==='cuenta';$$('.side .ni').forEach(a=>{const h=a.getAttribute('href')||'';if(h.startsWith('12-avisos.html')){const acc=h.includes('cuenta');if(acc===isAcc&&s!=='sin-acceso')a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}});
  LU.segSync()});
`,
};

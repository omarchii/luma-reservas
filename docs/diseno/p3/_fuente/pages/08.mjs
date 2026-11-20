import { ic, av, arch, shell, T, webcard, WEBCARD_CSS } from '../lib.mjs';
const perm = (id, t, d, on, o = {}) => `<div class="toggle-row" data-p="${id}" data-base="${o.base ? 1 : 0}"><div class="t"><b id="p-${id}">${t} <span class="pill hi extra" hidden>Extra para una coach</span></b><span>${d}</span></div><button type="button" class="switch" role="switch" aria-checked="${on}" aria-labelledby="p-${id}" data-say="${o.say}" ${o.lock ? 'disabled' : ''}></button></div>`;
const body = `
<div class="vc-bar" data-show="ver-como" role="status">${ic('eye')}<p><b>Estás viendo el panel como Gaby.</b> Solo puedes mirar; nada de lo que toques se guarda.</p><button type="button" class="btn sm light" data-go="normal">Salir de esta vista</button></div>

<div data-hide="ver-como" class="stack" style="gap:26px">
<header class="ph rise">
  <div><p class="eyebrow rule">Usuarios</p><h1 style="margin-top:10px">La cuenta de <em>Gaby</em></h1></div>
  <div class="acts"><button type="button" class="btn soft" data-go="ver-como">${ic('eye', 's')}Ver el panel como Gaby</button></div>
</header>
<div class="alert warn" data-show="desactivada">${ic('lock')}<div><p><b>Esta cuenta está desactivada.</b> Gaby no puede entrar al panel. Su ficha en tu página sigue igual.</p><div class="acts"><button type="button" class="btn sm" data-go="normal">Volver a activar</button></div></div></div>
<div class="split per">
  <aside class="stack">
    <section class="card idc rise" style="--i:1">
      ${arch('ga', 'width:112px')}
      <div class="idt"><h2>Gaby</h2><p class="muted">${T.ga.mail}</p><p style="margin-top:8px"><span class="pill ok" data-hide="desactivada"><span class="dot"></span>Activa</span><span class="pill line" data-show="desactivada">${ic('lock', 's')}Desactivada</span></p></div>
      <dl class="kv"><dt>Entró por última vez</dt><dd>Ayer, 7:12 p. m.</dd><dt>Tiene cuenta desde</dt><dd>12 de noviembre de 2026</dd><dt>La invitó</dt><dd>Valeria</dd></dl>
      <button type="button" class="btn soft block" id="reset">${ic('mail', 's')}Mandarle enlace de contraseña</button>
    </section>
  </aside>
  <div class="stack">
    <section class="card rise" style="--i:2" aria-labelledby="pt">
      <div class="card-h"><h2 id="pt">Qué puede hacer</h2></div>
      <div class="field" style="margin-bottom:6px"><span class="label" id="l-rol">Su rol</span><div class="seg" id="rolseg" role="group" aria-labelledby="l-rol"><button type="button" aria-pressed="true" data-v="Coach">Coach</button><button type="button" aria-pressed="false" data-v="Recepción">Recepción</button><button type="button" aria-pressed="false" data-v="Dueña">Dueña</button></div></div>
      <div class="says" aria-live="polite"><span class="eyebrow" style="font-size:13px">En pocas palabras</span><p id="says"></p><button type="button" class="link" id="norm" hidden>${ic('undo', 's')}Volver a lo normal de una coach</button></div>

      <h3 class="gh">Su perfil</h3>
      ${perm('perfil', 'Proponer cambios a su perfil', 'Su foto y su texto. Una dueña los revisa antes de publicarse.', true, { base: 1, lock: 1, say: 'proponer cambios a su perfil' })}
      ${perm('directo', 'Cambiar su perfil sin revisión', 'Lo que guarde se suma directo a los cambios por publicar.', false, { say: 'cambiar su perfil sin revisión' })}
      <h3 class="gh">Tu página</h3>
      ${perm('estudio', 'Editar los datos del estudio', 'Horario, dirección, contacto y redes.', false, { say: 'editar los datos del estudio' })}
      ${perm('equipo', 'Editar el equipo', 'Fichas de todas, orden y quién se muestra.', false, { say: 'editar el equipo' })}
      ${perm('galeria', 'Editar la galería', 'Las 3 fotos del estudio y sus descripciones.', true, { say: 'editar la galería' })}
      ${perm('publicar', 'Publicar', 'Mandar a lumapilates.mx los cambios guardados.', false, { say: 'publicar' })}
      <h3 class="gh">Accesos</h3>
      ${perm('aprobar', 'Aprobar lo que proponen las coaches', 'Revisar, ajustar, aprobar o regresar solicitudes.', false, { say: 'aprobar solicitudes' })}
      ${perm('usuarios', 'Decidir quién entra al panel', 'Invitar, cambiar permisos y desactivar cuentas.', false, { say: 'decidir quién entra al panel' })}
    </section>
    <section class="card danger-z rise" style="--i:3" data-hide="desactivada">
      <div><h3>Desactivar su cuenta</h3><p class="muted">Gaby ya no podrá entrar. No se borra nada y la puedes activar otra vez cuando quieras.</p></div>
      <button type="button" class="btn danger-q sm" data-open="dlg">Desactivar cuenta</button>
    </section>
  </div>
</div>
</div>

<!-- Ver como: lo que Gaby ve, en solo lectura -->
<div data-show="ver-como" class="vc" inert>
  <div class="vc-frame">
    <div class="vc-side only-d"><p class="tag">Lo que ve Gaby</p><span class="ni on">${ic('home')}Inicio</span><span class="ni">${ic('user')}Mi perfil</span><span class="ni">${ic('image')}Galería <span class="pill hi" style="margin-left:auto">Extra</span></span><span class="ni">${ic('bell')}Avisos</span><span class="ni off">${ic('lock')}Estudio</span><span class="ni off">${ic('lock')}Equipo</span><span class="ni off">${ic('lock')}Usuarios</span></div>
    <div class="vc-main">
      <p class="eyebrow rule">Jueves 19 de noviembre</p><h1 style="margin-top:10px">Buenas tardes, <em>Gaby.</em></h1>
      <div class="vc-grid">
        <div class="card vc-me">${webcard('ga')}<div><p class="eyebrow" style="font-size:13px">Así apareces en lumapilates.mx</p><h2 style="margin:8px 0">Tu perfil está <em>completo.</em></h2><p class="muted">¿Quieres cambiar algo? Propón el cambio y una dueña lo revisa.</p><span class="btn" style="margin-top:14px">${ic('pencil', 's')}Editar mi perfil</span></div></div>
        <div class="card"><p class="eyebrow" style="font-size:13px;margin-bottom:8px">También puede</p><div class="rows"><div class="row">${ic('image')}<span class="t"><b>Editar la galería</b><span>Un permiso extra que le diste tú</span></span></div><div class="row">${ic('bell')}<span class="t"><b>Ver sus avisos</b><span>Cuando aprueban o regresan sus cambios</span></span></div></div></div>
      </div>
    </div>
  </div>
</div>`;
const dlg = `<div class="dialog" id="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-d">
  <div class="dlg-who">${av('ga', 'l')}</div>
  <h2 id="dlg-t">¿Desactivar la cuenta de Gaby?</h2>
  <div id="dlg-d"><ul class="dl"><li>${ic('lock', 's')}Ya no podrá entrar al panel, desde ahorita.</li><li>${ic('check', 's')}Su ficha en tu página no cambia.</li><li>${ic('undo', 's')}La puedes volver a activar cuando quieras.</li></ul></div>
  <div class="acts"><button type="button" class="btn ghost" data-close autofocus>No, dejarla activa</button><button type="button" class="btn danger" id="deact">Sí, desactivar</button></div>
</div>`;
export default {
  file: '08-persona.html', title: 'Cuenta de Gaby',
  states: [['normal', 'Normal'], ['desactivar', 'Confirmar desactivar'], ['desactivada', 'Desactivada'], ['ver-como', 'Ver como']],
  cfg: { desactivar: { open: 'dlg' } },
  css: WEBCARD_CSS + `
.idc{display:flex;flex-direction:column;gap:16px}
.idc .arch{align-self:flex-start}
.gh{font:500 14px/1.2 var(--f-text);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:22px 0 2px;padding-top:18px;border-top:1px solid var(--line)}
.gh+.toggle-row{border-top:0}
.says{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:16px 18px;border-radius:var(--r-m);background:var(--tint);margin-top:12px}
.says p{font-size:18px;line-height:1.4}
.says p b{font-weight:500}
.toggle-row .extra{margin-left:4px;vertical-align:2px;min-height:22px;padding:1px 9px}
@media(max-width:1023px){.toggle-row .extra:not([hidden]){display:flex;width:max-content;margin:4px 0 2px}}
.danger-z{display:flex;flex-direction:column;gap:14px;align-items:flex-start;background:transparent;box-shadow:inset 0 0 0 1px var(--line)}
.dlg-who{margin-bottom:14px}
.dl{display:flex;flex-direction:column;gap:8px}.dl li{display:flex;gap:10px;align-items:flex-start;color:var(--muted)}.dl .ic{margin-top:4px;color:var(--ink)}
.vc-bar{position:sticky;top:64px;z-index:30;display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 14px 12px 18px;border-radius:var(--r-l);background:var(--primary);color:var(--on-primary);box-shadow:var(--shadow-lg)}
.vc-bar p{flex:1;min-width:200px;line-height:1.35}
.vc-bar b{font-weight:600}
.vc-frame{border-radius:var(--r-xl);overflow:hidden;box-shadow:0 0 0 2px var(--primary),var(--shadow);background:var(--bg);display:grid;grid-template-columns:minmax(0,1fr)}
.vc-main{padding:22px 18px 26px}
.vc-grid{display:grid;gap:14px;margin-top:20px}
.vc-me{display:grid;gap:18px}
.vc-me .webcard{max-width:220px}
.vc [class*="btn"]{pointer-events:none}
@media(min-width:1024px){
  .split.per{grid-template-columns:340px minmax(0,1fr)}
  .split.per>aside{position:sticky;top:88px}
  .danger-z{flex-direction:row;align-items:center;justify-content:space-between}
  .vc-bar{top:76px}
  .vc-frame{grid-template-columns:230px minmax(0,1fr)}
  .vc-side{display:flex!important;flex-direction:column;gap:4px;padding:24px 12px;background:var(--frame);color:var(--side-ink)}
  .vc-side .tag{font:500 13px/1.2 var(--f-text);letter-spacing:.16em;text-transform:uppercase;color:var(--side-muted);margin:0 12px 12px}
  .vc-side .ni{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:14px;font-weight:500}
  .vc-side .ni.on{background:var(--side-on);color:var(--side-on-ink)}
  .vc-side .ni.off{color:var(--side-muted);text-decoration:line-through;text-decoration-color:transparent;opacity:.75}
  .vc-main{padding:32px 36px 40px}
  .vc-grid{grid-template-columns:minmax(0,3fr) minmax(0,2fr);align-items:start}
  .vc-me{grid-template-columns:200px minmax(0,1fr);align-items:center}
}
`,
  body: shell({ active: 'usuarios', crumbs: [['Usuarios', '07-usuarios.html'], ['Gaby']], back: ['Usuarios', '07-usuarios.html'], body, extra: dlg }),
  js: `
const PRE={Coach:['perfil'],'Recepción':['perfil','estudio'],'Dueña':['perfil','directo','estudio','equipo','galeria','publicar','aprobar','usuarios']};
let rol='Coach';
function list(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' y '+a[a.length-1]}
function says(){const on=$$('[data-p]').filter(r=>$('.switch',r).getAttribute('aria-checked')==='true');const base=PRE[rol];
  $$('[data-p]').forEach(r=>{const isOn=$('.switch',r).getAttribute('aria-checked')==='true';$('.extra',r).hidden=!(isOn&&!base.includes(r.dataset.p));$('.extra',r).textContent='Extra para '+(rol==='Coach'?'una coach':rol==='Dueña'?'una dueña':'recepción')});
  const ids=on.map(r=>r.dataset.p);const diff=ids.length!==base.length||ids.some(i=>!base.includes(i));
  $('#says').innerHTML=rol==='Dueña'&&!diff?'Gaby puede <b>hacer todo</b>: editar, aprobar, publicar y decidir quién entra.':'Gaby puede <b>'+list(on.map(r=>$('.switch',r).dataset.say))+'</b>. Nada más.';
  const nb=$('#norm');nb.hidden=!diff;nb.lastChild.textContent='Volver a lo normal de '+(rol==='Coach'?'una coach':rol==='Dueña'?'una dueña':'recepción')}
function setAll(ids){$$('[data-p]').forEach(r=>$('.switch',r).setAttribute('aria-checked',ids.includes(r.dataset.p)))}
document.addEventListener('lu:switch',e=>{const r=e.target.closest('[data-p]');if(!r)return;says();const what=e.target.dataset.say;
  LU.toast(e.detail?'Listo. Gaby ya puede '+what+'.':'Listo. Gaby ya no puede '+what+'.',{action:'Deshacer',onAction:()=>{e.target.setAttribute('aria-checked',!e.detail);says()}})});
$('#rolseg').addEventListener('lu:seg',e=>{const before=rol,keep=$$('[data-p]').filter(r=>$('.switch',r).getAttribute('aria-checked')==='true').map(r=>r.dataset.p);rol=e.detail;setAll(PRE[rol]);says();
  LU.toast('Gaby ahora es '+rol+'.',{action:'Deshacer',onAction:()=>{rol=before;$$('#rolseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===rol));LU.segSync();setAll(keep);says()}})});
$('#norm').addEventListener('click',()=>{setAll(PRE[rol]);says()});
$('#reset').addEventListener('click',()=>LU.toast('Le mandamos el enlace a ${T.ga.mail}. Le sirve 1 hora.'));
$('#deact').addEventListener('click',()=>{LU.setState('desactivada',{user:1});LU.toast('Desactivaste la cuenta de Gaby.',{action:'Deshacer',onAction:()=>LU.setState('normal',{user:1})})});
LU.onState(s=>{rol='Coach';$$('#rolseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===rol));LU.segSync();setAll(['perfil','galeria']);says();
  $$('[data-p] .switch').forEach(b=>b.disabled=s==='desactivada'||b.closest('[data-p]').dataset.p==='perfil')});
`,
};

import { ic, av, shell, sheet, msg } from '../lib.mjs';
const prev = `
<div class="wprev">
  <div class="wprev-bar"><i></i><i></i><i></i><span>${ic('lock', 's')}lumapilates.mx</span></div>
  <div class="wprev-b">
    <p style="font:600 13px/1 Outfit;letter-spacing:.2em;text-transform:uppercase;color:rgba(44,44,44,.75);margin-bottom:10px">Visítanos</p>
    <h4>Te esperamos en el estudio</h4>
    <ul class="wp-list">
      <li><span class="wp-i">${ic('pin', 's')}</span><div><b>Dirección</b><p data-out="dir"></p><a data-out-href="mapa" href="#" tabindex="-1">Cómo llegar</a></div></li>
      <li><span class="wp-i">${ic('clock', 's')}</span><div><b>Horario</b><div data-out="horario"></div></div></li>
      <li><span class="wp-i">${ic('chat', 's')}</span><div><b>WhatsApp</b><p data-out="wa"></p></div></li>
      <li><span class="wp-i">${ic('mail', 's')}</span><div><b>Correo</b><p data-out="correo"></p></div></li>
      <li><span class="wp-i">${ic('insta', 's')}</span><div><b>Instagram</b><p>@<span data-out="ig"></span></p></div></li>
    </ul>
    <span class="wp-btn">Reserva tu clase</span>
  </div>
</div>`;
const hrow = (d, h) => `<div class="hrow"><div class="field"><label class="sr">Días</label><input class="input" data-h="d" value="${d}" placeholder="Ej. Sábado"></div><div class="field"><label class="sr">Horas</label><input class="input" data-h="h" value="${h}" placeholder="Ej. 7AM - 12PM"></div><button type="button" class="ib" data-del aria-label="Quitar este renglón">${ic('trash')}</button></div>`;
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Tu página</p><h1 style="margin-top:10px">Datos del <em>estudio</em></h1><p class="lead" style="margin-top:8px">Lo que ven tus alumnas para encontrarte y escribirte.</p></div>
  <div class="acts only-m"><button type="button" class="btn soft" data-open="prev">${ic('eye', 's')}Ver cómo se ve</button></div>
</header>

<div class="alert err" data-show="error" role="alert" tabindex="-1" id="errsum">${ic('alert')}<div><p><b>Hay 2 datos por corregir antes de guardar.</b></p><p>Te los marcamos abajo: el WhatsApp y el enlace del mapa.</p></div></div>

<div class="alert warn" data-show="conflicto" role="alert">${av('va')}<div style="flex:1;min-width:0"><p><b>Valeria cambió el horario mientras tú lo editabas.</b></p><p>Elige cuál se queda. El otro no se pierde: lo puedes recuperar con Deshacer.</p>
  <div class="cmp"><div><span class="eyebrow">El tuyo</span><p>Lunes a viernes · 6AM - 11AM · 5PM - 10PM<br>Sábado · 7AM - 12PM<br>Domingo · Cerrado</p></div><div><span class="eyebrow">El de Valeria</span><p>Lunes a sábado · 6AM - 11AM · 5PM - 9PM<br>Domingo · Cerrado</p></div></div>
  <div class="acts"><button type="button" class="btn sm" id="keep-mine">Quedarme con el mío</button><button type="button" class="btn sm ghost" id="keep-theirs">Usar el de Valeria</button></div></div></div>

<div class="split">
  <form class="stack" id="f" novalidate>
    <section class="card rise" style="--i:1" aria-labelledby="s-con">
      <div class="card-h"><h2 id="s-con">Contacto</h2></div>
      <div class="fgrid two">
        <div class="field" id="f-wa"><label for="wa">WhatsApp</label><input class="input" id="wa" type="tel" inputmode="tel" autocomplete="tel" data-bind="wa" data-def="+52 998 407 8307" aria-describedby="h-wa m-wa">${msg('m-wa', 'A este número le faltan dígitos. Deben ser 10, además del +52.')}<p class="hint" id="h-wa">Es el número del botón de WhatsApp.</p></div>
        <div class="field"><label for="correo">Correo</label><input class="input" id="correo" type="email" inputmode="email" data-bind="correo" data-def="hola@lumapilates.mx"></div>
      </div>
    </section>
    <section class="card rise" style="--i:2" aria-labelledby="s-dir">
      <div class="card-h"><h2 id="s-dir">Dirección</h2></div>
      <div class="form">
        <div class="field"><label for="dir">Dirección como se lee en tu página</label><textarea class="input" id="dir" rows="2" style="min-height:84px" data-bind="dir" data-def="Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535, Cancún"></textarea></div>
        <div class="field" id="f-mapa"><label for="mapa">Enlace de Google Maps</label><input class="input" id="mapa" type="url" inputmode="url" data-bind="mapa" data-def="https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA" aria-describedby="h-mapa m-mapa">${msg('m-mapa', 'Este enlace no parece de Google Maps. En Maps, toca Compartir, copia el enlace y pégalo aquí.')}<p class="hint" id="h-mapa">Es a donde lleva el botón “Cómo llegar”. <a class="link" style="min-height:0" href="https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA" target="_blank" rel="noopener">Probar enlace${ic('ext', 's')}</a></p></div>
      </div>
    </section>
    <section class="card rise" style="--i:3" aria-labelledby="s-hor">
      <div class="card-h"><h2 id="s-hor">Horario</h2><span class="pill acc" data-show="normal">${ic('clock', 's')}Cambio sin publicar</span></div>
      <p class="hint" style="margin:-6px 0 14px">Escríbelo tal como quieres que se lea. Un renglón por cada grupo de días.</p>
      <div class="hhead only-d"><span>Días</span><span>Horas</span></div>
      <div id="hrows"></div>
      <button type="button" class="btn soft sm" id="addrow" style="margin-top:6px">${ic('plus', 's')}Agregar renglón</button>
    </section>
    <section class="card rise" style="--i:4" aria-labelledby="s-red">
      <div class="card-h"><h2 id="s-red">Redes y reservas</h2></div>
      <div class="fgrid two">
        <div class="field"><label for="ig">Instagram</label><div class="pre"><span aria-hidden="true">@</span><input class="input" id="ig" data-bind="ig" data-def="lumapilates.cun" autocapitalize="none" spellcheck="false"></div></div>
        <div class="field"><label for="res">Enlace para reservar</label><input class="input" id="res" type="url" data-bind="res" data-def="https://luma-pilates.as.me/"><p class="hint">A donde lleva “Reserva tu clase”.</p></div>
      </div>
    </section>
  </form>
  <aside class="aside aside-m rise" style="--i:2" aria-label="Vista previa">
    <div class="prev-cap"><p class="eyebrow">Así se ve en tu página</p><span class="pill ok" id="livepill"><span class="dot"></span>En vivo</span></div>
    ${prev}
    <p class="hint" style="margin-top:12px">Se actualiza mientras escribes. Nada sale en lumapilates.mx hasta que publiques.</p>
  </aside>
</div>`;
export default {
  file: '03-estudio.html', title: 'Estudio',
  states: [['normal', 'Normal'], ['editando', 'Editando'], ['error', 'Error'], ['guardado', 'Guardado'], ['conflicto', 'Alguien más cambió esto']],
  cfg: { normal: { pub: 3 }, editando: { pub: 3, dirty: 1 }, error: { pub: 3, dirty: 1 }, guardado: { pub: 3 }, conflicto: { pub: 3, dirty: 1 } },
  css: `
.hrow{display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:8px;align-items:center;padding:12px 0;border-top:1px solid var(--line);animation:drop .3s var(--e-out)}
.hrow .field:first-child{grid-column:1}.hrow .field:nth-child(2){grid-column:1;grid-row:2}.hrow .ib{grid-row:1/3;grid-column:2;color:var(--muted)}
.hrow .ib:hover{color:var(--err);background:var(--err-soft)}
.hrow.out{opacity:0;transform:translateX(24px);transition:opacity .2s,transform .2s var(--e-in)}
.hhead{grid-template-columns:minmax(0,5fr) minmax(0,7fr) 44px;gap:8px;color:var(--muted);font-weight:500;padding-bottom:6px}
.pre{position:relative}.pre span{position:absolute;left:16px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:17px}.pre .input{padding-left:36px}
.cmp{display:grid;gap:10px;margin-top:12px}
.cmp>div{background:rgba(255,255,255,.55);border-radius:12px;padding:12px 14px;color:var(--ink)}
.cmp .eyebrow{font-size:13px;margin-bottom:4px;color:var(--warn)}
.wp-list{display:flex;flex-direction:column;gap:16px}
.wp-list li{display:flex;gap:14px;align-items:flex-start}
.wp-i{width:40px;height:40px;border-radius:50%;background:#fffdf8;display:grid;place-items:center;flex:none}
.wp-list b{display:block;font:600 13px/1.3 Outfit;letter-spacing:.08em;text-transform:uppercase;margin-bottom:2px}
.wp-list p,.wp-list div div{font-size:16px;line-height:1.45;overflow-wrap:anywhere;border-radius:6px}
.wp-list a{font-size:15px;color:#9c5449;text-underline-offset:3px}
.wp-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 28px;border-radius:99px;background:#2c2c2c;color:#f9f3e8;font:500 15px/1 Outfit;margin-top:20px}
@media(min-width:1024px){
  .hhead{display:grid!important}
  .hrow{grid-template-columns:minmax(0,5fr) minmax(0,7fr) 44px;padding:8px 0;border-top:0}
  .hrow .field:nth-child(2){grid-column:2;grid-row:1}.hrow .ib{grid-row:1;grid-column:3}
  .cmp{grid-template-columns:1fr 1fr}
}
`,
  body: shell({ active: 'estudio', body, savebar: true, extra: sheet('prev', 'Así se ve en tu página', prev + '<p class="hint">Nada sale en lumapilates.mx hasta que publiques.</p>') }),
  js: `
const ROW=${JSON.stringify(hrow('__D__', '__H__'))};
const H0=[['Lunes a sábado','6AM - 11AM · 5PM - 10PM'],['Domingo','Cerrado']];
const H1=[['Lunes a viernes','6AM - 11AM · 5PM - 10PM'],['Sábado','7AM - 12PM'],['Domingo','Cerrado']];
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function setRows(rows){$('#hrows').innerHTML=rows.map(r=>ROW.replace('__D__',esc(r[0])).replace('__H__',esc(r[1]))).join('')}
function getRows(){return $$('#hrows .hrow').map(r=>[$('[data-h=d]',r).value,$('[data-h=h]',r).value])}
function paint(flash){
  $$('[data-bind]').forEach(i=>$$('[data-out="'+i.dataset.bind+'"]').forEach(o=>{if(o.textContent!==i.value){o.textContent=i.value;if(flash){o.classList.remove('flash');void o.offsetWidth;o.classList.add('flash')}}}));
  const h=getRows().filter(r=>r[0]||r[1]).map(r=>'<p><b style="display:inline;font:500 16px Outfit;letter-spacing:0;text-transform:none">'+esc(r[0])+'</b> · '+esc(r[1])+'</p>').join('');
  $$('[data-out=horario]').forEach(o=>{if(o.innerHTML!==h){o.innerHTML=h;if(flash){o.classList.remove('flash');void o.offsetWidth;o.classList.add('flash')}}});
}
function reset(){$$('[data-bind]').forEach(i=>i.value=i.dataset.def);setRows(H0);$$('.field.bad').forEach(f=>f.classList.remove('bad'))}
function dirty(on){document.body.classList.toggle('dirty',on);$('#sb-t').textContent='Cambios sin guardar'}
LU.onState(s=>{
  reset();const go=$('#sb-go');go.disabled=false;go.innerHTML='Guardar';
  if(s==='editando'||s==='conflicto'){setRows(H1)}
  if(s==='guardado'){setRows(H1);LU.setPub(4);LU.toast('Guardado. Saldrá en tu página cuando publiques.',{action:'Deshacer',onAction:()=>{LU.setState('editando',{user:1});}})}
  if(s==='error'){setRows(H1);$('#wa').value='+52 998 407 83';$('#mapa').value='lumapilates cancun';$('#f-wa').classList.add('bad');$('#f-mapa').classList.add('bad');$('#sb-t').textContent='Corrige 2 datos para guardar'}
  paint(false);
});
$('#f').addEventListener('input',e=>{dirty(true);paint(true);const f=e.target.closest('.field.bad');if(f){f.classList.remove('bad')}});
$('#addrow').addEventListener('click',()=>{$('#hrows').insertAdjacentHTML('beforeend',ROW.replace('__D__','').replace('__H__',''));const r=$('#hrows').lastElementChild;$('input',r).focus();dirty(true)});
$('#hrows').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(!b)return;const r=b.closest('.hrow'),nx=r.nextElementSibling,keep=getRows();r.classList.add('out');setTimeout(()=>{r.remove();paint(true);dirty(true);LU.toast('Quitaste un renglón del horario.',{action:'Deshacer',onAction:()=>{setRows(keep);paint(true)}})},RM?0:200)});
function valid(){let ok=true;const wa=$('#wa').value.replace(/\\D/g,'');if(wa.length<12){$('#f-wa').classList.add('bad');ok=false}
  if(!/^https?:\\/\\/(maps\\.app\\.goo\\.gl|goo\\.gl|www\\.google\\.[a-z.]+\\/maps|maps\\.google)/.test($('#mapa').value.trim())){$('#f-mapa').classList.add('bad');ok=false}return ok}
$('#sb-go').addEventListener('click',()=>{const go=$('#sb-go');if(!valid()){$('#sb-t').textContent='Corrige lo marcado para guardar';const b=$('.field.bad input');b&&b.focus();const sb=$('.savebar');sb.classList.remove('shake');return}
  go.disabled=true;go.innerHTML='<span class="spin"></span>Guardando…';
  setTimeout(()=>{go.disabled=false;go.innerHTML='Guardar';dirty(false);LU.setPub(4);LU.toast('Guardado. Saldrá en tu página cuando publiques.',{action:'Deshacer',onAction:()=>dirty(true)})},900)});
$('#sb-x').addEventListener('click',()=>{const keepV=$$('[data-bind]').map(i=>i.value),keepR=getRows();reset();paint(true);dirty(false);
  LU.toast('Descartaste tus cambios.',{action:'Deshacer',onAction:()=>{$$('[data-bind]').forEach((i,n)=>i.value=keepV[n]);setRows(keepR);paint(true);dirty(true)}})});
$('#keep-mine').addEventListener('click',()=>{LU.setState('editando',{user:1});LU.toast('Te quedaste con tu horario. Falta guardarlo.')});
$('#keep-theirs').addEventListener('click',()=>{LU.setState('normal',{user:1,plain:1});setRows([['Lunes a sábado','6AM - 11AM · 5PM - 9PM'],['Domingo','Cerrado']]);paint(true);LU.toast('Quedó el horario de Valeria.',{action:'Deshacer',onAction:()=>LU.setState('conflicto',{user:1})})});
`,
};

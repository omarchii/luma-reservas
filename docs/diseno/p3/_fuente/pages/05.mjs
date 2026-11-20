import { ic, img, shell, sheet, T, counter, msg, webcard, WEBCARD_CSS } from '../lib.mjs';
const g = T.ga;
const LONG = g.bio + ' Lleva más de seis años dando clase y le encanta recibir a quienes llegan por primera vez, con paciencia y buen humor.';
const crop = sheet('crop', 'Acomodar la foto', `
  <p class="muted">Mueve la foto con el dedo o el cursor hasta que su cara quede en la parte clara.</p>
  <div class="cropper" id="cropper" tabindex="0" role="application" aria-label="Foto de Gaby. Usa las flechas del teclado para moverla.">
    <img id="cimg" src="${img('p-ga@560')}" alt="" draggable="false">
    <div class="zone" aria-hidden="true"><span>Aquí va su nombre</span></div>
    <div class="grid3" aria-hidden="true"></div>
  </div>
  <div class="zoomrow"><button type="button" class="ib" id="z-out" aria-label="Alejar">${ic('minus')}</button><input type="range" id="zoom" min="100" max="220" value="100" aria-label="Acercar la foto"><button type="button" class="ib" id="z-in" aria-label="Acercar">${ic('plus')}</button></div>
  <button type="button" class="link" id="c-reset" style="align-self:center">${ic('undo', 's')}Volver a como estaba</button>`,
  `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" id="c-ok">Usar así</button>`, { eyebrow: 'Gaby' });
const preview = `
  <div class="prev-cap"><p class="eyebrow">Su tarjeta en tu página</p><span class="pill ok" data-hide="oculta"><span class="dot"></span>En vivo</span><span class="pill line" data-show="oculta">${ic('eyeoff', 's')}Oculta</span></div>
  <div class="pv">
    ${webcard('ga', { attrs: 'id="wc"', imgAttrs: 'data-crop' })}
    <div class="veil" data-show="oculta">${ic('eyeoff', 'l')}<b>No sale en tu página</b></div>
  </div>
  <div class="pv-bio"><p class="eyebrow" style="font-size:13px;margin-bottom:6px">Al tocar la tarjeta</p><p id="pv-bio"></p></div>`;
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Equipo</p><h1 style="margin-top:10px">Gaby</h1></div>
  <div class="acts only-m"><button type="button" class="btn soft" data-open="pv-sheet">${ic('eye', 's')}Ver su tarjeta</button></div>
</header>
<div class="alert info" data-show="oculta">${ic('eyeoff')}<p><b>Gaby está oculta.</b> Su ficha se guarda completa, pero no sale en lumapilates.mx hasta que la vuelvas a mostrar.</p></div>
<div class="split">
  <form class="stack" id="f" novalidate>
    <section class="card rise" style="--i:1">
      <div class="card-h"><h2>Foto</h2></div>
      <div class="fotorow">
        <span class="arch" style="width:104px"><img src="${img('p-ga@560')}" alt="Foto actual de Gaby" data-crop></span>
        <div class="fb"><button type="button" class="btn soft" data-open="crop">${ic('crop', 's')}Acomodar</button><button type="button" class="btn soft" id="chg">${ic('upload', 's')}Cambiar foto</button><p class="hint">JPG o PNG. Entre más luz, mejor.</p></div>
      </div>
    </section>
    <section class="card rise" style="--i:2">
      <div class="card-h"><h2>Lo que dice su tarjeta</h2></div>
      <div class="form">
        <div class="fgrid two">
          <div class="field"><label for="nom">Nombre</label><input class="input" id="nom" data-wc="name" value="${g.full}"></div>
          <div class="field"><label for="rol">Qué es en LÜMA</label><select class="input" id="rol" data-wc="rol"><option>Instructora</option><option>Co-Fundadora</option></select></div>
        </div>
        <div class="field"><div class="frow"><label for="cert">Certificación</label>${counter('c-cert', 60)}</div><input class="input" id="cert" data-wc="cert" data-max="60" data-counter="c-cert" value="${g.cert}"></div>
        <div class="field" id="f-bio" data-autobad><div class="frow"><label for="bio">Texto de presentación</label>${counter('c-bio', 220)}</div>
          <textarea class="input" id="bio" data-max="220" data-counter="c-bio" aria-describedby="m-bio h-bio"></textarea>
          ${msg('m-bio', 'El texto no cabe en la tarjeta. Quítale unas palabras: lo marcado en color es lo que sobra.')}
          <p class="over-prev" id="over-prev" hidden></p>
          <p class="hint" id="h-bio">Dos o tres frases. Aparece cuando alguien toca su tarjeta.</p></div>
      </div>
    </section>
    <section class="card rise" style="--i:3;padding-top:8px;padding-bottom:8px">
      <div class="toggle-row"><div class="t"><b id="l-vis">Mostrar en la página</b><span id="vis-t">Gaby sale en la sección del equipo.</span></div><button type="button" class="switch" id="vis" role="switch" aria-checked="true" aria-labelledby="l-vis"></button></div>
    </section>
    <div class="rise" style="--i:4"><button type="button" class="btn danger-q sm" id="quitar">${ic('trash', 's')}Quitar del equipo</button></div>
  </form>
  <aside class="aside aside-m rise" style="--i:2">${preview}</aside>
</div>`;
export default {
  file: '05-ficha.html', title: 'Ficha de Gaby',
  states: [['normal', 'Normal'], ['foto', 'Acomodando la foto'], ['limite', 'Texto pasado del límite'], ['oculta', 'Oculta de la página']],
  cfg: { foto: { open: 'crop' }, limite: { dirty: 1 } },
  css: WEBCARD_CSS + `
.fotorow{display:flex;gap:18px;align-items:center}
.fb{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.fb .hint{flex-basis:100%}
.pv{position:relative;max-width:300px}
.pv .webcard{transition:filter var(--t-base),opacity var(--t-base)}
body[data-state="oculta"] .pv .webcard{filter:grayscale(1);opacity:.45}
.veil{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--ink);text-align:center;animation:fade .3s both}
.veil b{font-weight:500;background:var(--surface);padding:6px 14px;border-radius:99px}
.pv-bio{margin-top:14px;padding:16px 18px;border-radius:var(--r-m);background:var(--surface);box-shadow:0 0 0 1px var(--line);max-width:300px}
.over-prev{padding:12px 14px;border-radius:var(--r-m);background:var(--surface);box-shadow:0 0 0 1px var(--line);line-height:1.5}
.over-prev mark{background:var(--err-soft);color:var(--err-ink);border-radius:4px;padding:1px 2px;text-decoration:line-through;text-decoration-thickness:1px}
.cropper{position:relative;width:min(100%,300px);aspect-ratio:3/4;border-radius:24px;overflow:hidden;margin:0 auto;touch-action:none;cursor:grab;background:#000;box-shadow:var(--shadow)}
.cropper:active{cursor:grabbing}
.cropper img{width:100%;height:100%;object-fit:cover;user-select:none;-webkit-user-drag:none;pointer-events:none}
.cropper .zone{position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(to top,rgba(0,0,0,.78),rgba(0,0,0,.4) 60%,transparent);display:flex;align-items:flex-end;padding:0 0 16px 18px;color:#fff;pointer-events:none}
.cropper .zone span{font:400 17px "Young Serif",serif;opacity:.9;border-bottom:1px dashed rgba(255,255,255,.7);padding-bottom:3px}
.cropper .grid3{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity var(--t-fast);background:linear-gradient(to right,transparent 33.2%,rgba(255,255,255,.55) 33.2%,rgba(255,255,255,.55) 33.5%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.55) 66.5%,rgba(255,255,255,.55) 66.8%,transparent 66.8%),linear-gradient(to bottom,transparent 33.2%,rgba(255,255,255,.55) 33.2%,rgba(255,255,255,.55) 33.5%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.55) 66.5%,rgba(255,255,255,.55) 66.8%,transparent 66.8%)}
.cropper.mv .grid3{opacity:1}
.zoomrow{display:flex;align-items:center;gap:8px;max-width:340px;margin:0 auto;width:100%}
input[type=range]{flex:1;height:44px;accent-color:var(--primary);min-width:0}
@media(min-width:1024px){.split{grid-template-columns:minmax(0,1fr) 340px}.pv,.pv-bio{max-width:none}}
`,
  body: shell({ active: 'equipo', crumbs: [['Equipo', '04-equipo.html'], ['Gaby']], back: ['Equipo', '04-equipo.html'], body, savebar: true, extra: crop + sheet('pv-sheet', 'Su tarjeta en tu página', `<div class="pv" style="margin:0 auto;width:100%">${webcard('ga', { imgAttrs: 'data-crop' })}</div><p class="hint">Así la ven tus alumnas. Nada cambia en lumapilates.mx hasta que publiques.</p>`) }),
  js: `
const BIO=${JSON.stringify(g.bio)},LONG=${JSON.stringify(LONG)},bio=$('#bio');
const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function paint(){$$('#f [data-wc]').forEach(i=>$$('.webcard [data-wc="'+i.dataset.wc+'"]').forEach(o=>o.textContent=i.value));
  const v=bio.value,over=v.length>220;$('#pv-bio').textContent=over?v.slice(0,220)+'…':(v||'Todavía no tiene texto.');
  const op=$('#over-prev');op.hidden=!over;if(over)op.innerHTML=esc(v.slice(0,220))+'<mark>'+esc(v.slice(220))+'</mark>'}
function dirty(on){document.body.classList.toggle('dirty',on);$('#sb-t').textContent=bio.value.length>220?'El texto no cabe todavía':'Cambios sin guardar'}
$('#f').addEventListener('input',()=>{paint();dirty(true)});$('#rol').addEventListener('change',()=>{paint();dirty(true)});
/* recorte: la foto se mueve con object-position y se acerca con escala */
let pos={x:50,y:18,z:1},saved={x:50,y:18,z:1};const cimg=$('#cimg'),cr=$('#cropper'),zoom=$('#zoom');
function applyTo(im,p){im.style.objectPosition=p.x+'% '+p.y+'%';im.style.transformOrigin=p.x+'% '+p.y+'%';im.style.transform='scale('+p.z+')'}
function cpaint(){applyTo(cimg,pos);zoom.value=Math.round(pos.z*100)}
const clamp=v=>Math.max(0,Math.min(100,v));
cr.addEventListener('pointerdown',e=>{cr.setPointerCapture(e.pointerId);cr.classList.add('mv');let x=e.clientX,y=e.clientY;const r=cr.getBoundingClientRect();
  const mv=ev=>{pos.x=clamp(pos.x-(ev.clientX-x)/r.width*100/Math.max(.35,pos.z-.55));pos.y=clamp(pos.y-(ev.clientY-y)/r.height*100/Math.max(.35,pos.z-.55));x=ev.clientX;y=ev.clientY;cpaint()};
  const up=()=>{cr.removeEventListener('pointermove',mv);cr.classList.remove('mv')};cr.addEventListener('pointermove',mv);cr.addEventListener('pointerup',up,{once:true});cr.addEventListener('pointercancel',up,{once:true})});
cr.addEventListener('keydown',e=>{const d={ArrowUp:[0,-3],ArrowDown:[0,3],ArrowLeft:[-3,0],ArrowRight:[3,0]}[e.key];if(!d)return;e.preventDefault();pos.x=clamp(pos.x+d[0]);pos.y=clamp(pos.y+d[1]);cpaint()});
zoom.addEventListener('input',()=>{pos.z=zoom.value/100;cpaint()});
$('#z-in').addEventListener('click',()=>{pos.z=Math.min(2.2,pos.z+.15);cpaint()});$('#z-out').addEventListener('click',()=>{pos.z=Math.max(1,pos.z-.15);cpaint()});
$('#c-reset').addEventListener('click',()=>{pos={...saved};cpaint()});
$('#c-ok').addEventListener('click',()=>{const before={...saved};saved={...pos};$$('[data-crop]').forEach(i=>applyTo(i,saved));LU.closeAll();dirty(true);LU.toast('Foto acomodada.',{action:'Deshacer',onAction:()=>{saved=before;pos={...before};$$('[data-crop]').forEach(i=>applyTo(i,saved));cpaint()}})});
$('#chg').addEventListener('click',()=>LU.toast('Aquí se abre tu galería o la cámara para elegir la foto.',{plain:1}));
$('#vis').addEventListener('lu:switch',e=>{LU.setState(e.detail?'normal':'oculta',{user:1});LU.toast(e.detail?'Gaby vuelve a salir en tu página cuando publiques.':'Gaby queda oculta cuando publiques.',{action:'Deshacer',onAction:()=>LU.setState(e.detail?'oculta':'normal',{user:1})})});
$('#quitar').addEventListener('click',()=>LU.toast('Quitaste a Gaby del equipo. Sigue en tu página hasta que publiques.',{action:'Deshacer',onAction:()=>{}}));
$('#sb-go').addEventListener('click',()=>{const go=$('#sb-go');if(bio.value.length>220){bio.focus();bio.setSelectionRange(220,bio.value.length);return}go.disabled=true;go.innerHTML='<span class="spin"></span>Guardando…';setTimeout(()=>{go.disabled=false;go.innerHTML='Guardar';dirty(false);LU.toast('Guardado. Saldrá en tu página cuando publiques.',{action:'Deshacer',onAction:()=>dirty(true)})},900)});
$('#sb-x').addEventListener('click',()=>{const k=bio.value;bio.value=BIO;LU.countSync();paint();dirty(false);LU.toast('Descartaste tus cambios.',{action:'Deshacer',onAction:()=>{bio.value=k;LU.countSync();paint();dirty(true)}})});
LU.onState(s=>{bio.value=s==='limite'?LONG:BIO;$('#vis').setAttribute('aria-checked',s!=='oculta');$('#vis-t').textContent=s==='oculta'?'Gaby no sale en la sección del equipo.':'Gaby sale en la sección del equipo.';
  pos={...saved};cpaint();$$('[data-crop]').forEach(i=>applyTo(i,saved));LU.countSync();paint();if(s==='limite')$('#sb-t').textContent='El texto no cabe todavía'});
`,
};

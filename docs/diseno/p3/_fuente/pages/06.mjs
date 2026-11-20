import { ic, img, shell, counter } from '../lib.mjs';
const S = [
  { n: 1, k: 's-arcos@760', alt: 'Arcos y diseño interior del estudio LÜMA', forma: 'Vertical, a la izquierda' },
  { n: 2, k: 's-grupo@760', alt: 'Grupo de alumnas en el estudio LÜMA Pilates', forma: 'Cuadrada, arriba a la derecha' },
  { n: 3, k: 's-reformers@760', alt: 'Reformers en el estudio LÜMA Pilates', forma: 'Cuadrada, abajo a la derecha' },
];
const slot = (s) => `<section class="card slot rise" style="--i:${s.n}" data-slot="${s.n}" aria-labelledby="sl${s.n}">
  <div class="ph-box" data-clipok>
    <img src="${img(s.k)}" alt="${s.alt}" draggable="false">
    <span class="nchip" aria-hidden="true">${s.n}</span>
    <div class="up" hidden><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/><circle class="p" cx="32" cy="32" r="27"/></svg><b class="num">0%</b><span>Subiendo tu foto…</span><button type="button" class="btn sm glass" data-cancel>Cancelar</button></div>
    <div class="cropui" hidden><span class="tip">${ic('move', 's')}Arrastra para acomodar</span><button type="button" class="btn sm light" data-done>Listo</button></div>
    <button type="button" class="empty-slot" hidden>${ic('upload', 'l')}<b>Agregar una foto</b><span>Toca para elegirla</span></button>
  </div>
  <div class="slot-b">
    <div class="frow"><h3 id="sl${s.n}">Foto ${s.n}</h3><span class="muted">${s.forma}</span></div>
    <div class="slot-acts"><button type="button" class="btn soft sm" data-chg>${ic('upload', 's')}Cambiar</button><button type="button" class="btn soft sm" data-crop>${ic('crop', 's')}Acomodar</button><button type="button" class="ib" data-rm aria-label="Quitar la foto ${s.n}">${ic('trash')}</button></div>
    <div class="field"><div class="frow"><label for="d${s.n}">Descripción</label>${counter('c' + s.n, 120)}</div>
      <input class="input" id="d${s.n}" data-max="120" data-counter="c${s.n}" data-def="${s.alt}" value="${s.alt}">
      <div class="nodesc" hidden><p>${ic('info', 's')} Sin descripción, quien usa lector de pantalla no sabrá qué hay en la foto. Si es solo de adorno, puedes dejarla así.</p><button type="button" class="chip" data-sug="${s.alt}">${ic('sparkles', 's')}Usar “${s.alt}”</button></div>
    </div>
  </div>
</section>`;
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Tu página</p><h1 style="margin-top:10px">Tu <em>galería</em></h1><p class="lead" style="margin-top:8px">Tres fotos del estudio. Aquí están acomodadas igual que en tu página.</p></div>
</header>
<div class="alert info" data-show="vacio">${ic('info')}<p>Con 2 fotos, tu página las pone lado a lado y no deja un hueco. Puedes publicar así.</p></div>
<div class="mosaic">${S.map(slot).join('')}</div>
<p class="hint">${ic('info', 's')} La descripción no se ve en la página: la leen los lectores de pantalla y le ayuda a Google a encontrarte.</p>`;
export default {
  file: '06-galeria.html', title: 'Galería',
  states: [['normal', 'Normal'], ['subiendo', 'Subiendo una foto'], ['acomodar', 'Acomodando'], ['sin-desc', 'Sin descripción'], ['vacio', 'Un espacio vacío']],
  cfg: { 'sin-desc': { dirty: 1 } },
  css: `
.mosaic{display:grid;gap:16px}
.slot{padding:12px;display:flex;flex-direction:column;gap:14px}
.ph-box{position:relative;border-radius:16px;overflow:hidden;background:var(--rose);aspect-ratio:4/3}
.ph-box>img{width:100%;height:100%;object-fit:cover;user-select:none;transition:filter var(--t-base),transform var(--t-slow) var(--e-out)}
@media(hover:hover){.slot:hover .ph-box>img{transform:scale(1.03)}}
.nchip{position:absolute;top:12px;left:12px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:rgba(255,253,248,.92);color:#2c2c2c;font:400 18px "Young Serif",serif}
.slot-b{display:flex;flex-direction:column;gap:12px;padding:0 6px 6px}
.slot-acts{display:flex;gap:8px;align-items:center}
.slot-acts .ib{margin-left:auto;color:var(--muted)}
.slot-acts .ib:hover{color:var(--err);background:var(--err-soft)}
.up{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fffdf8;background:rgba(30,22,16,.56);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);animation:fade .3s both}
.up svg{width:64px;height:64px;transform:rotate(-90deg)}
.up circle{fill:none;stroke:rgba(255,255,255,.3);stroke-width:5}
.up circle.p{stroke:rgb(var(--glow));stroke-linecap:round;stroke-dasharray:169.6;stroke-dashoffset:169.6;transition:stroke-dashoffset .3s linear}
.up b{font-size:20px;font-weight:500;margin-top:-52px;margin-bottom:28px}
.cropui{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:space-between;gap:8px;padding:12px;cursor:grab;touch-action:none;box-shadow:inset 0 0 0 3px rgb(var(--glow));border-radius:16px;background:linear-gradient(to right,transparent 33.2%,rgba(255,255,255,.5) 33.2%,rgba(255,255,255,.5) 33.5%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.5) 66.5%,rgba(255,255,255,.5) 66.8%,transparent 66.8%),linear-gradient(to bottom,transparent 33.2%,rgba(255,255,255,.5) 33.2%,rgba(255,255,255,.5) 33.5%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.5) 66.5%,rgba(255,255,255,.5) 66.8%,transparent 66.8%)}
.cropui:active{cursor:grabbing}
.cropui .tip{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:99px;background:rgba(30,22,16,.7);color:#fffdf8;font-weight:500}
.empty-slot{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border:2px dashed var(--field);border-radius:16px;background:var(--tint);color:var(--ink);transition:background-color var(--t-fast)}
.empty-slot:hover{background:var(--surface)}
.empty-slot b{font-weight:500}.empty-slot span{color:var(--muted)}
.slot.is-empty .ph-box>img,.slot.is-empty .nchip{visibility:hidden}
.slot.is-empty [data-crop],.slot.is-empty [data-rm],.slot.is-empty .field{display:none}
.nodesc{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:var(--r-m);background:var(--warn-soft);color:var(--warn);animation:drop .25s var(--e-out)}
.nodesc .ic{vertical-align:-3px}
.nodesc .chip{white-space:normal;text-align:left;padding:8px 16px;line-height:1.3}
.hint .ic{vertical-align:-3px}
@media(min-width:1024px){
  .mosaic{grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:auto auto;gap:20px}
  .slot{padding:14px}
  .slot[data-slot="1"]{grid-row:1/3}
  .slot[data-slot="1"] .ph-box{aspect-ratio:auto;flex:1;min-height:420px}
  .slot:not([data-slot="1"]){flex-direction:row;align-items:stretch;gap:20px}
  .slot:not([data-slot="1"]) .ph-box{width:250px;aspect-ratio:1;flex:none}
  .slot:not([data-slot="1"]) .slot-b{flex:1;min-width:0;padding:6px 6px 6px 0;justify-content:center}
}
`,
  body: shell({ active: 'galeria', body, savebar: true }),
  js: `
let upT;
function dirty(on){document.body.classList.toggle('dirty',on);$('#sb-t').textContent='Cambios sin guardar'}
function nodesc(){$$('.slot').forEach(s=>{const i=$('input',s);$('.nodesc',s).hidden=!!i.value.trim()||s.classList.contains('is-empty')})}
function upload(s,auto){clearInterval(upT);const u=$('.up',s),p=$('.p',u),b=$('b',u);u.hidden=false;let n=auto?0:64;const set=()=>{p.style.strokeDashoffset=169.6*(1-n/100);b.textContent=n+'%'};set();
  if(!auto)return;upT=setInterval(()=>{n=Math.min(100,n+7);set();if(n>=100){clearInterval(upT);setTimeout(()=>{u.hidden=true;s.classList.remove('is-empty');$('.empty-slot',s).hidden=true;if(!s.dataset.counted){s.dataset.counted=1;LU.setPub(LU.pub+1)}LU.toast('Foto '+s.dataset.slot+' lista. Saldrá en tu página cuando publiques.',{action:'Deshacer',onAction:()=>{}})},350)}},160)}
function crop(s,on){$('.cropui',s).hidden=!on}
document.addEventListener('click',e=>{const s=e.target.closest('.slot');if(!s)return;
  if(e.target.closest('[data-chg],.empty-slot'))upload(s,true);
  if(e.target.closest('[data-cancel]')){clearInterval(upT);$('.up',s).hidden=true;LU.toast('Cancelaste la subida. Se queda la foto de antes.',{plain:1})}
  if(e.target.closest('[data-crop]'))crop(s,true);
  if(e.target.closest('[data-done]')){crop(s,false);if(!s.dataset.counted){s.dataset.counted=1;LU.setPub(LU.pub+1)}LU.toast('Foto '+s.dataset.slot+' acomodada.',{action:'Deshacer',onAction:()=>{$('.ph-box>img',s).style.objectPosition=''}})}
  if(e.target.closest('[data-rm]')){s.classList.add('is-empty');$('.empty-slot',s).hidden=false;nodesc();LU.toast('Quitaste la foto '+s.dataset.slot+'.',{action:'Deshacer',onAction:()=>{s.classList.remove('is-empty');$('.empty-slot',s).hidden=true;nodesc()}})}
  const g=e.target.closest('[data-sug]');if(g){const i=$('input',s);i.value=g.dataset.sug;LU.countSync();nodesc();dirty(true)}
});
$$('.cropui').forEach(c=>{const im=c.parentElement.querySelector('img');let p={x:50,y:50};
  c.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;c.setPointerCapture(e.pointerId);let x=e.clientX,y=e.clientY;const r=c.getBoundingClientRect();
    const mv=ev=>{p.x=Math.max(0,Math.min(100,p.x-(ev.clientX-x)/r.width*130));p.y=Math.max(0,Math.min(100,p.y-(ev.clientY-y)/r.height*130));x=ev.clientX;y=ev.clientY;im.style.objectPosition=p.x+'% '+p.y+'%'};
    const up=()=>c.removeEventListener('pointermove',mv);c.addEventListener('pointermove',mv);c.addEventListener('pointerup',up,{once:true});c.addEventListener('pointercancel',up,{once:true})})});
document.addEventListener('input',e=>{if(e.target.matches('.slot input')){nodesc();dirty(true)}});
$('#sb-go').addEventListener('click',()=>{const go=$('#sb-go');go.disabled=true;go.innerHTML='<span class="spin"></span>Guardando…';setTimeout(()=>{go.disabled=false;go.innerHTML='Guardar';dirty(false);LU.toast('Guardado. Saldrá en tu página cuando publiques.')},900)});
$('#sb-x').addEventListener('click',()=>{$$('.slot input').forEach(i=>i.value=i.dataset.def);LU.countSync();nodesc();dirty(false)});
LU.onState(s=>{clearInterval(upT);$$('.slot').forEach(x=>{x.classList.remove('is-empty');delete x.dataset.counted;$('.up',x).hidden=true;crop(x,false);$('.empty-slot',x).hidden=true;$('input',x).value=$('input',x).dataset.def;$('.ph-box>img',x).style.objectPosition=''});
  const s2=$('.slot[data-slot="2"]'),s3=$('.slot[data-slot="3"]');
  if(s==='subiendo')upload(s2,false);
  if(s==='acomodar')crop(s3,true);
  if(s==='sin-desc')$('input',s2).value='';
  if(s==='vacio'){s3.classList.add('is-empty');$('.empty-slot',s3).hidden=false}
  LU.countSync();nodesc()});
`,
};

import { ic, img, av, arch, shell, sheet, T, ORDER, counter } from '../lib.mjs';
const tag = { ga: '<span class="pill acc">Cambio sin publicar</span>', at: '<span class="pill warn">Propuso cambios</span>' };
const row = (k, i) => `<li class="mrow" data-k="${k}">
  <button type="button" class="ib grip" aria-label="Mover a ${T[k].full}. Usa las flechas arriba y abajo del teclado.">${ic('grip')}</button>
  <span class="pos num" aria-hidden="true">${i + 1}</span>
  <a class="who" href="05-ficha.html"><span class="arch" style="width:48px"><img src="${img('a-' + k)}" alt=""></span><span class="t"><b>${T[k].full}</b><span>${T[k].rol} · ${T[k].cert}</span></span></a>
  <span class="tg">${tag[k] || ''}</span>
  <span class="mv"><button type="button" class="ib" data-mv="-1" aria-label="Subir a ${T[k].full}">${ic('au')}</button><button type="button" class="ib" data-mv="1" aria-label="Bajar a ${T[k].full}">${ic('ad')}</button></span>
  <a class="ib go" href="05-ficha.html" aria-label="Abrir la ficha de ${T[k].full}">${ic('cr')}</a>
</li>`;
const add = sheet('agregar', 'Agregar al equipo', `
  <button type="button" class="drop">${ic('camera', 'l')}<b>Sube su foto</b><span class="muted">De pie o de medio cuerpo, con buena luz. Después la acomodas.</span></button>
  <div class="field"><label for="n-nom">Nombre como sale en la página</label><input class="input" id="n-nom" placeholder="Ej. Mariana"></div>
  <div class="field"><span class="label" id="l-rol">¿Qué es en LÜMA?</span><div class="seg" role="group" aria-labelledby="l-rol"><button type="button" aria-pressed="true" data-v="c">Coach</button><button type="button" aria-pressed="false" data-v="f">Fundadora</button></div></div>
  <div class="field"><label for="n-cert">Certificación</label><input class="input" id="n-cert" placeholder="Ej. Pilates Reformer"></div>
  <div class="field"><div class="frow"><label for="n-bio">Texto de presentación</label>${counter('c-nbio', 220)}</div><textarea class="input" id="n-bio" data-max="220" data-counter="c-nbio" placeholder="Dos o tres frases sobre cómo da su clase."></textarea><p class="hint">Si no lo tienes ahorita, déjalo en blanco y lo llenas después.</p></div>
  <div class="card sunk" style="padding:4px 16px"><div class="toggle-row"><div class="t"><b id="l-inv">También darle acceso al panel</b><span>Le llega una invitación para editar su propio perfil.</span></div><button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="l-inv"></button></div></div>`,
  `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" id="add-go">Agregar</button>`, { eyebrow: 'Equipo' });
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Tu página</p><h1 style="margin-top:10px">Tu <em>equipo</em></h1><p class="lead" style="margin-top:8px">8 personas, en el orden en que salen en tu página.</p></div>
  <div class="acts"><button type="button" class="btn soft only-m" id="ord-btn" aria-pressed="false">${ic('move', 's')}<span>Cambiar el orden</span></button><button type="button" class="btn" data-open="agregar">${ic('plus', 's')}Agregar al equipo</button></div>
</header>
<div class="split">
  <div class="stack">
    <a class="card lift lit tap reqm rise only-m" style="--i:1" href="10-solicitud.html" data-hide="vacio">
      ${av('at', 'l')}<span class="t"><span class="eyebrow" style="font-size:13px">Por revisar</span><b>Andrea propone cambios a su perfil</b><span class="muted">Hace 2 horas</span></span>${ic('cr')}
    </a>
    <section class="card rise" style="--i:2;padding-top:8px;padding-bottom:8px" aria-label="Orden del equipo">
      <ol class="mlist" id="mlist">${ORDER.map(row).join('')}</ol>
    </section>
    <p class="hint only-d">${ic('info', 's')} Arrastra del asa, usa las flechas o, con el teclado, enfoca el asa y presiona ↑ o ↓.</p>
  </div>
  <aside class="aside stack">
    <section class="card lift lit rise only-d" style="--i:1" aria-labelledby="rq-t">
      <div class="sect-h"><p class="eyebrow" id="rq-t">Por revisar</p><span class="badge">1</span></div>
      <div class="rq">${arch('at', 'width:84px')}<div><h3>Andrea propone cambios a su perfil</h3><p class="muted">Nombre y texto · hace 2 horas</p></div></div>
      <a class="btn block" style="margin-top:16px" href="10-solicitud.html">Revisar</a>
    </section>
    <section class="rise" style="--i:3" aria-labelledby="fl-t">
      <div class="prev-cap"><p class="eyebrow" id="fl-t">Así salen en tu página</p><span class="pill ok"><span class="dot"></span>En vivo</span></div>
      <div class="film" id="film" data-clipok>${ORDER.map((k) => `<figure data-k="${k}"><img src="${img('a-' + k)}" alt=""><figcaption>${T[k].n}</figcaption></figure>`).join('')}</div>
      <p class="hint" style="margin-top:10px">Tus alumnas las ven de izquierda a derecha.</p>
    </section>
  </aside>
</div>`;
export default {
  file: '04-equipo.html', title: 'Equipo',
  states: [['lista', 'Lista con solicitud'], ['ordenando', 'Cambiando el orden'], ['agregar', 'Agregar al equipo']],
  cfg: { agregar: { open: 'agregar' } },
  css: `
.mlist{display:flex;flex-direction:column}
.mrow{position:relative;display:flex;align-items:center;gap:6px;min-height:84px;border-top:1px solid var(--line);background:var(--surface);border-radius:14px;transition:box-shadow var(--t-base),background-color var(--t-base)}
.mrow:first-child{border-top-color:transparent}
.mrow .who{flex:1;min-width:0;display:flex;align-items:center;gap:14px;text-decoration:none;padding:10px 0;border-radius:12px}
.mrow .who .arch{border-radius:99px 99px 8px 8px}
.mrow .who .t{min-width:0}
.mrow .who b{display:block;font-weight:500;line-height:1.3}
.mrow .who .t span{display:block;color:var(--muted);line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mrow .pos{width:24px;text-align:center;color:var(--muted);font-weight:500;flex:none}
.mrow .grip{color:var(--muted);cursor:grab;touch-action:none}
.mrow .grip:active{cursor:grabbing}
.mrow .mv{display:flex}
.mrow .go{color:var(--muted)}
.mrow.drag{z-index:5;box-shadow:var(--shadow-lg),0 0 0 1.5px var(--hi);border-top-color:transparent;background:var(--surface);transition:box-shadow var(--t-base)}
.mrow.drag+.mrow{border-top-color:transparent}
.mrow.moved{animation:flash 1.1s var(--e-out)}
.tg .pill{font-size:14px}
/* celular: lista limpia; el orden se cambia en un modo aparte */
@media(max-width:1023px){
  .mrow .grip,.mrow .mv,.mrow .pos{display:none}
  .mrow .tg{display:none}
  body.ordering .mrow .grip,body.ordering .mrow .mv{display:flex}
  body.ordering .mrow .go{display:none}
  body.ordering .mrow .who{pointer-events:none}
}
@media(max-width:1023px){.reqm{display:flex!important;align-items:center;gap:14px;padding:16px}}
.reqm .t{flex:1;min-width:0;display:flex;flex-direction:column}
.reqm b{font-weight:500}
.rq{display:flex;gap:16px;align-items:center}
.film{display:flex;gap:10px;overflow-x:auto;padding:4px 4px 12px;scroll-snap-type:x proximity;scrollbar-width:thin}
.film figure{flex:none;width:92px;scroll-snap-align:start;position:relative;border-radius:16px;overflow:hidden;aspect-ratio:3/4;background:var(--rose)}
.film img{width:100%;height:100%;object-fit:cover}
.film figcaption{position:absolute;left:0;right:0;bottom:0;padding:18px 8px 7px;background:linear-gradient(to top,rgba(0,0,0,.78),transparent);color:#fff;font:400 14px/1.1 "Young Serif",serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.drop{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:26px 18px;border-radius:var(--r-l);border:1.5px dashed var(--field);background:var(--surface);transition:background-color var(--t-fast),border-color var(--t-fast)}
.drop:hover{background:var(--tint);border-color:var(--ink)}
.drop b{font-weight:500}
.hint .ic{vertical-align:-3px}
@media(min-width:1024px){.split{grid-template-columns:minmax(0,1fr) 380px}.mrow{padding:0 8px 0 2px}}
`,
  body: shell({ active: 'equipo', body, extra: add }),
  js: `
const list=$('#mlist'),film=$('#film');let counted=false;
const N=${JSON.stringify(Object.fromEntries(ORDER.map((k) => [k, T[k].full])))};
function flip(els,fn){const a=els.map(e=>e.getBoundingClientRect());fn();if(RM)return;els.forEach((e,i)=>{const b=e.getBoundingClientRect(),dx=a[i].left-b.left,dy=a[i].top-b.top;if(!dx&&!dy)return;e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:520,easing:getComputedStyle(document.documentElement).getPropertyValue('--e-spring')||'ease'})})}
function sync(){const ks=$$('.mrow',list).map(r=>r.dataset.k);$$('.mrow',list).forEach((r,i)=>{$('.pos',r).textContent=i+1;$('[data-mv="-1"]',r).disabled=i===0;$('[data-mv="1"]',r).disabled=i===ks.length-1});
  const figs=$$('figure',film);flip(figs,()=>ks.forEach(k=>film.appendChild($('[data-k="'+k+'"]',film))))}
function order(){return $$('.mrow',list).map(r=>r.dataset.k)}
function restore(ks){flip($$('.mrow',list),()=>ks.forEach(k=>list.appendChild($('.mrow[data-k="'+k+'"]',list))));sync()}
function saved(k,before){const i=order().indexOf(k)+1;if(!counted){counted=true;LU.setPub(LU.pub+1)}
  LU.toast(N[k]+' ahora va en el lugar '+i+'. Orden guardado.',{action:'Deshacer',onAction:()=>restore(before)})}
function move(r,d,focusSel){const sib=d<0?r.previousElementSibling:r.nextElementSibling;if(!sib)return;const before=order();
  flip($$('.mrow',list),()=>d<0?sib.before(r):sib.after(r));sync();r.classList.remove('moved');void r.offsetWidth;r.classList.add('moved');
  const f=$(focusSel,r);if(f&&!f.disabled)f.focus();else{const o=$('[data-mv]:not([disabled])',r);o&&focusSel!=='.grip'&&o.focus()}saved(r.dataset.k,before)}
list.addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(b)move(b.closest('.mrow'),+b.dataset.mv,'[data-mv="'+b.dataset.mv+'"]')});
list.addEventListener('keydown',e=>{const g=e.target.closest('.grip');if(!g)return;if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(g.closest('.mrow'),e.key==='ArrowUp'?-1:1,'.grip')}});
/* arrastrar con el dedo o el cursor */
list.addEventListener('pointerdown',e=>{const g=e.target.closest('.grip');if(!g||e.button>0)return;const r=g.closest('.mrow');e.preventDefault();g.setPointerCapture(e.pointerId);
  let y0=e.clientY,moved=false;const before=order();r.classList.add('drag');
  const mv=ev=>{let dy=ev.clientY-y0;const sib=dy>0?r.nextElementSibling:r.previousElementSibling;
    if(sib&&Math.abs(dy)>sib.offsetHeight/2){const h=sib.offsetHeight;flip([sib],()=>dy>0?r.before(sib):r.after(sib));y0+=dy>0?h:-h;dy=ev.clientY-y0;moved=true;sync()}
    r.style.transform='translateY('+dy+'px) scale(1.015)'};
  const up=()=>{g.removeEventListener('pointermove',mv);r.classList.remove('drag');if(!RM)r.animate([{transform:r.style.transform},{transform:'none'}],{duration:420,easing:'cubic-bezier(.22,1,.36,1)'});r.style.transform='';if(moved)saved(r.dataset.k,before)};
  g.addEventListener('pointermove',mv);g.addEventListener('pointerup',up,{once:true});g.addEventListener('pointercancel',up,{once:true})});
const ob=$('#ord-btn');function ordering(on){document.body.classList.toggle('ordering',on);ob.setAttribute('aria-pressed',on);$('span',ob).textContent=on?'Listo':'Cambiar el orden';ob.classList.toggle('soft',!on)}
ob.addEventListener('click',()=>ordering(!document.body.classList.contains('ordering')));
LU.onState(s=>{restore(${JSON.stringify(ORDER)});counted=false;ordering(s==='ordenando');$$('.mrow.drag').forEach(r=>r.classList.remove('drag'));
  if(s==='ordenando'){const r=$('.mrow[data-k="mt"]',list);r.classList.add('drag')}});
$('#add-go').addEventListener('click',()=>{const n=$('#n-nom');if(!n.value.trim()){n.focus();LU.toast('Falta su nombre para agregarla.',{plain:1});return}LU.closeAll();LU.setPub(LU.pub+1);LU.toast(n.value.trim()+' ya está en tu equipo. Saldrá en tu página cuando publiques.',{action:'Deshacer',onAction:()=>LU.setPub(LU.pub-1)})});
`,
};

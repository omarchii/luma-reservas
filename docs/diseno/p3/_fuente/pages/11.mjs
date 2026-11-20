import { ic, img, av, shell, seal, T } from '../lib.mjs';
const GABY_NEW = 'Combina fuerza y flexibilidad en cada clase. Su energía hace que hasta la serie más pesada se pase volando.';
const chg = (id, who, k, title, when, before, after, back) => `<li class="chg card" data-c="${id}">
  <div class="chg-h">${av(k)}<div class="t"><h3>${title}</h3><p class="muted">${who} · ${when}</p></div></div>
  <div class="ba"><div><span class="eyebrow">Hoy en tu página</span>${before}</div><span class="arr" aria-hidden="true">${ic('ar')}</span><div class="new"><span class="eyebrow">Como va a quedar</span>${after}</div></div>
  <button type="button" class="btn quiet sm" data-back="${back}">${ic('undo', 's')}Regresar a como está en la página</button>
</li>`;
const hist = (k, who, n, when) => `<div class="row">${av(k)}<span class="t"><b>${who} publicó ${n}</b><span>${when}</span></span>${ic('check', 's')}</div>`;
const body = `
<div data-show="revision regresado publicando error" class="stack" style="gap:26px">
<header class="ph rise">
  <div><p class="eyebrow rule">Publicar</p><h1 style="margin-top:10px">Vas a publicar <em><span data-pubn>3</span> <span data-pubw>cambios</span></em></h1><p class="lead" style="margin-top:8px">Revísalos con calma. Lo que no quieras que salga, regrésalo.</p></div>
</header>
<div class="alert err" data-show="error" role="alert" tabindex="-1" id="err">${ic('tri')}<div><p><b>No se pudo publicar.</b> Tus cambios siguen guardados; no se perdió nada.</p><p>Casi siempre es el internet. Espera unos segundos e intenta otra vez. Si sigue igual, avísale a quien te da soporte.</p><div class="acts"><button type="button" class="btn sm" data-pubgo>${ic('refresh', 's')}Reintentar</button></div></div></div>
<div class="split w">
  <ol class="stack" id="chgs" aria-label="Cambios por publicar">
    ${chg('horario', 'Valeria', 'va', 'Horario del estudio', 'hoy, 3:20 p. m.',
    '<p>Lunes a sábado · 6AM - 11AM · 5PM - 10PM<br>Domingo · Cerrado</p>',
    '<p>Lunes a <mark>viernes</mark> · 6AM - 11AM · 5PM - 10PM<br><mark>Sábado · 7AM - 12PM</mark><br>Domingo · Cerrado</p>', 'el horario')}
    ${chg('gaby', 'Tú', 'xi', 'Presentación de Gaby', 'hoy, 3:05 p. m.',
    `<p>${T.ga.bio}</p>`, `<p>${GABY_NEW}</p>`, 'la presentación de Gaby')}
    ${chg('foto', 'Angelia', 'an', 'Foto 2 de la galería', 'hoy, 2:58 p. m.',
    `<img class="th" src="${img('s-grupo@420')}" alt="Foto de hoy: grupo de alumnas en el estudio">`,
    `<img class="th" src="${img('s-cuerdas@420')}" alt="Foto nueva: alumnas en reformer con cuerdas">`, 'la foto 2')}
  </ol>
  <aside class="aside">
    <section class="card lift sum">
      <div class="sum-ph photo"><img src="${img('s-arcos@520')}" alt=""><div class="sum-prog" data-show="publicando"><span class="sweepb"></span></div></div>
      <div data-show="revision regresado error" class="sum-b">
        <h2>Listo para <em>salir</em></h2>
        <ul class="sum-l"><li>${ic('check', 's')}<span><b data-pubn>3</b> <span data-pubw>cambios</span> de Valeria, Angelia y tuyos</span></li><li>${ic('clock', 's')}<span>Tu página se actualiza en 1 o 2 minutos</span></li><li>${ic('undo', 's')}<span>Si te arrepientes, lo vuelves a cambiar y publicas otra vez</span></li></ul>
        <button type="button" class="btn lg block only-d" data-pubgo>${ic('send', 's')}<span>Publicar <span data-pubn>3</span> <span data-pubw>cambios</span></span></button>
        <a class="link only-d" style="align-self:center" href="https://lumapilates.mx" target="_blank" rel="noopener">Ver mi página como está hoy${ic('ext', 's')}</a>
      </div>
      <div data-show="publicando" class="sum-b" role="status">
        <h2>Publicando<span class="dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></h2>
        <ol class="psteps"><li data-ps="1"><span class="pd"></span>Juntando tus cambios</li><li data-ps="2"><span class="pd"></span>Actualizando lumapilates.mx</li><li data-ps="3"><span class="pd"></span>Revisando que todo se vea bien</li></ol>
        <div class="pbar" aria-hidden="true"><span id="pbar"></span></div>
        <p class="muted">Puedes seguir en otra cosa. Te avisamos cuando termine.</p>
      </div>
    </section>
  </aside>
</div>
<div class="actbar only-m" data-show="revision regresado error"><button type="button" class="btn lg" data-pubgo>${ic('send', 's')}<span>Publicar <span data-pubn>3</span> <span data-pubw>cambios</span></span></button></div>
</div>

<section class="done" data-show="listo">
  <div class="done-ph photo"><img src="${img('s-arcos@520')}" alt="Los arcos iluminados del estudio LÜMA"><span class="halo" aria-hidden="true"></span></div>
  ${seal('go')}
  <h1 tabindex="-1" id="done-t">¡Listo! Ya está en <em>tu página.</em></h1>
  <p class="lead">Publicaste 3 cambios hoy a las 3:42 p. m. Tus alumnas ya ven el horario nuevo, la presentación de Gaby y la foto.</p>
  <div class="acts"><a class="btn lg" href="https://lumapilates.mx" target="_blank" rel="noopener">Ver mi página${ic('ext', 's')}</a><a class="btn lg ghost" href="02-inicio.html#al-dia">Volver al inicio</a></div>
</section>

<section data-show="al-dia" class="stack" style="gap:26px">
  <div class="empty rise"><div class="niche">${ic('check')}</div><h1 style="font-size:34px">Tu página está <em>al día</em></h1><p class="lead">No hay cambios por publicar. Lo que edites aparecerá aquí para que lo revises antes de que salga.</p><a class="btn ghost" href="https://lumapilates.mx" target="_blank" rel="noopener">Ver mi página${ic('ext', 's')}</a></div>
  <section class="card rise" style="--i:2;max-width:640px;margin:0 auto;width:100%;padding-bottom:8px"><div class="sect-h"><p class="eyebrow">Lo que se ha publicado</p></div><div class="rows">
    ${hist('xi', 'Ximena', '2 cambios', 'Hoy, 2:47 p. m. · Teléfono y foto 1 de la galería')}
    ${hist('va', 'Valeria', '1 cambio', 'Lunes 16 de noviembre · Ficha de Vero')}
    ${hist('an', 'Angelia', '4 cambios', 'Viernes 13 de noviembre · Equipo y horario')}
  </div></section>
</section>`;
export default {
  file: '11-publicar.html', title: 'Publicar', bodyClass: 'has-actbar',
  states: [['revision', 'Revisión'], ['regresado', 'Regresar con deshacer'], ['publicando', 'Publicando'], ['listo', '¡Listo!'], ['error', 'No se pudo'], ['al-dia', 'Al día']],
  cfg: { revision: { pub: 3 }, regresado: { pub: 2 }, publicando: { pub: 3 }, listo: { pub: 0 }, error: { pub: 3 }, 'al-dia': { pub: 0 } },
  css: `
.chg{display:flex;flex-direction:column;gap:14px;align-items:flex-start;overflow:hidden;transition:opacity var(--t-base),transform var(--t-base) var(--e-out),max-height var(--t-sheet) var(--e-out),padding var(--t-sheet),margin var(--t-sheet)}
.chg.gone{opacity:0;transform:translateX(40px)}
.chg[hidden]{display:none}
.chg-h{display:flex;gap:14px;align-items:center}
.chg .ba{display:grid;gap:8px;width:100%}
.chg .ba>div{padding:14px 16px;border-radius:var(--r-m);background:var(--tint);min-width:0}
.chg .ba>.new{background:var(--ok-soft)}
.chg .ba .eyebrow{font-size:13px;margin-bottom:6px}
.chg .ba p{line-height:1.5}
.chg .ba>div:first-of-type p{color:var(--muted)}
.chg mark{background:rgb(var(--glow)/.55);color:inherit;border-radius:4px;padding:0 3px}
.chg .arr{display:none}
.chg .th{width:100%;max-width:220px;aspect-ratio:1;object-fit:cover;border-radius:12px}
.chg .btn.quiet{margin-left:-14px}
.sum{padding:0;overflow:hidden}
.sum-ph{height:130px;border-radius:0}
.sum-ph img{object-position:50% 38%}
.sum-b{display:flex;flex-direction:column;gap:16px;padding:20px}
.sum-l{display:flex;flex-direction:column;gap:10px}
.sum-l li{display:flex;gap:10px;align-items:flex-start;color:var(--muted)}
.sum-l li .ic{margin-top:4px;color:var(--ink)}
.sum-l b{color:var(--ink);font-weight:500}
.sum-prog{position:absolute;inset:0;background:rgba(30,22,16,.3);overflow:hidden}
.sweepb{position:absolute;top:0;bottom:0;left:0;width:36%;background:linear-gradient(90deg,transparent,rgba(255,240,210,.5),transparent);animation:sweep 1.6s linear infinite}
.dots i{font-style:normal;animation:blink 1.2s infinite both}.dots i:nth-child(2){animation-delay:.2s}.dots i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,60%,100%{opacity:.2}30%{opacity:1}}
.psteps{display:flex;flex-direction:column;gap:12px}
.psteps li{display:flex;align-items:center;gap:12px;color:var(--muted);transition:color var(--t-base)}
.psteps .pd{width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 2px var(--field);flex:none;display:grid;place-items:center;transition:background-color var(--t-base),box-shadow var(--t-base)}
.psteps li.now{color:var(--ink);font-weight:500}
.psteps li.now .pd{box-shadow:none;border:2.5px solid var(--primary);border-right-color:transparent;animation:spin .7s linear infinite}
.psteps li.ok{color:var(--ink)}
.psteps li.ok .pd{background:var(--ok);box-shadow:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");background-size:14px;background-position:center;background-repeat:no-repeat;animation:pop .5s var(--e-spring)}
.pbar{height:6px;border-radius:9px;background:var(--tint);overflow:hidden}
.pbar span{display:block;height:100%;width:0;border-radius:9px;background:var(--primary);transition:width .9s var(--e-out)}
.done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:16px;padding:12px 0 24px;max-width:640px;margin:0 auto;width:100%}
.done-ph{width:150px;height:190px;border-radius:999px 999px 18px 18px;margin-bottom:-52px;animation:pop var(--t-slow) var(--e-spring) both;box-shadow:0 0 80px rgb(var(--glow)/.6)}
.done .seal{box-shadow:0 0 0 6px var(--bg)}
.done .acts{display:flex;flex-direction:column;gap:10px;width:100%;max-width:420px}
.empty .lead{margin:0 auto}
body[data-state="listo"] .dock,body[data-state="al-dia"] .dock,body[data-state="publicando"] .dock{display:flex}
@media(max-width:1023px){.aside{order:-1}body[data-state="revision"] .page,body[data-state="regresado"] .page,body[data-state="error"] .page{padding-bottom:120px}.sum-ph{height:96px}}
@media(min-width:1024px){
  body .dock{display:none!important}
  .chg .ba{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center}
  .chg .arr{display:block;color:var(--muted)}
  .sum-ph{height:170px}
  .sum-b{padding:24px}
  .done{padding:28px 0}
  .done .acts{flex-direction:row;justify-content:center;max-width:none}
}
`,
  body: shell({ active: 'publicar', body }),
  js: `
let tm=[];const clr=()=>{tm.forEach(clearTimeout);tm=[]};
function steps(n){$$('.psteps li').forEach(li=>{const i=+li.dataset.ps;li.className=i<n?'ok':i===n?'now':''});$('#pbar').style.width=[8,34,68,96][n-1]+'%'}
function run(auto,fail){clr();steps(1);tm.push(setTimeout(()=>steps(2),1100),setTimeout(()=>steps(3),2300));
  if(auto)tm.push(setTimeout(()=>{LU.setState(fail?'error':'listo',{user:1});const t=$(fail?'#err':'#done-t');t&&t.focus({preventScroll:true})},3400))}
let tries=0;
document.addEventListener('click',e=>{
  if(e.target.closest('[data-pubgo]')){const retry=LU.state==='error';LU.setState('publicando',{user:1,auto:1})}
  const b=e.target.closest('[data-back]');if(b){const c=b.closest('.chg'),what=b.dataset.back;c.classList.add('gone');setTimeout(()=>{c.hidden=true;LU.setPub(LU.pub-1);if(!LU.pub)LU.setState('al-dia',{user:1})},RM?0:260);
    LU.toast('Regresaste '+what+' a como está en tu página.',{action:'Deshacer',onAction:()=>{if(LU.state==='al-dia')LU.setState('revision',{user:1,keep:1});c.hidden=false;void c.offsetWidth;c.classList.remove('gone');LU.setPub($$('.chg:not([hidden])').length)}})}
});
LU.onState((s,o)=>{clr();if(!o.keep)$$('.chg').forEach(c=>{c.hidden=false;c.classList.remove('gone')});
  if(s==='regresado'){const c=$('.chg[data-c="foto"]');c.hidden=true;LU.toast('Regresaste la foto 2 a como está en tu página.',{action:'Deshacer',onAction:()=>LU.setState('revision',{user:1})})}
  if(s==='publicando')run(!!o.auto,false);
  $$('.seal').forEach(x=>{x.classList.remove('go');void x.offsetWidth;x.classList.add('go')})});
`,
};

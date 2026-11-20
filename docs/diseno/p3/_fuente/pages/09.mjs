import { ic, img, av, shell, sheet, T, counter, msg, webcard, WEBCARD_CSS } from '../lib.mjs';
const a = T.at;
export const NEW_BIO = 'Le encantan el mar, los amaneceres y cantar en el coche. En clase busca que salgas sintiéndote más fuerte y más ligera que como llegaste.';
const steps = `<ol class="steps" aria-label="Cómo llega tu cambio a la página">
  <li data-s="1"><span class="sd">${ic('pencil', 's')}</span><b>Tú propones</b><span>Cambia tu foto o tu texto.</span></li>
  <li data-s="2"><span class="sd">${ic('eye', 's')}</span><b>Una dueña revisa</b><span>Ximena, Valeria o Angelia.</span></li>
  <li data-s="3"><span class="sd">${ic('globe', 's')}</span><b>Sale en la página</b><span>Cuando ellas publican.</span></li>
</ol>`;
const preview = (id) => `
  <div class="prev-cap"><p class="eyebrow">Tu tarjeta</p><div class="seg pvseg" role="group" aria-label="Qué versión ver" data-show="revision rechazada"><button type="button" aria-pressed="false" data-v="hoy">Hoy</button><button type="button" aria-pressed="true" data-v="nueva">Tu propuesta</button></div><span class="pill ok" data-show="normal"><span class="dot"></span>En vivo</span></div>
  <div class="pv">${webcard('at')}</div>
  <div class="pv-bio"><p class="eyebrow" style="font-size:13px;margin-bottom:6px">Al tocar tu tarjeta</p><p class="pvb"></p></div>`;
const body = `
<header class="ph rise">
  <div><p class="eyebrow rule">Mi perfil</p><h1 style="margin-top:10px">Así te ven en <em>LÜMA</em></h1><p class="lead" style="margin-top:8px">Tu foto y tu texto en lumapilates.mx. Lo que cambies pasa primero por una dueña.</p></div>
  <div class="acts only-m"><button type="button" class="btn soft" data-open="pv-sheet">${ic('eye', 's')}Ver mi tarjeta</button></div>
</header>
<section class="card rise stepc" style="--i:1">
  ${steps}
  <div class="alert ok" data-show="revision" role="status">${ic('clock')}<div><p><b>Tu propuesta está en revisión.</b> La mandaste hoy a la 1:10 p. m. Te avisamos en cuanto te respondan.</p><p>Mientras tanto, en la página sigue tu perfil de siempre.</p><div class="acts"><button type="button" class="btn sm ghost" id="retirar">${ic('undo', 's')}Retirar mi propuesta</button></div></div></div>
  <div class="alert warn" data-show="rechazada" role="status">${av('xi')}<div><p><b>Ximena te pidió un ajuste.</b></p><p class="quote">“Me encanta, pero quedó largo para la tarjeta. ¿Lo dejamos en dos frases?”</p><div class="acts"><button type="button" class="btn sm" id="ajustar">${ic('pencil', 's')}Ajustar y volver a mandar</button></div></div></div>
</section>
<div class="split">
  <form class="stack" id="f" novalidate>
    <section class="card rise" style="--i:2">
      <div class="card-h"><h2>Tu foto</h2></div>
      <div class="fotorow"><span class="arch" style="width:104px"><img src="${img('p-at')}" alt="Tu foto actual"></span>
        <div class="fb"><button type="button" class="btn soft" id="chg" data-lock>${ic('upload', 's')}Cambiar foto</button><p class="hint">De pie o de medio cuerpo, con buena luz.</p></div></div>
    </section>
    <section class="card rise" style="--i:3">
      <div class="card-h"><h2>Lo que dice tu tarjeta</h2></div>
      <div class="form">
        <div class="field"><label for="nom">Tu nombre como quieres que salga</label><input class="input" id="nom" data-wc="name" data-lock></div>
        <div class="field"><div class="frow"><label for="cert">Certificación</label>${counter('c-cert', 60)}</div><input class="input" id="cert" data-wc="cert" data-max="60" data-counter="c-cert" data-lock></div>
        <div class="field" id="f-bio" data-autobad><div class="frow"><label for="bio">Tu presentación</label>${counter('c-bio', 220)}</div>
          <textarea class="input" id="bio" data-max="220" data-counter="c-bio" data-lock aria-describedby="h-bio m-bio"></textarea>${msg('m-bio', 'No cabe en la tarjeta. Quítale unas palabras para poder mandarla.')}
          <p class="hint" id="h-bio">Dos o tres frases, como si te presentaras con una alumna nueva.</p></div>
      </div>
    </section>
  </form>
  <aside class="aside aside-m rise" style="--i:2">${preview()}</aside>
</div>`;
export default {
  file: '09-mi-perfil.html', title: 'Mi perfil', role: 'coach', pub: 0,
  states: [['normal', 'Normal'], ['editando', 'Editando'], ['revision', 'En revisión'], ['rechazada', 'Te pidieron un ajuste']],
  cfg: { editando: { dirty: 1 } },
  css: WEBCARD_CSS + `
.stepc{display:flex;flex-direction:column;gap:16px}
.steps{display:grid;gap:0;counter-reset:s}
.steps li{position:relative;display:grid;grid-template-columns:44px 1fr;column-gap:14px;padding-bottom:16px;color:var(--muted)}
.steps li:last-child{padding-bottom:0}
.steps li b{grid-column:2;color:var(--ink);font-weight:500;align-self:end}
.steps li>span:last-child{grid-column:2}
.steps .sd{grid-row:1/3;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--tint);color:var(--ink);transition:background-color var(--t-base),color var(--t-base),box-shadow var(--t-base);z-index:1}
.steps li:not(:last-child)::before{content:"";position:absolute;left:21px;top:44px;bottom:0;width:2px;background:var(--line)}
.steps li.done .sd{background:var(--ok);color:#fff}
.steps li.done:not(:last-child)::before{background:var(--ok)}
.steps li.now .sd{background:var(--hi);color:var(--on-hi);box-shadow:0 0 0 0 rgb(var(--glow)/.9);animation:pulse 2.2s ease-out infinite}
.steps li.back .sd{background:var(--warn-soft);color:var(--warn)}
.quote{font-family:var(--f-display);font-size:19px;line-height:1.35;color:var(--ink);margin-top:4px}
.fotorow{display:flex;gap:18px;align-items:center}
.fb{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.fb .hint{flex-basis:100%}
.pv{max-width:300px}
.pv-bio{margin-top:14px;padding:16px 18px;border-radius:var(--r-m);background:var(--surface);box-shadow:0 0 0 1px var(--line);max-width:300px}
.pvseg button{min-height:36px;padding:0 12px}
@media(min-width:1024px){
  .steps{grid-template-columns:repeat(3,1fr);gap:0}
  .steps li{grid-template-columns:44px 1fr;padding:0 20px 0 0}
  .steps li:not(:last-child)::before{display:none}
  .steps li+li{padding-left:24px;border-left:1px solid var(--line)}
  .steps li b{align-self:end}
  .split{grid-template-columns:minmax(0,1fr) 340px}.pv,.pv-bio{max-width:none}
}
`,
  body: shell({ active: 'perfil', body, savebar: true, extra: sheet('pv-sheet', 'Tu tarjeta', `<div style="display:flex;flex-direction:column;gap:14px">${preview()}</div>`) }),
  js: `
const A=${JSON.stringify({ name: a.full, cert: a.cert, bio: a.bio })},B={name:'Andrea Silva',cert:A.cert,bio:${JSON.stringify(NEW_BIO)}};
const f={name:$('#nom'),cert:$('#cert'),bio:$('#bio')};let show='nueva';
function fill(v){f.name.value=v.name;f.cert.value=v.cert;f.bio.value=v.bio;LU.countSync()}
function paint(v){v=v||{name:f.name.value,cert:f.cert.value,bio:f.bio.value};$$('.webcard [data-wc=name]').forEach(e=>e.textContent=v.name);$$('.webcard [data-wc=cert]').forEach(e=>e.textContent=v.cert);$$('.pvb').forEach(e=>e.textContent=v.bio.length>220?v.bio.slice(0,220)+'…':v.bio)}
function dirty(on){document.body.classList.toggle('dirty',on);$('#sb-t').textContent=f.bio.value.length>220?'Tu texto no cabe todavía':'Cambios sin mandar'}
function steps(m){const li=$$('.steps li');li.forEach(x=>x.className='');if(m==='revision'){li[0].className='done';li[1].className='now'}if(m==='rechazada'){li[0].className='done';li[1].className='back'}}
$('#f').addEventListener('input',()=>{paint();dirty(true)});
$('#chg').addEventListener('click',()=>LU.toast('Aquí se abre tu galería o la cámara para elegir la foto.',{plain:1}));
document.addEventListener('lu:seg',e=>{if(!e.target.classList.contains('pvseg'))return;show=e.detail;$$('.pvseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===show));LU.segSync();vt(()=>paint(show==='hoy'?A:B))});
$('#sb-go').addEventListener('click',()=>{if(f.bio.value.length>220){f.bio.focus();return}const go=$('#sb-go');go.disabled=true;go.innerHTML='<span class="spin"></span>Mandando…';setTimeout(()=>{LU.setState('revision',{user:1});LU.toast('Propuesta mandada. Te avisamos cuando la revisen.')},900)});
$('#sb-x').addEventListener('click',()=>{LU.setState('normal',{user:1});LU.toast('Descartaste tus cambios.',{plain:1})});
$('#retirar').addEventListener('click',()=>{LU.setState('normal',{user:1});LU.toast('Retiraste tu propuesta. Tu perfil queda como estaba.',{action:'Deshacer',onAction:()=>LU.setState('revision',{user:1})})});
$('#ajustar').addEventListener('click',()=>{LU.setState('editando',{user:1});f.bio.focus()});
LU.onState(s=>{const go=$('#sb-go');go.disabled=false;go.innerHTML='Mandar a revisión';show='nueva';$$('.pvseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==='nueva'));
  fill(s==='normal'?A:B);const lock=s==='revision';$$('[data-lock]').forEach(e=>{e.disabled=lock});steps(s);paint();if(s==='editando')$('#sb-t').textContent='Cambios sin mandar';LU.segSync()});
`,
};

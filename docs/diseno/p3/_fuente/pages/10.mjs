import { ic, av, shell, sheet, T, counter, msg, seal, webcard, WEBCARD_CSS } from '../lib.mjs';
import { NEW_BIO } from './09.mjs';
const a = T.at;
const rej = sheet('rej', 'Pedirle un ajuste a Andrea', `
  <p class="muted">Su perfil en la página se queda como está. Andrea recibe tu mensaje y puede volver a mandarlo.</p>
  <div class="field"><span class="label" id="l-mot">¿Qué hay que cambiar?</span><div class="chips" role="group" aria-labelledby="l-mot">
    <button type="button" class="chip" aria-pressed="false" data-m="Quedó largo para la tarjeta. ¿Lo dejamos en dos frases?">Texto muy largo</button>
    <button type="button" class="chip" aria-pressed="false" data-m="Hay un detalle de ortografía, ¿le das una revisada?">Ortografía</button>
    <button type="button" class="chip" aria-pressed="false" data-m="Prefiero que usemos tu nombre completo, como en el resto del equipo.">El nombre</button>
    <button type="button" class="chip" aria-pressed="false" data-m="">Otra cosa</button></div></div>
  <div class="field" id="f-mot"><div class="frow"><label for="mot">Tu mensaje para Andrea</label>${counter('c-mot', 300)}</div><textarea class="input" id="mot" data-max="300" data-counter="c-mot" placeholder="Dile qué cambiar para que sepa qué hacer." aria-describedby="m-mot"></textarea>${msg('m-mot', 'Escríbele qué puede cambiar. Sin eso, Andrea no sabrá qué hacer.')}</div>`,
  `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" id="rej-go">${ic('send', 's')}Mandar a Andrea</button>`, { eyebrow: 'Solicitud' });
const body = `
<div data-hide="aprobada regresada" class="stack" style="gap:26px">
<header class="ph rise">
  <div class="who">${av('at', 'l')}<div><p class="eyebrow">Solicitud · hoy, 1:10 p. m.</p><h1 style="margin-top:6px">Andrea propone <em>2 cambios</em></h1></div></div>
</header>
<div class="split">
  <div class="stack">
    <section class="card rise cmpc" style="--i:1" aria-label="Comparar tarjetas">
      <div class="seg only-m" id="cmpseg" role="group" aria-label="Qué versión ver"><button type="button" aria-pressed="false" data-v="a">Hoy en tu página</button><button type="button" aria-pressed="true" data-v="b">Como quedaría</button></div>
      <div class="cmp2" data-v="b">
        <div class="cc" data-c="a"><p class="eyebrow only-d">Hoy en tu página</p>${webcard('at')}</div>
        <span class="arr only-d" aria-hidden="true">${ic('ar', 'l')}</span>
        <div class="cc" data-c="b"><p class="eyebrow only-d">Como quedaría</p>${webcard('at', { name: 'Andrea Silva', attrs: 'id="wc-b"' })}</div>
      </div>
    </section>
    <section class="card rise" style="--i:2">
      <div class="card-h"><h2>Nombre</h2><span class="pill acc">Cambió</span></div>
      <div class="ba"><div><span class="eyebrow">Antes</span><p>Andrea Silva <del>Tappan</del></p></div><div><span class="eyebrow">Ahora</span><p>Andrea Silva</p></div></div>
    </section>
    <section class="card rise" style="--i:3">
      <div class="card-h"><h2>Presentación</h2><span class="pill acc">Cambió</span></div>
      <div data-hide="ajustar" class="ba col"><div><span class="eyebrow">Antes</span><p class="old">${a.bio}</p></div><div><span class="eyebrow">Ahora</span><p id="bio-now">${NEW_BIO}</p></div></div>
      <div data-show="ajustar" class="field" id="f-adj"><div class="frow"><label for="adj">Ajusta su texto</label>${counter('c-adj', 220)}</div><textarea class="input" id="adj" data-max="220" data-counter="c-adj" style="min-height:150px"></textarea><p class="hint">${ic('info', 's')} Andrea verá que lo ajustaste tú y cómo quedó.</p></div>
    </section>
  </div>
  <aside class="aside rise" style="--i:2">
    <section class="card lift decide">
      <p class="eyebrow only-d">Tu decisión</p>
      <p class="muted only-d" data-hide="ajustar">Si apruebas, se suma a tus cambios sin publicar. Todavía no sale en tu página.</p>
      <p class="muted only-d" data-show="ajustar">Se aprueba con tu versión del texto y se suma a tus cambios sin publicar.</p>
      <div class="actbar">
        <button type="button" class="btn lg" id="ok" data-hide="ajustar">${ic('check', 's')}Aprobar</button>
        <button type="button" class="btn lg" id="ok2" data-show="ajustar">${ic('check', 's')}Aprobar con mis ajustes</button>
        <button type="button" class="btn soft" data-go="ajustar" data-hide="ajustar">${ic('pencil', 's')}Ajustar el texto</button>
        <button type="button" class="btn soft" data-go="revisar" data-show="ajustar">Dejar su texto</button>
        <button type="button" class="btn quiet" data-open="rej" data-hide="ajustar">Pedirle un ajuste</button>
      </div>
    </section>
  </aside>
</div>
</div>

<section class="done rise" data-show="aprobada">
  ${seal('go')}
  <h1 tabindex="-1" id="done-t">Aprobado. <em>Gracias.</em></h1>
  <p class="lead">El perfil nuevo de Andrea se sumó a tus cambios sin publicar. Ella ya recibió el aviso.</p>
  <div class="pvmini">${webcard('at', { name: 'Andrea Silva' })}</div>
  <div class="acts"><a class="btn lg" href="11-publicar.html"><span>Revisar y publicar <span data-pubn>4</span> cambios</span>${ic('ar')}</a><a class="btn lg ghost" href="04-equipo.html">Volver al equipo</a></div>
  <button type="button" class="link" id="undo-ok">${ic('undo', 's')}Deshacer la aprobación</button>
</section>
<section class="done rise" data-show="regresada">
  <div class="seal" style="background:var(--accent-soft);color:var(--accent-ink)">${ic('send', 'l')}</div>
  <h1 tabindex="-1">Mensaje <em>mandado.</em></h1>
  <p class="lead">Andrea recibió tu mensaje y puede ajustar su propuesta. Su perfil en tu página se queda como estaba.</p>
  <div class="card sunk" style="max-width:520px;text-align:left"><p class="eyebrow" style="font-size:13px;margin-bottom:6px">Le escribiste</p><p id="sent-m"></p></div>
  <div class="acts"><a class="btn lg" href="04-equipo.html">Volver al equipo</a></div>
</section>`;
export default {
  file: '10-solicitud.html', title: 'Solicitud de Andrea', bodyClass: 'has-actbar',
  states: [['revisar', 'Revisar'], ['ajustar', 'Ajustar el texto'], ['rechazar', 'Rechazar con motivo'], ['aprobada', 'Aprobada'], ['regresada', 'Ajuste pedido']],
  cfg: { rechazar: { open: 'rej' }, aprobada: { pub: 4 } },
  css: WEBCARD_CSS + `
.who{display:flex;align-items:center;gap:16px}
.cmpc{display:flex;flex-direction:column;gap:16px;align-items:center}
.cmp2{display:grid;width:100%;max-width:300px}
.cc{grid-area:1/1;transition:opacity var(--t-base) ease,transform var(--t-sheet) var(--e-spring)}
.cmp2[data-v="a"] .cc[data-c="b"]{opacity:0;transform:translateX(26px) scale(.96);pointer-events:none}
.cmp2[data-v="b"] .cc[data-c="a"]{opacity:0;transform:translateX(-26px) scale(.96);pointer-events:none}
.ba{display:grid;gap:12px}
.ba>div{padding:14px 16px;border-radius:var(--r-m);background:var(--tint)}
.ba>div:last-child{background:var(--ok-soft)}
.ba .eyebrow{font-size:13px;margin-bottom:4px}
.ba p{font-size:17px;line-height:1.5}
.ba del{color:var(--err-ink);background:var(--err-soft);border-radius:4px;padding:0 3px}
.ba .old{color:var(--muted)}
.decide{display:flex;flex-direction:column;gap:12px;padding:0;background:none;box-shadow:none}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:16px;padding:24px 0;max-width:640px;margin:0 auto;width:100%}
.done .lead{margin:0 auto}
.done .acts{display:flex;flex-direction:column;gap:10px;width:100%;max-width:420px}
.pvmini{width:180px}
.pvmini .webcard{border-radius:18px}
.hint .ic{vertical-align:-3px}
body[data-state="aprobada"] .actbar,body[data-state="regresada"] .actbar{display:none}
@media(max-width:1023px){.page{padding-bottom:230px}body[data-state="aprobada"] .dock,body[data-state="regresada"] .dock{display:flex}}
@media(min-width:1024px){
  .split{grid-template-columns:minmax(0,1fr) 340px}
  .cmp2{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:20px;align-items:center;max-width:620px}
  .cc{grid-area:auto;opacity:1!important;transform:none!important;pointer-events:auto!important;display:flex;flex-direction:column;gap:10px}
  .arr{color:var(--muted)}
  .ba{grid-template-columns:1fr 1fr}
  .ba.col{grid-template-columns:1fr 1fr}
  .decide{padding:24px;background:var(--surface);box-shadow:var(--shadow),0 0 0 1px var(--line)}
  .done{padding:40px 0}
  .done .acts{flex-direction:row;max-width:none;justify-content:center}
}
`,
  body: shell({ active: 'equipo', crumbs: [['Equipo', '04-equipo.html'], ['Solicitud de Andrea']], back: ['Equipo', '04-equipo.html'], body, extra: rej }),
  js: `
const NEW=${JSON.stringify(NEW_BIO)};
$('#cmpseg').addEventListener('lu:seg',e=>$('.cmp2').dataset.v=e.detail);
function approve(adj){const b=$('#'+(adj?'ok2':'ok'));if(adj&&$('#adj').value.length>220){$('#adj').focus();return}b.disabled=true;b.classList.add('busy');b.innerHTML='<span class="spin"></span>Aprobando…';
  setTimeout(()=>{LU.setState('aprobada',{user:1});$('#done-t').focus({preventScroll:true})},800)}
$('#ok').addEventListener('click',()=>approve(false));$('#ok2').addEventListener('click',()=>approve(true));
$('#undo-ok').addEventListener('click',()=>{LU.setState('revisar',{user:1});LU.toast('Deshiciste la aprobación. La solicitud sigue por revisar.',{plain:1})});
$$('.chips .chip').forEach(c=>c.addEventListener('click',()=>{$$('.chips .chip').forEach(x=>x.setAttribute('aria-pressed',x===c));const m=$('#mot');m.value=c.dataset.m;LU.countSync();$('#f-mot').classList.remove('bad');m.focus()}));
$('#mot').addEventListener('input',()=>$('#f-mot').classList.remove('bad'));
$('#rej-go').addEventListener('click',()=>{const m=$('#mot');if(m.value.trim().length<8){$('#f-mot').classList.add('bad');m.focus();return}const t=m.value.trim();LU.setState('regresada',{user:1,plain:1});$('#sent-m').textContent=t});
LU.onState(s=>{[['ok','Aprobar'],['ok2','Aprobar con mis ajustes']].forEach(([id,t])=>{const b=$('#'+id);b.disabled=false;b.classList.remove('busy');b.innerHTML='<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'+t});
  $('#adj').value=NEW;$('#mot').value=s==='rechazar'?'Quedó largo para la tarjeta. ¿Lo dejamos en dos frases?':'';$$('.chips .chip').forEach((x,i)=>x.setAttribute('aria-pressed',s==='rechazar'&&i===0));
  $('#sent-m').textContent='Quedó largo para la tarjeta. ¿Lo dejamos en dos frases?';$('#f-mot').classList.remove('bad');
  $$('.seal').forEach(x=>{x.classList.remove('go');void x.offsetWidth;if(s==='aprobada')x.classList.add('go')});LU.countSync();LU.segSync()});
`,
};

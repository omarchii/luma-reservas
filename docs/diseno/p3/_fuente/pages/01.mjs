import { ic, img, msg, seal } from '../lib.mjs';
const mailField = (id, mid) => `<div class="field" id="f-${id}"><label for="${id}">Correo</label>
<input class="input" id="${id}" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" aria-describedby="${mid}" required>${msg(mid, 'Escribe tu correo.')}</div>`;
export default {
  file: '01-entrar.html', title: 'Entrar', pub: 0,
  states: [['vacio', 'Vacío'], ['falta', 'Faltan datos'], ['error', 'Error'], ['entrando', 'Entrando'], ['bloqueado', 'Bloqueado'], ['olvide', 'Olvidé mi contraseña'], ['enviado', 'Enlace enviado'], ['elegir', 'Elegir contraseña'], ['vencido', 'Enlace vencido']],
  css: `
.stage{min-height:calc(100dvh - var(--mk));display:flex;flex-direction:column;background:var(--bg)}
.shot{position:relative;height:clamp(150px,26vh,220px);overflow:hidden;background:#cdb693}
.shot img{width:100%;height:112%;object-fit:cover;object-position:50% 16%;animation:settle 1.8s var(--e-out) both;will-change:transform}
.shot .sweep{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.shot .sweep::before{content:"";position:absolute;top:0;bottom:0;left:0;width:34%;background:linear-gradient(90deg,transparent,rgba(255,244,220,.26),transparent);animation:sweep 2.4s .5s var(--e-out) both}
.cap{display:none}
.pane{position:relative;flex:1;margin-top:-28px;background:var(--bg);border-radius:28px 28px 0 0;padding:26px 20px 40px;display:flex;justify-content:center}
.box{width:100%;max-width:400px}
.logo{display:block;width:118px;height:auto;margin:0 0 20px -2px;color:var(--ink)}
.box h1{font-size:36px;margin-top:10px}
.view{display:flex;flex-direction:column;gap:16px;margin-top:22px}
.view .link{align-self:center;padding:0 10px}
.backl{display:inline-flex;align-items:center;gap:8px;min-height:48px;background:none;border:0;padding:0;color:var(--muted);font-weight:500;margin-bottom:4px}
.backl:hover{color:var(--ink)}
.note{color:var(--muted);margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}
.rules{display:flex;flex-direction:column;gap:6px;margin-top:-4px}
.rules li{display:flex;align-items:center;gap:9px;color:var(--muted);transition:color var(--t-fast)}
.rules li .ck{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1.5px var(--field);color:transparent;transition:background-color var(--t-base),box-shadow var(--t-base),transform var(--t-sheet) var(--e-spring);flex:none}
.rules li.ok{color:var(--ok)}
.rules li.ok .ck{background:var(--ok);box-shadow:none;color:#fff;transform:scale(1.08)}
.seal.warn{background:var(--warn-soft);color:var(--warn)}
.seal.mail{background:var(--accent-soft);color:var(--accent-ink)}
.seal .ic{width:30px;height:30px}
@media(min-width:900px){
  .stage{display:grid;grid-template-columns:minmax(0,1fr) clamp(460px,37vw,580px);padding:14px;height:calc(100dvh - var(--mk))}
  .shot{height:auto;min-height:0;border-radius:28px}
  .shot img{height:104%;width:104%;max-width:none;margin:-2% 0 0 -2%;object-position:50% 40%}
  .shot::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(30,22,16,0) 50%,rgba(30,22,16,.36) 72%,rgba(30,22,16,.84) 100%)}
  .cap{display:block;position:absolute;z-index:1;left:44px;right:44px;bottom:40px;color:#fffdf8}
  .cap .phrase{font-family:var(--f-display);font-weight:var(--fw-display);letter-spacing:var(--ls-display);font-size:clamp(32px,3vw,46px);line-height:1.12;max-width:17ch;text-wrap:balance}
  .cap .phrase em{font-style:var(--em-style);color:rgb(var(--glow))}
  .cap .meta{display:flex;align-items:center;gap:12px;margin-top:18px;font:500 14px/1 var(--f-text);letter-spacing:.18em;text-transform:uppercase}
  .cap .meta::before{content:"";width:32px;height:1px;background:currentColor;opacity:.7}
  .chipw{position:absolute;z-index:1;top:22px;left:22px;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:99px;background:rgba(255,253,248,.18);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fffdf8;text-decoration:none;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,253,248,.4)}
  .chipw:hover{background:rgba(255,253,248,.3)}
  .pane{margin:0;border-radius:0;padding:32px;align-items:center;overflow-y:auto}
  .logo{width:164px;margin:0 0 40px -3px}
  .box h1{font-size:46px}
  .view{margin-top:26px;gap:18px}
}
@media(max-width:899px){.chipw{display:none}}
`,
  body: `
<div class="stage">
  <div class="shot">
    <img id="shot" src="${img('s-clase1@1400')}" width="1400" height="932" alt="Dos alumnas en clase de reformer frente a los espejos de arco del estudio LÜMA">
    <div class="sweep" aria-hidden="true"></div>
    <a class="chipw" href="https://lumapilates.mx" target="_blank" rel="noopener">${ic('globe', 's')}lumapilates.mx</a>
    <div class="cap rise" style="--i:3"><p class="phrase">Un espacio para sentir, para mover, para <em>nutrir.</em></p><p class="meta">Pilates Reformer · Cancún</p></div>
  </div>
  <main class="pane"><div class="box rise" style="--i:1">
    <svg class="logo" viewBox="397 237 685 298" role="img" aria-label="LÜMA · Pilates, Coffee, Nutrition">{{logo}}</svg>

    <div data-show="vacio falta error entrando bloqueado">
      <p class="eyebrow">Panel del equipo</p>
      <h1 id="t-entrar"><span id="saludo">Qué gusto</span> <em>verte.</em></h1>
      <form class="view" id="login" novalidate aria-labelledby="t-entrar">
        <div role="alert" aria-live="assertive">
          <div class="alert err" data-show="error">${ic('alert')}<p>El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.</p></div>
          <div class="alert warn" data-show="bloqueado">${ic('clock')}<p>Hiciste varios intentos. Espera un minuto y vuelve a intentar.</p></div>
        </div>
        ${mailField('mail', 'm-mail')}
        <div class="field" id="f-pass"><label for="pass">Contraseña</label>
          <div class="pw"><input class="input" id="pass" name="password" type="password" autocomplete="current-password" aria-describedby="m-pass" required>
          <button type="button" class="show" aria-pressed="false" aria-controls="pass">${ic('eye')}<span>Mostrar</span></button></div>
          ${msg('m-pass', 'Escribe tu contraseña.')}
        </div>
        <button class="btn lg block" id="go" type="submit"><span>Entrar</span></button>
        <button type="button" class="link" data-go="olvide">Olvidé mi contraseña</button>
      </form>
      <p class="note">Las cuentas del panel son por invitación. Si necesitas una, pídesela a Ximena, Valeria o Angelia.</p>
    </div>

    <div data-show="olvide" hidden>
      <button type="button" class="backl" data-go="vacio">${ic('al')}Volver a entrar</button>
      <h1 id="t-olvide">Olvidé mi <em>contraseña</em></h1>
      <p class="lead" style="margin-top:10px">Escribe tu correo y te mandamos un enlace para elegir una nueva.</p>
      <form class="view" id="forgot" novalidate aria-labelledby="t-olvide">
        ${mailField('mail2', 'm-mail2')}
        <button class="btn lg block" type="submit">Mandarme el enlace</button>
      </form>
    </div>

    <div data-show="enviado" hidden>
      <div class="seal mail">${ic('mailcheck')}</div>
      <h1 tabindex="-1" id="t-enviado" style="margin-top:18px">Revisa tu <em>correo</em></h1>
      <p class="lead" role="status" style="margin-top:10px">Si <b id="sent-to" style="color:var(--ink);font-weight:500">ximena@lumapilates.mx</b> tiene cuenta en el panel, en unos minutos le llega un enlace para elegir una contraseña nueva. El enlace sirve durante 1 hora.</p>
      <div class="view"><button type="button" class="btn ghost lg block" data-go="vacio">Volver a entrar</button></div>
      <p class="note">¿No llega? Revisa tu carpeta de correo no deseado.</p>
    </div>

    <div data-show="elegir" hidden>
      <p class="eyebrow">Hola, Andrea</p>
      <h1 id="t-elegir">Elige tu <em>contraseña</em></h1>
      <p class="lead" style="margin-top:10px">Con ella vas a entrar al panel con tu correo <b style="color:var(--ink);font-weight:500">andrea@ejemplo.mx</b>.</p>
      <form class="view" id="choose" novalidate aria-labelledby="t-elegir">
        <div class="field" id="f-new"><label for="new">Contraseña nueva</label>
          <div class="pw"><input class="input" id="new" name="new-password" type="password" autocomplete="new-password" aria-describedby="rules m-new">
          <button type="button" class="show" aria-pressed="false" aria-controls="new">${ic('eye')}<span>Mostrar</span></button></div>
          ${msg('m-new', 'Todavía le falta algo de la lista de abajo.')}
        </div>
        <ul class="rules" id="rules">
          <li data-r="len"><span class="ck">${ic('check', 's')}</span>8 letras o números, o más</li>
          <li data-r="mix"><span class="ck">${ic('check', 's')}</span>Al menos una letra y un número</li>
        </ul>
        <button class="btn lg block" type="submit">Guardar y entrar</button>
      </form>
    </div>

    <div data-show="vencido" hidden>
      <div class="seal warn">${ic('clock')}</div>
      <h1 style="margin-top:18px">Este enlace ya <em>no sirve</em></h1>
      <p class="lead" style="margin-top:10px">Los enlaces duran 1 hora y se usan una sola vez. Pide uno nuevo y te llega en unos minutos.</p>
      <div class="view"><button type="button" class="btn lg block" data-go="olvide">Pedir un enlace nuevo</button><button type="button" class="link" data-go="vacio">Volver a entrar</button></div>
    </div>
  </div></main>
</div>`,
  js: `
const mail=$('#mail'),pass=$('#pass'),go=$('#go');let timer;
const hr=new Date().getHours();$('#saludo').textContent='Qué gusto';
function bad(id,text){const f=$('#f-'+id);f.classList.add('bad');$('.msg span',f).textContent=text;$('input',f).setAttribute('aria-invalid','true')}
function clearBad(){$$('.field').forEach(f=>{f.classList.remove('bad');const i=$('input',f);i&&i.removeAttribute('aria-invalid')})}
function rules(){const v=$('#new').value;const r={len:v.length>=8,mix:/[a-zA-Z]/.test(v)&&/\\d/.test(v)};$$('#rules li').forEach(li=>li.classList.toggle('ok',r[li.dataset.r]));return r.len&&r.mix}
LU.onState((s,o)=>{
  clearInterval(timer);clearTimeout(timer);clearBad();$$('.pw .show').forEach(b=>LU.reveal(b,false));
  mail.readOnly=pass.readOnly=s==='entrando';mail.disabled=pass.disabled=$('#f-pass .show').disabled=s==='bloqueado';
  go.disabled=s==='entrando'||s==='bloqueado';go.classList.toggle('busy',s==='entrando');
  go.innerHTML=s==='entrando'?'<span class="spin" aria-hidden="true"></span><span>Entrando…</span>':'<span id="go-t">Entrar</span>';
  if(!o.keep){
    if(s==='vacio'||s==='falta'){mail.value='';pass.value=''}
    if(s==='error'||s==='entrando'||s==='bloqueado'){mail.value='ximena@lumapilates.mx';pass.value='reformer123'}
    if(s==='falta'){bad('mail','Escribe tu correo.');bad('pass','Escribe tu contraseña.')}
    if(s==='olvide')$('#mail2').value='';
    if(s==='elegir'){$('#new').value='pilates';rules()}
  }
  if(s==='error'){const b=$('.box');b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake')}
  if(s==='bloqueado'){let n=59;const t=()=>{const e=$('#go-t');if(e)e.textContent='Podrás intentar en 0:'+String(n).padStart(2,'0');if(n--<=0)LU.setState('vacio',{keep:1})};t();timer=setInterval(t,1000)}
  if(s==='enviado'){$('#sent-to').textContent=$('#mail2').value.trim()||'ximena@lumapilates.mx';if(o.keep)$('#t-enviado').focus()}
});
function checkMail(v,id){if(!v){bad(id,'Escribe tu correo.');return false}if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v)){bad(id,'A este correo le falta algo. Debe verse como nombre@correo.com.');return false}return true}
$('#login').addEventListener('submit',e=>{e.preventDefault();if(go.disabled)return;clearBad();
  const okM=checkMail(mail.value.trim(),'mail');let okP=true;if(!pass.value){bad('pass','Escribe tu contraseña.');okP=false}
  if(!okM){mail.focus();return}if(!okP){pass.focus();return}
  LU.setState('entrando',{keep:1,user:1,plain:1});timer=setTimeout(()=>{LU.setState('error',{keep:1,user:1,plain:1});pass.focus();pass.select()},1600)});
$('#forgot').addEventListener('submit',e=>{e.preventDefault();clearBad();const m=$('#mail2');if(!checkMail(m.value.trim(),'mail2')){m.focus();return}LU.setState('enviado',{keep:1,user:1})});
$('#choose').addEventListener('submit',e=>{e.preventDefault();if(!rules()){bad('new','Todavía le falta algo de la lista de abajo.');$('#new').focus();return}LU.toast('Contraseña guardada. Entrando…')});
$('#new').addEventListener('input',()=>{rules();$('#f-new').classList.remove('bad')});
$$('.field input').forEach(i=>i.addEventListener('input',()=>{const f=i.closest('.field');if(f.classList.contains('bad')&&i.value&&i.id!=='new'){f.classList.remove('bad');i.removeAttribute('aria-invalid')}}));
/* la foto se mueve apenas con el cursor (solo computadora) */
if(!RM&&matchMedia('(hover:hover) and (min-width:900px)').matches){const sh=$('.shot'),im=$('#shot');sh.addEventListener('pointermove',e=>{const r=sh.getBoundingClientRect();im.style.translate=((e.clientX-r.left)/r.width-.5)*-14+'px '+((e.clientY-r.top)/r.height-.5)*-10+'px'});sh.addEventListener('pointerleave',()=>im.style.translate='');im.style.transition='translate 1.2s var(--e-out)'}
`,
};

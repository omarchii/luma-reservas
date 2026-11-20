/* LÜMA · Propuesta 3 · comportamiento compartido */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const LU=window.LU={state:null,hooks:[]};
const vt=fn=>{if(document.startViewTransition&&!RM){try{return document.startViewTransition(fn)}catch(e){}}fn()};

/* ---- color ---- */
function setColor(c,user){
  const apply=()=>{document.documentElement.dataset.color=c;$$('.mk [data-color-btn]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.colorBtn===c))};
  user?vt(apply):apply();
  try{localStorage.setItem('luma-color',c)}catch(e){}
  $$('a[href$=".html"],a[href*=".html#"],a[href*=".html?"]').forEach(a=>{
    const [p,h]=a.getAttribute('href').split('#');const base=p.split('?')[0];
    a.setAttribute('href',base+'?color='+c+(h?'#'+h:''));
  });
  document.dispatchEvent(new CustomEvent('lu:color'));
}
$$('.mk [data-color-btn]').forEach(b=>b.addEventListener('click',()=>setColor(b.dataset.colorBtn,true)));

/* ---- estados ---- */
LU.setState=(s,o={})=>{
  if(!$('.mk [data-state="'+s+'"]'))return;
  const run=()=>{
    LU.state=s;document.body.dataset.state=s;
    $$('.mk [data-state]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.state===s));
    $$('[data-show]').forEach(e=>e.hidden=!e.dataset.show.split(' ').includes(s));
    $$('[data-hide]').forEach(e=>e.hidden=e.dataset.hide.split(' ').includes(s));
    const cfg=(LU.cfg&&LU.cfg[s])||{};
    document.body.dataset.role=cfg.role||document.body.dataset.baseRole||'duena';
    LU.setPub(cfg.pub!=null?cfg.pub:+(document.body.dataset.basePub||0));
    document.body.classList.toggle('dirty',!!cfg.dirty);
    LU.closeAll(true);
    LU.hooks.forEach(h=>h(s,o));
    if(cfg.open)LU.open(cfg.open,true);
  };
  (o.user&&!o.plain)?vt(run):run();
  if(o.user){try{history.replaceState(null,'','#'+s)}catch(e){}}
};
LU.onState=fn=>LU.hooks.push(fn);
LU.setPub=n=>{
  LU.pub=n;
  $$('.pub').forEach(p=>{p.classList.toggle('done',!n);const e=$('.n',p);if(e)e.textContent=n;const t=$('.txt',p);if(t)t.textContent=n===1?'cambio sin publicar':'cambios sin publicar';
    p.setAttribute('aria-label',n?('Publicar: '+n+(n===1?' cambio':' cambios')+' sin publicar'):'Tu página está al día')});
  $$('[data-pubn]').forEach(e=>e.textContent=n);
  $$('[data-pubw]').forEach(e=>e.textContent=n===1?'cambio':'cambios');
};
$$('.mk [data-state]').forEach(b=>b.addEventListener('click',()=>LU.setState(b.dataset.state,{user:true})));
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g){e.preventDefault();LU.setState(g.dataset.go,{user:true})}});

/* ---- hojas y diálogos ---- */
let lastFocus=null;
const scrim=$('.scrim');
LU.open=(id,quiet)=>{const el=document.getElementById(id);if(!el)return;if(!quiet)lastFocus=document.activeElement;
  $$('.sheet.on,.dialog.on,.cmdk.on').forEach(x=>x.classList.remove('on'));
  el.classList.add('on');el.style.transform='';scrim&&scrim.classList.add('on');document.body.classList.add('sheet-open');
  if(!quiet){const f=$('[autofocus],input,textarea,button,a',el);setTimeout(()=>f&&f.focus({preventScroll:true}),60)}};
LU.closeAll=quiet=>{const any=$$('.sheet.on,.dialog.on,.cmdk.on');any.forEach(x=>{x.classList.remove('on');x.style.transform=''});scrim&&scrim.classList.remove('on');document.body.classList.remove('sheet-open');
  if(!quiet&&any.length&&lastFocus){try{lastFocus.focus({preventScroll:true})}catch(e){}}};
document.addEventListener('click',e=>{
  const o=e.target.closest('[data-open]');if(o){e.preventDefault();LU.open(o.dataset.open);return}
  if(e.target.closest('[data-close]')||e.target===scrim){LU.closeAll()}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')LU.closeAll();
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&$('#cmdk')){e.preventDefault();LU.open('cmdk')}
  if(e.key==='Tab'){const m=$('.sheet.on,.dialog.on,.cmdk.on');if(!m)return;const f=$$('a[href],button:not([disabled]),input:not([disabled]),textarea,select,[tabindex="0"]',m).filter(x=>x.offsetParent!==null);if(!f.length)return;
    if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}else if(!m.contains(document.activeElement)){e.preventDefault();f[0].focus()}}
});
/* arrastrar la hoja hacia abajo para cerrarla (celular) */
$$('.sheet .grab').forEach(g=>{let y0=null,sh=g.closest('.sheet');
  g.addEventListener('pointerdown',e=>{y0=e.clientY;sh.classList.add('dragging');g.setPointerCapture(e.pointerId)});
  g.addEventListener('pointermove',e=>{if(y0==null)return;sh.style.transform='translateY('+Math.max(0,e.clientY-y0)+'px)'});
  const end=e=>{if(y0==null)return;const d=e.clientY-y0;y0=null;sh.classList.remove('dragging');sh.style.transform='';if(d>110)LU.closeAll()};
  g.addEventListener('pointerup',end);g.addEventListener('pointercancel',end);
});

/* ---- avisos emergentes con deshacer ---- */
LU.toast=(text,o={})=>{
  const box=$('#toasts');if(!box)return;
  const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');
  const ms=o.ms||(o.action?7000:4200);
  t.innerHTML=(o.plain?'':'<svg class="ic okc" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>')+'<span class="tx"></span>'+(o.action?'<button type="button" class="ac"></button>':'')+'<button type="button" class="cl" aria-label="Cerrar aviso"><svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>'+(o.action?'<span class="bar" style="animation-duration:'+ms+'ms"></span>':'');
  $('.tx',t).textContent=text;
  let left=ms,t0=Date.now(),timer;
  const kill=()=>{clearTimeout(timer);t.classList.add('out');setTimeout(()=>t.remove(),RM?0:230)};
  const run=()=>{t0=Date.now();timer=setTimeout(kill,left)};
  const hold=()=>{clearTimeout(timer);left-=Date.now()-t0};
  t.addEventListener('pointerenter',hold);t.addEventListener('pointerleave',run);t.addEventListener('focusin',hold);t.addEventListener('focusout',run);
  if(o.action){const b=$('.ac',t);b.textContent=o.action;b.addEventListener('click',()=>{kill();o.onAction&&o.onAction()})}
  $('.cl',t).addEventListener('click',kill);
  while(box.children.length>1)box.firstChild.remove();
  box.appendChild(t);run();return t;
};

/* ---- piezas pequeñas ---- */
document.addEventListener('click',e=>{const s=e.target.closest('.switch');if(s&&!s.disabled){const on=s.getAttribute('aria-checked')!=='true';s.setAttribute('aria-checked',on);s.dispatchEvent(new CustomEvent('lu:switch',{bubbles:true,detail:on}))}});
function segSync(seg){const on=$('button[aria-pressed="true"]',seg),th=$('.thumb',seg);if(on&&th){th.style.width=on.offsetWidth+'px';th.style.transform='translateX('+on.offsetLeft+'px)'}}
$$('.seg').forEach(seg=>{if(!$('.thumb',seg)){const th=document.createElement('span');th.className='thumb';seg.prepend(th)}
  seg.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$$('button',seg).forEach(x=>x.setAttribute('aria-pressed',x===b));segSync(seg);seg.dispatchEvent(new CustomEvent('lu:seg',{bubbles:true,detail:b.dataset.v}))});
});
LU.segSync=()=>$$('.seg').forEach(segSync);
addEventListener('resize',LU.segSync);addEventListener('load',LU.segSync);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(LU.segSync);
/* contador con anillo */
function countSync(el){const max=+el.dataset.max,c=document.getElementById(el.dataset.counter);if(!c)return;const n=el.value.length,over=n>max;
  $('.nn',c).textContent=over?('Te pasaste por '+(n-max)):(n+' de '+max);c.classList.toggle('over',over);
  const pr=$('.pr',c);if(pr)pr.style.strokeDashoffset=56.5*(1-Math.min(1,n/max));
  const f=el.closest('.field');if(f&&f.dataset.autobad!=null){f.classList.toggle('bad',over);over?el.setAttribute('aria-invalid','true'):el.removeAttribute('aria-invalid')}}
LU.countSync=()=>$$('[data-max]').forEach(countSync);
document.addEventListener('input',e=>{if(e.target.matches('[data-max]'))countSync(e.target)});
/* luz que sigue al cursor */
document.addEventListener('pointermove',e=>{const c=e.target.closest&&e.target.closest('.lit');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')},{passive:true});
/* la barra superior marca su borde al desplazar */
(()=>{const top=$('.top'),sc=$('.main');if(!top)return;const f=()=>top.classList.toggle('scrolled',(sc&&sc.scrollTop>4)||scrollY>4);sc&&sc.addEventListener('scroll',f,{passive:true});addEventListener('scroll',f,{passive:true})})();
/* mostrar / ocultar contraseña */
const EYE='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',EYEOFF='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>';
LU.reveal=(btn,on)=>{const i=document.getElementById(btn.getAttribute('aria-controls'));i.type=on?'text':'password';btn.setAttribute('aria-pressed',on);btn.innerHTML=(on?EYEOFF:EYE)+'<span>'+(on?'Ocultar':'Mostrar')+'</span>'};
document.addEventListener('click',e=>{const b=e.target.closest('.pw .show');if(b)LU.reveal(b,b.getAttribute('aria-pressed')!=='true')});
/* buscador */
(()=>{const k=$('#cmdk');if(!k)return;const inp=$('input',k),items=$$('li',k),none=$('.none',k);let sel=0;
  const vis=()=>items.filter(li=>!li.hidden);
  const paint=()=>{const v=vis();v.forEach((li,i)=>$('a',li).classList.toggle('sel',i===sel));none.hidden=v.length>0};
  inp.addEventListener('input',()=>{const q=inp.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');items.forEach(li=>{li.hidden=!li.dataset.k.includes(q)});sel=0;paint()});
  inp.addEventListener('keydown',e=>{const v=vis();if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(v.length-1,sel+1);paint()}if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(0,sel-1);paint()}if(e.key==='Enter'&&v[sel]){$('a',v[sel]).click()}});
  paint();
})();

/* ---- arranque ---- */
LU.boot=()=>{
  let c='luma';try{c=document.documentElement.dataset.color||'luma'}catch(e){}
  setColor(c);
  const h=decodeURIComponent(location.hash.slice(1));const first=$('.mk [data-state]');
  if(first)LU.setState($('.mk [data-state="'+h+'"]')?h:first.dataset.state);else{document.body.dataset.role=document.body.dataset.baseRole||'duena';LU.setPub(+(document.body.dataset.basePub||0))}
  LU.countSync();LU.segSync();
};
addEventListener('hashchange',()=>{const h=decodeURIComponent(location.hash.slice(1));if(h&&h!==LU.state)LU.setState(h)});

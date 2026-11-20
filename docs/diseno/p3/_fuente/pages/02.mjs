import { ic, img, av, arch, shell, webcard, WEBCARD_CSS, ORDER } from '../lib.mjs';
const act = (k, who, what, when, href) => `<a class="row" href="${href}">${av(k)}<span class="t"><b>${who} ${what}</b><span>${when}</span></span>${ic('cr', 'chev')}</a>`;
const body = `
<header class="ph rise">
  <div>
    <p class="eyebrow rule">Jueves 19 de noviembre</p>
    <h1 style="margin-top:10px"><span class="hola">Buenos días</span>, <em data-only="duena">Ximena.</em><em data-only="coach">Andrea.</em></h1>
  </div>
</header>

<!-- ============ DUEÑA ============ -->
<div class="bento" data-show="cambios al-dia">
  <section class="hero photo rise c8" style="--i:1" aria-labelledby="hero-t">
    <img src="${img('s-fundadoras@1200')}" alt="Dos integrantes de LÜMA brindando frente a los nichos iluminados del estudio">
    <div class="hero-in">
      <div data-show="cambios">
        <span class="pill hi"><span class="dot"></span><span><span data-pubn>3</span> <span data-pubw>cambios</span> sin publicar</span></span>
        <h2 id="hero-t">Tu página tiene cambios <em>esperando.</em></h2>
        <p>Ya están guardados. Saldrán en lumapilates.mx cuando los publiques.</p>
        <div class="acts"><a class="btn light lg" href="11-publicar.html">Revisar y publicar${ic('ar')}</a><a class="btn glass lg" href="https://lumapilates.mx" target="_blank" rel="noopener">Ver mi página${ic('ext', 's')}</a></div>
      </div>
      <div data-show="al-dia">
        <span class="pill" style="background:#fffdf8;color:#2c2c2c">${ic('check', 's')}Al día</span>
        <h2>Tu página está <em>al día.</em></h2>
        <p>Publicaste hoy a las 2:47 p. m. Todo lo que ves aquí ya está en lumapilates.mx.</p>
        <div class="acts"><a class="btn light lg" href="https://lumapilates.mx" target="_blank" rel="noopener">Ver mi página${ic('ext', 's')}</a></div>
      </div>
    </div>
  </section>

  <section class="card lift lit rise c4 review" style="--i:2" aria-labelledby="rev-t">
    <div class="sect-h"><p class="eyebrow" id="rev-t">Por revisar</p><span class="badge" data-show="cambios">1</span></div>
    <div data-show="cambios" class="rev">
      ${arch('at', 'width:112px')}
      <div><h3>Andrea quiere cambiar su texto</h3><p class="muted">Lo mandó hace 2 horas. Sale en tu página solo si lo apruebas.</p></div>
      <a class="btn block" href="10-solicitud.html">Revisar</a>
    </div>
    <div data-show="al-dia" class="empty" style="padding:8px 0 4px"><div class="niche" style="width:84px;height:104px">${ic('check')}</div><h3>Nada por revisar</h3><p>Cuando una coach proponga un cambio a su perfil, aparece aquí.</p></div>
  </section>

  <a class="card tap lit rise c4 sec" style="--i:3" href="03-estudio.html">
    <div class="sect-h"><span class="sec-i">${ic('store')}</span><span class="pill acc" data-show="cambios">1 cambio</span></div>
    <h3>Estudio</h3>
    <p class="muted">Lunes a sábado<br>6AM – 11AM · 5PM – 10PM</p>
    <span class="sec-go">Contacto, dirección y horario${ic('ar', 'chev')}</span>
  </a>
  <a class="card tap lit rise c4 sec" style="--i:4" href="04-equipo.html">
    <div class="sect-h"><span class="avs">${ORDER.slice(0, 6).map((k) => av(k, 's')).join('')}<span class="av s ini" style="margin-left:-10px;font-size:13px;box-shadow:0 0 0 2.5px var(--surface)">+2</span></span><span class="pill acc" data-show="cambios">1 cambio</span></div>
    <h3>Equipo</h3>
    <p class="muted">8 personas en tu página<br>3 fundadoras y 5 coaches</p>
    <span class="sec-go">Fotos, textos y orden${ic('ar', 'chev')}</span>
  </a>
  <a class="card tap lit rise c4 sec" style="--i:5" href="06-galeria.html">
    <div class="sect-h"><span class="thumbs"><img src="${img('s-arcos@240')}" alt=""><img src="${img('s-grupo@240')}" alt=""><img src="${img('s-reformers@240')}" alt=""></span><span class="pill acc" data-show="cambios">1 cambio</span></div>
    <h3>Galería</h3>
    <p class="muted">3 fotos del estudio<br>en la portada de tu página</p>
    <span class="sec-go">Cambiar o acomodar fotos${ic('ar', 'chev')}</span>
  </a>

  <section class="card rise c7" style="--i:6;padding-bottom:8px" aria-labelledby="act-t">
    <div class="sect-h"><p class="eyebrow" id="act-t">Lo último</p></div>
    <div class="rows">
      <div data-show="cambios">
      ${act('va', 'Valeria', 'cambió el horario del sábado', 'Hoy, 3:20 p. m. · Sin publicar', '03-estudio.html')}
      ${act('xi', 'Tú', 'ajustaste el texto de Gaby', 'Hoy, 3:05 p. m. · Sin publicar', '05-ficha.html')}
      ${act('an', 'Angelia', 'cambió la foto 2 de la galería', 'Hoy, 2:58 p. m. · Sin publicar', '06-galeria.html')}
      </div>
      ${act('xi', 'Tú', 'publicaste 2 cambios', 'Hoy, 2:47 p. m.', '11-publicar.html#al-dia')}
      ${act('ga', 'Gaby', 'entró al panel por primera vez', 'Ayer, 7:12 p. m.', '08-persona.html')}
    </div>
  </section>
  <section class="card sunk rise c5 quick" style="--i:7" aria-labelledby="q-t">
    <p class="eyebrow" id="q-t">Atajos</p>
    <a class="chip" href="03-estudio.html#editando">${ic('clock', 's')}Cambiar el horario</a>
    <a class="chip" href="04-equipo.html#agregar">${ic('plus', 's')}Agregar al equipo</a>
    <a class="chip" href="07-usuarios.html#agregar">${ic('userplus', 's')}Invitar a alguien al panel</a>
    <p class="muted only-d" style="margin-top:auto">En computadora, <b style="font-weight:500;color:var(--ink)">Ctrl K</b> te lleva a cualquier parte.</p>
  </section>
</div>

<!-- ============ COACH ============ -->
<div class="bento" data-show="coach" hidden>
  <section class="card lift c7 me-card rise" style="--i:1">
    ${webcard('at')}
    <div class="me-t">
      <p class="eyebrow">Así apareces en lumapilates.mx</p>
      <h2>Tu perfil está <em>completo.</em></h2>
      <ul class="ticks"><li>${ic('check', 's')}Foto</li><li>${ic('check', 's')}Certificación</li><li>${ic('check', 's')}Texto de presentación</li></ul>
      <p class="muted">¿Quieres cambiar algo? Propón el cambio y una dueña lo revisa antes de que salga en la página.</p>
      <a class="btn" href="09-mi-perfil.html">${ic('pencil', 's')}Editar mi perfil</a>
    </div>
  </section>
  <section class="card c5 rise" style="--i:2;padding-bottom:8px">
    <div class="sect-h"><p class="eyebrow">Avisos</p><a class="link" href="12-avisos.html">Ver todos</a></div>
    <div class="rows">
      <a class="row" href="12-avisos.html">${av('xi')}<span class="t"><b>Ximena aprobó tu foto nueva</b><span>Ayer, 6:40 p. m.</span></span><span class="pill hi" style="min-height:10px;padding:5px"><span class="sr">Sin leer</span></span></a>
      <a class="row" href="12-avisos.html">${av('va')}<span class="t"><b>Valeria te dio acceso al panel</b><span>Lunes, 10:15 a. m.</span></span></a>
    </div>
    <div class="alert info" style="margin:8px 0 12px">${ic('info')}<p>Los horarios, la galería y los datos del estudio los llevan Ximena, Valeria y Angelia.</p></div>
  </section>
</div>`;
export default {
  file: '02-inicio.html', title: 'Inicio',
  states: [['cambios', 'Dueña con cambios y por revisar'], ['al-dia', 'Dueña al día'], ['coach', 'Coach']],
  cfg: { cambios: { pub: 3 }, 'al-dia': { pub: 0 }, coach: { role: 'coach', pub: 0 } },
  css: WEBCARD_CSS + `
.bento{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
.hero{min-height:440px;display:flex;align-items:flex-end;color:#fffdf8;border-radius:var(--r-xl)}
.hero>img{position:absolute;inset:0;object-position:50% 30%;animation:settle 1.8s var(--e-out) both}
.hero::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(30,22,16,0) 22%,rgba(30,22,16,.5) 55%,rgba(30,22,16,.9) 100%)}
.hero-in{position:relative;z-index:1;padding:24px 20px;width:100%}
.hero-in>div{display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.hero h2{font-size:32px;max-width:16ch}
.hero h2 em{color:rgb(var(--glow))}
.hero p{max-width:44ch;color:rgba(255,253,248,.92)}
.hero .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px;width:100%}
.hero .acts .btn{flex:1 1 auto}
.hero :focus-visible{outline-color:#fffdf8}
.review{display:flex;flex-direction:column;gap:10px}
.rev{display:grid;grid-template-columns:auto 1fr;gap:14px 16px;align-items:center}
.rev .btn{grid-column:1/-1}
.sec{display:flex;flex-direction:column;gap:6px;min-height:0}
.sec .sect-h{margin-bottom:6px}
.sec-i{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--tint)}
.sec-go{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding-top:12px;border-top:1px solid var(--line);font-weight:500;color:var(--accent)}
.sec:hover .chev{transform:translateX(4px)}
.sec .chev{transition:transform var(--t-base) var(--e-out)}
.thumbs{display:flex;gap:6px}.thumbs img{width:44px;height:44px;border-radius:12px;object-fit:cover}
.quick{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.quick .chip{text-decoration:none}
.me-card{display:grid;gap:20px;grid-template-columns:minmax(0,1fr)}
.me-card .webcard{max-width:260px;width:100%}
.me-t{display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.ticks{display:flex;flex-wrap:wrap;gap:8px}
.ticks li{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px 0 10px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:500}
@media(min-width:640px){.me-card{grid-template-columns:240px minmax(0,1fr);align-items:center}}
@media(min-width:1024px){
  .bento{grid-template-columns:repeat(12,minmax(0,1fr));gap:20px}
  .c8{grid-column:span 8}.c7{grid-column:span 7}.c5{grid-column:span 5}.c4{grid-column:span 4}
  .hero{min-height:420px}
  .hero-in{padding:36px 40px}
  .hero h2{font-size:46px}
  .hero .acts .btn{flex:none}
  .rev{grid-template-columns:1fr;justify-items:start;flex:1;align-content:space-between}
  .rev .arch{width:150px!important}
  .card{padding:24px}
  .me-card{grid-template-columns:280px minmax(0,1fr);gap:32px;padding:28px}
  .me-card .webcard{max-width:none}
}
`,
  body: shell({ active: 'inicio', body }),
  js: `
const h=new Date().getHours();$$('.hola').forEach(e=>e.textContent=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches');
`,
};

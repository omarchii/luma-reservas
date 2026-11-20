import { ic, img, av, arch, sheet, counter, msg, seal, webcard, WEBCARD_CSS, ORDER } from '../lib.mjs';
const SW = [['--bg', 'Fondo'], ['--surface', 'Papel'], ['--tint', 'Tinte'], ['--sunk', 'Hundido'], ['--frame', 'Marco'], ['--ink', 'Tinta'], ['--muted', 'Tinta suave'], ['--primary', 'Botón'], ['--accent', 'Acento'], ['--hi', 'Aviso'], ['--ok', 'Bien'], ['--err', 'Error']];
const PAIRS = [['--ink', '--bg', 'Texto sobre fondo'], ['--muted', '--bg', 'Texto suave sobre fondo'], ['--ink', '--surface', 'Texto sobre papel'], ['--muted', '--tint', 'Texto suave sobre tinte'], ['--on-primary', '--primary', 'Botón principal'], ['--on-primary', '--primary-h', 'Botón al pasar el cursor'], ['--accent', '--bg', 'Enlace sobre fondo'], ['--accent-ink', '--accent-soft', 'Pastilla de acento'], ['--em', '--bg', 'Palabra destacada en títulos'], ['--on-hi', '--hi', 'Contador y aviso'], ['--ok', '--ok-soft', 'Pastilla “bien”'], ['--warn', '--warn-soft', 'Aviso ámbar'], ['--err-ink', '--err-soft', 'Aviso de error'], ['--err', '--surface', 'Mensaje de error en campo'], ['--side-ink', '--frame', 'Menú lateral'], ['--side-muted', '--frame', 'Menú lateral, texto suave'], ['--on-dock-on', '--dock-on', 'Barra inferior, activa'], ['--on-dock', '--dock', 'Barra inferior'], ['--field', '--surface', 'Borde de campo (3:1)']];
const pal = (c, name, why) => `<div class="pal" data-color="${c}"><div class="pal-h"><h3 class="display" style="font-size:26px">${name}</h3><p class="muted">${why}</p></div>
  <div class="sws">${SW.map((s) => `<div class="sw"><span style="background:var(${s[0]})"></span><b>${s[1]}</b><code data-hex="${s[0]}"></code></div>`).join('')}</div>
  <table class="ctab"><thead><tr><th>Par</th><th>Muestra</th><th>Contraste</th></tr></thead><tbody>${PAIRS.map((p) => `<tr data-fg="${p[0]}" data-bg="${p[1]}" ${p[2].includes('3:1') ? 'data-min="3"' : ''}><td>${p[2]}</td><td><span class="smp" style="color:var(${p[0]});background:var(${p[1]})">Aa 123</span></td><td class="cr num"></td></tr>`).join('')}</tbody></table></div>`;
const sec = (id, t, d, inner) => `<section class="ks" id="${id}"><header><h2>${t}</h2>${d ? `<p class="muted">${d}</p>` : ''}</header>${inner}</section>`;
const demo = sheet('demo', 'Hoja', `<p class="muted">En computadora entra por la derecha y deja ver la pantalla de atrás. En celular sube desde abajo, se puede arrastrar para cerrar y siempre tiene botón de cerrar.</p><div class="field"><label for="dm">Un campo</label><input class="input" id="dm" value="Lunes a sábado"></div>`, `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" data-close>Guardar</button>`, { eyebrow: 'Ejemplo' });
const dlg = `<div class="dialog" id="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">¿Desactivar la cuenta de Gaby?</h2><p class="muted">Ya no podrá entrar al panel. La puedes volver a activar cuando quieras.</p><div class="acts"><button type="button" class="btn ghost" data-close>No, dejarla activa</button><button type="button" class="btn danger" data-close>Sí, desactivar</button></div></div>`;
const TOC = [['color', 'Color'], ['tipo', 'Tipografía'], ['forma', 'Espacio, radios y sombras'], ['botones', 'Botones'], ['campos', 'Campos'], ['controles', 'Interruptores y pastillas'], ['tarjetas', 'Tarjetas y fotos'], ['avisos', 'Avisos y deshacer'], ['hojas', 'Hojas y confirmación'], ['nav', 'Menú y barras'], ['vacios', 'Vacíos y cargando'], ['mov', 'Movimiento']];
const body = `
<div class="kit">
<aside class="ktoc"><svg class="wm" viewBox="397 237 685 222" role="img" aria-label="LÜMA">{{wordmark}}</svg><p class="eyebrow" style="font-size:13px;margin:6px 0 14px">Kit · Propuesta 3</p><nav>${TOC.map((t) => `<a href="#${t[0]}">${t[1]}</a>`).join('')}</nav><a class="btn soft sm" style="margin-top:16px" href="02-inicio.html">Ver el panel${ic('ar', 's')}</a></aside>
<main class="kmain">
<header class="khero photo">
  <img src="${img('s-grupal@1200')}" alt="Clase de reformer frente a los espejos de arco de LÜMA">
  <div><p class="eyebrow" style="color:#fffdf8">Fundamentos y componentes</p><h1>La luz del estudio, <em>en el panel.</em></h1><p>Papel marfil, fotos reales a todo color, arcos, una sola palabra destacada por título y una luz cálida que se enciende donde hay algo que atender.</p></div>
</header>

${sec('color', 'Color', 'Las dos versiones comparten estructura: solo cambian estas variables. El contraste se calcula aquí mismo, en vivo.', `<div class="pals">${pal('luma', 'LÜMA', 'La paleta de la marca tal cual: marfil, carbón y tierra. El carbón manda y la tierra señala.')}${pal('libre', 'Libre', 'Verde botella, miel y crema: las plantas, el matcha y la luz ámbar de los nichos. El verde manda y la miel señala.')}</div>`)}

${sec('tipo', 'Tipografía', 'Títulos con serif y una sola palabra destacada, como la frase de la pared. Texto en Outfit, nunca menor de 16 px.', `<div class="pals">
  <div class="card" data-color="luma" style="background:var(--bg);color:var(--ink)"><p class="eyebrow rule">Young Serif + Outfit</p><p class="display" style="font-size:44px;margin:10px 0">Tu página está <em>al día.</em></p><h2>Datos del estudio</h2><h3 style="margin-top:10px">Lo que dice su tarjeta</h3><p style="margin-top:8px">Texto de 16 px. Lunes a sábado, 6AM - 11AM · 5PM - 10PM.</p><p class="muted">Texto suave para ayudas y fechas.</p></div>
  <div class="card" data-color="libre" style="background:var(--bg);color:var(--ink)"><p class="eyebrow rule">Fraunces + Outfit</p><p class="display" style="font-size:44px;margin:10px 0">Tu página está <em>al día.</em></p><h2>Datos del estudio</h2><h3 style="margin-top:10px">Lo que dice su tarjeta</h3><p style="margin-top:8px">Texto de 16 px. Lunes a sábado, 6AM - 11AM · 5PM - 10PM.</p><p class="muted">Texto suave para ayudas y fechas.</p></div></div>
  <table class="spec"><tr><th>Título de pantalla</th><td>38 px en celular · 44 px en computadora · interlínea 1.1</td></tr><tr><th>Título de sección</th><td>22 a 26 px</td></tr><tr><th>Título de tarjeta</th><td>Outfit 500 · 18 px</td></tr><tr><th>Texto y ayudas</th><td>Outfit 400 · 16 px (campos a 17 px)</td></tr><tr><th>Etiqueta</th><td>Outfit 500 · 14 px · mayúsculas con espacio de 0.16em</td></tr></table>`)}

${sec('forma', 'Espacio, radios y sombras', 'Múltiplos de 4. Pocas sombras: el papel se separa con un filete fino y solo flota lo que está encima de todo.', `<div class="grid3">
  <div class="card"><h3>Espacio</h3><div class="spc">${[4, 8, 12, 16, 20, 24, 32, 44].map((s) => `<span><i style="width:${s}px"></i>${s}</span>`).join('')}</div></div>
  <div class="card"><h3>Radios</h3><div class="rad"><span style="border-radius:10px">10</span><span style="border-radius:14px">14<small>campo</small></span><span style="border-radius:22px">22<small>tarjeta</small></span><span style="border-radius:28px">28<small>foto</small></span><span style="border-radius:999px 999px 14px 14px">arco</span></div></div>
  <div class="card"><h3>Sombras</h3><div class="shd"><span style="box-shadow:0 0 0 1px var(--line)">Filete</span><span style="box-shadow:var(--shadow),0 0 0 1px var(--line)">Flota</span><span style="box-shadow:var(--shadow-lg)">Encima</span></div></div></div>`)}

${sec('botones', 'Botones', 'Uno principal por pantalla. Altura de 48 px (44 el pequeño, 56 el grande). Pásales el cursor, tócalos o llega con Tab.', `<div class="card stackc">
  <div class="rowc"><button class="btn">Guardar</button><button class="btn ghost">Cancelar</button><button class="btn soft">${ic('crop', 's')}Acomodar</button><button class="btn quiet">Pedirle un ajuste</button><button class="btn danger">Sí, desactivar</button><button class="btn danger-q">Desactivar cuenta</button></div>
  <div class="rowc"><button class="btn lg">${ic('send', 's')}Publicar 3 cambios</button><button class="btn sm">Revisar</button><button class="btn icon" aria-label="Agregar">${ic('plus')}</button><button class="ib" aria-label="Avisos">${ic('bell')}</button><button class="link" type="button">Olvidé mi contraseña</button></div>
  <div class="rowc"><button class="btn" disabled>Deshabilitado</button><button class="btn busy" disabled><span class="spin"></span>Guardando…</button><button class="btn" style="outline:3px solid var(--accent);outline-offset:3px">Con foco</button><button class="btn" style="background:var(--primary-h)">Con cursor</button><button class="btn" style="transform:scale(.97)">Presionado</button></div>
  <div class="rowc onphoto"><button class="btn light">Revisar y publicar${ic('ar')}</button><button class="btn glass">Ver mi página${ic('ext', 's')}</button></div></div>`)}

${sec('campos', 'Campos', 'Etiqueta siempre visible arriba, 52 px de alto. El error dice qué hacer y aparece al salir del campo o al guardar, no mientras se escribe.', `<div class="grid2">
  <div class="card form">
    <div class="field"><label for="k1">Normal</label><input class="input" id="k1" value="+52 998 407 8307"><p class="hint">Es el número del botón de WhatsApp.</p></div>
    <div class="field"><label for="k2">Con foco</label><input class="input" id="k2" value="hola@lumapilates.mx" style="border-color:var(--ink);box-shadow:0 0 0 3px var(--bg),0 0 0 6px var(--accent)"></div>
    <div class="field bad"><label for="k3">Con error</label><input class="input" id="k3" value="lumapilates cancun" aria-invalid="true">${msg('mk3', 'Este enlace no parece de Google Maps. En Maps, toca Compartir y copia el enlace.')}</div>
    <div class="field"><label for="k4">Deshabilitado</label><input class="input" id="k4" value="ximena@lumapilates.mx" disabled></div>
  </div>
  <div class="card form">
    <div class="field" data-autobad><div class="frow"><label for="k5">Con contador (escribe para probar)</label>${counter('ck5', 120)}</div><textarea class="input" id="k5" data-max="120" data-counter="ck5">Combina fortalecimiento y flexibilidad en cada clase.</textarea>${msg('mk5', 'No cabe en la tarjeta. Quítale unas palabras.')}</div>
    <div class="field"><label for="k6">Contraseña</label><div class="pw"><input class="input" id="k6" type="password" value="reformer2026"><button type="button" class="show" aria-pressed="false" aria-controls="k6">${ic('eye')}<span>Mostrar</span></button></div></div>
    <div class="field"><label for="k7">Lista</label><select class="input" id="k7"><option>Instructora</option><option>Co-Fundadora</option></select></div>
    <div class="field changed"><label for="k8">Cambiado y sin publicar</label><input class="input" id="k8" value="Sábado · 7AM - 12PM"></div>
  </div></div>`)}

${sec('controles', 'Interruptores, selectores y pastillas', 'El interruptor es para lo que se aplica al instante; siempre va con un aviso que permite deshacer.', `<div class="grid2">
  <div class="card" style="padding-top:8px;padding-bottom:8px"><div class="toggle-row"><div class="t"><b id="ks1">Editar la galería</b><span>Las 3 fotos del estudio.</span></div><button class="switch" role="switch" aria-checked="true" aria-labelledby="ks1"></button></div><div class="toggle-row"><div class="t"><b id="ks2">Publicar</b><span>Mandar los cambios a la página.</span></div><button class="switch" role="switch" aria-checked="false" aria-labelledby="ks2"></button></div><div class="toggle-row"><div class="t"><b id="ks3">Proponer cambios a su perfil</b><span>Viene con su rol.</span></div><button class="switch" role="switch" aria-checked="true" aria-labelledby="ks3" disabled></button></div></div>
  <div class="card stackc"><div class="seg" role="group" aria-label="Rol"><button aria-pressed="true" data-v="a">Coach</button><button aria-pressed="false" data-v="b">Recepción</button><button aria-pressed="false" data-v="c">Dueña</button></div>
    <div class="rowc"><button class="chip" aria-pressed="true">Texto muy largo</button><button class="chip" aria-pressed="false">Ortografía</button><button class="chip" aria-pressed="false">${ic('plus', 's')}Agregar al equipo</button></div>
    <div class="rowc"><span class="pill ok"><span class="dot"></span>Activa</span><span class="pill warn"><span class="dot"></span>Invitación enviada</span><span class="pill acc">Cambio sin publicar</span><span class="pill hi"><span class="dot"></span>3 cambios sin publicar</span><span class="pill err">No se pudo</span><span class="pill line">${ic('eyeoff', 's')}Oculta</span><span class="pill">Tú</span><span class="badge">2</span></div></div></div>`)}

${sec('tarjetas', 'Tarjetas y fotos', 'Las fotos van a todo color y sin velo, en marcos redondeados o en arco, como los espejos del estudio. La tarjeta “se enciende” bajo el cursor.', `<div class="grid3">
  <a class="card tap lit lift" href="#tarjetas"><div class="sect-h"><span class="avs">${ORDER.slice(0, 5).map((k) => av(k, 's')).join('')}</span><span class="pill acc">1 cambio</span></div><h3>Equipo</h3><p class="muted">Tarjeta que lleva a otra pantalla: sube 3 px y se enciende.</p></a>
  <div class="card" style="display:flex;gap:16px;align-items:center">${arch('mt', 'width:96px')}<div><h3>Arco</h3><p class="muted">Retratos de las coaches.</p></div></div>
  <div style="max-width:220px">${webcard('ga')}</div></div>`)}

${sec('avisos', 'Avisos y deshacer', 'El aviso fijo explica; el emergente confirma y deja deshacer durante 7 segundos (se detiene mientras lo miras o lo enfocas).', `<div class="grid2">
  <div class="stackc"><div class="alert ok">${ic('clock')}<p><b>Tu propuesta está en revisión.</b> Te avisamos en cuanto te respondan.</p></div><div class="alert warn">${ic('tri')}<p><b>Valeria cambió el horario mientras tú lo editabas.</b> Elige cuál se queda.</p></div><div class="alert err">${ic('alert')}<p><b>No se pudo publicar.</b> Tus cambios siguen guardados. Intenta otra vez.</p></div><div class="alert info">${ic('info')}<p>Con 2 fotos, tu página las pone lado a lado.</p></div></div>
  <div class="card stackc"><h3>Emergentes</h3><div class="rowc"><button class="btn soft" id="t1">Guardado</button><button class="btn soft" id="t2">Con Deshacer</button><button class="btn soft" id="t3">Informativo</button></div><p class="muted">En celular salen abajo, sobre la barra. En computadora, abajo a la derecha. Nunca hay más de dos a la vez.</p></div></div>`)}

${sec('hojas', 'Hojas y confirmación', 'La hoja sirve para tareas cortas sin perder de vista la pantalla. El diálogo se reserva para lo que no tiene Deshacer inmediato, como quitarle el acceso a alguien.', `<div class="card rowc"><button class="btn" data-open="demo">Abrir la hoja</button><button class="btn ghost" data-open="dlg">Abrir la confirmación</button></div>`)}

${sec('nav', 'Menú lateral, barra inferior y barra de guardar', 'Computadora: menú fijo a la izquierda sobre el marco y el contenido en una hoja redondeada. Celular: barra flotante con las secciones a la vista; cuando hay cambios sin guardar se convierte en la barra de guardar.', `<div class="grid2">
  <div class="spec-side"><p class="tag">Panel del equipo</p><a class="ni" aria-current="page">${ic('home')}<span>Inicio</span></a><p class="grp">Tu página</p><a class="ni">${ic('store')}<span>Estudio</span></a><a class="ni">${ic('users')}<span>Equipo</span><span class="badge">1</span></a><a class="ni">${ic('image')}<span>Galería</span></a></div>
  <div class="stackc"><div class="spec-dock dock"><a aria-current="page">${ic('home')}<span>Inicio</span></a><a>${ic('store')}<span>Estudio</span></a><a>${ic('users')}<span>Equipo</span><span class="badge">1</span></a><a>${ic('image')}<span>Galería</span></a><a>${ic('menu')}<span>Más</span></a></div>
    <div class="spec-dock savebar"><span class="st"><span class="dot"></span>Cambios sin guardar</span><button class="btn x">Descartar</button><button class="btn go">Guardar</button></div>
    <div><a class="pub" href="#nav"><span class="dot"></span><span><span class="num">3</span> cambios sin publicar</span><span class="go">Publicar</span></a></div></div></div>`)}

${sec('vacios', 'Estados vacíos y cargando', 'El vacío es un nicho encendido: dice por qué no hay nada y qué sigue. Al cargar se dibuja la forma de lo que viene.', `<div class="grid2">
  <div class="card"><div class="empty" style="padding:16px 0"><div class="niche">${ic('bell')}</div><h3>Todo tranquilo por aquí</h3><p>Te avisamos cuando una coach proponga un cambio.</p><button class="btn ghost sm">Volver al inicio</button></div></div>
  <div class="card stackc"><div style="display:flex;gap:14px;align-items:center"><div class="sk" style="width:48px;height:64px;border-radius:99px 99px 8px 8px"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="width:50%"></div><div class="sk" style="width:80%"></div></div></div><div style="display:flex;gap:14px;align-items:center"><div class="sk" style="width:48px;height:64px;border-radius:99px 99px 8px 8px"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="width:40%"></div><div class="sk" style="width:70%"></div></div></div><div class="rowc" style="align-items:center"><span class="spin"></span><span class="muted">Guardando…</span></div></div></div>`)}

${sec('mov', 'Movimiento', 'Tres curvas y cinco duraciones. Lo que entra, se asienta con un resorte suave; lo que sale, se va rápido. Con “reducir movimiento” todo cambia al instante.', `<div class="grid2">
  <div class="card"><div class="card-h"><h3>Curvas</h3><button class="btn soft sm" id="play">${ic('refresh', 's')}Reproducir</button></div>
    <div class="tracks"><div class="track"><span>Resorte · hojas, interruptores, barra · 520 ms</span><i data-e="spring" data-d="520"></i></div><div class="track"><span>Salida suave · entradas, tarjetas · 280 ms</span><i data-e="out" data-d="280"></i></div><div class="track"><span>Salida suave · fotos y portada · 800 ms</span><i data-e="out" data-d="800"></i></div><div class="track"><span>Acelerar · lo que se va · 220 ms</span><i data-e="in" data-d="220"></i></div><div class="track"><span>Presión · botones · 110 ms</span><i data-e="out" data-d="110"></i></div></div></div>
  <div class="card stackc"><h3>Momentos</h3>
    <div class="rowc" style="align-items:center"><span id="sealbox">${seal('go')}</span><button class="btn soft sm" id="reseal">Palomita de “¡Listo!”</button></div>
    <div class="rowc" style="align-items:center"><span class="pub"><span class="dot"></span><span><span class="num">3</span> cambios</span></span><span class="muted">La luz late donde hay algo por publicar.</span></div>
    <div class="rowc"><button class="btn soft sm" id="stag">Entrada escalonada</button><button class="btn soft sm" data-open="demo">Hoja con resorte</button><button class="btn soft sm" id="vtb">Cambio de vista</button></div>
    <div class="stagbox" id="stagbox"><span></span><span></span><span></span><span></span></div></div></div>
  <table class="spec"><tr><th>--t-press 110 ms</th><td>Botones y chips al presionar (escala .97)</td></tr><tr><th>--t-fast 180 ms</th><td>Color, bordes, foco</td></tr><tr><th>--t-base 280 ms</th><td>Tarjetas, avisos en línea, luz bajo el cursor</td></tr><tr><th>--t-sheet 520 ms</th><td>Hojas, diálogos, barra flotante, interruptor (resorte)</td></tr><tr><th>--t-slow 800 ms</th><td>Entrada de pantalla escalonada (70 ms entre piezas), fotos que se asientan</td></tr><tr><th>Cambio de vista</th><td>View Transitions del navegador: fundido de 160/240 ms entre estados y pantallas; el menú y la barra no se mueven</td></tr></table>`)}
</main>
</div>`;
export default {
  file: '00-kit.html', title: 'Kit',
  css: WEBCARD_CSS + `
body{background:var(--bg)}
.kit{display:block}
.ktoc{display:none}
.kmain{padding:16px 20px 80px;display:flex;flex-direction:column;gap:56px;max-width:1180px;margin:0 auto}
.khero{min-height:340px;display:flex;align-items:flex-end;color:#fffdf8}
.khero img{position:absolute;inset:0;object-position:50% 40%}
.khero::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(30,22,16,.05) 20%,rgba(30,22,16,.86))}
.khero>div{position:relative;z-index:1;padding:24px 20px;display:flex;flex-direction:column;gap:10px;max-width:640px}
.khero h1 em{color:rgb(var(--glow))}
.ks{display:flex;flex-direction:column;gap:18px;scroll-margin-top:70px}
.ks>header{display:flex;flex-direction:column;gap:6px;max-width:70ch}
.ks>header h2{font-size:30px}
.pals,.grid2,.grid3{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
.pal{background:var(--bg);color:var(--ink);border-radius:var(--r-l);padding:20px;box-shadow:0 0 0 1px var(--line);display:flex;flex-direction:column;gap:16px;min-width:0}
.sws{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px}
.sw span{display:block;height:56px;border-radius:14px;box-shadow:inset 0 0 0 1px var(--line)}
.sw b{display:block;font-weight:500;margin-top:6px;line-height:1.2}
.sw code,.ctab code{font:400 14px ui-monospace,Menlo,Consolas,monospace;color:var(--muted)}
.ctab{width:100%;border-collapse:collapse;text-align:left}
.ctab th{font:500 14px var(--f-text);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:6px 6px 8px 0}
.ctab td{padding:7px 6px 7px 0;border-top:1px solid var(--line);vertical-align:middle}
.smp{display:inline-block;padding:4px 10px;border-radius:8px;font-weight:500;box-shadow:0 0 0 1px var(--line);white-space:nowrap}
.cr{white-space:nowrap;font-weight:500}.cr small{font-weight:500;margin-left:6px;padding:2px 7px;border-radius:99px;background:var(--ok-soft);color:var(--ok)}.cr small.no{background:var(--err-soft);color:var(--err-ink)}
.spec{width:100%;border-collapse:collapse;text-align:left}
.spec th{font-weight:500;padding:10px 16px 10px 0;white-space:nowrap;vertical-align:top}.spec td{padding:10px 0;color:var(--muted)}.spec tr+tr th,.spec tr+tr td{border-top:1px solid var(--line)}
@media(max-width:700px){.spec th{white-space:normal;width:40%}}
.stackc{display:flex;flex-direction:column;gap:16px}
.rowc{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.onphoto{padding:16px;border-radius:16px;background:linear-gradient(120deg,#6b4a33,#2c2019)}
.spc{display:flex;flex-direction:column;gap:6px;margin-top:10px}.spc span{display:flex;align-items:center;gap:10px;color:var(--muted)}.spc i{height:14px;border-radius:3px;background:var(--accent);display:block}
.rad,.shd{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px}
.rad span{width:76px;height:76px;background:var(--tint);display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:500;line-height:1.1}.rad small{color:var(--muted);font-size:14px;font-weight:400}
.shd span{flex:1;min-width:84px;height:76px;border-radius:16px;background:var(--surface);display:grid;place-items:center;font-weight:500}
.spec-side{background:var(--frame);color:var(--side-ink);border-radius:var(--r-l);padding:20px 14px;display:flex;flex-direction:column;gap:6px}
.spec-side .tag,.spec-side .grp{font:500 13px/1.2 var(--f-text);letter-spacing:.16em;text-transform:uppercase;color:var(--side-muted);margin:8px 12px 6px}
.spec-side .ni{display:flex;align-items:center;gap:12px;min-height:46px;padding:0 12px;border-radius:14px;font-weight:500}
.spec-side .ni[aria-current]{background:var(--side-on);color:var(--side-on-ink)}
.spec-side .badge{margin-left:auto}
.spec-dock{position:relative!important;left:auto!important;right:auto!important;bottom:auto!important;transform:none!important;opacity:1!important;pointer-events:auto!important;display:flex!important;max-width:380px;min-width:0!important;view-transition-name:none}
.tracks{display:flex;flex-direction:column;gap:14px}
.track{position:relative;padding-bottom:26px;border-bottom:1px solid var(--line)}
.track span{color:var(--muted)}
.track i{position:absolute;left:0;bottom:6px;width:16px;height:16px;border-radius:50%;background:var(--primary)}
.stagbox{display:flex;gap:10px}.stagbox span{flex:1;height:56px;border-radius:14px;background:var(--tint)}
@media(min-width:900px){
  .pals,.grid2{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
  .grid3{grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
  .khero{min-height:400px}.khero>div{padding:40px 44px}.khero h1{font-size:52px}
}
@media(min-width:1180px){
  .kit{display:grid;grid-template-columns:240px minmax(0,1fr)}
  .ktoc{display:flex;flex-direction:column;position:sticky;top:var(--mk);height:calc(100dvh - var(--mk));padding:28px 20px;border-right:1px solid var(--line);overflow:auto}
  .ktoc .wm{width:110px;color:var(--ink)}
  .ktoc nav{display:flex;flex-direction:column}
  .ktoc nav a{min-height:40px;display:flex;align-items:center;text-decoration:none;color:var(--muted);padding:0 10px;border-radius:10px;margin-left:-10px}
  .ktoc nav a:hover{background:var(--tint);color:var(--ink)}
  .kmain{padding:28px 44px 100px;margin:0}
}
`,
  body: body + demo + dlg,
  js: `
/* contraste WCAG calculado en vivo desde las variables */
function rgb(el,v){const p=document.createElement('span');p.style.color='var('+v+')';el.appendChild(p);const c=getComputedStyle(p).color;p.remove();const cv=document.createElement('canvas').getContext('2d');cv.fillStyle='#fff';cv.fillRect(0,0,1,1);cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2]]}
const lum=c=>{const a=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
$$('.pal').forEach(p=>{$$('[data-hex]',p).forEach(e=>e.textContent=hex(rgb(p,e.dataset.hex)));
  $$('tr[data-fg]',p).forEach(tr=>{const a=lum(rgb(p,tr.dataset.fg)),b=lum(rgb(p,tr.dataset.bg)),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),min=+(tr.dataset.min||4.5),ok=r>=min;$('.cr',tr).innerHTML=r.toFixed(1)+' : 1 <small class="'+(ok?'':'no')+'">'+(ok?(r>=7?'AAA':min===3?'Pasa 3:1':'AA'):'No pasa')+'</small>';tr.dataset.ratio=r.toFixed(2)})});
$('#t1').addEventListener('click',()=>LU.toast('Guardado. Saldrá en tu página cuando publiques.'));
$('#t2').addEventListener('click',()=>LU.toast('Regresaste la foto 2 a como está en tu página.',{action:'Deshacer',onAction:()=>LU.toast('Listo, la foto nueva sigue ahí.')}));
$('#t3').addEventListener('click',()=>LU.toast('Aquí se abre tu galería o la cámara.',{plain:1}));
const E={spring:getComputedStyle(document.documentElement).getPropertyValue('--e-spring').trim(),out:'cubic-bezier(.22,1,.36,1)',in:'cubic-bezier(.55,0,.8,.3)'};
function play(){$$('.track i').forEach(i=>{const w=i.parentElement.clientWidth-16;i.animate([{transform:'translateX(0)'},{transform:'translateX('+w+'px)'}],{duration:RM?1:+i.dataset.d,easing:E[i.dataset.e],fill:'forwards'})})}
$('#play').addEventListener('click',play);
$('#reseal').addEventListener('click',()=>{const s=$('#sealbox .seal');s.classList.remove('go');void s.offsetWidth;s.classList.add('go')});
$('#stag').addEventListener('click',()=>$$('#stagbox span').forEach((s,i)=>{s.classList.remove('rise');s.style.setProperty('--i',i);void s.offsetWidth;s.classList.add('rise')}));
$('#vtb').addEventListener('click',()=>vt(()=>$$('#stagbox span').forEach(s=>s.style.background=s.style.background?'':'var(--accent-soft)')));
setTimeout(play,600);
`,
};

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire('C:/Users/OMARCHI/Documents/Developer/luma/reservas/package.json');
const sharp = require('sharp');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'repaso', 'propuesta-3');
const IMG = 'C:/Users/OMARCHI/Documents/Developer/luma/web/public/images/';
const cacheDir = path.join(here, '.cache'); fs.mkdirSync(cacheDir, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

const PORT = { xi: 'ximena', va: 'valeria', an: 'angelina', mt: 'mary-tere', ga: 'gaby', ve: 'vero-catzin', vs: 'valeria-de-santiago-ruiz', at: 'andrea-silva-tappan' };
const SCENE = { arcos: 'studio/studio-arcos', reformers: 'studio/studio-reformers', clase1: 'clase/clase-reformer-1', grupal: 'clase/clase-grupal-reformer', cuerdas: 'clase/alumnas-reformer-cuerdas', pelota: 'clase/instructora-ejercicio-pelota', fundadoras: 'estudio/fundadoras-estudio-pilates', grupo: 'estudio/grupo-alumnas-estudio' };
async function dataUri(key) {
  const f = path.join(cacheDir, key.replace(/[^a-z0-9@-]/gi, '_') + '.webp');
  if (!fs.existsSync(f)) {
    let buf;
    const [k, w] = key.split('@');
    if (k.startsWith('a-')) buf = await sharp(IMG + 'instructoras/' + PORT[k.slice(2)] + '-sm.webp').resize(112, 112, { fit: 'cover', position: 'top' }).webp({ quality: 66 }).toBuffer();
    else if (k.startsWith('p-')) buf = await sharp(IMG + 'instructoras/' + PORT[k.slice(2)] + '-sm.webp').resize(+(w || 400)).webp({ quality: 64 }).toBuffer();
    else if (k.startsWith('s-')) buf = await sharp(IMG + SCENE[k.slice(2)] + '.webp').resize(+(w || 1000)).webp({ quality: 60 }).toBuffer();
    else throw new Error('imagen desconocida ' + key);
    fs.writeFileSync(f, buf);
  }
  return 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64');
}
const logoRaw = fs.readFileSync('C:/Users/OMARCHI/Documents/Developer/luma/web/public/logo-luma.svg', 'utf8');
const groups = logoRaw.split('<g fill="#000000" fill-opacity="1">').slice(1).map((g) => '<g fill="currentColor">' + g.replace(/<\/svg>\s*$/, ''));
const WORDMARK = groups.slice(0, 4).join('');
const LOGO = groups.join('');

const css = fs.readFileSync(path.join(here, 'base.css'), 'utf8');
const js = fs.readFileSync(path.join(here, 'base.js'), 'utf8');
const files = fs.readdirSync(path.join(here, 'pages')).filter((f) => f.endsWith('.mjs')).sort();
const onlyArg = process.argv[2];
for (const f of files) {
  if (onlyArg && !f.startsWith(onlyArg)) continue;
  const p = (await import(pathToFileURL(path.join(here, 'pages', f)).href + '?t=' + Date.now())).default;
  const states = p.states || [];
  let html = `<!doctype html>
<html lang="es-MX" data-color="luma">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${p.title} · LÜMA · Propuesta 3</title>
<script>(function(){var c;try{c=new URLSearchParams(location.search).get('color')}catch(e){}if(c!=='luma'&&c!=='libre'){try{c=localStorage.getItem('luma-color')}catch(e){}}if(c!=='luma'&&c!=='libre')c='luma';document.documentElement.dataset.color=c})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..600&family=Outfit:wght@300..600&family=Young+Serif&display=swap" rel="stylesheet">
<style>
${css}
${p.css || ''}
</style>
</head>
<body data-base-role="${p.role || 'duena'}" data-role="${p.role || 'duena'}" data-base-pub="${p.pub ?? 3}" class="${p.bodyClass || ''}">
<div class="mk" role="toolbar" aria-label="Controles de la maqueta"><b>Color:</b><button type="button" data-color-btn="luma" aria-pressed="true">LÜMA</button><button type="button" data-color-btn="libre" aria-pressed="false">Libre</button>${states.length ? '<i></i><b>Estado:</b>' + states.map((s) => `<button type="button" data-state="${s[0]}" aria-pressed="false">${s[1]}</button>`).join('') : ''}</div>
${p.body}
<div class="scrim"></div>
<div id="toasts" aria-live="polite"></div>
<script>
${js}
LU.cfg=${JSON.stringify(p.cfg || {})};
${p.js || ''}
LU.boot();
</script>
</body>
</html>`;
  html = html.replaceAll('{{wordmark}}', WORDMARK).replaceAll('{{logo}}', LOGO);
  const keys = [...new Set([...html.matchAll(/\{\{img:([^}]+)\}\}/g)].map((m) => m[1]))];
  for (const k of keys) html = html.replaceAll(`{{img:${k}}}`, await dataUri(k));
  fs.writeFileSync(path.join(OUT, p.file), html);
  console.log(p.file, (html.length / 1024).toFixed(0) + ' KB', keys.length + ' img');
}

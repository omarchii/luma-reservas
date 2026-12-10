// La pantalla de «Sin conexión». El service worker la guarda al instalarse y la enseña cuando no hay red.
// Va completa en un solo archivo, con sus estilos dentro: sin red no se pueden pedir los de la app.
// Vive aquí aparte para que el service worker ponga un resumen de ella en el nombre de su caché: si la
// pantalla cambia, cambia el service worker y las alumnas con la app instalada reciben la nueva.
import { createHash } from "node:crypto";

/**
 * La letra Young Serif de los títulos, guardada con la página (la copia scripts/fuente-sin-conexion.ts).
 * Si se actualiza el woff2, cámbiale el nombre (por ejemplo con versión) para que el service worker la renueve.
 */
export const OFFLINE_FONT = "/reservas/fuentes/young-serif-400.woff2";

export const OFFLINE_HTML = `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f9f3e8">
<title>Sin conexión · LÜMA Pilates</title>
<style>
  @font-face { font-family: 'Young Serif'; font-style: normal; font-weight: 400; font-display: swap; src: url(${OFFLINE_FONT}) format('woff2'); }
  html, body { height: 100%; margin: 0; }
  *, *::before, *::after { box-sizing: border-box; }
  body { display: flex; flex-direction: column; background: #f9f3e8; color: #2c2c2c; font: 400 18px/1.625 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center; }
  /* La cabecera del dibujo (\`.cab\` y \`.marca\` de la línea): «LÜMA» arriba a la izquierda. */
  /* Bajo 1024 (D-58), la cabecera y lo de en medio van en la columna de 560 al centro, con sus 20 por lado. */
  header { display: flex; align-items: center; width: 100%; max-width: 560px; margin: 0 auto; min-height: 72px; padding: calc(16px + env(safe-area-inset-top)) 20px 16px; }
  .marca { font: 400 24px/32px 'Young Serif', Georgia, "Times New Roman", serif; letter-spacing: -0.025em; }
  /* Lo de en medio (\`.e4-m\`): centrado en lo que queda, 24 px entre piezas. */
  main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; width: 100%; max-width: 560px; margin: 0 auto; padding: 8px 20px 72px; }
  /* El círculo de línea fina con el ícono de sin señal (\`.e-ico\`). */
  .ico { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(44,44,44,.3); }
  .ico svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .tit { display: flex; flex-direction: column; gap: 12px; }
  h1 { margin: 0; font: 400 30px/1.1 'Young Serif', Georgia, "Times New Roman", serif; letter-spacing: -0.01em; text-wrap: balance; }
  p { margin: 0; color: rgba(44,44,44,.75); }
  /* El botón de la línea: pastilla carbón que pasa a tierra. */
  button { display: inline-flex; align-items: center; justify-content: center; min-width: 200px; padding: 13px 32px; border-radius: 999px; background: #2c2c2c; color: #f9f3e8; border: 1px solid transparent; cursor: pointer; font: 500 14px/21px system-ui, -apple-system, "Segoe UI", sans-serif; transition: background-color .3s; }
  button:hover, button:active { background: #9c5449; }
  button:focus-visible { outline: 2px solid #2c2c2c; outline-offset: 3px; }
  @media (min-width: 1024px) {
    header { max-width: none; min-height: 80px; padding: 16px max(40px, calc((100% - 1120px) / 2)); }
    /* \`.ln.pc.e4 .e4-m\` (mas.css:79): 560 px de contenido, más los 20 de cada lado. */
    main { max-width: 600px; padding-top: 24px; }
    h1 { font-size: 40px; }
  }
</style>
</head>
<body>
<header>
  <span class="marca">LÜMA</span>
</header>
<main>
  <span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M2.5 8.8a14.6 14.6 0 0 1 4.3-2.9M10.6 4.6a14.6 14.6 0 0 1 10.9 4.2M5.8 12.4a9.8 9.8 0 0 1 3.4-2.1M14 9.6a9.8 9.8 0 0 1 4.2 2.8M9.2 16a4.6 4.6 0 0 1 5.6 0M12 19.4v.01M3.5 3.5l17 17"/></svg></span>
  <div class="tit">
    <h1>Sin conexión.</h1>
    <p>Tus reservas están a salvo. Revisa tu internet y vuelve a intentar.</p>
  </div>
  <button type="button" onclick="location.reload()">Intentar de nuevo</button>
</main>
</body>
</html>`;

export const OFFLINE_HASH = createHash("sha256").update(OFFLINE_HTML).digest("hex").slice(0, 8);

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
  body { display: grid; place-items: center; padding: 24px; background: #f9f3e8; color: #2c2c2c; font: 400 17px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center; }
  main { max-width: 22rem; }
  h1 { margin: 0 0 12px; font: 400 34px/1.1 'Young Serif', Georgia, "Times New Roman", serif; letter-spacing: -0.01em; }
  p { margin: 0 0 24px; color: rgba(44,44,44,.75); }
  /* El botón de la línea: pastilla carbón que pasa a tierra. */
  button { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 32px; border-radius: 999px; background: #2c2c2c; color: #f9f3e8; border: 0; cursor: pointer; font: 500 14px/21px system-ui, -apple-system, "Segoe UI", sans-serif; transition: background-color .3s; }
  button:hover, button:active { background: #9c5449; }
  button:focus-visible { outline: 2px solid #2c2c2c; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <h1>Sin conexión.</h1>
  <p>Tus reservas están a salvo. Revisa tu internet y vuelve a intentar.</p>
  <button type="button" onclick="location.reload()">Intentar de nuevo</button>
</main>
</body>
</html>`;

export const OFFLINE_HASH = createHash("sha256").update(OFFLINE_HTML).digest("hex").slice(0, 8);

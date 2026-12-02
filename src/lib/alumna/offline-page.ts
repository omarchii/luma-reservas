// La pantalla de «Sin conexión». El service worker la guarda al instalarse y la enseña cuando no hay red.
// Va completa en un solo archivo, con sus estilos dentro: sin red no se pueden pedir los de la app.
// Vive aquí aparte para que el service worker ponga un resumen de ella en el nombre de su caché: si la
// pantalla cambia, cambia el service worker y las alumnas con la app instalada reciben la nueva.
import { createHash } from "node:crypto";

export const OFFLINE_HTML = `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f9f3e8">
<title>Sin conexión · LÜMA Pilates</title>
<style>
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; padding: 24px; background: #f9f3e8; color: #2c2c2c; font: 400 17px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center; }
  main { max-width: 22rem; }
  h1 { margin: 0 0 12px; font: 400 34px/1.1 Georgia, "Times New Roman", serif; letter-spacing: -0.01em; }
  h1 em { font-style: normal; }
  p { margin: 0 0 24px; color: #5b524a; }
  /* El botón de la línea: pastilla carbón que pasa a tierra. */
  a { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 32px; border-radius: 999px; background: #2c2c2c; color: #f9f3e8; font-size: 14px; font-weight: 500; text-decoration: none; transition: background-color .3s; }
  a:hover, a:active { background: #9c5449; }
  a:focus-visible { outline: 2px solid #2c2c2c; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <h1>Sin <em>conexión.</em></h1>
  <p>No pudimos abrir LÜMA. Revisa tu internet e intenta de nuevo.</p>
  <a href="/">Intentar de nuevo</a>
</main>
</body>
</html>`;

export const OFFLINE_HASH = createHash("sha256").update(OFFLINE_HTML).digest("hex").slice(0, 8);

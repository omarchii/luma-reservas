// La pantalla de «Sin conexión» (src/lib/alumna/offline-page.ts). Solo por la dirección de la alumna.
import { OFFLINE_HTML } from "@/lib/alumna/offline-page";

export function GET() {
  return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
}

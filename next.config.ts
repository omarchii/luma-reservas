import type { NextConfig } from "next";
import { origenesDeDesarrollo } from "./src/lib/origenes-dev";
import { securityHeaders } from "./src/lib/security-headers";

// Solo en desarrollo y solo con TUNELES_DEV en el .env local (Q4a, pregunta 11): en producción la llave ni aparece.
const tuneles = origenesDeDesarrollo(process.env);

const nextConfig: NextConfig = {
  // Sin el botón de Next en desarrollo: abajo tapaba la foto del menú o el botón "Más" (los errores siguen saliendo).
  devIndicators: false,
  ...(tuneles ? { allowedDevOrigins: tuneles } : {}),
  serverExternalPackages: ["@electric-sql/pglite", "web-push"],
  async headers() {
    const [csp, ...resto] = securityHeaders();
    return [
      // La CSP de siempre, en todo menos en la compra: ahí la pone src/proxy.ts en cada petición, con los orígenes de la
      // pasarela que se leen en el servidor que corre (spec 3b, §11.4). Next compara esta regla con la ruta sin decodificar
      // y sin distinguir mayúsculas; lo que se le escapa (/COMPRA, /%63ompra) lo toma el proxy (esRutaDeCompra).
      { source: "/((?!compra(?:/|$)|alumna/compra(?:/|$)).*)", headers: [csp] },
      { source: "/:path*", headers: resto },
      {
        source: "/poner-contrasena",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/confirmar-correo",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

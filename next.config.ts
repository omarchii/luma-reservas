import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Sin el botón de Next en desarrollo: abajo tapaba la foto del menú o el botón "Más" (los errores siguen saliendo).
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "web-push"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders() },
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

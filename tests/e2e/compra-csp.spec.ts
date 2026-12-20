import { expect, test } from '@playwright/test';
import { PUERTO } from './alumna-helpers';

/**
 * La compra lleva una sola CSP (spec 3b, §11.4; plan, N4): next.config no la pone en `/compra/…` y el proxy sí; en
 * `/%63ompra/…` las dos aplicarían y gana la del proxy (setHeader reemplaza); `/%2563ompra/…` no es la compra y la pone
 * solo next.config. Desde Node `reservas.localhost` no existe: se pide a 127.0.0.1 con la dirección de la alumna en
 * x-forwarded-host (requestHost, src/lib/alumna/host.ts). Sin seguir redirecciones: se miran los encabezados de esta ruta.
 */
test('la compra lleva una sola CSP, con frame-ancestors none (spec 3b, §11.4)', async ({ request }) => {
  const id = '00000000-0000-4000-8000-000000000000';
  for (const path of [`/compra/${id}`, `/%63ompra/${id}`, `/%2563ompra/${id}`, '/cuenta']) {
    const r = await request.get(`http://127.0.0.1:${PUERTO}${path}`, { headers: { 'x-forwarded-host': `reservas.localhost:${PUERTO}` }, maxRedirects: 0 });
    const csp = r.headersArray().filter((x) => x.name.toLowerCase() === 'content-security-policy');
    expect(csp, path).toHaveLength(1);
    expect(csp[0].value, path).toContain("frame-ancestors 'none'");
  }
});

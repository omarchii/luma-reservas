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

/**
 * `/compra/..%2fcuenta` decodificada es `/compra/../cuenta`: el proxy la toma como compra (esRutaDeCompra) y Next no la
 * lleva a `/cuenta` (%2f no parte la ruta), así que contesta lo mismo que una compra que no existe y nunca la página de la
 * cuenta con la CSP de la compra (revisión de N4). Hoy, sin página de compra en el 3b-1, las dos son el 404.
 */
test('/compra/..%2fcuenta no sirve /cuenta (revisión de N4)', async ({ request }) => {
  const pedir = (path: string) =>
    request.get(`http://127.0.0.1:${PUERTO}${path}`, { headers: { 'x-forwarded-host': `reservas.localhost:${PUERTO}` }, maxRedirects: 0 });
  const [r, sinCompra] = await Promise.all([pedir('/compra/..%2fcuenta'), pedir('/compra/00000000-0000-4000-8000-000000000000')]);
  expect(r.status()).toBe(sinCompra.status());
  expect(await r.text()).not.toContain('Tu cuenta');
});

import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { NUNCA, entrarComo, esComputadora, visit } from './alumna-helpers';

/*
 * Las entradas a la compra (N1, N3, N4 y N5; T8 del plan de las pantallas de la compra). Con la escena de la compra y sus
 * cuentas e2e (las de las fotos no se tocan, R11), una entrada por cuenta:
 * - `compra-e2e-ajeno-<proyecto>` (sin paquete): lo que solo se mira y sin internet; no llega a comprar.
 * - `compra-e2e-continuar-<proyecto>` (la de «Continuar» con clase de compra-elige): aparta su lugar en `claseE2e`, lo ve en
 *   el horario, cambia de reformer y al final compra desde Paquetes.
 * - N3 pide dos cuentas que la escena aún no trae (`e2eSinClases` y `e2eVencido`): mientras no estén, se saltan y lo dicen.
 * Con el cobro apagado (sin la escena), lo de siempre.
 */
const CON_ESCENA = process.env.E2E_ESCENA_COMPRA === '1';
const PAGO = /\/compra\/[0-9a-f-]{36}$/;

const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const proyecto = (info: TestInfo) => (info.project.name === 'alumna-computadora' ? 'computadora' : 'telefono');

/** Entra con código y cierra la hoja de la contraseña si sale (como compra-elige). */
async function entrar(browser: Browser, info: TestInfo, email: string): Promise<Page> {
  const page = await entrarComo(browser, info, email);
  const hoja = page.getByRole('dialog').filter({ hasText: 'contraseña' });
  if (await hoja.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) {
    await hoja.getByRole('button', { name: /Cerrar/ }).first().click();
    await hoja.waitFor({ state: 'hidden' });
  }
  return page;
}

/** Una marca en la ventana: con carga completa (R2) se pierde. */
const marcar = (page: Page) => page.evaluate(() => void ((window as typeof window & { __sinCarga?: boolean }).__sinCarga = true));
const conCarga = async (page: Page) => {
  await page.waitForLoadState('load');
  expect(await page.evaluate(() => (window as typeof window & { __sinCarga?: boolean }).__sinCarga ?? null), 'carga completa').toBeNull();
};
const reformers = (page: Page) => page.getByRole('group', { name: 'Elige tu reformer' }).filter({ visible: true });

test.describe('Con «Cobrar en línea» encendido', () => {
  test.skip(!CON_ESCENA, 'Solo con la escena de la compra.');

  test('sin paquete: «Elegir paquete» con su clase y su lugar, la tarjeta del horario y Paquetes sin internet', async ({ browser }, info) => {
    const clase = escena().clases.claseE2eReservar;
    const page = await entrar(browser, info, `compra-e2e-ajeno-${proyecto(info)}@prueba.mx`);

    // N1: el reformer que marcó va con ella a Elige tu paquete.
    await visit(page, `/clase/${clase.id}`);
    await reformers(page).getByRole('button', { name: /, libre$/ }).first().click();
    const elegir = page.getByRole('link', { name: 'Elegir paquete' }).filter({ visible: true });
    await expect(elegir).toHaveAttribute('href', new RegExp(`^/comprar\\?clase=${clase.id}&lugar=[0-9a-f-]{36}$`));
    await marcar(page);
    await elegir.click();
    await page.waitForURL(/\/comprar\?clase=/);
    await conCarga(page);
    await expect(page.getByRole('region', { name: 'Tu clase' }).filter({ visible: true })).toHaveCount(1);

    // N4: la tarjeta de la columna derecha, solo en computadora.
    await visit(page, '/');
    const tarjeta = page.getByRole('link', { name: /^Comprar paquete/ }).filter({ visible: true });
    await expect(tarjeta).toHaveCount(esComputadora(page) ? 1 : 0);
    if (esComputadora(page)) await expect(tarjeta).toContainText(/Desde \$[\d,]+/);

    // N4: Paquetes. La clase muestra se paga en el estudio; sin internet, la frase y se puede tocar otra vez.
    await visit(page, '/paquetes');
    if (esComputadora(page)) await page.getByRole('radio', { name: 'Clase muestra' }).click();
    await expect(page.getByText('Se paga en el estudio').filter({ visible: true })).toHaveCount(1);
    if (esComputadora(page)) await page.getByRole('radio', { name: /^8 clases/ }).click();
    const comprar = page.getByRole('button', { name: esComputadora(page) ? 'Comprar' : /^8 clases/, exact: esComputadora(page) }).filter({ visible: true });
    await page.route('**/paquetes**', async (route) => {
      const r = route.request();
      if (r.method() === 'POST' && r.headers()['next-action']) await route.abort('internetdisconnected');
      else await route.continue();
    });
    await comprar.click();
    await expect(page.getByText('Parece que no hay internet.').filter({ visible: true })).toBeVisible();
    await expect(comprar).toBeEnabled();
    await expect(comprar).not.toHaveAttribute('aria-busy', 'true');
    await expect(page).toHaveURL(/\/paquetes$/);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  });

  test('con su lugar apartado: el aviso y su clase, cambia de reformer, y compra otro desde Paquetes', async ({ browser }, info) => {
    const clase = escena().clases.claseE2e;
    test.skip(!clase, 'La escena no encontró la clase de las e2e (ver `sinSembrar`).');
    const page = await entrar(browser, info, `compra-e2e-continuar-${proyecto(info)}@prueba.mx`);
    // Aparta (o vuelve a apartar) su lugar, a cualquier hora que corra.
    await visit(page, `/comprar?clase=${clase!.id}`);
    const v = page.locator(`[data-vista="${esComputadora(page) ? 'pc' : 'cel'}"]`);
    await v.getByRole('radio', { name: /12 clases/ }).click();
    await v.locator('[data-continuar]').click();
    await page.waitForURL(PAGO);

    // N5: el aviso que flota, con el reloj del servidor; la tarjeta «Comprar paquete» no sale.
    await visit(page, '/');
    await expect(page.getByRole('link', { name: 'Pagar: seguir con tu compra' }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Comprar paquete/ }).filter({ visible: true })).toHaveCount(0);

    // Elegir lugar de esa clase: cambia de reformer y sigue con su compra.
    await visit(page, `/clase/${clase!.id}`);
    await expect(page.getByRole('heading', { name: /^Tu lugar está apartado/ }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seguir con mi compra' }).filter({ visible: true })).toBeVisible();
    const otro = reformers(page).getByRole('button', { name: /, libre$/ }).first();
    const n = (await otro.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
    await otro.click();
    await page.getByRole('button', { name: `Seguir con el lugar ${n}` }).filter({ visible: true }).click();
    await page.waitForURL(PAGO);
    await expect(page.getByRole('timer', { name: /^Tu lugar está apartado\./ }).filter({ visible: true })).toHaveCount(1);
    await visit(page, `/clase/${clase!.id}`);
    await expect(page.getByText(`reformer ${n}`, { exact: true }).filter({ visible: true }).first()).toBeVisible();

    // N4: comprar desde Paquetes llega a Pago con carga completa.
    await visit(page, '/paquetes');
    await marcar(page);
    if (esComputadora(page)) {
      await page.getByRole('radio', { name: /^8 clases/ }).click();
      await page.getByRole('button', { name: 'Comprar', exact: true }).click();
    } else await page.getByRole('button', { name: /^8 clases/ }).click();
    await page.waitForURL(PAGO);
    await conCarga(page);
    await page.close();
  });

  for (const [clave, titulo] of [
    ['e2eSinClases', /Uy, se acabaron tus clases\.|¿Vamos por otra ronda\?/],
    ['e2eVencido', /Tu paquete venció\./],
  ] as const)
    test(`N3, ${clave}: «Comprar otro igual» lleva a Pago con su lugar`, async ({ browser }, info) => {
      const e = escena();
      const cuenta = e.cuentas[`${clave}-${proyecto(info)}`];
      test.skip(!cuenta, `La escena aún no trae la cuenta ${clave} (paquete de 8 clases ${clave === 'e2eVencido' ? 'vencido con clases sin usar' : 'terminado'}).`);
      const page = await entrar(browser, info, cuenta.email);
      await visit(page, `/clase/${e.clases.claseE2eReservar.id}`);
      const hoja = page.getByRole('dialog');
      await expect(hoja.getByRole('heading')).toHaveText(titulo);
      await expect(hoja.getByRole('link', { name: 'Ver paquetes' })).toHaveAttribute('href', `/comprar?clase=${e.clases.claseE2eReservar.id}`);
      await hoja.getByRole('button', { name: 'Comprar otro igual · $1,450' }).click();
      await page.waitForURL(PAGO);
      await expect(page.getByRole('timer', { name: /^Tu lugar está apartado\./ }).filter({ visible: true })).toHaveCount(1);
      await page.close();
    });
});

test.describe('Con «Cobrar en línea» apagado', () => {
  test.skip(CON_ESCENA, 'La escena de la compra enciende el cobro: esta va en la corrida normal.');
  test.use({ storageState: NUNCA });

  test('Paquetes y el horario, como antes de la compra: nada se compra', async ({ page }) => {
    await visit(page, '/paquetes');
    await expect(page.getByRole('main').getByRole('button', { name: /clases|Comprar/ }).filter({ visible: true })).toHaveCount(0);
    await expect(page.getByText('Se paga en el estudio')).toHaveCount(0);
    await visit(page, '/');
    await expect(page.getByRole('link', { name: /^Comprar paquete/ })).toHaveCount(0);
    await expect(page.locator('a[href^="/comprar"]')).toHaveCount(0);
  });
});

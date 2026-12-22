import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/*
 * Arreglos de U4, duda 6 (parte u del dibujo de la compra, U3): con «Cobrar en línea» apagado (la corrida normal), quien tocó
 * un precio en el sitio web llega a Paquetes con ese paquete señalado, a la vista y con «Pedirlo por WhatsApp». Solo miran.
 */
test.use({ storageState: ALUMNA });

const AIRE = 24;
const senalada = (page: Page) => page.getByRole('main').locator('li[aria-current="true"]');
const mensaje = (paquete: string) => `Hola, soy Sofía Martínez. Quiero comprar el paquete ${paquete}.`;
const chatDe = async (page: Page, paquete: string) => new URL((await page.getByRole('link', { name: `Pedir ${paquete} por WhatsApp` }).filter({ visible: true }).getAttribute('href'))!);

/** Espera a que la página deje de moverse (el desplazamiento suave) y dice dónde quedó. */
async function quietaEn(page: Page) {
  let antes = -1;
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => window.scrollY);
        const igual = y === antes;
        antes = y;
        return igual;
      },
      { intervals: [500] },
    )
    .toBe(true);
  return antes;
}

/** La tarjeta, entera, entre la orilla de arriba y el lugar de la barra de abajo (aunque se haya escondido al bajar). */
async function aLaVista(page: Page, donde: string) {
  await quietaEn(page);
  const c = (await senalada(page).boundingBox())!;
  const barra = await page.locator('[data-alumna-dock]').evaluate((e) => {
    const s = getComputedStyle(e);
    return window.innerHeight - parseFloat(s.bottom) - (e as HTMLElement).offsetHeight;
  });
  expect(c.y, `${donde}: arriba`).toBeGreaterThanOrEqual(AIRE - 1);
  expect(c.y + c.height, `${donde}: abajo`).toBeLessThanOrEqual(barra - AIRE + 1);
}

test('la liga del sitio web llega con su paquete señalado y a la vista', async ({ page }) => {
  test.skip(esComputadora(page), 'En computadora es la ficha');
  for (const [width, height] of [
    [390, 844],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    for (const [clave, nombre] of [
      ['12', '12 clases'],
      ['16', '16 clases'],
    ]) {
      await visit(page, `/comprar?paquete=${clave}`);
      await expect(page).toHaveURL(new RegExp(`/paquetes\\?paquete=${clave}$`));
      await expect(senalada(page)).toHaveCount(1);
      await expect(senalada(page)).toContainText(nombre);
      await aLaVista(page, `${nombre} a ${width} × ${height}`);
      const chat = await chatDe(page, nombre);
      expect(chat.origin).toBe('https://wa.me');
      expect(chat.searchParams.get('text')).toBe(mensaje(nombre));
      const liga = (await senalada(page).getByRole('link').boundingBox())!;
      expect(Math.round(liga.height)).toBe(44);
    }
  }
  await revisarAccesibilidad(page);
});

test('con «reducir movimiento» llega de golpe y con el contorno puesto', async ({ page }) => {
  test.skip(esComputadora(page), 'En computadora no se mueve');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 740 });
  await visit(page, '/paquetes?paquete=16');
  await aLaVista(page, '16 clases');
  await expect(senalada(page)).toHaveCSS('border-top-color', 'rgb(44, 44, 44)');
  await expect(senalada(page)).toHaveCSS('transition-property', 'none');
});

test('una clave que no existe: Paquetes abre como siempre, arriba y sin señalar', async ({ page }) => {
  await visit(page, '/comprar?paquete=no-existe');
  await expect(page).toHaveURL(/\/paquetes\?paquete=no-existe$/);
  expect(await quietaEn(page)).toBe(0);
  await expect(senalada(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /por WhatsApp$/ })).toHaveCount(0);
  if (esComputadora(page)) await expect(page.getByRole('radio', { name: /, recomendado$/ })).toBeChecked();
});

test('en computadora, su ficha abre marcada y el botón nombra la que esté marcada', async ({ page }) => {
  test.skip(!esComputadora(page), 'En celular es la tarjeta');
  await visit(page, '/comprar?paquete=16');
  await expect(page.getByRole('radio', { name: '16 clases' })).toBeChecked();
  expect((await chatDe(page, '16 clases')).searchParams.get('text')).toBe(mensaje('16 clases'));
  const boton = (await page.getByRole('link', { name: 'Pedir 16 clases por WhatsApp' }).filter({ visible: true }).boundingBox())!;
  expect([Math.round(boton.width), Math.round(boton.height)]).toEqual([200, 45]);
  await page.getByRole('radio', { name: '8 clases', exact: true }).click();
  expect((await chatDe(page, '8 clases')).searchParams.get('text')).toBe(mensaje('8 clases'));
  await revisarAccesibilidad(page);
});

import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, pedirCodigo, visit } from './alumna-helpers';

/**
 * D-58 (2026-12-08): bajo 1024 la app sigue siendo la del celular, pero su contenido no pasa de 560 px y va al centro.
 * La barra de abajo sigue de orilla a orilla con sus botones en 544 al centro; las hojas suben de abajo con tope de 560.
 * Desde 600 la tira de días enseña 7 y las casillas del código van en un bloque de 376. A 390 nada cambia.
 * Corre solo con el celular (Pixel 7): los anchos los pone cada prueba.
 */
const caja = async (l: Locator) => (await l.boundingBox())!;

async function ancho(page: Page, w: number) {
  await page.setViewportSize({ width: w, height: 1024 });
}

test.describe('Tableta (D-58)', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Los anchos de tableta se prueban con el celular');
  });

  test.describe('con cuenta', () => {
    test.use({ storageState: ALUMNA });

    test('a 768 la columna mide 560 al centro y la barra lleva sus botones en 544; a 390 nada cambia', async ({ page }) => {
      await ancho(page, 768);
      await visit(page, '/');
      const columna = await caja(page.locator('[data-alumna]'));
      expect(columna.width).toBe(560);
      expect(columna.x).toBe(104);
      const barra = page.getByRole('navigation', { name: 'Secciones' });
      expect((await caja(barra)).width).toBe(768);
      const botones = barra.getByRole('link');
      const primero = await caja(botones.first());
      const ultimo = await caja(botones.last());
      // La rejilla de 544 al centro: de 112 a 656.
      expect(primero.x).toBe(112);
      expect(ultimo.x + ultimo.width).toBe(656);
      // La tira de días enseña 7, (520 − 48) / 7; con más de 7 días, 7 y medio: (520 − 56) / 7.5.
      const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
      const masDeSiete = (await dias.count()) > 7;
      expect((await caja(dias.first())).width).toBeCloseTo(masDeSiete ? 464 / 7.5 : 472 / 7, 0);

      await ancho(page, 390);
      await expect.poll(async () => (await caja(page.locator('[data-alumna]'))).width).toBe(390);
      expect((await caja(botones.first())).x).toBe(8);
      // A 390 la tira sigue con 6: (350 − 40) / 6.
      expect((await caja(dias.first())).width).toBeCloseTo(310 / 6, 0);

      // En computadora la columna no lleva el tope de 560.
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect.poll(async () => (await caja(page.locator('[data-alumna]'))).width).toBe(1280);
      await expect(page.locator('[data-alumna]')).toHaveCSS('max-width', 'none');
    });

    // Reserva hecha a 768 (72 de arriba y foto de 190) se prueba en reservar.alumna.ts: la reserva de Sofía que ya existe
    // no tiene liga en el horario, y reservar otra aquí cambiaría lo que cuentan las demás pruebas de Sofía.
  });

  test('a 768 la hoja de Entrar sube de abajo con tope de 560 al centro y el código va en 376; a 390 de orilla a orilla', async ({ page }) => {
    await ancho(page, 768);
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await expect(hoja).toBeVisible();
    await expect.poll(async () => (await caja(hoja)).y + (await caja(hoja)).height).toBeCloseTo(1024, 0);
    const h = await caja(hoja);
    expect(h.width).toBe(560);
    expect(h.x).toBe(104);

    await pedirCodigo(page, 'tableta@prueba.mx');
    const casillas = await caja(page.getByLabel('Tu código de 6 números').locator('xpath=..'));
    expect(casillas.width).toBe(376);
    expect(casillas.x).toBe(196);
    const cambiar = await caja(hoja.getByRole('button', { name: 'Cambiar correo' }));
    // «Cambiar correo» cierra el renglón del bloque de 376, no el de la hoja.
    expect(cambiar.x + cambiar.width).toBeCloseTo(572, 0);

    await ancho(page, 390);
    await expect.poll(async () => (await caja(hoja)).width).toBe(390);
    expect((await caja(page.getByLabel('Tu código de 6 números').locator('xpath=..'))).width).toBe(342);
  });

  test('«Sin conexión» (página suelta) va en la misma columna de 560; a 390 y en computadora queda igual', async ({ page }) => {
    const marca = page.getByText('LÜMA', { exact: true });
    const medio = page.getByRole('main');
    await ancho(page, 768);
    await page.goto('/sin-conexion');
    // Como en el resto de la app: la columna de 104 a 664 y «LÜMA» a 20 de su orilla.
    await expect.poll(async () => (await caja(marca)).x).toBe(124);
    expect(await caja(medio)).toMatchObject({ x: 104, width: 560 });
    await ancho(page, 1023);
    await expect.poll(async () => (await caja(marca)).x).toBe(251.5);

    // En 1024 exacto ya es la de computadora: 40 de orilla y lo de en medio en 600.
    await ancho(page, 1024);
    await expect.poll(async () => (await caja(marca)).x).toBe(40);
    expect((await caja(medio)).width).toBe(600);

    await ancho(page, 390);
    await expect.poll(async () => (await caja(marca)).x).toBe(20);
    expect(await caja(medio)).toMatchObject({ x: 0, width: 390 });

    // En computadora la cabecera sigue en el contenido de 1120 y lo de en medio en 560 más sus 20 por lado.
    await ancho(page, 1280);
    await expect.poll(async () => (await caja(marca)).x).toBe(80);
    expect((await caja(medio)).width).toBe(600);
  });
});

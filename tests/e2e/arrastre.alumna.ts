import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, auth2d, correoDe, pedirCodigo, visit } from './alumna-helpers';

/**
 * Baja la manija de la hoja `dy` px con el ratón (en 5 pasos) y la suelta. Antes de soltar, la hoja va pegada al dedo:
 * sin transición y movida esos mismos píxeles.
 */
async function arrastrar(page: Page, hoja: Locator, dy: number) {
  // La hoja todavía entra (520 ms desde abajo): se toma la manija cuando ya llegó a su lugar.
  await expect(hoja).toHaveCSS('translate', 'none');
  const manija = hoja.locator('div[aria-hidden].cursor-grab').first();
  const caja = (await manija.boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 5 });
  await expect(hoja).toHaveAttribute('data-dragging', '');
  await expect(hoja).toHaveCSS('translate', `0px ${dy}px`);
  await page.mouse.up();
}

// El arrastre de la hoja de la alumna (src/components/alumna/sheet.tsx). La manija solo sale en el celular.
// La hoja sin `onClose` (no se arrastra) no tiene una pantalla fácil de abrir: se revisa a mano (el final de «Se liberó tu lugar»).
test.describe('Arrastrar la hoja de la alumna, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('«Tu celular» en Mis datos: bajarla poco la regresa; bajarla más de 120 px la cierra', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Solo teléfono: en la computadora no hay manija');
    await visit(page, '/cuenta/datos');
    const abrir = () => page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });

    await abrir();
    await expect(hoja).toBeVisible();
    await arrastrar(page, hoja, 60);
    await expect(hoja).toBeVisible();
    await expect(hoja).not.toHaveAttribute('data-dragging');
    await expect(hoja).toHaveCSS('translate', 'none');

    await arrastrar(page, hoja, 200);
    await expect(hoja).toBeHidden();

    // Se vuelve a abrir en su lugar, sin lo que quedó del arrastre.
    await abrir();
    await expect(hoja).toBeVisible();
    await expect(hoja).toHaveCSS('translate', 'none');
  });
});

// Bajarla no siempre la cierra: la hoja sigue abierta en otro paso o mientras guarda. Entonces regresa a su lugar; antes
// se quedaba fuera de la pantalla, con solo el velo (`onClose` que contesta `false`, src/components/alumna/sheet.tsx).
test.describe('Arrastrar una hoja que sigue abierta', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Solo teléfono: en la computadora no hay manija');
  });

  /** En su lugar: pegada abajo y a la vista. */
  async function enSuLugar(page: Page, hoja: Locator) {
    await expect(hoja).toHaveCSS('translate', 'none');
    const caja = (await hoja.boundingBox())!;
    expect(caja.y + caja.height).toBeCloseTo(page.viewportSize()!.height, 0);
  }

  test('en «Escribe tu código», bajarla regresa al correo con la hoja a la vista', async ({ page }) => {
    await visit(page, '/entrar');
    const correo = correoDe(page, 'arrastre-codigo');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    await arrastrar(page, hoja, 200);
    await expect(hoja.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    await expect(hoja.getByLabel('Tu correo')).toHaveValue(correo);
    await enSuLugar(page, hoja);
  });

  test.describe('con Camila', () => {
    test.use({ storageState: auth2d('cambia-cel') });

    test('mientras cambia de clase no se cierra, y bajarla la regresa a su lugar', async ({ page }) => {
      await visit(page, '/mis-clases');
      const clase = page.getByRole('main').locator('a[href^="/mis-clases?clase="]').filter({ visible: true }).last();
      const reserva = new URL((await clase.getAttribute('href'))!, 'http://x').searchParams.get('clase')!;
      const { cambia } = JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')) as { cambia: { cel: { ganar: string } } };
      const paso2 = `/mis-clases/cambiar/${reserva}/${cambia.cel.ganar}`;
      await visit(page, paso2);
      // Lo que manda el botón se queda esperando y al final no sale: no cambia nada.
      let soltar = () => {};
      const espera = new Promise<void>((r) => (soltar = r));
      await page.route('**/mis-clases/cambiar/**', async (route) => {
        const r = route.request();
        if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
        await espera;
        await route.abort();
      });
      const hoja = page.getByRole('dialog');
      await hoja.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ }).click();
      await expect(hoja.getByRole('button', { name: 'Cambiando…' })).toBeVisible();
      await arrastrar(page, hoja, 200);
      await enSuLugar(page, hoja);
      soltar();
      await expect(hoja.getByRole('alert')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${paso2}$`));

      // Ya sin guardar, bajarla sí la cierra: regresa al horario.
      await arrastrar(page, hoja, 200);
      await expect(page).toHaveURL(new RegExp(`/mis-clases/cambiar/${reserva}$`));
      await expect(hoja).toBeHidden();
    });
  });
});

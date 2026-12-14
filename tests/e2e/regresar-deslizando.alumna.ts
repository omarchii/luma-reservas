import { expect, test, type Page } from '@playwright/test';
import { deslizarParaRegresar } from './helpers';
import { ALUMNA, visit } from './alumna-helpers';

// Regresar deslizando en la app de la alumna (DESIGN_RULES §6; decisión del usuario del 2026-12-14): en celular, deslizar
// de la orilla izquierda a la derecha hace lo mismo que la ✕ o la flecha de la pantalla (la ✕ regresa de donde venía y,
// sin pantalla anterior, a la madre: J1 y D-56). En las de la barra de abajo no hace nada, ni con una hoja abierta. La
// misma pieza del panel (`useRegresarDeslizando`).
test.use({ storageState: ALUMNA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'alumna-telefono', 'El gesto es del celular.'));

/** Cambia de pantalla dentro de la app, como una liga (así la ✕ y el gesto tienen de dónde venir). */
async function ir(page: Page, ruta: string) {
  await page.evaluate((r) => (window as unknown as { next: { router: { push: (r: string) => void } } }).next.router.push(r), ruta);
  await expect(page).toHaveURL(new RegExp(`${ruta.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`));
  await lista(page);
}
/** La pantalla ya puesta: sin esqueleto y con su título. */
async function lista(page: Page) {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
}
/** Desliza y comprueba que, un rato después, sigue donde se espera (que no regrese de más). */
async function deslizarA(page: Page, url: RegExp) {
  await deslizarParaRegresar(page);
  await expect(page).toHaveURL(url);
  await lista(page);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(url);
}

test('desde una hija regresa de donde venía; sin pantalla anterior, a la madre; en la barra de abajo, nada', async ({ page }) => {
  // Reservar → Escríbenos: el gesto regresa a Reservar (la ✕ diría «Regresar a Reservar»), no a Cuenta.
  await visit(page, '/');
  await expect(page.getByRole('group', { name: 'Días' })).toHaveAttribute('data-desliza', '');
  await ir(page, '/cuenta/escribenos');
  await deslizarA(page, /\/$/);
  // Reservar es de la barra de abajo: nada.
  await deslizarA(page, /\/$/);

  // Cuenta → Escríbenos → Tu salud: uno a uno, como la ✕.
  await ir(page, '/cuenta');
  await ir(page, '/cuenta/escribenos');
  await ir(page, '/cuenta/salud');
  await deslizarA(page, /\/cuenta\/escribenos$/);
  await deslizarA(page, /\/cuenta$/);
  await deslizarA(page, /\/cuenta$/);

  // Por la dirección (como desde un correo): sin pantalla anterior, a la madre, y la madre no regresa a la hija.
  await visit(page, '/mis-clases/camino/lista');
  await deslizarA(page, /\/mis-clases\/camino$/);
  await deslizarA(page, /\/mis-clases$/);
  await deslizarA(page, /\/mis-clases$/);
});

test('la flecha de Paquetes desde Mis clases: el gesto va a Mis clases; Paquetes de la barra, nada', async ({ page }) => {
  await visit(page, '/paquetes?de=mis-clases');
  await expect(page.getByRole('link', { name: 'Regresar a Mis clases' })).toBeVisible();
  await deslizarA(page, /\/mis-clases$/);
  await visit(page, '/paquetes');
  await deslizarA(page, /\/paquetes$/);
});

test('con una hoja abierta no regresa; cerrada, sí', async ({ page }) => {
  await visit(page, '/cuenta');
  await ir(page, '/cuenta/datos');
  await page.getByRole('button', { name: /^Cambiar nombre/ }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  await deslizarParaRegresar(page);
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/cuenta\/datos$/);
  await expect(hoja).toBeVisible();
  // Control: sin la hoja, el mismo gesto sí regresa (así la prueba no pasa en vacío).
  await page.keyboard.press('Escape');
  await expect(hoja).toHaveCount(0);
  await deslizarA(page, /\/cuenta$/);
});

test('si el navegador ya regresó con su propio gesto (Safari), no regresa otra vez', async ({ page }) => {
  await visit(page, '/cuenta');
  await ir(page, '/cuenta/escribenos');
  await ir(page, '/cuenta/salud');
  // Como Safari: el dedo sale de la orilla y el navegador regresa solo (atrás del historial) al soltar.
  await page.evaluate(async () => {
    const blanco = document.elementFromPoint(6, 300) ?? document.body;
    const toque = (x: number) => new Touch({ identifier: 1, target: blanco, clientX: x, clientY: 300 });
    const evento = (tipo: string, init: TouchEventInit) => blanco.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, ...init }));
    const inicio = toque(6);
    evento('touchstart', { touches: [inicio], targetTouches: [inicio], changedTouches: [inicio] });
    const fin = toque(140);
    evento('touchmove', { touches: [fin], targetTouches: [fin], changedTouches: [fin] });
    evento('touchend', { touches: [], targetTouches: [], changedTouches: [fin] });
    history.back();
    await new Promise((r) => setTimeout(r, 400));
  });
  await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
  await lista(page);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
});

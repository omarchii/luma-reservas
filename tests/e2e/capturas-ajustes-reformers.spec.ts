import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/reformers';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Con una hoja abierta (`preparar`), solo lo que se ve: en la página entera, el velo y la hoja salen corridos. */
async function fotoCon(page: Page, info: TestInfo, nombre: string, preparar?: () => Promise<void>) {
  const opciones = { fullPage: !preparar };
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, RUTA);
    await preparar?.();
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, opciones);
    // El caso más apretado de computadora: 1024 con el menú abierto y la letra «Más grande» (text-size.ts, data-letra).
    if (ancho !== 1024) continue;
    await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, opciones);
  }
}

/**
 * El «Listo» como se ve: la página desde arriba (al tocar un renglón de abajo se recorre, y en la foto de la página entera
 * lo que va fijo, como el aviso, salía esos mismos píxeles más abajo, encima del título), y un solo aviso.
 */
async function fotoDelListo(page: Page, ancho: number, nombre: string) {
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
}

test.use({ storageState: DUENA });

test('los reformers y sus hojas', async ({ page }, info) => {
  await fotoCon(page, info, 'reformers');
  await fotoCon(page, info, 'reformers-nombre', async () => {
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 4' }).click();
  });
  await fotoCon(page, info, 'reformers-quitar', async () => {
    await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
  });
  await fotoCon(page, info, 'reformers-nuevo', async () => {
    await page.getByRole('button', { name: 'Agregar un reformer' }).click();
  });
  // Guardando: solo «Guardando…», sin el segundo botón (decisión del usuario, 2026-12-11). La acción espera y al final se
  // corta sin llegar al servidor: no se cambia ni se agrega nada.
  let soltar = () => {};
  const espera = new Promise<void>((ok) => (soltar = ok));
  await page.route(`**${RUTA}`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await espera;
    // La de un ancho anterior ya se fue con la página: no hay nada que cortar.
    await route.abort().catch(() => undefined);
  });
  await fotoCon(page, info, 'reformers-nombre-guardando', async () => {
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 4' }).click();
    await page.getByRole('dialog').getByLabel('Así se le dice a la alumna').fill('cerca del ventanal grande');
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Guardando…' })).toBeVisible();
  });
  await fotoCon(page, info, 'reformers-nuevo-guardando', async () => {
    await page.getByRole('button', { name: 'Agregar un reformer' }).click();
    await page.getByRole('dialog').getByLabel('Dónde está (así se le dice a la alumna)').fill('junto al espejo');
    await page.getByRole('dialog').getByRole('button', { name: /^Agregar el reformer \d+$/ }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Guardando…' })).toBeVisible();
  });
  soltar();
  await page.unrouteAll({ behavior: 'wait' });
  await fotoCon(page, info, 'reformers-error', async () => {
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 4' }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Así se le dice a la alumna').fill('cerca del ventanal grande');
    await page.context().setOffline(true);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByRole('alert')).toBeVisible();
    await page.context().setOffline(false);
  });
});

test('sacar, volver a poner y agregar', async ({ page }, info) => {
  const ancho = info.project.name === 'telefono' ? 390 : info.project.name === 'computadora' ? 1280 : 0;
  test.skip(!ancho, 'Solo teléfono y computadora');
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await visit(page, RUTA);
  // Agregar un reformer no se deshace desde la app y la base se comparte entre proyectos (computadora y teléfono): los
  // números salen de lo que hay al empezar, no de un 5 fijo.
  const salon = await page.getByRole('img', { name: /^El salón: \d+ en uso/ }).getAttribute('aria-label');
  const enUso = Number(/^El salón: (\d+) en uso/.exec(salon ?? '')?.[1]);
  expect(enUso).toBeGreaterThanOrEqual(5);
  await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Sí, sacarlo (de uso|y cancelar \d+)$/ }).click();
  await expect(page.getByText(/^Listo\. (El reformer 4 quedó guardado|.*otro reformer|.*se cancel)/)).toBeVisible();
  await expect(page.getByRole('img', { name: `El salón: ${enUso - 1} en uso · 1 guardado` })).toBeVisible();
  await fotoDelListo(page, ancho, 'reformers-fuera-listo');
  await fotoCon(page, info, 'reformers-con-guardado');
  await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
  await visit(page, RUTA);
  // Volver a ponerlo sin internet: el interruptor regresa solo y el error va bajo su renglón.
  const cuatro = page.getByRole('switch', { name: 'Reformer 4 en uso' });
  await page.context().setOffline(true);
  await cuatro.click();
  await expect(page.locator('[data-reformer="4"]').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
  await expect(cuatro).not.toBeChecked();
  await fotoFija(page, `${SALIDA}/${ancho}/reformers-error-renglon.png`, { fullPage: true });
  await page.context().setOffline(false);
  await cuatro.click();
  await expect(page.getByText('Listo. El reformer 4 ya se puede reservar.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Reformer 4 en uso' })).toBeChecked();
  // El «Listo» de antes ya se fue: si no, los dos salen encimados.
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Agregar un reformer' }).click();
  await page.getByRole('dialog').getByLabel('Dónde está (así se le dice a la alumna)').fill('junto al espejo');
  await page.getByRole('dialog').getByRole('button', { name: `Agregar el reformer ${enUso + 1}` }).click();
  await expect(page.getByText(`Listo. Ya son ${enUso + 1} reformers.`)).toBeVisible();
  await expect(page.locator(`[data-reformer="${enUso + 1}"]`)).toContainText('Junto al espejo');
  await fotoDelListo(page, ancho, 'reformers-nuevo-listo');
});

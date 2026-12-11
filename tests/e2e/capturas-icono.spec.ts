import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/icono';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre, la foto y lo que la deja como estaba. A 1024 el menú nace abierto (D-46) y va
 * además con la letra «Más grande» (text-size.ts, data-letra), el caso más apretado de computadora.
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: () => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir();
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
    if (ancho === 1024) {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, { fullPage: true });
    }
    if (despues) await despues();
  }
}

test.use({ storageState: DUENA });

test('ícono de la app', async ({ page }, info) => {
  const grupo = page.getByRole('radiogroup', { name: 'Elige uno' });
  // Otra que no es la de hoy (la de inicio, D-59).
  const carbon = async () => {
    await grupo.getByText('Carbón', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Usar el ícono carbón' })).toBeEnabled();
  };
  await fotoCon(page, info, RUTA, 'icono', async () => {});
  await fotoCon(page, info, RUTA, 'icono-elegido', carbon);
  // Sin internet: no se guarda nada.
  await fotoCon(
    page,
    info,
    RUTA,
    'icono-error-guardar',
    async () => {
      await carbon();
      await page.context().setOffline(true);
      await page.getByRole('button', { name: 'Usar el ícono carbón' }).click();
      await expect(page.getByRole('main').getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      await page.mouse.move(0, 0); // sin el ratón encima: el botón sin su color de «al pasar»
    },
    () => page.context().setOffline(false),
  );
  await fotoCon(page, info, `${RUTA}?fallar=icono`, 'icono-error', async () => {});
  // Guardando: la respuesta no llega hasta después de la foto, y se suelta sin guardar (la ruta se quita y la página se va).
  let soltar: () => void = () => {};
  await fotoCon(
    page,
    info,
    RUTA,
    'icono-guardando',
    async () => {
      await carbon();
      await page.route(`**${RUTA}`, async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        await new Promise<void>((listo) => (soltar = listo));
        await route.abort().catch(() => {});
      });
      await page.getByRole('button', { name: 'Usar el ícono carbón' }).click();
      await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await page.mouse.move(0, 0);
    },
    async () => {
      soltar();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    },
  );
});

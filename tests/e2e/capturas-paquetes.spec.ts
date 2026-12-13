import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes: «Promoción de enero», que no se vende).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/paquetes';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre y la foto (con una hoja abierta, solo lo que se ve; sin hoja, la página entera) y
 * lo que la deja como estaba. A 390, lo que mide la hoja (en celular, hasta el 85 % del alto) y sus renglones de apoyo.
 * A 1024, también con la letra «Más grande».
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir?: () => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir?.();
    const opciones = { fullPage: !abrir };
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, opciones);
    const hoja = page.getByRole('dialog');
    if (abrir && ancho === 390 && (await hoja.count()) > 0) {
      const caja = await hoja.boundingBox();
      const apoyo = await hoja.locator('p:has(> svg + span)').count();
      const bajo = await hoja.evaluate((el) => (el.getAttribute('aria-describedby') ? 1 : 0));
      console.log(`MIDE ${nombre}: alto ${Math.round(caja?.height ?? 0)} de 844 (${Math.round(((caja?.height ?? 0) / 844) * 100)} %), renglones de apoyo ${apoyo}, bajo el título ${bajo}`);
    }
    if (ancho === 1024) {
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}-mas-grande.png`, opciones);
    }
    if (despues) await despues();
  }
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('paquetes', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const abrir12 = async () => {
      const lapiz = page.getByRole('button', { name: 'Cambiar 12 clases' });
      if (await lapiz.isVisible()) await lapiz.click();
      else await page.getByRole('main').getByRole('button', { name: /^12 clases/ }).click();
      await expect(hoja).toBeVisible();
    };
    await fotoCon(page, info, RUTA, 'paquetes');
    await fotoCon(page, info, `${RUTA}?fallar=paquetes`, 'paquetes-error');
    // Cargando (`loading.tsx`, junto a `carga3(3)`): la página tarda en leer (`?lento=paquetes`, solo en pruebas).
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await page.goto(`${RUTA}?lento=paquetes`, { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1);
      await fotoFija(page, `${SALIDA}/${ancho}/paquetes-cargando.png`);
      await expect(page.getByRole('heading', { level: 1, name: 'Paquetes' })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('Así salen en la app y en lumapilates.mx')).toBeVisible({ timeout: 15_000 });
    }
    await fotoCon(page, info, RUTA, 'paquetes-hoja', abrir12);
    await fotoCon(page, info, RUTA, 'paquetes-nuevo', async () => {
      await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
      await expect(hoja).toHaveAccessibleName('Paquete nuevo');
    });
    await fotoCon(page, info, RUTA, 'paquetes-quitar', async () => {
      await abrir12();
      await hoja.getByRole('switch', { name: 'Se vende' }).click();
      await expect(hoja).toHaveAccessibleName('¿Dejar de vender 12 clases?');
    });
    // Guardando: la acción se queda esperando (se suelta al cargar la página otra vez); no se guarda nada.
    const detenidas: Route[] = [];
    await page.route(`**${RUTA}*`, async (r) => {
      if (r.request().method() === 'POST') return void detenidas.push(r);
      if (r.request().resourceType() === 'document') for (const d of detenidas.splice(0)) await d.abort().catch(() => undefined);
      return r.continue();
    });
    await fotoCon(page, info, RUTA, 'paquetes-guardando', async () => {
      await abrir12();
      await hoja.getByLabel('Precio').fill('2,200');
      await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    });
    // Primero se sueltan (abort) las detenidas y después se quita la ruta: al quitarla, una detenida seguiría al servidor y
    // guardaría el precio de la foto.
    for (const d of detenidas.splice(0)) await d.abort().catch(() => undefined);
    await page.unroute(`**${RUTA}*`);
    // Sin internet: no se guarda nada.
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-hoja-error',
      async () => {
        await abrir12();
        await hoja.getByLabel('Precio').fill('2,200');
        await page.context().setOffline(true);
        await hoja.getByRole('button', { name: 'Guardar 12 clases' }).click();
        await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      },
      () => page.context().setOffline(false),
    );
    // El «Listo» con «Deshacer»: cambia el renglón de apoyo de «Promoción de enero» (no se ve en la lista ni en otra foto)
    // y lo regresa con «Deshacer» después de la foto.
    await fotoCon(
      page,
      info,
      RUTA,
      'paquetes-listo',
      async () => {
        const lapiz = page.getByRole('button', { name: 'Cambiar Promoción de enero' });
        if (await lapiz.isVisible()) await lapiz.click();
        else await page.getByRole('main').getByRole('button', { name: /^Promoción de enero/ }).click();
        await hoja.getByLabel('Renglón de apoyo (opcional)').fill('Solo este mes, nada más');
        await hoja.getByRole('button', { name: 'Guardar promoción de enero' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero ya cambió en la app y en la web.')).toBeVisible();
      },
      async () => {
        await page.getByRole('button', { name: 'Deshacer' }).click();
        await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
      },
    );
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('paquetes, solo para ver', async ({ page }, info) => {
    await fotoCon(page, info, RUTA, 'paquetes-recepcion');
  });
});

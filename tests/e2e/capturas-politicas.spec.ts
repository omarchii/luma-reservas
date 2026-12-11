import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija } from './capturas-comun';
import { DUENA, RECEPCION, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_AJUSTES, 'Solo con CAPTURAS=1 y CAPTURAS_AJUSTES=1 (datos de Ajustes).');
test.setTimeout(240_000);

const RUTA = '/panel/ajustes/politicas';
const SALIDA = 'fidelidad/ajustes';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que la abre (`pc`: desde 1024) y la foto. Con una hoja abierta, solo lo que se ve (la pantalla
 * completa: en la página entera el velo y la hoja salen corridos) y, a 390, lo que mide la hoja (la regla de las hojas: en
 * celular, hasta el 85 % del alto). A 1024, también con la letra «Más grande».
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir?: (pc: boolean) => Promise<void>, despues?: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir?.(ancho >= 1024);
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

  test('políticas', async ({ page }, info) => {
    const hoja = page.getByRole('dialog');
    const cancelar = page.getByRole('main').getByRole('button', { name: /^Cancela sin perder su clase/ });
    await fotoCon(page, info, RUTA, 'politicas');
    await fotoCon(page, info, `${RUTA}?fallar=politicas`, 'politicas-error');
    // Cargando (`loading.tsx`, junto a `carga3(4)`): la página tarda en leer (`?lento=politicas`, solo en pruebas).
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await page.goto(`${RUTA}?lento=politicas`, { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: 'Cargando…' })).toHaveCount(1);
      await fotoFija(page, `${SALIDA}/${ancho}/politicas-cargando.png`);
      await expect(page.getByRole('heading', { level: 2, name: 'Cancelar' })).toBeVisible({ timeout: 15_000 });
    }
    const llegar = page.getByRole('main').getByRole('button', { name: /^Le pedimos llegar/ });
    const abrirLlegar = async (pc: boolean) => {
      if (!pc) await page.getByRole('button', { name: 'Reservar', exact: true }).click();
      await llegar.click();
    };
    await fotoCon(page, info, RUTA, 'politicas-numero', async (pc) => {
      await abrirLlegar(pc);
      await hoja.getByRole('button', { name: 'Más' }).click();
      await expect(hoja.getByRole('button', { name: 'Dejarlo en 15 min antes' })).toBeVisible();
    });
    // «Cancela sin perder su clase»: se ve, con − y + apagados.
    await fotoCon(page, info, RUTA, 'politicas-cancelar', async () => {
      await cancelar.click();
      await expect(hoja.getByRole('button', { name: 'Más' })).toBeDisabled();
    });
    // Sin internet: no llega.
    await fotoCon(
      page,
      info,
      RUTA,
      'politicas-numero-error',
      async (pc) => {
        await abrirLlegar(pc);
        await hoja.getByRole('button', { name: 'Menos' }).click();
        await page.context().setOffline(true);
        await hoja.getByRole('button', { name: 'Dejarlo en 5 min antes' }).click();
        await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
      },
      () => page.context().setOffline(false),
    );
    await fotoCon(page, info, RUTA, 'politicas-metas', async (pc) => {
      if (!pc) await page.getByRole('button', { name: 'Tu camino', exact: true }).click();
      await page.getByRole('main').getByRole('button', { name: /^Las metas que se festejan/ }).click();
      await hoja.getByRole('button', { name: '5', exact: true }).click();
    });
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('políticas, solo para ver', async ({ page }, info) => {
    await fotoCon(page, info, RUTA, 'politicas-recepcion');
  });
});

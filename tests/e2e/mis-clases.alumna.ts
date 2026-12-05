import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, aireDelError, auth2d, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

// Mis clases (2d, tarea 12). Cada ancho tiene su alumna (`misclases-cel`, `misclases-compu`; scripts/e2e-prepare.ts):
// paquete de 12, dos clases a más de 6 horas el mismo día y una que empieza en unas 3 horas (su próxima). El archivo se
// corre entero y en orden (`workers: 1`): la 13 y la 17 suman sus pruebas al final y cuentan con lo que dejaron estas.

const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';
const paquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

/** Abre «Tu clase» de la última clase a tiempo (la alumna tiene dos a más de 6 horas). */
async function abrirTuClase(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cambiar tu clase de / }).last().click();
  else await page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ }).last().click();
  await expect(page).toHaveURL(/\/mis-clases\?clase=/);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText('Tu clase.')).toBeVisible();
  return hoja;
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Mis clases (${ancho})`, () => {
    test.use({ storageState: auth2d(`misclases-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('sus clases, su paquete y Tu camino', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { level: 1, name: 'Mis clases' })).toBeAttached();
      if (!esComputadora(page)) await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(paquete(page).getByText(/^(clases? te queda|una clase por día)/).first()).toBeVisible();
      await expect(page.getByText('Faltan menos de 6 horas').filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole('img', { name: /clases? de 100$/ }).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('link', { name: /Ver mi camino/ }).filter({ visible: true })).toHaveAttribute('href', '/mis-clases/camino');
      await revisarAccesibilidad(page);
    });

    test('cambiar de lugar: el botón sale al elegir otro, y el aviso de «listo» abajo', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await expect(hoja.getByRole('button', { name: /^Cambiar al lugar/ })).toHaveCount(0);
      await expect(hoja.getByRole('button', { name: /, el tuyo$/ })).toHaveCount(1);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await expect(hoja.getByRole('button', { name: /, el nuevo$/ })).toHaveCount(1);
      await expect(hoja.getByRole('button', { name: /, el que tienes$/ })).toHaveCount(1);
      await revisarAccesibilidad(page);
      await hoja.getByRole('button', { name: /^Cambiar al lugar \d+$/ }).click();
      // El contenedor `status` no ocupa lugar (aviso-listo.tsx): se mira el aviso, que va dentro y lo lee el lector.
      const listo = /^Listo: ahora tienes el lugar \d+\.$/;
      await expect(page.getByRole('status').filter({ hasText: listo })).toHaveCount(1);
      const aviso = page.locator('[data-aviso="abajo"]').filter({ hasText: listo });
      await expect(aviso).toBeVisible();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await aviso.getByRole('button', { name: 'Cerrar el aviso' }).click();
      await expect(aviso).toHaveCount(0);
    });

    test('sin internet al cambiar de lugar: el aviso a 16 px del botón (H15)', async ({ page, context }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases');
      const hoja = await abrirTuClase(page);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await context.setOffline(true);
      try {
        await hoja.getByRole('button', { name: /^Cambiar al lugar/ }).click();
        const error = hoja.getByRole('alert').filter({ hasText: SIN_INTERNET });
        await expect(error).toBeVisible();
        expect((await aireDelError(error)).arriba).toBe(16);
      } finally {
        await context.setOffline(false);
      }
    });

    test('una dirección que ya no aplica solo enseña la pantalla', async ({ page }, info) => {
      suAncho(info.project.name);
      await visit(page, '/mis-clases?quitar=pausa');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await visit(page, '/mis-clases?clase=no-existe');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });
}

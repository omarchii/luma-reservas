import { expect, test, type Page } from '@playwright/test';
import { DUENA, visit } from './helpers';

/*
 * «¿Sacar de uso el reformer 4?» en cada estado del dibujo (vuelta 2 y grupo F del bloque 10), para compararlo con sus
 * fotos. La hoja sale del muestrario (`/panel/muestrario/sacar-reformer`, con lo que las cuentas de prueba no dan solas);
 * el aro del interruptor y su error, de la pantalla de verdad. Solo con CAPTURAS_REFORMER=<carpeta>, y solo en computadora
 * (cada ancho se pone aquí).
 */
const CARPETA = process.env.CAPTURAS_REFORMER;
test.skip(!CARPETA, 'Solo con CAPTURAS_REFORMER=<carpeta>');
test.use({ storageState: DUENA, contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(600_000);

const ANCHOS: [string, number, number, boolean][] = [
  ['390', 390, 844, false],
  ['390g', 390, 844, true],
  ['1280', 1280, 800, false],
];
const MUESTRA = '/panel/muestrario/sacar-reformer';

/** [nombre, estado con que abre, qué contesta al confirmar] */
const HOJAS: [string, string, string?][] = [
  ['a', 'a'],
  ['b', 'b'],
  ['bm', 'bm'],
  ['bs', 'bs'],
  ['c', 'c'],
  ['d', 'd'],
  ['h2', 'h2'],
  ['e', 'b', 'espera'],
  ['f', 'b', 'red'],
  ['una-cabe', 'una-cabe'],
  ['una-dos', 'una-dos'],
  ['una-pasa', 'una-pasa'],
  ['una-cero', 'una-cero'],
  ['choque-h', 'una-pasa', 'h'],
  ['choque-entraron', 'b', 'entraron'],
  ['choque-caben', 'b', 'caben'],
  ['choque-ninguna', 'una-cero', 'ninguna'],
  ['choque-lugares', 'a', 'lugares'],
  ['choque-otras', 'b', 'otras'],
  ['choque-fuera', 'b', 'fuera'],
  ['ili-una', 'ili-una'],
  ['ili-todas', 'ili-todas'],
  ['ili-mezcla', 'ili-mezcla'],
  ['listo-ga', 'a', 'ga'],
  ['listo-gb', 'b', 'gb'],
  ['listo-gc', 'c', 'gc'],
  ['listo-pasa1', 'una-cabe', 'pasa1'],
  ['listo-cancela1', 'una-cero', 'cancela1'],
  ['listo-cancela3', 'b', 'cancela3'],
  ['listo-mixto12', 'b', 'mixto12'],
  ['listo-mixto11', 'una-pasa', 'mixto11'],
];

async function alAncho(page: Page, [, w, h, grande]: (typeof ANCHOS)[number]) {
  await page.setViewportSize({ width: w, height: h });
  if (grande) await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
}
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png`, caret: 'hide' });

for (const [nombre, estado, contesta] of HOJAS) {
  test(`sacar-${nombre}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Cada ancho se pone aquí');
    for (const a of ANCHOS) {
      await page.setViewportSize({ width: a[1], height: a[2] });
      await visit(page, `${MUESTRA}?estado=${estado}${contesta ? `&contesta=${contesta}` : ''}`);
      await alAncho(page, a);
      const hoja = page.getByRole('dialog');
      await expect(hoja).toBeVisible();
      if (contesta) {
        await hoja.getByRole('button', { name: /^Sí, sacarlo/ }).click();
        if (contesta === 'espera') await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
        else if (nombre.startsWith('listo')) await expect(page.getByText(/^Listo\./)).toBeVisible();
        else await expect(hoja.getByRole('alert')).toBeVisible();
      }
      await page.mouse.move(0, 0);
      await page.waitForTimeout(700);
      await foto(page, `${nombre}-${a[0]}`);
    }
  });
}

test('sacar-espera y sacar-error (la pantalla de verdad)', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Cada ancho se pone aquí');
  for (const a of ANCHOS) {
    await page.setViewportSize({ width: a[1], height: a[2] });
    await visit(page, '/panel/ajustes/reformers');
    await alAncho(page, a);
    const cuatro = page.getByRole('switch', { name: 'Reformer 4 en uso' });
    // Mientras llegan los números: la acción no contesta.
    await page.route('**/panel/ajustes/reformers', (route) => (route.request().method() === 'POST' ? undefined : route.continue()));
    await cuatro.click();
    await expect(cuatro).toHaveAttribute('aria-busy', 'true');
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    await foto(page, `espera-${a[0]}`);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    // Sin internet: el error bajo su renglón y el interruptor como estaba.
    await visit(page, '/panel/ajustes/reformers');
    await alAncho(page, a);
    await context.setOffline(true);
    await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
    await expect(page.getByText('No se pudo cargar. Revisa tu internet y vuelve a intentar.')).toBeVisible();
    await context.setOffline(false);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    await foto(page, `error-${a[0]}`);
  }
});

import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

// La alumna desde la clase y cancelar su reserva, para ponerlas junto a `alumna-cel` y `alumna-pc` (bloque 1) y `regresa6`
// (bloque 6). Ninguna cancela nada: el error pasa sin internet. Van sobre una base recién preparada (Bety e Ilse siguen ahí).
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Cada ancho: la página, lo que abre la pantalla y la foto. */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: () => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir();
    // Lo de la alumna puede volver a pedirse después de abrirla (la pantalla se lee otra vez): la foto salía con la forma de
    // carga. Se saca con los datos puestos y, si al terminar hay bloques de carga, se repite.
    const cargando = page.locator('[data-hueso]');
    await expect(async () => {
      await expect(cargando).toHaveCount(0);
      await sinReloj(page);
      await quieta(page);
      await expect(cargando).toHaveCount(0);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
      expect(await cargando.count()).toBe(0);
    }).toPass({ timeout: 60_000 });
  }
}

test.use({ storageState: DUENA });

test('la alumna y cancelar su reserva', async ({ page, context }, info) => {
  const d = datosClases();
  const alumna = (corto: string) => async () => {
    await page.locator('[data-vista="clase"]').getByRole('button', { name: new RegExp(`^${corto}`) }).click();
    // Su paquete: ya llegó lo que manda el servidor.
    await expect(page.getByText(/^(Vence|Venció) el /)).toBeVisible();
  };
  const cancelar = (corto: string, antes?: () => Promise<void>) => async () => {
    await alumna(corto)();
    await page.getByRole('button', { name: 'Cancelar reserva' }).click();
    await expect(page.getByRole('dialog', { name: /^¿Cancelar la reserva de / })).toBeVisible();
    await antes?.();
  };
  const lista = enClases({ dia: d.lista.dia, clase: d.lista.id });
  const tarde = enClases({ dia: d.tarde.dia, clase: d.tarde.id });
  const regresa = async () => {
    await page.getByRole('radio', { name: /^Se le regresa/ }).click();
  };
  await fotoCon(page, info, lista, 'alumna', alumna('Fany C\\.'));
  await fotoCon(page, info, tarde, 'alumna-con-cancelar', alumna('Sara C\\.'));
  await fotoCon(page, info, enClases({ dia: d.aTiempo.dia, clase: d.aTiempo.id }), 'cancelar-a-tiempo', cancelar('Bety C\\.'));
  await fotoCon(page, info, tarde, 'cancelar-tarde', cancelar('Sara C\\.'));
  await fotoCon(page, info, tarde, 'cancelar-tarde-regresa', cancelar('Sara C\\.', regresa));
  await fotoCon(
    page,
    info,
    tarde,
    'cancelar-tarde-regresa-mas-grande',
    cancelar('Sara C\\.', async () => {
      await regresa();
      await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
    }),
  );
  await fotoCon(page, info, tarde, 'cancelar-ilimitado', cancelar('Ilse C\\.'));
  await fotoCon(
    page,
    info,
    tarde,
    'cancelar-error',
    cancelar('Rocío C\\.', async () => {
      await context.setOffline(true);
      await page.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await context.setOffline(false);
    }),
  );
});

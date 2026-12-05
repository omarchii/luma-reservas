import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, CODIGO, alumnaLista, correoDe, esComputadora, visit } from './alumna-helpers';

// Capturas de Mis datos y cambiar el correo (2f), para compararlas con el dibujo (`_local-2f-pantallas.html`, grupos A y B):
// a 390 px y a 1280 px, con la letra a tamaño real (deviceScaleFactor 1), como saca las del dibujo `ver-2f.cjs`.
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
//
// `... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2f`
// Lo que cambia datos lo hace una alumna nueva por ancho (`capturas`): Sofía solo se mira (y pide un código que no confirma).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(180_000);
test.use({ deviceScaleFactor: 1 });

/** 1280 en computadora (el ancho del dibujo); el celular ya es de 390. */
async function anchoDelDibujo(page: Page) {
  if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
}

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana, el aviso que baja).
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/2f-${nombre}.png` });
  const hoja = page.getByRole('dialog');
  const baja = (await hoja.count()) ? await hoja.first().evaluate((el) => el.scrollHeight - el.clientHeight) : 0;
  if (baja > 2) console.log(`${ancho} · ${nombre}: hay que bajar ${baja} px`);
}

test.describe('con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('Mis datos y sus hojas', async ({ page }) => {
    await anchoDelDibujo(page);
    await visit(page, '/cuenta/datos');
    await foto(page, 'datos');
    for (const [boton, nombre] of [
      ['Cambiar nombre y apellido', 'hoja-nombre'],
      ['Cambiar celular', 'hoja-celular'],
      ['Cambiar cumpleaños', 'hoja-cumple'],
    ] as const) {
      await page.getByRole('button', { name: boton }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await foto(page, nombre);
      await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    // El correo: el primer paso vacío, con el mismo correo, y el segundo paso (no se confirma: Sofía se queda igual).
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog');
    await foto(page, 'correo-1');
    await hoja.getByLabel('Tu correo nuevo').fill('sofia@prueba.mx');
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('Ese ya es tu correo.')).toBeVisible();
    await foto(page, 'correo-1-mismo');
    await hoja.getByLabel('Tu correo nuevo').fill(correoDe(page, 'sofi.mtz.capturas'));
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await expect(codigo).toBeVisible();
    await foto(page, 'correo-2');
    await codigo.getByLabel('Tu código de 6 números').fill(String(CODIGO) === '111111' ? '222222' : '111111');
    await expect(codigo.getByText('Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?')).toBeVisible();
    await foto(page, 'correo-2-mal');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // El esqueleto (`loading.tsx`) no se captura: en el servidor de pruebas la página contesta antes de que Next mande el
    // esqueleto, y detener la respuesta con `page.route` detiene también el esqueleto (llegan juntos). Sus valores salen
    // de `.f2-sk` y `datosArm` («Cargando») de mas-2f.css y mas-2f.js.
  });
});

test('Mis datos de una alumna nueva: sin Tu salud, el aviso, sin internet, el correo largo y «Cerrando…»', async ({ page, context }) => {
  await anchoDelDibujo(page);
  await alumnaLista(page, 'capturas');
  await visit(page, '/cuenta/datos');
  await foto(page, 'datos-sin-salud');

  await page.getByRole('button', { name: 'Cambiar celular' }).click();
  const hoja = page.getByRole('dialog', { name: 'Tu celular' });
  await context.setOffline(true);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja.locator('#dato-falla')).toBeVisible();
  await foto(page, 'hoja-sin-internet');
  await context.setOffline(false);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: cambiamos tu celular.')).toBeVisible();
  await foto(page, 'aviso-listo');

  // Un correo largo, como el del dibujo: en celular se parte antes de la arroba.
  const largo = correoDe(page, 'renata.solis.martinez');
  await page.getByRole('button', { name: 'Cambiar correo' }).click();
  await page.getByRole('dialog').getByLabel('Tu correo nuevo').fill(largo);
  await page.getByRole('dialog').getByRole('button', { name: 'Enviarme un código' }).click();
  await page.getByRole('dialog', { name: 'Escribe tu código.' }).getByLabel('Tu código de 6 números').fill(CODIGO);
  await expect(page.getByText(`Listo. Desde ahora entras con ${largo}.`)).toBeVisible();
  await foto(page, 'correo-listo');

  // «Cerrando…»: la petición se queda colgada (no llega al servidor) y la página se cierra al final.
  await page.route(/revoke-sessions/, () => undefined);
  await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
  await expect(page.getByRole('button', { name: 'Cerrando…' })).toBeVisible();
  await foto(page, 'cerrando');
});

import { expect, test, type Page } from '@playwright/test';
import { datosAlumnas, DUENA, RECEPCION } from './helpers';

// «Vender y reservar» y «Es una alumna nueva» dentro de reservar, en su página del muestrario (tarea 14). Ninguna prueba
// aprieta el último botón de vender (no cambia la semilla): lo que se guarda se prueba dentro de Clases (tarea 15); la venta
// pendiente y cada respuesta, en `tests/alumnas-alta.test.ts` (`guardarVenderYReservar`).
test.use({ storageState: DUENA });

// La clase de las pruebas: una que todavía se puede reservar (I2), solo suya (`entradas.muestraReservar`, nadie la reserva).
const abrir = async (page: Page) => {
  await page.goto(`/panel/muestrario/vender-y-reservar?abierta=reservar&clase=${datosAlumnas().entradas.muestraReservar.id}`);
  await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' })).toBeVisible();
};
const libre = (page: Page) => page.getByRole('dialog').locator('label:has(input[type="radio"]:not([disabled]))').first();
// Por su nombre: `getByRole('radio')` cuenta también los apagados (I3).
const doce = (page: Page) => page.getByRole('radio', { name: /^12 clases/ });
// Las formas son botones con `aria-pressed` dentro del grupo «Cómo paga» (tarea 3), no radios; los paquetes y los lugares, sí.
const forma = (page: Page, nombre: string) => page.getByRole('dialog').getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: new RegExp(`^${nombre}`) });
/** Hasta «A … no le quedan clases»: reservar le falla sin guardar nada (`NoCreditError`); luego «Venderle un paquete». */
const sinClases = async (page: Page) => {
  const { sinClases } = datosAlumnas();
  await abrir(page);
  await page.getByRole('searchbox', { name: '¿Para quién?' }).fill(sinClases.nombre);
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(sinClases.nombre) }).first().click();
  await libre(page).click();
  await page.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
  await expect(page.getByText(/no le quedan clases/)).toBeVisible();
  await page.getByRole('button', { name: 'Venderle un paquete' }).click();
};

test('vender y reservar: tres pasos con sus puntitos; el lugar que ya eligió se queda; nunca «Vender paquete»', async ({ page }) => {
  await sinClases(page);
  await expect(page.getByRole('dialog', { name: /^¿Con qué entra \S+\?$/ })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 3')).toBeVisible();
  await expect(page.getByText('Sin clases', { exact: true })).toBeVisible();
  // Abre con el recomendado ya elegido (como la 4 y el dibujo; 7e): «Seguir» sin tocar nada.
  await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
  await expect(page.getByRole('dialog', { name: '¿En qué lugar?' })).toBeVisible();
  await expect(page.getByLabel('Paso 2 de 3')).toBeVisible();
  await expect(page.getByText('Sin clases · 12 clases', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Le avisamos a \S+ en su app y por correo\.$/)).toBeVisible(); // `llegada: false` (M15)
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled(); // el que eligió en reservar
  await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await expect(page.getByRole('dialog', { name: /^¿Cómo paga \S+\?$/ })).toBeVisible();
  await expect(page.getByLabel('Paso 3 de 3')).toBeVisible();
  await expect(page.getByText(/ · lugar \d$/)).toBeVisible();
  await forma(page, 'Efectivo').click();
  await expect(forma(page, 'Efectivo')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Ya pagó \$[\d,]+: vender y reservar$/ })).toBeEnabled();
  await forma(page, 'Tarjeta').click();
  await expect(page.getByRole('button', { name: 'Es cortesía: no se cobra' })).toHaveCount(0); // D-51
  await forma(page, 'Tarjeta').click(); // quitarla
  await expect(forma(page, 'Tarjeta')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Es cortesía: no se cobra' }).click();
  await expect(page.getByRole('button', { name: 'Es cortesía: vender y reservar' })).toBeEnabled();
  await expect(page.getByText(/Vender paquete|Deshacer/)).toHaveCount(0);
  // «Regresar» del pago: el lugar, con el que tenía.
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('button', { name: 'Seguir: cómo paga' })).toBeEnabled();
});

test('«Regresar» del primer paso vuelve a reservar, sin cerrar la hoja', async ({ page }) => {
  await sinClases(page);
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByText(/no le quedan clases/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Venderle un paquete' })).toBeVisible();
});

test('«Es una alumna nueva»: el alta dentro de reservar, y «Regresar» vuelve a buscar', async ({ page }) => {
  await abrir(page);
  await page.getByRole('searchbox', { name: '¿Para quién?' }).fill('Zzyzx Nadie');
  await page.getByRole('button', { name: /Es una alumna nueva/ }).click();
  await expect(page.getByRole('dialog', { name: '¿Quién es?' })).toBeVisible();
  await expect(page.getByLabel('Paso 1 de 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Regresar' }).click();
  await expect(page.getByRole('searchbox', { name: '¿Para quién?' })).toBeVisible();
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('no ve la cortesía', async ({ page }) => {
    await sinClases(page);
    // Ya tomó la muestra: sale apagada. El recomendado ya va elegido (I3).
    await expect(doce(page)).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Seguir: su lugar' }).click();
    await page.getByRole('button', { name: 'Seguir: cómo paga' }).click();
    await expect(page.getByLabel('Paso 3 de 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Es cortesía: no se cobra' })).toHaveCount(0);
  });
});

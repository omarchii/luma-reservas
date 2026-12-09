import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, correoDe, esComputadora, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Capturas de cada pantalla del 2b, para compararlas con el diseño (spec, sección 9, «Fidelidad»).
// No corren con las demás pruebas: solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(120_000);

async function foto(page: Page, nombre: string) {
  // A que terminen las entradas (la hoja que sube, la ventana).
  await page.waitForTimeout(1200);
  await fotoFija(page, `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/${nombre}.png`);
  // ¿La hoja o ventana pide bajar para verla completa? Lo revisa Fable en celular (PENDIENTES-FABLE.md).
  // Sin hoja en pantalla, evaluate esperaría hasta el límite de la prueba: primero se cuenta.
  const hoja = page.getByRole('dialog');
  const baja = (await hoja.count()) ? await hoja.evaluate((el) => el.scrollHeight - el.clientHeight) : 0;
  if (baja > 2) console.log(`${esComputadora(page) ? 'computadora' : 'celular'} · ${nombre}: hay que bajar ${baja} px`);
}

test('la primera vez', async ({ page }) => {
  await visit(page, '/');
  await foto(page, '1-horario-sin-cuenta');

  await visit(page, '/entrar');
  await foto(page, '2-entrar');

  await pedirCodigo(page, correoDe(page, 'capturas'));
  await page.getByLabel('Tu código de 6 números').fill('4829');
  await foto(page, '3-codigo');
  await escribirCodigo(page, '000000');
  await expect(page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' })).toBeVisible();
  // El foco, como lo deja la app después del error (code-step.tsx: el cuadro con foco y los números seleccionados). La app lo
  // pide en un requestAnimationFrame que a veces llega cuando el cuadro sigue deshabilitado y no se queda: aquí se deja fijo.
  const cuadro = page.locator('#codigo');
  await expect(cuadro).toBeEnabled();
  await cuadro.evaluate((el: HTMLInputElement) => {
    el.blur();
    el.focus();
    el.select();
  });
  await foto(page, '3-codigo-equivocado');

  await escribirCodigo(page);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
  await hoja.getByLabel('Apellido').fill('Martínez');
  await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
  await hoja.getByLabel('Día').fill('14');
  await hoja.getByLabel('Mes').selectOption('03');
  await hoja.getByLabel('Año').fill('1994');
  await foto(page, '4-tus-datos');
  await hoja.getByRole('button', { name: 'Continuar' }).click();

  await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
  await foto(page, '7-conocete');
});

test.describe('con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('el armazón y Tu cuenta', async ({ page }) => {
    await visit(page, '/');
    await foto(page, '9-armazon');
    await visit(page, '/cuenta');
    await foto(page, 'cuenta');
  });
});

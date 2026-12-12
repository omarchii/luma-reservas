import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosAlumnas, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_ALUMNAS, 'Solo con CAPTURAS=1 y CAPTURAS_ALUMNAS=1 (datos de Alumnas).');
test.setTimeout(240_000);
const SALIDA = 'fidelidad/alumnas';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [768, 1024, 1280, 1440] : []);
const letraGrande = async (p: Page) => p.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
const conHora = (hora: string) => new RegExp(hora.replace(/[.:]/g, '\\$&'));

/** Abre «Cambiarla» de su clase que se puede cambiar (por el botón y no por el id, como la prueba de navegador). */
async function foto(page: Page, info: TestInfo, nombre: string, antes?: (hoja: Locator) => Promise<void>, anchos = anchosDe(info), letra = false) {
  const d = datosAlumnas().cambiar;
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, `/panel/alumnas?alumna=${d.studentId}`);
    if (letra) await letraGrande(page);
    await page.locator('[data-vista="ficha"]').getByRole('button', { name: /^Sus clases/ }).click(); // empieza cerrada
    await page.locator('[data-vista="ficha"] [data-booking]').getByRole('button', { name: 'Cambiarla' }).first().click(); // su única clase que se puede cambiar
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: `Cambiar a ${d.nombre} de clase` })).toBeVisible();
    if (antes) await antes(hoja);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
  }
}

test.describe('cambiar · Gerencia', () => {
  test.use({ storageState: DUENA });
  const aLaOtra = async (h: Locator) => {
    await h.getByRole('button', { name: conHora(datosAlumnas().cambiar.otraHora) }).first().click();
    await expect(h.getByRole('heading', { name: '¿En qué lugar?' })).toBeVisible();
  };
  const conLugar = async (h: Locator) => {
    await aLaOtra(h);
    await h.locator('label:has(input[type="radio"]:not([disabled]))').first().click();
    await expect(h.getByRole('button', { name: /^Pasarla al lugar \d+$/ })).toBeEnabled();
  };
  test('estados', async ({ page }, info) => {
    await foto(page, info, 'cambiar-clase');
    await foto(page, info, 'cambiar-lugar', aLaOtra);
    await foto(page, info, 'cambiar-lugar-elegido', conLugar);
  });
  test('con «Más grande»: 390 y 1024', async ({ page }, info) => {
    const anchos = info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024] : [];
    await foto(page, info, 'cambiar-clase-grande', undefined, anchos, true);
    await foto(page, info, 'cambiar-lugar-grande', conLugar, anchos, true);
  });
});

import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// La tira con más de 7 días (D1), para compararla con `cal6` del bloque 6. Solo con CAPTURAS=1 y E2E_ABRE_DIAS=30: sin la
// variable (como en pnpm red alumna) no corre. Quedan en fidelidad/alumna/<ancho>/ (no va a git).
test.skip(!process.env.CAPTURAS || !process.env.E2E_ABRE_DIAS, 'Solo con CAPTURAS=1 y E2E_ABRE_DIAS=30');
test.setTimeout(180_000);
test.use({ storageState: ALUMNA });

const EN_COMPUTADORA = [
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const;
// El celular y, con él, la tableta (D-58: sin dibujo de la tira larga; se queda como hoy).
const EN_CELULAR = [
  [390, 844],
  [768, 1024],
] as const;

async function foto(page: Page, ancho: number, nombre: string) {
  // El cursor a una orilla: sobre un botón saldría con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  await fotoFija(page, `fidelidad/alumna/${ancho}/tira-larga-${nombre}.png`);
}

test('la tira larga: al abrir y deslizada lejos', async ({ page }) => {
  const anchos = esComputadora(page) ? EN_COMPUTADORA : EN_CELULAR;
  for (const [ancho, alto] of anchos) {
    await page.setViewportSize({ width: ancho, height: alto });
    await visit(page, '/?vista=dia');
    await foto(page, ancho, 'abre');
    // Como `p.cal6.que=lejos` del dibujo: la tira al 62 %.
    await page.getByRole('group', { name: 'Días' }).evaluate((t) => t.scrollTo({ left: Math.round(t.scrollWidth * 0.62) }));
    if (ancho !== 768) await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await foto(page, ancho, 'lejos');
  }
});

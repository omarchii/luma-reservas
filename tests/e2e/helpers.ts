import { expect, type Locator, type Page } from '@playwright/test';

export const DUENA = 'tests/e2e/.auth/duena.json';
export const COACH = 'tests/e2e/.auth/coach.json';
/** Las crea scripts/e2e-prepare.ts. */
export const VERTICAL = 'tests/e2e/fixtures/foto-vertical.jpg';
export const HORIZONTAL = 'tests/e2e/fixtures/foto-horizontal.jpg';
/** Una foto guardada en el disco de pruebas (versión chica). */
export const PHOTO_SRC = /^\/fotos\/[0-9a-f-]{36}-sm\.webp$/;

/** Elige la foto en el selector, la mueve un poco y la sube. */
export async function uploadPhoto(scope: Page | Locator, file: string) {
  await scope.locator('input[type=file]').setInputFiles(file);
  const panel = scope.getByRole('group', { name: /^Acomodar la foto/ });
  await expect(panel).toBeVisible();
  await panel.getByLabel('Acercar').fill('1.5');
  await panel.getByRole('button', { name: 'Mover abajo' }).click();
  await panel.getByRole('button', { name: 'Usar esta foto' }).click();
}

/**
 * Abre una pantalla y espera a que termine de cargar su código. En desarrollo React tarda en tomar la
 * página: lo que se escribe antes se pierde y la prueba fallaría sin que la pantalla tenga un error.
 */
export async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
}

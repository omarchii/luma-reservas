import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, visit } from './helpers';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

async function revisar(page: Page) {
  // Se revisa la pantalla ya quieta: a media entrada (fundidos) los colores aún no son los finales.
  await page.evaluate(async () => {
    // Las que se repiten sin fin (cargas, latidos) no terminan nunca: solo se esperan las de entrada.
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    // Solo las fotos ya pedidas: una diferida fuera de la vista no se decodifica hasta que se ve.
    const images = [...document.images].filter((img) => img.loading !== 'lazy' || img.complete);
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  });
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.map((n) => n.target.join(' ') + ' ' + JSON.stringify(n.any[0]?.data ?? '')).join(' | ')})`)).toEqual([]);
}

test.describe('Accesibilidad: dueña', () => {
  test.use({ storageState: DUENA });
  for (const path of ['/panel', '/panel/estudio', '/panel/equipo', '/panel/galeria', '/panel/usuarios', '/panel/avisos', '/panel/cuenta', '/panel/publicar']) {
    test(`sin problemas de accesibilidad en ${path}`, async ({ page }) => {
      await visit(page, path);
      await revisar(page);
    });
  }
});

test.describe('Accesibilidad: coach', () => {
  test.use({ storageState: COACH });
  test('sin problemas de accesibilidad en /panel/mi-perfil', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    await revisar(page);
  });
});

test.describe('Accesibilidad: sin sesión', () => {
  test('sin problemas de accesibilidad en /entrar', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByRole('button').first().waitFor();
    await revisar(page);
  });
});

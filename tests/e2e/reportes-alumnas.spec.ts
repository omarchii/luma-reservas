import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, ready, revisarAccesibilidad, visit } from './helpers';

// Reportes › Alumnas, la página de verdad (con lo que haya en la base) y sus estados en el muestrario, con las alumnas del dibujo.
test.skip(!!process.env.CAPTURAS, 'Las fotos van en capturas-reportes.spec.ts');

const ALUMNAS = '/panel/reportes/alumnas';
const muestra = (estado: string) => `/panel/muestrario/reportes?parte=alumnas&estado=${estado}`;
const grupo = (page: Page, nombre: string) => page.getByRole('tab', { name: nombre });
const lista = (page: Page, nombre: string) => page.getByRole('tabpanel', { name: nombre });

test.describe('con Gerencia', () => {
  test.use({ storageState: DUENA });

  test('tocar un número cambia la lista, y al regresar de Alumnas sigue el mismo', async ({ page }) => {
    await visit(page, ALUMNAS);
    await expect(page.getByRole('heading', { level: 1, name: 'Alumnas' })).toBeVisible();
    await expect(lista(page, 'Sin venir')).toBeVisible();
    await grupo(page, 'Vencen pronto').click();
    await expect(lista(page, 'Vencen pronto')).toBeVisible();
    await expect(page).toHaveURL(/\/alumnas\?grupo=vencen_pronto$/);

    await visit(page, muestra('alumnas'));
    await grupo(page, 'No han vuelto').click();
    await page.getByRole('link', { name: 'Ver en Alumnas' }).click();
    await expect(page).toHaveURL(/\/panel\/alumnas\?filtro=no_han_vuelto$/);
    await page.goBack();
    await expect(lista(page, 'No han vuelto')).toBeVisible();
  });

  test('con teclado: las flechas, Inicio y Fin cambian de número', async ({ page }) => {
    await visit(page, muestra('alumnas'));
    await grupo(page, 'Sin venir').focus();
    for (const [tecla, nombre] of [['ArrowRight', 'No han vuelto'], ['ArrowRight', 'Vencen pronto'], ['ArrowRight', 'Sin venir'], ['ArrowLeft', 'Vencen pronto'], ['Home', 'Sin venir'], ['End', 'Vencen pronto']]) {
      await page.keyboard.press(tecla);
      await expect(grupo(page, nombre)).toBeFocused();
      await expect(grupo(page, nombre)).toHaveAttribute('aria-selected', 'true');
      await expect(lista(page, nombre)).toBeVisible();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Ver en Alumnas' })).toBeFocused();
  });

  test('«Ver las 12» abre el resto en su lugar; al cambiar de número se cierra', async ({ page }) => {
    await visit(page, muestra('alumnas-nv'));
    const renglones = lista(page, 'No han vuelto').getByRole('listitem');
    await expect(renglones).toHaveCount(8);
    await page.getByRole('button', { name: 'Ver las 12' }).click();
    await expect(renglones).toHaveCount(12);
    await expect(renglones.nth(8)).toBeFocused();
    await grupo(page, 'Sin venir').click();
    await grupo(page, 'No han vuelto').click();
    await expect(renglones).toHaveCount(8);
  });

  test('se le llama o se le escribe; el número escrito, solo en computadora', async ({ page }, info) => {
    await visit(page, muestra('alumnas'));
    await expect(page.getByRole('link', { name: 'Llamarle a Fernanda' })).toHaveAttribute('href', /^tel:/);
    await expect(page.getByRole('link', { name: 'Escribirle a Fernanda por WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/52/);
    await expect(page.getByText('998 645 2290')).toBeVisible({ visible: info.project.name === 'computadora' });
    await expect(page.getByRole('link', { name: /^Regina Canul/ })).toHaveAttribute('href', /\?alumna=/);
  });

  test('si no carga, lo dice y se puede intentar de nuevo', async ({ page }) => {
    await visit(page, `${ALUMNAS}?fallar=pagina`);
    await expect(page.getByRole('heading', { level: 1, name: 'Alumnas' })).toBeVisible();
    const otraVez = page.waitForRequest((r) => r.url().includes('fallar=pagina') && r.url().includes('_rsc'));
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await otraVez;
    await expect(page.getByText('No pudimos cargar los reportes')).toBeVisible();
  });

  test('sin fallas de accesibilidad', async ({ page }) => {
    for (const estado of ['alumnas', 'alumnas-nv', 'alumnas-nadie']) {
      await visit(page, muestra(estado));
      await revisarAccesibilidad(page);
    }
  });
});

test.describe('con Coach', () => {
  test.use({ storageState: COACH });
  test('sin el permiso de Reportes, no entra', async ({ page }) => {
    await page.goto(ALUMNAS);
    await ready(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});

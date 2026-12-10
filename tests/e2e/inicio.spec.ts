import { expect, test } from '@playwright/test';
import { COACH_INICIO, DUENA, RECEPCION, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio del panel (spec del panel, parte 2, sección 5). Cada pieza tiene su `describe`; lo que debe salir (nombres,
// horas y clases) lo deja scripts/e2e-inicio.ts en tests/e2e/fixtures/inicio.json (`datosDelInicio()`, helpers.ts). Las
// pruebas que gastan estado («Ya lo vi», «Ya se enteró») corren solo en el proyecto `computadora`.

const SALUDO = /^(Buenos días|Buenas tardes|Buenas noches), /;

test.describe('La foto y el saludo', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('el saludo con la frase del día', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Buenos días|Buenas tardes|Buenas noches), Ximena\.$/);
      await expect(page.getByText(/^\d+ clases? · van \d+ de \d+ lugares$|^Hoy hay \d+ clases? y van \d+ de \d+ lugares\./).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Recepción', () => {
    test.use({ storageState: RECEPCION });
    test('ve el día de todo el estudio', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Recepción\.$/);
      await expect(page.getByText(/^\d+ clases? · van |^Hoy hay \d+ clases? y van /).filter({ visible: true })).toHaveCount(1);
    });
  });

  test.describe('Coach', () => {
    test.use({ storageState: COACH_INICIO });
    test('cuenta solo sus clases', async ({ page }, info) => {
      await visit(page, '/panel');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      const frase = info.project.name === 'computadora' ? /^Hoy das \d+ clases? y van \d+ de \d+ lugares\./ : /^\d+ clases? · van \d+ de \d+ lugares$/;
      await expect(page.getByText(frase).filter({ visible: true })).toHaveCount(1);
    });
    test('sin números ni seguimiento', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await expect(page.getByRole('heading', { name: /^Para seguimiento/ })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Cómo va el estudio' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Lo último' })).toHaveCount(0);
    });
    test('sin problemas de accesibilidad', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await revisarAccesibilidad(page);
    });
  });

  test.describe('Cargando y sin poder cargar', () => {
    test.use({ storageState: DUENA });
    test('el error del día dice qué hacer y «Intentar de nuevo»', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=error');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SALUDO);
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tu día' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeEnabled();
      await revisarAccesibilidad(page);
    });
    test('una sección que falló se vuelve a pedir sola', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      await expect(seccion.getByRole('alert')).toHaveText('Algo salió mal. Intenta de nuevo en un momento.');
      await seccion.getByRole('button', { name: 'Intentar de nuevo' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'Algo salió mal' })).toHaveCount(0);
    });
  });
});

test.describe('Te esperan', () => {});

test.describe('Hacer algo', () => {});

test.describe('Para celebrar hoy', () => {});

test.describe('Las clases de hoy', () => {});

test.describe('La semana de la coach', () => {});

test.describe('Para seguimiento', () => {});

test.describe('Cómo va el estudio', () => {});

test.describe('Lo último', () => {});

test.describe('Las hojas del Inicio', () => {});

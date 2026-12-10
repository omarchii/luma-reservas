import { expect, test } from '@playwright/test';
import { fechaLarga } from '../../src/lib/equipo/inicio/fechas';
import { GENERIC_ERROR, NETWORK_ERROR } from '../../src/lib/messages';
import { COACH_INICIO, DUENA, RECEPCION, datosDelInicio, inicioListo, revisarAccesibilidad, visit } from './helpers';

// El Inicio del panel (spec del panel, parte 2, sección 5). Cada pieza tiene su `describe`; lo que debe salir (nombres,
// horas y clases) lo deja scripts/e2e-inicio.ts en tests/e2e/fixtures/inicio.json (`datosDelInicio()`, helpers.ts). Las
// pruebas que gastan estado («Ya lo vi», «Ya se enteró») corren solo en el proyecto `computadora`.

const SALUDO = /^(Buenos días|Buenas tardes|Buenas noches), /;

test.describe('La foto y el saludo', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });
    test('la fecha, el saludo y la frase del día', async ({ page }) => {
      await visit(page, '/panel');
      await expect(page.getByRole('main').getByText(fechaLarga(datosDelInicio().hoy), { exact: true })).toBeVisible();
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
    test('una sección con un título para cada ancho se llama como el que se ve', async ({ page }, info) => {
      await visit(page, '/panel/muestrario/inicio?estado=clases');
      const [seVe, noSeVe] = info.project.name === 'computadora' ? ['Las clases de hoy', 'Las clases que siguen'] : ['Las clases que siguen', 'Las clases de hoy'];
      await expect(page.getByRole('region', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: seVe, exact: true })).toBeVisible();
      await expect(page.getByText(noSeVe, { exact: true })).toBeHidden();
    });
    test('una sección que falló se vuelve a pedir sola, sin perder el foco', async ({ page }) => {
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      const reintentar = seccion.getByRole('button', { name: 'Intentar de nuevo' });
      await expect(seccion.getByRole('alert')).toHaveText(GENERIC_ERROR);

      // Vuelve a fallar (sin internet): lo dice y el foco sigue en la liga.
      await page.route('**/panel/muestrario/inicio**', (r) => (r.request().method() === 'POST' ? r.abort() : r.fallback()));
      await reintentar.click();
      await expect(seccion.getByRole('alert')).toHaveText(NETWORK_ERROR);
      await expect(reintentar).toBeEnabled();
      await expect(reintentar).toBeFocused();

      // Ahora sí: el error y la liga se van (la liga se queda mientras carga) y el foco no se pierde.
      await page.unroute('**/panel/muestrario/inicio**');
      await reintentar.click();
      await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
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

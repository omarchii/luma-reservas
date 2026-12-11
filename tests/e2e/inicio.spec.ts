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

test.describe('Para seguimiento', () => {
  // Las cuentas crecen con las alumnas que siembran otras pruebas: se comprueba que entren las del Inicio (Daniela y Jimena
  // vencen en 3 días; Lorena solo tomó su muestra). Los totales exactos, en tests/inicio-numeros.test.ts.
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('cada grupo con alguien, y lleva a Alumnas con su filtro', async ({ page }) => {
        await visit(page, '/panel');
        const seccion = page.getByRole('region', { name: 'Para seguimiento' });
        const vencen = seccion.getByRole('link', { name: /^\d+ paquetes por vencer$/ });
        expect(parseInt(await vencen.innerText())).toBeGreaterThanOrEqual(2);
        const muestras = seccion.getByRole('link', { name: /^\d+ muestras? sin paquete$/ });
        expect(parseInt(await muestras.innerText())).toBeGreaterThanOrEqual(1);
        await expect(muestras).toHaveAttribute('href', '/panel/alumnas?filtro=solo_muestra');
        await expect(seccion.getByRole('link', { name: /^0 / })).toHaveCount(0);
        await vencen.click();
        await expect(page).toHaveURL(/\/panel\/alumnas\?filtro=vencen_pronto$/);
      });
    });
  }
});

test.describe('Cómo va el estudio', () => {
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('los tres números, los mismos del saludo y de «Para seguimiento», sin dinero', async ({ page }) => {
        await visit(page, '/panel');
        const seccion = page.getByRole('region', { name: 'Cómo va el estudio' });
        await expect(seccion.getByRole('link')).toHaveCount(3);
        const saludo = await page.getByText(/van \d+ de \d+ lugares/).filter({ visible: true }).innerText();
        const lugares = seccion.getByRole('link', { name: `${saludo.match(/van (\d+ de \d+) lugares/)![1]} lugares tomados hoy`, exact: true });
        await expect(lugares).toHaveAttribute('href', `/panel/clases?dia=${datosDelInicio().hoy}`);
        const vencen = await page.getByRole('region', { name: 'Para seguimiento' }).getByRole('link', { name: /por vencer$/ }).innerText();
        await expect(seccion.getByRole('link', { name: /por vencer$/ })).toHaveText(vencen, { useInnerText: true });
        await expect(seccion.getByRole('link', { name: /^\d+ alumnas nuevas$/ })).toHaveAttribute('href', '/panel/alumnas?filtro=nuevas');
        await expect(seccion).not.toContainText('$');
      });
    });
  }

  test.describe('accesibilidad', () => {
    test.use({ storageState: DUENA });
    test('sin problemas, con todo lo de Gerencia a la vista', async ({ page }) => {
      await visit(page, '/panel');
      await inicioListo(page);
      await expect(page.getByRole('region', { name: 'Cómo va el estudio' })).toBeVisible();
      await revisarAccesibilidad(page);
    });
  });
});

test.describe('Lo último', () => {
  for (const [quien, sesion] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
    test.describe(quien, () => {
      test.use({ storageState: sesion });
      test('cuatro renglones con su hora en computadora; en celular no sale', async ({ page }, info) => {
        await visit(page, '/panel');
        await expect(page.getByRole('region', { name: 'Cómo va el estudio' })).toBeVisible();
        const seccion = page.getByRole('region', { name: 'Lo último' });
        if (info.project.name !== 'computadora') {
          await expect(seccion).toHaveCount(0);
          return;
        }
        await expect(seccion.getByRole('listitem')).toHaveCount(4);
        for (const cuando of await seccion.locator('time').allInnerTexts()) expect(cuando).toMatch(/^(ahora|hace \d+ (min|h)|\d{1,2}:\d{2} [AP]M)$/);
      });
    });
  }

  test.describe('al volver a leerla', () => {
    test.use({ storageState: DUENA });
    test('«Intentar de nuevo» trae sus renglones y el foco pasa a su título', async ({ page }, info) => {
      test.skip(info.project.name !== 'computadora', 'Solo computadora');
      await visit(page, '/panel/muestrario/inicio?estado=seccion');
      const seccion = page.getByRole('region', { name: 'Lo último' });
      const reintentar = seccion.getByRole('button', { name: 'Intentar de nuevo' });
      await reintentar.focus();
      await page.keyboard.press('Enter');
      await expect(seccion.getByRole('listitem')).toHaveCount(4);
      await expect(reintentar).toHaveCount(0);
      await expect(seccion.getByRole('heading', { name: 'Lo último' })).toBeFocused();
    });
  });
});

test.describe('Las hojas del Inicio', () => {});

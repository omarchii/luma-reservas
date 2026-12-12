import { expect, test } from '@playwright/test';
import { COACH, COACH_CLASES, DUENA, datosClases, enClases, revisarAccesibilidad as revisar, sinHuesos, visit } from './helpers';

// La solicitud ya aprobada se revisa en la historia de las solicitudes (solicitudes.flujo.ts): para
// tenerla hace falta que la coach proponga y la dueña apruebe, y esos avisos cambiarían lo que esperan
// las demás pruebas de Avisos.

test.describe('Accesibilidad: dueña', () => {
  test.use({ storageState: DUENA });
  for (const path of ['/panel', '/panel/estudio', '/panel/equipo', '/panel/galeria', '/panel/usuarios', '/panel/avisos', '/panel/cuenta', '/panel/publicar']) {
    test(`sin problemas de accesibilidad en ${path}`, async ({ page }) => {
      await visit(page, path);
      await sinHuesos(page);
      await revisar(page);
    });
  }

  test('sin problemas de accesibilidad en Mi cuenta con el formulario de contraseña abierto', async ({ page }) => {
    await visit(page, '/panel/cuenta');
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.getByRole('form', { name: 'Cambiar contraseña' })).toBeVisible();
    await revisar(page);
  });

  test('sin problemas de accesibilidad con el recortador abierto en una ficha (Acomodar)', async ({ page, isMobile }) => {
    // Gaby trae foto desde la base de prueba. Abrir y cerrar sin "Usar así" no cambia nada.
    await visit(page, '/panel/equipo');
    await page.getByRole('link', { name: /Gaby/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
    await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Cargando tu foto…')).toHaveCount(0);
    await expect(sheet.getByRole('button', { name: 'Alejar' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Acercar', exact: true })).toBeVisible();
    if (isMobile) {
      // En el celular todo cabe sin bajar: las flechas y "Usar así" se ven completas y las flechas no quedan tapadas por el pie.
      const arrowDown = sheet.getByRole('button', { name: 'Mover abajo' });
      const use = sheet.getByRole('button', { name: 'Usar así' });
      await expect(arrowDown).toBeInViewport({ ratio: 1 });
      await expect(use).toBeInViewport({ ratio: 1 });
      const arrow = await arrowDown.boundingBox();
      const footer = await use.boundingBox();
      expect(arrow!.y + arrow!.height).toBeLessThanOrEqual(footer!.y);
    }
    await revisar(page);
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(sheet).toBeHidden();
  });
});

test.describe('Accesibilidad: coach', () => {
  test.use({ storageState: COACH });
  test('sin problemas de accesibilidad en /panel/mi-perfil', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    await revisar(page);
  });

  // Con avisos sin leer (los de la base de prueba): la lista, no el estado vacío. Solo mirar no los marca.
  test('sin problemas de accesibilidad en /panel/avisos con avisos', async ({ page }) => {
    await visit(page, '/panel/avisos');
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

test.describe('Clases (plan de Hoy y Clases, B13)', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });

    test('el día, una clase y la semana', async ({ page }, info) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.lista.dia }));
      await revisar(page);
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await revisar(page);
      if (info.project.name === 'computadora') {
        await visit(page, enClases({ semana: d.lunes }));
        await revisar(page);
      }
    });

    test('las hojas, abiertas y cerradas sin tocar nada', async ({ page }) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.agregar.dia }));
      await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
      await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
      await revisar(page);
      await page.keyboard.press('Escape');
      await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Cerrar este día' }).click();
      await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
      await revisar(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator(':focus')).toHaveAccessibleName('Cerrar este día');
    });
  });

  test.describe('La coach de Clases', () => {
    test.use({ storageState: COACH_CLASES });
    test('su día y su clase', async ({ page }) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.lista.dia }));
      await revisar(page);
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await revisar(page);
    });
  });
});

import { expect, test } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El horario con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('la tira de días se desliza en celular y caben todos en computadora', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = page.getByRole('group', { name: 'Días' });
    const dias = tira.getByRole('button');
    const ancho = await tira.evaluate((el) => el.getBoundingClientRect().width);
    const boton = await dias.first().evaluate((el) => el.getBoundingClientRect().width);
    if (esComputadora(page)) expect(boton * (await dias.count())).toBeLessThanOrEqual(ancho + 1);
    else {
      // Seis a la vista: cada botón mide (ancho − 5 huecos de 8) / 6, al menos 44 px.
      expect(boton).toBeGreaterThanOrEqual(44);
      // Solo se desliza con más de seis días (en domingo hay seis: no se desliza).
      if ((await dias.count()) > 6) expect(await tira.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    }
  });

  test('por día: la tira, las clases y, en computadora, la columna derecha y el saldo', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Días' })).toBeVisible();
    // El nombre del botón de hoy contiene lo que se ve («HOY 1»): WCAG 2.5.3.
    const hoy = page.getByRole('group', { name: 'Días' }).getByRole('button').first();
    await expect(hoy).toHaveAccessibleName(/^Hoy \d+, /);
    await expect(hoy).toContainText(/^HOY\s*\d+$/);
    await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(1).click();
    await expect(page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first()).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
      await expect(page.getByRole('heading', { name: /^Buen(os días|as tardes|as noches), Sofía\.$/ })).toBeVisible();
      await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(page.getByRole('complementary', { name: 'Menú' }).getByText(/clases? te queda/)).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('el filtro de coach deja ver solo sus clases', async ({ page }) => {
    await visit(page, '/');
    if (esComputadora(page)) {
      await page.getByRole('group', { name: 'Elegir coach' }).getByRole('button').first().click();
    } else {
      await page.getByRole('button', { name: 'Elegir coach' }).click();
      await page.getByRole('dialog').getByRole('button').filter({ hasText: /esta semana/ }).first().click();
    }
    const viendo = page.getByRole('status').filter({ hasText: 'Solo las clases de' });
    await expect(viendo).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    await viendo.getByRole('button', { name: 'Ver todas' }).click();
    await expect(viendo).toHaveCount(0);
  });

  test('Tu cuenta trae el pase con tu saldo', async ({ page }) => {
    await visit(page, '/cuenta');
    await expect(page.getByRole('link', { name: /^Tu paquete: / })).toBeVisible();
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Día o Semana se recuerda (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('Semana, y al volver sigue en Semana', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      const guardado = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver la semana' }).click();
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await guardado;
      await visit(page, '/');
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await revisarAccesibilidad(page);
      const deVuelta = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver el día' }).click();
      await deVuelta;
    });
  });
}

test.describe('El horario sin cuenta', () => {
  test('el horario, los precios y Entrar; tocar una clase lleva a Entrar', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: esComputadora(page) ? 'Precios' : 'Elige tu plan' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await expect(page.getByText('¿Primera vez en LÜMA?')).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
      await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(1).click();
    }
    await revisarAccesibilidad(page);
    await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fclase%2F/);
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });
});

test.describe('Una dirección con datos que no son de nadie', () => {
  test.use({ storageState: ALUMNA });

  test('?coach=nada&vista=x&dia=y no atenúa nada y las clases siguen con su enlace', async ({ page }) => {
    await visit(page, '/?coach=nada&vista=x&dia=y');
    await expect(page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Solo las clases de' })).toHaveCount(0);
  });
});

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
    // La tira empieza en el primer día con clases: hoy, o el siguiente si a esta hora ya no queda ninguna (el reloj no
    // genera las que ya pasaron; de noche la tira abre en mañana). La prueba no depende de la hora en que corre.
    // En los dos casos, el nombre del botón contiene lo que se ve («HOY 1», «DOM 6»): WCAG 2.5.3.
    const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
    const primero = dias.first();
    if (((await primero.getAttribute('aria-label')) ?? '').startsWith('Hoy ')) {
      await expect(primero).toHaveAccessibleName(/^Hoy \d+, /);
      await expect(primero).toContainText(/^HOY\s*\d+$/);
    } else {
      // Hoy ya no tiene clases: no sale en la tira.
      await expect(dias.filter({ hasText: /^HOY/ })).toHaveCount(0);
      await expect(primero).toHaveAccessibleName(/^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+, /);
      await expect(primero).toContainText(/^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM)\s*\d+$/);
    }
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
      await page.getByRole('menu', { name: 'Ver las clases de' }).getByRole('menuitemradio').nth(1).click();
      await expect(page).toHaveURL(/coach=/);
      await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
      await expect(page).not.toHaveURL(/coach=/);
      return;
    }
    const viendo = page.getByRole('status').filter({ hasText: 'Solo las clases de' });
    await expect(viendo).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    await viendo.getByRole('button', { name: 'Ver todas' }).click();
    await expect(viendo).toHaveCount(0);
  });

  test('el menú de coach sale de la pastilla y el día enseña solo sus clases', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora son las caritas');
    await visit(page, '/?vista=dia');
    const pastilla = page.getByRole('button', { name: 'Elegir coach' });
    await pastilla.click();
    await expect(pastilla).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('menu', { name: 'Ver las clases de' });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Escape cierra y el foco vuelve a la pastilla.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(pastilla).toBeFocused();
    await pastilla.click();
    // Tab que sale del menú lo cierra.
    await page.keyboard.press('Shift+Tab');
    await expect(menu).toHaveCount(0);
    await pastilla.click();
    const una = menu.getByRole('menuitemradio').nth(1);
    const nombre = (await una.locator('b').textContent())!;
    await una.click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Coach: ${nombre}. Cambiar` })).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    // Solo sus clases (las tarjetas visibles dicen «con <su nombre>»), o el aviso al centro si ese día no da clase.
    // Se cuentan tarjetas, no enlaces: una clase atenuada tampoco era enlace antes.
    const tarjetas = page.getByRole('main').getByText(/^con /).filter({ visible: true });
    const ajenas = tarjetas.filter({ hasNotText: nombre });
    // Su propia clase («Tu lugar») sale aunque sea de otra coach (lectura 30): solo esas pueden ser ajenas.
    const suyas = page.getByRole('main').getByText(/^Tu lugar/).filter({ visible: true });
    expect(await ajenas.count()).toBeLessThanOrEqual(await suyas.count());
    if ((await tarjetas.count()) === 0) await expect(page.getByText(`${nombre} no da clase este día.`)).toBeVisible();
    await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
    await expect(page).not.toHaveURL(/coach=/);
    await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
    await revisarAccesibilidad(page);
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

test.describe('La semana por páginas', () => {
  test.use({ storageState: ALUMNA });
  test('la semana va por páginas, con flechas', async ({ page }) => {
    await visit(page, '/?vista=semana');
    await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Los 7 días anteriores' })).toBeDisabled();
    const siguiente = page.getByRole('button', { name: 'Los 7 días que siguen' });
    // Si la ventana cabe en una sola semana, no hay a dónde ir.
    test.skip(await siguiente.isDisabled(), 'La ventana cabe en una sola semana');
    await siguiente.click();
    await expect(page.getByText('Los 7 que siguen', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/semana=1/);
    // En la última página, «Los 7 días que siguen» queda apagada; con la ventana de dos semanas, el regreso funciona.
    if (await siguiente.isDisabled()) {
      await expect(page.getByRole('button', { name: 'Los 7 días anteriores' })).toBeFocused();
      await page.getByRole('button', { name: 'Los 7 días anteriores' }).click();
      await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
      await expect(siguiente).toBeFocused();
      await siguiente.click();
    }
    // La nota solo sale si quedan días por abrir (si la última página cabe entera en la ventana).
    const sinAbrir = await page.getByRole('region', { name: 'Las clases de la semana' }).locator('.opacity-40').count();
    if (sinAbrir > 0) await expect(page.getByText(/Los días que faltan se abren \d+ días? antes de cada clase\./).filter({ visible: true })).toBeVisible();
    await revisarAccesibilidad(page);
    // La página no se queda pegada: de «Los 7 que siguen» a Día y de regreso, la semana abre otra vez en la de hoy.
    await page.getByRole('button', { name: 'Ver el día' }).click();
    await page.getByRole('button', { name: 'Ver la semana' }).click();
    await expect(page.getByText('Estos 7 días', { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/semana=/);
    // Se deja guardado «Día», como lo trae la siembra. Se espera a que se guarde (`saveScheduleViewAction` va sin esperar
    // respuesta en la pantalla): si no, la prueba que sigue con la misma cuenta abre todavía en «Ver la semana».
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
      page.getByRole('button', { name: 'Ver el día' }).click(),
    ]);
  });
});

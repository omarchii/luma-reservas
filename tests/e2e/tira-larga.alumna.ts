import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/*
 * La tira de días con más de 7 (plan de Ajustes, D1; dibujo: bloque 6, `cal6`). La larga corre solo con E2E_ABRE_DIAS=30
 * (las demás pruebas de la alumna cuentan 7 u 8 días); la de 7 o menos, sin ella.
 */
const tiraDe = (page: Page) => page.getByRole('group', { name: 'Días' });
const botonHoy = (page: Page) => page.getByRole('button', { name: 'Hoy', exact: true });
const mesArriba = (page: Page) => page.locator('[data-mes-visible]').filter({ visible: true });
const atrasDe = (page: Page) => page.getByRole('button', { name: 'Días anteriores', exact: true });
const adelanteDe = (page: Page) => page.getByRole('button', { name: 'Días que siguen', exact: true });

/** El mes que debe decir arriba: el del primer día cuyo centro pasó la orilla de la tira (como `mes6` del dibujo). */
const mesEsperado = (page: Page) =>
  tiraDe(page).evaluate((t) => {
    const orilla = t.getBoundingClientRect().left;
    const bs = Array.from(t.querySelectorAll<HTMLElement>('button[data-mes]'));
    const b = bs.find((x) => {
      const r = x.getBoundingClientRect();
      return r.left + r.width / 2 > orilla;
    });
    return (b ?? bs[bs.length - 1])?.dataset.mes ?? '';
  });

test.describe('la tira con más de 7 días', () => {
  test.skip(!process.env.E2E_ABRE_DIAS, 'Solo con E2E_ABRE_DIAS (las alumnas ven más de 7 días; se corre aparte).');
  test.use({ storageState: ALUMNA });

  test('se desliza con un día cortado en la orilla, el mes sigue lo que se ve y «Hoy» regresa', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    const dias = tira.getByRole('button');
    expect(await dias.count()).toBeGreaterThan(7);
    // Un día cortado en la orilla derecha (en computadora, bajo la máscara de 56).
    const cortado = await tira.evaluate((t) => {
      const der = t.getBoundingClientRect().right;
      return Array.from(t.querySelectorAll('button')).some((b) => {
        const r = b.getBoundingClientRect();
        return r.left < der - 4 && r.right > der + 4;
      });
    });
    expect(cortado).toBe(true);
    await expect(mesArriba(page)).toHaveText(await mesEsperado(page));
    await expect(botonHoy(page)).toBeHidden();
    // Al fondo: el mes es el de lo que se ve (con 30 días, enero) y aparece «Hoy».
    await tira.evaluate((t) => t.scrollTo({ left: t.scrollWidth }));
    await expect.poll(async () => (await mesArriba(page).textContent()) === (await mesEsperado(page))).toBe(true);
    await expect(botonHoy(page)).toBeVisible();
    await botonHoy(page).click();
    await expect(dias.first()).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => tira.evaluate((t) => t.scrollLeft)).toBeLessThan(4);
    await expect(botonHoy(page)).toBeHidden();
    // Un día lejano elegido: «Hoy» se queda a la vista.
    await dias.nth(9).click();
    await expect(dias.nth(9)).toHaveAttribute('aria-pressed', 'true');
    await expect(botonHoy(page)).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('en celular la tira se queda como hoy: seis y el séptimo cortado, sin flechas; «Hoy» junto al mes', async ({ page }) => {
    test.skip(esComputadora(page), 'Es de celular');
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    const boton = await tira.getByRole('button').first().evaluate((b) => b.getBoundingClientRect().width);
    expect(boton).toBeCloseTo(310 / 6, 0);
    await expect(adelanteDe(page)).toBeHidden();
    // «Hoy» va en el renglón del mes, a 12 de él.
    await tira.getByRole('button').nth(3).click();
    await expect(botonHoy(page)).toBeVisible();
    const [mes, hoy] = await Promise.all([mesArriba(page).boundingBox(), botonHoy(page).boundingBox()]);
    expect(Math.round(hoy!.x - (mes!.x + mes!.width))).toBe(12);
    expect(Math.abs(hoy!.y + hoy!.height / 2 - (mes!.y + mes!.height / 2))).toBeLessThanOrEqual(1);
  });

  test('en tableta la tira queda como hoy (D-58): 7 y medio, sin mes, sin «Hoy» y sin flechas', async ({ page }) => {
    test.skip(esComputadora(page), 'Los anchos de tableta se prueban con el celular');
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    expect(await tira.getByRole('button').first().evaluate((b) => b.getBoundingClientRect().width)).toBeCloseTo(464 / 7.5, 0);
    await tira.getByRole('button').nth(3).click();
    await expect(mesArriba(page)).toHaveCount(0);
    await expect(botonHoy(page)).toBeHidden();
    await expect(adelanteDe(page)).toBeHidden();
  });

  test('en computadora, flechas: la de atrás apagada al principio y la de adelante al final', async ({ page }) => {
    test.skip(!esComputadora(page), 'Las flechas son de computadora');
    await visit(page, '/?vista=dia');
    const atras = atrasDe(page);
    const adelante = adelanteDe(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    await expect(mesArriba(page)).toBeVisible();
    // Siete y medio a la vista con 10 de hueco: (ancho − 70) / 7.5.
    const [ancho, boton] = await tiraDe(page).evaluate((t) => [t.clientWidth - 4, t.querySelector('button')!.getBoundingClientRect().width]);
    expect(boton).toBeCloseTo((ancho - 70) / 7.5, 0);
    await expect(atras).toBeDisabled();
    await expect(adelante).toBeEnabled();
    await adelante.focus();
    await page.keyboard.press('Enter');
    await expect(atras).toBeEnabled();
    for (let i = 0; i < 30 && (await adelante.isEnabled()); i++) {
      await adelante.click();
      await page.waitForTimeout(350);
    }
    await expect(adelante).toBeDisabled();
    // La flecha tocada se apagó: el foco pasa a la otra.
    await expect(atras).toBeFocused();
    // La máscara sigue al llegar al final (como el dibujo).
    await expect(tiraDe(page)).toHaveCSS('mask-image', /linear-gradient/);
    // Lejos del principio, «Hoy» va antes de las caritas.
    await expect(botonHoy(page)).toBeVisible();
    const [hoy, caritas] = await Promise.all([botonHoy(page).boundingBox(), page.getByRole('group', { name: 'Elegir coach' }).filter({ visible: true }).boundingBox()]);
    expect(hoy!.x + hoy!.width).toBeLessThan(caritas!.x);
    await revisarAccesibilidad(page);
  });
});

test.describe('con 7 días o menos', () => {
  test.skip(!!process.env.E2E_ABRE_DIAS, 'Con E2E_ABRE_DIAS la tira es larga');
  test.use({ storageState: ALUMNA });

  test('se ve como siempre: sin flechas, sin «Hoy» y con el renglón de siempre', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const n = await tiraDe(page).getByRole('button').count();
    // La base de pruebas trae 8 si cae una clase el domingo de la ventana: entonces la tira ya es larga.
    test.skip(n > 7, 'Hoy la tira de la base de pruebas trae más de 7 días');
    await expect(adelanteDe(page)).toHaveCount(0);
    await expect(botonHoy(page)).toHaveCount(0);
    await expect(page.locator('[data-mes-visible]')).toHaveCount(0);
  });
});

import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, OFERTA_SIN, botonesDeLaTira, conTiraLarga, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/*
 * La tira de días larga: más de 7 botones en todos los anchos (plan de Ajustes, D1; dibujo: bloque 6, `cal6`, y bloque 14,
 * parte B, versión 1797213017-de82). Estas pruebas corren solo con E2E_ABRE_DIAS=30 (las demás pruebas de la alumna cuentan
 * 7 u 8 días); la de 7 botones o menos, sin ella.
 */
const tiraDe = (page: Page) => page.getByRole('group', { name: 'Días' });
const botonHoy = (page: Page) => page.getByRole('button', { name: 'Hoy', exact: true });
const mesArriba = (page: Page) => page.locator('[data-mes-visible]').filter({ visible: true });
const atrasDe = (page: Page) => page.getByRole('button', { name: 'Días anteriores', exact: true });
const adelanteDe = (page: Page) => page.getByRole('button', { name: 'Días que siguen', exact: true });

/**
 * El mes que debe decir arriba (bloque 14, B): el del día elegido si se ve en la tira (más de 4 px dentro de su caja); si no,
 * el del primer día cuya orilla izquierda ya está dentro de la tira.
 */
const mesEsperado = (page: Page) =>
  tiraDe(page).evaluate((t) => {
    const r = t.getBoundingClientRect();
    const bs = Array.from(t.querySelectorAll<HTMLElement>('button[data-mes]'));
    const on = bs.find((b) => b.getAttribute('aria-pressed') === 'true');
    const q = on?.getBoundingClientRect();
    if (on && q && q.right > r.left + 4 && q.left < r.right - 4) return on.dataset.mes ?? '';
    return (bs.find((b) => b.getBoundingClientRect().left >= r.left - 1) ?? bs[bs.length - 1])?.dataset.mes ?? '';
  });

/** Las capas que desvanecen las orillas de la tira: su opacidad, al terminar su efecto. */
const orilla = (page: Page, lado: 'izq' | 'der') => page.locator(`[data-tira-orilla="${lado}"]`).filter({ visible: true });

test.describe('la tira con más de 7 días', () => {
  test.skip(!process.env.E2E_ABRE_DIAS, 'Solo con E2E_ABRE_DIAS (las alumnas ven más de 7 días; se corre aparte).');
  test.use({ storageState: ALUMNA });

  test('se desliza con un día cortado en la orilla, el mes sigue lo que se ve y «Hoy» regresa', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    const dias = tira.getByRole('button');
    expect(await dias.count()).toBeGreaterThan(7);
    // Un día cortado en la orilla derecha (en computadora, bajo el desvanecido de 56).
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
    // Al fondo: hoy ya no se ve y el mes sigue a la tira (con 30 días, enero); aparece «Hoy».
    await tira.evaluate((t) => t.scrollTo({ left: t.scrollWidth }));
    await expect.poll(async () => (await mesArriba(page).textContent()) === (await mesEsperado(page))).toBe(true);
    // Y es el mes del último día, que pone el servidor (con 30 días desde el 13 de diciembre de 2026, «Enero 2027»).
    await expect(mesArriba(page)).toHaveText((await dias.last().getAttribute('data-mes')) ?? '');
    await expect(botonHoy(page)).toBeVisible();
    await botonHoy(page).click();
    await expect(dias.first()).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => tira.evaluate((t) => t.scrollLeft)).toBeLessThan(4);
    await expect(botonHoy(page)).toBeHidden();
    // Un día lejano elegido: «Hoy» se queda a la vista y el mes es el de ese día.
    await dias.nth(9).click();
    await expect(dias.nth(9)).toHaveAttribute('aria-pressed', 'true');
    await expect(botonHoy(page)).toBeVisible();
    await expect(mesArriba(page)).toHaveText((await dias.nth(9).getAttribute('data-mes')) ?? '');
    // Con el último día elegido el mes es el suyo aunque a la izquierda asomen días de otro mes; la tira regresada al
    // principio (el último ya no se ve) dice el mes de lo que se ve.
    await dias.last().evaluate((b) => (b as HTMLButtonElement).click());
    await expect(dias.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(mesArriba(page)).toHaveText((await dias.last().getAttribute('data-mes')) ?? '');
    await tira.evaluate((t) => t.scrollTo({ left: 0 }));
    await expect(mesArriba(page)).toHaveText((await dias.first().getAttribute('data-mes')) ?? '');
    await revisarAccesibilidad(page);
  });

  test('al elegir un día a la vista la tira no se mueve; uno fuera de la vista llega entero (tira6)', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    // Deslizada un poco (el ajuste de la tira la deja en el día más cercano): se anota dónde quedó.
    await tira.evaluate((t) => t.scrollTo({ left: 100 }));
    await page.waitForTimeout(400);
    const antes = await tira.evaluate((t) => Math.round(t.scrollLeft));
    expect(antes).toBeGreaterThan(24);
    // El primero que se ve entero.
    const i = await tira.evaluate((t) => {
      const r = t.getBoundingClientRect();
      return Array.from(t.querySelectorAll('button')).findIndex((b) => b.getBoundingClientRect().left >= r.left && b.getBoundingClientRect().right <= r.right);
    });
    await tira.getByRole('button').nth(i).click();
    await expect(tira.getByRole('button').nth(i)).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(300);
    expect(await tira.evaluate((t) => Math.round(t.scrollLeft))).toBe(antes);
    // Fuera de la vista: la tira lo trae (B6, «medio día»): en celular y tableta queda después de medio día del anterior y
    // su espacio de 8; en computadora, con sus flechas, pegado a los 2 de la orilla.
    await visit(page, '/?vista=dia');
    await tira.getByRole('button').nth(12).evaluate((b) => (b as HTMLButtonElement).click());
    await expect(tira.getByRole('button').nth(12)).toHaveAttribute('aria-pressed', 'true');
    const asoma = esComputadora(page) ? 2 : await tira.getByRole('button').nth(12).evaluate((b) => b.getBoundingClientRect().width / 2 + 8);
    await expect
      .poll(() => tira.evaluate((t) => Math.round(t.querySelectorAll('button')[12].getBoundingClientRect().left - t.getBoundingClientRect().left)))
      .toBe(Math.round(asoma));
  });

  test('«Hoy» con el teclado: la tira va directo al principio (sin pasar por el día viejo) y el foco al día de hoy', async ({ page }) => {
    await visit(page, '/?vista=dia');
    const tira = tiraDe(page);
    await tira.getByRole('button').nth(9).click();
    await expect(botonHoy(page)).toBeVisible();
    await botonHoy(page).focus();
    await page.waitForTimeout(300);
    // Desde aquí se anota todo lo que mueve la tira: a dónde se le pide ir (`scrollTo`/`scrollBy`) y por dónde pasa (cada
    // `scroll`). Con Next 16 el día elegido llega en una transición (replaceState): si la tira se moviera con el día viejo
    // y luego con el nuevo, saltaría dos veces y el `scrollLeft` final no lo diría.
    const inicio = await tira.evaluate((t) => {
      const w = window as unknown as { __pedidos: number[]; __pasos: number[] };
      w.__pedidos = [];
      w.__pasos = [];
      const pedir = (como: 'scrollTo' | 'scrollBy') =>
        function (this: HTMLElement, ...a: unknown[]) {
          const o = a[0];
          const left = typeof o === 'object' && o ? (o as ScrollToOptions).left : (a[0] as number);
          w.__pedidos.push(como === 'scrollBy' ? this.scrollLeft + (left ?? 0) : (left ?? this.scrollLeft));
          return (Element.prototype[como] as (...x: unknown[]) => void).apply(this, a);
        };
      t.scrollTo = pedir('scrollTo') as typeof t.scrollTo;
      t.scrollBy = pedir('scrollBy') as typeof t.scrollBy;
      t.addEventListener('scroll', () => w.__pasos.push(t.scrollLeft));
      return t.scrollLeft;
    });
    expect(inicio).toBeGreaterThan(24);
    await page.keyboard.press('Enter');
    await expect(tira.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => tira.evaluate((t) => t.scrollLeft)).toBeLessThan(4);
    // Lo que llegue tarde (el día elegido, el ajuste de la tira) también se anota.
    await page.waitForTimeout(600);
    const { pedidos, pasos } = await page.evaluate(() => {
      const w = window as unknown as { __pedidos: number[]; __pasos: number[] };
      return { pedidos: w.__pedidos, pasos: w.__pasos };
    });
    // Un solo destino: el principio (pedirlo dos veces no la mueve a otro lado).
    expect([...new Set(pedidos)]).toEqual([0]);
    // Y por el camino solo va hacia el principio: nunca regresa hacia el día viejo.
    expect(pasos.length).toBeGreaterThan(0);
    pasos.reduce((antes, ahora) => {
      expect(ahora).toBeLessThanOrEqual(antes + 0.5);
      return ahora;
    }, inicio);
    expect(pasos[pasos.length - 1]).toBeLessThan(4);
    // «Hoy» se va; el foco pasa al día de hoy (el primero) y no cae al body.
    await expect(tira.getByRole('button').first()).toBeFocused();
    await expect(botonHoy(page)).toBeHidden();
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

  test('en tableta (B1): 7 y medio, el mes con «Hoy» a su lado, sin flechas con el dedo y el día cortado desvanecido', async ({ page }) => {
    test.skip(esComputadora(page), 'Los anchos de tableta con el dedo se prueban con el celular');
    for (const ancho of [600, 768, 1023]) {
      await page.setViewportSize({ width: ancho, height: 1024 });
      await visit(page, '/?vista=dia');
      const tira = tiraDe(page);
      // La columna de 560 con 20 de orilla: la tira sale a sus orillas y cada día mide (520 − 56) / 7,5.
      expect(await tira.evaluate((t) => Math.round(t.getBoundingClientRect().width)), `${ancho}: la tira, de 560`).toBe(560);
      expect(await tira.getByRole('button').first().evaluate((b) => b.getBoundingClientRect().width)).toBeCloseTo(464 / 7.5, 0);
      await expect(adelanteDe(page)).toBeHidden();
      // Al abrir: solo a la derecha, donde hay más días.
      await expect(orilla(page, 'izq')).toHaveCSS('opacity', '0');
      await expect(orilla(page, 'der')).toHaveCSS('opacity', '1');
      await expect(mesArriba(page)).toBeVisible();
      await tira.getByRole('button').nth(3).click();
      await expect(botonHoy(page)).toBeVisible();
      const [mes, hoy] = await Promise.all([mesArriba(page).boundingBox(), botonHoy(page).boundingBox()]);
      expect(Math.round(hoy!.x - (mes!.x + mes!.width)), `${ancho}: «Hoy» a 12 del mes`).toBe(12);
      // Deslizada: de los dos lados; al final, el último día se ve entero (se quita el de la derecha).
      await tira.evaluate((t) => t.scrollTo({ left: 300 }));
      await expect(orilla(page, 'izq')).toHaveCSS('opacity', '1');
      await expect(orilla(page, 'der')).toHaveCSS('opacity', '1');
      await tira.evaluate((t) => t.scrollTo({ left: t.scrollWidth }));
      await expect(orilla(page, 'der')).toHaveCSS('opacity', '0');
    }
  });

  test('en tableta con ratón (B1): las flechas, y la tira entre ellas con días de 48 a 768', async ({ page }) => {
    test.skip(!esComputadora(page), 'Con ratón: la computadora en una ventana angosta');
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/?vista=dia');
    await expect(atrasDe(page)).toBeVisible();
    await expect(atrasDe(page)).toBeDisabled();
    await expect(adelanteDe(page)).toBeEnabled();
    expect(await tiraDe(page).getByRole('button').first().evaluate((b) => Math.round(b.getBoundingClientRect().width))).toBe(48);
    const [a, t, d] = await Promise.all([atrasDe(page).boundingBox(), tiraDe(page).boundingBox(), adelanteDe(page).boundingBox()]);
    expect([Math.round(t!.x - (a!.x + a!.width)), Math.round(d!.x - (t!.x + t!.width))], 'a 10 de cada flecha').toEqual([10, 10]);
    // Las flechas quedan dentro de la columna de 520.
    expect([a!.x, d!.x + d!.width]).toEqual([124, 644]);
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
    // Al final, el desvanecido de la derecha se quita (B5) y el de la izquierda sale si un día queda rebanado en esa orilla.
    await expect(orilla(page, 'der')).toHaveCSS('opacity', '0');
    const rebanado = await tiraDe(page).evaluate((t) => {
      const izq = t.getBoundingClientRect().left;
      const b = Array.from(t.querySelectorAll('button')).find((x) => x.getBoundingClientRect().right > izq + 1);
      return !!b && b.getBoundingClientRect().left < izq - 1;
    });
    await expect(orilla(page, 'izq')).toHaveCSS('opacity', rebanado ? '1' : '0');
    // Lejos del principio, «Hoy» va antes de las caritas.
    await expect(botonHoy(page)).toBeVisible();
    const [hoy, caritas] = await Promise.all([botonHoy(page).boundingBox(), page.getByRole('group', { name: 'Elegir coach' }).filter({ visible: true }).boundingBox()]);
    expect(hoy!.x + hoy!.width).toBeLessThan(caritas!.x);
    await revisarAccesibilidad(page);
  });
  test('en computadora con la letra al 150 % (B2): dos renglones, «Hoy» a 1 rem de las caritas y la tira de 5 días y medio', async ({ page }) => {
    test.skip(!esComputadora(page), 'Es de computadora');
    await visit(page, '/?vista=dia');
    await page.addStyleTag({ content: 'html{font-size:150%!important}' });
    const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
    for (const w of [1024, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await tiraDe(page).getByRole('button').nth(3).click();
      await expect(renglon, `${w}: en dos renglones`).toHaveAttribute('data-dos-renglones', 'true');
      await expect(botonHoy(page)).toBeVisible();
      const [hoy, caritas, h] = await Promise.all([
        botonHoy(page).boundingBox(),
        renglon.getByRole('group', { name: 'Elegir coach' }).boundingBox(),
        renglon.getByRole('heading', { name: 'Horario' }).boundingBox(),
      ]);
      // 16 a letra normal: 24 con la letra al 150 % (el dibujo crece todo; aquí va en rem).
      expect(Math.round(caritas!.x - (hoy!.x + hoy!.width)), `${w}: «Hoy» a 1 rem de las caritas`).toBe(24);
      expect(Math.abs(hoy!.y + hoy!.height / 2 - (h!.y + h!.height / 2)), `${w}: en el renglón de «Horario»`).toBeLessThanOrEqual(2);
      const [ancho, boton] = await tiraDe(page).evaluate((t) => [t.clientWidth - 4, t.querySelector('button')!.getBoundingClientRect().width]);
      // Bajo 22 rem, 5 y medio (cada día no baja de 40); a 1440, 7 y medio. Los huecos van en rem: 15 con la letra al 150 %.
      if (ancho + 4 < 22 * 24) expect(boton, `${w}: 5 días y medio`).toBeCloseTo((ancho - 5 * 15) / 5.5, 0);
      else expect(boton, `${w}: 7 días y medio`).toBeCloseTo((ancho - 7 * 15) / 7.5, 0);
      expect(boton).toBeGreaterThanOrEqual(40);
    }
  });
  test('en tableta con la letra al 150 % (B2): siguen siete días y medio, con los huecos de 12', async ({ page }) => {
    test.skip(esComputadora(page), 'Los anchos de tableta con el dedo se prueban con el celular');
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/?vista=dia');
    await page.addStyleTag({ content: 'html{font-size:150%!important}' });
    const [adentro, hueco, boton] = await tiraDe(page).evaluate((t) => {
      const e = getComputedStyle(t);
      return [t.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight), parseFloat(e.columnGap), t.querySelector('button')!.getBoundingClientRect().width];
    });
    expect(hueco).toBe(12);
    expect(boton).toBeCloseTo((adentro - 7 * hueco) / 7.5, 0);
  });
});

test.describe('la tira con más de 7 días, con el aviso del lugar liberado', () => {
  test.skip(!process.env.E2E_ABRE_DIAS, 'Solo con E2E_ABRE_DIAS (30 días abiertos)');
  test.use({ storageState: OFERTA_SIN });

  // B, «Efectos»: en celular y tableta el mes (con «Hoy») y la vista salen del lector y del toque al terminar de apagarse; el
  // título solo queda transparente (al cerrar la ventana del lugar el foco va a él, 4c).
  test('en celular y tableta, el mes y la vista quedan escondidos y el título solo transparente', async ({ page }) => {
    test.skip(esComputadora(page), 'Celular y tableta');
    for (const ancho of [390, 768]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
      await visit(page, '/?vista=dia');
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar y decidir después' }).click();
      await expect(page.locator('[data-aviso-oferta]')).toBeVisible();
      const renglon = page.locator('[data-titulo-horario]').filter({ visible: true });
      await expect(renglon, `${ancho}: con la tira`).toHaveAttribute('data-tira', '');
      await expect(renglon.locator('p[data-apaga-con-aviso~="flota"]'), `${ancho}: el mes, fuera del lector`).toHaveCSS('visibility', 'hidden');
      await expect(renglon.locator('[data-apaga-con-aviso~="vista-tira"]'), `${ancho}: la vista, fuera del lector`).toHaveCSS('visibility', 'hidden');
      await expect(renglon.locator('div[data-apaga-con-aviso="flota-cel"]'), `${ancho}: el título, transparente`).toHaveCSS('opacity', '0');
      await expect(renglon.getByRole('heading').first(), `${ancho}: el título, en el lector`).toHaveCSS('visibility', 'visible');
    }
  });
});

test.describe('con 7 botones o menos', () => {
  // Lo dicen los datos (horario.json), no la pantalla: la base de siempre trae 8 botones si hoy tiene clases (la clase del
  // domingo de la ventana) y 7 en domingo o si se preparó pasada la última clase del día. Con E2E_ABRE_DIAS, 30.
  test.skip(conTiraLarga(), 'Con la base de prueba de hoy la tira trae más de 7 botones');
  test.use({ storageState: ALUMNA });

  test('se ve como siempre: sin flechas, sin «Hoy» y con el renglón de siempre', async ({ page }) => {
    await visit(page, '/?vista=dia');
    await expect(tiraDe(page).getByRole('button')).toHaveCount(botonesDeLaTira());
    // En computadora, el rango de fechas y no el mes.
    if (esComputadora(page)) await expect(page.locator('[data-titulo-horario]').filter({ visible: true }).locator('p').first()).toHaveText(/–/);
    await expect(adelanteDe(page)).toHaveCount(0);
    await expect(botonHoy(page)).toHaveCount(0);
    await expect(page.locator('[data-mes-visible]')).toHaveCount(0);
  });
});

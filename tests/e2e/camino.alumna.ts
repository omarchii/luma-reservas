import { expect, test, type Page, type Request } from '@playwright/test';
import { ANCHOS, auth2d, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

// Tu camino, Todas mis clases y la meta lograda (2d, tarea 15). `camino` (los dos anchos, solo mira) tiene 27 clases
// tomadas en unos tres meses y ninguna meta por celebrar; cada `meta-<cierre>-<ancho>` tiene su primera clase y la meta
// de 1 por celebrar, y su prueba la cierra de un modo (scripts/e2e-prepare.ts).

/** Las llamadas a `metaVistaAction` (la acción manda `{ n }`). */
function cuentaVistas(page: Page) {
  const vistas: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.headers()['next-action'] && /"n":\d+/.test(r.postData() ?? '')) vistas.push(r.postData()!);
  });
  return vistas;
}

/** La ventana de la meta de 1, abierta encima de la pantalla. */
async function laMeta(page: Page) {
  const ventana = page.getByRole('dialog', { name: 'Tomaste tu primera clase, Sofía.' });
  await expect(ventana).toBeVisible();
  await expect(ventana.getByText('Meta lograda')).toBeVisible();
  await expect(ventana.getByText('Aquí empieza tu camino. La que sigue: 10.')).toBeVisible();
  await expect(ventana.getByText('Tu sello guarda esta clase')).toBeVisible();
  return ventana;
}

/** Ya la vio: al recargar no vuelve a salir, y la acción se llamó una sola vez. */
async function yaNoSale(page: Page, vistas: string[]) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => vistas.length).toBe(1);
  await page.waitForTimeout(500);
  expect(vistas).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
  await page.waitForTimeout(800);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.describe('Tu camino', () => {
  test.use({ storageState: auth2d('camino') });

  test('los sellos, Mes a mes, Lo tuyo y La última', async ({ page }) => {
    await visit(page, '/mis-clases/camino');
    await expect(page.getByRole('heading', { level: 1, name: '27 clases' })).toBeVisible();
    // En enero, la primera clase queda en el año pasado y la app dice el año: «Desde el 4 de septiembre de 2026.».
    await expect(page.getByText(/^Desde el \d+ de [a-z]+( de \d{4})?\.$/)).toBeVisible();
    const sellos = page.getByRole('region', { name: 'Tus sellos' });
    await expect(sellos.getByText('3 de 6')).toBeVisible();
    await expect(sellos.getByRole('listitem')).toHaveCount(6);
    await expect(sellos.getByRole('listitem').filter({ hasText: 'Meta de 25 clases, lograda' })).toHaveCount(1);
    await expect(sellos.getByRole('listitem').nth(3)).toContainText('Faltan 23');
    await expect(sellos.getByRole('listitem').nth(3)).toContainText('el que sigue');
    await expect(page.getByRole('region', { name: 'Mes a mes' }).getByRole('img')).toHaveAttribute('aria-label', /^([a-z]{3} \d+, ){2,5}[a-z]{3} \d+$/);
    const tuyo = page.getByRole('region', { name: 'Lo tuyo' }).filter({ visible: true });
    await expect(tuyo.getByText('Tu coach')).toBeVisible();
    await expect(tuyo.getByText('El 3')).toBeVisible();
    await expect(tuyo.getByText('Lunes y miércoles, 7:00 PM')).toBeVisible();
    await expect(page.getByRole('region', { name: 'La última' }).filter({ visible: true })).toBeVisible();
    // Hija de Mis clases (D-32): sin campana, la ✕ en su lugar en los dos anchos; en computadora, además, la liga de arriba.
    await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Regresar a Mis clases' })).toHaveAttribute('href', '/mis-clases');
    if (esComputadora(page)) await expect(page.getByRole('main').getByRole('link', { name: 'Mis clases', exact: true })).toHaveAttribute('href', '/mis-clases');
    await revisarAccesibilidad(page);
  });

  test('los seis sellos van en fila solo si les cabe su aire; si no, tres y tres', async ({ page }) => {
    test.skip(!esComputadora(page), 'En celular siempre van tres y tres');
    for (const [ancho, porFila] of [[1024, 3], [1280, 6], [1440, 6]] as const) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await visit(page, '/mis-clases/camino');
      const sellos = page.getByRole('region', { name: 'Tus sellos' }).getByRole('listitem');
      await expect(sellos).toHaveCount(6);
      const cajas = await sellos.evaluateAll((lis) => lis.map((li) => li.getBoundingClientRect()).map((r) => ({ izq: r.left, der: r.right, arriba: Math.round(r.top) })));
      expect(cajas.filter((c) => c.arriba === cajas[0].arriba), `${ancho}`).toHaveLength(porFila);
      // Cada columna le deja al sello de 84 px al menos medio px por lado (el dibujo, a 1280: columnas de 87).
      for (const c of cajas) expect(c.der - c.izq, `${ancho}`).toBeGreaterThanOrEqual(85);
    }
  });

  test('Todas mis clases: dos meses al abrir y «Ver meses anteriores» suma uno', async ({ page }) => {
    // Al cambiar de página, la campana pide sus avisos (una acción del servidor): se espera a que termine la de Todas mis
    // clases, y a que no quede ninguna en camino, antes de contar; si no, cae dentro de la cuenta de «Ver meses anteriores».
    const enVuelo = new Set<Request>();
    let enLista = 0;
    const esAccion = (r: Request) => r.method() === 'POST' && !!r.headers()['next-action'];
    page.on('request', (r) => {
      if (esAccion(r)) enVuelo.add(r);
    });
    const termina = (r: Request) => {
      if (!enVuelo.delete(r)) return;
      if (new URL(r.url()).pathname === '/mis-clases/camino/lista') enLista++;
    };
    page.on('requestfinished', termina);
    page.on('requestfailed', termina);
    await visit(page, '/mis-clases/camino');
    await page.getByRole('link', { name: 'Ver todas mis clases' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/mis-clases\/camino\/lista$/);
    await expect(page.getByRole('heading', { level: 1, name: '27 clases tomadas' })).toBeVisible();
    const meses = page.getByRole('main').getByRole('region');
    await expect(meses).toHaveCount(2);
    await expect(meses.first().getByRole('listitem').first()).toContainText(/Reformer \d/);
    await expect.poll(() => enLista > 0 && enVuelo.size === 0).toBe(true);
    // Y que la página ya la tenga en su cuenta (la acción va a la misma dirección, sin `?_rsc=`).
    const accionContada = () =>
      page.evaluate(() =>
        performance.getEntriesByType('resource').some((e) => {
          const u = new URL(e.name);
          return u.pathname === '/mis-clases/camino/lista' && !u.search;
        }),
      );
    await expect.poll(accionContada).toBe(true);
    const antes = await page.evaluate(() => performance.getEntriesByType('resource').length);
    await page.getByRole('button', { name: 'Ver meses anteriores' }).click();
    await expect(meses).toHaveCount(3);
    // Se resuelve en la pantalla: no va al servidor.
    expect(await page.evaluate(() => performance.getEntriesByType('resource').length)).toBe(antes);
    const total = await meses.evaluateAll((s) => s.reduce((n, x) => n + x.querySelectorAll('li').length, 0));
    if (total < 27) await expect(page.getByRole('button', { name: 'Ver meses anteriores' })).toBeVisible();
    else await expect(page.getByRole('button', { name: 'Ver meses anteriores' })).toHaveCount(0);
    await revisarAccesibilidad(page);
    // Regresa a Tu camino con la ✕ (D-32: en el lugar de la campana, en los dos anchos); en computadora, también la liga de arriba.
    await expect(page.locator('[aria-label^="Tus avisos"]').filter({ visible: true })).toHaveCount(0);
    if (esComputadora(page)) await expect(page.getByRole('main').getByRole('link', { name: 'Tu camino', exact: true })).toHaveAttribute('href', '/mis-clases/camino');
    await page.getByRole('link', { name: 'Regresar a Tu camino' }).click();
    await expect(page).toHaveURL(/\/mis-clases\/camino$/);
  });

  test('la línea de Tu camino en Mis clases lleva a Tu camino', async ({ page }) => {
    await visit(page, '/mis-clases');
    await page.getByRole('link', { name: /Ver mi camino/ }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/mis-clases\/camino$/);
    await expect(page.getByRole('heading', { level: 1, name: '27 clases' })).toBeVisible();
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La meta lograda (${ancho})`, () => {
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test.describe('con «Seguir»', () => {
      test.use({ storageState: auth2d(`meta-seguir-${ancho}`) });
      test('sale una vez y «Seguir» la cierra', async ({ page }, info) => {
        suAncho(info.project.name);
        const vistas = cuentaVistas(page);
        await visit(page, '/mis-clases');
        const ventana = await laMeta(page);
        if (!esComputadora(page)) {
          // En celular ocupa toda la pantalla.
          const caja = await ventana.boundingBox();
          expect(caja).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
          // La ✕, a 12 de las orillas: de la pantalla en celular y, en tableta, de la columna de 560 (D-60: de 104 a 664).
          const equis = async () => (await ventana.getByRole('button', { name: 'Cerrar' }).boundingBox())!;
          expect(await equis()).toMatchObject({ x: 390 - 12 - 44, y: 12 });
          await page.setViewportSize({ width: 768, height: 1024 });
          await expect.poll(async () => (await equis()).x).toBe(664 - 12 - 44);
          await page.setViewportSize({ width: 390, height: 844 });
        } else expect((await ventana.boundingBox())?.width).toBe(560);
        await expect(ventana.getByRole('button', { name: 'Cerrar' })).toBeVisible();
        await revisarAccesibilidad(page);
        await ventana.getByRole('button', { name: 'Seguir' }).click();
        await expect(page).toHaveURL(/\/mis-clases$/);
        await yaNoSale(page, vistas);
      });
    });

    test.describe('con la ✕', () => {
      test.use({ storageState: auth2d(`meta-cerrar-${ancho}`) });
      test('la ✕ la cierra y no vuelve a salir', async ({ page }, info) => {
        suAncho(info.project.name);
        const vistas = cuentaVistas(page);
        await visit(page, '/mis-clases');
        const ventana = await laMeta(page);
        await ventana.getByRole('button', { name: 'Cerrar' }).click();
        await yaNoSale(page, vistas);
      });
    });

    test.describe('con Escape', () => {
      test.use({ storageState: auth2d(`meta-escape-${ancho}`) });
      test('Escape la cierra y no vuelve a salir', async ({ page }, info) => {
        suAncho(info.project.name);
        const vistas = cuentaVistas(page);
        await visit(page, '/');
        await laMeta(page);
        await page.keyboard.press('Escape');
        await yaNoSale(page, vistas);
      });
    });

    test.describe('con «Ver mi camino»', () => {
      test.use({ storageState: auth2d(`meta-camino-${ancho}`) });
      test('«Ver mi camino» la cierra y lleva a Tu camino', async ({ page }, info) => {
        suAncho(info.project.name);
        const vistas = cuentaVistas(page);
        await visit(page, '/mis-clases');
        const ventana = await laMeta(page);
        await ventana.getByRole('link', { name: 'Ver mi camino' }).click();
        await expect(page).toHaveURL(/\/mis-clases\/camino$/);
        await expect(page.getByRole('heading', { level: 1, name: '1 clase' })).toBeVisible();
        await expect(page.getByText('Tu primera clase fue el')).toBeVisible();
        await yaNoSale(page, vistas);
      });
    });
  });
}

test.describe('La meta lograda (compu), tocando afuera', () => {
  test.use({ storageState: auth2d('meta-afuera-compu') });
  test('tocar afuera la cierra y no vuelve a salir', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'En celular ocupa la pantalla: no hay afuera');
    const vistas = cuentaVistas(page);
    await visit(page, '/mis-clases');
    await laMeta(page);
    await page.mouse.click(40, 450);
    await yaNoSale(page, vistas);
  });
});

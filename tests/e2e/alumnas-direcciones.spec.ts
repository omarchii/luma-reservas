import { expect, test, type Page } from '@playwright/test';
import { ALUMNAS_E2E, COACH, DUENA, RECEPCION, datosAlumnas, enAlumnas, visit } from './helpers';

// La dirección de Alumnas (spec 7; parte 2, sección 4; contrato con el Inicio). Las vistas aún están vacías: se mira su
// marca (`data-vista`, `data-filtro`, `data-alumna`), que cada tarea conserva. Abrir una ficha **desde la lista** no se
// puede probar aquí (la lista está vacía hasta la 6): lo prueba la 6.
const lista = (page: Page) => page.locator('[data-vista="lista"]');
const ficha = (page: Page) => page.locator('[data-vista="ficha"]');
const cerrarConLaX = (page: Page) => page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' });

/** El gesto de regresar (plan de la 3d: desde 24 px o menos de la orilla, 72 o más a la derecha, casi recto). */
async function deslizarParaRegresar(page: Page) {
  await page.evaluate(() => {
    const toque = (x: number) => new Touch({ identifier: 1, target: document.body, clientX: x, clientY: 400 });
    const lanza = (tipo: string, x: number, sigue: boolean) =>
      window.dispatchEvent(new TouchEvent(tipo, { touches: sigue ? [toque(x)] : [], changedTouches: [toque(x)], bubbles: true }));
    lanza('touchstart', 10, true);
    lanza('touchmove', 120, true);
    lanza('touchend', 160, false);
  });
}

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('Alumnas sale en el menú y abre la lista con «Todas»', async ({ page }) => {
    await visit(page, '/panel');
    await page.getByRole('link', { name: 'Alumnas', exact: true }).first().click();
    await expect(page).toHaveURL(/\/panel\/alumnas$/);
    await expect(lista(page)).toHaveAttribute('data-filtro', 'todas');
  });

  test('la entrada del Inicio abre ese filtro; uno que no existe abre «Todas»', async ({ page }) => {
    await visit(page, enAlumnas({ filtro: 'sin_clases' }));
    await expect(lista(page)).toHaveAttribute('data-filtro', 'sin_clases');
    await visit(page, '/panel/alumnas?filtro=nada');
    await expect(lista(page)).toHaveAttribute('data-filtro', 'todas');
  });

  test('?alumna=<id> abre su ficha: «dónde estás» en computadora, la ✕ en celular', async ({ page }, info) => {
    const d = datosAlumnas();
    await visit(page, enAlumnas({ alumna: d.ficha.completa.id }));
    await expect(ficha(page)).toHaveAttribute('data-alumna', d.ficha.completa.id);
    await expect(lista(page)).toBeAttached(); // la lista se queda montada
    if (info.project.name === 'telefono') await expect(cerrarConLaX(page)).toBeVisible();
    else await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toContainText(d.ficha.completa.nombre.split(' ')[0]);
  });

  test('una ficha que no es de una alumna deja solo la lista', async ({ page }) => {
    await visit(page, enAlumnas({ alumna: 'NoEsUnaAlumna123' }));
    await expect(lista(page)).toHaveAttribute('data-filtro', 'todas');
    await expect(ficha(page)).toHaveCount(0);
  });

  test('llegando directo a una ficha, cerrarla deja la lista con su filtro y su búsqueda, y Atrás no la vuelve a abrir', async ({ page }, info) => {
    const d = datosAlumnas();
    const q = ALUMNAS_E2E.lista.busqueda;
    await visit(page, '/panel');
    await visit(page, enAlumnas({ filtro: 'sin_venir', q, alumna: d.lista.ids.sinVenir }));
    await expect(ficha(page)).toHaveAttribute('data-alumna', d.lista.ids.sinVenir);
    // En celular, la ✕; en computadora, el primer paso de «dónde estás». Los dos llaman `cerrarFicha`: `visit` entra con la
    // dirección escrita (la pila de la 3d empieza de cero), así que no hay pantalla anterior del panel y va a la lista
    // (`replace`). Que la ✕ regrese a la clase de donde vino (D-56) lo prueba la 15, con «Su ficha».
    if (info.project.name === 'telefono') await cerrarConLaX(page).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Alumnas', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/alumnas\\?filtro=sin_venir&q=${q}$`));
    await expect(ficha(page)).toHaveCount(0);
    await expect(lista(page)).toHaveAttribute('data-filtro', 'sin_venir');
    await page.goBack();
    await expect(page).toHaveURL(/\/panel$/);
  });

  test('en celular, el gesto de regresar cierra la ficha y deja la lista', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'El gesto es de celular');
    const d = datosAlumnas();
    await visit(page, enAlumnas({ filtro: 'nuevas', alumna: d.ficha.completa.id }));
    await expect(ficha(page)).toHaveAttribute('data-alumna', d.ficha.completa.id);
    await deslizarParaRegresar(page);
    await expect(page).toHaveURL(/\/panel\/alumnas\?filtro=nuevas$/);
    await expect(ficha(page)).toHaveCount(0);
  });

  test('en computadora la columna de la ficha baja por su cuenta: una ficha alta se ve entera sin llegar al final de la lista', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'La ficha junto a la lista es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, enAlumnas({ alumna: datosAlumnas().ficha.completa.id }));
    // Las vistas aún están vacías (miden 0 de alto): la columna está, y se ve en cuanto tiene algo (abajo).
    await expect(page.getByRole('complementary', { name: 'La ficha' })).toBeAttached();
    // La columna que baja por su cuenta va dentro del `<aside>` de `ConLado` (que se estira con la lista): la marca
    // `data-columna="ficha"` (alumnas-vista.tsx).
    const columna = page.locator('[data-columna="ficha"]');
    // Una lista y una ficha largas de mentira (las de verdad las llenan la 6, la 7 y la 8), y la lista bajada hasta la mitad.
    await lista(page).evaluate((el) => {
      const larga = document.createElement('div');
      larga.style.height = '4000px';
      larga.innerHTML = '<i data-mitad="si" style="display:block;margin-top:2000px;height:1px"></i>';
      el.append(larga);
    });
    await columna.evaluate((el) => {
      const alta = document.createElement('div');
      alta.style.height = '2000px';
      alta.dataset.final = 'si';
      el.append(alta);
    });
    await expect(columna).toBeVisible();
    await page.locator('[data-mitad="si"]').scrollIntoViewIfNeeded();
    const caja = (await columna.boundingBox())!;
    expect(caja.y).toBeGreaterThanOrEqual(0);
    expect(caja.y + caja.height).toBeLessThanOrEqual(800); // fija y dentro de la ventana
    // Nada fijo del armazón la tapa arriba.
    expect(await columna.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 4)); })).toBe(true);
    await columna.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    const final = (await page.locator('[data-final="si"]').boundingBox())!;
    expect(final.y + final.height).toBeLessThanOrEqual(800); // su final se alcanza dentro de la columna
  });

  test('Atrás del navegador quita la ficha y deja la lista como estaba', async ({ page }) => {
    const d = datosAlumnas();
    await visit(page, enAlumnas({ filtro: 'en_pausa' }));
    await visit(page, enAlumnas({ filtro: 'en_pausa', alumna: d.ficha.completa.id }));
    await page.goBack();
    await expect(page).toHaveURL(/\/panel\/alumnas\?filtro=en_pausa$/);
    await expect(ficha(page)).toHaveCount(0);
    await expect(lista(page)).toHaveAttribute('data-filtro', 'en_pausa');
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });

  test('ve Alumnas en su menú y su lista', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('link', { name: 'Alumnas', exact: true }).first()).toBeAttached();
    await visit(page, enAlumnas());
    await expect(lista(page)).toHaveAttribute('data-filtro', 'todas');
  });
});

test.describe('Coach', () => {
  test.use({ storageState: COACH });

  test('no ve Alumnas: no está en su menú y la dirección da «Sin acceso»', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('link', { name: 'Alumnas', exact: true })).toHaveCount(0);
    await visit(page, enAlumnas({ alumna: datosAlumnas().ficha.completa.id }));
    await expect(lista(page)).toHaveCount(0);
    await expect(ficha(page)).toHaveCount(0);
  });
});

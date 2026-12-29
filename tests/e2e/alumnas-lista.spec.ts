import { expect, test, type Page } from '@playwright/test';
import { ALUMNAS_E2E, DUENA, RECEPCION, datosAlumnas, enAlumnas, revisarAccesibilidad, visit } from './helpers';

const Q = ALUMNAS_E2E.lista.busqueda;
const lista = (page: Page) => page.locator('[data-vista="lista"]');
const fila = (page: Page, nombre: string) => lista(page).getByRole('link', { name: new RegExp(`^${nombre}(,|$)`) });
const botonFiltros = (page: Page) => lista(page).getByRole('button', { name: /^(Todas las alumnas|Sin clases|Vencen pronto|Sin venir|No han vuelto|Solo su muestra|En pausa|Nuevas), / });
const opciones = (page: Page) => page.getByRole('group', { name: 'Cuáles ver' });
const cuantas = (n: number) => (n === 1 ? '1 alumna' : `${n} alumnas`);
const NOMBRE = { todas: 'Todas', sin_clases: 'Sin clases', vencen_pronto: 'Vencen pronto', sin_venir: 'Sin venir', no_han_vuelto: 'No han vuelto', solo_muestra: 'Solo su muestra', en_pausa: 'En pausa', nuevas: 'Nuevas' } as const;
// Los mismos tres textos de la seña (`senaDeAlumna`, tarea 5): con 1, «Vence mañana».
const vence = (n: number) => (n <= 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Vence en ${n} días`);

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('las siete de prueba, cada una con su seña (una sola)', async ({ page }) => {
    const d = datosAlumnas().lista;
    const L = ALUMNAS_E2E.lista;
    await visit(page, enAlumnas({ q: Q }));
    await expect(lista(page).getByRole('link')).toHaveCount(d.cuentas.todas);
    // Al buscar no está el botón de filtros: arriba, cuántas con lo buscado; y arriba del título el total del estudio, también
    // llegando ya con la búsqueda (lo da el servidor, `total`; Fable 3).
    await expect(botonFiltros(page)).toHaveCount(0);
    await expect(lista(page).getByRole('heading', { name: `${cuantas(d.cuentas.todas)} con «${Q}»` })).toBeVisible();
    await expect(lista(page).getByText(/^\d+ alumnas$/)).toBeVisible();
    await expect(lista(page).getByText('El estudio', { exact: true })).toHaveCount(0);
    const senas: [string, string | null][] = [
      [L.soloMuestra, 'Solo su muestra'], [L.sinClases, 'Sin clases'], [L.vencenPronto, vence(d.venceEn)], [L.sinVenir, `Sin venir ${d.sinVenir} días`],
      [L.enPausa, 'En pausa'], [L.nueva, 'Nueva'], [L.sinSena, null],
    ];
    for (const [nombre, sena] of senas) {
      const marca = fila(page, nombre).locator('[data-sena]:visible');
      if (sena === null) await expect(marca).toHaveCount(0);
      else {
        await expect(marca).toHaveCount(1);
        await expect(marca).toHaveText(sena);
      }
    }
    await revisarAccesibilidad(page);
  });

  test('dentro de un filtro, cada renglón lleva la seña de ese filtro (en «Sin venir», «Sin venir N días»)', async ({ page }) => {
    await visit(page, enAlumnas({ filtro: 'sin_venir' }));
    const marcas = lista(page).locator('[data-sena]:visible');
    await expect(marcas.first()).toBeVisible();
    const textos = await marcas.allTextContents();
    expect(textos.length).toBeGreaterThan(0);
    for (const t of textos) expect(t).toMatch(/^Sin venir \d+ días?$/);
    await visit(page, enAlumnas({ filtro: 'vencen_pronto' }));
    await expect(lista(page).locator('[data-sena]:visible').first()).toBeVisible();
    for (const t of await lista(page).locator('[data-sena]:visible').allTextContents()) expect(t).toMatch(/^Vence (hoy|mañana|en \d+ días)$/);
  });

  test('el botón de filtros: los ocho con cuántas, elegir uno, «Ver todas»; Atrás no los recorre', async ({ page }, info) => {
    // Sin búsqueda (al buscar el botón se esconde): las cuentas son de toda la base, así que se leen de las opciones.
    await visit(page, '/panel');
    await visit(page, enAlumnas({}));
    await botonFiltros(page).click();
    if (info.project.name === 'telefono') {
      await expect(page.getByRole('dialog').getByRole('heading', { name: '¿A quiénes quieres ver?' })).toBeVisible();
    } else {
      // En computadora se despliega debajo del botón, no al centro.
      const b = (await botonFiltros(page).boundingBox())!;
      const g = (await opciones(page).boundingBox())!;
      expect(g.y).toBeGreaterThan(b.y + b.height);
      expect(Math.abs(g.x - b.x)).toBeLessThan(40);
      // Aunque no quepan los ocho en 720 de alto, no se sale de la pantalla: se recorre por dentro hasta la última.
      const d = (await page.getByRole('dialog', { name: '¿A quiénes quieres ver?' }).boundingBox())!;
      expect(d.y + d.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      const ultima = opciones(page).getByRole('button').last();
      await ultima.scrollIntoViewIfNeeded();
      await expect(ultima).toBeInViewport({ ratio: 1 });
    }
    const nombres = await opciones(page).getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
    expect(nombres).toHaveLength(8);
    (Object.keys(NOMBRE) as (keyof typeof NOMBRE)[]).forEach((f, i) => {
      expect(nombres[i].startsWith(`${NOMBRE[f]}. `)).toBe(true);
      expect(nombres[i]).toMatch(/\. \d+ alumnas?$/);
    });
    const deSinVenir = nombres[3].match(/\. (\d+ alumnas?)$/)![1];
    await opciones(page).getByRole('button', { name: /^Sin venir\./ }).click();
    await expect(page).toHaveURL(/filtro=sin_venir/);
    await expect(opciones(page)).toBeHidden();
    await expect(lista(page)).toHaveAttribute('data-filtro', 'sin_venir');
    await expect(botonFiltros(page)).toHaveAccessibleName(`Sin venir, ${deSinVenir}`);
    await expect(lista(page).getByRole('link')).toHaveCount(Number(deSinVenir.split(' ')[0]));
    await lista(page).getByRole('button', { name: 'Ver todas' }).click();
    await expect(page).not.toHaveURL(/filtro=/);
    await expect(lista(page)).toHaveAttribute('data-filtro', 'todas');
    // Filtros y búsqueda cambian cómo se ve la lista (replace): Atrás sale de Alumnas.
    await page.goBack();
    await expect(page).not.toHaveURL(/\/panel\/alumnas/);
  });

  test('buscar suelta el filtro mientras se busca (entre todas, sin el botón) y al borrar vuelve; el antetítulo dice el total', async ({ page }) => {
    const d = datosAlumnas().lista;
    await visit(page, enAlumnas({ filtro: 'en_pausa' }));
    const total = await lista(page).locator('header p').first().textContent();
    expect(total).toMatch(/^\d+ alumnas?$/i);
    const caja = lista(page).getByRole('searchbox', { name: 'Buscar a una alumna' });
    await caja.fill(Q);
    await expect(page).toHaveURL(new RegExp(`filtro=en_pausa&q=${Q}`));
    await expect(lista(page).getByRole('heading', { name: `${cuantas(d.cuentas.todas)} con «${Q}»` })).toBeVisible();
    await expect(lista(page).getByRole('link')).toHaveCount(d.cuentas.todas); // las siete, no solo la que está en pausa
    await expect(botonFiltros(page)).toHaveCount(0);
    await expect(lista(page).getByRole('button', { name: 'Ver todas' })).toHaveCount(0);
    await expect(lista(page).locator('header p').first()).toHaveText(total!);
    await caja.fill('');
    await expect(page).not.toHaveURL(/q=/);
    await expect(page).toHaveURL(/filtro=en_pausa/);
    await expect(botonFiltros(page)).toHaveAccessibleName(/^En pausa, /);
  });

  test('buscar al escribir: la dirección cambia sola, sin Atrás; sin resultados lo dice y ofrece darla de alta', async ({ page }) => {
    const d = datosAlumnas().lista;
    await visit(page, '/panel');
    await visit(page, enAlumnas({}));
    const caja = lista(page).getByRole('searchbox', { name: 'Buscar a una alumna' });
    await caja.fill(Q);
    await expect(page).toHaveURL(new RegExp(`q=${Q}`));
    await expect(lista(page).getByRole('link')).toHaveCount(d.cuentas.todas);
    await caja.fill('zzz nadie');
    await expect(page).toHaveURL(/q=zzz/);
    await expect(lista(page).getByRole('heading', { name: 'No hay nadie con «zzz nadie»' })).toBeVisible();
    await expect(lista(page).getByText('Prueba con su apellido o con su teléfono.')).toBeVisible();
    await expect(lista(page).getByRole('button', { name: /^Es una alumna nueva/ })).toBeVisible();
    await caja.fill('');
    await expect(page).not.toHaveURL(/q=/);
    await expect(caja).toHaveValue('');
    await page.goBack();
    await expect(page).not.toHaveURL(/\/panel\/alumnas/);
  });

  test('tocar a una alumna abre su ficha, la recuerda y en computadora queda marcada', async ({ page }, info) => {
    const d = datosAlumnas().lista;
    await visit(page, enAlumnas({ q: Q }));
    await fila(page, ALUMNAS_E2E.lista.vencenPronto).click();
    await expect(page).toHaveURL(new RegExp(`alumna=${d.ids.vencenPronto}`));
    await expect(page).toHaveURL(new RegExp(`q=${Q}`));
    expect(await page.evaluate(() => localStorage.getItem('luma_ultimas_alumnas'))).toContain(d.ids.vencenPronto);
    if (info.project.name === 'computadora') await expect(fila(page, ALUMNAS_E2E.lista.vencenPronto)).toHaveAttribute('aria-current', 'true');
  });

  test('abrir y cerrar una ficha no vuelve a montar la lista (su entrada no se repite; el buscador no pierde lo escrito)', async ({ page }, info) => {
    const d = datosAlumnas().lista;
    await visit(page, enAlumnas({ q: Q }));
    // Una marca puesta a mano en la raíz de la lista: si React la volviera a montar (tarea 5, `AlumnasVista`), la raíz nueva no la traería.
    await lista(page).evaluate((el) => el.setAttribute('data-sigue', 'si'));
    await fila(page, ALUMNAS_E2E.lista.sinVenir).click();
    await expect(page.locator('[data-vista="ficha"]')).toHaveAttribute('data-alumna', d.ids.sinVenir);
    await expect(lista(page)).toHaveAttribute('data-sigue', 'si');
    if (info.project.name === 'telefono') await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Alumnas', exact: true }).click();
    await expect(page.locator('[data-vista="ficha"]')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/panel/alumnas\\?q=${Q}$`)); // abierta desde la lista: cerrar es Atrás
    await expect(lista(page)).toHaveAttribute('data-sigue', 'si');
  });

  test('sin poder leer: el tropiezo con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${enAlumnas({ q: Q })}&fallar=lista`);
    await expect(lista(page).getByRole('alert')).toContainText('No pudimos traer a las alumnas');
    await expect(lista(page).getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

for (const [quien, estado] of [['Gerencia', DUENA], ['Recepción', RECEPCION]] as const) {
  test.describe(quien, () => {
    test.use({ storageState: estado });
    // La hoja la llena la tarea 9: aquí solo que el botón está y se puede tocar.
    test('«Alumna nueva» está y se puede tocar', async ({ page }) => {
      await visit(page, enAlumnas({ q: Q }));
      const nueva = lista(page).getByRole('button', { name: 'Alumna nueva' });
      await expect(nueva).toBeVisible();
      await nueva.click();
      await expect(page).toHaveURL(/\/panel\/alumnas/);
    });
  });
}
